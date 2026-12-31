// node test/preset.mjs [bassa media alta elevata] — the game loads to the end at every graphics preset, by day and on a wet
// night, with no errors in the console. BOOT_MS raises the waiting limit on slow machines.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { open } from './chrome.mjs';
const root = new URL('..', import.meta.url).pathname, list = process.argv.slice(2), wait = ms => new Promise(r => setTimeout(r, ms));
const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' }); process.on('exit', () => server.kill());
await wait(800); let bad = 0;
const g = await open(`http://127.0.0.1:${port}/play/?modo=prova`, { size: '900,600' }), done = '!!window.bologna?.farReady && !!window.bologna?.bootDone', ms = +process.env.BOOT_MS || 120000;
await wait(2000);
for (const p of list.length ? list : ['bassa', 'media', 'alta', 'elevata']) {
  let why = ''; const from = g.errors.length;
  try {
    await g.evaluate(`window.old = true; localStorage.setItem('bologna-gfx', JSON.stringify({ preset: '${p}', values: {} })); location.reload()`).catch(() => {});
    await g.until(`!window.old && ${done}`, ms);
    await wait(2000); await g.evaluate(`bologna.setTime(22); bologna.weather?.set('rain', true)`).catch(e => { why = 'pioggia: ' + e.message; }); await wait(4000);
    const has = await g.evaluate(`JSON.parse(localStorage.getItem('bologna-gfx')).preset`); if (has !== p) why = 'preset salvato: ' + has;
  } catch (e) { why = e.message.slice(0, 160); }
  const errors = g.errors.slice(from).filter(e => !e.startsWith('warning')); if (errors.length) why += ' ' + errors.slice(0, 3).join(' | ').slice(0, 400);
  console.log(`${why ? 'NO  ' : 'ok  '} ${p} ${why}`); if (why) bad++;
}
await Promise.race([g.close(), wait(5000)]); server.kill(); process.exit(bad ? 1 : 0);
