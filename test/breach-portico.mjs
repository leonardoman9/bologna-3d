// The arcade of a portico is air: no hole, rim or damage is ever born on the facade's line below the arches, the wall
// above them and the portico's back wall break as usual; the same for a hand-made front with a walkable arcade.
//   node test/breach-portico.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const { damageStore } = await import('../lib/breach-store.js');
const { porticoVoid } = await import('../lib/breach-hit.js');
const { frontVoid } = await import('../lib/breach-fronts.js');

let passed = 0, total = 0;
const check = (name, fn) => { total++; try { fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, e.message); process.exitCode = 1; } };
// a house 16 m long, 12 high, with an arcade along its whole front (z = 0, inside is +z)
const house = { p: [[[0, 0], [16, 0], [16, 10], [0, 10]]], w: [['1', '0', '0', '0']], h: 12, st: 0, r: .3, k: 'house', gf: { g: [[[[0, 3], [16, 3], [16, 10], [0, 10]]]], o: [[0, 0, 0, 16, 1]], i: [] } };
const blast = (store, S, id, t, y) => store.commit({ id, surfaceId: S.id, source: 'bazooka', power: 156000, radius: 2, blast: true, time: 1, dir: { x: 0, y: 0, z: 1 }, hit: { id: S.id, t, x: 16 * t, y, z: 0, nx: 0, ny: 0, nz: -1 } });
const world = () => {
  const store = damageStore({});
  const S = store.register({ a: [0, 0], b: [16, 0], y0: -1.6, y1: 12, role: 'facade', owners: ['h'], buildingRef: house, nx: 0, nz: -1, faces: [] });
  return { store, S };
};
const lowest = (store, S) => Math.min(...store.damage(S.id).openings.flatMap(o => o.polygon.map(p => p[1])));

check('the arch is air, the wall above it and the columns are told apart', () => {
  assert.equal(porticoVoid(house, 2, 0, 1.5), true);
  assert.equal(porticoVoid(house, 2, .02, 6), false);
  assert.equal(porticoVoid(house, 2, 3, 1.5), false);      // the back wall of the portico is a wall
});
check('a blast in the arcade leaves no opening on the facade line', () => {
  const { store, S } = world();
  blast(store, S, 'low', .14, 1.2);
  const g = store.damage(S.id).grid;
  for (const o of store.damage(S.id).openings) for (const [u, y] of o.polygon) assert.ok(!(y < 2 && Math.abs(u - 2) < 1.2), `opening reaches the void at ${u.toFixed(1)},${y.toFixed(1)}`);
  if (g) for (let j = 0; j < g.nr; j++) for (let i = 0; i < g.nc; i++) if (g.gone[j * g.nc + i]) assert.ok(!store.airAt(S, (i + .5) * g.du, g.Y0 + (j + .5) * g.dy), 'a cell of air is gone');
});
check('above the arches the facade still breaks', () => {
  const { store, S } = world();
  blast(store, S, 'high', .5, 7);
  assert.ok(store.damage(S.id).openings.length > 0, 'no opening upstairs');
  assert.ok(lowest(store, S) > 2.5, 'the hole came down into the arcade');
});
check('a hand-made front: only what is walkable and undrawn is air', () => {
  // one wall 8 m long; stone drawn only above 3 m, so below is an arcade where one can walk behind the first 4 m
  const P = [0, 3, 0, 8, 3, 0, 8, 7, 0, 0, 3, 0, 8, 7, 0, 0, 7, 0];
  const mesh = { geometry: { attributes: { position: { count: 6, getX: i => P[i * 3], getY: i => P[i * 3 + 1], getZ: i => P[i * 3 + 2] } } }, updateWorldMatrix() {}, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
  const air = frontVoid({ geo: { free: x => x < 4 } }, [mesh], { a: [0, 0], b: [8, 0], building: { p: [[[0, 0], [8, 0], [8, 6], [0, 6]]] } });
  assert.equal(air(2, 0, 1.5), true);
  assert.equal(air(6, 0, 1.5), false);      // nobody can walk in there: it stays a wall
  assert.equal(air(2, 0, 4), false);
  assert.equal(frontVoid({ geo: { free: () => false } }, [mesh], { a: [0, 0], b: [8, 0], building: house }), null);
});
console.log(`${passed}/${total}`);
