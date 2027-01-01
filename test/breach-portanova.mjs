// Via Portanova regression: interior rooms must stay a continuous enclosed world after oblique holes cross several
// rooms, after repeated blows/rebuilds and on both sides of a shared slab. No sky/exterior is visible from a room
// unless the ray really passes through an opened hole (slab, roof or facade); perimeter walls and openings stay
// coherent, planned doors open/destroy with the room beyond built and furnished, and restore brings everything back.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import fs from 'node:fs';

const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('../vendor/three.module.js', import.meta.url), ctx); return next(spec, ctx); } });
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
const { createSpaces, buildingId, pointInRings, polygonArea } = await import('../lib/breach-spaces.js');
const { add: addBuildings } = await import('../layers/buildings.js');
const { add: addBreach } = await import('../layers/breach.js');
const { OUTER } = await import('../lib/breach-room.js');

const results = [];
const check = async (name, fn) => {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); }
  catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 5).join(' | ')); }
};
const run = (name, fn) => check(name, fn);

function busStub() { const map = new Map(); return { on(t, fn) { let l = map.get(t); if (!l) map.set(t, l = []); l.push(fn); }, emit(t, d) { const l = map.get(t); if (l) for (const fn of l) fn(d); } }; }
async function makeWorld(buildings) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera); camera.position.set(0, 1.7, 20);
  const geo = new Geo(); floors(geo); geo.height = () => 0; geo.add(buildings, [], []);
  const uniforms = { uNight: { value: 0 }, uHour: { value: 12 } };
  const ctx = { scene, camera, geo, uniforms, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } }, far: [], bus: busStub(), actions: [], data: { buildings: [] },
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0, floor: 0 }, focus: new THREE.Vector3(0, 0, 0), physics: null, reflect: null };
  ctx.audio ||= { play() {} }; ctx.craters ||= { make: () => null }; ctx.graffiti ||= { scrape() {}, strip() {} };
  ctx.towers ||= { probe: () => undefined, hit() {} }; ctx.traffic ||= { driving: { v: null }, wake: v => v };
  ctx.movers ||= { near: (x, z, r, out = []) => { out.length = 0; return out; } };
  ctx.people ||= { list: [], panic() {}, wake() {}, wakeLight() {} }; ctx.fx ||= { smoke() {}, explode() {} };
  ctx.fire ||= { blast() {}, scar() {} };
  await addBuildings(ctx);
  const store = damageStore(ctx), geometry = ctx.breachGeometry, spaces = ctx.spaces;
  const tile = { b: buildings.slice(), s: [], a: [], t: [] }, group = new THREE.Group(), e = { cells: new Map() };
  for (const fn of ctx.detail.pushed) { const it = fn(tile, group, e); let r; while (!(r = it.next()).done) {} }
  scene.add(group); ctx.tileGroup = group;
  ctx.tick = await addBreach(ctx); ctx.tick ||= () => {};
  return { ctx, store, geometry, spaces, scene, camera, geo, tick: ctx.tick, group, buildings };
}
function drain(w, max = 4000) {
  let n = 0;
  while ((w.store.pending() > 0 || n < 6) && n++ < max) {
    w.tick(.016); w.store.update();
    if (w.store.pending() === 0 && n >= 6) break;
  }
}

