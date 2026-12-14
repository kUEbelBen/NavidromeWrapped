"""Cover, Künstlerbilder und Hörproben einsammeln und speichern.

Quellen:
- Album-Cover: das in die Musikdatei eingebettete Bild (dieselbe Datei, die
  Navidrome dafür benutzt), mit ffmpeg auf höchstens 600 px verkleinert.
- Künstlerbilder: der Bild-Link, den Navidrome schon kennt, sonst Deezer-Suche.
- Hörproben: Deezers 30-Sekunden-Vorschau über den ISRC, sonst 30 Sekunden
  aus der eigenen Datei, mit ffmpeg geschnitten.

Gespeichert wird nach Prüfsumme (gleiche Datei = gleicher Name), deshalb
liegt ein Cover, das bei mehreren Benutzern vorkommt, nur einmal auf der Platte.
Eine Merkliste (medien/index.json) verhindert, dass beim nächtlichen
Neu-Erstellen alles noch einmal geholt und geschnitten wird.
"""

import hashlib
import json
import logging
import subprocess
import threading
import time
from dataclasses import dataclass
from pathlib import Path

import httpx

from . import navidrome, selection
from .config import Settings
from .schema import Snapshot
from .snapshot import normalize_genre

log = logging.getLogger(__name__)

DEEZER_API = "https://api.deezer.com"
COVER_SIZE = 600  # Pixel, längere Seite
PREVIEW_SECONDS = 30
# Deezer erlaubt etwa 50 Anfragen in 5 Sekunden. Mit dieser Pause bleiben wir weit darunter.
DEEZER_PAUSE = 0.15

KINDS = {"c": ("cover", "jpg"), "a": ("audio", "mp3")}  # Kürzel → (Ordner, Endung)


# ── Ablage ───────────────────────────────────────────────────────────────────


class MediaStore:
    """Der Ordner medien/ mit Dateien nach Prüfsumme und der Merkliste."""

    # Ein Lock für alle MediaStore-Objekte im Programm: Erstellt der Nachtlauf
    # und gleichzeitig ein Abruf, schreiben sie nicht durcheinander in index.json.
    _lock = threading.Lock()

    def __init__(self, data_dir: Path) -> None:
        self.root = data_dir / "medien"
        self.index_path = self.root / "index.json"

    def file_for(self, ref: str) -> Path:
        """"c/ab12…" → medien/cover/ab12….jpg"""
        kind, name = ref.split("/")
        folder, ext = KINDS[kind]
        return self.root / folder / f"{name}.{ext}"

    def lookup(self, key: str) -> str | None:
        """Schon einmal gespeichert? Dann den Verweis zurückgeben."""
        with self._lock:
            ref = self._read_index().get(key)
        return ref if ref and self.file_for(ref).exists() else None

    def store(self, key: str, kind: str, data: bytes) -> str:
        """Datei speichern und in der Merkliste eintragen. Gibt den Verweis zurück."""
        ref = f"{kind}/{hashlib.sha256(data).hexdigest()[:32]}"
        path = self.file_for(ref)
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(".tmp")
            tmp.write_bytes(data)
            tmp.replace(path)
        with self._lock:
            index = self._read_index()  # neu lesen, falls ein anderer Lauf etwas eingetragen hat
            index[key] = ref
            self.root.mkdir(parents=True, exist_ok=True)
            tmp = self.index_path.with_suffix(".tmp")
            tmp.write_text(json.dumps(index, indent=1), encoding="utf-8")
            tmp.replace(self.index_path)
        return ref

    def _read_index(self) -> dict[str, str]:
        if not self.index_path.exists():
            return {}
        return json.loads(self.index_path.read_text(encoding="utf-8"))


# ── ffmpeg ───────────────────────────────────────────────────────────────────


def _ffmpeg(args: list[str], stdin: bytes | None = None) -> bytes:
    """ffmpeg ausführen und die Ausgabe (stdout) als Bytes zurückgeben.

    "-v error": nur Fehler melden. "pipe:1" als Ausgabe heißt: nicht in eine
    Datei schreiben, sondern direkt an uns zurückgeben.
    """
    result = subprocess.run(
        ["ffmpeg", "-v", "error", "-nostdin", *args],
        input=stdin,
        capture_output=True,
        timeout=120,
        check=False,
    )
    if result.returncode != 0 or not result.stdout:
        raise RuntimeError(f"ffmpeg: {result.stderr.decode(errors='replace').strip()[:300]}")
    return result.stdout


# Verkleinern auf höchstens 600 × 600, Seitenverhältnis bleibt, kleine Bilder
# werden nicht vergrößert. q:v 3 = gute JPEG-Qualität (1 = beste, 31 = schlechteste).
_JPEG_OUT = [
    "-frames:v", "1",
    "-vf", f"scale='min({COVER_SIZE},iw)':'min({COVER_SIZE},ih)':force_original_aspect_ratio=decrease",
    "-q:v", "3", "-f", "mjpeg", "pipe:1",
]


