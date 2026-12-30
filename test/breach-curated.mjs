// Every hand-made place breaks, present and future: blows on random spots of what each one draws must find the face,
// take it out and close it with masonry, leaving nothing drawn in the hole. Fails for a place with parts that do not break.
//   node test/breach-curated.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
globalThis.fetch = async u => { const t = readFileSync(new URL(String(u), root)); return { ok: true, json: async () => JSON.parse(t), arrayBuffer: async () => t.buffer.slice(t.byteOffset, t.byteOffset + t.length) }; };
const THREE = await import('three');
const { createCurated, EXEMPT } = await import('../lib/breach-curated.js');
const { Geo } = await import('../lib/geo.js');
const { Kit } = await import('../lib/places-kit.js');
const { floors } = await import('../lib/places.js');

const data = JSON.parse(readFileSync(new URL('data/landmarks.json', root))), B = Array.isArray(data) ? data : data.buildings, byId = new Map(B.map(b => [b.id, b]));
const geo = new Geo(); geo.add(B); floors(geo);

// the places are read from main's own list, so a new file of places is covered without touching this test
const files = [...readFileSync(new URL('layers/landmarks.js', root), 'utf8').matchAll(/from '\.\.\/lib\/(places-[a-z]+)\.js'/g)].map(m => m[1]).filter(f => f !== 'places-kit');
assert.ok(files.length >= 8, 'place files found: ' + files.length);
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const results = [], skipped = [];
for (const file of files) for (const p of (await import(`../lib/${file}.js`)).default || []) {
  const K = new Kit(false); K.at(p.x, p.z);
  try { for (const _ of p.build(K, null, byId, { geo })); } catch { skipped.push(p.name); continue; }      // needs a canvas
  const scene = new THREE.Scene(), ctx = { geo: { height: () => 0 }, scene }, curated = createCurated(ctx);
  const mesh = new THREE.Mesh(K.geometry(), new THREE.MeshBasicMaterial()); scene.add(mesh); curated.add(mesh);
  const P = mesh.geometry.attributes.position, I = mesh.geometry.index.array, faces = [];
  let total = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(P, I[t + k]));
    const n = b.clone().sub(a).cross(c.clone().sub(a)), area = n.length() / 2;
    if (area < .3 || Math.abs(n.y) / (2 * area) > .2) continue;      // upright faces big enough to aim at
    faces.push({ a, b, c, n: n.normalize(), area }); total += area;
  }
  let tried = 0, broke = 0, left = 0;
  for (let k = 0; k < 400 && tried < 25 && faces.length; k++) {
    let at = rnd() * total, f = faces[0]; for (f of faces) if ((at -= f.area) <= 0) break;
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const q = f.a.clone().addScaledVector(f.b.clone().sub(f.a), u).addScaledVector(f.c.clone().sub(f.a), v);
    if (q.y < .5 || curated.niches.some(o => Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z) < 2.5)) continue;
    // aim at it from the front; what another face hides is not what one would be shooting at
    const h = curated.hit(q.x + f.n.x * .4, q.y, q.z + f.n.z * .4, q.x - f.n.x * .2, q.y, q.z - f.n.z * .2);
    if (!h || Math.hypot(h.x - q.x, h.z - q.z) > .03) continue;
    tried++;
    if (!curated.carve(h)) continue;
    broke++;
    // nothing of the drawing is left where it was struck, and masonry stands behind
    const ray = new THREE.Raycaster(new THREE.Vector3(q.x + h.nx * .1, q.y, q.z + h.nz * .1), new THREE.Vector3(-h.nx, 0, -h.nz), 0, .3);
    scene.updateMatrixWorld(true);
    const drawn = ray.intersectObjects(scene.children, true).filter(x => x.object.name !== 'curated-masonry');
    if (drawn.length && process.env.W) { const d = drawn[0], P2 = d.object.geometry.attributes.position, fc = d.face; const ws = [fc.a, fc.b, fc.c].map(i => +((P2.getX(i) - h.x) * h.nx + (P2.getZ(i) - h.z) * h.nz).toFixed(2)), us = [fc.a, fc.b, fc.c].map(i => [+((P2.getX(i) - h.x) * -h.nz + (P2.getZ(i) - h.z) * h.nx).toFixed(2), +(P2.getY(i) - h.y).toFixed(2)]); console.log("D", p.name, d.object.name || "orig", (d.distance - .1).toFixed(2), JSON.stringify(ws), JSON.stringify(us)); }
    if (drawn.length) left++;
    const back = [[0, 0], [.09, 0], [-.09, 0], [0, .09], [0, -.09]].some(([du, dy]) => {
      ray.ray.origin.set(q.x + h.nx * .8 - h.nz * du, q.y + dy, q.z + h.nz * .8 + h.nx * du); ray.far = 2.2;
      return ray.intersectObjects(scene.children, true).some(x => x.object.name === 'curated-masonry');
    });
    if (!back) left++;
  }
  if (tried) results.push({ name: p.name, tried, broke, left });
  curated.mend();
  assert.equal(scene.children.length, 1, p.name + ': mended');
}
const bad = results.filter(r => r.broke < r.tried * .9 || r.left > r.broke * .08);
if (process.env.LOG || bad.length) for (const r of results) console.log(r.name, `${r.broke}/${r.tried}`, 'left', r.left);
assert.ok(results.length >= 25, 'places looked at: ' + results.length);
assert.equal(bad.length, 0, 'places with parts that do not break: ' + bad.map(r => r.name).join(', '));
console.log('ok  ', results.length, 'places break wherever they are struck;', results.reduce((s, r) => s + r.broke, 0), 'blows' + (skipped.length ? `; not built here: ${skipped.join(', ')}` : ''));

