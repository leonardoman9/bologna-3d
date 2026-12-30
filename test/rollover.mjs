// node test/rollover.mjs [-v] — vehicles leaning, going over and coming to rest, without a browser, in a few seconds: the real
// code of loose vehicles (slide, advance), of the driven one (sub, collide) and of the body (lib/rollover.js), on an empty
// flat road. -v prints every case, FPS=30 runs at that rate. ROOT=/another/copy runs the same cases on other code, to compare (then nothing is judged).
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
const root = process.env.ROOT ? pathToFileURL(process.env.ROOT.replace(/\/*$/, '/')) : new URL('../', import.meta.url), at = f => new URL(f, root).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: at('vendor/three.module.js'), shortCircuit: true } : next(name, context) });
console.warn = console.error = () => {};      // the figures of the people cannot be fetched here, and are not needed
const { tumble, sprung } = await import(at('lib/rollover.js')), { TYPES } = await import(at('lib/vehicles.js')), { Driving } = await import(at('lib/driving.js')), AI = await import(at('lib/vehicles-ai.js'));
const blow = existsSync(new URL('lib/blow.js', root)) ? await import(at('lib/blow.js')) : null;
const Traffic = Object.values(AI).find(c => c?.prototype?.slide);
let seed = 1; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;      // the same every time

const verbose = process.argv.includes('-v'), G = 9.81, deg = a => a * 180 / Math.PI, type = n => TYPES.find(t => t.n === n);
const cars = [], walls = [], posts = [];
const cells = l => ({ get: () => l }), ctx = { bus: { emit() {} }, city: {}, props: null, people: null, mode: 'walk',
  geo: { walls: { m: { get: k => k === 0 ? walls : undefined } }, posts: { m: { get: k => k === 0 ? posts : undefined } }, inBuilding: () => false, vfloor: () => 0 },
  movers: { near: (x, z, r, out) => { out.length = 0; for (const c of cars) out.push(c.m); return out; }, update() {} } };
const T = Object.assign(Object.create(Traffic.prototype), { ctx, now: 0, solid: [], reg() {}, sync(v) { v.m.x = v.x; v.m.z = v.z; v.m.yaw = v.yaw; v.m.vx = v.vx; v.m.vz = v.vz; }, rejoin() {}, release() {}, leavePath() {} }); ctx.traffic = T;
let edge = 1e9; T.driving = { offRoad: x => x > edge };
function car(n, x, z, yaw, vx = 0, vz = 0) {
  const t = type(n), v = { t, type: TYPES.indexOf(t), hw: t.hw, hl: t.hl, x, z, yaw, y: 0, vx, vz, w: 0, r: 0, u: 0, spin: 0, steer: 0, roll: 0, nod: 0, heave: 0, dmg: 0, missing: 0, mode: 1, claims: [], q: [], flags: 0, driver: false, free: false, lost: true };
  v.m = { x, z, yaw, hw: t.hw, hl: t.hl, vx, vz, kind: t.kind, ref: v }; v.seen = { vx, vz }; cars.push(v); return v;
}
const clear = () => { cars.length = walls.length = posts.length = 0; edge = 1e9; T.now = 0; T.driving = { offRoad: x => x > edge }; };
function energy(v) {
  let e = v.t.mass * (v.vx ** 2 + v.vz ** 2) / 2; const b = v.tip?.world && v.tip.body, w = v.mode === 2 ? v.r : v.w;
  if (!b) return e + v.t.mass * (v.hl ** 2 + v.hw ** 2) / 6 * w * w;
  for (const s of v.tip.car?.wheelInfos || []) if (s.isInContact && v.tip.up > .35) e += s.suspensionStiffness * b.mass * (s.suspensionRestLength - s.suspensionLength) ** 2 / 2;
  const q = b.quaternion.conjugate().vmult(b.angularVelocity); if (v.tip.up > .9) e += v.t.mass * (v.hl ** 2 + v.hw ** 2) / 6 * w * w;
  return e + (b.inertia.x * q.x ** 2 + b.inertia.y * q.y ** 2 + b.inertia.z * q.z ** 2) / 2 + v.t.mass * (b.velocity.y ** 2 / 2 + G * Math.max(0, b.position.y - v.tip.com));
}
// run until everything is at rest; what is watched is `v`
function run(v, { secs = 14, step = null, dt = 1 / (+process.env.FPS || 60), base = null } = {}) {
  const o = { angle: 0, high: 0, bounce: 0, low: 0, grow: 0, stop: secs, up: 1, bad: false, turns: 0 }; const total = () => cars.reduce((s, c) => s + energy(c) + (c.blow?.e || 0), 0), e0 = total(); let least = base ?? e0, last = 0;
  for (let t = 0; t < secs; t += dt) {
    T.now += dt; if (step) step(t, dt); for (const c of cars) if (c.mode === 1) { T.slide(c, dt); }
    const e = total(); if (base === null) { o.grow = Math.max(o.grow, (e - least) / Math.max(e0, 1)); least = Math.min(least, e); }      // against the least there has been so far, with what a blow not yet passed on to the body may still give it
    const p = v.tip; if (p) { o.angle = Math.max(o.angle, deg(Math.acos(Math.max(-1, Math.min(1, p.up))))); const b = p.body; if (b) { o.high = Math.max(o.high, b.position.y - p.com); o.low = Math.min(o.low, b.position.y - .3); } o.up = p.up; o.y = p.y; } else { o.up = 1; o.y = 0; }
    for (const k of [v.x, v.z, v.yaw, v.vx, v.vz, v.tip?.a, v.tip?.y]) if (k !== undefined && !Number.isFinite(k)) o.bad = true;
    if (Math.hypot(v.vx, v.vz) > .1 || v.tip?.world && v.mode === 1) last = t;
  }
  o.stop = last; o.far = Math.hypot(v.x, v.z); return o;
}
const rows = [], note = (name, o) => { rows.push([name, o]); if (verbose) console.log(`${name.padEnd(46)} max ${o.angle.toFixed(0).padStart(4)}°  fine ${deg(Math.acos(Math.max(-1, Math.min(1, o.up)))).toFixed(0).padStart(4)}°  alto ${o.high.toFixed(2)} m  fermo ${o.stop.toFixed(1)} s  energia +${(o.grow * 100).toFixed(1)}%${o.bad ? '  NaN' : ''}`); return o; };

// ---- what happens to somebody struck on the flank
const flank = (who, by, kmh) => { clear(); const v = car(who, 0, 0, 0), s = kmh / 3.6; car(by, -(v.hw + type(by).hl + .05), 0, -Math.PI / 2, s, 0); return note(`${by} contro il fianco di ${who}, ${kmh} km/h`, run(v)); };
const C = {}; for (const [who, by] of [['hatch', 'ferraresi'], ['hatch', 'hatch'], ['hatch', 'suv'], ['hatch', 'van'], ['hatch', 'lorry'], ['van', 'ferraresi'], ['van', 'hatch'], ['van', 'suv'], ['van', 'lorry'], ['ferraresi', 'van'], ['lorry', 'hatch']]) for (const k of [39, 60, 90, 130]) if (k / 3.6 <= type(by).max * 1.2) C[`${by}>${who}@${k}`] = flank(who, by, k);
// a blow of the same strength on the flank of one car, low and high
const poke = (who, dv, y) => { clear(); const v = car(who, 0, 0, 0), m = v.t.mass; blow?.struck(v, dv * m, 0, y, .4 * dv * dv * m); v.vx = dv; return note(`${who}: ${(dv * 3.6).toFixed(0)} km/h di fianco dati a ${y} m`, run(v, { base: Infinity })); };
const L = {}; for (const n of ['ferraresi', 'hatch', 'van']) for (const y of [.15, .55, 1]) L[n + y] = poke(n, 9, y);
// ---- the front into a wall, a flank into a wall, a low wall, a post
const wall = (n, kmh, yaw, y1) => { clear(); const v = car(n, 0, 4, yaw, kmh / 3.6, 0); walls.push({ a: [7, 0], b: [7, 12], y1 }); return note(`${n} ${yaw ? 'di fronte' : 'di fianco'} contro un muro${y1 ? ` di ${y1} m` : ''}, ${kmh} km/h`, run(v)); };
const M = {}; for (const n of ['ferraresi', 'hatch', 'van']) { for (const k of [50, 100]) M[n + k] = wall(n, k, -Math.PI / 2); for (const k of [30, 60]) M[n + 's' + k] = wall(n, k, 0); for (const k of [20, 60]) M[n + 'l' + k] = wall(n, k, 0, .3); }
{ clear(); const v = car('hatch', 0, 4, 0, 60 / 3.6, 0); posts.push({ x: 7, z: 4.6, r: .2 }); M.post = note('hatch di fianco contro un palo, 60 km/h', run(v)); }
// ---- sliding sideways up a kerb
const kerb = (n, kmh) => { clear(); const v = car(n, 0, 0, 0, Math.sqrt((kmh / 3.6) ** 2 + 2 * 6.5 * 3), 0); edge = 3; return note(`${n} di traverso sul cordolo, ${kmh} km/h`, run(v)); };
const K = {}; for (const n of ['ferraresi', 'hatch', 'van']) for (const k of [30, 39, 55, 75, 100]) K[n + k] = kerb(n, k);
// ---- dropped on its roof, on its side, already sliding
const drop = (a, y, vx, name) => { clear(); const v = car('hatch', 0, 0, 0, vx, 0), H = v.t.h; v.tip = { a, p: 0, y, ox: 0, oz: 0, up: Math.cos(a), calm: 0, time: 0 }; v.seen = { vx: 0, vz: 0 }; v.vx = vx + 3; const o = run(v, { base: Infinity }); return note(name, o); };
const F = { roof: drop(3.1, 2.6, 0, 'caduta sul tetto da 1 m'), slide: drop(3.1, 1.6, 15, 'striscia sul tetto a 65 km/h'), side: drop(1.5, .9, 15, 'striscia sul fianco a 65 km/h') };
// ---- the driven one
function drive(n, kmh, secs, input, extra = null) {
  clear(); const v = car(n, 0, 0, 0, 0, -kmh / 3.6); v.mode = 2; v.driver = false; v.y = 0; v.u = kmh / 3.6;
  const D = Object.assign(Object.create(Driving.prototype), { ctx, traffic: T, v, walls, posts, mov: [], pads: {}, board: {}, stunts: { shaky: () => false, air: false }, slopeF: 0, slopeR: 0, gas: 0, bite: 0, drift: 0, slip: 0, cut: 0, ped: 0, rollV: 0, nodV: 0, heaveV: 0, acc: 0, hiT: 0, hiSteer: 0, gear: 1, rev: 0, bump: 0, w: 0 }); T.driving = D; D.offRoad = x => x > edge;
  extra?.(v, D); let wob = 0, wide = 0;
  const o = run(v, { secs, base: Infinity, step: (t, dt) => { const i = input(t, v); D.mov.length = 0; for (const c of cars) D.mov.push(c.m); let left = dt; while (left > 1e-5) { const h = Math.min(1 / 120, left); left -= h; D.sub(v, h, i); } D.springs(dt, v); if (sprung(v)) D.jolts(v); tumble(v, dt, ctx); T.sync(v); if (t > secs - 2 && v.tip?.body) { wob = Math.max(wob, v.tip.body.angularVelocity.length()); wide = Math.max(wide, Math.abs(v.tip.body.velocity.y)); } } });
  o.wob = wob; o.bob = wide; return o;
}
const S = {};
for (const n of ['ferraresi', 'mini', 'hatch', 'suv', 'van', 'lorry', 'coach']) for (const k of [50, 100]) if (k / 3.6 < type(n).max * 1.05) S[n + k] = note(`${n} guidata, sterzo tutto a ${k} km/h`, drive(n, k, 5, () => ({ x: 1, y: .6, brake: false })));
for (const n of ['hatch', 'suv', 'van', 'lorry']) S[n + 'z'] = note(`${n} guidata, sterzate alterne a 90 km/h`, drive(n, 90, 6, t => ({ x: t % 1.6 < .8 ? 1 : -1, y: .8, brake: false })));
for (const n of ['hatch', 'van']) S[n + 'h'] = note(`${n} guidata, freno a mano e sterzo a 90 km/h`, drive(n, 90, 6, t => ({ x: 1, y: 0, brake: t < 1.5 })));
S.still = note('ferma, nessun comando', drive('hatch', 0, 8, () => ({ x: 0, y: 0, brake: false })));
S.roof = note('guidata, sul tetto a 40 km/h', drive('hatch', 40, 14, () => ({ x: 0, y: 0, brake: false }), v => { v.tip = { a: 3.1, p: 0, y: 1.6, ox: 0, oz: 0, up: -1, calm: 0, time: 0 }; }));
S.wall = note('hatch guidata contro un muro, 80 km/h', drive('hatch', 80, 6, () => ({ x: 0, y: 0, brake: false }), () => walls.push({ a: [-6, -8], b: [6, -8] })));
S.side = note('hatch guidata contro il fianco di un van, 90 km/h', drive('hatch', 90, 6, () => ({ x: 0, y: 0, brake: false }), () => car('van', 0, -9, Math.PI / 2)));

if (process.env.ROOT) process.exit(0);
let failed = 0; const check = (name, ok, more = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${more ? ` (${more})` : ''}`); };
const all = o => Object.entries(o), over = o => o.angle > 60, fell = l => l.filter(([, o]) => over(o)).map(([k]) => k).join(' ');
const slow = [...all(C).filter(([k]) => k.endsWith('@39')), ...all(M).filter(([k]) => /s30|l20/.test(k)), ...all(K).filter(([k]) => /30$|39$/.test(k))];
check('sotto i 40 km/h nessuno si ribalta', !fell(slow), fell(slow));
const turns = all(S).filter(([k]) => /\d$|z$|h$/.test(k)); check('sterzando nessuno si ribalta', !fell(turns), fell(turns) || 'inclinazione massima ' + Math.max(...turns.map(([, o]) => o.angle)).toFixed(0) + '°');
check('conta dove si è colpiti', L['hatch0.15'].angle > L['hatch0.55'].angle + 15 && L.hatch1.angle > L['hatch0.55'].angle + 15, `basso ${L['hatch0.15'].angle.toFixed(0)}°, a metà ${L['hatch0.55'].angle.toFixed(0)}°, alto ${L.hatch1.angle.toFixed(0)}°`);
const least = n => [30, 39, 55, 75, 100].find(k => over(K[n + k])) || 999; check('di traverso su un cordolo un’auto bassa tiene più di un furgone', least('ferraresi') >= least('van') && K.ferraresi55.angle < K.van55.angle && least('van') < 999, `ferraresi ${least('ferraresi')}, hatch ${least('hatch')}, van ${least('van')} km/h`);
const every = rows.map(([k, o]) => [k, o]);
check('nessun NaN', !every.some(([, o]) => o.bad));
check('l’energia non cresce mai', every.every(([, o]) => o.grow <= .01), every.filter(([, o]) => o.grow > .01).map(([k, o]) => `${k} +${(o.grow * 100).toFixed(1)}%`).join('; '));
check('niente salti', every.every(([, o]) => o.high < 2), 'al massimo ' + Math.max(...every.map(([, o]) => o.high)).toFixed(2) + ' m');
const loose = every.filter(([k]) => !k.includes('guidata') && !k.startsWith('ferma')); check('tutti si fermano da soli', loose.every(([, o]) => o.stop < 12), 'al più tardi ' + Math.max(...loose.map(([, o]) => o.stop)).toFixed(1) + ' s');
check('alla fine poggiano sulle ruote, su un fianco o sul tetto', every.every(([, o]) => o.up > .9 || Math.abs(o.up) < .12 || o.up < -.95), every.filter(([, o]) => !(o.up > .9 || Math.abs(o.up) < .12 || o.up < -.95)).map(([k, o]) => k + ' ' + o.up.toFixed(2)).join('; '));
check('da ferma non trema', S.still.wob < .02 && S.still.bob < .02 && S.roof.wob < .03 && S.roof.bob < .03, `sulle ruote ${S.still.wob.toFixed(3)} rad/s, sul tetto ${S.roof.wob.toFixed(3)} rad/s`);
check('sul tetto striscia e si ferma per attrito', F.slide.stop > 1.5 && F.slide.stop < 8 && F.slide.up < -.95, `${F.slide.stop.toFixed(1)} s, ${F.slide.far.toFixed(0)} m`);
console.log(failed ? `${failed} prove non passate` : 'tutto a posto'); process.exit(failed ? 1 : 0);
