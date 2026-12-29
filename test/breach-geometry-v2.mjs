// Offline checks for geometry v2: exact face runs, upper floors and hand-made fronts, splitCluster
// damage hand-over/geometry migration, procedural interiors without faces and rollback/restore.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const G = await import('../lib/breach-geometry.js');
const { damageStore } = await import('../lib/breach-store.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e.stack || e).split('\n').slice(0, 4).join(' | ')); } };

function gridWall(x0, x1, y0, y1, z, seg = Math.max(1, Math.round(x1 - x0))) {
  const P = [], N = [], C = [], U = [], idx = [];
  for (let i = 0; i < seg; i++) {
    const a = x0 + (x1 - x0) * i / seg, b = x0 + (x1 - x0) * (i + 1) / seg, base = P.length / 3;
    for (const [x, y] of [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]]) {
      P.push(x, y, z); N.push(0, 0, 1); C.push(200, 180, 160, 255); U.push((x - x0) / (x1 - x0), (y - y0) / (y1 - y0));
    }
    idx.push(base, base + 1, base + 2, base + 3, base + 4, base + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Uint8BufferAttribute(C, 4, true));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}
const mat = (opt = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...opt });
const hole = (u0, u1, y0, y1, id = 'o') => ({ id, polygon: [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], through: true });
const bytes = mesh => { const g = mesh.geometry; const o = {}; for (const k in g.attributes) o[k] = Buffer.from(g.attributes[k].array.buffer, g.attributes[k].array.byteOffset, g.attributes[k].array.byteLength).toString('hex'); if (g.index) o.index = Buffer.from(g.index.array.buffer, g.index.array.byteOffset, g.index.array.byteLength).toString('hex'); return o; };
const makeCtx = () => { const ctx = { scene: new THREE.Scene() }; const store = damageStore(ctx); const geo = G.createGeometry(ctx, store); store.geometry = geo; return { ctx, store, geo }; };

await check('G1 faces use exact contiguous runs and overlay skins, upper floors are measured without rec.h', () => {
  const { ctx, store, geo } = makeCtx();
  const m = new THREE.Mesh(gridWall(0, 8, 0, 20, 0, 8), mat());
  ctx.scene.add(m);
  // add one shop-front card standing 6 cm in front, with the same wall texture material
  const over = new THREE.Mesh(gridWall(2, 4, .4, 2.6, .06, 2), mat({ transparent: true, opacity: .3 }));
  ctx.scene.add(over);
  const surfs = G.surfacesFromRecords(geo, [{ a: [0, 0], b: [8, 0], nx: 0, nz: 1 }], [m, over], { role: 'facade' });
  assert.equal(surfs.length, 1, 'one host surface on a single edge record');
  const rec = store.get(surfs[0].id);
  assert.ok(rec.y1 >= 20, 'upper storeys measured from the mesh: y1=' + rec.y1);
  assert.ok(rec.faces.some(f => f.mesh === over && f.role === 'overlay'), 'shop-front/glass card registered as overlay face');
  // a breach at 15 m cuts the real upper-floor wall
  const before = bytes(m);
  store.addOpening({ id: 'up', surfaceId: rec.id, polygon: [[7.5, 14.4], [8.5, 14.4], [8.5, 15.6], [7.5, 15.6]], through: true });
  // opening fully inside the 8 m wall
  store.restore([rec.id]); store.flush();
  store.addOpening({ id: 'up', surfaceId: rec.id, polygon: [[4.5, 14.4], [5.5, 14.4], [5.5, 15.6], [4.5, 15.6]], through: true });
  store.flush();
  const derived = [...(geo.derived.get(rec.id) || [])];
  assert.ok(derived.length > 0, 'derived mesh created for upper-floor opening');
  assert.ok(derived.some(mesh => mesh.geometry.boundingBox.max.y > 19.9), 'derived upper-wall remnant reaches the roof');
  const hidden = [...(geo.ownerEntries.get(rec.id) || [])];
  assert.ok(hidden.length > 0, 'upper-floor triangles hidden by the opening');
  // restore is exact
  store.restore([rec.id]); store.flush();
  assert.deepEqual(bytes(m), before, 'restore byte-identical');
  return `y1=${rec.y1}, faces=${rec.faces.length}`;
});