// ---- independent polygon helpers used by the assertions -------------------------------------
function ringsOf(poly) {
  if (!Array.isArray(poly) || !poly.length) return [];
  if (typeof poly[0]?.[0] === 'number') return [poly];
  if (Array.isArray(poly[0]) && Array.isArray(poly[0][0]) && typeof poly[0][0][0] === 'number') return poly.filter(r => r && r.length >= 3);
  return [];
}
function segX(a, b, c, d) {
  const cr = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d), eps = 1e-7;
  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) return true;
  const on = (p, q, r) => r[0] >= Math.min(p[0], q[0]) - 1e-6 && r[0] <= Math.max(p[0], q[0]) + 1e-6 && r[1] >= Math.min(p[1], q[1]) - 1e-6 && r[1] <= Math.max(p[1], q[1]) + 1e-6;
  if (Math.abs(d1) <= eps && on(c, d, a)) return true; if (Math.abs(d2) <= eps && on(c, d, b)) return true;
  if (Math.abs(d3) <= eps && on(a, b, c)) return true; if (Math.abs(d4) <= eps && on(a, b, d)) return true;
  return false;
}
function polysOverlap(A, B) {
  const ra = ringsOf(A), rb = ringsOf(B); if (!ra.length || !rb.length) return false;
  for (const a of ra) for (const b of rb) {
    for (const p of a) if (pointInRings(p[0], p[1], b)) return true;
    for (const p of b) if (pointInRings(p[0], p[1], a)) return true;
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) for (let k = 0, l = b.length - 1; k < b.length; l = k++) if (segX(a[j], a[i], b[l], b[k])) return true;
  }
  return false;
}
function centroid(ring) { let x = 0, z = 0; for (const p of ring) { x += p[0]; z += p[1]; } return [x / ring.length, z / ring.length]; }
function oldSlabHit(space, hole) {
  const sp = space.polygon;
  for (const p of hole) if (pointInRings(p[0], p[1], sp)) return true;
  const c = centroid(hole); if (pointInRings(c[0], c[1], sp)) return true;
  const o = sp[0] || [], sc = centroid(o); if (o.length && pointInRings(sc[0], sc[1], hole)) return true;
  return false;
}
function clipHalf(ring, axis, val, keepLess) {
  const out = [], inside = p => keepLess ? p[axis] <= val : p[axis] >= val;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i], ia = inside(a), ib = inside(b);
    if (ia !== ib) { const t = (val - a[axis]) / (b[axis] - a[axis]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    if (ib) out.push([b[0], b[1]]);
  }
  return out;
}
function clipRect(ring, x0, x1, z0, z1) {
  let r = clipHalf(ring, 0, x0, false); if (r.length < 3) return [];
  r = clipHalf(r, 0, x1, true); if (r.length < 3) return [];
  r = clipHalf(r, 1, z0, false); if (r.length < 3) return [];
  r = clipHalf(r, 1, z1, true); return r;
}
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// A thin oblique strip clipped to the building footprint. Legacy syncSlab missed rooms crossed through their edges.
function findStrip(b, spaces) {
  const footprint = b.p[0];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of footprint) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = Math.hypot(x1 - x0, z1 - z0);
  const p0 = spaces.planFor(b, 0), p1 = spaces.planFor(b, 1);
  let best = null;
  for (const ang of [.18, .32, .47, .63, .78, .95, 1.12, 1.31]) for (const off of [-2.4, -1.8, -1.2, -.6, 0, .6, 1.2, 1.8, 2.4]) for (const width of [.22, .16]) {
    const ca = Math.cos(ang), sa = Math.sin(ang), nx = -sa, nz = ca;
    const ox = cx + nx * off, oz = cz + nz * off;
    const raw = [[ox - ca * R, oz - sa * R], [ox + ca * R, oz + sa * R], [ox + ca * R + nx * width, oz + sa * R + nz * width], [ox - ca * R + nx * width, oz - sa * R + nz * width]];
    const poly = clipRect(raw, x0 + .15, x1 - .15, z0 + .15, z1 - .15);
    if (poly.length < 4 || Math.abs(polygonArea(poly)) < 1.2) continue;
    let miss0 = 0, hit0 = 0, miss1 = 0, hit1 = 0;
    for (const s of p0.spaces) if (!s.recess && polysOverlap(s.polygon, poly)) { hit0++; if (!oldSlabHit(s, poly)) miss0++; }
    for (const s of p1.spaces) if (!s.recess && polysOverlap(s.polygon, poly)) { hit1++; if (!oldSlabHit(s, poly)) miss1++; }
    if (hit0 >= 2 && hit1 >= 2 && miss0 >= 1 && miss1 >= 1) {
      const score = hit0 + hit1 + miss0 + miss1;
      if (!best || score > best.score) best = { poly, hit0, hit1, miss0, miss1, score, ang, off, width };
    }
  }
  return best;
}

function roomsOf(w, b) {
  const bid = buildingId(b);
  return [...w.ctx.breach.spaceRooms.rooms.values()].filter(r => buildingId(r.space) === bid || r.building === bid);
}
// All visible meshes of the generated rooms (walls, floors, ceilings and their cut derived meshes).
function roomMeshes(w, b) {
  const out = [];
  for (const r of roomsOf(w, b)) {
    if (!r.group) continue; r.group.updateMatrixWorld(true);
    const stuff = new Set(); r.stuff?.traverse(o => stuff.add(o));
    // shell only (floors, ceilings, walls and their cut derived meshes): furniture stays physical and is not "sky"
    r.group.traverse(o => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return;
      if (stuff.has(o) && o !== r.floorMesh && o !== r.ceilMesh && o !== r.wallsMesh) return;
      if (o === r.floorMesh || o === r.ceilMesh || o === r.wallsMesh || o.userData?.breachDerived) out.push(o);
    });
  }
  return out;
}
function raycastMeshes(meshes, from, to, extra = []) {
  const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = dir.length(); if (len < 1e-5) return [];
  const rc = new THREE.Raycaster(new THREE.Vector3(...from), dir.normalize(), 0, len);
  return rc.intersectObjects(meshes.concat(extra), false).filter(h => h.object?.isMesh && h.distance > .02);
}
function slabMeshes(w, slabId) {
  const surf = w.geometry.surfaces.get(slabId);
  const out = [];
  if (surf) { for (const f of surf.faces || []) if (f.mesh) out.push(f.mesh); }
  const set = w.geometry.derived.get(slabId); if (set) for (const m of set) out.push(m);
  return out;
}
// A plan includes the thickness of the walls; a ray must start on the room side of that thickness.
function clearOfWalls(space, x, z) {
  if (!pointInRings(x, z, space.polygon)) return false;
  const margin = OUTER + .025;
  for (const ring of ringsOf(space.polygon)) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], length2 = dx * dx + dz * dz;
    const t = length2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / length2)) : 0;
    if (Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < margin) return false;
  }
  return true;
}
function roomAt(w, b, floor, x, z) {
  return roomsOf(w, b).find(r => r.space.floor === floor && pointInRings(x, z, r.space.polygon));
}
function findSurface(w, pred) { return [...w.store.surfaces.values()].find(s => s.a && s.b && pred(s)); }

const A = { k: 'house', h: 6.7, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [10, 0], [10, 8], [0, 8]]] };
function southA(w) { return findSurface(w, s => Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.abs(s.a[0]) < .02 && Math.abs(s.b[0] - 10) < .02); }

