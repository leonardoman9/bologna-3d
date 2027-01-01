// Offline checks for the unified breach store registry: repeated registration, opposite faces of one wall,
// independent adjacent sections, dedup/peak rules, structural blast boost, native Slabs and bounded maps.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => next(spec === 'three' ? new URL('../vendor/three.module.js', import.meta.url).href : spec, ctx) });
const { damageStore } = await import('../lib/breach-store.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 2).join(' | ')); } };

let meshSeq = 0;
function makeMesh(x0, x1, y0, y1, cols = 8, rows = 8, z = 0) {
  const pos = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) pos.push(x0 + (x1 - x0) * i / cols, y0 + (y1 - y0) * j / rows, z);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const P = Float32Array.from(pos), I = Uint32Array.from(idx);
  const geometry = {
    attributes: {
      position: {
        array: P, count: P.length / 3,
        getX: i => P[i * 3], getY: i => P[i * 3 + 1], getZ: i => P[i * 3 + 2],
        setXYZ(i, x, y, z) { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; },
        needsUpdate: false,
      },
    },
    index: { array: I, count: I.length, addUpdateRange() {}, needsUpdate: false },
  };
  const mesh = { uuid: 'mesh' + (++meshSeq), geometry, isMesh: true, position: { x: 0, y: 0, z: 0 }, updateWorldMatrix() {} };
  const snap = () => ({ pos: Array.from(P), idx: Array.from(I) });
  return { mesh, geometry, snap };
}
const sameArr = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameSnap = (a, b) => sameArr(a.pos, b.pos) && sameArr(a.idx, b.idx);

