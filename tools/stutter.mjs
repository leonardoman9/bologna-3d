// node tools/stutter.mjs [razzi,incidenti,interni] [rounds] — the stutters of destruction, repeatable and without a window
// (the computer stays usable). For each scene: frames over 50 and 100 ms, the worst one, how many of the long ones are
// the instant of a blow (within 120 ms of it, where a hitch is allowed) and which game files fill them.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { open } from '../test/chrome.mjs';

const [only = 'razzi,incidenti,interni', rounds = '1'] = process.argv.slice(2);
const free = () => new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const port = await free(), server = spawn('python3', ['tools/serve.py'], { env: { ...process.env, PORT: port }, stdio: 'ignore' });
process.on('exit', () => server.kill());
await new Promise(r => setTimeout(r, 1200));

// what each scene does: `set` once, then `step(dt, t)` every frame; step returns true at the instant of a blow
const SCENES = {
  // rockets along Strada Maggiore, where the author's session stuttered most
  razzi: `const set = async () => { b.placePlayer(598, 124.7, -2.05); b.weapons.select('bazooka'); };
    let wait = 0, k = 0; const step = dt => { if ((wait -= dt) > 0) return false; wait = 2; b.look(-2.05 + [0, .5, -.5, .25, -.25][k++ % 5], 0); if (!b.weapons.fire()) b.weapons.reload(); return true; };`,
  // fast at the wheel up via Indipendenza, weaving into what is there
  incidenti: `const x0 = -37, z0 = -120, x1 = 139, z1 = -950, L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, way = Math.atan2(-ux, -uz), held = new Set();
    const press = (code, on) => { if (held.has(code) === on) return; on ? held.add(code) : held.delete(code); dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code.slice(3).toLowerCase(), bubbles: true })); };
    let v, stuck = 0, clock = 0, hit = false; const place = d => { v.x = x0 + ux * d; v.z = z0 + uz * d; v.yaw = way; v.vx = v.vz = v.r = v.u = 0; };
    const set = async () => { b.placePlayer(x0, z0, way); await sleep(4000); const D = b.traffic.driving, P = b.player;
      v = [...b.traffic.cars].filter(c => !c.t.two && !c.burnt && c.hl < 2.6).sort((a, c) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(c.x - P.x, c.z - P.z))[0]; place(8); D.enter(v);
      for (let i = 0; i < 100 && D.board.active; i++) { D.board.skip(); await sleep(100); } place(8); b.bus.on('crash', () => hit = true); b.bus.on('impact', e => { if (e.by === 'player') hit = true; }); };
    const step = dt => { clock += dt; const D = b.traffic.driving; if (D.v !== v) { if (!D.v && !D.board.active) D.enter(v); return false; }
      const d = (v.x - x0) * ux + (v.z - z0) * uz, sp = Math.hypot(v.vx, v.vz); stuck = sp < 2 ? stuck + dt : 0;
      if (stuck > 1.5 || d > L - 40) { place(d > L - 40 ? 8 : d + 8); stuck = 0; }
      const k = Math.min(L, d + 12), off = Math.sin(clock * .9) * 7, a = Math.atan2(-(x0 + ux * k - uz * off - v.x), -(z0 + uz * k + ux * off - v.z)) - v.yaw, turn = Math.atan2(Math.sin(a), Math.cos(a));
      press('KeyA', turn > .06); press('KeyD', turn < -.06); press('KeyW', sp < 17); const now = hit; hit = false; return now; };`,
  // open a wall with a rocket and walk into what is behind it, then on to the next stretch
  interni: `const set = async () => { b.weapons.select('bazooka'); };
    const spots = [[598, 124.7], [560, 108], [523, 92]]; let n = -1, t = 9, shot = false, yaw = 0, walking = false;
    const key = on => { if (walking === on) return; walking = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: 'KeyW', key: 'w', bubbles: true })); };
    const step = dt => { t += dt; if (t > 9) { t = 0; shot = false; n++; const [x, z] = spots[n % spots.length]; key(false); b.placePlayer(x, z, 0); yaw = [.6, -2.5, 2.4, -.7][n % 4]; b.look(yaw, 0); }
      if (!shot && t > 1) { shot = true; if (!b.weapons.fire()) b.weapons.reload(); return true; }
      key(t > 3 && t < 7); if (t > 7) b.look(yaw + (t - 7) * 3, 0); return false; };`,
};

