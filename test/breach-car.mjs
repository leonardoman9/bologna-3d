// Focused offline checks for vehicle crashes through the unified breach path (layers/breach.js + lib/driving.js):
// palace/house/portico rules, local elevation, proportional feedback below GONE, cumulative damage, passable strong
// breach, glancing/repeated contacts and no double damage or second legacy room.
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
const { buildingId, pointInRings } = await import('../lib/breach-spaces.js');
const { add: addBuildings } = await import('../layers/buildings.js');
const { add: addBreach } = await import('../layers/breach.js');
const { Driving } = await import('../lib/driving.js');
const { add: addColonne } = await import('../layers/colonne.js');

const results = [];
const check = async (name, fn) => {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); }
  catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 5).join(' | ')); }
};
function busStub() { const map = new Map(); return { on(t, fn) { let l = map.get(t); if (!l) map.set(t, l = []); l.push(fn); }, emit(t, d) { const l = map.get(t); if (l) for (const fn of l) fn(d); } }; }
const house = (extra = {}) => ({ k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [5, 0], [5, 8], [0, 8]]], ...extra });

async function makeWorld(buildings, opts = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera); camera.position.set(...(opts.at || [0, 1.7, 20]));
  const geo = new Geo(); floors(geo); geo.height = opts.height || (() => 0); geo.add(buildings, [], []);
  const uniforms = { uNight: { value: 0 }, uHour: { value: 12 } };
  const smokeCalls = [], audioCalls = [];
  const ctx = { scene, camera, geo, uniforms, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } }, far: [], bus: busStub(), actions: [], data: { buildings: [] },
    fx: { smoke: (...a) => smokeCalls.push(a), explode() {} }, audio: { play: (name, vol, pos) => audioCalls.push({ name, vol, pos }) },
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0, floor: 0 }, focus: new THREE.Vector3(...(opts.focus || [0, 0, 0])), physics: null, reflect: null };
  const updateBuildings = await addBuildings(ctx);
  const store = damageStore(ctx);
  const tile = { b: buildings.slice(), s: [], a: [], t: [] }, group = new THREE.Group(), e = { cells: new Map() };
  for (const fn of ctx.detail.pushed) { const it = fn(tile, group, e); let r; while (!(r = it.next()).done) {} }
  scene.add(group); ctx.tileGroup = group;
  if (opts.fine) { const cells = ctx.porticoCells || []; for (let i = 0; i < 120; i++) { updateBuildings(i ? .3 : 1); if ([...cells].some(c => c.state === 2 && c.mesh)) break; } }
  ctx.tick = await addBreach(ctx); ctx.tick ||= () => {};
  if (opts.colonne) { ctx.colonneTick = await addColonne(ctx); ctx.colonneTick ||= () => {}; }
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
function surfaceForWall(store, wall, b) {
  const dx = wall.b[0] - wall.a[0], dz = wall.b[1] - wall.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
  const mx = (wall.a[0] + wall.b[0]) / 2, mz = (wall.a[1] + wall.b[1]) / 2, bid = buildingId(b);
  return [...store.surfaces.values()].find(S => {
    if (!S || S.legacyBreach || S._isSlab || !S.a || !S.b) return false;
    const owners = Array.isArray(S.owners) ? S.owners : [];
    if (!owners.includes(bid) && S.buildingRef !== b) return false;
    const sx = S.b[0] - S.a[0], sz = S.b[1] - S.a[1], SL = Math.hypot(sx, sz) || 1;
    if (Math.abs((sx / SL) * tx + (sz / SL) * tz) < .95) return false;
    const off = Math.abs((mx - S.a[0]) * (-sz / SL) + (mz - S.a[1]) * (sx / SL));
    if (off > .2) return false;
    const u = (mx - S.a[0]) * (sx / SL) + (mz - S.a[1]) * (sz / SL);
    return u >= -.2 && u <= SL + .2;
  });
}
function crashLine(B, wall, mode) {
  const mx = (wall.a[0] + wall.b[0]) / 2, mz = (wall.a[1] + wall.b[1]) / 2, dx = wall.b[0] - wall.a[0], dz = wall.b[1] - wall.a[1], L = Math.hypot(dx, dz) || 1;
  const nx = -dz / L, nz = dx / L, solid = B.gf?.g || [], portico = [...(B.gf?.f || []), ...(B.gf?.q || [])];
  const inAny = (sets, x, z) => sets.some(p => pointInRings(x, z, p));
  if (mode === 'facade') {
    const leftFree = !inAny(solid, mx + nx * .35, mz + nz * .35) && !inAny(portico, mx + nx * .35, mz + nz * .35);
    return leftFree ? [mx, mz, nx, nz] : [mx, mz, -nx, -nz];
  }
  const leftPortico = inAny(portico, mx + nx * .35, mz + nz * .35) && !inAny(solid, mx + nx * .35, mz + nz * .35);
  return leftPortico ? [mx, mz, nx, nz] : [mx, mz, -nx, -nz];
}
function assertPassable(w, S, op, label) {
  const c = openingCentre(S, op), dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1;
  const nx = Number.isFinite(S.nx) ? S.nx : -dz / L, nz = Number.isFinite(S.nz) ? S.nz : dx / L, out = {};
  assert.equal(traceDamage(w.ctx, c.x - nx * 1.2, c.y, c.z - nz * 1.2, c.x + nx * 1.2, c.y, c.z + nz * 1.2, out), false, label + ': hit-test crosses the opening');
  // the walker of layers/controls.js on the ground: radius .4, walls asked at lift + .4, never jumping. Both ways.
  for (const way of [1, -1]) {
    const moved = w.geo.move(c.x - way * nx * 1.4, c.z - way * nz * 1.4, way * nx * 2.8, way * nz * 2.8, .4, .4);
    assert.ok(Math.hypot(moved[0] - (c.x + way * nx * 1.4), moved[1] - (c.z + way * nz * 1.4)) < .45, label + ': player crosses the opening');
  }
}
function roomsInFreePassage(w, B) {
  const free = [...(B.gf?.f || []), ...(B.gf?.q || [])], bad = [];
  for (const r of w.ctx.breach.spaceRooms.rooms.values()) {
    const poly = r.space.polygon;
    for (const area of free) {
      const ring = area[0]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      let hit = false;
      for (let x = x0 + .15; x <= x1 && !hit; x += .45) for (let z = z0 + .15; z <= z1; z += .45) if (pointInRings(x, z, area) && pointInRings(x, z, poly)) { hit = true; break; }
      if (hit) { bad.push(r.space.id); break; }
    }
  }
  return bad;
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

await check('A3 real portico tile: solid facade and recessed gf.i wall breach strongly and repeatedly, exits passable, no room in free passage', async () => {
  const tile = JSON.parse(fs.readFileSync(new URL('../data/t/-1_-1.json', import.meta.url)));
  const B = Object.values(tile).flatMap(t => t.b || []).find(b => b.gf && b.k === 'house' && b.w?.[0] === '102000002');
  assert.ok(B, 'real porticoed house found in data/t');
  const w = await makeWorld([B], { at: [-975, 1.7, -355], focus: [-975, 0, -355], fine: true, colonne: true });
  assert.ok([...(w.ctx.porticoCells || [])].some(c => c.state === 2 && c.mesh), 'fine portico mesh built');
  const len = q => Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]);
  const walls = [...w.geo.walls.near(-975, -355, 40)].filter(q => q.building === B && !q.mine && !q.off);
  const solidWall = walls.filter(q => q.kind === 0).sort((a, b) => len(b) - len(a))[0];
  const innerWall = walls.filter(q => q.kind === 3).sort((a, b) => len(b) - len(a))[0];
  assert.ok(solidWall && innerWall, 'solid facade collider and recessed kind 3 wall collider exist');
  const S1 = surfaceForWall(w.store, solidWall, B), S2 = surfaceForWall(w.store, innerWall, B);
  assert.ok(S1 && S2, 'both real walls are registered store surfaces');
  assert.equal(w.ctx.breach.covers(solidWall, false, false), true, 'solid facade of a porticoed building is covered');
  assert.equal(w.ctx.breach.covers(innerWall, false, false), true, 'recessed kind 3 wall is covered');
  const hitWall = (wall, nx, nz, x, z, id) => {
    const car = { id, vx: -nx * 22, vz: -nz * 22, hw: .9, hl: 2.2, t: { mass: 1800 } };
    crashAt(w, { x, z, nx, nz, speed: 22, mass: 1800, wall, vehicle: car, up: .7, hw: .9, hl: 2.2 });
    crashAt(w, { x, z, nx, nz, speed: 22, mass: 1800, wall, vehicle: car, up: .7, hw: .9, hl: 2.2 });
  };
  // 1) solid facade: strong same-frame contact opens one passable breach and one room behind it
  const [x1, z1, nx1, nz1] = crashLine(B, solidWall, 'facade');
  hitWall(solidWall, nx1, nz1, x1, z1, 'portico-facade-1'); flush(w);
  const d1 = w.store.damage(S1.id), op1 = d1.openings.find(o => o.through !== false && !o.door);
  assert.equal(d1.hits, 1, 'same-frame repeated facade contact is one hit'); assert.equal(d1.total, 39600);
  assert.ok(op1, 'solid facade opens a through breach'); assertPassable(w, S1, op1, 'solid facade');
  const rooms1 = w.ctx.breach.spaceRooms.rooms.size; assert.ok(rooms1 >= 1, 'room carved behind the solid facade');
  advance(w, .8); hitWall(solidWall, nx1, nz1, x1, z1, 'portico-facade-2'); flush(w);
  const d1b = w.store.damage(S1.id);
  assert.equal(d1b.hits, 2, 'later repeated strong hit accumulates'); assert.equal(d1b.openings.length, d1.openings.length, 'no duplicate facade opening');
  assert.equal(w.ctx.breach.spaceRooms.rooms.size, rooms1, 'no duplicate room on repeated facade hit');
  assertPassable(w, S1, d1b.openings.find(o => o.through !== false && !o.door), 'solid facade repeated');
  // 2) recessed gf.i wall: same from the portico side, opening one more room and remaining passable
  const [x2, z2, nx2, nz2] = crashLine(B, innerWall, 'inner');
  hitWall(innerWall, nx2, nz2, x2, z2, 'portico-inner-1'); flush(w);
  const d2 = w.store.damage(S2.id), op2 = d2.openings.find(o => o.through !== false && !o.door);
  assert.equal(d2.hits, 1, 'same-frame repeated inner wall contact is one hit'); assert.equal(d2.total, 39600);
  assert.ok(op2, 'recessed kind 3 wall opens a through breach'); assertPassable(w, S2, op2, 'recessed wall');
  const rooms2 = w.ctx.breach.spaceRooms.rooms.size; assert.ok(rooms2 > rooms1, 'inner wall opens a room on the solid side');
  const rooms = w.ctx.breach.spaceRooms.rooms, prior = new Map(rooms);
  const rightEdge = op => Math.max(...(Array.isArray(op.polygon[0][0]) ? op.polygon[0] : op.polygon).map(q => q[0]));
  const firstEnd = rightEdge(op2), firstCount = d2.openings.length;
  advance(w, .8); hitWall(innerWall, nx2, nz2, x2, z2, 'portico-inner-2'); flush(w);
  const d2b = w.store.damage(S2.id);
  assert.equal(d2b.hits, 2, 'later repeated inner wall hit accumulates'); assert.equal(d2b.openings.length, firstCount, 'no duplicate inner wall opening');
  // This real facade crosses a partition. The second impact reaches the adjoining room.
  for (const [id, room] of prior) assert.equal(rooms.get(id), room, 'existing room preserved: ' + id);
  const end = rightEdge(d2b.openings.find(o => o.through !== false && !o.door));
  assert.ok(end > firstEnd + .05, 'breach widens at the partition');
  const tx = (S2.b[0] - S2.a[0]) / len(S2), tz = (S2.b[1] - S2.a[1]) / len(S2);
  const behind = (u, r) => pointInRings(S2.a[0] + tx*u - tz*.1, S2.a[1] + tz*u + tx*.1, r.space.polygon);
  const added = [...rooms.values()].filter(r => !prior.has(r.space.id));
  assert.equal(added.length, 1, 'only the newly exposed room is built');
  assert.equal(added[0].space.floor, 0);
  assert.ok(behind(end - .025, added[0]) && !behind(firstEnd - .025, added[0]), 'new room lies behind the widened strip');
  assert.ok([...prior.values()].some(r => behind(firstEnd - .025, r)), 'original room still borders the opening');
  assertPassable(w, S2, d2b.openings.find(o => o.through !== false && !o.door), 'recessed wall repeated');
  const keys = [...w.ctx.breach.spaceRooms.rooms.keys()]; assert.equal(keys.length, new Set(keys).size, 'room ids stay unique');
  assert.equal(roomsInFreePassage(w, B).length, 0, 'no room is carved in the free portico floor or passage');
  // 3) column: one strong contact is handled once by breakables, never double-hit as a wall or room
  const post = [...w.geo.posts.near(-975, -355, 40)].find(p => p.col);
  assert.ok(post, 'portico column post exists');
  const hitsBefore = [...w.store.surfaces.values()].reduce((n, S) => n + (w.store.damage(S.id)?.hits || 0), 0), roomsBeforeCol = w.ctx.breach.spaceRooms.rooms.size;
  const carCol = { t: { mass: 1800 }, vx: 2, vz: 0, mode: 2, r: 0, hl: 2.2, hw: .9, x: post.x - 1, z: post.z };
  const c1 = w.ctx.breakables.hit(post, carCol, 8, 1, 0, post.x + post.r, post.z);
  const c2 = w.ctx.breakables.hit(post, carCol, 8, 1, 0, post.x + post.r, post.z);
  assert.equal(c1, true, 'strong hit breaks the column'); assert.equal(c2, false, 'second identical column hit is ignored');
  assert.equal(w.ctx.colonne.stats.hits, 1, 'column hit counted once'); assert.equal(w.ctx.colonne.stats.broken, 1, 'column broken once');
  const hitsAfter = [...w.store.surfaces.values()].reduce((n, S) => n + (w.store.damage(S.id)?.hits || 0), 0);
  assert.equal(hitsAfter, hitsBefore, 'column hit does not also damage a wall surface');
  assert.equal(w.ctx.breach.spaceRooms.rooms.size, roomsBeforeCol, 'column hit adds no room');
  assert.equal(roomsInFreePassage(w, B).length, 0, 'still no room in the free portico passage');
  return `facade=${S1.id.split(':').slice(-2).join(':')} inner=${S2.id.split(':').slice(-2).join(':')} rooms=${rooms.size} colHits=${w.ctx.colonne.stats.hits}`;
});

