"""Logging of the local server (tools/serve.py -v, -vv, -vvv), on stderr. Standard library only, nothing kept in files."""
import collections, sys, threading, time, traceback

SLOW_MS = 500
STATS_EVERY = 30
MAIN_HEADERS = ("Content-Type", "Content-Length", "Range", "If-Modified-Since", "Cache-Control", "Last-Modified")


class Log:
    def __init__(self, level):
        self.level = level
        self.lock = threading.Lock()
        self.started = time.monotonic()
        self.total = self.sent = self.errors = self.slow = self.open = 0
        self.statuses = collections.Counter()
        self.seen = {}      # last answer of each polled address, to show only what changes at -v

    def say(self, level, text):
        if self.level < level:
            return
        stamp = "%s +%.3f" % (time.strftime("%H:%M:%S"), time.monotonic() - self.started)
        with self.lock:      # one write per message: lines of parallel requests never mix
            sys.stderr.write("".join("%s %s\n" % (stamp, line) for line in str(text).split("\n")))
            sys.stderr.flush()

    def changed(self, key, value):
        with self.lock:
            old = self.seen.get(key)
            self.seen[key] = value
        return old != value, old

    def request(self, method, path, status, size, ms):
        with self.lock:
            self.total += 1
            self.sent += size
            self.errors += status >= 400
            self.slow += ms > SLOW_MS
            self.statuses[status] += 1
        marks = (" ERRORE" if status >= 400 else "") + (" LENTA" if ms > SLOW_MS else "")
        self.say(1, "%s %s %s %d B %.1f ms%s" % (method, path, status, size, ms, marks))

    def headers(self, label, headers):
        if self.level >= 3:
            self.say(3, "\n".join("  %s %s: %s" % (label, k, v) for k, v in headers))
        else:
            self.say(2, "\n".join("  %s %s: %s" % (label, k, v) for k, v in headers if k in MAIN_HEADERS))

    def exception(self):
        kind, value = sys.exc_info()[:2]
        if kind and issubclass(kind, (BrokenPipeError, ConnectionResetError)):
            self.say(2, "connessione chiusa dal browser")
            return
        with self.lock:
            self.errors += 1
        self.say(1, "ERRORE %s: %s" % (kind.__name__ if kind else "?", value))
        self.say(3, traceback.format_exc().rstrip())

    def stats(self, label):
        with self.lock:
            codes = " ".join("%s:%d" % kv for kv in sorted(self.statuses.items()))
            text = "%s: %d richieste, %d B, %d errori, %d lente, %d connessioni aperte, stati %s" % (
                label, self.total, self.sent, self.errors, self.slow, self.open, codes or "nessuno")
        self.say(1, text)

    def watch(self, state):
        """From -vv: what changes in the served copy, and figures every half minute."""
        def run():
            last, told, count = state(), time.monotonic(), 0
            while True:
                time.sleep(2)
                now = state()
                if now != last:
                    self.say(2, "copia servita cambiata: %s -> %s" % (last, now))
                    last = now
                if time.monotonic() - told >= STATS_EVERY:
                    told = time.monotonic()
                    if self.total != count:
                        count = self.total
                        self.stats("finora")
        if self.level >= 2:
            threading.Thread(target=run, daemon=True).start()
