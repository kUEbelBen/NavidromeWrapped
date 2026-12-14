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

Wie bei Navidrome: eine Compose-Datei anlegen, Pfade anpassen, starten. Das Wrapped bekommt dabei einen eigenen Ordner und bleibt von Navidrome getrennt.

1. Einen Ordner anlegen und darin die Datei `docker-compose.yml` mit diesem Inhalt erstellen (auch zu finden in [`docker-compose.yml`](docker-compose.yml)):
   ```yaml
   services:
     wrapped:
       image: ghcr.io/kuebelben/navidrome-wrapped:latest
       container_name: wrapped
       user: "1000:1000"
       ports:
         - "8090:8090"
       restart: unless-stopped
       volumes:
         - /pfad/zu/navidrome/data:/navidrome:ro
         - /pfad/zu/musik:/music:ro
         - /pfad/zu/wrapped:/data
       networks: [default, navidrome]

   networks:
     navidrome:
       name: navidrome_default
       external: true
   ```
   - Die ersten beiden Pfade sind dieselben wie bei Navidrome.
   - `navidrome_default` ist das Netzwerk, in dem Navidrome läuft. Den Namen zeigt `docker network ls`, meist heißt es wie Navidromes Ordner mit `_default` dahinter.
2. Den Ordner für die eigenen Daten anlegen (sonst legt Docker ihn für root an, und der Dienst darf nicht hineinschreiben):
   ```bash
   mkdir -p /pfad/zu/wrapped
   ```
3. Starten:
   ```bash
   docker compose up -d
   ```
4. Im Browser `http://<adresse-des-servers>:8090` öffnen und mit dem Navidrome-Konto anmelden.

Beim ersten Start erstellt der Dienst die Rückblicke im Hintergrund, das kann ein bis zwei Minuten dauern. Fortschritt und Fehler zeigt `docker logs -f wrapped`.

Ein Rückblick für das laufende Jahr ist ab dem 1. Dezember sichtbar, frühere Jahre jederzeit.

## Aktualisieren

```bash
docker compose pull && docker compose up -d
```

## Einstellungen

Normalerweise ist nichts weiter nötig. Optional unter `environment:`:

| Variable | Standard | Bedeutung |
|---|---|---|
| `WRAPPED_TIMEZONE` | `Europe/Berlin` | Zeitzone, bestimmt Jahresanfang und -ende |
| `WRAPPED_NAVIDROME_URL` | `http://navidrome:4533` | Adresse von Navidrome für die Anmeldung |
| `WRAPPED_SECRET` | wird erzeugt | Schlüssel für das Anmelde-Cookie; ohne Angabe entsteht beim ersten Start einer in `/data/.secret` |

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

Das Image aus dem eigenen Code bauen (ersetzt lokal das fertige von GitHub, bis zum nächsten `docker compose pull`):
```bash
docker build -t ghcr.io/kuebelben/navidrome-wrapped:latest .
```
Danach im Ordner mit der Compose-Datei `docker compose up -d wrapped`.
Bei jedem Push auf `main` baut GitHub Actions das Image für amd64 und arm64 neu und legt es unter `ghcr.io/kuebelben/navidrome-wrapped` ab.

## Lizenz

[MIT](LICENSE)
