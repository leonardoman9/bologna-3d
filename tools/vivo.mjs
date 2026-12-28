// A test browser that stays open: the game is loaded once and scripts run in that same page. It reloads by itself when
// the code has changed. One per copy of the project, with its own server.
//   node tools/vivo.mjs [--zona stazione] [--shot out.jpg] [--reload] 'return bologna.player'
//   node tools/vivo.mjs [...] script.js          (the file is the body of an async function: b is bologna, sleep(ms))
//   node tools/vivo.mjs stop
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { talk } from '../test/chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const home = join(tmpdir(), 'bo-vivo-' + createHash('md5').update(root).digest('hex').slice(0, 8)), stateFile = join(home, 'state.json');
const args = process.argv.slice(2);
const option = (name, value = true) => { const i = args.indexOf(name); if (i < 0) return null; return args.splice(i, value ? 2 : 1)[value ? 1 : 0]; };
const zone = option('--zona'), shot = option('--shot'), reload = option('--reload', false);
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {};
const alive = pid => { try { return !!pid && process.kill(pid, 0); } catch { return false; } };

if (args[0] === 'stop') {
  for (const pid of [state.chrome, state.server]) if (alive(pid)) process.kill(pid);
  rmSync(stateFile, { force: true }); console.log('fermato'); process.exit(0);
}
if (!args.length && !shot) { console.log("uso: node tools/vivo.mjs [--zona stazione] [--shot file.jpg] [--reload] 'codice' | file.js | stop"); process.exit(1); }

mkdirSync(home, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const detach = (cmd, argv, env) => { const p = spawn(cmd, argv, { cwd: root, env: { ...process.env, ...env }, detached: true, stdio: 'ignore' }); p.unref(); return p.pid; };
if (!alive(state.server)) {
  state.port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  state.server = detach('python3', ['tools/serve.py'], { PORT: state.port }); await wait(800);
}
const profile = join(home, 'profile'), portFile = join(profile, 'DevToolsActivePort');      // kept: compiled shaders stay
if (!alive(state.chrome)) {
  rmSync(portFile, { force: true });
  state.chrome = detach(process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome'),
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=900,600', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', 'about:blank']);
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await wait(100);
}
writeFileSync(stateFile, JSON.stringify(state));
const [debug, path] = readFileSync(portFile, 'utf8').trim().split('\n');
const sock = new WebSocket(`ws://127.0.0.1:${debug}${path}`); await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
const base = `http://127.0.0.1:${state.port}/`, url = base + 'play/?modo=prova' + (zone ? `&zona=${zone}` : '');
const tabs = await (await fetch(`http://127.0.0.1:${debug}/json/list`)).json();
const page = tabs.find(t => t.type === 'page')?.id;
let g = await talk(sock, { page });
await g.send('Page.setWebLifecycleState', { state: 'active' }); await g.send('Page.bringToFront'); await g.send('Emulation.setFocusEmulationEnabled', { enabled: true });
const { stamp } = await (await fetch(base + '__dev')).json();
const loaded = await g.evaluate(`location.href === ${JSON.stringify(url)} && window.__vivo === ${stamp} && !!window.bologna?.farReady && !!window.bologna?.bootDone`).catch(() => false);
if (!loaded || reload) {
  // a new tab each time: a page that has been frozen does not always load again
  const t0 = Date.now(), old = (await (await fetch(`http://127.0.0.1:${debug}/json/list`)).json()).filter(t => t.type === 'page');
  g = await talk(sock, { url });
  for (const t of old) await g.send('Target.closeTarget', { targetId: t.id }, undefined);
  await g.until('!!window.bologna?.farReady && !!window.bologna?.bootDone', 300000);
  await g.evaluate(`(window.__vivo = ${stamp}, 1)`);
  console.log(`caricato in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
let failed = false;
if (args.length) {
  const code = args[0].endsWith('.js') && existsSync(args[0]) ? readFileSync(args[0], 'utf8') : args.join(' ');
  try { const r = await g.evaluate(`(async () => { const b = bologna, sleep = ms => new Promise(r => setTimeout(r, ms));\n${code}\n})()`); if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r)); }
  catch (e) { failed = true; console.log(e.message); }
}
if (shot) { const { data } = await g.send('Page.captureScreenshot', { format: 'jpeg', quality: 75 }); writeFileSync(shot, Buffer.from(data, 'base64')); console.log(shot); }
const errors = g.errors.filter(e => !/tobacconists placed/.test(e)); if (errors.length) console.log('console:\n' + errors.slice(0, 8).join('\n'));
await g.send('Page.setWebLifecycleState', { state: 'frozen' });      // nothing runs between one command and the next
sock.close(); process.exit(failed ? 1 : 0);
