// The finish of the models (lib/material-sample.js, lib/finish-shader.js, tools/bake-materials.mjs) without a browser:
// node test/materiali.mjs. Each side file is up to date and fits its model as GLTFLoader reads it; without it the model is
// built as before; with it doors, parts and far shapes are still there, a vertex costs four bytes and the colours of
// before are untouched; model by model the materials get a role and the tyres are tyres. (A minute or two.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root).href, ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { GLTFLoader } = await import('../vendor/GLTFLoader.js');
const { MeshoptDecoder } = await import('../vendor/meshopt_decoder.module.js');
const { MeshoptSimplifier } = await import('../vendor/meshopt_simplifier.js');
const { readSample, bindSample, switchMaterials, roleOf, SAMPLED, FINISH_ON, NEUTRAL } = await import('../lib/material-sample.js');
const { sourceKey, bakeFile, readFile, SAMPLES, FLOOR } = await import('../tools/bake-materials.mjs');
const { kindOf, dustOn, KIND } = await import('../lib/finish-shader.js');
const { ModelCars, MODELS } = await import('../lib/model-cars.js');
const { GEO } = await import('../lib/props-geo.js');
const { dirtAmount } = await import('../lib/model-cars.js');
await MeshoptDecoder.ready; await MeshoptSimplifier.ready;

let bad = 0; const check = async (name, fn) => { try { const note = await fn(); console.log('ok  ', name, note ?? ''); } catch (e) { bad++; console.log('NO  ', name, e.message); } };
const files = {}, samples = {};
for (const name of SAMPLED) { const f = files[name] = readFileSync(new URL(`models/materiali/${name}.bin`, root)); samples[name] = readFile(f); assert.ok(samples[name], name); }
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
// material by material: triangles, and whether it turns with a wheel (with its reach from the axle)
function roles(g) {
  const out = []; g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => { if (!o.isMesh) return; let wheel = null; for (let q = o; q; q = q.parent) if (/^Wheel_/.test(q.name)) wheel = q;
    const name = o.material.name.replace(/^(Eb|Mo)_/, ''); let reach = 0;
    if (wheel) { const hub = wheel.getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3(), p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); reach = Math.max(reach, Math.hypot(v.y - hub.y, v.z - hub.z) / Math.max(.05, hub.y)); } }
    out.push({ name, wheel: wheel?.name, reach, many: o.geometry.index.count / 3 }); });
  return out;
}
const world = () => { const mc = Object.create(ModelCars.prototype); Object.assign(mc, { ctx: { reflect: m => m }, scene: new THREE.Scene(), batches: {}, far: {}, distant: {} }); return mc; };
const built = async (name, data) => { const g = await load(name); if (data) assert.ok(bindSample(g, name, data), 'not bound'); g.roles = roles(g); const mc = world(), f = mc.prepare(g.scene, MODELS[name]); await mc.crowd(name, f); return { mc, f, roles: g.roles }; };
const meshes = f => [...f.intact, ...f.wheels.flatMap(w => w.parts), ...(f.cab ? f.cab.wheel.parts : [])];

