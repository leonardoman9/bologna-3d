// The skin of the damage: one mesh for the whole city, holding copies of the triangles that are DRAWN round each blast,
// 9 mm proud of them, on which soot (and, round a hole, bare brickwork) is worked out from the distance to the blow. It
// is no sticker: where nothing is drawn there is no skin, so it cannot hang in the air. It covers houses, hand-made
// places, rooms and what lies below the street without any of them registering anything, and it has no collision.
// Whatever changes near a blast (a wall opened, mended, cut, a cell taken away) makes it over from what is drawn then,
// a slice of a frame at a time; far behind one's back it is taken off (layers/mend.js).
//
// Coordinates: a blast is given flat (y above the ground), as lib/vehicle-fx.js and the weapons have it; the skin itself
// is in real ones (terrain included), like the masonry of lib/breach-curated.js.
import * as THREE from 'three';
import { texture as holeTexture, MAX as HOLES } from './holes.js';
import { prewarm, deferBoot } from './prewarm.js';

export const SLOTS = [6, 14, 24], TRIS = 1000;      // blasts remembered by quality, and triangles each at most
// what the facade paints at a vertex, packed in 16 bits each: the bay (±256), height and house height in metres (±128), kind
const PACK = [128, 256, 256, 256], pack = (v, k) => Math.max(-32767, Math.min(32767, Math.round(v * PACK[k])));
const PROUD = .009, UP = 1.6, BUDGET = 1.5, CANDIDATES = 4000;
// the dust left on the floor round a blast: cells of half a metre, at most CARPET_N each way
const CELL = .5, CARPET_N = 14, LIFT = .03, FALL = 4.5;

// ---- the soot: the same numbers here (lib/breach-rim.js paints the broken rim with them) and in the shader below
const CORNER_I = [0, 0, 1, 0, 1, 1], CORNER_J = [0, 1, 1, 0, 1, 0];
export const NOISE_SCALE = .55, SOOT = { inner: .2, outer: 1, ragged: .55, strength: .88 };
const N = 256, table = new Uint8Array(N * N);
{ const h = (i, j, p) => { const s = Math.sin((i % p) * 127.1 + (j % p) * 311.7 + p) * 43758.5453; return s - Math.floor(s); };
  const smooth = t => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, sum = 0;
    for (let p = 4, a = 1; p <= 64; p *= 2, a *= .62) {
      const u = x / N * p, w = y / N * p, i = Math.floor(u), j = Math.floor(w), fu = smooth(u - i), fw = smooth(w - j);
      v += a * ((h(i, j, p) * (1 - fu) + h(i + 1, j, p) * fu) * (1 - fw) + (h(i, j + 1, p) * (1 - fu) + h(i + 1, j + 1, p) * fu) * fw); sum += a;
    }
    table[y * N + x] = Math.round(Math.min(1, Math.max(0, (v / sum - .5) * 1.7 + .5)) * 255);
  } }
export function noise(u, v) {      // repeating, bilinear, as the texture is read
  const x = u * N - .5, y = v * N - .5, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, a = (i % N + N) % N, b = (a + 1) % N, c = (j % N + N) % N * N, d = ((j + 1) % N + N) % N * N;
  return ((table[c + a] * (1 - fx) + table[c + b] * fx) * (1 - fy) + (table[d + a] * (1 - fx) + table[d + b] * fx) * fy) / 255;
}
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// how black a point is: (dx, dy, dz) from the blast, R its reach; u, v metres along the face for the ragged edge
export function sootAt(dx, dy, dz, R, u, v) {
  const y = dy > 0 ? dy / UP : dy, k = Math.sqrt(dx * dx + y * y + dz * dz) / R;
  if (k - SOOT.ragged / 2 >= SOOT.outer) return 0;
  return (1 - smoothstep(SOOT.inner, SOOT.outer, k + (noise(u * NOISE_SCALE, v * NOISE_SCALE) - .5) * SOOT.ragged)) * SOOT.strength;
}

