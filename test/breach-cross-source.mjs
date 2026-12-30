// Blocking regression: car crashes and bazooka rockets must share one damage store, one geometry rebuild,
// one plan/room model and one restore path. Covers the user's sequence (car through A -> inside ->
// rocket through the shared wall into B -> rocket out of B), the reverse/order variants, internal
// doors, ceiling, streaming/mend and shared walls kind 0/2 at real offsets 0/25/55 cm.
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
const { createGeometry } = await import('../lib/breach-geometry.js');
const { createSpaces, buildingId, pointInRings } = await import('../lib/breach-spaces.js');
const { traceDamage } = await import('../lib/breach-hit.js');
const { createBazooka } = await import('../lib/weapon-bazooka.js');
const { add: addBuildings } = await import('../layers/buildings.js');
const { add: addBreach } = await import('../layers/breach.js');
const { add: addMend } = await import('../layers/mend.js');

const results = [];
const check = async (name, fn) => {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); }
  catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); }
};
function busStub() { const map = new Map(); return { on(t, fn) { let l = map.get(t); if (!l) map.set(t, l = []); l.push(fn); }, emit(t, d) { const l = map.get(t); if (l) for (const fn of l) fn(d); } }; }
function weaponSide(ctx) {
  ctx.audio ||= { play() {} }; ctx.craters ||= { make: () => null }; ctx.graffiti ||= { scrape() {}, strip() {} };
  ctx.towers ||= { probe: () => undefined, hit() {} }; ctx.traffic ||= { driving: { v: null }, wake: v => v };
  ctx.movers ||= { near: (x, z, r, out = []) => { out.length = 0; return out; } };
  ctx.people ||= { list: [], panic() {}, wake() {}, wakeLight() {} }; ctx.fx ||= { smoke() {}, explode() {} };
  ctx.fire ||= { blast() {}, scar() {} }; ctx.bus ||= busStub();
  return createBazooka(ctx);
}
async function makeWorld(buildings) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera); camera.position.set(0, 1.7, 20);
  const geo = new Geo(); floors(geo); geo.height = () => 0; geo.add(buildings, [], []);
  const uniforms = { uNight: { value: 0 }, uHour: { value: 12 } };
  const ctx = { scene, camera, geo, uniforms, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } }, far: [], bus: busStub(), actions: [], data: { buildings: [] },
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0, floor: 0 }, focus: new THREE.Vector3(0, 0, 0), physics: null, reflect: null };
  await addBuildings(ctx);
  const store = damageStore(ctx), geometry = ctx.breachGeometry, spaces = ctx.spaces;
  const tile = { b: buildings.slice(), s: [], a: [], t: [] }, group = new THREE.Group(), e = { cells: new Map() };
  for (const fn of ctx.detail.pushed) { const it = fn(tile, group, e); let r; while (!(r = it.next()).done) {} }
  scene.add(group); ctx.tileGroup = group;
  ctx.tick = await addBreach(ctx); ctx.tick ||= () => {};
  const weapon = weaponSide(ctx); await addMend(ctx);
  return { ctx, store, geometry, spaces, scene, camera, geo, weapon, tick: ctx.tick, group, buildings };
}
function flush(w, max = 5000) { let n = 0; while ((w.store.pending() > 0 || n < 4) && n++ < max) { w.tick(.016); w.store.update(); if (w.store.pending() === 0 && n >= 4) break; } }
function snapMesh(mesh) {
  const g = mesh.geometry, o = {};
  for (const k in g.attributes) o[k] = Buffer.from(g.attributes[k].array.buffer, g.attributes[k].array.byteOffset, g.attributes[k].array.byteLength).toString('hex');
  if (g.index) o.idx = Buffer.from(g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength).toString('hex');
  return o;
}
const sameSnap = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function rocketAt(w, from, to) {
  const hit = w.weapon.probe(to[0], to[1], to[2], from[0], from[2], from[1]);
  assert.ok(hit, 'probe found nothing from ' + from + ' to ' + to);
  const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  w.weapon._burst({ hit, p: new THREE.Vector3(hit.x ?? to[0], hit.y ?? to[1], hit.z ?? to[2]), y: hit.y ?? to[1] }, { dir });
  return hit;
}
function crashAt(w, x, z, nx, nz, wall, vehicle, mass = 1800, speed = 22) {
  w.ctx.bus.emit('crash', { x, z, nx, nz, speed, kind: 'wall', wall, post: null, vehicle, mass });
}
function polyArea(poly) { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; return Math.abs(a) / 2; }
function openingArea(S, d) { let a = 0; for (const o of d.openings || []) if (o.through !== false && !o.door) a += polyArea(o.polygon); return a; }
function findSurface(w, pred) { return [...w.store.surfaces.values()].find(s => pred(s)); }
function rayHits(target, from, to) {
  const rc = new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize(), 0, Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]));
  const hits = rc.intersectObjects(Array.isArray(target) ? target : [target], true);
  return hits.filter(h => h.object?.isMesh && h.object.visible && h.distance > .02);
}
const A = { k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [5, 0], [5, 8], [0, 8]]] };
const B = { k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[5, 0], [10, 0], [10, 8], [5, 8]]] };

