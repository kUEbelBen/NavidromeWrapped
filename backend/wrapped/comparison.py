"""Server-Vergleich: Musik-Wiedergaben pro Monat für alle Hörer eines Jahres.

Kommt direkt aus der Tabelle scrobbles, braucht also keine Schnappschüsse der
anderen Benutzer. Gespeichert wird er als <jahr>/@server.json mit echten
Benutzer-IDs. An den Browser geht er nur anonymisiert.
"""

from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from . import navidrome
from .schema import ComparisonEntry, ServerListener, ServerStats
from .snapshot import is_audiobook, period, save_json


def build_server_stats(db: navidrome.sqlite3.Connection, year: int, timezone: str, now: datetime) -> ServerStats:
    # Derselbe Zeitraum wie bei den Schnappschüssen (vorläufig: bis gestern).
    start, end, final = period(year, timezone, now)
    zone = ZoneInfo(timezone)

    plays: dict[str, list[int]] = {}  # user_id → 12 Zähler
    seconds: dict[str, list[float]] = {}  # user_id → 12 Summen in Sekunden
    for user_id, time, duration, genres in navidrome.all_plays(db, start, end):
        if is_audiobook(genres):
            continue
        month = datetime.fromtimestamp(time, zone).month - 1  # 0 = Januar … 11 = Dezember
        # setdefault legt beim ersten Treffer eines Benutzers 12 Nullen an
        # und gibt danach immer dieselbe Liste zurück.
        plays.setdefault(user_id, [0] * 12)[month] += 1
        seconds.setdefault(user_id, [0.0] * 12)[month] += duration

    # Wer im Jahr nichts gehört hat, taucht gar nicht erst auf und zählt
    # damit auch nicht bei "Platz 2 von 4" mit.
    return ServerStats(
        year=year,
        final=final,
        created_at=now,
        listeners=[
            # Erst ganz am Ende in Minuten umrechnen und runden, sonst summieren sich die Rundungsfehler jeder einzelnen Wiedergabe.
            ServerListener(user_id=u, plays=plays[u], minutes=[round(s / 60) for s in seconds[u]])
            for u in plays
        ],
    )


def server_stats_path(data_dir: Path, year: int) -> Path:
    """wrapped-daten/2027/@server.json.

    Das @ kann in keinem Benutzer-Dateinamen vorkommen (snapshot_path ersetzt
    es durch "_"). So kann ein Benutzer namens "server" die Datei nie überschreiben.
    """
    return data_dir / str(year) / "@server.json"


def write_server_stats(stats: ServerStats, data_dir: Path) -> Path:
    path = server_stats_path(data_dir, stats.year)
    save_json(path, stats)
    return path


def anonymize(stats: ServerStats, my_user_id: str) -> list[ComparisonEntry]:
    """Der Server-Vergleich so, wie ihn ein Benutzer sehen darf.

    Sortiert nach Minuten, die meisten zuerst. Man selbst heißt "Du", alle
    anderen "Hörer A", "Hörer B" … in dieser Reihenfolge. Benutzer-IDs und
    Namen der anderen verlassen den Server nie.
    """
    ranked = sorted(stats.listeners, key=lambda listener: sum(listener.minutes), reverse=True)
    result = []
    others = 0
    for listener in ranked:
        me = listener.user_id == my_user_id
        if me:
            label = "Du"
        else:
            # A bis Z, danach einfach Zahlen (bei mehr als 26 Hörern)
            label = f"Hörer {chr(ord('A') + others) if others < 26 else others + 1}"
            others += 1
        result.append(
            ComparisonEntry(label=label, me=me, plays=listener.plays, minutes=listener.minutes)
        )
    return result