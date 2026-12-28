// Offline checks for sliced tower preparation and the budgeted damage queue (real production modules).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { cutMesh, cutMeshSteps, collectCuttable, cuttable } = await import('../lib/towers-cut.js');
const { towerRecutQueue, workQueue } = await import('../lib/tower-recut-queue.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0,2).join(' | ')); } };

function towerMesh(n = 24, H = 30, cx = 0, cz = 0, r = 3, yaw = 0) {
  const P = [], I = [], G = [], pos = [], nor = [], info = [];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pt = (i, y) => { const a = i / n * Math.PI * 2; const x = Math.cos(a) * r, z = Math.sin(a) * r; return [cx + x * c - z * s, y, cz + x * s + z * c]; };
  for (let side = 0; side < n; side++) {
    const a0 = pt(side, 0), a1 = pt(side + 1, 0), b0 = pt(side, H), b1 = pt(side + 1, H), base = P.length / 3;
    P.push(...a0, ...a1, ...b1, ...b0); for (let k = 0; k < 4; k++) { G.push(0); nor.push(0, 0, 1); info.push(0, 1, 0, 0); }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    // horizontal slabs at a few heights so the box/ring classification has faces inside and outside
    for (let h = 6; h < H; h += 6) { const q0 = pt(side, h), q1 = pt(side + 1, h), q2 = pt(side + 1, h + .4), q3 = pt(side, h + .4), bb = P.length / 3; P.push(...q0, ...q1, ...q2, ...q3); for (let k = 0; k < 4; k++) { G.push(0); nor.push(0, 1, 0); info.push(0, 1, 0, 0); } I.push(bb, bb + 1, bb + 2, bb, bb + 2, bb + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aGround', new THREE.Float32BufferAttribute(G, 1)); g.setAttribute('aAnchor', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  g.setIndex(I); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial()); m.updateMatrixWorld(true); return m;
}
const planFor = (cx = 0, cz = 0, H = 30, n = 3) => {
  const ring = y => [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(p => [cx + p[0], cz + p[1]]);
  const def = { id: 7, x: cx, z: cz, H, margin: 1.15, beside: [], ring, box: [cx - 8, cz - 8, cx + 8, cz + 8] };
  return { def, n, lowest: 1, low: () => 1, bounds: (i) => 1 + (H - 1) * i / n };
};
const eqParts = (a, b) => { if (!a || !b) return a === b; for (let k = 0; k < Math.max(a.length, b.length); k++) { if (!a[k] || !b[k]) { if (a[k] !== b[k]) return false; continue; } for (let j = 0; j < a[k].length; j++) { if (a[k][j].name !== b[k][j].name || a[k][j].data.length !== b[k][j].data.length) return false; for (let q = 0; q < a[k][j].data.length; q++) if (a[k][j].data[q] !== b[k][j].data[q]) return false; } } return true; };

check('T1 cutMeshSteps == cutMesh: same geometry/parts, yields in slices', () => {
  const plan = planFor(), a = cutMesh(towerMesh(400), plan, true), bMesh = towerMesh(400);
  const it = cutMeshSteps(bMesh, plan, true); let r, steps = 0; while (!(r = it.next()).done) steps++;
  const b = r.value;
  assert.ok(a && b, 'must cut the tower');
  assert.deepEqual([...a.geometry.index.array], [...b.geometry.index.array], 'kept index order');
  assert.deepEqual([...a.geometry.attributes.position.array], [...b.geometry.attributes.position.array], 'kept positions');
  assert.equal(a.parts.length, b.parts.length); assert.ok(eqParts(a.parts, b.parts), 'parts identical');
  assert.ok(steps > 1, `expected generator yields, got ${steps} next() calls`);
  // far tower: nothing cut, both null
  const far = planFor(500, 500); assert.equal(cutMesh(towerMesh(), far, true), null); assert.equal(cutMeshSteps(towerMesh(), far, true).next().value, null);
  return `steps=${steps} segments=${a.parts.length}`;
});

check('T2 collectCuttable order/content == scene.traverse brute filter, yields while walking', () => {
  const scene = new THREE.Group(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const mats = new THREE.MeshLambertMaterial();
  const mk = (x, z) => { const m = new THREE.Mesh(towerMesh(8, 10, x, z, 2).geometry, mats); m.userData.loose = false; m.updateMatrixWorld(true); return m; };
  for (let i = 0; i < 300; i++) { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1), mats)); scene.add(g); }
  const near1 = mk(0, 0), near2 = mk(1, 1), far = mk(80, 0); const sub = new THREE.Group(); sub.add(near2); scene.add(sub, near1, far);
  scene.updateMatrixWorld(true);
  const box = [-8, -8, 8, 8], brute = []; scene.traverse(o => { if (o === camera || !cuttable(o)) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (!(b.max.y < 1 || b.max.x < box[0] || b.min.x > box[2] || b.max.z < box[1] || b.min.z > box[3])) brute.push(o); });
  const out = [], it = collectCuttable(scene, camera, 1, box, out); let steps = 0; while (!it.next().done) steps++;
  assert.deepEqual(out, brute, 'same candidates and order');
  assert.ok(steps > 1, 'walk must yield');
  return `candidates=${out.length}, yields=${steps}`;
});

check('T3 workQueue: 2ms budget, coalescing newer generation, ignore stale, cancel, eventual drain', () => {
  let t = 0; const q = workQueue(2, () => t); const log = [];
  const job = (name, gen, step = 1) => function* () { for (let i = 0; i < 5; i++) { log.push(`${name}@${gen}.${i}`); t += step; yield; } log.push(`${name}@${gen}.end`); };
  assert.ok(q.schedule('a', 1, job('a', 1)));
  assert.equal(q.schedule('a', 1, job('a', 1)), false, 'same generation ignored');
  let u = q.update(); assert.equal(u.ran, 2, '2 x 1ms steps within 2ms budget, got ' + u.ran); assert.ok(t <= 2);
  assert.equal(q.schedule('a', 2, job('a', 2)), true, 'newer generation while running coalesces');
  assert.equal(q.schedule('a', 1, job('a', 1)), false, 'stale generation ignored');
  let guard = 0; while (q.pending && guard++ < 50) q.update();
  assert.equal(q.pending, 0, 'drained');
  assert.ok(log.includes('a@1.end') && log.includes('a@2.end'), 'both passes completed; ' + log.filter(x => x.endsWith('.end')).join(','));
  // cancel pendant + running
  t = 0; q.schedule('b', 1, job('b', 1)); q.schedule('c', 1, job('c', 1)); q.update();
  assert.equal(q.cancel('c'), true); assert.equal(q.cancel('b'), true); assert.equal(q.pending, 0);
  assert.equal(q.cancel('c'), false);
  // slow single step: one step allowed, then stop even if > budget
  t = 0; q.schedule('d', 1, job('d', 1, 5)); const d0 = log.length; u = q.update(); assert.equal(u.ran, 1, 'oversized step runs once'); assert.equal(log.length - d0, 1);
  while (q.pending && guard++ < 100) q.update(); assert.equal(q.pending, 0);
  return 'steps=2 budget, rerun coalesced, cancel ok';
});

check('T4 towerRecutQueue supports generator cuts within budget and nested children', () => {
  const listeners = new Map();
  class Node { constructor(mesh = false) { this.isMesh = mesh; this.children = []; this.parent = null; this.visible = true; this.listeners = listeners; } add(c) { c.parent = this; this.children.push(c); } dispatchEvent(e) { (this.listeners.get(this) || []).forEach(f => f({ ...e, target: this })); } addEventListener(t, f) { this.listeners.set(this, [...(this.listeners.get(this) || []), f]); } }
  // simple real EventTarget-like nodes for attach childadded
  class N2 { constructor(mesh = false) { this.isMesh = mesh; this.children = []; this.parent = null; this.map = {}; } add(c) { c.parent = this; this.children.push(c); (this.map.childadded || []).forEach(f => f({ child: c })); } addEventListener(t, f) { (this.map[t] ||= []).push(f); } }
  const scene = new N2(), camera = new N2(), g = new N2(), child = new N2(true), parent = new N2(true); parent.add(child); scene.add(g); g.add(parent); scene.add(camera);
  const cut = [], q = towerRecutQueue(scene, camera, o => (function* () { cut.push(o); yield; yield; })());
  q.scan(); let n = 0; for (let i = 0; i < 50 && q.pending; i++) { q.update(); n++; }
  assert.deepEqual(cut, [parent, child], 'pre-order, one cut per mesh, nested reached');
  assert.equal(q.pending, 0);
  q.clear(); assert.equal(q.pending, 0);
  return `cut=${cut.length}, updates=${n}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
