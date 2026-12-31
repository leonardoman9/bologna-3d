// node test/lamp-shadows.mjs — the street-lamp shadows (lib/lamp-shadows.js) without a browser: the real module on a
// flat or stepped floor, its own outline evaluated point by point. Geometry, continuity while walking, kerbs and walls,
// when nothing is drawn, and what it costs (CPU against the module of before, if given: OLD=/path/lamp-shadows.mjs).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
registerHooks({ resolve: (s, c, next) => next(s === 'three' ? new URL('../vendor/three.module.js', import.meta.url).href : s, c) });
const THREE = await import('three');
const { lampShadows, CORE } = await import('../lib/lamp-shadows.js');
const { evaluator } = await import('../tools/ombre-eval.mjs');
const at = evaluator(CORE);
let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };

function world(lampList, movers, over = {}, module = lampShadows) {
  const lamps = { n: lampList.length, x: lampList.map(l => l[0]), y: lampList.map(l => l[1]), z: lampList.map(l => l[2]), R: lampList.map(() => 28), alive: () => true };
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.7, 4);
  const calls = { floor: 0, inBuilding: 0, crossed: 0 };
  const geo = { floor: (x, z) => (calls.floor++, over.floor?.(x, z) ?? 0), inBuilding: (x, z) => (calls.inBuilding++, over.building?.(x, z) ? {} : null), roadFloor: () => 0 };
  const ctx = { scene: new THREE.Scene(), camera, uniforms: { uNight: { value: over.night ?? 1 } }, quality: over.quality ?? 2, player: { x: 0, z: 0, yaw: 0 }, mode: over.mode || 'fly', geo,
    physics: { crossed: () => (calls.crossed++, false) }, traffic: null, movers: { near: (x, z, r, out) => { out.length = 0; for (const m of movers) out.push(m); return out; } } };
  const api = module(ctx, lamps);
  return { api, ctx, mesh: api.mesh, calls, run: (n = 60, dt = .05) => { for (let i = 0; i < n; i++) api.update(dt); } };
}
const person = (more = {}) => ({ kind: 'ped', x: 0, z: 0, yaw: 0, hw: .24, hl: .2, fl: 0, scale: 1, walkA: 0, phase: 0, C: 1.35, run: 0, ref: null, ...more });
// total darkness at a ground point: the instances multiply
const dark = (mesh, x, z) => { let light = 1; for (let i = 0; i < mesh.count; i++) light *= 1 - at(mesh, i, x, z); return 1 - light; };
// how much shadow lies on the ground around (cx, cz): its area times its strength, and where its middle is
function mass(mesh, cx = 0, cz = 0, half = 7, step = .08) {
  let m = 0, mx = 0, mz = 0, far = 0;
  for (let x = cx - half; x <= cx + half; x += step) for (let z = cz - half; z <= cz + half; z += step) {
    const a = dark(mesh, x, z); if (a < .02) continue; m += a; mx += a * x; mz += a * z; far = Math.max(far, Math.hypot(x - cx, z - cz));
  }
  return { m: m * step * step, x: m ? mx / m : cx, z: m ? mz / m : cz, far };
}

