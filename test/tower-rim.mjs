// A blow on a tower leaves the same broken rim as a breach in a house, on the face that was struck.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
globalThis.document ||= { createElement: () => ({ getContext: () => null }) };
const THREE = await import('three');
const { bite, unbite } = await import('../lib/towers-fx.js');
const { holes, inHole } = await import('../lib/holes.js');

const ring = [[-4, -4], [4, -4], [4, 4], [-4, 4]];
const def = { id: 1, x: 0, z: 0, H: 50, ring: () => ring };
const ctx = { scene: new THREE.Scene(), geo: {} };
for (const [x, z, nx, nz] of [[0, -4, 0, -1], [4, 1, 1, 0], [-1, 4, 0, 1], [-4, 0, -1, 0]]) {
  const bites = [], q = bite(ctx, def, { x, y: 12, z, nx, nz }, bites);
  assert.ok(q, 'a hole');
  assert.ok('NO_BREACH' in q.mesh.material.defines, 'the hole does not take its own rim');
  const P = q.mesh.geometry.attributes.position, N = q.mesh.geometry.attributes.normal;
  assert.ok(P.count > 900, `layered rim, not a plain lining (${P.count} vertices)`);
  let back = 0;
  for (let i = 0; i < P.count; i++) {
    const out = (P.getX(i) - x) * nx + (P.getZ(i) - z) * nz, along = (P.getX(i) - x) * -nz + (P.getZ(i) - z) * nx;
    assert.ok(out > -.75 && out < .2 && Math.abs(along) < 3 && Math.abs(P.getY(i) - 12) < 3, `round the hole: ${out} ${along} ${P.getY(i)}`);
    if (out < -.54 && N.getX(i) * nx + N.getZ(i) * nz > .9) back++;
  }
  assert.ok(back >= 30, 'closed at the far end');
  // and the far end is wound to be seen from outside, or one looks straight through it
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Triangle(), n = new THREE.Vector3();
  for (let i = P.count - 90; i < P.count; i += 3) { t.set(a.fromBufferAttribute(P, i), b.fromBufferAttribute(P, i + 1), c.fromBufferAttribute(P, i + 2)).getNormal(n); assert.ok(n.x * nx + n.z * nz > .9, 'far end faces out'); }
  assert.ok(inHole(x, 12, z), 'the face is cut there');
  unbite(ctx, q);
  assert.equal(holes.length, 0); assert.equal(ctx.scene.children.length, 0);
}
console.log('ok tower rim on the four faces');
