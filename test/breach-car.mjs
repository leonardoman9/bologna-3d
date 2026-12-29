// Focused offline checks for vehicle crashes through the unified breach path (layers/breach.js + lib/driving.js):
// palace/house/portico rules, local elevation, proportional feedback below GONE, cumulative damage, passable strong
// breach, glancing/repeated contacts and no double damage or second legacy room.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
function stubDOM() {
  const noop = () => {};
  const ctx2d = new Proxy({ measureText: () => ({ width: 8 }) }, { get(t, p) { return p in t ? t[p] : noop; }, set(t, p, v) { t[p] = v; return true; } });
  const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d, addEventListener: noop });
  globalThis.document = { documentElement: { dataset: { mode: 'debug' } }, createElement: canvas, querySelector: () => null, addEventListener: noop, body: { appendChild: noop } };
  globalThis.window = globalThis;
}
stubDOM();

const THREE = await import('three');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { damageStore } = await import('../lib/breach-store.js');
const { traceDamage } = await import('../lib/breach-hit.js');
const { buildingId } = await import('../lib/breach-spaces.js');
const { add: addBuildings } = await import('../layers/buildings.js');
const { add: addBreach } = await import('../layers/breach.js');
const { Driving } = await import('../lib/driving.js');

const results = [];
const check = async (name, fn) => {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); }
  catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 5).join(' | ')); }
};
function busStub() { const map = new Map(); return { on(t, fn) { let l = map.get(t); if (!l) map.set(t, l = []); l.push(fn); }, emit(t, d) { const l = map.get(t); if (l) for (const fn of l) fn(d); } }; }
const house = (extra = {}) => ({ k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [5, 0], [5, 8], [0, 8]]], ...extra });

async function makeWorld(buildings, opts = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera); camera.position.set(0, 1.7, 20);
  const geo = new Geo(); floors(geo); geo.height = opts.height || (() => 0); geo.add(buildings, [], []);
  const uniforms = { uNight: { value: 0 }, uHour: { value: 12 } };
  const smokeCalls = [], audioCalls = [];
  const ctx = { scene, camera, geo, uniforms, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } }, far: [], bus: busStub(), actions: [], data: { buildings: [] },
    fx: { smoke: (...a) => smokeCalls.push(a), explode() {} }, audio: { play: (name, vol, pos) => audioCalls.push({ name, vol, pos }) },
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0, floor: 0 }, focus: new THREE.Vector3(0, 0, 0), physics: null, reflect: null };
  await addBuildings(ctx);
  const store = damageStore(ctx);
  const tile = { b: buildings.slice(), s: [], a: [], t: [] }, group = new THREE.Group(), e = { cells: new Map() };
  for (const fn of ctx.detail.pushed) { const it = fn(tile, group, e); let r; while (!(r = it.next()).done) {} }
  scene.add(group); ctx.tileGroup = group;
  ctx.tick = await addBreach(ctx); ctx.tick ||= () => {};
  return { ctx, store, scene, camera, geo, tick: ctx.tick, buildings, smokeCalls, audioCalls };
}
function flush(w, max = 5000) { let n = 0; while ((w.store.pending() > 0 || n < 4) && n++ < max) { w.tick(.016); w.store.update(); if (w.store.pending() === 0 && n >= 4) break; } }
function advance(w, seconds = .6) { const steps = Math.max(1, Math.ceil(seconds / .2)); for (let i = 0; i < steps; i++) w.tick(seconds / steps); flush(w); }
function southWall(w, b) {
  return [...w.geo.walls.near(2.2, 0, 1.5)].find(q => q.building === b && !q.off && !q.mine && Math.abs(q.a[1]) < .02 && Math.abs(q.b[1]) < .02 && Math.abs(q.a[0]) < .02);
}
function southSurface(w, b) {
  return [...w.store.surfaces.values()].find(s => s.a && s.b && s.owners?.includes(buildingId(b)) && Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.abs(s.a[0]) < .02);
}
function crashAt(w, { x = 2.2, z = 0, nx = 0, nz = -1, speed = 22, mass = 1800, wall, vehicle, kind = 'wall', up, hw, hl, dir }) {
  w.ctx.bus.emit('crash', { x, z, nx, nz, speed, kind, wall, post: null, vehicle: vehicle || { id: 'v' + speed, t: { mass } }, mass, up, hw, hl, dir });
}
function openingCentre(S, op) {
  let u = 0, y = 0; for (const p of op.polygon) { u += p[0]; y += p[1]; } u /= op.polygon.length; y /= op.polygon.length;
  const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1;
  return { x: S.a[0] + dx / L * u, z: S.a[1] + dz / L * u, y };
}

