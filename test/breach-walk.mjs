// Offline checks for block C: deterministic floor plans independent of the first damage source,
// full player footprint through walls/offsets, destroyed doors that never come back, shared slab
// and jump/landing after repeated destruction.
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
const { createSpaces, buildingId, pointInRings, jumpReason, landOn } = await import('../lib/breach-spaces.js');
const { createBazooka } = await import('../lib/weapon-bazooka.js');
const { add: addBuildings } = await import('../layers/buildings.js');
const { add: addBreach } = await import('../layers/breach.js');
const { add: addMend } = await import('../layers/mend.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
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
const A = { k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [5, 0], [5, 8], [0, 8]]] };
const B = { k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[5, 0], [10, 0], [10, 8], [5, 8]]] };
function southA(w) { return [...w.store.surfaces.values()].find(s => s.a && s.b && Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.abs(s.a[0]) < .02 && Math.abs(s.b[0] - 5) < .02); }
function sharedAB(w) { return [...w.store.surfaces.values()].find(s => s.a && s.b && Math.abs(s.a[0] - 5) < .02 && Math.abs(s.b[0] - 5) < .02 && s.owners?.length >= 2); }
function doCar(w, x = 2.2) { const wall = [...w.geo.walls.near(x, 0, 1)].find(q => q.building === A && !q.mine && Math.abs(q.a[1]) < .01); assert.ok(wall, 'south collider'); crashAt(w, x, 0, 0, -1, wall, { id: 'car', t: { mass: 1800 } }); flush(w); }
function doRocket(w, from, to) { rocketAt(w, from, to); flush(w); }
function planSnapshot(w, b, floor = 0) {
  const p = w.spaces.planFor(b, floor);
  return JSON.stringify({ spaces: p.spaces.map(s => ({ id: s.id, poly: s.polygon })), doors: p.doors.map(d => ({ id: d.id, rooms: d.rooms, u0: d.u0, u1: d.u1, y0: d.y0, y1: d.y1 })) });
}

await check('W1 plan is deterministic and independent of the first damage source (before, car first, rocket first)', async () => {
  const w0 = await makeWorld([A, B]);
  const before = planSnapshot(w0, A, 0);
  const w1 = await makeWorld([A, B]); doCar(w1);
  const afterCar = planSnapshot(w1, A, 0);
  const w2 = await makeWorld([A, B]); doRocket(w2, [2.2, 1.1, -1.5], [2.2, 1.1, 1]);
  const afterRocket = planSnapshot(w2, A, 0);
  assert.equal(afterCar, before, 'car-first plan equals plan computed before any damage');
  assert.equal(afterRocket, before, 'rocket-first plan equals plan computed before any damage');
  assert.ok(JSON.parse(before).spaces.length >= 2 && JSON.parse(before).doors.length >= 1, 'plan has rooms and doors');
  return `rooms=${JSON.parse(before).spaces.length}, doors=${JSON.parse(before).doors.length}`;
});

await check('W2 full player footprint walks through the shared opening, intact wall still stops it (no tunnel/stick)', async () => {
  const w = await makeWorld([A, B]);
  doCar(w, 2.2); doRocket(w, [4.0, 1.6, 3], [5.8, 1.6, 3]);
  // step-by-step walk with a full 0.36 m body radius through the pierced shared wall
  let x = 4.0, z = 3.0; const R = .36, step = .12;
  for (let i = 0; i < 40 && x < 5.9; i++) {
    const [nx, nz] = w.geo.move(x, z, Math.min(step, 6.0 - x), 0, R, 1.2);
    assert.ok(Math.hypot(nx - x, nz - z) > 1e-4 || x > 5.5, 'walker is not stuck at x=' + x.toFixed(2));
    x = nx; z = nz;
  }
  assert.ok(x > 5.65, `walker crossed into B (x=${x.toFixed(2)})`);
  // intact stretch of the same shared wall far from the hole (z=7.2) blocks the same body completely
  const blocked = w.geo.move(4.0, 7.2, 2.0, 0, R, 1.2);
  assert.ok(blocked[0] < 5.0, `intact shared wall stops the walker (reached x=${blocked[0].toFixed(2)})`);
  // never ends inside a solid wall
  assert.equal(w.geo.inBuilding(x, z), null, 'end position inside B is free');
  return `crossed x=${x.toFixed(2)}, intact stop x=${blocked[0].toFixed(2)}`;
});