// ---- geometry
{
  const lengths = [];
  for (const d of [1, 3, 6, 10, 16]) {
    const w = world([[0, 7, d]], [person()]); w.run();
    const s = mass(w.mesh); lengths.push(s.far);
    check(`lamp ${d} m south: the shadow lies north of the person`, s.z < -.05 && Math.abs(s.x) < .1, `middle ${s.x.toFixed(2)}, ${s.z.toFixed(2)}, reaches ${s.far.toFixed(2)} m`);
    check(`lamp ${d} m: dark right at the feet, nothing on the lamp's side`, Math.max(dark(w.mesh, -.09, -.04), dark(w.mesh, .09, -.04), dark(w.mesh, 0, -.1)) > .12 && dark(w.mesh, 0, .5) === 0);
  }
  check('longer the farther from the lamp, never past 6 m', lengths.every((l, i) => !i || l >= lengths[i - 1] - .05) && lengths.at(-1) < 6.6, lengths.map(l => l.toFixed(2)).join(' '));
  // walking across the light the legs are apart, with a gap between them
  const w = world([[0, 7, 6]], [person({ walkA: 1, yaw: Math.PI / 2 })]); w.run();
  const row = []; for (let x = -.7; x <= .7; x += .02) row.push(dark(w.mesh, x, -.45) > .1 ? 1 : 0);
  const legs = row.join('').split(/0+/).filter(Boolean).length;
  check('walking with the lamp on one side: two legs apart at mid-shin', legs === 2, `${legs} dark stretches`);
}
// ---- continuity: a person walks under one lamp and on to the next
{
  const p = person({ walkA: 1, yaw: Math.PI / 2, x: -8 }), lamps = [[-4, 7, 1.2], [6, 7, -1.5]], w = world(lamps, [p]);
  w.ctx.camera.position.set(0, 1.7, 6); w.run();
  let last = null, worst = 0, worstAt = 0, least = 9;
  const dt = 1 / 30, v = 1.4;
  for (let t = 0; p.x < 8; t += dt) {
    p.x += v * dt; p.phase = (p.phase + v * dt / p.C) % 1; w.api.update(dt);
    const s = mass(w.mesh, p.x, 0, 6.5, .1);
    least = Math.min(least, s.m);
    if (last !== null && Math.abs(s.m - last) > worst) { worst = Math.abs(s.m - last); worstAt = p.x; }
    last = s.m;
  }
  check('under a lamp and on to the next: no jump in the amount of shadow', worst < .06, `largest change between two frames ${worst.toFixed(3)} m² at x ${worstAt.toFixed(1)}`);
  check('there is always some shadow on the way', least > .08, `least ${least.toFixed(2)} m²`);
}
// ---- a car going past a row of lamps never blinks
{
  const car = { kind: 'car', x: -30, z: 0, yaw: -Math.PI / 2, hw: .9, hl: 2, ref: { t: { two: false, h: 1.47, side: { sill: .24, belt: .95, roof: 1.47, cab: [1.1, .28, -1.25, -1.86] } } } };
  const w = world(Array.from({ length: 8 }, (_, i) => [-56 + i * 16, 8, 4]), [car]); w.ctx.camera.position.set(0, 3, 14); w.run();
  let empty = 0, frames = 0;
  for (; car.x < 30; frames++) { car.x += 14 / 30; w.api.update(1 / 30); if (!w.mesh.count) empty++; }
  check('a car at 14 m/s along a row of lamps: a shadow in every frame', empty === 0, `${empty} empty of ${frames}`);
}
// ---- kerbs, steps, walls, portico, day, quality
{
  const floor = (x, z) => z < -.8 ? .15 : 0;      // a kerb 0.8 m north of the person
  const w = world([[0, 7, 6]], [person()], { floor }); w.run();
  const m = w.mesh, a = m.geometry.attributes, offs = [...a.iY0.array.slice(0, 4), ...a.iY1.array.slice(0, 4)];
  const E = a.iE.array, z0 = E[3] - E[1], step = E[1] * 2 / 8;
  const right = offs.every((y, j) => { const z = -(z0 + (j + .5) * step); return Math.abs(y - floor(0, z)) < 1e-6; });
  check('each strip of the shadow sits at the height of the floor under it', right && offs.some(y => y > .1), offs.map(y => y.toFixed(2)).join(' '));
  const wall = world([[0, 7, 6]], [person()], { building: (x, z) => z < -1 }); wall.run();
  check('the shadow ends at a house wall', dark(wall.mesh, 0, -1.4) === 0 && dark(wall.mesh, 0, -.5) > .1);
  for (const [name, over] of [['by day', { night: 0 }], ['at the lowest quality', { quality: 0 }], ['under a portico', { building: () => true }]]) {
    const q = world([[0, 7, 6]], [person()], over); q.run();
    check(`nothing ${name}`, q.mesh.count === 0 || mass(q.mesh).m === 0);
  }
  const down = { kind: 'bike', x: 0, z: 0, yaw: 0, hw: .3, hl: .9, ref: { t: { two: true, kind: 'bike', wb: 1.06, wr: .335 }, flags: 0, roll: 1.36, down: true } };
  const q = world([[0, 7, 6]], [down]); q.run(); check('a bicycle lying down throws no standing shadow', q.mesh.count === 0);
  const docked = { kind: 'bike', x: 0, z: 0, yaw: 0, hw: .3, hl: .9, ref: { t: down.ref.t, roll: 0 } };
  const r = world([[5, 7, 0]], [docked]); r.run(); check('a docked bicycle: its own shadow, with no rider', r.mesh.count === 1 && r.mesh.geometry.attributes.iQ.array[2] === 0);
}
// ---- cost: the same crowd and traffic among real lamps' spacing, old module against new
{
  const R = (() => { let s = 5; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
  const lamps = []; for (let x = -60; x <= 60; x += 14) for (let z = -60; z <= 60; z += 14) lamps.push([x + R() * 3, 7, z + R() * 3]);
  const crowd = () => [
    ...Array.from({ length: 70 }, () => person({ x: (R() - .5) * 60, z: (R() - .5) * 60, yaw: R() * 6.28, walkA: 1, phase: R() })),
    ...Array.from({ length: 30 }, () => ({ kind: 'car', x: (R() - .5) * 60, z: (R() - .5) * 60, yaw: R() * 6.28, hw: .9, hl: 2, ref: { t: { two: false, h: 1.47 } } })),
  ];
  const measure = module => {
    const movers = crowd(), w = world(lamps, movers, {}, module), dt = 1 / 60;
    const move = () => { for (const m of movers) { const v = m.kind === 'ped' ? 1.3 : 6; m.x += -Math.sin(m.yaw) * v * dt; m.z += -Math.cos(m.yaw) * v * dt; if (Math.abs(m.x) > 30 || Math.abs(m.z) > 30) m.yaw += Math.PI; if (m.phase !== undefined) m.phase = (m.phase + v * dt / m.C) % 1; } };
    for (let i = 0; i < 600; i++) { move(); w.api.update(dt); }
    for (const k in w.calls) w.calls[k] = 0;
    let ms = 0, count = 0, area = 0; const N = 1800;
    for (let i = 0; i < N; i++) {
      move(); const t = performance.now(); w.api.update(dt); ms += performance.now() - t; count += w.mesh.count;
      if (i % 60 === 0) { const m = w.mesh.instanceMatrix.array, E = w.mesh.geometry.attributes.iE?.array; for (let k = 0; k < w.mesh.count; k++) { const o = k * 16; area += E ? 4 * E[k*4] * E[k*4+1] : 4 * Math.hypot(m[o], m[o+2]) * 1.3 * Math.hypot(m[o+8], m[o+10]); } }
    }
    const per = k => (w.calls[k] / N).toFixed(1);
    return { ms: ms / N, count: count / N, area: area / (N / 60), floor: per('floor'), inBuilding: per('inBuilding'), crossed: per('crossed') };
  };
  const say = (name, r) => console.log(`     ${name}: ${r.ms.toFixed(3)} ms of the module a frame, ${r.count.toFixed(0)} shadows, ${r.area.toFixed(0)} m² of quads; calls a frame: floor ${r.floor}, inBuilding ${r.inBuilding}, crossed ${r.crossed}`);
  const now = measure(lampShadows);
  if (process.env.OLD) say('before', measure((await import(pathToFileURL(process.env.OLD).href)).lampShadows));
  say('now   ', now);
  check('the module itself stays under 0.2 ms a frame here', now.ms < .2);
}
console.log(failed ? `\n${failed} checks failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
