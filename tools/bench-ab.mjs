// Reusable alternating A/B benchmark: two builds or two configurations, the same scenarios, fixed quality/density/
// pixels, N repetitions with A and B interleaved, then medians and min–max with percentage changes.
//
//   node tools/bench-ab.mjs --a ../baseline --b . --scenarios maggiore,guida --reps 5 --secs 30
//   node tools/bench-ab.mjs --a . --b . --extra '&gfx=media&dynres=1&fine=0&res=50'
//
// Every run starts a fresh server and a fresh Chrome window (same window size and flags as tools/perf.mjs) so the
// profiling page of THIS worktree (tools/perf-page.js) is injected into either build; that keeps the measurement
// identical even when build A has an older tools/perf-page.js. No npm packages: only Node, Python's serve.py and Chrome.
// The flight recorder (ctx.perf) is paused while measuring by tools/perf-page.js and restored afterwards.
// Output: JSON to piani/perf/ or --out, and a table on stdout (status/progress goes to stderr).
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as netServer } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { talk } from '../test/chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
export const KNOWN_SCENARIOS = ['maggiore', 'verdinotte', 'molinesera', 'mira', 'spari', 'razzi', 'guida', 'traffico', 'pioggia', 'follascoppio', 'disastro', 'interno', 'giardini', 'canale', 'nettuno', 'guidanotte', 'guidapioggia', 'scoppinotte'];
const IGNORE_CONSOLE = [/tobacconists placed/];
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function stats(values) {
  const v = values.filter(x => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const n = v.length, median = n % 2 ? v[n >> 1] : (v[n / 2 - 1] + v[n / 2]) / 2;
  const mean = v.reduce((s, x) => s + x, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : 0;
  const r = x => +x.toFixed(3);
  return {
    n, median: r(median), min: r(v[0]), max: r(v[n - 1]), mean: r(mean), sd: r(sd),
    cvPct: median ? r(100 * sd / Math.abs(median)) : 0,
    spreadPct: median ? r(100 * (v[n - 1] - v[0]) / Math.abs(median)) : 0,
  };
}

export function pctChange(a, b) {
  if (typeof a !== 'number' || typeof b !== 'number' || !Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a === 0) return b === 0 ? 0 : (b > 0 ? Infinity : -Infinity);
  return 100 * (b - a) / a;
}

const sumObj = o => Object.values(o || {}).filter(x => typeof x === 'number' && Number.isFinite(x)).reduce((s, x) => s + x, 0);
const metricValue = (r, key) => {
  if (key === 'cpuTotal') return r.cpu ? sumObj(r.cpu) : null;
  if (key === 'gpuFrame') return r.gpu && typeof r.gpu.frame === 'number' ? r.gpu.frame : null;
  const v = r[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};
export const METRICS = [
  ['fps', 'fps', 1], ['low1', '1% low', 1], ['median', 'mediana ms', 2], ['p95', 'p95 ms', 2], ['p99', 'p99 ms', 2], ['max', 'max ms', 1],
  ['over22', 'scatti >22 ms', 1], ['over33', 'scatti >33 ms', 1], ['over50', 'scatti >50 ms', 1], ['over250', 'scatti >250 ms', 1],
  ['cpuTotal', 'CPU totale ms', 2], ['gpuFrame', 'GPU frame ms', 2],
  ['calls', 'draw call', 0], ['tris', 'triangoli (M)', 2], ['heapMB', 'heap MB', 0], ['allocKBs', 'alloc KB/s', 0], ['collections', 'GC', 1],
];

export function summarizeRuns(runs) {
  const metrics = {};
  for (const [key] of METRICS) metrics[key] = stats(runs.map(r => metricValue(r, key)));
  const names = new Set();
  for (const r of runs) for (const k of Object.keys(r.cpu || {})) names.add(k);
  const cpuLayers = {};
  for (const name of [...names].sort()) {
    const st = stats(runs.map(r => r.cpu?.[name] ?? 0));
    if (st && st.max >= .01) cpuLayers[name] = st;
  }
  return { reps: runs.length, metrics, cpuLayers, raw: runs };
}

export function compare(summaryA, summaryB, topLayers = 8) {
  const rows = [];
  const add = (label, key, digits, scale = 1) => {
    const a = summaryA.metrics[key], b = summaryB.metrics[key];
    const av = a ? a.median * scale : null, bv = b ? b.median * scale : null;
    rows.push({ label, key, digits, a, b, aScaled: av, bScaled: bv, pct: pctChange(av, bv), scale });
  };
  for (const [key, label, digits] of METRICS) add(label, key, digits, key === 'tris' ? 1e-6 : 1);
  const aFps = summaryA.metrics.fps, bFps = summaryB.metrics.fps;
  rows.push({ label: 'fps CV %', key: 'fpsCv', special: [aFps?.cvPct ?? null, bFps?.cvPct ?? null], digits: 1 });
  const names = new Set([...Object.keys(summaryA.cpuLayers), ...Object.keys(summaryB.cpuLayers)]);
  const ranked = [...names].map(name => ({ name, rank: Math.max(summaryA.cpuLayers[name]?.median ?? -1, summaryB.cpuLayers[name]?.median ?? -1) }))
    .sort((x, y) => y.rank - x.rank).slice(0, topLayers);
  for (const { name } of ranked) {
    const a = summaryA.cpuLayers[name], b = summaryB.cpuLayers[name];
    const av = a ? a.median : null, bv = b ? b.median : null;
    rows.push({ label: `  ${name}`, key: `cpu.${name}`, digits: 2, a, b, aScaled: av, bScaled: bv, pct: pctChange(av, bv), scale: 1 });
  }
  return rows;
}

function fmtCell(st, digits, scale = 1) {
  if (!st) return '-';
  const f = v => (v * scale).toFixed(digits);
  return `${f(st.median)} [${f(st.min)}–${f(st.max)}]`;
}
function fmtPct(p) {
  if (p === null || p === undefined) return '-';
  if (!Number.isFinite(p)) return p > 0 ? '+∞' : '-∞';
  return `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`;
}
export function formatTable(labelA, labelB, scenarios, summaries, topLayers = 8) {
  const lines = [];
  for (const [name, pair] of Object.entries(summaries)) {
    lines.push(`\n=== ${name} (${pair.a.reps} vs ${pair.b.reps} ripetizioni) ===`);
    const width = 34;
    lines.push(`${'metrica'.padEnd(20)} ${`${labelA} mediana [min–max]`.padStart(width)} ${`${labelB} mediana [min–max]`.padStart(width)} ${'Δ B vs A'.padStart(10)}`);
    for (const row of compare(pair.a, pair.b, topLayers)) {
      const ac = row.special ? (row.special[0] === null ? '-' : `${row.special[0].toFixed(row.digits)}%`) : fmtCell(row.a, row.digits, row.scale);
      const bc = row.special ? (row.special[1] === null ? '-' : `${row.special[1].toFixed(row.digits)}%`) : fmtCell(row.b, row.digits, row.scale);
      const pc = row.special ? fmtPct(pctChange(row.special[0], row.special[1])) : fmtPct(row.pct);
      lines.push(`${row.label.padEnd(20)} ${ac.padStart(width)} ${bc.padStart(width)} ${pc.padStart(10)}`);
    }
  }
  lines.push('\nΔ B vs A = variazione percentuale delle mediane (B−A)/A: per fps più alto è meglio, per tempi/scatti più basso è meglio.');
  return lines.join('\n');
}

function printHelp() {
  console.log(`Uso: node tools/bench-ab.mjs [opzioni]

Benchmark A/B alternato con Chrome vero (CDP), stessa finestra e stessi parametri per i due lati.
  --a <cartella>         build/versione A (default: questa cartella)
  --b <cartella>         build/versione B (default: questa cartella)
  --scenarios <lista>    scenari separati da virgola (default: maggiore,guida; disponibili: ${KNOWN_SCENARIOS.join(', ')})
  --reps <n>             ripetizioni per lato (default: 5)
  --secs <n>             secondi di misura per scenario (default: 30)
  --warm <n>             secondi di assestamento prima di misurare (default: 9)
  --density <0..3>       densità fissa di veicoli e persone (default: 3)
  --extra <query>        parametri URL per entrambi i lati, es. '&gfx=media&dynres=1&fine=0&res=50'
  --a-extra <query>      parametri URL solo per A (si sommano a --extra)
  --b-extra <query>      parametri URL solo per B (si sommano a --extra)
  --b-alt-extra <query>  seconda configurazione B, alternata con la stessa baseline
  --out <file>           file JSON di uscita (default: piani/perf/ab-<etichetta>.json)
  --label <testo>        etichetta della prova
  --timeout <sec>        timeout massimo per una singola esecuzione (default: calcolato)
  --headless             Chrome senza finestra (solo prove veloci; per misure vere usare la finestra)
  --headed               forza la finestra vera (default)
  --self-test            controlla la logica di aggregazione e stampa, senza browser
  -h, --help             questo aiuto

Ambiente: CHROME=/percorso/Chrome, UNCAPPED=1 (senza vsync), EXTRA='...' (se manca --extra).
Ordine dei lati alternato a ogni ripetizione (A-B, B-A, A-B…).`);
}

function parseArgs(argv) {
  const o = {
    a: root, b: root, scenarios: 'maggiore,guida', reps: 5, secs: 30, warm: 9, density: 3,
    extra: process.env.EXTRA || '', aExtra: '', bExtra: '', bAltExtra: null, out: '', label: '', headless: false, timeout: 0, help: false, selfTest: false,
  };
  const need = (i, name) => { if (i + 1 >= argv.length) throw new Error(`manca il valore per ${name}`); return argv[i + 1]; };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '-h': case '--help': o.help = true; break;
      case '--self-test': o.selfTest = true; break;
      case '--headless': o.headless = true; break;
      case '--headed': o.headless = false; break;
      case '--a': o.a = need(i, arg); i++; break;
      case '--b': o.b = need(i, arg); i++; break;
      case '--scenarios': o.scenarios = need(i, arg); i++; break;
      case '--reps': o.reps = +need(i, arg); i++; break;
      case '--secs': o.secs = +need(i, arg); i++; break;
      case '--warm': o.warm = +need(i, arg); i++; break;
      case '--density': o.density = +need(i, arg); i++; break;
      case '--extra': o.extra = need(i, arg); i++; break;
      case '--a-extra': o.aExtra = need(i, arg); i++; break;
      case '--b-extra': o.bExtra = need(i, arg); i++; break;
      case '--b-alt-extra': o.bAltExtra = need(i,arg); i++; break;
      case '--out': o.out = need(i, arg); i++; break;
      case '--label': o.label = need(i, arg); i++; break;
      case '--timeout': o.timeout = +need(i, arg); i++; break;
      default:
        if (arg.startsWith('--') && arg.includes('=')) {
          const [k, ...rest] = arg.split('='); argv.splice(i, 1, k, rest.join('=')); i--; continue;
        }
        throw new Error(`opzione sconosciuta: ${arg}`);
    }
  }
  return o;
}

function normExtra(s) {
  s = String(s || '').trim().replace(/^[?&]+/, '');
  if (!s) return '';
  const params = new URLSearchParams(s);
  if (params.has('perf')) throw new Error('--extra non può contenere perf= (lo imposta tools/bench-ab.mjs)');
  return '&' + s;
}

function defaultChrome() {
  return process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
}

async function freePort() {
  return new Promise((res, rej) => {
    const s = netServer();
    s.once('error', rej);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
  });
}

async function launchBrowser(url, headless) {
  const profile = mkdtempSync(join(tmpdir(), 'bo-bench-ab-'));
  const args = [
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-position=0,0', '--window-size=1470,920',
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    '--enable-webgl-draft-extensions', '--enable-webgl-developer-extensions', '--enable-precise-memory-info',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    ...(headless ? ['--headless=new', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] : []),
    ...(process.env.UNCAPPED ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
    'about:blank',
  ];
  const chrome = spawn(defaultChrome(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = '';
  const ws = await new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error(`Chrome non risponde (DevTools): ${err.slice(-300)}`)), 30000);
    timer.unref?.();
    chrome.stderr.on('data', d => {
      err += d;
      const m = err.match(/DevTools listening on (ws:\S+)/);
      if (m) { clearTimeout(timer); resolveUrl(m[1]); }
    });
    chrome.once('exit', code => { clearTimeout(timer); reject(new Error(`Chrome uscito (${code}) prima di DevTools: ${err.slice(-300)}`)); });
  });
  const sock = new WebSocket(ws);
  await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
  const g = await talk(sock, { url: 'about:blank' });
  await g.send('Page.addScriptToEvaluateOnNewDocument', {source:`requestAnimationFrame(function tick(){const b=window.bologna; if(b){if(b.renderer?.info.render.frame>0)window.__first ||= performance.now();if(b.bootDone){window.__boot=performance.now();return;}}requestAnimationFrame(tick);})`});
  await g.send('Page.navigate', { url });
  const close = async () => {
    try { sock.close(); } catch {}
    chrome.kill();
    await new Promise(r => { if (chrome.exitCode !== null) return r(); const t = setTimeout(r, 2500); chrome.once('exit', () => { clearTimeout(t); r(); }); });
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  };
  return { ...g, close };
}

