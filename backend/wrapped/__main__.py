"""Befehlszeile: python -m wrapped <befehl> …

python -m wrapped startet genau diese Datei (__main__.py eines Pakets).
"""

import argparse
import logging
from datetime import UTC, datetime

from .config import load_settings
from .jobs import run_year
from .schedule import run_due


def main(argv: list[str] | None = None) -> int:
    # argparse liest die Befehlszeile und erzeugt automatisch eine Hilfe
    # (python -m wrapped --help, python -m wrapped snapshot --help).
    parser = argparse.ArgumentParser(prog="python -m wrapped", description="Navidrome Wrapped")
    commands = parser.add_subparsers(dest="command", required=True)

    snap = commands.add_parser("snapshot", help="Schnappschüsse für ein Jahr erstellen")
    snap.add_argument("year", type=int, help="z. B. 2027")
    snap.add_argument("--user", help="nur dieser Benutzer (Standard: alle)")

    commands.add_parser("nightly", help="fällige Jahresläufe jetzt erledigen (wie nachts um 3)")

    args = parser.parse_args(argv)
    settings = load_settings()

    # Meldungen lesbar auf der Befehlszeile ausgeben.
    logging.basicConfig(level=logging.WARNING, format="  %(levelname)s: %(message)s")
    logging.getLogger("wrapped").setLevel(logging.INFO)

    if args.command == "snapshot":
        try:
            ok = run_year(settings, args.year, datetime.now(UTC), only_user=args.user, out=print)
        except LookupError as error:
            print(error)
            return 1
        return 0 if ok else 1

    if args.command == "nightly":
        years = run_due(settings)
        if not years:
            print("Nichts fällig.")
    return 0


if __name__ == "__main__":
    # Der Rückgabewert wird zum Exit-Code (0 = alles gut).
    raise SystemExit(main())