"""Einstellungen des Wrapped-Dienstes.

Alle Einstellungen kommen aus Umgebungsvariablen. Beim Entwickeln stehen sie
in backend/.env (nicht im Repository), im Container in docker-compose.yml.
Fehlt eine Variable, gilt der Standardwert, und der passt für den Container.
"""

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

# Liest backend/.env, falls vorhanden, und setzt die Werte als
# Umgebungsvariablen. Schon gesetzte Variablen werden NICHT überschrieben,
# im Container gewinnt also immer docker-compose.yml.
load_dotenv()


# frozen=True: Die Einstellungen können nach dem Laden nicht mehr
# versehentlich geändert werden.
@dataclass(frozen=True)
class Settings:
    navidrome_db: Path  # Navidromes Datenbank, wird nur gelesen
    data_dir: Path  # hierhin kommen Schnappschüsse und Medien (dauerhaft)
    timezone: str  # bestimmt, wann ein Jahr anfängt und endet
    navidrome_url: str  # Navidrome selbst, für die Login-Prüfung
    secret: str | None  # Schlüssel für das Sitzungs-Cookie (nur der Webdienst braucht ihn)
    # Cookie nur über https schicken? True/False, oder None = automatisch: über
    # https ja, über http im Heimnetz nein, sonst klappt dort kein Login.
    cookie_secure: bool | None
    music_dir: Path  # Navidromes Musikordner (für Cover und Hörproben), nur lesend
    # Ordner mit der fertig gebauten Seite (frontend/dist). Nur im Container gesetzt,
    # beim Entwickeln liefert Vite die Seite aus.
    frontend_dir: Path | None = None


def _cookie_secure(value: str) -> bool | None:
    value = value.strip().lower()
    if value == "auto":
        return None
    return value in ("1", "true", "yes")


def load_settings() -> Settings:
    return Settings(
        navidrome_db=Path(os.environ.get("WRAPPED_NAVIDROME_DB", "/navidrome/navidrome.db")),
        data_dir=Path(os.environ.get("WRAPPED_DATA", "/data")).expanduser(),    # expanduser macht aus "~" den Home-Ordner.
        timezone=os.environ.get("WRAPPED_TIMEZONE", "Europe/Berlin"),
        navidrome_url=os.environ.get("WRAPPED_NAVIDROME_URL", "http://navidrome:4533").rstrip("/"),
        secret=os.environ.get("WRAPPED_SECRET"),
        cookie_secure=_cookie_secure(os.environ.get("WRAPPED_COOKIE_SECURE", "auto")),
        music_dir=Path(os.environ.get("WRAPPED_MUSIC_DIR", "/music")),
        frontend_dir=Path(os.environ["WRAPPED_FRONTEND"]) if os.environ.get("WRAPPED_FRONTEND") else None,
    )