// node test/scene-scans.mjs — lib/far-cull.js and lib/breach-switch.js with and without the incremental listing
// (ctx.diag.scans): the same city, with branches added, moved away and materials swapped while the eye travels; the
// same objects are left out and the same materials carry the same switches. Also: CPU of the two on a big still scene.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, next) => next(s === 'three' ? new URL('../vendor/three.module.js', import.meta.url).href : s, c) });
const THREE = await import('three');
const { farCull } = await import('../lib/far-cull.js');
const { breachSwitch } = await import('../lib/breach-switch.js');
const { holes } = await import('../lib/holes.js');

const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const geometries = [.5, 2, 8].map(s => new THREE.BoxGeometry(s, s, s));

function world(lean) {
  const R = rng(3), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), materials = [];
  const facade = () => { const m = new THREE.MeshBasicMaterial(); m.userData.inside = true; materials.push(m); return m; };
  const plain = () => { const m = new THREE.MeshBasicMaterial(); materials.push(m); return m; };
  const shared = [plain(), plain(), facade()];
  const tile = (n, x, z) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geometries[i % 3], i % 17 ? shared[i % 3] : i % 2 ? plain() : facade()); m.position.set((R() - .5) * 200, R() * 10, (R() - .5) * 200); m.matrixAutoUpdate = true; g.add(m); }
    return g;
  };
  for (let i = 0; i < 40; i++) scene.add(tile(150, (i % 8 - 4) * 220, (Math.floor(i / 8) - 2) * 220));
  scene.updateMatrixWorld();
  const renderer = { getRenderTarget: () => null, setRenderTarget() {}, compile(o) { o.traverse(() => {}); } };
  const ctx = { renderer, scene, camera, mode: 'walk', diag: { scans: lean }, bootDone: false };
  return { R, ctx, scene, camera, materials, tile, shared, plain, facade };
}
const state = w => {
  const out = [];
  w.scene.traverse(o => { if (o.isMesh) out.push((o.userData.farOff ? 'F' : 'n') + (o.material.defines?.NO_HOLES !== undefined ? 'w' : 'h') + o.material.side); });
  return out.join();
};

function run(lean) {
  holes.length = 0;
  const w = world(lean), cull = farCull(w.ctx), hole = breachSwitch(w.ctx), states = [], waits = [];
  w.ctx.bootDone = false; cull(); hole(.016); w.ctx.bootDone = true;
  const added = [];
  const step = n => { for (let i = 0; i < n; i++) { w.scene.updateMatrixWorld(); cull(); hole(.016); } };
  const settle = name => { step(1500); states.push([name, state(w)]); };
  settle('start');
  w.camera.position.set(500, 2, 300); settle('eye moved');
  // a new tile, far off: how many frames until it is left out and its materials carry the switches
  const g = w.tile(150, 1500, 1500); w.scene.add(g); added.push(g);
  const tileState = () => g.children.map(o => (o.userData.farOff ? 'F' : 'n') + (o.material.defines?.NO_HOLES !== undefined ? 'w' : 'h')).join();
  const seen = []; for (let i = 0; i < 600; i++) { step(1); seen.push(tileState()); }
  let frames = seen.length - 1; while (frames > 0 && seen[frames - 1] === seen.at(-1)) frames--;
  waits.push(frames + 1, (seen.at(-1).match(/F/g) || []).length);
  settle('tile added');
  w.scene.remove(w.scene.children[3]); settle('tile gone');
  // something added inside a group already there
  const late = new THREE.Mesh(geometries[0], w.facade()); late.position.set(10, 1, 10); w.scene.children[5].add(late);
  step(2); waits.push(late.material.defines?.NO_HOLES !== undefined ? 1 : 0); settle('mesh added');
  // materials swapped: only the walk finds them
  for (let i = 0; i < 30; i++) w.scene.children[i].children[i].material = i % 2 ? w.plain() : w.facade();
  settle('materials swapped');
  holes.length = 1; settle('a hole');
  for (let i = 0; i < 30; i++) w.scene.children[i].children[i + 1].material = i % 2 ? w.plain() : w.facade();
  w.scene.add(w.tile(60, 100, 100)); step(40); states.push(['swapped with a hole, 40 frames on', state(w)]);
  settle('new things with a hole');
  holes.length = 0; settle('whole again');
  return { states, waits };
}
const old = run(false), neu = run(true);
for (let i = 0; i < old.states.length; i++) {
  assert.equal(neu.states[i][1], old.states[i][1], 'different at: ' + old.states[i][0]);
  console.log(`same objects left out and same material switches: ${old.states[i][0]}`);
}
console.log(`frames until a new tile (${neu.waits[1]} of its 150 meshes left out) is settled: ${old.waits[0]} -> ${neu.waits[0]}; a mesh added to a group, switched within 2 frames: ${old.waits[2]} -> ${neu.waits[2]}`);

// CPU on a still scene of 60 000 meshes
for (const lean of [false, true, false, true]) {
  holes.length = 0;
  const w = world(lean); for (let i = 0; i < 360; i++) w.scene.add(w.tile(150, (i % 20 - 10) * 220, (Math.floor(i / 20) - 9) * 220)); w.scene.updateMatrixWorld();
  const cull = farCull(w.ctx), hole = breachSwitch(w.ctx); cull(); hole(.016); w.ctx.bootDone = true;
  for (let i = 0; i < 1500; i++) { cull(); hole(.016); }
  let a = 0, b = 0; const N = 2000;
  for (let i = 0; i < N; i++) { let t = performance.now(); cull(); a += performance.now() - t; t = performance.now(); hole(.016); b += performance.now() - t; }
  console.log(`${lean ? 'incremental' : 'as before  '}: far-cull ${(a / N).toFixed(3)} ms + breach-switch ${(b / N).toFixed(3)} ms a frame`);
}