await check('A1 palace: strong crash passes covers, opens one passable store breach, one room, no double hit or legacy Wall', async () => {
  const P = house({ pal: 1 }), w = await makeWorld([P]);
  const wall = southWall(w, P), S = southSurface(w, P); assert.ok(wall && S, 'palace facade registered');
  assert.equal(w.ctx.breach.covers(wall, false, false), true, 'palace is covered for vehicles');
  const car = { id: 'palace-car', vx: 0, vz: 22, hw: .9, hl: 2.2, t: { mass: 1800 } };
  const beforeSmoke = w.smokeCalls.length;
  crashAt(w, { wall, vehicle: car, up: .68, hw: .9, hl: 2.2 });
  crashAt(w, { wall, vehicle: car, up: .68, hw: .9, hl: 2.2 });      // same physics contact in the same frame: peak rule
  flush(w);
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy Wall');
  const lineSurfaces = [...w.store.surfaces.values()].filter(s => s.a && s.b && Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.abs(s.a[0]) < .02);
  assert.equal(lineSurfaces.length, 1, 'one surface on the palace facade line');
  const d = w.store.damage(S.id);
  assert.equal(d.hits, 1, 'contact emitted twice in one frame is one hit');
  const op = d.openings.find(o => o.through !== false && !o.door); assert.ok(op, 'strong car hit creates a through opening');
  const roomKeys = [...w.ctx.breach.spaceRooms.rooms.keys()];
  assert.equal(roomKeys.length, new Set(roomKeys).size, 'unique room ids');
  const palaceRooms = [...w.ctx.breach.spaceRooms.rooms.values()].filter(r => buildingId(r.space) === buildingId(P) || r.building === buildingId(P));
  assert.ok(palaceRooms.length >= 1, 'room generated behind the car breach');
  const c = openingCentre(S, op), out = {};
  assert.equal(traceDamage(w.ctx, c.x - S.nx * 1.2, c.y, c.z - S.nz * 1.2, c.x + S.nx * 1.2, c.y, c.z + S.nz * 1.2, out), false, 'hit-test crosses the opening');
  const moved = w.geo.move(c.x - S.nx * 1.4, c.z - S.nz * 1.4, S.nx * 2.8, S.nz * 2.8, .32, Math.max(1.0, c.y));
  assert.ok(Math.hypot(moved[0] - (c.x + S.nx * 1.4), moved[1] - (c.z + S.nz * 1.4)) < .45, 'player crosses the strong car breach');
  assert.ok(w.smokeCalls.length > beforeSmoke, 'visible dust feedback emitted');
  assert.ok(w.audioCalls.some(a => a.name === 'rubble'), 'impact/rubble audio feedback emitted');
  return `hits=${d.hits}, openings=${d.openings.length}, rooms=${roomKeys.length}, dust=${w.smokeCalls.length - beforeSmoke}`;
});

await check('A2 house: sub-GONE hit gives proportional feedback, same-frame repeat is silent, time-separated hits accumulate to a breach', async () => {
  const H = house(), w = await makeWorld([H]);
  const wall = southWall(w, H), S = southSurface(w, H); assert.ok(wall && S, 'house facade registered');
  const car = { id: 'house-car', vx: 0, vz: 5, hw: .9, hl: 2.2, t: { mass: 1800 } };
  crashAt(w, { wall, vehicle: car, speed: 5, mass: 1800, up: .7 });
  const s1 = w.smokeCalls.length, live1 = w.ctx.breach.rubble.live, audio1 = w.audioCalls.filter(a => a.name === 'rubble').length;
  crashAt(w, { wall, vehicle: car, speed: 5, mass: 1800, up: .7 });    // exact same contact/clock: no extra damage or spray
  assert.equal(w.smokeCalls.length, s1, 'same-frame repeated contact adds no dust');
  assert.equal(w.ctx.breach.rubble.live, live1, 'same-frame repeated contact adds no chips');
  flush(w);
  const d = w.store.damage(S.id);
  assert.equal(d.hits, 1, 'one hit recorded for the contact');
  assert.equal(d.total, 9000, 'first sub-GONE hit stored cumulatively');
  assert.equal(d.openings.length, 0, 'first hit below GONE makes no hole');
  assert.ok(live1 > 0 && w.ctx.breach.rubble.live > 0, 'plaster/brick chips spawned below GONE');
  assert.ok(s1 > 0 && w.smokeCalls.length > 0, 'dust spawned below GONE');
  assert.ok(audio1 > 0, 'rubble sound played below GONE');
  advance(w, .7);                                                        // separate impact after the contact window
  crashAt(w, { wall, vehicle: car, speed: 5, mass: 1800, up: .7 });
  flush(w);
  const d2 = w.store.damage(S.id);
  assert.equal(d2.hits, 2, 'second distinct impact recorded');
  assert.equal(d2.total, 18000, 'damage accumulates across impacts');
  assert.ok(d2.openings.length >= 1, 'cumulative damage opens the contour once GONE is reached');
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy Wall/room');
  const lineSurfaces = [...w.store.surfaces.values()].filter(s => s.a && s.b && Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.abs(s.a[0]) < .02);
  assert.equal(lineSurfaces.length, 1, 'still one surface/one room model on the facade');
  const roomKeys = [...w.ctx.breach.spaceRooms.rooms.keys()];
  assert.equal(roomKeys.length, new Set(roomKeys).size, 'no duplicate room ids');
  assert.ok([...w.ctx.breach.spaceRooms.rooms.values()].every(r => buildingId(r.space) === buildingId(H) || r.building === buildingId(H)), 'rooms belong only to the house');
  return `total ${d.total}->${d2.total}, hits=${d2.hits}, openings=${d2.openings.length}, chips=${live1}`;
});

