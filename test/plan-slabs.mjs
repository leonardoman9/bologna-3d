// Offline checks for deterministic floor plans, footprints and slabs: concave footprint, courtyard hole,
// portico ground floor, slope and three storeys; support on intact slab, hole fall to the next floor;
// one shared slab between storeys, shared doors on both sides, minimum 1 m room side and thin recesses.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
const { createSpaces, buildingId, pointInRings, polygonArea, polygonHas } = await import('../lib/breach-spaces.js').then(m => ({ ...m, polygonHas: (x, z, p) => m.pointInRings(x, z, p) }));
const { Geo, inPoly } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');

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
function makeCtx(height) { const geo = new Geo(); floors(geo); if (height) geo.height = height; return { geo }; }
function facadeFor(b) {
  const r = b.p[0], xs = r.map(p => p[0]), zs = r.map(p => p[1]);
  return { id: 'facade:' + buildingId(b), owners: [buildingId(b)], building: b, buildingRef: b, kind: 0, a: [Math.min(...xs), Math.min(...zs)], b: [Math.max(...xs), Math.min(...zs)], nx: 0, nz: -1, thickness: .42, y0: 0, y1: b.h, faces: [], attachments: [] };
}
function bbox(space) {
  const r = space.polygon[0];
  const xs = r.map(p => p[0]), zs = r.map(p => p[1]);
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...zs) - Math.min(...zs) };
}

// ---- concave footprint, three storeys, deterministic plan and IDs -------------------------------
const concave = { k: 'house', h: 9.9, st: 0, r: .42, w: ['000000'], p: [[[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]]] };
const ctxA = makeCtx(), storeA = fixture(), spA = createSpaces(ctxA, storeA), surfA = facadeFor(concave); storeA.surfaces.push(surfA);
const planA = spA.ensure(surfA, { x: 2, z: 1, y: 1, floor: 0 });

check('S1 concave footprint plan stays inside, deterministic IDs, min 1 m side, 3 storeys near 3.15 m', () => {
  assert.ok(planA.spaces.length > 0 && planA.spaces.length <= 28);
  let area = 0;
  for (const s of planA.spaces) {
    assert.ok(inPoly(...((p => p)([s.polygon[0].reduce((a, p) => (a[0] += p[0], a), [0, 0])[0] / s.polygon[0].length, s.polygon[0].reduce((a, p) => (a[1] += p[1], a), [0, 0])[1] / s.polygon[0].length])), concave.p), 'space centroid inside footprint');
    // sampled corners/points of the polygon must be inside the concave footprint
    for (const p of s.polygon[0]) assert.ok(inPoly(p[0] - Math.sign(p[0] - 2) * .05, p[1] - Math.sign(p[1] - 2) * .05, concave.p) || inPoly(p[0], p[1], concave.p));
    const bb = bbox(s);
    if (!s.recess) assert.ok(Math.min(bb.w, bb.h) >= 1 - 1e-6, `room side < 1 m: ${bb.w.toFixed(2)}x${bb.h.toFixed(2)}`);
    area += polygonArea(s.polygon);
  }
  assert.ok(Math.abs(area - 64) < 2.5, `spaces cover the concave footprint (${area.toFixed(1)} of 64)`);
  // same building cloned gives the same canonical id and identical plan ids/polygons
  const clone = JSON.parse(JSON.stringify(concave)), ctxB = makeCtx(), storeB = fixture(), spB = createSpaces(ctxB, storeB), surfB = facadeFor(clone); storeB.surfaces.push(surfB);
  const planB = spB.ensure(surfB, { x: 2, z: 1, y: 1, floor: 0 });
  assert.equal(buildingId(clone), buildingId(concave), 'canonical footprint id is stable');
  assert.deepEqual(planB.spaces.map(s => s.id), planA.spaces.map(s => s.id));
  assert.deepEqual(planB.spaces.map(s => s.polygon), planA.spaces.map(s => s.polygon));
  const lv = spA.levels(concave);
  assert.equal(lv.floors.length, 3, '3 storeys');
  for (const f of lv.floors) { const h = f.y1 - f.y0; assert.ok(h > 2.2 && h < 4.5, `storey height ${h.toFixed(2)}`); }
  return `spaces=${planA.spaces.length}, area=${area.toFixed(1)}, floors=${lv.floors.length}`;
});

