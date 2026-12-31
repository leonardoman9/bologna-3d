// node test/veicoli-pavimenti.mjs [-v] — cars on a raised floor with seven steps (San Petronio), without a browser: born
// on it, pushed, moved, put back to rest, and a floor declared after the ground has already been read. The bottom of the
// car (tip.y as a body, stepY at rest) must be on the floor in every frame.
import { registerHooks } from 'node:module';
const at = f => new URL('../' + f, import.meta.url).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: at('vendor/three.module.js'), shortCircuit: true } : next(name, context) });
const say = console.log, verbose = process.argv.includes('-v'); console.warn = () => {};
const { TYPES } = await import(at('lib/vehicles.js')), AI = await import(at('lib/vehicles-ai.js')), { startVehicles } = await import(at('lib/vehicle-world.js')), treads = await import(at('lib/treads.js')), { floors } = await import(at('lib/places.js'));
const Traffic = Object.values(AI).find(c => c?.prototype?.slide), TOP = 1.2;
const cars = [], cells = () => ({ get: () => undefined }), geo = { walls: { m: cells() }, posts: { m: cells() }, inBuilding: () => false, vfloor: () => 0 };
floors(geo);
const ctx = { bus: { emit() {} }, city: {}, mode: 'walk', geo, movers: { near: (x, z, r, out) => { out.length = 0; return out; }, update() {} } };
const T = ctx.traffic = Object.assign(Object.create(Traffic.prototype), { ctx, now: 0, cars, solid: [], reg() {}, release() {}, leavePath() {}, rejoin() {}, sync() {}, slope: () => 0 });
const W = await startVehicles(ctx);
let failed = 0; const check = (name, ok, more = '') => { if (!ok) failed++; say(`${ok ? 'ok  ' : 'NO  '} ${name}${more ? ` (${more})` : ''}`); };
function car(n, x, z, yaw) {
  const t = TYPES.find(t => t.n === n), v = { t, type: TYPES.indexOf(t), hw: t.hw, hl: t.hl, x, z, yaw, y: 0, vx: 0, vz: 0, w: 0, r: 0, u: 0, spin: 0, steer: 0, roll: 0, nod: 0, heave: 0, dmg: 0, missing: 0, mode: 1, claims: [], q: [], flags: 0, driver: false, free: true, age: 0 };
  v.m = { x, z, yaw, hw: t.hw, hl: t.hl, vx: 0, vz: 0, kind: t.kind, ref: v }; cars.push(v); return v;
}
const clear = () => { for (const r of [...W.rigs]) W.leave(r); cars.length = 0; };
const height = v => v.rig ? v.tip.y : v.stepY || 0;
const DT = 1 / 60, range = () => ({ lo: 1e9, hi: -1e9 }), add = (o, h) => { o.lo = Math.min(o.lo, h); o.hi = Math.max(o.hi, h); }, txt = o => `da ${o.lo.toFixed(2)} a ${o.hi.toFixed(2)} m`;
const on = o => o.lo >= TOP - .05 && o.hi <= TOP + .05;
// run `secs`, drawing the car at rest as the game does (treads.pose) and noting its height in every frame
function run(v, secs, o = range()) { for (let t = 0; t < secs; t += DT) { T.now += DT; W.advance(T, DT); if (v.mode === 1) T.slide(v, DT); treads.pose(geo, v, DT); add(o, height(v)); } return o; }
const ground = v => treads.groundOf ? treads.groundOf(geo, v) : v.stepY || 0;

// ---- a floor declared after the ground has already been looked up (places are built after the traffic)
{ const v = car('hatch', 0, -18, 0); treads.pose(geo, v, DT); const before = v.stepY || 0;
  geo.addFloor([0, 0], [1, 0], -20, 20, -40, -10, w => Math.min(7, Math.floor((-10 - w) / .42) + 1) * TOP / 7);
  treads.pose(geo, v, DT); check('pavimento dichiarato dopo una prima lettura: la quota cambia al fotogramma dopo', Math.abs((v.stepY || 0) - TOP) < .05, `prima ${before.toFixed(2)}, dopo ${(v.stepY || 0).toFixed(2)} m`); }