function validateConfig(o) {
  const scenarios = o.scenarios.split(',').map(s => s.trim()).filter(Boolean);
  if (!scenarios.length) throw new Error('nessuno scenario');
  const bad = scenarios.filter(s => !KNOWN_SCENARIOS.includes(s));
  if (bad.length) throw new Error(`scenario sconosciuto: ${bad.join(', ')} (disponibili: ${KNOWN_SCENARIOS.join(', ')})`);
  if (!(o.reps >= 1) || !Number.isInteger(o.reps)) throw new Error('--reps deve essere un intero >= 1');
  if (!(o.secs > 0)) throw new Error('--secs deve essere > 0');
  if (!(o.warm >= 0)) throw new Error('--warm deve essere >= 0');
  if (!(o.density >= 0 && o.density <= 3) || !Number.isInteger(o.density)) throw new Error('--density deve essere 0..3');
  const aDir = resolve(o.a), bDir = resolve(o.b);
  for (const [name, dir] of [['A', aDir], ['B', bDir]]) {
    if (!existsSync(join(dir, 'tools/serve.py')) || !existsSync(join(dir, 'play/index.html'))) throw new Error(`lato ${name}: ${dir} non sembra una copia del gioco (manca tools/serve.py o play/index.html)`);
  }
  const extra = normExtra(o.extra), aExtra = normExtra(o.aExtra), bExtra = normExtra(o.bExtra);
  return {
    aDir, bDir, scenarios, reps: o.reps, secs: o.secs, warm: o.warm, density: o.density,
    extra, aExtra: extra + aExtra, bExtra: extra + bExtra, bAltExtra: o.bAltExtra === null ? null : extra + normExtra(o.bAltExtra), out: o.out, label: o.label || 'ab',
    headless: o.headless, timeout: o.timeout,
  };
}

