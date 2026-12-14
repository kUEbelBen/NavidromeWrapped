"""Tests für die API: Anmeldung, Jahre, Schnappschuss auf Abruf, Vergleich.

Der TestClient spielt den Browser: Er schickt Anfragen direkt an die App,
ohne echten Server, und merkt sich Cookies wie ein Browser.
Navidromes Login-Prüfung wird durch eine Attrappe ersetzt (kein Netzwerk).
"""

import os
from datetime import datetime
from pathlib import Path

# Muss vor dem Import der App gesetzt sein, die sie beim Start prüft.
# setdefault: nur, falls nicht schon gesetzt.
os.environ.setdefault("WRAPPED_SECRET", "nur-fuer-tests")
os.environ.setdefault("WRAPPED_COOKIE_SECURE", "false")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from wrapped import api  # noqa: E402
from wrapped.app import app  # noqa: E402
from wrapped.auth import NavidromeUnavailable  # noqa: E402
from wrapped.config import Settings  # noqa: E402
from wrapped.jobs import SnapshotJobs  # noqa: E402
from wrapped.media import MediaStore  # noqa: E402

from .conftest import BERLIN, FakeNavidrome  # noqa: E402

YEAR_OVER = datetime(2027, 1, 1, 3, 0, tzinfo=BERLIN)
API = "/api"


