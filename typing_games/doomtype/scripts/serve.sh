#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$(cd "${SCRIPT_DIR}/../web" && pwd)"
PORT="${1:-8080}"

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"

echo "=== Starting DoomType LAN Server ==="
echo "  Local : http://localhost:${PORT}/"
if [ -n "${LAN_IP}" ]; then
  echo "  LAN   : http://${LAN_IP}:${PORT}/"
fi
echo "  Press Ctrl+C to stop."
echo ""

cd "${WEB_DIR}"
exec python3 -m http.server "${PORT}" --bind 0.0.0.0
