"""Gemeinsame Test-Bausteine.

pytest liest conftest.py automatisch. Alles, was hier mit @pytest.fixture
markiert ist, kann jeder Test einfach als Parameter verlangen.

Herzstück ist eine kleine, erfundene Navidrome-Datenbank. Sie hat nur die
Tabellen und Spalten, die unser Code wirklich liest, mit denselben Namen und
demselben JSON-Aufbau wie das echte Navidrome.
"""

import json
import sqlite3
from collections.abc import Iterator
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx
import pytest

from wrapped import media

BERLIN = ZoneInfo("Europe/Berlin")


def ts(text: str) -> int:
    """Deutsche Uhrzeit als Text → Unix-Zeit. Beispiel: ts("2026-03-01 14:00")."""
    return int(datetime.strptime(text, "%Y-%m-%d %H:%M").replace(tzinfo=BERLIN).timestamp())


# Nachbau der benötigten Navidrome-Tabellen (nur die Spalten, die wir lesen).
SCHEMA = """
CREATE TABLE user (id TEXT PRIMARY KEY, user_name TEXT NOT NULL);
CREATE TABLE album (
    id TEXT PRIMARY KEY, name TEXT, max_year INTEGER, song_count INTEGER,
    tags TEXT, participants TEXT, embed_art_path TEXT
);
CREATE TABLE artist (id TEXT PRIMARY KEY, name TEXT, large_image_url TEXT);
CREATE TABLE media_file (
    id TEXT PRIMARY KEY, title TEXT, album_id TEXT, year INTEGER, duration REAL,
    path TEXT, tags TEXT, participants TEXT
);
CREATE TABLE playlist (
    id TEXT PRIMARY KEY, name TEXT, song_count INTEGER, owner_id TEXT,
    uploaded_image TEXT DEFAULT '', external_image_url TEXT DEFAULT ''
);
CREATE TABLE playlist_tracks (id INTEGER, playlist_id TEXT, media_file_id TEXT);
CREATE TABLE scrobbles (
    id INTEGER PRIMARY KEY, media_file_id TEXT NOT NULL, user_id TEXT NOT NULL,
    submission_time INTEGER NOT NULL
);
"""

Artists = tuple[tuple[str, str], ...]  # ((id, name), …)


def _tags(**values: list[str]) -> str:
    """{"genre": ["Rap"]} → Navidromes Aufbau {"genre": [{"id": …, "value": "Rap"}]}."""
    return json.dumps(
        {name: [{"id": f"{name}-{v}", "value": v} for v in vals] for name, vals in values.items()}
    )


def _participants(**roles: Artists) -> str:
    return json.dumps(
        {role: [{"id": i, "name": n} for i, n in people] for role, people in roles.items()}
    )


