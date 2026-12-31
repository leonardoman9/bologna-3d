// «Superfici PBR»: real materials on walls, roofs and streets. Photographed textures (textures/pbr, CC0 from ambientCG) give the
// painted colours of the city their grain, their relief under the sun, a soft sheen and the dark of the joints.
// The colour of a house or a street stays the one the shaders paint: a texture only says how each point differs from its
// own average. A material takes part by calling surfaced(shader) and, where it has worked out its colour, one of:
//   sfPut(layer, uv, dx, dy, amount, relief, bump)   uv in repeats of the texture, dx / dy its screen derivatives
// Normals are built from the same uv, so walls, floors and roofs need no tangents of their own.
// The two arrays are also stored as mipmapped KTX2/Basis (textures/pbr/surfaces_a.ktx2, surfaces_b.ktx2) so the GPU
// keeps them compressed (about a quarter of the RGBA8 memory); if KTX2 or a file is unavailable the WebP set is used.
import * as THREE from 'three';
import { KTX2Loader } from '../vendor/ktx2/loaders/KTX2Loader.js';

// order = index in the texture arrays; metres = the width of ground or wall one repeat covers
export const LAYERS = ['plaster', 'brick', 'roof', 'setts', 'pebbles', 'stone', 'asphalt', 'grass', 'gravel', 'patches', 'wood'];
export const SF = Object.fromEntries(LAYERS.map((n, i) => [n.toUpperCase(), i]));
const SIZE = 1024;

const blank = () => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * LAYERS.length).fill(128), 1, 1, LAYERS.length); t.needsUpdate = true; return t; };
// One object for every material: filling in .value later reaches all of them. clone() returns itself (three copies uniforms)
const shared = value => ({ value });
export const uniforms = { sfA: shared(blank()), sfB: shared(blank()), sfOn: shared(0), sfMean: shared(LAYERS.map(() => new THREE.Vector4(.5, .5, .5, .8))) };

const srgb = v => { const c = v / 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
const image = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url + ': ' + r.status); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };

const isArray = t => !!t?.isCompressedArrayTexture && t.image?.width === SIZE && t.image?.height === SIZE && t.image?.depth === LAYERS.length && Array.isArray(t.mipmaps) && t.mipmaps.length > 1;
const validMeans = meta => !!meta && meta.size === SIZE
  && Array.isArray(meta.layers) && meta.layers.length === LAYERS.length && meta.layers.every((name, i) => name === LAYERS[i])
  && Array.isArray(meta.means) && meta.means.length === LAYERS.length && meta.means.every(m => Array.isArray(m) && m.length === 4 && m.every(Number.isFinite));

// Loads the two compressed arrays with a local KTX2Loader and Basis transcoder (vendor/ktx2). Returns null instead
// of throwing on any problem (no WebAssembly, no compressed texture format, missing or invalid file) so the WebP set
// can take over silently.
async function loadCompressed(renderer, base) {
  if (typeof WebAssembly === 'undefined' || typeof Worker === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function' || !renderer?.extensions) return null;
  const loader = new KTX2Loader();
  let started = false, a = null, b = null, keep = false;
  try {
    loader.detectSupport(renderer);
    const c = loader.workerConfig || {};
    // both arrays carry alpha (height / occlusion), so ETC1 alone cannot hold them
    if (!(c.dxtSupported || c.bptcSupported || c.etc2Supported || c.astcSupported || c.pvrtcSupported)) return null;
    started = true;
    const [ra, rb, rm] = await Promise.allSettled([
      loader.loadAsync(`${base}surfaces_a.ktx2`),
      loader.loadAsync(`${base}surfaces_b.ktx2`),
      fetch(`${base}means.json`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }),
    ]);
    if (ra.status !== 'fulfilled' || rb.status !== 'fulfilled' || rm.status !== 'fulfilled') return null;
    a = ra.value; b = rb.value;
    if (!isArray(a) || !isArray(b) || !validMeans(rm.value)) return null;
    keep = true;
    return { a, b, means: rm.value.means };
  } catch {
    return null;
  } finally {
    // KTX2Loader.init() increments its shared active-loader count only once it starts the transcoder
    if (started && loader.transcoderPending) { try { loader.dispose(); } catch {} }
    if (!keep) { try { a?.dispose?.(); b?.dispose?.(); } catch {} }
  }
}