const byFile = (profile, slow) => {
  const node = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  let at = 0; const total = {};
  profile.samples.forEach((id, i) => {
    const dt = profile.timeDeltas[i] / 1000; at += dt; if (!slow.some(([a, len]) => at >= a && at <= a + len)) return;
    // the time goes to the nearest game file up the stack (three.js work to who asked for it); wrappers are skipped
    let n = node.get(id), key = null;
    for (let i2 = n.id; i2 && !key; i2 = parent.get(i2)) { const f = node.get(i2).callFrame, u = f.url.match(/\/((?:layers|lib)\/[^?]+)/)?.[1]; if (u && f.functionName !== 'renderer.render' && !/layer-guard|fine-pass|gl-cache|occlusion|matrix-sleep/.test(u)) key = u; }      // (Sala Borsa wraps the whole drawing)
    key ||= n.callFrame.functionName === '(idle)' ? '(attesa)' : '(motore e disegno)';
    total[key] = (total[key] || 0) + dt;
  });
  return Object.entries(total).sort((a, b) => b[1] - a[1]).slice(0, 10);
};

for (let round = 1; round <= +rounds; round++) for (const name of only.split(',')) {
  const g = await open(`http://127.0.0.1:${port}/play/?modo=prova`, { size: '1920,1080' });
  await g.until('window.bologna && bologna.bootDone && bologna.farReady', 180000);
  await g.evaluate(`window.__run = (async () => { const b = bologna, sleep = ms => new Promise(r => setTimeout(r, ms)); ${SCENES[name]} b.setTime(11.4); await set(); await sleep(6000); return { step }; })(); 0`);
  await g.evaluate(`window.__run.then(x => window.__step = x.step)`);
  await g.send('Profiler.enable'); await g.send('Profiler.setSamplingInterval', { interval: 500 }); await g.send('Profiler.start');
  const out = JSON.parse(await g.evaluate(`new Promise(done => { let last = performance.now(); const start = last, slow = [], blows = []; let n = 0;
    const frame = now => { const len = now - last; if (len > 50) slow.push([Math.round(last - start), Math.round(len)]); const dt = Math.min(.1, len / 1000); last = now; n++;
      if (window.__step(dt)) blows.push(Math.round(now - start));
      if (now - start < 40000) requestAnimationFrame(frame); else done(JSON.stringify({ n, slow, blows })); };
    requestAnimationFrame(frame); })`));
  const { profile } = await g.send('Profiler.stop');
  const instant = out.slow.filter(([a, len]) => out.blows.some(t => t >= a - 120 && t <= a + len + 120)), rest = out.slow.filter(s => !instant.includes(s));
  console.log(`${name.padEnd(10)} giro ${round}: fps ${(out.n / 40).toFixed(1)} · colpi ${out.blows.length} · oltre 50 ms ${out.slow.length} (di cui al colpo ${instant.length}) · oltre 100 ms ${out.slow.filter(s => s[1] > 100).length} · peggiore ${Math.max(0, ...out.slow.map(s => s[1]))} ms · fuori dal colpo ${rest.reduce((a, s) => a + s[1], 0)} ms`);
  for (const [k, ms] of byFile(profile, rest)) console.log(`    ${String(Math.round(ms)).padStart(5)} ms  ${k}`);
  const errors = g.errors.filter(e => !/tobacconists/.test(e)); if (errors.length) console.log('    errori:', errors[0].slice(0, 200));
  await g.close().catch(() => {});
}
process.exit(0);
