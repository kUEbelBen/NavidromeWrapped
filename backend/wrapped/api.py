"""Die Adressen unter /api.

Jede Funktion mit @router.get/post ist eine Adresse. FastAPI liest die
Parameter und Typen der Funktion und macht daraus automatisch: Prüfung der
Eingaben, Umwandlung der Antwort in JSON und die Dokumentation unter /docs.
"""

import json
from datetime import datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse

from . import navidrome
from .auth import NavidromeUnavailable, check_credentials
from .comparison import anonymize, server_stats_path
from .config import load_settings
from .jobs import EMPTY, SnapshotJobs
from .schema import ComparisonEntry, Model, ServerStats, Snapshot
from .snapshot import snapshot_path
from .media import MediaStore

settings = load_settings()
jobs = SnapshotJobs(settings)
router = APIRouter(prefix="/api")
media_router = APIRouter(prefix="/medien")


# ── Datenmodelle der API (Anfragen und Antworten, die keine Dateien sind) ──


class LoginRequest(Model):
    user: str
    token: str  # md5(Passwort + salt), im Browser berechnet
    salt: str


class UserInfo(Model):
    id: str  # Navidromes ID
    name: str


class YearInfo(Model):
    year: int
    final: bool  # False = vorläufig
    ready: bool  # False = Schnappschuss fehlt noch und entsteht beim ersten Öffnen


class Creating(Model):
    status: Literal["creating"] = "creating"


# ── Wer ist angemeldet? ──────────────────────────────────────────────────────


def current_user(request: Request) -> UserInfo:
    """Liest den Benutzer aus dem Sitzungs-Cookie, sonst Fehler 401."""
    data = request.session.get("user")
    if data is None:
        raise HTTPException(401, "Nicht angemeldet")
    return UserInfo(**data)


# Depends: FastAPI ruft current_user vor jeder Adresse auf, die einen
# Parameter vom Typ CurrentUser hat, und übergibt das Ergebnis.
# Ohne gültiges Cookie kommt die Adresse gar nicht erst dran.
CurrentUser = Annotated[UserInfo, Depends(current_user)]


# ── Welche Jahre sind sichtbar? ──────────────────────────────────────────────


def now_local() -> datetime:
    return datetime.now(ZoneInfo(settings.timezone))


def is_visible(year: int, now: datetime) -> bool:
    """Vergangene Jahre immer, das laufende Jahr erst ab dem 1. Dezember."""
    return year < now.year or (year == now.year and now.month == 12)


# ── Adressen ─────────────────────────────────────────────────────────────────


@router.get("/health")
def health() -> dict[str, str]:
    """Lebenszeichen: Antwortet der Dienst?"""
    return {"status": "ok"}


@router.post("/login")
async def login(body: LoginRequest, request: Request) -> UserInfo:
    """Zugangsdaten bei Navidrome prüfen und Sitzungs-Cookie setzen."""
    try:
        ok = await check_credentials(settings.navidrome_url, body.user, body.token, body.salt)
    except NavidromeUnavailable:
        raise HTTPException(503, "Navidrome ist gerade nicht erreichbar") from None
    if not ok:
        raise HTTPException(401, "Benutzername oder Passwort falsch")

    # Die Datenbank-Kopie ist normaler (nicht-async) Code. run_in_threadpool
    # lässt ihn nebenher laufen, damit der Server solange nicht blockiert.
    user = await run_in_threadpool(_find_user, body.user)
    if user is None:
        raise HTTPException(401, "Benutzer nicht gefunden")

    info = UserInfo(id=user.id, name=user.name)
    # request.session ist das Sitzungs-Cookie. Was hier hineinkommt, wird
    # unterschrieben und mit der Antwort an den Browser geschickt.
    request.session["user"] = info.model_dump()
    return info


def _find_user(name: str) -> navidrome.User | None:
    with navidrome.open_copy(settings.navidrome_db) as db:
        return navidrome.find_user(db, name)


@router.post("/logout", status_code=204)
def logout(request: Request) -> None:
    request.session.clear()


