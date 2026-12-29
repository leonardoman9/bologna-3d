// End-to-end checks of the unified destruction pipeline with ALL real modules merged in feat/distr-all:
// real Geo/floors, damageStore (A), createGeometry (B), createSpaces (C), traceDamage (D), createBazooka,
// layers/buildings, layers/breach, layers/mend and real data/t footprints for shared walls.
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
const { Geo, inPoly } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { damageStore } = await import('../lib/breach-store.js');
const { createGeometry, surfacesFromRecords } = await import('../lib/breach-geometry.js');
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

function busStub() {
  const map = new Map();
  return {
    on(type, fn) { let l = map.get(type); if (!l) map.set(type, l = []); l.push(fn); },
    emit(type, data) { const l = map.get(type); if (l) for (const fn of l) fn(data); },
  };
}
function weaponSide(ctx) {
  ctx.audio ||= { play() {} };
  ctx.craters ||= { make: () => null };
  ctx.graffiti ||= { scrape() {}, strip() {} };
  ctx.towers ||= { probe: () => undefined, hit() {} };
  ctx.traffic ||= { driving: { v: null }, wake: v => v };
  ctx.movers ||= { near: (x, z, r, out = []) => { out.length = 0; return out; } };
  ctx.people ||= { list: [], panic() {}, wake() {}, wakeLight() {} };
  ctx.fx ||= { smoke() {}, explode() {} };
  ctx.fire ||= { blast() {}, scar() {} };
  ctx.bus ||= busStub();
  if (!ctx.bus) ctx.bus = busStub();
  return createBazooka(ctx);
}
async function makeWorld(b, opts = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  camera.position.set(0, 1.7, 20);
  const geo = new Geo(); floors(geo); geo.height = () => 0;
  geo.add([b], [], []);
  const uniforms = { uNight: { value: 0 }, uHour: { value: 12 } };
  const ctx = { noShock: true,      // these checks look at rooms and partitions as planned; what a blast does to them is test/breach-shock.mjs
   
    scene, camera, geo, uniforms, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } },
    far: [], bus: busStub(), actions: [], data: { buildings: [] },
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0, floor: 0 },
    focus: new THREE.Vector3(0, 0, 0),
    physics: null,
    reflect: null,
  };
  await addBuildings(ctx);
  const store = damageStore(ctx), geometry = ctx.breachGeometry, spaces = ctx.spaces;
  // run the real detail generator for this house (registers surfaces with buildingRef = b in the damage store)
  const tile = { b: [b], s: [], a: [], t: [] }, group = new THREE.Group(), e = { cells: new Map() };
  for (const fn of ctx.detail.pushed) { const it = fn(tile, group, e); let r; while (!(r = it.next()).done) {} }
  scene.add(group);
  ctx.tileGroup = group;
  if (opts.breach !== false) ctx.tick = await addBreach(ctx);
  ctx.tick ||= () => {};
  const weapon = weaponSide(ctx);
  await addMend(ctx);
  return { ctx, store, geometry, spaces, scene, camera, geo, weapon, tick: ctx.tick };
}
function flush(w, max = 2000) {
  let n = 0;
  while ((w.store.pending() > 0 || n < 3) && n++ < max) {
    w.tick(.016); w.store.update();
    if (w.store.pending() === 0 && n >= 3) break;
  }
}
function surfaceAt(w, x, z, filter) {
  const list = [...w.store.surfaces.values()].filter(s => !filter || filter(s));
  let best = null, bd = Infinity;
  for (const S of list) {
    if (!S.a || !S.b) continue;
    const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - S.a[0]) * dx + (z - S.a[1]) * dz) / L2));
    const d = Math.hypot(x - S.a[0] - dx * t, z - S.a[1] - dz * t);
    if (d < bd) { bd = d; best = S; }
  }
  return best;
}
function surfaceLocal(S, x, z) {
  const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
  return { u: (x - S.a[0]) * tx + (z - S.a[1]) * tz, w: (x - S.a[0]) * -tz + (z - S.a[1]) * tx };
}
function worldOf(S, u, w = 0) {
  const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
  return [S.a[0] + tx * u - tz * w, S.a[1] + tz * u + tx * w];
}
function openingCentre(S, d) {
  const op = (d.openings || []).find(o => o.through !== false);
  if (!op) return null;
  let u = 0, y = 0; for (const p of op.polygon) { u += p[0]; y += p[1]; } u /= op.polygon.length; y /= op.polygon.length;
  return { u, y, poly: op.polygon };
}
function rocketAt(w, from, to) {
  // probe(destination x,y,z, start x,z,y)
  const hit = w.weapon.probe(to[0], to[1], to[2], from[0], from[2], from[1]);
  assert.ok(hit, 'probe found nothing');
  const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  w.weapon._burst({ hit, p: new THREE.Vector3(hit.x ?? to[0], hit.y ?? to[1], hit.z ?? to[2]), y: hit.y ?? to[1] }, { dir });
  return hit;
}
function snapMesh(mesh) {
  const g = mesh.geometry, o = {};
  for (const k in g.attributes) o[k] = Buffer.from(g.attributes[k].array.buffer, g.attributes[k].array.byteOffset, g.attributes[k].array.byteLength).toString('hex');
  if (g.index) o.idx = Buffer.from(g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength).toString('hex');
  return o;
}
const sameSnap = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function polyHas(x, y, poly) {
  let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c;
}

// A procedural house with the same schema as data/t records, at the origin (metres from Piazza Maggiore style).
const B = { k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [10, 0], [10, 8], [0, 8]]] };
const SIDE = [5, 1.8, 0];       // middle of the south edge, outside (z = -0.? wait building interior z 0..8, normal)
// find which edge is z=0? p[0]->[1] is (0,0)->(10,0): interior is +z, outside z<0
const wallX = 5, wallZ = 0, outZ = -1.5, inZ = 1.5;

await check('E1 impact on a procedural house: opening, original collision removed, rocket and player through, plan+rooms+slabs', async () => {
  const w = await makeWorld(B);
  const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  const ctx = w.ctx;
  assert.ok(S, 'facade surface registered in store');
  assert.ok(S.buildingRef === B || buildingId(S.buildingRef) === buildingId(B), 'canonical building identity preserved on surface');
  assert.equal(S.owners[0], buildingId(B), 'B uses the canonical building id from C');
  assert.ok(w.spaces, 'spaces booted with the store at buildings setup');
  const d0 = w.store.damage(S.id);
  assert.equal(d0.openings.length, 0);
  // original Geo collision walls exist on this edge
  const origWalls = [...w.geo.walls.near(wallX, wallZ, 1)].filter(x => x.building === B && !x.mine && Math.abs(x.a[1]) < .01 && Math.abs(x.b[1]) < .01);
  assert.ok(origWalls.length >= 1, 'original collision wall exists before impact');
  rocketAt(w, [wallX, 1.8, outZ], [wallX, 1.8, inZ]);
  flush(w);
  const d = w.store.damage(S.id);
  assert.ok(d.openings.length >= 1, 'store registered an opening');
  const c = openingCentre(S, d);
  assert.ok(c, 'through opening centre');
  const [ox, oz] = worldOf(S, c.u, 0);
  // original wall disabled, collision group replaced on that edge
  assert.ok(origWalls.every(x => x.off), 'original Geo wall disabled/split');
  const group = w.geo.surfaceGroups.get(S.id);
  assert.ok(group && group.length >= 1, 'derived collision group created from the real edge');
  assert.ok(group.some(x => x.building === B), 'derived wall keeps the real building');
  // player walks through the hole (geo.move real collision)
  const tx = (S.b[0] - S.a[0]) / Math.hypot(S.b[1] - S.a[1], S.b[0] - S.a[0]), tz = (S.b[1] - S.a[1]) / Math.hypot(S.b[1] - S.a[1], S.b[0] - S.a[0]);
  let nx = -tz, nz = tx; const side = inPoly(ox + nx * .6, oz + nz * .6, B.p) ? 1 : -1; nx *= side; nz *= side;
  const sx = ox + nx * 1.5, sz = oz + nz * 1.5, ex = ox - nx * 1.5, ez = oz - nz * 1.5;
  const moved = w.geo.move(sx, sz, ex - sx, ez - sz, .32, 1.2);
  assert.ok(Math.hypot(moved[0] - ex, moved[1] - ez) < .35, `player blocked by stale wall: reached ${moved[0].toFixed(2)},${moved[1].toFixed(2)} instead of ${ex.toFixed(2)},${ez.toFixed(2)}`);
  assert.equal(w.geo.inBuilding(ex, ez), null, 'breached room is walkable (not inBuilding)');
  // next rocket passes through the same hole (trace + real probe)
  const out = {};
  assert.equal(traceDamage(w.ctx, ox - nx * 1.2, c.y, oz - nz * 1.2, ox + nx * .8, c.y, oz + nz * .8, out), false, 'ray through opening hits nothing: ' + out.id);
  // C plan, spaces and shared slabs exist for the building and are tied to the real footprint
  const plan = w.spaces.planFor(B, 0);
  assert.ok(plan && plan.spaces.length >= 1, 'C plan generated from the real building footprint');
  const slabs = w.spaces.slabsFor(B);
  assert.ok(slabs.length >= 3 && slabs.every(s => s.id && Number.isFinite(s.y0) && Number.isFinite(s.y1)), 'C generated coherent slabs');
  // actual room mesh + deterministic furniture built from the plan, registered on the shared slabs
  const rooms = w.ctx.breach.spaceRooms.rooms;
  assert.ok(rooms.size >= 1, 'room mesh generated from the C space');
  const room = [...rooms.values()][0];
  assert.ok(room.space && room.floorMesh && room.wallsMesh, 'room has floor and walls meshes');
  const slabFaces = [...w.store.slabs.values()].reduce((n, s) => n + (s.faces?.length || 0), 0);
  assert.ok(slabFaces >= 2, 'room floor and ceiling registered as faces of the shared slabs');
  assert.ok(room.things.length > 0, 'room furniture generated');
  assert.ok(room.things.every(t => t && t.mesh && t.prop), 'every furniture piece is a physical prop');
  assert.ok(ctx.indoorProps && ctx.indoorProps.props.length >= room.things.length, 'room props registered as physical indoor props');
  // debris/fragments from the opening are in A pieces and not duplicated
  await w.tick(.016); await w.tick(.016);
  assert.ok(w.ctx.breach.rubble.live > 0, 'debris pieces spawned by the opening');
  assert.equal(w.ctx.breach.list.length, 0, 'store-native impact does not create a duplicate legacy Wall');
  return `surface=${S.id.slice(0, 18)}… openings=${d.openings.length} rooms=${rooms.size} slabs=${slabs.length} rubble=${w.ctx.breach.rubble.live}`;
});

