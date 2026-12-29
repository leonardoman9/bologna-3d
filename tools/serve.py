"""Serve the map on this computer only. Usage: python3 tools/serve.py [--open] [-v | -vv | -vvv]
With -v or more it logs what it does (tools/serve_log.py) and takes the bug reports of the game (lib/blackbox.js)."""
import base64, functools, http.server, json, os, re, socketserver, subprocess, sys, threading, time, webbrowser
sys.dont_write_bytecode = True      # no __pycache__ left in the served copy
from serve_log import Log
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get("PORT", 8017))
LEVEL = min(3, sum(len(a) - 1 for a in sys.argv[1:] if re.fullmatch(r"-v+", a)))
MAX_REPORT = 8 * 1024 * 1024
log = Log(LEVEL)

class Server(http.server.ThreadingHTTPServer):
    def server_bind(self):  # the stock version does a reverse DNS lookup that can stall for 30+ seconds
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = "localhost", self.server_address[1]
    def handle_error(self, request, client_address):
        if log.level: log.exception()
        else: super().handle_error(request, client_address)

class Handler(http.server.SimpleHTTPRequestHandler):
    def setup(self):
        super().setup()
        with log.lock: log.open += 1
        log.say(3, "connessione aperta %s:%s, %s" % (*self.client_address, threading.current_thread().name))
    def finish(self):
        try: super().finish()
        finally:
            with log.lock: log.open -= 1
            log.say(3, "connessione chiusa %s:%s" % self.client_address)
    def handle_one_request(self):
        self.status, self.size, self.command, self.quiet, started = None, 0, None, False, time.monotonic()
        super().handle_one_request()
        if not log.level or self.status is None: return
        if self.quiet and log.level < 2:      # a polled address that answered as before
            with log.lock: log.total += 1; log.sent += self.size; log.statuses[self.status] += 1
            return
        log.request(self.command or "?", getattr(self, "path", "?"), self.status, self.size, (time.monotonic() - started) * 1000)
        if log.level >= 2 and self.command:
            if not self.path.startswith("/__"):
                real = self.translate_path(self.path)
                try: info = os.stat(real); log.say(2, "  file %s, %d B, del %s" % (real, info.st_size, time.strftime("%d/%m %H:%M:%S", time.localtime(info.st_mtime))))
                except OSError: log.say(2, "  file %s: non c'è" % real)
            log.headers(">", self.headers.items())
            log.headers("<", self.answer)
    def send_response(self, code, message=None):
        self.status, self.answer = int(code), []
        super().send_response(code, message)
    def send_header(self, key, value):
        if key.lower() == "content-length": self.size = 0 if self.command == "HEAD" else int(value)
        if self.status is not None: self.answer.append((key, value))
        super().send_header(key, value)
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()
    def log_message(self, *a): pass
    def answer_json(self, value, status=200):
        body = json.dumps(value).encode()
        self.send_response(status); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers()
        self.wfile.write(body)
    def polled(self, value):
        new, old = log.changed(self.path, value)
        self.quiet = not new
        if new: log.say(2, "  %s: %s%s" % (self.path, value, "" if old is None else " (prima %s)" % old))
        self.answer_json(value)
    def do_GET(self):
        if self.path == "/__texts": self.polled(texts_state())      # for lib/story-live.js: the story's Markdown files, watched on the local server
        elif self.path == "/__dev": self.polled({**state(), **({"log": log.level} if log.level else {})})      # for lib/dev-tag.js: which copy this is and when it last changed
        else: super().do_GET()
    def do_POST(self):      # the bug reports of the game, only when logging
        if self.path != "/__report" or not log.level: return self.send_error(404)
        host = self.headers.get("Host", "")
        if host not in ("127.0.0.1:%d" % PORT, "localhost:%d" % PORT) or self.headers.get("Origin") != "http://" + host: return self.send_error(403)
        try: size = int(self.headers.get("Content-Length"))
        except (TypeError, ValueError): return self.send_error(411)
        if not 0 <= size <= MAX_REPORT:
            left = min(max(size, 0), 4 * MAX_REPORT)      # read away, or the browser never sees the refusal
            while left > 0 and (chunk := self.rfile.read(min(left, 65536))): left -= len(chunk)
            return self.send_error(413)
        try:
            data = json.loads(self.rfile.read(size))
            shot = data.pop("screenshot", None)
            image = None
            if shot:
                head, coded = shot.split(",", 1)
                kind = {"data:image/jpeg;base64": "jpg", "data:image/png;base64": "png"}[head]
                image = ("shot." + kind, base64.b64decode(coded, validate=True))
        except (ValueError, KeyError, AttributeError, TypeError, RecursionError): return self.send_error(400)
        folder = save_report(data, image)
        log.say(1, "rapporto di bug salvato in %s" % folder)
        self.answer_json({"saved": folder})

