// Offline checks for lib/breach-geometry.js: clipping indexed and non-indexed faces, shell anchors,
// inverted normals, real plane offsets, custom materials (vertex colours + texture + overlay), two
// openings on the same triangle and byte-identical restoration.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const G = await import('../lib/breach-geometry.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };

function bytes(arr) { return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); }
function snapshotMesh(mesh) {
  const g = mesh.geometry, out = {};
  for (const k in g.attributes) out[k] = bytes(g.attributes[k].array).toString('hex');
  if (g.index) out.index = bytes(g.index.array).toString('hex');
  return out;
}
function assertSameBytes(a, b, msg) {
  assert.deepEqual(Object.keys(b).sort(), Object.keys(a).sort(), msg + ' attrs');
  for (const k in a) assert.ok(a[k] === b[k], msg + ' ' + k);
}

// A flat wall quad in world space: surface line a=[0,0] -> b=[W,0], outward normal +z,
// plane at z = offset (so planeOffset === offset). Local (u, y) = (x, y).
function wallGeometry({ W = 4, H = 3, offset = 0, indexed = true, inverted = false, segments = 1, withAnchor = false, withTexture = false } = {}) {
  const P = [], N = [], C = [], U = [], I4 = [], A = [], Gnd = [], idx = [];
  const nz = inverted ? -1 : 1;
  for (let j = 0; j < segments; j++) for (let i = 0; i < segments; i++) {
    const x0 = W * i / segments, x1 = W * (i + 1) / segments, y0 = H * j / segments, y1 = H * (j + 1) / segments;
    const corners = inverted ? [[x0, y0], [x0, y1], [x1, y1], [x0, y0], [x1, y1], [x1, y0]] : [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]];
    const base = P.length / 3;
    for (const [x, y] of corners) {
      P.push(x, y, offset); N.push(0, 0, nz);
      C.push(Math.round(x / W * 255), Math.round(y / H * 255), 128, 255);
      U.push(x / W, y / H); I4.push(H, 1, 0.37, W); Gnd.push(0);
      if (withAnchor) A.push(1.25, -2.5);
    }
    if (indexed) idx.push(base, base + 1, base + 2, base + 3, base + 4, base + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Int8BufferAttribute(new Int8Array(N.map(v => Math.round(v * 127))), 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(C), 4, true));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(I4, 4));
  g.setAttribute('aGround', new THREE.Float32BufferAttribute(Gnd, 1));
  if (withAnchor) g.setAttribute('aAnchor', new THREE.Float32BufferAttribute(A, 2));
  if (indexed) g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function fakeStore() {
  const geometryRef = { g: null }, surfaces = new Map(), damages = new Map(), registered = [], unregistered = [], fragments = [], events = [];
  const store = {
    registered, unregistered, fragments, events, surfaces,
    register(s) { registered.push(s.id); surfaces.set(s.id, s); return s; },
    unregister(mesh) { unregistered.push(mesh); for (const s of surfaces.values()) s.faces = s.faces.filter(f => f.mesh !== mesh); },
    near(x, z, r) { return [...surfaces.values()].filter(s => Math.hypot((s.a[0] + s.b[0]) / 2 - x, (s.a[1] + s.b[1]) / 2 - z) < r); },
    get(id) { return surfaces.get(id); },
    damage(id) { return damages.get(id) || { openings: [], lost: [], hits: 0, total: 0, revision: 0 }; },
    commit(ev) {
      events.push(ev);
      if (ev.type !== 'damage') return null;
      const S = surfaces.get(ev.surfaceId || ev.surface);
      const res = geometryRef.g.rebuild(S, ev);
      const prev = damages.get(S.id) || { revision: 0 };
      damages.set(S.id, { openings: ev.openings || [], hits: 1, total: 1, revision: (prev.revision || 0) + 1 });
      res.commit();
      return res;
    },
    restore(ids) { for (const raw of [].concat(ids)) { const id = typeof raw === 'string' ? raw : raw.id; const prev = damages.get(id) || { revision: 0 }; damages.set(id, { openings: [], lost: [], hits: 0, total: 0, revision: (prev.revision || 0) + 1 }); geometryRef.g.restore(typeof raw === 'string' ? geometryRef.g.surfaces.get(raw)?.rec || raw : raw); } },
    rebuild(id) { const S = surfaces.get(id) || geometryRef.g.surfaces.get(id)?.rec; const res = geometryRef.g.rebuild(S, store.damage(id)); res.commit(); return res; },
    snapshot(mesh) { },
    onFragments(list) { fragments.push(...list); },
  };
  return { store, geometryRef };
}
function makeSurface(geometry, mesh, spec = {}) {
  const W = spec.W ?? 4, H = spec.H ?? 3, offset = spec.offset ?? 0;
  const faces = spec.faces || [{ mesh, offset, material: mesh.material, role: spec.role || 'facade' }];
  return geometry.registerSurface({ a: [0, 0], b: [W, 0], nx: 0, nz: 1, owners: spec.owners || ['house-1'], kind: spec.kind || 'wall', floor: spec.floor ?? 0, y0: 0, y1: H, thickness: spec.thickness, faces, coreMaterial: spec.coreMaterial });
}
const opening = (id, u0, u1, y0, y1) => ({ id, polygon: [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], through: true });

