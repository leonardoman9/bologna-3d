import * as THREE from 'three';
import { LOST, ON, TYPES } from './vehicles.js';
import { hooks, lose, FIRE } from './vehicle-damage.js';
import { createPhysics } from './physics.js';
import { heaved } from './blow.js';
// What driving and crashing leave behind: smoke, flames, sparks and splinters of glass (one draw call for all of them),
// skid marks (one), and the bumpers, doors and hub caps that come off (one each). Everything lives in fixed pools.
const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const MAXP = 460, MARKS = 1400, LOOSE = 26;
export const SMOKE = 0, FLAME = 1, SPARK = 2, SHARD = 3, PUFF = 4, DUST = 5, EMBER = 6;   // PUFF: a lobe of a fireball that cools into smoke; DUST: blown along the ground, EMBER: a glowing flake that the hot air carries up

function noiseTexture() {                    // soft tileable clouds, used by smoke and flames
  const n = 128, d = new Uint8Array(n * n * 4), g = [4, 8, 16, 32].map(k => Float32Array.from({ length: k * k }, R));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, a = .5; g.forEach((G, o) => { const k = 4 << o, X = x / n * k, Y = y / n * k, i = X | 0, j = Y | 0, u = X - i, w = Y - j, f = t => t * t * (3 - 2 * t), at = (p, q) => G[(q % k) * k + p % k]; v += a * ((at(i, j) * (1 - f(u)) + at(i + 1, j) * f(u)) * (1 - f(w)) + (at(i, j + 1) * (1 - f(u)) + at(i + 1, j + 1) * f(u)) * f(w)); a *= .5; }); const c = clamp(v * 1.06, 0, 1) * 255; d.set([c, c, c, 255], (y * n + x) * 4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// Underground effects are emitted in flat city coordinates, while street effects use height above the road.
export function particleRoom(ctx, x, y, z, precise = false) {
  const geo = ctx.geo, storey = geo.below(x, z, y);
  if (!storey) return null;
  const floor = storey.floor(x, z, y);
  if (floor === null) return null;
  const ceiling = precise ? storey.particleCeiling?.(x, y, z) : null;
  return { floor, ground: geo.height?.(x, z) ?? 0, ceiling: Math.max(floor + .12, ceiling ?? geo.floor(x, z)) };
}

export class Particles {
  constructor(ctx, max = MAXP) {
    this.max = max; this.list = Array.from({ length: max }, () => ({ on: false, kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, size: 1, grow: 0, r: 0, g: 0, b: 0, a: 1, seed: 0, spin: 0 })); this.i = 0;
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['iP', 'iC', 'iK', 'iV', 'iBounds'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    // Premultiplied colours: smoke covers what is behind it, fire and sparks only add light
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tN: { value: noiseTexture() }, uNight: ctx.uniforms.uNight, uSun: { value: new THREE.Vector3(0, 1, 0) } }, vertexShader: `#include <common>
attribute vec4 iP, iC, iK, iV, iBounds; uniform vec3 uSun; varying vec2 vU; varying vec4 vC, vK; varying vec3 vSun; varying float vH, vCeil; void main(){ vSun = mat3(viewMatrix) * uSun; vec3 transformed = iP.xyz; vU = position.xy; vC = iC; vK = iK;
#include <project_vertex>
vec3 centre = mvPosition.xyz; vH = iV.w;
if (iK.x > 1.5 && iK.x < 2.5) { vec3 v = mat3(viewMatrix) * iV.xyz; float L = length(v.xy); vec2 d = L > .01 ? v.xy / L : vec2(0., 1.); mvPosition.xy += d * position.y * (iP.w + L * .018) + vec2(d.y, -d.x) * position.x * iP.w; }
else if (iK.x > .5 && iK.x < 1.5) { vec2 off = position.xy * vec2(1.15, 1.5) * iP.w + vec2(position.y > 0. ? sin(iK.z * 40. + iK.y * 7.) * iP.w * .35 : 0., iP.w * .85); mvPosition.xy += off; mvPosition.z += min(.35, iP.w * .5); vH = 9.; }   // flames stand up from where they are
else { float c = cos(iK.w), s = sin(iK.w); vec2 off = mat2(c, s, -s, c) * position.xy * iP.w; mvPosition.xy += off; if (iK.x < 1.5 || iK.x > 3.5) mvPosition.z += min(.35, iP.w * .5); vH = iV.w + viewMatrix[1].x * off.x + viewMatrix[1].y * off.y; }
vCeil = iBounds.x - dot(viewMatrix[1].xyz, mvPosition.xyz - centre);
gl_Position = projectionMatrix * mvPosition; }`, fragmentShader: `uniform sampler2D tN; uniform float uNight; varying vec2 vU; varying vec4 vC, vK; varying vec3 vSun; varying float vH, vCeil;
void main(){ float t = vK.y, d = length(vU); vec4 o;
if (vK.x > 5.5) { float a = smoothstep(1., .1, d) * (1. - t) * (.6 + .4 * sin(t * 40. + vK.z * 30.)); o = vec4(vec3(2.6, .85 - t * .4, .12) * a, a * .15); }
else if (vK.x > 3.5) {                             // billows: lit as a lumpy ball, glowing through its cracks while hot
  float cr = cos(vK.w), sr = sin(vK.w); vec2 q = mat2(cr, sr, -sr, cr) * vU; bool dust = vK.x > 4.5;
  float n = texture2D(tN, vU * .36 + vK.z * 7. + vec2(0., -t * .12)).r, m = texture2D(tN, vU * .95 - vK.z * 5. + t * .2).r, k = n * .65 + m * .35;
  float body = 1. - d + (k - .52) * 1.5, a = smoothstep(.04, .42, body) * smoothstep(1., .72, d) * vC.a * smoothstep(-.05, .5, vH);
  vec3 N = normalize(vec3(q + (vec2(n, m) - .5) * 1.5, sqrt(max(.04, 1. - min(1., d * d))))); float lit = clamp(dot(N, normalize(vSun + vec3(0., .2, .35))) * .65 + .45, 0., 1.);
  vec3 c = vC.rgb * (.35 + 1.25 * lit) * (.55 + .9 * k) * mix(1., .18, uNight); if (dust) c *= .55; vec3 fire = vec3(0.);
  if (!dust) { float heat = clamp(1.25 - t * 3.4 + (vK.z - .5) * .5, 0., 1.), hot = clamp(heat * 1.5 + (.56 - k) * 3.2 * step(.02, heat) - .35, 0., 1.);
    fire = mix(vec3(.7, .06, .0), vec3(1.7, .55, .04), smoothstep(.05, .5, hot)); fire = mix(fire, vec3(2.4, 1.7, .75), smoothstep(.55, 1., hot));
    fire *= smoothstep(0., .2, hot) * (1. + 1.2 * uNight); c = c * (1. - hot) + vec3(1., .3, .05) * heat * .22 * (1. - lit); }
  o = vec4((c + fire) * a, a); }
else if (vK.x < .5) { float n = texture2D(tN, vU * .32 + vK.z * 7.).r, m = texture2D(tN, vU * .8 - vK.z * 5. + t * .12).r; float body = 1. - d + (n - .5) * 1.25 + (m - .5) * .55, a = smoothstep(.05, .75, body) * smoothstep(1., .7, d) * vC.a * smoothstep(-.05, .45, vH); vec3 c = vC.rgb * (.45 + .75 * smoothstep(.25, .75, n * .6 + m * .4) + .3 * vU.y + .3 * dot(vec3(vU, .5), vSun)) * mix(1., .16, uNight); o = vec4(c * a, a); }
else if (vK.x < 1.5) {                        // a tongue: wide at the foot, torn into wisps by noise that runs upwards
  float up = vU.y * .5 + .5, n = texture2D(tN, vec2(vU.x * .42 + vK.z * 9., up * .34 - t * .8 + vK.z * 3.)).r, m = texture2D(tN, vec2(vU.x * 1.1 - vK.z * 4., up * .75 - t * 1.9)).r;
  float x = vU.x + (n - .5) * 1.1 * up + (m - .5) * .45, wide = smoothstep(0., .2, up) * (1. - up * .68), a = 1.05 - abs(x) / max(.02, wide) * .9 + (n * .6 + m * .4 - .52) * 2.2 - up * .5 - t * .35;
  float h = smoothstep(0., .42, a) * smoothstep(1., .82, up); vec3 c = mix(vec3(.55, .03, .0), vec3(1.35, .36, .02), smoothstep(.04, .4, a)); c = mix(c, vec3(1.9, 1.15, .25), smoothstep(.38, .85, a)); c = mix(c, vec3(2.1, 1.75, .9), smoothstep(.72, 1.1, a - up * .6));
  o = vec4(c * h * vC.a * (1. + .5 * uNight), h * vC.a * .55); }
else if (vK.x < 2.5) { float a = smoothstep(1., 0., abs(vU.x)) * smoothstep(1., .3, abs(vU.y)) * (1. - t * t); o = vec4(vec3(1.8, .95 - t * .5, .3 - t * .2) * a, 0.); }
else { if (abs(vU.x) + abs(vU.y) * .7 > .8) discard; float g = .35 + .65 * step(.6, fract(vK.w * 3.)); o = vec4(vC.rgb * g * mix(1., .2, uNight) * vC.a, vC.a); }
gl_FragColor = o * smoothstep(0., .12, vCeil);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    this.ctx = ctx; this.sun = m.uniforms.uSun.value; this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.layers.enableAll(); this.m.renderOrder = 10; this.m.visible = false; ctx.scene.add(this.m); this.n = 0;
  }
  add(kind, x, y, z, vx, vy, vz, size, life, col = 0x888888, a = 1, grow = 1.4, room = null) {
    room ||= y < -.15 ? particleRoom(this.ctx, x, y, z) : null;
    const p = this.list[this.i]; this.i = (this.i + 1) % this.max; p.on = true; p.kind = kind; p.x = x; p.room = room; p.y = room ? clamp(y - room.floor, .03, room.ceiling - room.floor - .03) : y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = size; p.life = life; p.age = 0; p.grow = grow; p.a = a; p.seed = R(); p.rot = R() * 6.28; p.spin = (R() - .5) * (kind === SHARD ? 16 : kind === FLAME ? .5 : 1.2);
    p.r = ((col >> 16 & 255) / 255) ** 2.2; p.g = ((col >> 8 & 255) / 255) ** 2.2; p.b = ((col & 255) / 255) ** 2.2; return p;
  }
  update(dt, f, floor) {
    const [P, C, K, V, B] = this.at.map2 ||= this.at.map(a => a.array); let n = 0; if (this.ctx.sunDir) this.sun.copy(this.ctx.sunDir);
    for (const p of this.list) { if (!p.on) continue; if ((p.age += dt) >= p.life) { p.on = false; continue; } const t = p.age / p.life, heavy = p.kind === SPARK || p.kind === SHARD;
      if (heavy) { p.vy -= 9.8 * dt; if (p.y < .03 && p.vy < 0) { p.y = .03; p.vy *= -.35; p.vx *= .55; p.vz *= .55; p.spin *= .4; } } else if (p.kind === EMBER) { p.vx += (Math.sin(p.age * 5 + p.seed * 40) * 1.6 - p.vx * .5) * dt; p.vz += (Math.cos(p.age * 4 + p.seed * 23) * 1.6 - p.vz * .5) * dt; p.vy += (.5 - p.vy * .45) * dt; }
      else if (p.kind === FLAME || p.kind === SMOKE) { const k = Math.exp(-1.4 * dt); p.vx *= k; p.vz *= k; p.vy += (p.kind === SMOKE ? .1 : 1.2) * dt; }
      else { const k = Math.exp(-(p.kind === PUFF ? 3.1 : 2.7) * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k + (p.kind === PUFF ? 1.5 : .12) * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      const room = p.room, headroom = room ? room.ceiling - room.floor : Infinity;
      if (p.y > headroom - .03) { p.y = headroom - .03; p.vy = Math.min(0, p.vy); }
      // The underground camera sees no street above a solid lid.
      if (!room && this.ctx.deep && !(this.ctx.camera.layers.mask & 1)) continue;
      if (Math.abs(p.x - f.x) > 220 || Math.abs(p.z - f.z) > 220) continue; const i = n++ * 4;
      P[i] = p.x; P[i+1] = p.y + (room ? room.floor + room.ground - (this.ctx.geo.height?.(p.x, p.z) ?? 0) : floor?.(p.x, p.z) || 0); B[i] = room ? headroom - p.y : 1000; P[i+2] = p.z; P[i+3] = p.size * (p.kind === SMOKE ? 1 + p.grow * (1 - (1 - t) ** 2) : p.kind === PUFF || p.kind === DUST ? .35 + .65 * (1 - (1 - Math.min(1, p.age * 5)) ** 3) + p.grow * (1 - (1 - t) ** 2) : p.kind === FLAME ? Math.min(1, .45 + t * 3) * (1 - .35 * t) : 1);
      C[i] = p.r; C[i+1] = p.g; C[i+2] = p.b; C[i+3] = p.a * (p.kind === SMOKE ? Math.min(1, t * 7) * (1 - t) ** 1.3 : p.kind === FLAME ? Math.min(1, (1 - t) * 2.5) : p.kind === PUFF || p.kind === DUST ? Math.min(1, p.age * 30) * Math.min(1, (1 - t) * 1.7) : Math.min(1, (1 - t) * 4)); K[i] = p.kind; K[i+1] = t; K[i+2] = p.seed; K[i+3] = p.rot; V[i] = p.vx; V[i+1] = p.vy; V[i+2] = p.vz; V[i+3] = p.y; }
    this.n = n; this.g.instanceCount = n; this.m.visible = n > 0; if (n) for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}

class Skids {                                // a ribbon of short pieces; the oldest are overwritten, all fade after a minute
  constructor(ctx) {
    const g = new THREE.BufferGeometry(), idx = new Uint16Array(MARKS * 6); for (let i = 0; i < MARKS; i++) idx.set([i*4, i*4+1, i*4+2, i*4+1, i*4+3, i*4+2], i * 6); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.p = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3); this.a = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3); for (const a of [this.p, this.a]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.p); g.setAttribute('aS', this.a);      // aS: strength, moment, across
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } }, vertexShader: `#include <common>
attribute vec3 aS; uniform float uT; varying float vA, vX; void main(){ vA = aS.x * (1. - smoothstep(35., 70., uT - aS.y)); vX = aS.z;
#include <begin_vertex>
#include <project_vertex>
}`, fragmentShader: `varying float vA, vX; void main(){ float e = smoothstep(1., .72, abs(vX)); gl_FragColor = vec4(.012, .011, .01, vA * e * (.8 + .2 * step(.0, sin(vX * 14.)))); }` });
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.layers.enableAll(); this.m.renderOrder = -5; this.m.visible = false; ctx.scene.add(this.m); this.n = this.i = 0; this.t = m.uniforms.uT; this.lo = 1e9; this.hi = -1;
  }
  // w = one wheel's memory { x, z, on }; s = how black
  put(w, x, z, y, half, s) {
    const dx = x - w.x, dz = z - w.z, L = Math.hypot(dx, dz); if (!w.on || L > 3) { w.on = true; w.x = x; w.z = z; w.y = y; w.s = 0; w.ex = undefined; return; } if (L < .16) return;
    const nx = -dz / L * half, nz = dx / L * half, i = this.i, P = this.p.array, A = this.a.array, o = i * 12, t = this.t.value, ax = w.ex ?? nx, az = w.ez ?? nz; this.i = (i + 1) % MARKS; this.n = Math.min(MARKS, this.n + 1); this.m.visible = true; this.m.geometry.setDrawRange(0, this.n * 6);
    P[o] = w.x - ax; P[o+2] = w.z - az; P[o+3] = w.x + ax; P[o+5] = w.z + az; P[o+6] = x - nx; P[o+8] = z - nz; P[o+9] = x + nx; P[o+11] = z + nz; P[o+1] = P[o+4] = .02 + w.y; P[o+7] = P[o+10] = .02 + y; w.y = y;
    A[o] = A[o+3] = w.s; A[o+6] = A[o+9] = s; A[o+1] = A[o+4] = A[o+7] = A[o+10] = t; A[o+2] = A[o+8] = -1; A[o+5] = A[o+11] = 1; w.x = x; w.z = z; w.ex = nx; w.ez = nz; w.s = s; this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i);
  }
  flush(dt) { this.t.value += dt; if (this.hi < 0) return; for (const a of [this.p, this.a]) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 12, (this.hi - this.lo + 1) * 12); a.needsUpdate = true; } this.lo = 1e9; this.hi = -1; }
}

// ---- loose pieces: painted parts are white here and take the colour of the vehicle
const build = tris => { const g = new THREE.BufferGeometry(), p = [], c = []; for (const [col, ...v] of tris) for (const q of v) { p.push(...q); c.push(col, col, col); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); g.computeBoundingBox(); return g; };
const quad = (o, c, a, b, d, e) => { o.push([c, a, b, d], [c, a, d, e]); };
function bumper() { const o = [], n = 10, S = [[-.14, .02], [-.12, -.03], [.05, -.045], [.13, -.02], [.14, .03]], at = (i, s, k) => { const u = i / n * 2 - 1; return [u * .84, s[0], s[1] + .26 * u * u * u * u * Math.abs(u) + .06 * u * u + k]; }; for (let i = 0; i < n; i++) for (let j = 0; j < S.length - 1; j++) { const c = j === 1 && i > 1 && i < n - 2 ? .03 : 1; quad(o, c, at(i, S[j], 0), at(i, S[j+1], 0), at(i+1, S[j+1], 0), at(i+1, S[j], 0)); quad(o, .05, at(i+1, S[j], .015), at(i+1, S[j+1], .015), at(i, S[j+1], .015), at(i, S[j], .015)); } return build(o); }
function door() { const o = [], X = (y, z) => .035 * Math.cos(y * 3) - .1 * Math.max(0, y - .3), at = (y, z, k) => [X(y, z) + k, y, z], L = .52, ys = [-.36, -.2, 0, .2, .32]; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const a = -L + j * L / 2, b = a + L / 2; quad(o, 1, at(ys[i], b, .03), at(ys[i], a, .03), at(ys[i+1], a, .03), at(ys[i+1], b, .03)); quad(o, .1, at(ys[i], a, -.03), at(ys[i], b, -.03), at(ys[i+1], b, -.03), at(ys[i+1], a, -.03)); }
  const bar = (a, b, w) => { const d = [0, b[0] - a[0], b[1] - a[1]], l = Math.hypot(d[1], d[2]), ny = -d[2] / l * w, nz = d[1] / l * w; for (const k of [.012, -.012]) { const p = [at(a[0] - ny, a[1] - nz, k), at(a[0] + ny, a[1] + nz, k), at(b[0] + ny, b[1] + nz, k), at(b[0] - ny, b[1] - nz, k)]; quad(o, 1, ...(k > 0 ? p : p.reverse())); quad(o, 1, ...(k > 0 ? [...p].reverse() : [...p].reverse())); } }; bar([.32, -.5], [.74, -.12], .025); bar([.74, -.14], [.74, .46], .022); bar([.74, .45], [.32, .5], .025); for (const [y, z, h, w] of [[.2, .4, .015, .08]]) quad(o, .02, at(y - h, z + w, .05), at(y - h, z - w, .05), at(y + h, z - w, .05), at(y + h, z + w, .05)); return build(o); }
function hub() { const o = [], n = 20, c = (r, a, x) => [x, Math.sin(a) * r, Math.cos(a) * r]; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, k = i % 4 < 2 ? .55 : .07; quad(o, .5, c(.2, a, .015), c(.17, a, .022), c(.17, b, .022), c(.2, b, .015)); quad(o, k, c(.17, a, .022), c(.06, a, .03), c(.06, b, .03), c(.17, b, .022)); o.push([.5, c(.06, a, .03), c(0, 0, .034), c(.06, b, .03)]); quad(o, .12, c(.2, b, -.012), c(.05, b, 0), c(.05, a, 0), c(.2, a, -.012)); } return build(o); }

// a lid or a roof (a shallow curved sheet), a mirror, a whole wheel
const tint = (g, k) => { const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(k), 3)); g.computeBoundingBox(); return g; };
function lid() { const g = new THREE.BoxGeometry(1.35, .035, 1.05, 6, 1, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - .07 * (p.getX(i) / .68) ** 2 - .03 * (p.getZ(i) / .52) ** 2); g.computeVertexNormals(); return tint(g, 1); }
function mirror() { return tint(new THREE.BoxGeometry(.17, .12, .09), 1); }
function wheel() { const g = new THREE.CylinderGeometry(.31, .31, .2, 16).rotateZ(Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = Math.hypot(p.getY(i), p.getZ(i)) < .2 ? .38 : .01; c.fill(k, i * 3, i * 3 + 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeBoundingBox(); return g; }

const mtx = new THREE.Matrix4(), col = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
export class VehicleFX {
  constructor(ctx) {
    this.ctx = ctx; this.p = new Particles(ctx); this.s = new Skids(ctx); this.sd = new Skids(ctx); this.sd.m.renderOrder = 816; this.phys = createPhysics(ctx, (x, z) => ctx.geo.inBuilding(x, z), 40); this.wrecks = []; this.burning = []; this.t = 0;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); this.loose = [bumper(), door(), hub(), lid(), mirror(), wheel()].map(g => { const m = new THREE.InstancedMesh(g, mat, LOOSE); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false; m.setColorAt(0, WHITE); m.i = 0; ctx.scene.add(m); return { m, box: g.boundingBox, slots: Array.from({ length: LOOSE }, (_, i) => ({ i, x: 0, z: 0, yaw: 0, m: null, kind: null, body: null })) }; });
    for (const k of this.loose) for (const s of k.slots) s.kind = k; this.phys.onRest = b => { this.write(b); b.o.body = null; }; this.phys.onWake = b => { b.o.body = b; };
    hooks.lose = (v, bit, sp) => this.lose(v, bit, sp); hooks.ignite = v => this.ignite(v); hooks.glass = (v, i) => this.glass(v, i);
    ctx.bus.on('crash', e => this.crash(e)); this.lamps = [];
  }
  floor(x, z) { return this.ctx.geo.roadFloor?.(x, z) || 0; }
  // the same for a vehicle: below the street it is its ramp, not the ground above
  under(v, x, z) { return v?.deep ? this.ctx.geo.vfloor(v, x, z) : this.floor(x, z); }
  near(x, z, r) { const f = this.ctx.focus; return Math.abs(x - f.x) < r && Math.abs(z - f.z) < r; }
  // ---- small effects
  smoke(x, y, z, vx, vy, vz, size, life, col, a, grow) { this.p.add(SMOKE, x, y, z, vx, vy, vz, size, life, col, a, grow); }
  sparks(x, y, z, nx, nz, n, power = 4) { for (let i = 0; i < n; i++) { const a = (R() - .5) * 2.6, c = Math.cos(a), s = Math.sin(a), k = power * (.35 + R()); this.p.add(SPARK, x, y, z, (nx * c - nz * s) * k, R() * power * .7, (nx * s + nz * c) * k, .011 + R() * .012, .25 + R() * .55); } }
  shards(x, y, z, vx, vz, n, col = 0xa8c0c4) { for (let i = 0; i < n; i++) this.p.add(SHARD, x + (R() - .5) * .7, y + (R() - .3) * .4, z + (R() - .5) * .7, vx * (.3 + R() * .7) + (R() - .5) * 3, .5 + R() * 2.6, vz * (.3 + R() * .7) + (R() - .5) * 3, .014 + R() * .022, 2 + R() * 3, col, 1); }
  crash(e) { if (!this.near(e.x, e.z, 110)) return; const n = e.speed, y = .3 + R() * .4; if (n > 4.5 && e.kind !== 'ped') this.sparks(e.x, y, e.z, e.nx || 0, e.nz || 0, Math.min(16, 2 + n * .9 | 0), Math.min(8, 2.5 + n * .3)); if (n > 7 && e.vehicle?.t && !e.vehicle.t.two) for (let i = 0; i < 5; i++) this.p.add(SHARD, e.x, y, e.z, (e.nx || 0) * n * .3 * R() + (R() - .5) * 4, 1 + R() * 3, (e.nz || 0) * n * .3 * R() + (R() - .5) * 4, .02 + R() * .04, 2 + R() * 3, R() < .5 ? 0x26282b : 0xc9551c, 1); }
  glass(v, i) { if (v.t.two || !this.near(v.x, v.z, 110)) return; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), f = i === 0 ? -.7 : i === 1 ? v.hl * .7 : 0, r = i === 2 ? -v.hw : i === 3 ? v.hw : 0; this.shards(v.x + c * r + s * f, v.t.h * .75, v.z - s * r + c * f, v.vx, v.vz, 22); this.ctx.audio?.play?.('glass', .8, v); }
  wheelspots(v) { const t = v.t, s = Math.sin(v.yaw), c = Math.cos(v.yaw), h = t.wb / 2, w = t.two ? 0 : v.hw - .13; return { s, c, h, w }; }
  // tyre marks and smoke; rear/front = how much each axle is sliding (0..1)
  tyres(v, front, rear, dt) {
    const t = v.t, s = Math.sin(v.yaw), c = Math.cos(v.yaw), h = t.wb / 2, two = t.two, W = v.marks ||= Array.from({ length: 4 }, () => ({ x: 0, z: 0, on: false, s: 0, ex: undefined, ez: 0 })), half = two ? .035 : t.mass > 2000 ? .12 : .092; if ((v.puff = (v.puff || 0) - dt) < -.05) v.puff = 0; const puff = v.puff <= 0; let any = 0;
    for (let i = 0; i < 4; i++) { const w = W[i], k = i < 2 ? front : rear; if (two && i & 1) continue; if (k < .15) { w.on = false; continue; } const r = two ? 0 : (i & 1 ? 1 : -1) * (v.hw - .13), b = i < 2 ? -h : h, x = v.x + c * r + s * b, z = v.z - s * r + c * b; (v.deep ? this.sd : this.s).put(w, x, z, this.under(v, x, z), half, Math.min(.62, k * .7)); any = Math.max(any, k);
      if (puff && !v.deep && k > .4 && i >= 2) this.p.add(SMOKE, x + (R() - .5) * .2, .12, z + (R() - .5) * .2, v.vx * .22 + (R() - .5), .35 + R() * .5, v.vz * .22 + (R() - .5), .24 + k * .16, .9 + R() * .9, 0xd8d6d2, .17 + k * .2, 3.4); }
    if (puff) v.puff = .045 - any * .015;
  }
  // ---- pieces that come off
  lose(v, bit, speed) {
    if (!this.near(v.x, v.z, 160)) return; const L = LOST, end = bit === L.BUMPF ? -1 : bit === L.BUMPR ? 1 : 0, isDoor = bit === L.DOOR_L || bit === L.DOOR_R, panel = bit === L.HOOD || bit === L.BOOT || bit === L.ROOF, mir = bit === L.MIRROR_L || bit === L.MIRROR_R, whl = bit >= L.WHEEL_FL, k = this.loose[panel ? 3 : mir ? 4 : whl ? 5 : end ? 0 : isDoor ? 1 : 2], s = k.slots[k.m.i++ % LOOSE], t = v.t, sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), left = bit === L.DOOR_L || bit === L.HUB_FL || bit === L.HUB_RL || bit === L.MIRROR_L || bit === L.WHEEL_FL || bit === L.WHEEL_RL, q = left ? -1 : 1;
    if (s.body?.on && s.body.o === s) this.phys.sleep(s.body);
    const fore = bit === L.HUB_FL || bit === L.HUB_FR || bit === L.WHEEL_FL || bit === L.WHEEL_FR, r = end || panel ? 0 : q * (v.hw + .05), f = end ? end * v.hl : panel ? (bit === L.HOOD ? -.62 : bit === L.BOOT ? .72 : 0) * v.hl : isDoor ? -.15 : mir ? -.7 : (fore ? -1 : 1) * t.wb / 2, y = end ? .45 : panel ? (bit === L.ROOF ? t.h : t.h * .68) : mir ? 1.05 : isDoor ? .72 : t.wr;
    s.mat = 'metal'; s.deep = v.deep ? { deep: true, stair: v.stair, uy: v.uy } : null; if (s.deep) { k.m.layers.enableAll(); k.m.renderOrder = 815; } s.x = v.x + cy * r + sy * f; s.z = v.z - sy * r + cy * f; s.yaw = v.yaw + (end > 0 || !end && left ? Math.PI : 0); const out = 1 + R() * Math.min(4, speed * .28), ox = end ? sy * end : cy * q, oz = end ? cy * end : -sy * q;
    const b = this.phys.add(s, k.box, panel ? 14 : mir ? .8 : whl ? 17 : end ? 6 : isDoor ? 18 : 1.2, v.vx * .75 + ox * out, (panel ? 2.6 : 1.2) + R() * Math.min(3.4, speed * .22), v.vz * .75 + oz * out, (R() - .5) * 7, (R() - .5) * 6, (R() - .5) * 7); b.py = y; s.body = b;
    k.m.count = Math.max(k.m.count, s.i + 1); k.m.visible = true; k.m.setColorAt(s.i, end || isDoor || panel || mir ? (v.burnt ? col.setRGB(.06, .05, .045) : v.col || WHITE) : WHITE); k.m.instanceColor.needsUpdate = true; this.write(b); this.sparks(s.x, y, s.z, ox, oz, 4, 3);
  }
  write(b) { const k = b.o.kind; this.phys.matrix(b, k.m.instanceMatrix.array, b.o.i * 16); k.m.instanceMatrix.array[b.o.i * 16 + 13] += this.under(b.o.deep, b.px, b.pz); k.m.instanceMatrix.needsUpdate = true; }
  // ---- fire and explosion
  ignite(v) { if (!this.burning.includes(v)) this.burning.push(v); v.fuse = 7 + R() * 3; if (v.flags & ON.DRIVER && v !== this.ctx.traffic?.driving?.v) this.bail(v); }
  bail(v) {                                  // the driver of a burning car jumps out and runs
    const T = this.ctx.traffic, side = -(v.hw + .85); T.knock(v, v.vx * .6, v.vz * .6, v.w || 0); v.flags &= ~ON.DRIVER; v.driver = false; v.lost = true; this.ctx.bus.emit('eject', { v, x: v.x + Math.cos(v.yaw) * side, z: v.z - Math.sin(v.yaw) * side, yaw: v.yaw + Math.PI / 2, vx: v.vx * .3 - Math.cos(v.yaw) * 2, vz: v.vz * .3 + Math.sin(v.yaw) * 2 });
  }
  explode(v) {
    const c = this.ctx, T = c.traffic, D = T?.driving, x = v.x, z = v.z, near = this.near(x, z, 260); v.fire = 0; const own = D?.v === v; if (own) D.blownOut();
    v.burnt = 1; v.dmg = 1; v.driver = false; v.lost = true; v.flags = 0; v.fuse = 0; v.panels ||= new Float32Array(4); v.dents ||= new Float32Array(4); for (let i = 0; i < 4; i++) v.panels[i] = Math.max(v.panels[i], .45 + R() * .4); v.smoulder = 45; if (!v.mode || v.mode === 3) T?.knock(v, v.vx || 0, v.vz || 0, (R() - .5) * 2.4);
    if (v.t.two) { v.up = 4.2 + R(); v.y = Math.max(0, v.y || 0) + .01; v.spinR = (R() - .5) * 1.5; }
    else { const a = (R() - .5) * .3 * v.hw, b = v.hl * (.1 + R() * .15), s = Math.sin(v.yaw), k = Math.cos(v.yaw); heaved(v, v.t.mass * (3.8 + R()), k * a - s * b, -s * a - k * b); }      // it goes off under the bonnet: thrown up, a little off centre
    if (!this.wrecks.includes(v)) this.wrecks.push(v); const i = this.burning.indexOf(v); if (i >= 0) this.burning.splice(i, 1);
    const low = v.deep ? c.geo.vfloor(v, x, z) : 0;      // below the street all of it happens down there, not overhead
    if (near) { for (const b of [LOST.BUMPF, LOST.BUMPR, LOST.DOOR_L, LOST.DOOR_R, LOST.HUB_FL, LOST.HUB_RR, LOST.HOOD, LOST.WHEEL_FR]) lose(v, b, 16); const h = v.t.h * .5 + low;
      this.sparks(x, h, z, 1, 0, 14, 13); this.sparks(x, h, z, -1, 0, 14, 13); this.shards(x, h, z, 0, 0, 30, 0x2a2927); c.audio?.play?.('boom', 1, v);
      const me = Math.hypot(c.camera.position.x - x, c.camera.position.z - z); if (D?.v && me < 40) D.shake = Math.max(D.shake || 0, .3 * (1 - me / 40)); }
    c.bus.emit('impact', { x, z, r: 4.2, vx: 5, vz: 5, mass: 900, by: 'explosion', deep: !!v.deep });
    c.fire?.blast(x, z, { source: v, own });      // what the shock and the heat do to everything else: layers/fire.js
  }
  // a fire that must not burn where it is: the damage stays, the flames go out
  quench(v) { v.fire = undefined; const i = this.burning.indexOf(v); if (i >= 0) this.burning.splice(i, 1); }
  // ---- every frame
  engine(v, dt) {                            // the smoke of a damaged engine, thicker and darker the worse it is; flames at the end
    if (!v || v.t.two || v.hid) return; const d = Math.max(v.dmg || 0, (v.panels?.[0] || 0) * .8); if (d < .5 && !v.smoulder || !this.near(v.x, v.z, 120)) return; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), f = v.hl * .66, P = this.p, low = v.deep ? this.under(v, v.x, v.z) : 0, burn = v.fire !== undefined && !v.burnt, q = burn ? 1 : v.burnt ? clamp(v.smoulder / 45, 0, 1) : clamp((d - .5) / .45, 0, 1);
    if ((v.sm = (v.sm || 0) - dt) < 0) { v.sm = .16 - q * .085; const r = (R() - .5) * v.hw * 1.2, b = v.burnt ? (R() - .5) * v.hl : f, x = v.x + c * r - s * b, z = v.z - s * r - c * b, dark = burn || v.burnt; P.add(SMOKE, x, low + v.t.h * .55 + (v.y || 0), z, v.vx * .25 + (R() - .5) * .4, .8 + R() * .7, v.vz * .25 + (R() - .5) * .4, .22 + q * .26, 1.5 + q * 1.7 + R() * .7, dark ? 0x3a3735 : d > .75 ? 0x6b6764 : 0xa5a29d, (.2 + q * .3) * (v.burnt ? .4 + .6 * q : 1), 2.8); }
    if (burn || v.burnt && v.smoulder > 26) { const heat = burn ? clamp(.35 + v.fire / 5, 0, 1) : (v.smoulder - 26) / 19; if ((v.fl = (v.fl || 0) - dt) < 0) { v.fl = .05; const r = (R() - .5) * v.hw * 1.3, b = v.burnt ? (R() - .5) * v.hl * 1.3 : f + (R() - .5) * .7; P.add(FLAME, v.x + c * r - s * b, low + v.t.h * (v.burnt ? .5 : .58) + (v.y || 0), v.z - s * r - c * b, v.vx * .6, 1.1 + R() * 1.3, v.vz * .6, .22 + heat * .34 * (.6 + R() * .7), .4 + R() * .4, 0, .95); if (R() < .1) P.add(SPARK, v.x + c * r - s * b, low + v.t.h * .7, v.z - s * r - c * b, (R() - .5) * 1.5, 1.5 + R() * 2, (R() - .5) * 1.5, .01, .8); } }
  }
  update(dt) {
    this.t += dt; const c = this.ctx, T = c.traffic; if (T) { this.engine(T.driving?.v, dt); for (const v of T.cars) if (v.dmg > .4) this.engine(v, dt); for (const v of T.dropped) if (v.dmg > .4) this.engine(v, dt); }
    for (let i = this.burning.length - 1; i >= 0; i--) { const v = this.burning[i]; if (v.dead || v.fire === undefined || v.burnt) { this.burning.splice(i, 1); continue; } v.fire += dt; if (v.fire > v.fuse) this.explode(v); }
    for (let i = this.wrecks.length - 1; i >= 0; i--) { const v = this.wrecks[i]; if (v.dead) { this.wrecks.splice(i, 1); continue; } if (v.smoulder > 0) v.smoulder = Math.max(0, v.smoulder - dt);
      if (v.up !== undefined) { v.up -= 9.8 * dt; v.y += v.up * dt; v.rollS = (v.rollS || 0) + v.spinR * dt * (v.y > .02 ? 1 : 0); if (v.y <= -.07) { v.y = -.07; if (v.up < -2.4) { v.up *= -.22; v.spinR *= -.6; this.sparks(v.x, .1, v.z, R() - .5, R() - .5, 6, 3); c.audio?.play?.('crash', .5, v); } else v.up = undefined; } } else if (v.rollS) v.rollS *= Math.exp(-7 * dt); }
    this.glare(dt); this.phys.step(dt); if (this.phys.count) for (const b of this.phys.bodies) if (b.on) this.write(b); this.p.update(dt, c.focus, c.geo.roadFloor); this.s.flush(dt); this.sd.flush(dt);
  }
  glare() {                                  // at night a fire lights the street
    const L = this.ctx.lights; if (!L) return; let n = 0; const use = v => { const l = this.lamps[n] ||= L.add({ x: 0, y: 1.6, z: 0, color: '#ff8a2e', intensity: 1, radius: 13, night: true, glow: 0 }); n++; l.on = true; l.x = v.x; l.z = v.z; l.intensity = 1.1 + .35 * Math.sin(this.t * 17 + v.id) + .2 * Math.sin(this.t * 41); };
    for (const v of this.burning) if (n < 4) use(v); for (const v of this.wrecks) if (n < 4 && v.smoulder > 26) use(v); for (let i = n; i < this.lamps.length; i++) this.lamps[i].on = false;
  }
}