@pytest.fixture
def client(library: FakeNavidrome, tmp_path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """Die App mit der erfundenen Datenbank, einem leeren Datenordner und fester Uhrzeit.

    monkeypatch ersetzt für die Dauer eines Tests Teile des Programms und
    stellt danach automatisch alles wieder her.
    """
    settings = Settings(
        navidrome_db=library.path,
        data_dir=tmp_path / "daten",
        timezone="Europe/Berlin",
        navidrome_url="http://navidrome.invalid",
        secret="nur-fuer-tests",
        cookie_secure=False,
        music_dir=tmp_path / "musik",
    )
    monkeypatch.setattr(api, "settings", settings)
    monkeypatch.setattr(api, "jobs", SnapshotJobs(settings, clock=lambda: YEAR_OVER))
    monkeypatch.setattr(api, "now_local", lambda: YEAR_OVER)

    # Attrappe für Navidromes Login-Prüfung: Das Passwort-Token "richtig" stimmt.
    async def fake_check(base_url: str, user: str, token: str, salt: str) -> bool:
        return token == "richtig"

    monkeypatch.setattr(api, "check_credentials", fake_check)
    return TestClient(app)


def login(client: TestClient, user: str = "Ben", token: str = "richtig"):
    return client.post(f"{API}/login", json={"user": user, "token": token, "salt": "abc"})


def fetch_until_ready(client: TestClient, year: int):
    """Wie die Seite: fragen, bis der Schnappschuss fertig ist (höchstens 3-mal)."""
    for _ in range(3):
        response = client.get(f"{API}/wrapped/{year}")
        if response.status_code != 202:
            return response
    return response


# ── Anmeldung ────────────────────────────────────────────────────────────────


def test_health(client: TestClient) -> None:
    assert client.get(f"{API}/health").json() == {"status": "ok"}


def test_login_with_correct_password(client: TestClient) -> None:
    response = login(client)

    assert response.status_code == 200
    assert response.json() == {"id": "u-ben", "name": "Ben"}
    assert client.get(f"{API}/me").json()["name"] == "Ben"


def test_login_uses_navidromes_spelling_of_the_name(client: TestClient) -> None:
    assert login(client, user="ben").json()["name"] == "Ben"


def test_login_with_wrong_password(client: TestClient) -> None:
    assert login(client, token="falsch").status_code == 401
    assert client.get(f"{API}/me").status_code == 401


def test_login_when_navidrome_is_down(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    async def down(*args: str) -> bool:
        raise NavidromeUnavailable("keine Verbindung")

    monkeypatch.setattr(api, "check_credentials", down)
    assert login(client).status_code == 503


def test_logout(client: TestClient) -> None:
    login(client)
    assert client.post(f"{API}/logout").status_code == 204
    assert client.get(f"{API}/me").status_code == 401


@pytest.mark.parametrize("path", ["/me", "/years", "/wrapped/2026", "/comparison/2026"])
def test_everything_personal_needs_a_login(client: TestClient, path: str) -> None:
    assert client.get(API + path).status_code == 401


def test_forged_cookie_is_rejected(client: TestClient) -> None:
    client.cookies.set("wrapped_session", "eyJ1c2VyIjogeyJpZCI6ICJ1LW1pYSJ9fQ==.gefaelscht")
    assert client.get(f"{API}/me").status_code == 401


# ── Schnappschuss ────────────────────────────────────────────────────────────


def test_missing_snapshot_is_created_on_demand(client: TestClient) -> None:
    login(client)

    first = client.get(f"{API}/wrapped/2026")
    assert first.status_code == 202
    assert first.json() == {"status": "creating"}

    # Der TestClient führt den Hintergrund-Auftrag direkt nach der Antwort aus,
    # beim nächsten Abruf ist der Schnappschuss also da.
    second = client.get(f"{API}/wrapped/2026")
    assert second.status_code == 200
    assert second.json()["user"] == "Ben"
    assert second.json()["final"] is True


def test_years_lists_own_snapshots(client: TestClient) -> None:
    login(client)
    assert client.get(f"{API}/years").json() == []

    fetch_until_ready(client, 2026)

    assert client.get(f"{API}/years").json() == [{"year": 2026, "final": True, "ready": True}]


def test_user_without_plays_gets_404(client: TestClient) -> None:
    login(client, user="Tom")  # Tom hat nichts gehört
    assert fetch_until_ready(client, 2026).status_code == 404


def test_users_only_see_their_own_snapshot(client: TestClient) -> None:
    login(client, user="Ben")
    fetch_until_ready(client, 2026)
    client.post(f"{API}/logout")

    login(client, user="Mia")
    assert fetch_until_ready(client, 2026).json()["user"] == "Mia"


def test_running_year_is_visible_only_from_december(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    login(client)

    monkeypatch.setattr(api, "now_local", lambda: datetime(2026, 11, 30, 12, 0, tzinfo=BERLIN))
    assert client.get(f"{API}/years").json() == []
    assert client.get(f"{API}/wrapped/2026").status_code == 404

    monkeypatch.setattr(api, "now_local", lambda: datetime(2026, 12, 1, 12, 0, tzinfo=BERLIN))
    assert client.get(f"{API}/years").json() == [{"year": 2026, "final": False, "ready": False}]


# ── Server-Vergleich ─────────────────────────────────────────────────────────


def test_comparison_hides_other_users(client: TestClient) -> None:
    login(client, user="Ben")
    fetch_until_ready(client, 2026)  # erstellt auch den Server-Vergleich

    response = client.get(f"{API}/comparison/2026")

    # Ben (7 + 3 Minuten) vor Mia (4 Minuten)
    assert [(e["label"], e["me"]) for e in response.json()] == [("Du", True), ("Hörer A", False)]
    assert "u-mia" not in response.text and "Mia" not in response.text

    client.post(f"{API}/logout")
    login(client, user="Mia")
    assert [e["label"] for e in client.get(f"{API}/comparison/2026").json()] == ["Hörer A", "Du"]


# ── Zwischenspeichern ────────────────────────────────────────────────────────


def test_personal_data_is_never_cached(client: TestClient) -> None:
    login(client)
    assert client.get(f"{API}/me").headers["Cache-Control"] == "private, no-store"


# ── Medien ───────────────────────────────────────────────────────────────────


def test_media_needs_a_login(client: TestClient) -> None:
    assert client.get("/medien/cover/" + "a" * 32 + ".jpg").status_code == 401


def test_media_is_delivered_and_may_be_kept_by_the_browser(client: TestClient) -> None:
    ref = MediaStore(api.settings.data_dir).store("album:test", "c", b"\xff\xd8 kein echtes Bild")
    login(client)

    response = client.get(f"/medien/cover/{ref[2:]}.jpg")

    assert response.status_code == 200
    assert response.content == b"\xff\xd8 kein echtes Bild"
    assert response.headers["Cache-Control"] == "private, max-age=31536000, immutable"


@pytest.mark.parametrize(
    "path",
    [
        "/medien/cover/" + "a" * 32 + ".jpg",  # gibt es nicht
        "/medien/cover/" + "a" * 32 + ".mp3",  # falsche Endung
        "/medien/cover/..%2F..%2Fben.json",  # Ausbruchsversuch
        "/medien/geheim/" + "a" * 32 + ".jpg",  # falscher Ordner
    ],
)
def test_media_rejects_anything_unexpected(client: TestClient, path: str) -> None:
    login(client)
    response = client.get(path)
    assert response.status_code in (404, 422)
    # Ein Fehler darf nicht gemerkt werden, sonst fragt der Browser nie wieder nach
    assert response.headers["Cache-Control"] == "no-store"


# ── Seite ausliefern (StaticFiles, nur im Container) ─────────────────────────


@pytest.fixture
def frontend(client: TestClient, tmp_path: Path):
    """Eine winzige "gebaute Seite", für die Dauer des Tests unter / eingehängt."""
    from wrapped.app import serve_frontend

    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<h1>Wrapped</h1>")
    (tmp_path / "assets" / "index-abc123.js").write_text("console.log(1)")
    serve_frontend(tmp_path)
    yield client
    app.router.routes.pop()  # wieder aushängen, damit andere Tests unberührt bleiben


def test_frontend_is_served_with_fitting_cache_rules(frontend: TestClient) -> None:
    page = frontend.get("/")
    assert page.status_code == 200 and "Wrapped" in page.text
    assert page.headers["cache-control"] == "no-cache"

    asset = frontend.get("/assets/index-abc123.js")
    assert asset.status_code == 200
    assert "immutable" in asset.headers["cache-control"]

    missing = frontend.get("/assets/fehlt.js")
    assert missing.status_code == 404
    assert missing.headers["Cache-Control"] == "no-store"
    assert frontend.get("/../pyproject.toml").status_code == 404


def test_api_still_wins_over_the_page(frontend: TestClient) -> None:
    response = frontend.get(f"{API}/health")
    assert response.status_code == 200 and response.json() == {"status": "ok"}
    assert response.headers["cache-control"] == "private, no-store"


# ── Cookie: "nur über https" automatisch ─────────────────────────────────────


def test_cookie_secure_setting_knows_auto() -> None:
    from wrapped.config import _cookie_secure

    assert _cookie_secure("auto") is None
    assert _cookie_secure("true") is True
    assert _cookie_secure("false") is False


def test_session_cookie_gets_secure_flag_once() -> None:
    from wrapped.app import mark_cookies_secure

    headers = [
        (b"set-cookie", b"wrapped_session=abc; path=/; httponly"),
        (b"set-cookie", b"anderes=1"),
        (b"content-type", b"application/json"),
    ]
    marked = mark_cookies_secure(headers)
    assert marked[0][1].endswith(b"; secure")
    assert marked[1:] == headers[1:]
    assert mark_cookies_secure(marked) == marked  # nicht doppelt


def test_login_over_https_sets_a_secure_cookie(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(api, "settings", api.settings.__class__(**{**api.settings.__dict__, "cookie_secure": None}))
    https = TestClient(client.app, base_url="https://testserver")
    cookie = login(https).headers["set-cookie"]
    assert "secure" in cookie.lower()
    http = TestClient(client.app, base_url="http://testserver")
    assert "secure" not in login(http).headers["set-cookie"].lower()


def test_secret_is_created_once_and_kept(tmp_path: Path) -> None:
    from dataclasses import replace

    from wrapped import api
    from wrapped.config import session_secret

    settings = replace(api.settings, secret=None, data_dir=tmp_path / "daten")
    first = session_secret(settings)
    assert len(first) >= 32
    assert (tmp_path / "daten" / ".secret").stat().st_mode & 0o777 == 0o600
    assert session_secret(settings) == first  # beim nächsten Start derselbe
    assert session_secret(replace(settings, secret="aus-der-umgebung")) == "aus-der-umgebung"

