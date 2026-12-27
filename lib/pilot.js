// A driver of the traffic who leaves the lane to improvise: turning round in the street, backing away. The car moves with
// the very physics of the player's own (Driving.sub: pedals, rate of the wheel, grip, the body on its springs); all that
// is decided here is what the hands and feet do. Only the few cars doing this pay for it. Mixed into Traffic.
import { Driving } from './driving.js';
import { ON } from './vehicles.js';
import { boxes } from './vehicle-hit.js';
import { clear } from './unstick.js';
import { riser, climbOf } from './treads.js';
import { upright } from './rollover.js';

const CELL = 16, STEP = 1 / 120, DS = .15, TAU = Math.PI * 2, TRIES = [0, -.4, .4, -.9, .9];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const o = {}, hit = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, probe = { x: 0, z: 0, yaw: 0, hw: 0, hl: 0 }, size = { hw: 0, hl: 0 }, pose = { x: 0, z: 0, yaw: 0 };

// what is around the car, gathered now and then into the same lists; `geo` is the shape of them lib/unstick.js reads
const walls = [], posts = [], movers = [], touching = [];      // (`touching`: the frame's own, the others belong to whoever looked last)
const geo = { walls: { near: () => walls }, posts: { near: () => posts }, inBuilding: () => false };      // a house cannot be entered without crossing its wall

const idle = () => {};
// what Driving.sub asks of its owner, beyond the car
const rigOf = traffic => {
  const c = traffic.ctx;
  return Object.assign(Object.create(Driving.prototype), {
    ctx: { get geo() { return c.geo; }, get fx() { return c.fx; }, get weather() { return c.weather; } },      // (no `high`: what the player has taken is theirs)
    traffic, collide: idle, stair: idle, stunts: { air: false, balance: idle }, pads: { brake: false },
    gas: 0, bite: 0, cut: 0, ped: 0, hiT: 0, hiSteer: 0, drift: 0, acc: 0, w: 0, braking: false, rollV: 0, nodV: 0, heaveV: 0, gear: 1, rev: .1, slopeF: 0,
  });
};