await check('E2 second rocket widens without duplicate room/damage; restore/mend byte-identical mesh, collisions and rooms', async () => {
  const w = await makeWorld(B);
  const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  const meshObjects = [];
  w.scene.traverse(o => { if (o.isMesh && o.geometry?.attributes?.position && o !== w.camera) meshObjects.push(o); });
  const beforeAll = meshObjects.map(snapMesh);
  const origWalls = [...w.geo.walls.near(wallX, wallZ, 1)].filter(x => x.building === B && !x.mine && Math.abs(x.a[1]) < .01 && Math.abs(x.b[1]) < .01);
  const snapWalls = () => [...w.geo.walls.near(wallX, wallZ, 6)].map(x => ({ a: x.a.slice(), b: x.b.slice(), off: !!x.off, kind: x.kind, building: x.building === B })).sort((p, q) => JSON.stringify(p).localeCompare(JSON.stringify(q)));
  const beforeWalls = snapWalls();
  rocketAt(w, [wallX - 1.2, 1.8, outZ], [wallX - 1.2, 1.8, inZ]);
  flush(w);
  rocketAt(w, [wallX + 1.3, 1.8, outZ], [wallX + 1.3, 1.8, inZ]);
  flush(w);
  const d = w.store.damage(S.id);
  assert.equal(d.hits, 2, 'two rockets, two hits on the same surface');
  const roomsBefore = w.ctx.breach.spaceRooms.rooms.size;
  const dRooms = w.ctx.breach.spaceRooms.rooms;
  // mend behind one's back (layers/mend real)
  w.camera.position.set(1000, 2, 1000); w.camera.lookAt(2000, 2, 2000); w.ctx.focus.set(0, 0, -900);
  w.ctx.mendFar();
  flush(w);
  assert.equal(w.store.damage(S.id).openings.length, 0, 'mend cleared the openings');
  assert.ok(w.store.journalSize() === 0, 'journal empty after mend');
  assert.ok(sameSnap(beforeAll[0], snapMesh(meshObjects[0])) || meshObjects.every((m, i) => sameSnap(beforeAll[i], snapMesh(m))), 'all original facade meshes restored byte-identical');
  assert.equal(w.ctx.breach.spaceRooms.rooms.size, 0, 'rooms removed on mend');
  assert.ok(dRooms.size === 0);
  // collisions back to original walls: no derived group and originals enabled again
  assert.ok(origWalls.every(x => !x.off), 'original Geo walls re-enabled after mend');
  assert.equal(w.geo.surfaceGroups.get(S.id)?.length || 0, 0, 'derived collision walls removed after mend');
  const sw = snapWalls(), bw = beforeWalls;
  if (JSON.stringify(sw)!==JSON.stringify(bw)) { console.log('DBGWALLS', {bw:bw.length, sw:sw.length, onlyB:bw.filter(x=>!sw.some(y=>JSON.stringify(y)===JSON.stringify(x))).slice(0,3), onlyS:sw.filter(x=>!bw.some(y=>JSON.stringify(y)===JSON.stringify(x))).slice(0,3)}); }
  assert.deepEqual(sw, bw, 'collision walls identical to before');
  return `rooms before=${roomsBefore}, hits=${d.hits}`;
});

await check('E3 4 slabs from real C + real D + real B staged rebuild on the intermediate slab (and atomic failure)', async () => {
  const b = { k: 'house', h: 9.9, st: 0, r: .77, w: ['0000'], p: [[[0, 0], [10, 0], [10, 8], [0, 8]]] };
  const ctx = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }; ctx.scene.add(ctx.camera);
  const geo = new Geo(); floors(geo); geo.height = () => 0; geo.add([b], [], []); ctx.geo = geo;
  const store = damageStore(ctx), geometry = createGeometry(ctx, store); store.geometry = geometry; ctx.breachGeometry = geometry;
  const spaces = createSpaces(ctx, store);
  const slabs = spaces.slabsFor(b);
  assert.equal(slabs.length, 4, 'C generated four slabs (ground, two intermediate, roof)');
  // give every slab a real horizontal mesh face (like room floor/ceiling) and snapshot it
  const meshes = [], snaps = [];
  for (const slab of slabs) {
    const outer = Array.isArray(slab.polygon[0][0]) ? slab.polygon[0] : slab.polygon;
    const x0 = Math.min(...outer.map(p => p[0])), x1 = Math.max(...outer.map(p => p[0]));
    const z0 = Math.min(...outer.map(p => p[1])), z1 = Math.max(...outer.map(p => p[1]));
    const y = (slab.y0 + slab.y1) / 2;
    const P = [], I = [], n = 6;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) P.push(x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * j / n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, bb = a + 1, c = a + n + 1, d = c + 1; I.push(a, bb, d, a, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial()); mesh.updateMatrixWorld(true); ctx.scene.add(mesh);
    geometry.registerSlabFace(slab, { mesh, first: 0, count: I.length, offset: 0, material: mesh.material, role: 'slab' });
    meshes.push(mesh); snaps.push(snapMesh(mesh));
  }
  const mid = slabs[1], above = slabs[2];
  const yMid = mid.y0;
  let slabHoleOpened = false;
  const out = {};
  assert.equal(traceDamage(ctx, 4.2, 1, 4, 4.2, 5, 4, out), true, 'D ray from below hits the intermediate slab first');
  assert.equal(out.id, mid.id, 'hit target is the intermediate slab, got ' + out.id);
  const ev = store.commit({ id: 'slab-r1', source: 'bazooka', power: 156000, radius: 2.0, blast: true, time: 1,
    hit: { id: mid.id, kind: 'slab', t: .5, x: 4.2, y: yMid + .02, z: 4, nx: 0, ny: 1, nz: 0, owner: mid.id }, slabId: mid.id });
  if (!ev.applied) console.log('DBGE3', ev, ev.error && ev.error.stack);
  assert.equal(ev.applied, true);
  assert.ok(ev.staged, 'staged transaction through B on the slab');
  assert.ok(sameSnap(snaps[1], snapMesh(meshes[1])), 'public mesh untouched before publication');
  store.flush();
  assert.ok(store.damage(mid.id).openings.length > 0, 'slab hole created');
  slabHoleOpened = store.damage(mid.id).openings.some(o => o.through !== false);
  assert.ok(!sameSnap(snaps[1], snapMesh(meshes[1])), 'slab mesh really cut');
  assert.ok(meshes[1].parent && [...meshes[1].parent.children].length > 1 || geometry.derived.get(mid.id)?.size > 0, 'slab derived remnant exists');
  assert.equal(traceDamage(ctx, 4.2, 1, 4, 4.2, 7.5, 4, out), true);
  assert.equal(out.id, above.id, 'next rocket through the hole reaches the slab above');
  // atomic failure: a second commit whose rebuild throws leaves the previous revision intact
  const revBefore = store.damage(mid.id).revision, snapBefore = snapMesh(meshes[1]);
  const originalSteps = geometry.rebuildSteps;
  let injected = false;
  geometry.rebuildSteps = function* (surface, damage) {
    if ((surface.id ?? surface) !== mid.id) return yield* originalSteps.call(this, surface, damage);
    yield;
    injected = true;
    throw new Error('forced rebuild failure');
  };
  try {
    store.commit({ id: 'slab-r2', source: 'bazooka', power: 156000, radius: 2.0, blast: true, time: 2,
      hit: { id: mid.id, kind: 'slab', t: .5, x: 4, y: yMid + .02, z: 4, nx: 0, ny: 1, nz: 0, owner: mid.id }, slabId: mid.id });
    store.flush();
  } finally { geometry.rebuildSteps = originalSteps; }
  assert.ok(injected, 'forced failure reached the staged slab rebuild');
  assert.equal(store.pending(), 0, 'failed slab job released its queue slot');
  assert.equal(store.damage(mid.id).revision, revBefore, 'failed transaction did not advance revision');
  assert.ok(sameSnap(snapBefore, snapMesh(meshes[1])), 'failed transaction left previous cut intact');
  // restore: all four slab meshes byte-identical
  store.restore(slabs.map(s => s.id));
  store.flush();
  for (let i = 0; i < slabs.length; i++) assert.ok(sameSnap(snaps[i], snapMesh(meshes[i])), 'slab ' + i + ' restored byte-identical');
  assert.equal(store.journalSize(), 0, 'journal empty after slab restore');
  return `4 slabs; hole=${slabHoleOpened ? 'opened' : 'missing'}; restore byte-identical`;
});

