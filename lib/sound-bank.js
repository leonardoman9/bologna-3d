// The recordings in sounds/ (sources in sounds/CREDITS.txt), shared by every part of the game that makes noise. Nothing is
// fetched until somebody asks for it, a few files at a time; decoded buffers work in any audio context.
export const series = (stem, n, from = 1) => Array.from({ length: n - from + 1 }, (_, i) => `${stem}-${i + from}`);
const store = {};
const pending = {}, queue = [];
let busy = 0;

// Decoded buffers live in `store`; `buffers` is a proxy so that every direct read (many callers look a take up
// themselves) counts as a use for the LRU below. Decoded audio is kept generously: the startup warm-up alone loads
// a few hundred short takes, and a low count limit would make them fight each other and reload continuously.
const MAX_BUFFERS = 420, MAX_IDLE_SECONDS = 120, SWEEP_SECONDS = 5;
const used = new Map();
let nextSweep = 0;
const nowSeconds = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

// Pure choice of buffers to drop: entries = [{ name, lastUse }], times in seconds.
// First those unused for longer than maxIdle, then the least recently used ones until at most maxBuffers remain.
export function chooseEvictions(entries, maxBuffers, maxIdle, now) {
  const sorted = entries.slice().sort((a, b) => a.lastUse - b.lastUse);
  const out = [], dropped = new Set();
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    if (now - e.lastUse > maxIdle) { out.push(e.name); dropped.add(e.name); }
  }
  let remaining = sorted.length - out.length;
  for (let i = 0; i < sorted.length && remaining > maxBuffers; i++) {
    const e = sorted[i];
    if (dropped.has(e.name)) continue;
    out.push(e.name); dropped.add(e.name); remaining--;
  }
  return out;
}

// Drop aged or excess buffers. Never touches a buffer being read right now (the read has just renewed its lastUse)
// or one still being fetched (those are not in `store` yet); active AudioBufferSourceNodes keep their own reference.
function sweep() {
  const now = nowSeconds();
  if (now < nextSweep && used.size <= MAX_BUFFERS) return;
  nextSweep = now + SWEEP_SECONDS;
  if (!used.size) return;
  const entries = [];
  used.forEach((lastUse, name) => { if (store[name]) entries.push({ name, lastUse }); else used.delete(name); });
  let over = entries.length > MAX_BUFFERS, old = false;
  if (!over) for (let i = 0; i < entries.length; i++) if (now - entries[i].lastUse > MAX_IDLE_SECONDS) { old = true; break; }
  if (!over && !old) return;
  const victims = chooseEvictions(entries, MAX_BUFFERS, MAX_IDLE_SECONDS, now);
  for (let i = 0; i < victims.length; i++) { delete store[victims[i]]; used.delete(victims[i]); }
}

export const buffers = new Proxy(store, {
  get(target, prop, receiver) {
    if (typeof prop !== 'string') return Reflect.get(target, prop, receiver);
    const b = target[prop];
    if (b) used.set(prop, nowSeconds());
    return b;
  },
});

function pump() {
  while (busy < 4 && queue.length) {
    const job = queue.shift(); busy++;
    fetch(`sounds/${job.name}.${job.ext}`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(d => job.ac.decodeAudioData(d))
      .then(b => {
        if (b) {
          delete pending[job.name];
          store[job.name] = b; used.set(job.name, nowSeconds()); sweep();
          job.done(b);
        } else job.done(null);
      }, e => { console.warn('sound', job.name, e); job.done(null); })
      .finally(() => { busy--; pump(); });
  }
}
// A promise of the decoded take. urgent = somebody wants to hear it now: it goes to the head of the queue.
export function load(ac, name, urgent = false, ext = 'mp3') {
  const have = buffers[name];
  if (have) { sweep(); return Promise.resolve(have); }
  sweep();
  if (!pending[name]) {
    let done; pending[name] = new Promise(r => { done = r; });
    queue[urgent ? 'unshift' : 'push']({ ac, name, ext, done }); pump();
  } else if (urgent) { const i = queue.findIndex(j => j.name === name); if (i > 0) queue.unshift(...queue.splice(i, 1)); }
  return pending[name];
}
// One of a list at random, never the same twice in a row
export function chooser(list) {
  let last = -1;
  return (from = list) => {
    if (!from.length) return null;
    let i = Math.floor(Math.random() * from.length);
    if (from.length > 1 && from[i] === last) i = (i + 1 + Math.floor(Math.random() * (from.length - 1))) % from.length;
    return last = from[i];
  };
}
