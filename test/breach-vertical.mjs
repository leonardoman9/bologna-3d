// Offline checks for vertical breaches through a shared slab: ground and upper storeys pre-exist, a hole opened
// from below and from above is the same slab hole, one upper room only, no floor/ceiling triangle or joist in
// the hole, and a second hit through the hole reaches the next obstacle.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
const THREE = await import('three');
const { createSpaces, buildingId, pointInRing } = await import('../lib/breach-spaces.js');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { buildRoom } = await import('../lib/breach-room.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', e.message); } };

function fixture() {
  const store = { surfaces: [], slabs: [], openings: [], spaceRecords: [] };
  store.commit = c => {
    for (const x of Array.isArray(c) ? c : [c]) {
      if (!x) continue;
      if (x.type === 'opening') store.openings.push(x.opening);
      else if (x.type === 'space') store.spaceRecords.push(x.space);
      else if (x.type === 'slab') store.slabs.push(x.slab);
      else if (x.type === 'surface') store.surfaces.push(x.surface);
      else if (x.type === 'slabHole') { if (!Array.isArray(x.slab.holes)) x.slab.holes = []; x.slab.holes.push(x.polygon); }
      else if (x.type === 'surfaceSolids') { if (x.surface) x.surface.solids = x.solids; }
    }
    return true;
  };
  return store;
}
const b = { k: 'house', h: 9.9, st: 0, r: .31, w: ['0000'], p: [[[0, 0], [10, 0], [10, 8], [0, 8]]] };
const geo = new Geo(); floors(geo);
const store = fixture();
const spaces = createSpaces({ geo }, store);
const bid = buildingId(b);
const facade = { id: 'facade:south', owners: [bid], building: b, buildingRef: b, kind: 0, a: [0, 0], b: [10, 0], nx: 0, nz: -1, thickness: .42, y0: 0, y1: 9.9, faces: [], attachments: [] };
store.surfaces.push(facade);

// ground floor and upper storey pre-exist (both plans built before the vertical hits)
const ground = spaces.ensure(facade, { x: 5, z: 0, y: 1.0, floor: 0 });
const upper = spaces.ensure({ ...facade, floor: 1 }, { x: 5, z: 1, y: 4.2, floor: 1 });
const upperCount = upper.spaces.length;
const slab1 = spaces.ensureSlab(b, 1), slab2 = spaces.ensureSlab(b, 2), roof = spaces.ensureSlab(b, 3);

check('V1 ground and upper plans exist and share one slab between them', () => {
  assert.ok(ground.spaces.length > 0 && upper.spaces.length > 0);
  assert.ok(Math.abs(upper.y0 - slab1.y1) < 1e-6, 'upper floor is the top of the shared slab');
  assert.ok(Math.abs(ground.y1 - slab1.y1) < 1e-6, 'ground ceiling is the same slab plane');
  assert.equal(spaces.ensureSlab(b, 1), slab1, 'the slab between two storeys is a single record');
  return `ground=${ground.spaces.length}, upper=${upper.spaces.length}, slab=${slab1.id}`;
});

// hit the slab from below, then the very same spot from above
const hitBelow = spaces.openSlab({ x: 5, y: slab1.y1 - .02, z: 4, radius: 1.15, building: b, from: 'below' });
const hitAbove = spaces.openSlab({ x: 5, y: slab1.y1 + .02, z: 4, radius: 1.15, building: b, from: 'above' });

check('V2 hit from below and from above open one hole in the shared slab, one upper room only', () => {
  assert.equal(hitBelow.created, true);
  assert.equal(hitAbove.created, false, 'same spot from above must not duplicate the hole');
  assert.equal(slab1.holes.length, 1, 'one hole polygon in the shared list');
  assert.equal(hitBelow.slab, hitAbove.slab);
  // re-ensuring both floors must not duplicate spaces or rooms
  const g2 = spaces.ensure(facade, { x: 5, z: 0, y: 1.0, floor: 0 });
  const u2 = spaces.ensure({ ...facade, floor: 1 }, { x: 5, z: 1, y: 4.2, floor: 1 });
  assert.equal(g2, ground); assert.equal(u2, upper);
  assert.equal(upper.spaces.length, upperCount, 'no extra upper room');
  assert.equal(store.spaceRecords.filter(s => s.floor === 1).length, upperCount, 'no duplicate spaces in the store');
  assert.equal(store.slabs.filter(s => s.id === slab1.id).length, 1, 'no duplicate slab');
  assert.equal(spaces.listSpaces(b, 1).length, upperCount);
  return `hole=${slab1.holes[0].length} pts`;
});

