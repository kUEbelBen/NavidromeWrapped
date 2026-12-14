"""Einstiegspunkt des Wrapped-Dienstes.

uvicorn startet diese Datei: `uvicorn wrapped.app:app`
Hier wird die App zusammengesetzt, die Adressen selbst stehen in api.py.
"""

import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

from . import api, schedule
from .config import session_secret

# Unsere Meldungen (Jahreslauf, fehlende Cover …) im Log von uvicorn bzw. Docker zeigen.
logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logging.getLogger("wrapped").setLevel(logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Läuft beim Start (vor yield) und beim Beenden (nach yield) des Dienstes."""
    task = asyncio.create_task(schedule.run_forever(api.settings))
    yield
    task.cancel()

app = FastAPI(
    lifespan=lifespan,
    title="Navidrome Wrapped",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None
)

# Middleware läuft bei JEDER Anfrage, vor und nach der eigentlichen Adresse.
# Die SessionMiddleware liest das Sitzungs-Cookie, prüft die Unterschrift und
# stellt den Inhalt als request.session bereit. Bei der Antwort schreibt sie
# es (neu unterschrieben) zurück.
app.add_middleware(
    SessionMiddleware,
    secret_key=session_secret(api.settings),
    session_cookie="wrapped_session",
    max_age=30 * 24 * 60 * 60,  # 30 Tage, in Sekunden
    path="/",
    same_site="lax",  # andere Webseiten können es nicht mitschicken lassen
    # "Nur über https" setzt bei "automatisch" die Middleware unten selbst
    https_only=api.settings.cookie_secure is True,
)


def mark_cookies_secure(headers: list[tuple[bytes, bytes]]) -> list[tuple[bytes, bytes]]:
    """Hängt "Secure" an das Sitzungs-Cookie: Der Browser schickt es dann nur
    noch über https, also nie unverschlüsselt."""
    out = []
    for name, value in headers:
        if name.lower() == b"set-cookie" and value.startswith(b"wrapped_session=") and b"secure" not in value.lower():
            value += b"; secure"
        out.append((name, value))
    return out


@app.middleware("http")
async def secure_cookie_over_https(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    """Automatischer Modus: Kam die Anfrage über https (ein Proxy davor meldet das, uvicorn
    glaubt es dank --proxy-headers), bekommt das Cookie "Secure". Im Heimnetz über
    http nicht, sonst würde der Browser es wegwerfen und niemand käme rein."""
    response = await call_next(request)
    if api.settings.cookie_secure is None and request.url.scheme == "https":
        response.raw_headers[:] = mark_cookies_secure(response.raw_headers)
    return response


@app.middleware("http")
async def private_data_is_not_cached(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    """Browser und Proxys dürfen persönliche Daten nie zwischenspeichern.

    Sonst könnte im schlimmsten Fall ein Benutzer die Daten eines anderen sehen.
    """
    response = await call_next(request)
    # Nur erfolgreiche Antworten lange merken. Ein "nicht gefunden" darf der
    # Browser nicht ein Jahr behalten, sonst fragt er nie wieder nach, auch
    # wenn das Cover inzwischen da ist.
    lasting = response.status_code < 400
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"
    elif request.url.path.startswith("/medien/"):
        # Medien ändern sich nie (der Name ist ihre Prüfsumme). Der eigene Browser darf sie ein Jahr behalten, ein Proxy wegen "private" aber nie.
        response.headers["Cache-Control"] = "private, max-age=31536000, immutable" if lasting else "no-store"
    elif request.url.path.startswith("/assets/"):
        # Vite hängt eine Prüfsumme an jeden Dateinamen, der Inhalt ändert sich also
        # nie. Der Browser darf sie ein Jahr behalten.
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable" if lasting else "no-store"
    else:
        # index.html nie lange merken: Sie verweist auf die aktuellen Dateien.
        response.headers["Cache-Control"] = "no-cache"
    return response


app.include_router(api.router)
app.include_router(api.media_router)


def serve_frontend(directory: Path) -> None:
    """Die fertig gebaute Seite unter / ausliefern (nur im Container).

    StaticFiles ist in FastAPI eingebaut und schickt Dateien so, wie sie im Ordner
    liegen; html=True liefert für / die index.html. Es muss NACH den
    API-Adressen stehen, sonst würde es /api/... verschlucken.
    """
    app.mount("/", StaticFiles(directory=directory, html=True), name="frontend")


if api.settings.frontend_dir is not None:
    serve_frontend(api.settings.frontend_dir)
