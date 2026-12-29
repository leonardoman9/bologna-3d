// Craters on what is not the plain street: the Crescentone (a .095 m step) and the materials of other layers
// (pavings of the places, the white road paint of the traffic), which must be cut open over the hole.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root).href, ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { createCraters } = await import('../lib/craters.js');
const { craterable, GROUND } = await import('../lib/crater-ground.js');
const { RoadPaint } = await import('../lib/roadgraph-paint.js');
const { placeMaterial, groundMaterial } = await import('../lib/places-kit.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 3).join(' | ')); } };
const near = (a, b, eps = 1e-4) => Math.abs(a - b) <= eps;
function harness(floor = () => 0, scene = new THREE.Scene()) {
  const geo = { floor, vfloor: () => 0, inBuilding: () => false, indoors: () => false, roadFloor: () => 0, wallDistance: () => 10, streetFloor: (x, z) => floor(x, z) };
  const ctx = { scene, geo, groundMaterial: new THREE.MeshLambertMaterial(), paintMaterial: new THREE.MeshLambertMaterial(), terrainDepth: new THREE.MeshBasicMaterial(), quality: 2 };
  return { ctx, geo, craters: createCraters(ctx) };
}
const shader = m => { const s = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>\n#include <color_fragment>\n#include <emissivemap_fragment>' }; m.onBeforeCompile(s, {}); return s; };
const step = (x, z) => x > -20 ? .095 : 0;

check('S1 the Crescentone is dug from its own height; floor, bowl and depth agree', () => {
  const { craters, geo } = harness(step);
  const c = craters.make(0, 0, 3); assert.ok(c, 'a crater forms on the .095 step');
  craters.update(1);
  assert.ok(near(c.mesh.geometry.attributes.position.getY(0), .095 - c.D), 'centre of the bowl');
  assert.ok(near(geo.floor(0, 0), .095 - c.D), 'feet on the drawn bowl');
  assert.ok(near(geo.floorFor ? geo.floorFor({}, 0, 0) : geo.floor(0, 0), .095 - c.D));
  assert.ok(craters.make(0, 0, 3, { y: geo.floor(0, 0) }), 'a second hit on the bottom is accepted');
});
check('S2 a crater across the edge of the step follows both heights', () => {
  const { craters } = harness(step);
  const c = craters.make(-20, 0, 3); assert.ok(c); craters.update(1);
  const P = c.mesh.geometry.attributes.position;
  let lo = 0, hi = 0;
  for (let v = 0; v < P.count; v++) { const x = P.getX(v), y = P.getY(v); if (Math.abs(x + 20) > 3.6) { if (x > -20) hi = Math.max(hi, y); else lo = Math.max(lo, y); } }
  assert.ok(hi > lo + .05, `outer ring on the step is higher: ${hi.toFixed(3)} vs ${lo.toFixed(3)}`);
});
check('S3 real raised floors are still refused', () => {
  for (const h of [.17, .35, 1.2]) assert.equal(harness(() => h).craters.make(0, 0, 3), null, String(h));
  assert.equal(harness(() => -.3).craters.make(0, 0, 3), null, 'sunken floor');
});
check('S4 road paint and place pavings are cut over the hole, walls above it are not', () => {
  const uniforms = { uNight: { value: 0 } };
  const paint = new RoadPaint({ scene: new THREE.Scene(), quality: 2 }, {}).mesh.material;
  const early = [paint, groundMaterial(uniforms), placeMaterial(uniforms, {})];
  const { craters } = harness();
  for (const m of early) assert.ok(m.userData.holes, 'hooked at creation');
  const late = craterable(new THREE.MeshLambertMaterial());
  assert.ok(!late.userData.holes); craters.update(.016); assert.ok(late.userData.holes, 'made later: hooked at the next frame');
  for (const m of [...early, late]) { const s = shader(m); assert.ok(s.fragmentShader.includes('tCrater')); assert.ok(s.fragmentShader.includes('vCrY < 0.160') && s.vertexShader.includes('vCrY = cw.y'), 'height limit'); assert.ok(s.fragmentShader.includes('#ifndef NO_HOLES'), 'compiled only while there is a hole'); }
  assert.ok(GROUND.size >= 4);
});
// the real Piazza Maggiore: its own registration of the step, on the real buildings
const fs = await import('node:fs');
const all = JSON.parse(fs.readFileSync(new URL('data/landmarks.json', root)));      // data.buildings of main.js
const { floors } = await import('../lib/places.js');
const maggiore = (await import('../lib/places-maggiore.js')).default;
check('S5 on the real Crescentone a crater forms on the step', () => {
  const geo = { inBuilding: () => false, indoors: () => false, wallDistance: () => 10, addPost: () => ({}) };
  floors(geo); geo.vfloor = () => 0;
  const byId = new Map(all.map(b => [b.id, b]));
  maggiore.find(p => p.name === 'Piazza Maggiore').solid(geo, byId);
  const craters = createCraters({ scene: new THREE.Scene(), geo, quality: 2 });
  assert.ok(near(geo.floor(10, 10), .095), 'on the step');
  const c = craters.make(10, 10, 3.4); assert.ok(c && c.r > 3); craters.update(1);
  assert.ok(near(geo.floor(10, 10), .095 - c.D));
  return `r ${c.r.toFixed(2)}`;
});
const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
