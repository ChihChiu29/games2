#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PORT="${PORT:-48219}"

cd "$PROJECT_DIR"

if [ ! -d "node_modules" ]; then
  echo "[Flick Domination] Installing dependencies..."
  npm install
fi

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo "[Flick Domination] Starting LAN edit-and-refresh dev server on 0.0.0.0:$PORT (http)..."
echo "  Local:        http://localhost:${PORT}/"
echo "  Local (Edit): http://localhost:${PORT}/?edit=1"
if [ -n "$LAN_IP" ]; then
  echo "  LAN:          http://${LAN_IP}:${PORT}/"
  echo "  LAN (Edit):   http://${LAN_IP}:${PORT}/?edit=1"
fi
echo "  Layout Editor: open ?edit=1 once to pin '✎ Edit' on all screens (saves to src/config/layout.json; ?edit=0 hides, Alt+E toggles)"

exec npx vite --host 0.0.0.0 --port "$PORT" --clearScreen false
