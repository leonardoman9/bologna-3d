// Regression checks for the real integration of block B with agent A's damage store.
// 1. every modified layer/module imports cleanly;
// 2. layers/buildings.js boots the real damage store + geometry before building cells;
// 3. two walls of the same mesh damaged one after the other both stay open, restore byte-identical;
// 4. surfacesFromRecords measures and preserves real plane offsets (0 / 25 / 55 cm) and cuts them;
// 5. a sill registered with the store-returned surface id is removed by store.commit, openingAt is
//    coherent with store.damage, and store.restore brings the wall and sill back byte-identical.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = new URL('..', import.meta.url);
const rootPath = fileURLToPath(root);
const aStoreLocal = path.join(rootPath, 'lib/breach-store.js');
const aStoreSibling = path.resolve(rootPath, '..', 'distr-A', 'lib/breach-store.js');
const aStoreURL = pathToFileURL(existsSync(aStoreLocal) ? aStoreLocal : aStoreSibling);
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx);
    if (spec === '../lib/breach-store.js' || spec === './breach-store.js' || spec.endsWith('/breach-store.js')) {
      if (existsSync(aStoreLocal)) return next(spec, ctx);
      return { url: aStoreURL.href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

// Minimal DOM used only while importing/initialising the layers (canvas texture atlas in boardMaterial).
function stubDOM() {
  const noop = () => {};
  const ctx2d = new Proxy({ measureText: () => ({ width: 8 }) }, {
    get(t, p) { if (p in t) return t[p]; return noop; },
    set(t, p, v) { t[p] = v; return true; },
  });
  const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d, addEventListener: noop });
  globalThis.document = { createElement: canvas, querySelector: () => null, addEventListener: noop, body: { appendChild: noop } };
}
stubDOM();

