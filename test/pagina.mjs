// Runs one of the *-page.js checks in a headless game, from a server of its own (URL=... checks one already running).
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';
export async function check(page, print) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  let server = null, url = process.env.URL;
  if (!url) {
    const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
    server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' }); process.on('exit', () => server.kill());
    url = `http://127.0.0.1:${port}/`; await new Promise(r => setTimeout(r, 800));
  }
  const g = await open(url + 'play/?modo=prova', { size: '900,600' });
  await g.until('window.bologna && bologna.farReady && bologna.bootDone', 300000);
  print(await g.evaluate(`(async () => (await import('./test/${page}')).default(bologna))()`));
  await g.close(); server?.kill();
}