// ---------------------------------------------------------------------------------------------
await run('P1 oblique slab hole crossing several rooms builds and cuts every room on both floors', async () => {
  const w = await makeWorld([A]);
  const S = southA(w); assert.ok(S, 'south facade registered');
  const r0 = w.store.commit({ id: 'pt-facade', source: 'bazooka', power: 156000, radius: 1.5, blast: false, time: 1,
    hit: { id: S.id, kind: 'wall', t: .5, x: 5, y: 1.2, z: 0, nx: 0, ny: 0, nz: 1, owner: S.id } });
  assert.equal(r0.applied, true);
  drain(w);
  const plan0 = w.spaces.planFor(A, 0); assert.ok(plan0?.spaces?.length > 1, 'ground plan exists');
  w.spaces.ensureFloor(A, 1);
  const strip = findStrip(A, w.spaces);
  assert.ok(strip, 'an oblique strip intersecting several rooms with no vertex/centroid inside was found');
  assert.ok(strip.miss0 >= 1 && strip.miss1 >= 1, 'legacy containment tests miss rooms crossed by the strip');
  const slabs = w.spaces.slabsForBuilding(A);
  const slab1 = w.store.get(slabs[1].id) || slabs[1];
  const opened = w.store.addSlabHole(slab1.id, strip.poly);
  assert.equal(opened, true, 'slab hole registered in the real store');
  drain(w);
  const plan1 = w.spaces.planFor(A, 1);
  const expected = [];
  for (const [fl, plan] of [[0, plan0], [1, plan1]]) for (const s of plan.spaces) {
    if (s.recess || s.kind === 'recess') continue;
    if (!polysOverlap(s.polygon, strip.poly)) continue;
    const room = w.ctx.breach.spaceRooms.rooms.get(s.id);
    assert.ok(room, `room ${s.id} (floor ${fl}) crossed by the hole is built`);
    assert.ok(room.floorMesh && room.wallsMesh, `room ${s.id} has floor and walls`);
    assert.ok(room.ceilMesh, `room ${s.id} has ceiling`);
    assert.ok(room.things && room.things.length >= 1, `room ${s.id} is furnished (${room.things?.length})`);
    expected.push([fl, s.id, room]);
  }
  assert.ok(expected.filter(e => e[0] === 0).length >= 2 && expected.filter(e => e[0] === 1).length >= 2, 'both floors have several crossed rooms');
  const slabSurf = w.geometry.surfaces.get(slab1.id); assert.ok(slabSurf, 'geometry wrapped the slab');
  for (const [fl, id, room] of expected) {
    const wanted = fl === 0 ? room.ceilMesh : room.floorMesh;
    assert.ok(slabSurf.faces.some(f => f.mesh === wanted), `face of room ${id} is registered on the shared slab`);
  }
  // unique meshes on the slab record (no duplicate insertion after rebuilds)
  const meshSet = new Set(slabSurf.faces.map(f => f.mesh));
  assert.equal(meshSet.size, slabSurf.faces.length, 'no duplicate slab faces');
  // shared plan boundaries between two built rooms are drawn once (no coplanar double wall)
  const floor0Rooms = roomsOf(w, A).filter(r => r.space.floor === 0);
  let checkedPair = 0;
  for (let i = 0; i < floor0Rooms.length && checkedPair < 2; i++) for (let k = i + 1; k < floor0Rooms.length && checkedPair < 2; k++) {
    const ra = floor0Rooms[i], rb = floor0Rooms[k], pa = ra.space.polygon[0], pb = rb.space.polygon[0];
    let shared = null;
    for (let e = 0; e < pa.length && !shared; e++) {
      const a0 = pa[e], a1 = pa[(e + 1) % pa.length];
      for (let f = 0; f < pb.length && !shared; f++) {
        const b0 = pb[f], b1 = pb[(f + 1) % pb.length];
        if ((Math.hypot(a0[0] - b0[0], a0[1] - b0[1]) < .03 && Math.hypot(a1[0] - b1[0], a1[1] - b1[1]) < .03) ||
            (Math.hypot(a0[0] - b1[0], a0[1] - b1[1]) < .03 && Math.hypot(a1[0] - b0[0], a1[1] - b0[1]) < .03)) shared = [a0, a1];
      }
    }
    if (!shared) continue;
    const [a0, a1] = shared, mx = (a0[0] + a1[0]) / 2, mz = (a0[1] + a1[1]) / 2;
    const dx = a1[0] - a0[0], dz = a1[1] - a0[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    const ca = centroid(ra.space.polygon[0]), cb = centroid(rb.space.polygon[0]);
    const sideA = (ca[0] - mx) * nx + (ca[1] - mz) * nz >= 0 ? 1 : -1;
    const from = [mx + nx * sideA * .32, 2.72, mz + nz * sideA * .32], to = [mx - nx * sideA * .32, 2.72, mz - nz * sideA * .32];
    if (!pointInRings(from[0], from[2], ra.space.polygon) || !pointInRings(to[0], to[2], rb.space.polygon)) continue;
    const hits = raycastMeshes(roomMeshes(w, A).filter(m => m === ra.wallsMesh || m === rb.wallsMesh), from, to);
    assert.ok(hits.length === 2 && hits[1].distance - hits[0].distance > .05, `shared wall between ${ra.space.id} and ${rb.space.id} is one wall with two faces, not coplanar (hits=${hits.length})`);
    checkedPair++;
  }
  assert.ok(checkedPair >= 1, 'checked at least one shared boundary between built rooms');
  // vertical ray through the hole from the lower room: must reach the upper room ceiling, never the sky
  let probe = null;
  const insideWithMargin = (x, z, m) => pointInRings(x, z, strip.poly) && pointInRings(x + m, z, strip.poly) && pointInRings(x - m, z, strip.poly) && pointInRings(x, z + m, strip.poly) && pointInRings(x, z - m, strip.poly);
  for (let x = .25; x < 9.75 && !probe; x += .1) for (let z = .25; z < 7.75 && !probe; z += .1) {
    if (!insideWithMargin(x, z, .085)) continue;
    const low = roomAt(w, A, 0, x, z), up = roomAt(w, A, 1, x, z);
    if (low && up && clearOfWalls(low.space, x, z) && clearOfWalls(up.space, x, z)) probe = { x, z, low, up };
  }
  assert.ok(probe, 'a point of the hole lies in rooms on both floors');
  const meshes = roomMeshes(w, A);
  const extra = slabMeshes(w, slab1.id);
  const vertHits = raycastMeshes(meshes, [probe.x, probe.low.floorY + 1.2, probe.z], [probe.x, probe.up.ceilY + .8, probe.z], extra);
  assert.ok(vertHits.length > 0, 'vertical ray through the hole hits the upper storey surface');
  assert.ok(vertHits[0].point.y > probe.up.floorY + 1.2, `first hit is upstairs (y=${vertHits[0].point.y.toFixed(2)}, slab top=${slab1.y1.toFixed(2)})`);
  assert.ok(vertHits[0].point.y >= probe.up.ceilY - .3, 'it actually stops at the upper ceiling, not at a missing floor');
  // rays from inside lower room NOT crossing the hole always meet the lower ceiling (no leaks through intact slabs)
  const lowRoom = probe.low;
  let lcx = 0, lcz = 0; for (const p of lowRoom.space.polygon[0]) { lcx += p[0]; lcz += p[1]; } lcx /= lowRoom.space.polygon[0].length; lcz /= lowRoom.space.polygon[0].length;
  // choose an intact point inside this room (outside the strip)
  let ix = lcx, iz = lcz;
  if (pointInRings(ix, iz, strip.poly)) { for (const p of lowRoom.space.polygon[0]) { if (!pointInRings(p[0], p[1], strip.poly) && pointInRings((p[0] + lcx) / 2, (p[1] + lcz) / 2, lowRoom.space.polygon)) { ix = (p[0] + lcx) / 2; iz = (p[1] + lcz) / 2; break; } } }
  assert.ok(!pointInRings(ix, iz, strip.poly), 'intact probe point found inside the lower room');
  for (const dx of [-1.3, 0, 1.1]) {
    const hits = raycastMeshes(meshes, [ix, lowRoom.floorY + 1.1, iz], [ix + dx, lowRoom.ceilY + 2.5, iz + .7], extra);
    assert.ok(hits.length > 0, 'intact slab blocks the ray');
    assert.ok(hits[0].point.y <= lowRoom.ceilY + .2, `blocked by the lower ceiling (y=${hits[0].point.y.toFixed(2)})`);
  }
  // oblique rays from lower room through the hole into the upper storey: they must stop on upper walls/ceiling
  const roomC = lowRoom.space.polygon[0]; let lcx2 = 0, lcz2 = 0; for (const p of roomC) { lcx2 += p[0]; lcz2 += p[1]; } lcx2 /= roomC.length; lcz2 /= roomC.length;
  let baseAng = Math.atan2(lcz2 - probe.z, lcx2 - probe.x);
  let oblique = 0, obliqueRay = null;
  for (const da of [0, .45, -.45, .9, -.9, 1.4, -1.4]) for (const dist of [.3, .45, .6]) {
    const ang = baseAng + da;
    const start = [probe.x + Math.cos(ang) * dist, lowRoom.floorY + .95, probe.z + Math.sin(ang) * dist];
    if (!clearOfWalls(lowRoom.space, start[0], start[2])) continue;
    const dir = new THREE.Vector3(probe.x - start[0], slab1.y1 + .12 - start[1], probe.z - start[2]).normalize();
    const far = [start[0] + dir.x * 9, start[1] + dir.y * 9, start[2] + dir.z * 9];
    const tHit = (slab1.y1 + .05 - start[1]) / dir.y;
    const hx = start[0] + dir.x * tHit, hz = start[2] + dir.z * tHit;
    const tLo = (slab1.y0 - .03 - start[1]) / dir.y;
    const lx = start[0] + dir.x * tLo, lz = start[2] + dir.z * tLo;
    if (!(tHit > 0) || !pointInRings(hx, hz, strip.poly) || !pointInRings(lx, lz, strip.poly)) continue;
    const hits = raycastMeshes(meshes, start, far, extra);
    assert.ok(hits.length > 0, `oblique ray through the open hole must hit the upper storey, not escape to the sky`);
    assert.ok(hits[0].point.y > slab1.y1 + .05, `oblique ray stops upstairs (y=${hits[0].point.y.toFixed(2)})`);
    if (!obliqueRay) obliqueRay = { start, far };
    oblique++;
  }
  assert.ok(oblique >= 3, 'several oblique rays passed through the opened hole');

  // second blow / rebuild on the same slab: previous rooms stay, new crossed rooms appear, faces are not duplicated
  const beforeRooms = w.ctx.breach.spaceRooms.rooms.size;
  const strip2 = findStrip(A, w.spaces);
  // shift the strip perpendicular a little so it crosses other rooms too
  const poly2 = strip2.poly.map(([x, z]) => [x + .35, z + .45]);
  assert.equal(w.store.addSlabHole(slab1.id, clipRect(poly2, .2, 9.8, .2, 7.8)), true, 'second opening on the same slab');
  drain(w);
  const plan0b = w.spaces.planFor(A, 0), plan1b = w.spaces.planFor(A, 1);
  for (const [fl, plan] of [[0, plan0b], [1, plan1b]]) for (const s of plan.spaces) {
    if (s.recess || s.kind === 'recess') continue;
    if (!polysOverlap(s.polygon, poly2)) continue;
    assert.ok(w.ctx.breach.spaceRooms.rooms.get(s.id), `after rebuild room ${s.id} on floor ${fl} is still built`);
  }
  assert.ok(w.ctx.breach.spaceRooms.rooms.size >= beforeRooms, 'rebuild keeps existing rooms');
  const slabSurf2 = w.geometry.surfaces.get(slab1.id);
  const meshSet2 = new Set(slabSurf2.faces.map(f => f.mesh));
  assert.equal(meshSet2.size, slabSurf2.faces.length, 'no duplicate faces after second slab rebuild');
  const upNow = roomAt(w, A, 1, probe.x, probe.z); assert.ok(upNow, 'upper room still exists after rebuild');
  const meshes2 = roomMeshes(w, A), extra2 = slabMeshes(w, slab1.id);
  const hits2 = raycastMeshes(meshes2, [probe.x, probe.low.floorY + 1.2, probe.z], [probe.x, upNow.ceilY + .8, probe.z], extra2);
  assert.ok(hits2.length > 0 && hits2[0].point.y > upNow.floorY + 1.2, 'ray still stops upstairs after rebuild');
  // the same oblique ray through the hole also stays inside the rebuilt upper storey
  const obliqueAfter = raycastMeshes(meshes2, obliqueRay.start, obliqueRay.far, extra2);
  assert.ok(obliqueAfter.length > 0 && obliqueAfter[0].point.y > upNow.floorY, 'oblique ray through the hole still stops upstairs after rebuild');

  // restore clears rooms/meshes; damaging again rebuilds them (no stale state)
  // The initial burst also damaged other surfaces through its shock wave. Restore all damaged ids, including those
  // with openings only (no direct hits), just as a complete mend does.
  const restored = w.store.restore();
  assert.ok(restored.length > 0, 'restore executed');
  drain(w);
  assert.equal(roomsOf(w, A).length, 0, 'rooms removed after complete restore');
  assert.equal(w.store.anyDamage(), false, 'no shock or direct damage remains after complete restore');
  const r2 = w.store.commit({ id: 'pt-facade-2', source: 'bazooka', power: 156000, radius: 1.5, blast: false, time: 10,
    hit: { id: S.id, kind: 'wall', t: .5, x: 5, y: 1.2, z: 0, nx: 0, ny: 0, nz: 1, owner: S.id } });
  assert.equal(r2.applied, true);
  drain(w);
  assert.ok(roomsOf(w, A).length >= 1, 'rooms rebuild after restore');
  return `strip hits ${strip.hit0}+${strip.hit1}, legacy misses ${strip.miss0}+${strip.miss1}, rooms=${expected.length}, oblique=${oblique}`;
});

await run('P2 roof slab hole only builds the top storey room (no phantom middle storey)', async () => {
  const b = { k: 'house', h: 6.7, st: 0, r: .61, w: ['0000'], p: [[[30, 0], [40, 0], [40, 8], [30, 8]]] };
  const w = await makeWorld([b]);
  w.spaces.ensureFloor(b, 0);
  const slabs = w.spaces.slabsForBuilding(b);
  const roof = w.store.get(slabs[slabs.length - 1].id) || slabs[slabs.length - 1];
  assert.equal(w.spaces.floorIndexForSlab(b, roof), 2, 'roof boundary index is floors.length');
  const poly = [[34.4, 3.4], [35.6, 3.4], [35.6, 4.6], [34.4, 4.6]];
  assert.equal(w.store.addSlabHole(roof.id, poly), true);
  drain(w);
  const rooms = roomsOf(w, b);
  assert.ok(rooms.length >= 1 && rooms.every(r => r.space.floor === 1), 'only the top storey below the roof is built: ' + rooms.map(r => r.space.floor).join(','));
  const room = rooms.find(r => pointInRings(35, 4, r.space.polygon));
  assert.ok(room && room.ceilMesh, 'top room under the roof hole has a cut ceiling');
  const hits = raycastMeshes(roomMeshes(w, b), [35, room.floorY + 1.0, 4], [35, 20, 4]);
  assert.equal(hits.length, 0, 'vertical ray truly leaves through the opened roof hole');
  return `rooms=${rooms.length}, floor=${room.space.floor}`;
});

await run('P3 long facade opening crossing several rooms: rooms built, edgeHoles cut only that wall, grazing rays respect jambs', async () => {
  const b = { k: 'house', h: 6.7, st: 0, r: .33, w: ['0000'], p: [[[60, 0], [70, 0], [70, 8], [60, 8]]] };
  const w = await makeWorld([b]);
  w.ctx.noShock = true; // isolate direct wall cuts, not the blast propagation tested in breach-shock.mjs
  const S = findSurface(w, s => Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.abs(s.a[0] - 60) < .02 && Math.abs(s.b[0] - 70) < .02);
  assert.ok(S, 'facade surface registered');
  w.spaces.ensureFloor(b, 0);
  // long horizontal opening spanning the whole cooled front, still inside floor 0 (y 0.35..2.35)
  const u0 = .4, u1 = 9.6, y0 = .35, y1 = 2.35;
  const op = { id: 'pt-long-opening', surfaceId: S.id, polygon: [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], through: true, kind: 'opening' };
  assert.equal(w.store.addOpening(op), true);
  drain(w);
  const plan = w.spaces.planFor(b, 0);
  const touched = [];
  for (const s of plan.spaces) {
    if (s.recess || s.kind === 'recess') continue;
    const ring = s.polygon[0];
    // rooms whose boundary runs along the south facade z=0
    let onSouth = false, su0 = Infinity, su1 = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      if (Math.abs(a[1]) < .02 && Math.abs(c[1]) < .02) { onSouth = true; su0 = Math.min(su0, a[0] - 60, c[0] - 60); su1 = Math.max(su1, a[0] - 60, c[0] - 60); }
    }
    if (!onSouth || su1 < u0 || su0 > u1) continue;
    const room = w.ctx.breach.spaceRooms.rooms.get(s.id);
    assert.ok(room, `room ${s.id} behind the long facade opening is built`);
    touched.push({ s, room, su0, su1 });
  }
  assert.ok(touched.length >= 2, 'the long opening crosses at least two rooms: ' + touched.length);
  for (const { s, room, su0, su1 } of touched) {
    room.group.updateMatrixWorld(true);
    const walls = room.wallsMesh; assert.ok(walls, 'walls mesh exists');
    // credible interior finish: a dark skirting board runs along the wall foot (cut at openings)
    const col = walls.geometry.attributes.color?.array, pos = walls.geometry.attributes.position?.array;
    let skirtTris = 0;
    if (col && pos) for (let t = 0; t < pos.length; t += 9) {
      if ((col[t + 1] + col[t + 4] + col[t + 7]) / 3 < .42 && Math.min(pos[t + 1], pos[t + 4], pos[t + 7]) <= room.floorY + .02 && Math.max(pos[t + 1], pos[t + 4], pos[t + 7]) <= room.floorY + .14) skirtTris++;
    }
    assert.ok(skirtTris > 0, 'skirting board strip exists at the foot of the walls');
    const a = Math.max(su0, u0), c = Math.min(su1, u1), um = (a + c) / 2;
    const wx = 60 + um, y = (y0 + y1) / 2;
    // horizontal ray south through the opening leaves the room without hitting a wall
    const outHits = raycastMeshes([walls], [wx, y, 1.2], [wx, y, -1.5]);
    assert.equal(outHits.length, 0, `south wall is open at u=${um.toFixed(2)} for room ${s.id}`);
    // immediately above the opening (lintel) and below (sill) the wall is still there
    const upHits = raycastMeshes([walls], [wx, y1 + .35, 1.2], [wx, y1 + .35, -1.5]);
    assert.ok(upHits.length > 0, 'lintel above the opening is intact');
    if (y0 > .25) {
      const lowHits = raycastMeshes([walls], [wx, .12, 1.2], [wx, .12, -1.5]);
      assert.ok(lowHits.length > 0, 'sill below the opening is intact');
    }
    // opposite (north) perimeter wall stays intact away from its planned doorway, including an oblique/grazing ray
    let zN = -Infinity; for (let zz = 0; zz <= 8; zz += .05) if (pointInRings(wx, zz, s.polygon)) zN = zz;
    assert.ok(zN > 1, 'room has depth at this x');
    const doors = (s.doors || []).filter(d => d && d.a && d.b);
    const inDoorway = (x, z) => doors.some(d => {
      const minX = Math.min(d.a[0], d.b[0]) - .08, maxX = Math.max(d.a[0], d.b[0]) + .08, minZ = Math.min(d.a[1], d.b[1]) - .08, maxZ = Math.max(d.a[1], d.b[1]) + .08;
      return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
    });
    let wallX = null; for (const candX of [s.polygon[0].reduce((m, p) => Math.max(m, p[0]), -Infinity) - .18, s.polygon[0].reduce((m, p) => Math.min(m, p[0]), Infinity) + .18]) {
      if (pointInRings(candX, zN - .25, s.polygon) && !inDoorway(candX, zN)) { wallX = candX; break; }
    }
    assert.ok(wallX !== null, 'a solid stretch of the north wall exists');
    const northHits = raycastMeshes([walls], [wallX, y, zN - .25], [wallX, y, zN + 1.5]);
    assert.ok(northHits.length > 0, 'north wall is intact');
    const midX = (Math.min(...s.polygon[0].map(p => p[0])) + Math.max(...s.polygon[0].map(p => p[0]))) / 2;
    const grazeHits = raycastMeshes([walls], [wallX, y, zN - .35], [wallX + Math.sign(midX - wallX) * .9, y, zN + 1.5]);
    assert.ok(grazeHits.length > 0, 'grazing ray on intact wall is blocked');
    // solid stretches of this room's south wall beside the opening jamb stay solid
    if (a - su0 > .25) {
      const left = Math.max(su0, OUTER);
      assert.ok(a > left + .02, 'solid left jamb extends beyond the facade wall thickness');
      const jambX = 60 + (left + a) / 2;
      const jambHits = raycastMeshes([walls], [jambX, y, 1.2], [jambX, y, -1.5]);
      assert.ok(jambHits.length > 0, 'wall beside the left opening jamb stays solid');
    }
    if (su1 - c > .25) {
      const right = Math.min(su1, 10 - OUTER);
      assert.ok(right > c + .02, 'solid right jamb extends beyond the facade wall thickness');
      const jambX = 60 + (c + right) / 2;
      const jambHits = raycastMeshes([walls], [jambX, y, 1.2], [jambX, y, -1.5]);
      assert.ok(jambHits.length > 0, 'wall beside the right opening jamb stays solid');
    }
  }
  // only ground floor got rooms; upper floor has no room built from a ground-floor opening
  assert.equal(roomsOf(w, b).filter(r => r.space.floor === 1).length, 0, 'upper floor stays lazy');
  return `rooms crossed=${touched.length}`;
});

