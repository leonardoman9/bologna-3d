// Performance flight recorder: a light ring buffer of per-frame numbers, layer CPU times, game events and
// frame-time spikes, to correlate slow frames with what happens in the game.
//
// Active automatically in debug mode (/play/debug/) and in any mode with ?trace in the address. When inactive
// beginFrame/endFrame/prof are no-ops and main.js does no extra timing.
//
// ctx.perf (window.bologna.perf):
//   active, prof (per-frame layer ms object while active, else null), live { fps, ms, calls, tris, heapMB, spikes,
//   frames, durationMs }, spikes, events, capacity, durationMs, frames
//   start(), stop(), toggle(), clear(), mark(type, data?), export(), download(), summary()
//   mark(type, data): adds { t, type, ...data } to the event ring (cap 5000) and emits performance.mark/timeStamp
//   ('game:' + type).
//   summary(): { durationMs, frames, capacity, fpsAvg, fpsP10, spikes /* count */, events /* count */,
//                topLayers: [{ name, totalMs, avgMs, maxMs }] }
//   export(): { meta, columns, layers, frames: [{ ...columns, layers: { name: ms } }], events, spikes,
//               layerErrors? }  (layerErrors is present only when an error was recorded)
//   recordLayerError({ layer, phase, error|message, stack, x, z, y, surfaceId, revision, pending }):
//   bounded ring of at most 64 distinct errors, separate from the 5000 normal events; repeated identical
//   errors are aggregated (count, t = last occurrence, firstT = first occurrence).
//
// Frames are stored in reused typed arrays; only spikes and per-second aggregates allocate objects regularly.
// Each layer keeps its own column for the entire recording; NaN means no timing was collected.
import { MODE } from './game-mode.js';
import { gpuTimer } from './gpu-timer.js';

const CAP = 16384;
const MAX_EVENTS = 5000;
const MAX_SPIKES = 300;
const MAX_LAYER_ERRORS = 64;
const LAYER_MIN = 0.005;
const SYSTEM_LAYERS = ['_render', '_cull', '_texRelease', '_breach'];     // always kept in the layer slots
const EVENT_WINDOW = 1000;       // ms of events captured around a spike
const EVENT_NEAR = 6;            // max events saved with a spike
const SPIKE_COOLDOWN = 250;      // ms
const SPIKE_FLOOR = 25;          // ms
const BASELINE_MAX_DT = 60;      // ms: EMA ignores anything longer

const COLUMNS = Object.freeze([
  't', 'dt', 'fps', 'calls', 'tris', 'geoms', 'tex', 'progs', 'heap',
  'x', 'z', 'yaw', 'camY', 'lift', 'speed', 'hour', 'quality', 'fine', 'density',
  'mode', 'driver', 'indoor', 'dyn', 'rain', 'snow', 'wet',
  'people', 'movers', 'cars', 'fires', 'paused', 'hidden',
  'gpu',      // ms of the graphics card for the frame (lib/gpu-timer.js), null where not measured
]);
const NCOL = COLUMNS.length;
const EVENT_FIELDS = ['x', 'z', 'speed', 'kind', 'type', 'id', 'step', 'by', 'r', 'mass', 'vx', 'vz'];
const BUS_EVENTS = ['crash', 'impact', 'bang', 'propbreak', 'mission', 'fear', 'pedhit'];

const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;

function autoStart() {
  if (MODE.name === 'debug') return true;
  try { return typeof location === 'object' && new URLSearchParams(location.search).has('trace'); } catch { return false; }
}

function driverKind(ctx) {
  const d = ctx?.driver;
  if (!d) return 0;
  if (d === ctx.traffic?.driving?.api) return 2;
  const k = d.kind;
  if (k === 'train' || k === 'drive' || k === 'bus' || k === 'tram') return 2;
  if (d.vehicle) return 2;
  return 1;      // walk-driver (indoor floors, tower) or seat
}

