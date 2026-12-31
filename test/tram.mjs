// node test/tram.mjs — the tram one drives, without a browser: what it meets on its rails gives way by its mass (it does
// not stop dead, nor stay stuck behind a bicycle), only another tram or bus stops it; and the camera behind it in a
// narrow street never goes inside a house nor jumps.
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
console.warn = () => {};
globalThis.addEventListener ||= () => {}; globalThis.document ||= { getElementById: () => null, addEventListener() {}, documentElement: { dataset: {} }, createElement: () => ({ style: {}, getContext: () => null }) };
const { ManualTransit } = await import('../lib/transit-driving.js');
let failed = 0; const say = console.log, check = (name, ok, more = '') => { if (!ok) failed++; say(`${ok ? 'ok  ' : 'NO  '} ${name}${more ? ` (${more})` : ''}`); };
const DT = 1 / 60;

function world(obstacle, post) {
  const movers = [], posts = post ? [post] : [], events = [];
  const ctx = {
    bus: { emit: (n, e) => { events.push([n, e]); if (n === 'crash' && e.post) e.post.r = -99; } },
    movers: { near: (x, z, r, out) => { out.length = 0; for (const m of movers) out.push(m); return out; }, update() {} },
    geo: { posts: { near: () => posts }, walls: { near: () => [] } }, uniforms: { uNight: { value: 0 } },
    traffic: { wake: o => o, knock: (o, vx, vz) => { o.vx = o.m.vx = vx; o.vz = o.m.vz = vz; o.mode = 1; }, driving: {} },
    people: {},
  };
  // three wagons on straight rails along -z; s is how far the head has got
  const secs = [0, 1, 2].map(i => ({ x: 0, z: 0, yaw: 0, dx: 0, dz: -1, m: { x: 0, z: 0, yaw: 0, hw: 1.2, hl: 5, vx: 0, vz: 0, kind: 'tram' } }));
  const v = { s: 100, v: 0, damage: 0, sec: secs, r: { start: 0, end: 1000, type: { name: 'tram', tram: true, len: 31, w: 2.4 } } };
  for (const e of secs) e.m.ref = v;
  const pose = v => v.sec.forEach((e, i) => { e.z = -(v.s - 5 - i * 10.3); e.m.z = e.z; e.ax = e.x; e.az = e.z - 4; });
  pose(v);
  const drive = new ManualTransit(ctx, pose, () => {}); drive.v = v; movers.push(...secs.map(e => e.m));
  if (obstacle) movers.push(obstacle.m);
  return { drive, v, ctx, events };
}
function vehicle(kind, mass, hw, hl, z, two = false) {
  const o = { x: .2, z, yaw: 0, vx: 0, vz: 0, mode: 0, t: { mass, two }, claims: [], dmg: 0 };
  o.m = { x: o.x, z, yaw: 0, hw, hl, vx: 0, vz: 0, kind, ref: o }; return o;
}
const THINGS = [['bici', 'bike', 15, .3, .9, true], ['moto', 'bike', 200, .4, 1.05, true], ['auto', 'car', 1300, .87, 2, false], ['camion', 'car', 12000, 1.25, 4, false]];
for (const [name, kind, mass, hw, hl, two] of THINGS) for (const v0 of [0, 5, 12]) {
  const nose = -100, o = vehicle(kind, mass, hw, hl, nose - hl - (v0 ? 2 : .05), two), { drive, v } = world(o); drive.speed = v0;
  let low = Infinity, at = null, before = v0, inside = 0;
  for (let t = 0; t < 4; t += DT) {
    const s = drive.speed; drive.speed = Math.min(15, s + 2.1 * (1 - s / 15) * DT);
    const was = drive.speed; drive.elapsed += DT; drive.tramStep(v, DT);
    if (at === null && drive.speed < was - 1e-4) { at = t; before = was; low = drive.speed; }
    else if (at !== null && t < at + .3) low = Math.min(low, drive.speed);
    o.x += o.vx * DT; o.z += o.vz * DT; const sp = Math.hypot(o.vx, o.vz), k = sp ? Math.max(0, sp - 5 * DT) / sp : 0; o.vx = o.m.vx = o.vx * k; o.vz = o.m.vz = o.vz * k; o.m.x = o.x; o.m.z = o.z;
    const e = v.sec[0], over = Math.min(e.m.hw + hw - Math.abs(o.x - e.x), e.m.hl + hl - Math.abs(o.z - e.z)); if (t > .5) inside = Math.max(inside, over);
  }
  const travelled = v.s - 100, loss = at === null ? 0 : (before - low) / Math.max(before, .1), justified = mass / (37000 + mass);
  check(`${name}, tram a ${v0} m/s: parte o passa, non si ferma`, travelled > (v0 ? v0 * 4 * .75 : 6) && drive.speed > 1, `${travelled.toFixed(1)} m in 4 s, ${drive.speed.toFixed(1)} m/s`);
  if (v0) check(`${name}, tram a ${v0} m/s: perde quanto pesa`, loss <= justified * 1.6 + .02, `${(loss * 100).toFixed(1)}%, la massa giustifica ${(justified * 100).toFixed(1)}%`);
  check(`${name}, tram a ${v0} m/s: nessuno dentro nessuno`, inside < .3, `${Math.max(0, inside).toFixed(2)} m al peggio`);
}
for (const v0 of [0, 5, 12]) {
  const post = { x: .5, z: -103, r: .15, lamp: 1 }, { drive, v, events } = world(null, post); drive.speed = v0;
  for (let t = 0; t < 4; t += DT) { drive.speed = Math.min(15, drive.speed + 2.1 * (1 - drive.speed / 15) * DT); drive.elapsed += DT; drive.tramStep(v, DT); }
  check(`palo, tram a ${v0} m/s: lo abbatte e passa`, v.s - 100 > 6 && events.some(([n, e]) => n === 'crash' && e.post === post), `${(v.s - 100).toFixed(1)} m`);
}
for (const v0 of [0, 5, 12]) {
  const other = { x: 0, z: -100 - 5 - (v0 ? 6 : .05), yaw: 0, hw: 1.2, hl: 5, vx: 0, vz: 0, kind: 'tram', ref: {} }, { drive, v } = world({ m: other }); drive.speed = v0;
  for (let t = 0; t < 4; t += DT) { drive.speed = Math.min(15, drive.speed + 2.1 * (1 - drive.speed / 15) * DT); drive.elapsed += DT; drive.tramStep(v, DT); }
  check(`tram fermo, tram a ${v0} m/s: contro quello si ferma, senza entrarci`, drive.speed < .2 && -v.sec[0].z + 5 <= -other.z - 5 + .05, `${drive.speed.toFixed(2)} m/s`);
}

