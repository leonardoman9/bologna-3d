import * as THREE from 'three';
import * as holes from './holes.js';
import { ramps, glsl as bridgeGlsl } from './bridge-plan.js';
import { glsl as stalingradoGlsl } from './stalingrado-plan.js';
import { level } from './shoah-plan.js';
import { level as autostazione } from './autostazione-plan.js';
import { level as stazione } from './station-plan.js';
// Real elevation for everything. main.js calls loadTerrain before any layer runs, because it changes the shader
// chunks that Three.js builds every material from: each vertex is then lifted by the height of the ground below it,
// so the other layers can keep working in flat coordinates (y = height above the local ground).
// The height is a grid of triangles, not a smooth surface: this is what lets the graphics card, the ground mesh and
// height() on the CPU agree exactly, so feet and wheels neither float nor sink.
const NONE = 4096;                           // attribute aGround: 0 = follow the ground; otherwise level of the building + 4096

export async function loadTerrain(ctx, base = 'data/') {
  const meta = await ctx.json('terrain'), r = await fetch(base + 'terrain.bin'); if (!r.ok) throw new Error('terrain.bin: ' + r.status);
  const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const unpack = (at, { w, h, q }) => {         // undo the prediction from the left, upper and upper-left neighbours
    const n = w * h, v = new Int16Array(n), o = new Float32Array(n);
    for (let i = 0; i < n; i++) { const z = b[at + i] | b[at + n + i] << 8, d = (z >> 1) ^ -(z & 1), l = i % w ? v[i-1] : 0, u = i >= w ? v[i-w] : 0, c = i % w && i >= w ? v[i-w-1] : 0; v[i] = l + u - c + d; o[i] = v[i] * q; }
    return o;
  };
  const F = { ...meta.fine }, C = { ...meta.far }; F.v = unpack(0, F); C.v = unpack(F.w * F.h * 2, C);
  const detail = await ctx.json('terrain-detail').catch(() => null);
  const L = detail ? { ...detail, v: Float32Array.from(detail.values, h => h * detail.q) } : null;
  if (L) { ramps(L); level(L); autostazione(L); stazione(L); }                           // the regional model has no bridges, and with this one it lost a ramp as well
  const T = new Terrain(F, C, L); T.meta = meta; patchShaders(T); patchCulling(T);
  ctx.geo.height = (x, z) => T.height(x, z); ctx.terrain = T; return T;
}

