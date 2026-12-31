// Craters on the external continuous ground (layers/weapons.js): roads, squares, pavements, car parks, lawns, parks,
// dirt paths. The ground of the city is a few huge flat meshes laid on the hills, far too coarse to be dented, so a
// crater is a local height field on a 12.5 cm grid (flat coordinates: lib/terrain.js lifts the bowl like the rest of
// the city). The flat ground is not drawn inside the hole (one shared data mask, tested by every ground material, the
// depth-only copy included), and the bowl mesh is built from the same field. Wholly overlapping or touching impacts
// fuse into one field; damage accumulates with a saturating depth, so a second hit deepens the first and a lateral hit
// extends it. geo.floor, geo.vfloor and geo.floorFor follow the animated field, so walkers, the crowd and vehicles
// really drop into it. Covered portico/passage floors, closed buildings, bridges/decks, raised paving outdoors and
// underground floors are excluded; the soot halo is trimmed at forbidden supports. A flat step of a few centimetres (the
// Crescentone) is ground too: the bowl starts from its height.
// Indoors (a room broken open, geo.holes, or a place one walks into, geo.walkIn) the floor digs like the street, at its
// own height (`base`): whatever draws that floor is cut by the same mask, in a thin band round the base, so floor and
// ground open and close together with the crater. Such a crater is filled again with the rest of the damage (ctx.menders).
import * as THREE from 'three';
import { prewarm, deferBoot } from './prewarm.js';
import { inPoly } from './geo.js';
import { GROUND } from './crater-ground.js';
import { createSurfaces } from './crater-surface.js';
import { chipPile } from './debris-pieces.js';
import { destructionOn } from './damage-switch.js';
import { noise, NOISE_SCALE, SOOT as SKIN } from './damage-skin.js';

const MAX = 24, LUMPS = 48, SLABS = 16, FORM = .30;             // active fields, debris (of which paving slabs) per field, formation s
const DEPTH = .34;                                  // single-impact centre depth as a share of the radius
const CELL = .125, INV_CELL = 8;                    // height-field step in metres (1 / CELL is exact)
const OUT = 1.3, SOOT_OUT = 1.65, WOBBLE_MAX = 1.18;
const RF = 1.66;                                    // field half-size as a share of the radius (covers soot too)
const CAP_MULT = 1.5;                               // saturated depth = CAP_MULT * single-impact centre depth
const RIM = .095, RIM_CAP = .18;                    // raised rim height and its saturation cap
const SOOT_Y = .012, LIP = .03;                        // LIP: how far under the floor the closed side of the lip goes
const RAISE = .12;                                    // the highest flat paving that still counts as ground
const ROOM_MIN = .6, ROOM_MAX = 2.2, ROOM_TOP = 1.6;  // indoors: smallest and largest radius, the highest floor that digs
const FLAT = .15, BAND_LO = .06, BAND_HI = .15;       // indoors: unevenness allowed; what counts as the floor round the base
const smooth = t => t * t * (3 - 2 * t);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const R = Math.random;                              // only for the cosmetic dust puffs