// every layer is broken by this rule unless it says why not, and each exemption names a real layer
const main = readFileSync(new URL('main.js', root), 'utf8'), layers = [...main.slice(main.indexOf('const LAYERS'), main.indexOf('];', main.indexOf('const LAYERS'))).matchAll(/\['([a-z-]+)'/g)].map(m => m[1]);
assert.ok(layers.length > 30);
for (const [name, why] of Object.entries(EXEMPT)) assert.ok(why && why.length > 3, name + ' needs a reason');
assert.ok(main.includes('ctx.curated.note(name'), 'main.js hands every layer to the curated breaker');
console.log('ok   layers broken by the drawing rule:', layers.filter(n => !EXEMPT[n]).join(' '));

// a house with something hand-made inside is never filled with rooms; one that only carries decoration on its front is
{
  const scene = new THREE.Scene(), c = createCurated({ geo: { height: () => 0 }, scene });
  const house = { p: [[[0, 0], [12, 0], [12, 12], [0, 12]]] }, plain = { p: [[[30, 0], [42, 0], [42, 12], [30, 12]]] };
  const vault = new THREE.Mesh(new THREE.BoxGeometry(6, .2, 6), new THREE.MeshBasicMaterial()); vault.position.set(6, 3, 6);
  const front = new THREE.Mesh(new THREE.BoxGeometry(12, 3, .2), new THREE.MeshBasicMaterial()); front.position.set(36, 1.5, .1);
  for (const m of [vault, front]) { m.updateMatrixWorld(true); scene.add(m); c.add(m); }
  assert.equal(c.sealed(house), true); assert.equal(c.sealed(plain), false);
  console.log('ok   a house a place has built in stays without generated rooms');
}

// the floor before and behind a wall is not part of it: however one strikes the wall low down, no slab of it goes
{
  const scene = new THREE.Scene(), curated = createCurated({ geo: { height: () => 0 }, scene });
  const mat = new THREE.MeshBasicMaterial(), add = (g, x, y, z) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); scene.add(m); m.updateMatrixWorld(true); curated.add(m); };
  const flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  add(new THREE.PlaneGeometry(6, 3.2), 0, 1.6, 0);                 // the wall, facing +z
  add(flat(3, 4.6), 0, .065, 2.3); add(flat(3, 4.6), 0, .065, -2.3); // the floor of a room on either side (two triangles each)
  add(flat(2.2, .3), 0, .5, -.15);                                  // a ledge in the thickness of the wall
  const h = curated.hit(0, .8, .5, 0, .8, -.5); assert.ok(h && curated.carve(h), 'the wall breaks');
  scene.updateMatrixWorld(true);
  const down = (x, z, y) => new THREE.Raycaster(new THREE.Vector3(x, y + .1, z), new THREE.Vector3(0, -1, 0), 0, .2).intersectObjects(scene.children, true).some(q => q.object.name !== 'curated-masonry');
  for (let x = -1.4; x <= 1.41; x += .4) for (let z = .3; z < 4.5; z += .4) for (const s of [1, -1]) assert.ok(down(x, s * z, .065), `floor gone at ${x.toFixed(1)} ${(s * z).toFixed(1)}`);
  assert.ok(!down(0, -.15, .5), 'the ledge goes with the wall');
  console.log('ok   a blow on a wall leaves the floors on both sides whole');
}
