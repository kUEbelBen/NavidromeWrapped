"""Grobe Ranglisten, um zu entscheiden, welche Medien ein Schnappschuss braucht.

Die eigentliche Auswertung (Top-Listen, Genres …) macht das Frontend. Das
Backend muss aber schon beim Erstellen wissen, welche Cover und Hörproben die
Karten später zeigen. Dafür reichen einfache Ranglisten nach Wiedergaben.
Lieber etwas zu viel einsammeln als zu wenig: Was fehlt, lässt sich bei einem
eingefrorenen Schnappschuss nicht nachholen.
"""

from collections import Counter, defaultdict
from datetime import datetime
from zoneinfo import ZoneInfo

from .schema import Snapshot
from .snapshot import normalize_genre

# Wie viel eingesammelt wird
TOP_ALBUMS = 20
TOP_ARTISTS = 20
COVERS_PER_PLAYLIST = 4  # für die Collage: verschiedene Alben der meistgehörten Songs
TOP_SONGS_FOR_PREVIEWS = 20
TOP_ARTISTS_FOR_PREVIEWS = 5
TOP_GENRES_FOR_PREVIEWS = 5
SONGS_PER_GENRE = 3
TOP_INTROS_FOR_PREVIEWS = 3  # Intro-Songs: womit Hör-Sessions am häufigsten begannen
TOP_PLAYLISTS_FOR_PREVIEWS = 5
TOP_ALBUMS_FOR_PREVIEWS = 10  # Alben-Karten: der meistgehörte Song des Albums
SONGS_PER_MONTH = 3  # Buch-Karte: der Song des stärksten Monats
SONGS_OF_PEAK_DAY = 3  # Minuten-Karten: der Song deines Spitzentags
SESSION_GAP = 30 * 60  # ab 30 Minuten Stille beginnt eine neue Session (wie im Frontend)


def _ranked(counts: Counter[int]) -> list[int]:
    """Nummern nach Anzahl sortiert, die meisten zuerst.

    Bei Gleichstand gewinnt die kleinere Nummer, also der früher zuerst gehörte
    Song. So kommt bei jedem Lauf dieselbe Reihenfolge heraus.
    """
    return sorted(counts, key=lambda index: (-counts[index], index))


def song_ranking(snapshot: Snapshot) -> list[int]:
    """Musik-Songs (Nummern in music.songs), meistgehörte zuerst."""
    return _ranked(Counter(index for index, _ in snapshot.music.plays))


def album_ranking(snapshot: Snapshot) -> list[int]:
    songs = snapshot.music.songs
    counts = Counter(
        songs[index].album for index, _ in snapshot.music.plays if songs[index].album is not None
    )
    return _ranked(counts)


def artist_ranking(snapshot: Snapshot) -> list[int]:
    """Künstler nach gewichteten Wiedergaben: Bei 3 Künstlern bekommt jeder ⅓."""
    weights: Counter[int] = Counter()
    songs = snapshot.music.songs
    for index, _ in snapshot.music.plays:
        artists = songs[index].artists
        for artist in artists:
            weights[artist] += 1 / len(artists)
    return _ranked(weights)


def songs_by_genre(snapshot: Snapshot) -> dict[str, list[int]]:
    """Genres nach anteiligen Wiedergaben (Top-Genre zuerst), mit ihren Songs (meistgehörte zuerst)."""
    songs = snapshot.music.songs
    weights: Counter[str] = Counter()
    for index, _ in snapshot.music.plays:
        genres = {normalize_genre(g) for g in songs[index].genres}
        for genre in genres:
            weights[genre] += 1 / len(genres)

    by_genre: dict[str, list[int]] = {genre: [] for genre in sorted(weights, key=lambda g: -weights[g])}
    for index in song_ranking(snapshot):
        for genre in {normalize_genre(g) for g in songs[index].genres}:
            by_genre[genre].append(index)
    return by_genre


def intro_ranking(snapshot: Snapshot) -> list[int]:
    """Songs, mit denen Hör-Sessions begannen, die häufigsten zuerst."""
    starts: Counter[int] = Counter()
    last: int | None = None
    for index, time in sorted(snapshot.music.plays, key=lambda play: play[1]):
        if last is None or time - last >= SESSION_GAP:
            starts[index] += 1
        last = time
    return _ranked(starts)


def playlist_lead_songs(snapshot: Snapshot) -> list[int]:
    """Der meistgehörte Song jeder Playlist, meistgehörte Playlists zuerst."""
    counts = Counter(index for index, _ in snapshot.music.plays)
    ranked = sorted(snapshot.playlists, key=lambda p: -sum(counts[i] for i in p.songs))
    return [max(p.songs, key=lambda i: (counts[i], -i)) for p in ranked if p.songs]


