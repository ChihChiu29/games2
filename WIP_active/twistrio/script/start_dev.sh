#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PORT="${PORT:-43827}"
CERT_DIR="$PROJECT_DIR/.dev_cert"

cd "$PROJECT_DIR"

if [ ! -d "node_modules" ]; then
  echo "[Twistrio] Installing dependencies..."
  npm install
fi

# Generate self-signed LAN HTTPS cert so Android Chrome allows Gyroscope/Accelerometer sensors
if [ "${TWISTRIO_HTTP:-0}" != "1" ] && command -v openssl >/dev/null 2>&1; then
  if [ ! -f "$CERT_DIR/key.pem" ] || [ ! -f "$CERT_DIR/cert.pem" ]; then
    mkdir -p "$CERT_DIR"
    openssl req -x509 -newkey rsa:2048 -nodes \
      -keyout "$CERT_DIR/key.pem" \
      -out "$CERT_DIR/cert.pem" \
      -days 365 \
      -subj "/CN=twistrio.local" >/dev/null 2>&1
  fi
  PROTO="https"
else
  PROTO="http"
fi

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo "[Twistrio] Starting LAN edit-and-refresh dev server on 0.0.0.0:$PORT ($PROTO)..."
echo "  Local:        ${PROTO}://localhost:${PORT}/"
echo "  Local (Edit): ${PROTO}://localhost:${PORT}/?edit=1"
if [ -n "$LAN_IP" ]; then
  echo "  Phone:        ${PROTO}://${LAN_IP}:${PORT}/"
  echo "  Phone (Edit): ${PROTO}://${LAN_IP}:${PORT}/?edit=1"
fi
echo "  Layout Editor: open ?edit=1 once to pin '✎ Edit' on all screens (saves to src/config/layout.json; ?edit=0 hides, Alt+E toggles)"
echo "  (Note: accept the self-signed cert once on Android Chrome to enable Gyro/Accel sensors)"

exec npx vite --host 0.0.0.0 --port "$PORT" --clearScreen false
