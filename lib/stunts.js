// Wheelies (bicycle and motorbike) and hops (the pedal bicycle), plus what makes them believable: the height of the wheels over
// steps and bumps, flying off a ledge, the landing. lib/driving.js owns one and calls it; everything the drawn bicycle, the
// rider and the first-person hands need is left on the vehicle:
//   v.wheelie  nose-up angle (rad, negative = nose down in the air)   v.hop  -1 crouched .. 1 standing on the pedals
//   v.air      height of the wheels over the ground                   v.sur  height of a step or platform under them
import { ramp as stepTop } from './treads.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const G = 9.81;
// balance: the angle where the weight sits over the rear wheel; torque: how hard gravity pulls away from it; pull: what Q adds
const WHEELIE = { bike: { balance: 1, torque: 9, pull: 12, loop: .42 }, moto: { balance: .95, torque: 10, pull: 13.2, loop: .4 } };
const HOPS = { bike: true };

export class Stunts {
  constructor(ctx, driving) { this.ctx = ctx; this.d = driving; this.pull = false; this.load = false; this.charge = 0; this.w = 0; this.air = false; this.y = null; this.vy = 0; this.g = 0; this.front = 0; this.wobble = 0; this.slope = 0; this.stats = { jumps: 0, best: 0, falls: {}, landed: 0 }; this.hud(); }
  can(v) { return !!(v && WHEELIE[v.t.n]); }
  hops(v) { return !!(v && HOPS[v.t.n]); }
  // a knock in the air or on one wheel is harder to hold than one with both wheels down
  shaky(v) { return this.air || (v.wheelie || 0) > .35; }
  key(code, on) {
    if (code === 'KeyQ') this.pull = on;
    else if (code === 'KeyC') { if (on) { this.load = true; this.charge = 0; } else if (this.load) { this.load = false; this.hop(); } }
  }
  release() { this.pull = this.load = false; }

  // a fresh vehicle, or one just left: both wheels down where they are
  reset(v) {
    this.release(); this.w = this.wobble = this.charge = this.slope = 0; this.air = false; this.y = null; this.vy = 0;
    if (v) { v.wheelie = v.hop = v.air = 0; v.y = v.t.two ? 0 : v.y; if (v.m) v.m.air = 0; }
  }

  // ground under a point, above the road: steps, platforms and kerbs of stone that walkers climb, the wheels climb too
  surface(v, x, z, from) {
    if (v.deep) return 0;
    const top = stepTop(this.ctx.geo, x, z, v, v); return top - from <= .6 ? top : 0;      // anything taller is not a step
  }

  hop() {
    const v = this.d.v; if (!this.hops(v) || this.air || this.d.board.active) return;
    const k = clamp(this.charge / .3, 0, 1); this.vy = Math.max(this.vy, 0) + 2.3 + 1.5 * k; this.air = true; this.y = (this.y ?? this.g) + .02; this.w = 1.5 + k; this.apex = 0; this.stats.jumps++;
    this.ctx.audio?.play?.('curb', .3, { x: v.x, z: v.z });
  }

  fall(v, why, vx, vz, up) {
    if (this.d.thrown || this.d.board.active) return; this.stats.falls[why] = (this.stats.falls[why] || 0) + 1; this.d.thrown = { vx, vz, up };
    this.ctx.audio?.play?.('thud', .7, { x: v.x, z: v.z });
  }

