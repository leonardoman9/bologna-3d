// Better colours for the models (step A of the realism plan), worked out beforehand (tools/bake-materials.mjs) and kept in
// one small side file for each model, models/materiali/<name>.bin (gzip), asked for together with the model. For each vertex three
// bytes (kept in steps of 6, as green and the two differences from it: a sixth of the size) multiply its linear colour (192 = as it is), and a primitive may give the model's own material a truer base colour
// (rubber, chrome, black plastic). No file, or a file that does not fit the model exactly: the model of before.
// (no import of three: the offline tool reads this file too; which models have a file is in lib/material-list.js)

import { SAMPLED } from './material-list.js';
export { SAMPLED };
export const NEUTRAL = 192, STEP = 6, RECIPE = 2, MAGIC = 0x314d4542;      // 'BEM1'

// 1 = the new materials are shown, 0 = as before (the shaders of lib/finish-shader.js read it)
export const FINISH_ON = { value: 1 };

// What a mesh is made of, from the name of its material, for every collection: one rule. Some name the part (Tyre, Seat,
// Chrome); others only the colour (Trim_25_25_25), and there the colour and whether it turns with a wheel tell. `null` = left
// as it is (lamps, panes, mirrors, plates); 'unknown' = no rule knows the name (test/materiali.mjs fails on a large one).
export function roleOf(name, wheel = false) {
  if (/^(Lens|Glass|Screen$|Lamp_(LED|Red|Amber)|LED|Bulb|Projector|Mirror$|Plate$|Reflector|Dials|Glow|Plume|Taxi_Glow|Light$|Em_|Reflect|Band_Reflect|Conspicuity)/.test(name)) return null;
  if (/^Paint_/.test(name)) return 'paint';
  const rgb = /^Trim_(\d+)_(\d+)_(\d+)/.exec(name)?.slice(1).map(Number);
  if (rgb) {
    const hi = Math.max(...rgb), lo = Math.min(...rgb);
    if (wheel) return hi < 70 ? 'rubber' : 'rim';
    return hi - lo > 70 ? null : hi >= 150 ? 'chrome' : 'plastic';      // a strong colour is a lamp or a badge
  }
  // painted bodywork that is not the colour of the vehicle: boxes, coach sides, bands, bins, shutters
  if (/^(Box|Coach|Enamel|Unit|Sheet|Coat|Fade|Stripe|Band|Bin|Crane_Orange|Bed_(Grey|Steel)|Cabinet|Shutter|Plastic_White|Bag_(Yellow|Red)|Chevron|Hazard)(_|$)/.test(name)) return 'paint';
  if (/^(Tyre_White|Rim_(White|Red))/.test(name)) return 'white';
  if (/^(Rim|Alu_Rim|Hubcap)/.test(name)) return 'rim';
  if (/^(Polished|Spoke|Nipple|Nickel|Tank_Alu|Hydraulic|Brass|Cage)/.test(name)) return 'chrome';
  if (/^(Nut|Step$|Chequer|Hub$|Drum|Axle|Pipe_Grey)/.test(name)) return 'metal';
  if (/^(Lining|Ply|Birch|Planks|Floor|Carton|Worktop|Log_End|Bark|Crate|Curtain|Canvas|Webbing|Strap|Cloth)/.test(name)) return 'inside';
  if (/^Tread/.test(name)) return 'tread';
  if (/^(Tyre|Sidewall)/.test(name)) return 'tyre';
  if (wheel && /^Rubber/.test(name)) return 'rubber';
  if (/^(Chrome|Alu$|Alloy$|Alloy_Polished|Pedal|Titanium|Lamp_Chrome|Fork_Slide|Bronze|Satin)/.test(name)) return 'chrome';
  if (/^(Steel|Disc|Cast|Exhaust|Bolt|Spring|Damper|Anod|Caliper|Fork_Gold|Chain)/.test(name)) return 'metal';
  if (/^(Alloy_|Frame_|Carbon|Piano|Mirror_Case)/.test(name)) return 'gloss';
  if (/^(Seat|Carpet|Headliner|Skin|Belt|Speaker|Screen|Boot_Carpet|Wood|Leather)/.test(name)) return 'inside';
  if (/^(Gap|Seal|Arch|Frit|Dark|Under|Chassis|Grille|Mesh|Bay)/.test(name)) return 'dark';
  if (/^(Saddle|Rubber|Grip|Trim|Plastic|Wiper|Pad|Lamp_|Cap|Handle|Mudflap)/.test(name)) return 'plastic';
  return 'unknown';
}
// the same, as the offline recipe wants it
export function family(name, wheel = false) {
  const role = roleOf(name, wheel);
  return !role ? null : role === 'tyre' || role === 'tread' || role === 'rubber' ? 'tyre' : role === 'rim' ? 'gloss' : role === 'dark' || role === 'plastic' || role === 'unknown' ? 'black' : role;
}
// the positions of a primitive as one number: the same file the colours were made from, in the same order of vertices
export function positionHash(attribute) {
  let h = 0x811c9dc5;
  for (let i = 0; i < attribute.count; i++) for (let k = 0; k < 3; k++) { h ^= Math.round(attribute.getComponent(i, k) * 1e5); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// The colours in the file: every green first, then for each vertex red and blue less green, all in steps of STEP
export function packColours(rgb) {
  const n = rgb.length / 3, out = new Uint8Array(rgb.length);
  for (let i = 0; i < n; i++) { const g = Math.round(rgb[i * 3 + 1] / STEP); out[i] = g; out[n + i * 2] = Math.round(rgb[i * 3] / STEP) - g; out[n + i * 2 + 1] = Math.round(rgb[i * 3 + 2] / STEP) - g; }
  return out;
}
function unpackColours(packed) {
  const n = packed.length / 3, out = new Uint8Array(packed.length);
  for (let i = 0; i < n; i++) { const g = packed[i]; for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.min(255, (k === 1 ? g : (g + packed[n + i * 2 + (k >> 1)]) & 255) * STEP); }
  return out;
}
// header (unzipped): magic, recipe, length of the index; then the index (JSON, padded to 4 bytes) and the colours
export function readSample(buffer) {
  try {
    const d = new DataView(buffer);
    if (d.getUint32(0, true) !== MAGIC || d.getUint32(4, true) !== RECIPE) return null;
    const n = d.getUint32(8, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 12, n))), packed = new Uint8Array(buffer, 12 + n);
    return packed.length % 3 ? null : { models: index.models, key: index.key, data: unpackColours(packed) };
  } catch { return null; }
}
const unzip = async r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

// asked for once, when its model is loaded; not kept after (the meshes keep what they need)
export const loadSample = name => !SAMPLED.includes(name) ? Promise.resolve(null)
  : fetch(new URL(`../models/materiali/${name}.bin`, import.meta.url)).then(r => r.ok ? unzip(r) : null).then(b => b && readSample(b)).catch(() => null);

// Puts on every mesh of a freshly loaded glTF the colours made for it (mesh.userData.finish), all of them or none
export function bindSample(gltf, name, sample) {
  const model = sample?.models?.[name]; if (!model) return false;
  // by their order in the tree, the order of the file (a mesh used by two nodes comes from the loader with no label)
  const meshes = []; gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  const found = model.parts.map(p => [meshes[p.seq], p]); if (found.some(([o]) => !o)) return false;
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

// Switch for the photographs and the measures: bologna.materiali(false) shows the colours of before, (true) the new ones.
// The vehicles are switched by one uniform of their shader (FINISH_ON); the gun and the benches swap `color` and `color0`.
// The far shapes of the cars are not switched.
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
