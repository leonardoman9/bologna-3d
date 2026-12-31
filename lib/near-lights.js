import * as THREE from 'three';
// The lights that move: headlamps, brake lamps, explosions, fires, sirens. The lamps that stand still are painted from
// above into a map (lib/lights.js), which knows neither where the light comes from nor what stops it. Here the few that
// matter around the player are real ones: every pixel looks up the 4 m square of ground it stands on, which names at
// most four of them. A headlamp also carries a plan of what is in front of it (64 directions, the distance of the first
// wall, post, person or car), so it does not cross houses and people throw long shadows.
// One small texture, no draw call, no shader variant: only the numbers change. With none lit it costs a comparison.
// A light is an object of its owner's: h = ctx.near.light({ color, reach, soft, power, kind }); every frame it should
// shine: set h.x, h.y (metres over the local ground), h.z and call ctx.near.show(h, strength). Without show it fades out.
const G = 64, CELL = 4, W = 64, H = 70, SLOTS = 32, ROWS = 16, BINS = 64, TAN = .9;
const data = new Float32Array(W * H * 4), A = new Float32Array([0, 0, 1 / CELL, 0]);      // A: grid corner x, z, 1 / cell, how many lights
const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.clone = () => tex;
export const uniforms = { nlT: { value: tex }, nlA: { value: A } };
export const GLSL = `uniform highp sampler2D nlT; uniform highp vec4 nlA;
float nlShade(int row, vec2 d, vec2 f){
  float fw = dot(d, f); if (fw <= .01) return 1.;
  float u = clamp((dot(d, vec2(-f.y, f.x))/(fw*${TAN})*.5+.5)*${BINS - 1}., 0., ${BINS - 1}.), r = length(d), v = 0.; int b0 = min(int(u), ${BINS - 2}); float k = u - float(b0);
  for (int j = 0; j < 2; j++) { int b = b0 + j, t = row*16 + b/4; float s = texelFetch(nlT, ivec2(t%${W}, 66 + t/${W}), 0)[b%4]; v += (j == 0 ? 1.-k : k)*(1.-smoothstep(s+.15, s+.8, r)); }
  return v; }
// how much of light number id reaches p: rgb, and the way to it
vec3 nlOne(int id, highp vec3 p, float flat_, out vec3 l){
  ivec2 o = ivec2((id%16)*4, 64 + id/16); highp vec4 a = texelFetch(nlT, o, 0); vec4 D = texelFetch(nlT, o + ivec2(3,0), 0);
  highp vec3 L = a.xyz - p; float d2 = dot(L, L), q = d2*a.w*a.w; l = vec3(0.,1.,0.);
  if (q >= 1. || flat_ < D.y || flat_ > D.z) return vec3(0.);
  vec4 B = texelFetch(nlT, o + ivec2(1,0), 0), S = texelFetch(nlT, o + ivec2(2,0), 0);
  l = L*inversesqrt(d2 + 1e-4); float w = 1.-q*q, e = w*w/(1.+d2*B.w);
  if (D.w > .5) {
    vec2 g = S.xz/max(length(S.xz), 1e-3); float fw = -dot(l.xz, g); if (fw <= .02) return vec3(0.);
    float side = -dot(l.xz, vec2(-g.y, g.x))/fw;
    e *= 1.-smoothstep(S.w*.25, S.w, abs(side));
    if (D.w > 1.5) { float up = -l.y/fw - S.y; e *= mix(1., .16, smoothstep(.0, .2, up - .12*clamp(side, 0., .25)))*smoothstep(-.75, -.12, up); }   // a headlamp: it fades above the lamp, a little higher on the right
    if (D.x >= 0.) e *= nlShade(int(D.x+.5), -L.xz, g); }
  return B.rgb*e; }
vec4 nlCell(highp vec2 p){ ivec2 c = ivec2(floor((p - nlA.xy)*nlA.z)); return any(lessThan(c, ivec2(0))) || any(greaterThan(c, ivec2(${G - 1}))) ? vec4(0.) : texelFetch(nlT, c, 0); }
// for things without a surface (drops, water): all of them, from any side
vec3 nlAt(highp vec3 p, float flat_){ if (nlA.w <= 0.) return vec3(0.); vec4 ids = nlCell(p.xz); vec3 c = vec3(0.), l; for (int i = 0; i < 4; i++) { int id = int(ids[i]+.5)-1; if (id < 0) break; c += nlOne(id, p, flat_, l); } return c; }
`;
let patched = false;
export function patchNear() {      // after lib/lights.js, before the first material is compiled
  if (patched) return; patched = true; const C = THREE.ShaderChunk;
  C.lights_pars_begin = GLSL + `float nlWet = 0., nlPud = 0.;
void nearLights(highp vec3 p, float flat_, vec3 n, vec3 V, float inK, out vec3 sum, out vec3 shine){
  sum = shine = vec3(0.); vec4 ids = nlCell(p.xz); vec3 l;
  for (int i = 0; i < 4; i++) { int id = int(ids[i]+.5)-1; if (id < 0) break;
    vec3 e = nlOne(id, p, flat_, l); if (e.r+e.g+e.b < .003) continue; float nl = dot(n, l);
    sum += e*clamp((nl+.25)/1.25, 0., 1.);
    if (nlWet > .01 && nl > 0.) { vec3 h = l + V; float hl = dot(h, h); if (hl > 1e-4) { h *= inversesqrt(hl); float nh = clamp(dot(n, h), .01, 1.), w = mix(.2, .07, nlPud), t = (1.-nh*nh)/(nh*nh);
      shine += e*exp(-t/(w*w))*(.05+.95*pow(1.-clamp(dot(h, V), 0., 1.), 5.))*nlWet*.6; } } }
  sum *= inK/(1.+.035*(sum.r+sum.g+sum.b)); shine = min(shine, vec3(4.)); }
` + C.lights_pars_begin;
  C.lights_fragment_end += `
if (nlA.w > 0.) { vec3 nlS, nlR, nlV = normalize(vViewPosition)*mat3(viewMatrix); nearLights(cameraPosition - vViewPosition*mat3(viewMatrix), vLampY, geometryNormal*mat3(viewMatrix), nlV, 1., nlS, nlR);
  reflectedLight.directDiffuse += nlS*RECIPROCAL_PI*diffuseColor.rgb; reflectedLight.indirectDiffuse += nlR; }`;
  for (const k of ['lambert', 'phong', 'standard', 'physical', 'toon']) Object.assign(THREE.ShaderLib[k].uniforms, uniforms);
}