await check('A3 portico: walls/columns are protected from car breach, feedback is visible and not spammed', async () => {
  const B = house({ por: 1 }), w = await makeWorld([B]);
  const wall = southWall(w, B), S = southSurface(w, B); assert.ok(wall && S, 'portico facade registered');
  assert.equal(w.ctx.breach.covers(wall, false, false), false, 'portico building kept out of vehicle breach');
  assert.equal(w.ctx.breach.covers({ building: { k: 'house', h: 9, st: 0, gf: {} } }, false, false), false, 'any ground-floor portico (gf) protected');
  assert.equal(w.ctx.breach.covers({ building: { k: 'house', h: 9, st: 0, p: [] }, kind: 3 }, false, false), false, 'portico inner wall kind 3 protected');
  const car = { id: 'portico-car', vx: 0, vz: 22, hw: .9, hl: 2.2, t: { mass: 1800 } };
  crashAt(w, { wall, vehicle: car, up: .7 });
  const smoke1 = w.smokeCalls.length, live1 = w.ctx.breach.rubble.live;
  for (let i = 0; i < 5; i++) crashAt(w, { wall, vehicle: car, up: .7 });
  assert.equal(w.smokeCalls.length, smoke1, 'continuous vehicle contact does not repeat dust every frame');
  assert.equal(w.ctx.breach.rubble.live, live1, 'continuous vehicle contact does not repeat chips');
  flush(w);
  const d = w.store.damage(S.id);
  assert.equal(d.hits || 0, 0, 'portico wall receives no store damage from a car');
  assert.equal(d.openings?.length || 0, 0, 'no opening in portico wall');
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy Wall');
  assert.equal(w.ctx.breach.spaceRooms.rooms.size, 0, 'no room carved into the portico');
  assert.ok(!wall.off, 'portico collider remains active');
  assert.ok(smoke1 > 0 && live1 > 0, 'protected impact still shows dust/chips');
  assert.ok(w.audioCalls.some(a => a.name === 'rubble'), 'protected impact is not silent');
  advance(w, .7);
  crashAt(w, { wall, vehicle: car, up: .7 });
  assert.ok(w.smokeCalls.length > smoke1, 'a later separate impact gets feedback again');
  return `smoke=${smoke1}, chips=${live1}, wall off=${wall.off}`;
});

await check('A4 driving crash payload + glancing hit: local elevation, footprint, direction and exact stable surface reach the store', async () => {
  const H = house(), w = await makeWorld([H], { height: () => 7.5 });
  const wall = southWall(w, H), S = southSurface(w, H); assert.ok(wall && S, 'facade registered on a raised terrain');
  wall.surfaceId = wall.surfaceId || S.id;
  const v = { id: 'glance-car', vx: 20, vz: 8, y: 0, hw: .92, hl: 2.25, t: { mass: 1800, belt: .95, two: false } };
  let captured = null;
  const fake = { ctx: { bus: { emit(t, e) { if (t === 'crash') captured = e; } } } };
  Driving.prototype.crash.call(fake, v, 8, 2.2, 0, 0, -1, 'wall', wall, null);
  assert.ok(captured, 'Driving.crash emitted a crash event');
  assert.equal(captured.surfaceId, S.id, 'stable surface id carried by driving.crash');
  assert.ok(Math.abs(captured.up - .95 * .55) < .05, `local bumper height sent (${captured.up})`);
  assert.equal(captured.hw, .92); assert.equal(captured.hl, 2.25);
  assert.deepEqual(captured.dir, { x: 20, y: 0, z: 8 });
  w.ctx.bus.emit('crash', captured);
  flush(w);
  const d = w.store.damage(S.id), ev = d.events[d.events.length - 1];
  assert.equal(d.hits, 1, 'glancing crash applied once');
  assert.ok(Math.abs(ev.y - captured.up) < .06, `hit stored in local elevation (${ev.y}) not world+terrain`);
  assert.ok(Math.hypot(ev.dir.x - 20 / Math.hypot(20, 8), ev.dir.z - 8 / Math.hypot(20, 8)) < .02, 'incident direction preserved for wall elongation');
  assert.equal(w.ctx.breach.list.length, 0, 'glancing hit uses store only');
  assert.ok(w.ctx.breach.rubble.live > 0 && w.smokeCalls.length > 0, 'glancing hit has proportional feedback');
  return `y=${ev.y.toFixed(2)}, dir=(${ev.dir.x.toFixed(2)},${ev.dir.z.toFixed(2)}), hw=${captured.hw}`;
});

console.log(`${results.filter(Boolean).length}/${results.length} checks passed`);
if (results.some(r => !r)) process.exit(1);