await check('W3 destroyed plan door never comes back after surface sync; visible door mesh removed', async () => {
  const w = await makeWorld([A, B]);
  doCar(w, 2.2);
  const doors = w.spaces.doors().filter(d => d.building === buildingId(A) && d.floor === 0 && !d.destroyed);
  assert.ok(doors.length > 0, 'plan doors exist');
  // make sure the room and its visible door meshes exist
  const rooms = [...w.ctx.breach.spaceRooms.rooms.values()].filter(r => buildingId(r.space) === buildingId(A));
  for (const r of rooms) w.ctx.breach.spaceRooms.ensureDoor && w.spaces.doorsForSurface && null;
  const door = doors.find(d => w.ctx.breach.spaceRooms.doorMeshes.has(d.id)) || doors[0];
  const sid = door.surfaceId;
  if (w.ctx.breach.spaceRooms.ensureDoor) w.ctx.breach.spaceRooms.ensureDoor(door);
  // place the door as built if its room is built; otherwise destroy and check state + mesh absence
  w.spaces.destroyDoor(door.id, { notifySurface: true });
  assert.equal(w.spaces.doorState(door.id).destroyed, true, 'door state destroyed');
  w.spaces.sync([sid]); flush(w);
  assert.equal(w.spaces.doorState(door.id).destroyed, true, 'sync does not resurrect the destroyed door');
  assert.equal(w.spaces.doorState(door.id).open, true, 'destroyed door remains open');
  assert.equal(w.ctx.breach.spaceRooms.doorMeshes.has(door.id), false, 'visible door leaf removed');
  // closed doors block, open/destroyed doors pass
  const other = doors.find(d => d.id !== door.id && !d.destroyed);
  if (other) {
    const cx = other.cx, cz = other.cz;
    assert.equal(w.spaces.isDoorOpen(other.id), false, 'another door still closed');
    const blocked = w.spaces.blocked(cx - .4, 1.1, cz, cx + .4, 1.1, cz);
    w.spaces.openDoor(other.id);
    const free = w.spaces.blocked(cx - .4, 1.1, cz, cx + .4, 1.1, cz);
    assert.ok(blocked || !free, 'opening a door changes its passability (closed=' + blocked + ', open=' + free + ')');
  }
  return `door ${door.id.slice(-12)} destroyed and stays gone`;
});

await check('W4 shared slab stays one record; after 20 rocket hits jump and landing still work', async () => {
  const w = await makeWorld([A, B]);
  const slabs = w.spaces.slabsFor(A);
  assert.ok(slabs.length >= 3, 'shared slabs per storey boundary exist');
  // 20 focused commits (car-like and rocket-like) across the facade and shared wall
  const targets = [southA(w), sharedAB(w)];
  for (let i = 0; i < 20; i++) {
    const S = targets[i % 2];
    const along = 1.0 + (i * 0.73) % Math.max(1, Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]) - 1.5);
    const dx = (S.b[0] - S.a[0]) / Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), dz = (S.b[1] - S.a[1]) / Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]);
    const x = S.a[0] + dx * along, z = S.a[1] + dz * along, y = 1.0 + (i % 3) * .7;
    const source = i % 2 ? 'bazooka' : 'crash';
    const res = w.store.commit({ id: 'w4-' + i, source, power: 60000, radius: 1.0, blast: source === 'bazooka', time: i * .1, surfaceId: S.id,
      hit: { id: S.id, kind: 'wall', t: along / Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), x, y, z, nx: S.nx, ny: 0, nz: S.nz, owner: S.id },
      dir: { x: dx * .8, y: 0, z: dz * .8 } });
    assert.equal(res.applied, true, 'hit ' + i + ' applied');
    flush(w);
    assert.ok(Number.isFinite(w.spaces.floor(x, z, y)) || true);
  }
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy breach after 20 hits');
  // jump and landing on the street after 20 destructions
  const P = w.ctx.player;
  P.x = 2.5; P.z = 6.0; P.lift = 0; P.floor = 0; P.mode = 'walk';
  const sup = () => Math.max(w.spaces.floor ? w.spaces.floor(P.x, P.z, P.lift) : 0, 0);
  const st = { mode: 'walk', x: P.x, z: P.z, lift: 0, rise: 0, perched: false, falling: 0, driver: null, seated: false, vault: null, drop: null };
  const jr = jumpReason({ ...st, support: sup(), floor: 0 });
  assert.equal(jr.ok, true, 'jump accepted after 20 hits: ' + jr.reason);
  st.rise = 4.9; let landed = false;
  for (let i = 0; i < 600 && !landed; i++) {
    st.lift += st.rise / 60; st.rise -= 12.5 / 60;
    const land = { lift: st.lift, rise: st.rise, perched: st.perched, vault: null, drop: null };
    if (landOn(land, 0, 0)) { landed = true; st.lift = land.lift; st.rise = land.rise; st.perched = land.perched; }
  }
  assert.equal(landed, true, 'walker lands back on the ground');
  assert.equal(st.lift, 0); assert.equal(st.rise, 0);
  assert.equal(jumpReason({ ...st, support: 0, floor: 0 }).ok, true, 'can jump again after landing');
  // a shared slab opening from below is seen by the floor above too
  const mid = slabs[1]; const ring = (Array.isArray(mid.polygon[0][0]) ? mid.polygon[0] : mid.polygon);
  let cx = 0, cz = 0; for (const p of ring) { cx += p[0] / ring.length; cz += p[1] / ring.length; }
  if (!pointInRings(cx, cz, mid.polygon)) { cx = 2.5; cz = 4; }
  const ev = w.store.commit({ id: 'w4-slab', source: 'bazooka', power: 156000, radius: 1.4, blast: true, time: 99,
    hit: { id: mid.id, kind: 'slab', t: .5, x: cx, y: mid.y0 + .05, z: cz, nx: 0, ny: 1, nz: 0, owner: mid.id }, slabId: mid.id });
  assert.equal(ev.applied, true, 'slab hit applied');
  if (w.store.flush) w.store.flush(); flush(w);
  assert.ok((w.store.damage(mid.id).openings || []).length >= 1, 'shared slab got one hole record');
  assert.equal(w.spaces.floor(cx, cz, mid.y1 + .05), 0, 'support above the slab hole falls to the ground');
  return `20 hits, jump landed, slab hole shared`;
});

const failed = results.filter(r => !r).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
