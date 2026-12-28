// What somebody does when hit and left standing: the head and the trunk are thrown by the blow (damped springs, so they
// snap and settle instead of drifting), the body is driven back and catches itself with real steps (each foot stays where
// it is put until it is lifted again: legs are solved backwards from the feet), then the arms come up to cover.
import { K } from './people-pose.js';

const HIP = .90, ANKLE = .085, THIGH = .41, CALF = .405;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
const wrap = a => { while (a > Math.PI) a -= 6.283185307; while (a < -Math.PI) a += 6.283185307; return a; };
// springs: [frequency rad/s, damping, lowest, highest]
const SPRING = { nod: [17, .45, -.8, .85], turn: [15, .5, -1.15, 1.15], tip: [15, .45, -.55, .55], pitch: [10.5, .55, -.5, .9], twist: [10, .5, -.75, .75], roll: [10, .55, -.38, .38], drop: [12, .7, -.03, .24], arm: [11, .42, -.9, 1.1], buckle: [9, .8, 0, .9] };
const NAMES = Object.keys(SPRING);
// where the arms go: thrown loose by the blow, covering the head, lowered again while still wary
const POSES = {
  reel:  { aLp: .45, aRp: .45, aLo: .34, aRo: .34, aLe: .95, aRe: .95, aLt: -.2, aRt: .2, pitch: .02, nod: 0, drop: .03, shrug: 0 },
  cover: { aLp: 1.22, aRp: 1.30, aLo: -.02, aRo: -.02, aLe: 2.28, aRe: 2.22, aLt: -.52, aRt: .52, pitch: .20, nod: .26, drop: .07, shrug: 1 },
  belly: { aLp: .46, aRp: .52, aLo: .02, aRo: .02, aLe: 1.75, aRe: 1.68, aLt: -1.05, aRt: 1.05, pitch: .42, nod: .22, drop: .09, shrug: .5 },
  wary:  { aLp: .62, aRp: .68, aLo: .07, aRo: .07, aLe: 1.75, aRe: 1.75, aLt: -.3, aRt: .3, pitch: .07, nod: .10, drop: .04, shrug: .4 },
};
const CH = Object.keys(POSES.reel);
const joints = new Float32Array(39), at = new Float64Array(8), moveOut = [0, 0];
const KLp = [K.lLp, K.lRp], KLo = [K.lLo, K.lRo], KLk = [K.lLk, K.lRk], KLf = [K.lLf, K.lRf];

export class HitReactions {
  constructor(ctx, dolls) { this.ctx = ctx; this.dolls = dolls; }

  start(p) {
    if (p.react) return p.react;
    const R = p.react = { t: 0, age: 0, vx: 0, vz: 0, zone: 'head', from: new Float32Array(30), in: 0, feet: [], s: {}, v: {}, c: {}, cv: {}, last: -1, breath: Math.random() * 6 };
    for (const n of NAMES) R.s[n] = R.v[n] = 0;
    R.armSide = 1; R.legSide = 0;
    this.dolls.place(p, joints);                        // the feet start exactly where they are drawn
    for (let i = 0; i < 2; i++) { const j = (11 + i) * 3; R.feet.push({ x: joints[j], z: joints[j + 2], ax: 0, az: 0, bx: 0, bz: 0, u: -1, dur: .2, lift: 0 }); }
    R.from.set(p.pose.subarray(0, 30));
    for (const n of CH) { R.c[n] = n === 'shrug' ? 0 : p.pose[K[n]] || 0; R.cv[n] = 0; }
    return R;
  }
  stop(p) { if (!p.react) return; p.react = null; p.row[58] = 0; }