// ---- the camera in a narrow street: houses 7 m apart, then a corner
const cam = await import('../lib/follow-cam.js').catch(() => null);
if (!cam) check('telecamera: una funzione sola per tram, snodati e treni', false, 'lib/follow-cam.js non c’è');
else {
  const { Geo } = await import('../lib/geo.js'), geo = new Geo();
  const house = (id, x0, x1, z0, z1) => geo.add([{ id, h: 14, k: 'house', p: [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]], w: ['1111'] }]);
  house(1, -20, -3.5, -60, 60); house(2, 3.5, 20, -60, 60); house(3, -20, 20, 60, 90);
  const S = {}; let inside = 0, jump = 0, was = null, near = Infinity, frames = 0;
  // the tram backs up the street towards the house that closes it, then the view swings right and left
  for (let t = 0; t < 14; t += DT) {
    const z = Math.min(55, t * 8), yaw = t < 8 ? 0 : Math.sin((t - 8) * 1.2) * .9;
    cam.followCam(geo, S, { x: 0, z, y0: 2, y1: 4.9, yaw, dist: 11, dt: DT }); frames++;
    const b = geo.inBuilding(S.x, S.z); if (b && S.y < b.h) inside++;
    if (was && t > .1) jump = Math.max(jump, Math.hypot(S.x - was[0], S.y - was[1], S.z - was[2])); was = [S.x, S.y, S.z]; near = Math.min(near, S.d);
  }
  check('telecamera in via stretta: mai dentro una casa', inside === 0, `${inside} fotogrammi su ${frames}`);
  check('telecamera: nessuno scatto', jump < .7, `spostamento massimo ${jump.toFixed(2)} m per fotogramma, distanza minima ${near.toFixed(1)} m`);
}
say(failed ? `${failed} prove non passate` : 'tutto a posto'); process.exit(failed ? 1 : 0);
