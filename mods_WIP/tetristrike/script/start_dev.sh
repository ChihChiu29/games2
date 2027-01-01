#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PORT="${1:-${PORT:-47291}}"

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
if [ -z "$LAN_IP" ]; then
  LAN_IP="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}' | head -n1 || true)"
fi

echo "Starting TetriStriKe dev server (LAN-accessible)..."
echo "  Local: http://localhost:${PORT}"
if [ -n "$LAN_IP" ]; then
  echo "  LAN:   http://${LAN_IP}:${PORT}"
else
  echo "  LAN:   http://0.0.0.0:${PORT}"
fi
echo "Press Ctrl+C to stop."

exec python3 -m http.server "$PORT" --bind 0.0.0.0 -d "$PROJECT_DIR/src"
