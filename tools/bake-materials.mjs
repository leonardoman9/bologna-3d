// Works out, offline, the colours of the material trial (lib/material-sample.js): for every vertex of three models an ambient
// occlusion by short rays, cavities and edges from the curvature, a painted-in sky on paint and metal, road dust low down
// and truer base colours for rubber, chrome and black plastic. The models themselves are not touched.
//   node tools/bake-materials.mjs [out folder] [--force]      one file for each model, one model at a time; a model whose
//   file, recipe and code have not changed is not worked out again      (no dependencies; same input, same bytes)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from '../vendor/three.module.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { NEUTRAL, RECIPE, MAGIC, positionHash, family, packColours, SAMPLED, readSample } from '../lib/material-sample.js';
import { gzipSync, gunzipSync } from 'node:zlib';
export { family };

const ROOT = new URL('..', import.meta.url);
const folder = name => name === 'magnum' ? 'weapons' : existsSync(new URL(`models/bikes/${name}.glb`, ROOT)) ? 'bikes' : 'cars';
export const SAMPLES = Object.fromEntries(SAMPLED.map(name => [name, `models/${folder(name)}/${name}.glb`]));

// ---- reading a GLB: nodes, materials and the decoded vertices, in the order of the file (as GLTFLoader keeps them)
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
export async function readGlb(path) {
  const file = readFileSync(path), n = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + n)), bin = new Uint8Array(file.subarray(28 + n));
  await MeshoptDecoder.ready;
  const views = json.bufferViews.map(v => {
    const e = v.extensions?.EXT_meshopt_compression; if (!e) return { bytes: bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), stride: v.byteStride };
    const bytes = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(bytes, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter);
    return { bytes, stride: v.byteStride };
  });
  const accessor = i => {
    const a = json.accessors[i], v = views[a.bufferView], T = KIND[a.componentType], size = SIZE[a.type], step = (v.stride || size * T.BYTES_PER_ELEMENT) / T.BYTES_PER_ELEMENT;
    const all = new T(v.bytes.buffer, v.bytes.byteOffset + (a.byteOffset || 0), step * (a.count - 1) + size), out = new T(a.count * size);
    for (let j = 0; j < a.count; j++) for (let k = 0; k < size; k++) out[j * size + k] = all[j * step + k];
    return new THREE.BufferAttribute(out, size, !!a.normalized);
  };
  const local = d => d.matrix ? new THREE.Matrix4().fromArray(d.matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...(d.translation || [0, 0, 0])), new THREE.Quaternion(...(d.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(d.scale || [1, 1, 1])));
  const parts = [];
  const walk = (i, parent, names) => {
    const d = json.nodes[i], at = parent.clone().multiply(local(d)), chain = [...names, d.name || ''];
    if (d.mesh !== undefined) json.meshes[d.mesh].primitives.forEach((p, prim) => {
      const m = json.materials[p.material];
      parts.push({ seq: parts.length, chain, at, material: m.name.replace(/^(Eb|Mo)_/, ''), clear: m.alphaMode === 'BLEND', color: m.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1], position: accessor(p.attributes.POSITION), normal: accessor(p.attributes.NORMAL), index: accessor(p.indices).array });
    });
    for (const c of d.children || []) walk(c, at, chain);
  };
  for (const i of json.scenes[json.scene || 0].nodes) walk(i, new THREE.Matrix4(), []);
  return parts;
}

