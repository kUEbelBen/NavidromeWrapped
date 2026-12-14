"""Datenformat des Wrapped.

Diese Datei legt fest, wie ein Schnappschuss (eine JSON-Datei pro Benutzer
und Jahr) und der Server-Vergleich (server.json pro Jahr) aufgebaut sind.
Sie ist die einzige Stelle dafür: Das Backend prüft beim Schreiben und Lesen
gegen diese Modelle, das Frontend bekommt daraus seine TypeScript-Typen
(über die OpenAPI-Beschreibung, die FastAPI automatisch erzeugt).

Grundregel: Gespeichert werden Fakten (was wann gehört wurde), keine
Ergebnisse (Top-Listen, Genres-Rangliste …). Ausgewertet wird im Browser.
"""

from datetime import datetime
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

# Wird erhöht, wenn sich der Aufbau ändert. Alte Dateien behalten ihre Nummer,
# so weiß das Programm, wie es sie lesen muss.
SCHEMA_VERSION = 1


class Model(BaseModel):
    """Gemeinsame Basis für alle Modelle.

    Python schreibt Namen mit Unterstrich (song_count), JavaScript in
    camelCase (songCount). Der alias_generator übersetzt automatisch:
    In der JSON-Datei steht "songCount", im Python-Code heißt es song_count.
    populate_by_name erlaubt beim Erstellen in Python beide Schreibweisen.
    """

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        # In der Beschreibung fürs Frontend: Felder mit Standardwert sind trotzdem immer da (notfalls als null), also nicht "optional".
        json_schema_serialization_defaults_required=True
    )


# ── Kleine Bausteine ─────────────────────────────────────────────────────────

# Verweis auf eine gespeicherte Mediendatei: "c/<prüfsumme>" für Bilder
# (Cover, Künstlerfotos), "a/<prüfsumme>" für Hörproben.
# Annotated hängt eine Regel an einen Typ: Hier muss der Text zum Muster passen.
MediaRef = Annotated[str, Field(pattern=r"^[ca]/[0-9a-f]{16,64}$")]

# Eine Wiedergabe: (Nummer in der zugehörigen songs-Liste, Unix-Zeit in Sekunden).
# Als Paar statt als Objekt, weil es Tausende sind (halbe Dateigröße).
Play = tuple[int, int]

# Genau 12 Zahlen, eine pro Monat (Januar = erste).
Monthly = Annotated[list[int], Field(min_length=12, max_length=12)]


# ── Nachschlagetabellen ──────────────────────────────────────────────────────
# Jeder Song, jedes Album, jeder Künstler steht nur einmal in der Datei.
# Andere Stellen verweisen per Nummer darauf (0 = erster Eintrag der Liste).


class Song(Model):
    id: str  # Navidromes ID (media_file.id)
    title: str
    artists: list[int]  # Nummern in Snapshot.artists, der erste ist der Hauptkünstler
    album: int | None = None  # Nummer in Snapshot.albums
    year: int | None = None  # Erscheinungsjahr, None wenn unbekannt
    duration: float  # Länge in Sekunden
    genres: list[str] = []  # roh aus Navidrome; zusammengelegt wird erst im Browser
    cover: MediaRef | None = None  # eigenes Cover; fehlt es, gilt das des Albums
    preview: MediaRef | None = None  # 30-Sekunden-Hörprobe, nur für Songs aus der Story


class Album(Model):
    id: str  # Navidromes ID (album.id)
    name: str
    artists: list[int]  # Nummern in Snapshot.artists
    year: int | None = None
    song_count: int  # Songs dieses Albums in der Bibliothek (für die 70-%-Regel)
    release_type: str | None = None  # "single", "ep", "album", "compilation" …
    cover: MediaRef | None = None


class Artist(Model):
    id: str  # Navidromes ID (artist.id)
    name: str
    image: MediaRef | None = None


class Playlist(Model):
    id: str  # Navidromes ID (playlist.id)
    name: str
    cover: MediaRef | None = None
    song_count: int  # alle Songs der Playlist
    songs: list[int]  # nur die im Jahr gehörten, als Nummern in Snapshot.music.songs


class Listening(Model):
    """Wiedergaben und die zugehörigen Songs.

    Kommt zweimal vor: für Musik und für Hörspiele (gleicher Aufbau,
    getrennt, damit Hörspiele nie versehentlich in Musik-Karten landen).
    Die Nummern in plays zeigen auf die songs-Liste desselben Bereichs.
    """

    plays: list[Play] = []
    songs: list[Song] = []

    # Ein Validator ist eine eigene Prüfung, die Pydantic nach dem Einlesen
    # ausführt (mode="after": wenn alle Felder schon geprüft sind).
    # Er fängt kaputte Dateien ab, bevor das Frontend daran scheitert.
    @model_validator(mode="after")
    def plays_point_to_songs(self) -> Self:
        for song_index, _ in self.plays:
            _check_index(song_index, len(self.songs), "Wiedergabe → Song")
        return self