const bytesOf = (name, part) => samples[name].data.subarray(part.offset, part.offset + part.count * 3);
await check('every side file is up to date, and the tool makes the same bytes', async () => {
  for (const name of SAMPLED) assert.equal(samples[name].key, sourceKey(name), name + ': run node tools/bake-materials.mjs');
  assert.deepEqual(readFile(await bakeFile('compact-sedan')), samples['compact-sedan']);
  return (Object.values(files).reduce((a, f) => a + f.length, 0) / 1e6).toFixed(3) + ' MB in ' + SAMPLED.length + ' files';
});
await check('every primitive found where GLTFLoader puts it, same vertices', async () => {
  const notes = [];
  for (const name of SAMPLED) { const g = await load(name); assert.ok(bindSample(g, name, samples[name]), name); let n = 0, v = 0; g.scene.traverse(o => { if (o.userData.finish) { n++; v += o.geometry.attributes.position.count; assert.equal(o.userData.finish.factor.length, o.geometry.attributes.position.count * 3); } }); assert.equal(n, samples[name].models[name].parts.length); notes.push(`${name} ${n}/${v}`); }
  return notes.join(', ');
});
await check('no file, a broken one or one that does not fit: nothing is touched', async () => {
  const sample = samples['retro-city-car'], g = await load('retro-city-car'), none = () => g.scene.traverse(o => assert.ok(!o.userData.finish));
  assert.equal(bindSample(g, 'retro-city-car', null), false); assert.equal(readSample(new ArrayBuffer(8)), null); assert.equal(readSample(new ArrayBuffer(64)), null);
  for (const spoil of [p => p.count++, p => p.hash++, p => p.seq = 999]) { const parts = sample.models['retro-city-car'].parts.map(p => ({ ...p })); spoil(parts[3]); assert.equal(bindSample(g, 'retro-city-car', { data: sample.data, models: { 'retro-city-car': { parts } } }), false); none(); }
  assert.equal(bindSample(g, 'retro-city-car', { models: sample.models, data: sample.data.subarray(0, 100) }), false); none();
});
const info = {};
for (const name of SAMPLED) if (name !== 'magnum') await check(`${name}: shapes, doors and far shapes as without the finish, four bytes a vertex`, async () => {
  const a = await built(name, null), b = await built(name, samples[name]), A = meshes(a.f), B = meshes(b.f);
  assert.equal(A.length, B.length); let strips = 0;
  A.forEach((p, i) => { const q = B[i], P = p.g.attributes.position.array; assert.equal(p.key, q.key); assert.ok(!p.g.attributes.aFin);
    const extra = q.g.attributes.position.count - p.g.attributes.position.count; if (p.key === 'paint' || MODELS[name].fixed && p.key === 'body') strips += extra / 6; else assert.equal(extra, 0);
    if (p.key !== 'paint' && !extra) assert.deepEqual(q.g.attributes.position.array, P);      // (the strips sit in the paint's list)
    assert.ok(!q.g.attributes.color0 && !p.g.attributes.color0);
    if (p.key === 'body' || p.key === 'paint') { const fin = q.g.attributes.aFin; assert.ok(q.m.userData.finish && !p.m.userData.finish); assert.ok(fin.array instanceof Uint8Array && fin.itemSize === 4 && fin.count === q.g.attributes.position.count); }
    assert.equal(!!q.g.attributes.color, !!p.g.attributes.color);
    if (p.key === 'body') { const c = q.g.attributes.color.array, fin = q.g.attributes.aFin, was = []; for (let v = 0; v < fin.count; v++) if (fin.getW(v) !== KIND.seam) was.push(c[v * 3], c[v * 3 + 1], c[v * 3 + 2]); assert.deepEqual(was, Array.from(p.g.attributes.color.array), 'the colours of before are untouched'); } });
  if (!a.f.two) {
    const cut = f => [...f.body, ...Object.values(f.movable).flatMap(m => m.parts)];
    const C = cut(a.f), D = cut(b.f); assert.equal(C.length, D.length);
    D.forEach((p, i) => { assert.equal(p.key, C[i].key); assert.ok(p.key === 'paint' || MODELS[name].fixed && p.key === 'body' ? p.g.index.count >= C[i].g.index.count : p.g.index.count === C[i].g.index.count, `${i} ${p.key} ${C[i].g.index.count} -> ${p.g.index.count}`); if (p.key === 'body' || p.key === 'paint') assert.equal(p.g.attributes.aFin.count, p.g.attributes.position.count); });
    assert.equal(!!b.f.movable.doorL.parts.length, !!a.f.movable.doorL.parts.length);
  }
  const faces = mc => Object.values(mc.far[name]).concat(mc.distant[name]).reduce((s, x) => s + x.b.mesh.getGeometryRangeAt(x.id).count / 3, 0), x = faces(a.mc), y = faces(b.mc);
  assert.ok(y < x * 1.05 + 20 && y > x * .95 - 20, `far shapes ${x} -> ${y}`);
  const verts = B.reduce((s, p) => s + p.g.attributes.position.count, 0); info[name] = { roles: b.roles, strips, verts };
  return `${verts} vertices, ${(verts * 4 / 1e6).toFixed(2)} MB of finish, ${strips} seam pieces, far triangles ${x} -> ${y}`;
});
await check('model by model: unnamed parts finished like paint, tyres that are tyres on every wheel, no painted tyre', () => {
  const notes = [];
  for (const [name, { roles: list }] of Object.entries(info)) {
    const two = !!MODELS[name].two, total = list.reduce((a, m) => a + m.many, 0), lost = {};
    for (const m of list) if (roleOf(m.name, !!m.wheel) === 'unknown') lost[m.name] = (lost[m.name] || 0) + m.many;
    for (const k of Object.keys(lost)) assert.equal(kindOf(k, false, two), KIND.paint, `${name}: ${k}`);      // no name the recipe knows: finished like paint, no grain
    const wheels = new Set(list.filter(m => m.wheel && m.reach > .5).map(m => m.wheel)); assert.ok(wheels.size >= (two ? 2 : 4), `${name}: ${wheels.size} wheels`);
    for (const w of wheels) { const tyre = list.filter(m => m.wheel === w && ['tyre', 'tread', 'rubber'].includes(roleOf(m.name, true))); assert.ok(list.every(m => m.wheel !== w || m.reach < .5) || tyre.some(m => m.reach > .85), `${name} ${w}: no tyre round the rim ` + list.filter(m => m.wheel === w).map(m => m.name + ':' + m.reach.toFixed(2)).join(' ')); }
    for (const m of list) if (m.wheel && m.reach > .9) assert.ok(![KIND.paint].includes(kindOf(m.name, true, two)), `${name}: tyre painted, ${m.name}`);
    const odd = Object.values(lost).reduce((a, b) => a + b, 0); if (odd > total * .02) notes.push(`${name} ${(odd / total * 100).toFixed(0)}% unnamed`);
  }
  return notes.join(', ');
});
await check('the switch: one uniform for the vehicles, nothing swapped on them', async () => {
  const { f } = await built('retro-city-car', samples['retro-city-car']), scene = new THREE.Scene(), p = f.intact.find(q => q.key === 'body'); scene.add(new THREE.Mesh(p.g, p.m));
  const before = p.g.attributes.color; switchMaterials(scene, false); assert.equal(FINISH_ON.value, 0); assert.equal(p.g.attributes.color, before); switchMaterials(scene, true); assert.equal(FINISH_ON.value, 1);
});
await check('colours within limits: never below the floor, the outer paint not darkened on the whole', async () => {
  const notes = [];
  for (const name of SAMPLED) {
    const g = await load(name); bindSample(g, name, samples[name]); const v = [];
    g.scene.traverse(o => { if (!o.userData.finish) return; const b = o.userData.finish.factor; assert.ok(b.every(x => x >= FLOOR - 3), name); if (/^Paint_(?!.*_In$)/.test(o.material.name)) for (let i = 0; i < b.length; i += 3) v.push(b[i] / NEUTRAL); });
    if (name === 'magnum' || !v.length) continue;
    v.sort((a, b) => a - b); notes.push(name); const q = t => v[Math.floor(t * (v.length - 1))]; assert.ok(q(.5) > (MODELS[name].two ? .35 : .5) && q(.9) >= .99, `${name} paint median ${q(.5).toFixed(2)} p90 ${q(.9).toFixed(2)}`); notes.push(`${q(.5).toFixed(2)}/${q(.9).toFixed(2)}`);
  }
  return 'paint median/p90 ' + notes.join(' ');
});
await check('the bench: boards of different tones, screws, the flat colours kept', () => {
  for (const [key, boxes] of [['bench0', 25], ['bench2', 14]]) {
    const g = GEO[key](), c = g.attributes.color, c0 = g.attributes.color0; assert.equal(g.attributes.position.count, boxes * 24); assert.equal(c0.count, c.count);
    assert.ok(c.array.every(v => v >= 0 && v <= 1)); const tops = new Set(); for (let i = 0; i < c.count; i++) if (g.attributes.normal.getY(i) > .5 && g.attributes.position.getY(i) < .5 && g.attributes.position.getY(i) > .43) tops.add(c.getX(i).toFixed(2)); assert.ok(tops.size >= 4, 'tones ' + tops.size);
  }
});
await check('dirt: about half the vehicles nearly clean, a third lightly dusty, a few very dirty', () => {
  let clean = 0, light = 0, heavy = 0; for (let i = 0; i < 4000; i++) { const a = dirtAmount((i + .5) / 4000); if (a <= .1) clean++; else if (a <= .5) light++; else heavy++; }
  assert.ok(Math.abs(clean / 4000 - .5) < .03 && Math.abs(light / 4000 - .35) < .03 && Math.abs(heavy / 4000 - .15) < .03, `${clean} ${light} ${heavy}`); return `${clean / 40}% ${light / 40}% ${heavy / 40}%`;
});
await check('less dust on the medium and dark paints, the same on the light ones', () => {
  const at = hex => dustOn(new THREE.Color(hex));
  for (const c of ['#2f5d46', '#14161a', '#1f3f7a', '#a81e1e', '#4a4f55']) assert.equal(at(c), .75, c);
  for (const c of ['#e8e8e4', '#8f9498', '#d9a520', '#cbbd9a']) assert.equal(at(c), 1, c);
});
process.exit(bad ? 1 : 0);