check('S2 shared doors coincide on both sides of every interior boundary', () => {
  const byId = new Map(storeA.openings.map(o => [o.id, o]));
  let doors = 0;
  for (const s of planA.spaces) for (const d of s.doors) {
    const o = byId.get(d.openingId); assert.ok(o, 'door opening registered');
    assert.equal(o.surfaceId, d.surfaceId);
    assert.equal(o.through, true);
    const sur = storeA.surfaces.find(x => x.id === d.surfaceId); assert.ok(sur && sur.spaces.includes(s.id), 'boundary shared by this space');
    const other = storeA.spaceRecords.find(x => x.id === d.to); assert.ok(other && other.doors.some(q => q.openingId === d.openingId && q.surfaceId === d.surfaceId), 'same door on the other side');
    // door polygon is a proper rectangle within the surface span
    const ys = o.polygon.map(p => p[1]), us = o.polygon.map(p => p[0]);
    assert.ok(Math.min(...us) < Math.max(...us) && Math.min(...ys) < Math.max(...ys));
    assert.ok(Math.min(...ys) >= sur.y0 - .01 && Math.max(...ys) <= sur.y1 + .01);
    doors++;
  }
  assert.ok(doors > 0, 'plan has doors');
  return `${doors} doors`;
});

// ---- courtyard hole ----------------------------------------------------------------------------
const court = { k: 'house', h: 6.5, st: 1, r: .77, w: ['00000000'], p: [[[0, 0], [12, 0], [12, 10], [0, 10]], [[4, 3], [8, 3], [8, 7], [4, 7]]] };
check('S3 courtyard (footprint hole) is excluded from all spaces and slabs keep it', () => {
  const ctx = makeCtx(), store = fixture(), sp = createSpaces(ctx, store), surf = facadeFor(court); store.surfaces.push(surf);
  const plan = sp.ensure(surf, { x: 2, z: 2, y: 1, floor: 0 });
  let area = 0;
  for (const s of plan.spaces) {
    assert.ok(!pointInRings(6, 5, s.polygon), 'no space covers the courtyard');
    for (const [cx, cz] of [[5, 4], [6, 5], [7, 6], [4.5, 3.5], [7.5, 6.5]]) assert.ok(!pointInRings(cx, cz, s.polygon), 'courtyard samples stay out of every space');
    area += polygonArea(s.polygon);
  }
  assert.ok(Math.abs(area - (120 - 16)) < 2.5, `covered ${area.toFixed(1)} of ${104}`);
  const slab = sp.ensureSlab(court, 1);
  assert.ok(inPoly(6, 5, slab.polygon) === false, 'slab has the courtyard hole');
  assert.equal(sp.floor(6, 5, slab.y1 + .1), 0, 'no upper support over the courtyard');
  assert.ok(sp.floor(2, 2, slab.y1 + .1) > 1, 'upper floor supported around the courtyard');
  return `spaces=${plan.spaces.length}, area=${area.toFixed(1)}`;
});

// ---- portico: ground floor only on the solid part, upper floors use the whole footprint --------
const portico = {
  k: 'house', h: 13.2, st: 0, r: .55, w: ['1444'], p: [[[0, 0], [10, 0], [10, 10], [0, 10]]],
  gf: { g: [[[[0, 0], [4, 0], [4, 10], [0, 10]]]], f: [[[[0, 0], [10, 0], [10, 10], [0, 10]]]], q: [], o: [], i: [], d: 6 },
};
check('S4 portico: ground plan only in the solid part, upper floors full footprint, street floor stays 0 under the portico', () => {
  const ctx = makeCtx(), store = fixture(), sp = createSpaces(ctx, store), surf = facadeFor(portico); store.surfaces.push(surf);
  const ground = sp.ensure(surf, { x: 2, z: 2, y: 1, floor: 0 });
  const slab1 = sp.ensureSlab(portico, 1);
  const upper = sp.ensure({ ...surf, floor: 1 }, { x: 7, z: 5, y: slab1.y1 + .5, floor: 1 });
  for (const s of ground.spaces) {
    for (const p of s.polygon[0]) assert.ok(p[0] <= 4.25, 'ground room stays in the solid part, not in the portico');
  }
  // upper floor covers the whole footprint, including over the portico
  let coversRight = false;
  for (const s of upper.spaces) if (pointInRings(7, 5, s.polygon)) coversRight = true;
  assert.ok(coversRight, 'upper floor extends over the portico');
  assert.equal(ctx.geo.floor(7, 5), 0, 'street/portico floor at ground level');
  // the portico area itself has no ground room: floor at street level is still 0 (walkable portico)
  assert.equal(sp.floor(7, 5, .1), 0);
  return `ground=${ground.spaces.length}, upper=${upper.spaces.length}`;
});

