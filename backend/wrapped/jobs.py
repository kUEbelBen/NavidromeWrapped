"""Schnappschüsse erstellen: für ein ganzes Jahr oder auf Abruf für einen Benutzer.

Jahreslauf (run_year): alle Benutzer eines Jahres, plus Server-Vergleich.
Benutzen der Nachtlauf (schedule.py) und der Befehl "python -m wrapped snapshot".

Auf Abruf (SnapshotJobs): Öffnet jemand ein Jahr, für das es noch keinen
Schnappschuss gibt, antwortet die API sofort mit "wird erstellt" (HTTP 202) und
erstellt ihn danach. Die Seite fragt alle paar Sekunden nach, bis er da ist.
So muss die Seite nicht auf eine lange Erstellung warten.
"""

import json
import logging
import threading
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path

from . import navidrome
from .comparison import build_server_stats, server_stats_path, write_server_stats
from .config import Settings
from .media import attach_media
from .snapshot import build_snapshot, is_final_on_disk, period, snapshot_path, write_snapshot

log = logging.getLogger(__name__)

# Zustände eines Auftrags
RUNNING = "running"  # wird gerade erstellt
DONE = "done"  # fertig, die Datei liegt bereit
EMPTY = "empty"  # keine Wiedergaben in diesem Jahr, es gibt nichts zu erstellen
FAILED = "failed"  # Fehler, beim nächsten Abruf wird es erneut versucht

# Immer nur eine Erstellung gleichzeitig. Sonst könnten Nachtlauf und ein Abruf
# aus dem Browser gleichzeitig dieselben Dateien schreiben. Wer zu spät kommt,
# wartet kurz; der Browser fragt ohnehin alle paar Sekunden nach.
RUN_LOCK = threading.Lock()


# ── Jahreslauf ───────────────────────────────────────────────────────────────


def run_marker_path(data_dir: Path, year: int) -> Path:
    """wrapped-daten/2027/@lauf.json: wann der letzte vollständige Lauf war."""
    return data_dir / str(year) / "@lauf.json"


def last_run(data_dir: Path, year: int) -> tuple[datetime, bool] | None:
    """(Zeitpunkt, endgültig?) des letzten vollständigen Laufs, oder None."""
    path = run_marker_path(data_dir, year)
    if not path.exists():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    return datetime.fromisoformat(data["ranAt"]), data["final"]


def _write_run_marker(data_dir: Path, year: int, now: datetime, final: bool) -> None:
    path = run_marker_path(data_dir, year)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps({"ranAt": now.isoformat(), "final": final}), encoding="utf-8")
    tmp.replace(path)


def run_year(
    settings: Settings,
    year: int,
    now: datetime,
    only_user: str | None = None,
    out: Callable[[str], None] = log.info,
) -> bool:
    """Schnappschüsse eines Jahres für alle Benutzer (oder nur einen) plus Server-Vergleich.

    out bekommt jede Meldung: auf der Befehlszeile print, im Dienst das Log.
    Gibt True zurück, wenn alles geklappt hat. Nur dann wird der Lauf (für
    alle Benutzer) in @lauf.json vermerkt, sonst versucht ihn der Nachtlauf
    eine Stunde später erneut.
    """
    ok = True
    with RUN_LOCK, navidrome.open_copy(settings.navidrome_db) as db:
        if only_user:
            user = navidrome.find_user(db, only_user)
            if user is None:
                raise LookupError(f"Benutzer {only_user!r} gibt es in Navidrome nicht.")
            users = [user]
        else:
            users = navidrome.all_users(db)

        for user in users:
            try:
                _run_user(db, settings, user, year, now, out)
            except Exception:
                # Ein Benutzer mit Fehler hält die anderen nicht auf.
                log.exception("Schnappschuss %s für %s fehlgeschlagen", year, user.name)
                ok = False

        # Server-Vergleich: aus derselben Datenbank-Kopie, damit er zu den
        # Schnappschüssen passt. Kostet nur Millisekunden.
        stats = build_server_stats(db, year, settings.timezone, now)
        if not stats.listeners:
            pass
        elif is_final_on_disk(server_stats_path(settings.data_dir, year)):
            out("Server-Vergleich: endgültig, übersprungen")
        else:
            path = write_server_stats(stats, settings.data_dir)
            out(f"Server-Vergleich: {len(stats.listeners)} Hörer → {path}")

    if ok and only_user is None:
        _write_run_marker(settings.data_dir, year, now, final=period(year, settings.timezone, now)[2])
    return ok