@router.get("/me")
def me(user: CurrentUser) -> UserInfo:
    """Wer bin ich? Die Seite fragt das beim Laden, um zu wissen, ob man angemeldet ist."""
    return user


@router.get("/years")
def years(user: CurrentUser) -> list[YearInfo]:
    """Alle eigenen Rückblicke, neuestes Jahr zuerst."""
    now = now_local()
    found: dict[int, YearInfo] = {}
    # glob sucht Ordner, deren Name aus vier Ziffern besteht: 2026, 2027 …
    for folder in settings.data_dir.glob("[0-9][0-9][0-9][0-9]"):
        year = int(folder.name)
        path = snapshot_path(settings.data_dir, year, user.name)
        if path.exists() and is_visible(year, now):
            final = json.loads(path.read_text(encoding="utf-8"))["final"]
            found[year] = YearInfo(year=year, final=final, ready=True)

    # Das laufende Jahr ab 1. Dezember auch dann, wenn noch nichts erstellt ist.
    if is_visible(now.year, now) and now.year not in found:
        found[now.year] = YearInfo(year=now.year, final=False, ready=False)

    return sorted(found.values(), key=lambda y: y.year, reverse=True)


@router.get(
    "/wrapped/{year}",
    response_model=Snapshot,
    responses={202: {"model": Creating, "description": "Wird gerade erstellt, bitte später erneut fragen"}},
)
def wrapped(year: int, user: CurrentUser, background: BackgroundTasks) -> Response:
    """Der eigene Schnappschuss eines Jahres, immer der zuletzt erstellte."""
    if not is_visible(year, now_local()):
        raise HTTPException(404, "Für dieses Jahr gibt es noch keinen Rückblick")

    path = snapshot_path(settings.data_dir, year, user.name)
    if path.exists():
        # Die Datei wurde beim Schreiben schon geprüft und geht unverändert raus.
        return Response(path.read_bytes(), media_type="application/json")

    if jobs.state(user.name, year) == EMPTY:
        raise HTTPException(404, f"Keine Wiedergaben in {year}")

    # Fehlt der Schnappschuss: im Hintergrund erstellen (nur einmal gleichzeitig).
    # BackgroundTasks führt den Auftrag aus, nachdem die Antwort verschickt ist.
    if jobs.try_start(user.name, year):
        background.add_task(jobs.run, user.name, year)
    return JSONResponse(Creating().model_dump(), status_code=202)


@router.get("/comparison/{year}")
def comparison(year: int, user: CurrentUser) -> list[ComparisonEntry]:
    """Server-Vergleich eines Jahres, ohne die Namen der anderen."""
    path = server_stats_path(settings.data_dir, year)
    if not is_visible(year, now_local()) or not path.exists():
        raise HTTPException(404, "Kein Server-Vergleich für dieses Jahr")
    stats = ServerStats.model_validate_json(path.read_text(encoding="utf-8"))
    return anonymize(stats, user.id)


@media_router.get("/{folder}/{name}", response_class=FileResponse)
def media(folder: Literal["cover", "audio"], name: str, user: CurrentUser) -> FileResponse:
    """Ein gespeichertes Cover oder eine Hörprobe, nur für angemeldete Benutzer.

    Ein Verweis "c/ab12…" im Schnappschuss wird zu /medien/cover/ab12….jpg,
    "a/ab12…" zu /medien/audio/ab12….mp3.
    """
    hash_, _, ext = name.partition(".")
    kind = "c" if folder == "cover" else "a"
    # Nur genau dieses Muster zulassen. Sonst könnte jemand mit "../" versuchen,
    # an andere Dateien auf dem Server zu kommen.
    if len(hash_) != 32 or not all(ch in "0123456789abcdef" for ch in hash_) or ext != ("jpg" if kind == "c" else "mp3"):
        raise HTTPException(404, "Nicht gefunden")
    path = MediaStore(settings.data_dir).file_for(f"{kind}/{hash_}")
    if not path.exists():
        raise HTTPException(404, "Nicht gefunden")
    return FileResponse(path)