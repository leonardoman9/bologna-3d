// A blast breaks real glass (lib/panes.js blast): what it reaches, once each, a few panes a frame, not behind a wall,
// not on another level; a second blast finds them broken; mending puts every pane back.
//   node test/glass-blast.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
const brush = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, { get: (t, k) => k in t ? t[k] : () => {}, set: (t, k, v) => (t[k] = v, true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => brush }) };
const THREE = await import('three');
const { panes } = await import('../lib/panes.js');
const { glassRays } = await import('../lib/punch-hit.js');
const { shopWindow } = await import('../lib/facade-panes.js');

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.7, 0);
const events = [];
const ctx = { scene, camera, geo: { height: () => 0, floor: (x) => x < -20 ? -8 : 0 }, bus: { emit: (n, e) => events.push([n, e]) }, movers: { near: (x, z, r, out) => out } };
const glass = new THREE.MeshLambertMaterial({ transparent: true, opacity: .2, side: THREE.DoubleSide }), stone = new THREE.MeshLambertMaterial({ color: 0x999999, side: THREE.DoubleSide });
function quad(x, z, yaw, w, h, y, material) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); m.position.set(x, y, z); m.rotation.y = yaw; scene.add(m); m.updateMatrixWorld(true); return m; }
// sixteen panes in a ring 4 m round the blast
const ring = [];
for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ring.push(quad(Math.cos(a) * 4, Math.sin(a) * 4, Math.PI / 2 - a, 1.2, 1.6, 1.3, glass)); }
const hidden = quad(30, 0, Math.PI / 2, 2, 2, 1.3, glass), wall = quad(28, 0, Math.PI / 2, 8, 8, 2, stone);
const below = quad(-30, 0, Math.PI / 2, 2, 2, 1.3, glass);      // where the floor is eight metres down
const dead = m => { const I = m.geometry.index.array; for (let t = 0; t < I.length; t += 3) if (I[t] !== I[t + 1] || I[t] !== I[t + 2]) return false; return true; };

const P = panes(ctx), whole = ring.map(m => m.geometry);
function run(seconds) { let most = 0, worst = 0; for (let i = 0; i < seconds * 60; i++) { const n = P.count, t = performance.now(); P.update(1 / 60); worst = Math.max(worst, performance.now() - t); most = Math.max(most, P.count - n); } return { most, worst }; }

assert.equal(P.blast({ x: 0, y: 1, z: 0 }), true);
assert.equal(P.blast({ x: .5, y: 1, z: 0 }), false, 'two blasts at the same spot are one scan');
let r = run(4);
assert.equal(P.count, 12, 'panes at most for a blast: ' + P.count);
assert.ok(r.most <= 2, 'panes a frame: ' + r.most);
assert.equal(ring.filter(dead).length, 12);
assert.equal(events.filter(e => e[0] === 'glass').length, 12);
assert.equal(P.pending, 0);
console.log('ok   twelve of sixteen panes, at most', r.most, 'a frame; worst frame', r.worst.toFixed(1), 'ms');

P.blast({ x: 0, y: 1, z: 0 }); run(4);
assert.equal(P.count, 16, 'the second blast takes only the four still whole: ' + P.count);
console.log('ok   each pane breaks once');

P.blast({ x: 24, y: 1, z: 0 }); run(4);      // the wall at x = 28 stands between
assert.ok(!dead(hidden), 'glass behind a wall holds');
P.blast({ x: -26, y: 1, z: 0 }); run(4);
assert.ok(!dead(below), 'glass of another level holds');
P.blast({ x: -26, y: -7, z: 0, low: -8, deep: true }); run(2);
assert.ok(!dead(below), 'a blast far below the pane does not reach it');
console.log('ok   walls and levels shield');

const mend = ctx.menders.at(-1);
mend(() => true);
assert.equal(P.count, 0);
assert.equal(ring.filter(dead).length, 0, 'mended');
assert.ok(ring.every((m, i) => m.geometry === whole[i]), 'the first geometry is back');
console.log('ok   mending puts every pane back');

// a bullet or a thrown thing: the glass it meets first, and not what is behind a wall
assert.equal(P.along(0, 1.3, 0, 1, 0, 0, 20, 3), true); assert.equal(ring.filter(dead).length, 1);
assert.ok(ring.every((m, i) => !dead(m) || m.geometry.attributes.position === whole[i].attributes.position), 'the vertices are shared, not copied');
assert.equal(P.along(24, 1.3, 0, 1, 0, 0, 20), false, 'the wall comes first');
mend(() => true); assert.equal(ring.filter(dead).length, 0);
console.log('ok   along a line: the first pane, sharing its vertices');

// a painted shop window under a portico: a black hole laid over it, facing the blast
{
  const facade = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); ctx.facade = facade;
  const g = new THREE.PlaneGeometry(4, 4); g.translate(0, 2, 0);
  const U = g.attributes.position;
  g.setAttribute('aUv', new THREE.Float32BufferAttribute([...Array(4).keys()].flatMap(i => [(U.getX(i) + 2) / 4, U.getY(i)]), 2));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute([...Array(4)].flatMap(() => [8, 9, .2, 4]), 4));
  g.setAttribute('aGround', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1));
  const shop = new THREE.Mesh(g, facade); shop.position.set(60, 0, -3); scene.add(shop); shop.updateMatrixWorld(true);
  const before = scene.children.length; P.blast({ x: 60, y: 1, z: 0 }); run(3);
  assert.equal(P.count, 1, 'one window, one hole: ' + P.count); assert.equal(scene.children.length, before, 'in the same mesh as all the others');
  const hole = scene.children.find(o => o.userData.noPunch && o.userData.loose); assert.ok(hole.visible && hole.geometry.attributes.normal.getZ(0) > .9, 'facing the blast');
  scene.remove(shop); run(.1);
  assert.equal(P.count, 0, 'no hole left in the air when its wall is gone'); assert.ok(!hole.visible, 'nothing drawn of it');
  console.log('ok   painted windows, and nothing left hanging');
}

// cost of the scan itself in one go
const times = [];
for (let i = 0; i < 40; i++) { const t = performance.now(); for (const _ of glassRays(ctx, 0, 1, 0, 8, () => {})); times.push(performance.now() - t); }
times.sort((a, b) => a - b);
console.log('     a scan of this small place:', times[20].toFixed(1), 'ms in all, spread over frames of 1.5 ms');

// a hand-made palace wears the city's shader under a material of its own: its painted shop windows crack all the same
{
  const shop = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 3.4), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })); shop.position.set(60, 1.7, 0); shop.rotation.y = -Math.PI / 2;
  const four = (n, v) => new THREE.BufferAttribute(new Float32Array(Array(4).fill(v).flat()), n);
  let seed = 0; while (!shopWindow(1, seed, 2.9, 0)) seed += .05;
  shop.geometry.setAttribute('aInfo', four(4, [14, 1, seed, 2.9])); shop.geometry.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array([0, 3.4, 1, 3.4, 0, 0, 1, 0]), 2)); scene.add(shop); shop.updateMatrixWorld(true);
  const n = P.count; assert.equal(P.along(58, 1.5, 0, 1, 0, 0, 5, 3), true, 'the painted window of a palace'); assert.equal(P.count, n + 1);
  console.log('ok   painted windows of the hand-made palaces break');
}
