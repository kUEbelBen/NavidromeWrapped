# Navidrome Wrapped als ein Container, in zwei Stufen gebaut:
#   1. Stufe "frontend": Node baut die Seite (npm run build → dist/).
#   2. Stufe: Python mit ffmpeg, dazu das Backend und nur das fertige dist/.
# Node und node_modules landen dadurch nicht im fertigen Image.

# ── Stufe 1: Frontend bauen ──────────────────────────────────────────────────
# --platform=$BUILDPLATFORM: Die fertige Seite ist für jeden Rechner gleich.
# Deshalb baut GitHub sie nur einmal, direkt auf seinem eigenen Rechner,
# statt sie für arm64 (Pi) langsam nachzuahmen.
FROM --platform=$BUILDPLATFORM node:26-slim AS frontend
WORKDIR /src
# Erst nur die Paketlisten: Solange sie sich nicht ändern, nimmt Docker die
# installierten Pakete aus dem Zwischenspeicher und baut schneller.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ── Stufe 2: Backend mit dem fertigen Frontend ───────────────────────────────
FROM python:3.13-slim
# ffmpeg schneidet Hörproben und verkleinert Cover
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/pyproject.toml ./
COPY backend/wrapped ./wrapped
# Ohne [dev]: pytest usw. braucht der Betrieb nicht
RUN pip install --no-cache-dir .
COPY --from=frontend /src/dist ./frontend

# Standard-Einstellungen im Container (siehe backend/wrapped/config.py).
# Der geheime Schlüssel steht NICHT hier: Er entsteht beim ersten Start in /data/.secret.
ENV WRAPPED_NAVIDROME_DB=/navidrome/navidrome.db \
    WRAPPED_DATA=/data \
    WRAPPED_MUSIC_DIR=/music \
    WRAPPED_FRONTEND=/app/frontend \
    PYTHONUNBUFFERED=1

# Nicht als root laufen; die Compose-Datei setzt 1000:1000
USER 1000:1000
EXPOSE 8090

# Docker fragt regelmäßig das Lebenszeichen ab (docker ps zeigt "healthy")
HEALTHCHECK --interval=60s --timeout=5s --start-period=20s \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8090/api/health')"

# --proxy-headers: Falls später ein https-Proxy davor sitzt, glaubt uvicorn ihm, dass die Anfrage per https kam
CMD ["uvicorn", "wrapped.app:app", "--host", "0.0.0.0", "--port", "8090", "--proxy-headers", "--forwarded-allow-ips", "*"]
