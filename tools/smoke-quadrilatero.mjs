// node tools/smoke-quadrilatero.mjs — runs the Quadrilatero layers against a fake ctx (real THREE and lib modules, real building
// rings, no city, no GPU) in headless Chrome and prints ok / NO per check. Exit code 1 if something throws or logs an error.
// Port: SMOKE_PORT, else a free one. Needs Node 22+, Python 3 and Chrome (CHROME for another path).
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { open } from '../test/chrome.mjs';

if (!process.env.CHROME && process.platform === 'linux') { const { existsSync } = await import('node:fs'); process.env.CHROME = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync); }
const root = fileURLToPath(new URL('..', import.meta.url));
const port = +process.env.SMOKE_PORT || await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
let g, failed = 0;
process.on('uncaughtException', e => { console.log('NO   smoke test crashed: ' + e.message); try { server.kill(); } catch {} process.exit(1); });
const done = async code => { try { await g?.close(); } catch {} try { server.kill(); } catch {} process.exit(code); };
process.on('SIGINT', () => done(1));
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const IGNORE = [/Failed to load resource/];       // a layer still missing is reported as 'missing' below
try {
  await new Promise(r => setTimeout(r, 800));
  g = await open(`http://127.0.0.1:${port}/test/smoke-quadrilatero.html`, { size: '900,600' });
  await g.until('window.smokeResult && window.smokeResult.done', 120000);
  const R = await g.evaluate('JSON.parse(JSON.stringify(window.smokeResult))');
  check('building rings loaded', R.buildings > 100, R.buildings + ' buildings');
  for (const [n, L] of Object.entries(R.layers)) {
    if (L.status === 'missing') { console.log(`--  ${n}: missing (not written yet)`); continue; }
    check(`${n}: add() runs`, L.status === 'ok', [...new Set(L.errors)].map(e => e.split('\n').slice(0, 3).join(' < ')).join(' | '));
    if (L.status === 'ok') console.log(`    ${n}: ${L.meshes} meshes, ${L.tris} triangles, ${L.drawCalls} draw calls, add ${L.addMs} ms${L.buildMs ? ', slowest update ' + L.buildMs + ' ms' : ''}`);
  }
  check('quadrilatero: built when the camera is near', R.built, JSON.stringify(R.dayState));
  check('quadrilatero: day and night toggled', R.dayState && R.nightState && JSON.stringify(R.dayState.nightA) !== JSON.stringify(R.nightState.nightA), JSON.stringify([R.dayState?.A, R.nightState?.A]));
  console.log(`    scene day: ${R.day.scene.meshes} meshes, ${R.day.scene.tris} triangles; night: ${R.night.scene.meshes} meshes; walls ${R.calls.addWall}, floors ${R.calls.addFloor}, lights ${R.lights}, visitable ${R.visitable}`);
  const bad = [...R.errors, ...R.warnings].filter(m => !IGNORE.some(r => r.test(m)));
  check('console free of errors and warnings', !bad.length && !g.errors.filter(m => !IGNORE.some(r => r.test(m))).length, '');
  for (const m of [...new Set([...bad, ...g.errors.filter(m => !IGNORE.some(r => r.test(m)))])]) console.log('    ' + m.split('\n').slice(0, 4).join('\n    '));
  check("no 'layer switched off'", !R.errors.some(m => /switched off/.test(m)));
} catch (e) { check('smoke test ran', false, e.message); }
await done(failed ? 1 : 0);
