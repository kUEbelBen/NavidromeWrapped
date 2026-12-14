"""Der Jahreslauf: nachts im Dezember und an Neujahr, mit Nachholen.

- 1. bis 31. Dezember, ab 3 Uhr: vorläufige Schnappschüsse des laufenden Jahres
- 1. Januar, ab 3 Uhr: endgültige Schnappschüsse des Vorjahres

Die Schleife merkt sich nichts im Speicher. Jede Stunde schaut sie in die
Dateien (@lauf.json), ob ein Lauf fällig ist. War der Pi aus, holt sie den
Lauf deshalb beim nächsten Start einfach nach.
"""

import asyncio
import logging
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from .config import Settings
from .jobs import last_run, run_year

log = logging.getLogger(__name__)

RUN_HOUR = 3  # Uhrzeit des Nachtlaufs (deutsche Zeit)


def due_years(now: datetime, data_dir: Path) -> list[int]:
    """Welche Jahre sind gerade fällig? Leer, wenn nichts zu tun ist.

    now muss in deutscher Zeit sein.
    """
    due = []
    before_run_hour = now.hour < RUN_HOUR

    # 1. Ist das Vorjahr schon endgültig? Fällig ab 1. Januar, 3 Uhr, und so
    #    lange, bis es geklappt hat (auch Tage oder Wochen später).
    new_years_night = now.month == 1 and now.day == 1 and before_run_hour
    previous = last_run(data_dir, now.year - 1)
    if not new_years_night and (previous is None or not previous[1]):
        due.append(now.year - 1)

    # 2. Im Dezember: Lief heute (ab 3 Uhr) schon der Nachtlauf?
    if now.month == 12 and not before_run_hour:
        current = last_run(data_dir, now.year)
        if current is None or current[0].astimezone(now.tzinfo).date() < now.date():
            due.append(now.year)
    return due


def run_due(settings: Settings, clock: Callable[[], datetime] = lambda: datetime.now(UTC)) -> list[int]:
    """Alle fälligen Läufe nacheinander erledigen. Gibt die versuchten Jahre zurück.

    Schlägt ein Lauf fehl, bleibt er fällig, und die Schleife versucht es zur
    nächsten vollen Stunde erneut.
    """
    years = due_years(clock().astimezone(ZoneInfo(settings.timezone)), settings.data_dir)
    for year in years:
        log.info("Jahreslauf %s beginnt", year)
        try:
            ok = run_year(settings, year, clock())
        except Exception:
            log.exception("Jahreslauf %s fehlgeschlagen", year)
            ok = False
        log.info("Jahreslauf %s %s", year, "fertig" if ok else "unvollständig, nächster Versuch in einer Stunde")
    return years


def seconds_until_next_hour(now: datetime) -> float:
    """Bis kurz nach der nächsten vollen Stunde (5 s Puffer)."""
    return 3600 - (now.minute * 60 + now.second + now.microsecond / 1e6) + 5


async def run_forever(settings: Settings) -> None:
    """Läuft, solange der Dienst läuft. Schläft fast immer."""
    while True:
        try:
            # Die eigentliche Arbeit läuft in einem eigenen Thread, damit der
            # Webserver währenddessen weiter Anfragen beantwortet.
            await asyncio.to_thread(run_due, settings)
        except Exception:
            # Ohne das würde ein einziger unerwarteter Fehler die Schleife für
            # immer beenden, und niemand würde es merken.
            log.exception("Jahreslauf: unerwarteter Fehler, nächster Versuch in einer Stunde")
        await asyncio.sleep(seconds_until_next_hour(datetime.now()))