// Does this copy of the game load to the end? Run by pubblica.sh before a copy goes online.
//   node controllo.mjs <cartella del gioco>      exit 0: it plays; 1: it does not, and why
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = resolve(process.argv[2]), { open } = await import(pathToFileURL(join(root, 'test/chrome.mjs')));
const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.kill(); process.exit(1); });      // test/chrome.mjs closes the browser on exit
let g, bad = null; const t0 = Date.now(), wait = ms => new Promise(r => setTimeout(r, ms));
try {
  for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break; } catch { if (i > 40) throw new Error('il server di prova non parte'); } await wait(250); }
  for (const f of ['index.html', 'play/index.html', 'main.js', 'CHANGELOG.json']) if (!(await fetch(`http://127.0.0.1:${port}/${f}`)).ok) throw new Error('manca ' + f);
  g = await open(`http://127.0.0.1:${port}/play/?modo=prova`, { size: '900,600' });
  const dead = setInterval(() => { if (g.errors.some(e => /SyntaxError/.test(e))) { console.log('errore: ' + g.errors.find(e => /SyntaxError/.test(e)).slice(0, 300)); server.kill(); process.exit(1); } }, 1000);
  const done = '!!window.bologna?.farReady && !!window.bologna?.bootDone';
  await g.until(`(${done}) || /could not be loaded/.test(document.body?.innerText)`, 240000).catch(e => { throw new Error('non finisce di caricare'); });
  if (!await g.evaluate(done)) throw new Error('la pagina dice che non si carica');
  const x = await g.evaluate('bologna.player.x'); if (!Number.isFinite(x) || !await g.evaluate('!!bologna.traffic && !!bologna.transit')) throw new Error('mancano traffico o autobus');
  console.log(`caricato in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await wait(4000); clearInterval(dead);
} catch (e) { bad = e.message; }
const errors = (g?.errors || []).filter(e => !e.startsWith('warning'));
if (errors.length) { console.log(errors.slice(0, 8).map(e => 'errore: ' + e.slice(0, 300)).join('\n')); bad ||= 'errori in console'; }
if (bad) console.log('NON va: ' + bad);
await Promise.race([g?.close(), wait(5000)]).catch(() => {}); server.kill(); process.exit(bad ? 1 : 0);