const THREE = await import('three');
const storeMod = await import(aStoreURL.href);
const { damageStore } = storeMod;
const G = await import('../lib/breach-geometry.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };

function bytes(arr) { return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString('hex'); }
function snapMesh(mesh) {
  const g = mesh.geometry, o = {};
  for (const k in g.attributes) o[k] = bytes(g.attributes[k].array);
  if (g.index) o.idx = bytes(g.index.array);
  return o;
}
function sameSnap(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function pointInPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function liveTriangles(mesh) {
  const g = mesh.geometry, I = g.index?.array, P = g.attributes.position; let n = 0;
  if (I) for (let t = 0; t < I.length; t += 3) { if (!(I[t] === I[t + 1] && I[t + 1] === I[t + 2])) n++; }
  else for (let t = 0; t < P.count; t += 3) {
    const same = P.getX(t) === P.getX(t + 1) && P.getY(t) === P.getY(t + 1) && P.getZ(t) === P.getZ(t + 1) && P.getX(t) === P.getX(t + 2);
    if (!same) n++;
  }
  return n;
}
// A mesh with a wall quad (x0..x1, y0..y1, z), optional extra quads in the same indexed geometry.
function meshFromQuads(quads, cols = 4, rows = 4) {
  const P = [], N = [], C = [], U = [], A = [], I4 = [], Gnd = [], idx = [];
  for (const q of quads) {
    const { x0, x1, y0 = 0, y1 = 4, z = 0, nx = 0, ny = 0, nz = 1, plane = 'xy' } = q;
    const uRange = plane === 'zy' ? [q.z0 ?? 0, q.z1 ?? 4] : [x0, x1];
    const map = (u, v) => plane === 'xy' ? [u, v, z] : plane === 'zy' ? [x0, v, u] : [u, y0, v];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const ua = uRange[0] + (uRange[1] - uRange[0]) * i / cols, ub = uRange[0] + (uRange[1] - uRange[0]) * (i + 1) / cols;
      const va = y0 + (y1 - y0) * j / rows, vb = y0 + (y1 - y0) * (j + 1) / rows;
      const pts = [[ua, va], [ub, va], [ub, vb], [ua, vb]];
      const base = P.length / 3;
      for (const [u, v] of pts) {
        P.push(...map(u, v)); N.push(nx, ny, nz); C.push(.8, .7, .6, 1); U.push(u, v); A.push(u, v); I4.push(4, 1, .5, 3); Gnd.push(0);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C.map(v => v)), 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(I4, 4));
  g.setAttribute('aGround', new THREE.Float32BufferAttribute(Gnd, 1));
  g.setAttribute('aAnchor', new THREE.Float32BufferAttribute(A, 2));
  g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.updateMatrixWorld(true);
  return m;
}
function makeRuntime() {
  const ctx = { scene: new THREE.Scene() };
  const store = damageStore(ctx);
  const geometry = G.createGeometry(ctx, store);
  store.geometry = geometry; ctx.breachGeometry = geometry;
  return { ctx, store, geometry };
}
function flush(store, max = 1000) { let n = 0; while (store.pending() && n++ < max) store.update(); }
function damageEvent(id, S, x, y, z, power = 156000, radius = 1.2) {
  return { id, source: 'test', power, radius, blast: false, time: 1, hit: { id: S.id, kind: 'wall', t: .5, x, y, z, nx: 0, ny: 0, nz: 1, owner: S.id } };
}

await check('I1 every modified layer/module imports cleanly', async () => {
  const files = [
    '../lib/breach-geometry.js', '../lib/breach-wall.js', '../lib/facade-detail.js', '../lib/panes.js', '../lib/openings.js',
    '../lib/brenta-model.js', '../layers/buildings.js', '../layers/stream.js', '../layers/brenta.js', '../layers/calzolari.js',
  ];
  for (const f of files) await import(f);
  return `${files.length} modules imported`;
});

await check('I2 buildings.add boots the real A store and geometry before cells are built', async () => {
  const { add } = await import('../layers/buildings.js');
  let detailGen = null;
  const ctx = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), uniforms: { uNight: { value: 0 }, uHour: { value: 12 } },
    detail: { push(fn) { detailGen = fn; } },
    geo: { height: () => 0, solid: { near: () => [] }, inBuilding: () => null },
    physics: { pool() { return {}; } }, defer: () => 0,
    quality: 2, far: [],
  };
  await add(ctx);
  const store = damageStore(ctx);
  assert.ok(store.geometry, 'store.geometry not assigned by buildings.add');
  assert.equal(ctx.breachGeometry, store.geometry, 'ctx.breachGeometry not the real geometry');
  assert.equal(typeof store.geometry.rebuild, 'function');
  // build one synthetic house cell through the real detail generator
  const b = { p: [[[0, 0], [4, 0], [4, 4], [0, 4]]], h: 6, k: 'house', st: 0, r: .5, w: ['0', '0', '0', '0'] };
  const tile = { b: [b], s: [], a: [], t: [] }, g = new THREE.Group(), e = { cells: new Map() };
  const it = detailGen(tile, g, e); let r; while (!(r = it.next()).done) {}
  assert.ok(g.children.length > 0, 'synthetic cell produced no mesh');
  assert.ok(store.surfaces.size > 0, 'no surfaces registered in the real A store');
  const ids = [...store.surfaces.keys()];
  assert.ok(ids.every(id => String(id).startsWith('w:')), 'surface ids must come from A, got ' + ids[0]);
  return `surfaces=${store.surfaces.size}`;
});