const ownerA = { id: 'A', x: 2, z: -3 };
const ownerB = { id: 'B', x: 2, z: 3 };
function surf(over = {}) {
  const a = over.a || [0, 0], b = over.b || [4, 0];
  return {
    owners: over.owners || [ownerA], kind: over.kind ?? 0, a, b,
    y0: over.y0 ?? 0, y1: over.y1 ?? 4, role: over.role || 'wall',
    attachments: over.attachments || [], faces: over.faces || [],
  };
}
function ev(id, S, hit, power, extra = {}) {
  return {
    id, source: extra.source ?? 'test', power, radius: extra.radius ?? 1.2, blast: !!extra.blast, time: extra.time ?? 1,
    contact: extra.contact, vehicle: extra.vehicle,
    hit: { id: S.id, kind: extra.kind ?? 'wall', t: .5, x: hit[0], y: hit[1], z: hit[2], nx: 0, ny: 0, nz: 1, owner: S.id },
  };
}
function quadMeshFor(S, cols = 8, rows = 8, z = 0, role = 'outer', offset = 0) {
  const m = makeMesh(S.a[0], S.b[0], S.y0, S.y1, cols, rows, z);
  return { m, face: { mesh: m.mesh, offset, material: null, role } };
}
function polyArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}
function pointInPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (((a[1] > y) !== (b[1] > y)) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

check('R1 repeated registration of the same surface coalesces without duplicating faces/owners/damage', () => {
  const store = damageStore({}), S0 = surf();
  const { m, face } = quadMeshFor(S0);
  S0.faces.push(face);
  const a = store.register(S0), b = store.register(S0);
  assert.equal(a.id, b.id, 'same stable id');
  assert.equal(store.all().length, 1, 'one surface');
  assert.equal(a.owners.length, 1, 'owner not duplicated');
  assert.equal(a.faces.length, 1, 'face not duplicated');
  assert.equal(a.thickness, .42, 'fallback THICK when only one plane is given');
  const orig = m.snap();
  const r = store.commit(ev('e1', a, [2, 2, 0], 156000));
  assert.equal(r.applied, true);
  assert.ok(store.damage(a.id).openings.length >= 1, 'real structural power 156000 opens at least one opening');
  assert.equal(store.damage(a.id).total, 156000, 'direct impact 26 x 6000 = 156000');
  assert.ok(!sameSnap(orig, m.snap()), 'journal cut triangles in the loaded mesh');
  const before = JSON.stringify({ total: store.damage(a.id).total, rev: r.revision, open: store.damage(a.id).openings.length });
  store.register(S0);
  assert.equal(JSON.stringify({ total: store.damage(a.id).total, rev: r.revision, open: store.damage(a.id).openings.length }), before, 're-registration keeps damage');
  assert.equal(store.all()[0].faces.length, 1, 'still one face');
  // opening polygon is the exact destroyed-cell contour, not its bounding rectangle
  const op = store.damage(a.id).openings[0].polygon;
  const xs = op.map(p => p[0]), ys = op.map(p => p[1]);
  const bboxArea = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  assert.ok(polyArea(op) < bboxArea * .98, 'opening polygon follows the destroyed cells (not the container rectangle)');
  return `openings=${store.damage(a.id).openings.length} area=${polyArea(op).toFixed(2)}/${bboxArea.toFixed(2)}`;
});

check('R2 two opposite faces of the same wall become one surface; thickness measured from faces', () => {
  const store = damageStore({}), S0 = surf(), T0 = surf();
  const f = quadMeshFor(S0, 8, 8, 0, 'outer', 0);
  const b = quadMeshFor(S0, 8, 8, .42, 'inner', -.42);   // canonical normal is -z: w = -z = -.42
  S0.faces.push(f.face); T0.faces.push(b.face);
  const a = store.register(S0), t = store.register(T0);
  assert.equal(a.id, t.id, 'opposite faces share the wall id');
  assert.equal(store.all().length, 1, 'one shared wall surface');
  assert.equal(a.faces.length, 2, 'both faces attached');
  assert.equal(a.owners.length, 1, 'same owner once');
  assert.equal(a.thickness, .42, 'thickness measured between the two faces');
  const o1 = f.m.snap(), o2 = b.m.snap();
  store.commit(ev('e1', a, [2, 2, 0], 156000));
  assert.ok(!sameSnap(o1, f.m.snap()), 'outer face cut');
  assert.ok(!sameSnap(o2, b.m.snap()), 'inner face cut');
  store.restore([a.id]);
  assert.ok(sameSnap(o1, f.m.snap()), 'outer face restored byte-identical');
  assert.ok(sameSnap(o2, b.m.snap()), 'inner face restored byte-identical');
  return 'faces=2 thickness=' + a.thickness;
});

check('R3 two adjacent sections damaged independently', () => {
  const store = damageStore({});
  const S1 = surf({ a: [0, 0], b: [2, 0] }), S2 = surf({ a: [2, 0], b: [4, 0] });
  const m1 = quadMeshFor(S1, 4, 8), m2 = quadMeshFor(S2, 4, 8);
  S1.faces.push(m1.face); S2.faces.push(m2.face);
  const a = store.register(S1), b = store.register(S2);
  assert.notEqual(a.id, b.id, 'sections have distinct stable ids');
  assert.equal(store.all().length, 2, 'sections kept separate');
  const o1 = m1.m.snap(), o2 = m2.m.snap();
  store.commit(ev('e1', a, [1, 2, 0], 156000));
  assert.ok(store.damage(a.id).total > 0 && store.damage(b.id).total === 0, 'only the struck section is damaged');
  assert.ok(!sameSnap(o1, m1.m.snap()) && sameSnap(o2, m2.m.snap()), 'only its mesh is cut');
  store.restore([a.id]);
  assert.ok(sameSnap(o1, m1.m.snap()) && sameSnap(o2, m2.m.snap()), 'restore touches only that section');
  store.commit(ev('e2', b, [3, 2, 0], 156000));
  assert.ok(store.damage(b.id).total > 0, 'neighbour section can be damaged after the first is restored');
  return 'two independent sections';
});

check('R4 dedup only by event id + surface; distinct events apply in full; peak only for same vehicle contact', () => {
  const store = damageStore({}), S0 = surf();
  const m = quadMeshFor(S0); S0.faces.push(m.face);
  const a = store.register(S0);
  // same event repeated is ignored
  const e1 = ev('e1', a, [2, 2, 0], 156000, { time: 10.0 });
  assert.equal(store.commit(e1).applied, true);
  const dup = store.commit(e1);
  assert.equal(dup.applied, false); assert.equal(dup.duplicate, true);
  assert.equal(store.damage(a.id).total, 156000, 'same event not applied twice');
  assert.equal(store.damage(a.id).hits, 1);
  // two distinct rockets 100 ms apart (different ids, no vehicle contact) BOTH apply full damage
  const r2 = store.commit(ev('rocket-2', a, [1.6, 2, 0], 70000, { time: 10.1, source: 'bazooka' }));
  assert.equal(r2.applied, true);
  assert.equal(r2.deltaRaw, 70000, 'distinct event keeps full power');
  assert.equal(r2.structural, 70000);
  assert.equal(store.damage(a.id).total, 226000, 'both events applied');
  assert.equal(store.damage(a.id).hits, 2);
  // continuous contact of the same vehicle: repeated reports within .45 s count only the peak increase
  const car = { id: 'car-1' };
  const c1 = store.commit(ev('c1', a, [2.2, 2, 0], 60000, { time: 20.0, source: 'crash', contact: car }));
  assert.equal(c1.structural, 60000);
  const c2 = store.commit(ev('c2', a, [2.2, 2, 0], 90000, { time: 20.1, source: 'crash', contact: car }));
  assert.equal(c2.deltaRaw, 30000, 'same vehicle contact within 0.45 s uses peak delta');
  assert.equal(c2.structural, 30000);
  const c3 = store.commit(ev('c3', a, [2.2, 2, 0], 80000, { time: 20.2, source: 'crash', contact: car }));
  assert.equal(c3.structural, 0, 'lower peak adds nothing');
  // a different vehicle contact at the same moment is independent and applies in full
  const other = { id: 'car-2' };
  const o1 = store.commit(ev('o1', a, [2.2, 2, 0], 50000, { time: 20.3, source: 'crash', contact: other }));
  assert.equal(o1.structural, 50000, 'different vehicle contact full power');
  // the first vehicle after the window counts in full again
  const c4 = store.commit(ev('c4', a, [2.2, 2, 0], 40000, { time: 21.0, source: 'crash', contact: car }));
  assert.equal(c4.structural, 40000, 'window expired');
  assert.equal(store.damage(a.id).total, 156000 + 70000 + 60000 + 30000 + 50000 + 40000);
  return 'dedup ids + contact peak ok';
});

check('R5 blast boost x1.8 is applied exactly once in structural damage', () => {
  const store = damageStore({}), S0 = surf();
  const m = quadMeshFor(S0); S0.faces.push(m.face);
  const a = store.register(S0);
  const e = ev('blast-1', a, [2, 2, 0], 156000, { blast: true, time: 20 });
  const r = store.commit(e);
  assert.equal(r.applied, true);
  assert.equal(r.deltaRaw, 156000);
  assert.equal(r.structural, 280800, '156000 x 1.8 once');
  assert.equal(store.damage(a.id).total, 280800);
  assert.equal(store.damage(a.id).raw, 156000, 'raw momentum kept separately');
  assert.ok(store.damage(a.id).openings.length >= 1, 'blast opens the wall');
  // the same event again must not boost or add anything
  const dup = store.commit(e);
  assert.equal(dup.duplicate, true);
  assert.equal(store.damage(a.id).total, 280800, 'no second boost');
  // a distinct blast rocket (different id, no contact) applies full x1.8 once more, never x1.8 twice on one event
  const r2 = store.commit(ev('blast-2', a, [2.5, 2, 0], 70000, { blast: true, time: 20.1, source: 'bazooka' }));
  assert.equal(r2.structural, 126000, 'radial 70000 x 1.8 exactly once');
  assert.equal(store.damage(a.id).total, 406800);
  // an open-face shared wall (both buildings) still boosts once per event
  const W1 = surf({ a: [10, 0], b: [20, 0], owners: [ownerA] });
  const W2 = surf({ a: [14, 0], b: [24, 0], owners: [ownerB] });
  const n1 = quadMeshFor(W1, 10, 8), n2 = quadMeshFor(W2, 10, 8);
  W1.faces.push(n1.face); W2.faces.push(n2.face);
  store.register(W1); store.register(W2);
  const spans = store.near(15, 0, 3).filter(S => !S._isSlab && S.y0 === 0);
  const shared = spans.find(S => S.owners.length === 2);
  assert.ok(shared, 'shared span found: owners ' + store.all().map(S => S.owners.length).join(','));
  assert.ok(store.all().some(S => S.id !== shared.id && S.owners.length === 1 && !S._isSlab), 'partial coincidence logically split');
  const rb = store.commit(ev('blast-shared', shared, [15, 2, 0], 70000, { blast: true, time: 30 }));
  assert.equal(rb.structural, 126000, 'boost once on shared span');
  assert.equal(store.damage(shared.id).total, 126000);
  return 'structural=' + rb.structural + ', wallTotal=' + store.damage(a.id).total;
});

check('R6 dedup/emitted maps stay bounded', () => {
  const store = damageStore({});
  const S = { owners: [ownerA], kind: 0, a: [0, 0], b: [.2, 0], y0: 0, y1: .2, role: 'wall', minPower: 1000, faces: [] };
  const a = store.register(S);
  for (let i = 0; i < 2400; i++) {
    store.commit({ id: 'below-' + i, source: 'test', power: 1, radius: .01, blast: false, time: 100 + i * .01, hit: { x: .1, y: .1, z: 0, owner: a.id } });
  }
  assert.ok(store.dedupSize() <= 2048, 'dedup bounded, got ' + store.dedupSize());
  // emitted map bounded by applied events on a tiny surface
  const S2 = { owners: [ownerA], kind: 0, a: [10, 0], b: [10.2, 0], y0: 0, y1: .2, role: 'wall', faces: [] };
  const b = store.register(S2);
  for (let i = 0; i < 2200; i++) {
    store.commit({ id: 'applied-' + i, source: 'test', power: 100, radius: .01, blast: false, time: 500 + i * 2, hit: { x: 10.1, y: .1, z: 0, owner: b.id } });
  }
  assert.ok(store.emittedSize() <= 2048, 'emitted bounded, got ' + store.emittedSize());
  return `dedup=${store.dedupSize()} emitted=${store.emittedSize()}`;
});

check('R7 native Slab: registration, spatial query, exact hole, shared holes list, commit and restore', () => {
  const store = damageStore({});
  const holes = [];      // single list shared by the two floors of the slab (contract)
  const slabInput = { id: 'slab:test:1', owners: [ownerA], polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 2.7, y1: 3.0, holes };
  const slab = store.register(slabInput);
  assert.equal(slab.id, 'slab:test:1', 'slab id stable/kept');
  assert.equal(slab.polygon.length, 4, 'slab polygon kept');
  assert.equal(store.get('slab:test:1'), slab, 'get by slab id');
  assert.equal(store.slabs.get('slab:test:1'), slab, 'public slabs registry');
  assert.equal(slab.holes, holes, 'hole list reference shared with the contract list');
  assert.equal(slab.thickness, .3);
  assert.ok(store.near(2, 2, 1).some(S => S._isSlab && S.id === slab.id), 'near finds slab by 2D footprint');
  assert.ok(store.nearBBox(1, 1, 3, 3).some(S => S.id === slab.id), 'nearBBox finds slab');
  assert.equal(store.nearSlabs(2, 2, .1).length, 1, 'nearSlabs finds slab');
  // second slab sharing the same holes list (the floor above)
  const upper = store.register({ id: 'slab:test:2', owners: [ownerA], polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 6.0, y1: 6.3, holes });
  const r = store.commit({
    id: 'slab-e1', source: 'bazooka', power: 156000, radius: 1.2, blast: false, time: 1,
    hit: { id: slab.id, kind: 'slab', t: 0, x: 2, y: 2.85, z: 2, nx: 0, ny: 1, nz: 0, owner: slab.id },
  });
  assert.equal(r.applied, true, 'slab commit applied');
  assert.equal(r.slab, true);
  assert.equal(store.damage(slab.id).total, 156000, 'slab damage tracked on the same grid logic');
  assert.ok(store.damage(slab.id).openings.length >= 1, 'slab hole derived');
  assert.ok(holes.length >= 1, 'hole pushed into the shared holes list');
  assert.ok(holes.some(poly => pointInPoly(2, 2, poly)), 'hit point inside a real hole');
  assert.ok(!holes.some(poly => pointInPoly(.1, .1, poly)), 'far intact corner stays intact');
  assert.ok(holes.some(poly => pointInPoly(2, 2, poly)), 'upper floor sees the same shared hole');
  assert.equal(upper.holes, holes);
  // opening polygon is the exact contour, not the bounding rectangle
  const holePoly = store.damage(slab.id).openings[0].polygon;
  const xs = holePoly.map(p => p[0]), ys = holePoly.map(p => p[1]);
  const bboxArea = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  assert.ok(polyArea(holePoly) < bboxArea * .98, 'slab hole follows the destroyed cells exactly');
  // restore clears the hole from the shared list and clears damage
  store.restore([slab.id]);
  assert.equal(store.damage(slab.id).total, 0);
  assert.equal(store.damage(slab.id).openings.length, 0);
  assert.equal(holes.length, 0, 'generated holes removed from the shared list on restore');
  return 'slab registered, exact hole, shared holes, restore ok';
});

check('R8 hit.id chooses the target: wall hit never damages an overlapping slab; removed id cancels', () => {
  const store = damageStore({});
  const wm = makeMesh(0, 4, 0, 4);
  const wall = store.register({ owners: [ownerA], kind: 0, a: [0, 0], b: [4, 0], y0: 0, y1: 4, role: 'wall', faces: [{ mesh: wm.mesh, offset: 0, material: null, role: 'outer' }] });
  const holes = [];
  // slab overlapping the same quota/point as the wall, id chosen so it sorts before the wall id
  const slab = store.register({ id: 'aaa-slab-overlap', owners: [ownerA], polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 0, y1: 4, holes });
  const r = store.commit({
    id: 'hit-wall', source: 'bazooka', power: 156000, radius: 1.2, blast: false, time: 1,
    hit: { id: wall.id, kind: 'wall', t: .5, x: 2, y: 2, z: 0, nx: 0, ny: 0, nz: 1, owner: ownerA },
  });
  assert.equal(r.applied, true);
  assert.equal(r.id, wall.id, 'damage goes to the hit surface id');
  assert.ok(store.damage(wall.id).total > 0 && store.damage(wall.id).openings.length > 0, 'wall damaged');
  assert.equal(store.damage(slab.id).total, 0, 'overlapping slab untouched');
  assert.equal(store.damage(slab.id).openings.length, 0); assert.equal(holes.length, 0, 'no slab hole');
  // hit identifying a removed/unknown target must cancel, never fall back to the nearest surface
  const beforeWall = store.damage(wall.id).total;
  const gone = store.commit({
    id: 'hit-removed', source: 'bazooka', power: 70000, radius: 1.2, blast: false, time: 2,
    hit: { id: 'surface-that-was-removed', kind: 'wall', t: .5, x: 2, y: 2, z: 0, nx: 0, ny: 0, nz: 1, owner: ownerA },
  });
  assert.equal(gone.applied, false, 'removed target cancels');
  assert.equal(store.damage(wall.id).total, beforeWall, 'no other surface damaged');
  assert.equal(store.damage(slab.id).total, 0, 'slab still untouched');
  return 'hit.id priority + cancel on removed id';
});

check('R9 HALF slab cells keep collision and material: only fully GONE cells make through holes', () => {
  const store = damageStore({});
  const holes = [];
  const slab = store.register({ id: 'slab-half', owners: [ownerA], polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 2.7, y1: 3.0, holes });
  // max damage below 1.0 but above .72: only HALF cells, no destroyed cell
  const r = store.commit({
    id: 'half-e', source: 'bazooka', power: 20000, radius: 1.2, blast: false, time: 1,
    hit: { id: slab.id, kind: 'slab', x: 2, y: 2.85, z: 2, owner: ownerA },
  });
  assert.equal(r.applied, true);
  assert.ok(store.damage(slab.id).total > 0);
  assert.equal(store.damage(slab.id).openings.length, 0, 'no through opening from HALF cells');
  assert.equal(holes.length, 0, 'no hole in the slab holes list');
  assert.ok(store.near(2, 2, .2).some(S => S.id === slab.id), 'slab still present and colliding');
  // a full power hit destroys cells and opens the hole
  const r2 = store.commit({
    id: 'full-e', source: 'bazooka', power: 156000, radius: 1.2, blast: false, time: 2,
    hit: { id: slab.id, kind: 'slab', x: 2, y: 2.85, z: 2, owner: ownerA },
  });
  assert.equal(r2.applied, true);
  assert.ok(store.damage(slab.id).openings.length >= 1, 'GONE cells create a through hole');
  assert.ok(holes.some(poly => pointInPoly(2, 2, poly)), 'hole covers the hit');
  return 'HALF keeps slab, GONE opens';
});

check('R10 invalidation is scoped to the structure id, hides from queries, and tower-restore reactivates it', () => {
  const store = damageStore({});
  const tower = { id: 'tower-1', x: 20, z: -3 }, house = { id: 'house-1', x: 20, z: 4 };
  const wmT = makeMesh(18, 22, 0, 4), wmH = makeMesh(18, 22, 0, 4, 8, 8, 2);
  const towerWall = store.register({ owners: [tower], kind: 2, a: [18, 0], b: [22, 0], y0: 0, y1: 4, role: 'wall', faces: [{ mesh: wmT.mesh, offset: 0, material: null, role: 'outer' }] });
  const houseWall = store.register({ owners: [house], kind: 0, a: [18, 2], b: [22, 2], y0: 0, y1: 4, role: 'wall', faces: [{ mesh: wmH.mesh, offset: 0, material: null, role: 'outer' }] });
  const area = { x: 20, z: 1, r: 4, reason: 'tower-collapse', id: 'tower-1', box: [16, -4, 24, 4] };
  const inv = store.invalidate(area);
  assert.deepEqual(inv, [towerWall.id], 'only the tower owner is invalidated, not the house in the same area');
  assert.ok(!store.get(houseWall.id).invalidated, 'house not invalidated');
  assert.equal(store.get(towerWall.id).invalidated, true);
  // invalidated surface is NOT returned by any query and cannot be damaged
  assert.ok(!store.near(20, 0, 5).some(S => S.id === towerWall.id), 'near excludes invalidated tower');
  assert.ok(store.near(20, 0, 5).some(S => S.id === houseWall.id), 'near still returns the house');
  assert.ok(!store.nearBBox(16, -4, 24, 4).some(S => S.id === towerWall.id), 'nearBBox excludes invalidated');
  assert.ok(!store.nearSurfaces(20, 0, 5).some(S => S.id === towerWall.id), 'nearSurfaces excludes invalidated');
  assert.ok(!store.nearSlabs(20, 0, 5).some(S => S.id === towerWall.id));
  const blocked = store.commit({ id: 'tower-hit-1', source: 'bazooka', power: 156000, radius: 1.2, blast: false, time: 1, hit: { id: towerWall.id, x: 20, y: 2, z: 0, owner: tower } });
  assert.equal(blocked.applied, false); assert.equal(blocked.invalidated, true);
  assert.equal(store.damage(towerWall.id).total, 0);
  const houseHit = store.commit({ id: 'house-hit', source: 'bazooka', power: 156000, radius: 1.2, blast: false, time: 2, hit: { id: houseWall.id, x: 20, y: 2, z: 2, owner: house } });
  assert.equal(houseHit.applied, true, 'unrelated house still takes damage');
  // tower-restore from D reactivates only that tower
  store.invalidate({ ...area, reason: 'tower-restore' });
  assert.ok(!store.get(towerWall.id).invalidated, 'invalidated cleared on tower-restore');
  assert.ok(store.near(20, 0, 5).some(S => S.id === towerWall.id), 'reactivated tower is queryable again');
  const towerHit = store.commit({ id: 'tower-hit-2', source: 'bazooka', power: 156000, radius: 1.2, blast: false, time: 3, hit: { id: towerWall.id, x: 20, y: 2, z: 0, owner: tower } });
  assert.equal(towerHit.applied, true, 'reactivated tower is hittable again');
  assert.ok(store.damage(towerWall.id).total > 0);
  // explicit reactivation API also works
  store.invalidate({ ...area, reason: 'tower-collapse' });
  assert.ok(!store.near(20, 0, 5).some(S => S.id === towerWall.id));
  store.reactivate({ ...area, reason: 'restore' });
  assert.ok(!store.get(towerWall.id).invalidated && store.near(20, 0, 5).some(S => S.id === towerWall.id));
  return 'scoped invalidate + query exclusion + reactivate';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