function setup() {
  return makeWorld([A, B]);
}
function southA(w) { return findSurface(w, s => s.a && s.b && Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.abs(s.a[0]) < .02 && Math.abs(s.b[0] - 5) < .02); }
function sharedAB(w) { return findSurface(w, s => s.a && s.b && Math.abs(s.a[0] - 5) < .02 && Math.abs(s.b[0] - 5) < .02 && s.owners?.length >= 2); }
function southWalls(w, b, x) { return [...w.geo.walls.near(x, 0, 1)].filter(q => q.building === b && !q.mine && Math.abs(q.a[1]) < .01 && Math.abs(q.b[1]) < .01); }
function roomsOf(w, b) {
  const bid = buildingId(b);
  return [...w.ctx.breach.spaceRooms.rooms.values()].filter(r => buildingId(r.space) === bid || r.building === bid);
}
function pointInRoom(r, x, z) { return r.space.polygon && pointInRings(x, z, r.space.polygon); }
function doCar(w, x = 2.2) {
  const walls = southWalls(w, A, x);
  assert.ok(walls.length >= 1, 'south wall collider exists');
  crashAt(w, x, 0, 0, -1, walls[0], { id: 'car-' + x, t: { mass: 1800 } });
  flush(w);
}
function doRocketSouth(w, x = 2.2, y = 1.1) { rocketAt(w, [x, y, -1.5], [x, y, 1.0]); flush(w); }
function doRocketShared(w) {
  const from = [4.0, 1.6, 3], to = [5.8, 1.6, 3];
  const hit = rocketAt(w, from, to); flush(w);
  return hit;
}
function doRocketEastOut(w) {
  const from = [8.2, 1.6, 3.4], to = [10.6, 1.6, 3.4];
  return rocketAt(w, from, to);
}

