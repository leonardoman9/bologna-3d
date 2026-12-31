// The material trial (lib/material-sample.js, tools/bake-materials.mjs) without a browser: node test/materiali.mjs
// The side file is what the tool makes (same bytes), it fits the models as GLTFLoader reads them, without it the car is
// built as before, with it doors, parts and far shapes are still there, and the colours stay within limits. (About a minute.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root).href, ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { GLTFLoader } = await import('../vendor/GLTFLoader.js');
const { MeshoptDecoder } = await import('../vendor/meshopt_decoder.module.js');
const { MeshoptSimplifier } = await import('../vendor/meshopt_simplifier.js');
const { readSample, bindSample, switchMaterials, NEUTRAL } = await import('../lib/material-sample.js');
const { bakeAll, writeSample, family, SAMPLES, FLOOR } = await import('../tools/bake-materials.mjs');
const { ModelCars, MODELS } = await import('../lib/model-cars.js');
const { GEO } = await import('../lib/props-geo.js');
const { dirtAmount } = await import('../lib/model-cars.js');
const { detailHands } = await import('../lib/hand-detail.js');
await MeshoptDecoder.ready; await MeshoptSimplifier.ready;

let bad = 0; const check = async (name, fn) => { try { const note = await fn(); console.log('ok  ', name, note ?? ''); } catch (e) { bad++; console.log('NO  ', name, e.message); } };
const file = readFileSync(new URL('models/materiali-prova.bin', root)), sample = readSample(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
// the game's own loader, on the file without its pictures (no browser to decode them)
async function load(name) {
  const glb = readFileSync(new URL(SAMPLES[name], root)), n = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + n)), rest = glb.subarray(20 + n);
  delete j.images; delete j.textures; j.extensionsUsed = j.extensionsUsed.filter(e => e !== 'EXT_texture_webp'); j.extensionsRequired = j.extensionsRequired?.filter(e => e !== 'EXT_texture_webp');
  for (const m of j.materials) { delete m.pbrMetallicRoughness?.baseColorTexture; delete m.pbrMetallicRoughness?.metallicRoughnessTexture; delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture; }
  let text = JSON.stringify(j); text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + Buffer.byteLength(text) + rest.length, 8); head.writeUInt32LE(Buffer.byteLength(text), 12); head.writeUInt32LE(0x4e4f534a, 16);
  const all = Buffer.concat([head, Buffer.from(text), rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}
const world = () => { const mc = Object.create(ModelCars.prototype); Object.assign(mc, { ctx: { reflect: m => m }, scene: new THREE.Scene(), batches: {}, far: {}, distant: {} }); return mc; };
const built = async (name, data) => { const g = await load(name); if (data) assert.ok(bindSample(g, name, data), 'not bound'); const mc = world(), f = mc.prepare(g.scene, MODELS[name]); await mc.crowd(name, f); return { mc, f }; };
const meshes = f => [...f.intact, ...f.wheels.flatMap(w => w.parts), ...(f.cab ? f.cab.wheel.parts : [])];

const baked = await bakeAll();
await check('the side file is exactly what the tool makes', () => { assert.ok(writeSample(baked).equals(file)); return (file.length / 1e6).toFixed(3) + ' MB'; });
await check('three models, every primitive found where GLTFLoader puts it, same vertices', async () => {
  const notes = [];
  for (const name in SAMPLES) { const g = await load(name); assert.ok(bindSample(g, name, sample), name); let n = 0, v = 0; g.scene.traverse(o => { if (o.userData.finish) { n++; v += o.geometry.attributes.position.count; assert.equal(o.userData.finish.factor.length, o.geometry.attributes.position.count * 3); } }); assert.equal(n, sample.models[name].parts.length); notes.push(`${name} ${n}/${v}`); }
  return notes.join(', ');
});
await check('no file, a broken one or one that does not fit: nothing is touched', async () => {
  const g = await load('retro-city-car'), none = () => g.scene.traverse(o => assert.ok(!o.userData.finish));
  assert.equal(bindSample(g, 'retro-city-car', null), false); assert.equal(readSample(new ArrayBuffer(8)), null); assert.equal(readSample(new ArrayBuffer(64)), null);
  for (const spoil of [p => p.count++, p => p.hash++, p => p.node = 999]) { const parts = sample.models['retro-city-car'].parts.map(p => ({ ...p })); spoil(parts[3]); assert.equal(bindSample(g, 'retro-city-car', { data: sample.data, models: { 'retro-city-car': { parts } } }), false); none(); }
  assert.equal(bindSample(g, 'retro-city-car', { models: sample.models, data: sample.data.subarray(0, 100) }), false); none();
});
for (const name of ['retro-city-car', 'sport-motorcycle']) await check(`${name}: same shapes with and without the colours, doors and far shapes included`, async () => {
  const a = await built(name, null), b = await built(name, sample), A = meshes(a.f), B = meshes(b.f);
  assert.equal(A.length, B.length);
  A.forEach((p, i) => { const q = B[i], qg = q.bare || q.g; assert.equal(p.key, q.key); assert.deepEqual(qg.attributes.position.array, p.g.attributes.position.array); assert.ok(!p.g.attributes.color0 && !p.g.attributes.aFin);
    if (p.key === 'body') { assert.ok(q.m.userData.finish && q.g.attributes.aFin.count === q.g.attributes.position.count && !p.m.userData.finish); }
    if (p.key === 'paint') { assert.ok(!p.m.vertexColors && !p.g.attributes.color); assert.ok(q.m.vertexColors && q.m.userData.finishPaint && q.g.attributes.color); }
    else if (p.g.attributes.color && p.key !== 'mirror') assert.deepEqual(qg.attributes.color0.array, p.g.attributes.color.array, 'the colours of before are kept, ' + p.key); });
  if (!a.f.two) {
    const cut = f => [...f.body, ...Object.values(f.movable).flatMap(m => m.parts)];
    const C = cut(a.f), D = cut(b.f); assert.equal(C.length, D.length);
    D.forEach((p, i) => { assert.equal(p.key, C[i].key); assert.ok(p.key === 'paint' ? p.g.index.count >= C[i].g.index.count : p.g.index.count === C[i].g.index.count, `${i} ${p.key} ${C[i].g.index.count} -> ${p.g.index.count}`); if (p.key === 'body' || p.key === 'paint') assert.equal(p.g.attributes.color.count, p.g.attributes.position.count); });
    assert.ok(b.f.movable.doorL.parts.length && b.f.movable.doorR.parts.length);
  }
  const faces = mc => Object.values(mc.far[name]).concat(mc.distant[name]).reduce((s, x) => s + x.b.mesh.getGeometryRangeAt(x.id).count / 3, 0), x = faces(a.mc), y = faces(b.mc);
  assert.ok(y < x * 1.05 + 20 && y > x * .95 - 20, `far shapes ${x} -> ${y}`);
  return `far triangles ${x} -> ${y}`;
});
await check('the switch puts the old colours back and the new ones again', async () => {
  const { f } = await built('retro-city-car', sample), scene = new THREE.Scene(), p = f.intact.find(q => q.key === 'body'), m = new THREE.Mesh(p.g, p.m); scene.add(m);
  const after = p.g.attributes.color, was = p.g.attributes.color0;
  switchMaterials(scene, false); assert.equal(p.g.attributes.color, was); switchMaterials(scene, false); assert.equal(p.g.attributes.color, was); switchMaterials(scene, true); assert.equal(p.g.attributes.color, after);
});
await check('colours within limits: never below the floor, never above 4/3, the outer paint not darkened on the whole', () => {
  const notes = [];
  for (const name in baked) for (const p of baked[name]) assert.ok(p.bytes.every(v => v >= FLOOR && v <= 255) && p.bytes.length === p.count * 3, name + ' ' + p.name);
  for (const name of ['retro-city-car', 'sport-motorcycle']) { const v = []; for (const p of baked[name]) if (family(p.name) === 'paint') for (let i = 0; i < p.bytes.length; i += 3) v.push(p.bytes[i] / NEUTRAL); v.sort((a, b) => a - b); const q = t => v[Math.floor(t * (v.length - 1))]; assert.ok(q(.5) > .5 && q(.9) > 1, `${name} paint median ${q(.5).toFixed(2)} p90 ${q(.9).toFixed(2)}`); notes.push(`${name} paint median ${q(.5).toFixed(2)} (inner faces too), p90 ${q(.9).toFixed(2)}`); }
  return notes.join('; ');
});
await check('the bench: boards of different tones, screws, the flat colours kept', () => {
  for (const [key, boxes] of [['bench0', 25], ['bench2', 14]]) {
    const g = GEO[key](), c = g.attributes.color, c0 = g.attributes.color0; assert.equal(g.attributes.position.count, boxes * 24); assert.equal(c0.count, c.count);
    assert.ok(c.array.every(v => v >= 0 && v <= 1)); const tops = new Set(); for (let i = 0; i < c.count; i++) if (g.attributes.normal.getY(i) > .5 && g.attributes.position.getY(i) < .5 && g.attributes.position.getY(i) > .43) tops.add(c.getX(i).toFixed(2)); assert.ok(tops.size >= 4, 'tones ' + tops.size);
  }
});
globalThis.ProgressEvent ||= class { constructor(type) { this.type = type; } };
await check('the hands: nails found on the fingers, only skin changes, the old colours kept', async () => {
  const dir = new URL('models/weapons/fps-arms/', root), j = JSON.parse(readFileSync(new URL('scene.gltf', dir)));
  j.buffers[0].uri = 'data:application/octet-stream;base64,' + readFileSync(new URL(j.buffers[0].uri, dir)).toString('base64');
  delete j.images; delete j.textures; delete j.samplers; for (const m of j.materials) { delete m.pbrMetallicRoughness?.baseColorTexture; delete m.normalTexture; delete m.pbrMetallicRoughness?.metallicRoughnessTexture; delete m.occlusionTexture; delete m.emissiveTexture; }
  const g = await new GLTFLoader().parseAsync(JSON.stringify(j), ''); let mesh; g.scene.traverse(o => { if (o.isSkinnedMesh && o.name === 'Object_9') mesh = o; });
  const n = mesh.geometry.attributes.position.count, skin = new THREE.Color('#b98666'), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) skin.toArray(col, i * 3);
  mesh.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.scene.updateMatrixWorld(true);
  const painted = detailHands(mesh), c0 = mesh.geometry.attributes.color0;
  assert.ok(painted > 60 && painted < 900, 'nail vertices ' + painted); assert.ok(Math.abs(c0.getX(0) - skin.r) < 1e-6); return `${painted} nail vertices of ${n}`;
});
await check('dirt: about half the vehicles nearly clean, a third lightly dusty, a few very dirty', () => {
  let clean = 0, light = 0, heavy = 0; for (let i = 0; i < 4000; i++) { const a = dirtAmount((i + .5) / 4000); if (a <= .1) clean++; else if (a <= .5) light++; else heavy++; }
  assert.ok(Math.abs(clean / 4000 - .5) < .03 && Math.abs(light / 4000 - .35) < .03 && Math.abs(heavy / 4000 - .15) < .03, `${clean} ${light} ${heavy}`); return `${clean / 40}% ${light / 40}% ${heavy / 40}%`;
});
process.exit(bad ? 1 : 0);