export function createPerfRecorder(ctx) {
  const col = {};
  for (const name of COLUMNS) col[name] = new Float64Array(CAP);

  let active = false;
  let startedAt = performance.now();     // reference: elapsed = performance.now() - startedAt
  let lastT = 0;                         // elapsed ms at the last recorded frame (or stop)
  let head = 0, count = 0;
  let layerNames, layerIndex, layerCols;
  let pendingSlot = -1, pendingStreet = '';
  // a result comes frames later: it goes to its slot only if that slot still holds the same frame
  let gpu; const gpuTag = [];
  const gpuDone = ({ slot, t }, ms) => { if (ms >= 0 && ms < 2000 && col.t[slot] === t) col.gpu[slot] = ms; };
  let totalFrames = 0, visibleSince = true, lastValidDt = 0;
  const seconds = [];
  let second = null;
  const newLayer = () => new Float32Array(CAP).fill(NaN);
  const resetLayers = () => {
    layerNames = SYSTEM_LAYERS.slice();
    layerIndex = new Map();
    layerCols = [];
    for (let i = 0; i < layerNames.length; i++) { layerIndex.set(layerNames[i], i); layerCols.push(newLayer()); }
  };
  resetLayers();
  const frameProf = {};                  // shared with main.js: layer name -> ms in the current frame
  const eventsBuf = new Array(MAX_EVENTS);
  let evHead = 0, evCount = 0;
  const errorBuf = new Array(MAX_LAYER_ERRORS), errorKeys = new Array(MAX_LAYER_ERRORS);
  let errHead = 0, errCount = 0;
  const spikes = [];

  // spike detection
  let base = 16.67, lastSpikeAt = -1e9, street = '', streetAt = 0;
  let ownsAutoReset = false;             // true when we turned renderer.info.autoReset off to sum every pass of the frame
  // live values
  let liveFps = 0, liveMs = 0, liveAcc = 0, liveFrames = 0;
  let lastCalls = 0, lastTris = 0, lastHeap = -1;

  const elapsed = () => Math.max(0, performance.now() - startedAt);
  const duration = () => active ? Math.max(lastT, elapsed()) : lastT;

  function firstSlot() {
    return count < CAP ? 0 : head;       // when full, head is the oldest slot
  }

  function eventsList() {
    const out = new Array(evCount);
    for (let i = 0; i < evCount; i++) out[i] = eventsBuf[(evHead - evCount + i + MAX_EVENTS) % MAX_EVENTS];
    return out;
  }
  function errorsList() {
    const out = new Array(errCount);
    for (let i = 0; i < errCount; i++) {
      const e = errorBuf[(errHead - errCount + i + MAX_LAYER_ERRORS) % MAX_LAYER_ERRORS];
      out[i] = { ...e };
    }
    return out;
  }
  function clipText(v, max) {
    if (v == null) return '';
    const s = String(v);
    return s.length > max ? s.slice(0, max - 1) + '…' : s;
  }
  function clipStack(v) {
    if (v == null) return '';
    const lines = String(v).split('\n').slice(0, 6).map(l => l.length > 180 ? l.slice(0, 179) + '…' : l);
    return clipText(lines.join('\n'), 900);
  }
  function recordLayerError(info) {
    if (!active || !info) return false;
    const t = r1(elapsed());
    const raw = info.error && typeof info.error === 'object' ? info.error : null;
    const layer = clipText(info.layer || 'unknown', 40);
    const phase = clipText(info.phase || 'update', 40);
    const message = clipText(info.message != null ? info.message : (raw?.message != null ? raw.message : info.error != null ? info.error : 'error'), 240);
    const stack = clipStack(info.stack != null ? info.stack : raw?.stack);
    const surfaceId = info.surfaceId != null ? info.surfaceId : raw?.surfaceId;
    const revision = Number.isFinite(info.revision) ? info.revision : (Number.isFinite(raw?.revision) ? raw.revision : null);
    const pending = Number.isFinite(info.pending) ? info.pending : null;
    const x = Number.isFinite(info.x) ? r2(info.x) : null;
    const y = Number.isFinite(info.y) ? r2(info.y) : null;
    const z = Number.isFinite(info.z) ? r2(info.z) : null;
    const key = `${layer}|${phase}|${surfaceId ?? ''}|${revision ?? ''}|${message}`;
    for (let i = 0; i < errCount; i++) {
      const idx = (errHead - errCount + i + MAX_LAYER_ERRORS) % MAX_LAYER_ERRORS;
      if (errorKeys[idx] !== key) continue;
      const e = errorBuf[idx];
      e.t = t; e.count++;
      if (pending !== null) e.pending = pending;
      if (revision !== null) e.revision = revision;
      if (x !== null) e.x = x; if (y !== null) e.y = y; if (z !== null) e.z = z;
      return true;
    }
    const e = { t, layer, phase, message, count: 1, firstT: t };
    if (stack) e.stack = stack;
    if (x !== null) e.x = x; if (y !== null) e.y = y; if (z !== null) e.z = z;
    if (surfaceId != null) e.surfaceId = surfaceId;
    if (revision !== null) e.revision = revision;
    if (pending !== null) e.pending = pending;
    errorBuf[errHead] = e; errorKeys[errHead] = key;
    errHead = (errHead + 1) % MAX_LAYER_ERRORS;
    if (errCount < MAX_LAYER_ERRORS) errCount++;
    return true;
  }

  function start() {
    if (active) return api;
    active = true;
    pendingSlot = -1;
    visibleSince = true;
    lastValidDt = 0;
    startedAt = performance.now() - lastT;
    liveAcc = 0; liveFrames = 0;
    for (const k in frameProf) frameProf[k] = undefined;
    return api;
  }

  function stop() {
    if (!active) return api;
    lastT = Math.max(lastT, elapsed());
    active = false;
    gpu?.stop();
    pendingSlot = -1;
    if (ownsAutoReset) {
      ownsAutoReset = false;
      const info = ctx?.renderer?.info;
      if (info) { info.autoReset = true; info.reset(); }
    }
    return api;
  }

  function toggle() { return active ? stop() : start(); }

  function clear() {
    head = 0; count = 0; evHead = 0; evCount = 0; spikes.length = 0;
    errHead = 0; errCount = 0; errorBuf.fill(undefined); errorKeys.fill(undefined);
    resetLayers();
    pendingSlot = -1; totalFrames = 0; visibleSince = true; lastValidDt = 0; seconds.length = 0; second = null;
    for (const k in frameProf) delete frameProf[k];
    base = 16.67; lastSpikeAt = -1e9; street = ''; streetAt = 0;
    liveFps = 0; liveMs = 0; liveAcc = 0; liveFrames = 0;
    lastCalls = 0; lastTris = 0; lastHeap = -1;
    lastT = 0;
    if (active) startedAt = performance.now();
  }

  function mark(type, data) {
    if (!active) return false;
    const t = r1(elapsed());
    const e = data == null ? { t, type } : typeof data === 'object' ? { ...data, t, type } : { t, type, n: data };
    eventsBuf[evHead] = e;
    evHead = (evHead + 1) % MAX_EVENTS;
    if (evCount < MAX_EVENTS) evCount++;
    try { performance.mark('game:' + type); performance.clearMarks('game:' + type); } catch {}
    try { if (typeof console !== 'undefined' && console.timeStamp) console.timeStamp('game:' + type); } catch {}
    return true;
  }

  function onBusEvent(type, raw) {
    if (!active) return;
    if (!raw || typeof raw !== 'object') { mark(type); return; }
    let data = null;
    for (let i = 0; i < EVENT_FIELDS.length; i++) {
      const k = EVENT_FIELDS[i], v = raw[k];
      if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) {
        if (!data) data = {};
        data[k] = v;
      }
    }
    mark(type, data || undefined);
  }

  const bus = ctx?.bus;
  if (bus?.on) for (const name of BUS_EVENTS) bus.on(name, e => onBusEvent(name, e));

  if (typeof document === 'object') document.addEventListener('visibilitychange', () => {
    if (document.hidden) visibleSince = false;
  });

  function beginFrame() {
    if (!active) return;
    for (const k in frameProf) frameProf[k] = undefined;
    if (gpu === undefined && ctx?.renderer) gpu = gpuTimer(ctx.renderer, gpuDone);
    gpu?.begin();
    // Sum every render pass of the frame (the fine pass draws the city, AO and the final quad separately): with three's
    // autoReset the info would only hold the last pass, a single full-screen triangle. Restored in stop().
    const info = ctx?.renderer?.info;
    if (info) {
      if (info.autoReset) { info.autoReset = false; ownsAutoReset = true; }
      if (ownsAutoReset) info.reset();
    }
  }

  function recordSpike(s, tNow, dt) {
    const top = [];
    for (let l = 0; l < layerCols.length; l++) {
      const ms = layerCols[l][s];
      if (ms > LAYER_MIN) top.push([layerNames[l], r3(ms)]);
    }
    top.sort((a, b) => b[1] - a[1]);
    if (top.length > 5) top.length = 5;

    const near = [];
    const cutoff = col.t[s] - EVENT_WINDOW;
    for (let j = 0; j < evCount && near.length < EVENT_NEAR; j++) {
      const e = eventsBuf[(evHead - 1 - j + MAX_EVENTS * 2) % MAX_EVENTS];
      if (!e || e.t < cutoff) break;
      if (e.t <= tNow) near.push(e);
    }
    near.reverse();

    spikes.push({
      t: r1(col.t[s]), dt: r1(dt), fps: r1(1000 / dt), base: r1(base), gpu: Number.isFinite(col.gpu[s]) ? r2(col.gpu[s]) : null,
      calls: col.calls[s], tris: col.tris[s], heap: r1(col.heap[s]),
      x: r2(col.x[s]), z: r2(col.z[s]), street: pendingStreet,
      mode: col.mode[s], driver: col.driver[s], indoor: col.indoor[s], hour: r2(col.hour[s]),
      paused: col.paused[s], hidden: col.hidden[s],
      top, events: near,
    });
    if (spikes.length > MAX_SPIKES) spikes.shift();
  }

  // The next rAF interval belongs to the preceding frame's work and context.
  // Leave the newest frame without a duration until its successor arrives.
  // `interrupted` describes the interval (tab hidden or just returned), not the frame: the frame keeps the visibility
  // it had when it was drawn. An interrupted interval may contain a hidden-tab gap, so it never becomes a spike or a
  // baseline sample. A hidden frame is left out of aggregates; the last visible frame before hiding stays active and
  // keeps the latest valid cadence; the hidden gap is discarded.
  function finishInterval(tNow, dt, interrupted) {
    if (pendingSlot < 0 || !(dt > 0)) return;
    const s = pendingSlot;
    const hiddenFrame = col.hidden[s] === 1;
    let dur = dt;
    if (interrupted) {
      if (hiddenFrame) {
        col.dt[s] = dt; col.fps[s] = 1000 / dt;
        return;
      }
      dur = lastValidDt > 0 ? lastValidDt : Math.min(dt, base);
      col.dt[s] = dur; col.fps[s] = 1000 / dur;
    } else {
      col.dt[s] = dt; col.fps[s] = 1000 / dt;
      lastValidDt = dt;
    }
    const sec = Math.floor(col.t[s] / 1000);
    if (!second || second.second !== sec) {
      second = { second: sec, frames: 0, framesActive: 0, dtMs: 0, activeDtMs: 0,
        maxDtMs: 0, over50: 0, layers: {} };
      seconds.push(second);
    }
    second.frames++; second.dtMs += dur; second.maxDtMs = Math.max(second.maxDtMs, dur);
    if (dur > 50) second.over50++;
    if (!col.paused[s] && !hiddenFrame) {
      second.framesActive++; second.activeDtMs += dur;
    }
    for (let l = 0; l < layerCols.length; l++) {
      const ms = layerCols[l][s];
      if (Number.isFinite(ms)) second.layers[layerNames[l]] = (second.layers[layerNames[l]] || 0) + ms;
    }
    if (interrupted || hiddenFrame) return;
    if (dt > Math.max(SPIKE_FLOOR, base * 1.8) && tNow - lastSpikeAt >= SPIKE_COOLDOWN) {
      lastSpikeAt = tNow;
      recordSpike(s, tNow, dt);
    }
    if (dt <= BASELINE_MAX_DT) base += (dt - base) * 0.05;
  }

  function endFrame(dtMs, opts) {
    if (!active) return;
    const tNow = opts && opts.now != null ? Math.max(0, opts.now - startedAt) : elapsed();
    if (tNow < lastT) return;            // clock went backwards (should not happen): skip
    lastT = tNow;

    const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    const hidden = typeof document === 'object' && document.hidden;
    const interrupted = hidden || !visibleSince;
    finishInterval(tNow, dt, interrupted);
    visibleSince = !hidden;
    const c = ctx;
    const info = c?.renderer?.info;
    const rend = info?.render, mem = info?.memory;
    const calls = rend ? rend.calls : -1;
    const tris = rend ? rend.triangles : -1;
    const geoms = mem ? mem.geometries : -1;
    const tex = mem ? mem.textures : -1;
    const progs = info?.programs ? info.programs.length : -1;
    const pm = typeof performance !== 'undefined' ? performance.memory : null;
    const heap = pm && pm.usedJSHeapSize > 0 ? pm.usedJSHeapSize / 1048576 : -1;
    const P = c?.player, cam = c?.camera;
    const x = P?.x ?? 0, z = P?.z ?? 0, yaw = P?.yaw ?? 0;
    const camY = cam?.position?.y ?? 0;
    const lift = P?.lift ?? 0, speed = P?.speed ?? 0;
    const hour = c?.uniforms?.uHour?.value ?? 0;
    const quality = c?.quality ?? -1;
    const fine = c?.fine ? 1 : 0;
    const density = c?.density ?? -1;
    const mode = c?.mode === 'fly' ? 1 : 0;
    const driver = driverKind(c);
    const indoor = c?.indoor ? 1 : 0;
    const dyn = c?.dynRes?.scale ?? 1;
    const wx = c?.weather;
    const rain = wx?.rain ?? 0, snow = wx?.snow ?? 0, wet = wx?.wet ?? 0;
    const people = c?.people?.count ?? -1;
    const movers = c?.movers?.all?.size ?? -1;
    const cars = c?.traffic?.cars?.length ?? c?.traffic?.cars?.size ?? -1;
    const fires = c?.fire?.fires?.length ?? 0;

    const slot = head;
    col.t[slot] = tNow; col.dt[slot] = NaN; col.fps[slot] = NaN; col.gpu[slot] = NaN;
    gpu?.end({ slot, t: tNow });
    col.paused[slot] = c?.paused || c?.frozen ? 1 : 0; col.hidden[slot] = hidden ? 1 : 0;
    col.calls[slot] = calls; col.tris[slot] = tris; col.geoms[slot] = geoms; col.tex[slot] = tex;
    col.progs[slot] = progs; col.heap[slot] = heap;
    col.x[slot] = x; col.z[slot] = z; col.yaw[slot] = yaw; col.camY[slot] = camY;
    col.lift[slot] = lift; col.speed[slot] = speed; col.hour[slot] = hour;
    col.quality[slot] = quality; col.fine[slot] = fine; col.density[slot] = density;
    col.mode[slot] = mode; col.driver[slot] = driver; col.indoor[slot] = indoor; col.dyn[slot] = dyn;
    col.rain[slot] = rain; col.snow[slot] = snow; col.wet[slot] = wet;
    col.people[slot] = people; col.movers[slot] = movers; col.cars[slot] = cars; col.fires[slot] = fires;

    // Keep each measured layer's history. A missing timing is distinct from a measured zero.
    for (let i = 0; i < layerCols.length; i++) layerCols[i][slot] = NaN;
    for (const k in frameProf) {
      const v = frameProf[k];
      if (!Number.isFinite(v) || v < 0) continue;
      let idx = layerIndex.get(k);
      if (idx === undefined) {
        idx = layerCols.length;
        layerIndex.set(k, idx);
        layerNames.push(k);
        layerCols.push(newLayer());
      }
      layerCols[idx][slot] = v;
    }

    head = (head + 1) % CAP;
    if (count < CAP) count++;
    totalFrames++;
    pendingSlot = slot;

    // street name for spikes: refreshed twice a second, never every frame
    if (tNow >= streetAt) {
      streetAt = tNow + 500;
      try {
        const el = typeof document === 'object' ? document.querySelector('#street-now .nm') : null;
        street = el ? (el.textContent || '') : '';
      } catch { /* keep the last one */ }
    }

    pendingStreet = street;

    // live window (half a second), skipping hidden-tab stalls
    if (dt > 0 && !interrupted) {
      liveAcc += dt; liveFrames++;
      if (liveAcc >= 500) {
        liveFps = liveFrames * 1000 / liveAcc;
        liveMs = liveAcc / liveFrames;
        liveAcc = 0; liveFrames = 0;
      }
    }
    lastCalls = calls; lastTris = tris; lastHeap = heap;
  }

  function exportData() {
    const start = firstSlot();
    const frames = new Array(count);
    for (let i = 0; i < count; i++) {
      const s = (start + i) % CAP;
      const f = {};
      for (let ci = 0; ci < NCOL; ci++) {
        const n = COLUMNS[ci];
        f[n] = Number.isFinite(col[n][s]) ? col[n][s] : null;
      }
      const layers = {};
      for (let l = 0; l < layerCols.length; l++) {
        const v = layerCols[l][s];
        if (Number.isFinite(v)) layers[layerNames[l]] = r3(v);
      }
      f.layers = layers;
      frames[i] = f;
    }
    const lastSlot = count ? (head - 1 + CAP) % CAP : 0;
    const win = typeof window === 'object' ? window : null;
    const meta = {
      version: 2,
      timestampUnit: 'ms',
      dtAlignment: 'following-interval',
      totalFrames,
      droppedFrames: totalFrames - count,
      firstFrameMs: count ? r1(col.t[start]) : null,
      lastFrameMs: count ? r1(col.t[lastSlot]) : null,
      recordedAt: new Date().toISOString(),
      url: typeof location === 'object' ? location.href : '',
      userAgent: typeof navigator === 'object' ? navigator.userAgent : '',
      mode: MODE.name,
      viewport: win ? [win.innerWidth, win.innerHeight] : [0, 0],
      dpr: win?.devicePixelRatio ?? 1,
      quality: ctx?.quality ?? (count ? col.quality[lastSlot] : -1),
      fine: ctx?.fine !== undefined ? !!ctx.fine : (count ? !!col.fine[lastSlot] : false),
      density: ctx?.density ?? (count ? col.density[lastSlot] : -1),
      durationMs: r1(duration()),
      frames: count,
      capacity: CAP,
    };
    const out = {
      meta,
      columns: COLUMNS.slice(),
      layers: layerNames.slice(),
      frames,
      events: eventsList(),
      seconds: seconds.map(s => ({ ...s, layers: { ...s.layers } })),
      spikes: spikes.slice(),
    };
    if (errCount) out.layerErrors = errorsList();
    return out;
  }

  function download() {
    const d = new Date(), p2 = n => String(n).padStart(2, '0');
    const name = `bologna-perf-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.json`;
    const blob = new Blob([JSON.stringify(exportData())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return name;
  }

  function summary() {
    const start = firstSlot();
    let sumDt = 0, nFps = 0;
    const fpsList = [];
    for (let i = 0; i < count; i++) {
      const s = (start + i) % CAP;
      const dt = col.dt[s];
      if (dt > 0) { sumDt += dt; fpsList.push(1000 / dt); nFps++; }
    }
    fpsList.sort((a, b) => a - b);
    const fpsAvg = sumDt > 0 ? nFps * 1000 / sumDt : 0;
    const fpsP10 = fpsList.length ? fpsList[Math.min(fpsList.length - 1, Math.floor(fpsList.length * 0.1))] : 0;

    const topLayers = [];
    for (let l = 0; l < layerCols.length; l++) {
      const a = layerCols[l];
      let total = 0, max = 0, used = 0;
      for (let i = 0; i < count; i++) {
        const s = (start + i) % CAP;
        const v = a[s];
        if (Number.isFinite(v)) { total += v; if (v > max) max = v; used++; }
      }
      if (used) topLayers.push({ name: layerNames[l], total, avgMs: total / used, maxMs: max });
    }
    topLayers.sort((a, b) => b.total - a.total);
    const top = topLayers.map(l => ({ name: l.name, totalMs: r3(l.total), avgMs: r3(l.avgMs), maxMs: r3(l.maxMs) }));

    return {
      durationMs: r1(duration()),
      frames: count,
      capacity: CAP,
      fpsAvg: r1(fpsAvg),
      fpsP10: r1(fpsP10),
      spikes: spikes.length,
      events: evCount,
      ...(errCount ? { layerErrors: errCount } : {}),
      topLayers: top,
    };
  }

  const api = {
    get active() { return active; },
    get prof() { return active ? frameProf : null; },
    get live() {
      return {
        fps: r1(liveFps), ms: r1(liveMs), calls: lastCalls, tris: lastTris,
        heapMB: lastHeap >= 0 ? r1(lastHeap) : -1,
        spikes: spikes.length, frames: count, durationMs: r1(duration()),
      };
    },
    get spikes() { return spikes; },
    get events() { return eventsList(); },
    get layerErrors() { return errorsList(); },
    get capacity() { return CAP; },
    get durationMs() { return duration(); },
    get frames() { return count; },
    start, stop, toggle, clear, mark, recordLayerError, export: exportData, download, summary,
    beginFrame, endFrame,
  };

  if (autoStart()) start();
  return api;
}