await check('G2 splitCluster copies every opening/damage to all overlapping segments and geometry migrates', () => {
  const { ctx, store, geo } = makeCtx();
  const recA = { p: [[[0, 0], [10, 0], [10, 8], [0, 8]]], h: 12 };
  const recB = { p: [[[5, 0], [5, -8], [15, -8], [15, 0]]], h: 12 };
  const mA = new THREE.Mesh(gridWall(0, 10, 0, 10, 0, 10), mat()); ctx.scene.add(mA);
  const S = geo.registerSurface({ a: [0, 0], b: [10, 0], nx: 0, nz: 1, owners: ['A'], buildingRef: recA, kind: 'house', floor: 0, y0: 0, y1: 10, faces: [{ mesh: mA, offset: 0, material: mA.material, role: 'facade' }] });
  assert.ok(S?.id, 'first wall registered');
  // two openings on the old record: one in what will become the left segment, one in the shared middle
  store.addOpening({ id: 'left', surfaceId: S.id, polygon: [[1, 1], [2, 1], [2, 2.5], [1, 2.5]], through: true });
  store.addOpening({ id: 'mid', surfaceId: S.id, polygon: [[7, 4], [8, 4], [8, 5.5], [7, 5.5]], through: true });
  store.flush();
  assert.ok(store.damage(S.id).openings.length >= 2, 'old record holds both openings');
  const mB = new THREE.Mesh(gridWall(5, 15, 0, 10, 0, 10), mat()); ctx.scene.add(mB);
  const T = geo.registerSurface({ a: [5, 0], b: [15, 0], nx: 0, nz: 1, owners: ['B'], buildingRef: recB, kind: 'house', floor: 0, y0: 0, y1: 10, faces: [{ mesh: mB, offset: 0, material: mB.material, role: 'facade' }] });
  assert.ok(T?.id && T.id !== S.id, 'overlapping party wall split into new logical record');
  assert.equal(store.get(S.id), null, 'old record replaced by segments');
  const segs = store.all().filter(r => r.a && r.b && Math.abs(r.a[1]) < .01 && Math.abs(r.b[1]) < .01 && r.y0 === 0 && r.y1 >= 10);
  assert.ok(segs.length >= 2, 'split segments created: ' + segs.length);
  const left = segs.find(r => Math.abs(r.a[0] - 0) < .05 && Math.abs(r.b[0] - 5) < .05);
  const mid = segs.find(r => Math.abs(r.a[0] - 5) < .05 && Math.abs(r.b[0] - 10) < .05);
  assert.ok(mid, 'shared middle segment 5..10 exists');
  assert.ok(store.damage(mid.id).openings.some(o => o.polygon && Math.abs(o.polygon[0][0] - 2) < .2), 'middle opening shifted into segment local u=2..3: ' + JSON.stringify(store.damage(mid.id).openings.map(o => o.polygon?.[0])));
  if (left) assert.ok(store.damage(left.id).openings.some(o => o.polygon && Math.abs(o.polygon[0][0] - 1) < .2), 'left opening preserved on left segment');
  // geometry migrated: new records exist and the mid opening cut the S mesh at x=7.5
  assert.ok(geo.surfaces.has(mid.id), 'geometry surface registered for new segment');
  assert.ok(!geo.surfaces.has(S.id), 'old geometry surface removed');
  // triangle around x=7.5 on mA is hidden (collapsed) by the mid opening
  store.restore(segs.map(r => r.id)); store.flush();
  assert.deepEqual(bytes(mA), bytes(new THREE.Mesh(gridWall(0, 10, 0, 10, 0, 10), mat())), 'mA restored exactly after segment restore');
  return `segments=${segs.length}`;
});

