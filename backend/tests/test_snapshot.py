"""Tests für Zeitraum, Genres, Schnappschuss, Server-Vergleich und Speichern.

pytest findet alle Dateien test_*.py und darin alle Funktionen test_*.
Ein Test besteht aus: Daten vorbereiten, Code ausführen, mit assert prüfen.
Schlägt ein assert fehl, zeigt pytest genau, welcher Wert falsch war.
"""

from datetime import datetime
from pathlib import Path

import pytest

from wrapped import navidrome
from wrapped.comparison import build_server_stats
from wrapped.schema import Snapshot
from wrapped.snapshot import (
    SnapshotFrozenError,
    build_snapshot,
    is_audiobook,
    normalize_genre,
    period,
    write_snapshot,
)

from .conftest import BERLIN, FakeNavidrome, ts

TZ = "Europe/Berlin"
YEAR_OVER = datetime(2027, 1, 1, 3, 0, tzinfo=BERLIN)  # 2026 ist vorbei
IN_DECEMBER = datetime(2026, 12, 11, 10, 0, tzinfo=BERLIN)  # 2026 läuft noch
BEN = navidrome.User("u-ben", "Ben")


def snapshot_of(fake: FakeNavidrome, user: navidrome.User = BEN, now: datetime = YEAR_OVER) -> Snapshot:
    """Kurzform: Schnappschuss 2026 aus der erfundenen Datenbank bauen."""
    fake.save()
    with navidrome.open_copy(fake.path) as db:
        return build_snapshot(db, user, 2026, TZ, now)


# ── Zeitraum ─────────────────────────────────────────────────────────────────


def test_period_of_finished_year_is_whole_year_and_final() -> None:
    assert period(2026, TZ, YEAR_OVER) == (ts("2026-01-01 00:00"), ts("2027-01-01 00:00"), True)


def test_period_of_running_year_ends_today_at_midnight() -> None:
    assert period(2026, TZ, IN_DECEMBER) == (ts("2026-01-01 00:00"), ts("2026-12-11 00:00"), False)


def test_new_year_follows_german_time_not_utc() -> None:
    # 31.12. 23:30 in Berlin ist in UTC schon 22:30 – aber das Jahr läuft noch.
    _, _, final = period(2026, TZ, datetime(2026, 12, 31, 23, 30, tzinfo=BERLIN))
    assert not final
    # 1.1. 00:30 in Berlin ist in UTC noch 31.12. – aber das Jahr ist vorbei.
    _, _, final = period(2026, TZ, datetime(2027, 1, 1, 0, 30, tzinfo=BERLIN))
    assert final


# ── Genres ───────────────────────────────────────────────────────────────────


# parametrize führt denselben Test mit mehreren Eingaben aus.
@pytest.mark.parametrize("genre", ["Hip-Hop", "Hip Hop", "hip-hop", "HipHop", "HIP_HOP"])
def test_genre_spellings_are_merged(genre: str) -> None:
    assert normalize_genre(genre) == "hiphop"


def test_audiobook_detection() -> None:
    assert is_audiobook(["Hörspiele"])
    assert is_audiobook(["Kinder", "Hörspiel"])
    assert not is_audiobook(["Rap"])
    assert not is_audiobook([])


# ── Schnappschuss ────────────────────────────────────────────────────────────


def test_only_plays_inside_the_year_count(fake: FakeNavidrome) -> None:
    fake.user("u-ben", "Ben")
    fake.song("s1", "Song")
    for when in ["2025-12-31 23:59", "2026-01-01 00:00", "2026-12-31 23:59", "2027-01-01 00:00"]:
        fake.play("u-ben", "s1", when)

    snapshot = snapshot_of(fake)

    assert [time for _, time in snapshot.music.plays] == [ts("2026-01-01 00:00"), ts("2026-12-31 23:59")]
    assert snapshot.final


def test_preview_contains_plays_until_yesterday(fake: FakeNavidrome) -> None:
    fake.user("u-ben", "Ben")
    fake.song("s1", "Song")
    fake.play("u-ben", "s1", "2026-12-10 23:59")
    fake.play("u-ben", "s1", "2026-12-11 08:00")  # heute → noch nicht drin

    snapshot = snapshot_of(fake, now=IN_DECEMBER)

    assert len(snapshot.music.plays) == 1
    assert not snapshot.final


def test_audiobooks_are_kept_separately(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)

    assert [s.title for s in snapshot.music.songs] == ["DNA", "2CB"]
    assert len(snapshot.music.plays) == 3
    assert [s.title for s in snapshot.audiobooks.songs] == ["Folge 1"]
    assert len(snapshot.audiobooks.plays) == 1


