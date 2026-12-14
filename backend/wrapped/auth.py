"""Anmeldung: Zugangsdaten bei Navidrome prüfen.

Der Browser schickt nie das Passwort, sondern den Subsonic-Prüfwert:
token = md5(Passwort + salt), salt = ein Zufallswert, bei jeder Anmeldung neu.
Wir reichen beides an Navidromes /rest/ping weiter. Antwortet Navidrome mit
"ok", stimmen die Zugangsdaten. Das Passwort selbst sieht dieser Dienst nie.
"""

import httpx

SUBSONIC_API_VERSION = "1.16.1"
CLIENT_NAME = "wrapped"


class NavidromeUnavailable(Exception):
    """Navidrome antwortet nicht (aus, neu gestartet, Netzwerkproblem)."""


async def check_credentials(base_url: str, user: str, token: str, salt: str) -> bool:
    """True, wenn Navidrome die Zugangsdaten annimmt"""
    params = {
        "u": user,
        "t": token,
        "s": salt,
        "v": SUBSONIC_API_VERSION,
        "c": CLIENT_NAME,
        "f": "json",
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(f"{base_url}/rest/ping", params=params)
            response.raise_for_status()  # Fehler bei HTTP 4xx/5xx
    except httpx.HTTPError as error:
        raise NavidromeUnavailable(str(error)) from error

    # Antwort bei Erfolg: {"subsonic-response": {"status": "ok", …}}
    # Bei falschem Passwort: {"subsonic-response": {"status": "failed", "error": {…}}}
    return response.json().get("subsonic-response", {}).get("status") == "ok"