  // one physics step of the nose, on the ground
  balance(v, h, braking, gas) {
    const q = WHEELIE[v.t.n]; if (!q || this.air) return; let a = v.wheelie || 0;
    if (a <= 0 && !this.pull && this.w <= 0) { v.wheelie = Math.max(0, a); this.w = 0; return; }
    const S = Math.abs(v.u), roll = clamp((v.u - .4) / 1.6, 0, 1);
    let acc = -q.torque * Math.sin(q.balance + (this.pull ? 0 : .2) - a) - (this.pull || this.w < 0 ? 4 : 10) * this.w;      // letting go of Q moves the weight forward again
    if (this.pull) acc += q.pull * (1 - .45 * clamp(a / q.balance, 0, 1)) * roll * (v.t.n === 'moto' ? .45 + .55 * clamp(gas * 1.6, 0, 1) : 1);
    acc += braking ? -8 : gas * .5;              // a dab of rear brake drops the front, pushing on lifts it a little
    this.w += acc * h; a += this.w * h;
    if (a <= 0) { if (this.w < -1.4) { const k = clamp(-this.w / 4, 0, 1); this.d.heaveV += .35 + k * .6; this.ctx.audio?.play?.('curb', .4 + k * .4, { x: v.x, z: v.z }); } a = 0; this.w = 0; }
    v.wheelie = a;
    const c = -Math.sin(v.yaw), s = -Math.cos(v.yaw);
    if (a > q.balance + q.loop) return this.fall(v, 'loop', v.vx * .35 - c * 1.2, v.vz * .35 - s * 1.2, .5);
    if (a > .45 && S < .7) return this.fall(v, 'slow', -c * .8, -s * .8, .4);
    // steering hard on one wheel: a moment to catch it, then over sideways
    this.wobble = Math.max(0, this.wobble + (a > .35 && S > 3.5 && Math.abs(v.steer) > .15 ? h : -2 * h));
    if (this.wobble > .6) { const side = Math.sign(v.steer) || 1; this.fall(v, 'side', v.vx * .8 - s * side * 1.6, v.vz * .8 + c * side * 1.6, .7); }
  }

  // once a frame: height over the ground, flight, landing, and what the wheels run into
  vertical(dt, v, input) {
    const geo = this.ctx.geo, H = geo.height?.(v.x, v.z) ?? 0, b = v.t.wb / 2, fx = -Math.sin(v.yaw) * b, fz = -Math.cos(v.yaw) * b;
    const from = v.sur || 0, sf = this.surface(v, v.x + fx, v.z + fz, from + (v.air || 0)), sr = this.surface(v, v.x - fx, v.z - fz, from + (v.air || 0)), sur = (sf + sr) / 2;
    const g = H + geo.vfloor(v, v.x, v.z) + sur, S = Math.hypot(v.vx, v.vz);
    dt = Math.min(dt, .05); if (dt <= 0) return;
    if (this.y === null || Math.abs(g - this.g) > 2.5) { this.y = g; this.g = g; this.vy = 0; this.front = sf; this.air = false; }      // just got on, or was put somewhere else
    const vg = clamp((g - this.g) / dt, -3, 3), stairs = Math.abs(sur - from) > 1e-4; this.g = g;
    // a step met by the front wheel: low ones are a jolt, higher ones stop a bicycle that neither lifted nor jumped
    const rise = sf - this.front, clear = (v.air || 0) + ((v.wheelie || 0) > .2 ? .22 : 0); this.front = sf;
    if (rise > .07 && S > 1 && rise - clear > .06 && v.u > 0) {
      const hard = rise - clear; this.d.heaveV += clamp(hard * 4, .2, 1); this.d.shake = Math.max(this.d.shake || 0, hard * .2); this.ctx.audio?.play?.('curb', clamp(.3 + hard * 2, 0, 1), { x: v.x, z: v.z });
      if (hard > .2 && S > 4.5) this.fall(v, 'step', v.vx * .55, v.vz * .55, 1.3);
      else { const keep = 1 - clamp((hard - .06) * 1.4, 0, .5); v.vx *= keep; v.vz *= keep; }
    }
    if (!this.air) {
      const next = this.y + this.vy * dt - .5 * G * dt * dt;
      if (next - g > (stairs ? .12 : .03) && S > 2) { this.air = true; this.y = next; this.vy -= G * dt; this.w = Math.min(this.w, -.9); this.apex = 0; }      // the ground fell away: the front wheel goes first
      else { this.y = g; this.vy += ((stairs ? clamp(vg, -3, .6) : vg) - this.vy) * Math.min(1, dt * 14); }
    } else { this.vy -= G * dt; this.y += this.vy * dt; }
    v.sur = sur;
    if (this.air) {
      // the nose: Q keeps it up; after a hop the bicycle levels itself, off a ledge it keeps dropping
      let a = v.wheelie || 0; this.w += ((this.pull ? 4.5 : a > 0 ? -7 * a - 1.2 : -.9) - 1.2 * this.w) * dt; a = clamp(a + this.w * dt, -1.2, 1.35); v.wheelie = a;
      this.apex = Math.max(this.apex || 0, this.y - g);
      if (this.y <= g && this.vy <= vg) this.land(v, input, vg);
    }
    v.air = this.air ? Math.max(0, this.y - g) : 0;
  }
  land(v, input, vg) {
    const hit = vg - this.vy, a = v.wheelie || 0, S = Math.hypot(v.vx, v.vz), q = WHEELIE[v.t.n];
    this.air = false; this.y = this.g; this.vy = vg; this.stats.landed++; this.stats.best = Math.max(this.stats.best, this.apex || 0);
    this.d.heaveV += clamp(hit * .22, .15, 1.1); this.d.shake = Math.max(this.d.shake || 0, clamp((hit - 2.5) * .03, 0, .2)); this.ctx.audio?.play?.(hit > 4.5 ? 'thud' : 'curb', clamp(hit / 6, .3, 1), { x: v.x, z: v.z });
    this.front = this.surface(v, v.x - Math.sin(v.yaw) * v.t.wb / 2, v.z - Math.cos(v.yaw) * v.t.wb / 2, v.sur || 0);
    const why = hit > 6.2 ? 'hard' : a < -.5 ? 'nose' : q && a > q.balance + q.loop ? 'loop' : Math.abs(v.steer) > .38 && S > 3.5 ? 'twisted' : '';
    if (why) return this.fall(v, why, v.vx * (why === 'loop' ? .4 : .8), v.vz * (why === 'loop' ? .4 : .8), why === 'loop' ? .5 : 1.4);
    if (hit > 3.5) { const keep = 1 - clamp((hit - 3.5) * .08, 0, .25); v.vx *= keep; v.vz *= keep; }
    if (a < 0) { v.wheelie = 0; this.w = 0; } else this.w = Math.min(0, this.w);      // back wheel first: the front comes down by itself
  }

