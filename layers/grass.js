// Real blades on the lawns round the walker (the flat painted ground stays under them and beyond them). Lawns are the green
// polygons of data/land.json; paths, streets, paved areas, water, courts and buildings are kept clear. The clumps
// stand at fixed places worked out chunk by chunk, so they never move about, and they shrink into the ground towards the edge
// of the circle instead of popping. Two instanced draw calls (fuller clumps close by), and a third for the dead leaves round the trees. Not drawn from the air, on touch screens or at low quality.
import * as THREE from 'three';
import { windUniform } from '../lib/weather-state.js';

const CHUNK = 8, STEP = .42, FOOT = new Set(['footway', 'path', 'steps', 'cycleway', 'track', 'pedestrian']);
const h = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.7) * 43758.5453; return v - Math.floor(v); };

function clump(blades, width) {      // tapering blades that lean outwards, each a short strip of two pieces
  const P = [], N = [], T = [], I = [];
  for (let b = 0; b < blades; b++) {
    const a = b * 2.39996, r = .03 + .21 * Math.sqrt((b + .5) / blades), x = Math.cos(a) * r, z = Math.sin(a) * r, lean = .03 + .08 * h(b, 1, 2), la = a + (h(b, 2, 3) - .5) * 2.4, tall = .55 + .45 * h(b, 3, 4), w = width * (.8 + .4 * h(b, 4, 5)), s = P.length / 3;
    const sx = -Math.sin(la) * w, sz = Math.cos(la) * w;
    for (let i = 0; i < 3; i++) { const t = i / 2, k = 1 - t * .9, px = x + Math.cos(la) * lean * t * t, pz = z + Math.sin(la) * lean * t * t, y = tall * (t - .12 * t * t);
      for (const side of [-1, 1]) { P.push(px + sx * k * side, y, pz + sz * k * side); N.push(Math.cos(la) * .25, 1, Math.sin(la) * .25); T.push(t); } }
    for (let i = 0; i < 2; i++) { const j = s + i * 2; I.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I); return g;
}

function litter() {      // a handful of dead leaves lying flat, each a creased diamond
  const P = [], N = [], T = [], I = [];
  for (let b = 0; b < 7; b++) {
    const x = (h(b, 9, 1) - .5) * .7, z = (h(b, 9, 2) - .5) * .7, a = h(b, 9, 3) * 6.283, l = .035 + .025 * h(b, 9, 4), c = Math.cos(a) * l, s = Math.sin(a) * l, y = .012 + .012 * h(b, 9, 5), k = P.length / 3;
    P.push(x - c, y + .008, z - s, x + s * .6, y, z - c * .6, x + c, y + .014, z + s, x - s * .6, y, z + c * .6);
    for (let i = 0; i < 4; i++) { N.push(0, 1, 0); T.push(.05 + .2 * h(b, i, 6)); }
    I.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I); return g;
}

export async function add(ctx) {
  const { scene, camera, geo } = ctx; if (ctx.touch) return;
  const all = await ctx.json('land').catch(() => []), land = all.filter(l => !l.w && l.k === 3);
  // what is painted over the lawns and grows nothing: ponds and streams, bare ground, sports courts
  const wet = all.filter(l => l.k === 9 || l.k === 11 || l.k === 12), blocked = wet.map(l => l.w ? { line: l.p, half: l.w / 2 + .2, B: box(l.p) } : { p: l.p, B: box(l.p[0]) });
  function box(r) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of r) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; }
  const lawns = new Map(), CELL = 128;      // 128 m cells of lawn polygons
  for (const l of land) { const B = box(l.p[0]), o = { p: l.p, B }; for (let i = Math.floor(B[0] / CELL); i <= Math.floor(B[2] / CELL); i++) for (let j = Math.floor(B[1] / CELL); j <= Math.floor(B[3] / CELL); j++) { const k = i + ',' + j; (lawns.get(k) || lawns.set(k, []).get(k)).push(o); } }
  const within = (x, z, rings) => { let odd = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], c = r[j]; if ((a[1] > z) !== (c[1] > z) && x < (c[0] - a[0]) * (z - a[1]) / (c[1] - a[1]) + a[0]) odd = !odd; } return odd; };

  // what lies over the lawns of one 500 m tile: path and street segments, paved squares, lawns of the detailed map
  const extra = new Map();
  function tileExtra(t) {
    let e = extra.get(t); if (e) return e; e = { seg: new Map(), paved: [] }; extra.set(t, e);
    for (const s of t.s || []) { if (s.br) continue; const half = (Math.min(s.w || (FOOT.has(s.k) ? 2.4 : 6), 16)) / 2 + .12;
      for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], c = s.p[i], q = [a[0], a[1], c[0], c[1], half];
        for (let u = Math.floor((Math.min(a[0], c[0]) - half) / CHUNK); u <= Math.floor((Math.max(a[0], c[0]) + half) / CHUNK); u++) for (let v = Math.floor((Math.min(a[1], c[1]) - half) / CHUNK); v <= Math.floor((Math.max(a[1], c[1]) + half) / CHUNK); v++) { const k = u * 65536 + v; (e.seg.get(k) || e.seg.set(k, []).get(k)).push(q); } } }
    e.trees = new Map(); for (let i = 0; t.t && i < t.t.length; i += 2) { const k = Math.floor(t.t[i] / CHUNK) * 65536 + Math.floor(t.t[i + 1] / CHUNK); (e.trees.get(k) || e.trees.set(k, []).get(k)).push([t.t[i], t.t[i + 1]]); }
    for (const a of t.a || []) { e.paved.push({ p: a.p, B: box(a.p[0]) }); }      // every area of the detailed map is paving
    return e;
  }
  const chunks = new Map();      // key -> Float32Array [x, z, size, turn, tone] × n; size < 0: dead leaves
  // leaves lie thickest near the foot of a tree, on the lawn and on the paving alike
  function fallen(u, v, tiles, out) {
    for (const e of tiles) for (const [tx, tz] of e.trees.get(u * 65536 + v) || []) for (let i = 0; i < 20; i++) {
      const a = i * 2.39996 + h(tx, tz, 1) * 6, r = .35 + 2.6 * h(tx, i, 2) * h(tz, i, 3) + .5 * h(i, tz, 4), x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
      if (!geo.inBuilding(x, z)) out.push(x, z, -1, h(x, z, 5) * 6.283, h(x, z, 6));
    }
  }
  function make(u, v) {
    const x0 = u * CHUNK, z0 = v * CHUNK, mx = x0 + CHUNK / 2, mz = z0 + CHUNK / 2, out = [];
    const tiles = []; for (const t of ctx.tiles.subs.values()) { const s = t.s?.[0]?.p?.[0] || t.a?.[0]?.p?.[0]?.[0]; if (s && Math.abs(s[0] - mx) < 900 && Math.abs(s[1] - mz) < 900) tiles.push(tileExtra(t)); }
    const near = q => q.B[0] <= x0 + CHUNK && q.B[2] >= x0 && q.B[1] <= z0 + CHUNK && q.B[3] >= z0;
    const green = (lawns.get(Math.floor(mx / CELL) + ',' + Math.floor(mz / CELL)) || []).filter(near);
    fallen(u, v, tiles, out);
    if (!green.length) return new Float32Array(out);
    const paved = [...tiles.flatMap(e => e.paved.filter(near)), ...blocked.filter(q => !q.line && near(q))], streams = blocked.filter(q => q.line && q.B[0] <= x0 + CHUNK + q.half && q.B[2] >= x0 - q.half && q.B[1] <= z0 + CHUNK + q.half && q.B[3] >= z0 - q.half), segs = tiles.flatMap(e => e.seg.get(u * 65536 + v) || []);
    for (let i = 0; i < CHUNK / STEP; i++) for (let j = 0; j < CHUNK / STEP; j++) {
      const x = x0 + (i + h(x0 + i, z0 + j, 1)) * STEP, z = z0 + (j + h(x0 + i, z0 + j, 2)) * STEP;
      if (x >= x0 + CHUNK || z >= z0 + CHUNK || !green.some(g => within(x, z, g.p)) || paved.some(g => within(x, z, g.p)) || geo.inBuilding(x, z)) continue;
      let clear = true; for (const q of segs) { const dx = q[2] - q[0], dz = q[3] - q[1], k = Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / (dx * dx + dz * dz || 1))), ex = x - q[0] - dx * k, ez = z - q[1] - dz * k; if (ex * ex + ez * ez < q[4] * q[4]) { clear = false; break; } }
      for (const q of streams) for (let k = 1; clear && k < q.line.length; k++) { const a = q.line[k - 1], b = q.line[k], dx = b[0] - a[0], dz = b[1] - a[1], f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - a[0] - dx * f, z - a[1] - dz * f) < q.half) clear = false; }
      if (!clear) continue;
      // taller and fuller in patches, mown short here and there
      const patch = Math.sin(x * .37 + Math.sin(z * .23) * 2) * Math.sin(z * .31 + x * .11), size = .11 + .08 * Math.max(0, patch) + .08 * h(x, z, 3) * h(x, z, 4);
      out.push(x, z, size, h(x, z, 5) * 6.283, patch * .5 + h(x, z, 6) - .5);
    }
    return new Float32Array(out);
  }

  const NEAR = 10, MAX = [3400, 9000, 2600], uFrom = { value: new THREE.Vector3() }, uR = { value: 22 }, uTime = { value: 0 }, uMask = { value: 0 };
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uFrom, uR, uTime, uMask, uWind: windUniform });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aT; uniform vec3 uFrom; uniform float uR, uTime, uWind; varying float vT; varying vec3 vEye;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vT = aT;
{ vec2 o = instanceMatrix[3].xz; float grow = 1. - smoothstep(uR * .68, uR, distance(o, uFrom.xz)); transformed *= vec3(1., grow, 1.);
  float gust = sin(uTime * 1.7 - dot(o, vec2(.31, .29))) * .6 + sin(uTime * 3.9 - dot(o, vec2(1.1, -.7)) + position.x * 9.) * .4, k = aT * aT * (.03 + .1 * uWind);
  transformed.xz += vec2(.72, .69) * k * (gust * .6 + uWind * .5) * (grow); }`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvEye = mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vEye; uniform float uMask;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (uMask > .5) gl_FragColor.a = .5;      // tells the finishing pass to leave the blades alone')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(.82, .86, .72), vec3(1.38, 1.36, 1.05), vT);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#if NUM_DIR_LIGHTS > 0
{ float through = pow(max(0., dot(normalize(vEye), directionalLights[0].direction)), 4.); totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * through * vT * .22; }
#endif`);
  };
  mat.customProgramCacheKey = () => 'lawn';
  const col = new THREE.Color(), meshes = [clump(13, .012), clump(6, .02), litter()].map((g, i) => {
    const m = new THREE.InstancedMesh(g, mat, MAX[i]); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false; m.setColorAt(0, col); scene.add(m); return m; });
  const todo = [], seen = []; let at = new THREE.Vector2(1e9, 0), R = 0, dirty = false, tiles = 0;

  function fill(px, pz) {      // matrices and colours are written straight into the buffers: thousands of clumps every couple of metres
    const n = [0, 0, 0], M = meshes.map(m => m.instanceMatrix.array), K = meshes.map(m => m.instanceColor.array), craters = ctx.craters, R2 = R * R;
    for (let j = 0; j < seen.length; j++) { const a = chunks.get(seen[j].k); if (!a) continue;
      for (let i = 0; i < a.length; i += 5) { const x = a[i], z = a[i + 1], d = (x - px) * (x - px) + (z - pz) * (z - pz), dead = a[i + 2] < 0, l = dead ? 2 : d < NEAR * NEAR ? 0 : 1; if (d > R2 || n[l] >= MAX[l] || craters?.at(x, z, .2)) continue;
        const c = Math.cos(a[i + 3]), q = Math.sin(a[i + 3]), w = 1.15, m = M[l], o = n[l] * 16, t = a[i + 4], k = K[l], u = n[l]++ * 3;
        m[o] = c * w; m[o + 2] = -q * w; m[o + 5] = dead ? 1 : a[i + 2]; m[o + 8] = q * w; m[o + 10] = c * w; m[o + 12] = x; m[o + 13] = -.005; m[o + 14] = z; m[o + 15] = 1;
        if (dead) { k[u] = .2 + .2 * t; k[u + 1] = .12 + .11 * t * t; k[u + 2] = .035; } else { k[u] = .15 + (t > 0 ? .08 * t : 0); k[u + 1] = .235 + .04 * t; k[u + 2] = .05 + .01 * t; } } }
    for (let l = 0; l < meshes.length; l++) { const m = meshes[l]; m.count = n[l]; m.visible = n[l] > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } uFrom.value.set(px, 0, pz); uR.value = R;
  }
  return (dt, now) => {
    uTime.value = now % 3600; uMask.value = ctx.fine ? 1 : 0;
    const q = ctx.quality ?? 2, g = ctx.gfx;
    const r = ctx.mode !== 'walk' || ctx.viewHigh > 12 || ctx.indoor || (ctx.weather?.snowCover || 0) > .3 ? 0 : g ? g.grassRadius() : q < 2 ? 0 : ctx.fine ? 24 : 15;
    if (!r) { for (const m of meshes) { m.visible = false; m.count = 0; } R = 0; return; }
    const px = camera.position.x, pz = camera.position.z;
    if (ctx.tiles.subs.size !== tiles) { tiles = ctx.tiles.subs.size; chunks.clear(); extra.clear(); at.x = 1e9; }      // a path may have arrived
    if (r !== R || Math.hypot(px - at.x, pz - at.y) > 2.5) {
      R = r; at.set(px, pz); seen.length = 0; todo.length = 0;
      for (let u = Math.floor((px - R) / CHUNK); u <= Math.floor((px + R) / CHUNK); u++) for (let v = Math.floor((pz - R) / CHUNK); v <= Math.floor((pz + R) / CHUNK); v++) {
        const d = Math.hypot((u + .5) * CHUNK - px, (v + .5) * CHUNK - pz); if (d > R + CHUNK) continue; const c = { u, v, d, k: u * 65536 + v }; seen.push(c); if (!chunks.has(c.k)) todo.push(c); }
      todo.sort((a, b) => b.d - a.d); dirty = true;
      if (chunks.size > 600) chunks.clear();
    }
    // a couple of new chunks a frame, the nearest first
    if (todo.length) { const t0 = performance.now(); while (todo.length && performance.now() - t0 < 2) { const c = todo.pop(); chunks.set(c.k, make(c.u, c.v)); } dirty = true; }
    if (dirty && (!todo.length || todo.length % 6 === 0)) { fill(px, pz); dirty = todo.length > 0; }
  };
}
