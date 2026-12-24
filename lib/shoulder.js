// A person carried over the right shoulder, fireman fashion: belly on the shoulder, legs hanging in front held by an arm
// behind the knees, trunk, arms and head hanging down the back. The limp body is posed, not simulated, while it is held:
// joint angles cannot stretch or jitter, and the ragdoll of layers/people.js takes over from exactly that pose when it is
// let go of. The carrier squats, stands and sets down as recorded people do (lib/carry-data.js).
//
// Positions below are in the carrier's own frame: x to the right, y up from the feet, z backwards.
import * as THREE from 'three';
import { K } from './people-pose.js';
import { FPS, CLIPS } from './carry-data.js';

export const LOAD = 1.5, PUT = 1.7, TOSS = .5;
const N = 13, HL = 0, HR = 1, SL = 2, SR = 3, EL = 5, ER = 6, AL = 7, AR = 8, KL = 9, KR = 10;
const RAD = [.11, .11, .09, .09, .11, .06, .06, .05, .05, .07, .07, .06, .06];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = f => { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;

// ---- the recorded carrier
let clips;
function load() {
  if (clips) return clips; clips = {};
  for (const [name, c] of Object.entries(CLIPS)) {
    const bin = atob(c.data), raw = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    const data = Float32Array.from(new Int16Array(raw.buffer), v => v / 1000), n = data.length / (N * 3);
    const shoulders = Array.from({ length: n }, (_, f) => (data[f*39 + SL*3+1] + data[f*39 + SR*3+1]) / 2), top = Math.max(...shoulders);
    clips[name] = { data, n, travel: c.travel, drop: shoulders.map(y => top - y), hips: Array.from({ length: n }, (_, f) => (data[f*39+1] + data[f*39+4]) / 2) };
  }
  return clips;
}
const at = (list, u) => { const t = clamp(u, 0, 1) * (list.length - 1), i = Math.floor(t), j = Math.min(list.length - 1, i + 1); return list[i] + (list[j] - list[i]) * (t - i); };
function frame(c, u, out) { const t = clamp(u, 0, 1) * (c.n - 1), i = Math.floor(t), j = Math.min(c.n - 1, i + 1), f = t - i; for (let k = 0; k < 39; k++) out[k] = c.data[i*39+k] + (c.data[j*39+k] - c.data[i*39+k]) * f; return out; }

// ---- poses of the carried body: joint angles (as lib/people-pose.js), where its hips are, how its hips are turned
const make = () => ({ a: new Float32Array(30), at: V(), q: new THREE.Quaternion() });
const M = new THREE.Matrix4(), X = V(), Y = V(), Z = V();
// up = from the hips towards the head, back = the way the back of the hips faces
function turned(q, up, back) { Y.copy(up).normalize(); Z.copy(back).addScaledVector(Y, -back.dot(Y)).normalize(); X.crossVectors(Y, Z); return q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); }
function set(o, list) { o.a.fill(0); for (const k in list) o.a[K[k]] = list[k]; return o; }
const PERIODIC = new Set(['aLp', 'aRp', 'aLt', 'aRt', 'lLp', 'lRp'].map(k => K[k]));
const mixA = (a, b, t, i) => { let d = b - a; if (PERIODIC.has(i)) d -= TAU * Math.round(d / TAU); return a + d * t; };
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), pa = V(), pb = V(), pc = V();
// from a to b passing near m, as one smooth curve
function through(a, m, b, w, out) {
  pc.copy(m.at).multiplyScalar(1.6).addScaledVector(pa.copy(a.at).add(b.at), -.3); pa.copy(a.at).lerp(pc, w); pb.copy(pc).lerp(b.at, w); out.at.copy(pa).lerp(pb, w);
  qa.copy(a.q).slerp(m.q, w); qb.copy(m.q).slerp(b.q, w); out.q.copy(qa).slerp(qb, w);
  for (let i = 0; i < 30; i++) out.a[i] = mixA(mixA(a.a[i], m.a[i], w, i), mixA(m.a[i], b.a[i], w, i), w, i);
  return out;
}

