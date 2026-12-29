// Offline integration of the real damage store and the real breach layer runtime (no simulated store):
// wall + slab registration, real structural events (156000 direct, 70000 radial), distinct rockets 100 ms apart,
// passable hole, slab hole, byte-identical restore/mend, and the deferred rebuild queue driven by the layer update.
// D's lib/breach-hit.js is optional here: when present in the worktree the same trace is also checked with it;
// otherwise the combined D test remains for the integration branch.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { damageStore } = await import('../lib/breach-store.js');
const { add: addBreach } = await import('../layers/breach.js');

const results = [];
const checks = [];
const check = (name, fn) => checks.push({ name, fn });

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
    attributes: { position: { array: P, count: P.length / 3, getX: i => P[i * 3], getY: i => P[i * 3 + 1], getZ: i => P[i * 3 + 2], setXYZ(i, x, y, z) { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; }, needsUpdate: false } },
    index: { array: I, count: I.length, addUpdateRange() {}, needsUpdate: false },
  };
  return { mesh: { uuid: 'im' + (++meshSeq), geometry, isMesh: true, position: { x: 0, y: 0, z: 0 }, updateWorldMatrix() {} }, geometry, snap: () => ({ pos: Array.from(P), idx: Array.from(I) }) };
}
function makeSlabMesh(x0, x1, z0, z1, y, n = 8) {
  const pos = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * j / n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  const P = Float32Array.from(pos), I = Uint32Array.from(idx);
  const geometry = {
    attributes: { position: { array: P, count: P.length / 3, getX: i => P[i * 3], getY: i => P[i * 3 + 1], getZ: i => P[i * 3 + 2], setXYZ(i, x, yy, z) { P[i * 3] = x; P[i * 3 + 1] = yy; P[i * 3 + 2] = z; }, needsUpdate: false } },
    index: { array: I, count: I.length, addUpdateRange() {}, needsUpdate: false },
  };
  return { mesh: { uuid: 'ism' + (++meshSeq), geometry, isMesh: true, position: { x: 0, y: 0, z: 0 }, updateWorldMatrix() {} }, geometry, snap: () => ({ pos: Array.from(P), idx: Array.from(I) }) };
}
const sameArr = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameSnap = (a, b) => sameArr(a.pos, b.pos) && sameArr(a.idx, b.idx);
function pointInPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (((a[1] > y) !== (b[1] > y)) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

async function runtimeCtx() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const log = [];
  const geo = { height: () => 0, floor: () => 0, vfloor: () => 0, holes: [], walkIn: [], inBuilding: () => null, solid: { near: () => [] }, walls: { near: () => [] }, floorFor: null };
  const ctx = {
    scene, camera, geo, mode: 'walk', quality: 2, data: { buildings: [] }, player: { x: 0, z: 0 }, actions: [], focus: { x: 0, z: 0 },
    uniforms: { uNight: { value: 0 }, uHour: { value: 12 } },
    facade: new THREE.MeshLambertMaterial(), boardMaterial: new THREE.MeshLambertMaterial(),
    bus: { on() {}, emit() {} }, log,
    physics: { pool() { return { add() { return { setTranslation() { return this; }, setRotation() { return this; } }; }, forget() {}, onRest: null, onWake: null, world: { removeCollider() {}, createRigidBody() { return { setBodyType() {} }; } } }; } },
    mendFar() {},
  };
  const tick = await addBreach(ctx);
  const store = damageStore(ctx);
  return { ctx, tick, store, log };
}

const owner = { id: 'owner', x: 2, z: -3 };
function wallSurface(store, mesh) {
  return store.register({
    owners: [owner], kind: 0, a: [0, 0], b: [4, 0], y0: 0, y1: 4, role: 'wall',
    faces: [{ mesh, offset: 0, material: null, role: 'outer' }],
  });
}

