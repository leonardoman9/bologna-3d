// node tools/perf-report.mjs <file.json> [--top N] [--slow N] [--json]
// Reads an export of the debug flight recorder (lib/perf-recorder.js) and prints a readable report:
// session summary, CPU cost per layer, spikes classified by probable cause and the slowest frames with
// their context, and how event types line up with spikes. No dependencies; exit code 1 on usage errors
// or invalid files. See piani/telemetria.md for the schema and how to read the numbers.
import { readFileSync } from 'node:fs';

const USAGE = `Uso: node tools/perf-report.mjs <file.json> [opzioni]

Legge un file esportato dal flight recorder (lib/perf-recorder.js) e stampa un rapporto leggibile.

Opzioni:
  --top N     quanti layer mostrare in classifica (default 8)
  --slow N    quanti frame lenti elencare con il contesto (default 10)
  --json      stampa il rapporto in JSON strutturato invece che in testo
  --help, -h  mostra questo aiuto

Se il file non contiene "spikes", gli scatti vengono ricavati dai frame con
dt oltre max(25 ms, 1.8 × mediana) usando frames[].layers.

Esempi:
  node tools/perf-report.mjs telemetria.json
  node tools/perf-report.mjs telemetria.json --top 12 --slow 5
  node tools/perf-report.mjs telemetria.json --json > rapporto.json`;

const WINDOW_MS = 1000;         // nearby events: within ±1 s of a spike
const DEFAULT_TOP = 8, DEFAULT_SLOW = 10;

