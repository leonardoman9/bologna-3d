// node test/vehicle-handling.mjs [-v] — how the driven car answers its controls, in numbers, on an empty flat road, without a
// browser: pulling away, braking, bends, handbrake, slalom. The reference (test/data/handling.json) was taken from commit
// 26a317d, the handling the author approved; the present code has to give it back within a few per cent.
// ROOT=/another/copy measures other code; --save writes the reference.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = process.env.ROOT ? pathToFileURL(process.env.ROOT.replace(/\/*$/, '/')) : new URL('../', import.meta.url), at = f => new URL(f, root).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: at('vendor/three.module.js'), shortCircuit: true } : next(name, context) });
const say = console.log; console.warn = console.error = () => {};      // the figures of the people cannot be fetched here
const { tumble, sprung } = await import(at('lib/rollover.js')), { TYPES } = await import(at('lib/vehicles.js')), { Driving } = await import(at('lib/driving.js')), AI = await import(at('lib/vehicles-ai.js'));
const Traffic = Object.values(AI).find(c => c?.prototype?.slide), wheels = existsSync(new URL('lib/vehicle-world.js', root)) ? await import(at('lib/vehicle-world.js')) : null;
let seed = 1; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

const none = { get: () => undefined }, ctx = { bus: { emit() {} }, city: {}, mode: 'walk', geo: { walls: { m: none }, posts: { m: none }, inBuilding: () => false, vfloor: () => 0 }, movers: { near: (x, z, r, out) => { out.length = 0; return out; }, update() {} } };
const T = ctx.traffic = Object.assign(Object.create(Traffic.prototype), { ctx, now: 0, cars: [], solid: [], reg() {}, sync(v) { v.m.x = v.x; v.m.z = v.z; v.m.yaw = v.yaw; v.m.vx = v.vx; v.m.vz = v.vz; } });
if (wheels) await wheels.startVehicles(ctx);
function begin(n, kmh) {
  const t = TYPES.find(q => q.n === n), v = { t, type: TYPES.indexOf(t), hw: t.hw, hl: t.hl, x: 0, z: 0, yaw: 0, y: 0, vx: 0, vz: -kmh / 3.6, w: 0, r: 0, u: kmh / 3.6, spin: 0, steer: 0, roll: 0, nod: 0, heave: 0, dmg: 0, missing: 0, mode: 2, claims: [], q: [], flags: 0, driver: false };
  v.m = { x: 0, z: 0, yaw: 0, hw: t.hw, hl: t.hl, vx: 0, vz: v.vz, kind: t.kind, ref: 'player' }; v.seen = { vx: 0, vz: v.vz };
  const D = T.driving = Object.assign(Object.create(Driving.prototype), { ctx, traffic: T, v, walls: [], posts: [], mov: [], pads: {}, board: {}, stunts: { shaky: () => false, air: false }, slopeF: 0, slopeR: 0, gas: 0, bite: 0, drift: 0, slip: 0, cut: 0, ped: 0, rollV: 0, nodV: 0, heaveV: 0, acc: 0, hiT: 0, hiSteer: 0, gear: 1, rev: 0, bump: 0, w: 0 });
  D.offRoad = () => false; if (ctx.vehicles) for (const r of [...ctx.vehicles.rigs]) ctx.vehicles.leave(r); return { v, D };
}
const dt = 1 / (+process.env.FPS || 60);
function frame({ v, D }, x, y, brake = false) {
  const i = { x, y, brake }; T.now += dt;
  if (D.move) D.move(v, dt, i); else { let left = dt; while (left > 1e-5) { const h = Math.min(1 / 120, left); left -= h; D.sub(v, h, i); } }
  D.springs(dt, v); if (!D.move) { if (sprung(v)) D.jolts(v); tumble(v, dt, ctx); }
  const d = v.yaw - (v.yaw0 ?? 0); v.yaw0 = v.yaw; v.turned = (v.turned || 0) + Math.atan2(Math.sin(d), Math.cos(d));      // the heading itself may jump by a whole turn
  T.sync(v);
}
const speed = v => Math.hypot(v.vx, v.vz), lean = v => Math.acos(Math.max(-1, Math.min(1, v.tip?.up ?? 1))) * 180 / Math.PI, out = {};
for (const n of ['mini', 'hatch', 'saloon', 'suv', 'ferraresi', 'van', 'lorry']) {
  const q = out[n] = {}, max = TYPES.find(t => t.n === n).max;
  { const c = begin(n, 0); let t = 0; while (t < 30 && !(q.to50 && q.to80)) { frame(c, 0, 1); t += dt; if (!q.to50 && speed(c.v) > 50 / 3.6) q.to50 = t; if (!q.to80 && speed(c.v) > 80 / 3.6) q.to80 = t; if (80 / 3.6 > max * .9 && q.to50) break; } }
  for (const k of [50, 90]) { if (k / 3.6 > max * .95) continue; const c = begin(n, k); let t = 0; while (t < 15 && speed(c.v) > .3) { frame(c, 0, -1); t += dt; } q['stop' + k] = Math.hypot(c.v.x, c.v.z); }
  // a steady bend at full lock: the radius, after two seconds to settle, with the speed held
  for (const k of [15, 30, 50, 90]) { if (k / 3.6 > max * .9) continue; const c = begin(n, k); for (let t = 0; t < 2; t += dt) frame(c, 1, speed(c.v) * 3.6 < k ? .8 : 0); const yaw0 = c.v.turned; let far = 0; for (let t = 0; t < 1.5; t += dt) { frame(c, 1, speed(c.v) * 3.6 < k ? .8 : 0); far += speed(c.v) * dt; } q['bend' + k] = far / Math.abs(c.v.turned - yaw0); q.lean = Math.max(q.lean || 0, lean(c.v)); }
  { const c = begin(n, 60); let t = 0, end; { const e = begin(n, 60); for (let s = 0; s < 1.5; s += dt) frame(e, .6, .5); end = Math.abs(e.v.r); T.driving = c.D; if (e.v.rig) ctx.vehicles.leave(e.v.rig); } while (t < 3 && Math.abs(c.v.r) < end * .8) { frame(c, .6, .5); t += dt; } q.answer = t; }      // time to turn in
  { const c = begin(n, 70); for (let t = 0; t < .8; t += dt) frame(c, 1, 0, true); for (let t = 0; t < 1; t += dt) frame(c, 0, .5); q.handYaw = c.v.turned * 180 / Math.PI; q.handSpeed = speed(c.v) * 3.6; }
  { const c = begin(n, 90 / 3.6 > max * .95 ? 70 : 90); let worst = 0; for (let t = 0; t < 6; t += dt) { frame(c, t % 1.6 < .8 ? 1 : -1, .8); worst = Math.max(worst, lean(c.v)); } q.slalomSpeed = speed(c.v) * 3.6; q.slalomLean = worst; }
  { const c = begin(n, 40); for (let t = 0; t < 5; t += dt) frame(c, 0, 0); q.coast = Math.hypot(c.v.x, c.v.z); q.drift = Math.abs(c.v.x); }
  { const c = begin(n, 0); for (let t = 0; t < 8; t += dt) frame(c, 0, 0); q.still = Math.hypot(c.v.x, c.v.z); }
}
const file = new URL('./data/handling.json', import.meta.url);
if (process.argv.includes('--save')) { mkdirSync(new URL('./data/', import.meta.url), { recursive: true }); writeFileSync(file, JSON.stringify(out, (k, x) => typeof x === 'number' ? +x.toFixed(3) : x, 1) + '\n'); }
const was = JSON.parse(readFileSync(file)); let failed = 0;
const rel = { to50: .05, to80: .06, stop50: .05, stop90: .05, bend15: .05, bend30: .05, bend50: .06, bend90: .08, answer: .15, handSpeed: .08, slalomSpeed: .08, coast: .05 }, abs = { handYaw: 9, drift: .05, still: .03 };
for (const n in was) for (const k in was[n]) {
  const a = was[n][k], b = out[n][k], ok = k in rel ? Math.abs(b - a) <= Math.max(rel[k] * Math.abs(a), k === 'answer' ? .035 : 0) : k in abs ? Math.abs(b - a) <= abs[k] : k === 'slalomLean' ? b < 25 : b < 10;
  if (!ok) failed++; if (!ok || process.argv.includes('-v')) say(`${ok ? 'ok  ' : 'NO  '} ${n.padEnd(10)} ${k.padEnd(12)} prima ${a}  adesso ${b?.toFixed(3)}`);
}
say(failed ? `${failed} misure fuori tolleranza` : 'la guida è quella di prima'); process.exit(failed ? 1 : 0);
