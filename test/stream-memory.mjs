// node test/stream-memory.mjs — a tile of the city that was unloaded leaves memory (needs Chrome).
// The player is taken back and forth across the city; every group the game takes out of the scene is
// watched through a WeakRef, and after a forced collection none of them may still be alive.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' });
process.on('exit', () => server.kill());
await new Promise(r => setTimeout(r, 800));
const g = await open(`http://127.0.0.1:${port}/play/?modo=prova`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
try {
  await g.until('window.bologna && bologna.farReady && bologna.bootDone', 300000);
  await g.evaluate(`(() => { const s = bologna.scene, remove = s.remove.bind(s); window.__gone = [];
    s.remove = (...o) => { for (const x of o) if (x.isGroup && Object.hasOwn(x, 'add')) __gone.push(new WeakRef(x)); return remove(...o); }; })()`);
  for (const [x, z] of [[900, 0], [-900, 0], [0, 900], [0, -900], [0, 0], [900, 0], [0, 0]]) {
    await g.evaluate(`bologna.placePlayer(${x}, ${z}, 0)`);
    await sleep(9000);
  }
  await g.send('HeapProfiler.enable');
  for (let i = 0; i < 3; i++) { await g.send('HeapProfiler.collectGarbage'); await sleep(500); }
  const r = await g.evaluate(`(() => { const a = __gone.map(w => w.deref()); return { removed: a.length, alive: a.filter(o => o && !o.parent).length, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0 }; })()`);
  console.log(JSON.stringify(r));
  const ok = r.removed > 10 && r.alive <= 1;      // only the tiles: lib/terrain.js gives each of them an add of its own
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'NO  '} unloaded tiles are collected (${r.alive} of ${r.removed} still in memory)`);
} finally { await g.close(); server.kill(); }
process.exit(failed ? 1 : 0);
