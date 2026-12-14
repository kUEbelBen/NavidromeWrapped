"""Lesen aus Navidromes Datenbank.

Alles, was Navidromes interne Tabellen kennt, steht in dieser Datei. Ändert
ein Navidrome-Update den Aufbau der Datenbank, muss nur sie angepasst werden.
"""

import json
import sqlite3
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

# ── Datenbank öffnen ─────────────────────────────────────────────────────────


@contextmanager
def open_copy(source: Path) -> Iterator[sqlite3.Connection]:
    """Kopiert Navidromes Datenbank in einen Wegwerf-Ordner und öffnet die Kopie.

    Benutzung:  with open_copy(pfad) as db: ...
    Nach dem with-Block wird die Kopie automatisch gelöscht, auch bei Fehlern.
    """
    if not source.exists():
        # Ohne diese Prüfung würde SQLite stillschweigend eine leere Datenbank anlegen.
        raise FileNotFoundError(f"Navidrome-Datenbank nicht gefunden: {source}")

    with tempfile.TemporaryDirectory(prefix="wrapped-") as tmp:
        copy_path = Path(tmp) / "navidrome.db"
        original = sqlite3.connect(f"file:{source}?mode=ro", uri=True)  # mode=ro: das Original nur lesend öffnen.
        copy = sqlite3.connect(copy_path)
        try:
            original.backup(copy)
        finally:
            original.close()
        
        copy.row_factory = sqlite3.Row  # Zeilen als sqlite3.Row: Spalten per Name ansprechbar (row["title"]).
        try:
            yield copy
        finally:
            copy.close()


# ── Datensätze ───────────────────────────────────────────────────────────────
# Einfache Behälter für das, was wir aus Navidrome holen. Noch nicht das
# Schnappschuss-Format, sondern so, wie Navidrome es liefert.


@dataclass
class User:
    id: str
    name: str


@dataclass
class Person:
    id: str
    name: str


@dataclass
class MediaFile:
    id: str
    title: str
    artists: list[Person]
    album_id: str | None
    year: int | None
    duration: float
    genres: list[str]
    path: str  # relativ zum Musikordner, für die Hörproben (Teil 4e)
    isrc: str | None  # weltweit eindeutige Nummer der Aufnahme, für Deezer


@dataclass
class AlbumInfo:
    id: str
    name: str
    artists: list[Person]
    year: int | None
    song_count: int
    release_type: str | None
    art_path: str | None  # Datei mit eingebettetem Cover, relativ zum Musikordner


@dataclass
class PlaylistInfo:
    id: str
    name: str
    song_count: int
    media_file_ids: list[str]
    image_file: str | None = None  # in Navidrome hochgeladenes Bild (artwork/playlist/…)
    image_url: str | None = None  # oder ein Bild-Link


# ── Abfragen ─────────────────────────────────────────────────────────────────


def find_user(db: sqlite3.Connection, user_name: str) -> User | None:
    """Benutzer über den Anmeldenamen finden (Groß-/Kleinschreibung egal)."""
    row = db.execute(
        "SELECT id, user_name FROM user WHERE lower(user_name) = lower(?)", (user_name,)
    ).fetchone()
    return User(row["id"], row["user_name"]) if row else None


def all_users(db: sqlite3.Connection) -> list[User]:
    rows = db.execute("SELECT id, user_name FROM user ORDER BY user_name")
    return [User(r["id"], r["user_name"]) for r in rows]


def plays(db: sqlite3.Connection, user_id: str, start: int, end: int) -> list[tuple[str, int]]:
    """Wiedergaben eines Benutzers als (media_file_id, Unix-Zeit), zeitlich sortiert"""
    rows = db.execute(
        """
        SELECT media_file_id, submission_time FROM scrobbles
        WHERE user_id = ? AND submission_time >= ? AND submission_time < ?
        ORDER BY submission_time
        """,
        (user_id, start, end),
    )
    return [(r["media_file_id"], r["submission_time"]) for r in rows]


def media_files(db: sqlite3.Connection, ids: list[str]) -> dict[str, MediaFile]:
    """Song-Infos zu vielen IDs auf einmal, als Wörterbuch ID → MediaFile"""
    rows = db.execute(
        """
        SELECT id, title, album_id, year, duration, path, tags, participants
        FROM media_file
        WHERE id IN (SELECT value FROM json_each(?))
        """,
        (json.dumps(ids),),
    )
    return {
        r["id"]: MediaFile(
            id=r["id"],
            title=r["title"],
            artists=_people(r["participants"], "artist"),
            album_id=r["album_id"] or None,
            year=r["year"] or None,  # Navidrome speichert "unbekannt" als 0
            duration=r["duration"],
            genres=_tag_values(r["tags"], "genre"),
            path=r["path"],
            isrc=next(iter(_tag_values(r["tags"], "isrc")), None)   # erster Wert oder None
        )
        for r in rows
    }


