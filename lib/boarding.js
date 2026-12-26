// Getting in, getting out, taking a vehicle from somebody and jumping off while it rolls: one continuous movement of the body
// and of the camera. Figures (lib/riders.js) are given at a few moments; everything between is blended and the limbs solved again
// every frame, so feet stay on the ground and hands on the door. Falling is handed over to the people layer in the same pose.
import * as THREE from 'three';
import { ON } from './vehicles.js';
import { F, figure, mix, standing, riding } from './riders.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { while (a > Math.PI) a -= 2*Math.PI; while (a < -Math.PI) a += 2*Math.PI; return a; }, ease = t => t * t * (3 - 2 * t);
const set = (f, i, x, y, z) => { f[i] = x; f[i+1] = y; f[i+2] = z; }, LOOK = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export class Boarding {
  constructor(ctx, driving) { this.ctx = ctx; this.d = driving; this.a = null; this.now = figure(); this.shown = figure(); this.other = figure(); this.seat = figure(); this.k = Array.from({ length: 6 }, figure); this.eye = new THREE.Vector3(); this.goal = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.want = new THREE.Vector3(); this.doors = []; this.q0 = new THREE.Quaternion(); }
  get active() { return !!this.a; }
  me() { return this.ctx.riders.who('player', .6137, 'player'); }
  // Where one stands to get on or in: vehicle-local x, z. side -1 = the driver's side
  spot(v, side = -1) { const t = v.t; return t.two ? [side * .46, .22] : [side * (v.hw + .46), t.drv[3] + .12]; }
  // The movement from standing beside the vehicle to sitting in it, as key figures; played backwards to get out
  keys(v, s, side = -1) {
    const [K0, K1, K2, K3, K4] = this.k, t = v.t, [x, z] = this.spot(v, side), f = v.foot; if (t.two) v.foot = 1; const R = riding(v, K4, s); v.foot = f; standing(K0, x, z, 0, s); const near = side < 0 ? F.fL : F.fR, far = side < 0 ? F.fR : F.fL, nh = side < 0 ? F.hL : F.hR, fh = side < 0 ? F.hR : F.hL;
    if (t.two) {
      const bars = i => { for (const h of [F.hL, F.hR]) set(i, h, R[h], R[h+1], R[h+2]); i[F.grip] = 1; }; bars(K0); K0[F.pitch] = .22; K0[F.nod] = .1; const kick = t.n === 'kick';
      K1.set(K0); K1[F.x] = x * .62; K1[F.y] = kick ? K0[F.y] : Math.max(K0[F.y], R[F.y] + .02); K1[F.z] = R[F.z] - .06; K1[F.pitch] = .42; K1[F.roll] = side * -.22; set(K1, near, x * .8, .085 * s, R[F.z] - .12); set(K1, far, side * .02, kick ? .3 : R[F.y] + .02, R[F.z] + (kick ? .1 : .55));
      K2.set(R); K2[F.x] = x * .22; K2[F.y] = R[F.y] + (kick ? 0 : .05); K2[F.pitch] = .3; set(K2, near, x * .75, .085 * s, R[F.z] - .1); set(K2, far, -side * .27, kick ? .27 : .5, R[F.z] - .02); K3.set(R); if (side > 0) set(K3, near, .27, .09, R[F.z] - .1);
      return this.times = [0, .30, .56, .78, .9];
    }
    const belt = t.drv[1] - .13, high = R[F.y] > .85, S = side < 0 ? 1 : -1, hx = side * v.hw; const inX = side < 0 ? R[F.x] : -R[F.x]; if (side > 0) for (const i of [F.x, F.hL, F.hR, F.fL, F.fR]) K4[i] -= 0;
    K0[F.yaw] = S * -.5; set(K0, fh, hx - S * .03, Math.min(1.15, belt - .04), z + .05);                                   // a hand on the door
    K1.set(K0); K1[F.yaw] = S * -.22; K1[F.x] = hx + S * -.20; K1[F.y] = Math.max(R[F.y] + .10, .80 * s); K1[F.z] = R[F.z] + .1; K1[F.pitch] = high ? .15 : .55; K1[F.nod] = -.2; K1[F.roll] = S * -(high ? .05 : .22); set(K1, near, hx - S * .38, .085 * s, z + .02); set(K1, far, inX - S * .02, high ? R[F.y] - .55 : .33, R[F.z] - .42); set(K1, nh, hx - S * .04, belt + .18, R[F.z] - .42); set(K1, fh, inX, t.drv[1] - .02, t.drv[2] + .16);
    K2.set(R); K2[F.yaw] = S * .28; K2[F.x] = inX - S * .06; K2[F.y] = R[F.y] + .05; K2[F.pitch] = high ? .1 : .16; K2[F.nod] = .1; K2[F.roll] = 0; set(K2, near, hx - S * .20, high ? .42 : .11, R[F.z] - .42); set(K2, far, inX + S * .1, R[F.y] - .26, R[F.z] - .6); set(K2, nh, hx - S * .02, belt + .12, R[F.z] - .5); set(K2, fh, R[fh], R[fh+1], R[fh+2]);
    K3.set(R); set(K3, near, inX - S * .16, R[F.y] - .12, R[F.z] - .62); set(K3, nh, hx + S * .10, belt - .06, R[F.z] - .3); return this.times = [0, .36, .66, .88, 1.08];
  }
  at(t, o) { const T = this.times; let i = 0; while (i < T.length - 2 && t > T[i+1]) i++; return mix(this.k[i], this.k[i+1], ease(clamp((t - T[i]) / (T[i+1] - T[i]), 0, 1)), o); }
  begin(kind, v) {
    const c = this.ctx.camera, a = this.a = { kind, v, t: 0, fig: false, k: 0, stage: 0, done: false }; this.eye.copy(c.position); this.q0.copy(c.quaternion); c.getWorldDirection(this.aim).multiplyScalar(2.6).add(c.position); a.lift = 0; v.act = d => this.draw(v, d); return a;
  }

  enter(v, occupied) {
    const a = this.begin('enter', v), P = this.ctx.player, dx = P.x - v.x, dz = P.z - v.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw), p = this.me(), two = v.t.two; a.steal = occupied; a.v0 = v.u = -v.vx * s - v.vz * c; let x = dx*c - dz*s, z = dx*s + dz*c; a.side = -1;
    const [X, Z] = this.spot(v), path = a.path = [x, z]; if (x > 0 && !two) { const e = z < 0 ? -(v.hl + .55) : v.hl + .55; if (Math.abs(z) < v.hl + .4) path.push(v.hw + .5, e); path.push(-(v.hw + .5), e); } else if (two && x > 0) path.push(0, z < 0 ? -(v.hl + .4) : v.hl + .4); if (!two && x < 0 && Math.abs(z) > v.hl) path.push(-(v.hw + .5), Math.sign(z) * (v.hl + .3)); path.push(X, Z);
    let L = 0; for (let i = 2; i < path.length; i += 2) L += Math.hypot(path[i] - path[i-2], path[i+1] - path[i-1]); a.L = L; a.walk = clamp(L / 3.4, .12, 1.05); a.speed = L / a.walk; a.yaw = wrap(P.yaw - v.yaw); a.s = p.scale; a.pull = occupied ? .55 : 0; a.dur = a.walk + (two ? .06 : .16) + a.pull + (two ? .9 : 1.08); a.grab = false;
    if (occupied) { const q = this.ctx.riders.who(v.dr || v, v.seed0 ?? (v.seed0 = Math.random()), two ? v.t.kind === 'bike' ? 'bike' : v.t.n : 'car'); a.him = q; a.deadDriver = !two && v.shotHealth?.driver <= 0; }
    v.flags |= ON.DRIVER; return a;
  }
  // Out while it stands: the same movement backwards; then the camera slips back into the eyes
  exit(v, spot) {
    const a = this.begin('exit', v), c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = spot.x - v.x, dz = spot.z - v.z; a.s = this.me().scale; a.spot = spot; a.sx = dx*c - dz*s; a.sz = dx*s + dz*c; a.side = a.sx > .2 && !v.t.two && Math.abs(a.sz) < v.hl ? 1 : -1; const two = v.t.two; a.in = two ? .9 : 1.08; a.dur = (two ? .05 : .14) + a.in + .42; return a;
  }
  // Out of a car that lies on its side (up through the door on top, sit on the edge, jump down) or on its roof (crawl out
  // of a window on hands and knees). Figures are in the car's own frame, upright: x sideways, y up, z backwards.
  crawl(v) {
    const t = v.tip, a = this.begin('crawl', v), c = Math.cos(v.yaw), n = Math.sin(v.yaw), ox = c * t.ox - n * t.oz, oz = n * t.ox + c * t.oz;      // where the wreck is drawn
    const roof = Math.cos(t.a) < -.5, lean = Math.sign(Math.sin(t.a)) || 1, H = v.t.h || 1.5, hw = v.hw, z = oz + v.t.drv[3], G = this.ctx.geo.under?.(v) || this.ctx.geo;
    const world = (x, zz) => [v.x + c * x + n * zz, v.z - n * x + c * zz];
    // the side to come down on: whichever has room
    const places = roof ? [[1, ox + hw + .95], [-1, ox - hw - .95]] : [[lean, ox + lean * .75], [-lean, ox - lean * (H + .65)]];
    let [dir, x] = places.find(([, q]) => G.free(...world(q, z), .4)) || places[0];
    a.s = this.me().scale; a.dir = dir; a.roof = roof; a.z = z; a.sx = x; a.up = roof ? 0 : -lean;      // up: the flank that faces the sky
    let [wx, wz] = world(x, z); if (!G.free(wx, wz, .4)) [wx, wz] = G.nearestFree(wx, wz, .4);
    a.spot = { x: wx, z: wz, yaw: v.yaw - dir * Math.PI / 2 };
    const s = a.s, face = -dir * Math.PI / 2, K = this.k;
    const pose = (f, px, y, zz, pitch, hands, feet, sp = .2) => { standing(f, px, zz, face, s); f[F.y] = y; f[F.pitch] = pitch; f[F.nod] = -pitch * .5;
      set(f, F.hL, hands[0], hands[1], zz - dir * sp); set(f, F.hR, hands[0], hands[1], zz + dir * sp); set(f, F.fL, feet[0], feet[1], zz - dir * .13); set(f, F.fR, feet[0], feet[1], zz + dir * .13); };
    if (roof) {
      const edge = ox + dir * hw;
      pose(K[0], ox + dir * .25, .34, z, 1.35, [ox + dir * .7, .06], [ox - dir * .3, .1]);          // lying under the seats
      pose(K[1], edge - dir * .1, .38, z, 1.3, [edge + dir * .45, .04], [ox, .1], .26);               // head and arms out of the window
      pose(K[2], edge + dir * .5, .5, z, 1.25, [edge + dir * 1.0, .04], [edge + dir * .05, .08]);     // on all fours
      pose(K[3], edge + dir * .75, .62, z, .5, [edge + dir * .9, .4], [edge + dir * .5, .08]);        // one knee up
      standing(K[4], x, z, face, s); this.times = [0, .55, 1.25, 1.75, 2.35];
    } else {
      const top = t.y + hw, mid = ox - lean * .75, rim = ox + (dir === lean ? lean * .05 : -lean * H);      // the edge it sits on
      pose(K[0], mid, top - .6, z, .1, [mid + dir * .2, top - .3], [mid, top - 1.35]);                // down inside
      pose(K[1], mid, top - .05, z, .25, [mid + dir * .32, top + .03], [mid, top - .85], .34);        // chest out, arms braced on the flank
      pose(K[2], rim, top + .14, z, .15, [rim - dir * .12, top + .03], [rim + dir * .42, top - .38], .3);      // sitting on the edge
      pose(K[3], x, .62, z, .65, [x + dir * .35, .45], [x, .08]);                                      // lands, knees bent
      standing(K[4], x, z, face, s); this.times = [0, .6, 1.25, 1.85, 2.3];
    }
    return a;
  }
  // Off or out while it moves, or thrown off: the body keeps the speed of the vehicle and tumbles, the vehicle rolls on alone
  jump(v, thrown = null) {
    const a = this.begin('jump', v); a.s = this.me().scale; a.thrown = thrown; a.dur = 6; a.at = thrown ? 0 : v.t.two ? .16 : .36; a.v = v; a.vx = v.vx; a.vz = v.vz;
    a.from = { x: v.x, z: v.z }; a.room = this.ctx.geo.walkIn?.find(f => f(v.x, v.z)); return a;     // thrown about indoors, one stays in there
  }

  // Hand a figure over to the people layer in exactly the pose it has now
  letGo(p, v, vx, vz, up, opt = {}) {
    const c = this.ctx, look = c.riders.look(p.key); if (!look) return null; const r = look.row, h = c.geo.height ? c.geo.height(v.x, v.z) : 0, e = { x: look.x, z: look.z, yaw: r[3], vx, vz, look, y: r[1] - h - (c.geo.roadFloor?.(v.x, v.z) || 0), up, from: [v.x, v.z], ...opt }; c.bus.emit('eject', e); return e.person || null;
  }
  skip() { const a = this.a; if (!a) return; if (a.kind === 'jump') { if (a.p) { a.end = true; } return; } a.fast = true; }

  step(dt, v) {
    const a = this.a, c = this.ctx, D = this.d, two = v.t.two, P = c.player; dt = Math.min(dt, .05) * (a.fast ? 4 : 1); a.t += dt; const t = a.t;
    if (a.kind === 'enter') {
      const w = v.tip;
      if (w && !two) { w.world = w.body = w.car = null; w.from ||= { a: w.a, p: w.p, y: w.y, ox: w.ox, oz: w.oz, t: 0 }; const q = w.from, k = ease(clamp((q.t += dt) / .9, 0, 1)); w.a = q.a * (1 - k); w.p = q.p * (1 - k); w.y = Math.max(q.y * (1 - k), v.hw * Math.abs(Math.sin(w.a))); w.ox = q.ox * (1 - k); w.oz = q.oz * (1 - k); w.up = Math.cos(w.a); if (k >= 1) { v.tip = null; c.audio?.play?.('thud', .5, v); } }
      // a vehicle that was still rolling comes to rest while the player walks up to it
      if (v.u) { v.u = Math.abs(v.u) < 7 * dt ? 0 : v.u - Math.sign(v.u) * 7 * dt; v.x -= Math.sin(v.yaw) * v.u * dt; v.z -= Math.cos(v.yaw) * v.u * dt; v.spin = (v.spin || 0) + v.u * dt / v.t.wr; c.traffic?.sync(v); } if (two) v.roll *= Math.exp(-dt * 6);
      const t1 = a.walk + (two ? .06 : .16), t2 = t1 + a.pull, t3 = t2 + this.last(v);
      this.keys(v, a.s); if (t < a.walk) this.walkTo(a, t, dt); else { a.gait = Math.max(0, (a.gait || 0) - dt * 8); if (t < t2) { this.now.set(this.k[0]); if (a.steal && t > t1 - .1) { const f = ease(clamp((t - t1 + .1) / .2, 0, 1)) * (1 - ease(clamp((t - t2 + .2) / .2, 0, 1))), n = this.now; n[F.pitch] += .28 * f; n[F.roll] -= .12 * f; n[F.hR] += .28 * f; n[F.hR+1] += .12 * f; n[F.hR+2] -= .1 * f; n[F.hL] += .22 * f; n[F.hL+1] += .25 * f; n[F.hL+2] -= .16 * f; } } else this.at(t - t2, this.now); }
      if (!two) { const open = clamp((t - a.walk + .06) / .24, 0, 1), shut = clamp((t - t3 + .10) / .22, 0, 1); v.door = 1.05 * ease(open) * (1 - ease(shut)); if (!a.o && open > 0) { a.o = true; c.audio?.play?.('door', .6, v); } if (!a.c && shut > .85) { a.c = true; c.audio?.play?.('door', .7, v); } }
      if (a.him && !a.gone) this.drag(a, v, t - t1);
      if (two && t > t2) v.foot = clamp((t - t2) / .6, 0, 1);
      this.follow(dt, t, v, a); if (t >= t3 + (two ? 0 : .14)) { this.a = null; v.act = null; v.door = 0; v.u = 0; D.begun(v, this.eye); return; }
    } else if (a.kind === 'exit') {
      const t0 = two ? .05 : .14, T = this.last(v); this.keys(v, a.s, a.side); this.at(Math.max(0, T - Math.max(0, t - t0)), this.now); if (!two) { v.door = -a.side * 1.05 * ease(clamp(t / .22, 0, 1)); if (!a.o) { a.o = true; c.audio?.play?.('door', .6, v); } }
      const out = t - t0 - T, f = ease(clamp(out / .4 + .55, 0, 1)); if (two) v.roll += (.1 * clamp(t / a.dur, 0, 1) - v.roll) * Math.min(1, dt * 5);
      if (out > -.25) { const n = this.now, w = f * f; for (const i of [F.x, F.hL, F.hR, F.fL, F.fR]) { n[i] += (a.sx - this.k[0][F.x]) * w; n[i+2] += (a.sz - this.k[0][F.z]) * w; } n[F.yaw] += wrap(a.spot.yaw - v.yaw - n[F.yaw]) * w; }
      this.home(dt, clamp((out + .22) / .62, 0, 1), a.spot, v, a, t); if (out >= .4) { this.a = null; v.act = null; if (!two && Math.abs(a.sz) < v.hl) this.doors.push(v); else v.door = 0; D.leave(a.spot); P.x = a.spot.x; P.z = a.spot.z; P.yaw = a.spot.yaw; return; }      // keep the player where the exit left them, not back inside the bodywork
    } else if (a.kind === 'crawl') {
      const T = this.times[this.times.length - 1], out = t - T, x = a.dir > 0 ? Math.max(a.sx, this.now[F.x]) : Math.min(a.sx, this.now[F.x]);
      this.at(Math.min(t, T), this.now); if (!a.roof) v.door = -a.up * 1.05 * ease(clamp(t / .3, 0, 1));
      if (!a.o) { a.o = true; c.audio?.play?.('door', .7, v); }
      const C = Math.cos(v.yaw), N = Math.sin(v.yaw), f = clamp((out + .2) / .7, 0, 1);
      if (f <= 0) { const lx = a.sx + a.dir * 2.4, lz = a.z + 2.1; this.want.set(v.x + C * lx + N * lz, 1.9, v.z - N * lx + C * lz); const s = this.shown; this.shift(dt, [v.x + C * s[0] + N * s[2], s[1] + .35, v.z - N * s[0] + C * s[2]], clamp(t / .5, 0, 1), v, 4.5); a.e0 = undefined; }
      else this.home(dt, f, a.spot, v, a, t);
      if (out >= .55) { this.a = null; v.act = null; if (!a.roof) this.doors.push(v); D.leave(a.spot); P.x = a.spot.x; P.z = a.spot.z; P.yaw = a.spot.yaw; return; }
    } else this.fall(dt, v, a, t);
    if (this.a && !a.p) { const k = a.snap === undefined ? 1 : 1 - Math.exp(-dt * 26); a.snap = 1; mix(this.shown, this.now, k, this.shown); }
    P.x = v.x; P.z = v.z; P.speed = 0; if (a.p) { P.x = a.p.x; P.z = a.p.z; }
  }
  last(v) { return v.t.two ? .9 : 1.08; }
  walkTo(a, t, dt) {
    const p = a.path; let s = ease(clamp(t / a.walk, 0, 1)) * a.L, i = 2; const go = a.L / a.walk; for (; i < p.length - 2; i += 2) { const l = Math.hypot(p[i] - p[i-2], p[i+1] - p[i-1]); if (s <= l) break; s -= l; } const dx = p[i] - p[i-2], dz = p[i+1] - p[i-1], l = Math.hypot(dx, dz) || 1, u = Math.min(1, s / l), dir = l > .15 ? Math.atan2(-dx, -dz) : a.yaw, near = clamp((a.walk - t) / .22, 0, 1);
    a.yaw = wrap(a.yaw + clamp(wrap((near < 1 ? this.k[0][F.yaw] : dir) - a.yaw), -dt * 13, dt * 13)); standing(this.now, p[i-2] + dx*u, p[i-1] + dz*u, a.yaw, a.s); if (near < 1) mix(this.k[0], this.now, ease(near), this.now); a.gait = Math.min(1, a.L * 2) * Math.min(near, t * 8 + .2); a.phase = ((a.phase || 0) + go * dt / 1.35) % 1;
  }
  // The driver is pulled out by the arm, stumbles sideways and falls
  drag(a, v, t) {
    const o = this.other; riding(v, o, a.him.scale); if (t < 0) return; const f = clamp(t / (a.pull - .04), 0, 1), g = ease(f), side = v.t.two ? 1 : -1, x = side * (v.hw + (v.t.two ? .55 : .75)), T = standing(this.k[5], x, o[F.z] - .25, side * .9, a.him.scale); T[F.y] -= .16; T[F.pitch] = .75; T[F.roll] = side * -.2; T[F.nod] = -.35; T[F.hL] += side * .25; T[F.hR] += side * .22; T[F.hL+1] += .25; T[F.hR+1] += .38; T[F.fL+2] -= .25; T[F.fR+2] += .2;
    mix(o, T, g, o); if (!v.t.two && v.t.eye[1] < 1.6) { o[F.pitch] += .5 * Math.sin(f * Math.PI); o[F.y] += .08 * Math.sin(f * Math.PI); } for (const i of [F.fL, F.fR]) o[i+1] += .16 * Math.sin(clamp(f * 1.25 - (i === F.fL ? 0 : .25), 0, 1) * Math.PI);
    if (f >= .55) { a.gone = true; this.pose(a.him, o, v); const k = 2.4, c = Math.cos(v.yaw), s = Math.sin(v.yaw), person = this.letGo(a.him, v, side * c * k - s * .5, side * -s * k - c * .5, 0, { angry: !a.deadDriver }); if (a.deadDriver && person) { this.ctx.people?.hurt?.(person, 110, side * c, -side * s, 1, 'bullet'); v.shotHealth.driver = 100; } v.seed0 = Math.random(); }
  }
  pose(p, f, v, gait = 0, phase = 0) { const r = p.row; this.ctx.riders.pose(p, f, v); r[4] = phase; r[5] = gait; r[6] = 1.35; r[46] = r[47] = gait; if (gait > 0) r[10] = .25 * gait; else r[10] = 0; }
  draw(v, d) {
    const a = this.a, R = this.ctx.riders; if (!a) { v.act = null; return; } const cam = this.ctx.camera.position;
    if (a.him && !a.gone) { this.pose(a.him, this.other, v); a.him.used = R.frame; R.draw(a.him, d); }
    if (a.p) return; const p = this.me(), helmet = v.t.n === 'moto' || v.t.n === 'scooter'; p.used = R.frame; this.pose(p, this.shown, v, a.gait || 0, a.phase || 0); const hx = p.row[0] + R.ox - cam.x, hz = p.row[2] + R.oz - cam.z; if (Math.hypot(hx, hz) < .62) return; R.draw(p, 1);
  }
  // Camera: out of the player's eyes, over the shoulder and round to where the door is, never through a wall
  follow(dt, t, v, a) {
    const s = this.shown, c = Math.cos(v.yaw), n = Math.sin(v.yaw), two = v.t.two, x = two ? -1.9 : -(v.hw + 2.0), z = (two ? 2.3 : v.t.drv[3] + 2.5), h = two ? 1.75 : Math.max(1.75, v.t.h * .85 + .4), T = a.walk + a.pull;
    const body = [v.x + c*s[0] + n*s[2], s[1] + .32, v.z - n*s[0] + c*s[2]]; this.want.set(v.x + c*x + n*z, h, v.z - n*x + c*z); this.shift(dt, body, clamp(t / .5, 0, 1), v);
  }
  shift(dt, body, ramp, v, rate = 6.5) {
    const D = this.d, w = this.want, dx = w.x - body[0], dy = w.y - body[1], dz = w.z - body[2], L = Math.hypot(dx, dy, dz) || 1, free = Math.min(L, D.clear(body[0], body[1], body[2], dx/L, dy/L, dz/L, L)); this.goal.set(body[0] + dx/L*free, body[1] + dy/L*free + (free < L * .7 ? .35 : 0), body[2] + dz/L*free); this.goal.y += D.roadCameraLift(v, this.goal.x, this.goal.z);
    const k = 1 - Math.exp(-dt * rate * ease(ramp)); this.eye.lerp(this.goal, k); LOOK.set(body[0], body[1] + D.roadCameraLift(v, this.eye.x, this.eye.z), body[2]); this.aim.lerp(LOOK, 1 - Math.exp(-dt * 11 * (.25 + .75 * ramp))); this.view();
  }
  view() { const c = this.ctx.camera; c.position.copy(this.eye); M.lookAt(this.eye, this.aim, UP); Q.setFromRotationMatrix(M); c.quaternion.copy(Q); const fov = c.aspect < .8 ? 75 : 62; if (Math.abs(c.fov - fov) > .05) { c.fov += (fov - c.fov) * .12; c.updateProjectionMatrix(); } }
  // Back into the eyes of the person standing there
  home(dt, f, spot, v, a, t) {
    const s = this.shown, c = Math.cos(v.yaw), n = Math.sin(v.yaw), body = [v.x + c*s[0] + n*s[2], s[1] + .45, v.z - n*s[0] + c*s[2]];
    if (f <= 0) { const two = v.t.two, x = a.side * (v.hw + 1.9), z = two ? 2.4 : v.t.drv[3] + 2.4; this.want.set(v.x + c*x + n*z, 1.85, v.z - n*x + c*z); this.shift(dt, body, clamp(t / .35, 0, 1), v, 5); a.e0 = undefined; return; }
    if (a.e0 === undefined) { a.e0 = this.eye.clone(); a.a0 = this.aim.clone(); } const k = ease(f), h = 1.66 + (this.ctx.geo.floor?.(spot.x, spot.z) || 0); this.goal.set(spot.x, h, spot.z); this.eye.copy(a.e0).lerp(this.goal, k); LOOK.set(spot.x - Math.sin(spot.yaw) * 4, h, spot.z - Math.cos(spot.yaw) * 4); this.aim.copy(a.a0).lerp(LOOK, k); this.view();
  }

  fall(dt, v, a, t) {
    const c = this.ctx, D = this.d;
    if (!a.p) {
      const two = v.t.two, side = a.thrown ? 0 : -1; if (!two && !a.thrown) { v.door = 1.05 * clamp(t / .2, 0, 1); if (!a.o) { a.o = true; c.audio?.play?.('door', .7, v); } }
      v.x += v.vx * dt; v.z += v.vz * dt; v.spin += v.u * dt / v.t.wr; c.traffic.sync(v); riding(v, this.now, a.s);
      if (!a.thrown) { const k = clamp(t / a.at, 0, 1), g = ease(k), n = this.now, K = standing(this.k[5], side * (v.hw + .55), n[F.z] - .15, side * -.7, a.s); K[F.y] = Math.max(.62, Math.min(n[F.y], .8)); K[F.pitch] = .85; K[F.hL] -= .3; K[F.hL+1] += .3; K[F.hR+1] += .35; K[F.fL+1] = .25; K[F.fR+1] = .35; K[F.fR+2] += .35; mix(n, K, g, n); }
      const s = this.now; this.trail(dt, [v.x + Math.cos(v.yaw)*s[0] + Math.sin(v.yaw)*s[2], s[1] + .2, v.z - Math.sin(v.yaw)*s[0] + Math.cos(v.yaw)*s[2]], v, a, t);
      if (t >= a.at) { const p = this.me(); this.shown.set(this.now); this.pose(p, this.now, v); const q = a.thrown, cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), vx = q ? q.vx : v.vx * .92 - cy * 1.9, vz = q ? q.vz : v.vz * .92 + sy * 1.9; a.p = this.letGo(p, v, vx, vz, q ? q.up : .7, { mine: true }); a.t0 = t; a.v0 = v; D.release(v); if (!two && !a.thrown) { v.door = 1.05; this.doors.push(v); } v.act = null; if (!a.p) { this.a = null; D.leave(); } }
      if (a.p?.rag) a.p.rag.room = a.room; return;
    }
    const p = a.p; if (!p.on) { this.a = null; D.landed(p.x, p.z, p.yaw, a.from || a.v0); return; } const up = p.state !== 'fall'; c.player.x = p.x; c.player.z = p.z;
    if (a.up === undefined && t - a.t0 > 8) a.end = true;      // whatever keeps the body down (knocked again and again, never settling), one always gets up
    if (up && a.up === undefined || a.end && a.up === undefined) { a.up = 0; if (a.room && !a.room(p.x, p.z)) [p.x, p.z] = c.geo.keepFree(p.x, p.z, .4, a.from.x, a.from.z); const l = Math.atan2(this.eye.x - p.x, this.eye.z - p.z); a.spot = { x: p.x, z: p.z, yaw: a.v0 && Math.hypot(a.v0.x - p.x, a.v0.z - p.z) < 60 ? Math.atan2(p.x - a.v0.x, p.z - a.v0.z) : l }; a.e0 = this.eye.clone(); a.a0 = this.aim.clone(); }
    if (a.up === undefined) { const low = p.pose[3] * p.scale; this.trail(dt, [p.x, .95 * p.scale - low + p.y + .1, p.z], a.v0, a, t); return; }
    a.up += dt / .55; const f = Math.min(1, a.up), k = ease(f), s = a.spot, h = 1.66 + (c.geo.floor?.(s.x, s.z) || 0); p.yaw = wrap(p.yaw + clamp(wrap(s.yaw - p.yaw), -dt * 7, dt * 7)); this.goal.set(s.x, h, s.z); this.eye.copy(a.e0).lerp(this.goal, k); LOOK.set(s.x - Math.sin(s.yaw) * 4, h, s.z - Math.cos(s.yaw) * 4); this.aim.copy(a.a0).lerp(LOOK, k); this.view(); if (Math.hypot(this.eye.x - p.x, this.eye.z - p.z) < .7) p.fade = p.fadeTo = 0; if (f >= 1) { this.a = null; c.people.drop?.(p); D.landed(s.x, s.z, s.yaw); }
  }
  // Behind the falling body, a little to the side, slowing down with it
  trail(dt, body, v, a, t) {
    const s = Math.hypot(a.vx, a.vz) || 1, hx = s > 1 ? a.vx / s : -Math.sin(v.yaw), hz = s > 1 ? a.vz / s : -Math.cos(v.yaw), r = 3.6; this.want.set(body[0] - hx * r + hz * 1.3, body[1] + 1.25, body[2] - hz * r - hx * 1.3); if (a.p && a.px !== undefined) { const mx = body[0] - a.px, mz = body[2] - a.pz; this.eye.x += mx * .9; this.eye.z += mz * .9; this.aim.x += mx * .9; this.aim.z += mz * .9; } else if (!a.p) { this.eye.x += v.vx * dt; this.eye.z += v.vz * dt; this.aim.x += v.vx * dt; this.aim.z += v.vz * dt; } a.px = body[0]; a.pz = body[2]; this.shift(dt, body, clamp(t / .5, 0, 1), v, 3.2);
  }
  // every frame: doors left open fall shut by themselves, slowly when the car stands, faster when it moves
  update(dt) { for (let i = this.doors.length - 1; i >= 0; i--) { const v = this.doors[i]; if (this.a?.v === v) { this.doors.splice(i, 1); continue; } v.wait0 = (v.wait0 ?? .1) - dt; if (v.wait0 > 0) continue; { const g = Math.sign(v.door) || 1; v.door = g * Math.max(0, Math.abs(v.door) - dt * (2 + Math.hypot(v.vx, v.vz) * .5)); } if (!v.door || v.dead) { v.door = 0; v.wait0 = undefined; this.doors.splice(i, 1); this.ctx.audio?.play?.('door', .5, v); } } }
}
