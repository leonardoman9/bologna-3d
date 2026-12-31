// A headless Chrome driven through its own debugging protocol: no packages to install.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
export async function open(url, { size = '1440,900', args = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bo-chrome-'));
  const chrome = spawn(process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome'),
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `--window-size=${size}`, ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu']), '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', ...args, 'about:blank']);
  const ws = await new Promise((res, rej) => { let s = ''; chrome.stderr.on('data', d => { s += d; const m = s.match(/DevTools listening on (ws:\S+)/); if (m) res(m[1]); }); chrome.on('exit', () => rej(new Error('chrome exit'))); });
  const sock = new WebSocket(ws); await new Promise(r => sock.onopen = r);
  process.on('exit', () => chrome.kill());
  const g = await talk(sock, { url });
  const close = async () => { sock.close(); chrome.kill(); await new Promise(r => chrome.once('exit', r)); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };
  return { ...g, close };
}
// the debugging protocol over an open socket: a new tab sent to `url`, or the tab `page` already there
export async function talk(sock, { url, page } = {}) {
  let id = 0, sid; const wait = new Map(), errors = [];
  sock.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(`${m.params.type}: ${m.params.args.map(a => a.value ?? a.description).join(' ')}`); };
  const send = (method, params = {}, sessionId = sid) => new Promise((res, rej) => { wait.set(++id, m => m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result)); sock.send(JSON.stringify({ id, method, params, sessionId })); });
  const targetId = page || (await send('Target.createTarget', { url: 'about:blank' })).targetId;
  sid = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });      // when the Mac's screen goes dark Chrome hides the page and draws no more frames: the test would wait for ever
  if (url) await send('Page.navigate', { url });
  const evaluate = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const until = async (expr, ms = +process.env.BOOT_MS || 90000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await evaluate(expr).catch(() => false)) return true; await new Promise(r => setTimeout(r, 300)); } throw new Error('timeout: ' + expr); };
  return { send, evaluate, until, errors };
}
