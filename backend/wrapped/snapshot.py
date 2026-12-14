"""Schnappschuss erstellen und speichern.

Holt über navidrome.py die Rohdaten eines Benutzers und baut daraus das
Format aus schema.py. Cover und Hörproben kommen in Teil 4e dazu.
"""

import json
import re
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from . import navidrome
from .schema import Album, Artist, Listening, Playlist, ServerStats, Snapshot, Song

# Genres, an denen ein Hörspiel erkannt wird (in normalisierter Schreibweise).
AUDIOBOOK_GENRES = {"hörspiel", "hörspiele", "hörbuch", "hörbücher", "audiobook", "audiobooks"}


class SnapshotFrozenError(Exception):
    """Der Schnappschuss ist endgültig und darf nicht überschrieben werden."""


# ── Zeitraum ─────────────────────────────────────────────────────────────────


def period(year: int, timezone: str, now: datetime) -> tuple[int, int, bool]:
    """Zeitraum eines Schnappschusses als (start, end, final)"""
    zone = ZoneInfo(timezone)
    start = datetime(year, 1, 1, tzinfo=zone)
    end = datetime(year + 1, 1, 1, tzinfo=zone)
    now = now.astimezone(zone)
    if now >= end:
        return int(start.timestamp()), int(end.timestamp()), True
    today = datetime(now.year, now.month, now.day, tzinfo=zone)
    return int(start.timestamp()), int(min(end, today).timestamp()), False


# ── Genres ───────────────────────────────────────────────────────────────────


def normalize_genre(genre: str) -> str:
    """"Hip-Hop", "hip hop" und "HipHop" werden alle zu "hiphop"."""
    return re.sub(r"[\s\-_]+", "", genre).casefold()


def is_audiobook(genres: list[str]) -> bool:
    return any(normalize_genre(g) in AUDIOBOOK_GENRES for g in genres)


# ── Tabellen mit fortlaufenden Nummern ───────────────────────────────────────


@dataclass
class _Section:
    """Sammelt Wiedergaben und Songs für einen Bereich (Musik oder Hörspiele)."""

    plays: list[tuple[int, int]] = field(default_factory=list)
    songs: list[Song] = field(default_factory=list)
    index: dict[str, int] = field(default_factory=dict)  # Navidrome-ID → Nummer in songs


class _Builder:
    """Vergibt Nummern für Künstler und Alben, jeder Eintrag nur einmal."""

    def __init__(self, album_infos: dict[str, navidrome.AlbumInfo]) -> None:
        self.album_infos = album_infos
        self.artists: list[Artist] = []
        self.artist_index: dict[str, int] = {}
        self.albums: list[Album] = []
        self.album_index: dict[str, int] = {}

    def artist(self, person: navidrome.Person) -> int:
        if person.id not in self.artist_index:
            self.artist_index[person.id] = len(self.artists)
            self.artists.append(Artist(id=person.id, name=person.name))
        return self.artist_index[person.id]

    def album(self, album_id: str | None) -> int | None:
        if album_id is None or album_id not in self.album_infos:
            return None
        if album_id not in self.album_index:
            info = self.album_infos[album_id]
            self.album_index[album_id] = len(self.albums)
            self.albums.append(
                Album(
                    id=info.id,
                    name=info.name,
                    artists=[self.artist(p) for p in info.artists],
                    year=info.year,
                    song_count=info.song_count,
                    release_type=info.release_type
                )
            )
        return self.album_index[album_id]

    def song(self, f: navidrome.MediaFile) -> Song:
        return Song(
            id=f.id,
            title=f.title,
            artists=[self.artist(p) for p in f.artists],
            album=self.album(f.album_id),
            year=f.year,
            duration=f.duration,
            genres=f.genres
        )


# ── Schnappschuss bauen ──────────────────────────────────────────────────────


def build_snapshot(db: navidrome.sqlite3.Connection, user: navidrome.User, year: int, timezone: str, now: datetime) -> Snapshot:
    start, end, final = period(year, timezone, now)
    raw_plays = navidrome.plays(db, user.id, start, end)

    # dict.fromkeys entfernt doppelte IDs und behält die Reihenfolge.
    file_ids = list(dict.fromkeys(file_id for file_id, _ in raw_plays))
    files = navidrome.media_files(db, file_ids)
    album_ids = list(dict.fromkeys(f.album_id for f in files.values() if f.album_id))
    builder = _Builder(navidrome.albums(db, album_ids))

    music, audiobooks = _Section(), _Section()
    for file_id, time in raw_plays:
        f = files.get(file_id)
        if f is None:  # sollte es dank ON DELETE CASCADE nicht geben
            continue
        section = audiobooks if is_audiobook(f.genres) else music
        if file_id not in section.index:
            section.index[file_id] = len(section.songs)
            section.songs.append(builder.song(f))
        section.plays.append((section.index[file_id], time))

    own_playlists = [
        Playlist(
            id=p.id,
            name=p.name,
            song_count=p.song_count,
            # Nur gehörte Musik-Songs, jeder nur einmal.
            songs=list(dict.fromkeys(music.index[i] for i in p.media_file_ids if i in music.index)),
        )
        for p in navidrome.playlists(db, user.id)
    ]

    return Snapshot(
        user_id=user.id,
        user=user.name,
        year=year,
        final=final,
        created_at=now,
        timezone=timezone,
        music=Listening(plays=music.plays, songs=music.songs),
        audiobooks=Listening(plays=audiobooks.plays, songs=audiobooks.songs),
        albums=builder.albums,
        artists=builder.artists,
        playlists=own_playlists,
    )


# ── Speichern ────────────────────────────────────────────────────────────────


def snapshot_path(data_dir: Path, year: int, user_name: str) -> Path:
    """wrapped-daten/2027/ben.json. Ungewöhnliche Zeichen im Namen werden zu _"""
    safe_name = re.sub(r"[^a-z0-9_-]", "_", user_name.lower())
    return data_dir / str(year) / f"{safe_name}.json"


def is_final_on_disk(path: Path) -> bool:
    """Liegt hier schon eine endgültige Datei, die nie mehr ersetzt werden darf?"""
    return path.exists() and bool(json.loads(path.read_text(encoding="utf-8")).get("final"))


def save_json(path: Path, model: Snapshot | ServerStats) -> None:
    """Speichert einen Schnappschuss oder Server-Vergleich als JSON-Datei"""
    if is_final_on_disk(path):
        raise SnapshotFrozenError(f"{path} ist endgültig und wird nicht überschrieben")

    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(model.model_dump_json(by_alias=True), encoding="utf-8")
    tmp.replace(path)


def write_snapshot(snapshot: Snapshot, data_dir: Path) -> Path:
    """Schreibt den Schnappschuss und gibt den Pfad zurück."""
    path = snapshot_path(data_dir, snapshot.year, snapshot.user)
    save_json(path, snapshot)
    return path