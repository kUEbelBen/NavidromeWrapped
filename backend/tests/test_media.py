"""Tests für Auswahl, Ablage und Einsammeln der Medien.

Die ffmpeg-Tests erzeugen echte kleine Musikdateien (Sinuston plus Cover) und
werden übersprungen, falls ffmpeg nicht installiert ist.
"""

import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import httpx
import pytest

from wrapped import media, navidrome, selection
from wrapped.config import Settings
from wrapped.media import MediaStore, attach_media, cover_from_file, preview_from_file
from wrapped.schema import Snapshot
from wrapped.snapshot import build_snapshot

from .conftest import FakeNavidrome
from .test_snapshot import YEAR_OVER, snapshot_of

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg fehlt")


# ── Hilfen ───────────────────────────────────────────────────────────────────


def make_song_file(path: Path, seconds: int, cover_size: str = "800x400") -> None:
    """Eine echte m4a-Datei: Sinuston plus eingebettetes rotes Cover.

    In zwei Schritten: erst Ton und Bild einzeln erzeugen, dann zusammenfügen.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    audio, cover = path.with_suffix(".ton.m4a"), path.with_suffix(".cover.jpg")
    ffmpeg = ["ffmpeg", "-v", "error", "-y"]
    subprocess.run([*ffmpeg, "-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}",
                    "-c:a", "aac", str(audio)], check=True)
    subprocess.run([*ffmpeg, "-f", "lavfi", "-i", f"color=red:size={cover_size}",
                    "-frames:v", "1", str(cover)], check=True)
    subprocess.run([*ffmpeg, "-i", str(audio), "-i", str(cover), "-map", "0", "-map", "1",
                    "-c", "copy", "-disposition:v", "attached_pic", str(path)], check=True)
    audio.unlink()
    cover.unlink()


def probe(data: bytes) -> dict:
    """Infos über Bild- oder Tondaten (Breite, Höhe, Dauer) mit ffprobe.

    Über eine Datei statt direkt: Die Dauer einer MP3 kann ffprobe nur
    bestimmen, wenn es die Datei von vorne bis hinten lesen kann.
    """
    with tempfile.NamedTemporaryFile() as file:
        file.write(data)
        file.flush()
        result = subprocess.run(
            ["ffprobe", "-v", "error", "-of", "json", "-show_streams", "-show_format", file.name],
            capture_output=True, check=True,
        )
    return json.loads(result.stdout)


def settings_for(fake: FakeNavidrome, tmp_path: Path) -> Settings:
    return Settings(
        navidrome_db=fake.path,
        data_dir=tmp_path / "daten",
        timezone="Europe/Berlin",
        navidrome_url="http://navidrome.invalid",
        secret=None,
        cookie_secure=False,
        music_dir=tmp_path / "musik",
    )


# ── Auswahl ──────────────────────────────────────────────────────────────────


def test_songs_are_ranked_by_plays(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)
    titles = [snapshot.music.songs[i].title for i in selection.song_ranking(snapshot)]
    assert titles == ["DNA", "2CB"]


def test_artists_share_a_play(library: FakeNavidrome) -> None:
    # Huebi: DNA zweimal (2) + halber Anteil an 2CB (0,5) = 2,5. RAF Camora: 0,5.
    snapshot = snapshot_of(library)
    names = [snapshot.artists[i].name for i in selection.artist_ranking(snapshot)]
    assert names == ["Huebi", "RAF Camora"]


def test_genre_spellings_count_together(fake: FakeNavidrome) -> None:
    fake.user("u-ben", "Ben")
    fake.song("s1", "Eins", genres=("Hip-Hop",))
    fake.song("s2", "Zwei", genres=("Hip Hop",))
    fake.song("s3", "Drei", genres=("Techno",))
    for song, when in [("s1", "2026-01-01 10:00"), ("s2", "2026-01-02 10:00"), ("s3", "2026-01-03 10:00")]:
        fake.play("u-ben", song, when)

    genres = selection.songs_by_genre(snapshot_of(fake))

    assert list(genres) == ["hiphop", "techno"]
    assert len(genres["hiphop"]) == 2


def test_first_song_and_top_songs_get_previews(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)
    titles = {snapshot.music.songs[i].title for i in selection.songs_needing_previews(snapshot)}
    assert titles == {"DNA", "2CB"}


def test_intro_songs_start_after_30_minutes_of_silence(fake: FakeNavidrome) -> None:
    fake.user("u-ben", "Ben")
    for song in ("s1", "s2", "s3"):
        fake.song(song, song)
    for song, when in [
        ("s1", "2026-01-01 10:00"),
        ("s2", "2026-01-01 10:03"),  # gleiche Session
        ("s3", "2026-01-01 12:00"),  # neue Session
        ("s3", "2026-01-02 08:00"),  # neue Session
    ]:
        fake.play("u-ben", song, when)

    snapshot = snapshot_of(fake)
    titles = [snapshot.music.songs[i].title for i in selection.intro_ranking(snapshot)]

    assert titles == ["s3", "s1"]


def test_playlists_bring_their_most_played_song(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)
    titles = [snapshot.music.songs[i].title for i in selection.playlist_lead_songs(snapshot)]
    assert titles == ["DNA"]  # Bens Mix; der neue Song lief nie und ist nicht dabei


def test_covers_include_albums_of_songs_playlists_and_audiobooks(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)
    names = {snapshot.albums[i].name for i in selection.albums_needing_covers(snapshot)}
    assert names == {"DNA", "Zukunft", "TKKG"}


def test_playlist_covers_are_different_albums_of_most_played_songs(
    library: FakeNavidrome,
) -> None:
    snapshot = snapshot_of(library)
    songs = snapshot.music.songs
    index = {s.title: i for i, s in enumerate(songs)}
    # gleicher Song doppelt in der Playlist, ein nie gehörter Song: nur ein Album
    ben_mix = next(p for p in snapshot.playlists if p.name == "Ben Mix")
    albums = selection.playlist_cover_albums(snapshot, ben_mix.songs)
    assert [snapshot.albums[a].name for a in albums] == ["DNA"]
    assert index["DNA"] in ben_mix.songs


def test_albums_bring_their_most_played_song(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)
    titles = [snapshot.music.songs[i].title for i in selection.album_lead_songs(snapshot)]
    assert titles[0] == "DNA"


def test_month_and_peak_day_songs_are_counted_in_local_time(library: FakeNavidrome) -> None:
    snapshot = snapshot_of(library)
    by_month, peak = selection.songs_by_month_and_peak_day(snapshot)
    assert len(by_month) == 12
    heard = {i for month in by_month for i in month}
    assert heard == {index for index, _ in snapshot.music.plays}
    assert peak and set(peak) <= heard


# ── Ablage ───────────────────────────────────────────────────────────────────


def test_same_file_is_stored_once(tmp_path: Path) -> None:
    store = MediaStore(tmp_path)

    first = store.store("album:a", "c", b"gleiches Bild")
    second = store.store("album:b", "c", b"gleiches Bild")

    assert first == second
    assert len(list((tmp_path / "medien" / "cover").iterdir())) == 1
    assert store.lookup("album:a") == store.lookup("album:b") == first


def test_lookup_ignores_entries_whose_file_is_gone(tmp_path: Path) -> None:
    store = MediaStore(tmp_path)
    ref = store.store("preview:x", "a", b"ton")
    store.file_for(ref).unlink()
    assert store.lookup("preview:x") is None


# ── ffmpeg ───────────────────────────────────────────────────────────────────


@needs_ffmpeg
def test_cover_is_extracted_and_shrunk(tmp_path: Path) -> None:
    song = tmp_path / "song.m4a"
    make_song_file(song, seconds=2, cover_size="1200x900")

    jpeg = cover_from_file(song)

    assert jpeg[:2] == b"\xff\xd8"  # so beginnt jede JPEG-Datei
    image = probe(jpeg)["streams"][0]
    assert (image["width"], image["height"]) == (600, 450)  # Seitenverhältnis bleibt


@needs_ffmpeg
def test_small_cover_is_not_enlarged(tmp_path: Path) -> None:
    song = tmp_path / "song.m4a"
    make_song_file(song, seconds=2, cover_size="300x300")
    image = probe(cover_from_file(song))["streams"][0]
    assert (image["width"], image["height"]) == (300, 300)


@needs_ffmpeg
@pytest.mark.parametrize(("length", "expected"), [(120, 30), (12, 12)])
def test_preview_is_30_seconds_or_the_whole_short_song(tmp_path: Path, length: int, expected: int) -> None:
    song = tmp_path / "song.m4a"
    make_song_file(song, seconds=length)

    mp3 = preview_from_file(song, duration=length)

    assert float(probe(mp3)["format"]["duration"]) == pytest.approx(expected, abs=0.5)


# ── Alles zusammen ───────────────────────────────────────────────────────────


@needs_ffmpeg
def test_attach_media_uses_deezer_first_and_files_otherwise(
    fake: FakeNavidrome, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    settings = settings_for(fake, tmp_path)
    make_song_file(settings.music_dir / "a/mit.m4a", seconds=60)
    make_song_file(settings.music_dir / "a/ohne.m4a", seconds=60)
    artist_png = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=blue:size=1000x1000",
         "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "pipe:1"],
        capture_output=True, check=True,
    ).stdout

    fake.user("u-ben", "Ben")
    fake.artist("ar-1", "Huebi", image_url="https://bilder.invalid/huebi.jpg")
    fake.album("al-1", "Album", artists=(("ar-1", "Huebi"),), art_path="a/mit.m4a")
    fake.song("s-mit", "Mit ISRC", album="al-1", artists=(("ar-1", "Huebi"),),
              path="a/mit.m4a", isrc="DE0000000001", duration=60)
    fake.song("s-ohne", "Ohne ISRC", album="al-1", artists=(("ar-1", "Huebi"),),
              path="a/ohne.m4a", duration=60)
    fake.play("u-ben", "s-mit", "2026-02-01 10:00")
    fake.play("u-ben", "s-ohne", "2026-02-01 10:05")
    # Playlist mit eigenem Bild: Navidrome legt es neben die Datenbank
    fake.playlist("pl-1", "Mit Bild", "u-ben", ["s-mit"], image="abc_mit-bild.png")
    (fake.path.parent / "artwork" / "playlist").mkdir(parents=True)
    (fake.path.parent / "artwork" / "playlist" / "abc_mit-bild.png").write_bytes(artist_png)

    # Attrappe für das Internet: Deezer kennt den ISRC, Navidromes Bild-Link liefert ein PNG.
    def internet(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/track/isrc:DE0000000001":
            return httpx.Response(200, json={"preview": "https://vorschau.invalid/x.mp3"})
        if request.url.host == "vorschau.invalid":
            return httpx.Response(200, content=b"DEEZER-MP3")
        if request.url.host == "bilder.invalid":
            return httpx.Response(200, content=artist_png)
        return httpx.Response(404, json={"error": {}})

    monkeypatch.setattr(media, "http_client", lambda: httpx.Client(transport=httpx.MockTransport(internet)))

    def run() -> tuple[Snapshot, media.MediaReport]:
        fake.save()
        with navidrome.open_copy(fake.path) as db:
            snapshot = build_snapshot(db, navidrome.User("u-ben", "Ben"), 2026, "Europe/Berlin", YEAR_OVER)
            return snapshot, attach_media(db, snapshot, settings)

    snapshot, report = run()

    store = MediaStore(settings.data_dir)
    by_title = {s.title: s for s in snapshot.music.songs}
    assert store.file_for(by_title["Mit ISRC"].preview).read_bytes() == b"DEEZER-MP3"
    assert store.file_for(by_title["Ohne ISRC"].preview).read_bytes()[:3] in (b"ID3", b"\xff\xfb")  # MP3
    assert snapshot.albums[0].cover is not None
    assert snapshot.artists[0].image is not None
    assert snapshot.playlists[0].cover is not None
    assert (report.previews_deezer, report.previews_file, report.covers, report.artist_images) == (1, 1, 2, 1)

    # Zweiter Lauf (wie nachts im Dezember): alles kommt aus der Merkliste.
    _, report = run()
    assert report.reused == 5
    assert (report.covers, report.artist_images, report.previews_deezer, report.previews_file) == (0, 0, 0, 0)


def test_missing_files_do_not_stop_the_snapshot(library: FakeNavidrome, tmp_path: Path) -> None:
    # Die Bibliothek verweist auf Dateien, die es nicht gibt, und Deezer kennt nichts.
    settings = settings_for(library, tmp_path)
    with navidrome.open_copy(library.path) as db:
        snapshot = build_snapshot(db, navidrome.User("u-ben", "Ben"), 2026, "Europe/Berlin", YEAR_OVER)
        report = attach_media(db, snapshot, settings)

    assert report.missing > 0
    assert all(song.preview is None for song in snapshot.music.songs)