const VERTEX = `
attribute vec4 aFace; attribute vec2 aFace2; uniform vec4 uBlast[SLOTS], uHole[SLOTS]; uniform float uGround[SLOTS];
varying vec3 vP, vN, vFace2; varying vec4 vFace; flat varying vec4 vBlast, vHole;`;
const FRAGMENT = `
uniform highp sampler2D uNoise, uHoles; uniform float uBrick, uWet;
varying vec3 vP, vN, vFace2; varying vec4 vFace; flat varying vec4 vBlast, vHole;
// glass painted on a facade, with the choices of lib/breach-wall.js glassAt
bool skinGlass(float s, float y, float H, float kind, float seed, float w) {
  int k = int(floor(kind + .5));
  if (k == 9) { if (seed >= .5) return false; return abs((s - .5)*w) < min(w*.5 - .42, 1.45) && y > .45 && y < 2.75; }
  if (kind < .5 || (kind > 2.5 && kind < 11.) || (kind > 6.5 && k != 12)) return false;
  float G0 = kind > 1.5 ? 5. : 3.9, G = H < 7. ? min(G0, H - .5) : G0, cx = (s - floor(s) - .5)*w;
  if (y > G) { float n = max(1., floor((H - G - .5)/3.5 + .002)), fh = (H - G - .5)/n; if (fh <= 2.3) return false;
    float yy = y - G - floor((y - G)/fh)*fh, wh = min(.95, fh*.29); return abs(cx) < .5 && abs(yy - .75 - wh) < wh; }
  if (kind > 1.5 && kind < 2.5) return false;
  int bay = int(floor(s)), sd = int(floor(seed*1000. + .5));
  float r = float((bay*37 + sd*17 + (bay*bay % 29)*11) % 97)/97.;
  return r > .45 && abs(cx) < min(1.05, w*.36) && abs(y - 1.3) < 1.3;
}`;
const PAINT = `{
  vec3 c; float a;
  if (vFace.w < -1.5) {      // dust on the floor: pale and grainy, black under the blow, thicker by the walls; rain darkens and thins it
    float n = texture(uNoise, vP.xz*${NOISE_SCALE}).r, fine = texture(uNoise, vP.xz*2.3 + .19).r, k = vFace.x + (n - .5)*.7;
    a = (1. - smoothstep(.45, 1., k))*clamp(.34 + .55*vFace.y + (texture(uNoise, vP.xz*.9 + .53).r - .5)*1.1, 0., .9)*(1. - smoothstep(.8, 1., vFace.x));
    c = mix(vec3(.34,.30,.245), vec3(.50,.46,.39), fine)*(.7 + .6*n);
    if (fine > .72) c = mix(c, vec3(.30,.13,.075), .7);      // crumbs of brick
    c = mix(vec3(.022,.019,.016), c, smoothstep(.12, .55, k));
    a = max(a, (1. - smoothstep(.1, .45, k))*.82);
    c *= 1. - .55*uWet; a *= 1. - .45*uWet;
  } else {
  vec3 rel = vP - vBlast.xyz; if (rel.y > 0.) rel.y /= ${UP};
  vec2 q = abs(vN.y) > .7 ? vP.xz : vec2(dot(vP.xz, normalize(vec2(-vN.z, vN.x))), vFace2.z);
  float n = texture(uNoise, q*${NOISE_SCALE}).r, k = length(rel)/vBlast.w + (n - .5)*${SOOT.ragged};
  a = (1. - smoothstep(${SOOT.inner}, ${SOOT.outer.toFixed(1)}, k))*${SOOT.strength};
  c = mix(vec3(.085,.058,.038), vec3(.012,.010,.009), smoothstep(.15, .7, a));
  if (vHole.w > 0.) {      // round the hole, from 1 to 1.4 times its radius, the plaster has come off in patches
    float n2 = texture(uNoise, q*1.9 + .37).r, d = length(vP - vHole.xyz)/vHole.w + (n2 - .5)*.4;
    int kind = vFace.w < -.5 ? -1 : int(floor(vFace.w + .5));
    bool painted = kind == 1 || kind == 2 || kind == 3 || kind == 9 || kind == 12;
    float patchy = texture(uNoise, q*.9 + .71).r + (1.18 - d)*1.4;      // whole by the hole, torn further out
    float inside = (1. - smoothstep(1.38, 1.42, d))*smoothstep(.42, .46, patchy);
    if (painted && uBrick > 0. && inside > 0. && !skinGlass(vFace.x, vFace.y, vFace.z, vFace.w, vFace2.x, vFace2.y)) {
      float row = floor(q.y/.095), bx = q.x/.27 + .5*mod(row, 2.); vec2 f = vec2(fract(bx), fract(q.y/.095));
      float h = fract(sin(dot(vec2(floor(bx), row), vec2(127.1,311.7)))*43758.5453);
      vec3 b = mix(vec3(.27,.085,.045), vec3(.46,.19,.095), h); if (h > .87) b = vec3(.40,.27,.16);
      float mortar = 1. - smoothstep(0., .016, min(f.x,1.-f.x)*.27 - .006)*smoothstep(0., .012, min(f.y,1.-f.y)*.095 - .006);
      b = mix(b, vec3(.33,.27,.2), mortar)*(.55 + .5*n);
      b *= 1. - .65*max(1. - smoothstep(.46, .6, patchy), smoothstep(1.3, 1.4, d));      // the dark line under the edge of what is left of the plaster
      b = mix(b, c, a*.55);
      c = mix(c, b, inside); a = mix(a, 1., inside);
    } else if (!painted) a = max(a, inside*smoothstep(.55, .75, n2)*.7);      // stone and places made by hand: only chipped
  }
  }
  // the ways blown through walls (lib/holes.js) take the skin with them
  int count = int(texelFetch(uHoles, ivec2(0, 0), 0).x);
  for (int i = 1; i <= count && i <= ${HOLES}; i++) {
    vec4 A = texelFetch(uHoles, ivec2(0, i), 0), B = texelFetch(uHoles, ivec2(1, i), 0), C = texelFetch(uHoles, ivec2(2, i), 0);
    float w = (vP.x - A.x)*B.x + (vP.z - A.z)*B.y;
    if (w > C.w || w < -B.z || vFace2.z < C.x) continue;
    vec2 o = vec2(((vP.x - A.x)*-B.y + (vP.z - A.z)*B.x)/A.w, (vFace2.z - A.y)/B.w);
    float t = atan(o.y, o.x);
    if (pow(abs(o.x), C.y) + pow(abs(o.y), C.y) < 1. + .14*sin(t*5. + C.z) + .1*sin(t*11. + C.z*2.3)) a = 0.;
  }
  diffuseColor = vec4(c, a*opacity);
}`;

