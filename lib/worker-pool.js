// A small pool of module Web Workers for pure CPU work (ground draping, far-city geometry), with a plain
// request/response protocol and transferable buffers. Nothing here touches the DOM or the game state: tasks take
// plain data and return plain data. If Workers are unavailable, fail to load or throw, every task rejects and the
// caller falls back to its synchronous path. Idle workers are terminated to give their memory back.
export class WorkerPool {
  constructor(url, { size = 2, idle = 15000 } = {}) {
    this.url = url; this.size = Math.max(1, size); this.idle = idle;
    this.workers = []; this.queue = []; this.seq = 0; this.spawnFails = 0;
  }
  get ok() { return typeof Worker === 'function' && this.spawnFails < 2; }
  // transfer: ArrayBuffers (or typed arrays whose buffers) moved to the worker without copying
  run(task, data, transfer = []) {
    return new Promise((resolve, reject) => {
      if (!this.ok) { reject(new Error('workers unavailable')); return; }
      this.queue.push({ id: ++this.seq, task, data, transfer, resolve, reject });
      this._pump();
    });
  }
  _idleWorker() { return this.workers.find(w => !w.busy && w.alive); }
  _spawn() {
    let w;
    try { w = new Worker(this.url, { type: 'module' }); }
    catch (e) { this.spawnFails = 2; return null; }
    const slot = { w, busy: null, alive: true, timer: 0 };
    this.workers.push(slot);
    w.onmessage = e => {
      const m = e.data, job = slot.busy; if (!job || m.id !== job.id) return;
      slot.busy = null;
      if (m.ok) job.resolve(m.result); else job.reject(new Error(m.error || 'worker task failed'));
      this._done(slot);
    };
    const dead = err => {
      if (!slot.alive) return;
      slot.alive = false; this.spawnFails++;
      const i = this.workers.indexOf(slot); if (i >= 0) this.workers.splice(i, 1);
      try { w.terminate(); } catch {}
      const job = slot.busy; slot.busy = null;
      if (job) job.reject(new Error('worker failed: ' + (err?.message || 'error')));
      this._pump();
    };
    w.onerror = e => { e?.preventDefault?.(); dead(new Error(e?.message || 'worker load error')); };
    w.onmessageerror = () => dead(new Error('worker message error'));
    return slot;
  }
  _pump() {
    while (this.queue.length) {
      let slot = this._idleWorker();
      if (!slot) {
        if (this.workers.length >= this.size) return;
        slot = this._spawn(); if (!slot) { this._failQueue(); return; }
      }
      const job = this.queue.shift(); slot.busy = job;
      clearTimeout(slot.timer); slot.timer = 0;
      try { slot.w.postMessage({ id: job.id, task: job.task, data: job.data }, job.transfer); }
      catch (e) { slot.busy = null; job.reject(e); this._done(slot); }
    }
  }
  _failQueue() {
    for (const job of this.queue.splice(0)) job.reject(new Error('workers unavailable'));
  }
  _done(slot) {
    if (this.queue.length) { this._pump(); return; }
    slot.timer = setTimeout(() => {
      const i = this.workers.indexOf(slot); if (i < 0 || slot.busy) return;
      this.workers.splice(i, 1); slot.alive = false; try { slot.w.terminate(); } catch {}
    }, this.idle);
  }
  terminate() {
    for (const slot of this.workers) { clearTimeout(slot.timer); slot.alive = false; try { slot.w.terminate(); } catch {} }
    this.workers.length = 0; this._failQueue();
  }
}
let shared = null;
// The game-wide pool, created on first use. Size leaves one core to the main thread.
export function worldPool(url) {
  if (shared) return shared;
  const cores = (typeof navigator === 'object' && navigator.hardwareConcurrency) || 4;
  shared = new WorkerPool(url, { size: Math.max(2, Math.min(4, cores - 1)) });
  return shared;
}