function parseArgs(argv) {
  const out = { file: null, top: DEFAULT_TOP, slow: DEFAULT_SLOW, json: false, help: false };
  const positiveInt = (flag, raw) => {
    if (raw === undefined || raw === null || !/^\d+$/.test(String(raw))) throw new Error(`${flag} richiede un numero intero positivo`);
    const n = Number(raw);
    if (!Number.isSafeInteger(n) || n < 1) throw new Error(`${flag} richiede un numero intero positivo`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--json') out.json = true;
    else if (a === '--top' || a === '--slow') {
      const n = positiveInt(a, argv[++i]);
      out[a === '--top' ? 'top' : 'slow'] = n;
    } else if (a.startsWith('--top=') || a.startsWith('--slow=')) {
      const eq = a.indexOf('='), flag = a.slice(0, eq);
      out[flag === '--top' ? 'top' : 'slow'] = positiveInt(flag, a.slice(eq + 1));
    } else if (a === '-' || !a.startsWith('-')) {
      if (out.file) throw new Error(`troppi file: ${a}`);
      out.file = a;
    } else throw new Error(`opzione sconosciuta: ${a}`);
  }
  if (!out.help && !out.file) throw new Error('manca il file JSON da analizzare');
  return out;
}

function fail(message, showUsage = false) {
  console.error(`errore: ${message}`);
  if (showUsage) console.error(`\n${USAGE}`);
  process.exit(1);
}

let opts;
try { opts = parseArgs(process.argv.slice(2)); }
catch (e) { fail(e.message, true); }
if (opts.help) { console.log(USAGE); process.exit(0); }

let data;
try { data = JSON.parse(readFileSync(opts.file, 'utf8')); }
catch (e) {
  if (e && e.code === 'ENOENT') fail(`file non trovato: ${opts.file}`);
  if (e && (e.code === 'EACCES' || e.code === 'EISDIR')) fail(`non posso leggere ${opts.file}: ${e.code === 'EISDIR' ? 'è una cartella' : 'permesso negato'}`);
  fail(`file non valido (${opts.file}): ${e.message}`);
}
if (!isObj(data)) fail(`file non valido (${opts.file}): atteso un oggetto JSON esportato dal flight recorder`);
if (!Array.isArray(data.frames)) fail(`file non valido (${opts.file}): manca l'array "frames"`);
if (data.spikes !== undefined && !Array.isArray(data.spikes)) fail(`file non valido (${opts.file}): "spikes" deve essere un array`);
if (data.events !== undefined && !Array.isArray(data.events)) fail(`file non valido (${opts.file}): "events" deve essere un array`);

const warnings = [];
const meta = isObj(data.meta) ? data.meta : (warnings.push('meta assente: i dati della sessione sono mostrati come n/d'), {});
const rawFrames = data.frames.filter(isObj);
if (rawFrames.length !== data.frames.length) warnings.push(`${data.frames.length - rawFrames.length} frame non validi ignorati`);
const legacyAlignment = meta.dtAlignment !== 'following-interval';
const frames = legacyAlignment ? rawFrames.map((fr, i) => ({
  ...fr, dt: rawFrames[i + 1]?.dt ?? null, fps: rawFrames[i + 1]?.fps ?? null,
})) : rawFrames;
if (legacyAlignment) warnings.push('export precedente: intervalli riallineati al frame precedente; la storia dei layer può essere incompleta');
const topEventsRaw = (Array.isArray(data.events) ? data.events : []).filter(isObj);
const rawSpikes = (Array.isArray(data.spikes) ? data.spikes : []).filter(isObj);

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const mean = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
const quantile = (sorted, p) => {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
};
const fmt = (v, digits = 1) => (v === null || v === undefined || !Number.isFinite(v) ? 'n/d' : v.toFixed(digits));
const fmtMs = (v, digits = 1) => (v === null || v === undefined || !Number.isFinite(v) ? 'n/d' : `${v.toFixed(digits)} ms`);
const fmtTris = v => {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'n/d';
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(2)} M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(0)} k`;
  return String(Math.round(v));
};
const fmtSec = ms => (ms === null || ms === undefined || !Number.isFinite(ms) ? 'n/d' : `${(ms / 1000).toFixed(2)} s`);
const str = v => (typeof v === 'string' && v.trim() ? v : null);

// ---- timing base: dt in ms; t is normally ms, but if every timestamp is clearly in seconds we scale it ----
const dts = frames.map(fr => num(fr.dt)).filter(d => d !== null && d > 0);
if (dts.length < frames.length) warnings.push(`${frames.length - dts.length} frame senza dt valido esclusi dalle statistiche fps`);
const sumDt = dts.reduce((a, b) => a + b, 0);
const durationMs = (() => { const m = num(meta.durationMs); return m !== null && m > 0 ? m : sumDt; })();
let maxT = 0;
const seeT = v => { const n = num(v); if (n !== null) maxT = Math.max(maxT, Math.abs(n)); };
for (const fr of frames) seeT(fr.t);
for (const e of topEventsRaw) seeT(e.t);
for (const s of rawSpikes) { seeT(s.t); if (Array.isArray(s.events)) for (const e of s.events) if (isObj(e)) seeT(e.t); }
const tScale = meta.timestampUnit === 'ms' ? 1 : maxT > 0 && durationMs > 0 && maxT < (durationMs / 1000) * 2 ? 1000 : 1;
const T = v => { const n = num(v); return n === null ? null : n * tScale; };
const timeNote = tScale === 1000 ? 'tempi t convertiti da secondi a ms' : null;
if (timeNote) warnings.push(timeNote);

if (frames.length === 0) warnings.push('nessun frame nel file');
if (num(meta.frames) !== null && frames.length > 0 && num(meta.frames) !== frames.length) warnings.push(`meta.frames=${meta.frames} ma il file contiene ${frames.length} frame`);

// ---- fps / dt / heap / calls / tris ----
const dtSorted = [...dts].sort((a, b) => a - b);
const fpsSorted = dts.map(d => 1000 / d).sort((a, b) => a - b);
const fpsStats = {
  avg: dts.length ? (1000 * dts.length) / sumDt : null,
  median: quantile(fpsSorted, 0.5),
  p95: quantile(fpsSorted, 0.95),
  p99: quantile(fpsSorted, 0.99),
  max: fpsSorted.length ? fpsSorted[fpsSorted.length - 1] : null,
  low1: (() => {
    if (!dtSorted.length) return null;
    const k = Math.max(1, Math.ceil(dtSorted.length * 0.01));
    return 1000 / mean(dtSorted.slice(-k));       // average fps of the slowest 1% frames
  })(),
};
const dtStats = {
  median: quantile(dtSorted, 0.5),
  p95: quantile(dtSorted, 0.95),
  p99: quantile(dtSorted, 0.99),
  max: dtSorted.length ? dtSorted[dtSorted.length - 1] : null,
};
const framesOver22 = dts.filter(d => d > 22).length;
const framesOver33 = dts.filter(d => d > 33).length;

let heapVals = frames.map(fr => num(fr.heap)).filter(v => v !== null && v >= 0);
// heap is shown in MB; if the export kept usedJSHeapSize (bytes), convert it
if (heapVals.length && quantile([...heapVals].sort((a, b) => a - b), 0.5) > 1e5) heapVals = heapVals.map(v => v / 1048576);
const minOf = vals => vals.reduce((a, b) => (b < a ? b : a), vals[0]);
const maxOf = vals => vals.reduce((a, b) => (b > a ? b : a), vals[0]);
const heap = heapVals.length ? { min: minOf(heapVals), avg: mean(heapVals), max: maxOf(heapVals) } : null;

const series = key => frames.map(fr => num(fr[key])).filter(v => v !== null);
const callsVals = series('calls'), trisVals = series('tris');
const stats = vals => (vals.length ? { avg: mean(vals), max: maxOf(vals) } : null);
const calls = stats(callsVals), tris = stats(trisVals);

// ---- CPU layers (frames that carry a layers object) ----
const layerMap = new Map();
let layerFrameCount = 0, layerFrameSum = 0;
for (const fr of frames) {
  if (!isObj(fr.layers)) continue;
  const entries = Object.entries(fr.layers).map(([k, v]) => [k, num(v)]).filter(([, v]) => v !== null && v >= 0);
  if (!entries.length) continue;
  layerFrameCount++;
  for (const [name, ms] of entries) {
    layerFrameSum += ms;
    let a = layerMap.get(name);
    if (!a) layerMap.set(name, a = { name, totalMs: 0, maxMs: 0, samples: 0 });
    a.totalMs += ms; a.maxMs = Math.max(a.maxMs, ms); a.samples++;
  }
}
const layersAll = [...layerMap.values()].map(a => ({
  name: a.name,
  totalMs: a.totalMs,
  avgMs: a.samples ? a.totalMs / a.samples : null,
  maxMs: a.maxMs,
  sharePct: layerFrameSum > 0 ? (100 * a.totalMs) / layerFrameSum : null,
  samples: a.samples,
})).sort((a, b) => b.totalMs - a.totalMs || a.name.localeCompare(b.name));
const topLayers = layersAll.slice(0, opts.top);
if (!layerFrameCount) warnings.push('nessun frame con dati per layer (frames[].layers)');

// ---- frames indexed by time, for context of spikes ----
const timedFrames = frames.map((fr, idx) => ({ fr, t: T(fr.t), idx }))
  .sort((a, b) => (a.t ?? Infinity) - (b.t ?? Infinity) || a.idx - b.idx);
function nearestFrame(t) {
  if (t === null || !timedFrames.length) return null;
  let lo = 0, hi = timedFrames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((timedFrames[mid].t ?? Infinity) < t) lo = mid + 1; else hi = mid;
  }
  let best = timedFrames[lo];
  if (lo > 0) {
    const prev = timedFrames[lo - 1];
    if (prev.t !== null && (best.t === null || Math.abs(prev.t - t) <= Math.abs(best.t - t))) best = prev;
  }
  return best.t === null ? null : best.fr;
}

function layerTop(layers) {
  if (!isObj(layers)) return [];
  return Object.entries(layers)
    .map(([k, v]) => [k, num(v)]).filter(([, v]) => v !== null && v >= 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// Strip a spike event of internal noise while keeping its fields, with t normalised to ms.
function normEvent(e) {
  if (!isObj(e)) return null;
  const t = T(e.t);
  if (t === null) return null;
  const type = str(e.type) ?? '?';
  return { ...e, t, type };
}

const topEvents = topEventsRaw.map(normEvent).filter(Boolean);

// Nearby events of a spike: those attached by the recorder plus top-level events within ±1 s.
function eventsNear(t, extra) {
  if (t === null) return [];
  const out = new Map();
  const add = e => {
    if (!isObj(e)) return;
    const ne = normEvent(e);
    if (!ne || Math.abs(ne.t - t) > WINDOW_MS) return;
    const label = ne.label ?? ne.name ?? '';
    const key = `${ne.t}|${ne.type}|${label}`;
    if (!out.has(key)) out.set(key, ne);
  };
  if (Array.isArray(extra)) for (const e of extra) add(e);
  for (const e of topEvents) add(e);
  return [...out.values()].sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t) || a.t - b.t);
}

// ---- spikes: from the file if present, otherwise derived from slow frames ----
function rawToSpike(raw, derived) {
  const dt = num(raw.dt);
  const t = T(raw.t);
  const fr = nearestFrame(t);
  let top = [];
  if (Array.isArray(raw.top)) {
    top = raw.top
      .filter(p => Array.isArray(p) && p.length >= 2 && num(p[1]) !== null)
      .map(p => [String(p[0]), num(p[1])])
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }
  if (!top.length && fr) top = layerTop(fr.layers);
  const pick = (a, b) => (a !== undefined && a !== null ? a : b);
  const ctx = {
    street: str(raw.street) ?? str(fr?.street) ?? null,
    indoor: pick(raw.indoor, fr?.indoor) ?? null,
    driver: pick(raw.driver, fr?.driver) ?? null,
    rain: pick(raw.rain, fr?.rain) ?? null,
    snow: pick(raw.snow, fr?.snow) ?? null,
    wet: pick(raw.wet, fr?.wet) ?? null,
    mode: pick(raw.mode, fr?.mode) ?? null,
    hour: num(raw.hour) ?? num(fr?.hour),
    x: num(raw.x) ?? num(fr?.x),
    z: num(raw.z) ?? num(fr?.z),
  };
  const fps = num(raw.fps) ?? (dt !== null && dt > 0 ? 1000 / dt : null);
  return {
    t, dt, fps,
    calls: num(raw.calls) ?? num(fr?.calls),
    tris: num(raw.tris) ?? num(fr?.tris),
    heap: num(raw.heap) ?? num(fr?.heap),
    top,
    events: eventsNear(t, raw.events),
    ctx,
    derived,
  };
}

let derived = false;
let thresholdMs = null;
let spikes;
if (rawSpikes.length) {
  spikes = rawSpikes.map(s => {
    if (!legacyAlignment) return rawToSpike(s, false);
    const at = nearestFrame(T(s.t));
    const i = at ? frames.indexOf(at) : -1;
    if (i <= 0) return null;
    const prev = frames[i - 1];
    if (Math.abs(T(at.t) - T(s.t)) > 1 || !(prev.dt > 0)) return null;
    return rawToSpike({ ...prev, events: s.events }, false);
  }).filter(Boolean);
  if (legacyAlignment && spikes.length < rawSpikes.length) warnings.push(`${rawSpikes.length - spikes.length} spike precedenti alla finestra conservata o senza un frame precedente verificabile esclusi`);
  if (rawSpikes.length !== data.spikes.length) warnings.push(`${data.spikes.length - rawSpikes.length} spike non validi ignorati`);
} else {
  derived = true;
  thresholdMs = dtStats.median !== null ? Math.max(25, 1.8 * dtStats.median) : 25;
  const slowFrames = frames.filter(fr => { const d = num(fr.dt); return !fr.hidden && d !== null && d > thresholdMs; });
  spikes = slowFrames.map(fr => rawToSpike({
    t: fr.t, dt: fr.dt, fps: fr.fps, calls: fr.calls, tris: fr.tris, heap: fr.heap,
    x: fr.x, z: fr.z, street: fr.street, mode: fr.mode, driver: fr.driver, indoor: fr.indoor, hour: fr.hour,
  }, true));
  warnings.push(spikes.length
    ? `spikes assenti o vuoti nel file: ricavati ${spikes.length} scatti dai frame con dt > ${thresholdMs.toFixed(1)} ms (soglia max(25, 1.8 × mediana))`
    : `spikes assenti o vuoti nel file: nessun frame con dt > ${thresholdMs.toFixed(1)} ms (soglia max(25, 1.8 × mediana))`);
}

const weatherOf = s => (s.ctx.rain ? 'pioggia' : s.ctx.snow ? 'neve' : s.ctx.wet ? 'bagnato' : null);
const vehicleOf = s => {
  const d = s.ctx.driver;
  if (d === null || d === undefined || d === false || d === '' || d === 0) return null;
  if (typeof d === 'string') return d;
  if (isObj(d)) return str(d.kind) ?? str(d.name) ?? str(d.type) ?? 'veicolo';
  return 'veicolo';
};
const nonMarkEvent = s => s.events.find(e => e.type !== 'mark') ?? null;

function causeOf(s) {
  if (s.top.length) return { kind: 'layer', cause: s.top[0][0] };
  const ev = nonMarkEvent(s);
  if (ev) return { kind: 'evento', cause: ev.type };
  const w = weatherOf(s);
  if (w) return { kind: 'meteo', cause: w };
  const v = vehicleOf(s);
  if (v) return { kind: 'veicolo', cause: v };
  if (s.ctx.indoor === true || s.ctx.indoor === 1) return { kind: 'contesto', cause: 'indoor' };
  if (s.ctx.street) return { kind: 'strada', cause: s.ctx.street };
  return { kind: 'sconosciuta', cause: 'nessun dato' };
}
for (const s of spikes) s.cause = causeOf(s);

// Group spikes by a set of factors; each spike counts once per factor.
function groupSpikes(list, entriesOf) {
  const map = new Map();
  for (const s of list) {
    const seen = new Map();
    for (const e of entriesOf(s)) {
      if (!e || e.value === null || e.value === undefined || e.value === '') continue;
      const k = `${e.kind}\u0000${e.value}`;
      if (!seen.has(k)) seen.set(k, e);
    }
    for (const [k, e] of seen) {
      let b = map.get(k);
      if (!b) map.set(k, b = { kind: e.kind, value: e.value, count: 0, sumDt: 0, dtN: 0, maxDt: null, sumTop: 0, topN: 0 });
      b.count++;
      if (s.dt !== null) { b.sumDt += s.dt; b.dtN++; b.maxDt = b.maxDt === null ? s.dt : Math.max(b.maxDt, s.dt); }
      if (e.topMs !== undefined && e.topMs !== null) { b.sumTop += e.topMs; b.topN++; }
    }
  }
  return [...map.values()].map(b => ({
    kind: b.kind, value: b.value, count: b.count,
    avgDt: b.dtN ? b.sumDt / b.dtN : null,
    maxDt: b.maxDt,
    ...(b.topN ? { avgTopMs: b.sumTop / b.topN } : {}),
  })).sort((a, b) => b.count - a.count || (b.avgDt ?? -1) - (a.avgDt ?? -1) || a.value.localeCompare(b.value));
}

const byCause = groupSpikes(spikes, s => [{ kind: s.cause.kind, value: s.cause.cause }])
  .map(b => ({ kind: b.kind, cause: b.value, count: b.count, avgDt: b.avgDt, maxDt: b.maxDt }));
const byStreet = groupSpikes(spikes, s => [{ kind: 'strada', value: s.ctx.street ?? 'sconosciuta' }])
  .map(b => ({ street: b.value, count: b.count, avgDt: b.avgDt, maxDt: b.maxDt }));
const byLayer = groupSpikes(spikes, s => (s.top.length ? [{ kind: 'layer', value: s.top[0][0], topMs: s.top[0][1] }] : []))
  .map(b => ({ layer: b.value, count: b.count, avgDt: b.avgDt, maxDt: b.maxDt, avgTopMs: b.avgTopMs ?? null }));
const byContext = groupSpikes(spikes, s => {
  const out = [];
  if (s.ctx.indoor === true || s.ctx.indoor === 1) out.push({ kind: 'luogo', value: 'indoor' });
  else if (s.ctx.indoor === false) out.push({ kind: 'luogo', value: 'all\'aperto' });
  const v = vehicleOf(s); if (v) out.push({ kind: 'veicolo', value: v });
  const w = weatherOf(s); if (w) out.push({ kind: 'meteo', value: w });
  return out;
}).map(b => ({ kind: b.kind, value: b.value, count: b.count, avgDt: b.avgDt, maxDt: b.maxDt }));

// ---- events: totals and association with spikes ----
const spikeEventBuckets = groupSpikes(spikes, s => {
  const types = new Set(s.events.map(e => e.type));
  return [...types].map(t => ({ kind: 'evento', value: t }));
});
const eventSource = topEvents.length ? topEvents : (() => {
  const seen = new Map();
  for (const s of spikes) for (const e of s.events) seen.set(`${e.t}|${e.type}|${e.label ?? e.name ?? ''}`, e);
  return [...seen.values()];
})();
if (!eventSource.length) warnings.push('nessun evento registrato (events vuoto o assente)');
if (!topEvents.length && eventSource.length) warnings.push('events di primo livello assente o vuoto: uso gli eventi allegati agli spike');
const totalByType = new Map();
for (const e of eventSource) totalByType.set(e.type, (totalByType.get(e.type) ?? 0) + 1);
const bucketByType = new Map(spikeEventBuckets.map(b => [b.value, b]));
const allTypes = new Set([...totalByType.keys(), ...bucketByType.keys()]);
const byType = [...allTypes].map(type => {
  const b = bucketByType.get(type);
  return {
    type,
    events: totalByType.get(type) ?? 0,
    spikes: b?.count ?? 0,
    avgDt: b?.avgDt ?? null,
    maxDt: b?.maxDt ?? null,
    sharePct: spikes.length ? (100 * (b?.count ?? 0)) / spikes.length : null,
  };
}).sort((a, b) => b.spikes - a.spikes || (b.avgDt ?? -1) - (a.avgDt ?? -1) || b.events - a.events || a.type.localeCompare(b.type));

// Factors most associated with spikes: event types (marks excluded), top layer, weather, vehicle, indoor, street.
const factorBuckets = groupSpikes(spikes, s => {
  const out = [];
  for (const e of s.events) if (e.type !== 'mark') out.push({ kind: 'evento', value: e.type });
  if (s.top.length) out.push({ kind: 'layer', value: s.top[0][0] });
  const w = weatherOf(s); if (w) out.push({ kind: 'meteo', value: w });
  const v = vehicleOf(s); if (v) out.push({ kind: 'veicolo', value: v });
  if (s.ctx.indoor === true || s.ctx.indoor === 1) out.push({ kind: 'luogo', value: 'indoor' });
  if (s.ctx.street) out.push({ kind: 'strada', value: s.ctx.street });
  return out;
});
const topFactors = factorBuckets.slice(0, 3).map(b => ({
  kind: b.kind, factor: b.value, count: b.count, avgDt: b.avgDt, maxDt: b.maxDt,
  sharePct: spikes.length ? (100 * b.count) / spikes.length : null,
}));

// ---- slowest frames with context ----
const slowAll = [...spikes].sort((a, b) => (b.dt ?? -1) - (a.dt ?? -1)).map(s => ({
  t: s.t, dt: s.dt, fps: s.fps,
  cause: s.cause,
  street: s.ctx.street,
  x: s.ctx.x, z: s.ctx.z,
  indoor: s.ctx.indoor, driver: vehicleOf(s), weather: weatherOf(s), hour: s.ctx.hour,
  top: s.top.slice(0, 3),
  events: s.events.map(e => ({ ...e })),
  derived: s.derived,
}));
const slow = slowAll.slice(0, opts.slow);

// ---- report object ----
const metaSummary = {
  version: meta.version ?? null,
  recordedAt: meta.recordedAt ?? null,
  url: meta.url ?? null,
  userAgent: meta.userAgent ?? null,
  mode: meta.mode ?? null,
  viewport: Array.isArray(meta.viewport) ? meta.viewport.slice(0, 2) : null,
  dpr: num(meta.dpr),
  quality: meta.quality ?? null,
  fine: meta.fine ?? null,
  density: meta.density ?? null,
};
const summary = {
  ...metaSummary,
  durationMs,
  retainedStartMs: num(meta.firstFrameMs) ?? T(frames[0]?.t),
  retainedEndMs: num(meta.lastFrameMs) ?? T(frames.at(-1)?.t),
  totalFrames: num(meta.totalFrames),
  droppedFrames: num(meta.droppedFrames),
  activeFps: legacyAlignment ? null : (() => {
    const active = frames.filter(fr => !fr.paused && !fr.hidden && num(fr.dt) > 0);
    return active.length ? 1000 / mean(active.map(fr => fr.dt)) : null;
  })(),
  seconds: Array.isArray(data.seconds) ? data.seconds.length : null,
  sessionActiveFps: (() => {
    if (!Array.isArray(data.seconds)) return null;
    const valid = data.seconds.filter(s => isObj(s) && num(s.framesActive) >= 0 && num(s.activeDtMs) >= 0);
    const total = valid.reduce((n, s) => n + s.activeDtMs, 0);
    return total > 0 ? 1000 * valid.reduce((n, s) => n + s.framesActive, 0) / total : null;
  })(),
  frames: frames.length,
  fps: fpsStats,
  dt: dtStats,
  framesOver22,
  framesOver33,
  heapMB: heap,
  calls,
  tris,
  layerFrames: layerFrameCount,
  layerFrameAvgMs: layerFrameCount ? layerFrameSum / layerFrameCount : null,
  events: eventSource.length,
  spikes: spikes.length,
  spikesDerived: derived,
  spikesThresholdMs: thresholdMs,
};
const report = {
  summary,
  topLayers,
  spikes: { count: spikes.length, derived, thresholdMs, byCause, byStreet, byLayer, byContext, slow },
  events: { byType, topFactors },
  warnings,
};

if (opts.json) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

// ---- text report ----
const line = (s = '') => console.log(s);
const table = (headers, rows, aligns) => {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i] ?? '').length)));
  const pad = (v, i) => aligns[i] === 'r' ? String(v).padStart(widths[i]) : String(v).padEnd(widths[i]);
  line('  ' + headers.map((h, i) => pad(h, i)).join('  '));
  line('  ' + widths.map(w => '─'.repeat(w)).join('  '));
  for (const r of rows) line('  ' + r.map((v, i) => pad(v ?? '', i)).join('  '));
};
const boolIt = v => (v === true ? 'sì' : v === false ? 'no' : 'n/d');

line('Bologna in 3D — rapporto telemetria');
line();
line('Sessione');
line(`  data: ${metaSummary.recordedAt ?? 'n/d'}`);
if (metaSummary.url) line(`  url: ${metaSummary.url}`);
if (metaSummary.userAgent) line(`  browser: ${metaSummary.userAgent}`);
const vp = Array.isArray(metaSummary.viewport) ? `${metaSummary.viewport[0] ?? '?'}×${metaSummary.viewport[1] ?? '?'}` : 'n/d';
line(`  modalità: ${summary.mode ?? 'n/d'} · qualità: ${summary.quality ?? 'n/d'} · fine: ${boolIt(summary.fine)} · densità: ${summary.density ?? 'n/d'}`);
line(`  viewport: ${vp}${summary.dpr ? ` @ ${summary.dpr}x` : ''}`);
line(`  durata: ${fmtSec(summary.durationMs)} (${Math.round(summary.durationMs)} ms) · frame: ${summary.frames}`);
line(`  finestra conservata: ${fmtSec(summary.retainedStartMs)} – ${fmtSec(summary.retainedEndMs)} · frame scartati: ${fmt(summary.droppedFrames, 0)}`);
if (summary.sessionActiveFps !== null) line(`  fps attivi intera sessione: ${fmt(summary.sessionActiveFps)}`);
if (summary.activeFps !== null) line(`  fps durante gioco attivo: ${fmt(summary.activeFps)} · aggregati al secondo: ${summary.seconds ?? 'n/d'}`);
line(`  fps: medio ${fmt(fpsStats.avg)} · mediana ${fmt(fpsStats.median)} · p95 ${fmt(fpsStats.p95)} · p99 ${fmt(fpsStats.p99)} · max ${fmt(fpsStats.max)} · 1% low ${fmt(fpsStats.low1)}`);
line(`  dt: mediana ${fmtMs(dtStats.median)} · p95 ${fmtMs(dtStats.p95)} · p99 ${fmtMs(dtStats.p99)} · max ${fmtMs(dtStats.max)}`);
line(`  frame lenti: >22 ms ${framesOver22} · >33 ms ${framesOver33}`);
const gpuVals = series('gpu').sort((a, b) => a - b);
line(gpuVals.length ? `  scheda grafica: mediana ${fmt(quantile(gpuVals, .5))} ms · p95 ${fmt(quantile(gpuVals, .95))} ms · ${gpuVals.length} frame misurati (per confronti: sulle GPU Apple può superare la durata del frame)` : '  scheda grafica: non misurata');
line(`  heap: min ${heap ? fmt(heap.min) : 'n/d'} MB · medio ${heap ? fmt(heap.avg) : 'n/d'} MB · picco ${heap ? fmt(heap.max) : 'n/d'} MB`);
line(`  draw call: medio ${calls ? fmt(calls.avg, 0) : 'n/d'} · max ${calls ? fmt(calls.max, 0) : 'n/d'}`);
line(`  triangoli: medio ${tris ? fmtTris(tris.avg) : 'n/d'} · max ${tris ? fmtTris(tris.max) : 'n/d'}`);
line(`  eventi: ${summary.events} · spike: ${spikes.length}${derived ? ` (ricavati, soglia ${fmt(thresholdMs)} ms)` : ''}`);
line();

line(`Top layer per costo CPU${topLayers.length ? ` (${topLayers.length} su ${layersAll.length})` : ''}`);
if (!topLayers.length) {
  line('  nessun dato per layer nei frame');
} else {
  line(`  media per frame con layers: ${fmt(summary.layerFrameAvgMs)} ms (${layerFrameCount} frame)`);
  table(
    ['layer', 'totale', 'medio', 'max', '% totale', 'frame'],
    topLayers.map(l => [l.name, fmtMs(l.totalMs), fmtMs(l.avgMs), fmtMs(l.maxMs), l.sharePct === null ? 'n/d' : `${fmt(l.sharePct)}%`, l.samples]),
    ['l', 'r', 'r', 'r', 'r', 'r'],
  );
}
line();

line(`Spike e frame lenti (${spikes.length}${derived ? ', ricavati dai frame' : ', dal file'})`);
if (!spikes.length) {
  line('  nessuno scatto oltre soglia: nessun frame lento da analizzare');
} else {
  line();
  line('  fattore associato (non causa accertata)');
  table(
    ['causa', 'tipo', 'casi', 'dt medio', 'dt max'],
    byCause.map(c => [c.cause, c.kind, c.count, fmtMs(c.avgDt), fmtMs(c.maxDt)]),
    ['l', 'l', 'r', 'r', 'r'],
  );
  if (byLayer.length) {
    line();
    line('  per layer più pesante del frame');
    table(
      ['layer', 'casi', 'dt medio', 'dt max', 'costo layer medio'],
      byLayer.map(b => [b.layer, b.count, fmtMs(b.avgDt), fmtMs(b.maxDt), fmtMs(b.avgTopMs)]),
      ['l', 'r', 'r', 'r', 'r'],
    );
  }
  line();
  line('  per strada');
  table(
    ['strada', 'casi', 'dt medio', 'dt max'],
    byStreet.map(b => [b.street, b.count, fmtMs(b.avgDt), fmtMs(b.maxDt)]),
    ['l', 'r', 'r', 'r'],
  );
  if (byContext.length) {
    line();
    line('  contesto (luogo / veicolo / meteo)');
    table(
      ['tipo', 'valore', 'casi', 'dt medio', 'dt max'],
      byContext.map(b => [b.kind, b.value, b.count, fmtMs(b.avgDt), fmtMs(b.maxDt)]),
      ['l', 'l', 'r', 'r', 'r'],
    );
  }
  line();
  line(`  frame più lenti (${slow.length} di ${spikes.length})`);
  for (const s of slow) {
    const ctxBits = [
      `strada ${s.street ?? 'n/d'}`,
      `x ${fmt(s.x, 1)} z ${fmt(s.z, 1)}`,
      `indoor ${boolIt(s.indoor)}`,
      s.driver ? `veicolo ${s.driver}` : null,
      `meteo ${s.weather ?? 'asciutto'}`,
    ].filter(Boolean);
    line(`  t=${fmtSec(s.t).padStart(8)}  dt=${fmtMs(s.dt).padStart(9)}  fps=${fmt(s.fps).padStart(5)}  ${ctxBits.join(' · ')}`);
    line(`      fattore associato (non causa accertata): [${s.cause.kind}] ${s.cause.cause}${s.derived ? ' (ricavato)' : ''}`);
    if (s.top.length) line(`      layer: ${s.top.map(([n, ms]) => `${n} ${fmtMs(ms)}`).join(', ')}`);
    if (s.events.length) {
      const shown = s.events.slice(0, 6).map(e => `${e.type}${e.label ?? e.name ? `:${e.label ?? e.name}` : ''} @ ${fmtSec(e.t)}${e.count !== undefined ? ` ×${e.count}` : ''}`);
      line(`      eventi ±1 s: ${shown.join(', ')}${s.events.length > 6 ? ` … +${s.events.length - 6}` : ''}`);
    } else {
      line('      eventi ±1 s: nessuno');
    }
  }
}
line();

line('Eventi e correlazione con gli spike');
if (!byType.length) {
  line('  nessun evento registrato');
} else {
  table(
    ['tipo', 'eventi', 'spike vicini', '% spike', 'dt medio', 'dt max'],
    byType.map(e => [e.type, e.events, e.spikes, e.sharePct === null ? 'n/d' : `${fmt(e.sharePct)}%`, fmtMs(e.avgDt), fmtMs(e.maxDt)]),
    ['l', 'r', 'r', 'r', 'r', 'r'],
  );
}
if (topFactors.length) {
  line();
  line('  i 3 fattori più associati agli spike:');
  topFactors.forEach((f, i) => line(`   ${i + 1}. [${f.kind}] ${f.factor} — ${f.count} spike (${fmt(f.sharePct)}%), dt medio ${fmtMs(f.avgDt)}, max ${fmtMs(f.maxDt)}`));
} else if (spikes.length) {
  line();
  line('  nessun fattore associato agli spike');
}
line();

if (warnings.length) {
  line('Avvisi');
  for (const w of warnings) line(`  - ${w}`);
  line();
}
process.exit(0);