export class Shoulder {
  constructor(ctx, p) {
    this.ctx = ctx; this.p = p; this.phase = 'load'; this.t = 0; load();
    this.from = make(); this.mid = make(); this.to = make(); this.now = make(); this.on = make();
    this.fit = { x: .22, back: .4, legs: .35 }; this.walk = 0; this.gait = 0; this.swing = 0; this.swingV = 0; this.speed = 0; this.last = null; this.lay = null;
    this.clock = 0; this.dip = 0; this.pts = new Float32Array(39); this.fpts = new Float32Array(39); this.tmp = new Float32Array(39); this.figure = null; this.reach = [V(), V()]; this.holding = [V(), V(), V()];
    this.grabbed = null;
  }
  // the carrier: feet, floor under them, the way they face, and whether they are seen from their own eyes
  place(f) { this.f = f; this.cos = Math.cos(f.yaw); this.sin = Math.sin(f.yaw); this.sc = f.scale; this.shTop = f.fp ? 1.5 : 1.41 * f.scale + .08; }
  world(local, out) { const { x, z, floor } = this.f, c = this.cos, s = this.sin; return out.set(x + local.x * c + local.z * s, floor + local.y, z + local.z * c - local.x * s); }
  local(world, out) { const { x, z, floor } = this.f, c = this.cos, s = this.sin, dx = world.x - x, dz = world.z - z; return out.set(dx * c - dz * s, world.y - floor, dx * s + dz * c); }

  // the pose the body is drawn in right now, taken over as the start of the lift
  begin() {
    const p = this.p, q = p.pose, o = this.from, E = new THREE.Euler(-q[K.tilt], p.yaw, q[K.side], 'YZX'), H = this.height;
    o.a.set(q.subarray(0, 30)); o.q.setFromEuler(E);
    this.grabbed = { at: V(p.x, (p.fl || 0) + p.y + (.95 - q[K.drop]) * p.scale + H(p.x, p.z), p.z), q: o.q.clone() };
  }
  height = (x, z) => this.ctx.geo.height?.(x, z) ?? 0;

  // free distance from the feet towards a direction of the carrier's frame
  clear(dx, dz, max, ox = 0) {
    const { x, z, floor } = this.f, geo = this.ctx.geo, c = this.cos, s = this.sin, wx = dx * c + dz * s, wz = dz * c - dx * s, bx = x + ox * c, bz = z - ox * s;
    const open = geo.free(x, z, .05, true), y = floor + 1.2;
    for (let d = .1; d <= max + .001; d += .1) {
      const px = bx + wx * d, pz = bz + wz * d;
      if (open && !geo.free(px, pz, .06, true)) return d - .1;
      if (this.ctx.physics?.crossed(x, z, px, pz, y) || this.ctx.shells?.some(h => h.has(x, z) && h.segment(x, y + this.height(x, z), z, px - x, 0, pz - z))) return d - .1;
    }
    return max;
  }
  // near walls and in rooms (whose walls only their own layer knows) the body hangs closer to the carrier
  measure(dt) {
    const f = this.f, T = this.fit, k = Math.min(1, dt * 10);
    const x = f.indoors ? .2 : clamp(this.clear(1, 0, .6) - .22, .08, .22), back = f.indoors ? .38 : this.clear(0, 1, 1.1, x), front = f.indoors ? .42 : this.clear(0, -1, 1.2, x);
    T.x += (x - T.x) * k; T.back += (back - T.back) * Math.min(1, dt * (back < T.back ? 18 : 5)); T.legs += (front - T.legs) * Math.min(1, dt * (front < T.legs ? 18 : 5));
  }

  // over the shoulder; drop = how far the carrier's knees have let it down
  carried(o, drop, lean = 0) {
    const f = this.f, s = this.p.scale, T = this.fit, fp = f.fp;
    const theta = Math.min(.38 + lean, Math.asin(clamp((T.back - .2) / .68, .05, .9)));                  // trunk, from hanging straight down
    const phi = Math.min(fp ? 1.08 : .3, Math.asin(clamp((T.legs - (fp ? .24 : .16)) / .85, .03, .95)));   // legs, likewise, forwards
    const tip = .08, sway = this.swing, b = this.gait, step = this.walk * TAU;
    set(o, {
      pitch: Math.PI / 2 - theta - tip, nod: -.12 + sway * .5,
      aLp: Math.PI - theta + .06 + sway + Math.sin(step) * .05 * b, aRp: Math.PI - theta - .04 + sway * .8 - Math.sin(step) * .05 * b, aLo: .1, aRo: .2, aLe: .24, aRe: .36,
      lLp: Math.PI / 2 - phi + tip - sway * .25, lRp: Math.PI / 2 - phi + tip + .07 - sway * .2, lLo: .0, lRo: .02, lLk: .16 + sway * .2 + Math.sin(step * 2) * .03 * b, lRk: .26 + sway * .2 - Math.sin(step * 2) * .03 * b, lLf: -.5, lRf: -.4,
    });
    const bob = (at(clips.walk.hips, this.walk) - this.mean) * 1.3 * b;
    o.at.set(T.x + (fp ? .11 * clamp((T.x - .08) / .14, 0, 1) : .01) + Math.sin(step) * .012 * b, this.shTop + .1 * s - drop + bob + (fp ? .03 : 0), fp ? -.06 : -.01);
    turned(o.q, X.set(0, -tip, 1).clone(), Y.set(0, 1, tip).clone());
    return o;
  }
  get mean() { return this._mean ??= clips.walk.hips.reduce((a, b) => a + b, 0) / clips.walk.hips.length; }