// ---- deterministic noise (no Math.random in the field): the same impact always digs the same crater
function seedOf(x, z, r) {
  let h = Math.imul(Math.round(x * 1000), 73856093) ^ Math.imul(Math.round(z * 1000), 19349663) ^ Math.imul(Math.round(r * 1000), 83492791);
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
const angleOf = seed => (seed % 6283) / 1000;
function ihash(ix, iz, s) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = ihash(ix, iz, s), b = ihash(ix + 1, iz, s), c = ihash(ix, iz + 1, s), d = ihash(ix + 1, iz + 1, s);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
const fbm = (x, z, s) => .55 * vnoise(x, z, s) + .3 * vnoise(x * 2.03 + 7.1, z * 2.03 - 3.3, s + 17) + .15 * vnoise(x * 4.11 - 2.2, z * 4.11 + 5.4, s + 31);
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// ragged outline, bounded by WOBBLE_MAX: harmonic shape plus deterministic value noise
function outline(a, s, seed) {
  let w = 1 + .09 * Math.sin(3 * a + s) + .06 * Math.sin(7 * a + s * 2.7);
  const c = Math.cos(a), n = Math.sin(a), k1 = seed & 255, k2 = (seed >>> 8) & 255;
  w += .035 * (vnoise(c * 2.7 + k1, n * 2.7 + k2, seed) - .5);
  w += .02 * (vnoise(c * 7.3 - (seed & 127), n * 7.3 + ((seed >>> 7) & 127), seed + 17) - .5);
  return w;
}

export function createCraters(ctx) {
  const { geo, scene } = ctx, list = [], forming = [];

  // ---- shared shader mask: a compact R8 DataTexture atlas with only the active fields, sampled by world xz.
  // One discard statement (the existing clipping point) in every ground material, the sunken depth copy and the soot.
  const uniforms = {
    uCr: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },     // x0, z0, cols, rows
    uCrA: { value: Array.from({ length: MAX }, () => new THREE.Vector3()) },   // atlas texel offset, base height
    uCrN: { value: 0 },
    tCrater: { value: null },
  };
  let atlasTex = null, atlasData = new Uint8Array(1);
  function setAtlasTexture(data, w, h) {
    const old = atlasTex;
    const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
    t.clone = () => t;                              // share one texture between the default uniforms of each material
    atlasTex = t; uniforms.tCrater.value = t; if (old && old !== t) old.dispose();
  }
  setAtlasTexture(atlasData, 1, 1);

  // top: for materials that draw more than the ground (walls of the places), only what lies that low is cut away.
  // floor: for what draws the floors indoors, only what lies at the height of the crater's own floor
  function holes(m, top, floor = false) {
    if (!m || m.userData.holes) return; m.userData.holes = true;
    const low = top !== undefined || floor;
    const old = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = function (s, r) {
      old.call(this, s, r); Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vCr;${low ? ' varying float vCrY;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec4 cw = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  cw = instanceMatrix * cw;
#endif
  cw = modelMatrix * cw; vCr = cw.xz;${low ? ' vCrY = cw.y;' : ''} }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vCr;${low ? ' varying float vCrY;' : ''} uniform vec4 uCr[${MAX}]; uniform vec3 uCrA[${MAX}]; uniform int uCrN; uniform highp sampler2D tCrater;`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>

#ifndef NO_HOLES
${low && !floor ? `if (vCrY > -.06 && vCrY < ${top.toFixed(3)}) ` : ''}for (int i = 0; i < ${MAX}; i++) { if (i >= uCrN) break; vec4 c = uCr[i]; vec2 q = (vCr - c.xy) * ${INV_CELL.toFixed(1)};
  ivec2 ix = ivec2(floor(q));
  if (ix.x < 0 || ix.y < 0 || ix.x >= int(c.z + .5) || ix.y >= int(c.w + .5)) continue;
${floor ? `  if (vCrY < uCrA[i].z - ${BAND_LO.toFixed(3)} || vCrY > uCrA[i].z + ${BAND_HI.toFixed(3)}) continue;\n` : ''}  ivec2 at = ivec2(int(uCrA[i].x + .5), int(uCrA[i].y + .5)) + ix;
  if (texelFetch(tCrater, at, 0).r > .5) discard; }
#endif
`);
    };
    m.customProgramCacheKey = () => 'crater ' + (floor ? 'floor' : low ? top : '') + key;
    m.needsUpdate = true;
  }

  // ---- colours and the bowl material (the terrain's height hook is already installed on Material.prototype)
  // The bowl keeps, per vertex: the colour of the paving there (sooted as much as the halo around it, so the two meet
  // without a seam), what lies under it (aSub) and how far down the excavation goes (aZ, 0 at the edge, 1 at the centre).
  // The layers are cut in the fragment shader with noise: the broken edge does not follow the 12.5 cm cells.
  const surfaces = createSurfaces(ctx);
  const NOISE = `varying vec3 vSoil;
float crh(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float crn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(crh(i), crh(i+vec2(1,0)), f.x), mix(crh(i+vec2(0,1)), crh(i+vec2(1,1)), f.x), f.y); }
// thin broken lines in the paving; they fade out where they would be thinner than a pixel
float crk(vec2 p){ vec2 q = p*1.7 + vec2(crn(p*2.3), crn(p*2.3+7.))*1.3; float v = crn(q)-.5, w = fwidth(v)+1e-5, px = length(fwidth(p)); return smoothstep(1.5, .3, abs(v)/w) * smoothstep(.45, .7, crn(p*.9+19.)) * clamp(1.4-px*22., 0., 1.); }`;
  const bowlMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  bowlMat.onBeforeCompile = function (s, r) {
    THREE.Material.prototype.onBeforeCompile.call(this, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSub; attribute float aZ; varying vec3 vSoil, vSub; varying float vZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil = position; vSub = aSub; vZ = aZ;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSub; varying float vZ;
${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 p = vSoil.xz + vec2(vSoil.y * .43, -vSoil.y * .31); float px = length(fwidth(vSoil.xz));
  // grain finer than a pixel turns into its mean instead of flickering
  float grain = mix(crn(p*31.), .5, clamp(px*40.-.4, 0., 1.)), clod = mix(crn(p*9.), .5, clamp(px*12.-.4, 0., 1.)), big = crn(p*2.3+7.);
  float z = vZ + ((crn(p*6.5+3.)-.5)*.22 + (mix(crn(p*17.), .5, clamp(px*22.-.4, 0., 1.))-.5)*.12) * smoothstep(0., .08, vZ), w = fwidth(z)+.006;
  float cut = smoothstep(.13-w, .13+w, z);
  vec3 soil = mix(vSub, vec3(.15, .082, .038), .7), c = diffuseColor.rgb;
  c = mix(c, vSub*.42, cut);                                  // the broken thickness of the paving
  c = mix(c, vSub, smoothstep(.2-w, .2+w, z));                // bed and rubble
  c = mix(c, soil, smoothstep(.4-w, .5+w, z));
  c = mix(c, soil*.42, smoothstep(.7, 1.05, z));
  float stone = mix(smoothstep(.8, .86, crn(p*24.+19.)), .08, clamp(px*30.-.4, 0., 1.)) * smoothstep(.2, .3, z);
  c = mix(c, vSub*(.7+.7*grain), stone);
  c *= mix(.83 + .2*clod + .14*grain, .55 + .42*clod + .36*grain*grain*1.3 + .3*big, cut);
  c = mix(c, vec3(.03, .026, .022), crk(vSoil.xz) * .7 * (1.-cut));
  diffuseColor.rgb = c; }`);
  };
  bowlMat.customProgramCacheKey = () => 'craterBowl';
  const SOOT = new THREE.Color().setRGB(.022, .019, .016), EARTH = new THREE.Color().setRGB(.14, .088, .05), col = new THREE.Color();
  const PALE = new THREE.Color().setRGB(.55, .5, .42);      // fresh splinters of paving and stone
  // Soot and cracks: transparent over the untouched paving, depth-write off, cut by the same mask so one never sees the
  // sky through a neighbouring hole
  const sootMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  sootMat.onBeforeCompile = function (s, r) {
    THREE.Material.prototype.onBeforeCompile.call(this, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoil;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
{ float k = crk(vSoil.xz) * smoothstep(.02, .2, diffuseColor.a); diffuseColor.a = max(diffuseColor.a, k * .7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .026, .022), k); }`);
  };
  sootMat.customProgramCacheKey = () => 'craterSoot';
  holes(sootMat);

  // ---- pooled debris (paving slabs and earth around the rims): one instanced mesh for every field
  // a box knocked out of true: angular like a broken slab, a clod when turned about; 12 triangles
  const lumpGeo = (() => { const g = new THREE.BoxGeometry(1.8, 1.8, 1.8).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 4 : 0);
      p.setXYZ(i, x * (.62 + .48 * ihash(k, 1, 5)), y * (.7 + .4 * ihash(k, 2, 5)), z * (.62 + .48 * ihash(k, 3, 5))); }
    g.computeVertexNormals(); return g; })();
  const lumpMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const lumps = new THREE.InstancedMesh(lumpGeo, lumpMat, MAX * LUMPS), o = new THREE.Object3D();
  o.rotation.order = 'YXZ';      // turn to the radius first, then tip the slab
  const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
  lumps.count = 0; lumps.frustumCulled = false; lumps.receiveShadow = true; lumps.visible = false; lumps.setColorAt(0, SOOT); lumps.matrixAutoUpdate = false; lumps.updateMatrix(); scene.add(lumps);

  // ---- loose chips in the bowl and round it (no physics, see SmallDebris.rest): more on a quicker computer
  const chips = chipPile(ctx), CHIPS = [12, 26, 44];
  chips.mesh.setColorAt(0, SOOT);      // the shader is prepared with instance colours
  // the floor there once the crater has formed
  const finalFloor = c => (x, z) => rise(c, x, z) + sampleIn(c, c.rim, x, z) - sampleIn(c, c.exc, x, z);
  function strew(c, x, z, r, s, seed, sootOk) {
    const floor = finalFloor(c), rand = rng(seed ^ Math.imul(c.impacts, 40503) ^ 977);
    chips.settle(c.x0 + (c.cols - 1) * CELL * .5, c.z0 + (c.rows - 1) * CELL * .5, Math.hypot(c.cols, c.rows) * CELL * .5, floor);      // the older ones go down with the new hole
    for (let n = 0, count = CHIPS[ctx.quality] ?? CHIPS[2]; n < count; n++) {
      // half slid to the foot of the bowl sides, half thrown just past the lip
      // one in four is a pale splinter flung further out
      const inside = n % 2 === 0, flung = n % 4 === 1, a = rand() * 6.283, t = inside ? .35 + rand() * .6 : (flung ? 1.45 : 1.02) + rand() * rand() * (flung ? .8 : .55), size = .35 + rand() * rand() * 1.1;
      const px = x + Math.cos(a) * r * outline(a, s, seed) * t, pz = z + Math.sin(a) * r * outline(a, s, seed) * t;
      if (sootOk && !sootOk(px, pz)) continue;
      const pal = surfaces.at(px, pz);
      col.copy(!inside || rand() < .3 ? pal.top : pal.sub).multiplyScalar(.85 + rand() * .45);
      if (flung) col.lerp(PALE, .55);
      chips.rest(px, floor(px, pz) + size * .03, pz, size, col, c);
    }
    chips.bound();
  }

  // ---- height-field helpers
  function sampleIn(g, arr, x, z) {
    const u = (x - g.x0) * INV_CELL, v = (z - g.z0) * INV_CELL;
    if (u < -1e-7 || v < -1e-7 || u > g.cols - 1 + 1e-7 || v > g.rows - 1 + 1e-7) return 0;
    let i = Math.floor(u), j = Math.floor(v);
    if (i >= g.cols) i = g.cols - 1; if (j >= g.rows) j = g.rows - 1;
    let fx = u - i, fz = v - j;
    if (fx < 1e-7) fx = 0; else if (fx > 1 - 1e-7) { i = Math.min(g.cols - 1, i + 1); fx = 0; }
    if (fz < 1e-7) fz = 0; else if (fz > 1 - 1e-7) { j = Math.min(g.rows - 1, j + 1); fz = 0; }
    const i1 = i < g.cols - 1 ? i + 1 : i, j1 = j < g.rows - 1 ? j + 1 : j;
    const a = arr[j * g.cols + i], b = arr[j * g.cols + i1], c = arr[j1 * g.cols + i], d = arr[j1 * g.cols + i1];
    if (!fx && !fz) return a;
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
  }
  const nodeX = (c, i) => c.x0 + i * CELL, nodeZ = (c, j) => c.z0 + j * CELL;

  function emptyFields(cols, rows) {
    const n = cols * rows;
    return { cols, rows, exc: new Float32Array(n), cap: new Float32Array(n), rim: new Float32Array(n), mask: new Uint8Array(n),
      soot: new Uint8Array(n), ray: new Uint8Array(n), blk: new Uint8Array(n), curH: new Float32Array(n), startH: new Float32Array(n) };
  }
  // fresh field: phase-aligned so the first impact centre is exactly a node (tests/centre precision)
  function layoutGrid(x, z, r) {
    const Rg = r * RF + CELL, i0 = Math.floor(-Rg * INV_CELL), i1 = Math.ceil(Rg * INV_CELL), j0 = Math.floor(-Rg * INV_CELL), j1 = Math.ceil(Rg * INV_CELL);
    const G = emptyFields(i1 - i0 + 1, j1 - j0 + 1);
    G.x0 = x + i0 * CELL; G.z0 = z + j0 * CELL;
    return G;
  }
  // extend an existing grid keeping its nodes: old cells are copied verbatim (only new/absorbed cells are touched)
  function extendGrid(c, absorbed, x, z, r) {
    const Rg = r * RF + CELL, cx1 = c.x0 + (c.cols - 1) * CELL, cz1 = c.z0 + (c.rows - 1) * CELL;
    let minX = Math.min(c.x0, x - Rg), maxX = Math.max(cx1, x + Rg), minZ = Math.min(c.z0, z - Rg), maxZ = Math.max(cz1, z + Rg);
    for (const o of absorbed) {
      const ox1 = o.x0 + (o.cols - 1) * CELL, oz1 = o.z0 + (o.rows - 1) * CELL;
      if (o.x0 < minX) minX = o.x0; if (ox1 > maxX) maxX = ox1; if (o.z0 < minZ) minZ = o.z0; if (oz1 > maxZ) maxZ = oz1;
    }
    const left = Math.max(0, Math.ceil((c.x0 - minX) * INV_CELL - 1e-9)), right = Math.max(0, Math.ceil((maxX - cx1) * INV_CELL - 1e-9));
    const down = Math.max(0, Math.ceil((c.z0 - minZ) * INV_CELL - 1e-9)), up = Math.max(0, Math.ceil((maxZ - cz1) * INV_CELL - 1e-9));
    const cols = c.cols + left + right, rows = c.rows + down + up, G = emptyFields(cols, rows);
    G.x0 = c.x0 - left * CELL; G.z0 = c.z0 - down * CELL;
    for (let j = 0; j < c.rows; j++) {
      const sj = j * c.cols, dj = (j + down) * cols + left;
      G.exc.set(c.exc.subarray(sj, sj + c.cols), dj); G.cap.set(c.cap.subarray(sj, sj + c.cols), dj);
      G.rim.set(c.rim.subarray(sj, sj + c.cols), dj); G.mask.set(c.mask.subarray(sj, sj + c.cols), dj);
      G.soot.set(c.soot.subarray(sj, sj + c.cols), dj); G.blk.set(c.blk.subarray(sj, sj + c.cols), dj); G.ray.set(c.ray.subarray(sj, sj + c.cols), dj); G.curH.set(c.curH.subarray(sj, sj + c.cols), dj);
    }
    for (const o of absorbed) resampleInto(G, o);
    return G;
  }
  function resampleInto(g, o) {
    const x1 = o.x0 + (o.cols - 1) * CELL, z1 = o.z0 + (o.rows - 1) * CELL;
    let i0 = Math.max(0, Math.ceil((o.x0 - g.x0) * INV_CELL - 1e-6)), i1 = Math.min(g.cols - 1, Math.floor((x1 - g.x0) * INV_CELL + 1e-6));
    let j0 = Math.max(0, Math.ceil((o.z0 - g.z0) * INV_CELL - 1e-6)), j1 = Math.min(g.rows - 1, Math.floor((z1 - g.z0) * INV_CELL + 1e-6));
    if (i1 < i0 || j1 < j0) return;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * g.cols + i, wx = g.x0 + i * CELL, wz = g.z0 + j * CELL;
      const m = sampleIn(o, o.mask, wx, wz); if (m > 127.5) g.mask[k] = 255;
      const st = sampleIn(o, o.soot, wx, wz); if (st > g.soot[k]) g.soot[k] = st;
      const ry = sampleIn(o, o.ray, wx, wz); if (ry > g.ray[k]) g.ray[k] = ry;
      if (sampleIn(o, o.blk, wx, wz) > 127.5) g.blk[k] = 1;
      const e = sampleIn(o, o.exc, wx, wz), cp = sampleIn(o, o.cap, wx, wz);
      if (e > 0) {
        if (g.exc[k] <= 0) { g.exc[k] = e; g.cap[k] = cp; }
        else { const Cc = Math.max(g.cap[k], cp, g.exc[k], e); const a1 = clamp(g.exc[k] / Cc, 0, 1), a2 = clamp(e / Cc, 0, 1); g.exc[k] = Cc * (1 - (1 - a1) * (1 - a2)); g.cap[k] = Cc; }
      }
      const rm = sampleIn(o, o.rim, wx, wz);
      if (rm > 0) { const q = Math.min(rm, RIM_CAP); g.rim[k] = g.rim[k] <= 0 ? q : RIM_CAP * (1 - (1 - g.rim[k] / RIM_CAP) * (1 - q / RIM_CAP)); }
      const h = sampleIn(o, o.curH, wx, wz);
      if (Math.abs(h) > Math.abs(g.curH[k])) g.curH[k] = h;
      else if (h && g.curH[k] && (h > 0) === (g.curH[k] > 0)) g.curH[k] += h;
    }
  }

  // Apply one impact to the target field, touching only the nodes inside its influence box.
  function applyHit(c, x, z, r, seed, sootOk) {
    const s = angleOf(seed), D = r * DEPTH, Rdef = r * OUT * WOBBLE_MAX + .02, Rsoot = r * SOOT_OUT;
    const Rb = Math.max(Rdef, Rsoot);
    const i0 = Math.max(0, Math.floor((x - Rb - c.x0) * INV_CELL)), i1 = Math.min(c.cols - 1, Math.ceil((x + Rb - c.x0) * INV_CELL));
    const j0 = Math.max(0, Math.floor((z - Rb - c.z0) * INV_CELL)), j1 = Math.min(c.rows - 1, Math.ceil((z + Rb - c.z0) * INV_CELL));
    for (let j = j0; j <= j1; j++) {
      const wz = c.z0 + j * CELL, dz = wz - z;
      for (let i = i0; i <= i1; i++) {
        const wx = c.x0 + i * CELL, dx = wx - x, d2 = dx * dx + dz * dz;
        if (d2 > Rb * Rb) continue;
        const dist = Math.sqrt(d2), k = j * c.cols + i;
        if (dist <= Rdef) {
          const a = Math.atan2(dz, dx), t = dist / (r * outline(a, s, seed));
          if (t < 1) {
            const eBase = D * (1 - t * t);
            const nf = fbm(dx * 1.7 + 13.7, dz * 1.7 - 5.3, seed) - .5;
            const eHit = Math.max(0, eBase * (1 + nf * .42 * Math.min(1, t * 3.5)));
            const capBase = CAP_MULT * eBase;
            if (eHit > 0) {
              const oldE = c.exc[k];
              if (oldE <= 0) { c.exc[k] = eHit; c.cap[k] = capBase; }
              else {
                const Cc = Math.max(c.cap[k], oldE, eHit), a1 = clamp(oldE / Cc, 0, 1), a2 = clamp(eHit / Cc, 0, 1);
                c.exc[k] = Cc * (1 - (1 - a1) * (1 - a2)); c.cap[k] = Cc;
              }
            }
            const nr = fbm(dx * 2.9 - 7.1, dz * 2.9 + 4.2, seed + 91) - .5;
            const uHit = RIM * Math.pow(t, 6) * Math.max(.55, 1 + nr * .32);
            if (uHit > 0) c.rim[k] = uHit;      // inside the hole the lip belongs to this bowl, not to an older rim
            c.mask[k] = 255;
          } else if (t < OUT && !c.mask[k]) {
            const tt = (t - 1) / (OUT - 1), fall = 1 - tt;
            const nr = fbm(dx * 2.4 + 7.9, dz * 2.4 - 2.1, seed + 43) - .5;
            const hn = fbm(dx * 5.2 - 3.3, dz * 5.2 + 8.2, seed + 77) - .5;
            const uHit = ((RIM - .012) * fall + .012) * Math.max(.35, 1 + nr * .55 + hn * .25);
            if (uHit > 0) {
              const oldR = c.rim[k], q = Math.min(uHit, RIM_CAP);
              c.rim[k] = oldR <= 0 ? q : RIM_CAP * (1 - (1 - Math.min(oldR, RIM_CAP) / RIM_CAP) * (1 - q / RIM_CAP));
            }
          }
        }
        if (dist <= Rsoot) {
          // The soot halo is cosmetic and can be trimmed at a forbidden support/obstacle without
          // blocking a valid bowl; remember blocked nodes so no soot cell spans into them.
          const ok = !sootOk || sootOk(wx, wz);
          if (!ok) c.blk[k] = 1;
          else if (dist > r * .82) {
            // soot with the ragged edge of the skin of the damage (lib/damage-skin.js), so ground and walls read as one blast
            const ts = dist / Rsoot * 1.22 + (noise(wx * NOISE_SCALE, wz * NOISE_SCALE) - .5) * SKIN.ragged, a = 1 - smooth(clamp((ts - .42) / .53, 0, 1));
            const v = Math.round(a * (.48 + .32 * fbm(dx * 2.6 + 3.1, dz * 2.6 - 8.4, seed + 5)) * 255);
            if (v > c.soot[k]) c.soot[k] = v;
            // rays of earth thrown out past the lip
            const t = dist / r, turn = Math.atan2(dz, dx), spoke = vnoise(Math.cos(turn) * 6.5 + 20, Math.sin(turn) * 6.5 + 20, seed + 9);
            const ray = Math.round(clamp((spoke - .6) * 5, 0, 1) * clamp((t - 1.02) * 5, 0, 1) * clamp((SOOT_OUT - t) * 3, 0, 1) * (.55 + .45 * vnoise(wx * 7, wz * 7, seed + 13)) * 255);
            if (ray > c.ray[k]) c.ray[k] = ray;
          }
        }
      }
    }
  }

  // ---- mesh built from the field (vertex 0 is the centre node while it is intact), animated by rescaling the current field
  // col: the paving there, sooted like the halo (alpha a over the ground looks the same); returns the palette
  function paving(c, k, x, z) {
    const pal = surfaces.at(x, z), tone = .86 + .28 * fbm(x * 1.9, z * 1.9, c.seed + 5);
    col.copy(pal.top).multiplyScalar(tone).lerp(SOOT, clamp(c.soot[k] / 255, 0, 1)).lerp(EARTH, c.ray[k] / 255 * .75);
    return pal;
  }
  function buildMesh(c) {
    const { cols, rows, curH } = c, n = cols * rows;
    const solidUsed = new Uint8Array(n), sootUsed = new Uint8Array(n), solidCells = [], sootCells = [];
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const k00 = j * cols + i, k10 = k00 + 1, k01 = k00 + cols, k11 = k01 + 1;
      // only the excavation replaces the paving: the lifted ring around it lets the ground show through the soot
      const m = c.mask[k00] | c.mask[k10] | c.mask[k01] | c.mask[k11];
      if (m || Math.max(c.exc[k00], c.exc[k10], c.exc[k01], c.exc[k11]) > .003) {
        solidCells.push(k00); solidUsed[k00] = solidUsed[k10] = solidUsed[k01] = solidUsed[k11] = 1;
      } else if (!(c.blk[k00] | c.blk[k10] | c.blk[k01] | c.blk[k11]) && (c.soot[k00] > 8 || c.soot[k10] > 8 || c.soot[k01] > 8 || c.soot[k11] > 8 || c.ray[k00] > 8 || c.ray[k10] > 8 || c.ray[k01] > 8 || c.ray[k11] > 8)) {
        sootCells.push(k00); sootUsed[k00] = sootUsed[k10] = sootUsed[k01] = sootUsed[k11] = 1;
      }
    }
    const pos = [], rgba = [], sub = [], deep = [], idx = [], vNode = [], vOff = [];
    surfaces.gather(c.x0, c.z0, c.x0 + (cols - 1) * CELL, c.z0 + (rows - 1) * CELL);
    const sMap = new Int32Array(n).fill(-1);
    const ck = c.cz * cols + c.cx;
    const addSolid = k => {
      const i = k % cols, j = (k - i) / cols;
      const base = rise(c, nodeX(c, i), nodeZ(c, j));
      sMap[k] = pos.length / 3; vNode.push(k); vOff.push(base);
      pos.push(nodeX(c, i), curH[k] + base, nodeZ(c, j));
      const pal = paving(c, k, nodeX(c, i), nodeZ(c, j)); rgba.push(col.r, col.g, col.b, 1);
      sub.push(pal.sub.r, pal.sub.g, pal.sub.b); deep.push(c.mask[k] || c.exc[k] > 0 ? clamp(c.exc[k] / Math.max(.001, c.D), 0, 1.5) : 0);
    };
    if (solidUsed[ck]) addSolid(ck);
    for (let k = 0; k < n; k++) if (solidUsed[k] && k !== ck) addSolid(k);
    for (let q = 0; q < solidCells.length; q++) {
      const k00 = solidCells[q], k10 = k00 + 1, k01 = k00 + cols, k11 = k01 + 1;
      const a = sMap[k00], b = sMap[k10], d = sMap[k01], e = sMap[k11];
      idx.push(a, d, b, b, d, e);
    }
    // the lip stands above the floor it was cut from: closed down to it all round, or one sees under the floor there
    const solid = new Set(solidCells);
    const skirt = (a, b) => {
      const at = pos.length / 3;
      for (const k of [a, b]) {
        const v = sMap[k];
        for (const down of [false, true]) {
          vNode.push(down ? -1 : k); vOff.push(down ? vOff[v] - LIP : vOff[v]);
          pos.push(pos[v * 3], 0, pos[v * 3 + 2]);
          rgba.push(rgba[v * 4] * .45, rgba[v * 4 + 1] * .45, rgba[v * 4 + 2] * .45, 1); sub.push(sub[v * 3], sub[v * 3 + 1], sub[v * 3 + 2]); deep.push(0);
        }
      }
      idx.push(at, at + 1, at + 2, at + 2, at + 1, at + 3, at, at + 2, at + 1, at + 2, at + 3, at + 1);      // seen from both sides
    };
    for (let q = 0; q < solidCells.length; q++) {
      const k = solidCells[q], i = k % cols, j = (k - i) / cols;
      if (i === 0 || !solid.has(k - 1)) skirt(k, k + cols);
      if (i >= cols - 2 || !solid.has(k + 1)) skirt(k + 1, k + 1 + cols);
      if (j === 0 || !solid.has(k - cols)) skirt(k, k + 1);
      if (j >= rows - 2 || !solid.has(k + cols)) skirt(k + cols, k + cols + 1);
    }
    const solidCount = idx.length;
    const tMap = new Int32Array(n).fill(-1);
    for (let q = 0; q < sootCells.length; q++) {
      const k00 = sootCells[q];
      for (const k of [k00, k00 + 1, k00 + cols, k00 + cols + 1]) if (tMap[k] < 0) {
        const i = k % cols, j = (k - i) / cols;
        const base = rise(c, nodeX(c, i), nodeZ(c, j)) + SOOT_Y;
        tMap[k] = pos.length / 3; vNode.push(k); vOff.push(base);
        pos.push(nodeX(c, i), curH[k] + base, nodeZ(c, j));
        const earth = c.ray[k] * .75, black = c.soot[k]; col.copy(SOOT).lerp(EARTH, earth / (earth + black || 1));
        rgba.push(col.r, col.g, col.b, clamp(Math.max(black, earth) / 255, 0, 1)); sub.push(0, 0, 0); deep.push(0);
      }
    }
    for (let q = 0; q < sootCells.length; q++) {
      const k00 = sootCells[q], k10 = k00 + 1, k01 = k00 + cols, k11 = k01 + 1;
      const a = tMap[k00], b = tMap[k10], d = tMap[k01], e = tMap[k11];
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
    g.setAttribute('aSub', new THREE.Float32BufferAttribute(sub, 3)); g.setAttribute('aZ', new THREE.Float32BufferAttribute(deep, 1));
    g.setIndex(idx);
    // normals of the final shape are prepared once: the formation only rescales the height (as before)
    const P = g.attributes.position, vNodeA = Int32Array.from(vNode), vOffA = Float32Array.from(vOff);
    for (let v = 0; v < vNodeA.length; v++) { const n = vNodeA[v]; P.setY(v, (n < 0 ? 0 : c.rim[n] - c.exc[n]) + vOffA[v]); }      // vOff: the height of the paving there
    g.computeVertexNormals();
    for (let v = 0; v < vNodeA.length; v++) P.setY(v, (vNodeA[v] < 0 ? 0 : curH[vNodeA[v]]) + vOffA[v]);
    P.needsUpdate = true;
    g.addGroup(0, solidCount, 0); if (idx.length > solidCount) g.addGroup(solidCount, idx.length - solidCount, 1);
    // bounding sphere wide enough for the full target depth while the bowl is still sinking
    let minY = 0, maxY = 0; for (let k = 0; k < n; k++) { const h = c.rim[k] - c.exc[k]; if (h < minY) minY = h; if (h > maxY) maxY = h; }
    maxY += RAISE; if (c.indoor) { minY += c.base; maxY += c.base; }
    const sx = (cols - 1) * CELL * .5, sz = (rows - 1) * CELL * .5, sy = (maxY - minY) * .5;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.x0 + sx, (maxY + minY) * .5, c.z0 + sz), Math.sqrt(sx * sx + sz * sz + sy * sy) + .25);
    if (c.mesh) { scene.remove(c.mesh); c.mesh.geometry.dispose(); }
    const m = new THREE.Mesh(g, [bowlMat, sootMat]); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    scene.add(m); c.mesh = m; c.pos = g.attributes.position;
    c.vNode = vNodeA; c.vOff = vOffA;
  }

  // ---- atlas: only active fields are packed; inactive ones take no texture space
  function rebuildAtlas() {
    const active = list;
    if (!active.length) { uniforms.uCrN.value = 0; return; }
    let maxCols = 0, total = 0;
    for (const c of active) { if (c.cols > maxCols) maxCols = c.cols; total += c.cols * c.rows; }
    let W = Math.max(64, maxCols, Math.ceil(Math.sqrt(total * 1.5))); W = (W + 3) & ~3;
    let x = 0, y = 0, rowH = 0;
    for (const c of active) {
      if (x + c.cols > W && x > 0) { x = 0; y += rowH; rowH = 0; }
      c.ax = x; c.ay = y; x += c.cols; if (c.rows > rowH) rowH = c.rows;
    }
    const H = Math.max(1, y + rowH);
    atlasData = new Uint8Array(W * H);
    for (const c of active) for (let j = 0; j < c.rows; j++) atlasData.set(c.mask.subarray(j * c.cols, (j + 1) * c.cols), (c.ay + j) * W + c.ax);
    if (!atlasTex || atlasTex.image.width !== W || atlasTex.image.height !== H) setAtlasTexture(atlasData, W, H);
    else { atlasTex.image.data = atlasData; atlasTex.needsUpdate = true; }
    active.forEach((c, i) => { uniforms.uCr.value[i].set(c.x0, c.z0, c.cols, c.rows); uniforms.uCrA.value[i].set(c.ax, c.ay, c.base || 0); });
    uniforms.uCrN.value = active.length;
  }

  // ---- debris
  function surfaceProfile(t, D) {
    if (t < 1) return -D * (1 - t * t) + RIM * Math.pow(t, 6);
    if (t < OUT) return ((RIM - .012) * (1 - (t - 1) / (OUT - 1)) + .012);
    return .012;
  }
  function clearLumps(slot) {
    for (let i = 0; i < LUMPS; i++) lumps.setMatrixAt(slot * LUMPS + i, ZERO_M);
    lumps.instanceMatrix.needsUpdate = true;
  }
  function writeLumps(c, k) {
    const slot = c.slot, fp = c.fp, fr = c.fr, fs = c.fs, s0 = c.s0;
    for (let i = 0; i < LUMPS; i++) {
      const q = i * 3, base = fs[q];
      if (!base) { lumps.setMatrixAt(slot * LUMPS + i, ZERO_M); continue; }
      const kk = s0[i] + (1 - s0[i]) * k;
      o.position.set(fp[q], fp[q + 1] * kk, fp[q + 2]);
      o.rotation.set(fr[q], fr[q + 1], fr[q + 2]);
      o.scale.set(fs[q] * kk, fs[q + 1] * kk, fs[q + 2] * kk);
      o.updateMatrix(); lumps.setMatrixAt(slot * LUMPS + i, o.matrix);
    }
    lumps.instanceMatrix.needsUpdate = true;
  }
  function scatter(c, slot, x, z, r, s, seed, D, prevK, sootOk) {
    if (!c.fp) { c.fp = new Float32Array(LUMPS * 3); c.fr = new Float32Array(LUMPS * 3); c.fs = new Float32Array(LUMPS * 3); c.s0 = new Float32Array(LUMPS); c.lumpNext = 0; }
    for (let i = 0; i < LUMPS; i++) if (c.fs[i * 3] > 0 && c.s0[i] < 1) c.s0[i] = c.s0[i] + (1 - c.s0[i]) * prevK;
    const first = c.impacts <= 1, count = first ? LUMPS : 14;
    const rand = rng(seed ^ Math.imul(c.impacts, 2654435761));
    surfaces.gather(x - r * 2, z - r * 2, x + r * 2, z + r * 2);
    for (let n = 0; n < count; n++) {
      const idx = first ? n : c.lumpNext; if (!first) c.lumpNext = (c.lumpNext + 1) % LUMPS;
      const slab = first ? idx < SLABS : n < 5, a = rand() * 6.283, t = slab ? .98 + rand() * .2 : first ? (idx < 34 ? 1 + rand() * .65 : rand() * .75) : 1.05 + rand() * .45;
      const fx = x + Math.cos(a) * r * outline(a, s, seed) * t, fz = z + Math.sin(a) * r * outline(a, s, seed) * t, pal = surfaces.at(fx, fz);
      // paving breaks into slabs, a lawn or gravel into thicker clods
      const size = slab ? (.15 + rand() * .2) * (pal.soft ? .65 : 1) : .035 + rand() * rand() * .13;
      const tip = slab ? .14 + rand() * .42 : 0, q = idx * 3;
      c.fp[q] = fx; c.fp[q + 1] = rise(c, fx, fz) + surfaceProfile(t, D) + size * (slab ? .1 + Math.sin(tip) * .35 : .3); c.fp[q + 2] = fz;
      if (slab) {      // the outer edge lifted, the inner one down into the hole
        c.fr[q] = (rand() - .5) * .3; c.fr[q + 1] = -a + (rand() - .5) * .5; c.fr[q + 2] = tip;
        c.fs[q] = size; c.fs[q + 1] = size * (pal.soft ? .42 : .2); c.fs[q + 2] = size * (.55 + rand() * .55);
      } else { c.fr[q] = rand() * 6.28; c.fr[q + 1] = rand() * 6.28; c.fr[q + 2] = rand() * 6.28; c.fs[q] = size; c.fs[q + 1] = size * (.5 + rand() * .4); c.fs[q + 2] = size * (.7 + rand() * .5); }
      c.s0[idx] = 0;
      if (slab) col.copy(pal.top).multiplyScalar(.82 + rand() * .36);
      else col.copy(rand() < .35 ? pal.top : pal.sub).multiplyScalar(.85 + rand() * .45);
      // No expelled slab or clod may be left hanging or inside a forbidden support/floor next to the rim.
      if (sootOk && !sootOk(fx, fz)) { c.fs[q] = 0; c.fs[q + 1] = 0; c.fs[q + 2] = 0; lumps.setMatrixAt(slot * LUMPS + idx, ZERO_M); continue; }
      lumps.setColorAt(slot * LUMPS + idx, col);
    }
    writeLumps(c, 0);
    lumps.instanceColor.needsUpdate = true; lumps.count = Math.max(lumps.count, (slot + 1) * LUMPS); lumps.visible = true;
  }

  // ---- collision height at a world point (flat metres; negative is the bowl, positive the raised rim)
  let lowest = null, highest = null;                  // the craters the last depth() came from
  function depth(x, z) {
    let low = 0, high = 0; lowest = highest = null;
    for (let i = 0; i < list.length; i++) {
      const c = list[i], x1 = c.x0 + (c.cols - 1) * CELL, z1 = c.z0 + (c.rows - 1) * CELL;
      if (x < c.x0 || x > x1 || z < c.z0 || z > z1) continue;
      const v = sampleIn(c, c.curH, x, z);
      if (v < low) { low = v; lowest = c; } else if (v > high) { high = v; highest = c; }
    }
    return low || high;
  }
  const floor0 = geo.floor, vfloor0 = geo.vfloor, floorFor0 = geo.floorFor;
  // the height of a low flat paving over the street (0 elsewhere): the bowl and its debris are drawn from there
  const raise = (x, z) => { const f = floor0?.(x, z) || 0; return f > 0 && f <= RAISE ? f : 0; };
  const rise = (c, x, z) => c.indoor ? c.base : raise(x, z);
  const sameFloor = (c, f) => f > c.base - FLAT && f < c.base + .2;
  // what `depth` found deforms the floor at height f only if it is its own
  const applies = (c, f, y, x, z) => c.indoor ? sameFloor(c, f) && (y === undefined || y < c.base + 1.5) : streetLevel(f, y, x, z);
  // craters only deform the street level and the floor they were dug in: never a storey floor, an upper slab, a bridge, a deep place or a raised paving
  function streetLevel(f, y, x, z) {
    if (f < -1.5 || f > 1.2) return false;
    if (y !== undefined && y > 1.5) return false;
    if (Math.abs(geo.roadFloor?.(x, z) || 0) > .02) return false;
    const s = geo.streetFloor?.(x, z);
    if (s !== undefined && (f < s - .25 || f > s + 1.0)) return false;
    return true;
  }
  // base floor wrappers may call geo.floor/vfloor dynamically: while they run, expose the base
  // surface only, then add the crater depth once (never twice on floorFor/vfloor).
  let rawFloor = 0;
  geo.floor = (x, z, y) => {
    const f = floor0?.(x, z, y) || 0;
    if (!list.length || rawFloor) return f;
    const d = depth(x, z);
    return d && applies(lowest || highest, f, y, x, z) ? f + d : f;
  };
  geo.vfloor = function (v, x, z) {
    let f; const prev = rawFloor;
    rawFloor = prev + 1; try { f = vfloor0.call(this, v, x, z); } finally { rawFloor = prev; }
    if (!list.length || v?.deep || f < -1.5 || f > ROOM_TOP) return f;
    const d = depth(x, z), c = lowest || highest;
    return d && (c.indoor ? sameFloor(c, f) : f <= .25) ? f + d : f;
  };
  if (floorFor0) geo.floorFor = (p, x, z) => {
    let f; const prev = rawFloor;
    rawFloor = prev + 1; try { f = floorFor0(p, x, z); } finally { rawFloor = prev; }
    if (!list.length || p?.deep || f < -1.5 || f > ROOM_TOP + .2 || (p?.lift !== undefined && p.lift > 1.5)) return f;
    const d = depth(x, z), c = lowest || highest;
    return d && (c.indoor ? sameFloor(c, f) : f <= 1.2) ? f + d : f;
  };

  let next = 0; const slots = Array(MAX).fill(null), freeSlots = [];
  function releaseArea(a, freeSlot) {
    if (!a) return;
    if (a.mesh) { scene.remove(a.mesh); a.mesh.geometry.dispose(); a.mesh = null; }
    chips.clearWhere(tag => tag === a);      // with the hole gone they would hang in the air
    const li = list.indexOf(a); if (li >= 0) list.splice(li, 1);
    const fi = forming.indexOf(a); if (fi >= 0) forming.splice(fi, 1);
    if (a.slot !== undefined && a.slot !== null) {
      if (slots[a.slot] === a) slots[a.slot] = null;
      clearLumps(a.slot);
      if (freeSlot && !freeSlots.includes(a.slot)) freeSlots.push(a.slot);
    }
  }
  function overlaps(c, x, z, r) {
    const R = r * OUT * WOBBLE_MAX, db = c.db; if (!db) return false;
    return x - R <= db.x1 && x + R >= db.x0 && z - R <= db.z1 && z + R >= db.z0;
  }
  function fits(c, x, z, r) {
    const R = r * RF + CELL, x1 = c.x0 + (c.cols - 1) * CELL, z1 = c.z0 + (c.rows - 1) * CELL;
    return x - R >= c.x0 && x + R <= x1 && z - R >= c.z0 && z + R <= z1;
  }

  // Only the fields still forming are updated; once complete they leave this list for good.
  function update(dt) {
    hookGround();
    if (restored) { restored = false; for (let i = list.length - 1; i >= 0; i--) if (list[i].indoor && !indoorAt(list[i].x, list[i].z)) release(list[i]); }
    if (!forming.length) return false;
    for (let i = forming.length - 1; i >= 0; i--) {
      const c = forming[i];
      c.t = Math.min(FORM, c.t + dt);
      const p = c.t / FORM, k = p >= 1 ? 1 : smooth(p);
      if (k !== c.k) {
        c.k = k;
        const cur = c.curH, st = c.startH, exc = c.exc, rim = c.rim;
        for (let n = 0; n < cur.length; n++) cur[n] = st[n] + ((rim[n] - exc[n]) - st[n]) * k;
        const P = c.pos, vn = c.vNode, vo = c.vOff;
        for (let v = 0; v < vn.length; v++) P.setY(v, (vn[v] < 0 ? 0 : cur[vn[v]]) + vo[v]);
        P.needsUpdate = true;
        writeLumps(c, k);
      }
      if (p >= 1) { forming.splice(i, 1); ctx.shadowsDirty = true; }
    }
    return forming.length > 0;
  }

  // ---- external terrain support ---------------------------------------------------------------
  // A crater may dig any continuous outdoor ground at local y = 0 (asphalt, squares, pavements, car
  // parks, lawns, parks, dirt paths), regardless of the road index. Structural supports are excluded:
  // covered portico/passage floors, building footprints/interiors, bridges/decks, raised paving,
  // storeys and underground voids. The terrain elevation (geo.height) is only added when drawing.
  const segDist = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1; let u = ((px - a[0]) * dx + (pz - a[1]) * dz) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u; return Math.hypot(px - a[0] - dx * u, pz - a[1] - dz * u); };
  function ringBoundaryDistance(x, z, ring) {
    let d = Infinity;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const q = segDist(x, z, ring[j], ring[i]); if (q < d) d = q; }
    return d;
  }
  function polyBoundaryDistance(x, z, poly) {
    let d = Infinity;
    for (let r = 0; r < poly.length; r++) { const ring = poly[r]; if (!ring || ring.length < 2) continue; const q = ringBoundaryDistance(x, z, ring); if (q < d) d = q; }
    return d;
  }
  const DEF_PAD = CELL * Math.SQRT2 + .02;      // cell corners of the bowl/rim mesh must not cross into an obstacle
  const defR = r => r * OUT * WOBBLE_MAX + DEF_PAD;
  const CONTACT_UP = .12;                        // contact above the local surface is a slab/bridge/mid-air hit
  // Optional real contact height/support passed by the bazooka: reject impacts above the terrain or on
  // a different support. Existing excavated depth is the current surface, so a second hit is accepted.
  function contactOk(x, z, contact, base = null) {
    if (contact === undefined || contact === null) return true;
    const o = typeof contact === 'object' ? contact : { y: contact };
    if (o.kind && /^(ceiling|floor|room|roof|slab|air|void|bridge|deck|balcony|storey)$/i.test(String(o.kind))) return false;
    if (o.y !== undefined) {
      if (!Number.isFinite(o.y)) return false;
      const surf = depth(x, z) + (base ?? raise(x, z));
      if (o.y > surf + CONTACT_UP && !(base !== null && o.y <= base + BAND_HI)) return false;
      if (o.y < surf - .75) return false;
    }
    return true;
  }
  // local obstacle pre-selection (building/portico/passage footprints): exact polygon distance to the
  // nearest footprint edge, free polygon lists for trimming soot/debris, computed ONCE per impact.
  function obstacleInfo(x, z, reach) {
    const grid = geo.solid; if (!grid) return { blocked: false, limit: Infinity, polys: [] };
    let raw = [];
    try {
      raw = typeof grid._near === 'function' ? grid._near(x, z, reach) : typeof grid.near === 'function' ? [...grid.near(x, z, reach)] : [];
    } catch { raw = []; }
    let limit = Infinity, blocked = false; const polys = [];
    for (let i = 0; i < raw.length; i++) {
      const b = raw[i]; if (!b || b.k === 'roof') continue;
      const group = [];
      if (b.p) group.push(b.p);
      if (b.gf) for (const list of [b.gf.g, b.gf.f, b.gf.q]) if (list) for (let k = 0; k < list.length; k++) if (list[k]) group.push(list[k]);
      for (let k = 0; k < group.length; k++) {
        const poly = group[k]; if (!poly || !poly.length) continue;
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (let r = 0; r < poly.length; r++) { const ring = poly[r]; for (let q = 0; q < ring.length; q++) { const p = ring[q]; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; } }
        polys.push({ poly, x0, z0, x1, z1 });
        if (inPoly(x, z, poly)) blocked = true;
        const d = polyBoundaryDistance(x, z, poly); if (d < limit) limit = d;
      }
      if (blocked) break;
    }
    return { blocked, limit, polys };
  }
  function pointInPolys(x, z, polys) {
    for (let i = 0; i < polys.length; i++) { const q = polys[i]; if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue; if (inPoly(x, z, q.poly)) return true; }
    return false;
  }
  // Free outdoor ground at local y = 0 (or a flat step of at most RAISE): no raised deck/floor, no interior,
  // no storey/underground; strict tolerances so a low structural floor is never admitted as ground.
  function groundSupport(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const rf = geo.roadFloor?.(x, z) ?? 0;
    if (!Number.isFinite(rf) || Math.abs(rf) > .02) return false;
    const sf = geo.streetFloor?.(x, z);
    if (sf !== undefined && sf !== null && (!Number.isFinite(sf) || sf < -.04 || sf > RAISE)) return false;
    const f = floor0?.(x, z);
    if (f !== undefined && f !== null && (!Number.isFinite(f) || f < -.04 || f > RAISE)) return false;
    if (geo.indoors?.(x, z)) return false;
    // Harness stubs without a solid spatial index may expose inBuilding directly; in the game the
    // local polygon limit from obstacleInfo covers every building footprint without per-node scans.
    if (!geo.solid && geo.inBuilding?.(x, z)) return false;
    if (Array.isArray(geo.storeys)) for (let i = 0; i < geo.storeys.length; i++) {
      const st = geo.storeys[i]; if (!st || typeof st.has !== 'function' || !st.has(x, z)) continue;
      if (st.cut?.(x, z)) return false;
      if (typeof st.floor === 'function' && st.floor(x, z, 0) !== null) return false;
    }
    return true;
  }
  // ---- indoors -------------------------------------------------------------------------------
  const indoorAt = (x, z) => { if (geo.indoors?.(x, z)) return true; const h = geo.holes; if (h) for (let i = 0; i < h.length; i++) if (h[i](x, z)) return true; return false; };
  // under a portico or in a passage one is out of doors: those floors stay whole
  function portico(x, z) {
    for (const b of geo.solid?._near?.(x, z, 0) || []) if (b?.gf) for (const list of [b.gf.f, b.gf.q]) if (list) for (let k = 0; k < list.length; k++) if (list[k] && inPoly(x, z, list[k])) return true;
    return false;
  }
  // the floor with no crater in it
  function bare(x, z) { const prev = rawFloor; rawFloor = prev + 1; try { return geo.floor(x, z) || 0; } finally { rawFloor = prev; } }
  // Height of the indoor floor that can be dug here, or null. Places with floors of their own below the street (station,
  // cinema, Salaborsa) are not included.
  function roomFloor(x, z) {
    if (!indoorAt(x, z) || portico(x, z)) return null;
    const f = bare(x, z); if (!Number.isFinite(f) || f < -.05 || f > ROOM_TOP) return null;
    if (Array.isArray(geo.storeys)) for (let i = 0; i < geo.storeys.length; i++) {
      const st = geo.storeys[i]; if (!st || typeof st.has !== 'function' || !st.has(x, z)) continue;
      if (st.cut?.(x, z)) return null;
      const s = st.floor?.(x, z, f); if (s !== null && s !== undefined && s < -.2) return null;
    }
    return f;
  }
  // one point of an indoor bowl: the same floor, or (at street height, through a broken doorway) the ground outside
  function support(x, z, base) {
    if (base === null) return groundSupport(x, z);
    const f = roomFloor(x, z);
    return f !== null ? Math.abs(f - base) <= FLAT : base <= RAISE && groundSupport(x, z);
  }
  // how far the nearest wall or column of that floor is: nothing is dug under what stands on it
  function clearance(x, z, base) {
    let d = geo.wallDistance?.(x, z, 4, base + .5) ?? 4;
    const posts = geo.posts?._near?.(x, z, 4) || [];
    for (let i = 0; i < posts.length; i++) { const q = posts[i]; if (!q.off && q.r > .15) d = Math.min(d, Math.hypot(q.x - x, q.z - z) - q.r); }
    return d;
  }

  // What draws the floor here is cut by the mask: every plain mesh with something flat and wide at that height.
  const box = new THREE.Box3();
  function cutFloor(c) {
    const x0 = c.x0, z0 = c.z0, x1 = c.x0 + (c.cols - 1) * CELL, z1 = c.z0 + (c.rows - 1) * CELL;
    THREE.Object3D.prototype.updateMatrixWorld.call(scene);      // the hidden too (lib/matrix-sleep.js leaves them out)
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o === c.mesh || o === lumps || o === chips.mesh) return;
      const g = o.geometry; if (!g?.attributes?.position) return;
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      if (box.max.x < x0 || box.min.x > x1 || box.max.z < z0 || box.min.z > z1 || box.max.y < c.base - BAND_LO || box.min.y > c.base + BAND_HI) return;
      if (box.max.x - box.min.x < 1 || box.max.z - box.min.z < 1) return;      // a small thing, not a floor
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && !m.isShaderMaterial && !m.transparent) holes(m, undefined, true);
    });
  }
  // whether the floor drawn at (x, y, z), flat coordinates, has been taken away by a crater: nothing is hit there
  function cut(x, y, z) {
    for (let i = 0; i < list.length; i++) { const c = list[i];
      if (c.indoor && y > c.base - BAND_LO && y < c.base + BAND_HI && sampleIn(c, c.mask, x, z) > 127.5) return true; }
    return false;
  }
  // how much lower the finished floor is for what stands at height y there (0 or negative): loose things fall by it
  function dug(x, z, y) {
    let low = 0;
    for (let i = 0; i < list.length; i++) { const c = list[i]; if (!c.db || x < c.db.x0 || x > c.db.x1 || z < c.db.z0 || z > c.db.z1) continue;
      const base = rise(c, x, z); if (y < base - BAND_LO || y > base + .2) continue;
      const v = sampleIn(c, c.rim, x, z) - sampleIn(c, c.exc, x, z); if (v < low) low = v; }
    return low;
  }
  // filled again with the rest of the damage: far behind one's back, or when the room it was in is walled up
  function release(c) { releaseArea(c, true); rebuildAtlas(); ctx.shadowsDirty = true; }
  (ctx.menders ||= []).push(far => { for (let i = list.length - 1; i >= 0; i--) if (list[i].indoor && far(list[i].x, list[i].z)) release(list[i]); });
  let watched = null, restored = false;
  function watch() { const s = ctx.damageStore; if (s && s !== watched && s.onRestore) { watched = s; s.onRestore(() => { restored = true; }); } }

  // sampled footprint at 0.5 m plus the outer ring: covers the padded deformed disc without one query per 12.5 cm cell
  const VSTEP = .5;
  function diskOk(x, z, R, base = null) {
    if (!support(x, z, base)) return false;
    const n = Math.ceil(R / VSTEP), R2 = R * R;
    for (let j = -n; j <= n; j++) {
      const dz = j * VSTEP, rem = R2 - dz * dz; if (rem < 0) continue;
      const mi = Math.floor(Math.sqrt(rem) / VSTEP + 1e-9);
      for (let i = -mi; i <= mi; i++) {
        if (i === 0 && j === 0) continue;
        if (!support(x + i * VSTEP, z + dz, base)) return false;
      }
    }
    const ringN = Math.max(12, Math.ceil(2 * Math.PI * R / VSTEP));
    for (let k = 0; k < ringN; k++) {
      const a = k / ringN * Math.PI * 2;
      if (!support(x + Math.cos(a) * R, z + Math.sin(a) * R, base)) return false;
    }
    return true;
  }
  // an existing field fused into the new one keeps every deformed node valid on outdoor ground outside obstacles
  function fieldOk(c, polys, base = null) {
    const { cols, rows, mask, rim, exc } = c;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i; if (!(mask[k] || rim[k] > 0 || exc[k] > 0)) continue;
      const px = nodeX(c, i), pz = nodeZ(c, j);
      if (!support(px, pz, base) || (polys.length && pointInPolys(px, pz, polys))) return false;
    }
    return true;
  }
  // choose the largest valid radius <= asked: one local obstacle pass clamps the bowl to the max safe radius;
  // the padded deformed disc (ragged border+mesh cells) and every fused deformed field are validated without mutation.
  function choose(x, z, radius, contact) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(radius)) return null;
    const base = roomFloor(x, z);
    if (base !== null) return chooseRoom(x, z, radius, contact, base);
    if (!groundSupport(x, z)) return null;
    if (geo.inBuilding?.(x, z)) return null;
    if (!contactOk(x, z, contact)) return null;
    const wallR = (geo.wallDistance?.(x, z, 4) ?? 4) * .95;
    let maxR = Math.max(1.1, Math.min(radius, wallR));
    // obstacle search reach covers the new impact and any existing field it could fuse with
    let reach = Math.max(8, maxR * SOOT_OUT + 2);
    for (let i = 0; i < list.length; i++) if (overlaps(list[i], x, z, maxR)) {
      const q = list[i], dx = Math.max(Math.abs(x - q.x0), Math.abs(x - q.x1)), dz = Math.max(Math.abs(z - q.z0), Math.abs(z - q.z1));
      const d = Math.hypot(dx, dz) + 2; if (d > reach) reach = d;
    }
    const obs = obstacleInfo(x, z, reach);
    if (obs.blocked) return null;
    if (obs.limit !== Infinity) {
      let fit = (obs.limit - .03 - DEF_PAD) / (OUT * WOBBLE_MAX);
      while (fit > 0 && defR(fit) >= obs.limit - .03) fit -= .005;
      if (fit < 1.1 - 1e-6) return null;
      if (fit < maxR) maxR = fit;
    }
    const r = maxR;
    const hits = []; for (let i = 0; i < list.length; i++) if (overlaps(list[i], x, z, r)) hits.push(list[i]);
    if (!diskOk(x, z, defR(r))) return null;
    for (let i = 0; i < hits.length; i++) if (!fieldOk(hits[i], obs.polys)) return null;
    // The cosmetic soot halo and expelled debris are trimmed at forbidden supports instead of shrinking the bowl.
    const safeR = r * OUT * WOBBLE_MAX + .02, safe2 = safeR * safeR, polys = obs.polys;
    const sootOk = (px, pz) => {
      if (!Number.isFinite(px) || !Number.isFinite(pz)) return false;
      if (polys.length && pointInPolys(px, pz, polys)) return false;
      const dx = px - x, dz = pz - z;
      if (dx * dx + dz * dz <= safe2) return true;
      return groundSupport(px, pz);
    };
    return { r, hits, sootOk };
  }
  // indoors: as wide as the walls round allow, down to a small one
  function chooseRoom(x, z, radius, contact, base) {
    if (!contactOk(x, z, contact, base)) return null;
    const r = Math.min(radius, ROOM_MAX, (clearance(x, z, base) - CELL * 1.6) / WOBBLE_MAX);
    if (!(r >= ROOM_MIN)) return null;
    const hits = []; for (let i = 0; i < list.length; i++) if (overlaps(list[i], x, z, r)) hits.push(list[i]);
    if (hits.some(c => Math.abs((c.indoor ? c.base : 0) - base) > FLAT)) return null;      // never one bowl across two floors
    if (!diskOk(x, z, r * WOBBLE_MAX + CELL, base)) return null;
    for (let i = 0; i < hits.length; i++) if (!fieldOk(hits[i], [], base)) return null;
    return { r, hits, base, sootOk: (px, pz) => support(px, pz, base) };
  }
  function canMake(x, z, radius = 2.4, contact) { return !!choose(x, z, radius, contact); }

  // Returns the field touched (new or already there), or null where the ground cannot be broken
  function make(x, z, radius = 2.4, contact) {
    if (!destructionOn()) return null;
    const plan = choose(x, z, radius, contact); if (!plan) return null;
    hookGround();
    const r = plan.r, hits = plan.hits, sootOk = plan.sootOk;
    const seed = seedOf(x, z, r), s = angleOf(seed), D = r * DEPTH;
    let c, slot;
    if (hits.length) { c = hits[0]; slot = c.slot; }
    else {
      if (freeSlots.length) slot = freeSlots.pop();
      else { slot = next++ % MAX; const old = slots[slot]; if (old) releaseArea(old, false); }
      c = { x: 0, z: 0, r: 0, D: 0, s: 0, seed: 0, t: 0, k: 0, slot, impacts: 0 };
    }
    const oldAreas = hits.slice(), reuse = hits.length === 1 && fits(c, x, z, r);
    if (reuse) c.startH = c.curH.slice();
    else {
      const absorbed = hits.slice(1);
      const G = hits.length ? extendGrid(c, absorbed, x, z, r) : layoutGrid(x, z, r);
      c.x0 = G.x0; c.z0 = G.z0; c.cols = G.cols; c.rows = G.rows;
      c.exc = G.exc; c.cap = G.cap; c.rim = G.rim; c.mask = G.mask; c.soot = G.soot; c.ray = G.ray; c.blk = G.blk; c.curH = G.curH;
      for (const o of absorbed) releaseArea(o, true);
      c.startH = c.curH.slice();
    }
    const prevK = c.k;
    c.x = x; c.z = z; c.r = r; c.D = D; c.s = s; c.seed = seed; c.impacts++;
    const room = plan.base !== undefined;      // one field keeps the floor it was first dug in
    if (!hits.length) { c.indoor = room; c.base = room ? plan.base : 0; }
    else if (room && !c.indoor) { c.indoor = true; c.base = plan.base; }
    const Rd = r * OUT * WOBBLE_MAX;
    if (!c.db) c.db = { x0: x - Rd, x1: x + Rd, z0: z - Rd, z1: z + Rd };
    else {
      if (x - Rd < c.db.x0) c.db.x0 = x - Rd; if (x + Rd > c.db.x1) c.db.x1 = x + Rd;
      if (z - Rd < c.db.z0) c.db.z0 = z - Rd; if (z + Rd > c.db.z1) c.db.z1 = z + Rd;
      for (const o of oldAreas) if (o !== c && o.db) {
        if (o.db.x0 < c.db.x0) c.db.x0 = o.db.x0; if (o.db.x1 > c.db.x1) c.db.x1 = o.db.x1;
        if (o.db.z0 < c.db.z0) c.db.z0 = o.db.z0; if (o.db.z1 > c.db.z1) c.db.z1 = o.db.z1;
      }
    }
    c.cx = clamp(Math.round((x - c.x0) * INV_CELL), 0, c.cols - 1);
    c.cz = clamp(Math.round((z - c.z0) * INV_CELL), 0, c.rows - 1);
    applyHit(c, x, z, r, seed, sootOk);
    c.slot = slot; slots[slot] = c;
    c.t = 0; c.k = 0;
    scatter(c, slot, x, z, r, s, seed, D, prevK, sootOk);
    strew(c, x, z, r, s, seed, sootOk);
    buildMesh(c);
    if (!hits.length) list.push(c);
    if (forming.indexOf(c) < 0) forming.push(c);
    rebuildAtlas();
    if (c.indoor) { cutFloor(c); watch(); }
    ctx.indoorProps?.cratered?.(c.db);
    ctx.shadowsDirty = true;
    const fx = ctx.fx;
    if (fx?.smoke) for (let i = 0; i < 5; i++) { const a = R() * 6.28, dd = R() * r * .6; fx.smoke(x + Math.cos(a) * dd, .2 + R() * .3, z + Math.sin(a) * dd, Math.cos(a) * (.6 + R()), .3 + R() * .5, Math.sin(a) * (.6 + R()), .35 + R() * .35, 1.2 + R() * .8, 0x8a8078, .4, 1.8); }
    return c;
  }

  function at(x, z, m = 0) {
    for (let li = 0; li < list.length; li++) {
      const c = list[li], x1 = c.x0 + (c.cols - 1) * CELL, z1 = c.z0 + (c.rows - 1) * CELL;
      if (x < c.x0 - m || x > x1 + m || z < c.z0 - m || z > z1 + m) continue;
      const i0 = Math.max(0, Math.floor((x - m - c.x0) * INV_CELL)), i1 = Math.min(c.cols - 1, Math.ceil((x + m - c.x0) * INV_CELL));
      const j0 = Math.max(0, Math.floor((z - m - c.z0) * INV_CELL)), j1 = Math.min(c.rows - 1, Math.ceil((z + m - c.z0) * INV_CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * c.cols + i;
        if (c.mask[k] || c.soot[k] > 8 || c.ray[k] > 8 || Math.abs(c.rim[k] - c.exc[k]) > .004) return c;
      }
    }
    return undefined;
  }

  // is the floor itself broken there (hole or raised rim, not just soot): nothing lies flat on it
  function broken(x, z, m = 0) {
    for (let li = 0; li < list.length; li++) {
      const c = list[li], x1 = c.x0 + (c.cols - 1) * CELL, z1 = c.z0 + (c.rows - 1) * CELL;
      if (x < c.x0 - m || x > x1 + m || z < c.z0 - m || z > z1 + m) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (sampleIn(c, c.mask, x + dx * m, z + dz * m) > 127.5 || sampleIn(c, c.exc, x + dx * m, z + dz * m) > .004) return true;
    }
    return false;
  }

  holes(ctx.groundMaterial); holes(ctx.paintMaterial); holes(ctx.terrainDepth);
  // pavings and road paint of other layers, those made later too (a place opens when one comes near)
  let hooked = 0;
  function hookGround() { if (GROUND.size === hooked) return; hooked = GROUND.size; for (const [m, top] of GROUND) holes(m, top); }
  hookGround();
  // shaders made ready while nothing happens
  { const g = new THREE.Group(), geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 4)); geometry.setAttribute('aSub', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); geometry.setAttribute('aZ', new THREE.Float32BufferAttribute(new Float32Array(3), 1));
    g.add(new THREE.Mesh(geometry, bowlMat), new THREE.Mesh(geometry, sootMat));
    deferBoot(ctx, 4000, () => Promise.allSettled([prewarm(ctx, g).finally(() => geometry.dispose()), prewarm(ctx, lumps), prewarm(ctx, chips.mesh)])); }

  return { make, canMake, update, depth, dug, cut, broken, holes, list, forming, at, atlas: () => atlasTex };
}