async function throughAB(order) {
  const w = await setup();
  const sA = southA(w), sAB = sharedAB(w);
  assert.ok(sA && sAB, 'registered south facade of A and shared A/B surface');
  assert.equal(sAB.faces.length, 2, 'shared party wall carries both sides of the mesh');
  if (order === 'car') doCar(w); else doRocketSouth(w);
  assert.equal(w.ctx.breach.list.length, 0, 'first source uses the unified store (no legacy Wall)');
  assert.ok(w.store.damage(sA.id).hits >= 1, 'A facade damaged');
  assert.ok(w.store.damage(sA.id).openings.some(o => o.through !== false), 'A facade opening exists');
  assert.ok(roomsOf(w, A).length >= 1, 'inside room of A generated');
  const out = {};
  assert.equal(traceDamage(w.ctx, 2.2, 1.1, -1.2, 2.2, 1.1, 1.4, out), false, 'A facade opening passable');
  // rocket from inside A through the shared party wall into B
  doRocketShared(w);
  const dAB = w.store.damage(sAB.id);
  assert.ok(dAB.hits >= 1, 'shared wall damaged by rocket inside A');
  assert.ok(dAB.openings.some(o => o.through !== false && !o.door), 'shared wall has a through opening');
  assert.equal(w.ctx.breach.list.length, 0, 'still no legacy Wall after rocket');
  assert.equal([...w.store.surfaces.values()].filter(s => s.legacyBreach).length, 0, 'no legacy surface coexists');
  // both rendered sides of the shared wall were cut
  assert.equal(rayHits(w.group, [4.2, 1.6, 3], [5.8, 1.6, 3]).length, 0, 'shared wall mesh does not block the opening from A side');
  assert.equal(rayHits(w.group, [5.8, 1.6, 3], [4.2, 1.6, 3]).length, 0, 'shared wall mesh does not block the opening from B side');
  assert.equal(traceDamage(w.ctx, 4.2, 1.6, 3, 5.9, 1.6, 3, out), false, 'trace passes A -> B through the shared wall');
  const moved = w.geo.move(4.2, 3, 1.9, 0, .32, 1.2);
  assert.ok(moved[0] > 5.65, `player crosses from A into B (reached x=${moved[0].toFixed(2)})`);
  assert.equal(w.geo.inBuilding(moved[0] + .2, 3), null, 'B interior is walkable');
  const bRooms = roomsOf(w, B);
  assert.ok(bRooms.length >= 1, 'interior of B generated when the shared wall was pierced');
  // cap partitions / furniture are not blocking the path: walk through B toward its east facade
  const eastHit = doRocketEastOut(w); flush(w);
  const outE = {};
  assert.equal(traceDamage(w.ctx, 8.2, 1.6, 3.4, 10.8, 1.6, 3.4, outE), false, 'east facade of B opened: back to the street');
  const outMove = w.geo.move(8.4, 3.4, 2.6, 0, .32, 1.2);
  assert.ok(outMove[0] > 10.2, `player exits B onto the street (reached x=${outMove[0].toFixed(2)})`);
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy breach after the whole route');
  // no duplicate surfaces or rooms on the party wall line
  const onParty = [...w.store.surfaces.values()].filter(s => s.a && s.b && Math.abs(s.a[0] - 5) < .05 && Math.abs(s.b[0] - 5) < .05 && Math.abs(s.b[1] - s.a[1]) > 5);
  assert.equal(onParty.length, 1, 'exactly one registered surface on the shared line');
  const roomIds = [...w.ctx.breach.spaceRooms.rooms.keys()];
  assert.equal(roomIds.length, new Set(roomIds).size, 'no duplicate room ids');
  return `${order}: A room + B rooms=${bRooms.length}, exit x=${outMove[0].toFixed(2)}, hits=${dAB.hits}`;
}

await check('CS1 car into A -> inside -> rocket through shared wall -> B -> out to the street', () => throughAB('car'));
await check('CS2 rocket into A -> inside -> rocket through shared wall -> B -> out to the street', () => throughAB('rocket'));

await check('CS3 car then rocket on the same opening widens coherently', async () => {
  const w = await setup(); const S = southA(w);
  doCar(w, 2.2);
  const d0 = w.store.damage(S), a0 = openingArea(S, d0), hits0 = d0.hits, rooms0 = w.ctx.breach.spaceRooms.rooms.size;
  // aim at the solid edge just beside the car opening so the rocket hits the same wall and widens the hole
  const op = d0.openings.find(o => o.through !== false && !o.door);
  let minU = Infinity, maxU = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const q of op.polygon) { minU = Math.min(minU, q[0]); maxU = Math.max(maxU, q[0]); minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]); }
  const txS = (S.b[0] - S.a[0]) / Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tzS = (S.b[1] - S.a[1]) / Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]);
  const L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]);
  const edgeU = Math.min(L - .3, Math.max(.3, maxU + .14)), edgeY = (minY + maxY) / 2;
  const ox = S.a[0] + txS * edgeU, oz = S.a[1] + tzS * edgeU;
  rocketAt(w, [ox, edgeY, oz - 1.6], [ox, edgeY, oz + 1.0]); flush(w);
  const d1 = w.store.damage(S), a1 = openingArea(S, d1), rooms1 = w.ctx.breach.spaceRooms.rooms.size;
  assert.equal(d1.hits, hits0 + 1, 'second source is a second hit on the same surface');
  assert.ok(a1 >= a0 - 1e-4, `opening does not shrink (${a0.toFixed(2)} -> ${a1.toFixed(2)})`);
  const roomIds1 = [...w.ctx.breach.spaceRooms.rooms.keys()];
  assert.equal(roomIds1.length, new Set(roomIds1).size, 'room ids are unique');
  assert.ok(roomIds1.length >= rooms0, 'existing rooms preserved');
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy wall');
  assert.equal([...w.store.surfaces.values()].filter(s => s.a && s.b && Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) < 5.2 && s.owners?.includes(buildingId(A))).length, 1, 'one surface on the facade line of A');
  return `area ${a0.toFixed(2)} -> ${a1.toFixed(2)} m², rooms ${rooms0}`;
});