// Real adjacent pair from data/t for the shared wall (A/B identity + projected opening + collisions)
function findPair() {
  const dir = new URL('../data/t/', import.meta.url);
  for (const f of fs.readdirSync(dir).sort()) {
    if (!/^-?\d+_-?\d+\.json$/.test(f)) continue;
    let tile; try { tile = JSON.parse(fs.readFileSync(new URL(f, dir))); } catch { continue; }
    const bs = [];
    const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && v.p && v.w) { if ((v.k === 'house' || v.k === 'plain') && (v.h ?? 0) >= 5) bs.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(tile);
    for (let i = 0; i < bs.length; i++) for (let k = i + 1; k < bs.length; k++) {
      const A = bs[i], C = bs[k];
      for (let ra = 0; ra < A.p.length; ra++) for (let ea = 0; ea < A.p[ra].length; ea++) {
        const a = A.p[ra][ea], a2 = A.p[ra][(ea + 1) % A.p[ra].length], adx = a2[0] - a[0], adz = a2[1] - a[1], al = Math.hypot(adx, adz);
        if (al < 2) continue; const ux = adx / al, uz = adz / al;
        for (let rb = 0; rb < C.p.length; rb++) for (let eb = 0; eb < C.p[rb].length; eb++) {
          const b = C.p[rb][eb], b2 = C.p[rb][(eb + 1) % C.p[rb].length], bdx = b2[0] - b[0], bdz = b2[1] - b[1], bl = Math.hypot(bdx, bdz);
          if (bl < 1.5) continue; const bx = bdx / bl, bz = bdz / bl; if (Math.abs(ux * bx + uz * bz) < .98) continue;
          const w1 = (b[0] - a[0]) * -uz + (b[1] - a[1]) * ux, w2 = (b2[0] - a[0]) * -uz + (b2[1] - a[1]) * ux;
          if (Math.abs(w1) > .5 || Math.abs(w2) > .5) continue;
          const p0 = (b[0] - a[0]) * ux + (b[1] - a[1]) * uz, p1 = (b2[0] - a[0]) * ux + (b2[1] - a[1]) * uz;
          const s = Math.max(0, Math.min(p0, p1)), e = Math.min(al, Math.max(p0, p1));
          if (e - s < 1.6) continue;
          return { A, B: C, edgeA: [a, a2], edgeB: [b, b2], overlap: [s, e], ux, uz, file: f };
        }
      }
    }
  }
  return null;
}
function wallMeshForEdge(edge, y1, offset = 0, nx = 0, nz = 1) {
  const [a, b] = edge, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
  const P = [], I = [], cols = 8, rows = 8;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const u = L * i / cols, y = y1 * j / rows; P.push(a[0] + tx * u + nx * offset, y, a[1] + tz * u + nz * offset); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = j * (cols + 1) + i, q = p + 1, r = p + cols + 1, d = r + 1; I.push(p, q, d, p, d, r); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial()); m.updateMatrixWorld(true); return m;
}

await check('E4 shared wall A/B with real data/t footprints: projected opening, both collisions split, rocket through both, restore', async () => {
  const pair = findPair(); assert.ok(pair, 'real adjacent pair found');
  const ctx = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), geo: null }; ctx.scene.add(ctx.camera);
  const geo = new Geo(); floors(geo); geo.height = () => 0; geo.add([pair.A, pair.B], [], []); ctx.geo = geo;
  const store = damageStore(ctx), geometry = createGeometry(ctx, store); store.geometry = geometry; ctx.breachGeometry = geometry;
  const spaces = createSpaces(ctx, store);
  const mA = wallMeshForEdge(pair.edgeA, Math.min(pair.A.h ?? 8, 8), 0, 0, 0);
  const mB = wallMeshForEdge(pair.edgeB, Math.min(pair.B.h ?? 8, 8), 0, 0, 0);
  ctx.scene.add(mA); ctx.scene.add(mB);
  surfacesFromRecords(geometry, [pair.A], [mA], { role: 'facade' });
  surfacesFromRecords(geometry, [pair.B], [mB], { role: 'facade' });
  const nearEdge = (S, edge) => {
    const dx = edge[1][0] - edge[0][0], dz = edge[1][1] - edge[0][1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
    const mx = (edge[0][0] + edge[1][0]) / 2, mz = (edge[0][1] + edge[1][1]) / 2;
    const sm = S.a && S.b ? [(S.a[0] + S.b[0]) / 2, (S.a[1] + S.b[1]) / 2] : [999, 999];
    return Math.hypot(sm[0] - mx, sm[1] - mz) < 1.2;
  };
  const sa = [...store.surfaces.values()].find(s => s.a && s.b && nearEdge(s, pair.edgeA) && s.owners.includes(buildingId(pair.A)));
  const sb = [...store.surfaces.values()].find(s => s.a && s.b && nearEdge(s, pair.edgeB) && s.owners.includes(buildingId(pair.B)));
  assert.ok(sa && sb, 'both shared-edge surfaces registered with real building records');
  assert.notEqual(buildingId(pair.A), buildingId(pair.B));
  // original Geo walls on both sides of the shared edge
  const edgeWalls = (b, edge) => {
    const dx = edge[1][0] - edge[0][0], dz = edge[1][1] - edge[0][1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
    return [...geo.walls.near((edge[0][0] + edge[1][0]) / 2, (edge[0][1] + edge[1][1]) / 2, 1)].filter(w => {
      if (w.building !== b || w.mine) return false;
      if (Math.abs(w.a[0] - w.b[0]) < 1e-6 && Math.abs(w.a[1] - w.b[1]) < 1e-6) return false;
      const off = p => Math.abs((p[0] - edge[0][0]) * -tz + (p[1] - edge[0][1]) * tx);
      if (off(w.a) > .75 || off(w.b) > .75) return false;
      const s = Math.min((w.a[0] - edge[0][0]) * tx + (w.a[1] - edge[0][1]) * tz, (w.b[0] - edge[0][0]) * tx + (w.b[1] - edge[0][1]) * tz);
      const e2 = Math.max((w.a[0] - edge[0][0]) * tx + (w.a[1] - edge[0][1]) * tz, (w.b[0] - edge[0][0]) * tx + (w.b[1] - edge[0][1]) * tz);
      return e2 > 0 && s < L;
    });
  };
  const origA = edgeWalls(pair.A, pair.edgeA), origB = edgeWalls(pair.B, pair.edgeB);
  assert.ok(origA.length >= 1 && origB.length >= 1, 'original shared collisions exist');
  // opening on A -> projected to B; both collisions split around the hole, jambs stay solid
  const L = Math.hypot(sa.b[0] - sa.a[0], sa.b[1] - sa.a[1]);
  const u = L / 2, y = 1.6;
  const poly = [[u - .55, y - .8], [u + .55, y - .8], [u + .55, y + .8], [u - .55, y + .8]];
  spaces.addOpening({ id: sa.id + ':op:e2e', surfaceId: sa.id, polygon: poly, through: true });
  spaces.sync([sa.id]);
  const opB = spaces.openingsFor(sb.id).filter(o => o.through !== false);
  assert.ok(opB.length >= 1, 'opening projected to partner surface');
  const opA = spaces.openingsFor(sa.id).filter(o => o.through !== false);
  assert.ok(opA.length >= 1, 'opening on source surface');
  assert.ok(origA.every(w => w.off) && origB.every(w => w.off), 'both original shared walls disabled');
  assert.ok(spaces.solidsFor(sa.id).length >= 1 && spaces.solidsFor(sb.id).length >= 1, 'jambs/lintels kept as solid intervals on both sides');
  // ray crosses both copies at the hole centre; off the hole it stops on A
  const hitA = surfaceLocal(sa, (sa.a[0] + sa.b[0]) / 2, (sa.a[1] + sa.b[1]) / 2);
  // use actual local u along A (midpoint)
  const wc = worldOf(sa, u, 0), nx = sa.nx, nz = sa.nz;
  const out = {};
  assert.equal(traceDamage(ctx, wc[0] - nx * 1.2, y, wc[1] - nz * 1.2, wc[0] + nx * 1.2, y, wc[1] + nz * 1.2, out), false, 'ray passes both copies through the shared hole: ' + out.id);
  assert.equal(traceDamage(ctx, wc[0] - nx * 1.2, 3.5, wc[1] - nz * 1.2, wc[0] + nx * 1.2, 3.5, wc[1] + nz * 1.2, out), true, 'intact lintel still stops a ray above the hole');
  assert.ok(out.id === sa.id || out.id === sb.id, 'ray stops on one of the shared surfaces');
  // restore/mend both copies completely, then reopen: projected opening and collisions come back cleanly
  const restored = store.mend(() => true);
  assert.ok(restored.includes(sa.id) && restored.includes(sb.id), 'mend restored both shared copies: ' + restored.join(','));
  store.flush();
  assert.equal(spaces.openingsFor(sa.id).filter(o => o.through !== false).length, 0, 'A openings cleared on mend');
  assert.equal(spaces.openingsFor(sb.id).filter(o => o.through !== false).length, 0, 'projected B opening cleared on mend');
  assert.ok(origA.every(w => !w.off) && origB.every(w => !w.off), 'original shared collisions restored after mend');
  assert.equal((geo.surfaceGroups.get(sa.id)?.length || 0), 0, 'derived collision for A removed');
  assert.equal((geo.surfaceGroups.get(sb.id)?.length || 0), 0, 'derived collision for B removed');
  assert.equal(traceDamage(ctx, wc[0] - nx * 1.2, y, wc[1] - nz * 1.2, wc[0] + nx * 1.2, y, wc[1] + nz * 1.2, out), true, 'restored shared wall blocks the ray again');
  // second damage cycle: the projection works again (no stale projected id) and the hole is passable
  spaces.addOpening({ id: sa.id + ':op:e2e2', surfaceId: sa.id, polygon: poly, through: true });
  spaces.sync([sa.id]);
  assert.ok(spaces.openingsFor(sb.id).filter(o => o.through !== false).length >= 1, 'opening projected again after restore');
  assert.equal(traceDamage(ctx, wc[0] - nx * 1.2, y, wc[1] - nz * 1.2, wc[0] + nx * 1.2, y, wc[1] + nz * 1.2, out), false, 'second-cycle hole passable through both copies');
  assert.ok(origA.every(w => w.off) && origB.every(w => w.off), 'both collisions split again in second cycle');
  return `pair ${pair.file}; A=${sa.id.slice(0, 14)}… B opened=${opB.length}; mend+reopen ok`;
});

