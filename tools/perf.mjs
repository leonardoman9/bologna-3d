// node tools/perf.mjs <label> [chrome|open:<App>] [scenario,…] — frame rate and frame cost as the game really runs on this
// computer: a real window with vsync, the Retina pixel ratio and the graphics settings of a new player (or what is in
// EXTRA, e.g. EXTRA='&secs=12'). «chrome» starts a Chrome of its own; «open:Zen» (Safari, Firefox) opens the address in
// that browser, which must stay in front. Results go to piani/perf/<label>.json. UNCAPPED=1: no vsync, to see the cost.
// &trace / debug telemetry (ctx.perf) is paused during each measurement and restored afterwards, so it cannot skew it.
// GPU time is one query per frame (gpu.frame in ms), null when the timer is missing or reports a disjoint event.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as socket } from 'node:net';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const [label = 'run', target = 'chrome', only = ''] = process.argv.slice(2);
const free = () => new Promise(r => { const s = socket().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const port = await free(), collect = await free();
const server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' });
let browser = null, profile = null;
const end = code => { server.kill(); browser?.kill(); if (profile) setTimeout(() => rmSync(profile, { recursive: true, force: true }), 800); setTimeout(() => process.exit(code), 1200); };
const url = `http://127.0.0.1:${port}/play/?modo=prova&perf=${collect}&label=${label}${only ? '&only=' + only : ''}${process.env.EXTRA || ''}`;
let quiet;
const arm = () => { clearTimeout(quiet); quiet = setTimeout(() => { console.error('no news from the page for 3 minutes (window hidden?)'); end(1); }, 180000); };
createServer((req, res) => { let s = ''; req.on('data', d => s += d); req.on('end', () => { res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); res.end(); if (!s) return; const m = JSON.parse(s); arm();
  if (m.progress) { const r = m.m, cpu = Object.values(r.cpu).reduce((a, c) => a + c, 0), g = r.gpu ? Object.values(r.gpu).reduce((a, c) => a + c, 0) : null;
    console.log(`${m.progress.padEnd(11)} ${String(r.fps).padStart(5)} fps  1% ${String(r.low1).padStart(5)}  median ${String(r.median).padStart(5)} ms  p95 ${String(r.p95).padStart(5)}  p99 ${String(r.p99).padStart(5)}  cpu ${cpu.toFixed(1).padStart(5)}  gpu ${g === null ? '   -' : g.toFixed(1).padStart(4)}  calls ${r.calls}  tris ${(r.tris / 1e6).toFixed(2)}M  hitch >22/33/50/250 ${r.over22 ?? '-'}/${r.over33 ?? '-'}/${r.over50 ?? '-'}/${r.over250 ?? '-'}`); }
  if (m.done) { mkdirSync(join(root, 'piani/perf'), { recursive: true }); writeFileSync(join(root, `piani/perf/${label}.json`), JSON.stringify(m.done, null, 1)); console.log(`ratio ${m.done.ratio} size ${m.done.size} fine ${m.done.fine} gpuTimer ${m.done.gpuTimer}`); end(0); } }); }).listen(collect, '127.0.0.1');
await new Promise(r => setTimeout(r, 800));
if (target.startsWith('open:')) spawn('open', ['-a', target.slice(5), url]);
else { profile = mkdtempSync(join(tmpdir(), 'bo-perf-'));
  browser = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [`--user-data-dir=${profile}`, '--window-position=0,0', '--window-size=1470,920', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    '--enable-webgl-draft-extensions', '--enable-webgl-developer-extensions', '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.env.UNCAPPED ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), url], { stdio: 'ignore' }); }
arm();