await check('CS4 rocket then car on the same opening widens coherently', async () => {
  const w = await setup(); const S = southA(w);
  doRocketSouth(w, 2.2, 1.2);
  const d0 = w.store.damage(S), a0 = openingArea(S, d0), hits0 = d0.hits;
  doCar(w, 2.2);
  const d1 = w.store.damage(S), a1 = openingArea(S, d1);
  assert.equal(d1.hits, hits0 + 1, 'second source hits the same surface');
  assert.ok(a1 >= a0 - 1e-4, `opening does not shrink (${a0.toFixed(2)} -> ${a1.toFixed(2)})`);
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy wall');
  return `area ${a0.toFixed(2)} -> ${a1.toFixed(2)} m²`;
});

await check('CS5 car into A then internal plan door opens to the next room (E/touch API)', async () => {
  const w = await setup();
  doCar(w, 2.2);
  const doors = w.spaces.doors().filter(d => d && d.building === buildingId(A) && d.floor === 0 && !d.destroyed);
  assert.ok(doors.length > 0, 'A ground floor has plan doors');
  const roomBehind = roomsOf(w, A).find(r => r.space.floor === 0 && pointInRoom(r, 2.2, 1.2));
  assert.ok(roomBehind, 'room behind the car breach exists');
  // a door belonging to the opened room (or another ground door of the plan) is reachable
  const door = doors.find(d => roomBehind.space.doors?.some(x => (x.id || x) === d.id)) || doors[0];
  const before = w.spaces.isDoorOpen(door.id);
  assert.equal(before, false, 'door starts closed');
  const P = w.ctx.player; P.x = door.cx; P.z = door.cz; P.floor = 0; P.lift = 0; w.ctx.mode = 'walk'; w.ctx.driver = null;
  const acts = w.ctx.actions.map(fn => { try { return fn(); } catch { return null; } }).filter(Boolean);
  const act = acts.find(a => a.key === 'e' && /porta/i.test(a.label));
  assert.ok(act, 'runtime E/touch action offered at the door');
  act.run();
  assert.equal(w.spaces.isDoorOpen(door.id), true, 'door state open');
  // hidden visible mesh exists for built plan rooms (frame, leaf, handle)
  const meshes = w.ctx.breach.spaceRooms.doorMeshes;
  assert.ok(meshes.size > 0, 'visible door mesh (frame/leaf/handle) generated');
  const rec = [...meshes.values()][0];
  assert.ok(rec.frame && rec.leaf && rec.handle && rec.pivot, 'door has frame, leaf, handle and pivot');
  return `door ${door.id.slice(-10)} opened, meshes=${meshes.size}`;
});

await check('CS6 car into A then rocket to the ceiling opens the storey above', async () => {
  const w = await setup();
  doCar(w, 2.2);
  const room = roomsOf(w, A).find(r => r.space.floor === 0 && pointInRoom(r, 2.2, 1.2));
  assert.ok(room, 'ground room exists'); const ring = room.space.polygon[0];
  let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
  if (!pointInRoom(room, cx, cz)) { cx = 2.2; cz = 2.5; }
  const y0 = room.floorY + 1.1, y1 = room.ceilY + .3;
  const beforeSlabs = [...w.store.slabs.keys()].filter(id => (w.store.damage(id).openings || []).length > 0).length;
  rocketAt(w, [cx, y0, cz], [cx, y1, cz]); flush(w);
  const openedSlabs = [...w.store.slabs.keys()].filter(id => (w.store.damage(id).openings || []).some(o => o.through !== false));
  assert.ok(openedSlabs.length > beforeSlabs, 'ceiling slab got a through hole');
  const rooms = roomsOf(w, A);
  const upper = rooms.find(r => r.space.floor === 1 && pointInRoom(r, cx, cz));
  assert.ok(upper, 'room on the upper floor generated');
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy vertical breach');
  return `slabs opened=${openedSlabs.length}, upper room floor=${upper.space.floor}`;
});