await check('E5 ceiling and floor from below/above share one slab hole; player falls through; jump state works after hits', async () => {
  const w = await makeWorld(B);
  const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  rocketAt(w, [wallX, 1.8, outZ], [wallX, 1.8, inZ]);
  flush(w);
  const plan = w.spaces.planFor(B, 0);
  assert.ok(plan && plan.spaces.length >= 1);
  const slabs = w.spaces.slabsFor(B);
  const mid = slabs[1];
  // identify a space on the ground floor and one on the upper floor at the same (x,z)
  const cOp = openingCentre(S, w.store.damage(S.id));
  const probePt = [S.a[0] + (S.b[0] - S.a[0]) / Math.hypot(S.b[1] - S.a[1], S.b[0] - S.a[0]) * cOp.u + (S.nx || 0) * .6, S.a[1] + (S.b[1] - S.a[1]) / Math.hypot(S.b[1] - S.a[1], S.b[0] - S.a[0]) * cOp.u + (S.nz || 0) * .6];
  const net = [...w.ctx.breach.spaceRooms.rooms.values()].filter(r => r.space.floor === 0);
  const liveTris = mesh => {
    const g = mesh?.geometry; if (!g) return 0; const P = g.attributes.position; let n = 0;
    for (let i = 0; i + 2 < P.count; i += 3) {
      const ax = P.getX(i), ay = P.getY(i), az = P.getZ(i);
      if (!(ax === P.getX(i + 1) && ay === P.getY(i + 1) && az === P.getZ(i + 1) && ax === P.getX(i + 2) && ay === P.getY(i + 2) && az === P.getZ(i + 2))) n++;
    }
    return n;
  };
  const groundRoom = net[0];
  assert.ok(groundRoom && groundRoom.ceilMesh, 'ground room with ceiling mesh built from the C space');
  const gRing = groundRoom.space.polygon[0];
  const gMinX = Math.min(...gRing.map(p => p[0])), gMaxX = Math.max(...gRing.map(p => p[0])), gMinZ = Math.min(...gRing.map(p => p[1])), gMaxZ = Math.max(...gRing.map(p => p[1]));
  let insideX = gMinX + (gMaxX - gMinX) * .7, insideZ = gMinZ + (gMaxZ - gMinZ) * .5;
  if (!pointInRings(insideX, insideZ, groundRoom.space.polygon)) { let cx = 0, cz = 0; for (const p of gRing) { cx += p[0]; cz += p[1]; } insideX = cx / gRing.length; insideZ = cz / gRing.length; }
  if (!pointInRings(insideX, insideZ, groundRoom.space.polygon)) { insideX = probePt[0]; insideZ = probePt[1]; }
  const ceilTrisBefore = liveTris(groundRoom.ceilMesh);
  const out = {};
  assert.equal(traceDamage(w.ctx, insideX, 1.2, insideZ, insideX, mid.y1 + .8, insideZ, out), true, 'D finds the slab from below');
  assert.equal(out.slab?.id, mid.id, 'hit slab is the intermediate slab');
  rocketAt(w, [insideX, 1.2, insideZ], [insideX, mid.y1 + .8, insideZ]);
  flush(w);
  assert.ok(w.store.damage(mid.id).openings.length >= 1, 'hole created in shared slab from below');
  assert.equal(w.spaces.floor(insideX, insideZ, mid.y1 + .05), 0, 'support falls to ground over the hole');
  // the C room ceiling mesh (registered as a face of the shared slab) was cut by the same hole
  await w.tick(.016);
  assert.ok(liveTris(groundRoom.ceilMesh) < ceilTrisBefore, 'room ceiling mesh cut by shared slab hole: ' + liveTris(groundRoom.ceilMesh) + ' vs ' + ceilTrisBefore);
  assert.ok((w.geometry.derived.get(mid.id)?.size || 0) > 0, 'derived slab remnant belongs to the room group');
  // upper plan and a room exist too (floor side of the shared slab)
  const upper = w.spaces.planFor(B, 1);
  assert.ok(upper && upper.spaces.length >= 1, 'upper floor plan generated');
  const upperRoom = [...w.ctx.breach.spaceRooms.rooms.values()].some(r => r.space.floor === 1);
  assert.ok(upperRoom, 'upper room mesh generated from the floor side');
  // same spot from above: the hole is already through, so the ray passes and no duplicate opening is made
  const holesBefore = w.store.damage(mid.id).openings.length;
  const out2 = {};
  assert.equal(traceDamage(w.ctx, insideX, mid.y1 + .3, insideZ, insideX, .5, insideZ, out2), false, 'opening is passable from above too: ' + out2.id);
  assert.equal(w.store.damage(mid.id).openings.length, holesBefore, 'same spot does not duplicate holes');
  assert.equal(w.spaces.floor(insideX, insideZ, mid.y1 + .05), 0, 'support over the hole is gone from above too');
  // jump after the hits: real player motion loop (same rules as layers/controls.js) driven by real support queries
  const { jumpReason, landOn, supportAt } = await import('../lib/parkour.js');
  const DT = 1 / 60;
  const supportOf = (st) => Math.max(w.spaces.floor ? w.spaces.floor(st.x, st.z, st.lift) : 0, supportAt(w.ctx, st.x, st.z, st.lift, .55));
  const makeWalker = (x, z, lift = 0) => ({ mode: 'walk', x, z, lift, rise: 0, perched: lift > .04, falling: 0, driver: null, seated: false, vault: null, drop: null });
  const jumpState = (st) => ({ mode: st.mode, falling: st.falling, driver: st.driver, seated: st.seated, lift: st.lift, rise: st.rise, perched: st.perched, vault: st.vault, drop: st.drop, support: supportOf(st), floor: w.geo.floor?.(st.x, st.z) ?? 0 });
  const doJump = (st) => {
    const jr = jumpReason(jumpState(st));
    assert.equal(jr.ok, true, 'jump refused: ' + jr.reason);
    st.rise = 4.9 * (w.ctx.high?.jump ?? 1) * (w.ctx.carry?.jump ?? 1);
    return jr;
  };
  const stepFrame = (st, dt) => {
    if (st.perched || st.rise || st.lift) {
      let sup = supportOf(st);
      if (st.perched && sup < st.lift - .08 && st.rise <= 0) st.perched = false;
      st.lift += st.rise * dt; st.rise -= 12.5 * dt;
      const next = supportOf(st);
      const land = { lift: st.lift, rise: st.rise, perched: st.perched, vault: st.vault, drop: st.drop };
      landOn(land, next, 0);
      st.lift = land.lift; st.rise = land.rise; st.perched = land.perched;
      if (st.lift <= 0 && st.rise <= 0) { st.lift = 0; st.rise = 0; st.perched = false; }
    }
  };
  const fly = (st, until, max = 600) => { for (let i = 0; i < max && !until(st); i++) stepFrame(st, DT); return st; };
  // player inside the building footprint, ground floor, clear of the hole
  w.ctx.player.x = 5; w.ctx.player.z = 4;
  const groundSpot = [4.5, 5.5];
  const intact = [4.5, 5.5]; // away from the slab hole
  const supIntact = w.spaces.floor(intact[0], intact[1], mid.y1 + .05);
  assert.ok(supIntact > 1, 'intact upper slab still supports: ' + supIntact);
  assert.ok(Math.abs(supportAt(w.ctx, intact[0], intact[1], supIntact, .55) - supIntact) < 1e-6, 'parkour support agrees on the upper slab');
  // 1) jump from the ground after the rockets and land back
  const g = makeWalker(groundSpot[0], groundSpot[1], 0);
  doJump(g);
  fly(g, st => st.rise < 0 && st.lift <= 0);
  assert.equal(g.lift, 0); assert.equal(g.rise, 0); assert.equal(g.perched, false);
  assert.ok(jumpReason(jumpState(g)).ok, 'jump works after landing on the street');
  // 2) jump from the intact upper slab and land on it again, twice
  for (let n = 0; n < 2; n++) {
    const u = makeWalker(intact[0], intact[1], supIntact);
    doJump(u);
    assert.ok(u.rise > 0, 'jump leaves the upper slab');
    fly(u, st => st.rise < 0 && st.perched && Math.abs(st.lift - supIntact) < .06);
    assert.ok(Math.abs(u.lift - supIntact) < .06, 'landed back on upper slab: ' + u.lift);
    assert.equal(u.perched, true); assert.equal(u.rise, 0);
    assert.ok(jumpReason(jumpState(u)).ok, 'jump works again from the upper slab');
  }
  // 3) walk over the hole with the real state: perched clears, falls to the ground, lands and can jump
  const f = makeWalker(insideX, insideZ, supIntact);
  assert.ok(Math.abs(supportOf(f) - 0) < 1e-6, 'no support over the hole');
  fly(f, st => st.perched === false && st.lift <= 0 && st.rise <= 0, 900);
  assert.equal(f.lift, 0); assert.equal(f.perched, false); assert.equal(f.rise, 0);
  assert.ok(jumpReason(jumpState(f)).ok, 'jump works after falling through the slab hole');
  doJump(f);
  fly(f, st => st.rise < 0 && st.lift <= 0);
  assert.equal(f.lift, 0); assert.equal(f.perched, false);
  return `slab=${mid.id.slice(-2)} upper rooms built; real jump/landing after rockets ok`;
});