def test_plays_point_to_the_right_songs(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)
    music = snapshot.music

    titles = [music.songs[index].title for index, _ in music.plays]
    assert titles == ["DNA", "DNA", "2CB"]
    assert music.plays[0][1] == ts("2026-01-01 14:41")


def test_only_own_plays(library: FakeNavidrome) -> None:
    # Mia hat 2CB gehört, Ben auch. In Bens Schnappschuss zählt nur seine eine Wiedergabe.
    snapshot = snapshot_of(library)
    two_cb = [s.title for s in snapshot.music.songs].index("2CB")
    assert sum(1 for index, _ in snapshot.music.plays if index == two_cb) == 1


def test_each_artist_is_listed_once(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)

    names = [a.name for a in snapshot.artists]
    assert names.count("Huebi") == 1
    two_cb = next(s for s in snapshot.music.songs if s.title == "2CB")
    assert [snapshot.artists[i].name for i in two_cb.artists] == ["RAF Camora", "Huebi"]


def test_song_details_are_taken_over(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)

    dna = snapshot.music.songs[0]
    assert (dna.year, dna.duration, dna.genres) == (2026, 180, ["Hip-Hop", "Rap"])
    album = snapshot.albums[dna.album]
    assert (album.name, album.release_type, album.song_count) == ("DNA", "single", 1)


def test_playlist_contains_only_heard_songs_once(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)

    # Nur Bens eigene Playlist, nicht die von Mia.
    assert [p.name for p in snapshot.playlists] == ["Ben Mix"]
    playlist = snapshot.playlists[0]
    assert playlist.song_count == 3  # alle Einträge der Playlist
    # "Ungehört" fehlt, und DNA steht trotz doppeltem Eintrag nur einmal drin.
    assert [snapshot.music.songs[i].title for i in playlist.songs] == ["DNA"]


# ── Server-Vergleich ─────────────────────────────────────────────────────────


def test_server_stats_count_plays_and_minutes_per_month(library: FakeNavidrome) -> None:
    with navidrome.open_copy(library.path) as db:
        stats = build_server_stats(db, 2026, TZ, YEAR_OVER)

    listeners = {listener.user_id: listener for listener in stats.listeners}
    # Tom hat nichts gehört und taucht deshalb nicht auf.
    assert set(listeners) == {"u-ben", "u-mia"}

    ben = listeners["u-ben"]
    # Januar: DNA; März: DNA + 2CB. Das Hörspiel im März zählt nicht mit.
    assert ben.plays == [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    assert ben.minutes == [3, 0, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    assert listeners["u-mia"].plays[2] == 1


# ── Speichern ────────────────────────────────────────────────────────────────


def test_written_snapshot_can_be_read_back(library: FakeNavidrome, tmp_path: Path) -> None:
    snapshot = snapshot_of(library)

    path = write_snapshot(snapshot, tmp_path / "daten")

    assert path == tmp_path / "daten" / "2026" / "ben.json"
    assert Snapshot.model_validate_json(path.read_text(encoding="utf-8")) == snapshot
    assert not list(path.parent.glob("*.tmp"))  # keine Reste vom Schreiben


def test_final_snapshot_is_never_overwritten(library: FakeNavidrome, tmp_path: Path) -> None:
    data_dir = tmp_path / "daten"
    write_snapshot(snapshot_of(library, now=YEAR_OVER), data_dir)

    # pytest.raises: Der Test ist nur bestanden, wenn genau dieser Fehler kommt.
    with pytest.raises(SnapshotFrozenError):
        write_snapshot(snapshot_of(library, now=YEAR_OVER), data_dir)


def test_preview_snapshot_may_be_replaced(library: FakeNavidrome, tmp_path: Path) -> None:
    data_dir = tmp_path / "daten"
    write_snapshot(snapshot_of(library, now=IN_DECEMBER), data_dir)
    write_snapshot(snapshot_of(library, now=IN_DECEMBER), data_dir)  # kein Fehler


# ── Datenbank öffnen ─────────────────────────────────────────────────────────


def test_missing_database_is_an_error_and_not_created(tmp_path: Path) -> None:
    missing = tmp_path / "gibtsnicht.db"
    with pytest.raises(FileNotFoundError):
        with navidrome.open_copy(missing):
            pass
    # Genau der Fehler aus Schritt 1: SQLite hätte sonst eine leere Datei angelegt.
    assert not missing.exists()