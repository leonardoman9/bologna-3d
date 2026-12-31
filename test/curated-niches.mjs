// The holes of hand-made places: rough edges and bricks in the same mesh, at most 40 standing, the oldest out of sight
// mended for a new one (with what was carved out of its remains), none opened while all are in sight.
//   node test/curated-niches.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
const THREE = await import('three');
const { createCurated } = await import('../lib/breach-curated.js');

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1.6, .1, 500);
const ctx = { geo: { height: () => 0, walls: { near: () => new Set() } }, scene };
const curated = createCurated(ctx);
const wall = new THREE.Mesh(new THREE.PlaneGeometry(240, 6, 240, 6), new THREE.MeshBasicMaterial());
wall.position.set(120, 3, 0); scene.add(wall); curated.add(wall);
const strike = x => curated.carve(curated.hit(x, 2.5, 3, x, 2.5, -1));

assert.ok(strike(2));
const masonry = () => curated.niches.map(n => n.added.find(m => m.name === 'curated-masonry'));
const g = masonry()[0].geometry, tris = g.attributes.position.count / 3;
g.computeBoundingBox();
assert.ok(tris < 1600, 'triangles of one hole: ' + tris);
assert.ok(g.boundingBox.max.z < .04 && g.boundingBox.min.z > -.6, 'nothing stands out of the wall: ' + JSON.stringify(g.boundingBox));
console.log('ok   one hole:', tris, 'triangles, front within', g.boundingBox.max.z.toFixed(3), 'm');

// without a camera everything is out of sight: the oldest goes
for (let i = 1; i < 45; i++) assert.ok(strike(2 + i * 5), 'blow ' + i);
assert.equal(curated.niches.length, 40);
assert.equal(curated.niches[0].x, 27);
assert.equal(scene.children.filter(o => o.name === 'curated-masonry').length, 40);
console.log('ok   never more than 40; the oldest mended');

// all of them in sight: nothing more opens
curated.mend();
for (let i = 0; i < 40; i++) assert.ok(strike(2 + i * 3));
ctx.camera = camera; camera.position.set(60, 3, 200); camera.lookAt(60, 3, 0); camera.updateMatrixWorld(true);
assert.equal(strike(150), false); assert.equal(curated.niches.length, 40);
// one looks away from the first ones: the oldest of those goes
camera.position.set(100, 3, 6); camera.lookAt(100, 3, 0); camera.updateMatrixWorld(true);
assert.ok(strike(150)); assert.ok(curated.niches.length <= 40); assert.ok(curated.niches.some(n => n.x === 150));
console.log('ok   all in sight: nothing opens; out of sight: the oldest is mended');

// a hole carved out of what another left goes together with it
curated.mend(); delete ctx.camera;
// one chain of overlapping holes: mending from the oldest takes the chain with it, so one that takes few is chosen
assert.ok(strike(10)); assert.ok(strike(11.75));
for (let i = 0; i < 38; i++) assert.ok(strike(20 + i * 4));
assert.ok(strike(200));
assert.ok(curated.niches.length >= 39 && curated.niches.length <= 40);
assert.ok(curated.niches.every(n => n.added.every(m => m.parent)), 'no niche left without what it drew');
curated.mend();
assert.equal(scene.children.length, 1);
// the new hole falls on what the one being mended had left
for (let i = 0; i < 40; i++) assert.ok(strike(2 + i * 4));
assert.ok(strike(3.8)); assert.ok(curated.niches.every(n => n.added.every(m => m.parent)));
curated.mend(); assert.equal(scene.children.length, 1);
console.log('ok   holes carved from one another mended together; all mended');