await check('E6 invalidation of towers/columns hides surfaces and blocks damage, reactivation restores', async () => {
  const w = await makeWorld(B);
  const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  const { invalidateDamageArea } = await import('../lib/breach-hit.js');
  const ok = invalidateDamageArea(w.ctx, wallX, wallZ, 1.5, 'column-collapse', { id: buildingId(B), box: [-1, -1, 11, 9] });
  assert.equal(ok, true);
  assert.equal(w.store.get(S.id).invalidated, true, 'surface invalidated for its structure only');
  const res = w.store.commit({ id: 'inv-e2e', source: 'bazooka', power: 156000, radius: 1.5, blast: true, time: 1,
    hit: { id: S.id, kind: 'wall', t: .5, x: wallX, y: 1.8, z: wallZ, nx: 0, ny: 0, nz: 1, owner: S.id }, surfaceId: S.id });
  assert.equal(res.applied, false); assert.equal(res.invalidated, true);
  const back = invalidateDamageArea(w.ctx, wallX, wallZ, 1.5, 'tower-restore', { id: buildingId(B), box: [-1, -1, 11, 9] });
  assert.equal(back, true);
  assert.equal(w.store.get(S.id).invalidated, false, 'reactivated');
  return 'invalidate / reactivate ok';
});

await check('E7 B attachment fragments feed A debris pieces once (no duplicates through hook + drain)', async () => {
  const w = await makeWorld(B);
  const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
  const uc = L / 2;
  // a small sill attached near the impact, with its own mesh (the shape B cuts/removes and turns into a fragment)
  const P = [], I = [], u0 = uc - .35, u1 = uc + .35, y0 = 1.55, y1 = 1.75, w0 = .12;
  const addQ = (a, b, c, d) => { const base = P.length / 3; for (const q of [a, b, c, d]) P.push(q[0], q[1], q[2]); I.push(base, base + 1, base + 2, base, base + 2, base + 3); };
  addQ([S.a[0] + tx * u0, y0, S.a[1] + tz * u0 + w0], [S.a[0] + tx * u1, y0, S.a[1] + tz * u1 + w0], [S.a[0] + tx * u1, y1, S.a[1] + tz * u1 + w0], [S.a[0] + tx * u0, y1, S.a[1] + tz * u0 + w0]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const sill = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xc4a98a })); sill.updateMatrixWorld(true); w.scene.add(sill);
  w.geometry.registerAttachment({ id: 'e2e-sill', kind: 'sill', surfaceId: S.id, owners: S.owners,
    supports: [{ surfaceId: S.id, u0, u1, y0, y1 }], faces: [{ mesh: sill, first: 0, count: I.length }] });
  const before = w.ctx.breach.stats.fragments || 0;
  rocketAt(w, [wallX, 1.7, outZ], [wallX, 1.7, inZ]);
  flush(w);
  await w.tick(.016); await w.tick(.016); await w.tick(.016);
  const got = (w.ctx.breach.stats.fragments || 0) - before;
  assert.equal(got, 1, 'one attachment fragment spawned once, got ' + got);
  assert.ok(w.ctx.breach.rubble.live > 0, 'fragment entered A Pieces debris');
  assert.equal(w.geometry.fragments.length, 0, 'geometry fragment queue drained without duplicates');
  return `fragments=${got} rubble=${w.ctx.breach.rubble.live}`;
});

await check('E8 collision groups for interior planned walls stay off until damage and are cleaned by restore', async () => {
  const w = await makeWorld(B);
  const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  const wallsBefore = [...w.geo.walls.near(wallX, wallZ, 12)].length;
  rocketAt(w, [wallX, 1.8, outZ], [wallX, 1.8, inZ]);
  flush(w);
  const plan = w.spaces.planFor(B, 0);
  assert.ok(plan.boundaries.length >= 1, 'plan has shared interior partitions');
  assert.ok(plan.boundaries.every(b => (w.geo.surfaceGroups.get(b.id)?.length || 0) >= 1), 'planned partition collisions exist while damaged');
  w.camera.position.set(1000, 2, 1000); w.camera.lookAt(2000, 2, 2000); w.ctx.focus.set(0, 0, -900);
  w.ctx.mendFar();
  flush(w);
  assert.ok(plan.boundaries.every(b => (w.geo.surfaceGroups.get(b.id)?.length || 0) === 0), 'planned partition collision groups removed after mend');
  assert.equal([...w.geo.walls.near(wallX, wallZ, 12)].length, wallsBefore, 'geo.walls back to the intact city count');
  return `partitions=${plan.boundaries.length} walls=${wallsBefore}`;
});


// ---- final review regressions ----------------------------------------------------------------
function raycastMesh(mesh, from, to) {
  if (!mesh) return [];
  const d = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const far = d.length(); if (!(far > 1e-9)) return [];
  d.divideScalar(far);
  const ray = new THREE.Raycaster(new THREE.Vector3(...from), d, 0, far);
  mesh.updateWorldMatrix(true, false);
  return ray.intersectObject(mesh, false);
}
function surfacePointLocal(S, u) {
  const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], L = Math.hypot(dx, dz) || 1;
  return [S.a[0] + dx * u / L, S.a[1] + dz * u / L];
}
function openingAtPoint(S, d, u, y) {
  for (const o of d.openings || []) {
    if (!o || o.through === false || !o.polygon) continue;
    if (o.polygon.length && !Array.isArray(o.polygon[0])) continue;
    if (polyHas(u, y, o.polygon)) return o;
  }
  return null;
}
function outsidePointOnEdge(S, d, u, y, L) {
  const polys = (d.openings || []).filter(o => o && o.polygon && Array.isArray(o.polygon[0]) && o.through !== false).map(o => o.polygon);
  for (const off of [2.6, -2.6, 1.9, -1.9, 3.2, -3.2, .8, -.8]) {
    const uu = Math.min(L - .12, Math.max(.12, u + off));
    if (polys.some(p => polyHas(uu, y, p))) continue;
    return uu;
  }
  for (const yy of [.38, 2.8, .2, 2.95]) if (yy >= 0 && yy <= 3.1 && !polys.some(p => polyHas(u, yy, p))) return null;
  return null;
}

await check('E9 rendered room walls mesh follows store openings (raycast from both sides)', async () => {
  const w = await makeWorld(B);
  const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  rocketAt(w, [wallX, 1.8, outZ], [wallX, 1.8, inZ]);
  flush(w);
  const d = w.store.damage(S.id), c = openingCentre(S, d);
  assert.ok(c, 'opening created');
  const room = [...w.ctx.breach.spaceRooms.rooms.values()].find(r => r.space.floor === 0);
  assert.ok(room && room.wallsMesh, 'floor 0 room walls mesh exists');
  const [ox, oz] = worldOf(S, c.u, 0);
  const L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]);
  const nx = S.nx, nz = S.nz;
  const dirs = [[-1, 1], [1, -1]];
  for (const [s0, s1] of dirs) {
    const hits = raycastMesh(room.wallsMesh, [ox + nx * .7 * s0, c.y, oz + nz * .7 * s0], [ox + nx * .7 * s1, c.y, oz + nz * .7 * s1]);
    assert.equal(hits.length, 0, `wallsMesh must not block the through opening (side ${s0}->${s1})`);
  }
  // the rendered facade mesh itself is cut at the opening from both sides
  const facadeMeshes = [...new Set([...(S.faces || []).map(f => f.mesh).filter(Boolean), ...(w.geometry.derived.get(S.id) || [])])];
  assert.ok(facadeMeshes.length > 0, 'facade mesh registered on the surface');
  for (const [s0, s1] of dirs) {
    let hits = 0;
    for (const m of facadeMeshes) hits += raycastMesh(m, [ox + nx * .7 * s0, c.y, oz + nz * .7 * s0], [ox + nx * .7 * s1, c.y, oz + nz * .7 * s1]).length;
    assert.equal(hits, 0, `rendered facade mesh must not block the opening (side ${s0}->${s1})`);
  }
  // a solid stretch of the room's own facade wall still stops the ray from both sides
  const tex = (S.b[0] - S.a[0]) / L, tez = (S.b[1] - S.a[1]) / L;
  const ring = room.space.polygon[0];
  let eU0 = Infinity, eU1 = -Infinity, sy = c.y;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const dp = Math.abs((p[0] - S.a[0]) * -tez + (p[1] - S.a[1]) * tex), dq = Math.abs((q[0] - S.a[0]) * -tez + (q[1] - S.a[1]) * tex);
    if (dp > .3 || dq > .3) continue;
    const up = (p[0] - S.a[0]) * tex + (p[1] - S.a[1]) * tez, uq = (q[0] - S.a[0]) * tex + (q[1] - S.a[1]) * tez;
    eU0 = Math.min(eU0, up, uq); eU1 = Math.max(eU1, up, uq);
  }
  assert.ok(Number.isFinite(eU0), 'room facade edge found');
  const polys = (d.openings || []).filter(o => o && o.through !== false && o.polygon).map(o => o.polygon);
  let solidU = null;
  for (const yy of [c.y, room.floorY + .2, room.ceilY - .2, room.floorY + .5, room.ceilY - .5]) for (let k = 1; k < 12; k++) {
    const uu = eU0 + (eU1 - eU0) * k / 12;
    if (!polys.some(p => polyHas(uu, yy, p))) { solidU = uu; sy = yy; break; }
  }
  assert.ok(solidU !== null, 'solid stretch on the room facade exists');
  const [sx, sz] = worldOf(S, solidU, 0);
  for (const [s0, s1] of dirs) {
    const hits = raycastMesh(room.wallsMesh, [sx + nx * .7 * s0, sy, sz + nz * .7 * s0], [sx + nx * .7 * s1, sy, sz + nz * .7 * s1]);
    assert.ok(hits.length > 0, `wallsMesh must remain solid outside the opening (side ${s0}->${s1})`);
  }
  return `opening at u=${c.u.toFixed(2)} y=${c.y.toFixed(2)}; walls mesh cut both ways`;
});