  // ---- each frame: the body's pose for now, written on the person; true once a put down or a throw is complete
  update(dt, f) {
    this.place(f); this.clock += dt; this.t += dt;
    const p = this.p;
    // how the carrier moves: the step and the swing of what hangs
    const moved = this.last ? Math.hypot(f.x - this.last.x, f.z - this.last.z) : 0, fwd = this.last && dt ? -((f.x - this.last.x) * this.sin + (f.z - this.last.z) * this.cos) / dt : 0;
    this.last = { x: f.x, z: f.z }; const v = moved < 1 && dt ? moved / dt : 0;
    this.walk = (this.walk + (moved < 1 ? moved : 0) / clips.walk.travel) % 1; this.gait += (Math.min(1, v / 1.5) - this.gait) * Math.min(1, dt * 6);
    const acc = dt ? clamp((fwd - this.speed) / dt, -8, 8) : 0; this.speed += (fwd - this.speed) * Math.min(1, dt * 8);
    for (let i = 0, h = Math.min(dt, .05) / 3; i < 3; i++) { this.swingV += (-22 * this.swing - 3.5 * this.swingV + acc * .22 + Math.sin(this.walk * TAU * 2) * this.gait * 1.1) * h; this.swing = clamp(this.swing + this.swingV * h, -.25, .25); }
    this.measure(this.phase === 'load' && this.t <= dt ? 1 : dt);
    const out = this.now; let done = false, drop = 0;
    if (this.phase === 'load') {
      const u = Math.min(1, this.t / LOAD), c = u < .34 ? u / .34 * .45 : .45 + (u - .34) / .66 * .55; drop = at(clips.lift.drop, c);
      const from = this.from, G = this.grabbed; this.local(X.set(G.at.x, G.at.y - this.height(f.x, f.z), G.at.z), from.at); from.q.copy(qa.setFromAxisAngle(UP, -f.yaw)).multiply(G.q);
      // half way: stood up against the carrier's right side, folding over the shoulder
      const s = p.scale, m = set(this.mid, { pitch: .55, nod: .45, aLp: .5, aRp: .25, aLo: .2, aRo: .14, aLe: .35, aRe: .3, lLp: .5, lRp: .3, lLo: .05, lRo: .05, lLk: .7, lRk: .4, lLf: -.4, lRf: -.3 });
      const room = this.clear(0, -1, .7, .28);
      m.at.set(.32, this.shTop - .5 * s - drop, -clamp(room - .2, .2, .48)); turned(m.q, UP, Z.set(0, 0, -1).clone());
      through(from, m, this.carried(this.on, drop), ease((u - .18) / .7), out);
      if (u >= 1) { this.phase = 'carry'; this.t = 0; }
    } else if (this.phase === 'carry') { this.carried(out, 0); }
    else if (this.phase === 'put') {
      const u = Math.min(1, this.t / PUT), c = clips.set, w = ease((u - .05) / .8); drop = at(c.drop, u) * .85;
      const s = p.scale, L = this.lay, dir = X.set(L.dx, 0, L.dz).clone();
      const m = set(this.mid, { pitch: .2, nod: .3, aLp: .4, aRp: .4, aLo: .25, aRo: .25, aLe: .4, aRe: .4, lLp: 1.25, lRp: 1.15, lLo: .1, lRo: .1, lLk: .9, lRk: .6 });
      m.at.set(L.mx, .42 * s, L.mz); turned(m.q, UP, dir);
      const e = set(this.to, { nod: -.05, aLp: .08, aRp: .16, aLo: .42, aRo: .34, aLe: .3, aRe: .5, lLp: .02, lRp: .08, lLo: .13, lRo: .1, lLk: .08, lRk: .2, lLf: -.5, lRf: -.3 });
      e.at.set(L.x, .13 * s, L.z); turned(e.q, dir, Y.set(0, -1, 0).clone());
      through(this.carried(this.on, at(c.drop, Math.min(u, .25)) * .85), m, e, w, out);
      done = u >= 1;
    } else {      // heaved up and shoved off the shoulder, feet first
      const u = Math.min(1, this.t / TOSS), room = this.clear(0, -1, 1.4, .2), s = p.scale;
      const m = this.carried(this.mid, .14, -.2); m.at.y += .06; m.at.z += .08; if (this.f.fp) m.at.x += .1;
      const e = set(this.to, { pitch: .45, nod: -.2, aLp: 2.6, aRp: 2.2, aLo: .5, aRo: .5, aLe: .6, aRe: .7, lLp: .9, lRp: .6, lLo: .15, lRo: .15, lLk: .4, lRk: .9, lLf: -.4, lRf: -.4 });
      e.at.set(this.f.fp ? .34 : .14, this.shTop + .16 * s, -clamp(room - .9, 0, .55)); turned(e.q, X.set(0, .45, .9).clone(), Y.set(0, .9, -.45).clone());
      through(this.carried(this.on, 0), m, e, u * u * (1.6 - .6 * u), out);
      done = u >= 1;
    }
    this.dip = Math.min(.6, drop * .9);
    this.apply(out);
    return done;
  }
  // written on the person: where their hips are and how they are turned, and the angles of the joints
  apply(o) {
    const p = this.p, q = p.pose, f = this.f, s = p.scale, E = this.E ||= new THREE.Euler();
    this.world(o.at, X); const x = X.x, z = X.z, y = X.y + this.height(f.x, f.z) - this.height(x, z) - f.floor;
    q.set(o.a); p.roll = 0; if (p.row) p.row[56] = p.row[57] = 0;
    E.setFromQuaternion(qb.setFromAxisAngle(UP, f.yaw).multiply(o.q), 'YZX'); p.yaw = E.y; q[K.side] = E.z; q[K.tilt] = -E.x;
    p.x = x; p.z = z; p.fl = f.floor; q[K.drop] = .95 - y / s;
    // nothing goes into the ground on the way
    p.y = 10; this.ctx.people.joints(p, this.pts); p.y = 0;
    let low = 0; for (let i = 0; i < N; i++) low = Math.min(low, this.pts[i*3+1] - 10 - RAD[i] * s);
    if (low < 0) q[K.drop] += low / s;
    this.ctx.people.posed(p, this.pts);
  }