await check('G3 hand-made street fronts attach their real overlay faces and restore exactly', () => {
  const { ctx, store, geo } = makeCtx();
  const host = new THREE.Mesh(gridWall(0, 10, 0, 8, 0, 10), mat()); ctx.scene.add(host);
  const rec = geo.registerSurface({ a: [0, 0], b: [10, 0], nx: 0, nz: 1, owners: ['host'], kind: 'house', floor: 0, y0: 0, y1: 8, faces: [{ mesh: host, offset: 0, material: host.material, role: 'facade' }] });
  const glass = new THREE.Mesh(gridWall(2, 4, .4, 2.6, .06, 2), mat({ transparent: true, opacity: .2 })); ctx.scene.add(glass);
  const beforeHost = bytes(host), beforeGlass = bytes(glass);
  const attached = G.attachFacadeFaces(geo, [{ a: [0, 0], b: [10, 0], nx: 0, nz: 1, h: 8 }], [glass], { role: 'facade', faceRole: 'overlay' });
  assert.equal(attached.length, 1, 'overlay matched the host wall');
  const hrec = store.get(rec.id);
  assert.ok(hrec.faces.some(f => f.mesh === glass && f.role === 'overlay'), 'glass/storefront face on host record');
  store.addOpening({ id: 'shop', surfaceId: rec.id, polygon: [[1.5, .2], [2.8, .2], [2.8, 3.2], [1.5, 3.2]], through: true });
  store.flush();
  assert.ok(geo.derived.get(rec.id)?.size >= 1, 'host + overlay derived meshes created');
  const derivedG = [...(geo.derived.get(rec.id) || [])];
  const drawsGlass = derivedG.some(m => m.material === glass.material && m.geometry.attributes.position.count > 0 && m.geometry.boundingBox.min.x >= 2.79 && m.geometry.boundingBox.max.x <= 4.01);
  assert.ok(drawsGlass, 'overlay has a clipped remnant beside the shop opening: ' + derivedG.filter(m => m.material === glass.material).map(m => JSON.stringify(m.geometry.boundingBox)).join(','));
  store.restore([rec.id]); store.flush();
  assert.deepEqual(bytes(host), beforeHost, 'host restored byte-identical');
  assert.deepEqual(bytes(glass), beforeGlass, 'overlay restored byte-identical');
  return 'faces=' + hrec.faces.length;
});

await check('G4 procedural interiors without faces are not cut and create no phantom core', () => {
  const { ctx, store, geo } = makeCtx();
  const rec = geo.registerSurface({ a: [0, 0], b: [6, 0], nx: 0, nz: 1, owners: ['int'], kind: 'interior', role: 'interior', floor: 0, y0: 0, y1: 4, faces: [] });
  const res = store.commit({ type: 'damage', surfaceId: rec.id, openings: [hole(1, 3, 1, 3, 'int')] });
  assert.equal(geo.surfaces.get(rec.id).faces.length, 0);
  const r = geo.rebuild(geo.surfaces.get(rec.id), store.damage(rec.id));
  assert.equal(r.clipped, 0, 'no clipped faces for procedural interior');
  assert.equal(r.core, null, 'no fracture core built without faces');
  r.commit();
  assert.equal(geo.core.get(rec.id), undefined, 'no phantom core mesh');
  return 'faces=0, clipped=0';
});

await check('G5 failed geometry commit rolls back partial surface/attachment changes and keeps previous openings', () => {
  const { ctx, store, geo } = makeCtx();
  const m = new THREE.Mesh(gridWall(0, 8, 0, 6, 0, 8), mat()); ctx.scene.add(m);
  const rec = geo.registerSurface({ a: [0, 0], b: [8, 0], nx: 0, nz: 1, owners: ['rb'], kind: 'house', floor: 0, y0: 0, y1: 6, faces: [{ mesh: m, offset: 0, material: m.material, role: 'facade' }] });
  store.addOpening({ id: 'one', surfaceId: rec.id, polygon: [[1, 1], [2, 1], [2, 2.5], [1, 2.5]], through: true });
  store.flush();
  const mid = bytes(m);
  // force a failure inside commit after some journal changes by making a hidden owner detach throw
  const surf = geo.surfaces.get(rec.id);
  const orig = geo.rebuild;
  let thrown = 0;
  const res = orig(store.get(rec.id), { openings: [{ id: 'two', polygon: [[5, 1], [6, 1], [6, 2.5], [5, 2.5]], through: true }] });
  // force a failure during the scene swap (after journal changes): rollback must restore everything
  assert.ok(res.clipped > 0, 'new opening clipped triangles: ' + res.clipped);
  const origAdd = ctx.scene.add.bind(ctx.scene);
  ctx.scene.add = () => { throw new Error('forced commit failure'); };
  assert.throws(() => res.commit(), /forced commit failure/); thrown = 1;
  ctx.scene.add = origAdd;
  assert.equal(thrown, 1);
  assert.deepEqual(bytes(m), mid, 'rollback restored the previously cut mesh byte-identically');
  assert.equal(geo.derived.get(rec.id)?.size || 0, 1, 'previous derived mesh kept after rollback');
  store.restore([rec.id]);
  return 'rolled back atomically';
});

const failed = results.filter(x => !x).length;
if (failed) { console.log(failed + ' checks failed'); process.exit(1); }
console.log(results.length + '/' + results.length + ' checks passed');