// ---- slope -------------------------------------------------------------------------------------
const sloped = { k: 'house', h: 9.9, st: 0, r: .81, w: ['0000'], p: [[[20, 20], [30, 20], [30, 28], [20, 28]]] };
check('S5 slope: floors stay consistent in flat coordinates and supports are finite', () => {
  const ctx = makeCtx((x, z) => (x - 25) * .08), store = fixture(), sp = createSpaces(ctx, store), surf = facadeFor(sloped); store.surfaces.push(surf);
  const plan = sp.ensure(surf, { x: 25, z: 22, y: 1, floor: 0 });
  assert.ok(plan.spaces.length > 0);
  for (const s of plan.spaces) assert.ok([s.y0, s.y1].every(Number.isFinite) && s.y1 > s.y0);
  for (const s of plan.spaces) {
    const p = s.polygon[0][0];
    assert.ok(Number.isFinite(sp.floor(p[0], p[1], s.y0 + .1)));
  }
  assert.ok(sp.floor(25, 24, 100) > 5 && sp.floor(25, 24, 100) < 10);
  const slab1 = sp.ensureSlab(sloped, 1);
  assert.ok(Math.abs(sp.floor(25, 24, slab1.y1 + .1) - slab1.y1) < 1e-6);
  return `slope support=${sp.floor(25, 24, 100).toFixed(2)}`;
});

// ---- three floors: one slab between floors, holes shared, support and fall to next floor --------
const towerHouse = { k: 'house', h: 9.9, st: 0, r: .93, w: ['0000'], p: [[[0, 0], [9, 0], [9, 7], [0, 7]]] };
const ctxT = makeCtx(), storeT = fixture(), spT = createSpaces(ctxT, storeT), surfT = facadeFor(towerHouse); storeT.surfaces.push(surfT);
const p0 = spT.ensure(surfT, { x: 4, z: 2, y: 1, floor: 0 });
const p1 = spT.ensure({ ...surfT, floor: 1 }, { x: 4, z: 2, y: 4, floor: 1 });
const p2 = spT.ensure({ ...surfT, floor: 2 }, { x: 4, z: 2, y: 7, floor: 2 });
const slab0 = spT.ensureSlab(towerHouse, 0), slab1 = spT.ensureSlab(towerHouse, 1), slab2 = spT.ensureSlab(towerHouse, 2), roof = spT.ensureSlab(towerHouse, 3);

check('S6 one shared slab between storeys, no ceilHoles/floorHoles duplicate lists', () => {
  assert.equal(storeT.slabs.filter(s => s.id === slab1.id).length, 1);
  assert.equal(spT.ensureSlab(towerHouse, 1), slab1);
  assert.ok(Array.isArray(slab1.holes));
  // upper floor starts on slab1; lower storey ceiling ends on the same slab plane
  assert.ok(Math.abs(p1.y0 - slab1.y1) < 1e-6 && Math.abs(p0.y1 - slab1.y1) < 1e-6);
  assert.ok(Math.abs(p2.y0 - slab2.y1) < 1e-6 && Math.abs(p1.y1 - slab2.y1) < 1e-6);
  // slabs have finite spans and polygon
  for (const s of [slab0, slab1, slab2, roof]) {
    assert.ok(Number.isFinite(s.y0) && Number.isFinite(s.y1) && s.y1 >= s.y0);
    assert.ok(s.polygon && s.polygon.length);
  }
  return `slabs=${storeT.slabs.length}, floor heights=${[p0, p1, p2].map(p => (p.y1 - p.y0).toFixed(2)).join('/')}`;
});

