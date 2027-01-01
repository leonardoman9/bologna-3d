// Glass: its measures, its states, how it breaks and lets through. No browser.
//   node test/glass.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { shopWindow, shopPick, BAY, SHOP } from '../lib/facade-panes.js';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
const brush = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, { get: (t, k) => k in t ? t[k] : () => {}, set: (t, k, v) => (t[k] = v, true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => brush }) };
const THREE = await import('three'), { panes } = await import('../lib/panes.js'), { KINDS, kindOf, triangles } = await import('../lib/glass.js');
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), glsl = read('lib/facade.js');
const n = v => String(v).replace(/^0\./, '.');
assert.ok(glsl.includes(`if (r < ${n(BAY.below)}) {`) && glsl.includes(`hw = min(w*.5-${n(BAY.side)}, ${BAY.max})`), 'the portico bay');
assert.ok(glsl.includes('bool shop = r > .45') && glsl.includes(`min(${SHOP.max},vI.w*${n(SHOP.share)}) : ${n(SHOP.door)}`) && glsl.includes('q = vec2(cx, p.y-1.3)') && glsl.includes('box2(q, vec2(hw,1.3), a)'), 'the ground floor');
assert.ok(glsl.includes('mod(bay*37.+floor(sd*1000.+.5)*17.+mod(bay*bay,29.)*11., 97.)/97.'), 'the pick of a bay');
assert.equal(SHOP.hi - SHOP.lo, 2.6); assert.equal((SHOP.hi + SHOP.lo) / 2, 1.3);
assert.deepEqual(shopWindow(9, .2, 4), { hw: 1.45, lo: .5, hi: 2.93 }); assert.equal(shopWindow(9, .7, 4), null);
for (let bay = 0; bay < 40; bay++) assert.equal(!!shopWindow(1, .317, 3.4, bay), shopPick(bay, .317) > .45);
console.log('ok   painted glass: the measures of the shader');

// ---- kinds and states
assert.equal(kindOf({ painted: true, w: 2.9, h: 2.4 }), 'laminated'); assert.equal(kindOf({ painted: true, upper: true }), 'common');
assert.equal(kindOf({ w: .9, h: 2.2 }), 'tempered'); assert.equal(kindOf({ w: 2.4, h: 2 }), 'laminated'); assert.equal(kindOf({ w: .8, h: .9 }), 'common');
function world() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.6, 4);
  const events = [], ctx = { scene, camera, geo: { height: () => 0, floor: () => 0 }, bus: { emit: (n, e) => events.push([n, e]), on() {} }, movers: { near: (x, z, r, out) => out } };
  const glass = new THREE.MeshLambertMaterial({ transparent: true, opacity: .2, side: THREE.DoubleSide });
  const pane = (x, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); m.position.set(x, h / 2 + .1, 0); scene.add(m); m.updateMatrixWorld(true); return m; };
  return { ctx, scene, events, pane, P: panes(ctx), overlay: () => scene.children.find(o => o.userData.noPunch && o.userData.loose) };
}
for (const [kind, w, h] of [['tempered', .9, 2.2], ['laminated', 2.4, 2], ['common', .8, .9]]) {
  const W = world(), m = W.pane(0, w, h), blow = () => W.P.along(0, .7, 2, 0, 0, -1, 4);
  for (let i = 1; i < KINDS[kind].hits; i++) { assert.equal(blow(), true); assert.equal(W.P.cracked, 1); assert.equal(W.P.count, 0); assert.equal(W.events.length, 0, 'no way through yet'); assert.equal(W.overlay().geometry.attributes.position.count, 6, 'two triangles of cracks'); }
  assert.equal(blow(), true); assert.equal(W.P.count, 1); assert.equal(W.P.cracked, 0); assert.equal(W.events.filter(e => e[0] === 'glass').length, 1);
  const o = W.overlay(), n = o.visible ? o.geometry.attributes.position.count / 3 : 0;
  assert.ok(KINDS[kind].teeth ? n >= 8 && n <= 24 : n === 0, `${kind}: teeth ${n}`);
  assert.equal(blow(), false, 'nothing left to strike'); assert.equal(W.scene.children.filter(c => c.userData.loose).length, 1, 'one mesh for it all');
  W.ctx.menders.at(-1)(() => true); W.P.update(1 / 60);
  assert.equal(W.P.count, 0); assert.ok(!o.visible); assert.equal(blow(), true, 'whole again');
  console.log(`ok   ${kind}: ${KINDS[kind].hits - 1} cracks, then it gives way; ${n} teeth; mended`);
}
{
  const four = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([x, y]) => new THREE.Vector3(x, y, 0)), out = [];
  triangles({ four, n: new THREE.Vector3(0, 0, 1), hit: new THREE.Vector3(.2, 1.8, 0), stage: 1, broken: false, mask: 1 }, out);
  for (let i = 0; i < out.length; i += 9) { assert.ok(out[i] >= -1e-6 && out[i] <= 2 && out[i + 1] >= 0 && out[i + 1] <= 2, 'cut to the pane'); assert.ok(out[i + 3] > 0 && out[i + 3] < .5 && out[i + 4] > .5 && out[i + 4] < 1, 'within its square of the picture'); }
  console.log('ok   the web stays within the pane and within its picture');
}