export const LEVELS = [[0, 0], [8, 0], [16, 2], [28, 6]];      // how many lights, how many of them with shadows
const POINT = 0, BEAM = 1, HEAD = 2, tint = new THREE.Color();
export function nearLights(ctx) {
  const asked = [], lit = [], free = Array.from({ length: SLOTS }, (_, i) => SLOTS - 1 - i), counts = new Uint8Array(G * G), power = new Float32Array(G * G * 4), movers = [];
  let max = 0, shadows = 0;
  const N = ctx.near = {
    get on() { return max > 0; }, get lit() { return lit; }, stats: { lights: 0, shadows: 0 },
    // kind: 'point' (all round), 'beam' (yaw, wide), 'head' (a headlamp: also pitch). reach: where it ends; soft: metres at which it has halved
    light(o) { tint.set(o.color); const h = { x: 0, y: 1, z: 0, yaw: 0, pitch: 0, r: tint.r, g: tint.g, b: tint.b, reach: o.reach, soft: o.soft, power: o.power, wide: o.wide || .6, kind: o.kind === 'head' ? HEAD : o.kind === 'beam' ? BEAM : POINT, first: o.first || 0, owner: o.owner || null, slot: -1, k: 0, want: 0, score: 0, ask: false, row: -1, quick: !!o.quick, base: null,
      color(c) { tint.set(c); h.r = tint.r; h.g = tint.g; h.b = tint.b; } }; return h; },
    show(h, strength = 1) { if (!max || h.ask || !(strength > .004) || !Number.isFinite(h.x + h.y + h.z)) return; h.ask = true; h.want = strength; asked.push(h); },
    levels(n, s) { max = n; shadows = s; if (!n) { for (const h of lit) { free.push(h.slot); h.slot = -1; h.k = 0; } lit.length = 0; for (const h of asked) h.ask = false; asked.length = 0; A[3] = 0; } },
    update,
  };
  const order = (a, b) => b.score - a.score;
  function update(dt) {
    if (!max) return; if (!asked.length && !lit.length) { A[3] = 0; return; }
    const c = ctx.camera.position, e = ctx.camera.matrixWorld.elements, fx = -e[8], fz = -e[10];
    for (let i = 0; i < asked.length; i++) { const h = asked[i], dx = h.x - c.x, dz = h.z - c.z, d = Math.hypot(dx, dz), ahead = (dx * fx + dz * fz) / (d || 1);
      h.score = d > 125 + h.reach ? 0 : (h.first * 1000 + h.power * h.want * h.reach / (12 + d) * (d < h.reach + 6 ? 1 : ahead > -.1 ? 1 : .15)) * (h.slot >= 0 ? 1.25 : 1); }
    asked.sort(order);
    for (let i = 0; i < lit.length; i++) lit[i].keep = false;
    for (let i = 0; i < asked.length; i++) { const h = asked[i]; h.ask = false; if (i >= max || h.score <= 0) continue;
      if (h.slot < 0) { if (!free.length) continue; h.slot = free.pop(); h.k = 0; lit.push(h); } h.keep = true; }
    asked.length = 0;
    // the ones that are not asked for any more fade, and leave their place
    for (let i = lit.length - 1; i >= 0; i--) { const h = lit[i], step = dt / (h.quick ? .03 : .25); h.k += Math.max(-step, Math.min(step, (h.keep ? 1 : 0) - h.k)); if (h.k <= 0 && !h.keep) { free.push(h.slot); h.slot = -1; lit[i] = lit[lit.length - 1]; lit.pop(); } }
    lit.sort(order); write();
  }
  function write() {
    const c = ctx.camera.position, geo = ctx.geo, X = Math.floor(c.x / CELL) * CELL - G * CELL / 2, Z = Math.floor(c.z / CELL) * CELL - G * CELL / 2; A[0] = X; A[1] = Z; A[3] = lit.length;
    counts.fill(0); data.fill(0, 0, G * W * 4); let rows = 0;
    for (let n = 0; n < lit.length; n++) {
      const h = lit[n], o = (64 * W + (h.slot >> 4) * W + (h.slot & 15) * 4) * 4, s = h.power * h.want * h.k, lift = h.base ?? (geo.height?.(h.x, h.z) || 0), cp = Math.cos(h.pitch), under = h.y < -1.5;
      data[o] = h.x; data[o+1] = h.y + lift; data[o+2] = h.z; data[o+3] = 1 / h.reach;
      data[o+4] = h.r * s; data[o+5] = h.g * s; data[o+6] = h.b * s; data[o+7] = 1 / (h.soft * h.soft);
      const dx = -Math.sin(h.yaw), dz = -Math.cos(h.yaw); data[o+8] = dx * cp; data[o+9] = Math.sin(h.pitch); data[o+10] = dz * cp; data[o+11] = h.wide;
      let row = -1; if (h.kind && rows < shadows && rows < ROWS) { row = rows++; shade(h, row, dx, dz); }
      data[o+12] = row; data[o+13] = under ? h.y - 4 : -1.6; data[o+14] = under ? Math.min(-.6, h.y + 5) : 1e4; data[o+15] = h.kind;
      // every square its reach touches (beams: only those ahead), strongest four
      const R = h.reach, i0 = Math.max(0, Math.floor((h.x - R - X) / CELL)), i1 = Math.min(G - 1, Math.floor((h.x + R - X) / CELL)), j0 = Math.max(0, Math.floor((h.z - R - Z) / CELL)), j1 = Math.min(G - 1, Math.floor((h.z + R - Z) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = X + (i + .5) * CELL - h.x, pz = Z + (j + .5) * CELL - h.z, qx = Math.max(0, Math.abs(px) - CELL / 2), qz = Math.max(0, Math.abs(pz) - CELL / 2), d2 = qx * qx + qz * qz; if (d2 >= R * R) continue;
        if (h.kind) { const f = px * dx + pz * dz, side = Math.abs(px * -dz + pz * dx); if (f < -2.9 || side - 2.9 > (f + 2.9) * h.wide) continue; }
        const w = d2 / (R * R), v = s * (1 - w * w) / (1 + d2 / (h.soft * h.soft)) + h.first; if (v < .012) continue;
        const k = j * G + i, t = k * 4; let m = counts[k];
        if (m < 4) counts[k]++; else { m = 0; for (let a = 1; a < 4; a++) if (power[t+a] < power[t+m]) m = a; if (power[t+m] >= v) continue; }
        power[t+m] = v; data[t+m] = h.slot + 1;
      }
    }
    N.stats.lights = lit.length; N.stats.shadows = rows; tex.needsUpdate = true;
  }
  // The plan of what stands in front of a lamp, in directions evenly spread across its view
  let base = 0, ox = 0, oz = 0, ux = 0, uz = 0, vx = 0, vz = 0;
  const cut = (ax, az, bx, bz, far) => {
    let a = (ax - ox) * ux + (az - oz) * uz, b = (bx - ox) * ux + (bz - oz) * uz, s = (ax - ox) * vx + (az - oz) * vz, t = (bx - ox) * vx + (bz - oz) * vz;
    if (a < .08 && b < .08) return; if (a < .08) { s += (t - s) * (.08 - a) / (b - a); a = .08; } else if (b < .08) { t += (s - t) * (.08 - b) / (a - b); b = .08; }
    let k0 = s / a, k1 = t / b; if (k0 > k1) { let q = k0; k0 = k1; k1 = q; q = a; a = b; b = q; q = s; s = t; t = q; }
    const i0 = Math.max(0, Math.ceil((k0 / TAN * .5 + .5) * (BINS - 1))), i1 = Math.min(BINS - 1, Math.floor((k1 / TAN * .5 + .5) * (BINS - 1)));
    for (let i = i0; i <= i1; i++) { const k = (i / (BINS - 1) * 2 - 1) * TAN, den = (t - s) - k * (b - a), q = Math.abs(den) < 1e-6 ? 0 : (k * a - s) / den, f = a + (b - a) * Math.max(0, Math.min(1, q)), r = f * Math.sqrt(1 + k * k) + far; if (r < data[base + i]) data[base + i] = r; }
  };
  function shade(h, row, dx, dz) {
    base = (66 * W + row * 16) * 4; ox = h.x; oz = h.z; ux = dx; uz = dz; vx = -dz; vz = dx; for (let i = 0; i < BINS; i++) data[base + i] = 1e4;
    const R = h.reach, geo = ctx.geo, y = h.y, mx = ox + ux * R / 2, mz = oz + uz * R / 2, walls = geo.walls._near(mx, mz, R / 2);
    for (let i = 0; i < walls.length; i++) { const w = walls[i]; if (w.off || w.kind === 1 || y < (w.y0 ?? -1.5) || y > (w.y1 ?? 1e9)) continue; cut(w.a[0], w.a[1], w.b[0], w.b[1], 0); }
    if (y < -1.5) return;
    const posts = geo.posts._near(mx, mz, R / 2);
    for (let i = 0; i < posts.length; i++) { const p = posts[i]; if (p.off || p.r <= 0 || p.r > 1.2) continue; const x = p.x - ox, z = p.z - oz, d = Math.hypot(x, z); if (d < .4 || d > R) continue; const r = Math.min(p.r, .3) / d; cut(p.x + z * r, p.z - x * r, p.x - z * r, p.z + x * r, p.r); }
    const list = ctx.movers?.near(mx, mz, R / 2 + 3, movers); if (!list) return;
    for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.ref === h.owner || m.ref === 'player' && h.first || m.ref?.deep) continue; const x = m.x - ox, z = m.z - oz, d = Math.hypot(x, z); if (d < .5) continue;
      if (m.kind === 'ped') { const r = .24 / d; cut(m.x + z * r, m.z - x * r, m.x - z * r, m.z + x * r, .3); continue; }
      const s = Math.sin(m.yaw), c = Math.cos(m.yaw), lx = x * c - z * s, lz = x * s + z * c, hw = m.hw * .92, hl = m.hl * .95, sx = lx > 0 ? hw : -hw, sz = lz > 0 ? hl : -hl;      // its two far sides: a car's own near side stays lit
      cut(m.x + c * sx - s * hl, m.z - s * sx - c * hl, m.x + c * sx + s * hl, m.z - s * sx + c * hl, .1); cut(m.x - c * hw + s * sz, m.z + s * hw + c * sz, m.x + c * hw + s * sz, m.z - s * hw + c * sz, .1); }
  }
  const sync = () => { const l = LEVELS[ctx.gfx?.values?.lights ?? 3] || LEVELS[3]; N.levels(l[0], l[1]); };
  if (ctx.gfx?.subscribe) ctx.gfx.subscribe(sync); sync();
  return N;
}
