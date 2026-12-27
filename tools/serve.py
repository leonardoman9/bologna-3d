"""Serve the map on this computer only. Usage: python3 tools/serve.py [--open]"""
import functools, http.server, json, os, socketserver, sys, webbrowser
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get("PORT", 8017))

class Server(http.server.ThreadingHTTPServer):
    def server_bind(self):  # the stock version does a reverse DNS lookup that can stall for 30+ seconds
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = "localhost", self.server_address[1]

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path == "/__texts":
            body = json.dumps(texts_state()).encode()      # for lib/story-live.js: the story's Markdown files, watched on the local server
        elif self.path == "/__dev":
            body = json.dumps(state()).encode()      # for lib/dev-tag.js: which copy this is and when it last changed
        else: return super().do_GET()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers()
        self.wfile.write(body)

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
try: server.serve_forever()
except KeyboardInterrupt: pass
