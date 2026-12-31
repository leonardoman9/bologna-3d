// node test/fog-cull.mjs — what the fog hides (lib/far-cull.js) is never missing where it should be seen: driving fast,
// after a teleport, and when the fog lifts, in a city with a list long enough to need many frames.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, next) => next(s === 'three' ? new URL('../vendor/three.module.js', import.meta.url).href : s, c) });
const THREE = await import('three');
const { farCull } = await import('../lib/far-cull.js');
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), m = new THREE.MeshBasicMaterial(), box = new THREE.BoxGeometry(8, 8, 8), all = [];
for (let i = 0; i < 24000; i++) { const o = new THREE.Mesh(box, m); o.position.set((i % 200 - 100) * 10, 4, (Math.floor(i / 200) - 60) * 10); scene.add(o); all.push(o); }
scene.updateMatrixWorld(); scene.fog = { far: 70 };
const ctx = { scene, camera, mode: 'walk', diag: {}, weather: { now: { fog: 1, storm: 0 } } }, cull = farCull(ctx);
const missing = far => { let n = 0; const e = camera.position; for (const o of all) if (o.userData.farOff && Math.hypot(o.position.x - e.x, o.position.z - e.z) < far) n++; return n; };
for (let i = 0; i < 200; i++) cull();
const hidden = all.filter(o => o.userData.farOff).length; assert(hidden > 20000, 'the fog hides most of the city'); console.log(`standing still: ${hidden} of ${all.length} left out, ${missing(70)} missing within the fog`);
assert.equal(missing(70), 0);
let worst = 0; for (let i = 0; i < 700; i++) { camera.position.x += 38 / 30 * (i < 350 ? 1 : -1); cull(); worst = Math.max(worst, missing(70)); }
console.log(`at 137 km/h, 30 fps: at most ${worst} missing`); assert.equal(worst, 0);
for (let i = 0; i < 200; i++) cull();
camera.position.set(600, 2, 300); let t = performance.now(); cull(); t = performance.now() - t; console.log(`teleport: ${missing(70)} missing in the same frame (${t.toFixed(1)} ms once)`); assert.equal(missing(70), 0);
ctx.weather.now.fog = 0; scene.fog.far = 9000; cull(); console.log(`fog lifted: ${missing(290)} missing in the same frame`); assert.equal(missing(290), 0);
console.log('all checks passed');
