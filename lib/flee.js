// Somebody who has heard shots has one thing to do: get away. They leave their lane and drive on their own, with the
// physics of the player's car (Driving.sub, as in lib/pilot.js): along the streets that lead away from the shooting,
// the wrong way if need be, past red lights, round whatever stands in the road, over the pavement when the street is shut.
// They can crash (from then on the ordinary collision rules of lib/vehicle-hit.js take over) and they can knock a grown
// person down; a child (age 0) they always stop for or steer round. Only a few at a time drive like this: the others
// keep to their lane, in a hurry (lib/vehicles-ai.js). Mixed into Traffic.
import { ON } from './vehicles.js';
import { CAR, BIKE, HIDDEN } from './roadgraph.js';
import { advance, boxes } from './vehicle-hit.js';
import { clear } from './unstick.js';
import { climbOf, riser } from './treads.js';
import { upright } from './rollover.js';

export const MAX_FLEE = 8;
const NEAR = 130, N = 64, STEP = 1 / 120;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const at = { x: 0, z: 0, dx: 0, dz: 0, half: 3, i: 0 }, size = { hw: 0, hl: 0 }, probe = { x: 0, z: 0, yaw: 0, hw: 0, hl: 0 }, hit = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, imp = { x: 0, z: 0, r: 1, vx: 0, vz: 0, mass: 1, by: 'traffic', veh: null };
const SHIFT = [0, -2.4, 2.4, -4.6, 4.6, -6.8, 6.8], shifts = [];

// what stands around the car that is planning now; `walls` and `posts` are narrowed to each spot looked at (lib/unstick.js)
const walls = [], posts = [], movers = [], wallsAt = [], postsAt = [], touching = [];
const spot = { walls: { near: () => wallsAt }, posts: { near: () => postsAt }, inBuilding: () => false };
function narrow(x, z, R) {
  wallsAt.length = postsAt.length = 0;
  for (let i = 0; i < walls.length; i++) { const w = walls[i], a = w.a, b = w.b; if (!(a[0] < x - R && b[0] < x - R || a[0] > x + R && b[0] > x + R || a[1] < z - R && b[1] < z - R || a[1] > z + R && b[1] > z + R)) wallsAt.push(w); }
  for (let i = 0; i < posts.length; i++) { const p = posts[i], r = R + (p.r || 0); if (p.x > x - r && p.x < x + r && p.z > z - r && p.z < z + r) postsAt.push(p); }
}
const child = m => m.kind === 'ped' && m.age === 0;