  // ---- setting down: the first way of laying them out that has room (head away, across to either side)
  put() {
    if (this.phase !== 'carry') return false;
    const s = this.p.scale, ways = [
      { dx: 0, dz: -1, x: 0, z: -.95, mx: .15, mz: -.75, need: [[0, -1, 1.95, 0]] },
      { dx: 1, dz: 0, x: 0, z: -.8, mx: 0, mz: -.75, need: [[1, 0, 1, 0], [-1, 0, 1, 0], [0, -1, 1.05, 0]] },
      { dx: -1, dz: 0, x: 0, z: -.8, mx: 0, mz: -.75, need: [[1, 0, 1, 0], [-1, 0, 1, 0], [0, -1, 1.05, 0]] },
    ];
    let best = null, score = -1;
    for (const w of ways) { if (this.f.indoors) { best = ways[0]; break; } const k = Math.min(...w.need.map(([x, z, d, o]) => Math.min(1, this.clear(x, z, d * s + .05, o) / (d * s)))); if (k > score + .02) { best = w; score = k; } if (k > .95) break; }
    const front = this.f.indoors ? 2 : this.clear(0, -1, 2.1);
    this.lay = { ...best, z: -clamp(front - (best.dz ? .95 : .3), .15, -best.z), mz: -clamp(front - .3, .15, -best.mz) };
    this.phase = 'put'; this.t = 0; return true;
  }
  toss() { if (this.phase !== 'carry') return false; this.phase = 'toss'; this.t = 0; return true; }