await check('I3 two walls of the same mesh damaged consecutively both stay open and restore byte-identical', async () => {
  const { store, geometry } = makeRuntime();
  const mesh = meshFromQuads([
    { x0: 0, x1: 4, y0: 0, y1: 4, z: 0, nx: 0, ny: 0, nz: 1 },
    { plane: 'zy', x0: 4, z0: 0, z1: 4, y0: 0, y1: 4, nx: 1, ny: 0, nz: 0 },
  ], 4, 4);
  const before = snapMesh(mesh);
  const owner = { id: 'house-3', x: 2, z: 2 };
  const SA = geometry.registerSurface({ a: [0, 0], b: [4, 0], y0: 0, y1: 4, role: 'wall', kind: 0, owners: [owner], faces: [{ mesh, offset: 0, material: mesh.material, role: 'outer' }] });
  const SB = geometry.registerSurface({ a: [4, 0], b: [4, 4], y0: 0, y1: 4, role: 'wall', kind: 0, owners: [owner], faces: [{ mesh, offset: 0, material: mesh.material, role: 'outer' }] });
  assert.ok(SA.id.startsWith('w:') && SB.id.startsWith('w:') && SA.id !== SB.id, 'real store ids expected');
  // wall A opened
  let res = store.commit(damageEvent('evt-a', SA, 1.5, 2, 0));
  assert.equal(res.applied, true); flush(store);
  const afterA = snapMesh(mesh);
  assert.ok(!sameSnap(before, afterA), 'wall A was not cut');
  assert.ok(liveTriangles(mesh) < 64, 'wall A still has all triangles');
  // wall B opened afterwards: wall A must stay open
  res = store.commit(damageEvent('evt-b', SB, 4, 2, 1.5));
  assert.equal(res.applied, true); flush(store);
  assert.ok(!sameSnap(afterA, snapMesh(mesh)), 'wall B was not cut');
  assert.ok(geometry.openingAt(mesh, 1.5, 2, 0), 'wall A opening was restored by the second damage');
  assert.ok(geometry.openingAt(mesh, 4, 2, 1.5), 'wall B opening missing');
  // restore both: byte-identical original mesh
  store.restore([SA.id, SB.id]);
  assert.ok(sameSnap(before, snapMesh(mesh)), 'store.restore did not restore the shared mesh byte-identically');
  return `A=${afterA.idx.slice(0, 8)}… triangles=${liveTriangles(mesh)}`;
});

await check('I4 surfacesFromRecords measures real plane offsets (0 / 25 / 55 cm) and cuts them', async () => {
  const { store, geometry } = makeRuntime();
  for (const offset of [0, .25, .55]) {
    const ctx = { scene: new THREE.Scene() };
    const st = damageStore(ctx), geo = G.createGeometry(ctx, st); st.geometry = geo; ctx.breachGeometry = geo;
    const mesh = meshFromQuads([{ x0: 0, x1: 4, y0: 0, y1: 4, z: offset, nx: 0, ny: 0, nz: 1 }], 4, 4);
    mesh.updateMatrixWorld(true);
    const before = snapMesh(mesh);
    const rec = { p: [[[0, 0], [4, 0]]], h: 4, k: 'house', st: 1, w: ['0'] };
    G.surfacesFromRecords(geo, [rec], [mesh], { role: 'wall' });
    const surf = [...st.surfaces.values()][0];
    assert.ok(surf, `offset ${offset}: surface not registered`);
    const offs = surf.faces.map(f => f.offset);
    assert.ok(offs.some(o => Math.abs(o - (-offset)) < .011 || Math.abs(o - offset) < .011), `offset ${offset}: real plane offset not registered (faces ${offs})`);
    const r = st.commit(damageEvent('evt-off-' + offset, surf, 2, 2, offset));
    assert.equal(r.applied, true); flush(st);
    assert.ok(!sameSnap(before, snapMesh(mesh)), `offset ${offset}: mesh was not cut`);
    assert.ok(geo.openingAt(mesh, 2, 2, offset), `offset ${offset}: openingAt missing`);
    st.restore([surf.id]);
    assert.ok(sameSnap(before, snapMesh(mesh)), `offset ${offset}: restore not byte-identical`);
  }
  return '0 / .25 / .55 m planes measured, cut and restored';
});

