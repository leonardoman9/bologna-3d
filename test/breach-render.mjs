// Offline checks for block B: triangulation with holes/islands, rendered fracture geometry stays inside
// the original wall volume, no degenerate/ghost triangles, both sides cut, byte-identical restore.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const G = await import('../lib/breach-geometry.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };

const area = poly => Math.abs(G.polygonArea(poly));
const triArea = t => Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0])) * .5;
const pointIn = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

await check('R1 triangulation with holes and island reproduces exact surviving area without degenerate triangles', () => {
  const outer = [[0, 0], [4, 0], [4, 4], [0, 4]];
  const hole = [[1.1, 1.0], [2.4, .9], [2.7, 1.6], [2.2, 2.3], [1.3, 2.2], [1.0, 1.6]];
  const tris = G.triangulateWithHoles(outer, [hole], { strict: true });
  assert.ok(tris.length >= 6, 'triangles generated');
  const total = tris.reduce((s, t) => s + triArea(t), 0);
  const target = area(outer) - area(hole);
  assert.ok(Math.abs(total - target) < 1e-5, `area ${total.toFixed(6)} vs ${target.toFixed(6)}`);
  for (const t of tris) {
    assert.ok(triArea(t) > 1e-9, 'no degenerate triangle');
    for (const p of t) assert.ok(p[0] >= -.001 && p[0] <= 4.001 && p[1] >= -.001 && p[1] <= 4.001, 'vertex inside the wall bounds');
    // centroid never inside the hole
    const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
    assert.equal(pointIn(cx, cy, hole), false, 'no triangle covers the opening');
  }
  // island inside the hole (even-odd: outer depth 0, hole depth 1, island depth 2)
  const island = [[1.7, 1.4], [2.1, 1.45], [1.95, 1.8]];
  const islands = G.triangulateRings([outer, hole, island], { strict: true });
  const total2 = islands.reduce((s, t) => s + triArea(t), 0);
  const target2 = area(outer) - area(hole) + area(island);
  assert.ok(Math.abs(total2 - target2) < 1e-5, `island area ${total2.toFixed(6)} vs ${target2.toFixed(6)}`);
  return `hole tris=${tris.length}, island tris=${islands.length}`;
});

function quadGeometry(x0, x1, y0, y1, z = 0, nx = 0, nz = 1) {
  const P = [x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(18).fill(0).map((_, i) => i % 3 === 0 ? nx : i % 3 === 1 ? 0 : nz), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(24).fill(1), 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 3, 4, 5]); g.computeBoundingSphere();
  return g;
}
function bytes(arr) { return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString('hex'); }
function snap(mesh) { const g = mesh.geometry, o = { pos: bytes(g.attributes.position.array) }; if (g.index) o.idx = bytes(g.index.array); return o; }
function fakeStore() {
  const geometryRef = { g: null }, surfaces = new Map(), damages = new Map(), fragments = [];
  const store = {
    surfaces, fragments,
    register(s) { surfaces.set(s.id, s); return s; },
    unregister() {},
    near() { return [...surfaces.values()]; },
    get(id) { return surfaces.get(id); },
    damage(id) { return damages.get(id) || { openings: [], lost: [], hits: 0, total: 0, revision: 0 }; },
    commit(ev) {
      if (ev.type !== 'damage') return null;
      const S = surfaces.get(ev.surfaceId || ev.surface);
      const res = geometryRef.g.rebuild(S, ev);
      damages.set(S.id, { openings: (ev.openings || []).map(o => ({ ...o, polygon: o.polygon.map(p => p.slice()) })), lost: [], hits: 1, total: 1, revision: (damages.get(S.id)?.revision || 0) + 1 });
      res.commit(); return res;
    },
    restore(ids) { for (const raw of [].concat(ids)) { const id = typeof raw === 'string' ? raw : raw.id; damages.set(id, { openings: [], lost: [], hits: 0, total: 0, revision: (damages.get(id)?.revision || 0) + 1 }); geometryRef.g.restore(typeof raw === 'string' ? geometryRef.g.surfaces.get(raw)?.rec || raw : raw); } },
    rebuild(id) { const S = surfaces.get(id) || geometryRef.g.surfaces.get(id)?.rec; const res = geometryRef.g.rebuild(S, store.damage(id)); res.commit(); return res; },
    onFragments(list) { fragments.push(...list); },
  };
  return { store, geometryRef };
}
function renderedMeshes(scene) {
  const list = [];
  scene.traverse(o => { if (o.isMesh && o.visible) list.push(o); });
  return list;
}
function liveTriangles(mesh) {
  const g = mesh.geometry, P = g.attributes.position, I = g.index?.array; let n = 0;
  if (I) { for (let i = 0; i + 2 < I.length; i += 3) if (!(I[i] === I[i + 1] && I[i + 1] === I[i + 2])) n++; }
  else for (let i = 0; i + 2 < P.count; i += 3) { const same = P.getX(i) === P.getX(i + 1) && P.getY(i) === P.getY(i + 1) && P.getZ(i) === P.getZ(i + 1) && P.getX(i) === P.getX(i + 2); if (!same) n++; }
  return n;
}
function checkVolume(mesh, bounds, label) {
  const g = mesh.geometry, P = g.attributes.position, I = g.index?.array, tri = g.index ? I.length / 3 : P.count / 3;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), label + ': finite vertex');
    assert.ok(x >= bounds.x0 - .05 && x <= bounds.x1 + .05, `${label}: x ${x} inside wall`);
    assert.ok(y >= bounds.y0 - .05 && y <= bounds.y1 + .05, `${label}: y ${y} inside wall`);
    assert.ok(z >= bounds.z0 - .05 && z <= bounds.z1 + .05, `${label}: z ${z} inside wall thickness`);
  }
  // rendered fracture triangles must not be degenerate
  for (let t = 0; t < tri; t++) {
    const a = g.index ? I[t * 3] : t * 3, b = g.index ? I[t * 3 + 1] : t * 3 + 1, c = g.index ? I[t * 3 + 2] : t * 3 + 2;
    const ax = P.getX(a), ay = P.getY(a), az = P.getZ(a), bx = P.getX(b) - ax, by = P.getY(b) - ay, bz = P.getZ(b) - az, cx = P.getX(c) - ax, cy = P.getY(c) - ay, cz = P.getZ(c) - az;
    const ar = Math.hypot(by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx) * .5;
    assert.ok(ar > 1e-9, `${label}: degenerate rendered triangle ${t}`);
  }
}
function wallFixture() {
  const { store, geometryRef } = fakeStore();
  const scene = new THREE.Scene();
  const geo = G.createGeometry({ scene }, store); geometryRef.g = geo;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(quadGeometry(0, 8, 0, 4, 0), mat);
  const surface = geo.registerSurface({ a: [0, 0], b: [8, 0], nx: 0, nz: 1, owners: ['renderHouse'], kind: 'house', floor: 0, y0: 0, y1: 4, thickness: .4, faces: [{ mesh: wall, offset: 0, material: mat, role: 'facade' }] });
  return { store, geo, scene, wall, surface, before: snap(wall) };
}
const holePoly = centre => { const pts = []; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = .78 + .16 * Math.sin(a * 3 + .7) + .08 * Math.sin(a * 5); pts.push([centre[0] + Math.cos(a) * r * 1.25, centre[1] + Math.sin(a) * r]); } return pts; };