  // ---- the arm that holds them: round the legs from the outside, behind the knees. sh = the carrier's right shoulder (world)
  hug(sh, elbow, wrist) {
    const P = this.pts, leg = (h, k, t, out) => out.set(P[h*3] + (P[k*3] - P[h*3]) * t, P[h*3+1] - 10 + (P[k*3+1] - P[h*3+1]) * t + this.p.fl, P[h*3+2] + (P[k*3+2] - P[h*3+2]) * t);
    let t = .9; const mid = this.holding[0];
    for (; t > .35; t -= .1) { leg(HL, KL, t, mid).add(leg(HR, KR, t, this.holding[1])).multiplyScalar(.5); if (mid.distanceTo(sh) < .46) break; }
    const c = this.cos, s = this.sin, off = (v, x, y, z) => v.set(mid.x + x * c + z * s, mid.y + y + wide, mid.z + z * c - x * s);
    const wide = /dress|coat/.test(this.p.oname) ? .06 : 0;      // over the skirt, not inside it
    off(elbow, .2, .09, -.06); elbow.sub(sh).setLength(.29).add(sh);
    off(wrist, -.09, .045, -.08); wrist.sub(elbow).setLength(.27).add(elbow);
  }
  // where the two hands of the carrier take hold while lifting or laying down: under the arm, and at the hips
  grips() {
    const P = this.pts, mix = (a, b, t, out) => out.set(P[a*3] + (P[b*3] - P[a*3]) * t, P[a*3+1] - 10 + (P[b*3+1] - P[a*3+1]) * t + this.p.fl, P[a*3+2] + (P[b*3+2] - P[a*3+2]) * t);
    mix(SL, SR, .5, this.reach[0]).lerp(mix(HL, HR, .5, pb), .15); mix(HL, HR, .5, this.reach[1]);
    if (this.local(this.reach[0], pa).x > this.local(this.reach[1], pc).x) { pa.copy(this.reach[0]); this.reach[0].copy(this.reach[1]); this.reach[1].copy(pa); }
    return this.reach;
  }
  // how much the arms are on their way to the body (1) or in their carrying places (0)
  get reaching() { const t = this.t; return this.phase === 'load' ? 1 - ease((t / LOAD - .75) / .25) : this.phase === 'put' ? ease(t / PUT / .25) : this.phase === 'toss' ? 1 : 0; }

  // ---- the same carrier seen from outside (photo mode): the recorded movement with the arms on the body
  pose(figure) {
    const P = this.fpts, f = this.f, sc = figure.scale, c = clips[this.phase === 'put' ? 'set' : 'lift'];
    const u = this.phase === 'load' ? (this.t / LOAD < .34 ? this.t / LOAD / .34 * .45 : .45 + (this.t / LOAD - .34) / .66 * .55) : this.phase === 'put' ? this.t / PUT : 1;
    frame(c, u, P);
    const base = (P[HL*3+2] + P[HR*3+2]) / 2 * (this.phase === 'put' ? 1 : 0);
    for (let i = 0; i < N; i++) { const j = i*3; X.set(P[j] * sc, P[j+1] * sc, (P[j+2] - base) * sc); this.world(X, Y); P[j] = Y.x; P[j+1] = Y.y - f.floor; P[j+2] = Y.z; }
    const v = i => V(P[i*3], P[i*3+1] + f.floor, P[i*3+2]), put = (i, q) => { P[i*3] = q.x; P[i*3+1] = q.y - f.floor; P[i*3+2] = q.z; };
    const dir = (x, y, z) => this.world(V(x, y, z), V()).sub(this.world(V(), V())).normalize();
    const arm = (s, e, h, elbowAt, handAt) => { const S = v(s), E = elbowAt.clone().sub(S).setLength(.295 * sc).add(S), H = handAt.clone().sub(E).setLength(.287 * sc).add(E); put(e, E); put(h, H); };
    const k = this.reaching, grips = this.grips();
    const hang = (s, side) => v(s).addScaledVector(dir(side * .12, -1, -.05), .3 * sc);
    for (const [s, e, h, side, g] of [[SL, EL, AL, -1, 0], [SR, ER, AR, 1, 1]]) {
      const S = v(s), rest = hang(s, side), restHand = rest.clone().addScaledVector(dir(side * .02, -1, -.18), .29 * sc);
      if (side > 0) { const elbow = V(), wrist = V(); this.hug(S, elbow, wrist); rest.copy(elbow); restHand.copy(wrist); }
      const G = grips[g], bent = S.clone().lerp(G, .5).addScaledVector(dir(side * .4, -.3, 0), .12);
      arm(s, e, h, rest.lerp(bent, k), restHand.lerp(G, k));
    }
    figure.y = 0; figure.fl = f.floor; this.ctx.people.figure(figure, P);
  }
}
