// Glass: its measures, its states, how it breaks and lets through. No browser.
//   node test/glass.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { shopWindow, shopPick, BAY, SHOP } from '../lib/facade-panes.js';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
const brush = new Proxy({}, { get: (t, k) => k in t ? t[k] : () => {}, set: (t, k, v) => (t[k] = v, true) });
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
