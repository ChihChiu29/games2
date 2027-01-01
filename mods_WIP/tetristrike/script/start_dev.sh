#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PORT="${1:-${PORT:-47291}}"

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
if [ -z "$LAN_IP" ]; then
  LAN_IP="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}' | head -n1 || true)"
fi

echo "Starting TetriStriKe edit-n-refresh dev server (LAN-accessible, no-cache)..."
echo "  Local: http://localhost:${PORT}"
if [ -n "$LAN_IP" ]; then
  echo "  LAN:   http://${LAN_IP}:${PORT}"
else
  echo "  LAN:   http://0.0.0.0:${PORT}"
fi
echo "Edit files and refresh browser — no server restart needed. Press Ctrl+C to stop."

exec python3 - "$PORT" "$PROJECT_DIR/src" <<'PY'
import functools
import http.server
import sys

port = int(sys.argv[1])
directory = sys.argv[2]

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

class ReusableThreadingHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True

handler = functools.partial(NoCacheHandler, directory=directory)
with ReusableThreadingHTTPServer(("0.0.0.0", port), handler) as httpd:
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
PY