def playlist_cover_albums(snapshot: Snapshot, songs: list[int]) -> list[int]:
    """Die Alben für die Collage einer Playlist: verschiedene Alben ihrer
    gehörten Songs, meistgehörte zuerst. Das Frontend wählt genauso aus."""
    counts = Counter(index for index, _ in snapshot.music.plays)
    heard = sorted({i for i in songs if counts[i]}, key=lambda i: (-counts[i], i))
    albums = [snapshot.music.songs[i].album for i in heard]
    return [a for a in dict.fromkeys(albums) if a is not None][:COVERS_PER_PLAYLIST]


def album_lead_songs(snapshot: Snapshot) -> list[int]:
    """Der meistgehörte Song jedes Albums, meistgehörte Alben zuerst."""
    ranking = song_ranking(snapshot)
    songs = snapshot.music.songs
    lead: dict[int, int] = {}
    for i in ranking:
        album = songs[i].album
        if album is not None and album not in lead:
            lead[album] = i
    return [lead[a] for a in album_ranking(snapshot) if a in lead]


def songs_by_month_and_peak_day(snapshot: Snapshot) -> tuple[list[list[int]], list[int]]:
    """Pro Monat die meistgehörten Songs, dazu die des Tages mit den meisten
    Minuten. Gezählt wird in der Zeitzone des Schnappschusses, wie im Frontend."""
    zone = ZoneInfo(snapshot.timezone)
    songs = snapshot.music.songs
    months: list[Counter[int]] = [Counter() for _ in range(12)]
    days: defaultdict[tuple[int, int], Counter[int]] = defaultdict(Counter)
    day_seconds: Counter[tuple[int, int]] = Counter()
    for index, time in snapshot.music.plays:
        at = datetime.fromtimestamp(time, zone)
        months[at.month - 1][index] += 1
        days[(at.month, at.day)][index] += 1
        day_seconds[(at.month, at.day)] += songs[index].duration
    by_month = [_ranked(c) for c in months]
    peak = _ranked(days[day_seconds.most_common(1)[0][0]]) if day_seconds else []
    return by_month, peak


# ── Was wird eingesammelt? ───────────────────────────────────────────────────


def albums_needing_covers(snapshot: Snapshot) -> list[int]:
    songs = snapshot.music.songs
    wanted: list[int | None] = []
    # Cover für jeden gehörten Song: Auch Listen wie "ältester Song" oder die
    # Detailansichten zeigen Songs weit hinten in der Rangliste. Gleiche Bilder
    # liegen nur einmal auf der Platte, bekannte werden wiederverwendet.
    wanted += [songs[i].album for i in song_ranking(snapshot)]
    wanted += album_ranking(snapshot)[:TOP_ALBUMS]
    for playlist in snapshot.playlists:
        wanted += playlist_cover_albums(snapshot, playlist.songs)
    if snapshot.audiobooks.songs:  # für eine spätere Hörspiel-Karte: das meistgehörte
        top = Counter(index for index, _ in snapshot.audiobooks.plays).most_common(1)[0][0]
        wanted.append(snapshot.audiobooks.songs[top].album)
    # dict.fromkeys: doppelte entfernen, Reihenfolge behalten
    return [album for album in dict.fromkeys(wanted) if album is not None]


def artists_needing_images(snapshot: Snapshot) -> list[int]:
    return artist_ranking(snapshot)[:TOP_ARTISTS]


def songs_needing_previews(snapshot: Snapshot) -> list[int]:
    """Songs, die in der Story spielen könnten (Nummern in music.songs)."""
    if not snapshot.music.plays:
        return []
    ranking = song_ranking(snapshot)
    songs = snapshot.music.songs

    wanted = [snapshot.music.plays[0][0]]  # der erste Song des Jahres
    wanted += ranking[:TOP_SONGS_FOR_PREVIEWS]
    for artist in artist_ranking(snapshot)[:TOP_ARTISTS_FOR_PREVIEWS]:
        wanted.append(next(i for i in ranking if artist in songs[i].artists))
    for genre_songs in list(songs_by_genre(snapshot).values())[:TOP_GENRES_FOR_PREVIEWS]:
        wanted += genre_songs[:SONGS_PER_GENRE]
    wanted += intro_ranking(snapshot)[:TOP_INTROS_FOR_PREVIEWS]
    wanted += playlist_lead_songs(snapshot)[:TOP_PLAYLISTS_FOR_PREVIEWS]
    wanted += album_lead_songs(snapshot)[:TOP_ALBUMS_FOR_PREVIEWS]
    by_month, peak_day = songs_by_month_and_peak_day(snapshot)
    for month in by_month:
        wanted += month[:SONGS_PER_MONTH]
    wanted += peak_day[:SONGS_OF_PEAK_DAY]
    return list(dict.fromkeys(wanted))