  // blow: zone 'head' | 'body' | 'legs'; (dx, dz) the way it travels; (ox, oz) where on the body it lands, from its axis;
  // move: a key of MOVES (lib/fp-fight.js); push = the speed it gives
  hit(p, { zone, dx, dz, ox, oz, move, push, weight = 1 }) {
    const R = this.start(p), c = Math.cos(p.yaw), s = Math.sin(p.yaw), local = (x, z) => [c * x - s * z, s * x + c * z];
    const [lx, lz] = local(dx, dz), [cx, cz] = local(ox, oz), spin = clamp((-cx * lz + cz * lx) * 9, -1.2, 1.2), V = R.v;
    const k = weight * (.9 + Math.random() * .2);
    R.t = 0; R.zone = zone; R.in = Math.max(R.in, .0001);
    R.vx += dx * push * 1.05; R.vz += dz * push * 1.05;
    const round = move === 'hook' || move === 'highkick';
    V.arm += (/kick|teep|round/.test(move) ? 9 : 6) * k; R.armSide = cx < 0 ? -1 : 1;
    if (zone === 'head') {
      const up = move === 'uppercut';
      V.nod += (up ? -27 : -19 * lz) * k; V.turn += spin * (round ? 24 : 15) * k; V.tip += -lx * (round ? 13 : 8) * k - (cx < 0 ? -1 : 1) * 3 * k;
      V.pitch += (up ? -6 : -5.5 * lz) * k; V.twist += spin * 6 * k; V.roll += -lx * 3.5 * k; V.drop += (up ? -.3 : .5) * k;
    } else if (zone === 'body') {
      // the wind goes out: doubling over the fist, whichever way the push goes
      const back = lz < -.3 ? -.6 : 1;
      V.pitch += 9 * back * k; V.nod += 7 * back * k; V.twist += spin * 8 * k; V.roll += -lx * 3 * k; V.drop += 1.4 * k; V.turn += spin * 4 * k;
    } else {
      R.legSide = cx < 0 ? 0 : 1; V.buckle += 9 * k; V.drop += 1.6 * k; V.roll += (cx < 0 ? 1 : -1) * 4 * k; V.pitch += 3 * k; V.nod += 4 * k;
      if (move === 'lowkick') {                              // the struck foot is knocked from where it stood
        V.buckle += 7 * k; const f = R.feet[R.legSide];
        if (f) { f.ax = f.x; f.az = f.z; f.bx = f.x + dx * .28; f.bz = f.z + dz * .28; f.dur = .15; f.lift = .07; f.u = 0; }
      }
    }
  }

  // one frame; face = [x, z] of whoever is feared. Returns seconds since the last blow.
  step(p, dt, face, threat) {
    const R = p.react, G = this.ctx.geo; R.t += dt; R.age += dt;
    // turn to whoever hits (slowly while reeling)
    if (face) { const want = Math.atan2(-(face[0] - p.x), -(face[1] - p.z)), e = wrap(want - p.yaw); p.yaw = wrap(p.yaw + clamp(e, -1, 1) * dt * (R.t < .25 ? .6 : 3.2)); }
    // backing away from somebody very close while covering
    if (threat && R.t > .3 && R.t < 2.4) { const ex = p.x - threat[0], ez = p.z - threat[1], d = Math.hypot(ex, ez) || 1; if (d < .95) { R.vx += ex / d * dt * 4; R.vz += ez / d * dt * 4; } }
    // the body is driven back and slows as the feet take hold; never so far that a planted foot would be dragged
    const damp = Math.exp(-dt * 5.5); R.vx *= damp; R.vz *= damp;
    let nx = p.x + R.vx * dt, nz = p.z + R.vz * dt;
    if (G.move) { const r = G.move(p.x, p.z, nx - p.x, nz - p.z, .25, undefined, moveOut); nx = r[0]; nz = r[1]; }
    for (const f of R.feet) { if (f.u >= 0) continue; const ex = nx - f.x, ez = nz - f.z, d = Math.hypot(ex, ez); if (d > .5 && d > Math.hypot(p.x - f.x, p.z - f.z)) { nx = f.x + ex / d * .5; nz = f.z + ez / d * .5; R.vx *= .7; R.vz *= .7; } }
    p.x = nx; p.z = nz;
    this.steps(p, R, dt);
    this.springs(R, dt);
    this.write(p, R, dt);
    return R.t;
  }