await run('P4 planned door: closed blocks, E opens and builds+furnishes the room beyond, destroyed stays open', async () => {
  const b = { k: 'house', h: 6.7, st: 0, r: .27, w: ['0000'], p: [[[90, 0], [100, 0], [100, 8], [90, 8]]] };
  const w = await makeWorld([b]);
  const S = findSurface(w, s => Math.abs(s.a[1]) < .02 && Math.abs(s.b[1]) < .02 && Math.abs(s.a[0] - 90) < .02 && Math.abs(s.b[0] - 100) < .02);
  w.store.commit({ id: 'pt-door-facade', source: 'bazooka', power: 156000, radius: 1.5, blast: false, time: 1,
    hit: { id: S.id, kind: 'wall', t: .5, x: 95, y: 1.2, z: 0, nx: 0, ny: 0, nz: 1, owner: S.id } });
  drain(w);
  const rooms = roomsOf(w, b);
  const room = rooms.find(r => r.space.floor === 0);
  assert.ok(room, 'breached ground room exists');
  const door = w.spaces.doors().find(d => d && d.rooms?.includes(room.space.id) && d.floor === 0);
  assert.ok(door, 'planned door belonging to the built room exists');
  const otherId = door.rooms.find(id => id !== room.space.id);
  assert.ok(otherId, 'door joins two rooms');
  assert.ok(!w.ctx.breach.spaceRooms.rooms.has(otherId), 'room beyond the door is closed/lazy before opening');
  // closed door: trace from built room towards the other room is blocked by the boundary surface
  const sideA = pointInRings(door.cx + door.nx * .35, door.cz + door.nz * .35, room.space.polygon) ? 1 : -1;
  const from = [door.cx + door.nx * sideA * .8, 1.2, door.cz + door.nz * sideA * .8];
  const to = [door.cx - door.nx * sideA * 1.2, 1.2, door.cz - door.nz * sideA * 1.2];
  const out = {};
  const closedHit = w.spaces.trace(...from, ...to, out);
  assert.ok(closedHit, 'closed door blocks the trace');
  assert.equal(w.spaces.blocked(...from, ...to), true, 'closed door blocks the segment');
  assert.ok(w.ctx.breach.spaceRooms.doorMeshes.has(door.id), 'visible door mesh exists while closed');
  // E/touch prompt at the door, real action path
  const P = w.ctx.player; P.x = door.cx; P.z = door.cz; P.floor = 0; P.lift = 0; w.ctx.mode = 'walk'; w.ctx.driver = null;
  const acts = w.ctx.actions.map(fn => { try { return fn(); } catch { return null; } }).filter(Boolean);
  const act = acts.find(a => a.key === 'e' && /porta/i.test(a.label));
  assert.ok(act, 'E prompt offered at the closed plan door');
  act.run();
  assert.equal(w.spaces.isDoorOpen(door.id), true, 'door state open after E');
  const beyond = w.ctx.breach.spaceRooms.rooms.get(otherId);
  assert.ok(beyond, 'room beyond the door is built when the door opens');
  assert.ok(beyond.stuff?.children?.length > 0 && beyond.things?.length > 0, `room beyond is furnished (${beyond.things?.length} props)`);
  assert.equal(w.spaces.trace(...from, ...to, out), null, 'open door no longer blocks the trace');
  w.tick(.5); drain(w, 40);
  // destroy the door by damage/API: mesh disappears, both rooms stay, passage stays open
  w.spaces.destroyDoor(door.id);
  drain(w, 40);
  assert.equal(w.ctx.breach.spaceRooms.doorMeshes.has(door.id), false, 'door mesh removed when destroyed');
  assert.ok(w.ctx.breach.spaceRooms.rooms.has(otherId), 'room beyond survives door destruction');
  assert.equal(w.spaces.isDoorOpen(door.id), true, 'destroyed door stays open');
  assert.equal(w.spaces.trace(...from, ...to, out), null, 'destroyed door does not block');
  return `rooms=${w.ctx.breach.spaceRooms.rooms.size}, props beyond=${beyond.things.length}`;
});

