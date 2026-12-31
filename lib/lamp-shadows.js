// Shadows thrown by the street lamps under people and vehicles. The lamps themselves are only painted onto the city
// (lib/lights.js) and cast nothing, so each shadow is drawn on the ground from the lamps that are really there: it is the
// outline of the body or of the vehicle as a lamp at that spot would throw it (feet attached to the feet, legs opening
// with the step, head stretched towards the tip; bonnet and cabin, two thin wheels and a rider), sharp by what stands on
// the ground and softer towards the tip. It only darkens, warm rather than black. It follows kerbs and steps, stops at
// walls, and is not drawn by day, without a lamp or under a portico. One instanced mesh, one draw, no light added.
// Off at «Bassa»; at «Media» the strongest lamp only, near by.
import * as THREE from 'three';
import { groundOf } from './treads.js';
import { K } from './people-pose.js';

const MAX = 160, CELL = 16, EVERY = .3, LONGEST = 6, SEGS = 8, LOOKS = 6, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// DRIVER is ON.DRIVER of lib/vehicles.js
const DRIVER = 1;
// how much of each colour the shadow takes away at full strength: less red than blue, so it is warm
const TAKE = [.80, .87, .94];

// The outline, in scalar GLSL only: tools/ombre-tavola.mjs turns it into JavaScript and draws the same shadows without
// a graphics card. vP: metres on the ground in the shadow's own frame. vS: strength, type + extra, two numbers.
export const CORE = `
float gT0, gT1;
float capsule(float x, float y, float ax, float ay, float bx, float by, float r){
  float px = x - ax; float py = y - ay; float dx = bx - ax; float dy = by - ay;
  float t = clamp((px*dx + py*dy) / max(dx*dx + dy*dy, 1e-6), 0., 1.);
  float qx = px - dx*t; float qy = py - dy*t;
  return sqrt(qx*qx + qy*qy) - r;
}
float person(){
  float a = vP.x; float r = vP.y; float d = vS.z; float H = vS.w;
  float sc = fract(vS.y) + .5;
  float rr = max(r, 0.);
  float k = d / (d + rr);
  float h = H * rr / (d + rr) / sc;
  float s = a * k / sc;
  float soft = .008 + (.008 + .022 * rr) * k / sc;
  float drop = vQ.z; float lr = vQ.w; float side = vT.w;
  float hy = max(.90 - drop, .12);
  float hipL = -.09 * lr; float hipR = .09 * lr;
  float ky = (hy + vQ.x) * .52; float ly = (hy + vQ.y) * .52;
  float knL = (hipL + vPx) * .5; float knR = (hipR + vPy) * .5;
  float dist = capsule(s, h, hipL, hy, knL, ky, .082);
  dist = min(dist, capsule(s, h, knL, ky, vPx, vQ.x + .06, .056));
  dist = min(dist, capsule(s, h, hipR, hy, knR, ly, .082));
  dist = min(dist, capsule(s, h, knR, ly, vPy, vQ.y + .06, .056));
  dist = min(dist, capsule(s, h, vPx - .05, vQ.x + .035, vPx + .05, vQ.x + .035, .038));
  dist = min(dist, capsule(s, h, vPy - .05, vQ.y + .035, vPy + .05, vQ.y + .035, .038));
  float shW = mix(.185, .10, side); float hipW = mix(.135, .085, side);
  float top = 1.40 - drop;
  float w = mix(hipW, shW, smoothstep(hy + .08, top - .10, h));
  dist = min(dist, max(abs(s) - w + .02, max(hy - .02 - h, h - top + .04)) - .05);
  dist = min(dist, capsule(s, h, -shW + .035, top - .055, shW - .035, top - .055, .082));
  float sL = -shW * lr; float sR = shW * lr;
  float shy = top - .05;
  dist = min(dist, capsule(s, h, sL, shy, (sL + vPz) * .5 - .02 * lr, (shy + vT.x) * .5, .062));
  dist = min(dist, capsule(s, h, (sL + vPz) * .5 - .02 * lr, (shy + vT.x) * .5, vPz, vT.x, .050));
  dist = min(dist, capsule(s, h, sR, shy, (sR + vPw) * .5 + .02 * lr, (shy + vT.y) * .5, .062));
  dist = min(dist, capsule(s, h, (sR + vPw) * .5 + .02 * lr, (shy + vT.y) * .5, vPw, vT.y, .050));
  dist = min(dist, capsule(s, h, 0., top, 0., 1.56 - drop, .052));
  float ex = s / .108; float ey = (h - (1.645 - drop)) / .128;
  dist = min(dist, (sqrt(ex*ex + ey*ey) - 1.) * .11);
  float m = 1. - smoothstep(-soft, soft, dist);
  m *= smoothstep(-.09, .01, r);
  // almost under the lamp the outline has no length: it becomes what is seen from above, shoulders and head
  float len = d * 1.75 / max(H - 1.75, .5);
  float under = 1. - smoothstep(.35, .9, len);
  if (under > 0.) {
    float bx = a / (.27 * sc); float by = (r - len * .4) / (.19 * sc + len * .45);
    m = mix(m, (1. - smoothstep(.55, 1.15, sqrt(bx*bx + by*by))) * .9, under);
  }
  m *= 1. - smoothstep(vT.z - .2, vT.z, r);
  return vS.x * m * (1. - .42 * clamp(h / 1.75, 0., 1.));
}
void clipT(float f0, float f1){
  if (abs(f1) < 1e-6) { if (f0 > 0.) gT1 = -1.; }
  else if (f1 > 0.) gT1 = min(gT1, -f0 / f1);
  else gT0 = max(gT0, -f0 / f1);
}
float prism(float w, float y0, float y1, float fa, float fb, float ra, float rb){
  float px = vP.x; float pz = vP.y; float dx = vPx - px; float dy = vPy; float dz = vPz - pz;
  gT0 = y0 / dy; gT1 = min(1., y1 / dy);
  clipT(px - w, dx); clipT(-px - w, -dx);
  float q = dy / max(y1 - y0, .01);
  clipT(-pz - fa + (fb - fa) * y0 / max(y1 - y0, .01), -dz - (fb - fa) * q);
  clipT(pz + ra - (rb - ra) * y0 / max(y1 - y0, .01), dz + (rb - ra) * q);
  float inside = (gT1 - gT0) * sqrt(dx*dx + dy*dy + dz*dz);
  if (inside <= 0.) return 0.;
  return smoothstep(0., .05 + 1.3 * gT0, inside) * (1. - .45 * smoothstep(.05, .45, gT0));
}
float car(){
  float px = vP.x; float pz = vP.y; float w = vPw;
  float hl = vQ.x; float sill = vQ.y; float belt = vQ.z; float roof = vQ.w;
  float m = prism(w, sill, belt, hl, hl - .12, -hl, -hl + .06);
  if (roof > belt + .05) {
    float cabin = prism(w * .86, belt, roof, vY0.x, vY0.y, vY0.w, vY0.z);
    // some light gets through the windows
    if (cabin > 0.) cabin *= 1. - vT.x * prism(w * .9, belt + .08, roof - .13, vY0.x - .24, vY0.y - .16, vY0.w + .26, vY0.z + .16);
    m = max(m, cabin);
  }
  if (vY1.w > 0.) m = max(m, prism(w, vY1.z, vY1.w, vY1.y, vY1.y, vY1.x, vY1.x));
  float axle = hl * .62;
  m = max(m, prism(w, 0., sill + .02, axle + .3, axle + .22, axle - .3, axle - .22));
  m = max(m, prism(w, 0., sill + .02, -axle + .3, -axle + .22, -axle - .3, -axle - .22));
  float belly = (1. - smoothstep(w - .3, w + .06, abs(px))) * (1. - smoothstep(hl - .45, hl + .04, abs(pz)));
  return max(vS.x * m, vS.z * belly);
}
float two(){
  float px = vP.x; float pz = vP.y; float lx = vPx; float ly = vPy; float lz = vPz;
  float wb = vQ.x; float wr = vQ.y; float rider = vQ.z; float motor = vQ.w;
  float m = 0.;
  float den = px - lx;
  if (abs(den) > 1e-4) {
    float t = px / den;
    if (t > 0. && t < .98) {
      float u = -(pz + t * (lz - pz)); float y = t * ly;
      float soft = .012 + .09 * t;
      float f = wb * .5;
      float a = sqrt((u - f) * (u - f) + (y - wr) * (y - wr));
      float b = sqrt((u + f) * (u + f) + (y - wr) * (y - wr));
      float tyre = mix(.028, .06, motor);
      float dist = min(abs(a - wr + tyre) - tyre, abs(b - wr + tyre) - tyre);
      dist = min(dist, capsule(u, y, -f, wr, -.05, .32, .022));
      dist = min(dist, capsule(u, y, -.05, .32, .32, .82, .028));
      dist = min(dist, capsule(u, y, -.05, .32, -.18, .86, .028));
      dist = min(dist, capsule(u, y, -.16, .80, .32, .82, .028));
      dist = min(dist, capsule(u, y, f, wr, .30, 1.0, .026));
      dist = min(dist, capsule(u, y, .24, 1.02, .36, 1.02, .028));
      dist = min(dist, capsule(u, y, -.30, .90, -.08, .90, .035));
      if (motor > .5) { dist = min(dist, capsule(u, y, -f * .7, .55, f * .45, .62, .19)); dist = min(dist, capsule(u, y, -f, wr, -.1, .45, .08)); }
      if (rider > .5) {
        dist = min(dist, capsule(u, y, -.14, .98, .08, 1.42, .125));
        dist = min(dist, capsule(u, y, .14, 1.62, .15, 1.66, .108));
        dist = min(dist, capsule(u, y, -.14, .95, .17, .80, .078));
        dist = min(dist, capsule(u, y, .17, .80, .02, .36, .052));
        dist = min(dist, capsule(u, y, .08, 1.36, .30, 1.04, .046));
      }
      m = 1. - smoothstep(-soft, soft, dist);
    }
  }
  float ahead = 1. - smoothstep(.4, 2.2, abs(lx));
  if (ahead > 0.) {
    if (rider > .5) m = max(m, prism(.17, .8, 1.5, .12, .24, -.24, -.04) * .9 * ahead);
    m = max(m, prism(.035, .1, .95, wb * .5, wb * .3, -wb * .5, -wb * .3) * .8 * ahead);
  }
  float belly = (1. - smoothstep(.04, .2, abs(px))) * (1. - smoothstep(wb * .4, wb * .75, abs(pz)));
  return max(vS.x * m, vS.z * belly);
}
float shadowAt(){
  float type = floor(vS.y);
  if (type < 1.5) return person();
  if (type < 3.5) return car();
  return two();
}`
  // the per-instance numbers under the names used above
  .replace(/\bvPx\b/g, 'vL.x').replace(/\bvPy\b/g, 'vL.y').replace(/\bvPz\b/g, 'vL.z').replace(/\bvPw\b/g, 'vL.w');