export class Terrain {
  constructor(F, C, L = null) {
    this.F = F; this.C = C; this.L = L; this.lift = 0;
    // One texel holds the four corners of a cell, so a vertex needs a single texture read. Fine grid on top, horizon below.
    const W = Math.max(F.w, L?.w || 0), H = F.h + C.h + (L?.h || 0), d = new Float32Array(W * H * 4);
    const grids = [[F, 0], [C, F.h]]; if (L) grids.push([L, F.h + C.h]);
    for (const [g, y] of grids) for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const a = Math.min(i + 1, g.w - 1), b = Math.min(j + 1, g.h - 1), k = ((y + j) * W + i) * 4; d[k] = g.v[j*g.w+i]; d[k+1] = g.v[j*g.w+a]; d[k+2] = g.v[b*g.w+i]; d[k+3] = g.v[b*g.w+a]; }
    const t = this.texture = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
    t.clone = () => t;                       // Three.js copies default uniforms for each material: share one texture instead
    // Lowest and highest ground in blocks of 8 x 8 cells, for culling
    const B = this.B = { w: Math.ceil((F.w - 1) / 8), h: Math.ceil((F.h - 1) / 8), s: F.s * 8 }; B.lo = new Float32Array(B.w * B.h).fill(1e9); B.hi = new Float32Array(B.w * B.h).fill(-1e9);
    for (let j = 0; j < F.h; j++) for (let i = 0; i < F.w; i++) { const v = F.v[j*F.w+i]; for (const a of i % 8 || !i ? [i >> 3] : [(i >> 3) - 1, i >> 3]) for (const q of j % 8 || !j ? [j >> 3] : [(j >> 3) - 1, j >> 3]) if (a < B.w && q < B.h) { const k = q * B.w + a; if (v < B.lo[k]) B.lo[k] = v; if (v > B.hi[k]) B.hi[k] = v; } }
  }
  local(x, z) { const g = this.L; return !!g && x >= g.x0 && z >= g.z0 && x < g.x0 + (g.w - 1) * g.s && z < g.z0 + (g.h - 1) * g.s; }
  height(x, z) {
    let g = this.local(x, z) ? this.L : this.F, u = (x - g.x0) / g.s, v = (z - g.z0) / g.s;
    if (!(u >= 0 && v >= 0 && u < g.w - 1 && v < g.h - 1)) { g = this.C; u = Math.max(0, Math.min(g.w - 1.001, (x - g.x0) / g.s)); v = Math.max(0, Math.min(g.h - 1.001, (z - g.z0) / g.s)); }
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * g.w + i, h = g.v, q = h[k+1], r = h[k+g.w];
    return a + b <= 1 ? h[k] + (q - h[k]) * a + (r - h[k]) * b : h[k+g.w+1] + (r - h[k+g.w+1]) * (1 - a) + (q - h[k+g.w+1]) * (1 - b);
  }
  // How far the ground may bend away from a straight line between neighbouring grid points
  bend(x, z, s = 25) { const h = 2 * this.height(x, z); return Math.abs(this.height(x + s, z) + this.height(x - s, z) - h) + Math.abs(this.height(x, z + s) + this.height(x, z - s) - h); }
  // Lowest and highest ground within r metres, written to out
  range(x, z, r, out) {
    const { F, B } = this; let lo = 1e9, hi = -1e9;
    if (r < 12) { lo = hi = this.height(x, z); lo -= r; hi += r; }
    else {
      const i0 = Math.floor((x - r - F.x0) / B.s), i1 = Math.floor((x + r - F.x0) / B.s), j0 = Math.floor((z - r - F.z0) / B.s), j1 = Math.floor((z + r - F.z0) / B.s);
      if (i0 < 0 || j0 < 0 || i1 >= B.w || j1 >= B.h) { lo = -120; hi = 1900; }
      else for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * B.w + i; if (B.lo[k] < lo) lo = B.lo[k]; if (B.hi[k] > hi) hi = B.hi[k]; }
    }
    const L = this.L; if (L && x + r >= L.x0 && x - r <= L.x0 + (L.w - 1) * L.s && z + r >= L.z0 && z - r <= L.z0 + (L.h - 1) * L.s) { lo -= 16; hi += 16; }
    out.lo = lo; out.hi = hi; return out;
  }
  // First ground point along a ray in real heights, or null
  hit(o, d, far = 30000) {
    let t = 0, last = 0; const gap = t => o.y + d.y * t - this.height(o.x + d.x * t, o.z + d.z * t);
    for (let g = gap(0); t < far; g = gap(t)) { if (g < 0) { let a = last, b = t; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; gap(m) < 0 ? b = m : a = m; } return b; } last = t; t += Math.max(4, Math.min(120, g * .5)); }
    return null;
  }
  // Meshes are flat in memory; this tests a ray (in real heights) against them as they are drawn. Returns the distance or null.
  pick(ray, meshes, max = 1e9) {
    const o = ray.origin, d = ray.direction, R = {}, c = new THREE.Vector3(), S = new THREE.Sphere(), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(); let best = max;
    for (const m of meshes) {
      const g = m.geometry, p = g.attributes.position, ix = g.index; if (!p || !ix) continue; if (!g.boundingSphere) g.computeBoundingSphere();
      S.copy(g.boundingSphere).applyMatrix4(m.matrixWorld); this.range(S.center.x, S.center.z, S.radius, R); S.center.y += (R.lo + R.hi) / 2; S.radius += (R.hi - R.lo) / 2; if (!ray.intersectSphere(S, c)) continue;
      const G = g.attributes.aGround, load = (v, i) => { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); v.y += G && G.getX(i) > 0 ? G.getX(i) - NONE : this.height(v.x, v.z); return v; };
      for (let i = 0; i < ix.count; i += 3) if (ray.intersectTriangle(load(A, ix.getX(i)), load(B, ix.getX(i+1)), load(D, ix.getX(i+2)), false, P)) best = Math.min(best, P.distanceTo(o));
    }
    return best < max ? best : null;
  }
  // Buildings: one level per building instead of one height per vertex, so floors and roofs stay level and walls upright.
  // Meshes mark their buildings with the attribute aAnchor (x, z of the building's centre). ox, oz: offset of the group.
  settle(group, ox = 0, oz = 0, level = false) {
    const L = []; group.traverse(o => { if (o.isMesh && o.geometry.attributes.aAnchor && !o.geometry.attributes.aGround) L.push(o); }); if (!L.length) return;
    const runs = [], recs = new Map(), V = new THREE.Vector3(), found = this.floors ||= new Map(), kindAt = (a, i) => Math.floor(a.getY(i) + .5);
    for (const o of L) {
      const g = o.geometry, an = g.attributes.aAnchor.array, n = an.length / 2;
      if (o.renderOrder < 0) { g.deleteAttribute('aAnchor'); continue; }                  // paving lies on the ground, whatever stands on it
      o.updateWorldMatrix(true, false); g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(n), 1));
      for (let s = 0, e; s < n; s = e) { const x = an[s*2], z = an[s*2+1]; for (e = s + 1; e < n && an[e*2] === x && an[e*2+1] === z;) e++; if (!x && !z) continue;
        const r = { o, s, e, x: x + ox, z: z + oz }, k = Math.round(r.x * 10) + ',' + Math.round(r.z * 10), I = g.attributes.aInfo; runs.push(r);
        r.rec = recs.get(k); if (!r.rec) recs.set(k, r.rec = { k, x: r.x, z: r.z, porch: false, runs: [] }); r.rec.runs.push(r);
        if (I && !r.rec.porch) for (let i = s; i < e; i += 4) { const q = kindAt(I, i); if (q === 2 || q === 12) { r.rec.porch = true; break; } } }
      g.deleteAttribute('aAnchor');
    }
    // One floor per building, shared by all its pieces, also those that arrive later
    for (const c of recs.values()) { const f = found.get(c.k); if (f && (f.porch || !c.porch)) c.f = f; else found.set(c.k, c.f = this.floor(c, level)); }
    for (const { o, s, e, rec: { f } } of runs) {
      if (f.bend) continue;                  // a long shape across a steep slope cannot be level: it follows the ground
      const g = o.geometry, p = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.aUv, I = g.attributes.aInfo, out = g.attributes.aGround.array, M = o.matrixWorld;
      for (let i = s; i < e; i++) {
        V.fromBufferAttribute(p, i).applyMatrix4(M); out[i] = NONE + f.l + f.gx * (V.x - f.x) + f.gz * (V.z - f.z);
        if (Math.abs(p.getY(i)) < .01 && Math.abs(nor.getY(i)) < .5 && V.y < .02) { p.setY(i, -f.drop); if (uv) uv.setY(i, -f.drop); }      // walls go down to the lowest ground around the house, and a little into it
      }
      // Awnings (kind 14, one quad at a time) and shop boards (the only textured pieces, 20 vertices each) vanish where the shop below has no door
      const size = I ? 4 : g.attributes.uv ? 20 : 0; if (size && !level) for (let i = s; i + size <= e; i += size) { if (I && kindAt(I, i) !== 14) continue;
        let x = 0, z = 0, y = 0; for (let j = i; j < i + size; j++) { V.fromBufferAttribute(p, j).applyMatrix4(M); x += V.x / size; z += V.z / size; y += out[j] / size; }
        if (Math.abs(this.height(x, z) - y + NONE) > .6) for (let j = i; j < i + size; j++) p.setXYZ(j, p.getX(i), p.getY(i), p.getZ(i)); }
    }
    for (const o of L) if (o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    if (found.size > 200000) found.clear();
  }
  // The floor of a building: a plane near the ground around its walls. In streets that rise gently the whole house follows the
  // street (up to 3 cm per metre, too little to see), so that doors stay at ground level; on real slopes it stands almost level.
  // Houses with a portico follow the street further, as real porticoes do, or people could not walk through them.
  floor(c, level) {
    const P = [], V = new THREE.Vector3(); let n = 0;
    const take = (r, i) => { V.fromBufferAttribute(r.o.geometry.attributes.position, i).applyMatrix4(r.o.matrixWorld); return V; };
    for (const r of c.runs) { const p = r.o.geometry.attributes.position, nor = r.o.geometry.attributes.normal; for (let i = r.s; i < r.e; i++) if (Math.abs(p.getY(i)) < .01 && Math.abs(nor.getY(i)) < .5 && take(r, i).y < .02) P.push(V.x - c.x, V.z - c.z, this.height(V.x, V.z)); }
    const walls = P.length > 0;
    if (!walls || c.porch) for (const r of c.runs) { const st = Math.max(1, Math.floor((r.e - r.s) / 60)); for (let i = r.s; i < r.e; i += st) { take(r, i); P.push(V.x - c.x, V.z - c.z, this.height(V.x, V.z)); } }
    let Q = P; if (c.porch) { Q = []; for (const r of c.runs) { const I = r.o.geometry.attributes.aInfo; if (I) for (let i = r.s; i < r.e; i++) if (Math.floor(I.getY(i) + .5) === 2) { take(r, i); Q.push(V.x - c.x, V.z - c.z, this.height(V.x, V.z)); } } if (Q.length < 12) Q = P; }      // the side with the arches decides
    n = Q.length / 3; let lo = 1e9, hi = -1e9, mx = 0, mz = 0, mh = 0; for (let i = 2; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } for (let i = 0; i < n; i++) { mx += Q[i*3] / n; mz += Q[i*3+1] / n; mh += Q[i*3+2] / n; }
    const f = { x: c.x, z: c.z, gx: 0, gz: 0, l: mh, drop: .15, porch: c.porch, bend: hi - lo > (walls ? 9 : 7) }; if (f.bend) return f;
    if (!level) {
      let xx = 1e-3, zz = 1e-3, xz = 0, xh = 0, zh = 0; for (let i = 0; i < n; i++) { const a = Q[i*3] - mx, b = Q[i*3+1] - mz, h = Q[i*3+2] - mh; xx += a*a; zz += b*b; xz += a*b; xh += a*h; zh += b*h; }
      const soft = (xx + zz) * .003; xx += soft; zz += soft;      // points on one straight front say nothing about the slope across it: then assume none
      const D = xx*zz - xz*xz; { f.gx = (xh*zz - zh*xz) / D; f.gz = (zh*xx - xh*xz) / D; const m = Math.hypot(f.gx, f.gz), cap = c.porch ? .12 : .03; if (m > cap) { f.gx *= cap / m; f.gz *= cap / m; } }
    }
    const rest = A => { const e = []; for (let i = 0; i < A.length; i += 3) e.push(A[i+2] - f.gx * A[i] - f.gz * A[i+1]); return e.sort((a, b) => a - b); }, q = rest(Q), e = rest(P);
    f.l = q[Math.floor(q.length * (c.porch ? .5 : .65))]; f.drop = Math.max(0, f.l - e[0]) + (e.at(-1) - e[0] > .3 ? .8 : .15); return f;
  }
  // Pieces that a layer adds to a finished tile later on (close-up porticoes, balconies, their paving)
  adopt(o) {
    this.settle(o); const flat = []; o.traverse(m => { if (m.isMesh && !m.isInstancedMesh && m.renderOrder < 0) flat.push(m); });
    for (const m of flat) { const it = drape(this, m.geometry); let r; while (!(r = it.next()).done); m.geometry = r.value[0]; }
  }
  // Just before drawing: camera, sun and sky move from flat to real heights; after drawing they go back
  before(ctx) {
    const { camera, scene } = ctx, p = camera.position; let up;
    if (ctx.mode === 'fly') up = this.lift; else up = this.height(p.x, p.z);
    this.saved = p.y; p.y += up; this.up = up; camera.updateMatrixWorld();
    if (!this.extra || (this.count = (this.count || 0) + 1) % 90 === 0) { this.extra = scene.children.filter(o => o.isMesh && (o.material.userData?.noTerrain || (o.material.isShaderMaterial && o.material.side === THREE.BackSide && !o.material.depthTest))); this.suns = scene.children.filter(o => o.isDirectionalLight && o.castShadow); }
    for (const o of this.extra) o.position.y += up;
    for (const l of this.suns) { const t = l.target.position, h = Math.abs(t.y) < 1e-6 ? this.height(t.x, t.z) : 0; l.userData.up = h; l.position.y += h; t.y += h; }
  }
  after(ctx) {
    for (const o of this.extra) o.position.y -= this.up; for (const l of this.suns) { l.position.y -= l.userData.up; l.target.position.y -= l.userData.up; if (Math.abs(l.target.position.y) < 1e-6) l.target.position.y = 0; }
    ctx.camera.position.y = this.saved; ctx.camera.updateMatrixWorld();
  }
}