export const pilot = {
  // leave the lane: `phase` is stop (brake first, then decide), turn (round, in as many moves as it takes) or back
  manoeuvre(v, phase, from, lane, back = 0, next = null) {
    const u = v.v, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    this.release(v); for (const p of v.q) this.leavePath(v, p); v.q.length = 0; v.tail.length = 0; v.by = v.lead = null; v.latT = v.lat = 0; v.dodge = null; v.back = 0; v.blk = 0;
    v.vx = fx * u; v.vz = fz * u; v.r = 0; v.heave ||= 0; v.sprint = 0;
    v.man = { phase, from, lane, back, next, gear: phase === 'back' ? -1 : 1, steer: v.steer, free: 0, plan: 0, pause: 0, leg: 0, hold: null, flips: 0, t: 0, stall: 0, ax: v.x, az: v.z, ay: v.yaw, tries: 0, contacts: 0, rig: rigOf(this), input: { x: 0, y: 0, brake: false } };
  },

  // ---- looking round
  look(v, reach, ws = walls, ps = posts, ms = movers) {
    const G = this.ctx.geo, R = v.hl + reach; ws.length = ps.length = 0;
    for (let i = Math.floor((v.x - R) / CELL); i <= Math.floor((v.x + R) / CELL); i++) for (let j = Math.floor((v.z - R) / CELL); j <= Math.floor((v.z + R) / CELL); j++) {
      const k = i * 4096 + j, a = G.walls.m.get(k), b = G.posts.m.get(k);
      if (a) for (const q of a) if (!q.off) ws.push(q);
      if (b) for (const q of b) if (!q.off) ps.push(q);
    }
    this.ctx.movers.near(v.x, v.z, R + 5, ms);
  },
  // would the car be in something at this pose? `p`: and it must stay on that street; `ahead`: seconds moving things are looked forward
  fits(v, x, z, yaw, p, margin = .08, ahead = 0) {
    size.hw = v.hw + margin; size.hl = v.hl + margin;
    if (!clear(geo, x, z, yaw, size)) return false;
    if (p) { const s = p.project(x, z); p.at(s, o); if (Math.abs(p.off + (z - o.z) * o.dx - (x - o.x) * o.dz) > p.e.w / 2 + .5) return false; }
    for (const m of movers) if (m !== v.m && (probe.hw = v.hw + (m.kind === 'ped' && m.age === 0 ? .8 : margin), probe.hl = v.hl + (m.kind === 'ped' && m.age === 0 ? .8 : margin), this.touches(v, m, x, z, yaw, 0) || ahead && (m.vx || m.vz) && this.touches(v, m, x, z, yaw, ahead))) return false;
    return !(this.onFoot && this.touches(v, this.foot, x, z, yaw, 0));
  },
  touches(v, m, x, z, yaw, t) {
    probe.x = x - m.vx * t; probe.z = z - m.vz * t; probe.yaw = yaw; if (!boxes(probe, m, hit)) return false;
    const d = hit.d; probe.x = v.x - m.vx * t; probe.z = v.z - m.vz * t; probe.yaw = v.yaw;
    return !(boxes(probe, m, hit) && hit.d >= d - .004);      // already this close and not getting closer: that way is out
  },
  // is there a kerb or a step too tall for these wheels between one pose and the next?
  kerbed(v, x, z, yaw, x0, z0, yaw0) { probe.x = x; probe.z = z; probe.yaw = yaw; probe.hw = v.hw; probe.hl = v.hl; return !!riser(this.ctx.geo, probe, x0, z0, yaw0, climbOf(v.t), v); },
  // how far the car can go in this gear with the wheel held there
  freeWay(v, steer, gear, reach, p) {
    const k = Math.tan(steer) / v.t.wb; let x = v.x, z = v.z, yaw = v.yaw, d = 0;
    // already closer to something than the margin asks: the way out is looked for with what there is
    const margin = this.fits(v, x, z, yaw, null, .08) ? .08 : this.fits(v, x, z, yaw, null, 0) ? 0 : -.05;
    if (p && !this.fits(v, x, z, yaw, p, 0)) p = null;      // starting off the street: any way back will do
    while (d < reach) { yaw += k * DS * gear; x -= Math.sin(yaw) * DS * gear; z -= Math.cos(yaw) * DS * gear; if (!this.fits(v, x, z, yaw, p, margin, .5) || this.kerbed(v, x, z, yaw, x + Math.sin(yaw) * DS * gear, z + Math.cos(yaw) * DS * gear, yaw - k * DS * gear)) break; d += DS; }
    return d;
  },
  // A turn in as many moves as the street asks for, thought through before the wheel is touched.
  canTurn(v, p, lane) {
    this.look(v, 9);
    const R = v.t.two ? 2 : Math.max(3.8, v.t.wb * 1.45); lane.at(lane.project(v.x, v.z), o);
    let left = wrap(Math.atan2(-o.dx, -o.dz) - v.yaw); if (left < 0) left += TAU;
    pose.x = v.x; pose.z = v.z; pose.yaw = v.yaw; let sign = 1, dry = 0;
    for (let n = 0; n < 18 && left > .5 && dry < 2; n++, sign = -sign) {
      let len = 0;
      while (left > .5 && len < 8) {
        const yaw = pose.yaw + DS / R, x = pose.x - Math.sin(yaw) * DS * sign, z = pose.z - Math.cos(yaw) * DS * sign;
        if (!this.fits(v, x, z, yaw, p) || this.kerbed(v, x, z, yaw, pose.x, pose.z, pose.yaw)) break;
        pose.x = x; pose.z = z; pose.yaw = yaw; len += DS; left -= DS / R;
      }
      if (len >= .45) dry = 0; else dry++;
    }
    return left <= .5;
  },

  // ---- one frame at the wheel
  drive(v, dt) {
    const M = v.man, R = M.rig, scared = this.now < v.scared, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), u = v.vx * fx + v.vz * fz, S = Math.abs(u);
    if (!upright(v)) { v.man = null; this.knock(v, v.vx, v.vz, 0); return; }
    if (M.phase === 'flee') { this.runAway(v, dt); return; }      // lib/flee.js
    M.t += dt; v.age += dt; M.pause -= dt; M.plan -= dt; M.leg += S * dt; M.free -= S * dt;
    if ((v.x - M.ax) ** 2 + (v.z - M.az) ** 2 > .7 || Math.abs(wrap(v.yaw - M.ay)) > .2) { M.ax = v.x; M.az = v.z; M.ay = v.yaw; M.stall = 0; } else M.stall += dt;      // getting somewhere: along, or round
    if (M.plan <= 0) { M.plan = .1; this.decide(v, u, scared); if (v.man !== M) return; }

    // the feet: as fast as can still be stopped in the room there is
    const gear = M.gear, s = u * gear, join = M.phase === 'join';
    const top = join ? scared ? 8 : 3.6 : scared ? gear > 0 ? 5.5 : 4 : gear > 0 ? 2.6 : 1.9;
    let want = M.phase === 'stop' || M.pause > 0 ? 0 : Math.min(top, Math.sqrt(2 * (scared ? 3.5 : 2) * Math.max(0, M.free - .04)));
    if (S < .3 && Math.abs(v.steer - M.steer) > .1) want = 0;      // the wheel is turned first
    const I = M.input; I.y = 0; I.brake = false;
    if (want < .15) { if (S > 2.5) I.y = -Math.sign(u); else I.brake = true; }
    else if (s < -.15) I.brake = true;
    else if (s < want) I.y = gear * clamp((want - s) * .7, .15, scared ? .9 : .5);
    else if (s > want + .3) { if (s > 1) I.y = -gear * clamp((s - want) * .5, .1, 1); else I.brake = true; }
    // the hands
    const lim = Math.min(v.t.lock, Math.atan(v.t.grip * (this.ctx.weather?.grip ?? 1) * 1.15 * v.t.wb / Math.max(u * u, .1)) + .012);
    I.x = -clamp(M.steer / lim, -1, 1);

    const x0 = v.x, z0 = v.z, yaw0 = v.yaw; R.slopeF = this.slope(v.x, v.z, v.yaw, v);
    for (let left = dt; left > 1e-5; left -= STEP) R.sub(v, Math.min(STEP, left), I);
    // the last guard: whatever came in the way since it was looked at, nothing is driven through
    probe.hw = v.hw; probe.hl = v.hl;
    let shut = this.onFoot && this.touches(v, this.foot, v.x, v.z, v.yaw, 0);
    if (!shut) for (const m of this.ctx.movers.near(v.x, v.z, v.hl + 6, touching)) if (m !== v.m && m.state !== 'fall' && this.touches(v, m, v.x, v.z, v.yaw, 0)) { shut = true; break; }
    if (!shut) { size.hw = v.hw - .07; size.hl = v.hl - .07; const G = this.ctx.geo; shut = !clear(G, v.x, v.z, v.yaw, size) && clear(G, x0, z0, yaw0, size) || !!riser(this.ctx.geo, v, x0, z0, yaw0, climbOf(v.t), v); }
    if (shut) { v.x = x0; v.z = z0; v.yaw = yaw0; v.vx = v.vz = v.r = 0; R.u = 0; M.free = 0; M.plan = .1; M.contacts++; this.stats.contacts = (this.stats.contacts || 0) + 1; }

    v.yaw = wrap(v.yaw); v.v = Math.hypot(v.vx, v.vz); v.a = R.acc * gear; v.spin = (v.spin + v.u * dt / v.t.wr) % 6283.185;
    R.springs(dt, v); v.pitch = Math.atan(R.slopeF);
    v.flags = ON.DRIVER | (v.taxi ? ON.TAXI : 0) | (v.box ? ON.DELIVERY : 0) | (this.ctx.uniforms.uNight.value > .22 ? ON.LIGHTS : 0) | (R.braking || gear < 0 ? ON.BRAKE : 0);
    const fxs = this.ctx.fx; if (fxs && scared && R.gas > .7 && S < 3.5) fxs.tyres(v, 0, .45, dt); else if (v.marks) for (const w of v.marks) w.on = false;      // away with a squeal
    this.sync(v);
  },

  // about ten times a second: where the wheel should be, which gear, how much room there is
  decide(v, u, scared) {
    const M = v.man, S = Math.abs(u), wb = v.t.wb, full = Math.min(v.t.lock, Math.atan(wb / Math.max(3.8, wb * 1.45)));
    const lane = M.phase === 'turn' || M.phase === 'join' ? M.lane : M.from;
    const s = lane.project(v.x - Math.sin(v.yaw) * wb / 2, v.z - Math.cos(v.yaw) * wb / 2); lane.at(s, o);
    const off = (v.z - o.z) * o.dx - (v.x - o.x) * o.dz, err = wrap(Math.atan2(-o.dx, -o.dz) - v.yaw);
    this.look(v, 9);
    if ((M.stall > (scared ? 3.5 : 7) || M.t > 40) && M.phase !== 'stop') { M.phase = 'stop'; M.next = 'quit'; }

    if (M.phase === 'stop') {
      M.steer = clamp(err * .8, -.3, .3); M.free = 0; if (S > .15) return;
      v.vx = v.vz = 0;
      if (M.next === 'turn' && this.canTurn(v, M.from, M.lane)) { this.phase(M, 'turn', 1); return; }
      if (M.next !== 'quit' && (scared || M.next === 'back')) {
        const room = this.freeWay(v, 0, -1, M.back || 6, M.from); if (room >= 2.5) { M.back = room; this.phase(M, 'back', -1); return; }
        if (scared && Math.random() < .5) { this.abandon(v, v.sx, v.sz, 4.2); return; }
      }
      this.finish(v); return;
    }

    if (M.phase === 'turn') {
      let left = err < 0 ? err + TAU : err;
      if (left < .5 || left > TAU - .5) { M.phase = 'join'; M.tries = 1; }
      else M.steer = M.gear * full;      // forwards to the left, backwards with the wheel the other way: the nose keeps coming round
    }
    if (M.phase === 'join') {
      const ahead = 3.5 + S * .7; M.lane.at(Math.min(s + ahead, M.lane.L), o); const over = Math.max(0, s + ahead - M.lane.L);
      const a = wrap(Math.atan2(v.x - o.x - o.dx * over, v.z - o.z - o.dz * over) - v.yaw);
      M.steer = M.gear < 0 ? clamp(-wrap(err + clamp(off * .12, -.5, .5)) * 2, -full, full) :      // backing up keeps the angle that leads to the lane
         Math.abs(err) > 1 ? Math.sign(err) * full : clamp(Math.atan(2 * wb * Math.sin(a) / ahead * 1.3), -v.t.lock * .9, v.t.lock * .9);
      // shuffling to and fro has got it nearly straight: good enough, off it goes
      if (M.flips >= 4 && M.gear > 0 && Math.abs(err) < .6 && S > 1) { this.finish(v); return; }
      // back in line, or near enough with somebody in front: from here it is ordinary traffic again
      if (M.gear > 0 && (Math.abs(err) < (M.t > 9 ? .35 : .16) && Math.abs(off) < (M.t > 9 ? 4 : 2) && S > .8 || Math.abs(err) < .4 && Math.abs(off) < 4.5 && (M.free < 1 && S < .3 && M.pause <= 0 && M.leg > .1 || s > M.lane.L - 1.5))) { this.finish(v); return; }
    }
    if (M.phase === 'back') M.steer = clamp(-err * 1.4, -.35, .35);

    const p = M.phase === 'back' ? M.from : M.phase === 'turn' ? M.from : null;
    const reach = Math.min(9, 2.5 + S * S / 5);
    if (M.hold !== null) M.steer = M.hold;
    M.free = this.freeWay(v, M.steer, M.gear, reach, p);
    // shut that way: from a standstill another lock is tried, and held for a couple of metres
    if (M.free < (M.phase === 'turn' ? .3 : M.phase === 'join' && M.gear > 0 ? 4.5 : 2) && S < .2 && M.hold === null) for (const k of TRIES) { const steer = k * v.t.lock, d = this.freeWay(v, steer, M.gear, reach, p); if (d > M.free + .5) { M.free = d; M.steer = M.hold = steer; } }
    if (M.leg > 2.5) M.hold = null;
    if (M.phase === 'back') M.free = Math.min(M.free, M.back - M.leg);
    if (M.phase === 'join' && M.gear < 0) M.free = Math.min(M.free, 3 - M.leg);

    // no more room this way: only once at a standstill is the other gear taken
    if (S < .08 && M.free < .2 && M.pause <= 0) {
      if (M.phase === 'back') {
        if (scared && !M.tries) { M.tries = 1; if (this.canTurn(v, M.from, M.lane ||= this.backLane(M.from))) { this.phase(M, 'turn', 1); return; } }
        this.finish(v); return;
      }
      this.phase(M, M.phase, -M.gear); M.pause = scared ? .25 : .55;
    }
  },
  phase(M, phase, gear) { if (M.phase !== phase) { M.stall = 0; M.flips = 0; } else M.flips++; M.phase = phase; if (M.gear !== gear) M.pause = .3; M.gear = gear; M.leg = 0; M.hold = null; M.plan = 0; M.free = 0; },

  // back to the lane the car is now along; if it lies across the street for good, the driver leaves it there
  finish(v) {
    const M = v.man, lanes = M.tries || M.phase === 'join' ? [M.lane, M.from] : [M.from, M.lane], wb = v.t.wb, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), u = Math.max(0, v.vx * fx + v.vz * fz);
    for (const lane of lanes) {
      if (!lane) continue; const s = lane.project(v.x + fx * wb / 2, v.z + fz * wb / 2); lane.at(s, o);
      if (fx * o.dx + fz * o.dz < .8 || Math.hypot(v.x + fx * wb / 2 - o.x, v.z + fz * wb / 2 - o.z) > 6.5) continue;
      this.leave(v); this.follow(v, lane, s, true); v.v = u; v.vx = fx * u; v.vz = fz * u; return;
    }
    this.leave(v); v.v = v.vx = v.vz = 0; this.abandon(v, v.sx || v.x, v.sz || v.z, this.now < v.scared ? 4.2 : 1.5);      // across the street: left there
  },
  leave(v) { v.man = null; v.u = v.r = v.sprint = 0; v.blk = 0;      // (Driving.enter reads a car's `u` as the speed it is rolling at)
    v.actT = this.now + 6; v.heave = 0; if (v.marks) for (const w of v.marks) w.on = false; },
};