class FakeNavidrome:
    """Füllt die erfundene Datenbank. Jede Methode legt eine Zeile an."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.conn = sqlite3.connect(path)
        self.conn.executescript(SCHEMA)
        self._track = 0

    def user(self, user_id: str, name: str) -> None:
        self.conn.execute("INSERT INTO user VALUES (?, ?)", (user_id, name))

    def album(
        self,
        album_id: str,
        name: str,
        *,
        artists: Artists = (("ar-x", "Künstler X"),),
        year: int = 2020,
        song_count: int = 10,
        release_type: str = "album",
        art_path: str = ""
    ) -> None:
        self.conn.execute(
            "INSERT INTO album VALUES (?, ?, ?, ?, ?, ?, ?)",
            (album_id, name, year, song_count, _tags(releasetype=[release_type]),
             _participants(albumartist=artists), art_path),
        )

    def artist(self, artist_id: str, name: str, image_url: str = "") -> None:
        self.conn.execute("INSERT INTO artist VALUES (?, ?, ?)", (artist_id, name, image_url))

    def song(
        self,
        song_id: str,
        title: str,
        *,
        album: str | None = None,
        artists: Artists = (("ar-x", "Künstler X"),),
        genres: tuple[str, ...] = (),
        year: int = 2020,
        duration: float = 180.0,
        path: str | None = None,
        isrc: str | None = None,
    ) -> None:
        tags = _tags(genre=list(genres), isrc=[isrc] if isrc else [])
        self.conn.execute(
            "INSERT INTO media_file VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (song_id, title, album or "", year, duration, path or f"{title}.m4a",
             tags, _participants(artist=artists)),
        )

    def play(self, user_id: str, song_id: str, when: str) -> None:
        """Eine Wiedergabe, Zeit als deutsche Uhrzeit ("2026-03-01 14:00")."""
        self.conn.execute(
            "INSERT INTO scrobbles (media_file_id, user_id, submission_time) VALUES (?, ?, ?)",
            (song_id, user_id, ts(when)),
        )

    def playlist(
        self, playlist_id: str, name: str, owner: str, songs: list[str], image: str = ""
    ) -> None:
        self.conn.execute(
            "INSERT INTO playlist VALUES (?, ?, ?, ?, ?, '')",
            (playlist_id, name, len(songs), owner, image),
        )
        for song_id in songs:
            self._track += 1
            self.conn.execute(
                "INSERT INTO playlist_tracks VALUES (?, ?, ?)", (self._track, playlist_id, song_id)
            )

    def save(self) -> None:
        self.conn.commit()


@pytest.fixture
def fake(tmp_path: Path) -> Iterator[FakeNavidrome]:
    """Eine leere erfundene Datenbank.

    tmp_path ist eine eingebaute Fixture von pytest: ein frischer, leerer
    Ordner pro Test, der danach wieder verschwindet.
    """
    db = FakeNavidrome(tmp_path / "navidrome.db")
    yield db  # hier läuft der Test
    db.conn.close()  # danach wird aufgeräumt


@pytest.fixture
def library(fake: FakeNavidrome) -> FakeNavidrome:
    """Eine kleine Bibliothek, die mehrere Tests gemeinsam benutzen.

    Benutzer: Ben (u-ben), Mia (u-mia), Tom (u-tom, hört nichts)
    Songs:    DNA (Huebi, Hip-Hop + Rap, 3 min)
              2CB (RAF Camora feat. Huebi, Rap, 4 min)
              Folge 1 (Hörspiel, 60 min)
              Ungehört (nie gespielt, steht nur in einer Playlist)
    """
    huebi, raf = ("ar-huebi", "Huebi"), ("ar-raf", "RAF Camora")
    fake.user("u-ben", "Ben")
    fake.user("u-mia", "Mia")
    fake.user("u-tom", "Tom")
    fake.album("al-dna", "DNA", artists=(huebi,), year=2026, song_count=1, release_type="single")
    fake.album("al-2cb", "Zukunft", artists=(raf,), year=2025, song_count=12)
    fake.album("al-tkkg", "TKKG", year=1990, song_count=200)
    fake.song("s-dna", "DNA", album="al-dna", artists=(huebi,), genres=("Hip-Hop", "Rap"),
              year=2026, duration=180)
    fake.song("s-2cb", "2CB", album="al-2cb", artists=(raf, huebi), genres=("Rap",),
              year=2025, duration=240)
    fake.song("s-tkkg", "Folge 1", album="al-tkkg", genres=("Hörspiele",), duration=3600)
    fake.song("s-neu", "Ungehört", album="al-2cb", artists=(raf,))

    fake.play("u-ben", "s-dna", "2026-01-01 14:41")
    fake.play("u-ben", "s-dna", "2026-03-05 08:00")
    fake.play("u-ben", "s-2cb", "2026-03-05 08:03")
    fake.play("u-ben", "s-tkkg", "2026-03-06 20:00")
    fake.play("u-mia", "s-2cb", "2026-03-07 12:00")

    fake.playlist("pl-ben", "Ben Mix", "u-ben", ["s-dna", "s-neu", "s-dna"])
    fake.playlist("pl-mia", "Mia Mix", "u-mia", ["s-2cb"])
    fake.save()
    return fake

@pytest.fixture(autouse=True)
def no_internet(monkeypatch: pytest.MonkeyPatch) -> None:
    """Gilt für jeden Test (autouse): Niemals echte Anfragen an Deezer & Co.

    Statt ins Internet gehen alle Anfragen an diese Attrappe, die "nicht
    gefunden" antwortet. Tests, die Deezer brauchen, ersetzen sie selbst.
    """
    def not_found(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"error": {"message": "Testattrappe"}})

    monkeypatch.setattr(media, "http_client", lambda: httpx.Client(transport=httpx.MockTransport(not_found)))
    monkeypatch.setattr(media, "DEEZER_PAUSE", 0)