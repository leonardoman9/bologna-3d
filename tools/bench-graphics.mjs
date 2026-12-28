// node tools/bench-graphics.mjs [outdir] [alta|elevata] — the same views of the city, by day and by night: milliseconds to
// draw one frame (the picture is read back, so the GPU has to finish), draw calls and a screenshot of each.
// «disastro» is «verdi» with two explosions, two fires and their smoke in front of the camera.
// The game stands still while measuring. Pixel ratio 2, as on a Retina screen.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from '../test/chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = process.argv[2] || '/tmp/bo-bench', mode = process.argv[3] || 'alta';
const VIEWS = { maggiore: [10, 40, 0], moline: [325, -494, -2.11], auto: [-300, -250, 0], verdi: [590, -262, -1.072], disastro: [590, -262, -1.072], prato: [759, 1294, .83], canale: [-665, -490, .79], nettuno: [-22, -46, .71] }, HOURS = [11, 22];
mkdirSync(out, { recursive: true });
const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' }); process.on('exit', () => server.kill());
await new Promise(r => setTimeout(r, 800));
const g = await open(`http://127.0.0.1:${port}/play/?modo=prova&debug`,      // ?debug: shader errors are reported
  { size: '1440,900' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
try {
  await g.until('window.bologna && bologna.farReady && bologna.bootDone');
  for (const [name, [x, z, yaw]] of Object.entries(VIEWS).filter(([n]) => !process.env.ONLY || process.env.ONLY.split(",").includes(n))) for (const h of HOURS) {
    await g.evaluate(`(()=>{ const b = bologna; b.frozen = false; b.setFine?.(${mode === 'elevata'}); b.renderer.setPixelRatio(2); dispatchEvent(new Event('resize')); b.setTime(${h}); b.placePlayer(${x}, ${z}, ${yaw}); })()`);
    await sleep(9000);
    if (name === 'auto') { await g.evaluate(`(()=>{ const b = bologna, P = b.player, v = [...b.traffic.cars].sort((a, c) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(c.x - P.x, c.z - P.z))[0];
      b.placePlayer(v.x + Math.sin(v.yaw + .5) * 5.5, v.z + Math.cos(v.yaw + .5) * 5.5, v.yaw + .5); })()`); await sleep(2500); }
    if (name === 'disastro') { await g.evaluate(`(()=>{ const b = bologna; if (!b.fire) return; const at = (D, S) => [${x} - Math.sin(${yaw}) * D + Math.cos(${yaw}) * S, ${z} - Math.cos(${yaw}) * D - Math.sin(${yaw}) * S];
      for (const [D, S] of [[10, -2], [16, 4]]) { const [X, Z] = at(D, S); b.fire.light({ kind: 'fuel', x: X, z: Z, y: .25, r: 1.2, fuel: 60 }); } })()`); await sleep(4000);
      await g.evaluate(`(()=>{ const b = bologna; for (const [D, S] of [[13, 0], [18, -4]]) b.fire?.blast(${x} - Math.sin(${yaw}) * D + Math.cos(${yaw}) * S, ${z} - Math.cos(${yaw}) * D - Math.sin(${yaw}) * S, { power: 1.3 }); })()`); await sleep(700); }
    const r = await g.evaluate(`(()=>{ const b = bologna, R = b.renderer, gl = R.getContext(), px = new Uint8Array(4); b.frozen = true;
      const draw = () => { b.terrain?.before(b); try { b.render ? b.render() : b.drawScene ? b.drawScene() : R.render(b.scene, b.camera); } finally { b.terrain?.after(b); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
      for (let i = 0; i < 20; i++) draw(); const calls = R.info.render.calls, T = []; for (let i = 0; i < 60; i++) { const t = performance.now(); draw(); T.push(performance.now() - t); }
      T.sort((a, c) => a - c); return { ms: T[30], calls }; })()`);
    const shot = await g.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    writeFileSync(`${out}/${mode}-${name}-${h}.jpg`, Buffer.from(shot.data, 'base64'));
    console.log(`${mode.padEnd(8)} ${name.padEnd(9)} ore ${h}: ${r.ms.toFixed(1)} ms, ${r.calls} draw call`);
  }
  if (g.errors.length) console.log(g.errors.slice(0, 5).join('\n'));
} finally { await g.close(); }
process.exit(0);
