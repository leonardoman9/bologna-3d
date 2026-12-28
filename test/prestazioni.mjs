// node test/prestazioni.mjs — performance guardrail in headless Chrome. Exit code 1 if anything fails.
// Loads the game in prova mode from a server of its own (or URL=http://127.0.0.1:8017/ to use one already
// running), stands the player still in Piazza Maggiore at 11:00 with clear weather, lets the scene settle,
// then measures for ~7 seconds: draw calls and triangles per frame (renderer.info with autoReset off), JS heap
// growth and GC collections (performance.memory, precise with --enable-precise-memory-info), frame rate, and
// console errors/warnings. Limits are deliberately loose anti-regression guardrails (see below), not targets:
// tiny stylistic changes may move draw calls by a few units, so leave room; a huge jump means something broke.
//   node test/prestazioni.mjs
//   URL=http://127.0.0.1:8017/ node test/prestazioni.mjs
// Optional env: SECS=7 (measurement seconds), WARM=6 (settling seconds before measuring).
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const SECS = +(process.env.SECS || 7);
const WARM = +(process.env.WARM || 6);
// Messages that are not failures here: the harmless startup log, and a known geometry error already present on
// develop (see IGNORE_KNOWN): it is reported on its own line, not hidden, so it is noticed when it disappears.
const IGNORE = [/tobacconists placed/];
const IGNORE_KNOWN = [/THREE\.BufferGeometry\.computeBoundingSphere\(\): Computed radius is NaN/];

// Guardrails (broad anti-regression limits, not performance goals): about 2x today's measured values, so
// ordinary content changes fit and a big jump (a broken layer, a leak, a lost merge) is caught.
// Measured on this machine in headless Chrome (1440x900, dpr 1) at the spot below, December 2026:
// ~690-725 draw calls, ~5.2-5.6M triangles, ~1.8-2.2 GB peak heap, ~165000-175000 KB/s allocations, ~48 GC drops.
const MAX_CALLS = 1400;          // average draw calls per frame
const MAX_TRIS = 10000000;       // average triangles per frame
const MAX_HEAP_MB = 3500;        // peak JS heap in MB (the 4.2 GB renderer limit leaves little room above)
const MAX_ALLOC_KBS = 350000;    // average JS heap growth per second in KB/s (GC drops are not counted; ~170 MB/s today)
const MAX_COLLECTIONS = 100;     // heap drops > 2 MB seen in the measurement window