const f = v => { const s = String(v); return /[.e]/.test(s) ? s : s + '.'; };
function patchShaders(T) {
  const { F, C, L } = T, K = THREE.ShaderChunk;
  // the ways blown through walls (lib/holes.js): where each point is before it is lifted, and a test for each pixel
  K.clipping_planes_pars_fragment += holes.pars;
  K.clipping_planes_fragment += holes.test;
  // "attribute" is a macro in vertex shaders only: this keeps the block out of fragment shaders, which share <common>
  K.common += `
#ifdef attribute
varying vec3 vBreach;
#endif
#if defined(attribute) && !defined(NO_TERRAIN)
#define TERRAIN
uniform highp sampler2D tTerrain;
attribute float aGround;
bool terrainDetail(vec2 p) { ${L ? `vec2 l = (p - vec2(${f(L.x0)}, ${f(L.z0)})) / ${f(L.s)}; return l.x >= 0. && l.y >= 0. && l.x < ${f(L.w - 1)} && l.y < ${f(L.h - 1)};` : 'return false;'} }
float terrainHeight(vec2 p) {
  vec2 q = (p - vec2(${f(F.x0)}, ${f(F.z0)})) / ${f(F.s)}; int row = 0;
  if (!(q.x >= 0. && q.y >= 0. && q.x < ${f(F.w - 1)} && q.y < ${f(F.h - 1)})) { q = clamp((p - vec2(${f(C.x0)}, ${f(C.z0)})) / ${f(C.s)}, vec2(0.), vec2(${f(C.w - 1.001)}, ${f(C.h - 1.001)})); row = ${F.h}; }
  ${L ? `if (terrainDetail(p)) { q = (p - vec2(${f(L.x0)}, ${f(L.z0)})) / ${f(L.s)}; row = ${F.h + C.h}; }` : ''}
  vec2 c = floor(q), f = q - c; highp vec4 h = texelFetch(tTerrain, ivec2(int(c.x), int(c.y) + row), 0);
  return f.x + f.y <= 1. ? h.x + (h.y - h.x)*f.x + (h.z - h.x)*f.y : h.w + (h.z - h.w)*(1. - f.x) + (h.y - h.w)*(1. - f.y);
}
${bridgeGlsl()}
${stalingradoGlsl()}
// Things that a layer has already tilted to the slope (cars) are lifted in one piece; everything else bends with the ground.
float terrainLift(mat4 m, vec3 w) {
  if (aGround > 0.) return aGround - ${NONE}.;
  vec3 u = m[1].xyz; float s = dot(u, u), t = dot(u.xz, u.xz);
  vec2 q = t > 1e-5*s && t < .5*s ? m[3].xz : w.xz;
#ifdef DRAPE
  q = w.xz;                                   // material.defines.DRAPE: stretched between two points (wires, stays): each end on its own ground
#endif
  float h = terrainHeight(q);
#ifdef ON_DECK
  h = max(h, bridgeDeck(q)) + stalingradoRise(q);   // material.defines.ON_DECK: lies on the road of a bridge, not on the tracks below
#endif
  return h;
}
#endif
`;
  const own = `mat4 tM = modelMatrix;
#ifdef USE_BATCHING
  tM = tM * batchingMatrix;
#endif
#ifdef USE_INSTANCING
  tM = tM * instanceMatrix;
#endif`;
  K.project_vertex = K.project_vertex.replace('gl_Position = projectionMatrix * mvPosition;', `
vBreach = vec3(1e9);
#ifdef TERRAIN
{ ${own}
  vBreach = (tM * vec4(transformed, 1.)).xyz;
  mvPosition.xyz += viewMatrix[1].xyz * terrainLift(tM, (tM * vec4(transformed, 1.)).xyz); }
#endif
gl_Position = projectionMatrix * mvPosition;`);
  K.worldpos_vertex = K.worldpos_vertex.replace(/#endif\s*$/, `
#ifdef TERRAIN
  { ${own}
    worldPosition.y += terrainLift(tM, worldPosition.xyz); }
#endif
#endif`);
  // Flat ground takes the light according to its slope
  K.defaultnormal_vertex += `
#ifdef TERRAIN
if (aGround == 0. && objectNormal.y > .98 && position.y < .3) { ${own}
  vec3 tW = (tM * vec4(position, 1.)).xyz; if (tM[1].y > .98*length(tM[1].xyz) && tW.y < .5) { const float e = 18.;
  transformedNormal = mat3(viewMatrix) * normalize(vec3(terrainHeight(tW.xz - vec2(e,0.)) - terrainHeight(tW.xz + vec2(e,0.)), 2.*e, terrainHeight(tW.xz - vec2(0.,e)) - terrainHeight(tW.xz + vec2(0.,e)))); } }
#endif
`;
  THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace('vec4 mvPosition = modelViewMatrix[ 3 ];', `vec4 mvPosition = modelViewMatrix[ 3 ];
#ifdef TERRAIN
  mvPosition.xyz += viewMatrix[1].xyz * terrainHeight(modelMatrix[3].xz);
#endif`);
  const u = T.uniform = { value: T.texture };
  const h = { value: holes.texture };
  for (const s of Object.values(THREE.ShaderLib)) { s.uniforms.tTerrain = u; s.uniforms.tHoles = h; }
  // Hand-written ShaderMaterials bring their own uniforms: add the height map just before they are compiled
  const M = THREE.Material.prototype, cache = M.customProgramCacheKey;
  M.onBeforeCompile = function (s) { s.uniforms.tTerrain = u; s.uniforms.tHoles = h; if (this.userData.noTerrain) s.vertexShader = '#define NO_TERRAIN\n' + s.vertexShader; };
  M.customProgramCacheKey = function () { return cache.call(this) + (this.userData.noTerrain ? 'flat' : ''); };
}
// Lowest and highest fixed level among the vertices of a geometry, and whether any of them follows the ground
function levels(g, a) {
  let l = g.userData.levels; if (l && l.a === a && l.v === a.version) return l;
  let lo = Infinity, hi = -Infinity, free = false; for (let i = 0; i < a.count; i++) { const v = a.getX(i); if (v > 0) { if (v - NONE < lo) lo = v - NONE; if (v - NONE > hi) hi = v - NONE; } else free = true; }
  return g.userData.levels = { a, v: a.version, lo, hi, free };
}
// Bounding spheres are flat too: raise them to the ground they stand on before testing them against the view
function patchCulling(T) {
  const S = new THREE.Sphere(), P = THREE.Frustum.prototype, flat = P.intersectsObject, R = {};
  P.intersectsObject = function (o) {
    if (o.material?.userData?.noTerrain) return flat.call(this, o);
    let s = o.boundingSphere; if (s === undefined) { s = o.geometry.boundingSphere; if (s === null) { o.geometry.computeBoundingSphere(); s = o.geometry.boundingSphere; } } else if (s === null) { o.computeBoundingSphere(); s = o.boundingSphere; }
    S.copy(s).applyMatrix4(o.matrixWorld); if (S.radius < 0) return false; const c = o._ground ||= { x: 1e9, z: 0, r: 0, y: 0, d: 0 };
    if (c.x !== S.center.x || c.z !== S.center.z || c.r !== S.radius) { c.x = S.center.x; c.z = S.center.z; c.r = S.radius; T.range(c.x, c.z, c.r, R); c.y = (R.lo + R.hi) / 2; c.d = (R.hi - R.lo) / 2 + 1; }
    let lo = c.y - c.d, hi = c.y + c.d; const G = o.geometry.attributes.aGround;      // what stands at a fixed level is not where the ground is
    if (G) { const l = levels(o.geometry, G); if (l.lo <= l.hi) { lo = l.free ? Math.min(lo, l.lo) : l.lo - 1; hi = l.free ? Math.max(hi, l.hi) : l.hi + 1; } }
    S.center.y += (lo + hi) / 2; S.radius += (hi - lo) / 2; return this.intersectsSphere(S);
  };
  const v = new THREE.Vector3(); P.intersectsSprite = function (o) { S.center.copy(v.setFromMatrixPosition(o.matrixWorld)); S.center.y += T.height(v.x, v.z); S.radius = 1.4 * o.scale.length(); return this.intersectsSphere(S); };
}

// ---- cutting flat shapes so that they lie on the ground
// Shapes are cut along the triangles of the height grid, so afterwards they lie exactly on the ground instead of crossing it.
// Cells that a shape covers completely become two plain triangles; only cells on its outline need real cutting. Where the
// ground is almost flat, cells of 50, 100 or 200 m do the same job. With size > 0 (a multiple of 200) the result is also cut
// into square blocks, which allows culling. A generator: it pauses often, so it can run between frames.
const BLOCK = 200, KEY = 8192;
function cellSize(T, bx, bz, tol) {          // largest cell that stays within tol metres of the real ground in this block
  const m = (T.cells ||= {})[tol] ||= new Map(), k = bx * KEY + bz; let s = m.get(k); if (s) return s; if (T.local(bx * BLOCK + 100, bz * BLOCK + 100)) { s = tol < 1 ? T.L.s : 25; m.set(k, s); return s; } const F = T.F, i0 = (bx * BLOCK - F.x0) / F.s, j0 = (bz * BLOCK - F.z0) / F.s; s = BLOCK;
  if (i0 >= 0 && j0 >= 0 && i0 + 8 < F.w && j0 + 8 < F.h) test: for (let n = 8; n >= 1; n /= 2) { s = n * F.s; if (n === 1) break; const h = (i, j) => F.v[(j0 + j) * F.w + i0 + i]; let ok = true;
    for (let j = 0; j <= 8 && ok; j++) for (let i = 0; i <= 8; i++) { const a = Math.min(8 - n, Math.floor(i / n) * n), b = Math.min(8 - n, Math.floor(j / n) * n), u = (i - a) / n, v = (j - b) / n, p = h(a, b), q = h(a + n, b), r = h(a, b + n), t = h(a + n, b + n); if (Math.abs((u + v <= 1 ? p + (q-p)*u + (r-p)*v : t + (r-t)*(1-u) + (q-t)*(1-v)) - h(i, j)) > tol) { ok = false; break; } }
    if (ok) break test; }
  m.set(k, s); return s;
}
export function* drape(T, geo, size = 0, tol = .03, small = 0) {
  const at = geo.attributes, names = Object.keys(at), W = names.map(n => at[n].itemSize), src = names.map(n => at[n].array), P = names.indexOf('position'), pos = src[P], n0 = at.position.count, ix = geo.index ? geo.index.array : Uint32Array.from({ length: n0 }, (_, i) => i), count = ix.length;
  // Which triangles belong together, and which edges are outlines
  const up = new Int32Array(n0).map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, edges = new Map();
  for (let i = 0; i < count; i += 3) { for (let e = 0; e < 3; e++) { const a = ix[i+e], b = ix[i+(e+1)%3], k = a < b ? a * 67108864 + b : b * 67108864 + a; edges.has(k) ? edges.set(k, 0) : edges.set(k, 1); const p = root(a), q = root(b); if (p !== q) up[p] = q; } if (i % 9000 === 0) yield; }
  const outline = new Map(), sets = r => { let s = outline.get(r); if (!s) outline.set(r, s = { on: new Set(), done: new Set() }); return s; };
  let work = 0; const E = .01;
  // Calls f(x, z, cell size) for every grid cell that meets the box
  const cells = (x0, z0, x1, z1, f) => { for (let bx = Math.floor(x0 / BLOCK); bx <= Math.floor(x1 / BLOCK); bx++) for (let bz = Math.floor(z0 / BLOCK); bz <= Math.floor(z1 / BLOCK); bz++) { const s = cellSize(T, bx, bz, tol), X = bx * BLOCK, Z = bz * BLOCK, n = BLOCK / s - 1;
    for (let i = Math.max(0, Math.floor((x0 - X) / s)), i1 = Math.min(n, Math.floor((x1 - X) / s)); i <= i1; i++) for (let j = Math.max(0, Math.floor((z0 - Z) / s)), j1 = Math.min(n, Math.floor((z1 - Z) / s)); j <= j1; j++) f(X + i * s, Z + j * s, s); } };
  const id = (x, z) => (x / 5 + 16000) * 65536 + z / 5 + 16000;
  let ax, az, bx, bz, S = null; const mark = (x, z, s) => {      // does the edge a-b touch this cell?
    const dx = bx - ax, dz = bz - az, hx = s / 2 + E, cx = x + s / 2, cz = z + s / 2; if (Math.abs((cx - ax) * dz - (cz - az) * dx) <= hx * (Math.abs(dx) + Math.abs(dz))) S.on.add(id(x, z)); };
  for (const [k, one] of edges) { if (!one) continue; const b = k % 67108864, a = (k - b) / 67108864; ax = pos[a*3]; az = pos[a*3+2]; bx = pos[b*3]; bz = pos[b*3+2]; S = sets(root(a)); cells(Math.min(ax, bx) - E, Math.min(az, bz) - E, Math.max(ax, bx) + E, Math.max(az, bz) + E, mark); if ((++work & 1023) === 0) yield; }
  edges.clear();
  // Seen from more than 2 km, patches smaller than about 15 x 15 m are less than a few pixels: leave them out of the far version
  const patch = tol > 1 ? new Map() : null; if (patch) for (let i = 0; i < count; i += 3) { const a = ix[i], b = ix[i+1], c = ix[i+2], r = root(a); patch.set(r, (patch.get(r) || 0) + Math.abs((pos[b*3]-pos[a*3])*(pos[c*3+2]-pos[a*3+2]) - (pos[c*3]-pos[a*3])*(pos[b*3+2]-pos[a*3+2]))/2); }
  // Output, one list per block
  const outs = new Map(), out = (x, z) => { const k = size ? Math.floor(x / size) * KEY + Math.floor(z / size) : 0; let o = outs.get(k); if (!o) outs.set(k, o = { v: names.map(() => []), idx: [], n: 0, old: new Map(), grid: new Map() }); return o; };
  let A, B, C, i0, i1, i2, den, y0; const put = (o, x, z) => {     // new vertex at (x, z) inside the plane of the current triangle
    const u = ((x - A[0]) * (C[1] - A[1]) - (z - A[1]) * (C[0] - A[0])) / den, v = ((B[0] - A[0]) * (z - A[1]) - (B[1] - A[1]) * (x - A[0])) / den, w = 1 - u - v;
    for (let k = 0; k < names.length; k++) { const l = o.v[k], q = src[k], n = W[k]; if (k === P) l.push(x, w * q[i0*3+1] + u * q[i1*3+1] + v * q[i2*3+1], z); else for (let j = 0; j < n; j++) { const p = q[i0*n+j]; l.push(p === q[i1*n+j] && p === q[i2*n+j] ? p : w * p + u * q[i1*n+j] + v * q[i2*n+j]); } } return o.n++; };
  const keep = (o, i) => { let m = o.old.get(i); if (m === undefined) { o.old.set(i, m = o.n++); for (let k = 0; k < names.length; k++) for (let j = 0, n = W[k]; j < n; j++) o.v[k].push(src[k][i*n+j]); } return m; };
  const clip = (p, f) => { const r = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i+1) % p.length], u = f(a), v = f(b); if (u >= 0) r.push(a); if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const swap = a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]), [c, d, g, h] = swap ? [b, a, v, u] : [a, b, u, v], t = g / (g - h); r.push([c[0] + (d[0]-c[0]) * t, c[1] + (d[1]-c[1]) * t]); } } return r; };
  const fan = (o, p) => { if (p.length < 3) return; let s = 0; for (let i = 1; i < p.length - 1; i++) s += Math.abs((p[i][0]-p[0][0])*(p[i+1][1]-p[0][1]) - (p[i+1][0]-p[0][0])*(p[i][1]-p[0][1])); if (s < 1e-4) return; const q = p.map(v => put(o, v[0], v[1])); for (let i = 1; i < q.length - 1; i++) o.idx.push(q[0], q[i], q[i+1]); };
  let face = 1; const node = (o, x, z, r) => { const k = r + ',' + x + ',' + z; let m = o.grid.get(k); if (m === undefined) o.grid.set(k, m = put(o, x, z)); return m; };
  const lay = (x, z, s) => {
    const k = id(x, z), o = out(x, z);
    if (!S.on.has(k)) { if (S.done.has(k)) return; const inside = (px, pz) => { const d = (p, q) => ((q[0]-p[0])*(pz-p[1]) - (q[1]-p[1])*(px-p[0])) * face; return d(A, B) >= -1e-6 && d(B, C) >= -1e-6 && d(C, A) >= -1e-6; };      // whole cell, once, by a triangle that really touches it
      if (!inside(x + s/2, z + s/2)) return; S.done.add(k); const a = node(o, x, z, S.id), b = node(o, x+s, z, S.id), c = node(o, x, z+s, S.id), d = node(o, x+s, z+s, S.id); face > 0 ? o.idx.push(a, b, c, b, d, c) : o.idx.push(a, c, b, b, c, d); return; }
    let p = [A, B, C]; p = clip(p, v => v[0] - x); if (p.length > 2) p = clip(p, v => x + s - v[0]); if (p.length > 2) p = clip(p, v => v[1] - z); if (p.length > 2) p = clip(p, v => z + s - v[1]); if (p.length < 3) return;
    const g = v => x + z + s - v[0] - v[1]; fan(o, clip(p, g)); fan(o, clip(p, v => -g(v)));
  };
  const near = (p, q, h, g) => { const n = Math.max(4, Math.ceil(Math.hypot(q[0]-p[0], q[1]-p[1]) / (T.local(p[0], p[1]) || T.local(q[0], q[1]) ? 5 : 30))); for (let i = 1; i < n; i++) { const t = i / n; if (Math.abs(T.height(p[0] + (q[0]-p[0])*t, p[1] + (q[1]-p[1])*t) - h - (g-h)*t) > tol) return false; } return true; };
  let serial = 0;
  for (let i = 0; i < count; i += 3) {
    i0 = ix[i]; i1 = ix[i+1]; i2 = ix[i+2]; if (patch && patch.get(root(i0)) < small) continue; A = [pos[i0*3], pos[i0*3+2]]; B = [pos[i1*3], pos[i1*3+2]]; C = [pos[i2*3], pos[i2*3+2]]; den = (B[0]-A[0])*(C[1]-A[1]) - (B[1]-A[1])*(C[0]-A[0]); if (Math.abs(den) < 1e-7) continue; if (size && Math.max(A[0], B[0], C[0]) < T.F.x0 || size && (Math.max(A[1], B[1], C[1]) < T.F.z0 || Math.min(A[0], B[0], C[0]) > -T.F.x0 || Math.min(A[1], B[1], C[1]) > -T.F.x0)) continue; face = Math.sign(den);
    const x0 = Math.min(A[0], B[0], C[0]), x1 = Math.max(A[0], B[0], C[0]), z0 = Math.min(A[1], B[1], C[1]), z1 = Math.max(A[1], B[1], C[1]), bX = Math.floor(x0 / BLOCK), bZ = Math.floor(z0 / BLOCK); let easy = false;
    if (Math.floor(x1 / BLOCK) === bX && Math.floor(z1 / BLOCK) === bZ) { const s = cellSize(T, bX, bZ, tol), X = Math.floor(x0 / s) * s, Z = Math.floor(z0 / s) * s; if (x1 <= X + s && z1 <= Z + s) { const g = X + Z + s, a = A[0] + A[1] - g, b = B[0] + B[1] - g, c = C[0] + C[1] - g; easy = (a <= 0 && b <= 0 && c <= 0) || (a >= 0 && b >= 0 && c >= 0); } }
    // Small enough not to notice the next fold of the ground
    if (!easy && x1 - x0 < 700 && z1 - z0 < 700 && (!size || (Math.floor(x0 / size) === Math.floor(x1 / size) && Math.floor(z0 / size) === Math.floor(z1 / size)))) { const a = T.height(A[0], A[1]), b = T.height(B[0], B[1]), c = T.height(C[0], C[1]);
      easy = Math.abs(T.height((A[0]+B[0]+C[0])/3, (A[1]+B[1]+C[1])/3) - (a+b+c)/3) < tol && near(A, B, a, b) && near(B, C, b, c) && near(C, A, c, a) && (x1 - x0 < 60 || near([(A[0]+B[0])/2, (A[1]+B[1])/2], C, (a+b)/2, c)); }
    if (easy) { const o = out(x0, z0); o.idx.push(keep(o, i0), keep(o, i1), keep(o, i2)); }        // already inside one triangle of the ground
    else { S = sets(root(i0)); S.id ??= ++serial; cells(x0, z0, x1, z1, lay); work += 15; }
    if ((++work & 511) < 16 && work > 500) { work = 0; yield; }
  }
  const res = [];
  for (const o of outs.values()) { if (!o.idx.length) continue; const g = new THREE.BufferGeometry(); names.forEach((n, k) => g.setAttribute(n, new THREE.BufferAttribute(new src[k].constructor(o.v[k]), W[k], at[n].normalized))); g.setIndex(new THREE.BufferAttribute(o.n < 65536 ? new Uint16Array(o.idx) : new Uint32Array(o.idx), 1)); g.computeBoundingSphere(); if (size) g.computeBoundingBox(); res.push(g); yield; }
  if (!size) { if (!res.length) return [geo]; geo.dispose(); } return res;
}