// ---- rays: a box tree over the triangles
function tree(tris) {      // tris: [ax, ay, az, e1x, e1y, e1z, e2x, e2y, e2z] each
  const make = list => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const t of list) for (let k = 0; k < 3; k++) { const a = t[k], b = a + t[3 + k], c = a + t[6 + k]; lo[k] = Math.min(lo[k], a, b, c); hi[k] = Math.max(hi[k], a, b, c); }
    if (list.length <= 6) return { lo, hi, list };
    let axis = 0; for (let k = 1; k < 3; k++) if (hi[k] - lo[k] > hi[axis] - lo[axis]) axis = k;
    const mid = t => t[axis] + (t[3 + axis] + t[6 + axis]) / 3; list.sort((a, b) => mid(a) - mid(b));
    return { lo, hi, a: make(list.slice(0, list.length >> 1)), b: make(list.slice(list.length >> 1)) };
  };
  return tris.length ? make([...tris]) : null;
}
// the nearest hit of a ray within `far`
function cast(node, o, d, inv, far) {
  if (!node) return far;
  let t0 = 0, t1 = far;
  for (let k = 0; k < 3; k++) { let a = (node.lo[k] - o[k]) * inv[k], b = (node.hi[k] - o[k]) * inv[k]; if (a > b) { const s = a; a = b; b = s; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return far; }
  if (!node.list) return cast(node.b, o, d, inv, cast(node.a, o, d, inv, far));
  for (const t of node.list) {
    const px = d[1] * t[8] - d[2] * t[7], py = d[2] * t[6] - d[0] * t[8], pz = d[0] * t[7] - d[1] * t[6], det = t[3] * px + t[4] * py + t[5] * pz; if (Math.abs(det) < 1e-12) continue;
    const sx = o[0] - t[0], sy = o[1] - t[1], sz = o[2] - t[2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
    const qx = sy * t[5] - sz * t[4], qy = sz * t[3] - sx * t[5], qz = sx * t[4] - sy * t[3], v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
    const h = (t[6] * qx + t[7] * qy + t[8] * qz) / det; if (h > 0 && h < far) far = h;
  }
  return far;
}

// ---- the recipe
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const curve = (points, x) => { let i = 0; while (i < points.length - 2 && x > points[i + 1][0]) i++; const [a, u] = points[i], [b, v] = points[i + 1]; return mix(u, v, clamp((x - a) / (b - a))); };
// a slow, seamless unevenness of about ±1 over some decimetres
const blotch = (x, y, z) => (Math.sin(x * 7.3 + 2 * Math.sin(z * 4.1)) * Math.sin(y * 9.7 + 2 * Math.sin(x * 3.7)) + Math.sin(z * 11.3 + y * 5.9) * .5) / 1.5;
// what a surface mirrors, by how much it faces up: the sky, the dark line of the houses at the horizon, the warm ground
const SKY = {
  paint: [[-1, .48], [-.35, .55], [-.08, .68], [.06, 1.02], [.24, 1.33], [.55, 1.2], [1, 1.08]],
  chrome: [[-1, .66], [-.45, .95], [-.1, .28], [.05, .42], [.2, 1.3], [.5, 1.33], [1, 1.1]],
  metal: [[-1, .66], [-.4, .8], [-.08, .52], [.08, .76], [.3, 1.33], [1, 1.14]],
  gloss: [[-1, .7], [-.1, .62], [.1, .8], [.35, 1.33], [.7, 1.2], [1, 1.1]],
};
// truer base colours (linear), for some materials only
const BASE = [[/^(Tyre|Sidewall)$/, [.011, .011, .012]], [/^Tread/, [.092, .083, .07]], [/^(Rubber|Grip)$/, [.024, .023, .025]], [/^(Plastic|Trim|Wiper)$/, [.062, .064, .068]],
  [/^(Alloy_Black|Alloy_Dark|Frame_Black)$/, [.05, .056, .066]], [/^Paint_Black$/, [.012, .013, .017]], [/^Chrome$/, [.6, .63, .68]], [/^Alu$/, [.5, .52, .56]], [/^Steel$/, [.24, .26, .3]], [/^Seat_Black$/, [.026, .022, .02]]];
const AO = { paint: .42, chrome: .5, metal: .55, gloss: .55, tyre: .5, white: .5, black: .6, inside: .3, grip: .6, steelgun: .75 };

// nothing goes below this share of its colour: dirty and shaded, never black
export const FLOOR = 74;
// one model: returns [{ node, prim, count, hash, base, bytes }]
export async function bake(model, parts) {
  const car = model !== 'magnum';
  // the game's axes, as lib/model-cars.js: turned about the vertical, on the ground, centred (the gun is as it is)
  if (car) {
    const turn = new THREE.Matrix4().makeRotationY(Math.PI), box = new THREE.Box3(), v = new THREE.Vector3();
    for (const p of parts) for (let i = 0; i < p.position.count; i++) box.expandByPoint(v.fromBufferAttribute(p.position, i).applyMatrix4(p.at).applyMatrix4(turn));
    const move = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2).multiply(turn);
    for (const p of parts) p.at = move.clone().multiply(p.at);
  }
  for (const p of parts) {
    const n = p.position.count, nm = new THREE.Matrix3().getNormalMatrix(p.at), v = new THREE.Vector3();
    p.P = new Float64Array(n * 3); p.N = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p.position, i).applyMatrix4(p.at).toArray(p.P, i * 3); v.fromBufferAttribute(p.normal, i).applyMatrix3(nm).normalize().toArray(p.N, i * 3); }
    // what turns (a wheel, the steering wheel) is shaded by itself, or its dark side would go round with it
    p.group = p.chain.find(c => /^(Wheel_|Steering_Wheel)/.test(c)) || '';
    p.wheel = /^Wheel_/.test(p.group);
  }
  const triangles = list => { const out = []; for (const p of list) { if (p.clear) continue; for (let t = 0; t < p.index.length; t += 3) { const [a, b, c] = [p.index[t] * 3, p.index[t + 1] * 3, p.index[t + 2] * 3], P = p.P; out.push([P[a], P[a+1], P[a+2], P[b]-P[a], P[b+1]-P[a+1], P[b+2]-P[a+2], P[c]-P[a], P[c+1]-P[a+1], P[c+2]-P[a+2]]); } } return out; };
  const trees = new Map(), occluders = group => trees.get(group) || trees.set(group, tree(triangles(group ? parts.filter(p => p.group === group) : parts))).get(group);
  // the middle of each turning group and its radius, about its axle (x)
  const hubs = new Map();
  for (const p of parts) if (p.wheel) { const h = hubs.get(p.group) || hubs.set(p.group, { box: new THREE.Box3() }).get(p.group); for (let i = 0; i < p.position.count; i++) h.box.expandByPoint(new THREE.Vector3().fromArray(p.P, i * 3)); }
  for (const h of hubs.values()) { h.c = h.box.getCenter(new THREE.Vector3()); h.r = (h.box.max.y - h.box.min.y) / 2; }
  // curvature: where the neighbours lie above the tangent plane it is a hollow, below it an edge
  const key = (P, i) => Math.round(P[i] * 2000) + ',' + Math.round(P[i + 1] * 2000) + ',' + Math.round(P[i + 2] * 2000);
  const near = new Map();      // position -> neighbouring positions, within one turning group
  for (const p of parts) { if (p.clear) continue; for (let t = 0; t < p.index.length; t += 3) for (let k = 0; k < 3; k++) { const a = p.index[t + k] * 3, b = p.index[t + (k + 1) % 3] * 3, ka = p.group + key(p.P, a), kb = p.group + key(p.P, b); if (ka === kb) continue; (near.get(ka) || near.set(ka, new Map()).get(ka)).set(kb, [p.P[b], p.P[b+1], p.P[b+2]]); (near.get(kb) || near.set(kb, new Map()).get(kb)).set(ka, [p.P[a], p.P[a+1], p.P[a+2]]); } }
  const RAYS = 40, far = car ? .42 : .022, lift = car ? .005 : .0006, dirs = [];
  for (let i = 0; i < RAYS; i++) { const r = Math.sqrt((i + .5) / RAYS), a = i * 2.399963; dirs.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]); }      // cosine weighted
  let high = 0; if (car) for (const p of parts) if (/^Paint_/.test(p.material)) for (let i = 0; i < p.position.count; i++) high = Math.max(high, p.P[i * 3 + 1]);
  const tall = clamp((high || 1.45) / 1.45, .8, 1.2);
  const cache = new Map(), level = new Map(), out = [];
  for (const p of parts) {
    let fam = family(p.material, car && p.wheel); if (p.clear) fam = null;
    if (!car && !p.clear) fam = 'steelgun';      // one material and one picture for the whole revolver: told apart by where it is
    if (!fam) continue;
    const n = p.position.count, bytes = new Uint8Array(n * 3), P = p.P, N = p.N;
    // a little inwards from the corner, towards the faces it belongs to: at the very edge every ray starts in the neighbour
    const centre = new Float64Array(n * 4);
    for (let t = 0; t < p.index.length; t += 3) { const c = [0, 0, 0]; for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) c[j] += P[p.index[t + k] * 3 + j] / 3; for (let k = 0; k < 3; k++) { const i = p.index[t + k] * 4; centre[i] += c[0]; centre[i+1] += c[1]; centre[i+2] += c[2]; centre[i+3]++; } }
    const world = car && !p.group, occ = occluders(p.group);
    const raw = new Float64Array(n), shared = new Map();      // position -> [sum of occlusion, how many]
    for (let i = 0; i < n; i++) {
      const i3 = i * 3, x = P[i3], y = P[i3+1], z = P[i3+2], nx = N[i3], ny = N[i3+1], nz = N[i3+2];
      const id = p.group + key(P, i3) + ':' + Math.round(nx * 8) + ',' + Math.round(ny * 8) + ',' + Math.round(nz * 8);
      let ao = cache.get(id);
      if (ao === undefined) {
        const to = [0, 1, 2].map(j => centre[i*4+3] ? centre[i*4+j] / centre[i*4+3] - P[i3+j] : 0), l = Math.hypot(...to), in_ = l ? Math.min(far * .12, l * .25) / l : 0;
        const o = [x + nx * lift + to[0] * in_, y + ny * lift + to[1] * in_, z + nz * lift + to[2] * in_];
        const t1 = Math.abs(nx) < .9 ? [0, nz, -ny] : [-nz, 0, nx], a = Math.hypot(...t1) || 1; t1.forEach((v, j) => t1[j] = v / a);
        const t2 = [ny * t1[2] - nz * t1[1], nz * t1[0] - nx * t1[2], nx * t1[1] - ny * t1[0]];
        let shut = 0;
        for (const [u, v, w] of dirs) {
          const d = [t1[0]*u + t2[0]*v + nx*w, t1[1]*u + t2[1]*v + ny*w, t1[2]*u + t2[2]*v + nz*w], inv = d.map(c => 1 / (c || 1e-9));
          let h = cast(occ, o, d, inv, far);
          if (world && d[1] < 0) h = Math.min(h, o[1] / -d[1]);      // the road under a vehicle
          if (h < far) shut += 1 - (h / far) ** 2;
        }
        cache.set(id, ao = 1 - shut / RAYS);
      }
      raw[i] = ao;
      const at = p.group + key(P, i3), sum = shared.get(at) || shared.set(at, [0, 0]).get(at); sum[0] += ao; sum[1]++;
    }
    for (const [at, sum] of shared) level.set(at, sum[0] / sum[1]);
    for (let i = 0; i < n; i++) {
      const i3 = i * 3, x = P[i3], y = P[i3+1], z = P[i3+2], nx = N[i3], ny = N[i3+1], nz = N[i3+2];
      // blended with the corners around, or a single buried corner smears a stain over a whole panel
      const here = near.get(p.group + key(P, i3)); let ao = raw[i];
      if (here) { let sum = 0, many = 0; for (const k of here.keys()) if (level.has(k)) { sum += level.get(k); many++; } if (many) ao = mix(ao, sum / many, .45); }
      let curvature = 0; const around = near.get(p.group + key(P, i3));
      if (around) { for (const q of around.values()) { const dx = q[0] - x, dy = q[1] - y, dz = q[2] - z, l = Math.hypot(dx, dy, dz) || 1; curvature += (dx * nx + dy * ny + dz * nz) / l; } curvature /= around.size; }
      const edge = clamp(-curvature * 2.2), hollow = clamp(curvature * 2.2);
      let f = fam;
      // the grip: below the frame and behind the trigger guard
      if (!car && p.chain.includes('body') && y < -.012 - Math.max(0, .02 - z) * .8 && z > -.012) f = 'grip';
      const board = f === 'paint' && !/^Paint_/.test(p.material);      // a big flat panel has corners only at its posts: their shade would cover it all
      const open = mix(1, smooth(.08, .9, ao), board ? .16 : AO[f]) * (1 - .16 * hollow);
      let c = [open, open, open];
      const tint = (r, g, b) => { c = [c[0] * r, c[1] * g, c[2] * b]; }, light = v => tint(v, v, v);
      const hub = p.wheel && hubs.get(p.group);
      if (hub) {      // nothing that depends on the direction: it turns. Rings about the axle instead
        const r = clamp(Math.hypot(y - hub.c.y, z - hub.c.z) / hub.r);
        if (f === 'chrome' || f === 'metal' || f === 'gloss') { light(curve([[0, 1.3], [.14, .55], [.34, 1.33], [.5, .45], [.62, 1.33], [.75, .55], [1, 1]], r)); tint(.97, .99, 1.03); }
        else if (f === 'tyre') { light(curve([[0, .7], [.66, .7], [.74, 1.33], [.82, .9], [.9, 1.3], [1, 1.1]], r)); if (r > .93) tint(1.18, 1.08, .9); }
        else if (f === 'white') light(curve([[0, .85], [.7, 1], [1, .9]], r));
        light(1 + .3 * edge);
      } else if (car) {
        const sky = SKY[f === 'paint' || f === 'chrome' || f === 'metal' || f === 'gloss' ? f : ''];
        if (sky) { light(board ? mix(1, curve(sky, ny), .3) : curve(sky, ny)); if (f !== 'paint') { const up = smooth(-.1, .4, ny); tint(mix(1.06, .95, up), 1, mix(.92, 1.07, up)); } }
        else light(mix(.82, 1.14, smooth(-.6, .8, ny)));      // matte things still get more light from above
        light(1 + (f === 'paint' ? .1 : .28) * edge);
        const grain = blotch(x, y, z);
        if (f === 'paint') {
          light(1 + .04 * grain);
          // the flat sides face neither up nor down: there the horizon is a matter of height
          const side = 1 - smooth(.15, .5, Math.abs(ny));
          if (world && !board) light(mix(1, curve([[0, .6], [.42, .7], [.62, .82], [.8, 1.3], [.98, 1.02], [1.6, 1]], y / tall), side));
        }
        // the shade of the wheel arches
        if (world && f !== 'tyre') for (const h of hubs.values()) if (Math.abs(x - h.c.x) < .3) { const r = Math.hypot(y - h.c.y, z - h.c.z) / h.r; light(mix(.55, 1, smooth(1.08, 1.55, r))); }
        if (f === 'metal' && /^Exhaust/.test(p.material)) { const heat = smooth(-.4, .9, Math.sin(z * 11)); tint(mix(1.15, .8, heat), mix(.95, .85, heat), mix(.75, 1.3, heat)); }
        if (f === 'inside') { c = c.map(v => Math.max(.78, v)); light(1 + .06 * grain); }
      } else if (f === 'grip') {      // warm and dull against the cold metal
        tint(1.24, .93, .68); light(mix(.86, 1.08, smooth(-.6, .8, ny)) * (1 + .12 * edge + .07 * blotch(x * 30, y * 30, z * 30)));
      } else {
        const up = smooth(-.15, .45, ny);
        light(curve([[-1, .84], [-.35, .46], [0, .7], [.32, 1.33], [.72, 1], [1, 1.04]], ny)); tint(mix(1.07, .93, up), mix(.99, 1, up), mix(.9, 1.1, up));
        light(1 + .45 * edge - .34 * hollow); light(1 + .06 * blotch(x * 40, y * 40, z * 25));
      }
      for (let k = 0; k < 3; k++) bytes[i3 + k] = clamp(Math.round(c[k] * NEUTRAL), FLOOR, 255);
    }
    const base = car && !/^Steering/.test(p.group) ? BASE.find(([re]) => re.test(p.material))?.[1] : undefined;
    out.push({ seq: p.seq, count: n, hash: positionHash(p.position), ...(base ? { base } : {}), name: p.material, family: fam, bytes });
  }
  return out;
}