# ── Der Schnappschuss ────────────────────────────────────────────────────────


class Snapshot(Model):
    """Ein Benutzer, ein Jahr. Gespeichert als wrapped-daten/<jahr>/<benutzer>.json."""

    version: Literal[1] = SCHEMA_VERSION
    user_id: str  # Navidromes ID (user.id), für den Server-Vergleich
    user: str  # Anzeigename, z. B. "Ben"
    year: int
    final: bool  # False = vorläufig (Dezember-Vorschau), True = eingefroren
    created_at: datetime
    timezone: str = "Europe/Berlin"  # damit der Browser Uhrzeiten richtig anzeigt

    # Field(default_factory=…) erzeugt für jeden Schnappschuss ein eigenes,
    # leeres Objekt, statt dass sich alle eines teilen.
    music: Listening = Field(default_factory=Listening)
    audiobooks: Listening = Field(default_factory=Listening)

    albums: list[Album] = []  # gemeinsam für Musik und Hörspiele
    artists: list[Artist] = []  # gemeinsam für Musik und Hörspiele
    playlists: list[Playlist] = []  # nur die eigenen

    @model_validator(mode="after")
    def references_exist(self) -> Self:
        """Zeigt jede Nummer auf einen Eintrag, den es wirklich gibt?"""
        for song in self.music.songs + self.audiobooks.songs:
            if song.album is not None:
                _check_index(song.album, len(self.albums), f"Song {song.title!r} → Album")
            for artist in song.artists:
                _check_index(artist, len(self.artists), f"Song {song.title!r} → Künstler")
        for album in self.albums:
            for artist in album.artists:
                _check_index(artist, len(self.artists), f"Album {album.name!r} → Künstler")
        for playlist in self.playlists:
            for song_index in playlist.songs:
                _check_index(song_index, len(self.music.songs), f"Playlist {playlist.name!r} → Song")
        return self


# ── Server-Vergleich ─────────────────────────────────────────────────────────


class ServerListener(Model):
    user_id: str  # Navidromes ID (user.id)
    plays: Monthly  # Musik-Wiedergaben pro Monat, ohne Hörspiele
    minutes: Monthly  # gehörte Minuten pro Monat (volle Songlänge), ohne Hörspiele


class ServerStats(Model):
    """Alle Hörer eines Jahres. Gespeichert als wrapped-daten/<jahr>/server.json.

    Enthält echte Benutzer-IDs und geht deshalb NIE direkt an den Browser.
    """

    version: Literal[1] = SCHEMA_VERSION
    year: int
    final: bool
    created_at: datetime
    listeners: list[ServerListener]


class ComparisonEntry(Model):
    """Was die API jedem Benutzer vom Server-Vergleich schickt."""

    label: str  # "Du" für einen selbst, sonst "Hörer A", "Hörer B" …
    me: bool
    plays: Monthly
    minutes: Monthly


# ── Hilfsfunktion ────────────────────────────────────────────────────────────


def _check_index(index: int, length: int, what: str) -> None:
    """Fehler, wenn index nicht zwischen 0 und length - 1 liegt."""
    if not 0 <= index < length:
        allowed = f"nur 0 bis {length - 1}" if length else "die Liste ist leer"
        raise ValueError(f"{what}: Nummer {index} gibt es nicht ({allowed})")


# ── Ausprobieren: python -m wrapped.schema ───────────────────────────────────

if __name__ == "__main__":
    from datetime import UTC

    from pydantic import ValidationError

    example = Snapshot(
        user_id="u1",
        user="Ben",
        year=2027,
        final=False,
        created_at=datetime.now(UTC),
        music=Listening(
            songs=[
                Song(id="s1", title="DNA", artists=[0], album=0, year=2026,
                     duration=182.4, genres=["Hip-Hop", "Rap"]),
            ],
            plays=[(0, 1798810867), (0, 1798897300)],
        ),
        albums=[Album(id="al1", name="DNA", artists=[0], year=2026,
                      song_count=1, release_type="single")],
        artists=[Artist(id="ar1", name="Huebi")],
    )
    # by_alias=True: Namen in camelCase schreiben, so wie in der Datei.
    print(example.model_dump_json(by_alias=True, indent=2))

    # Absichtlich kaputt: Die Wiedergabe zeigt auf Song 5, den es nicht gibt.
    try:
        Listening(songs=[], plays=[(5, 1798810867)])
    except ValidationError as error:
        print("\nWie erwartet abgelehnt:\n", error)