await check('CS7 car into A then streaming/mend and return: state coherent, no duplicates', async () => {
  const w = await setup(); const S = southA(w), sAB = sharedAB(w);
  const orig = snapMesh(S.faces[0].mesh);
  doCar(w, 2.2); doRocketShared(w);
  w.camera.position.set(1000, 2, 1000); w.camera.lookAt(2000, 2, 2000); w.ctx.focus.set(0, 0, -900);
  w.ctx.mendFar(); flush(w);
  assert.equal(w.store.damage(S.id).hits, 0, 'A facade damage cleared');
  assert.equal(w.store.damage(S.id).openings.length, 0, 'A facade openings cleared');
  assert.equal(w.store.damage(sAB.id).hits, 0, 'shared wall damage cleared');
  assert.equal(w.store.damage(sAB.id).openings.length, 0, 'shared wall openings cleared');
  assert.equal(w.store.journalSize ? w.store.journalSize() : 0, 0, 'geometry journal empty');
  assert.equal(w.ctx.breach.spaceRooms.rooms.size, 0, 'rooms removed after restore');
  assert.ok(sameSnap(orig, snapMesh(S.faces[0].mesh)), 'A facade mesh byte-identical after restore');
  // coming back: the same route works again without duplicate surfaces/rooms
  doCar(w, 2.2); doRocketShared(w);
  assert.equal(w.ctx.breach.list.length, 0, 'still unified after return');
  assert.equal([...w.store.surfaces.values()].filter(s => s.a && s.b && Math.abs(s.a[0] - 5) < .05 && Math.abs(s.b[0] - 5) < .05 && Math.abs(s.b[1] - s.a[1]) > 5).length, 1, 'one shared surface after return');
  assert.ok(roomsOf(w, A).length >= 1 && roomsOf(w, B).length >= 1, 'rooms rebuilt coherently on return');
  return `restored mesh identical, rooms back: A=${roomsOf(w, A).length} B=${roomsOf(w, B).length}`;
});

await check('CS8 car and rocket then mend restores everything completely', async () => {
  const w = await setup(); const S = southA(w), sAB = sharedAB(w);
  const orig = snapMesh(S.faces[0].mesh);
  doCar(w, 2.2); doRocketSouth(w, 3.1, 1.3); doRocketShared(w);
  const damaged = [...w.store.surfaces.values()].filter(s => (w.store.damage(s.id).hits || 0) > 0);
  assert.ok(damaged.length >= 2, 'several surfaces damaged');
  w.camera.position.set(1000, 2, 1000); w.camera.lookAt(2000, 2, 2000); w.ctx.focus.set(0, 0, -900);
  w.ctx.mendFar(); flush(w);
  for (const d of damaged) {
    const dmg = w.store.damage(d.id);
    assert.equal(dmg.hits, 0, 'damage cleared on ' + d.id);
    assert.equal(dmg.openings.length, 0, 'openings cleared on ' + d.id);
  }
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy wall');
  assert.equal(w.ctx.breach.spaceRooms.rooms.size, 0, 'no room left after restore');
  assert.ok(sameSnap(orig, snapMesh(S.faces[0].mesh)), 'facade restored byte-identical');
  assert.equal(w.spaces.doors().filter(d => d.destroyed).length, 0, 'no destroyed door left after mend');
  return `restored ${damaged.length} surfaces, mesh identical`;
});

