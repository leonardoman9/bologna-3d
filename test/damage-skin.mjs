// The skin of the damage (lib/damage-skin.js): soot on what is drawn round a blast. Never in a hole or past a wall,
// gone when the damage is mended or far away, within its caps and fixed buffers, on hand-made places and rooms below
// the street without registering anything, with no discard.
//   node test/damage-skin.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
const THREE = await import('three');
const { createDamageSkin, SLOTS, TRIS, sootAt } = await import('../lib/damage-skin.js');
const { createCurated } = await import('../lib/breach-curated.js');

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
const ctx = { scene, camera, quality: 2, geo: { height: () => 0 }, movers: { near: (x, z, r, out) => (out.length = 0, out) } };
const curated = ctx.curated = createCurated(ctx), skin = createDamageSkin(ctx);
const brick = new THREE.MeshLambertMaterial({ color: 0xb07050 });
function wall(x, y, z, w, h, d, material = brick) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 4, 3, 1), material); m.position.set(x, y, z); scene.add(m); m.updateMatrixWorld(true); curated.add(m); return m; }
const front = wall(0, 3, -2, 12, 6, .4), behind = wall(0, 3, -3, 12, 6, .4);      // a wall two metres off, another behind it
const settle = () => { let n = 0; do { skin.update(1 / 60); n++; } while (skin.pending && n < 3000); assert.ok(!skin.pending, 'the work ends'); return n; };
function triangles(r) {
  const P = skin.mesh.geometry.attributes.position, out = [];
  for (const q of r ? [r] : skin.records) for (let i = 0; i < q.tris; i++) { const k = q.slot * TRIS * 3 + i * 3, t = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(P, k + j)); if (t[0].distanceTo(t[1]) > 1e-6) out.push(t); }
  return out;
}
const ray = new THREE.Ray(), hitPoint = new THREE.Vector3();
const covered = (x, y, z = 0) => { ray.origin.set(x, y, z); ray.direction.set(0, 0, -1); return triangles().some(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hitPoint)); };

const mark = skin.add({ x: 0, y: 1.5, z: 0, r: 3 }); settle();
assert.ok(mark.tris > 0 && covered(0, 1.5), 'soot on the wall facing the blast: ' + mark.tris);
assert.ok(triangles().every(t => t.every(v => v.z > -2)), 'nothing past the first wall');
assert.ok(triangles().every(t => t.every(v => Math.abs(v.z - (-1.8 + .009)) < .001)), '9 mm proud of the face');
console.log('ok   soot on the face towards the blast, not past it;', mark.tris, 'triangles');

// a hole: no skin over it; a second one next to it: still none
for (const [n, x] of [[1, 0], [2, 1.3]]) {
  const h = curated.hit(x, 1.5, 0, x, 1.5, -3); assert.ok(h && curated.carve(h, 1), 'carved'); settle();
  for (const [dx, dy] of [[0, 0], [.4, 0], [-.4, 0], [0, .4], [0, -.4]]) {
    ray.origin.set(x + dx, 1.5 + dy, 0); ray.direction.set(0, 0, -1);
    const over = triangles().filter(([a, b, c]) => ray.intersectTriangle(a, b, c, false, hitPoint) && hitPoint.z > -1.9);      // (the masonry at the back of the hole may be sooted)
    assert.equal(over.length, 0, `skin over hole ${n} at ${dx},${dy}: z ${over.length && hitPoint.z}`);
  }
  assert.ok(covered(x, 3.2), 'and the wall above is still sooted');
}
assert.ok(skin.uniforms.uHole.value[mark.slot].w >= 1, 'the hole is known, for the plaster round it');
console.log('ok   no skin over a hole, nor over a second one');

curated.mend(); settle();
assert.equal(skin.records.length, 0); assert.equal(skin.triangles, 0); assert.equal(skin.mesh.visible, false);
assert.ok(skin.mesh.geometry.attributes.position.array.every(v => v === 0), 'nothing left in the buffer');
console.log('ok   mending takes the marks with it');

// far behind one's back: ctx.menders
skin.add({ x: 0, y: 1.5, z: 0 }); settle(); assert.ok(skin.triangles);
for (const m of ctx.menders) m((x, z) => Math.hypot(x, z) > 100); assert.ok(skin.triangles, 'near: it stays');
for (const m of ctx.menders) m(() => true); assert.equal(skin.triangles, 0);
console.log('ok   taken off far away');