export function skinMaterial(uniforms) {
  const M = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  M.userData.noTerrain = true; M.userData.wx = true;      // real coordinates already, and it gets wet like the wall under it
  M.defines = { NO_BREACH: '' };
  const terrain = THREE.Material.prototype.onBeforeCompile, key = THREE.Material.prototype.customProgramCacheKey;
  M.onBeforeCompile = function (s, r) {
    terrain.call(this, s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n#define SLOTS ${SLOTS[2]}` + VERTEX)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ int slot = gl_VertexID/${TRIS * 3}; vBlast = uBlast[slot]; vHole = uHole[slot]; vP = position; vN = normal; vFace = aFace/vec4(${PACK.map(n => n + '.').join(', ')}); vFace2 = vec3(aFace2, position.y - uGround[slot]); }`);
    // lamps and wet measure heights from the ground (lib/lights.js), and these vertices are in real ones
    if (THREE.ShaderChunk.shadowmap_vertex.includes('vLampY')) s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\nvLampY = vFace2.z;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', FRAGMENT + '\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT);
  };
  M.customProgramCacheKey = function () { return key.call(this) + 'damage-skin'; };
  return M;
}

export function createDamageSkin(ctx) {
  const height = (x, z) => ctx.geo?.height?.(x, z) || 0, quality = () => Math.max(0, Math.min(2, ctx.quality ?? 2));
  const noiseTexture = new THREE.DataTexture(table, N, N, THREE.RedFormat);
  noiseTexture.wrapS = noiseTexture.wrapT = THREE.RepeatWrapping; noiseTexture.magFilter = THREE.LinearFilter; noiseTexture.minFilter = THREE.LinearMipmapLinearFilter; noiseTexture.generateMipmaps = true; noiseTexture.needsUpdate = true;
  const uniforms = { uNoise: { value: noiseTexture }, uHoles: { value: holeTexture }, uBrick: { value: 1 }, uWet: { value: 0 },
    uGround: { value: new Array(SLOTS[2]).fill(0) },
    uBlast: { value: Array.from({ length: SLOTS[2] }, () => new THREE.Vector4(0, -1e5, 0, 1)) }, uHole: { value: Array.from({ length: SLOTS[2] }, () => new THREE.Vector4()) } };
  const material = skinMaterial(uniforms);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = 'damage-skin'; mesh.userData.noPunch = mesh.userData.noBreak = mesh.userData.loose = true; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.receiveShadow = true; mesh.layers.enableAll();
  ctx.scene.add(mesh);

  // fixed buffers, a slot of TRIS triangles for each blast remembered
  let slots = 0, P, Nn, F, G;
  const records = [];
  function room() {
    const n = SLOTS[quality()];
    if (n === slots) return;
    slots = n; records.length = 0; job = null;
    const g = new THREE.BufferGeometry(), v = n * TRIS * 3, attr = (name, array, size, norm = false) => { const a = new THREE.BufferAttribute(array, size, norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    P = attr('position', new Float32Array(v * 3), 3); Nn = attr('normal', new Int8Array(v * 4), 4, true); F = attr('aFace', new Int16Array(v * 4), 4); G = attr('aFace2', new Float32Array(v * 2), 2);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0); g.setDrawRange(0, 0);
    mesh.geometry.dispose(); mesh.geometry = g; mesh.visible = false;
  }

  // only the stretch that changed goes to the graphics card
  function upload(slot) {
    const at = slot * TRIS * 3, n = TRIS * 3;
    for (const a of [P, Nn, F, G]) { a.addUpdateRange(at * a.itemSize, n * a.itemSize); a.needsUpdate = true; }
  }
  function bounds() {
    let top = 0, any = false, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const r of records) {
      if (!r.tris) continue; any = true; top = Math.max(top, r.slot + 1);
      const c = r.centre; x0 = Math.min(x0, c.x - r.r); x1 = Math.max(x1, c.x + r.r); y0 = Math.min(y0, c.y - Math.max(r.r, FALL)); y1 = Math.max(y1, c.y + r.r * UP); z0 = Math.min(z0, c.z - r.r); z1 = Math.max(z1, c.z + r.r);
    }
    const g = mesh.geometry; mesh.visible = any; g.setDrawRange(0, top * TRIS * 3);
    if (any) { g.boundingSphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.boundingSphere.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; }
  }
  function blank(r, from = 0, to = TRIS * 3) {
    const at = r.slot * TRIS * 3;
    P.array.fill(0, (at + from) * 3, (at + to) * 3); upload(r.slot);
  }
  function remove(r) {
    const i = records.indexOf(r); if (i < 0) return;
    records.splice(i, 1); blank(r); if (job?.record === r) job = null; bounds();
  }
  const redo = r => { r.dirty = true; if (job?.record === r) job = null; };

  // ---- a new blast. (x, y, z) flat: y above the ground there; r its reach in metres
  let born = 0;
  function add({ x, y, z, r = 3 }) {
    if (![x, y, z, r].every(Number.isFinite)) return null;
    room();
    for (const o of records) if (Math.hypot(o.x - x, o.y - y, o.z - z) < .6 * Math.max(o.r, r)) {      // the same place: one, not two blacks over each other
      if (r > o.r) o.r = r;
      o.born = ++born; redo(o); return o;
    }
    let slot = 0; while (slot < slots && records.some(o => o.slot === slot)) slot++;
    if (slot >= slots) { let old = records[0]; for (const o of records) if (o.born < old.born) old = o; slot = old.slot; remove(old); }
    const record = { x, y, z, r, slot, born: ++born, dirty: true, tris: 0, centre: new THREE.Vector3(x, y + height(x, z), z), sources: [], surfaces: new Set(), carpet: [], carpetFrom: 0, carpetTo: 0 };
    records.push(record);
    return record;
  }

  // ---- what is drawn round a blast
  const listened = new WeakSet();
  const changed = e => { for (const r of records) if (r.sources.some(s => s.mesh === e.target)) redo(r); };
  const still = m => m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !m.isBatchedMesh && !(m.renderOrder < 0) && !m.userData.loose && !m.userData.noPunch
    && m.name !== 'breach-core' && (!m.userData.noBreak || m.name === 'curated-masonry') && m.geometry?.attributes?.position
    && !(Array.isArray(m.material) ? m.material.some(q => q.transparent || q.isShaderMaterial || !q.depthWrite) : m.material.transparent || m.material.isShaderMaterial || !m.material.depthWrite);
  const wide = m => { const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; return m.name === 'curated-remnant' || m.name === 'breach-derived' || m.name === 'curated-masonry' || Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) >= 1.2; };
  const at = new THREE.Vector3();
  // bounds not worked out yet cost in proportion to the mesh: a pause every so many vertices, for the first blow in a big place
  function* meshesRound(c, reach) {
    const out = [], stack = [ctx.scene];
    let fresh = 0;
    while (stack.length) {
      const o = stack.pop();
      if (!o.visible || o === ctx.camera || ctx.curated?.moving?.has(o)) continue;
      for (let i = o.children.length - 1; i >= 0; i--) stack.push(o.children[i]);
      if (!still(o)) continue;
      const g = o.geometry;
      if (!g.boundingBox || !g.boundingSphere) fresh += g.attributes.position.count;
      if (wide(o)) {
        if (!g.boundingSphere) g.computeBoundingSphere();
        o.updateWorldMatrix(true, false); at.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
        if (Math.hypot(at.x - c.x, at.z - c.z) <= g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() + reach) out.push(o);
      }
      if (fresh > 40000) { fresh = 0; yield; }
    }
    return out;
  }

  // the candidates of the blast being worked out: corners (9), normal (3), what the facade paints there (10)
  const STRIDE = 22, C = new Float32Array(CANDIDATES * STRIDE), area = new Float32Array(CANDIDATES), source = new Int32Array(CANDIDATES), order = [];
  const scratch = [new Float64Array(12 * 5), new Float64Array(12 * 5)], box = new Float64Array(6), w = new Float64Array(9);
  // a triangle cut to the box of the blast: corners with their weights on the second and third, returns how many
  function clip(k) {
    let from = scratch[0], to = scratch[1], n = 3;
    for (let i = 0; i < 3; i++) { from[i * 5] = C[k + i * 3]; from[i * 5 + 1] = C[k + i * 3 + 1]; from[i * 5 + 2] = C[k + i * 3 + 2]; from[i * 5 + 3] = i === 1 ? 1 : 0; from[i * 5 + 4] = i === 2 ? 1 : 0; }
    for (let side = 0; side < 6 && n; side++) {
      const axis = side >> 1, sign = side & 1 ? -1 : 1, limit = box[side];
      let m = 0;
      for (let i = 0; i < n; i++) {
        const a = i * 5, b = (i + 1) % n * 5, da = (from[a + axis] - limit) * sign, db = (from[b + axis] - limit) * sign;
        if (da >= 0) { for (let q = 0; q < 5; q++) to[m * 5 + q] = from[a + q]; m++; }
        if (da >= 0 !== db >= 0) { const t = da / (da - db); for (let q = 0; q < 5; q++) to[m * 5 + q] = from[a + q] + (from[b + q] - from[a + q]) * t; m++; }
      }
      n = m; const swap = from; from = to; to = swap;
    }
    if (from !== scratch[0]) scratch[0].set(from);
    return n;
  }
  function areaOf(n) {
    const q = scratch[0]; let x = 0, y = 0, z = 0;
    for (let i = 1; i + 1 < n; i++) {
      const ax = q[i * 5] - q[0], ay = q[i * 5 + 1] - q[1], az = q[i * 5 + 2] - q[2], bx = q[i * 5 + 5] - q[0], by = q[i * 5 + 6] - q[1], bz = q[i * 5 + 7] - q[2];
      x += ay * bz - az * by; y += az * bx - ax * bz; z += ax * by - ay * bx;
    }
    return Math.hypot(x, y, z) / 2;
  }
  // is something of what was found between this point and the blast?
  function hidden(px, py, pz, c, self, blockers) {
    const dx = c.x - px, dy = c.y - py, dz = c.z - pz;
    for (let i = 0; i < blockers.length; i++) {
      const t = blockers[i]; if (t === self) continue; const k = t * STRIDE;
      const e1x = C[k + 3] - C[k], e1y = C[k + 4] - C[k + 1], e1z = C[k + 5] - C[k + 2], e2x = C[k + 6] - C[k], e2y = C[k + 7] - C[k + 1], e2z = C[k + 8] - C[k + 2];
      const qx = dy * e2z - dz * e2y, qy = dz * e2x - dx * e2z, qz = dx * e2y - dy * e2x, det = e1x * qx + e1y * qy + e1z * qz;
      if (Math.abs(det) < 1e-9) continue;
      const sx = px - C[k], sy = py - C[k + 1], sz = pz - C[k + 2], U = (sx * qx + sy * qy + sz * qz) / det; if (U < 0 || U > 1) continue;
      const rx = sy * e1z - sz * e1y, ry = sz * e1x - sx * e1z, rz = sx * e1y - sy * e1x, V = (dx * rx + dy * ry + dz * rz) / det; if (V < 0 || U + V > 1) continue;
      const s = (e2x * rx + e2y * ry + e2z * rz) / det; if (s > .02 && s < .94) return true;
    }
    return false;
  }

  const movers = [];
  function* build(record) {
    const c = record.centre, R = record.r;
    order.length = 0;
    box[0] = c.x - R; box[1] = c.x + R; box[2] = c.y - R; box[3] = c.y + R * UP; box[4] = c.z - R; box[5] = c.z + R;
    const meshes = yield* meshesRound(c, R * 1.5), damaged = ctx.breach?.materials?.damaged;
    movers.length = 0; ctx.movers?.near?.(c.x, c.z, R + 4, movers);
    const cars = movers.filter(m => m.kind !== 'ped').map(m => [m.x, m.z, Math.max(m.hw || 0, m.hl || 0)]);      // the paint of a vehicle is its own business
    yield;
    let n = 0, seen = 0;
    for (let mi = 0; mi < meshes.length; mi++) {
      const m = meshes[mi]; if (!m.parent) continue;
      const g = m.geometry, A = g.attributes.position, I = g.index?.array, e = m.matrixWorld.elements, turned = m.matrixWorld.determinant() < 0 ? -1 : 1;
      const ground = g.attributes.aGround, anchor = g.attributes.aAnchor, mats = Array.isArray(m.material) ? m.material : null, flat = !mats && m.material.userData.noTerrain;
      const facade = !mats && (m.material === ctx.facade || m.material === damaged) && g.attributes.aInfo && g.attributes.aUv, info = facade ? g.attributes.aInfo : null, uv = facade ? g.attributes.aUv : null;
      const first = g.drawRange.start, end = Math.min(I ? I.length : A.count, first + g.drawRange.count);
      for (let t = first; t + 2 < end; t += 3) {
        if ((++seen & 1023) === 0) yield;
        const i0 = I ? I[t] : t, i1 = I ? I[t + 1] : t + 1, i2 = I ? I[t + 2] : t + 2;
        if (i0 === i1 || i1 === i2) continue;
        // x and z first: the terrain only lifts
        let out = false;
        for (let j = 0; j < 3 && !out; j++) {
          const i = j === 0 ? i0 : j === 1 ? i1 : i2, x = A.getX(i), y = A.getY(i), z = A.getZ(i);
          w[j * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; w[j * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; w[j * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        if (w[0] < box[0] && w[3] < box[0] && w[6] < box[0] || w[0] > box[1] && w[3] > box[1] && w[6] > box[1] || w[2] < box[4] && w[5] < box[4] && w[8] < box[4] || w[2] > box[5] && w[5] > box[5] && w[8] > box[5]) continue;
        if (!flat) for (let j = 0; j < 3; j++) {      // where the shader puts it (lib/terrain.js)
          const i = j === 0 ? i0 : j === 1 ? i1 : i2, own = ground ? ground.getX(i) : 0;
          w[j * 3 + 1] += own > 2048 ? own - 4096 : anchor ? height(anchor.getX(i), anchor.getY(i)) : height(w[j * 3], w[j * 3 + 2]);
        }
        if (w[1] < box[2] && w[4] < box[2] && w[7] < box[2] || w[1] > box[3] && w[4] > box[3] && w[7] > box[3]) continue;
        const ax = w[3] - w[0], ay = w[4] - w[1], az = w[5] - w[2], bx = w[6] - w[0], by = w[7] - w[1], bz = w[8] - w[2];
        let nx = (ay * bz - az * by) * turned, ny = (az * bx - ax * bz) * turned, nz = (ax * by - ay * bx) * turned;
        const len = Math.hypot(nx, ny, nz); if (len < 1e-4) continue;      // collapsed: cut away
        nx /= len; ny /= len; nz /= len;
        const material = mats ? mats[g.groups.find(q => t >= q.start && t < q.start + q.count)?.materialIndex || 0] : m.material; if (!material?.visible) continue;
        const d = nx * (c.x - w[0]) + ny * (c.y - w[1]) + nz * (c.z - w[2]);
        let flip = 1;
        if (material.side === THREE.DoubleSide) flip = d < 0 ? -1 : 1;
        else if (material.side === THREE.BackSide) { if (d > .12) continue; flip = -1; }
        else if (d < -.12) continue;      // its back: not seen from the blast
        nx *= flip; ny *= flip; nz *= flip;
        if (ny > .7) continue;      // floors and the street have their own marks (layers/fire.js, lib/craters.js)
        if (cars.length) { const mx = (w[0] + w[3] + w[6]) / 3, mz = (w[2] + w[5] + w[8]) / 3; if (cars.some(q => Math.hypot(q[0] - mx, q[1] - mz) < q[2])) continue; }
        if (n >= CANDIDATES) continue;
        const k = n * STRIDE;
        for (let j = 0; j < 9; j++) C[k + j] = w[j];
        C[k + 9] = nx; C[k + 10] = ny; C[k + 11] = nz;
        if (facade) { for (let j = 0; j < 3; j++) { const i = j === 0 ? i0 : j === 1 ? i1 : i2; C[k + 12 + j * 2] = uv.getX(i); C[k + 13 + j * 2] = uv.getY(i); } C[k + 18] = info.getX(i0); C[k + 19] = info.getY(i0); C[k + 20] = info.getZ(i0); C[k + 21] = info.getW(i0); }
        else { C.fill(0, k + 12, k + STRIDE); C[k + 19] = -1; }
        const corners = clip(k); if (corners < 3) continue;
        const size = areaOf(corners); if (size < 1e-4) continue;
        area[n] = size; source[n] = mi; n++;
      }
      yield;
    }
    // the largest first, and nothing that another face hides from the blast
    order.length = n; for (let i = 0; i < n; i++) order[i] = i;
    order.sort((a, b) => area[b] - area[a]);
    const blockers = order.filter(i => area[i] > .12);
    const taken = []; let tris = 0;
    for (let o = 0; o < n && tris < TRIS; o++) {
      if ((o & 7) === 7) yield;
      const i = order[o], k = i * STRIDE, corners = clip(k), q = scratch[0];
      let cx = 0, cy = 0, cz = 0; for (let j = 0; j < corners; j++) { cx += q[j * 5] / corners; cy += q[j * 5 + 1] / corners; cz += q[j * 5 + 2] / corners; }
      const px = C[k + 9] * .012, py = C[k + 10] * .012, pz = C[k + 11] * .012;
      let sees = !hidden(cx + px, cy + py, cz + pz, c, i, blockers);
      for (let j = 0; j < corners && !sees; j++) sees = !hidden((q[j * 5] * 3 + cx) / 4 + px, (q[j * 5 + 1] * 3 + cy) / 4 + py, (q[j * 5 + 2] * 3 + cz) / 4 + pz, c, i, blockers);
      if (!sees) continue;
      if (tris + corners - 2 > TRIS) continue;
      tris += corners - 2; taken.push(i);
    }
    yield;
    const carpet = yield* lay(record, blockers);
    write(record, taken, meshes, carpet);
  }

  // ---- the floor round a blast: cells that each lie flat on the floor of that level, are reached by the blast and are
  // neither past a wall nor on a crater. Collected as (x, z, floor) of the cells; the heights of the corners in `heights`.
  const heights = new Float32Array((CARPET_N + 1) * (CARPET_N + 1)), wallsBy = [];
  const floorAt = (x, z, y) => ctx.geo.floor(x, z, y) || 0;
  function crosses(ax, az, bx, bz) {
    for (let i = 0; i < wallsBy.length; i++) {
      const w = wallsBy[i], ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], dx = bx - ax, dz = bz - az, det = dx * ez - dz * ex;
      if (Math.abs(det) < 1e-9) continue;
      const s = ((w.a[0] - ax) * ez - (w.a[1] - az) * ex) / det, t = ((w.a[0] - ax) * dz - (w.a[1] - az) * dx) / det;
      if (s > 0 && s < 1 && t > 0 && t < 1) return true;
    }
    return false;
  }
  function byWall(x, z) {      // 1 against a wall, 0 a metre off
    let best = 1;
    for (let i = 0; i < wallsBy.length; i++) {
      const w = wallsBy[i], ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], k = Math.min(1, Math.max(0, ((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (ex * ex + ez * ez || 1)));
      const d = Math.hypot(x - w.a[0] - ex * k, z - w.a[1] - ez * k); if (d < best) best = d;
    }
    return 1 - best;
  }
  const flat = (x, z, f) => Math.abs(floorAt(x, z, f + .3) - f) < .12;
  function* lay(record, blockers) {
    const geo = ctx.geo; if (!geo?.floor) return null;
    const { x, z, y } = record, c = record.centre, reach = Math.min(CARPET_N * CELL / 2, record.r) * (quality() > 0 ? 1 : .5);
    const under = floorAt(x, z, y + .1); if (y - under > FALL || under - y > 1) return null;
    // out of the face that was struck: the way the near faces look
    let ox = 0, oz = 0;
    for (const i of order) { const k = i * STRIDE, mx = (C[k] + C[k + 3] + C[k + 6]) / 3, mz = (C[k + 2] + C[k + 5] + C[k + 8]) / 3; if (Math.hypot(mx - c.x, mz - c.z) < 1.2) { ox += C[k + 9] * area[i]; oz += C[k + 11] * area[i]; } }
    const out = Math.hypot(ox, oz) || 1, sx = x + ox / out * .35, sz = z + oz / out * .35;
    wallsBy.length = 0;
    for (const w of geo.walls?.near?.(x, z, reach + 1) || []) if (!w.off && (w.y0 === undefined ? under > -.5 && under < 2.5 : w.y0 < under + .6 && w.y1 > under + .3)) wallsBy.push(w);
    const n = Math.min(CARPET_N, Math.ceil(reach * 2 / CELL)), x0 = x - n * CELL / 2, z0 = z - n * CELL / 2;
    for (let j = 0; j <= n; j++) { for (let i = 0; i <= n; i++) heights[j * (n + 1) + i] = floorAt(x0 + i * CELL, z0 + j * CELL, y + .1); yield; }
    const cells = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const mx = x0 + (i + .5) * CELL, mz = z0 + (j + .5) * CELL; if (Math.hypot(mx - x, mz - z) > reach) continue;
        const k = j * (n + 1) + i, a = heights[k], b = heights[k + 1], d = heights[k + n + 1], e = heights[k + n + 2];
        if (Math.max(a, b, d, e) - Math.min(a, b, d, e) > .12) continue;
        const f = (a + b + d + e) / 4; if (f - y > 1 || !flat(mx, mz, f)) continue;
        if (crosses(sx, sz, mx, mz) || ctx.craters?.broken?.(mx, mz, CELL / 2) || hidden(mx, f + height(mx, mz) + .15, mz, c, -1, blockers)) continue;
        cells.push(mx, mz, f);
      }
      yield;
    }
    return { cells, x0, z0, n, reach };
  }
  // the cells at the start of the slot, two triangles each, on the floor at their corners; returns vertices written
  function spread(record, carpet) {
    record.carpet.length = 0; record.carpetFrom = record.carpetTo = 0;
    if (!carpet) return 0;
    const { cells, x0, z0, n, reach } = carpet, base = record.slot * TRIS * 3, p = P.array, nn = Nn.array, f = F.array, h = G.array;
    let v = 0;
    for (let q = 0; q < cells.length; q += 3) {
      const i = Math.round((cells[q] - x0) / CELL - .5), j = Math.round((cells[q + 1] - z0) / CELL - .5);
      for (let s = 0; s < 6; s++) {
        const ci = i + CORNER_I[s], cj = j + CORNER_J[s], x = x0 + ci * CELL, z = z0 + cj * CELL, y = heights[cj * (n + 1) + ci] + LIFT, to = base + v;
        p[to * 3] = x; p[to * 3 + 1] = y + height(x, z); p[to * 3 + 2] = z;
        nn[to * 4] = 0; nn[to * 4 + 1] = 127; nn[to * 4 + 2] = 0;
        f[to * 4] = pack(Math.hypot(x - record.x, z - record.z) / reach, 0); f[to * 4 + 1] = pack(byWall(x, z), 1); f[to * 4 + 2] = 0; f[to * 4 + 3] = pack(-2, 3);
        h[to * 2] = h[to * 2 + 1] = 0;
        v++;
      }
    }
    for (let q = 0; q < cells.length; q++) record.carpet.push(cells[q]);
    record.carpetTo = v;
    return v;
  }

  // the slot of a blast made over in one go, mesh by mesh, so that the part of one that is taken away can be blanked at once
  const byte = v => Math.round(v * 127);
  function write(record, taken, meshes, carpet) {
    taken.sort((a, b) => source[a] - source[b]);
    const base = record.slot * TRIS * 3, p = P.array, nn = Nn.array, f = F.array, h = G.array;
    uniforms.uGround.value[record.slot] = record.centre.y - record.y;      // the ground there: heights above it for lamps, wet and holes
    let v = spread(record, carpet); record.sources.length = 0;
    for (const i of taken) {
      const k = i * STRIDE, corners = clip(k), q = scratch[0], mesh_ = meshes[source[i]];
      let part = record.sources[record.sources.length - 1];
      if (part?.mesh !== mesh_) { record.sources.push(part = { mesh: mesh_, from: v, to: v }); if (!listened.has(mesh_)) { listened.add(mesh_); mesh_.addEventListener('towergeometrychanged', changed); } }
      if (v + (corners - 2) * 3 > TRIS * 3) break;      // the carpet shares the room of the slot
      for (let t = 1; t + 1 < corners; t++) for (let j = 0; j < 3; j++) {
        const c = (j === 0 ? 0 : j === 1 ? t : t + 1) * 5, b = q[c + 3], d = q[c + 4], a = 1 - b - d, to = base + v;
        p[to * 3] = q[c] + C[k + 9] * PROUD; p[to * 3 + 1] = q[c + 1] + C[k + 10] * PROUD; p[to * 3 + 2] = q[c + 2] + C[k + 11] * PROUD;
        nn[to * 4] = byte(C[k + 9]); nn[to * 4 + 1] = byte(C[k + 10]); nn[to * 4 + 2] = byte(C[k + 11]);
        f[to * 4] = pack(C[k + 12] * a + C[k + 14] * b + C[k + 16] * d, 0); f[to * 4 + 1] = pack(C[k + 13] * a + C[k + 15] * b + C[k + 17] * d, 1); f[to * 4 + 2] = pack(C[k + 18], 2); f[to * 4 + 3] = pack(C[k + 19], 3);
        h[to * 2] = C[k + 20]; h[to * 2 + 1] = C[k + 21];
        v++;
      }
      part.to = v;
    }
    p.fill(0, (base + v) * 3, (base + TRIS * 3) * 3);
    record.tris = v / 3;
    uniforms.uBlast.value[record.slot].set(record.centre.x, record.centre.y, record.centre.z, record.r);
    hole(record);
    upload(record.slot); bounds();
  }

  // the widest hole opened by or near the blast, for the plaster that comes off round it
  function hole(record) {
    const H = uniforms.uHole.value[record.slot], c = record.centre; let best = 0; H.set(0, 0, 0, 0);
    const offer = (x, y, z, r) => { if (r > best && Math.hypot(x - c.x, y - c.y, z - c.z) < record.r + r) { best = r; H.set(x, y, z, r); } };
    for (const n of ctx.curated?.niches || []) offer(n.x, n.y, n.z, n.r || 1);
    const store = ctx.breach?.store;
    for (const id of record.surfaces) {
      const S = store?.get?.(id); if (!S?.a || !S?.b) continue;
      const a = S.a, b = S.b, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      for (const o of store.openings?.(id) || []) {
        if (!o.polygon?.length || o.door) continue;
        let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const [u, y] of o.polygon) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const k = (u0 + u1) / 2 / len, x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k;
        offer(x, (y0 + y1) / 2 + height(x, z), z, (u1 - u0 + y1 - y0) / 4);
      }
    }
  }

  // ---- what changes near a blast
  const near = (r, x, z, reach) => Math.hypot(r.x - x, r.z - z) < r.r + reach;
  function surfaces(ids, f) {
    const store = ctx.breach?.store;
    for (const id of ids || []) {
      const S = store?.get?.(id); if (!S) continue;
      let x, z, reach;
      if (S.a && S.b) { x = (S.a[0] + S.b[0]) / 2; z = (S.a[1] + S.b[1]) / 2; reach = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]) / 2; }
      else if (Number.isFinite(S.x0)) { x = (S.x0 + S.x1) / 2; z = (S.z0 + S.z1) / 2; reach = Math.hypot(S.x1 - S.x0, S.z1 - S.z0) / 2; }
      else continue;
      for (let i = records.length - 1; i >= 0; i--) if (near(records[i], x, z, reach)) f(records[i], id);
    }
  }
  // the floor changed (a slab opened, a crater dug): what lies on it is laid again, never left hanging
  function relay(r) { if (r.carpetTo) { blank(r, r.carpetFrom, r.carpetTo); r.carpetTo = r.carpetFrom; r.carpet.length = 0; } redo(r); }
  let slabs = false, dug = 0;
  function floors() {
    const spaces = ctx.breach?.spaces;
    if (!slabs && spaces?.onSlabChange) { slabs = true; spaces.onSlabChange(ev => { const q = ev?.slab; if (!q) return; for (const r of records) if (!Number.isFinite(q.x0) || r.x > q.x0 - r.r && r.x < q.x1 + r.r && r.z > q.z0 - r.r && r.z < q.z1 + r.r) relay(r); }); }
    const list = ctx.craters?.list; if (!list) return;
    let n = 0; for (let i = 0; i < list.length; i++) n += 1 + (list[i].impacts || 0) * 64;
    if (n === dug) return;
    dug = n;
    for (const r of records) for (let i = 0; i < r.carpet.length; i += 3) if (ctx.craters.broken?.(r.carpet[i], r.carpet[i + 1], CELL / 2)) { relay(r); break; }
  }
  // one blast in turn: is each of its cells still on its floor? (whatever changed it)
  let turn = 0;
  function stillThere() {
    if (!records.length || !ctx.geo?.floor) return;
    const r = records[turn++ % records.length], a = r.carpet;
    for (let i = 0; i < a.length; i += 3) if (Math.abs(floorAt(a[i], a[i + 1], a[i + 2] + .3) - a[i + 2]) > .08) { relay(r); return; }
  }
  let hooked = false, unhook = null;
  function hook() {
    const store = ctx.breach?.store; if (hooked || !store?.onChange) return;
    hooked = true;
    unhook = [store.onChange(ev => { if (ev?.type !== 'restore') surfaces(ev.ids, (r, id) => { r.surfaces.add(id); redo(r); }); }), store.onRestore(ids => surfaces(ids, r => remove(r)))];
  }
  ctx.curated?.watch?.((what, x, y, z) => {
    for (let i = records.length - 1; i >= 0; i--) { const r = records[i]; if (!near(r, x, z, 2)) continue; if (what === 'mend') remove(r); else redo(r); }
  });

  // what is still drawn of what each blast was copied from
  const drawn = o => { while (o && o.visible) { if (o === ctx.scene) return true; o = o.parent; } return false; };
  function check() {
    for (const r of records) for (const s of r.sources) if (!s.gone && !drawn(s.mesh)) { s.gone = true; blank(r, s.from, s.to); redo(r); }
  }

  let job = null, clock = 0;
  function update(dt = 0) {
    if (!records.length) return;
    hook(); room(); floors();
    uniforms.uBrick.value = quality() > 0 ? 1 : 0;
    uniforms.uWet.value = ctx.weather?.wet || 0;
    if ((clock += dt) >= .5) { clock = 0; check(); stillThere(); }
    if (!job) { const r = records.find(o => o.dirty); if (!r) return; r.dirty = false; job = { record: r, steps: build(r) }; }
    const t0 = performance.now(), mine = job;
    do if (mine.steps.next().done) { if (job === mine) job = null; return; } while (job === mine && performance.now() - t0 < BUDGET);
  }

  // marks on what is no longer there (the towers that fall); (x, y, z) flat
  function unscar(gone) { for (let i = records.length - 1; i >= 0; i--) { const r = records[i]; if (gone(r.x, r.y, r.z)) remove(r); } }
  const mend = far => { for (let i = records.length - 1; i >= 0; i--) if (far(records[i].x, records[i].z)) remove(records[i]); };
  (ctx.menders ||= []).push(mend);
  const clear = () => { while (records.length) remove(records[records.length - 1]); };

  if (ctx.defer && ctx.renderer) deferBoot(ctx, 4300, () => {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 4], ['aFace', 4], ['aFace2', 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(size * 3), size));
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; return prewarm(ctx, m).finally(() => g.dispose());
  });
  room();

  return {
    add, update, unscar, remove, clear, mend, mesh, material, uniforms, records,
    get pending() { return !!job || records.some(r => r.dirty); },
    get triangles() { return records.reduce((s, r) => s + r.tris, 0); },
  };
}