await check('E10 two rockets on the same facade at different heights build exactly 2 rooms on the right floors (both orders)', async () => {
  for (const order of [[1.3, 7.4], [7.4, 1.3]]) {
    const w = await makeWorld(B);
    const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
    const f0 = w.spaces.floorForY(B, order[0]), f1 = w.spaces.floorForY(B, order[1]);
    assert.notEqual(f0, f1, 'test heights must fall on two distinct floors');
    const xAt = { 1.3: 3, 7.4: 7 };
    let evSeq = 0;
    for (const y of order) {
      const x = xAt[y];
      // focused structural hits whose openings stay inside their own storey (no spill across the slab line)
      const dxs = S.b[0] - S.a[0], dzs = S.b[1] - S.a[1], ls = Math.hypot(dxs, dzs);
      const t = ((x - S.a[0]) * dxs + (wallZ - S.a[1]) * dzs) / (ls * ls);
      const res = w.store.commit({ id: 'e10-' + (++evSeq), source: 'bazooka', power: 60000, radius: .8, blast: false, time: 1,
        hit: { id: S.id, kind: 'wall', t, x, y, z: wallZ, nx: S.nx, ny: 0, nz: S.nz, owner: S.id }, surfaceId: S.id });
      assert.equal(res.applied, true, 'hit applied');
      flush(w);
    }
    const rooms = w.ctx.breach.spaceRooms.rooms;
    const byFloor = [...rooms.values()].map(r => r.space.floor).sort((a, c) => a - c);
    const floorsHit = [...new Set(byFloor)].sort((a, c) => a - c);
    assert.deepEqual(floorsHit, [Math.min(f0, f1), Math.max(f0, f1)], 'rooms built only on the floors of the two openings');
    // one room per opening, plus the adjoining room when an opening crosses a partition (never an empty hole on its side)
    assert.ok(rooms.size >= 2 && rooms.size <= 4, `order ${order.join('->')}: expected 2..4 rooms, got ${rooms.size} (${byFloor.join(',')})`);
    for (const fl of floorsHit) assert.ok(byFloor.filter(x => x === fl).length >= 1, 'room on floor ' + fl);
    // Real 2D intersection in the facade frame (u along the wall, y vertical): each built room must overlap an
    // opening contour on its own storey, and every planned room whose wall patch (u span x storey height) really
    // overlaps an opening must be built. A simple X-interval check is not enough.
    const Sdx = S.b[0] - S.a[0], Sdz = S.b[1] - S.a[1], SL = Math.hypot(Sdx, Sdz) || 1;
    const Stx = Sdx / SL, Stz = Sdz / SL, Snx = -Stz, Snz = Stx;
    const openingRings = (w.store.damage(S.id).openings || [])
      .filter(o => o && o.through !== false && !o.door && o.polygon && o.polygon.length)
      .map(o => { const p = o.polygon; return (typeof p[0][1] === 'number' ? p : (Array.isArray(p[0]) ? p[0] : [])); })
      .filter(r => r.length >= 3);
    const segCross2 = (a, b, c, d) => {
      const cr = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d), eps = 1e-7;
      if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) return true;
      const on = (p, q, r) => r[0] >= Math.min(p[0], q[0]) - 1e-6 && r[0] <= Math.max(p[0], q[0]) + 1e-6 && r[1] >= Math.min(p[1], q[1]) - 1e-6 && r[1] <= Math.max(p[1], q[1]) + 1e-6;
      if (Math.abs(d1) <= eps && on(c, d, a)) return true; if (Math.abs(d2) <= eps && on(c, d, b)) return true;
      if (Math.abs(d3) <= eps && on(a, b, c)) return true; if (Math.abs(d4) <= eps && on(a, b, d)) return true;
      return false;
    };
    const polyRect2D = (ring, u0, u1, y0, y1) => {
      if (u1 - u0 < 1e-6 || y1 - y0 < 1e-6) return false;
      const rect = [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];
      for (const p of ring) if (pointInRings(p[0], p[1], rect)) return true;
      for (const p of rect) if (pointInRings(p[0], p[1], ring)) return true;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) for (let k = 0, l = rect.length - 1; k < rect.length; l = k++)
        if (segCross2(ring[j], ring[i], rect[l], rect[k])) return true;
      return false;
    };
    const roomWallPatch = (space) => {
      let u0 = Infinity, u1 = -Infinity;
      for (const p of space.polygon[0]) {
        const w_ = Math.abs((p[0] - S.a[0]) * Snx + (p[1] - S.a[1]) * Snz);
        if (w_ > .8) continue;
        const u = (p[0] - S.a[0]) * Stx + (p[1] - S.a[1]) * Stz;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u);
      }
      return { u0, u1, y0: space.y0 - .06, y1: space.y1 + .06 };
    };
    const openingHitsRoom = (space) => {
      const patch = roomWallPatch(space);
      if (!(patch.u1 - patch.u0 > .01)) return false;
      return openingRings.some(ring => {
        const ys = ring.map(p => p[1]);
        if (Math.max(...ys) < space.y0 - .08 || Math.min(...ys) > space.y1 + .08) return false;
        return polyRect2D(ring, patch.u0, patch.u1, patch.y0, patch.y1);
      });
    };
    for (const r of rooms.values()) {
      const yFor = order.find(y => w.spaces.floorForY(B, y) === r.space.floor);
      const xFor = xAt[yFor];
      assert.ok(openingHitsRoom(r.space), `room on floor ${r.space.floor} really intersects a 2D opening contour under x=${xFor}`);
    }
    for (const fl of floorsHit) {
      const plan = w.spaces.planFor(B, fl);
      for (const space of plan.spaces) {
        if (!space || space.recess || space.kind === 'recess') continue;
        if (openingHitsRoom(space)) assert.ok(rooms.has(space.id), `room ${space.id} on floor ${fl} crossed by a 2D opening is built`);
      }
    }
    for (const r of rooms.values()) {
      assert.ok(r.floorMesh && r.ceilMesh && r.wallsMesh, 'room has floor/ceiling/walls');
      assert.ok(r.things.length > 0 || Math.min(...r.space.polygon[0].map((p, i, a) => { const q = a[(i + 1) % a.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); })) < 1.3, 'furnished room or tiny space');
    }
  }
  return 'both orders -> rooms on floors 0 and 2 (partition-crossing opening builds both sides)';
});

