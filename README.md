# Navidrome Wrapped

Ein Jahresrückblick im Stil von „Spotify Wrapped“ für deinen eigenen [Navidrome](https://www.navidrome.org)-Server. Jeder Navidrome-Benutzer meldet sich mit seinem normalen Konto an und sieht seine meistgehörten Songs, Künstler, Alben, Playlists und Genres, seine Hörminuten und mehr als Story zum Durchwischen, mit Hörproben.

- Läuft als ein Docker-Container neben Navidrome
- Liest Navidromes Datenbank und Musik nur, verändert nichts
- Im Dezember entsteht jede Nacht ein vorläufiger Rückblick, am 1. Januar wird das Jahr endgültig eingefroren
- Cover aus deinen Musikdateien, Hörproben von Deezer (über den ISRC) oder aus der eigenen Datei

## Voraussetzungen

- Navidrome läuft in Docker (getestet mit Version 0.65) und wurde mit Docker Compose gestartet, sodass es ein eigenes Netzwerk hat (z. B. `navidrome_default`)
- Docker mit Docker Compose
- Zugriff auf Navidromes Datenordner (mit `navidrome.db`) und den Musikordner

## Installation

1. Repository herunterladen:
   ```bash
   git clone https://github.com/kUEbelBen/NavidromeWrapped.git
   cd NavidromeWrapped
   ```
2. Einstellungen anlegen und anpassen (Pfade, geheimer Schlüssel):
   ```bash
   cp .env.example .env
   ```
   Den Schlüssel erzeugst du mit:
   ```bash
   python3 -c "import secrets; print(secrets.token_urlsafe(32))"
   ```
3. Den Ordner aus `WRAPPED_DATA` anlegen, er muss dem Benutzer aus `WRAPPED_UID` gehören (Standard 1000):
   ```bash
   mkdir -p /pfad/zu/wrapped-daten
   ```
4. Bauen und starten:
   ```bash
   docker compose up -d --build
   ```
5. Im Browser `http://<adresse-des-servers>:8090` öffnen und mit dem Navidrome-Konto anmelden.

Beim ersten Start erstellt der Dienst die Rückblicke im Hintergrund, das kann ein bis zwei Minuten dauern. Fortschritt und Fehler zeigt `docker logs -f wrapped`.

Ein Rückblick für das laufende Jahr ist ab dem 1. Dezember sichtbar, frühere Jahre jederzeit.

## Einstellungen

Alle Einstellungen stehen mit Erklärung in [`.env.example`](.env.example). Pflicht sind `WRAPPED_SECRET`, `NAVIDROME_DATA`, `NAVIDROME_MUSIC` und `WRAPPED_DATA`.

Die Seite läuft über http und ist für das Heimnetz gedacht. Wer sie von außen erreichbar machen will, sollte einen https-Proxy davor setzen; das Anmelde-Cookie wird dann automatisch auf „nur über https“ gestellt.

## Befehle im Container

```bash
# Rückblick eines Jahres für alle Benutzer sofort neu erstellen
docker exec wrapped python -m wrapped snapshot 2026

# Prüfen, ob ein Lauf fällig ist (das macht der Dienst sonst stündlich selbst)
docker exec wrapped python -m wrapped nightly
```

## Entwickeln

- **Backend** (`backend/`): Python mit FastAPI. Einstellungen in `backend/.env` (Vorlage `backend/.env.example`), Tests mit `pytest`.
  ```bash
  cd backend && python3 -m venv .venv && . .venv/bin/activate && pip install -e ".[dev]"
  uvicorn wrapped.app:app --reload --port 8091
  ```
- **Frontend** (`frontend/`): Svelte 5 mit TypeScript und Vite. `npm run dev` leitet `/api` und `/medien` an das Backend auf Port 8091 weiter.
  ```bash
  cd frontend && npm install && npm run dev
  ```
  Prüfen mit `npm test`, `npm run lint` und `npm run check`. Ändert sich das Datenformat im Backend, erzeugt `npm run types` die TypeScript-Typen neu.

Im Container baut Docker das Frontend und das Backend liefert die fertige Seite mit aus.

## Lizenz

[MIT](LICENSE)