await run('P5 subdivision budget: large squares and multipolygons keep MAX_ROOMS, area, access and determinism', async () => {
  const MAX_ROOMS = 28;
  const planStats = (w, b, side) => {
    const plan = w.spaces.ensureFloor(b, 0);
    let area = 0;
    for (const sp of plan.spaces) {
      const a = polygonArea(sp.polygon);
      assert.ok(a > 1e-6, `space ${sp.id} has positive area`);
      area += a;
      for (const p of sp.polygon[0]) assert.ok(p[0] >= -.05 && p[0] <= side + .05 && p[1] >= -.05 && p[1] <= side + .05, `space ${sp.id} stays inside the footprint`);
    }
    // every room is reachable through shared plan boundaries (no isolated pocket)
    const adj = new Map(plan.spaces.map(s => [s.id, new Set()]));
    for (const bnd of plan.boundaries || []) if (Array.isArray(bnd.spaces) && bnd.spaces.length >= 2) {
      const [x, y] = bnd.spaces; adj.get(x)?.add(y); adj.get(y)?.add(x);
    }
    const seen = new Set(), q = [plan.spaces[0].id]; seen.add(q[0]);
    while (q.length) { const id = q.pop(); for (const n of adj.get(id) || []) if (!seen.has(n)) { seen.add(n); q.push(n); } }
    assert.equal(seen.size, plan.spaces.length, 'all rooms connected through plan boundaries');
    return { plan, area };
  };
  const counts = [];
  for (const side of [30, 50]) {
    const b = { k: 'house', h: 6.7, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [side, 0], [side, side], [0, side]]] };
    const w = await makeWorld([b]);
    const { plan, area } = planStats(w, b, side);
    assert.ok(plan.spaces.length <= MAX_ROOMS, `side ${side}: rooms=${plan.spaces.length} exceeds budget ${MAX_ROOMS}`);
    assert.equal(plan.spaces.length, MAX_ROOMS, `side ${side}: large square uses the whole room budget`);
    assert.ok(Math.abs(area - side * side) <= Math.max(.5, side * side * .004), `side ${side}: area ${area.toFixed(1)} of ${side * side} preserved`);
    // repeating the floor generation gives identical ids/polygons
    const b2 = JSON.parse(JSON.stringify(b));
    const w2 = await makeWorld([b2]);
    const p2 = w2.spaces.ensureFloor(b2, 0);
    assert.deepEqual(p2.spaces.map(x => x.id), plan.spaces.map(x => x.id), 'repeatable ids');
    assert.deepEqual(p2.spaces.map(x => x.polygon), plan.spaces.map(x => x.polygon), 'repeatable polygons');
    counts.push(`${side}m=${plan.spaces.length}/${area.toFixed(0)}m2`);
  }
  // multipolygon ground footprint: two disjoint components, one tiny; budget shared, no component/area lost
  const r1 = [[0, 0], [18, 0], [18, 10], [0, 10]], r2 = [[24, 0], [30, 0], [30, 8], [24, 8]], r3 = [[34, 0], [34.8, 0], [34.8, 1], [34, 1]];
  const mp = { k: 'house', h: 6.7, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [36, 0], [36, 10], [0, 10]]],
    gf: { g: [[r1], [r2], [r3]], f: [], q: [], o: [], i: [], d: 6 } };
  const wm = await makeWorld([mp]);
  const planM = wm.spaces.ensureFloor(mp, 0);
  assert.ok(planM.spaces.length <= MAX_ROOMS, `multipolygon rooms=${planM.spaces.length} within budget`);
  const totalExpected = Math.abs(polygonArea([r1])) + Math.abs(polygonArea([r2])) + Math.abs(polygonArea([r3]));
  const totalM = planM.spaces.reduce((a, s) => a + polygonArea(s.polygon), 0);
  assert.ok(Math.abs(totalM - totalExpected) <= .6, `multipolygon area ${totalM.toFixed(2)} of ${totalExpected.toFixed(2)} preserved`);
  const perComp = [r1, r2, r3].map(r => {
    const cx = r.reduce((n, p) => n + p[0] / r.length, 0), cz = r.reduce((n, p) => n + p[1] / r.length, 0);
    const hit = planM.spaces.filter(s => pointInRings(cx, cz, s.polygon));
    assert.equal(hit.length, 1, 'every footprint component has exactly one room at its centre');
    return hit[0];
  });
  assert.ok(perComp[2].area > .4 && perComp[2].area < 1.2, 'tiny component kept instead of being dropped');
  assert.ok(planM.spaces.length >= 3, 'multipolygon has a leaf per component');
  // two components of a multipolygon keep the same deterministic plan
  const mp2 = JSON.parse(JSON.stringify(mp));
  const wm2 = await makeWorld([mp2]);
  const planM2 = wm2.spaces.ensureFloor(mp2, 0);
  assert.deepEqual(planM2.spaces.map(x => x.id), planM.spaces.map(x => x.id), 'multipolygon repeatable ids');
  assert.deepEqual(planM2.spaces.map(x => x.polygon), planM.spaces.map(x => x.polygon), 'multipolygon repeatable polygons');
  return `${counts.join(', ')}, multipolygon=${planM.spaces.length}`;
});

const failed = results.filter(r => !r).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
