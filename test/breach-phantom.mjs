// Nothing that is not drawn stops a projectile. The portico of the Servi (arcade drawn by its place, a low parapet with a
// collision wall that has no top): the arches are air, what is drawn still stops a shot, an ordinary house stays solid.
//   node test/breach-phantom.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root).href, ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { Geo } = await import('../lib/geo.js');
const { traceDamage } = await import('../lib/breach-hit.js');
const { createCurated } = await import('../lib/breach-curated.js');
const places = (await import('../lib/places-chiese.js')).default;
const b = JSON.parse(readFileSync(new URL('data/landmarks.json', root))).find(q => q.id === 2017337);

const geo = new Geo(); geo.height = () => -5.48; geo.addSurface = () => {};      // (added by a layer in the game)
const box = p => [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))];
geo.solid.add(...box(b.p[0]), b);
places.find(p => p.name === 'Santa Maria dei Servi').solid(geo, new Map([[b.id, b]]));
const nothing = { geo, curated: { drawn: () => false } }, all = { geo, curated: { drawn: () => true } };
const P = [848.3, 267.5], Q = [691.5, 181], L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), c = (Q[0] - P[0]) / L, s = (Q[1] - P[1]) / L;
const W = (u, w) => [P[0] + u * c - w * s, P[1] + u * s + w * c], bay = L / 41;
const shot = (ctx, u, y, from = 5, to = -2) => { const [x0, z0] = W(u, from), [x1, z1] = W(u, to), h = {}; return traceDamage(ctx, x0, y, z0, x1, y, z1, h) ? h : null; };

let passed = 0, total = 0;
const check = (name, fn) => { total++; try { fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('NO  ', name, e.message); process.exitCode = 1; } };
check('the middle of an arch is air', () => { for (const k of [2, 13, 20, 33]) for (const y of [2.9, 3.9, 5.2]) { const h = shot(nothing, bay * (k + .5), y); assert.equal(h, null, `bay ${k} y ${y}: ${h?.id}`); } });
check('above the low parapet there is no wall', () => { for (const u of [bay * 2.5, bay * 20.5]) { const h = shot(nothing, u, 3, 2, -.8); assert.equal(h, null, `u ${u.toFixed(0)}: ${h?.id}`); } });
check('the parapet itself still stops a shot', () => assert.ok(shot(nothing, bay * 20.5, .3, 2, -.8)));
check('no roof where none is drawn', () => { const [x, z] = W(bay * 13.5, -3), h = {}; assert.equal(traceDamage(nothing, x, 20, z, x, 9, z, h), false, h.id); });
check('what is drawn there stops the shot', () => { assert.ok(shot(all, bay * 13.5, 5.2)); assert.ok(shot(all, bay * 2.5, 3, 2, -.8)); });
check('no guessed ceiling under vaults drawn by hand, the walker keeps his', () => {
  const [x, z] = W(bay * 13.5, -3);
  assert.equal(geo.masonryCeiling(x, z), Infinity); assert.ok(geo.ceiling(x, z) < 5);
});
check('an ordinary house and its portico stay solid', () => {
  const g = new Geo(), house = { p: [[[0, 0], [16, 0], [16, 10], [0, 10]]], w: [['1', '0', '0', '0']], h: 12, st: 0, r: .3, k: 'house', gf: { g: [[[[0, 3], [16, 3], [16, 10], [0, 10]]]], f: [[[[0, 0], [16, 0], [16, 3], [0, 3]]]], q: [], o: [[0, 0, 0, 16, 1]], i: [] } };
  g.solid.add(0, 0, 16, 10, house);
  const h = {}, ctx = { geo: g, curated: { drawn: () => false } };
  assert.ok(traceDamage(ctx, 8, 7, -4, 8, 7, 2, h), 'the facade upstairs');
  assert.ok(traceDamage(ctx, 8, 20, 5, 8, 9, 5, h), 'the roof');
  assert.ok(g.masonryCeiling(8, 1.5) < 5, 'the portico ceiling');
});
check('drawn(): a wall is seen from both sides, hidden rooms and far places included, air is not', () => {
  const g = { height: () => 2 }, C = createCurated({ geo: g, placeItems: [] }), scene = new THREE.Scene();
  const wall = (x, visible = true) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 3), new THREE.MeshBasicMaterial()); m.position.set(x, 1.5, 0); m.visible = visible; scene.add(m); return m; };      // flat coordinates, as drawn: from 0 to 3 above the ground (at 2)
  C.note('vie', [wall(0)]); C.note('salaborsa', [wall(10, false)]); C.note('vie', [wall(20, false)]); C.note('people', [wall(30)]); const gone = wall(40); C.note('vie', [gone]); scene.remove(gone);
  const many = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 3, .2), new THREE.MeshBasicMaterial(), 2);
  many.setMatrixAt(0, new THREE.Matrix4().makeTranslation(50, 1.5, 0)); many.setMatrixAt(1, new THREE.Matrix4().makeScale(0, 0, 0)); scene.add(many); C.note('natale', [many]);
  assert.equal(C.drawn(50, 1.5, 0, 0, 0, 1), true, 'one of many'); assert.equal(C.drawn(52, 1.5, 0, 0, 0, 1), false, 'between them');
  for (const n of [1, -1]) assert.equal(C.drawn(0, 1.5, .4 * n, 0, 0, n), true, 'side ' + n);
  assert.equal(C.drawn(0, 4, 0, 0, 0, 1), false, 'above it');
  assert.equal(C.drawn(10, 1.5, 0, 0, 0, 1), true, 'a room hidden from view');
  assert.equal(C.drawn(20, 1.5, 0, 0, 0, 1), false, 'something switched off');
  assert.equal(C.drawn(30, 1.5, 0, 0, 0, 1), false, 'people are not walls');
  assert.equal(C.drawn(40, 1.5, 0, 0, 0, 1), false, 'taken out of the scene');
});
console.log(`${passed}/${total}`);