def albums(db: sqlite3.Connection, ids: list[str]) -> dict[str, AlbumInfo]:
    rows = db.execute(
        """
        SELECT id, name, max_year, song_count, tags, participants, embed_art_path
        FROM album
        WHERE id IN (SELECT value FROM json_each(?))
        """,
        (json.dumps(ids),),
    )
    result = {}
    for r in rows:
        release_types = _tag_values(r["tags"], "releasetype")
        result[r["id"]] = AlbumInfo(
            id=r["id"],
            name=r["name"],
            artists=_people(r["participants"], "albumartist"),
            year=r["max_year"] or None,
            song_count=r["song_count"],
            release_type=release_types[0].lower() if release_types else None,
            art_path=r["embed_art_path"] or None
        )
    return result


def playlists(db: sqlite3.Connection, owner_id: str) -> list[PlaylistInfo]:
    """Alle Playlists, die dem Benutzer gehören, mit ihren Songs."""
    result = []
    # Eigene Playlist-Bilder gibt es erst in neueren Navidrome-Versionen
    columns = {c["name"] for c in db.execute("PRAGMA table_info(playlist)")}
    image = "uploaded_image" if "uploaded_image" in columns else "NULL"
    url = "external_image_url" if "external_image_url" in columns else "NULL"
    for p in db.execute(
        f"SELECT id, name, song_count, {image} AS image, {url} AS url"
        " FROM playlist WHERE owner_id = ? ORDER BY name",
        (owner_id,),
    ):
        tracks = db.execute(
            "SELECT media_file_id FROM playlist_tracks WHERE playlist_id = ? ORDER BY id", (p["id"],)
        )
        result.append(
            PlaylistInfo(
                id=p["id"],
                name=p["name"],
                song_count=p["song_count"],
                media_file_ids=[t["media_file_id"] for t in tracks],
                image_file=p["image"] or None,
                image_url=p["url"] or None,
            )
        )
    return result


def artist_image_urls(db: sqlite3.Connection, ids: list[str]) -> dict[str, str]:
    """Bild-Links, die Navidrome selbst schon zu Künstlern gefunden hat (ID → Link).

    Künstler ohne Bild fehlen im Ergebnis.
    """
    rows = db.execute(
        """
        SELECT id, large_image_url FROM artist
        WHERE id IN (SELECT value FROM json_each(?)) AND large_image_url <> ''
        """,
        (json.dumps(ids),),
    )
    return {r["id"]: r["large_image_url"] for r in rows}


def all_plays(db: sqlite3.Connection, start: int, end: int) -> list[tuple[str, int, float, list[str]]]:
    """Wiedergaben ALLER Benutzer als (user_id, Unix-Zeit, Songlänge in s, Genres), für den Server-Vergleich"""
    rows = db.execute(
        """
        SELECT s.user_id, s.submission_time, m.duration, m.tags
        FROM scrobbles s
        JOIN media_file m ON m.id = s.media_file_id
        WHERE s.submission_time >= ? AND s.submission_time < ?
        """,
        (start, end),
    )
    return [
        (r["user_id"], r["submission_time"], r["duration"], _tag_values(r["tags"], "genre"))
        for r in rows
    ]


# ── Hilfsfunktionen für Navidromes JSON-Spalten ─────────────────────────────


def _tag_values(tags_json: str | None, name: str) -> list[str]:
    """Werte eines Tags aus der Spalte tags.

    Aufbau: {"genre": [{"id": "…", "value": "Dance"}, …], "releasetype": […]}
    """
    if not tags_json:
        return []
    return [entry["value"] for entry in json.loads(tags_json).get(name, [])]


def _people(participants_json: str | None, role: str) -> list[Person]:
    """Beteiligte einer Rolle aus der Spalte participants.

    Aufbau: {"artist": [{"id": "…", "name": "Huebi"}, …], "albumartist": […]}
    """
    if not participants_json:
        return []
    return [Person(p["id"], p["name"]) for p in json.loads(participants_json).get(role, [])]