export const flee = {
  mayBolt(v) {
    const p = v.q[0], f = this.ctx.focus;
    return !v.deep && !v.mode && v.driver !== false && !!p && this.now >= (v.boltT || 0) && this.bolting < MAX_FLEE && !(p.e.flags & HIDDEN) && (v.x - f.x) ** 2 + (v.z - f.z) ** 2 < NEAR * NEAR;
  },
  bolt(v) {
    if (v.dmg > .7) { this.abandon(v, v.sx, v.sz, 4.2); return; }
    if (this.toward(v)) {      // never on towards them: round, or stop, get out and run the other way
      if (this.turnRound(v)) this.stats.turned++; else v.bail = true;
      return;
    }
    const p = v.q[0], lane = p.node ? p.next : p, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    this.manoeuvre(v, 'flee', p, null);
    const M = v.man; M.rx = new Float32Array(N); M.rz = new Float32Array(N); M.half = new Float32Array(N); M.edge = new Array(N); M.way = new Int8Array(N);
    M.node = null; M.i = 0; M.off = 0; M.want = 0; M.rev = 0; M.slow = 0; M.calm = 0; M.run = 0; M.rejudge = false; M.floor = 0;
    // whoever pedals stands on the pedals: all they have, and the bicycle rocks under them
    v.crank ||= 0; v.sprint = v.t.kind === 'bike' ? 1 : 0; M.rig.ped = v.sprint; this.bolting++; this.stats.bolted = (this.stats.bolted || 0) + 1;
    this.head(v, lane.e, fx, fz);
    if (this.now > v.horn) { v.horn = this.now + 2 + Math.random() * 4; this.ctx.bus.emit('horn', { x: v.x, z: v.z, by: v }); }
  },

  // ---- the way: a line along the middle of the streets ahead, chosen at every corner
  // start the line where the car is, along edge e in the sense the car is pointing
  head(v, e, fx, fz) {
    const M = v.man, p = e.p, m = p.length; let best = 1e9, k = 0, u = 0;
    for (let i = 0; i + 3 < m; i += 2) { const dx = p[i+2] - p[i], dz = p[i+3] - p[i+1], l = dx*dx + dz*dz || 1, t = clamp(((v.x - p[i]) * dx + (v.z - p[i+1]) * dz) / l, 0, 1), d = (v.x - p[i] - t*dx) ** 2 + (v.z - p[i+1] - t*dz) ** 2; if (d < best) { best = d; k = i; u = t; } }
    const dir = (p[k+2] - p[k]) * fx + (p[k+3] - p[k+1]) * fz >= 0 ? 1 : -1, half = e.w / 2;
    M.n = 0; M.i = 0; M.floor = Math.hypot(v.x - v.sx, v.z - v.sz) - 6; this.mark(M, p[k] + (p[k+2] - p[k]) * u, p[k+1] + (p[k+3] - p[k+1]) * u, half, e, dir);
    M.node = dir > 0 ? e.b : e.a; M.last = e;
    // the rest of this street, as far as it does not lead back towards the shots
    for (let i = dir > 0 ? k + 2 : k; dir > 0 ? i < m : i >= 0; i += 2 * dir) { if (Math.hypot(p[i] - v.sx, p[i+1] - v.sz) < M.floor) { M.node = null; break; } this.mark(M, p[i], p[i+1], half, e, dir); }
    if (M.n < 2) { M.node = null; this.mark(M, M.rx[0] + fx * 3, M.rz[0] + fz * 3, half, e, dir); }
    this.grow(v);
    M.off = (v.z - M.rz[0]) * ((M.rx[1] - M.rx[0]) || 0) - (v.x - M.rx[0]) * ((M.rz[1] - M.rz[0]) || 0); M.off /= Math.hypot(M.rx[1] - M.rx[0], M.rz[1] - M.rz[0]) || 1; M.off = clamp(M.off || 0, -8, 8);
  },
  // does this street, taken from node n, stay away from the shots all along?
  leadsAway(v, e, n) {
    const p = e.p, floor = Math.max(v.man.floor, Math.hypot(n.x - v.sx, n.z - v.sz) - 6);
    for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i] - v.sx, p[i+1] - v.sz) < floor) return false;
    return true;
  },
  mark(M, x, z, half, e, way) { if (M.n >= N || M.n && Math.hypot(x - M.rx[M.n-1], z - M.rz[M.n-1]) < .5) return; M.rx[M.n] = x; M.rz[M.n] = z; M.half[M.n] = half; M.edge[M.n] = e; M.way[M.n] = way; M.n++; },
  // more street ahead: at each junction the one that leads away from the shots, straight on for preference
  grow(v) {
    const M = v.man, G = this.graph, mask = v.t.kind === 'bike' ? CAR | BIKE : CAR, calm = this.now >= v.scared;
    if (M.i > 12) { const k = M.i - 2; M.rx.copyWithin(0, k, M.n); M.rz.copyWithin(0, k, M.n); M.half.copyWithin(0, k, M.n); M.way.copyWithin(0, k, M.n); M.edge.copyWithin(0, k, M.n); M.n -= k; M.i = 2; }
    let ahead = 0; for (let i = M.i + 1; i < M.n; i++) ahead += Math.hypot(M.rx[i] - M.rx[i-1], M.rz[i] - M.rz[i-1]);
    for (let g = 0; ahead < 60 && M.node && M.n < N - 2 && g < 8; g++) {
      const n = M.node; let best = null, bs = -1e9, bd = 1;
      let ax = n.x - v.sx, az = n.z - v.sz; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
      const k = M.n - 1, ix = M.rx[k] - M.rx[k-1] || 0, iz = M.rz[k] - M.rz[k-1] || 0, il = Math.hypot(ix, iz) || 1;
      for (const e of n.es) {
        if (e === M.last || !(e.flags & mask) || e.flags & HIDDEN) continue; const way = e.a === n ? 1 : -1; if (calm && !G.count(e, way) || !calm && !this.leadsAway(v, e, n)) continue;
        const h = G.heading(e, n), straight = (h[0] * ix + h[1] * iz) / il, s = (h[0] * ax + h[1] * az) * 1.4 + straight * .7 + (straight < -.5 ? -2.5 : 0) + Math.min(e.w, 9) * .05 + Math.random() * .3 - (this.isShut(e, way) ? .8 : 0) - (e.a.es.length < 2 || e.b.es.length < 2 ? 1.5 : 0);
        if (s > bs) { bs = s; best = e; bd = way; }
      }
      if (!best) { M.node = null; return; }
      const p = best.p, half = best.w / 2; let px = M.rx[M.n-1], pz = M.rz[M.n-1];
      for (let j = bd > 0 ? 2 : p.length - 4; bd > 0 ? j < p.length : j >= 0; j += 2 * bd) { ahead += Math.hypot(p[j] - px, p[j+1] - pz); px = p[j]; pz = p[j+1]; this.mark(M, px, pz, half, best, bd); }
      M.node = bd > 0 ? best.b : best.a; M.last = best;
    }
  },
  // the point `d` metres along the line from the segment the car is on, projected from (x, z)
  along(M, x, z, d) {
    let i = M.i;
    for (;;) {
      const dx = M.rx[i+1] - M.rx[i], dz = M.rz[i+1] - M.rz[i], l = Math.hypot(dx, dz) || 1, u = ((x - M.rx[i]) * dx + (z - M.rz[i]) * dz) / l;
      if (i + 2 < M.n && u + d > l) { d += u - l; x = M.rx[i+1]; z = M.rz[i+1]; i++; continue; }
      const s = clamp(u + d, 0, l); at.x = M.rx[i] + dx / l * s; at.z = M.rz[i] + dz / l * s; at.dx = dx / l; at.dz = dz / l; at.half = M.half[i+1]; at.i = i; return at;
    }
  },

  // ---- looking ahead
  // is the car clear at this pose, `d` metres and `t` seconds from now?
  okAt(v, x, z, yaw, d, t) {
    const R = Math.hypot(v.hw, v.hl) + .3; narrow(x, z, R); size.hw = v.hw + .08; size.hl = v.hl + .08;
    if (!clear(spot, x, z, yaw, size)) return false;
    for (let i = 0; i < movers.length; i++) {
      const m = movers[i]; if (m === v.m) continue;
      const kid = child(m);
      if (m.kind === 'ped' && !kid && (d > 8 || m.state === 'fall')) continue;      // grown people are seen late, in a fright
      if ((m.x - x) ** 2 + (m.z - z) ** 2 > (R + m.hl + Math.hypot(m.vx || 0, m.vz || 0) * t + 1.5) ** 2) continue;
      const grow = kid ? .9 : m.kind === 'ped' ? .15 : .1; probe.hw = v.hw + grow; probe.hl = v.hl + grow; probe.yaw = yaw;
      for (let k = 0; k <= 2; k++) {
        const f = k / 2 * t; probe.x = x - (m.vx || 0) * f; probe.z = z - (m.vz || 0) * f;
        if (boxes(probe, m, hit)) { if (kid || d > 2.5) return false; const depth = hit.d; probe.x = v.x - (m.vx || 0) * f; probe.z = v.z - (m.vz || 0) * f; probe.yaw = v.yaw; const now = boxes(probe, m, hit) ? hit.d : 0; probe.yaw = yaw; if (depth > now + .004) return false; }
        if (!m.vx && !m.vz) break;
      }
    }
    return !(this.onFoot && (this.foot.x - x) ** 2 + (this.foot.z - z) ** 2 < (R + 1) ** 2 && this.touches(v, this.foot, x, z, yaw, 0));
  },
  // follow the line `off` metres to the right of it, as the wheel would: how far before something is in the way, and how
  // fast one may set out on it (bends further on leave room to brake)
  trace(v, off, L) {
    const M = v.man, lock = Math.tan(v.t.lock * .95) / v.t.wb; let x = v.x, z = v.z, yaw = v.yaw, d = 0, fast = 99; const S = Math.max(5, v.v);
    while (d < L) {
      const la = 4 + v.v * .35; this.along(M, x, z, la); const tx = at.x - at.dz * off, tz = at.z + at.dx * off, a = wrap(Math.atan2(x - tx, z - tz) - yaw), dist = Math.hypot(tx - x, tz - z) || 1;
      const k = clamp(2 * Math.sin(a) / dist, -lock, lock), ds = 1.3, x0 = x, z0 = z, y0 = yaw; yaw += k * ds; x -= Math.sin(yaw) * ds; z -= Math.cos(yaw) * ds;
      if (!this.okAt(v, x, z, yaw, d + ds, (d + ds) / S)) break;
      this.along(M, x, z, 0); const out = Math.abs((z - at.z) * at.dx - (x - at.x) * at.dz) + v.hw - at.half;
      if (out > .2 && (this.kerbed(v, x, z, yaw, x0, z0, y0) || this.ctx.geo.inBuilding(x, z))) break;      // off the carriageway: only where wheels can really go
      if (Math.abs(k) > .02) fast = Math.min(fast, Math.sqrt(6 / Math.abs(k) + 2 * 4.5 * d));
      d += ds;
    }
    M.fast = fast; return d;
  },
  plan(v, u) {
    const M = v.man, S = Math.abs(u);
    while (M.i + 2 < M.n) { const dx = M.rx[M.i+1] - M.rx[M.i], dz = M.rz[M.i+1] - M.rz[M.i], l = dx*dx + dz*dz || 1; if (((v.x - M.rx[M.i]) * dx + (v.z - M.rz[M.i]) * dz) / l < .98) break; M.i++; }
    if (this.now < v.scared) M.floor = Math.max(M.floor, Math.hypot(v.x - v.sx, v.z - v.sz) - 6);
    if (M.rejudge) {      // the shooting has moved
      M.rejudge = false; const e = M.edge[M.i+1];
      if (this.toward(v)) { this.about(v, e, M.way[M.i+1]); return true; }
      this.head(v, e, -Math.sin(v.yaw), -Math.cos(v.yaw));
    }
    this.grow(v); if (M.n < 2) return false;
    this.look(v, 34, walls, posts, movers);
    const L = clamp(6 + S * S / 8, 9, 30), half = M.half[M.i+1], side = Math.max(0, Math.min(half * .45, half - v.hw - .3));
    // the offsets to try: where it is, the usual side, then further and further to both sides
    shifts.length = 0; shifts.push(M.off); for (let k = 0; k < SHIFT.length; k++) { const o = side + SHIFT[k]; if (Math.abs(o) <= half + 3 && Math.abs(o - M.off) > .5) shifts.push(o); }
    let best = -1e9, off = M.off, free = 0, fast = 0;
    for (let k = 0; k < shifts.length; k++) {
      const o = shifts[k], out = Math.max(0, Math.abs(o) + v.hw - half), d = this.trace(v, o, L), score = d - out * 3 - Math.abs(o - M.off) * .25 - (k ? .3 : 0);
      if (score > best) { best = score; off = o; free = d; fast = M.fast; }
      if (d >= L - 1 && !out) break;
    }
    M.off = off; M.free = free;
    const wide = half > 4 ? 19 : half > 2.7 ? 15 : 11, top = v.t.kind === 'bike' ? Math.min(v.t.max, 10) : Math.min(v.t.max, wide);
    let want = Math.min(this.now < v.scared ? top : 6, fast, free >= L - 1 ? 99 : Math.sqrt(2 * 5 * Math.max(0, free - .8)));
    if (!M.node) { let left = 0; for (let i = M.i + 1; i < M.n; i++) left += Math.hypot(M.rx[i] - M.rx[i-1], M.rz[i] - M.rz[i-1]); if (left < 40) want = Math.min(want, Math.sqrt(2 * 4 * Math.max(0, left - 3))); }      // a dead end
    // a child anywhere near the way ahead: never faster than one can stop short of them
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    for (let i = 0; i < movers.length; i++) { const m = movers[i]; if (!child(m)) continue; const dx = m.x - v.x, dz = m.z - v.z, f = dx * fx + dz * fz, l = Math.abs(dz * fx - dx * fz); if (f < -v.hl || f > 34 || l > v.hw + 4.5) continue;
      want = Math.min(want, Math.max(Math.sqrt(2 * 3.5 * Math.max(0, f - v.hl - 3)), l > v.hw + 1.15 ? 4 : 0) + (l > v.hw + 1.8 ? 2 : 0)); }      // (passing well to one side of them: slowly)
    M.want = want; return true;
  },

  // the shots are now ahead: stop and turn round, then take it from there
  about(v, e, way) {
    const M = v.man, G = this.graph, bike = v.t.kind === 'bike';
    M.from = G.count(e, way) ? G.lane(e, way, G.count(e, way) - 1, bike) : this.backLane(G.lane(e, -way, 0, bike)); M.lane = this.backLane(M.from);
    M.phase = 'stop'; M.next = 'turn'; M.stall = 0; M.t = 0; M.hold = null; M.plan = 0; M.gear = 1; this.stats.turned++;
  },

  // ---- one frame of the flight
  runAway(v, dt) {
    const M = v.man, R = M.rig, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), u = v.vx * fx + v.vz * fz, S = Math.abs(u), scared = this.now < v.scared;
    if (!upright(v)) { v.man = null; this.knock(v, v.vx, v.vz, 0); return; }
    M.t += dt; v.age += dt; M.rev -= dt;
    if ((M.plan -= dt) <= 0) {
      M.plan = .1;
      if (!this.plan(v, u)) { this.quit(v); return; }
      if (M.phase !== 'flee') return;      // turning round now (lib/pilot.js)
      if (!scared && this.calmed(v)) return;
      // getting nowhere: back off with the wheel over and try another line; after a few goes, on foot
      if (M.rev <= 0) {
        if (S < .7 && M.want < 1.2) M.slow += .1; else if (S > 3) { M.slow = 0; M.tries = 0; }
        if (M.slow > .8 && !this.toward(v)) { if (M.slow > 3) { this.quit(v); return; } }      // no backing towards the shots
        else if (M.slow > .8) {
          M.slow = 0; if (++M.tries > 3 || v.t.two && M.tries > 1) { this.quit(v); return; }
          M.steer = (M.tries & 1 ? 1 : -1) * v.t.lock * .7 * Math.sign(M.off || 1);
          if (this.freeWay(v, M.steer, -1, 4, null) < 1.2) M.steer = 0;
          M.rev = 1.6;
        }
      } else M.free = this.freeWay(v, M.steer, -1, 3, null);
    }
    const I = M.input; I.x = I.y = 0; I.brake = false; let gear = 1;
    if (M.rev > 0) {
      gear = -1; const want = Math.min(3, Math.sqrt(2 * 3 * Math.max(0, M.free - .3)));
      if (u > .15) I.brake = true; else if (-u < want) I.y = -.7; else I.brake = true;
    } else {
      this.along(M, v.x, v.z, 4 + S * .35); const tx = at.x - at.dz * M.off, tz = at.z + at.dx * M.off, a = wrap(Math.atan2(v.x - tx, v.z - tz) - v.yaw);
      M.steer = clamp(Math.atan(2 * v.t.wb * Math.sin(a) / (Math.hypot(tx - v.x, tz - v.z) || 1)), -v.t.lock, v.t.lock);
      if (M.want < .3) { if (S > 2.5) I.y = -Math.sign(u); else I.brake = true; }
      else if (u < -.2) I.brake = true;
      else if (u < M.want) I.y = clamp((M.want - u) * .6, .2, 1);
      else if (u > M.want + .7) I.y = -clamp((u - M.want) * .35, .1, 1);
    }
    const lim = Math.min(v.t.lock, Math.atan(v.t.grip * (this.ctx.weather?.grip ?? 1) * 1.15 * v.t.wb / Math.max(u * u, .1)) + .012);
    I.x = -clamp(M.steer / lim, -1, 1);
    const x0 = v.x, z0 = v.z, yaw0 = v.yaw; R.slopeF = this.slope(v.x, v.z, v.yaw, v);
    for (let left = dt; left > 1e-5; left -= STEP) R.sub(v, Math.min(STEP, left), I);
    if (!this.runInto(v, x0, z0, yaw0)) return;      // crashed: the collision rules have the car now

    v.yaw = wrap(v.yaw); v.v = Math.hypot(v.vx, v.vz); v.a = R.acc * gear; const run = v.u * dt; v.spin = (v.spin + run / v.t.wr) % 6283.185;
    R.springs(dt, v); v.pitch = Math.atan(R.slopeF);
    if (v.t.two) { v.foot = clamp((v.foot || 0) + (v.v < .25 ? dt * 3.5 : -dt * 5), 0, 1); if (v.t.kind === 'bike') v.crank = ((v.crank || 0) + Math.abs(run) / v.t.wr * .72) % 6.28318; }
    v.flags = ON.DRIVER | (v.taxi ? ON.TAXI : 0) | (v.box ? ON.DELIVERY : 0) | (v.t.two && v.t.kind !== 'bike' || this.ctx.uniforms.uNight.value > .22 ? ON.LIGHTS : 0) | (R.braking || gear < 0 ? ON.BRAKE : 0);
    const e = this.ctx.fx; if (e && R.gas > .7 && S < 4 && v.t.kind === 'car') e.tyres(v, 0, .45, dt); else if (v.marks) for (const w of v.marks) w.on = false;
    // what flies or jumps out of the way at the nose, as with the player's car
    if (v.v > 3 && (M.run += v.v * dt) > .5) { M.run = 0; const s = u < 0 ? -1 : 1; imp.x = v.x - Math.sin(v.yaw) * (v.hl + .1) * s; imp.z = v.z - Math.cos(v.yaw) * (v.hl + .1) * s; imp.r = v.hw + .3; imp.vx = v.vx; imp.vz = v.vz; imp.mass = v.t.mass; imp.veh = v; this.ctx.bus.emit('impact', imp); }
    this.sync(v);
  },
  // what the car has just run into. False: it was a real crash and the car is loose now.
  runInto(v, x0, z0, yaw0) {
    const M = v.man, speed = Math.hypot(v.vx, v.vz); let stop = false, crash = false;
    const list = this.ctx.movers.near(v.x, v.z, v.hl + 6, touching);
    for (let i = 0; i < list.length; i++) {
      const m = list[i]; if (m === v.m || this.ctx.geo.apart?.(v, m)) continue;
      if (child(m)) { probe.hw = v.hw + .25; probe.hl = v.hl + .25; probe.x = v.x; probe.z = v.z; probe.yaw = v.yaw; if (boxes(probe, m, hit)) { const d = hit.d; probe.x = x0; probe.z = z0; probe.yaw = yaw0; if (!boxes(probe, m, hit) || d > hit.d + .001) stop = true; } continue; }
      if (m.state === 'fall' || !this.touches(v, m, v.x, v.z, v.yaw, 0)) continue;
      if (m.kind === 'ped') { if (speed >= 2.2 && this.ctx.people?.hitByVehicle) { this.ctx.people.hitByVehicle(m, v.vx, v.vz); this.stats.struck = (this.stats.struck || 0) + 1; } else stop = true; continue; }
      if (speed > 3) crash = true; else stop = true;
    }
    if (this.onFoot && this.touches(v, this.foot, v.x, v.z, v.yaw, 0)) stop = true;
    if (!stop) { size.hw = v.hw - .07; size.hl = v.hl - .07; if (!clear(this.ctx.geo, v.x, v.z, v.yaw, size) && clear(this.ctx.geo, x0, z0, yaw0, size)) { if (speed > 3) crash = true; else stop = true; } else if (riser(this.ctx.geo, v, x0, z0, yaw0, climbOf(v.t), v)) { if (speed > 3) crash = true; else stop = true; } }
    if (stop) { v.x = x0; v.z = z0; v.yaw = yaw0; v.vx = v.vz = v.r = 0; M.rig.u = 0; v.v = 0; M.want = 0; M.plan = 0; M.contacts++; this.stats.contacts = (this.stats.contacts || 0) + 1; this.sync(v); return false; }
    if (crash) { this.stats.crashed = (this.stats.crashed || 0) + 1; if (v.marks) for (const w of v.marks) w.on = false; this.knock(v, v.vx, v.vz, 0); v.u = v.sprint = 0; advance(this, v, 0); this.sync(v); return false; }
    return true;
  },
  // the fright is over: back into a lane as soon as one runs the way the car is going
  calmed(v) {
    const M = v.man, G = this.graph, e = M.edge[M.i+1], way = M.way[M.i+1], fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), wb = v.t.wb;
    if (!M.calm) { M.calm = this.now; M.n = Math.min(M.n, M.i + 2); M.node = way > 0 ? e.b : e.a; M.last = e; if (M.n >= 2) { const end = M.node; this.mark(M, end.x, end.z, e.w / 2, e, way); } }
    const n = e ? G.count(e, way) : 0;
    for (let i = 0; i < n; i++) {
      const lane = G.lane(e, way, i, v.t.kind === 'bike'), s = lane.project(v.x + fx * wb / 2, v.z + fz * wb / 2); if (s > lane.L - 4) continue; lane.at(s, at);
      if (fx * at.dx + fz * at.dz < .9 || Math.hypot(v.x + fx * wb / 2 - at.x, v.z + fz * wb / 2 - at.z) > 3) continue;
      const u = Math.max(0, v.vx * fx + v.vz * fz); this.leave(v); this.follow(v, lane, s, true); v.v = u; v.vx = fx * u; v.vz = fz * u; return true;
    }
    if (this.now - M.calm > 25) { this.quit(v); return true; }
    return false;
  },
  // as far as the vehicle goes: left where it is, and on foot from here
  quit(v) {
    const fright = this.now < v.scared; this.leave(v); v.vx = v.vz = v.v = 0;
    this.abandon(v, v.sx || v.x, v.sz || v.z, fright ? 4.2 : 1.5);
  },
};
