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
//   export(): { meta, columns, layers, frames: [{ ...columns, layers: { name: ms } }], events, spikes }
//
// Frames are stored in reused typed arrays (8192 frames, columns listed in COLUMNS); only spikes allocate objects.
// Layers are stored in fixed slots (max 64 names, first seen wins), value > 0.005 ms.
import { MODE } from './game-mode.js';

const CAP = 8192;
const MAX_LAYERS = 64;
const MAX_EVENTS = 5000;
const MAX_SPIKES = 300;
const LAYER_MIN = 0.005;
const SYSTEM_LAYERS = ['_render', '_cull', '_texRelease', '_breach'];     // always kept in the layer slots
const EVENT_WINDOW = 1000;       // ms of events captured around a spike
const EVENT_NEAR = 6;            // max events saved with a spike
const SPIKE_COOLDOWN = 250;      // ms
const SPIKE_FLOOR = 25;          // ms
const SPIKE_MAX_DT = 90;         // ms: longer gaps (hidden tab, menu) are not spikes
const BASELINE_MAX_DT = 60;      // ms: EMA ignores anything longer

const COLUMNS = Object.freeze([
  't', 'dt', 'fps', 'calls', 'tris', 'geoms', 'tex', 'progs', 'heap',
  'x', 'z', 'yaw', 'camY', 'lift', 'speed', 'hour', 'quality', 'fine', 'density',
  'mode', 'driver', 'indoor', 'dyn', 'rain', 'snow', 'wet',
  'people', 'movers', 'cars', 'fires',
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
  let layerNames, layerIndex, layerCols, layerAvg;
  const resetLayers = () => {
    layerNames = SYSTEM_LAYERS.slice();
    layerIndex = new Map();
    layerCols = [];
    layerAvg = new Float64Array(MAX_LAYERS);
    for (let i = 0; i < layerNames.length; i++) { layerIndex.set(layerNames[i], i); layerCols.push(new Float32Array(CAP)); }
  };
  resetLayers();
  const frameProf = {};                  // shared with main.js: layer name -> ms in the current frame
  const eventsBuf = new Array(MAX_EVENTS);
  let evHead = 0, evCount = 0;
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

  function start() {
    if (active) return api;
    active = true;
    startedAt = performance.now() - lastT;
    liveAcc = 0; liveFrames = 0;
    for (const k in frameProf) frameProf[k] = 0;
    return api;
  }

  function stop() {
    if (!active) return api;
    lastT = Math.max(lastT, elapsed());
    active = false;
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
    resetLayers();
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
    const e = data == null ? { t, type } : typeof data === 'object' ? { t, type, ...data } : { t, type, n: data };
    eventsBuf[evHead] = e;
    evHead = (evHead + 1) % MAX_EVENTS;
    if (evCount < MAX_EVENTS) evCount++;
    try { performance.mark('game:' + type); } catch {}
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

  function beginFrame() {
    if (!active) return;
    for (const k in frameProf) frameProf[k] = 0;
    // Sum every render pass of the frame (the fine pass draws the city, AO and the final quad separately): with three's
    // autoReset the info would only hold the last pass, a single full-screen triangle. Restored in stop().
    const info = ctx?.renderer?.info;
    if (info) {
      if (info.autoReset) { info.autoReset = false; ownsAutoReset = true; }
      if (ownsAutoReset) info.reset();
    }
  }

  function recordSpike(tNow, dt, fps, calls, tris, heap, x, z, mode, driver, indoor, hour) {
    // top layers of this frame (frameProf has not been reset yet: beginFrame runs at the start of the next frame)
    const top = [];
    for (const k in frameProf) {
      const v = frameProf[k];
      if (v > LAYER_MIN) top.push([k, v]);
    }
    top.sort((a, b) => b[1] - a[1]);
    if (top.length > 5) top.length = 5;
    for (let i = 0; i < top.length; i++) top[i][1] = r3(top[i][1]);

    // last events within 1 second, oldest to newest, max 6
    const near = [];
    const cutoff = tNow - EVENT_WINDOW;
    for (let j = 0; j < evCount && near.length < EVENT_NEAR; j++) {
      const e = eventsBuf[(evHead - 1 - j + MAX_EVENTS * 2) % MAX_EVENTS];
      if (!e || e.t < cutoff) break;
      near.push(e);
    }
    near.reverse();

    spikes.push({
      t: r1(tNow), dt: r1(dt), fps: r1(fps), base: r1(base),
      calls, tris, heap: heap >= 0 ? r1(heap) : -1,
      x: r2(x), z: r2(z), street,
      mode, driver, indoor, hour: r2(hour),
      top, events: near,
    });
    if (spikes.length > MAX_SPIKES) spikes.shift();
  }

  function endFrame(dtMs, opts) {
    if (!active) return;
    const tNow = opts && opts.now != null ? Math.max(0, opts.now - startedAt) : elapsed();
    if (tNow < lastT) return;            // clock went backwards (should not happen): skip
    lastT = tNow;

    const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    const fps = dt > 0 ? 1000 / dt : 0;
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
    col.t[slot] = tNow; col.dt[slot] = dt; col.fps[slot] = fps;
    col.calls[slot] = calls; col.tris[slot] = tris; col.geoms[slot] = geoms; col.tex[slot] = tex;
    col.progs[slot] = progs; col.heap[slot] = heap;
    col.x[slot] = x; col.z[slot] = z; col.yaw[slot] = yaw; col.camY[slot] = camY;
    col.lift[slot] = lift; col.speed[slot] = speed; col.hour[slot] = hour;
    col.quality[slot] = quality; col.fine[slot] = fine; col.density[slot] = density;
    col.mode[slot] = mode; col.driver[slot] = driver; col.indoor[slot] = indoor; col.dyn[slot] = dyn;
    col.rain[slot] = rain; col.snow[slot] = snow; col.wet[slot] = wet;
    col.people[slot] = people; col.movers[slot] = movers; col.cars[slot] = cars; col.fires[slot] = fires;

    // layer times: fixed slots (max 64 names, the 4 system ones reserved). When all the game slots are taken, a new
    // layer that costs noticeably more than the weakest one ever seen takes its slot (old history for it is dropped).
    for (let i = 0; i < layerCols.length; i++) layerCols[i][slot] = 0;
    for (const k in frameProf) {
      const v = frameProf[k];
      if (!(v > LAYER_MIN)) continue;
      let idx = layerIndex.get(k);
      if (idx === undefined) {
        if (layerCols.length < MAX_LAYERS) {
          idx = layerCols.length;
          layerIndex.set(k, idx);
          layerNames.push(k);
          layerCols.push(new Float32Array(CAP));
          layerAvg[idx] = v;
        } else {
          let weak = -1, wa = Infinity;
          for (let i = SYSTEM_LAYERS.length; i < MAX_LAYERS; i++) if (layerAvg[i] < wa) { wa = layerAvg[i]; weak = i; }
          if (weak >= 0 && v > wa * 1.25 + 0.05) {
            layerIndex.delete(layerNames[weak]);
            layerCols[weak].fill(0);
            layerNames[weak] = k;
            layerIndex.set(k, weak);
            layerAvg[weak] = v;
            idx = weak;
          }
        }
      }
      if (idx !== undefined) layerCols[idx][slot] = v;
    }
    for (let i = 0; i < layerCols.length; i++) {
      const v = layerCols[i][slot];
      layerAvg[i] += (v - layerAvg[i]) * (v > 0 ? 0.05 : 0.01);
    }

    head = (head + 1) % CAP;
    if (count < CAP) count++;

    // street name for spikes: refreshed twice a second, never every frame
    if (tNow >= streetAt) {
      streetAt = tNow + 500;
      try {
        const el = typeof document === 'object' ? document.querySelector('#street-now .nm') : null;
        street = el ? (el.textContent || '') : '';
      } catch { /* keep the last one */ }
    }

    // spike: threshold built from the pre-update baseline; baseline filters out long gaps
    if (dt > 0 && dt <= SPIKE_MAX_DT && dt > Math.max(SPIKE_FLOOR, base * 1.8) && (tNow - lastSpikeAt) >= SPIKE_COOLDOWN) {
      lastSpikeAt = tNow;
      recordSpike(tNow, dt, fps, calls, tris, heap, x, z, mode, driver, indoor, hour);
    }
    if (dt > 0 && dt <= BASELINE_MAX_DT) base += (dt - base) * 0.05;

    // live window (half a second), skipping hidden-tab stalls
    if (dt > 0 && dt <= 250) {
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
        f[n] = col[n][s];
      }
      const layers = {};
      for (let l = 0; l < layerCols.length; l++) {
        const v = layerCols[l][s];
        if (v > LAYER_MIN) layers[layerNames[l]] = r3(v);
      }
      f.layers = layers;
      frames[i] = f;
    }
    const lastSlot = count ? (head - 1 + CAP) % CAP : 0;
    const win = typeof window === 'object' ? window : null;
    const meta = {
      version: 1,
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
    return {
      meta,
      columns: COLUMNS.slice(),
      layers: layerNames.slice(),
      frames,
      events: eventsList(),
      spikes: spikes.slice(),
    };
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
        if (v > 0) { total += v; if (v > max) max = v; used++; }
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
    get capacity() { return CAP; },
    get durationMs() { return duration(); },
    get frames() { return count; },
    start, stop, toggle, clear, mark, export: exportData, download, summary,
    beginFrame, endFrame,
  };

  if (autoStart()) start();
  return api;
}
