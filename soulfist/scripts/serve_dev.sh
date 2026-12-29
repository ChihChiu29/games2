#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${1:-${PORT:-8080}}"
WEB_DIR="build_tmp/web"

if [[ ! -f "${WEB_DIR}/index.html" ]]; then
  echo "=== [DEV] Initial web build ==="
  ./scripts/build.sh web
fi

echo "=== [DEV] Watching src/core, src/platform, assets_src, scripts, VERSION ==="
echo "=== [DEV] Press Ctrl+C to stop ==="

exec python3 -u - "${PORT}" "${WEB_DIR}" <<'PY'
import http.server
import os
import queue
import socket
import socketserver
import subprocess
import sys
import threading
import time

PORT = int(sys.argv[1])
WEB_DIR = os.path.abspath(sys.argv[2])
WATCH_PATHS = [
    "src/core",
    "src/platform",
    "assets_src",
    "tests",
    "scripts/pack_assets.py",
    "scripts/gen_indexes.py",
    "VERSION",
]
WATCH_EXTS = {".c", ".h", ".html", ".css", ".js", ".py", ".jpg", ".png", ".json"}

LIVE_RELOAD_SNIPPET = """
<script>
(() => {
  const es = new EventSource('/__dev_events');
  es.addEventListener('reload', () => {
    console.log('[soulfist-dev] Rebuilt — reloading...');
    location.reload();
  });
  es.addEventListener('building', () => {
    console.log('[soulfist-dev] Change detected — rebuilding...');
  });
  es.addEventListener('build_error', (e) => {
    console.error('[soulfist-dev] Build failed:', e.data);
  });
  es.onerror = () => { /* auto-reconnect */ };
})();
</script>
"""

clients_lock = threading.Lock()
clients = []


def broadcast(event, data="ok"):
    msg = f"event: {event}\ndata: {data}\n\n".encode("utf-8")
    with clients_lock:
        dead = []
        for q in clients:
            try:
                q.put_nowait(msg)
            except queue.Full:
                dead.append(q)
        for q in dead:
            clients.remove(q)


def snapshot_mtimes():
    snap = {}
    for p in WATCH_PATHS:
        if os.path.isfile(p):
            try:
                snap[p] = os.path.getmtime(p)
            except OSError:
                pass
        elif os.path.isdir(p):
            for root, _, files in os.walk(p):
                for f in files:
                    _, ext = os.path.splitext(f)
                    if ext.lower() not in WATCH_EXTS:
                        continue
                    fp = os.path.join(root, f)
                    try:
                        snap[fp] = os.path.getmtime(fp)
                    except OSError:
                        pass
    return snap


def watcher_loop():
    last = snapshot_mtimes()
    while True:
        time.sleep(1.0)
        cur = snapshot_mtimes()
        changed = [k for k, v in cur.items() if last.get(k) != v]
        removed = [k for k in last if k not in cur]
        if not changed and not removed:
            continue
        # Brief debounce for multi-file saves
        time.sleep(0.4)
        all_touched = sorted(changed + removed)
        names = ", ".join(all_touched[:4])
        # If only test HTML or animation JSON changed, refresh anim index & reload without rebuilding WASM
        needs_build = any(not (p.startswith("tests/") or p.startswith("assets_src/anims/")) for p in all_touched)
        if not needs_build:
            if any(p.startswith("assets_src/anims/") for p in all_touched):
                subprocess.run(["python3", "scripts/validate_anim.py", "--all", "--gen-index"])
            last = snapshot_mtimes()
            print(f"\n[DEV] Test/anim asset updated ({names}) — reloading browsers.", flush=True)
            broadcast("reload", str(int(time.time())))
            continue
        print(f"\n[DEV] Change detected ({names}) — rebuilding...", flush=True)
        broadcast("building", names)
        subprocess.run(["python3", "scripts/gen_indexes.py"])
        res = subprocess.run(["./scripts/build.sh", "web"])
        # Always re-snapshot AFTER build so generated files (assets_data.[ch])
        # cannot trigger an infinite self-rebuild loop.
        last = snapshot_mtimes()
        if res.returncode == 0:
            print("[DEV] Rebuild OK — refreshing connected browsers.", flush=True)
            broadcast("reload", str(int(time.time())))
        else:
            print(f"[DEV] Rebuild FAILED (exit {res.returncode}).", flush=True)
            broadcast("build_error", f"exit {res.returncode}")


class DevHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".js": "application/javascript",
        ".html": "text/html; charset=utf-8",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, format, *args):
        if self.path != "/__dev_events":
            super().log_message(format, *args)

    def do_GET(self):
        if self.path == "/__dev_events":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            q = queue.Queue(maxsize=16)
            with clients_lock:
                clients.append(q)
            try:
                self.wfile.write(b": connected\n\n")
                self.wfile.flush()
                while True:
                    try:
                        msg = q.get(timeout=15)
                        self.wfile.write(msg)
                        self.wfile.flush()
                    except queue.Empty:
                        self.wfile.write(b": keepalive\n\n")
                        self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            finally:
                with clients_lock:
                    if q in clients:
                        clients.remove(q)
            return

        path_clean = self.path.split("?", 1)[0]
        if path_clean in ("/", "/index.html", "/test_1v1.html", "/test_weapon.html", "/test_enemy.html"):
            index_path = os.path.join(WEB_DIR, "index.html")
            if os.path.isfile(index_path):
                with open(index_path, "r", encoding="utf-8") as f:
                    html = f.read()
                arena_mode = 0
                title_tag = None
                extra_panel = ""
                if path_clean == "/test_1v1.html":
                    arena_mode = 1
                    title_tag = "<title>SOUL FIST [1V1 ARENA]"
                elif path_clean == "/test_weapon.html":
                    arena_mode = 2
                    title_tag = "<title>SOUL FIST [WEAPON ARENA]"
                    extra_panel = """
<style>
  .sf-test-bar { width: 100%; max-width: 960px; display: flex; flex-wrap: wrap; align-items: center; gap: 5px; padding: 6px 8px; border: 2px solid #336856; background: #0b242c; font-size: 11px; }
  .sf-test-bar a { color: #7cc4fa; text-decoration: none; margin-right: 6px; }
  .sf-test-bar button { background: #14363a; color: #e1f8d0; border: 1px solid #88c170; padding: 2px 7px; font-family: inherit; font-size: 10px; cursor: pointer; }
  .sf-test-bar button:hover, .sf-test-bar button.active { background: #88c170; color: #071820; font-weight: bold; }
</style>
<div class="sf-test-bar" id="sf-test-bar"><a href="test.html">&larr; HUB</a><span>Loading weapons...</span></div>
<script>
(async () => {
  const bar = document.getElementById('sf-test-bar');
  const cabinet = document.querySelector('.cabinet');
  if (cabinet && bar) cabinet.appendChild(bar);
  try {
    const res = await fetch('data/weapons_index.json', { cache: 'no-store' });
    const data = await res.json();
    const list = Array.isArray(data.weapons) ? data.weapons : [];
    bar.innerHTML = '<a href="test.html">&larr; HUB</a><span style="color:#88c170;margin-right:4px;">WEAPONS (' + list.length + '):</span>';
    list.forEach((w) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = w.id + ':' + w.name;
      btn.title = w.enum + ' | DMG ' + w.base_dmg + ' | DUR ' + w.base_dur;
      if (w.id === 1) btn.classList.add('active');
      btn.addEventListener('click', () => {
        bar.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (window.Module && window.Module._web_set_weapon) {
          window.Module._web_set_weapon(w.id);
        }
        const c = document.getElementById('canvas');
        if (c) c.focus();
      });
      bar.appendChild(btn);
    });
  } catch (e) {
    bar.innerHTML = '<a href="test.html">&larr; HUB</a><span>Failed to load weapons_index.json</span>';
  }
})();
</script>
"""
                elif path_clean == "/test_enemy.html":
                    arena_mode = 3
                    title_tag = "<title>SOUL FIST [ENEMY ARENA]"
                    extra_panel = """
<style>
  .sf-test-bar { width: 100%; max-width: 960px; display: flex; flex-wrap: wrap; align-items: center; gap: 5px; padding: 6px 8px; border: 2px solid #336856; background: #0b242c; font-size: 11px; }
  .sf-test-bar a { color: #7cc4fa; text-decoration: none; margin-right: 6px; }
  .sf-test-bar button { background: #14363a; color: #e1f8d0; border: 1px solid #88c170; padding: 2px 7px; font-family: inherit; font-size: 10px; cursor: pointer; }
  .sf-test-bar button:hover, .sf-test-bar button.active { background: #88c170; color: #071820; font-weight: bold; }
</style>
<div class="sf-test-bar" id="sf-test-bar"><a href="test.html">&larr; HUB</a><span>Loading enemies...</span></div>
<script>
(async () => {
  const bar = document.getElementById('sf-test-bar');
  const cabinet = document.querySelector('.cabinet');
  if (cabinet && bar) cabinet.appendChild(bar);
  try {
    const res = await fetch('data/enemies_index.json', { cache: 'no-store' });
    const data = await res.json();
    const list = (Array.isArray(data.enemies) ? data.enemies : []).slice(0, 5);
    bar.innerHTML = '<a href="test.html">&larr; HUB</a><span style="color:#88c170;margin-right:4px;">ENEMIES (FIRST ' + list.length + '):</span>';
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.textContent = 'ALL 5';
    allBtn.classList.add('active');
    allBtn.addEventListener('click', () => {
      bar.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
      allBtn.classList.add('active');
      if (window.Module && window.Module._web_spawn_enemy) window.Module._web_spawn_enemy(-1);
      const c = document.getElementById('canvas');
      if (c) c.focus();
    });
    bar.appendChild(allBtn);
    list.forEach((e) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = e.id + ':' + e.name;
      btn.title = 'HP ' + e.hp + ' | Poise ' + e.poise + ' | DMG ' + e.dmg + ' | ' + e.weapon + ' | ' + e.ai;
      btn.addEventListener('click', () => {
        bar.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (window.Module && window.Module._web_spawn_enemy) {
          window.Module._web_spawn_enemy(e.id);
        }
        const c = document.getElementById('canvas');
        if (c) c.focus();
      });
      bar.appendChild(btn);
    });
  } catch (err) {
    bar.innerHTML = '<a href="test.html">&larr; HUB</a><span>Failed to load enemies_index.json</span>';
  }
})();
</script>
"""
                if arena_mode:
                    test_flag = f"<script>window.SOULFIST_TEST_ARENA = {arena_mode};</script>\n"
                    if "<head>" in html:
                        html = html.replace("<head>", "<head>\n" + test_flag, 1)
                    else:
                        html = test_flag + html
                if title_tag:
                    html = html.replace("<title>SOUL FIST", title_tag, 1)
                if "</body>" in html:
                    html = html.replace("</body>", extra_panel + LIVE_RELOAD_SNIPPET + "</body>", 1)
                else:
                    html += extra_panel + LIVE_RELOAD_SNIPPET
                body = html.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

        if path_clean in ("/test.html", "/test_anim.html"):
            test_file = os.path.join("tests", os.path.basename(path_clean))
            if os.path.isfile(test_file):
                with open(test_file, "r", encoding="utf-8") as f:
                    html = f.read()
                if "</body>" in html:
                    html = html.replace("</body>", LIVE_RELOAD_SNIPPET + "</body>", 1)
                else:
                    html += LIVE_RELOAD_SNIPPET
                body = html.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

        if path_clean.startswith("/assets_src/anims/") and path_clean.endswith(".json"):
            anim_file = os.path.join("assets_src", "anims", os.path.basename(path_clean))
            if os.path.isfile(anim_file):
                with open(anim_file, "rb") as f:
                    body = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

        if path_clean.startswith("/data/") and path_clean.endswith(".json"):
            data_file = os.path.join("data", os.path.basename(path_clean))
            if os.path.isfile(data_file):
                with open(data_file, "rb") as f:
                    body = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

        return super().do_GET()


class ThreadedServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def get_lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        try:
            return socket.gethostbyname(socket.gethostname())
        except OSError:
            return "127.0.0.1"


threading.Thread(target=watcher_loop, daemon=True).start()
with ThreadedServer(("0.0.0.0", PORT), DevHandler) as httpd:
    lan_ip = get_lan_ip()
    print(f"=== [DEV] Local: http://localhost:{PORT}  (Test Arena: http://localhost:{PORT}/test.html) ===", flush=True)
    if lan_ip and lan_ip != "127.0.0.1":
        print(f"=== [DEV] LAN:   http://{lan_ip}:{PORT}  (Test Arena: http://{lan_ip}:{PORT}/test.html) ===", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n[DEV] Stopped.")
PY