async function runPass({ side, dir, extra, rep, cfg, collectPort, perfSource, handlers, log }) {
  const port = await freePort();
  const server = spawn('python3', ['tools/serve.py'], { cwd: dir, env: { ...process.env, PORT: port }, stdio: 'ignore' });
  let browser = null;
  try {
    await sleep(700);
    const url = `http://127.0.0.1:${port}/play/?modo=prova${extra}`;
    browser = await launchBrowser(url, cfg.headless);
    await browser.until('window.bologna && bologna.farReady && bologna.bootDone !== false', 180000);
    const params = new URLSearchParams(extra.replace(/^&/, ''));
    params.set('perf', String(collectPort));
    params.set('label', `${cfg.label}-${side}-r${rep}`);
    params.set('secs', String(cfg.secs));
    params.set('warm', String(cfg.warm));
    params.set('only', cfg.scenarios.join(','));
    params.set('density', String(cfg.density));
    if (!perfSource.includes('new URLSearchParams(location.search)')) throw new Error('tools/perf-page.js non ha più il parametro URL atteso: aggiornare l’iniezione in bench-ab');
    const shim = perfSource.replace('new URLSearchParams(location.search)', `new URLSearchParams(${JSON.stringify(params.toString())})`);
    const timeout = cfg.timeout ? cfg.timeout * 1000 : Math.max(150000, (cfg.scenarios.length * (cfg.warm + cfg.secs + 15) + 90) * 1000);
    let resolveDone, rejectDone, doneTimer;
    const done = new Promise((resolve, reject) => { resolveDone = resolve; rejectDone = reject; });
    doneTimer = setTimeout(() => rejectDone(new Error(`timeout lato ${side} ripetizione ${rep}`)), timeout);
    handlers.progress = (name, m) => log(name, m);
    handlers.done = out => { clearTimeout(doneTimer); resolveDone(out); };
    await browser.evaluate(`void (async () => {\n${shim}\n})().catch(e => { window.__benchPageError = String(e); console.error('bench-ab perf-page:', e); }); 'ok'`);
    // If the injected script throws asynchronously, surface the error instead of waiting for the full timeout.
    const poll = setInterval(async () => {
      try {
        const err = await browser.evaluate('window.__benchPageError || null');
        if (err) { clearTimeout(doneTimer); rejectDone(new Error(`errore nella pagina (${side} rip ${rep}): ${err}`)); }
      } catch {}
    }, 1000);
    let doneOut;
    try { doneOut = await done; } finally { clearInterval(poll); clearTimeout(doneTimer); handlers.progress = handlers.done = null; }
    await sleep(250);
    const errors = browser.errors.filter(e => !IGNORE_CONSOLE.some(r => r.test(e)));
    doneOut.boot = await browser.evaluate(`({firstFrame:window.__first,bootDone:window.__boot})`);
    return { out: doneOut, errors };
  } finally {
    try { await browser?.close(); } catch {}
    server.kill();
  }
}