// ---- shared wall envelope: real footprint pair (kind 0/2) at offsets 0 / 25 / 55 cm -------------
function findPairKind(wantedKey = '0/2') {
  const dir = new URL('../data/t/', import.meta.url), found = {};
  for (const f of fs.readdirSync(dir).sort()) {
    if (Object.keys(found).length) break;
    if (!/^-?\d+_-?\d+\.json$/.test(f)) continue;
    let tile; try { tile = JSON.parse(fs.readFileSync(new URL(f, dir))); } catch { continue; }
    const bs = [];
    const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && v.p && v.w) { if ((v.k === 'house' || v.k === 'plain') && (v.h ?? 0) >= 2.6) bs.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(tile);
    for (let i = 0; i < bs.length && !Object.keys(found).length; i++) for (let k = i + 1; k < bs.length && !Object.keys(found).length; k++) {
      const A2 = bs[i], B2 = bs[k];
      for (let ra = 0; ra < A2.p.length; ra++) for (let ea = 0; ea < A2.p[ra].length; ea++) {
        const a = A2.p[ra][ea], a2 = A2.p[ra][(ea + 1) % A2.p[ra].length], adx = a2[0] - a[0], adz = a2[1] - a[1], al = Math.hypot(adx, adz); if (al < 2) continue;
        const ux = adx / al, uz = adz / al;
        for (let rb = 0; rb < B2.p.length; rb++) for (let eb = 0; eb < B2.p[rb].length; eb++) {
          const b = B2.p[rb][eb], b2 = B2.p[rb][(eb + 1) % B2.p[rb].length], bdx = b2[0] - b[0], bdz = b2[1] - b[1], bl = Math.hypot(bdx, bdz); if (bl < 1.5) continue;
          if (Math.abs((bdx / bl) * ux + (bdz / bl) * uz) < .98) continue;
          const w1 = (b[0] - a[0]) * -uz + (b[1] - a[1]) * ux, w2 = (b2[0] - a[0]) * -uz + (b2[1] - a[1]) * ux;
          if (Math.abs(w1) > .56 || Math.abs(w2) > .56 || Math.abs(w1 - w2) > .15) continue;
          const p0 = (b[0] - a[0]) * ux + (b[1] - a[1]) * uz, p1 = (b2[0] - a[0]) * ux + (b2[1] - a[1]) * uz;
          const s = Math.max(0, Math.min(p0, p1)), e = Math.min(al, Math.max(p0, p1)); if (e - s < 1.4) continue;
          const ka = String(A2.w[ra][ea]), kb = String(B2.w[rb][eb]), key = [ka, kb].sort().join('/');
          if (key !== wantedKey) continue;
          found.pair = { A: A2, B: B2, edgeA: [a, a2], edgeB: [b, b2], overlap: [s, e], ux, uz, key };
        }
      }
    }
  }
  return found.pair;
}
function sharedPairWorld(pair, offset) {
  const { A: A2, B: B2, edgeA, ux, uz } = pair;
  let nx = -uz, nz = ux;
  const ca = A2.p[0].reduce((s, p) => [s[0] + p[0] / A2.p[0].length, s[1] + p[1] / A2.p[0].length], [0, 0]);
  if ((A2.p[0][0][0] - ca[0]) * nx + (A2.p[0][0][1] - ca[1]) * nz < 0) { nx = -nx; nz = -nz; }
  const [a, b] = edgeA, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  const tx = dx / L, tz = dz / L; // == ux, uz
  const midU = (pair.overlap[0] + pair.overlap[1]) / 2;
  const at = (u, w) => [a[0] + tx * u + nx * w, a[1] + tz * u + nz * w];
  // A plane at w=0, B plane parallel at w=offset (opposite normal), real overlap length preserved
  const SA = { owners: [buildingId(A2)], building: A2, buildingRef: A2, kind: 0, a: at(pair.overlap[0], 0), b: at(pair.overlap[1], 0), nx, nz, thickness: .42, y0: 0, y1: Math.min(A2.h ?? 8, 8), faces: [], attachments: [] };
  const SB = { owners: [buildingId(B2)], building: B2, buildingRef: B2, kind: 2, a: at(pair.overlap[0], offset), b: at(pair.overlap[1], offset), nx: -nx, nz: -nz, thickness: offset > .04 ? offset : .42, y0: 0, y1: Math.min(B2.h ?? 8, 8), faces: [], attachments: [] };
  return { SA, SB, nx, nz, tx, tz, at, midU, a, L };
}
await check('CS9 shared wall kind 0/2 at offsets 0 / 25 / 55 cm: car and rocket openings project A<->B', async () => {
  const pair = findPairKind('0/2');
  assert.ok(pair, 'real kind 0/2 adjacent pair found in data/t');
  let tested = 0;
  for (const offset of [0, .25, .55]) {
    const pw = sharedPairWorld(pair, offset);
    const ctx = { geo: new Geo() }; floors(ctx.geo);
    const store = damageStore(ctx), geometry = createGeometry(ctx, store); store.geometry = geometry; ctx.breachGeometry = geometry;
    const spaces = createSpaces(ctx, store); ctx.spaces = spaces;
    const regA = store.register(pw.SA), regB = store.register(pw.SB);
    assert.ok(regA && regB, `offset ${offset}: surfaces registered`);
    const sameLine = regA.id === regB.id; // offset 0: one shared record with both owners and both faces
    if (offset === 0) assert.equal(sameLine, true, 'offset 0 merges into one shared surface with both owners');
    else assert.equal(sameLine, false, `offset ${offset}: parallel copies keep two distinct surfaces`);
    const local = (s, pt) => {
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
      const u = (pt[0] - s.a[0]) * tx + (pt[1] - s.a[1]) * tz;
      return { t: Math.max(0, Math.min(1, u / L)), u };
    };
    const pA0 = pw.at(pw.midU, 0), pB0 = pw.at(pw.midU, offset);
    const lA = local(regA, pA0), lB = local(regB, pB0);
    const yMid = 1.2;
    // car-style commit (source crash, no blast) on A side
    const r1 = store.commit({ id: 'cs9-car-' + offset, source: 'crash', power: 39600, radius: 1.0, blast: false, time: 0, surfaceId: regA.id,
      hit: { id: regA.id, kind: 'wall', t: lA.t, x: pA0[0], y: yMid, z: pA0[1], nx: pw.nx, ny: 0, nz: pw.nz, owner: regA.id },
      dir: { x: -pw.nx, y: 0, z: -pw.nz } });
    assert.equal(r1.applied, true, `offset ${offset}: car commit applied on A (${JSON.stringify(r1.error || r1).slice(0,160)})`);
    store.flush();
    const dA = store.damage(regA.id), opA = (dA.openings || []).find(o => o.through !== false && !o.door);
    assert.ok(opA, `offset ${offset}: opening on A side`);
    assert.ok(opA.frontPolygon && opA.backPolygon, `offset ${offset}: front/back contours present`);
    if (!sameLine) {
      const opsB = spaces.openingsFor(regB.id).filter(o => o.through !== false && !o.door);
      assert.ok(opsB.length >= 1, `offset ${offset}: opening projected on B side`);
    }
    // both surfaces keep solid collision everywhere except the hole: no solid box covers the opening centre
    const covers = (boxes, u, y) => (boxes || []).some(b => u >= b.u0 - 1e-6 && u <= b.u1 + 1e-6 && y >= b.y0 - 1e-6 && y <= b.y1 + 1e-6);
    const boxesA = spaces.solidsFor(regA.id), boxesB = spaces.solidsFor(regB.id);
    assert.ok(boxesA && boxesA.length > 0, `offset ${offset}: A side has derived collision boxes`);
    assert.equal(covers(boxesA, lA.u, yMid), false, `offset ${offset}: A side collision open at the hole`);
    assert.equal(covers(boxesA, lA.u, yMid + 1.5), true, `offset ${offset}: A side lintel stays solid`);
    if (!sameLine) {
      assert.ok(boxesB && boxesB.length > 0, `offset ${offset}: B side has derived collision boxes`);
      assert.equal(covers(boxesB, lB.u, yMid), false, `offset ${offset}: B side collision open at the projected hole`);
      assert.equal(covers(boxesB, lB.u, yMid + 1.5), true, `offset ${offset}: B side lintel stays solid`);
    }
    // rocket-style commit on B surface: same physical opening / same shared hole, no duplicate surface
    const targetB = sameLine ? regA : regB;
    const r2 = store.commit({ id: 'cs9-rocket-' + offset, source: 'bazooka', power: 156000, radius: 2.4, blast: true, time: 1, surfaceId: targetB.id,
      hit: { id: targetB.id, kind: 'wall', t: sameLine ? lA.t : lB.t, x: sameLine ? pA0[0] : pB0[0], y: yMid, z: sameLine ? pA0[1] : pB0[1], nx: sameLine ? pw.nx : -pw.nx, ny: 0, nz: sameLine ? pw.nz : -pw.nz, owner: targetB.id },
      dir: { x: sameLine ? -pw.nx : pw.nx, y: 0, z: sameLine ? -pw.nz : pw.nz } });
    assert.equal(r2.applied, true, `offset ${offset}: rocket commit applied on B side`);
    store.flush();
    assert.ok((store.damage(targetB.id).hits || 0) >= 1, `offset ${offset}: B side damaged by rocket`);
    const ext = [...store.surfaces.values()].filter(s => !s._isSlab && s.kind !== 'interior' && s.id !== regA.id && s.id !== targetB.id);
    assert.equal(ext.length, 0, `offset ${offset}: no duplicate legacy/external surface`);
    tested++;
  }
  return `${tested} offsets on real pair ${pair.key}`;
});

const failed = results.filter(r => !r).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