def save_report(data, image):      # the name is the server's, never taken from what came
    base = os.path.join(ROOT, "reports", time.strftime("%Y%m%d-%H%M%S"))
    path, n = base, 1
    while True:
        try: os.makedirs(path); break
        except FileExistsError: n += 1; path = "%s-%d" % (base, n)
    with open(os.path.join(path, "report.json"), "w", encoding="utf-8") as f: json.dump(data, f, ensure_ascii=False, indent=1)
    if image:
        with open(os.path.join(path, image[0]), "wb") as f: f.write(image[1])
    return os.path.relpath(path, ROOT).replace(os.sep, "/")

def commit():
    try: return subprocess.run(["git", "-C", ROOT, "rev-parse", "--short", "HEAD"], capture_output=True, text=True, timeout=5).stdout.strip() or "?"
    except (OSError, subprocess.SubprocessError): return "?"

def texts_state():
    stamp = 0
    folder = os.path.join(ROOT, "lib", "story", "testi")
    try: names = os.listdir(folder)
    except OSError: names = []
    for name in names:
        try:
            st = os.stat(os.path.join(folder, name))
            stamp = max(stamp, st.st_mtime_ns + st.st_size)
        except OSError: pass
    return {"stamp": stamp}

def state():
    stamp = 0
    texts = os.path.join(ROOT, "lib", "story", "testi")
    for top in ("index.html", "play", "main.js", "style.css", "layers", "lib", "data", "models", "sounds"):
        path = os.path.join(ROOT, top)
        if os.path.isfile(path): stamp = max(stamp, os.path.getmtime(path))
        for folder, _, files in os.walk(path):
            if os.path.abspath(folder).startswith(texts): continue      # seen by /__texts: updated live, not a reload
            for name in files:
                try: stamp = max(stamp, os.path.getmtime(os.path.join(folder, name)))
                except OSError: pass
    try:
        with open(os.path.join(ROOT, ".git", "HEAD")) as f: branch = f.read().strip().split("refs/heads/")[-1][:40]
    except OSError: branch = "?"
    return {"stamp": int(stamp), "branch": branch}

url = f"http://127.0.0.1:{PORT}/"
try:
    server = Server(("127.0.0.1", PORT), functools.partial(Handler, directory=ROOT))
except OSError:
    print(f"Port {PORT} is busy; the map may already be running at {url}")
    if "--open" in sys.argv: webbrowser.open(url)
    sys.exit(0)
print(f"Bologna in 3D is running at {url}\nClose this window or press Ctrl+C to stop it.")
if "--open" in sys.argv: webbrowser.open(url)
if LEVEL:
    log.say(1, "log -%s: cartella %s, ramo %s, commit %s, porta %d; premi U nel gioco per un rapporto di bug" % ("v" * LEVEL, ROOT, state()["branch"], commit(), PORT))
    log.watch(state)
try: server.serve_forever()
except KeyboardInterrupt:
    if LEVEL: log.stats("riepilogo")
