"""Serve the map on this computer only. Usage: python3 tools/serve.py [--open]"""
import functools, http.server, os, socketserver, sys, webbrowser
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