  // what is left on the vehicle for drawing
  pose(dt, v) {
    if (this.load) this.charge += dt;
    const want = this.air ? 1 : this.load && this.hops(v) ? -1 : 0; v.hop = (v.hop || 0) + (want - (v.hop || 0)) * Math.min(1, dt * (want < 0 ? 12 : 9)); if (Math.abs(v.hop) < .005) v.hop = 0;
    if (this.air || v.hop) v.foot = 0;
    if (v.m) v.m.air = (v.air || 0) > .1 ? v.air : 0;
    this.show(v);
  }
  // height of the vehicle's origin over the road: it turns about the rear axle, not about the ground between the wheels
  lift(v) { const a = v.wheelie || 0, b = v.t.wb / 2; return (v.air || 0) + (a ? v.t.wr * (1 - Math.cos(a)) + b * Math.abs(Math.sin(a)) * (a > 0 ? 1 : .6) : 0); }

  hud() {
    const st = document.createElement('style'); st.textContent = `#stunt { margin-top: 8px; font-size: 13px; } #stunt b { display: inline; font-size: 13px; line-height: 1; margin-left: 8px; } #stunt i.bal { position: relative; display: block; width: 150px; height: 8px; margin: 6px 0 0 auto; border-radius: 4px; background: linear-gradient(90deg, #0007 0 52%, #5fae6a 52% 80%, #c8523a 80%); overflow: visible; } #stunt i.bal::after { content: ""; position: absolute; top: -3px; width: 3px; height: 14px; margin-left: -1px; left: calc(var(--at, 0) * 100%); background: #fff8ee; box-shadow: 0 0 4px #000; transition: none; } #stunt i.bal[hidden] { display: none; }`;
    document.head.append(st);
    const el = this.el = document.createElement('div'); el.id = 'stunt'; el.hidden = true; el.innerHTML = '<span></span><i class="bal" hidden></i>'; this.text = el.firstChild; this.bar = el.lastChild;
  }
  show(v) {
    if (!this.el.parentNode) this.d.el.append(this.el);
    const can = this.can(v); if (this.el.hidden === can) this.el.hidden = !can; if (!can) return;
    if (this.kind !== v.t.n) { this.kind = v.t.n; this.text.innerHTML = this.ctx.touch && !this.ctx.padInput?.active ? '' : v.t.n === 'moto' ? '<b>W+Q</b> impennata' : '<b>Q</b> impennata <b>C</b> salto'; }
    const q = WHEELIE[v.t.n], a = v.wheelie || 0, on = a > .06; if (this.bar.hidden === on) this.bar.hidden = !on; if (on) this.bar.style.setProperty('--at', clamp(a / (q.balance + q.loop), 0, 1).toFixed(3));
  }
}