check('S7 support on intact slab, hole falls to the next floor, blocked through slab/hole', () => {
  const x = 4, z = 3;
  // intact slab1
  assert.ok(Math.abs(spT.floor(x, z, slab1.y1 + .05) - slab1.y1) < 1e-6, 'intact slab supports');
  assert.ok(Math.abs(ctxT.geo.floor(x, z, slab1.y1 + .05) - slab1.y1) < 1e-6, 'geo.floor(x,z,y) agrees');
  assert.ok(Math.abs(spT.ledge(x, z, 0, 4) - slab1.y1) < 1e-6, 'ledge finds intact slab');
  assert.equal(spT.blocked(x, 1, z, x, 6, z), true, 'intact slab blocks vertical segment');
  // hole in middle slab (slab2) falls to slab1, not straight to the ground
  const h2 = spT.openSlab({ x, y: slab2.y1 - .01, z, radius: 1.1, building: towerHouse });
  assert.equal(h2.slab, slab2);
  assert.equal(spT.floor(x, z, slab2.y1 + .05), slab1.y1, 'hole falls to the next floor below, not the street');
  assert.equal(spT.floor(x, z, slab2.y1 + .05) > 0, true);
  assert.equal(spT.blocked(x, slab1.y1 + .05, z, x, slab2.y1 + .5, z), false, 'vertical through hole2 passes above slab1');
  assert.equal(spT.blocked(x, .1, z, x, slab2.y1 + .5, z), true, 'slab1 still blocks from below the hole');
  assert.equal(spT.ledge(x, z, 0, 4), slab1.y1, 'ledge over the hole returns the next intact slab, never the demolished one');
  // hole in slab1 too: now falls to the street
  spT.openSlab({ x, y: slab1.y1 - .01, z, radius: 1.1, building: towerHouse });
  assert.equal(spT.floor(x, z, slab2.y1 + .05), 0, 'holes stacked fall through to the street');
  assert.equal(spT.blocked(x, .1, z, x, slab2.y1 + .5, z), false);
  // intact slab2 for the upper floor
  assert.ok(Math.abs(spT.floor(x + 2.5, z + 1, slab2.y1 + .05) - slab2.y1) < 1e-6);
  return `support over hole=${spT.floor(x, z, slab2.y1 + .05)}`;
});

// ---- thin volume: recess with solid bottom, no tiny rooms --------------------------------------
const thin = { k: 'house', h: 6.4, st: 0, r: .14, w: ['0000'], p: [[[0, 0], [6, 0], [6, .7], [0, .7]]] };
check('S8 thin volume yields a recess with solid bottom, no tiny closed room', () => {
  const ctx = makeCtx(), store = fixture(), sp = createSpaces(ctx, store), surf = facadeFor(thin); store.surfaces.push(surf);
  const plan = sp.ensure(surf, { x: 3, z: .3, y: 1, floor: 0 });
  assert.ok(plan.spaces.length > 0);
  assert.ok(plan.spaces.every(s => s.recess || s.kind === 'recess'), 'thin volume spaces are recesses');
  for (const s of plan.spaces) assert.ok(s.depth > 0 && s.depth < 1);
  const slab = sp.ensureSlab(thin, 1);
  assert.ok(Math.abs(sp.floor(3, .35, slab.y1 + .05) - slab.y1) < .01, 'recess has a solid floor/slab');
  return `recesses=${plan.spaces.length}, depth=${plan.spaces[0].depth.toFixed(2)}`;
});

check('S10 manual interior already present on a floor is respected, never duplicated', () => {
  const ctx = makeCtx(), store = fixture(), b = { k: 'house', h: 9.9, st: 0, r: .71, w: ['0000'], p: [[[40, 40], [49, 40], [49, 47], [40, 47]]] };
  const bid = buildingId(b), surf = facadeFor(b); store.surfaces.push(surf);
  const manual = { id: 'manual-room', building: bid, floor: 0, polygon: [[[40, 40], [45, 40], [45, 47], [40, 47]]], y0: 0, y1: 3.18, doors: [], seed: .5 };
  store.spaceRecords.push(manual);
  const sp = createSpaces(ctx, store);
  const plan = sp.ensure(surf, { x: 42, z: 42, y: 1, floor: 0 });
  assert.equal(plan.spaces.length, 1);
  assert.equal(plan.spaces[0], manual, 'manual room kept as is');
  assert.equal(store.spaceRecords.filter(s => s.floor === 0).length, 1, 'no procedural room added over the manual one');
  return 'manual space preserved';
});

check('S9 every geo.addSurface function always returns a finite number', () => {
  const geo = new Geo(); floors(geo);
  geo.addSurface(() => undefined); geo.addSurface(() => NaN); geo.addSurface(() => { throw new Error('x'); }); geo.addSurface((x, z) => x > 0 ? 2 : 0);
  assert.equal(geo.floor(-1, 0), 0);
  assert.equal(geo.floor(1, 0), 2);
  return 'bad surface functions normalized to 0';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
