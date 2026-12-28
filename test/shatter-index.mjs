// Offline checks for the exact triangle-block index used by lib/shatter.js (real production modules, Three from vendor).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { getBlocks, nearBlocks, blockStart, blockEnd, BLOCK } = await import('../lib/tri-blocks.js');
const { shatter, shatterIndex, seen } = await import('../lib/shatter.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.message); } };

function meshOf(n, { vertical = true, pos = [0, 0, 0], rotY = 0, indexed = true, size = 20 } = {}) {
  const g = new THREE.BufferGeometry(), P = [], I = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = (i / n - .5) * size, v = (j / n - .5) * size;
    if (vertical) P.push(u, 0.5 + v, 0); else P.push(u, 0, v);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (indexed) I.push(a, c, b, b, c, d); else { P.push(); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 3).fill(1), 3));
  if (indexed) g.setIndex(I); else { const old = g.attributes.position.array, Q = []; const idx = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); } for (const k of idx) Q.push(old[k * 3], old[k * 3 + 1], old[k * 3 + 2]); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); }
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial()); m.position.set(...pos); m.rotation.y = rotY; m.updateMatrixWorld(true); return m;
}
const rnd = (() => { let s = 12345; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();

check('B1 triangle blocks: bounds match brute force; nearBlocks matches exhaustive AABB query', () => {
  const n = 40, g = meshOf(n, { vertical: false }).geometry, blocks = getBlocks(g);
  const pos = g.attributes.position.array, idx = g.index.array, count = idx.length;
  assert.equal(blocks.nBlocks, Math.ceil(count / 3 / BLOCK));
  const brute = (b) => { const s = blockStart(b), e = blockEnd(b, count); let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let t = s; t < e; t += 3) for (let k = 0; k < 3; k++) { const i = idx[t + k] * 3; for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], pos[i + c]); mx[c] = Math.max(mx[c], pos[i + c]); } } return [mn[0], mn[1], mn[2], mx[0], mx[1], mx[2]]; };
  for (let b = 0; b < blocks.nBlocks; b++) assert.deepEqual([...blocks.bounds.slice(b * 6, b * 6 + 6)], brute(b));
  for (let q = 0; q < 30; q++) {
    const x = (rnd() - .5) * 30, y = (rnd() - .5) * 8, z = (rnd() - .5) * 30, r = .2 + rnd() * 4, rad = r * 1.2;
    const got = nearBlocks(blocks, g, x, y, z, rad);
    const want = []; for (let b = 0; b < blocks.count; b++) { const A = blocks.bounds, i = b * 6, dx = Math.max(A[i] - x, 0, x - A[i + 3]), dy = Math.max(A[i + 1] - y, 0, y - A[i + 4]), dz = Math.max(A[i + 2] - z, 0, z - A[i + 5]); if (dx * dx + dy * dy + dz * dz <= rad * rad) want.push(b); }
    assert.deepEqual(got, want, 'candidate blocks must equal exhaustive query');
  }
  const far = nearBlocks(blocks, g, 500, 0, 0, 1.2); assert.equal(far.length, 0, 'far query finds no block');
  return `blocks=${blocks.count} (${count} tris)`;
});

function runShatter(seq, enabled, opts = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const m = meshOf(opts.n || 28, { pos: opts.pos || [0, 0, 0], rotY: opts.rotY || 0, indexed: opts.indexed !== false, size: opts.size || 20 });
  scene.add(m);
  const ctx = { scene, camera, broken: [], focus: new THREE.Vector3() };
  const old = shatterIndex.enabled; shatterIndex.enabled = enabled; let bites = 0;
  const t0 = performance.now();
  const opt = opts.direct ? { meshes: [m] } : opts.keep ? { keep: opts.keep } : undefined;
  try { for (const [x, y, z] of seq) bites += shatter(ctx, x, y, z, 2.2, opt); } finally { shatterIndex.enabled = old; }
  const ms = performance.now() - t0;
  const g = m.geometry, at = n => [...g.attributes[n].array];
  return { bites, ms, index: [...g.index.array], position: at('position'), normal: at('normal'), tris: g.index.count / 3 };
}

check('B2 shatter indexed == exhaustive scan: same bites, same triangles/vertices/order', () => {
  const seq = [[0, 2, 0], [1.3, 2.5, 0], [-2, 3, 0], [5, 2, 0], [0, 2, 0]];
  for (const opts of [{}, { pos: [10, 0, -4], rotY: .8 }, { indexed: false }]) {
    const a = runShatter(seq, true, opts), b = runShatter(seq, false, opts);
    assert.equal(a.bites, b.bites, 'bites');
    assert.equal(a.tris, b.tris, 'triangle count');
    assert.deepEqual(a.index, b.index, 'index order'); assert.deepEqual(a.position, b.position, 'vertices order'); assert.deepEqual(a.normal, b.normal, 'normals order');
  }
  return 'identical output on indexed/rotated/non-indexed walls';
});

check('B3 far blast: no bites, no geometry change, indexed path cheap', () => {
  const seq = [[100, 100, 100]];
  const a = runShatter(seq, true), b = runShatter(seq, false);
  assert.equal(a.bites, 0); assert.equal(b.bites, 0); assert.deepEqual(a.index, b.index);
  return `indexed ${a.ms.toFixed(1)}ms vs scan ${b.ms.toFixed(1)}ms`;
});

check('B4 big mesh: only nearby blocks visited, indexed much faster than exhaustive scan', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const m = meshOf(160, { size: 200 }); scene.add(m);   // 51 200 triangles over 200 x 200 m
  const blocks = getBlocks(m.geometry);
  const near = nearBlocks(blocks, m.geometry, 0, 2, 0, 2.2 * 1.2);
  assert.ok(near.length <= 4, `only blocks near the blast should be candidates, got ${near.length}/${blocks.count}`);
  // far blasts, mesh passed directly (bypassing the scene pre-filter): isolates the triangle scan cost
  const seq = Array.from({ length: 12 }, (_, i) => [(i % 2 ? 1 : -1) * (20 + i), 2, 50]), direct = true;
  const a = runShatter(seq, true, { n: 160, size: 200, direct }), b = runShatter(seq, false, { n: 160, size: 200, direct });
  assert.equal(a.bites, 0); assert.equal(b.bites, 0); assert.deepEqual(a.index, b.index); assert.deepEqual(a.position, b.position);
  assert.ok(a.ms < b.ms, `indexed (${a.ms.toFixed(1)}ms) should beat exhaustive scan (${b.ms.toFixed(1)}ms)`);
  return `blocks ${near.length}/${blocks.nBlocks}; indexed ${a.ms.toFixed(1)}ms vs scan ${b.ms.toFixed(1)}ms`;
});

check('B5 seen() ignores breach panels/rooms and furniture from breached houses', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.layers.enableAll();
  const mk = extra => { const o = meshOf(2, { pos: [0, 0, 3] }); o.material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); Object.assign(o.userData, extra); scene.add(o); return o; };
  const ctx = { scene, camera, geo: { height: () => 0 } };
  const br = mk({}); br.name = 'breach';
  const room = mk({ breachRoom: true });
  assert.equal(seen(ctx, 0, 1.8, 6, 0, -1), null, 'breach group and breach room meshes must not be taken for hand-made fronts');
  scene.remove(br); scene.remove(room);
  const wall = mk({});
  const hit = seen(ctx, 0, 1.8, 6, 0, -1);
  assert.ok(hit && hit.hand === true, 'a real hand-made front is still seen');
  return 'breach excluded, hand front kept';
});

const bad = results.filter(ok => !ok).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
