// The recordings in sounds/ (sources in sounds/CREDITS.txt), shared by every part of the game that makes noise. Nothing is
// fetched until somebody asks for it, a few files at a time; decoded buffers work in any audio context.
export const series = (stem, n, from = 1) => Array.from({ length: n - from + 1 }, (_, i) => `${stem}-${i + from}`);
export const buffers = {};
const pending = {}, queue = [];
let busy = 0;
function pump() {
  while (busy < 4 && queue.length) {
    const job = queue.shift(); busy++;
    fetch(`sounds/${job.name}.${job.ext}`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(d => job.ac.decodeAudioData(d))
      .then(b => { job.done(buffers[job.name] = b); }, e => { console.warn('sound', job.name, e); job.done(null); })
      .finally(() => { busy--; pump(); });
  }
}
// A promise of the decoded take. urgent = somebody wants to hear it now: it goes to the head of the queue.
export function load(ac, name, urgent = false, ext = 'mp3') {
  if (buffers[name]) return Promise.resolve(buffers[name]);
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
