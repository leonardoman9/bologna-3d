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
// ---- colours: those of the ground that was hit, never near black; the ring outside the hole only tints it
const { PALETTE } = await import('../lib/crater-surface.js');
const lum = c => c.r * .3 + c.g * .55 + c.b * .15;
function dig(kind, setup = {}) {
  const h = harness(); Object.assign(h.geo, setup);
  const c = h.craters.make(500, 500, 3); h.craters.update(1);      // away from the Crescentone, registered above
  const g = c.mesh.geometry, P = g.attributes.position, C = g.attributes.color, Z = g.attributes.aZ, S = g.attributes.aSub;
  const lumps = h.ctx.scene.children.find(o => o.isInstancedMesh && o.geometry.attributes.position.count === 36), k = new THREE.Color(), m = new THREE.Matrix4(), tones = [];
  for (let i = 0; i < lumps.count; i++) { lumps.getMatrixAt(i, m); if (m.elements[0] || m.elements[1] || m.elements[2]) { lumps.getColorAt(i, k); tones.push(lum(k)); } }
  return { g, P, C, Z, S, tones, c };
}
const road = (k, s) => ({ roads: { _near: () => [{ a: [450, 500], b: [560, 500], s: { k, s, w: 30 } }] } });
check('S6 asphalt, lawn and default stone give different colours to lip and debris', () => {
  const lip = q => { let r = 0, g = 0, b = 0, n = 0; for (let v = 0; v < q.g.groups[0].count; v++) { const i = q.g.index.getX(v); if (q.Z.getX(i) === 0 && q.C.getW(i) === 1) { r += q.C.getX(i); g += q.C.getY(i); b += q.C.getZ(i); n++; } } return { r: r / n, g: g / n, b: b / n }; };
  const stone = lip(dig()), asphalt = lip(dig('', road('residential', 'asphalt')));
  assert.ok(lum(stone) > lum(asphalt) * 1.5, `stone ${lum(stone).toFixed(3)} asphalt ${lum(asphalt).toFixed(3)}`);
  const lawn = dig('', road('path', 'grass'));      // a dirt path
  for (const q of [dig(), dig('', road('residential', 'asphalt')), lawn]) { const mean = q.tones.reduce((a, b) => a + b, 0) / q.tones.length; assert.ok(q.tones.length >= 30, 'debris ' + q.tones.length); assert.ok(mean > .08, 'debris not black: ' + mean.toFixed(3)); }
  assert.ok(PALETTE.grass.top.g > PALETTE.grass.top.r);
  return `lip stone ${lum(stone).toFixed(2)}, asphalt ${lum(asphalt).toFixed(2)}`;
});
check('S7 outside the excavation only the transparent ring, which fades to nothing', () => {
  const { g, C, Z } = dig();
  const [solid, soot] = g.groups;
  assert.ok(soot && soot.materialIndex === 1);
  let lo = 1, hi = 0; for (let v = soot.start; v < soot.start + soot.count; v++) { const i = g.index.getX(v), a = C.getW(i); lo = Math.min(lo, a); hi = Math.max(hi, a); assert.equal(Z.getX(i), 0); }
  assert.ok(lo < .03 && hi > .2 && hi <= .8, `alpha ${lo.toFixed(2)}..${hi.toFixed(2)}`);
  assert.equal(g.attributes.aSub.count, g.attributes.position.count);
});
check('S8 chips lie on the finished floor, go down with a second hit, leave with their hole, cost nothing per frame', () => {
  const h = harness(); const c = h.craters.make(500, 500, 3); h.craters.update(1);
  const chips = h.ctx.chips, live = () => chips.slots.filter(s => s.on);
  assert.ok(live().length >= 30 && live().length <= 44, 'chips ' + live().length);
  const on = s => s.y - h.geo.floor(s.x, s.z);
  for (const s of live()) assert.ok(Math.abs(on(s)) < .08, 'resting ' + on(s).toFixed(3));
  assert.equal(chips.mesh.material.vertexColors, false, 'lit by the instance colours, not black');
  assert.ok(chips.mesh.boundingSphere.center.distanceTo(new THREE.Vector3(500, 0, 500)) < 3);
  const v = chips.mesh.instanceMatrix.version; h.craters.update(.016); assert.equal(chips.mesh.instanceMatrix.version, v, 'idle');
  h.craters.make(500.3, 500, 3); h.craters.update(1);
  for (const s of live()) assert.ok(Math.abs(on(s)) < .1, 'settled again ' + on(s).toFixed(3));
  for (let i = 0; i < 24; i++) { h.craters.make(600 + i * 12, 500, 3); h.craters.update(1); }
  assert.ok(!live().some(s => s.tag === c), 'gone with the crater');
  const low = harness(); low.ctx.quality = 0; low.craters.make(500, 500, 3);
  assert.ok(low.ctx.chips.slots.filter(s => s.on).length <= 12, 'fewer on a phone');
});
const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