function selfTest() {
  let failed = 0;
  const ok = (name, cond, note = '') => { if (!cond) failed++; console.log(`${cond ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
  const s = stats([1, 2, 3, 4, 5]);
  ok('stats mediana/min/max/media', s.median === 3 && s.min === 1 && s.max === 5 && s.mean === 3 && s.n === 5);
  ok('stats deviazione e varianza relativa', Math.abs(s.sd - Math.sqrt(2.5)) < .002 && Math.abs(s.spreadPct - 133.333) < .01 && Math.abs(s.cvPct - 52.705) < .01, JSON.stringify(s));
  ok('stats ignora null/NaN e lista vuota', stats([null, NaN, undefined]) === null && stats([]) === null && stats([2, null, 4]).median === 3);
  ok('stats numero pari', stats([10, 20, 30, 40]).median === 25);
  ok('variazione percentuale', Math.abs(pctChange(20, 25) - 25) < 1e-9 && pctChange(0, 0) === 0 && pctChange(0, 1) === Infinity && pctChange(null, 1) === null);
  const runsA = [
    { fps: 30, low1: 20, median: 33.3, p95: 50, p99: 60, max: 70, over22: 90, over33: 45, over50: 10, over250: 0, cpu: { _render: 8, people: 2 }, gpu: { frame: 12 }, calls: 800, tris: 5000000, heapMB: 1000, allocKBs: 1000, collections: 5 },
    { fps: 34, low1: 22, median: 29.4, p95: 45, p99: 55, max: 65, over22: 80, over33: 35, over50: 8, over250: 0, cpu: { _render: 7.5, people: 2.2 }, gpu: { frame: 11 }, calls: 810, tris: 5100000, heapMB: 1010, allocKBs: 1100, collections: 4 },
  ];
  const runsB = [
    { fps: 42, low1: 30, median: 23.8, p95: 35, p99: 40, max: 45, over22: 50, over33: 10, over50: 1, over250: 0, cpu: { _render: 6, people: 2 }, gpu: null, calls: 700, tris: 4000000, heapMB: 990, allocKBs: 900, collections: 3 },
    { fps: 40, low1: 28, median: 25, p95: 36, p99: 41, max: 46, over22: 55, over33: 12, over50: 2, over250: 0, cpu: { _render: 6.2, people: 1.9 }, gpu: null, calls: 710, tris: 4100000, heapMB: 1000, allocKBs: 950, collections: 3 },
  ];
  const SA = summarizeRuns(runsA), SB = summarizeRuns(runsB);
  ok('riepilogo A: fps mediana e CPU totale', SA.metrics.fps.median === 32 && Math.abs(SA.metrics.cpuTotal.median - 9.85) < 1e-9 && SA.metrics.gpuFrame.median === 11.5);
  ok('riepilogo B: GPU assente = null', SB.metrics.gpuFrame === null && SB.metrics.fps.median === 41);
  ok('confronto percentuale A→B su fps', Math.abs(pctChange(SA.metrics.fps.median, SB.metrics.fps.median) - 28.125) < 0.01);
  const rows = compare(SA, SB, 2);
  ok('tabella: contiene fps, GPU e layer CPU ordinati', rows.some(r => r.key === 'fps' && Math.abs(r.pct - 28.125) < .01) && rows.some(r => r.key === 'gpuFrame') && rows.some(r => r.label === '  _render') && rows.some(r => r.label === '  people'));
  const txt = formatTable('A', 'B', { maggiore: { a: SA, b: SB } }, { maggiore: { a: SA, b: SB } }, 2);
  ok('tabella testuale', txt.includes('=== maggiore') && txt.includes('Δ B vs A') && txt.includes('+28.1%'));
  const o = parseArgs(['--a', 'x', '--b=y', '--scenarios', 'maggiore', '--reps', '2', '--extra', '&fine=0']);
  ok('analisi opzioni', o.a === 'x' && o.b === 'y' && o.reps === 2 && o.extra === '&fine=0');
  ok('extra normalizzato', normExtra('gfx=media') === '&gfx=media' && normExtra('') === '');
  let bad = false; try { normExtra('&perf=123'); } catch { bad = true; }
  ok('extra rifiuta perf=', bad);
  if (failed) process.exitCode = 1;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { printHelp(); return; }
  if (o.selfTest) { selfTest(); return; }
  const cfg = validateConfig(o);
  const perfSource = readFileSync(join(root, 'tools/perf-page.js'), 'utf8');
  const collectPort = await freePort();
  const handlers = { progress: null, done: null };
  const collectServer = createServer((req, res) => {
    let s = '';
    req.on('data', d => s += d);
    req.on('end', () => {
      res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' });
      res.end();
      if (req.method === 'OPTIONS' || !s) return;
      let m; try { m = JSON.parse(s); } catch { return; }
      if (m.progress) handlers.progress?.(m.progress, m.m);
      else if (m.done) handlers.done?.(m.done);
    });
  });
  await new Promise(r => collectServer.listen(collectPort, '127.0.0.1', r));
  const sides = {
    A: { dir: cfg.aDir, extra: cfg.aExtra },
    B: { dir: cfg.bDir, extra: cfg.bExtra },
  };
  if (cfg.bAltExtra !== null) sides.C = {dir:cfg.bDir,extra:cfg.bAltExtra};
  const sideNames=Object.keys(sides), bySide=()=>Object.fromEntries(sideNames.map(s=>[s,[]]));
  const raw = Object.fromEntries(cfg.scenarios.map(s => [s, bySide()]));
  const meta = {}, allErrors = bySide(), ratios = bySide(), bootTimes = bySide();
  const started = new Date().toISOString();
  process.stderr.write(`bench-ab: A=${cfg.aDir}  B=${cfg.bDir}  scenari=${cfg.scenarios.join(',')}  reps=${cfg.reps}  secs=${cfg.secs}  warm=${cfg.warm}\n`);
  try {
    for (let rep = 1; rep <= cfg.reps; rep++) {
      const order = rep % 2 ? sideNames : [...sideNames].reverse();
      for (const side of order) {
        const { dir, extra } = sides[side];
        process.stderr.write(`[${rep}/${cfg.reps}] ${side} (${dir})...\n`);
        const { out, errors } = await runPass({
          side, dir, extra, rep, cfg, collectPort, perfSource, handlers,
          log: (name, m) => process.stderr.write(`[${rep}/${cfg.reps}] ${side} ${name.padEnd(11)} ${String(m.fps).padStart(5)} fps  med ${String(m.median).padStart(5)} ms  >50 ${m.over50}  >250 ${m.over250}\n`),
        });
        const info = { agent: out.agent, size: out.size, dpr: out.dpr, ratio: out.ratio, fine: out.fine, quality: out.quality, density: out.density, gpuTimer: out.gpuTimer, boot: out.boot };
        if (!meta[side]) meta[side] = info;
        ratios[side].push(out.ratio);
        bootTimes[side].push(out.boot);
        allErrors[side].push(...errors);
        for (const name of cfg.scenarios) {
          const m = out.scenarios?.[name];
          if (!m) { process.stderr.write(`  attenzione: scenario ${name} mancante nel risultato\n`); continue; }
          raw[name][side].push(m);
        }
      }
    }
  } finally {
    collectServer.close();
  }
  for (const alternate of sideNames.slice(1)) {
    const label=sideNames.length===2 ? cfg.label : `${cfg.label}-${alternate}`;
    const warnings = [];
    for (const side of ['A', alternate]) {
      if (allErrors[side].length) warnings.push(`${side}: ${allErrors[side].length} messaggi in console (${allErrors[side].slice(0, 2).join(' | ')})`);
      for (const name of cfg.scenarios) if (raw[name][side].length !== cfg.reps) warnings.push(`${side}/${name}: ${raw[name][side].length}/${cfg.reps} ripetizioni`);
    }
    if (meta.A && meta[alternate]) {
      for (const k of ['fine', 'quality', 'density']) if (meta.A[k] !== meta[alternate][k]) warnings.push(`metadati diversi tra A e B per ${k}: A=${meta.A[k]} B=${meta[alternate][k]}`);
      if (String(meta.A.size) !== String(meta[alternate].size)) warnings.push(`viewport diverso tra A e B: A=${meta.A.size} B=${meta[alternate].size}`);
    }
    const summaries = {};
    for (const name of cfg.scenarios) {
      const A = summarizeRuns(raw[name].A), B = summarizeRuns(raw[name][alternate]);
      A.meta = meta.A; B.meta = meta[alternate];
      summaries[name] = { a: A, b: B };
    }
    const finished = new Date().toISOString();
    const report = {
      label, startedAt: started, finishedAt: finished,
      config: { a: cfg.aDir, b: cfg.bDir, extraA: cfg.aExtra, extraB: sides[alternate].extra, scenarios: cfg.scenarios, reps: cfg.reps, secs: cfg.secs, warm: cfg.warm, density: cfg.density, headless: cfg.headless, uncapped: !!process.env.UNCAPPED, chrome: defaultChrome() },
      meta: {
        A: meta.A ? { ...meta.A, ratios: stats(ratios.A) } : null,
        B: meta[alternate] ? { ...meta[alternate], ratios: stats(ratios[alternate]) } : null,
      },
      bootTimes: { A: bootTimes.A, B: bootTimes[alternate] },
      warnings,
      scenarios: summaries,
    };
    const outFile = cfg.out ? resolve(sideNames.length===2 ? cfg.out : cfg.out.replace(/\.json$/, '')+'-'+alternate+'.json') : join(root, 'piani', 'perf', `ab-${label}.json`);
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, JSON.stringify(report, null, 1));
    console.log(`bench-ab: ${cfg.scenarios.join(', ')} · A=${cfg.aDir} · B=${cfg.bDir} · ${cfg.reps} ripetizioni · ${cfg.secs}s · qualità/densità fisse`);
    console.log(formatTable('A', 'B', cfg.scenarios, summaries, +(process.env.TOP || 8)));
    console.log(`\nJSON: ${outFile}`);
    for (const w of warnings) console.error(`attenzione: ${w}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(`bench-ab: ${e.message}`); process.exit(1); });
}
