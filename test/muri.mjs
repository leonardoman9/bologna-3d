// node test/muri.mjs ["Piazza Scaravilli" ...] — invisible walls and floating supports, around the places given or all of them.
// Portico ends shut by the neighbour are looked for in the data of the whole city. A list to read, not a pass or fail:
// exit code 1 only for the shut ends. URL=http://127.0.0.1:8017/ checks a server already running.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';
import { blindEnds } from './portici-ciechi.mjs';

const shut = blindEnds(new URL('..', import.meta.url));
console.log(`testate di portico murate dal vicino: ${shut.length}`); for (const s of shut) console.log('  ' + JSON.stringify(s));
const root = fileURLToPath(new URL('..', import.meta.url)), only = process.argv.length > 2 ? process.argv.slice(2) : null;
let server = null, url = process.env.URL;
if (!url) {
  const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' }); process.on('exit', () => server.kill());
  url = `http://127.0.0.1:${port}/`; await new Promise(r => setTimeout(r, 800));
}
const g = await open(url + 'play/?modo=prova', { size: '900,600' });
await g.until('window.bologna && bologna.farReady && bologna.bootDone', 300000);
const found = await g.evaluate(`(async () => (await import('./test/muri-page.js')).default(bologna, ${JSON.stringify({ only })}))()`);
console.log(`muri e sostegni da guardare: ${found.length}`); for (const f of found) console.log('  ' + JSON.stringify(f));
await g.close(); server?.kill(); process.exit(shut.length ? 1 : 0);