const VERTEX = `#include <common>
attribute float aSeg; attribute vec4 iE, iL, iQ, iT, iS, iY0, iY1;
varying vec2 vP; varying vec4 vL, vQ, vT, vS, vY0, vY1;
void main(){ vL = iL; vQ = iQ; vT = iT; vS = iS; vY0 = iY0; vY1 = iY1;
#include <begin_vertex>
transformed = vec3(position.x * iE.x + iE.z, 0., position.z * iE.y + iE.w);
vP = transformed.xz;
// a person's shadow follows the floor in eight steps (kerbs, stairs)
if (iS.y < 1.5) { int k = int(aSeg + .5); transformed.y = k < 4 ? iY0[k] : iY1[k - 4]; }
#include <project_vertex>
}`;
const FRAGMENT = `varying vec2 vP; varying vec4 vL, vQ, vT, vS, vY0, vY1;
${CORE}
void main(){ float a = shadowAt(); gl_FragColor = vec4(vec3(${TAKE.join(', ')}) * a, 1.); }`;

// eight flat strips along the shadow, each one able to sit at its own height
function strips() {
  const pos = [], seg = [], index = [];
  for (let i = 0; i < SEGS; i++) {
    const a = -1 + 2 * i / SEGS, b = -1 + 2 * (i + 1) / SEGS, o = i * 4;
    pos.push(-1, 0, a, 1, 0, a, 1, 0, b, -1, 0, b); seg.push(i, i, i, i); index.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSeg', new THREE.Float32BufferAttribute(seg, 1)); g.setIndex(index); return g;
}

// lamps: { n, x, y, z, R (by lamp), alive(i) }
export function lampShadows(ctx, lamps) {
  const { geo, scene, camera, uniforms } = ctx, grid = new Map();
  for (let i = 0; i < lamps.n; i++) { const k = Math.floor(lamps.x[i] / CELL) * 8192 + Math.floor(lamps.z[i] / CELL); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(i); }

  // lamps whose light reaches within `r` of (x, z), into `out`; returns how many
  function near(x, z, r, out) {
    let n = 0;
    for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) {
      const c = grid.get(a * 8192 + b); if (!c) continue;
      for (let j = 0; j < c.length; j++) { const i = c[j]; if (lamps.alive(i) && (lamps.x[i] - x) ** 2 + (lamps.z[i] - z) ** 2 < r * r && n < out.length) out[n++] = i; }
    }
    return n;
  }
  // how strong lamp i is on the ground at (x, z), `floor` high: the same fall-off the painted light has
  function strength(i, x, z, floor) {
    const r2 = (lamps.x[i] - x) ** 2 + (lamps.z[i] - z) ** 2, R = lamps.R[i], H = lamps.y[i] - floor; if (r2 >= R * R || H < 1) return 0;
    const q = Math.max(H, 1.6) * 1.3, q2 = q * q, e = 1 - r2 / (R * R); return Math.pow(q2 / (r2 + q2), 1.5) * e * e;
  }

  const geometry = strips();
  const names = ['iE', 'iL', 'iQ', 'iT', 'iS', 'iY0', 'iY1'];
  const attributes = names.map(name => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a; });
  const [E, L, Q, T, S, Y0, Y1] = attributes.map(a => a.array);
  const mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,      // level with the paving: without the offset the two flicker in stripes
   
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: VERTEX, fragmentShader: FRAGMENT }), MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = -4; mesh.count = 0; mesh.name = 'lamp-shadows'; scene.add(mesh);
  // one range object for each attribute, used again every frame
  const uploads = [mesh.instanceMatrix, ...attributes].map(a => ({ a, range: { start: 0, count: 0 } }));

  const memory = new WeakMap(), found = new Int32Array(64), movers = [];
  let clock = 0, count = 0, reach = 38, range = 38, looks = 0, frame = 0, amongLamps = 0;
  const slot = () => ({ i: -1, a: 0, seen: 1, vis: 1, top: false, cut: 99, y: new Float32Array(SEGS) });
  const record = () => ({ t: 0, at: 0, x: 0, z: 0, lx: 0, lz: 0, looked: 0, sum: 0, fresh: true, ph: 0, px: 0, pz: 0, s: [slot(), slot(), slot()] });

  // how far a person's shadow reaches: the true length up to 3 m, then less and less, never past 6
  function length(H, d, top) {
    const raw = top * d / Math.max(H - top, .25);
    return Math.max(.3, raw > 3 ? 3 + (LONGEST - 3) * (1 - Math.exp(-(raw - 3) / 3)) : raw);
  }

  // the slow part, a few times a second for each: which lamps count, what stands between, how the floor lies
  function look(rec, x, z, floor, top, vehicle, lampsWanted) {
    looks++;
    const n = near(x, z, 24, found); let first = -1, second = -1, f1 = 0, f2 = 0, sum = 0;
    for (let k = 0; k < n; k++) { const i = found[k], f = strength(i, x, z, floor); sum += f; if (f > f1) { second = first; f2 = f1; first = i; f1 = f; } else if (f > f2) { second = i; f2 = f; } }
    if (lampsWanted < 2) second = -1;
    // under a portico, or indoors, the lamps of the street throw nothing
    rec.sum = sum; const under = geo.inBuilding(x, z);
    for (let k = 0; k < 3; k++) rec.s[k].top = false;
    for (let w = 0; w < 2; w++) {
      const i = w ? second : first; if (i < 0) continue;
      let s = null; for (let k = 0; k < 3; k++) if (rec.s[k].i === i) s = rec.s[k];
      if (!s) { for (let k = 0; k < 3; k++) { const q = rec.s[k]; if (!q.top && (q.i < 0 || q.i !== first && q.i !== second) && (!s || q.a < s.a)) s = q; } if (!s) continue; s.i = i; s.a = 0; s.y.fill(floor); }
      s.top = true; s.y.fill(floor); s.cut = 99; if (.65 * (w ? f2 : f1) / (sum + .12) < .035) continue;
      s.seen = under || ctx.physics?.crossed(lamps.x[i], lamps.z[i], x, z, floor + 1) ? 0 : 1;
      if (vehicle || !s.seen) continue;
      const dx = x - lamps.x[i], dz = z - lamps.z[i], d = Math.hypot(dx, dz) || .001, ux = dx / d, uz = dz / d;
      const len = length(lamps.y[i] - floor, d, top), from = -.3, step = (len + .45) / SEGS;
      // the floor under each strip; a drop, or a house (asked at every other strip), ends the shadow there
      const here = geo.floor?.(x, z, floor + .5) ?? 0;
      let ended = false;
      for (let j = 0; j < SEGS; j++) {
        const r = from + (j + .5) * step, tx = x + ux * r, tz = z + uz * r;
        const h = ended ? here : (geo.floor?.(tx, tz, floor + .5) ?? 0) - here;
        if (!ended && r > .3 && (Math.abs(h) > .6 || j & 1 && geo.inBuilding(tx, tz))) { ended = true; s.cut = r - step * .5; }
        s.y[j] = floor + (ended ? 0 : h);
      }
      if (ctx.physics?.crossed(x, z, x + ux * len, z + uz * len, floor + 1)) s.cut = Math.min(s.cut, ctx.physics.crossed(x, z, x + ux * len * .5, z + uz * len * .5, floor + 1) ? len * .3 : len * .7);
    }
  }

  // one instance: origin, the two ground axes of its frame, the quad in that frame, and the numbers the outline needs
  function place(x, y, z, ax, az, bx, bz, x0, x1, z0, z1) {
    const o = count * 16, m = mesh.instanceMatrix.array, e = count * 4;
    m[o] = ax; m[o+1] = 0; m[o+2] = az; m[o+3] = 0; m[o+4] = 0; m[o+5] = 1; m[o+6] = 0; m[o+7] = 0;
    m[o+8] = bx; m[o+9] = 0; m[o+10] = bz; m[o+11] = 0; m[o+12] = x; m[o+13] = y; m[o+14] = z; m[o+15] = 1;
    E[e] = (x1 - x0) / 2; E[e+1] = (z1 - z0) / 2; E[e+2] = (x0 + x1) / 2; E[e+3] = (z0 + z1) / 2;
    return e;
  }

  // the outline of a person as lamp i throws it: the step is the one the body is drawn with (lib/people-shader.js)
  function body(m, rec, s, i, x, z, floor, yaw, sc, a) {
    const dx = x - lamps.x[i], dz = z - lamps.z[i], d = Math.hypot(dx, dz); if (d < .05 || count >= MAX) return;
    const ux = dx / d, uz = dz / d;
    const pose = m?.pose, amp = m ? m.walkA || 0 : rec.walk, run = m?.run || 0, C = m?.C || rec.stride || 1.25, phase = m ? m.phase || 0 : rec.ph;
    const drop = pose ? clamp(pose[K.drop], 0, .75) : 0, top = (1.75 - drop) * sc;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    // how much of "forward" and of "right" shows across the shadow
    const lf = fx * uz - fz * ux, lr = rx * uz - rz * ux;
    const st = .61 - .25 * run, reachFoot = C * st * .5, w = 6.28318 * phase, k = clamp(C / 1.2, 0, 1.3) * amp, swing = (.42 + .33 * run) * k;
    let widest = .28;
    const e = count * 4;
    for (let side = 0; side < 2; side++) {
      let u = (phase + side * .5) % 1; if (u < 0) u += 1;
      let f, lift = 0;
      if (u < st) f = reachFoot - C * u;
      else { const t = (u - st) / (1 - st); f = -reachFoot + 2 * reachFoot * t * t * (3 - 2 * t); lift = (.04 + .12 * run) * Math.sin(Math.PI * t); }
      const sign = side ? 1 : -1;
      // a standing person keeps the feet a little apart, whatever the lamp's direction
      const foot = sign * (.09 * lr + .035 * (1 - amp)) + f * amp * lf + (pose ? (side ? pose[K.lRo] : -pose[K.lLo]) * .9 * lr : 0);
      const arm = pose ? pose[side ? K.aRp : K.aLp] : .02, out = pose ? pose[side ? K.aRo : K.aLo] : .11, elbow = pose ? pose[side ? K.aRe : K.aLe] : .22, free = pose ? pose[side ? K.swR : K.swL] : 1;
      const pitch = arm + free * swing * Math.cos(w + (side ? .16 : 3.3)), bend = pitch + elbow + free * .25 * k;
      const hand = sign * (.20 + .56 * Math.sin(out)) * lr + .29 * (Math.sin(pitch) + Math.sin(bend)) * lf;
      L[e + side] = foot; L[e + 2 + side] = hand; Q[e + side] = lift * amp;
      T[e + side] = 1.40 - drop - .29 * (Math.cos(pitch) + Math.cos(bend)) * Math.cos(out);
      widest = Math.max(widest, Math.abs(foot) + .1, Math.abs(hand) + .07);
    }
    const H = lamps.y[i] - floor, len = length(H, d, top), near = Math.max(d, len / .8, .35), virtual = top * (near + len) / len;
    const half = widest * sc * (near + len) / near + .08;
    place(x, floor + .03, z, uz, -ux, ux, uz, -half, half, -.3, len + .15);
    Q[e+2] = drop; Q[e+3] = lr; T[e+2] = s.cut; T[e+3] = Math.abs(lf);
    S[e] = a * 1.12 / (1 + .06 * len); S[e+1] = 1 + clamp(sc - .5, 0, .99); S[e+2] = near; S[e+3] = virtual;
    for (let j = 0; j < 4; j++) { Y0[e+j] = s.y[j] - floor; Y1[e+j] = s.y[j+4] - floor; }
    count++;
  }

  // the outline of a vehicle: the lamp is taken into the vehicle's own frame (x to its right, z to its back)
  function vehicle(m, v, i, x, z, floor, yaw, a, belly) {
    if (count >= MAX) return;
    const t = v?.t, two = !!t?.two, big = m.kind === 'bus' || m.kind === 'tram';
    const c = Math.cos(yaw), n = Math.sin(yaw), wx = lamps.x[i] - x, wz = lamps.z[i] - z;
    const lx = wx * c - wz * n, lz = wx * n + wz * c, dist = Math.hypot(lx, lz);
    const hw = two ? .3 : m.hw, hl = m.hl, side = t?.side;
    const rider = two && (m.ref === 'player' || !!(v.flags & DRIVER));
    // a two-wheeler lying on the ground throws nothing to speak of; a car on its side or roof is just a box
    const over = Math.abs(v?.roll || 0) > .9;
    if (two && (over || v.down)) return;
    const height = big ? 3.05 : two ? (rider ? 1.75 : 1.05) : over ? hw * 1.8 : side ? side.roof : t?.h || 1.5;
    // never so low a lamp that the shadow runs for ever
    const ly = Math.max(lamps.y[i] - floor, height + .6, height * (1 + dist / 5));
    const k = ly / (ly - height);
    const x0 = Math.min(-hw, lx + (-hw - lx) * k) - .25, x1 = Math.max(hw, lx + (hw - lx) * k) + .25;
    const z0 = Math.min(-hl, lz + (-hl - lz) * k) - .25, z1 = Math.max(hl, lz + (hl - lz) * k) + .25;
    const e = place(x, floor + .045, z, c, -n, n, c, x0, x1, z0, z1);
    L[e] = lx; L[e+1] = ly; L[e+2] = lz; L[e+3] = hw;
    const length = Math.hypot(x1 - x0, z1 - z0);
    S[e] = a * 1.1 / (1 + .025 * length); S[e+1] = two ? 4 : 2; S[e+2] = belly; S[e+3] = 0;
    // how much the windows let through; a van or a lorry's cab has few
    T[e] = big ? .45 : side?.load ? .25 : .55; T[e+1] = 0; T[e+2] = 0; T[e+3] = 0;
    Y1[e] = 0; Y1[e+1] = 0; Y1[e+2] = 0; Y1[e+3] = 0; Y0[e] = 0; Y0[e+1] = 0; Y0[e+2] = 0; Y0[e+3] = 0;
    if (two) { Q[e] = t.wb || 1.1; Q[e+1] = t.wr || .32; Q[e+2] = rider ? 1 : 0; Q[e+3] = t.kind === 'bike' ? 0 : 1; }
    else if (over) { Q[e] = hl; Q[e+1] = 0; Q[e+2] = height; Q[e+3] = height; }
    else if (big) { Q[e] = hl; Q[e+1] = .34; Q[e+2] = 1.2; Q[e+3] = 3.05; Y0[e] = hl - .05; Y0[e+1] = hl - .25; Y0[e+2] = -hl + .2; Y0[e+3] = -hl + .08; }
    else {
      const belt = side?.belt ?? height * .63, cab = side?.cab;
      Q[e] = hl; Q[e+1] = side?.sill ?? .25; Q[e+2] = belt; Q[e+3] = height;
      // where the cabin starts and ends, front (bottom, top) and back (top, bottom)
      Y0[e] = cab ? cab[0] : hl * .42; Y0[e+1] = cab ? cab[1] : hl * .12; Y0[e+2] = cab ? cab[2] : -hl * .55; Y0[e+3] = cab ? cab[3] : -hl * .75;
      const load = side?.load; if (load) { Y1[e] = load[0]; Y1[e+1] = load[1]; Y1[e+2] = load[2]; Y1[e+3] = load[3]; }
    }
    count++;
  }

  // one person (vehicleOf undefined) or one vehicle: keeps what was found, draws the shadow of each lamp that counts
  function one(key, m, dt, x, z, floor, yaw, sc, top, v, isVehicle, lampsWanted, night) {
    const dist = Math.hypot(x - camera.position.x, z - camera.position.z); if (dist > reach || count >= MAX) return;
    let rec = memory.get(key); if (!rec) { memory.set(key, rec = record()); rec.px = x; rec.pz = z; }
    // the player has no body drawn to take the step from: it is worked out from the ground covered
    if (!m && !isVehicle) {
      const gone = Math.hypot(x - rec.px, z - rec.pz), speed = dt ? gone / dt : 0; rec.px = x; rec.pz = z;
      rec.stride = speed > 4 ? 2.1 : 1.3;
      rec.walk = (rec.walk || 0) + (Math.min(1, speed / 1.2) - (rec.walk || 0)) * Math.min(1, dt * 8);
      if (gone < 2) rec.ph = (rec.ph + gone / rec.stride) % 1;
    }
    // somebody else's record (a slot of the crowd used again), or a while out of sight: start afresh
    if (clock - rec.at > 1 || Math.abs(x - rec.lx) + Math.abs(z - rec.lz) > 5) rec.fresh = true;
    rec.lx = x; rec.lz = z;
    // one who has covered ground since the last look is not left waiting (a car passes a lamp in a second)
    if ((rec.fresh || clock >= rec.t || Math.abs(x - rec.x) + Math.abs(z - rec.z) > 3) && looks < LOOKS) {
      const fresh = rec.fresh;
      // far away less often; one who has not moved keeps what was found, for two seconds
      rec.t = clock + EVERY * (fresh ? .5 + Math.random() : dist > 22 ? 4 : dist > 12 ? 2 : 1);
      if (fresh || Math.abs(x - rec.x) + Math.abs(z - rec.z) > .25 || clock - rec.looked > 2) {
        if (fresh) for (let k = 0; k < 3; k++) { rec.s[k].i = -1; rec.s[k].a = 0; }
        look(rec, x, z, floor, top, isVehicle, lampsWanted); rec.x = x; rec.z = z; rec.looked = clock;
      }
      if (fresh) for (let k = 0; k < 3; k++) { const s = rec.s[k]; s.vis = s.seen; s.a = -1; }
      rec.fresh = false;
    }
    rec.at = clock; if (rec.fresh) return;
    const far = clamp((reach - dist) / 10, 0, 1), ease = Math.min(1, dt * 6);
    let belly = .55 * night;
    for (let k = 0; k < 3; k++) {
      const s = rec.s[k], i = s.i; if (i < 0) continue;
      // the lamp is down
      if (!lamps.alive(i)) { s.i = -1; s.a = 0; continue; }
      const f = strength(i, x, z, floor); s.vis += (s.seen - s.vis) * ease;
      const to = s.top ? .68 * night * s.vis * f / (rec.sum + .12) : 0;
      // passing from lamp to lamp one fades as the other comes
      s.a = s.a < 0 ? to : s.a + (to - s.a) * ease;
      const a = s.a * far; if (a < .04) continue;
      if (isVehicle) { vehicle(m, v, i, x, z, floor, yaw, a, belly * far); belly = 0; }
      else body(m, rec, s, i, x, z, floor, yaw, sc, a);
    }
  }

  return {
    mesh, near,
    update(dt) {
      clock += dt; frame++; count = 0; looks = 0; const night = uniforms.uNight.value, quality = ctx.quality, P = ctx.player;
      // how much the viewer stands among lit lamps (0..1), for whoever softens the moon's shadows (lib/people-view.js)
      if (frame % 6 === 1) {
        let sum = 0; if (night > .05 && quality > 0) { const cx = camera.position.x, cz = camera.position.z, n = near(cx, cz, 30, found); for (let k = 0; k < n; k++) sum += 1 - Math.hypot(lamps.x[found[k]] - cx, lamps.z[found[k]] - cz) / 30; }
        amongLamps = Math.min(1, sum * 1.5);
      }
      ctx.lampLight = amongLamps;
      if (night > .05 && quality > 0 && camera.position.y < 80) {
        const lampsWanted = quality > 1 ? 2 : 1; range = quality > 1 ? 38 : 22;
        reach = Math.min(reach, range); const fx = camera.position.x, fz = camera.position.z;
        if (ctx.mode === 'walk' && !ctx.driver && !ctx.deep) one(P, null, dt, P.x, P.z, geo.floor?.(P.x, P.z) ?? 0, P.yaw || 0, 1, 1.75, null, false, lampsWanted, night);
        ctx.movers?.near(fx, fz, reach, movers);
        for (let k = 0; k < movers.length; k++) {
          const m = movers[k], v = m.ref === 'player' ? ctx.traffic?.driving?.v : m.ref;
          if (m.hidden || m.deep || v?.deep || m === v?.joint) continue;
          if (m.kind === 'ped') {
            // the player on foot is already done above
            if (m.ref === 'player' || m.state === 'fall' || m.y > .6) continue;
            const floor = m.fl ?? geo.floor?.(m.x, m.z) ?? 0; if (floor < -1) continue;
            const sc = m.scale || 1; one(m, m, dt, m.x, m.z, floor, m.yaw, sc, 1.75 * sc, null, false, lampsWanted, night); continue;
          }
          const t = v?.t, road = geo.roadFloor?.(m.x, m.z) || 0, floor = road + (t && !v.sec ? groundOf(geo, v) : 0);
          one(m, m, dt, m.x, m.z, floor, m.yaw, 1, 1.5, v, true, lampsWanted, night);
        }
        // too many for the mesh: draw a little less far rather than drop some at random
        reach = count >= MAX ? Math.max(12, reach * .96) : Math.min(range, reach + dt * 6);
      }
      mesh.count = count; mesh.visible = count > 0;
      if (count) for (let k = 0; k < uploads.length; k++) {
        const u = uploads[k]; u.range.count = count * u.a.itemSize; u.a.updateRanges.length = 0; u.a.updateRanges.push(u.range); u.a.needsUpdate = true;
      }
    },
  };
}