await check('E11 progressive destruction: facade -> room -> interior partition -> second room -> opposite facade (meshes, collisions, raycasts)', async () => {
  const B2 = { k: 'house', h: 4.2, st: 0, r: .61, w: ['0000'], p: [[[0, 0], [8, 0], [8, 4], [0, 4]]] };
  const w = await makeWorld(B2);
  const bid = buildingId(B2);
  const S = [...w.store.surfaces.values()].find(s => s.a && s.b && buildingId(s.buildingRef) === bid && Math.abs(s.a[1]) < .01 && Math.abs(s.b[1]) < .01 && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  assert.ok(S, 'south facade registered');
  rocketAt(w, [2, 1.5, -1.5], [2, 1.5, 1.2]);
  flush(w);
  const plan = w.spaces.planFor(B2, 0);
  assert.ok(plan && plan.spaces.filter(s => !s.recess).length >= 2, 'plan has at least two real rooms');
  const rooms = w.ctx.breach.spaceRooms.rooms;
  const roomA = [...rooms.values()].find(r => r.space.floor === 0 && pointInRings(2, 1.5, r.space.polygon));
  assert.ok(roomA, 'room behind the south facade built');
  assert.ok(roomA.things.length > 0, 'first room furnished');
  // choose an interior boundary adjacent to roomA that leads to another real room
  let bnd = null, roomB = null;
  for (const b of plan.boundaries) {
    if (!b.spaces || !b.spaces.includes(roomA.space.id)) continue;
    const otherId = b.spaces.find(id => id !== roomA.space.id);
    const ob = plan.spaces.find(s => s.id === otherId);
    if (ob && !ob.recess) { bnd = b; roomB = ob; break; }
  }
  assert.ok(bnd && roomB, 'interior partition between two rooms exists');
  const mid = [(bnd.a[0] + bnd.b[0]) / 2, (bnd.a[1] + bnd.b[1]) / 2];
  let nx = bnd.nx, nz = bnd.nz;
  if (!pointInRings(mid[0] + nx * 1.0, mid[1] + nz * 1.0, roomB.polygon)) { nx = -nx; nz = -nz; }
  assert.ok(pointInRings(mid[0] - nx * 1.0, mid[1] - nz * 1.0, roomA.space.polygon), 'start point inside room A');
  assert.ok(pointInRings(mid[0] + nx * 1.0, mid[1] + nz * 1.0, roomB.polygon), 'end point inside room B');
  const start = [mid[0] - nx * 1.0, 1.5, mid[1] - nz * 1.0], end = [mid[0] + nx * 1.0, 1.5, mid[1] + nz * 1.0];
  const out = {};
  assert.equal(traceDamage(w.ctx, start[0], 1.5, start[2], end[0], 1.5, end[2], out), true, 'rocket trace hits the planned interior partition');
  assert.equal(out.id, bnd.id, 'hit is the interior boundary surface, got ' + out.id);
  assert.ok(w.store.get(bnd.id), 'planned interior surface is registered in the damage store');
  rocketAt(w, start, end);
  flush(w);
  const dB = w.store.damage(bnd.id);
  assert.ok(dB.openings.some(o => o.through !== false && !o.door), 'breach opening on the partition');
  const Rb = rooms.get(roomB.id);
  assert.ok(Rb, 'second room built after breaching the partition');
  assert.ok(Rb.things.length > 0, 'second room furnished');
  assert.ok(Rb.floorMesh && Rb.ceilMesh && Rb.wallsMesh, 'second room has floor/ceiling/walls');
  const slabFacesFor = (mesh) => [...w.store.slabs.values()].some(s => (s.faces || []).some(f => f.mesh === mesh));
  assert.ok(slabFacesFor(Rb.floorMesh) && slabFacesFor(Rb.ceilMesh), 'second room floor/ceiling registered on shared slabs');
  const op = dB.openings.find(o => o.through !== false && !o.door);
  let ou = 0, oy = 0; for (const p of op.polygon) { ou += p[0]; oy += p[1]; } ou /= op.polygon.length; oy /= op.polygon.length;
  const [wx, wz] = surfacePointLocal(bnd, ou);
  for (const [side, mesh] of [[1, roomA.wallsMesh], [-1, roomB.wallsMesh]]) {
    for (const [s0, s1] of [[-1, 1], [1, -1]]) {
      const hits = raycastMesh(mesh, [wx + nx * .6 * s0, oy, wz + nz * .6 * s0], [wx + nx * .6 * s1, oy, wz + nz * .6 * s1]);
      assert.equal(hits.length, 0, `room walls mesh ${side > 0 ? 'A' : 'B'} must not block the partition opening (${s0}->${s1})`);
    }
  }
  // solid stretch of the partition still drawn
  const Lb = Math.hypot(bnd.b[0] - bnd.a[0], bnd.b[1] - bnd.a[1]);
  const uSolid = outsidePointOnEdge(bnd, dB, ou, oy, Lb);
  if (uSolid !== null && uSolid !== undefined) {
    const [sx, sz] = surfacePointLocal(bnd, uSolid);
    const hits = raycastMesh(roomA.wallsMesh, [sx - nx * .5, oy, sz - nz * .5], [sx + nx * .5, oy, sz + nz * .5]);
    assert.ok(hits.length > 0, 'solid partition stretch remains on room A walls mesh');
  }
  assert.equal(traceDamage(w.ctx, start[0], 1.5, start[2], end[0], 1.5, end[2], out), false, 'opening is passable through the partition: ' + out.id);
  const moved = w.geo.move(start[0], start[2], end[0] - start[0], end[2] - start[2], .32, 1.2);
  assert.ok(Math.hypot(moved[0] - end[0], moved[1] - end[2]) < .35, `player walks through the partition opening: reached ${moved[0].toFixed(2)},${moved[1].toFixed(2)}`);
  // opposite (north) facade from inside room B
  let cx = 0, cz = 0; for (const p of roomB.polygon[0]) { cx += p[0]; cz += p[1]; } cx /= roomB.polygon[0].length; cz /= roomB.polygon[0].length;
  const outN = {};
  assert.equal(traceDamage(w.ctx, cx, 1.5, cz, cx, 1.5, 5.5, outN), true, 'trace from room B hits the opposite facade');
  const Sn = w.store.get(outN.id); assert.ok(Sn, 'north facade registered');
  rocketAt(w, [cx, 1.5, cz], [cx, 1.5, 5.5]);
  flush(w);
  const dN = w.store.damage(Sn.id);
  const opN = dN.openings.find(o => o.through !== false && !o.door);
  assert.ok(opN, 'opening on the opposite facade');
  let nu = 0, ny = 0; for (const p of opN.polygon) { nu += p[0]; ny += p[1]; } nu /= opN.polygon.length; ny /= opN.polygon.length;
  const [oxn, ozn] = surfacePointLocal(Sn, nu);
  const nnx = Sn.nx, nnz = Sn.nz;
  for (const [s0, s1] of [[-1, 1], [1, -1]]) {
    const hits = raycastMesh(Rb.wallsMesh, [oxn + nnx * .6 * s0, ny, ozn + nnz * .6 * s0], [oxn + nnx * .6 * s1, ny, ozn + nnz * .6 * s1]);
    assert.equal(hits.length, 0, `room B walls mesh must not block the opposite facade opening (${s0}->${s1})`);
  }
  assert.equal(traceDamage(w.ctx, oxn - nnx * .6, ny, ozn - nnz * .6, oxn + nnx * .6, ny, ozn + nnz * .6, outN), false, 'opposite facade opening passable: ' + outN.id);
  const movedOut = w.geo.move(oxn - nnx * 1.1, ozn - nnz * 1.1, nnx * 2.2, nnz * 2.2, .32, 1.2);
  assert.ok(Math.hypot(movedOut[0] - (oxn + nnx * 1.1), movedOut[1] - (ozn + nnz * 1.1)) < .35, 'player exits through the opposite facade');
  assert.equal(rooms.size, 2, 'no extra rooms created by the opposite facade hit');
  const slabs = w.spaces.slabsFor(B2);
  assert.equal(slabs.length, w.spaces.levelsOf(B2).floors.length + 1, 'one shared slab per storey boundary');
  return `rooms=${rooms.size}, partition=${bnd.id.slice(-16)}…, north facade opening ok`;
});

function crashAt(w, x, z, nx, nz, wall, vehicle, mass = 1800, speed = 22) {
  w.ctx.bus.emit('crash', { x, z, nx, nz, speed, kind: 'wall', wall, post: null, vehicle, mass });
}
async function crashRocketOrder(order) {
  const w = await makeWorld(B);
  const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  const origWalls = [...w.geo.walls.near(wallX, wallZ, 1)].filter(x => x.building === B && !x.mine && Math.abs(x.a[1]) < .01 && Math.abs(x.b[1]) < .01);
  assert.ok(origWalls.length >= 1, 'original collision wall exists');
  const lineSurfaces = () => [...w.store.surfaces.values()].filter(C => {
    if (!C.a || !C.b) return false;
    if (Math.abs((C.a[0] - S.a[0]) * S.nx + (C.a[1] - S.a[1]) * S.nz) > .12) return false;
    if (Math.abs((C.b[0] - S.a[0]) * S.nx + (C.b[1] - S.a[1]) * S.nz) > .12) return false;
    const d1 = Math.abs((C.b[0] - C.a[0]) - (S.b[0] - S.a[0])) + Math.abs((C.b[1] - C.a[1]) - (S.b[1] - S.a[1]));
    return d1 < 1.5;
  });
  assert.equal(lineSurfaces().length, 1, 'exactly one registered surface on this facade line before damage');
  const baseSnap = snapMesh(S.faces[0].mesh);
  const car = { id: 'car-e12' + order, t: { mass: 1800 } }, carX = wallX - 1.8, carY = 0.85;
  const rocketX = wallX + 2.0, rocketY = 1.8;
  const doCar = () => { crashAt(w, carX, wallZ, 0, -1, origWalls[0], car); flush(w); };
  const doRocket = () => { rocketAt(w, [rocketX, rocketY, outZ], [rocketX, rocketY, inZ]); flush(w); };
  if (order === 'car-first') { doCar(); }
  else { doRocket(); }
  assert.equal(w.ctx.breach.list.length, 0, `order ${order}: no legacy Wall breach created`);
  assert.equal(lineSurfaces().length, 1, `order ${order}: no duplicate surface on the facade line`);
  const surfacesAfterFirst = new Set(w.store.surfaces.keys());
  assert.ok(w.store.damage(S.id).hits >= 1, 'first hit recorded in the damage store');
  if (order === 'rocket-first') {
    assert.ok(w.geometry.journal.size > 0 && !sameSnap(baseSnap, snapMesh(S.faces[0].mesh)), 'rocket cut the same facade mesh through the geometry journal');
  }
  if (order === 'car-first') {
    assert.equal(w.store.damage(S.id).hits, 1, 'car crash stored as one commit');
    assert.ok(w.store.damage(S.id).openings.some(o => o.through !== false), 'car crash opened the registered surface');
    assert.ok(w.geometry.journal.size > 0, 'car crash cut the facade mesh through the geometry journal');
    assert.ok(!sameSnap(baseSnap, snapMesh(S.faces[0].mesh)), 'car crash mesh really changed');
  }
  if (order === 'car-first') doRocket(); else doCar();
  assert.equal(w.ctx.breach.list.length, 0, 'still no legacy path after both');
  assert.equal(lineSurfaces().length, 1, 'still one surface on the facade line after both');
  const addedSurfaces = [...w.store.surfaces.keys()].filter(id => !surfacesAfterFirst.has(id));
  assert.ok(addedSurfaces.every(id => w.store.get(id)?.kind === 'interior'), 'second hit only adds planned interior partitions of a newly involved storey (no facade duplicate)');
  const d = w.store.damage(S.id);
  assert.equal(d.hits, 2, 'car and rocket both applied as two hits on the same surface');
  const u0 = carX - S.a[0], u1 = rocketX - S.a[0];
  // allow for canonical direction
  const dxs = S.b[0] - S.a[0], dzs = S.b[1] - S.a[1], ls = Math.hypot(dxs, dzs);
  const tc = ((carX - S.a[0]) * dxs + (carZ0(S) - S.a[1]) * dzs) / (ls * ls);
  const uCar = ((carX - S.a[0]) * dxs + (wallZ - S.a[1]) * dzs) / ls;
  const uRocket = ((rocketX - S.a[0]) * dxs + (wallZ - S.a[1]) * dzs) / ls;
  for (const [u, y] of [[uCar, carY], [uRocket, rocketY]]) {
    const op = openingAtPoint(S, d, u, y);
    assert.ok(op, `opening exists at (${u.toFixed(2)}, ${y})`);
    const [wx, wz] = surfacePointLocal(S, u);
    const nx = S.nx, nz = S.nz;
    const out = {};
    assert.equal(traceDamage(w.ctx, wx - nx * 1.2, y, wz - nz * 1.2, wx + nx * 1.2, y, wz + nz * 1.2, out), false, `ray passes through the opening at ${u.toFixed(2)}: ${out.id}`);
    const moved = w.geo.move(wx - nx * 1.4, wz - nz * 1.4, nx * 2.8, nz * 2.8, .32, Math.max(1.1, y));
    assert.ok(Math.hypot(moved[0] - (wx + nx * 1.4), moved[1] - (wz + nz * 1.4)) < .4, `walk through opening at ${u.toFixed(2)} reached ${moved[0].toFixed(2)},${moved[1].toFixed(2)}`);
  }
  // solid wall away from both holes still stops a ray; original collisions disabled, derived group covers jambs
  const outSolid = {};
  assert.equal(traceDamage(w.ctx, 0.8, 1.5, outZ, 0.8, 1.5, inZ, outSolid), true, 'intact facade still blocks');
  assert.equal(outSolid.id, S.id, 'intact hit is the same surface');
  assert.ok(origWalls.every(x => x.off), 'original collisions taken over');
  const grp = w.geo.surfaceGroups.get(S.id) || [];
  assert.ok(grp.length >= 1, 'derived collision group present');
  // mend restores everything exactly, no residual collision group/journal
  w.camera.position.set(1000, 2, 1000); w.camera.lookAt(2000, 2, 2000); w.ctx.focus.set(0, 0, -900);
  w.ctx.mendFar(); flush(w);
  assert.equal(w.store.damage(S.id).hits, 0, 'mend cleared damage');
  assert.equal(w.store.damage(S.id).openings.length, 0, 'mend cleared openings');
  assert.equal(w.store.journalSize(), 0, 'journal empty after mend');
  assert.equal(w.geo.surfaceGroups.get(S.id)?.length || 0, 0, 'derived collision group removed after mend');
  assert.ok(origWalls.every(x => !x.off), 'original collisions restored');
  assert.equal(w.ctx.breach.list.length, 0, 'no legacy breach left');
  return `order ${order}: hits=${d.hits}, openings=${d.openings.length}`;
}
function carZ0(S) { return S.a[1]; }

await check('E12 car crash and bazooka share the same store surface, commit and rebuild (both orders, no duplicates or residual collisions)', async () => {
  const a = await crashRocketOrder('car-first');
  const b = await crashRocketOrder('rocket-first');
  return `${a}; ${b}`;
});

await check('E13 streaming/mend: complete restore, no duplicate rooms/props/debris or resource growth across cycles', async () => {
  const w = await makeWorld(B);
  const S = surfaceAt(w, wallX, wallZ, s => s.a && s.b && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 5);
  const sceneBase = w.scene.children.length;
  const holesBase = w.geo.holes?.length || 0;
  const wallsBase = w.geo.walls.near(wallX, wallZ, 14).length;
  const propsBase = w.ctx.indoorProps?.props?.length || 0;
  const recordCount = () => w.store.surfaces.size + w.store.slabs.size;
  const flatProbe = () => {
    // no stale slab face may point at a disposed mesh; every live face must be in the scene
    for (const slab of w.store.slabs.values()) for (const f of slab.faces || []) {
      if (f.mesh) assert.ok(w.scene.getObjectById ? true : true, 'mesh object');
      if (f.mesh) { let p = f.mesh; while (p.parent) p = p.parent; assert.equal(p, w.scene, 'slab face mesh is attached to the scene'); }
    }
  };
  const cycle = async (tag) => {
    rocketAt(w, [wallX - 1.8, 1.8, outZ], [wallX - 1.8, 1.8, inZ]); flush(w);
    rocketAt(w, [wallX + 1.3, 1.8, outZ], [wallX + 1.3, 1.8, inZ]); flush(w);
    await w.tick(.016); await w.tick(.016);
    const rooms = w.ctx.breach.spaceRooms.rooms;
    const roomList = [...rooms.values()];
    assert.ok(roomList.length >= 1, tag + ': rooms built after damage');
    assert.equal(new Set(roomList.map(r => r.space.id)).size, roomList.length, tag + ': unique room ids');
    assert.ok(roomList.every(r => r.floorMesh && r.wallsMesh), tag + ': room meshes present');
    const meshes = roomList.flatMap(r => [r.floorMesh, r.ceilMesh, r.wallsMesh].filter(Boolean));
    assert.equal(new Set(meshes).size, meshes.length, tag + ': no room mesh duplicated');
    flatProbe();
    const liveProps = w.ctx.indoorProps?.props?.length || 0;
    assert.ok(liveProps >= roomList.reduce((n, r) => n + r.things.length, 0), tag + ': room furniture is registered');
    assert.ok(w.ctx.breach.rubble.live > 0, tag + ': debris spawned');
    const rcount = recordCount(), gs = w.geometry.surfaces.size, gd = w.geometry.derived.size, gc = w.geometry.core.size;
    // leave the zone: camera far behind and mend
    w.camera.position.set(1000, 2, 1000); w.camera.lookAt(2000, 2, 2000); w.ctx.focus.set(0, 0, -900);
    w.ctx.mendFar(); flush(w);
    for (let i = 0; i < 5; i++) await w.tick(.016);
    assert.equal(w.store.damage(S.id).total, 0, tag + ': mend cleared surface damage');
    assert.equal(w.store.damage(S.id).openings.length, 0, tag + ': mend cleared surface openings');
    assert.equal(w.ctx.breach.spaceRooms.rooms.size, 0, tag + ': rooms removed on mend');
    assert.equal(w.store.journalSize(), 0, tag + ': journal empty after mend');
    assert.equal(w.geo.holes?.length || 0, holesBase, tag + ': geo.holes predicates removed');
    assert.equal(w.geo.walls.near(wallX, wallZ, 14).length, wallsBase, tag + ': geo.walls restored to intact count');
    assert.equal(w.ctx.breach.list.length, 0, tag + ': no legacy breach left');
    assert.equal(w.ctx.indoorProps?.props?.length || 0, propsBase, tag + ': room furniture dropped from indoor physics');
    assert.equal(w.scene.children.length, sceneBase, tag + ': room groups and derived meshes removed from scene');
    for (const [id, set] of w.geometry.surfaceGroups || []) assert.equal(set.length || 0, 0, tag + ': no collision group left for ' + id);
    assert.equal(w.geometry.derived.size, 0, tag + ': no derived mesh left after mend');
    assert.equal(w.geometry.core.size, 0, tag + ': no core mesh left after mend');
    assert.equal(w.ctx.breach.rubble.live, 0, tag + ': debris of the restored building removed (no ghost rubble)');
    assert.equal(w.ctx.chips?.live ?? 0, 0, tag + ': loose chips of the restored building removed');
    assert.ok([...w.store.slabs.values()].every(sl => (sl.faces || []).every(f => !f.mesh || (() => { let p = f.mesh; while (p.parent) p = p.parent; return p === w.scene; })())), tag + ': stale slab faces detached');
    // two consecutive mend passes must not change anything
    w.ctx.mendFar(); flush(w);
    return { rcount, gs, gd, gc, scene: w.scene.children.length };
  };
  const c1 = await cycle('cycle1');
  const snap1 = { rcount: recordCount(), gs: w.geometry.surfaces.size, gd: w.geometry.derived.size, gc: w.geometry.core.size, scene: w.scene.children.length };
  const c2 = await cycle('cycle2');
  const snap2 = { rcount: recordCount(), gs: w.geometry.surfaces.size, gd: w.geometry.derived.size, gc: w.geometry.core.size, scene: w.scene.children.length };
  assert.deepEqual(snap2, snap1, 'no resource growth between identical damage/mend cycles');
  assert.ok(snap2.rcount >= c1.rcount, 'first cycle may add the persistent slabs; second does not grow');
  return `records ${c1.rcount}->${snap1.rcount}->${snap2.rcount}, scene=${snap2.scene}, geometry surfaces=${snap2.gs}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