// ---- rotto si passa: the walls on a real pane go only where nothing else is drawn
{
  const W = world(), walls = [];
  const wall = (x0, x1) => { const q = { a: [x0, 0], b: [x1, 0], off: false }; walls.push(q); return q; };
  W.ctx.geo.walls = { near: () => walls };
  W.pane(0, 2.4, 2.4); const door = wall(-1.2, 1.2), wide = wall(-3, 3), behind = { a: [-1.2, -2], b: [1.2, -2], off: false }; walls.push(behind);
  W.P.along(0, 1.2, 2, 0, 0, -1, 4, 3);
  assert.equal(door.off, true, 'the wall on the pane opens'); assert.equal(wide.off, false, 'a longer wall stays'); assert.equal(behind.off, false);
  W.ctx.menders.at(-1)(() => true); assert.equal(door.off, false, 'mended');
  // a sill under the pane: the wall stays
  const V = world(), list = [{ a: [-1, 0], b: [1, 0], off: false }]; V.ctx.geo.walls = { near: () => list };
  V.pane(0, 2, 1.6); const sill = new THREE.Mesh(new THREE.BoxGeometry(2.2, .6, .1), new THREE.MeshLambertMaterial()); sill.position.set(0, .3, 0); V.scene.add(sill); sill.updateMatrixWorld(true);
  V.P.along(0, 1.2, 2, 0, 0, -1, 4, 3); assert.equal(V.P.count, 1); assert.equal(list[0].off, false, 'something still drawn at the knee');
  console.log('ok   broken, one goes through; a sill or a longer wall keeps its wall; mended');
}
{
  const W = world(), walls = [{ a: [-1.2, 0], b: [1.2, 0], off: false }]; W.ctx.geo.walls = { near: () => walls }; W.ctx.mode = 'walk'; W.pane(0, 2.4, 2.4);
  const P = W.ctx.player = { x: 0, z: 1.2, floor: 0, speed: 0 }, go = (speed, frames) => { for (let i = 0; i < frames; i++) { const z = Math.max(.35, P.z - speed / 60); P.speed = (P.z - z) * 60; P.z = z; W.P.update(1 / 60); } };
  go(3, 60); assert.equal(W.P.count, 0, 'walking into it does nothing'); P.z = 1.6; W.P.update(1 / 60); go(7, 30); assert.equal(W.P.count, 1); assert.equal(walls[0].off, true);
  console.log('ok   at a run the glass gives way');
}

// ---- what is left on the ground, and what one hears
{
  const W = world(), heard = [], scared = []; W.ctx.quality = 2; W.ctx.mode = 'walk';
  W.ctx.audio = { play: (n) => heard.push(n), prop: (g, x, z, o) => heard.push(g + ':' + o.rate) }; W.ctx.people = { panic: (x, z, r) => scared.push(r) };
  W.pane(0, .9, 2.2); W.P.along(0, 1, 2, 0, 0, -1, 4); assert.ok(heard.at(-1).startsWith('hitGlass') && !scared.length, 'a crack only ticks');
  W.P.along(0, 1, 2, 0, 0, -1, 4); assert.ok(heard.includes('glass') && scared[0] === 8);
  const chips = W.scene.children.find(o => o.isInstancedMesh && o.instanceMatrix.count === 300); assert.ok(chips, 'one set of small pieces');
  heard.length = 0; const P = W.ctx.player = { x: 0, z: 3, floor: 0, lift: 0, speed: 1 }; for (let i = 0; i < 180; i++) { P.z = Math.max(-.5, P.z - 1 / 60); W.P.update(1 / 60); }
  assert.ok(heard.some(h => h.startsWith('hitGlass:1.')), 'glass crunches underfoot');
  console.log('ok   dice on the ground, a crunch underfoot, a fright nearby');
}

// ---- the windscreen cracks and hangs on; its material is one for all cars and throws no pixel away
{
  const car = read('lib/model-cars.js');
  assert.ok(car.includes("this.crackPart(s, 'screen', p[0] > .12); this.burstPart(s, v, 'screen', p[0] > .75, over)"));
  const web = car.slice(car.indexOf('export function crackedGlass'), car.indexOf("m.customProgramCacheKey = () => 'car-crack'"));
  assert.ok(web.length > 100 && !web.includes('discard'));
  console.log('ok   windscreen cracked before it goes, no discard');
}

// ---- how real panes look: dressed once, found by their material, not on the lowest quality
{
  const { dresser, isClearGlass } = await import('../lib/glass.js');
  const clear = new THREE.MeshLambertMaterial({ transparent: true, opacity: .18 }), solid = new THREE.MeshLambertMaterial(), car = new THREE.MeshLambertMaterial({ transparent: true, opacity: .2, vertexColors: true });
  assert.ok(isClearGlass(clear) && !isClearGlass(solid) && !isClearGlass(car));
  const scene = new THREE.Scene(); for (const m of [clear, clear, solid, car]) scene.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m));
  let shone = 0; const low = dresser({ scene, quality: 0, reflect: () => shone++ }); for (let i = 0; i < 600; i++) low.update(1 / 60); assert.equal(low.count, 0);
  const D = dresser({ scene, quality: 2, reflect: () => shone++ }); for (let i = 0; i < 900; i++) D.update(1 / 60);
  assert.equal(D.count, 1); assert.equal(shone, 1);
  const s = { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <opaque_fragment>' }; clear.onBeforeCompile(s);
  assert.ok(s.fragmentShader.includes('aslant') && !s.fragmentShader.includes('discard') && clear.customProgramCacheKey().endsWith('|pane'));
  console.log('ok   real panes dressed once: reflection, denser aslant, grime');
}