await check('C1 indexed and non-indexed faces are cut identically and a remnant keeps all attributes', () => {
  for (const indexed of [true, false]) {
    const { store, geometryRef } = fakeStore();
    const geo = G.createGeometry({ scene: new THREE.Scene() }, store); geometryRef.g = geo;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(wallGeometry({ indexed, segments: 2, withAnchor: true }), mat);
    const surface = makeSurface(geo, mesh, { indexed });
    assert.equal(store.registered.length, 1);
    const res = store.commit({ type: 'damage', surfaceId: surface.id, openings: [opening('o1', 1.2, 2.6, 1.0, 2.2)] });
    assert.ok(res.clipped > 0, 'no face clipped for indexed=' + indexed);
    assert.equal(geo.surfaces.get(surface.id).id, surface.id);
    // derived mesh reuses the original material and keeps every interpolated attribute
    assert.ok(res.meshes.length >= 1, 'no derived mesh');
    for (const m of res.meshes) {
      assert.equal(m.material, mat, 'derived mesh lost the original custom material');
      const a = m.geometry.attributes;
      for (const name of ['position', 'normal', 'color', 'uv', 'aUv', 'aInfo', 'aGround', 'aAnchor']) assert.ok(a[name], 'missing attribute ' + name);
      // no derived vertex may lie inside the opening rectangle
      const P = a.position;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i);
        assert.ok(!(x > 1.2 + 1e-4 && x < 2.6 - 1e-4 && y > 1.0 + 1e-4 && y < 2.2 - 1e-4), 'remnant vertex inside opening');
      }
    }
    assert.equal(surface.thickness, G.THICK, 'fallback thickness must be THICK');
  }
  return 'indexed + non-indexed';
});

await check('C2 shell aAnchor, inverted normals and plane offsets 0 / .02 / .13 / .25 / .55 m', () => {
  const offsets = [0, .02, .13, .25, .55];
  for (const offset of offsets) for (const inverted of [false, true]) {
    const { store, geometryRef } = fakeStore();
    const geo = G.createGeometry({ scene: new THREE.Scene() }, store); geometryRef.g = geo;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(wallGeometry({ offset, inverted, withAnchor: true, segments: 2 }), mat);
    // a perpendicular return face and a roof must never be touched by the wall surface
    const returnTri = new THREE.BufferGeometry();
    returnTri.setAttribute('position', new THREE.Float32BufferAttribute([offset, 0, 0, offset, 0, 2, offset, 2, 0], 3));
    returnTri.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
    const ret = new THREE.Mesh(returnTri, mat);
    const beforeRet = snapshotMesh(ret);
    const surface = makeSurface(geo, mesh, { offset, withAnchor: true, faces: [{ mesh, offset, material: mat, role: 'facade' }] });
    const res = store.commit({ type: 'damage', surfaceId: surface.id, openings: [opening('o', .5, 3.2, .6, 2.4)] });
    assert.ok(res.clipped > 0, `offset ${offset} inverted ${inverted} not cut`);
    const P = res.meshes[0].geometry.attributes.position;
    assert.ok(P.count > 0);
    // the derived positions stay on the registered plane and keep the shell anchor attribute
    for (let i = 0; i < P.count; i++) assert.ok(Math.abs(P.getZ(i) - offset) < 1e-4, 'derived vertex left the plane');
    assert.ok(res.meshes[0].geometry.attributes.aAnchor, 'aAnchor lost');
    assertSameBytes(beforeRet, snapshotMesh(ret), 'perpendicular return face changed');
  }
  // thickness measured from the real faces (two parallel layers)
  {
    const { store, geometryRef } = fakeStore();
    const geo = G.createGeometry({ scene: new THREE.Scene() }, store); geometryRef.g = geo;
    const mat = new THREE.MeshBasicMaterial();
    const m1 = new THREE.Mesh(wallGeometry({ offset: 0 }), mat), m2 = new THREE.Mesh(wallGeometry({ offset: .13, inverted: true }), mat);
    const surf = makeSurface(geo, m1, { faces: [{ mesh: m1, offset: 0, material: mat, role: 'facade' }, { mesh: m2, offset: .13, material: mat, role: 'facade' }] });
    assert.ok(Math.abs(surf.thickness - .13) < 1e-6, 'thickness not measured from faces: ' + surf.thickness);
  }
  return offsets.join(', ') + ' m / both normals';
});

