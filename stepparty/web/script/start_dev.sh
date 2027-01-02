#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-4739}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$WEB_DIR/../.." && pwd)"

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
LAN_IP="${LAN_IP:-127.0.0.1}"

echo "============================================================"
echo "  PawParty Website Dev Server (No-Cache Live Refresh)"
echo "  Local:   http://127.0.0.1:${PORT}/stepparty/web/"
echo "  LAN:     http://${LAN_IP}:${PORT}/stepparty/web/"
echo "  Editor:  http://${LAN_IP}:${PORT}/stepparty/web/?edit=1"
echo "============================================================"

exec python3 - "$PORT" "$REPO_ROOT" <<'PY'
import http.server
import socketserver
import sys

port = int(sys.argv[1])
root = sys.argv[2]

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=root, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("0.0.0.0", port), NoCacheHandler) as httpd:
    httpd.serve_forever()
PY