await check('A5 covers: gf/por/lm and kind 3 real walls stay breachable; shared load-bearing walls and protected buildings keep limits', async () => {
  const w = await makeWorld([house()]);
  const c = w.ctx.breach.covers, base = { k: 'house', h: 9, st: 0, p: [[[0, 0], [1, 0], [1, 1], [0, 1]]] };
  assert.equal(c({ building: { ...base, gf: {} }, kind: 3 }, false, false), true, 'gf ground-floor building real wall');
  assert.equal(c({ building: { ...base, por: 1 }, kind: 1 }, false, false), true, 'por building wall');
  assert.equal(c({ building: { ...base, lm: 1 }, kind: 0 }, false, false), true, 'lm-flagged building real wall');
  assert.equal(c({ building: { ...base, pal: 1, mer: 1, gf: {} }, kind: 1 }, false, false), true, 'palace portico wall');
  assert.equal(c({ building: { ...base }, kind: 3 }, false, false), true, 'generic kind 3 inner wall');
  assert.equal(c({ building: { ...base }, kind: 2 }, false, false), false, 'shared load-bearing wall needs blast or through');
  assert.equal(c({ building: { ...base }, kind: 2 }, false, true), true, 'shared wall opened by a through tunnel');
  assert.equal(c({ building: { ...base }, kind: 2 }, true, false), true, 'shared wall opened by a blast');
  assert.equal(c({ building: { ...base, k: 'church', st: 4 }, kind: 0 }, false, false), false, 'church keeps its own system');
  assert.equal(c({ building: { ...base, sl: 1 }, kind: 0 }, false, false), false, 'San Luca stays protected');
  assert.equal(c({ building: { ...base, mer: 1 }, kind: 0 }, false, false), false, 'battlemented non-palace stays protected');
  assert.equal(c({ building: { ...base, gf: { look: 'scuderia' } }, kind: 0 }, false, false), false, 'Scuderie hand-made front stays protected');
  return 'real walls yes, shared/church/protected no';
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