check('V3 no floor/ceiling triangle or joist segment lies inside the hole polygon', () => {
  const hole = slab1.holes[0];
  const mat = new THREE.MeshLambertMaterial();
  const wall = { tx: 1, tz: 0, nx: 0, nz: -1, px: (u, w) => u, pz: (u, w) => w };
  const slab0 = spaces.ensureSlab(b, 0);
  const groundH = ground.y1 - ground.y0, upperH = upper.y1 - upper.y0;
  // lower room: its ceiling and joists belong to slab1 (the shared slab with the hole)
  const lower = buildRoom({ geo }, wall, mat, { u0: 0, u1: 10, D: 8, H: groundH, shop: false, seed: .7, type: 'salotto', floorSlab: slab0, ceilSlab: slab1 });
  // upper room: its floor is the very same slab1
  const upperMesh = buildRoom({ geo }, wall, mat, { u0: 0, u1: 10, D: 8, H: upperH, shop: false, seed: .7, type: 'salotto', floorSlab: slab1, ceilSlab: slab2 });
  let total = 0, bad = 0, outside = 0;
  const scan = (mesh, test) => {
    const P = mesh.geometry.attributes.position.array;
    for (let i = 0; i < P.length; i += 9) {
      const x = (P[i] + P[i + 3] + P[i + 6]) / 3, z = (P[i + 2] + P[i + 5] + P[i + 8]) / 3;
      const ys = [P[i + 1], P[i + 4], P[i + 7]];
      if (!(x > .2 && x < 9.8 && z > .2 && z < 7.8)) continue;
      if (!test(ys)) continue;
      total++;
      const inside = pointInRing(x, z, hole) || [0, 1, 2].some(k => pointInRing(P[i + k * 3], P[i + k * 3 + 2], hole));
      if (inside) bad++; else outside++;
    }
  };
  // lower ceiling + joists
  scan(lower, ys => ys.some(y => y > groundH - .4));
  // upper floor tiles
  scan(upperMesh, ys => ys.every(y => y < .06));
  assert.ok(total > 100, 'rooms have ceiling/joist/floor triangles');
  assert.equal(bad, 0, `found ${bad} structural vertices/triangles inside the hole`);
  assert.ok(outside > 100, 'floor/ceiling tiles remain around the hole');
  return `${total} structural tris, ${outside} outside hole, 0 inside`;
});

check('V4 second hit through the hole reaches the next obstacle (slab above), then the roof', () => {
  // vertical segment from the ground room through the open hole: slab1 is open, slab2 is the next obstacle
  const t1 = spaces.trace(5, 1.0, 4, 5, 7.5, 4);
  assert.ok(t1, 'something must stop the vertical segment');
  assert.equal(t1.kind, 'slab');
  assert.equal(t1.slab.id, slab2.id, 'reached the slab above, not the already open slab');
  assert.ok(t1.y <= slab2.y1 + .01 && t1.y >= slab2.y0 - .01);
  // open slab2 through the same hole: the segment now passes it and reaches the roof slab
  const res = spaces.openSlab({ x: 5, y: slab2.y1 - .01, z: 4, radius: 1.15, building: b });
  assert.equal(res.created, true);
  assert.equal(res.slab.id, slab2.id);
  const t2 = spaces.trace(5, 1.0, 4, 5, slab2.y1 + .5, 4);
  assert.equal(t2, null, 'open slab2 no longer blocks the segment through the hole');
  const t3 = spaces.trace(5, 1.0, 4, 5, 10.2, 4);
  assert.ok(t3 && t3.kind === 'slab' && t3.slab.id === roof.id, 'next obstacle is the roof slab');
  return `next=${t1.slab.id}, then=${t3.slab.id}`;
});

check('V5 geo storey floors and storey registration are not duplicated', () => {
  assert.equal(geo.storeys.filter(s => s.id === 'spaces:' + bid).length, 1);
  // over the hole the upper slab is gone: at upper height the support falls to the ground floor
  assert.ok(Math.abs(spaces.floor(5, 4, slab1.y1 + .1) - 0) < 1e-6);
  // intact corner still supports the upper floor
  assert.ok(Math.abs(spaces.floor(1, 1, slab1.y1 + .1) - slab1.y1) < .01);
  assert.ok(Math.abs(geo.floor(1, 1, slab1.y1 + .1) - slab1.y1) < .01, 'geo.floor(x,z,y) uses the storey slabs');
  assert.equal(geo.floor(1, 1), 0, 'geo.floor(x,z) stays the street floor');
  assert.equal(geo.below(5, 4, -2, 0), null, 'an upper storey is never mistaken for a basement');
  return `floors=${geo.storeys.length}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