await check('I5 sill removed after store.commit (A ids), openingAt coherent, restore complete', async () => {
  const { store, geometry } = makeRuntime();
  const wall = meshFromQuads([{ x0: 0, x1: 4, y0: 0, y1: 4, z: 0, nx: 0, ny: 0, nz: 1 }], 4, 4);
  const S = geometry.registerSurface({ a: [0, 0], b: [4, 0], y0: 0, y1: 4, role: 'wall', kind: 0, owners: [{ id: 'house-5', x: 2, z: -3 }], faces: [{ mesh: wall, offset: 0, material: wall.material, role: 'outer' }] });
  assertEqualsId(S.id);
  function assertEqualsId(id) { assert.ok(typeof id === 'string' && id.startsWith('w:'), 'surface id must be A record id, got ' + id); }
  const sill = meshFromQuads([{ x0: 1.2, x1: 2.4, y0: 1.1, y1: 1.3, z: .2, nx: 0, ny: 0, nz: 1 }], 1, 1);
  const wallBefore = snapMesh(wall), sillBefore = snapMesh(sill);
  const gotFrags = [];
  store.onFragments = list => gotFrags.push(...list);
  geometry.registerAttachment({
    id: 'sill-window', kind: 'sill', surfaceId: S.id, owners: S.owners,
    supports: [{ surfaceId: S.id, u0: 1.2, u1: 2.4, y0: 1.1, y1: 1.3 }],
    faces: [{ mesh: sill, first: 0, count: sill.geometry.index.count }],
  });
  const r = store.commit(damageEvent('evt-sill', S, 1.8, 1.2, 0, 156000, 1.2));
  assert.equal(r.applied, true); flush(store);
  assert.ok(store.damage(S.id).openings.length > 0, 'store did not generate openings');
  assert.ok(geometry.openingAt(wall, 1.8, 1.2, 0), 'openingAt must agree with published A openings');
  assert.ok(!sameSnap(sillBefore, snapMesh(sill)), 'sill was not removed by store.commit');
  assert.ok(gotFrags.length > 0 || geometry.fragments.length > 0, 'sill fragment not exposed to A/geometry');
  assert.ok(!geometry.openingAt(wall, .2, 3.5, 0), 'openingAt reports intact corner as open');
  store.restore([S.id]);
  assert.ok(sameSnap(wallBefore, snapMesh(wall)), 'wall not restored byte-identical');
  assert.ok(sameSnap(sillBefore, snapMesh(sill)), 'sill not restored byte-identical');
  assert.equal(geometry.openingAt(wall, 1.8, 1.2, 0), null, 'openingAt still open after restore');
  return 'commit removes sill, openingAt coherent, restore complete';
});

await check('I6 staged rebuild leaves the public mesh untouched until commit, discard keeps previous revision, default brick core exists', async () => {
  const { ctx, store, geometry } = makeRuntime();
  const mesh = meshFromQuads([{ x0: 0, x1: 4, y0: 0, y1: 4, z: 0, nx: 0, ny: 0, nz: 1 }], 4, 4);
  const S = geometry.registerSurface({ a: [0, 0], b: [4, 0], y0: 0, y1: 4, role: 'wall', kind: 0, owners: [{ id: 'house-6', x: 2, z: -3 }], faces: [{ mesh, offset: 0, material: mesh.material, role: 'outer' }] });
  const before = snapMesh(mesh);
  const op = [{ id: 'o', surfaceId: S.id, polygon: [[1, 1], [3, 1], [3, 3], [1, 3]], through: true }];
  const staged = geometry.rebuild(S, { openings: op });
  assert.ok(sameSnap(before, snapMesh(mesh)), 'rebuild mutated the public mesh before commit');
  staged.discard();
  assert.ok(sameSnap(before, snapMesh(mesh)), 'discarded staging changed the mesh');
  const ev = store.commit(damageEvent('evt-stage', S, 2, 2, 0));
  assert.equal(ev.staged, true, 'A should stage the revision');
  assert.ok(sameSnap(before, snapMesh(mesh)), 'A store.commit mutated the mesh before deferred publication');
  flush(store);
  assert.ok(!sameSnap(before, snapMesh(mesh)), 'publication did not commit the mesh');
  let core = null; ctx.scene.traverse(o => { if (o.userData?.breachCore) core = o; });
  assert.ok(core && core.material && core.material.isMaterial, 'default brick core was not generated');
  assert.ok(geometry.coreMaterial && geometry.coreMaterial.isMaterial, 'geometry default core material missing');
  return `core=${core.material.type}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
