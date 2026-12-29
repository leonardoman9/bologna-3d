// Offline checks for sliced Wall rebuilds, coalescing/budget/cancel via the shared work queue (real production modules).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { Wall } = await import('../lib/breach-wall.js');
const { workQueue } = await import('../lib/tower-recut-queue.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0,2).join(' | ')); } };

function facade(n) {
  const P = [], N = [], C = [], U = [], I = [], G = [], idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x0 = -10 + 20 * i / n, x1 = -10 + 20 * (i + 1) / n, y0 = 12 * j / n, y1 = 12 * (j + 1) / n, a = P.length / 3;
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) { P.push(x, y, 0); N.push(0, 0, 1); C.push(0.8, 0.7, 0.6); U.push(i / n, j / n); G.push(0); I.push(0, 0, 0, 0, 1, 0, 0.5); }
    idx.push(a, a + 1, a + 2, a + 3, a + 4, a + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(I, 4)); g.setAttribute('aGround', new THREE.Float32BufferAttribute(G, 1));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
function makeWall(n = 24) {
  const mesh = new THREE.Mesh(facade(n), new THREE.MeshLambertMaterial()); mesh.updateMatrixWorld(true);
  const mats = { facade: new THREE.MeshLambertMaterial(), damaged: new THREE.MeshLambertMaterial(), inside: new THREE.MeshLambertMaterial() };
  const w = new Wall({ x: 0, z: 0, nx: 0, nz: 1, lo: -3.6, hi: 3.6, top: 12, building: { h: 13, k: 'house', st: 0, p: [[[-10, 0], [10, 0], [10, -10], [-10, -10]]] } }, mats);
  w.groundAt = () => 0; w.height = () => 0; w.level = null;
  w.cut(mesh, false);
  w.room = { u0: -3.2, u1: 3.2, D: 3, H: 3.15 }; w.ceil = 3.15;
  return w;
}
function snap(w) {
  const out = {};
  for (const name of ['panel', 'core']) { const m = w.meshes[name]; if (!m) { out[name] = null; continue; } const g = m.geometry, attrs = {}; for (const k in g.attributes) attrs[k] = g.attributes[k].array; out[name] = { attrs, index: g.index ? g.index.array : null }; }
  return out;
}
const sameArr = (a, b) => a === b || (a && b && a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0);
const sameSnap = (a, b, msg) => {
  for (const name of ['panel', 'core']) {
    if (!a[name] || !b[name]) { assert.equal(!!a[name], !!b[name], msg + ' (' + name + ' presence)'); continue; }
    assert.ok(sameArr(a[name].index, b[name].index), msg + ' (' + name + ' index)');
    assert.deepEqual(Object.keys(a[name].attrs).sort(), Object.keys(b[name].attrs).sort(), msg + ' (' + name + ' attrs)');
    for (const k in a[name].attrs) assert.ok(sameArr(a[name].attrs[k], b[name].attrs[k]), msg + ' (' + name + '.' + k + ')');
  }
};
const reseed = s => { let x = s; Math.random = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296; };
const blow1 = w => { reseed(11); w.blow(0, 1.5, 1.6, 1.4, 156000, [-3.2, 3.2], 3.15, true); };
const blow2 = w => { reseed(22); w.blow(1.1, 2.2, 1.2, 1.1, 120000, [-3.2, 3.2], 3.15, true); };

check('D1 Wall buildSteps gives byte-identical panel/core and yields many slices', () => {
  const a = makeWall(), b = makeWall();
  blow1(a); blow1(b);
  a.build(true);
  let steps = 0, it = b.buildSteps(true), r; while (!(r = it.next()).done) steps++;
  sameSnap(snap(a), snap(b), 'geometry differs between sync build and sliced build');
  assert.ok(steps > 10, `expected many slices, got ${steps}`);
  // core-only second pass (pendingCore) must match too
  const c = makeWall(), d = makeWall(); blow1(c); blow1(d); c.build(false); d.build(false); c.build(false); d.build(false);
  sameSnap(snap(c), snap(d), 'panel+core two-step differs');
  return `slices=${steps}`;
});

check('D2 workQueue 2ms budget drains Wall rebuild; coalesced second blow matches synchronous rebuild', () => {
  let t = 0; const queue = workQueue(2, () => t);
  const w = makeWall(), ref = makeWall();
  blow1(w); blow1(ref);
  let maxRan = 0;
  const schedule = gen => {
    queue.schedule(w, gen, () => (function* () { for (const _ of w.buildSteps(false)) { t += 1; maxRan = Math.max(maxRan, 1); yield; } })());
  };
  schedule(1);
  queue.update();     // first slice(s) only
  assert.ok(queue.pending === 1, 'job still pending after one slice');
  blow2(w); blow2(ref);
  queue.schedule(w, 2, () => (function* () { for (const _ of w.buildSteps(false)) { t += 1; yield; } })());
  let updates = 0; while (queue.pending && updates++ < 5000) { const before = t; queue.update(); assert.ok(t - before <= 2 || t === before, 'budget exceeded: ' + (t - before) + 'ms'); }
  assert.equal(queue.pending, 0, 'not drained');
  // synchronous reference: panel then core until quiet
  for (let pass = 0; pass < 4; pass++) { ref.build(false); if (!ref.dirty && !ref.pendingCore) break; }
  // final core must be built as the queue runs the extra pendingCore pass; compare core+panel
  const ws = snap(w), rs = snap(ref);
  assert.equal(!!ws.core, !!rs.core, 'core presence');
  if (ws.core) sameSnap({ core: ws.core }, { core: rs.core }, 'coalesced final core differs');
  return `updates=${updates}, slices clock=${t}ms`;
});

check('D3 cancel on unload/repair stops pending work; no stale rebuild after cancel', () => {
  let t = 0; const queue = workQueue(2, () => t), w = makeWall(), ref = makeWall();
  blow1(w); blow1(ref);
  let steps = 0;
  queue.schedule(w, 1, () => (function* () { for (const _ of w.buildSteps(false)) { t += 1; steps++; yield; } })());
  queue.update(); const s1 = steps;
  assert.ok(queue.pending === 1);
  assert.equal(queue.cancel(w), true); assert.equal(queue.pending, 0);
  for (let i = 0; i < 20; i++) queue.update();
  assert.equal(steps, s1, 'work continued after cancel');
  // repair/unload path: a later synchronous build still yields the same result as a twin wall
  blow1(w); w.build(true); blow1(ref); ref.build(true);
  sameSnap(snap(ref), snap(w), 'post-cancel rebuild differs');
  return `stopped at ${s1} slices`;
});

check('D6 Wall.cut removes both faces of a shared wall (either orientation)', () => {
  const g = facade(6); const m1 = new THREE.Mesh(g, new THREE.MeshLambertMaterial()); m1.updateMatrixWorld(true);
  const g2 = facade(6), N2 = g2.attributes.normal; for (let i = 0; i < N2.count; i++) N2.setXYZ(i, -N2.getX(i), -N2.getY(i), -N2.getZ(i));
  const m2 = new THREE.Mesh(g2, new THREE.MeshLambertMaterial()); m2.updateMatrixWorld(true); m2.position.z = 0; // opposite face on the same plane
  const mats = { facade: new THREE.MeshLambertMaterial(), damaged: new THREE.MeshLambertMaterial(), inside: new THREE.MeshLambertMaterial() };
  const w = new Wall({ x: 0, z: 0, nx: 0, nz: 1, lo: -3.6, hi: 3.6, top: 12, building: { h: 13, k: 'house', st: 0, p: [] } }, mats); w.level = null;
  const c1 = w.cut(m1, false), c2 = w.cut(m2, false);
  assert.ok(c1 > 0, 'front face cut'); assert.ok(c2 > 0, 'opposite face cut too');
  return `front=${c1} back=${c2}`;
});

check('D7 Wall.cut groups faces by their real plane offset (custom layers) and leaves a far parallel face alone', () => {
  const quad = (z, invert = false) => {
    const g = new THREE.BufferGeometry(), P = [], N = [], C = [], U = [], I = [], G = [], idx = [];
    const q = [[-3, 0], [3, 0], [3, 6], [-3, 0], [3, 6], [-3, 6]];
    for (let i = 0; i < q.length; i++) { P.push(q[i][0], q[i][1], z); N.push(0, 0, invert ? -1 : 1); C.push(.8, .7, .6); U.push(q[i][0] / 6, q[i][1] / 6); I.push(6, 1, .3, 3); G.push(0); }
    for (let i = 0; i < q.length; i += 3) idx.push(i, i + 1, i + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(I, 4)); g.setAttribute('aGround', new THREE.Float32BufferAttribute(G, 1)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  };
  const mats = { facade: new THREE.MeshLambertMaterial(), damaged: new THREE.MeshLambertMaterial(), inside: new THREE.MeshLambertMaterial() };
  const near = new THREE.Mesh(quad(.13), mats.facade), nearB = new THREE.Mesh(quad(.25), mats.facade), far = new THREE.Mesh(quad(1.8), mats.facade);
  // faces inside a translated parent: vertices must be evaluated in world coordinates
  for (const m of [near, nearB, far]) { m.matrixAutoUpdate = false; m.matrix.makeTranslation(10, 0, 0); m.matrixWorld.copy(m.matrix); }
  const w = new Wall({ x: 10, z: 0, nx: 0, nz: 1, lo: -3.6, hi: 3.6, top: 12, building: { h: 13, k: 'house', st: 0, p: [] } }, mats); w.level = null;
  const farBefore = Array.from(far.geometry.index.array);
  assert.ok(w.cut(near, false) > 0, 'near layer not cut');
  assert.ok(w.cut(nearB, false) > 0, 'second near layer not cut');
  assert.equal(w.cut(far, false), 0, 'far parallel face was wrongly cut');
  assert.deepEqual(Array.from(far.geometry.index.array), farBefore);
  return 'layers .13/.25 cut, 1.8 untouched';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