// the wall taken away (a tower that falls, a cell put away): nothing hangs in the air
skin.add({ x: 0, y: 1.5, z: 0 }); settle();
scene.remove(front); skin.update(.6); assert.ok(triangles().every(t => t.every(v => v.z < -2)), 'blanked at once');
settle(); assert.ok(covered(0, 1.5) && triangles().every(t => t.every(v => v.z < -2.7)), 'made over on what is behind');
scene.add(front); skin.add({ x: 0, y: 1.5, z: 0 }); settle();
skin.unscar((x, y, z) => Math.hypot(x, z) < 1); assert.equal(skin.triangles, 0, 'unscar');
console.log('ok   nothing left on what is gone');

// caps: a hundred blasts, the same buffers
const attributes = () => Object.values(skin.mesh.geometry.attributes);
const before = attributes();
for (let i = 0; i < 100; i++) { skin.add({ x: -5 + (i % 11), y: .5 + (i % 7) * .8, z: -(i % 3) * .4, r: 1.5 }); for (let k = 0; k < 3; k++) skin.update(1 / 60); }
settle();
assert.ok(skin.records.length <= SLOTS[2], 'records ' + skin.records.length);
assert.ok(skin.records.every(r => r.tris <= TRIS)); assert.ok(skin.triangles <= SLOTS[2] * TRIS);
assert.ok(attributes().every((a, i) => a === before[i]), 'fixed buffers');
assert.ok(skin.mesh.geometry.drawRange.count <= SLOTS[2] * TRIS * 3);
for (const q of [0, 1]) { ctx.quality = q; for (let i = 0; i < 30; i++) skin.add({ x: -20 + i * 3, y: 1, z: 0, r: 2 }); assert.equal(skin.records.length, SLOTS[q]); }
ctx.quality = 2; skin.clear();
console.log('ok   within', SLOTS.join('/'), 'blasts of', TRIS, 'triangles, same buffers');

// below the street, in a room nobody registered; vehicles and people are left alone
{
  const room = new THREE.Group(); scene.add(room);
  const deep = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 8), new THREE.MeshLambertMaterial({ side: THREE.BackSide })); deep.position.set(100, -6, 0); room.add(deep);
  const car = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, .1), brick); car.position.set(100, -6, -1); scene.add(car); curated.note('transit', [car]);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshLambertMaterial({ transparent: true, opacity: .2 })); glass.position.set(100, -6, -2); scene.add(glass);
  const r = skin.add({ x: 100, y: -6, z: 0 }); settle();
  assert.ok(r.tris > 0, 'the walls of the room');
  assert.ok(triangles().every(t => t.every(v => v.y < -4.4)), 'its walls and ceiling, not its floor');
  assert.ok(r.sources.every(s => s.mesh === deep), 'neither the vehicle nor the glass');
  skin.clear();
  console.log('ok   rooms below the street, without registering anything');
}

// the soot itself: black at the middle, gone at the edge, longer upwards
assert.ok(sootAt(0, 0, 0, 3, 0, 0) > .8); assert.equal(sootAt(4.5, 0, 0, 3, 1, 1), 0); assert.ok(sootAt(0, 2.5, 0, 3, 0, 0) > sootAt(0, -2.5, 0, 3, 0, 0));
const source = readFileSync(new URL('lib/damage-skin.js', root), 'utf8');
assert.ok(!/\bdiscard\b\s*;/.test(source), 'no discard');
console.log('ok   soot longer upwards; no discard');