check('I1 wall + slab registered in the real store; real structural 156000 event opens an exact hole', async () => {
  const { store } = await runtimeCtx();
  const wm = makeMesh(0, 4, 0, 4), sm = makeSlabMesh(0, 4, 0, 4, 2.85);
  const ow = wm.snap(), os = sm.snap();
  const wall = wallSurface(store, wm.mesh);
  const holes = [];
  const slab = store.register({ id: 'slab:integration', owners: [owner], polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 2.7, y1: 3.0, holes, faces: [{ mesh: sm.mesh, offset: 0, material: null, role: 'slab' }] });
  assert.equal(store.get(wall.id), wall);
  assert.equal(store.get('slab:integration'), slab);
  assert.ok(store.near(2, 0, 1).some(S => S.id === wall.id));
  assert.ok(store.near(2, 2, 1).some(S => S.id === slab.id));
  const r = store.commit({
    id: 'rocket-1', source: 'bazooka', hit: { id: wall.id, kind: 'wall', t: .5, x: 2, y: 2, z: 0, nx: 0, ny: 0, nz: 1, owner: wall.id },
    power: 156000, radius: 1.6, blast: false, time: 1,
  });
  assert.equal(r.applied, true);
  assert.equal(r.structural, 156000, 'direct impact 26 x 6000');
  assert.ok(store.damage(wall.id).openings.length >= 1, 'opening from real event');
  const op = store.damage(wall.id).openings.find(o => o.through !== false);
  assert.ok(op, 'a through opening exists');
  assert.ok(pointInPoly(2, 2, op.polygon), 'opening polygon covers the hit point (passable hole)');
  assert.ok(!pointInPoly(.2, .2, op.polygon), 'opening polygon does not include intact corners');
  // second rocket with a distinct id 100 ms later applies its full structural power
  const r2 = store.commit({
    id: 'rocket-2', source: 'bazooka', hit: { id: wall.id, kind: 'wall', t: .4, x: 1.6, y: 2, z: 0, nx: 0, ny: 0, nz: 1, owner: wall.id },
    power: 70000, radius: 1.2, blast: false, time: 1.1,
  });
  assert.equal(r2.applied, true);
  assert.equal(r2.structural, 70000);
  assert.equal(store.damage(wall.id).total, 226000, 'both rockets applied');
  // blast structural boost once on a real radial value 70000 x kk^2 (kk=1)
  const rb = store.commit({
    id: 'rocket-blast', source: 'bazooka', hit: { id: wall.id, kind: 'wall', t: .6, x: 2.4, y: 2, z: 0, nx: 0, ny: 0, nz: 1, owner: wall.id },
    power: 70000, radius: 1.4, blast: true, time: 2,
  });
  assert.equal(rb.structural, 126000, '70000 x 1.8 once');
  // slab event
  const rs = store.commit({
    id: 'rocket-slab', source: 'bazooka', hit: { id: slab.id, kind: 'slab', t: 0, x: 2, y: 2.85, z: 2, nx: 0, ny: 1, nz: 0, owner: slab.id },
    power: 156000, radius: 1.2, blast: false, time: 3,
  });
  assert.equal(rs.applied, true); assert.equal(rs.slab, true);
  assert.ok(holes.length >= 1, 'slab hole pushed into the shared holes list');
  assert.ok(holes.some(poly => pointInPoly(2, 2, poly)), 'slab hole covers the hit');
  // optional combined check with D's real tracer when it exists in this worktree
  let dNote = 'D module not in this worktree (combined trace left to integration branch)';
  let hitMod = null;
  try { hitMod = await import('../lib/breach-hit.js'); } catch { /* D not merged here */ }
  if (hitMod && typeof hitMod.traceDamage === 'function') {
    const ctx2 = { damageStore: store };
    const out = {};
    const beforeHit = hitMod.traceDamage(ctx2, 2, 2, -2, 2, 2, 2, out);
    assert.equal(beforeHit, false, 'ray at the opened hit passes through the through opening');
    const slabHit = hitMod.traceDamage(ctx2, 2, 5, 2, 2, 0, 2, out);
    assert.equal(slabHit, false, 'vertical ray passes through the slab hole');
    dNote = 'D tracer verified';
  }
  // restore/mend byte-identical
  assert.ok(!sameSnap(ow, wm.snap()) && !sameSnap(os, sm.snap()), 'both meshes really damaged before restore');
  store.restore([wall.id, slab.id]);
  assert.ok(sameSnap(ow, wm.snap()) && sameSnap(os, sm.snap()), 'restore byte-identical for wall and slab meshes');
  assert.equal(store.damage(wall.id).total, 0); assert.equal(store.damage(slab.id).total, 0);
  assert.equal(holes.length, 0, 'slab holes cleared');
  // damage again and mend far away
  store.commit({ id: 'rocket-mend', source: 'bazooka', power: 156000, radius: 1.3, blast: false, time: 5, hit: { x: 2, y: 2, z: 0, owner: wall.id } });
  store.commit({ id: 'slab-mend', source: 'bazooka', power: 156000, radius: 1.1, blast: false, time: 6, hit: { x: 2, y: 2.85, z: 2, owner: slab.id } });
  const restored = store.mend(() => true);
  assert.ok(restored.includes(wall.id) && restored.includes(slab.id), 'mend restores both atomically');
  assert.ok(sameSnap(ow, wm.snap()) && sameSnap(os, sm.snap()), 'mend byte-identical');
  assert.equal(holes.length, 0);
  assert.equal(store.journalSize(), 0);
  return `wall+slab; through=${!!op}; ${dNote}`;
});