await check('C3 custom material with vertexColors + texture and an overlay, brick core only', () => {
  const { store, geometryRef } = fakeStore();
  const scene = new THREE.Scene();
  const geo = G.createGeometry({ scene }, store); geometryRef.g = geo;
  const tex = new THREE.DataTexture(new Uint8Array([255, 128, 0, 255]), 1, 1); tex.needsUpdate = true;
  const custom = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex });
  const overlayMat = new THREE.MeshLambertMaterial({ map: tex, transparent: true });
  const brickMat = new THREE.MeshLambertMaterial({ color: 0x9c4830 });
  const mesh = new THREE.Mesh(wallGeometry({ segments: 2 }), custom);
  const overlay = new THREE.Mesh(wallGeometry({ segments: 2, offset: .01 }), overlayMat);
  const surface = makeSurface(geo, mesh, {
    coreMaterial: brickMat,
    faces: [
      { mesh, offset: 0, material: custom, role: 'facade' },
      { mesh: overlay, offset: .01, material: overlayMat, role: 'overlay' },
    ],
  });
  const beforeOverlay = snapshotMesh(overlay);
  const res = store.commit({ type: 'damage', surfaceId: surface.id, openings: [opening('o', .8, 3.0, .8, 2.2)] });
  const outer = res.meshes.find(m => m.material === custom);
  const over = res.meshes.find(m => m.material === overlayMat);
  assert.ok(outer, 'outer surface did not reuse its custom material');
  assert.ok(over, 'overlay did not reuse its own material');
  assert.equal(over.geometry.attributes.uv.itemSize, 2);
  assert.equal(over.geometry.attributes.color.itemSize, 4);
  // colour interpolation stays in 0..1 after denormalising the source attribute
  const col = outer.geometry.attributes.color;
  for (let i = 0; i < col.count * col.itemSize; i++) assert.ok(col.array[i] >= 0 && col.array[i] <= 1.001);
  assert.ok(res.core, 'exposed core missing');
  assert.equal(res.core.material, brickMat, 'core must use the brick material');
  assert.notEqual(outer.material, brickMat, 'outer face wrongly uses the brick material');
  // overlay triangles that covered the opening are collapsed in the source mesh
  const g = overlay.geometry, I = g.index.array;
  let live = 0; for (let t = 0; t < I.length; t += 3) if (!(I[t] === I[t + 1] && I[t + 1] === I[t + 2])) live++;
  assert.ok(live < 4, 'overlay source still draws over the opening');
  assert.notDeepEqual(snapshotMesh(overlay), beforeOverlay);
  return 'custom material + overlay + brick core';
});

await check('C4 two openings on the same triangle restore byte-identically (indexed and non-indexed)', () => {
  for (const indexed of [true, false]) {
    const { store, geometryRef } = fakeStore();
    const geo = G.createGeometry({ scene: new THREE.Scene() }, store); geometryRef.g = geo;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    // one big quad = two triangles; both openings land on the first triangle
    const mesh = new THREE.Mesh(wallGeometry({ indexed, segments: 1, W: 4, H: 3 }), mat);
    const before = snapshotMesh(mesh);
    const surface = makeSurface(geo, mesh, { W: 4, H: 3, indexed });
    const ops = [opening('a', .2, 1.1, .2, 1.0), opening('b', 2.4, 3.3, 1.5, 2.6)];
    const res = store.commit({ type: 'damage', surfaceId: surface.id, openings: ops });
    assert.ok(res.clipped > 0, 'not clipped');
    assert.ok(res.meshes.length > 0);
    // both openings gone from all derived triangles
    const P = res.meshes[0].geometry.attributes.position;
    for (let t = 0; t < P.count; t += 3) {
      const cx = (P.getX(t) + P.getX(t + 1) + P.getX(t + 2)) / 3, cy = (P.getY(t) + P.getY(t + 1) + P.getY(t + 2)) / 3;
      for (const o of ops) { const b = G.polyBBox(o.polygon); assert.ok(!(cx > b.x0 && cx < b.x1 && cy > b.y0 && cy < b.y1), 'derived triangle covers opening ' + o.id); }
    }
    const damaged = snapshotMesh(mesh);
    assert.notDeepEqual(damaged, before);
    store.restore([surface.id]);
    assertSameBytes(before, snapshotMesh(mesh), 'restore is not byte-identical (indexed=' + indexed + ')');
    assert.equal(geo.derived.size, 0, 'derived mesh left after restore');
    // rebuild after restore gives the same result again
    store.commit({ type: 'damage', surfaceId: surface.id, openings: ops });
    assert.deepEqual(snapshotMesh(mesh), damaged, 'rebuild after restore differs');
    store.restore([surface.id]);
    assertSameBytes(before, snapshotMesh(mesh), 'second restore differs');
  }
  return 'two openings / exact restore';
});

await check('C5 unregisterMesh detaches faces from the store', () => {
  const { store, geometryRef } = fakeStore();
  const geo = G.createGeometry({ scene: new THREE.Scene() }, store); geometryRef.g = geo;
  const mat = new THREE.MeshLambertMaterial();
  const mesh = new THREE.Mesh(wallGeometry({}), mat);
  makeSurface(geo, mesh);
  const s = [...geo.surfaces.values()][0];
  assert.equal(s.faces.length, 1);
  geo.unregisterMesh(mesh);
  assert.ok(store.unregistered.includes(mesh), 'store.unregister not called');
  assert.equal(geo.surfaces.has(s.id), false, 'surface still registered');
  return 'ok';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
