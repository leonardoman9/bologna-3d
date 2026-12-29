// Offline: the far (painted) copy of a facade and the near one are alternatives. A range of the merged far mesh is shown
// or hidden per cell; holes cut into it (and their derived remnants) must follow that state, also when rebuilt while hidden.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const G = await import('../lib/breach-geometry.js');

const results = [];
const check = async (name, fn) => { try { await fn(); results.push(true); console.log('ok  ', name); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };

// two cells of one tile in a single mesh: walls x 0..8 and x 20..28, each two triangles
function world() {
  const pos = [], idx = [];
  for (const x0 of [0, 20]) { const b = pos.length / 3; pos.push(x0, 0, 0, x0 + 8, 0, 0, x0 + 8, 6, 0, x0, 6, 0); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  const scene = new THREE.Scene(), far = new THREE.Mesh(g, new THREE.MeshLambertMaterial()); scene.add(far);
  const geo = G.createGeometry({ scene });
  const gates = [geo.gateRange(far, 0, 6), geo.gateRange(far, 6, 6)];
  const surf = [0, 20].map((x0, k) => geo.registerSurface({ a: [x0, 0], b: [x0 + 8, 0], owners: ['b' + k], y0: 0, y1: 6, role: 'facade', faces: [{ mesh: far, first: k * 6, count: 6, offset: 0 }] }));
  return { scene, far, geo, gates, surf };
}
const hole = (x, r = 1) => ({ openings: [{ id: 'h' + x + ':' + r, polygon: [[x - r, 2], [x + r, 2], [x + r, 4], [x - r, 4]] }] });
// triangles of the far mesh (and its derived copies) drawn over the x interval of a cell
function drawn(w, x0) {
  let base = 0, derived = 0;
  w.scene.traverse(m => {
    if (!m.isMesh || !m.visible || m.userData.breachCore) return;
    const P = m.geometry.attributes.position, I = m.geometry.index?.array, n = I ? I.length : P.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const [a, b, c] = I ? [I[t], I[t + 1], I[t + 2]] : [t, t + 1, t + 2];
      if (a === b && b === c) continue;
      const x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3; if (x < x0 || x > x0 + 8) continue;
      m.userData.breachDerived ? derived++ : base++;
    }
  });
  return { base, derived };
}
const idx = w => Array.from(w.far.geometry.index.array).join();
const cut = (w, k, d) => w.geo.rebuild(w.surf[k], d).commit();

await check('L1 new damage while the cell is near: nothing of the far copy is drawn, the other cell stays right', () => {
  const w = world(); cut(w, 1, hole(4));
  const other = drawn(w, 20); assert.ok(other.derived > 0, 'far hole drawn on the far cell');
  w.geo.showGate(w.gates[0], false);
  cut(w, 0, hole(4));
  assert.deepEqual(drawn(w, 0), { base: 0, derived: 0 });
  assert.deepEqual(drawn(w, 20), other);
});
await check('L2 showing the range again gives holed remnants only, not the intact triangles', () => {
  const w = world(); cut(w, 0, hole(4));
  const shown = drawn(w, 0); assert.equal(shown.base, 0);
  w.geo.showGate(w.gates[0], false); assert.deepEqual(drawn(w, 0), { base: 0, derived: 0 });
  w.geo.showGate(w.gates[0], true); assert.deepEqual(drawn(w, 0), shown);
});
await check('L3 first damage taken while hidden is still cut when the far copy comes back', () => {
  const w = world(); w.geo.showGate(w.gates[0], false);
  cut(w, 0, hole(4));
  assert.deepEqual(drawn(w, 0), { base: 0, derived: 0 });
  w.geo.showGate(w.gates[0], true);
  const d = drawn(w, 0); assert.equal(d.base, 0); assert.ok(d.derived > 0);
});
await check('L4 a generator rebuild that straddles the switch commits with the current state', () => {
  const w = world(), it = w.geo.rebuildSteps(w.surf[0], hole(4));
  let s = it.next(); for (let i = 0; i < 3 && !s.done; i++) s = it.next();
  w.geo.showGate(w.gates[0], false);
  while (!s.done) s = it.next();
  s.value.commit();
  assert.deepEqual(drawn(w, 0), { base: 0, derived: 0 });
});
await check('L5 restore while hidden stays hidden, then gives back the exact original indices', () => {
  const w = world(), before = idx(w); cut(w, 0, hole(4)); w.geo.showGate(w.gates[0], false);
  w.geo.restore(w.surf[0]);
  assert.deepEqual(drawn(w, 0), { base: 0, derived: 0 });
  w.geo.showGate(w.gates[0], true); assert.equal(idx(w), before);
});
// a sill: a thin element standing just proud of the wall, both a face of the surface and a supported attachment
function sill(w) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([2.5, 1.9, .05, 5.5, 1.9, .05, 5.5, 2.3, .05, 2.5, 2.3, .05], 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2, 0, 2, 3]), 1));
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial()); w.scene.add(m);
  const S = w.surf[0], face = () => w.surf[0] = w.geo.registerSurface({ a: S.a, b: S.b, owners: S.owners, y0: 0, y1: 6, role: 'facade', faces: [{ mesh: w.far, first: 0, count: 6, offset: 0 }, { mesh: m, first: 0, count: 6, offset: -.05 }] });
  const att = () => w.geo.registerAttachment({ id: 'sill', surfaceId: S.id, supports: [{ surfaceId: S.id, u0: 3.5, u1: 4.5, y0: 2, y1: 2.4 }], faces: [{ mesh: m, first: 0, count: 6 }] });
  const left = () => { let n = 0; w.scene.traverse(o => { if (!o.isMesh || !o.visible || (o !== m && o.userData.srcMesh !== m)) return; const P = o.geometry.attributes.position, I = o.geometry.index?.array, k = I ? I.length : P.count; for (let t = 0; t + 2 < k; t += 3) { if (I && I[t] === I[t + 1] && I[t + 1] === I[t + 2]) continue; n++; } }); return n; };
  return { m, face, att, left };
}
await check('L6 an element that falls with its wall leaves no floating remnant of itself', () => {
  const w = world(), q = sill(w); q.face(); q.att();
  cut(w, 0, hole(4));
  assert.ok(w.geo.removed.has('sill'), 'sill falls'); assert.equal(q.left(), 0);
});
await check('L7 the same after its cell is rebuilt: surface first, then the already destroyed element', () => {
  const w = world(), q = sill(w); q.face(); q.att(); cut(w, 0, hole(4));
  w.geo.store._setDamage(w.surf[0].id, hole(4));
  w.geo.unregisterMesh(q.m); q.m.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2, 0, 2, 3]), 1));
  q.face(); q.att();
  assert.equal(q.left(), 0);
});
const bad = results.filter(r => !r).length; console.log(`${results.length - bad}/${results.length}`); process.exit(bad ? 1 : 0);