let loading = null;
export function loadSurfaces(renderer, base = 'textures/pbr/') {
  return loading ||= (async () => {
    const n = LAYERS.length;
    const finish = (t, space) => { t.colorSpace = space; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
    const packed = await loadCompressed(renderer, base);
    if (packed) {
      packed.means.forEach((m, l) => uniforms.sfMean.value[l].set(m[0], m[1], m[2], m[3]));
      packed.a.generateMipmaps = packed.b.generateMipmaps = false;
      uniforms.sfA.value = finish(packed.a, THREE.SRGBColorSpace); uniforms.sfB.value = finish(packed.b, THREE.NoColorSpace);
      return;
    }
    const A = new Uint8Array(SIZE * SIZE * 4 * n), B = new Uint8Array(SIZE * SIZE * 4 * n);
    const canvas = new OffscreenCanvas(SIZE, SIZE), g = canvas.getContext('2d', { willReadFrequently: true });
    const read = bitmap => { g.setTransform(1, 0, 0, -1, 0, SIZE); g.drawImage(bitmap, 0, 0, SIZE, SIZE); bitmap.close(); return g.getImageData(0, 0, SIZE, SIZE).data; };      // upside down: v grows upwards
    const all = await Promise.all(LAYERS.map(name => Promise.all(['c', 'n', 'o'].map(k => image(`${base}${name}_${k}.webp`)))));
    for (let l = 0; l < n; l++) {
      const c = read(all[l][0]), nrm = read(all[l][1]), orh = read(all[l][2]), at = l * SIZE * SIZE * 4, mean = [0, 0, 0];
      let rough = 0;
      for (let i = 0; i < c.length; i += 4) {
        A[at + i] = c[i]; A[at + i + 1] = c[i + 1]; A[at + i + 2] = c[i + 2]; A[at + i + 3] = orh[i + 2];      // alpha: height
        B[at + i] = nrm[i]; B[at + i + 1] = nrm[i + 1]; B[at + i + 2] = orh[i + 1]; B[at + i + 3] = orh[i];      // normal xy, roughness, occlusion
        rough += orh[i + 1];
        if (!(i & 60)) { mean[0] += srgb(c[i]); mean[1] += srgb(c[i + 1]); mean[2] += srgb(c[i + 2]); }
      }
      const m = c.length / 64; uniforms.sfMean.value[l].set(mean[0] / m, mean[1] / m, mean[2] / m, rough / (c.length / 4) / 255);
      await new Promise(r => setTimeout(r, 0));
    }
    const make = (data, space) => { const t = new THREE.DataArrayTexture(data, SIZE, SIZE, n); t.generateMipmaps = true; return finish(t, space); };
    uniforms.sfA.value = make(A, THREE.SRGBColorSpace); uniforms.sfB.value = make(B, THREE.NoColorSpace);
  })().catch(e => { loading = null; throw e; });
}

const DECL = `
uniform highp sampler2DArray sfA, sfB; uniform float sfOn; uniform vec4 sfMean[${LAYERS.length}];
vec2 sfSlope = vec2(0.); float sfAO = 1., sfGloss = 0., sfRough = 1., sfBump = 0.;      // sfBump: height in metres a material's own drawing has (joints, cobbles)
 vec2 sfDx = vec2(1., 0.), sfDy = vec2(0., 1.);
vec3 sfPut(float layer, vec2 uv, vec2 dx, vec2 dy, float amount, float relief, float bump);
`;
const PARS = `
// amount: how much of the texture's colour variation shows; relief: strength of normal and occlusion; bump: how far
// apart the joints sit (metres of parallax in uv units), 0 = flat
vec3 sfPut(float layer, vec2 uv, vec2 dx, vec2 dy, float amount, float relief, float bump) {
  if (sfOn < .5) return vec3(1.);
  int l = int(layer);
  if (bump > 0.) {      // parallax: walk the view ray down to the height of the surface
    float near = 1. - smoothstep(7., 12., length(vViewPosition));
    if (near > 0.) {
      vec3 p0 = dFdx(-vViewPosition), p1 = dFdy(-vViewPosition), N = normalize(vNormal), a = cross(p1, N), b = cross(N, p0), T = a*dx.x + b*dy.x, B = a*dx.y + b*dy.y, V = normalize(vViewPosition);
      vec3 v = vec3(dot(V, normalize(T)), dot(V, normalize(B)), dot(V, N));
      vec2 step_ = -v.xy/max(v.z, .3)*bump*near/4.;
      float depth = 0., h = 1. - textureGrad(sfA, vec3(uv, layer), dx, dy).a, was = h;
      for (int i = 0; i < 4 && depth < h; i++) { uv += step_; depth += .25; was = h; h = 1. - textureGrad(sfA, vec3(uv, layer), dx, dy).a; }
      uv -= step_*clamp((depth - h)/max(depth - h + was - (depth - .25), 1e-4), 0., 1.);
    }
  }
  vec4 c = textureGrad(sfA, vec3(uv, layer), dx, dy), n = textureGrad(sfB, vec3(uv, layer), dx, dy), m = sfMean[l];
  vec2 s = (n.rg*2. - 1.) * relief;
  sfSlope = s; sfDx = dx; sfDy = dy;
  float occ = mix(1., n.a, (l == ${SF.BRICK} ? .68 : .5)*min(relief, 1.));      // the mortar of the bricks sits deeper
  sfAO = occ; sfRough = n.b; sfGloss = 1.;
  vec3 tone = clamp(c.rgb / max(m.rgb, vec3(.01)), 0., 2.4);
  // Under one's feet the picture is stretched thin: the same stone again, five times finer, only where a pixel can show it
  if (l == ${SF.STONE} || l == ${SF.ASPHALT}) { float close = 1. - smoothstep(.0012, .0045, max(length(dx), length(dy)));
    if (close > 0.) { vec3 at = vec3(uv.yx*5.3 + .37, layer); vec4 f = textureGrad(sfA, at, dx.yx*5.3, dy.yx*5.3); tone *= mix(vec3(1.), clamp(f.rgb / max(m.rgb, vec3(.01)), .4, 1.7), close*.75); sfSlope += (textureGrad(sfB, at, dx.yx*5.3, dy.yx*5.3).gr*2. - 1.)*relief*close*.8; } }
  return mix(vec3(1.), tone, amount);
}
`;
// The frame of the uv on the surface comes from screen derivatives (as three does without tangents)
const NORMAL = `
if (sfOn > .5) {      // the slope of the drawn pattern (three's bump mapping, without a map)
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  normal = normalize(abs(det)*normal - sign(det)*(dFdx(sfBump)*r1 + dFdy(sfBump)*r2));
}
if (sfOn > .5 && sfGloss > 0.) {
  vec3 p0 = dFdx(-vViewPosition), p1 = dFdy(-vViewPosition), N = normal, a = cross(p1, N), b = cross(N, p0);
  vec3 T = a*sfDx.x + b*sfDy.x, B = a*sfDx.y + b*sfDy.y; float det = max(dot(T, T), dot(B, B)); float k = det == 0. ? 0. : inversesqrt(det);
  normal = normalize(N + T*(sfSlope.x*k) + B*(sfSlope.y*k));
}
`;
// After the lights: the joints keep less of the sky, and the sun (and by night the lamps) leave a sheen
const LIGHT = `
if (sfOn > .5) {
  reflectedLight.indirectDiffuse *= sfAO; reflectedLight.directDiffuse *= .35 + .65*sfAO;
  #if NUM_DIR_LIGHTS > 0
  float sunUp = smoothstep(.6, 1.8, dot(directionalLights[0].color, vec3(.333)));      // only the sun: under the lamps it burnt the paving white
  if (sfGloss > 0. && sunUp > 0.) {
    vec3 V = normalize(vViewPosition), L = directionalLights[0].direction, H = normalize(L + V);
    float shine = exp2(9.*(1. - sfRough) + 1.), D = pow(saturate(dot(normal, H)), shine)*(shine + 2.)/8.;
    float F = .035 + .965*pow(1. - saturate(dot(V, H)), 5.);
    vec3 lit = min(reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.04)) * PI, vec3(4.));      // the light that really arrives, shadows included
    reflectedLight.indirectDiffuse += D*F*sfGloss*sunUp*lit;
  }
  #endif
}
`;
// Call at the END of onBeforeCompile, after the material's own replacements (its functions may then read sfOn)
export function surfaced(s) {
  Object.assign(s.uniforms, uniforms);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\n' + DECL)
    .replace('void main() {', PARS + 'void main() {')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + LIGHT);
}

// For the plain painted walls some places build with their own material: the same surface, laid by position
export function surfacePlain(m, layer, metres = 2.6, amount = 1, relief = 1) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSfP, vSfN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSfP = position; vSfN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSfP, vSfN;').replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 a = abs(vSfN); vec2 p = a.y > .7 ? vSfP.xz : a.z > a.x ? vec2(vSfP.x, vSfP.y) : vec2(vSfP.z, vSfP.y);
  diffuseColor.rgb *= sfPut(${layer}., p/${metres.toFixed(2)}, dFdx(p)/${metres.toFixed(2)}, dFdy(p)/${metres.toFixed(2)}, ${amount.toFixed(2)}, ${relief.toFixed(2)}, 0.); }`);
    surfaced(s);
  };
  m.customProgramCacheKey = () => key.call(m) + 'sf' + layer + metres + amount;
  return m;
}