def _run_user(db, settings: Settings, user: navidrome.User, year: int, now: datetime, out: Callable[[str], None]) -> None:
    snapshot = build_snapshot(db, user, year, settings.timezone, now)
    if not snapshot.music.plays and not snapshot.audiobooks.plays:
        # Sonst entstünde z. B. für ein vergangenes Jahr ein leerer,
        # endgültiger Schnappschuss, der nie mehr ersetzt würde.
        out(f"{user.name}: keine Wiedergaben in {year}, übersprungen")
        return
    # Schon vorher prüfen, damit nicht umsonst Medien eingesammelt werden.
    if is_final_on_disk(snapshot_path(settings.data_dir, year, user.name)):
        out(f"{user.name}: endgültig, übersprungen")
        return

    report = attach_media(db, snapshot, settings)
    path = write_snapshot(snapshot, settings.data_dir)
    state = "endgültig" if snapshot.final else "vorläufig"
    out(
        f"{user.name}: {len(snapshot.music.plays)} Wiedergaben, {len(snapshot.music.songs)} Songs, "
        f"{len(snapshot.audiobooks.plays)} Hörspiel-Wiedergaben ({state}) → {path}"
    )
    out(f"  Medien: {report}")


# ── Auf Abruf ────────────────────────────────────────────────────────────────


def create_snapshot(settings: Settings, user_name: str, year: int, now: datetime) -> bool:
    """Erstellt den Schnappschuss eines Benutzers. False, wenn es nichts zu erstellen gibt.

    Fehlt der Server-Vergleich des Jahres, entsteht er gleich mit.
    """
    with RUN_LOCK, navidrome.open_copy(settings.navidrome_db) as db:
        user = navidrome.find_user(db, user_name)
        if user is None:
            return False
        snapshot = build_snapshot(db, user, year, settings.timezone, now)
        if not snapshot.music.plays and not snapshot.audiobooks.plays:
            return False
        attach_media(db, snapshot, settings)
        write_snapshot(snapshot, settings.data_dir)

        if not server_stats_path(settings.data_dir, year).exists():
            stats = build_server_stats(db, year, settings.timezone, now)
            if stats.listeners:
                write_server_stats(stats, settings.data_dir)
    return True


class SnapshotJobs:
    """Merkt sich, welche Schnappschüsse gerade entstehen.

    Fragt die Seite alle paar Sekunden nach, darf nicht jedes Mal ein neuer
    Auftrag starten. Die Aufträge laufen in eigenen Threads (gleichzeitig zum
    Webserver), deshalb schützt ein Lock die gemeinsame Liste: Es kann immer
    nur ein Thread gleichzeitig hineinschauen oder sie ändern.
    """

    def __init__(self, settings: Settings, clock: Callable[[], datetime] = lambda: datetime.now(UTC)) -> None:
        self.settings = settings
        self.clock = clock  # liefert "jetzt"; Tests setzen hier eine feste Zeit ein
        self._lock = threading.Lock()
        self._states: dict[tuple[str, int], str] = {}

    def state(self, user_name: str, year: int) -> str | None:
        with self._lock:
            return self._states.get((user_name, year))

    def try_start(self, user_name: str, year: int) -> bool:
        """Als "läuft" markieren. False, wenn der Auftrag schon läuft."""
        with self._lock:
            if self._states.get((user_name, year)) == RUNNING:
                return False
            self._states[(user_name, year)] = RUNNING
            return True

    def run(self, user_name: str, year: int) -> None:
        """Die eigentliche Arbeit. Läuft im Hintergrund, nach der Antwort an den Browser."""
        try:
            created = create_snapshot(self.settings, user_name, year, self.clock())
            state = DONE if created else EMPTY
        except Exception:
            # Ins Log schreiben (mit allen Details), aber den Dienst nicht abstürzen lassen.
            log.exception("Schnappschuss %s für %s fehlgeschlagen", year, user_name)
            state = FAILED
        with self._lock:
            self._states[(user_name, year)] = state