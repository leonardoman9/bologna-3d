// The holes on a tower that comes down go with its wall: cut out of what falls and of the stump, the rim shared among them.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
globalThis.document ||= { createElement: () => ({ getContext: () => null }) };
const THREE = await import('three');
const { bite } = await import('../lib/towers-fx.js');
const { classify, cutRim, cutMesh } = await import('../lib/towers-cut.js');
const { within } = await import('../lib/holes.js');

const ring = [[-4, -4], [4, -4], [4, 4], [-4, 4]];
const def = { id: 1, x: 0, z: 0, H: 50, margin: .6, beside: [], box: [-6, -6, 6, 6], ring: () => ring };
const q = bite(ctx0(), def, { x: 0, y: 20, z: -4, nx: 0, nz: -1 }, []);
function ctx0() { return { scene: new THREE.Scene(), geo: {} }; }
const plan = { def, n: 3, lowest: 18, low: () => 20, bounds: i => 20 + 10 * i, holes: [q.hole] };

assert.equal(classify(plan, 0, 20.2, -4), -1, 'blown away');
assert.equal(classify(plan, 3.5, 25, -4), 1, 'falls');

const parts = cutRim(q.mesh.geometry, plan);
assert.ok(parts[0]?.position.length && parts[1]?.position.length, 'rim on the stump and on the falling piece');
for (let k = 0; k < parts.length; k++) {
  const P = parts[k]?.position || [];
  for (let i = 1; i < P.length; i += 3) assert.ok(k ? P[i] > 19.7 : P[i] < 20.3, `nothing across the break: ${k} ${P[i]}`);
}

// a face of the shaft: cut where the hole is, on both sides of the break
const g = new THREE.PlaneGeometry(8, 20).rotateY(Math.PI).translate(0, 20, -4);
g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(4), 1));
const r = cutMesh(new THREE.Mesh(g, new THREE.MeshBasicMaterial()), plan, true);
const P = r.geometry.attributes.position, I = r.geometry.index.array, c = new THREE.Vector3(), v = new THREE.Vector3();
const all = [];
for (let i = 0; i < I.length; i += 3) { c.set(0, 0, 0); for (let j = 0; j < 3; j++) c.add(v.fromBufferAttribute(P, I[i + j])); all.push(c.clone().divideScalar(3)); }
for (const s of r.parts) { const d = s?.find(a => a.name === 'position').data || []; for (let i = 0; i < d.length; i += 9) all.push(new THREE.Vector3((d[i] + d[i + 3] + d[i + 6]) / 3, (d[i + 1] + d[i + 4] + d[i + 7]) / 3, (d[i + 2] + d[i + 5] + d[i + 8]) / 3)); }
assert.ok(all.every(p => !within(q.hole, p.x, p.y, p.z)), 'no wall left in the hole');
assert.ok(all.length < 4000, `${all.length} triangles`);
console.log('ok holes go with the falling wall');