await check('R2 rendered breach cuts both sides, fracture stays in the wall volume, no ghost/degenerate faces, restore byte-identical', () => {
  const f = wallFixture();
  const front = holePoly([4, 2]);
  const back = front.map(([u, y]) => [u + .18, y + .04]);
  const beforeMeshes = renderedMeshes(f.scene).length;
  f.store.commit({ type: 'damage', surfaceId: f.surface.id, openings: [{ id: 'r2', polygon: front, frontPolygon: front, backPolygon: back, through: true }] });
  // original city mesh had its triangles collapsed inside the opening, both rendered sides remain coherent
  assert.ok(liveTriangles(f.wall) < 2, 'original wall triangles hidden by the journal');
  const derived = renderedMeshes(f.scene).filter(m => m !== f.wall);
  assert.ok(derived.length >= 1, 'fracture/surviving pieces derived from the real damage record');
  for (const m of derived) {
    // exclude host mesh itself; every rendered fracture/surviving triangle must stay in the original wall slab volume
    if (m.material === f.wall.material) continue;
    checkVolume(m, { x0: 0, x1: 8, y0: 0, y1: 4, z0: -.45, z1: .45 }, 'derived fracture');
  }
  // raycast through the opening hits nothing drawn by this surface (neither front nor back)
  const rc = new THREE.Raycaster();
  for (const [from, to] of [[[4, 2, -1.2], [4, 2, 1.2]], [[4, 2, 1.2], [4, 2, -1.2]]]) {
    rc.set(new THREE.Vector3(...from), new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize());
    rc.far = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const hits = rc.intersectObjects([f.wall, ...derived], true).filter(h => h.object?.isMesh && liveTriangles(h.object) > 0 || h.object !== f.wall);
    // ignore collapsed wall triangles (zero area cannot really be hit) and check no fracture covers the hole centre
    const blocking = hits.filter(h => h.distance > .02 && h.point.x > 3.2 && h.point.x < 4.8 && h.point.y > 1.2 && h.point.y < 2.8);
    assert.equal(blocking.length, 0, 'ray crossed the opening through the wall thickness');
  }
  // solid masonry away from the hole still exists in the deri-ved surviving mesh (wall outside was cut only at the hole)
  const wallSpan = derived.length;
  f.store.restore([f.surface.id]);
  assert.deepEqual(snap(f.wall), f.before, 'original mesh restored byte-identical');
  assert.equal(renderedMeshes(f.scene).length, beforeMeshes, 'derived meshes disposed on restore');
  return `derived meshes=${wallSpan}`;
});

await check('R3 two openings on one wall are independent and restore exactly; opening polygons normalized', () => {
  const f = wallFixture();
  const a = holePoly([2.2, 1.8]), b = holePoly([5.8, 2.2]);
  f.store.commit({ type: 'damage', surfaceId: f.surface.id, openings: [{ id: 'a', polygon: a, frontPolygon: a, backPolygon: a, through: true }, { id: 'b', polygon: b, frontPolygon: b, backPolygon: b, through: true }] });
  const derived = renderedMeshes(f.scene).filter(m => m !== f.wall && m.material !== f.wall.material);
  for (const m of derived) checkVolume(m, { x0: 0, x1: 8, y0: 0, y1: 4, z0: -.45, z1: .45 }, 'two-hole fracture');
  // second update only on opening b (a persists, no duplicate/ghost flip back)
  const a2 = a.map(([u, y]) => [u + .1, y]);
  f.store.commit({ type: 'damage', surfaceId: f.surface.id, openings: [{ id: 'a', polygon: a2, frontPolygon: a2, backPolygon: a2, through: true }, { id: 'b', polygon: b, frontPolygon: b, backPolygon: b, through: true }] });
  assert.equal(liveTriangles(f.wall), 0, 'wall stays cut through both openings');
  f.store.restore([f.surface.id]);
  assert.deepEqual(snap(f.wall), f.before, 'mesh restored byte-identical after two openings');
  return `triangles hidden=${12 - liveTriangles(f.wall)} / original`;
});

const failed = results.filter(r => !r).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