def cover_from_file(path: Path) -> bytes:
    """Das eingebettete Cover einer Musikdatei als verkleinertes JPEG."""
    # -map 0:v:0 = das erste Bild in der Datei, -an = ohne Ton
    return _ffmpeg(["-i", str(path), "-map", "0:v:0", "-an", *_JPEG_OUT])


def shrink_image(data: bytes) -> bytes:
    """Ein heruntergeladenes Bild (JPEG, PNG …) als verkleinertes JPEG."""
    return _ffmpeg(["-i", "pipe:0", *_JPEG_OUT], stdin=data)


def preview_from_file(path: Path, duration: float) -> bytes:
    """30 Sekunden aus der eigenen Datei als MP3, mit 1 s Ein- und Ausblenden.

    Start bei 30 % des Songs: Das Intro ist oft leise, die Mitte meist der Kern.
    """
    length = min(PREVIEW_SECONDS, duration)
    start = max(0.0, min(duration * 0.3, duration - length))
    fades = f"afade=t=in:d=1,afade=t=out:st={max(0.0, length - 1):.2f}:d=1"
    return _ffmpeg([
        "-ss", f"{start:.2f}", "-t", f"{length:.2f}", "-i", str(path),
        "-vn", "-af", fades, "-c:a", "libmp3lame", "-b:a", "128k", "-f", "mp3", "pipe:1",
    ])


# ── Deezer ───────────────────────────────────────────────────────────────────


def http_client() -> httpx.Client:
    """Der Client für Anfragen ins Internet. Tests ersetzen ihn durch eine Attrappe."""
    return httpx.Client(timeout=20, follow_redirects=True)


class Deezer:
    """Die öffentliche Deezer-Schnittstelle, ohne Anmeldung."""

    def __init__(self, http: httpx.Client) -> None:
        self.http = http

    def _get(self, path: str, **params: str | int) -> dict:
        time.sleep(DEEZER_PAUSE)
        response = self.http.get(f"{DEEZER_API}{path}", params=params)
        response.raise_for_status()
        return response.json()

    def preview(self, isrc: str) -> bytes | None:
        """Deezers 30-Sekunden-Vorschau zu einer Aufnahme, gefunden über den ISRC."""
        track = self._get(f"/track/isrc:{isrc}")
        url = track.get("preview")  # bei unbekanntem ISRC: {"error": …}, kein "preview"
        if not url:
            return None
        # Der Link läuft nach kurzer Zeit ab, deshalb sofort herunterladen.
        audio = self.http.get(url)
        audio.raise_for_status()
        return audio.content

    def artist_image_url(self, name: str) -> str | None:
        """Bild-Link eines Künstlers, nur bei genau passendem Namen."""
        result = self._get("/search/artist", q=name, limit=5)
        for artist in result.get("data", []):
            url = artist.get("picture_xl") or ""
            # normalize_genre taugt auch für Namen: "Bonez MC" = "bonez-mc".
            # Künstler ohne Bild haben einen Platzhalter mit leerem Bildnamen: …/artist//…
            if normalize_genre(artist.get("name", "")) == normalize_genre(name) and "/artist//" not in url:
                return url
        return None


# ── Alles zusammen ───────────────────────────────────────────────────────────


@dataclass
class MediaReport:
    """Was eingesammelt wurde, für die Ausgabe auf der Befehlszeile."""

    covers: int = 0
    artist_images: int = 0
    previews_deezer: int = 0
    previews_file: int = 0
    reused: int = 0  # schon vorhanden (Merkliste), nicht neu geholt
    missing: int = 0  # gewollt, aber nicht bekommen (siehe Log)

    def __str__(self) -> str:
        return (
            f"{self.covers} Cover, {self.artist_images} Künstlerbilder, "
            f"{self.previews_deezer} Hörproben von Deezer, {self.previews_file} aus Dateien, "
            f"{self.reused} wiederverwendet, {self.missing} fehlen"
        )


def attach_media(db: navidrome.sqlite3.Connection, snapshot: Snapshot, settings: Settings) -> MediaReport:
    """Sammelt die Medien für einen Schnappschuss ein und trägt die Verweise ein.

    Einzelne Fehler (Datei kaputt, Deezer nicht erreichbar …) werden ins Log
    geschrieben und übersprungen: Dann fehlt eben dieses eine Bild, aber der
    Schnappschuss entsteht trotzdem.
    """
    store = MediaStore(settings.data_dir)
    report = MediaReport()
    with http_client() as http:
        deezer = Deezer(http)
        _album_covers(db, snapshot, settings, store, report)
        _playlist_covers(db, snapshot, settings, store, http, report)
        _artist_images(db, snapshot, store, http, deezer, report)
        _previews(db, snapshot, settings, store, deezer, report)
    return report