let server = null, url = process.env.URL;
if (!url) {
  // A free port: a server left running elsewhere would serve another copy.
  const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' });
  process.on('exit', () => server.kill());
  url = `http://127.0.0.1:${port}/`;
  await new Promise(r => setTimeout(r, 800));
}

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const fmt = (n, d = 1) => (typeof n === 'number' && isFinite(n) ? n.toFixed(d) : '-');
const g = await open(url + 'play/?modo=prova', {
  args: ['--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
try {
  await g.until('window.bologna && bologna.farReady', 120000);
  await new Promise(r => setTimeout(r, 4000));
  const m = await g.evaluate(`(async () => {
    const b = window.bologna, R = b.renderer;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    b.weather?.set?.('clear'); b.setTime(11); b.placePlayer(10, 40, 0);
    await sleep(${WARM * 1000});
    const SECS = ${SECS}, hasMem = typeof performance.memory === 'object';
    const heapNow = () => performance.memory?.usedJSHeapSize || 0;      // read fresh every time: the object is a live snapshot
    const info = { ratio: R.getPixelRatio(), fine: !!b.fine, quality: b.quality, density: b.density };
    R.info.autoReset = false; R.info.reset();
    const frames = [];
    let heap0 = hasMem ? heapNow() : 0, heap = heap0, heapPeak = heap0, heapGrown = 0, collections = 0;
    await new Promise(done => {
      let t0 = 0, last = 0;
      const tick = now => {
        if (!t0) { t0 = now; last = now; requestAnimationFrame(tick); return; }
        frames.push(now - last); last = now;
        if (hasMem) {
          const h = heapNow();
          if (h < heap - 2e6) collections++; else if (h > heap) heapGrown += h - heap;
          if (h > heapPeak) heapPeak = h; heap = h;
        }
        if (now - t0 < SECS * 1000) requestAnimationFrame(tick); else done();
      };
      requestAnimationFrame(tick);
    });
    const calls = R.info.render.calls, tris = R.info.render.triangles, n = frames.length;
    R.info.autoReset = true; R.info.reset();
    const sorted = [...frames].sort((a, c) => a - c), sum = frames.reduce((s, v) => s + v, 0);
    return {
      ...info, seconds: +(sum / 1000).toFixed(2), frames: n,
      fps: +(1000 * n / sum).toFixed(1), median: +sorted[n >> 1].toFixed(2), p95: +sorted[Math.floor(n * .95)].toFixed(2),
      calls: +(calls / n).toFixed(1), tris: Math.round(tris / n),
      geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs?.length ?? null,
      memory: hasMem ? {
        startMB: +(heap0 / 1048576).toFixed(1), peakMB: +(heapPeak / 1048576).toFixed(1), endMB: +(heap / 1048576).toFixed(1),
        netMB: +((heap - heap0) / 1048576).toFixed(1), allocKBs: +(heapGrown / 1024 / (sum / 1000)).toFixed(0), collections,
      } : null,
    };
  })()`);
  check('il gioco si carica', true, `${m.seconds} s, ${m.frames} frame, ratio ${m.ratio}, fine ${m.fine}, qualità ${m.quality}`);
  check('draw call', m.calls <= MAX_CALLS, `media ${fmt(m.calls)} per frame, limite ${MAX_CALLS}`);
  check('triangoli', m.tris <= MAX_TRIS, `media ${(m.tris / 1e6).toFixed(2)} M per frame, limite ${(MAX_TRIS / 1e6).toFixed(1)} M`);
  const mem = m.memory;
  if (mem) {
    check('heap JS', mem.peakMB <= MAX_HEAP_MB, `picco ${fmt(mem.peakMB)} MB, inizio ${fmt(mem.startMB)} MB, fine ${fmt(mem.endMB)} MB, netto ${mem.netMB >= 0 ? '+' : ''}${fmt(mem.netMB)} MB, limite ${MAX_HEAP_MB} MB`);
    check('allocazioni', mem.allocKBs <= MAX_ALLOC_KBS, `${fmt(mem.allocKBs, 0)} KB/s, limite ${MAX_ALLOC_KBS} KB/s`);
    check('GC/stime', mem.collections <= MAX_COLLECTIONS, `${mem.collections} cali di heap, limite ${MAX_COLLECTIONS}`);
  } else {
    check('heap JS', false, 'performance.memory non disponibile');
  }
  console.log(`--  fps ${fmt(m.fps)} (mediana ${fmt(m.median, 1)} ms, p95 ${fmt(m.p95, 1)} ms); geometrie ${m.geometries}, texture ${m.textures}, programmi ${m.programs ?? '-'}`);
  const seen = g.errors.filter(e => !IGNORE.some(r => r.test(e)));
  const known = seen.filter(e => IGNORE_KNOWN.some(r => r.test(e)));
  const errors = seen.filter(e => !IGNORE_KNOWN.some(r => r.test(e)));
  if (known.length) console.log(`--  nota: ${known.length} messaggio già presente su develop, non di questo controllo: ${known[0].slice(0, 120)}`);
  check('console senza errori né avvisi', !errors.length, errors.slice(0, 5).join(' | '));
} catch (e) {
  check('il gioco si carica', false, e.message + ' ' + g.errors.slice(0, 3).join(' | '));
}
await g.close();
server?.kill();
console.log(failed ? `\n${failed} controlli falliti` : '\ntutto a posto');
process.exit(failed ? 1 : 0);