// the broken rim: plaster of the colour of the house, and the same soot as round it after a blast
{
  const R = await import('../lib/breach-rim.js');
  const surf = { id: 'w', ox: -4, oz: 0, tx: 1, tz: 0, L: 8, nx: 0, nz: 1, y0: 0, y1: 4, thickness: .42 }, vol = { lo: -.42, hi: 0, front: 0, back: -.42, thickness: .42 };
  const ring = [...Array(20).keys()].map(i => [4 + Math.cos(i / 20 * 6.283), 2 + Math.sin(i / 20 * 6.283) * .8]);
  const openings = [{ id: 'o', polygon: ring, frontPolygon: ring, backPolygon: ring, through: true }];
  const reddish = g => { let n = 0; const C = g.colors; for (let i = 0; i < C.length; i += 3) if (C[i] > .25 && C[i + 1] < C[i] * .2) n++; return n; };
  const red = [.5, .05, .04], plain = R.buildRim(surf, openings, false, vol), painted = R.buildRim(surf, openings, false, vol, { wall: red });
  assert.equal(plain.triangles, painted.triangles); assert.ok(reddish(painted) > reddish(plain) + 30, `the plaster takes the colour of the house ${reddish(plain)} -> ${reddish(painted)}`);
  const lum = g => g.colors.reduce((s, c) => s + c, 0) / g.colors.length;
  const nc = 20, nr = 10, grid = { nc, nr, du: .4, dy: .4, lo: 0, Y0: 0, dmg: new Float32Array(nc * nr), gone: new Uint8Array(nc * nr), glass: new Uint8Array(nc * nr) };
  const blasted = R.buildRim(surf, openings, false, vol, { wall: red, damage: { grid, events: [{ blast: true, x: 0, y: 2, z: .1, dir: { x: 0, y: 0, z: -1 } }] } });
  assert.ok(blasted.stats.scorchTris > 100 && lum(blasted) < lum(painted) * .8, `sooted ${lum(painted).toFixed(3)} -> ${lum(blasted).toFixed(3)}`);
  assert.ok(lum(blasted) > .02, 'darker, not black');
  console.log('ok   the rim has the colour of the house and the soot of the blast: luminance', lum(painted).toFixed(3), '->', lum(blasted).toFixed(3));
}

// the plaster round a hole: the glass it keeps off is the one of lib/breach-wall.js (the shader's copy, run as script)
{
  const wall = readFileSync(new URL('lib/breach-wall.js', root), 'utf8');
  const glassAt = new Function(wall.slice(wall.indexOf('function glassAt('), wall.indexOf('// ---- materials')) + 'return glassAt;')();
  const glsl = source.slice(source.indexOf('bool skinGlass('), source.indexOf('}`;', source.indexOf('bool skinGlass(')) + 1);
  const js = glsl.replace('bool skinGlass(float s, float y, float H, float kind, float seed, float w)', 'function skinGlass(s, y, H, kind, seed, w)')
    .replace(/\b(float|int)\(/g, (_, t) => t === 'int' ? 'Math.trunc(' : '(').replace(/\b(float|int) /g, 'let ').replace(/\b(floor|min|max|abs)\(/g, 'Math.$1(');
  const skinGlass = new Function(js + 'return skinGlass;')();
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let glass = 0, differ = 0;
  for (let i = 0; i < 200000; i++) {
    const kind = [1, 2, 3, 9, 12, 1.55, 2.62, 12][i % 8], a = [R() * 8, R() * 16, 5 + R() * 14, kind, R(), 3 + R() * 2.5], b = glassAt(...a);
    if (b) glass++; if (!!skinGlass(...a) !== !!b) differ++;
  }
  assert.ok(glass > 5000, 'samples on glass: ' + glass);
  assert.ok(differ < 200000 * .001, `the two disagree on ${differ} samples`);      // (the script divides where the shader's integers truncate)
  console.log('ok   plaster round a hole keeps off painted glass:', glass, 'samples on glass,', differ, 'differ');
}

// a hole opened by the registry is found and handed to the shader
{
  const listeners = [], restore = [], S = { a: [-4, -2], b: [4, -2] };
  ctx.breach = { store: { onChange: f => (listeners.push(f), () => {}), onRestore: f => (restore.push(f), () => {}), get: id => id === 'w1' ? S : null,
    openings: () => [{ polygon: [[3, .5], [5, .5], [5, 2.5], [3, 2.5]] }] } };
  skin.clear();
  const r = skin.add({ x: 0, y: 1.5, z: -1, r: 3 }); settle();
  for (const f of listeners) f({ type: 'commit', ids: ['w1'] }); settle();
  const H = skin.uniforms.uHole.value[r.slot];
  assert.deepEqual([H.x, H.y, H.z, H.w].map(v => +v.toFixed(2)), [0, 1.5, -2, 1]);
  for (const f of restore) f(['w1']); assert.equal(skin.records.length, 0, 'a house put back is clean');
  console.log('ok   holes of the registry: the plaster comes off round them, and a restored house is clean');
}