for (const n of ['hatch', 'suv', 'van']) {
  clear(); const v = car(n, 0, -18, 0);
  const born = range(); treads.pose(geo, v, DT); add(born, height(v)); run(v, .5, born); check(`${n} alla prima posa sta sul pavimento`, on(born), txt(born));
  check(`${n} ferma: groundOf ${TOP} senza corpo`, Math.abs(ground(v) - TOP) < .05, ground(v).toFixed(2));
  const r = W.enter(v), enter = range(); add(enter, height(v)); run(v, 2, enter); check(`${n} diventa un corpo senza sprofondare né saltare`, on(enter), txt(enter));
  if (v.rig) check(`${n} col corpo: groundOf ${TOP}`, Math.abs(ground(v) - TOP) < .05, ground(v).toFixed(2));
  if (!v.rig) W.enter(v); v.vx = 2.5; v.vz = -1; const hit = run(v, 3); check(`${n} urtata resta a filo`, on(hit), txt(hit));
  if (!v.rig) W.enter(v); run(v, .1); v.x -= 4; v.z -= 3; const moved = run(v, 2); check(`${n} spostata di 5 m resta a filo`, on(moved), txt(moved));
  if (!v.rig) W.enter(v); run(v, 1); if (v.rig) W.leave(v.rig); const rest = range(); add(rest, height(v)); run(v, .5, rest); check(`${n} rimessa a riposo non cade di un fotogramma`, on(rest), txt(rest));
}
// ---- a ground that is not flat under all four wheels: at the top of the flight
{ clear(); const v = car('hatch', 0, -12.4, 0); treads.pose(geo, v, DT); const a = v.stepY, p = v.stepP; W.enter(v); const o = run(v, 2); check('a cavallo della scala nasce senza saltare', o.lo > a - .15 && o.hi < TOP + .3, `posa ${a?.toFixed(2)} m, beccheggio ${(p * 57.3).toFixed(1)}°, poi ${txt(o)}`); }
// ---- left on its side or roof: the middle of it stays above the floor, as a body and at rest
for (const [name, a] of [['sul fianco', Math.PI / 2], ['sul tetto', Math.PI]]) { clear(); const v = car('hatch', 0, -18, 0); v.tip = { a, p: 0, y: a > 2 ? v.t.h + .02 : v.hw, ox: 0, oz: 0, up: Math.cos(a) };
  const body = () => v.rig ? v.rig.p.y : null, r = W.enter(v); for (let t = 0; t < 3; t += DT) { T.now += DT; W.advance(T, DT); if (v.mode === 1) T.slide(v, DT); } const up = v.tip.y, lo = body();
  if (v.rig) W.leave(v.rig); treads.pose(geo, v, DT); const rest = (v.stepY || 0) + (v.tip?.y || 0); check(`${name}: non sprofonda, e a riposo resta dov’era`, up > TOP - .05 && Math.abs(rest - up) < .05, `corpo ${lo?.toFixed(2)} m, tip.y ${up.toFixed(2)}, a riposo ${rest.toFixed(2)}`);
  W.enter(v); check(`${name}: ridiventa corpo alla stessa altezza`, Math.abs(v.tip.y - up) < .06, v.tip.y.toFixed(2)); }
// ---- steering on the raised floor rolls the car as on the street: same commands at 3, 6 and 10 m/s, on the road and on a
// wide deck 1.2 m up
geo.addFloor([0, 0], [1, 0], 200, 800, -300, 300, () => TOP);
function swerve(n, x, speed) {
  clear(); const v = car(n, x, 100, 0); v.mode = 2; v.vz = -speed; treads.pose(geo, v, DT); W.enter(v); T.driving = { v, hurt() {}, crash() {} };
  let steer = 0, angle = 0, rate = 0, was = 0, t = 0;
  const control = h => { const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), turn = speed * Math.tan(steer) / v.t.wb, r = v.r, dr = (turn - r) * Math.min(1, h * 10);
    let dx = fx * speed - v.vx, dz = fz * speed - v.vz; const d = Math.hypot(dx, dz), most = 9 * h; if (d > most) { dx *= most / d; dz *= most / d; } v.rig.drive(dx, dz, dr); };
  for (; t < 4.5; t += DT) { steer = t < 1 ? 0 : t < 2.2 ? .2 : t < 3.4 ? -.2 : 0; T.now += DT; W.advance(T, DT, control);
    const a = v.tip.a; if (t > 1) { angle = Math.max(angle, Math.abs(a)); rate = Math.max(rate, Math.abs(a - was) / DT); } was = a; }
  T.driving = null; return { angle: angle * 57.3, rate: rate * 57.3 };
}
for (const n of ['hatch', 'suv', 'van']) for (const speed of [3, 6, 10]) {
  const road = swerve(n, 0, speed), deck = swerve(n, 500, speed), off = (a, b) => Math.abs(b - a) / Math.max(a, .2);
  check(`${n} a ${speed} m/s: rollio sul pavimento rialzato come in strada`, off(road.angle, deck.angle) <= .1 && off(road.rate, deck.rate) <= .1,
    `angolo ${road.angle.toFixed(2)}° in strada, ${deck.angle.toFixed(2)}° sul pavimento; velocità ${road.rate.toFixed(1)} e ${deck.rate.toFixed(1)}°/s`);
}
say(failed ? `${failed} prove non passate` : 'tutto a posto'); process.exit(failed ? 1 : 0);