def _album_covers(db, snapshot: Snapshot, settings: Settings, store: MediaStore, report: MediaReport) -> None:
    wanted = selection.albums_needing_covers(snapshot)
    infos = navidrome.albums(db, [snapshot.albums[i].id for i in wanted])
    for index in wanted:
        album = snapshot.albums[index]
        key = f"album:{album.id}"
        album.cover = store.lookup(key)
        if album.cover:
            report.reused += 1
            continue
        info = infos.get(album.id)
        try:
            if info is None or info.art_path is None:
                raise LookupError("Navidrome kennt keine Datei mit Cover")
            album.cover = store.store(key, "c", cover_from_file(settings.music_dir / info.art_path))
            report.covers += 1
        except Exception as error:
            log.warning("Cover für Album %r fehlt: %s", album.name, error)
            report.missing += 1


def _playlist_covers(db, snapshot: Snapshot, settings: Settings, store: MediaStore, http: httpx.Client, report: MediaReport) -> None:
    """Eigene Playlist-Bilder aus Navidrome. Ohne eigenes Bild zeigt das
    Frontend eine Collage aus den Album-Covern."""
    infos = {p.id: p for p in navidrome.playlists(db, snapshot.user_id)}
    # Hochgeladene Bilder legt Navidrome neben seiner Datenbank ab
    folder = settings.navidrome_db.parent / "artwork" / "playlist"
    for playlist in snapshot.playlists:
        info = infos.get(playlist.id)
        if info is None or not (info.image_file or info.image_url):
            continue
        # Der Name enthält Navidromes Dateinamen bzw. den Link: Ein neues Bild wird neu geholt.
        key = f"playlist:{playlist.id}:{info.image_file or info.image_url}"
        playlist.cover = store.lookup(key)
        if playlist.cover:
            report.reused += 1
            continue
        try:
            if info.image_file:
                data = (folder / Path(info.image_file).name).read_bytes()
            else:
                response = http.get(info.image_url)
                response.raise_for_status()
                data = response.content
            playlist.cover = store.store(key, "c", shrink_image(data))
            report.covers += 1
        except Exception as error:
            log.warning("Bild für Playlist %r fehlt: %s", playlist.name, error)
            report.missing += 1


def _artist_images(db, snapshot: Snapshot, store: MediaStore, http: httpx.Client, deezer: Deezer, report: MediaReport) -> None:
    wanted = selection.artists_needing_images(snapshot)
    known_urls = navidrome.artist_image_urls(db, [snapshot.artists[i].id for i in wanted])
    for index in wanted:
        artist = snapshot.artists[index]
        key = f"artist:{artist.id}"
        artist.image = store.lookup(key)
        if artist.image:
            report.reused += 1
            continue
        try:
            url = known_urls.get(artist.id) or deezer.artist_image_url(artist.name)
            if url is None:
                raise LookupError("weder Navidrome noch Deezer haben ein Bild")
            response = http.get(url)
            response.raise_for_status()
            artist.image = store.store(key, "c", shrink_image(response.content))
            report.artist_images += 1
        except Exception as error:
            log.warning("Bild für Künstler %r fehlt: %s", artist.name, error)
            report.missing += 1


def _previews(db, snapshot: Snapshot, settings: Settings, store: MediaStore, deezer: Deezer, report: MediaReport) -> None:
    wanted = selection.songs_needing_previews(snapshot)
    files = navidrome.media_files(db, [snapshot.music.songs[i].id for i in wanted])
    for index in wanted:
        song = snapshot.music.songs[index]
        key = f"preview:{song.id}"
        song.preview = store.lookup(key)
        if song.preview:
            report.reused += 1
            continue
        file = files.get(song.id)
        if file is None:
            report.missing += 1
            continue

        # 1. Versuch: Deezer über den ISRC. Klappt das nicht, ist das kein Fehler: Dann schneiden wir selbst.
        audio = None
        if file.isrc:
            try:
                audio = deezer.preview(file.isrc)
            except httpx.HTTPError as error:
                log.info("Deezer-Vorschau für %r nicht geladen: %s", song.title, error)
        if audio is not None:
            report.previews_deezer += 1

        # 2. Versuch: 30 Sekunden aus der eigenen Datei.
        try:
            if audio is None:
                audio = preview_from_file(settings.music_dir / file.path, file.duration)
                report.previews_file += 1
            song.preview = store.store(key, "a", audio)
        except Exception as error:
            log.warning("Hörprobe für %r fehlt: %s", song.title, error)
            report.missing += 1