export function writeSample(name, parts, key) {      // one model's file, from the parts of bake()
  const chunks = []; let at = 0;
  const index = { key, models: { [name]: { parts: parts.map(({ bytes, name: _, family: __, ...p }) => { const offset = at; chunks.push(bytes); at += bytes.length; return { ...p, offset }; }) } } };
  let text = JSON.stringify(index); text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const head = Buffer.alloc(12); head.writeUInt32LE(MAGIC, 0); head.writeUInt32LE(RECIPE, 4); head.writeUInt32LE(Buffer.byteLength(text), 8);
  return gzipSync(Buffer.concat([head, Buffer.from(text), packColours(Buffer.concat(chunks))]), { level: 9 });
}

// a file as the game reads it, for the cache and the test
export const readFile = f => { try { const b = gunzipSync(f); return readSample(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); } catch { return null; } };
// what a file was made from: the model, this tool and the rules it shares with the game
const code = () => Buffer.concat(['tools/bake-materials.mjs', 'lib/material-sample.js'].map(f => readFileSync(new URL(f, ROOT))));
export const sourceKey = name => createHash('sha1').update(readFileSync(new URL(SAMPLES[name], ROOT))).update(code()).digest('hex').slice(0, 16);
export const bakeFile = async name => writeSample(name, await bake(name, await readGlb(new URL(SAMPLES[name], ROOT))), sourceKey(name));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), force = args.includes('--force'), to = args.find(a => !a.startsWith('--')) || fileURLToPath(new URL('models/materiali', ROOT));
  mkdirSync(to, { recursive: true }); let total = 0;
  for (const name in SAMPLES) {      // one at a time: a model's tree and rays are let go before the next
    const path = `${to}/${name}.bin`, old = !force && existsSync(path) && readFileSync(path), had = old && readFile(old);
    if (had?.key === sourceKey(name)) { total += old.length; console.log(name, 'unchanged'); continue; }
    const t = performance.now(), file = await bakeFile(name); writeFileSync(path, file); total += file.length;
    console.log(name, (file.length / 1e3).toFixed(0), 'kB,', ((performance.now() - t) / 1000).toFixed(0), 's');
  }
  console.log(to, (total / 1e6).toFixed(3), 'MB in all');
}
