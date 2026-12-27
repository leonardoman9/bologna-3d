// What a driver does when the street is blocked for good, or when somebody starts shooting. Mixed into Traffic
// (lib/vehicles-ai.js): the normal driving stays there, this is what happens when it is not enough.
import { ON } from './vehicles.js';
import { Path } from './roadgraph.js';
import { boxes } from './vehicle-hit.js';
import { clear } from './unstick.js';

const STEP = .25, o = {}, near = [], probe = { x: 0, z: 0, yaw: 0, hw: 0, hl: 0 }, hit = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, size = { hw: 0, hl: 0 }, pose = { x: 0, z: 0, yaw: 0 };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export const react = {
  isShut(e, dir) { return e.shut > this.now && e.shutDir === dir; },

  // Is what holds this driver up something that will not move by itself? A queue at a red light or a junction is not.
  root(v) {
    if (v.why === 1 || v.why === 3) return null;
    let r = v.by?.ref, g = 0;
    while (r && r.q && !r.mode && !r.man && g++ < 24) { if (r.why) return null; if (r.by === v.m) return r; if (!r.by) return r.v < .35 ? r : null; r = r.by.ref; }
    return r && !r.man ? r : null;
  },
  blocked(v, dt, idle) {
    if (this.now < v.scared) {      // under fire nobody waits, whatever the queue: round, back, or on foot
      if (!idle) { if (v.v > 2.5) v.blk = 0; return; }
      v.blk += dt; if (v.blk < 1.2 || this.now < v.actT || v.t.kind !== 'car') return;
      v.actT = this.now + 1 + Math.random(); if (this.turnRound(v)) { this.stats.turned++; return; }
      if (v.blk > 2 + (v.id % 5) * .7 && !this.backOff(v, 6)) this.abandon(v, v.sx, v.sz, 4.2); return;
    }
    const root = idle && v.by ? this.root(v) : null;
    if (!root) { if (v.v > 2.5) v.blk = Math.max(0, v.blk - dt * 3); else if (!idle) v.blk = Math.max(0, v.blk - dt * .3); return; }
    v.blk += dt; const p = v.q[0];
    if (v.blk > 3 && this.now > v.horn) { v.horn = this.now + 4 + Math.random() * 7; this.ctx.bus.emit('horn', { x: v.x, z: v.z, by: v }); }
    const slow = v.by.kind === 'bus' || v.by.kind === 'tram' ? 16 : 0;      // a bus at its stop leaves by itself
    if (!p.node && v.blk > 4 + slow) { p.e.shut = this.now + 15; p.e.shutDir = p.dir; }      // others are told to take another street
    if (v.blk < v.patience + slow || this.now < v.actT) return;
    v.actT = this.now + 1.5 + Math.random() * 2.5;
    if (this.turnRound(v)) { this.stats.turned++; return; }
    // nothing to be done at the wheel: after a long while, each in their own time, they get out and walk off
    if (v.t.kind === 'car' && v.blk > v.patience + 24 + slow + (v.id % 5) * 7) this.abandon(v, v.by.x, v.by.z, 1.5);
  },

  // Streets blocked further on are left out of the route while there is still a junction to turn at.
  reroute(v) {
    const q = v.q;
    for (let i = 1; i + 1 < q.length; i += 2) {
      const c = q[i], e = c.next?.e; if (!e || e === q[0].e || e === v.kept || !this.isShut(e, c.next.dir) || c.node.es.length < 3) continue;
      let busy = false; for (const k of v.claims) if (k.in) busy = true; if (busy) return;
      v.kept = e; this.release(v); q.length = i; this.extend(v); this.stats.rerouted++; return;
    }
  },

  // ---- manoeuvres: a list of legs, each an arc or a straight piece, forwards or backwards
  fits(v, x, z, yaw, p) {
    size.hw = v.hw + .08; size.hl = v.hl + .08;
    if (!clear(this.ctx.geo, x, z, yaw, size)) return false;
    if (p) { const s = p.project(x, z); p.at(s, o); if (Math.abs(p.off + (z - o.z) * o.dx - (x - o.x) * o.dz) > p.e.w / 2 + .5) return false; }
    probe.x = x; probe.z = z; probe.yaw = yaw; probe.hw = v.hw + .06; probe.hl = v.hl + .06;
    for (const m of this.ctx.movers.near(x, z, v.hl + 8, near)) if (m !== v.m && m.ref !== 'player' && boxes(probe, m, hit)) return false;
    if (this.onFoot && boxes(probe, this.foot, hit)) return false;
    return true;
  },
  // one small step along a leg; k is how sharply the wheel is turned (0: straight)
  advancePose(P, k, ds) { P.yaw += k * Math.abs(ds); P.x -= Math.sin(P.yaw) * ds; P.z -= Math.cos(P.yaw) * ds; },

  // the way back: the other side of a two-way street, or the wrong way up a one-way one
  backLane(p) {
    const G = this.graph, e = p.e, n = G.count(e, -p.dir); if (n) return G.lane(e, -p.dir, n - 1);
    const key = 200 + (p.dir > 0 ? 0 : 1); let q = e.lanes.get(key); if (q) return q;
    const pts = []; for (let i = p.n - 1; i >= 0; i--) pts.push(p.x[i], p.z[i]);
    q = new Path(pts, e, -p.dir, 0, 5); q.from = p.to; q.to = p.from; q.bike = false; q.lw = p.lw; q.off = -p.off; q.rank = p.rank; e.lanes.set(key, q); return q;
  },
  // A turn in as many moves as the street asks for, worked out in full before the wheel is touched.
  turnRound(v) {
    const p = v.q[0]; if (p.node || v.deep || v.hl > 3.2) return false;
    const oneWay = !this.graph.count(p.e, -p.dir);
    if (oneWay) for (const w of p.on || []) if (w !== v && w.s < v.s && v.s - w.s < 16) return false;      // only the last of the queue has room to go back
    const lane = this.backLane(p), R = v.t.two ? 2 : Math.max(3.8, v.t.wb * 1.45), legs = [];
    lane.at(lane.project(v.x, v.z), o); let left = wrap(Math.atan2(-o.dx, -o.dz) - v.yaw); if (left < 0) left += Math.PI * 2;
    pose.x = v.x; pose.z = v.z; pose.yaw = v.yaw; let sign = 1, dry = 0;
    for (let n = 0; n < 18 && left > .12 && dry < 2; n++, sign = -sign) {
      let len = 0;
      while (left > .12 && len < 8) { const x = pose.x, z = pose.z, yaw = pose.yaw; this.advancePose(pose, 1 / R, sign * STEP); if (!this.fits(v, pose.x, pose.z, pose.yaw, p)) { pose.x = x; pose.z = z; pose.yaw = yaw; break; } len += STEP; left -= STEP / R; }
      if (len >= .5 || len >= .25 && n) { legs.push({ k: 1 / R, sign, len }); dry = 0; } else dry++;
    }
    if (left > .12) return false;
    this.manoeuvre(v, legs, lane); return true;
  },
  backOff(v, len) {
    const p = v.q[0]; if (p.node || v.deep || v.t.two) return false;
    pose.x = v.x; pose.z = v.z; pose.yaw = v.yaw; let free = 0;
    while (free < len) { this.advancePose(pose, 0, -STEP); if (!this.fits(v, pose.x, pose.z, pose.yaw, p)) break; free += STEP; }
    if (free < 2.5) return false;
    this.manoeuvre(v, [{ k: 0, sign: -1, len: free }], p); return true;
  },
  manoeuvre(v, legs, lane) {
    this.release(v); for (const p of v.q) this.leavePath(v, p); v.q.length = 0; v.tail.length = 0; v.by = v.lead = null; v.latT = v.lat = 0; v.dodge = null; v.back = 0;
    v.man = { legs, i: 0, done: 0, lane, wait: 0 };
  },
  drive(v, dt) {
    const M = v.man, L = M.legs[M.i], scared = this.now < v.scared, speed = (L.sign > 0 ? 2.6 : 2) * (scared ? 1.9 : 1), ds = Math.min(speed * dt, L.len - M.done);
    pose.x = v.x; pose.z = v.z; pose.yaw = v.yaw; this.advancePose(pose, L.k, L.sign * ds);
    v.age += dt; v.flags = ON.DRIVER | (v.taxi ? ON.TAXI : 0) | (this.ctx.uniforms.uNight.value > .22 ? ON.LIGHTS : 0) | (L.sign < 0 ? ON.BRAKE : 0);
    if (!this.fits(v, pose.x, pose.z, pose.yaw)) { v.v = v.vx = v.vz = 0; this.sync(v); if ((M.wait += dt) > 2.5) this.endManoeuvre(v); return; }
    v.vx = dt ? (pose.x - v.x) / dt : 0; v.vz = dt ? (pose.z - v.z) / dt : 0; v.x = pose.x; v.z = pose.z; v.yaw = wrap(pose.yaw); v.v = speed; v.a = 0;
    const st = Math.max(-.6, Math.min(.6, Math.atan(L.k * v.t.wb) * L.sign)); v.steer += (st - v.steer) * Math.min(1, dt * 9); v.spin = (v.spin + L.sign * ds / v.t.wr) % 6283.185; v.slp = this.slope(v.x, v.z, v.yaw); v.pitch = Math.atan(v.slp);
    this.sync(v); if ((M.done += ds) >= L.len - 1e-4) { M.done = 0; v.v = 0; if (++M.i >= M.legs.length) this.endManoeuvre(v); }
  },
  endManoeuvre(v) {
    const { lane } = v.man, s = lane.project(v.x - Math.sin(v.yaw) * v.t.wb / 2, v.z - Math.cos(v.yaw) * v.t.wb / 2); lane.at(s, o);
    v.man = null; v.blk = 0; v.v = v.vx = v.vz = 0; v.actT = this.now + 6;
    if (-Math.sin(v.yaw) * o.dx - Math.cos(v.yaw) * o.dz > .5 && s < lane.L - 1) this.follow(v, lane, s, true);
    else { this.rejoin(v); if (!v.q.length) this.abandon(v, v.x, v.z, 1.5); }
  },

  // ---- the driver gets out and goes off on foot; the car stays where it is, a real one that can be taken
  abandon(v, fromX, fromZ, pace) {
    if (v.driver === false) return;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw); let side = -(v.hw + .7);
    if (!this.ctx.geo.free(v.x + c * side, v.z - s * side, .3)) side = -side;
    this.take(v); v.mode = 3; v.driver = false; v.lost = true; v.left = true; v.man = null; v.v = v.a = v.vx = v.vz = v.w = 0; v.flags = 0; v.hid = false; this.reg(v, true); this.sync(v); this.drop?.(v, true); this.stats.left++;
    this.ctx.bus.emit('eject', { x: v.x + c * side, z: v.z - s * side, yaw: v.yaw + Math.PI / 2, vx: 0, vz: 0, flee: [fromX, fromZ], pace });
  },

  // ---- gunfire and explosions: not everybody reacts the same way, nor at the same moment
  scare(x, z, r) {
    for (const v of this.cars) {
      if (v.mode || v.hid || v.deep || v.driver === false || (v.x - x) ** 2 + (v.z - z) ** 2 > r * r) continue;
      if (this.now >= v.scared) v.fright = this.now + .15 + Math.random() * .6;
      v.sx = x; v.sz = z; v.scared = this.now + 14 + Math.random() * 8;
    }
  },
  startle(v) {
    v.fright = 0; if (v.man) return;
    v.horn = this.now + 2 + Math.random() * 3; this.ctx.bus.emit('horn', { x: v.x, z: v.z, by: v });
    if (v.t.two || v.t.kind !== 'car') return;
    const toward = (v.sx - v.x) * -Math.sin(v.yaw) + (v.sz - v.z) * -Math.cos(v.yaw) > 2, k = Math.random();
    if (k < (v.v < 1.5 && (v.sx - v.x) ** 2 + (v.sz - v.z) ** 2 < 625 ? .65 : .2)) v.bail = true;
    else if (toward && k < .85) { if (this.turnRound(v)) this.stats.turned++; else if (!this.backOff(v, 5 + Math.random() * 5)) v.bail = k < .5; }
  },
};
