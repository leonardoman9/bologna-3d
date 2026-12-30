// Makes the downloaded vehicle models light enough for the game: collision shells and effects out, textures turned into
// flat colours (the number plate keeps its own), fewer triangles, quantised and compressed (EXT_meshopt_compression).
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp   (in a scratch folder)
//   NODE_PATH=<scratch>/node_modules node tools/build-vehicles.mjs <ratio[,tolerance]> <out folder> <in.glb> ...
// tolerance scales how far a surface may move (default 1; two wheels, all thin tubes and spokes: 0.4,0.2)
// Lettering and pictograms (Labels, Decals) go: their pictures would become a plain patch. POSE shuts what a model has raised.
// ratio 1 = only compress. Below 1 the small parts nobody sees (dampers, bolts, engine) are dropped as well.
import { createRequire } from 'node:module';
import path from 'node:path';
const need = createRequire(path.resolve(process.env.NODE_PATH || 'node_modules', 'x.js'));
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const F = need('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = need('meshoptimizer');
const sharp = need('sharp');

const linear = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
const [ratio, out, ...files] = process.argv.slice(2);
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const HIDDEN = /^(Damper|Spring|Bolt|Cast|Chassis|Speaker|Belt|Belt_Red|Engine_.*|Hose|Reservoir|Fluid_Cap|Radiator|Pad)$/;
// fewer triangles, keeping the look of the surfaces (normals weigh in) and dropping crumbs; tolerances in metres
function simplify(doc, ratio, loose) {
  const seen = new Set();
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const name = p.getMaterial()?.getName() || ''; if (HIDDEN.test(name)) { p.dispose(); continue; }
    if (seen.has(p)) continue; seen.add(p);
    const paint = /^(Paint|Plate)/.test(name), shown = paint || /Glass|Frit|Lens|LED|Lamp|Bulb|Mirror|Tyre|Alloy/.test(name);
    const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), I = new Uint32Array(p.getIndices().getArray()), pos = new Float32Array(P.getCount() * 3), nor = new Float32Array(P.getCount() * 3), e = [];
    for (let i = 0; i < P.getCount(); i++) { pos.set(P.getElement(i, e), i * 3); nor.set(N.getElement(i, e), i * 3); }
    const target = Math.floor(I.length * ratio * (paint ? 1.4 : 1) / 3) * 3;
    const [kept] = I.length > 90 ? MeshoptSimplifier.simplifyWithAttributes(I, pos, 3, nor, 3, [.4, .4, .4], null, target, loose * (paint ? .006 : shown ? .012 : .025), ['ErrorAbsolute', 'Prune']) : [I];
    if (!kept.length) { p.dispose(); continue; }
    const [remap, count] = MeshoptSimplifier.compactMesh(kept);      // `kept` now numbers the used vertices only
    for (const semantic of p.listSemantics()) {
      const a = p.getAttribute(semantic), size = a.getElementSize(), data = new (a.getArray().constructor)(count * size);
      for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < size; k++) data[remap[i] * size + k] = a.getArray()[i * size + k];
      p.setAttribute(semantic, doc.createAccessor().setType(a.getType()).setNormalized(a.getNormalized()).setArray(data));
    }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(count > 65535 ? new Uint32Array(kept) : new Uint16Array(kept)));
  }
}

// on the road the camper's roof is down and the crane lies over the bed: [part, tilt about x in degrees], a list of what goes
const POSE = { 'retro-camper': { tilt: { Pop_Top: 0 }, out: /^Canvas/ }, 'crane-truck': { tilt: { Boom_1: 2, Boom_2: -9, Hook: 7 } } };
for (const file of files) {
  const doc = await io.read(file), root = doc.getRoot(), pose = POSE[path.basename(file, '.glb')];
  for (const n of root.listNodes()) if (pose?.tilt[n.getName()] !== undefined) { const a = pose.tilt[n.getName()] * Math.PI / 360; n.setRotation([Math.sin(a), 0, 0, Math.cos(a)]); }
  for (const a of root.listAnimations()) a.dispose();
  for (const n of root.listNodes()) if (/^(Collision|UCX|COL_|Puff_|Beam)|_LOD\d/i.test(n.getName())) { n.listChildren().forEach(c => c.dispose()); n.dispose(); }
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) if (/^(Collision|Halo|Beam_Light|Smoke|Labels|Decals)/.test(p.getMaterial()?.getName() || '') || pose?.out?.test(p.getMaterial()?.getName() || '')) p.dispose();
  for (const m of root.listMaterials()) {
    const tex = m.getBaseColorTexture(), plate = m.getName() === 'Plate';
    if (tex && !plate) {      // one flat colour: the mean of what is opaque in the picture, times the material's own
      const { data } = await sharp(Buffer.from(tex.getImage())).resize(32, 32, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), sum = [0, 0, 0]; let w = 0;
      for (let i = 0; i < data.length; i += 4) { const a = data[i + 3] / 255; w += a; for (let k = 0; k < 3; k++) sum[k] += linear(data[i + k] / 255) * a; }
      const f = m.getBaseColorFactor(); m.setBaseColorFactor([...sum.map((s, k) => s / (w || 1) * f[k]), f[3]]); m.setBaseColorTexture(null);
    }
    m.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setEmissiveTexture(null);
    for (const e of m.listExtensions()) m.setExtension(e.extensionName, null);
  }
  for (const e of root.listExtensionsUsed()) if (/clearcoat|transmission|ior|specular|volume/.test(e.extensionName)) e.dispose();
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) for (const s of p.listSemantics()) if (s !== 'POSITION' && s !== 'NORMAL' && !(s === 'TEXCOORD_0' && p.getMaterial()?.getBaseColorTexture())) p.setAttribute(s, null);
  // quantising moves and scales whatever node holds a mesh: give each mesh a node of its own, so that hinges stay where they are
  for (const n of root.listNodes()) if (n.getMesh()) { const c = doc.createNode('m').setMesh(n.getMesh()); n.setMesh(null); n.addChild(c); }
  await doc.transform(F.weld());
  const [keep, loose = 1] = ratio.split(',').map(Number);
  if (keep < 1) simplify(doc, keep, loose);
  const steps = [];
  steps.push(F.prune({ keepLeaves: true, keepAttributes: false }), F.dedup({ propertyTypes: ['Accessor', 'Mesh'] }));
  if (root.listTextures().length) steps.push(F.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [256, 256] }));
  steps.push(F.meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 8 }));
  await doc.transform(...steps);
  let tris = 0; for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) tris += p.getIndices().getCount() / 3;
  const to = path.join(out, path.basename(file)); await io.write(to, doc);
  console.log(path.basename(file), Math.round(tris / 1000) + 'k', Math.round((await import('node:fs')).statSync(to).size / 1024) + 'KB');
}
