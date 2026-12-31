// Material trial (step A of the realism plan): colours worked out beforehand for three models (tools/bake-materials.mjs) and
// kept in one side file, models/materiali-prova.bin. For each vertex three bytes multiply its linear colour (192 = as it is),
// and a primitive may give the model's own material a truer base colour (rubber, chrome, black plastic).
// No file, or a file that does not fit the model exactly: the model of before. Temporary, to be judged by eye.
// (no import of three: the offline tool reads this file too)

export const NEUTRAL = 192, RECIPE = 1, MAGIC = 0x314d4542;      // 'BEM1'
const URL_ = new URL('../models/materiali-prova.bin', import.meta.url);

// 1 = the new materials are shown, 0 = as before (the shaders of lib/finish-shader.js read it)
export const FINISH_ON = { value: 1 };

// name of the material -> what it is made of
export function family(name) {
  if (/^(Lens|Glass|Screen$|Lamp_(LED|Red|Amber)|LED|Bulb|Projector|Mirror$|Plate$|Reflector|Dials)/.test(name)) return null;      // lamps, panes, mirrors, plate: as they are
  if (/^Paint_/.test(name)) return 'paint';
  if (/^(Chrome|Alu$|Alloy$|Pedal|Titanium|Lamp_Chrome|Fork_Slide)/.test(name)) return 'chrome';
  if (/^(Tyre_White)/.test(name)) return 'white';
  if (/^(Tyre|Tread|Sidewall)/.test(name)) return 'tyre';
  if (/^(Steel|Disc|Cast|Exhaust|Bolt|Spring|Damper|Anod|Caliper|Fork_Gold|Chain)/.test(name)) return 'metal';
  if (/^(Alloy_|Frame_|Carbon|Piano|Mirror_Case)/.test(name)) return 'gloss';
  if (/^(Seat|Carpet|Headliner|Skin|Belt|Speaker|Screen)/.test(name)) return 'inside';
  return 'black';      // rubber, plastic, seals, arches, the underside
}
// the positions of a primitive as one number: the same file the colours were made from, in the same order of vertices
export function positionHash(attribute) {
  let h = 0x811c9dc5;
  for (let i = 0; i < attribute.count; i++) for (let k = 0; k < 3; k++) { h ^= Math.round(attribute.getComponent(i, k) * 1e5); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// header: magic, recipe, length of the index; then the index (JSON, padded to 4 bytes) and the colours
export function readSample(buffer) {
  try {
    const d = new DataView(buffer);
    if (d.getUint32(0, true) !== MAGIC || d.getUint32(4, true) !== RECIPE) return null;
    const n = d.getUint32(8, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 12, n)));
    return { models: index.models, data: new Uint8Array(buffer, 12 + n) };
  } catch { return null; }
}

let pending = null;
export const loadSample = () => pending ||= fetch(URL_).then(r => r.ok ? r.arrayBuffer() : null).then(b => b && readSample(b)).catch(() => null);

// Puts on every mesh of a freshly loaded glTF the colours made for it (mesh.userData.finish), all of them or none
export function bindSample(gltf, name, sample) {
  const model = sample?.models?.[name]; if (!model) return false;
  const want = new Map(model.parts.map(p => [p.node + '/' + p.prim, p])), of = gltf.parser.associations, found = [];
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    let node; for (let q = o; q && node === undefined; q = q.parent) node = of.get(q)?.nodes;
    const p = want.get(node + '/' + (of.get(o)?.primitives ?? 0)); if (p) found.push([o, p]);
  });
  if (found.length !== model.parts.length) return false;
  for (const [o, p] of found) { const a = o.geometry.attributes.position; if (a.count !== p.count || p.offset + p.count * 3 > sample.data.length || positionHash(a) !== p.hash) return false; }
  for (const [o, p] of found) o.userData.finish = { factor: sample.data.subarray(p.offset, p.offset + p.count * 3), base: p.base || null };
  return true;
}

// The vertex colours of one mesh. `own` is the material's colour, null for the car paint (which each car brings itself).
// Returns: color = finished; color0 = as before (for the before/after switch); flat = one tone for the far shapes, or they
// could no longer be welded where two vertices differ by a shade
export function sampleColours(finish, n, own) {
  const color = new Float32Array(n * 3), color0 = new Float32Array(n * 3), flat = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) {
    const k = i % 3, was = own ? own.getComponent ? own.getComponent(k) : [own.r, own.g, own.b][k] : 1, base = own && finish?.base ? finish.base[k] : was;
    const lit = base * (finish ? finish.factor[i] / NEUTRAL : 1);
    color0[i] = was; flat[i] = base; color[i] = own ? Math.min(Math.max(base, .92), lit) : lit;      // a white stays short of glaring; on paint and picture it is a plain factor
  }
  return { color, color0, flat };
}

export function paintSample(geometry, finish, own, Attribute) {
  const s = sampleColours(finish, geometry.attributes.position.count, own);
  geometry.setAttribute('color', new Attribute(s.color, 3)); geometry.setAttribute('color0', new Attribute(s.color0, 3));
  geometry.userData.flat = s.flat;
}

// Temporary switch for the photographs: bologna.materiali(false) shows the colours of before, (true) the new ones. It swaps
// `color` and `color0` on whatever carries both; the far shapes of the cars are not switched.
const before = new WeakSet(), others = [];
export const onSwitch = fn => others.push(fn);
export function switchMaterials(scene, on) {
  const seen = new Set();
  scene.traverse(o => {
    const g = o.geometry; if (!g?.attributes?.color0 || seen.has(g)) return; seen.add(g);
    if (before.has(g) === !on) return;
    const a = g.attributes.color; g.setAttribute('color', g.attributes.color0); g.setAttribute('color0', a);
    if (on) before.delete(g); else before.add(g);
  });
  FINISH_ON.value = on ? 1 : 0;
  for (const fn of others) fn(!!on);
  return seen.size;
}