check('I2 deferred rebuild queue runs from the real layer update loop and syncs spaces after publication', async () => {
  const { store, tick, log } = await runtimeCtx();
  let rebuildCalls = 0, committed = 0, disposed = 0;
  store.geometry = {
    rebuild(surface) {
      rebuildCalls++;
      return (function* () {
        log.push('rebuild-start:' + store.damage(surface.id).revision);
        for (let i = 0; i < 6; i++) { const end = performance.now() + 0.9; while (performance.now() < end) { /* slow slice */ } yield i; }
        log.push('rebuild-done:' + store.damage(surface.id).revision);
        return { commit() { committed++; log.push('mesh-published:' + store.damage(surface.id).revision); }, dispose() { disposed++; } };
      })();
    },
    restore() { log.push('geometry-restore'); }, dispose() {},
  };
  store.spaces = {
    ensure() { log.push('spaces-ensure'); },
    sync(ids) { log.push('spaces-sync:' + ids.map(id => store.damage(id).revision).join(',')); },
  };
  const wm = makeMesh(0, 4, 0, 4);
  const wall = wallSurface(store, wm.mesh);
  store.commit({ id: 'rocket-runtime', source: 'bazooka', power: 156000, radius: 1.4, blast: false, time: 1, hit: { x: 2, y: 2, z: 0, owner: wall.id } });
  assert.ok(store.pending() > 0, 'rebuild queued after commit');
  assert.ok(!log.some(x => x.startsWith('spaces-sync')), 'spaces.sync not run before the deferred mesh publication');
  // drive only the real layer update (no manual store.update/flush)
  let ticks = 0;
  while (store.pending() > 0 && ticks++ < 60) tick(.01);
  assert.equal(store.pending(), 0, 'layer update drained the queue');
  assert.equal(rebuildCalls, 1);
  assert.equal(committed, 1, 'mesh published by the layer runtime');
  assert.equal(disposed, 0);
  const rev = store.damage(wall.id).revision;
  const ensureI = log.indexOf('spaces-ensure');
  const pubI = log.indexOf('mesh-published:' + rev);
  const syncI = log.indexOf('spaces-sync:' + rev);
  assert.ok(ensureI >= 0 && pubI > ensureI && syncI > pubI, 'ensure < mesh publish < sync on the same revision: ' + log.join(' > '));
  // invalidation cancels queued work and blocks later damage/rebuild
  store.commit({ id: 'rocket-runtime-2', source: 'bazooka', power: 70000, radius: 1.1, blast: false, time: 2, hit: { x: 1.6, y: 2, z: 0, owner: wall.id } });
  store.invalidate({ x: 2, z: 0, r: 1.5, reason: 'collapse' });
  const before = store.damage(wall.id).total;
  const blocked = store.commit({ id: 'rocket-runtime-3', source: 'bazooka', power: 156000, radius: 1.2, blast: false, time: 3, hit: { x: 2, y: 2, z: 0, owner: wall.id } });
  assert.equal(blocked.invalidated, true);
  assert.equal(store.damage(wall.id).total, before);
  for (let i = 0; i < 10; i++) tick(.01);
  assert.equal(store.pending(), 0);
  return `ticks=${ticks}, calls=${rebuildCalls}, committed=${committed}`;
});

for (const { name, fn } of checks) {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); }
  catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 3).join(' | ')); }
}
const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
