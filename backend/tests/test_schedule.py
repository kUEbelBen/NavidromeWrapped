"""Tests für den Jahreslauf: Wann ist was fällig, und was entsteht dabei?"""

import asyncio
import json
from datetime import datetime
from pathlib import Path

import pytest

from wrapped import jobs, schedule
from wrapped.config import Settings
from wrapped.jobs import last_run, run_marker_path, run_year
from wrapped.schedule import due_years, run_due, seconds_until_next_hour

from .conftest import BERLIN, FakeNavidrome


def at(text: str) -> datetime:
    """"2026-12-11 16:00" → dieser Zeitpunkt in deutscher Zeit."""
    return datetime.strptime(text, "%Y-%m-%d %H:%M").replace(tzinfo=BERLIN)


def mark(data_dir: Path, year: int, when: str, final: bool) -> None:
    """So tun, als hätte ein Lauf stattgefunden."""
    path = run_marker_path(data_dir, year)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"ranAt": at(when).isoformat(), "final": final}))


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


# ── Wann ist was fällig? ─────────────────────────────────────────────────────


def test_first_start_does_previous_year_first_then_december(tmp_path: Path) -> None:
    assert due_years(at("2026-12-11 16:00"), tmp_path) == [2025, 2026]


def test_december_night_run_once_per_day(tmp_path: Path) -> None:
    mark(tmp_path, 2025, "2026-01-01 03:00", final=True)

    assert due_years(at("2026-12-11 02:59"), tmp_path) == []  # vor 3 Uhr nicht
    assert due_years(at("2026-12-11 03:00"), tmp_path) == [2026]

    mark(tmp_path, 2026, "2026-12-11 03:01", final=False)
    assert due_years(at("2026-12-11 23:00"), tmp_path) == []  # heute schon gelaufen
    assert due_years(at("2026-12-12 03:00"), tmp_path) == [2026]  # morgen wieder


def test_nothing_happens_outside_december(tmp_path: Path) -> None:
    mark(tmp_path, 2026, "2027-01-01 03:00", final=True)
    assert due_years(at("2027-06-15 03:00"), tmp_path) == []
    assert due_years(at("2027-11-30 23:00"), tmp_path) == []


def test_new_year_waits_until_three(tmp_path: Path) -> None:
    mark(tmp_path, 2026, "2026-12-31 03:00", final=False)
    assert due_years(at("2027-01-01 00:30"), tmp_path) == []
    assert due_years(at("2027-01-01 03:00"), tmp_path) == [2026]


def test_missed_new_year_is_caught_up_later(tmp_path: Path) -> None:
    # Der Pi war über Neujahr aus und startet erst am 5. Januar wieder.
    mark(tmp_path, 2026, "2026-12-30 03:00", final=False)
    assert due_years(at("2027-01-05 18:00"), tmp_path) == [2026]

    mark(tmp_path, 2026, "2027-01-05 18:01", final=True)
    assert due_years(at("2027-01-05 19:00"), tmp_path) == []


def test_missed_december_night_is_caught_up_at_start(tmp_path: Path) -> None:
    mark(tmp_path, 2025, "2026-01-01 03:00", final=True)
    mark(tmp_path, 2026, "2026-12-09 03:00", final=False)  # am 10. war der Pi aus
    assert due_years(at("2026-12-11 14:00"), tmp_path) == [2026]


def test_sleep_until_just_after_the_next_full_hour() -> None:
    assert seconds_until_next_hour(at("2026-12-11 02:59")) == pytest.approx(65)
    assert seconds_until_next_hour(at("2026-12-11 03:00")) == pytest.approx(3605)


# ── Was entsteht? ────────────────────────────────────────────────────────────


def test_run_year_creates_everything_and_marks_the_run(library: FakeNavidrome, tmp_path: Path) -> None:
    settings = settings_for(library, tmp_path)
    lines: list[str] = []

    assert run_year(settings, 2026, at("2027-01-01 03:00"), out=lines.append)

    year_dir = settings.data_dir / "2026"
    assert sorted(p.name for p in year_dir.iterdir()) == ["@lauf.json", "@server.json", "ben.json", "mia.json"]
    assert last_run(settings.data_dir, 2026) == (at("2027-01-01 03:00"), True)
    assert any("Tom: keine Wiedergaben" in line for line in lines)


def test_frozen_year_is_skipped_on_the_next_run(library: FakeNavidrome, tmp_path: Path) -> None:
    settings = settings_for(library, tmp_path)
    run_year(settings, 2026, at("2027-01-01 03:00"), out=lambda _: None)
    lines: list[str] = []

    assert run_year(settings, 2026, at("2027-01-02 03:00"), out=lines.append)

    assert "Ben: endgültig, übersprungen" in lines
    assert "Server-Vergleich: endgültig, übersprungen" in lines


def test_failed_user_leaves_the_run_unmarked(
    library: FakeNavidrome, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    settings = settings_for(library, tmp_path)
    original = jobs.attach_media

    def broken_for_mia(db, snapshot, settings):  # type: ignore[no-untyped-def]
        if snapshot.user == "Mia":
            raise RuntimeError("kaputt")
        return original(db, snapshot, settings)

    monkeypatch.setattr(jobs, "attach_media", broken_for_mia)

    assert not run_year(settings, 2026, at("2027-01-01 03:00"), out=lambda _: None)

    assert (settings.data_dir / "2026" / "ben.json").exists()  # Ben ist trotzdem fertig
    assert last_run(settings.data_dir, 2026) is None  # also in einer Stunde erneut


def test_run_due_catches_up_both_years(library: FakeNavidrome, tmp_path: Path) -> None:
    settings = settings_for(library, tmp_path)
    clock = lambda: at("2026-12-11 16:00")  # noqa: E731

    assert run_due(settings, clock) == [2025, 2026]  # 2025 ohne Wiedergaben, trotzdem erledigt
    assert run_due(settings, clock) == []  # danach nichts mehr fällig


def test_run_due_does_not_loop_on_errors(fake: FakeNavidrome, tmp_path: Path) -> None:
    settings = settings_for(fake, tmp_path)
    settings = Settings(**{**settings.__dict__, "navidrome_db": tmp_path / "gibtsnicht.db"})

    # Datenbank fehlt: Jeder Lauf scheitert. Beide Jahre werden trotzdem je einmal
    # versucht, und run_due kommt zurück, statt es endlos zu wiederholen.
    assert run_due(settings, lambda: at("2026-12-11 16:00")) == [2025, 2026]


def test_loop_survives_unexpected_errors(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    calls = 0

    def broken(settings):  # type: ignore[no-untyped-def]
        nonlocal calls
        calls += 1
        raise RuntimeError("kaputt")

    monkeypatch.setattr(schedule, "run_due", broken)
    monkeypatch.setattr(schedule, "seconds_until_next_hour", lambda now: 0)  # nicht wirklich warten

    async def three_rounds() -> None:
        task = asyncio.create_task(schedule.run_forever(None))  # type: ignore[arg-type]
        while calls < 3:
            await asyncio.sleep(0.01)
        task.cancel()

    asyncio.run(asyncio.wait_for(three_rounds(), timeout=5))
    assert calls >= 3  # nach dem Fehler ging es weiter