  steps(p, R, dt) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), sc = p.scale;
    // a fighting stance: left foot leading
    let busy = false;
    for (let i = 0; i < 2; i++) {
      const f = R.feet[i]; if (f.u < 0) continue; busy = true;
      f.u = Math.min(1, f.u + dt / f.dur); const k = ease(f.u); f.x = f.ax + (f.bx - f.ax) * k; f.z = f.az + (f.bz - f.az) * k;
      if (f.u >= 1) { f.u = -1; R.last = i; }
    }
    if (busy) return;
    let worst = -1, far = R.t > .5 ? .13 : .19, wx = 0, wz = 0;
    for (let i = 0; i < 2; i++) {
      const x = (i ? .15 : -.14) * sc, z = (i ? .17 : -.13) * sc, ix = p.x + c * x + s * z, iz = p.z - s * x + c * z;
      const f = R.feet[i], d = Math.hypot(f.x - ix, f.z - iz) * (R.last === i ? .75 : 1);
      if (d > far) { far = d; worst = i; wx = ix; wz = iz; }
    }
    if (worst < 0) return;
    const f = R.feet[worst], d = Math.hypot(wx - f.x, wz - f.z);
    f.dur = clamp(.11 + d * .18, .12, .24); f.ax = f.x; f.az = f.z; f.bx = wx + R.vx * f.dur; f.bz = wz + R.vz * f.dur; f.lift = Math.min(.09, .03 + d * .15); f.u = 0;
  }

  springs(R, dt) {
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (const k of NAMES) {
      const [w, z, lo, hi] = SPRING[k]; let s = R.s[k], v = R.v[k];
      for (let i = 0; i < n; i++) { v += (-w * w * s - 2 * z * w * v) * h; s += v * h; if (s > hi) { s = hi; if (v > 0) v = 0; } else if (s < lo) { s = lo; if (v < 0) v = 0; } }
      R.s[k] = s; R.v[k] = v;
    }
  }

  write(p, R, dt) {
    const q = p.pose, S = R.s, want = POSES[R.t < .09 ? 'reel' : R.t < 1.7 ? (R.zone === 'body' && R.t < 1.1 ? 'belly' : 'cover') : 'wary'];
    // the arms move like arms: speed up, slow down, no jump and no endless glide
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, w = R.t < .09 ? 22 : 15;
    for (const k of CH) { let s = R.c[k], v = R.cv[k]; for (let i = 0; i < n; i++) { v += (w * w * (want[k] - s) - 1.75 * w * v) * h; s += v * h; } R.c[k] = s; R.cv[k] = v; }
    const C = R.c, hurt = clamp((100 - p.hp) / 80, 0, 1), breath = Math.sin(R.age * (7 + 4 * hurt) + R.breath), tired = clamp(R.t - .5, 0, 1);
    q.fill(0, 0, 30);
    q[K.swL] = q[K.swR] = 0;
    for (const k of CH) if (k !== 'shrug') q[K[k]] = C[k];
    q[K.lLo] = q[K.lRo] = 0;
    q[K.pitch] += S.pitch + breath * .025 * hurt * tired; q[K.nod] += S.nod - breath * .02 * hurt * tired; q[K.turn] = S.turn; q[K.tip] = S.tip; q[K.twist] = S.twist; q[K.roll] = S.roll;
    // the arm on the side of the blow flies further
    const l = R.armSide < 0 ? 1 : .55, r = R.armSide < 0 ? .55 : 1;
    q[K.aLo] += S.arm * .55 * l; q[K.aRo] += S.arm * .55 * r; q[K.aLp] += S.arm * .28 * l; q[K.aRp] += S.arm * .28 * r; q[K.aLe] -= S.arm * .4 * l; q[K.aRe] -= S.arm * .4 * r;
    p.row[58] = Math.max(0, C.shrug);

    // legs, backwards from the feet
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), sc = p.scale, hipX = p.hipX;
    let drop = C.drop + Math.max(0, S.drop) + breath * .006 * tired;
    for (let i = 0; i < 2; i++) {
      const f = R.feet[i], side = i ? 1 : -1, ex = (f.x - p.x) / sc, ez = (f.z - p.z) / sc;
      const x = c * ex - s * ez - side * hipX, z = s * ex + c * ez, up = f.u >= 0 ? Math.sin(Math.PI * f.u) * f.lift : 0;
      const flat2 = x * x + z * z, reach = Math.sqrt(Math.max(.05, (THIGH + CALF - .006) ** 2 - flat2));
      drop = Math.max(drop, HIP - ANKLE - up - reach);       // hips sink as far as the longer leg needs
      at[i * 4] = x; at[i * 4 + 1] = z; at[i * 4 + 2] = up; at[i * 4 + 3] = side;
    }
    drop = Math.min(drop, .34); q[K.drop] = drop;
    for (let i = 0; i < 2; i++) {
      const x = at[i * 4], z = at[i * 4 + 1], up = at[i * 4 + 2], side = at[i * 4 + 3], give = i === R.legSide ? S.buckle : 0;
      const dy = ANKLE + up - (HIP - drop), flat = Math.hypot(x, dy), fwd = -z, d = clamp(Math.hypot(flat, fwd), .1, THIGH + CALF - .002);
      const out = Math.atan2(side * x, -dy), thigh = Math.atan2(fwd, flat) + Math.acos(clamp((THIGH * THIGH + d * d - CALF * CALF) / (2 * THIGH * d), -1, 1));
      const knee = Math.PI - Math.acos(clamp((THIGH * THIGH + CALF * CALF - d * d) / (2 * THIGH * CALF), -1, 1));
      // the shader adds a little outward angle to every leg: taken off here
      q[KLp[i]] = thigh + give * .25; q[KLo[i]] = out - .012; q[KLk[i]] = knee + give * .55; q[KLf[i]] = knee - thigh + give * .3;
    }
    p.row[56] = p.row[57] = 0;
    // the first instant eases out of whatever they were doing
    if (R.in > 0 && R.in < 1) { R.in += dt / .07; if (R.in < 1) for (let i = 0; i < 30; i++) q[i] = R.from[i] + (q[i] - R.from[i]) * ease(R.in); }
  }
}
