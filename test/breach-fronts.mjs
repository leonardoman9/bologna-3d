// Offline: the stone of a hand-made front (a places kit mesh) registered on the real footprint is cut with its wall.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const G = await import('../lib/breach-geometry.js');
const { footprintWalls, frontQueue } = await import('../lib/breach-fronts.js');
const { Kit } = await import('../lib/places-kit.js');

const results = [];
const check = async (name, fn) => { try { await fn(); results.push(true); console.log('ok  ', name); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };

// an L of two walls sharing part of a line: 20 x 10 block, and a neighbour whose front continues 12 m of the same line
const block = (p, h = 12) => ({ k: 'yes', h, p: [p], w: ['0'.repeat(p.length)] });
const buildings = [block([[0, 0], [20, 0], [20, -10], [0, -10]]), block([[8, 0], [20, 0], [20, -5], [8, -5]]), { k: 'tower', h: 60, p: [[[2, 1], [4, 1], [4, -1]]] }];
function world() {
  const K = new Kit(false); K.edge([0, 0], [20, 0]);
  K.wall(0, 20, 0, 12, 0, { thick: .5, holes: [{ u: 4, y: 3, w: 2, h: 3, t: 'q' }, { u: 14, y: 3, w: 2, h: 3, t: 'q' }] });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(K.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true })); scene.add(mesh);
  const ctx = { scene }; const geo = G.createGeometry(ctx); ctx.breachGeometry = geo;
  return { scene, mesh, geo, ctx };
}
const run = q => { for (let i = 0; q.busy && i < 1000; i++) q.step(0); };
// triangles (of the stone or of its remnants) still covering the point (x, y) of the front
function covering(w, x, y) {
  let n = 0;
  w.scene.traverse(m => {
    if (!m.isMesh || !m.visible || m.userData.breachCore) return;
    const P = m.geometry.attributes.position, I = m.geometry.index?.array, k = I ? I.length : P.count;
    for (let t = 0; t + 2 < k; t += 3) {
      const [a, b, c] = I ? [I[t], I[t + 1], I[t + 2]] : [t, t + 1, t + 2];
      if ([a, b, c].some(i => Math.abs(P.getZ(i)) > .3)) continue;
      const s = (i, j) => (P.getX(j) - P.getX(i)) * (y - P.getY(i)) - (P.getY(j) - P.getY(i)) * (x - P.getX(i)), d = [s(a, b), s(b, c), s(c, a)];
      if (d.every(v => v > 1e-7) || d.every(v => v < -1e-7)) n++;
    }
  });
  return n;
}

await check('F1 footprint walls near the place, towers left to their own destruction', () => {
  const walls = footprintWalls(buildings, 10, 0, 40);
  assert.equal(walls.length, 8);
});
await check('F2 the stone is registered a wall per step and a shot through it opens it, without doubled remnants', () => {
  const w = world(), q = frontQueue(w.ctx);
  assert.equal(covering(w, 10.3, 7.1), 1);
  q.add([w.mesh], footprintWalls(buildings, 10, 0, 40)); q.step(0); assert.ok(q.busy, 'sliced'); run(q);
  const fronts = [...w.geo.surfaces.values()].filter(S => S.faces.some(f => f.mesh === w.mesh));
  assert.ok(fronts.length >= 1);
  for (const S of fronts) {
    const u = x => (x - S.ox) * S.tx + (0 - S.oz) * S.tz; if (u(10.3) < 0 || u(10.3) > S.L) continue;
    w.geo.rebuild(S, { openings: [{ id: 'h', polygon: [[u(9), 6], [u(12), 6], [u(12), 9], [u(9), 9]] }] }).commit();
  }
  assert.equal(covering(w, 10.3, 7.1), 0, 'no stone left in the hole');
  for (const [x, y] of [[1.3, 1.1], [7.1, 7.3], [13.4, 7.2], [18.3, 10.7]]) assert.equal(covering(w, x, y), 1, `one layer at ${x},${y}`);
});
await check('F3 dropping the near mesh releases it', () => {
  const w = world(), q = frontQueue(w.ctx), job = q.add([w.mesh], footprintWalls(buildings, 10, 0, 40)); run(q);
  q.drop(job);
  assert.equal(w.geo.meshSurfaces.has(w.mesh), false); assert.equal(w.geo.journal.has(w.mesh), false);
});
const bad = results.filter(r => !r).length; console.log(`${results.length - bad}/${results.length}`); process.exit(bad ? 1 : 0);
