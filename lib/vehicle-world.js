// Cars as rigid bodies: one Rapier world for the one being driven and for every other that has been struck. The body is
// the only thing that says where such a car is and how it turns: tyres, springs, walls, kerbs and other cars push it, and
// v.x, v.z, v.yaw, v.vx, v.vz, v.r (or v.w) and v.tip are read from it after every step. Whoever else writes a speed or a
// place there (an explosion, a shove, being put back on the road) is understood as a push or a move, at the next step.
//
// In here y is the height above the floor the car is on (v.fl, terrain and bridges are added when drawing), and v.x, v.z is
// the point under its centre of mass. Two wheels and buses are not here: lib/rollover.js.
//   v.rig  the body, null for a car that follows its lane or stands parked
import { bodyOf, G, METAL, SLIDES, HOLDS } from './vehicle-spec.js';
import { ramp, even, stepped, climbOf } from './treads.js';

import { damageVehicle, damageRoof, lose } from './vehicle-damage.js';
import { LOST } from './vehicles.js';
import { forget } from './blow.js';
import * as hit from './vehicle-hit.js';

const STEP = 1 / 120, FREE = .3, CELL = 16, PATCH = 8, GRAIN = .25, MAX = 28, STREETS = 0x00010001, BELOWS = 0x00020002;
const KERB = .12, TRIP = .16;                   // height of a kerb; how much of a wheel's sideways speed its edge takes
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let R = null;
const F = { x: 0, y: 0, z: 0 }, P = { x: 0, y: 0, z: 0 }, T3 = { x: 0, y: 0, z: 0 }, near = [], roads = [];

// the shell: bonnet, flanks and roof with their edges taken off, as points of two convex pieces about the centre of mass
function shell(s) {
  const lift = Math.max(.2, s.wr * .62), belt = s.box ? s.H * .5 : s.H * .56, low = [], high = [], put = (l, x, y, z) => { for (const k of [-1, 1]) l.push(k * x, y - s.com, z); };
  for (const [y, w, l] of s.box ? [[lift, .9, .94], [lift + .15, 1, 1], [s.H - .12, 1, .985], [s.H, .92, .95]] : [[lift, .88, .93], [lift + .14, 1, 1], [belt - .1, 1, .985], [belt, .94, .94]]) for (const e of [-1, 1]) { put(low, s.hw * w, y, e * s.hl * l * .93); put(low, s.hw * w * .8, y === lift ? y + .16 : y, e * s.hl * l); }      // the undersides of the bumpers rise towards the ends
  if (!s.box) for (const [y, w, a, b] of [[belt - .05, .93, -.42, .8], [belt + (s.H - belt) * .75, .78, -.26, .66], [s.H, .58, -.18, .56]]) { put(high, s.hw * w, y, a * s.hl); put(high, s.hw * w, y, b * s.hl); }
  return high.length ? [low, high] : [low];
}

class Rig {
  constructor(W, v) {
    const s = this.s = bodyOf(v), t = v.tip; this.W = W; this.v = v; this.deep = !!v.deep;
    this.q = { x: 0, y: 0, z: 0, w: 1 }; this.p = { x: 0, y: 0, z: 0 }; this.lv = { x: 0, y: 0, z: 0 }; this.av = { x: 0, y: 0, z: 0 }; this.was = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0 };
    this.m = new Float64Array(9); this.wheels = [0, 1, 2, 3].map(i => ({ x: i & 1 ? s.half : -s.half, z: i & 2 ? s.wb : -s.wb, n: 0, c: 0, g: 0, slope: 0, fx: 0, fz: 0, on: undefined, px: 0, py: 0, pz: 0, vx: 0, vz: 0, tx: 1e9, tz: 0 }));
    this.load = 1; this.air = 0; this.calm = 0; this.touch = 0; this.age = 0; this.stairT = this.knock = 0; this.ax = this.az = 0; this.spark = 0;
    // born on whatever it was standing on: the steps it was posed on at rest, or else what is under its middle
    const g = v.gy = v.stepAt ? v.stepY || 0 : ramp(W.ctx.geo, v.x, v.z, v, v);
    euler(this.q, t ? t.p || 0 : v.stepP || 0, v.yaw, t ? t.a || 0 : v.stepR || 0); this.axes();
    const up = this.m[4]; this.p.x = v.x; this.p.z = v.z; this.p.y = g + (t ? (t.y || 0) + s.com * up : s.com);
    this.lv.x = v.vx || 0; this.lv.z = v.vz || 0; this.av.y = (v.mode === 2 ? v.r : v.w) || 0;
    this.rb = W.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(this.p.x, this.p.y, this.p.z).setRotation(this.q).setLinvel(this.lv.x, 0, this.lv.z).setAngvel(this.av)
      .setAdditionalMassProperties(s.m, { x: 0, y: 0, z: 0 }, s.I, { x: 0, y: 0, z: 0, w: 1 }).setCcdEnabled(true).setCanSleep(false).setAngularDamping(.05));
    this.shells = shell(s).map(l => { const c = W.world.createCollider(R.ColliderDesc.convexHull(new Float32Array(l)).setDensity(0).setFriction(METAL).setRestitution(.1).setCollisionGroups(this.deep ? BELOWS : STREETS), this.rb); W.owner.set(c.handle, this); return c; });
    this.rb.recomputeMassPropertiesFromColliders();      // or it weighs nothing until the first step
    v.roll = v.nod = v.heave = 0; v.tip = { a: 0, p: 0, y: 0, ox: 0, oz: 0, up, ground: true, roofed: t?.roofed, world: W, body: this.rb, car: this, com: s.com, calm: 0, time: 0 }; v.rig = this; this.tell();
  }
  axes() { const { x, y, z, w } = this.q, m = this.m; m[0] = 1-2*(y*y+z*z); m[1] = 2*(x*y-w*z); m[2] = 2*(x*z+w*y); m[3] = 2*(x*y+w*z); m[4] = 1-2*(x*x+z*z); m[5] = 2*(y*z-w*x); m[6] = 2*(x*z-w*y); m[7] = 2*(y*z+w*x); m[8] = 1-2*(x*x+y*y); }
  // from the engine
  read() {
    const p = this.rb.translation(), q = this.rb.rotation(), l = this.rb.linvel(), a = this.rb.angvel(); this.p.x = p.x; this.p.y = p.y; this.p.z = p.z; this.q.x = q.x; this.q.y = q.y; this.q.z = q.z; this.q.w = q.w;
    this.lv.x = l.x; this.lv.y = l.y; this.lv.z = l.z; this.av.x = a.x; this.av.y = a.y; this.av.z = a.z; this.axes();
  }
  // to the game: place, heading, speeds, how to draw it
  tell() {
    const v = this.v, m = this.m, t = v.tip, c = this.s.com, over = Math.abs(m[5]) > .9999;
    t.p = Math.asin(clamp(-m[5], -1, 1)); if (!over) { v.yaw = v.yaw + wrap(Math.atan2(m[2], m[8]) - v.yaw); t.a = Math.atan2(m[3], m[4]); }
    t.up = m[4]; t.ox = -m[1] * c; t.oz = -m[7] * c; t.y = this.p.y - m[4] * c; t.ground = this.load > .05; t.calm = this.calm; t.time = this.age;
    v.x = this.sx = this.p.x; v.z = this.sz = this.p.z; v.vx = this.svx = this.lv.x; v.vz = this.svz = this.lv.z; this.syaw = v.yaw;
    const w = this.sw = this.av.y; if (v.mode === 2) v.r = w; else v.w = w; this.mode = v.mode;
  }
  // from the game: what somebody else did to it since
  listen() {
    const v = this.v, s = this.s, q = v.blow, dx = v.x - this.sx, dz = v.z - this.sz, dy = wrap(v.yaw - this.syaw), jx = v.vx - this.svx, jz = v.vz - this.svz, dw = v.mode === this.mode ? (v.mode === 2 ? v.r : v.w) - this.sw : 0;
    if (dx || dz || dy) {
      this.p.x += dx; this.p.z += dz; if (dx*dx + dz*dz > 9) { const g = ramp(this.W.ctx.geo, v.x, v.z, v, v); this.p.y = g + Math.max(this.p.y - v.gy, s.com); v.gy = g; for (const w of this.wheels) { w.on = undefined; w.tx = 1e9; } }
      if (dy) { const h = dy / 2, S = Math.sin(h), C = Math.cos(h), { x, y, z, w } = this.q; this.q.x = C*x + S*z; this.q.y = C*y + S*w; this.q.z = C*z - S*x; this.q.w = C*w - S*y; this.rb.setRotation(this.q, true); this.axes(); }
      this.rb.setTranslation(this.p, true);
    }
    if (jx || jz || dw || q?.n) {
      F.x = jx * s.m; F.z = jz * s.m; F.y = q?.n ? q.jy : 0; this.rb.applyImpulse(F, true);
      T3.x = T3.z = 0; T3.y = dw * s.I.y;
      if (q?.n) {      // the moment of the known blows about the centre of mass; the struck point gives way as the body turns
        const up = this.p.y - v.gy, mx = q.mx - up * q.jz, mz = q.mz + up * q.jx, flat = q.jx*q.jx + q.jz*q.jz, turn = this.about(mx, mz); let k = 1; if (!q.jy && flat > 0) k = 1 / (1 + turn * s.m / flat);
        T3.x = mx * k; T3.z = mz * k; forget(q);
      }
      this.rb.applyTorqueImpulse(T3, true); this.calm = 0; this.read();
    }
  }
  // how much a moment (x, z) turns it along itself: M · I⁻¹ M
  about(x, z) { const m = this.m, I = this.s.I, a = m[0]*x + m[6]*z, b = m[1]*x + m[7]*z, c = m[2]*x + m[8]*z; return a*a/I.x + b*b/I.y + c*c/I.z; }
  // speed along the ground of a point `r` from the centre of mass
  at(rx, ry, rz, o) { o.vx = this.lv.x + this.av.y*rz - this.av.z*ry; o.vz = this.lv.z + this.av.x*ry - this.av.y*rx; o.vy = this.lv.y + this.av.z*rx - this.av.x*rz; }
  // the four springs: each pushes the body up where its wheel stands, with what it is compressed by
  springs(h, geo) {
    const s = this.s, m = this.m, up = m[4], v = this.v, gone = v.noWheel || 0; let sum = 0, on = 0; this.rb.resetForces(false); this.rb.resetTorques(false);
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i], y = s.wr + FREE - s.sag - s.com; w.n = 0; if (up < .25) { w.c = 0; continue; }
      const ax = m[0]*w.x + m[1]*y + m[2]*w.z, ay = m[3]*w.x + m[4]*y + m[5]*w.z, az = m[6]*w.x + m[7]*y + m[8]*w.z, r = gone >> i & 1 ? s.wr * .62 : s.wr;
      if (!this.rough) { w.g = w.slope = 0; w.tx = 1e9; } else if (Math.abs(this.p.x + ax - w.tx) + Math.abs(this.p.z + az - w.tz) > .015) this.edge(geo, w, this.p.x + ax, this.p.z + az, r, this.p.y + ay - r);
      const d = (this.p.y + ay - w.g) / up - r, c = FREE - d; if (c <= 0) { w.c = 0; continue; }
      const rx = ax - m[1]*(d + r), rz = az - m[7]*(d + r), ry = w.g - this.p.y; this.at(rx, ry, rz, w);
      const n = clamp(s.k * c + (w.vy > 0 ? 1.3 : 1) * s.c * -w.vy + (c > s.sag + .11 ? s.k * 5 * (c - s.sag - .11) : 0), 0, s.k * s.sag * (w.vy < 0 ? 4 : 2.2));      // squeezed to the stop it takes the blow in, and gives back less
      if (Math.abs(w.slope) > .02) { this.stairT = 1.6; this.knock += n * w.slope * h * -(w.fx * this.lv.x + w.fz * this.lv.z < 0 ? -1 : 1) / s.m; }
      w.c = c; w.n = n; w.px = this.p.x + rx; w.py = w.g; w.pz = this.p.z + rz; sum += n; on++;
      F.x = -n * w.slope * w.fx; F.z = -n * w.slope * w.fz; F.y = n; P.x = w.px; P.y = w.slope ? this.p.y + ay : this.p.y; P.z = w.pz; this.rb.addForceAtPoint(F, P, true);      // a force, like gravity: the two cancel out exactly at rest
    }
    const soft = this.touch > 0 && !on && !this.rock && this.lv.x**2 + this.lv.z**2 < 2 ? 4 : .05; if (soft !== this.soft) this.rb.setAngularDamping(this.soft = soft);      // crumpled metal does not rock for ever
    this.load = Math.min(1, sum / (s.m * G)); this.air = on || this.touch > 0 ? 0 : this.air + h;
    // Driven into a flight of steps a car climbs it, or stops against it, and loses its speed there: it does not rear, spin and
    // take off as four stiff springs on a row of edges would make it
    if (this.stairT > 0 && up > .2) { this.stairT -= h; const m = this.m, a = this.av, s = this.s, p = a.x*m[0] + a.y*m[3] + a.z*m[6], q = -(a.x*m[2] + a.y*m[5] + a.z*m[8]), k = w => -w * Math.min(1, h * (Math.abs(w) > 1 ? 9 : 4));
      this.spin(m[0], m[3], m[6], k(p) * s.I.x); this.spin(-m[2], -m[5], -m[8], k(q) * s.I.z);
      // and it keeps its feet: whatever it runs into up there, it comes back level with the steps under its wheels
      const W = this.wheels, tilt = (W[1].g + W[3].g - W[0].g - W[2].g) / (4 * s.half) * (W[1].x > 0 ? 1 : -1); this.spin(-m[2], -m[5], -m[8], clamp(Math.atan2(m[3], m[4]) - Math.atan(tilt), -.7, .7) * 30 * s.I.z * h); const most = 2.4; if (this.lv.y > most) { F.x = F.z = 0; F.y = (most - this.lv.y) * s.m * Math.min(1, h * 14); this.rb.applyImpulse(F, true); } }
  }
  // a wheel on steps (lib/treads.js, `ramp`): how high its foot stands (w.g) and how steeply that rises along its rolling
  // direction fx, fz (w.slope). Going up costs exactly the height gained. What is taller than it climbs is left to the bodywork.
  edge(geo, w, x, z, r, foot) {
    const m = this.m, l = Math.hypot(m[2], m[8]) || 1, fx = -m[2] / l, fz = -m[8] / l, v = this.v, from = w.tx > 1e8 ? 1e9 : w.g + climbOf(v.t); w.tx = x; w.tz = z; w.fx = fx; w.fz = fz;
    const h = ramp(geo, x, z, v, v); if (h > from && foot < h - climbOf(v.t)) { w.slope = 0; return; }      // a wall only to a wheel that really is below it
    w.g = h; w.slope = clamp((ramp(geo, x + fx * r * .5, z + fz * r * .5, v, v) - ramp(geo, x - fx * r * .5, z - fz * r * .5, v, v)) / r, -.8, .8);
  }
  // where the ground under it is, for what draws it (lib/treads.js, groundOf): the mean of where the wheels stand, eased
  ground(dt) {
    const v = this.v, W = this.wheels; let sum = 0, n = 0;
    if (this.m[4] > .25) for (let i = 0; i < 4; i++) if (!this.rough || W[i].tx < 1e8) { sum += W[i].g; n++; }
    const g = n ? sum / n : ramp(this.W.ctx.geo, v.x, v.z, v, v);
    v.gy = Math.abs(g - v.gy) > 1 ? g : v.gy + (g - v.gy) * Math.min(1, dt * 12);
  }
  // what the tyres of the driven car did in this step (lib/driving.js): a change of speed along the ground and of heading, no
  // more than the weight on the wheels allows. It pushes at road level, so the body leans, dives and squats by itself.
  // The road is where its wheels stand (v.gy): on a floor above the street it must not become a longer lever.
  drive(dx, dz, dr) {
    const s = this.s, l = this.load; if (!(l > 0)) return; F.x = dx * s.m * l; F.y = 0; F.z = dz * s.m * l; this.rb.applyImpulse(F, true);
    const up = this.p.y - this.v.gy; T3.x = -up * F.z; T3.y = dr * s.I.y * l; T3.z = up * F.x; this.rb.applyTorqueImpulse(T3, true);
  }
  // nobody steers it: every wheel holds against sliding sideways, and rolls, or is locked by a frightened driver
  tyres(h) {
    const s = this.s, v = this.v, m = this.m, grip = (v.t.grip || 8) * (this.W.ctx.weather?.grip ?? 1) / G, locked = !v.free, l = Math.hypot(m[0], m[6]) || 1, rx = m[0] / l, rz = m[6] / l;
    for (const w of this.wheels) { if (!(w.n > 0)) continue; this.at(w.px - this.p.x, w.py - this.p.y, w.pz - this.p.z, w);
      const side = w.vx * rx + w.vz * rz, ahead = -w.vx * rz + w.vz * rx, sl = Math.hypot(side, ahead), most = w.n * h, share = s.m * .2; let a, b;
      if (locked) { const j = Math.min(sl * share, grip * SLIDES * .86 * most) / (sl || 1); a = -side * j; b = -ahead * j; }
      else { a = -Math.sign(side) * Math.min(Math.abs(side) * share, grip * (Math.abs(side) > 1.6 ? SLIDES : HOLDS) * most); b = -Math.sign(ahead) * Math.min(Math.abs(ahead) * share, (.018 + (v.noWheel ? .06 : 0) + Math.max(0, (v.dmg || 0) - .05) * .5) * most); }
      F.x = a * rx - b * rz; F.y = 0; F.z = a * rz + b * rx; P.x = w.px; P.y = w.py; P.z = w.pz; this.rb.applyImpulseAtPoint(F, P, true); }
  }
  // a wheel that slides sideways into the edge of a pavement: its rim is stopped down there, the rest goes on
  kerbs(edge) {
    const m = this.m, l = Math.hypot(m[0], m[6]) || 1, rx = m[0] / l, rz = m[6] / l;
    for (const w of this.wheels) { if (!(w.n > 0) && !(this.p.y < this.s.com + .25)) continue; const x = this.p.x + m[0]*w.x + m[2]*w.z, z = this.p.z + m[6]*w.x + m[8]*w.z;
      this.at(x - this.p.x, KERB - this.p.y, z - this.p.z, w); const side = w.vx * rx + w.vz * rz; if (Math.abs(side) < 2.5) { w.on = undefined; continue; }
      const on = edge(x + Math.sign(side) * rx * .1, z + Math.sign(side) * rz * .1); if (on && w.on === false) { const j = -side * TRIP * this.s.m / 4; F.x = j * rx; F.y = 0; F.z = j * rz; P.x = x; P.y = KERB; P.z = z; this.rb.applyImpulseAtPoint(F, P, true); this.kerbed = Math.abs(side); this.read(); }
      w.on = on; }
  }
  // the player's own hands: a little say in the air, and rocking a car that lies on its side or roof
  help(h, x, y) {
    const s = this.s, m = this.m, a = this.av, over = m[4] < .62, slow = Math.hypot(this.lv.x, this.lv.z) < 2.5;
    const roll = a.x * -m[2] + a.y * -m[5] + a.z * -m[8], pitch = a.x * m[0] + a.y * m[3] + a.z * m[6];      // about the nose, about the right-hand side
    if (this.air > .12) { const r = x * 3 * h, p = -y * 2.2 * h; this.spin(-m[2], -m[5], -m[8], Math.abs(roll + r) < 1.1 || r * roll < 0 ? r * s.I.z : 0); this.spin(m[0], m[3], m[6], Math.abs(pitch + p) < .9 || p * pitch < 0 ? p * s.I.x : 0); this.rock = 0; }
    else if (over && slow && x) {      // changing side in time adds up; just holding the key only leans on it
      const way = Math.sign(x); if (this.way && way !== this.way) this.rock = Math.min(1, (this.rock || 0) + .3); this.way = way; this.rock = Math.max(0, (this.rock || 0) - h * .2);
      const lie = m[4] > -.5 ? .95 : .64; if (Math.abs(roll) < 2.4) this.spin(-m[2], -m[5], -m[8], x * s.m * G * s.half * (lie + .75 * this.rock) * h); this.calm = 0;
    } else { if (this.rock) this.rock = Math.max(0, this.rock - h * .4); if (!over) this.way = 0; }
  }
  spin(x, y, z, j) { if (!j) return; T3.x = x * j; T3.y = y * j; T3.z = z * j; this.rb.applyTorqueImpulse(T3, true); }
  // the springs' share of a knock felt by the driver (kerbs, steps)
  jolt(up, roll, nod) { const m = this.m, s = this.s; F.x = F.z = 0; F.y = up * s.m * this.load; this.rb.applyImpulse(F, true); this.spin(-m[2], -m[5], -m[8], roll * s.I.z * this.load); this.spin(m[0], m[3], m[6], nod * s.I.x * this.load); }
}
function euler(o, x, y, z) {      // order YXZ, as everything is drawn
  const a = Math.cos(x/2), b = Math.cos(y/2), c = Math.cos(z/2), d = Math.sin(x/2), e = Math.sin(y/2), f = Math.sin(z/2);
  o.x = d*b*c + a*e*f; o.y = a*e*c - d*b*f; o.z = a*b*f - d*e*c; o.w = a*b*c + d*e*f;
}

export class Vehicles {
  constructor(ctx) {
    this.ctx = ctx; this.rigs = []; this.owner = new Map(); this.fixed = new Map(); this.solid = new Map(); this.frame = 0;
    const w = this.world = new R.World({ x: 0, y: -G, z: 0 }); w.timestep = STEP; w.numSolverIterations = 6;
    this.ground = w.createCollider(new R.ColliderDesc(new R.HalfSpace({ x: 0, y: 1, z: 0 })).setFriction(METAL).setRestitution(.04)); this.ground.setCollisionGroups(0x00030003);
  }
  // may this one have a body? Two wheels and buses topple by their own rule
  takes(v) { return !!v?.t && !v.t.two && !v.bus; }
  enter(v) { if (v.rig || !this.takes(v)) return v.rig; if (this.rigs.length >= MAX) { const old = this.rigs.find(r => r.v.mode !== 2 && r.calm > .1); if (!old) return null; this.leave(old); } const r = new Rig(this, v); this.rigs.push(r); return r; }
  leave(r) {
    const i = this.rigs.indexOf(r); if (i < 0) return; this.rigs.splice(i, 1); for (const c of r.shells) this.owner.delete(c.handle); this.world.removeRigidBody(r.rb); const v = r.v; if (v.rig !== r) return; v.rig = null;
    const t = v.tip; if (t?.world !== this) return; t.world = t.body = t.car = null;
    // the ground goes back to stepY (lib/treads.js takes over from here), and a car left on its side keeps only what is above it
    v.stepY = v.gy || 0; v.stepAt = [1e9, 0, 0, 0, 0, 0]; t.y -= v.stepY;
    if (t.up > .97) { v.stepP = t.p; v.stepR = t.a; v.tip = null; } else v.stepP = v.stepR = 0;
  }
  // the grid of the city around every body, as fixed solids
  // (deep cars, on their own level, only meet each other and the walls down there)
  gather(r) {
    const v = r.v, G = this.ctx.geo.under?.(v) || this.ctx.geo, reach = r.s.hl + 2.5 + Math.hypot(v.vx, v.vz) * .12, base = r.deep ? this.ctx.geo.vfloor(v, v.x, v.z) : 0, groups = r.deep ? BELOWS : STREETS, seen = this.frame;
    const x0 = v.x - reach, x1 = v.x + reach, z0 = v.z - reach, z1 = v.z + reach;
    const keep = (q, make) => { let e = this.fixed.get(q); if (!e) { const c = make(q); if (c) { c.setCollisionGroups(groups); c.setFriction(.35); c.setRestitution(.06); this.solid.set(c.handle, q); } this.fixed.set(q, e = { c, seen }); } e.seen = seen; };
    const wall = q => { const dx = q.b[0]-q.a[0], dz = q.b[1]-q.a[1], L = Math.hypot(dx, dz); if (L < .02) return null; const lo = (Number.isFinite(q.y0) ? q.y0 : 0) - base, hi = Math.min(16, (Number.isFinite(q.y1) ? q.y1 : Math.max(3, q.building?.h || 4)) - base); if (!(hi - lo >= .06) || hi < .08) return null; const yaw = Math.atan2(-dz, dx);
      return this.world.createCollider(R.ColliderDesc.cuboid(L/2, (hi - lo)/2, .05).setTranslation((q.a[0]+q.b[0])/2, (lo + hi)/2, (q.a[1]+q.b[1])/2).setRotation({ x: 0, y: Math.sin(yaw/2), z: 0, w: Math.cos(yaw/2) })); };
    const post = p => { const h = (p.h || 2.8)/2; return this.world.createCollider(R.ColliderDesc.cylinder(h, p.r || .1).setTranslation(p.x, h, p.z)); };
    for (let i = Math.floor(x0/CELL); i <= Math.floor(x1/CELL); i++) for (let j = Math.floor(z0/CELL); j <= Math.floor(z1/CELL); j++) { const k = i*4096+j, a = G.walls.m.get(k), b = G.posts.m.get(k);
      if (a) for (const q of a) if (!q.off && Math.min(q.a[0], q.b[0]) < x1 && Math.max(q.a[0], q.b[0]) > x0 && Math.min(q.a[1], q.b[1]) < z1 && Math.max(q.a[1], q.b[1]) > z0) keep(q, wall);
      if (b) for (const p of b) if (hit.solidPost(p) && Math.abs(p.x - v.x) < reach + 1 && Math.abs(p.z - v.z) < reach + 1) keep(p, post); }
    const props = G === this.ctx.geo && this.ctx.props?.solidNear?.(v.x, v.z, reach); if (props) for (const p of props) if (!p.posts && hit.solidPost(p)) keep(p, post);
    // steps, plinths and platforms: one surface for the bodywork, as heights every quarter of a metre (one square of it a frame)
    const geo = this.ctx.geo; r.rough = !v.deep && stepped(geo, v.x, v.z, reach); if (!r.rough) return; let built = 0;
    for (let i = Math.floor((v.x - reach)/PATCH); i <= Math.floor((v.x + reach)/PATCH); i++) for (let j = Math.floor((v.z - reach)/PATCH); j <= Math.floor((v.z + reach)/PATCH); j++) {
      const k = 's' + i + ',' + j; let e = this.fixed.get(k); if (!e) { const own = Math.floor(v.x/PATCH) === i && Math.floor(v.z/PATCH) === j; if (built++ > 1 && !own) continue; this.fixed.set(k, e = { c: this.stairs(geo, i*PATCH, j*PATCH), seen }); } e.seen = seen + 240; }
  }
  stairs(geo, X, Z) {
    const n = PATCH / GRAIN + 1, pos = new Float32Array(n*n*3), idx = []; let high = 0;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const x = X + a*GRAIN, z = Z + b*GRAIN, h = even(geo, Math.round(x / GRAIN), Math.round(z / GRAIN)), k = (a*n + b)*3; high = Math.max(high, h); pos[k] = x; pos[k+1] = h > .02 ? h - .04 : -.3; pos[k+2] = z; }
    if (high < .02) return null;
    for (let a = 0; a < n - 1; a++) for (let b = 0; b < n - 1; b++) { const p = a*n + b, q = p + n; if (pos[p*3+1] < 0 && pos[p*3+4] < 0 && pos[q*3+1] < 0 && pos[q*3+4] < 0) continue; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    if (!idx.length) return null;
    const c = this.world.createCollider(R.ColliderDesc.trimesh(pos, new Uint32Array(idx), R.TriMeshFlags?.FIX_INTERNAL_EDGES)); c.setCollisionGroups(STREETS); c.setFriction(.3); c.setRestitution(.02); this.solid.set(c.handle, null); return c;
  }
  // a post that has just been broken is no obstacle any more, from this very step
  gone(q) { const e = this.fixed.get(q); if (!e) return; if (e.c) { this.solid.delete(e.c.handle); this.world.removeCollider(e.c, false); } this.fixed.delete(q); }
  sweep() { for (const [q, e] of this.fixed) if (this.frame - e.seen > 30 || q.off || q.r !== undefined && !hit.solidPost(q)) { if (e.c) { this.solid.delete(e.c.handle); this.world.removeCollider(e.c, false); } this.fixed.delete(q); } }

  // Move every body by dt. `control(h)`: the driven car's own tyres, before each step.
  advance(T, dt, control = null, x = 0, y = 0) {
    const ctx = this.ctx, D = T.driving, own = D?.v?.rig; dt = Math.min(dt, .1); if (!(dt > 0)) return; this.frame++;
    for (let i = this.rigs.length - 1; i >= 0; i--) { const r = this.rigs[i], v = r.v; if (v.rig !== r || v.tip?.world !== this || v.dead || r.deep !== !!v.deep) { const again = v.rig === r && !v.dead && v.tip?.world === this; this.leave(r); if (again) this.enter(v); } }
    if (!this.rigs.length) { if (this.fixed.size) { for (const e of this.fixed.values()) if (e.c) this.world.removeCollider(e.c, false); this.fixed.clear(); this.solid.clear(); } return; }
    for (let i = 0; i < this.rigs.length; i++) { const r = this.rigs[i], v = r.v; r.wall = r.rub = r.knock = 0; r.busy = v.mode === 1 || v.mode === 2; hit.meet(T, v, dt, this, r === own); if (v.rig !== r) continue; r.listen(); this.gather(r);
      const flat = !ctx.geo.height || !T.slope; r.ax = flat ? 0 : -G * clamp(T.slope(v.x, v.z, -Math.PI/2, v) || 0, -.5, .5); r.az = flat ? 0 : G * clamp(T.slope(v.x, v.z, 0, v) || 0, -.5, .5); }
    this.sweep();      // whatever was broken since the last step, by anybody, is no obstacle in this one
    const n = Math.max(1, Math.round(dt / STEP)), h = dt / n; this.world.timestep = h;
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < this.rigs.length; i++) { const r = this.rigs[i]; r.springs(h, ctx.geo);
        if (r === own && control) { r.tell(); control(h); r.help(h, x, y); }
        else { r.tyres(h); if (r.load < 1 || r.v.free) { F.x = r.ax * r.s.m * h; F.y = 0; F.z = r.az * r.s.m * h; r.rb.applyImpulse(F, true); } }
        if (r === own && r.load < .5) { F.x = r.ax * r.s.m * h; F.y = 0; F.z = r.az * r.s.m * h; r.rb.applyImpulse(F, true); }
        r.read(); if (!r.deep && !r.rough && D?.offRoad && (r.kd = (r.kd || 0) + Math.hypot(r.lv.x, r.lv.z) * h) > .12) { r.kd = 0; r.kerbs((a, b) => D.offRoad(a, b)); }
        const w = r.was; w.x = r.lv.x; w.y = r.lv.y; w.z = r.lv.z; w.ax = r.av.x; w.ay = r.av.y; w.az = r.av.z; }
      this.world.step();
      for (let i = 0; i < this.rigs.length; i++) { const r = this.rigs[i]; r.read(); r.age += h; if (r.touch > 0) r.touch -= h; const w = r.was, X = r.lv.x - w.x, Y = r.lv.y - w.y + G * h, Z = r.lv.z - w.z; if (r.m[4] < .8 || X*X + Y*Y + Z*Z > .01) this.blows(T, r, own === r, h); }
    }
    for (const r of this.rigs) if (r.knock < -.9 && T.now > (r.thud || 0)) this.bump(T, r, r === own);
    for (let i = this.rigs.length - 1; i >= 0; i--) { const r = this.rigs[i], v = r.v; r.tell(); r.ground(dt); if (v.mode !== 2) T.sync?.(v);
      const still = r.lv.x**2 + r.lv.y**2 + r.lv.z**2 < .04 && r.av.x**2 + r.av.y**2 + r.av.z**2 < .02; r.calm = still ? r.calm + dt : 0;
      if (v.mode !== 2 && r.calm > .6 && (r.load > .8 || r.touch > 0) && this.quiet(r)) { v.vx = v.vz = v.w = 0; this.leave(r); } }
  }
  // the front of it against the steps
  bump(T, r, mine) {
    const v = r.v, k = -r.knock, l = Math.hypot(r.lv.x, r.lv.z) || 1, x = v.x + r.lv.x / l * v.hl, z = v.z + r.lv.z / l * v.hl; r.thud = T.now + .2; this.ctx.audio?.play?.('crash', Math.min(.7, k * .2), v); this.ctx.fx?.sparks?.(x, r.p.y - r.s.com + .1, z, -r.lv.x * .4, -r.lv.z * .4, 5, 3);
    if (mine) T.driving.hurt(v, 2.5 + k * 1.6, x, z, 1/3); else damageVehicle(v, 2.5 + k * 1.6, x, z, 1/3);
  }
  // it only stops being a body together with whatever is leaning on it
  quiet(r) { for (const o of this.rigs) if (o !== r && o.calm < .6 && o.v.mode !== 2 && Math.hypot(o.p.x - r.p.x, o.p.z - r.p.z) < o.s.hl + r.s.hl) return false; return true; }
  // what it met in the last step: dents, noise, sparks, and the news for walls, lamps and glass
  blows(T, r, mine, h) {
    const v = r.v, w = r.was, ctx = this.ctx, s = r.s; let best = null, most = 0;
    for (const c of r.shells) this.world.contactPairsWith(c, o => {
      const other = this.owner.get(o.handle), what = this.solid.get(o.handle), ground = o.handle === this.ground.handle;
      this.world.contactPair(c, o, (m, flipped) => { const n = m.numSolverContacts(); if (!n) return; r.touch = .05; const N = m.normal(), k = flipped ? 1 : -1; const nx = N.x * k, ny = N.y * k, nz = N.z * k;
        for (let i = 0; i < n; i++) { const p = m.solverContactPoint(i); if (!p) continue; const rx = p.x - r.p.x, ry = p.y - r.p.y, rz = p.z - r.p.z; let X = w.x + w.ay*rz - w.az*ry, Y = w.y + w.az*rx - w.ax*rz, Z = w.z + w.ax*ry - w.ay*rx;
          if (other) { const q = other.was, a = p.x - other.p.x, b = p.y - other.p.y, d = p.z - other.p.z; X -= q.x + q.ay*d - q.az*b; Y -= q.y + q.az*a - q.ax*d; Z -= q.z + q.ax*b - q.ay*a; }
          const into = -(X*nx + Y*ny + Z*nz), slide = Math.hypot(X + into*nx, Y + into*ny, Z + into*nz); if (!ground && Math.abs(ny) < .7) { r.wall = 1; if (slide > (r.rub || 0)) { r.rub = slide; r.rx = p.x; r.rz = p.z; r.nx = nx; r.nz = nz; } }
          if (slide > 3 && (ground || slide > 6) && (r.spark -= h) < 0) { r.spark = .07; ctx.fx?.sparks?.(p.x, Math.max(.08, p.y), p.z, -X * .5, -Z * .5, 3, 2.5); }
          if (into > most) { most = into; best = { x: p.x, y: p.y, z: p.z, nx, ny, nz, other, what, ground, rx, ry, rz }; } } }); });
    if (!best || most < 1.2) return; const b = best;
    if (b.ground) { if (T.now < (r.thud || 0)) return; r.thud = T.now + .15; ctx.audio?.play?.('crash', Math.min(.8, most * .13), v);
      const high = (r.m[1]*b.rx + r.m[4]*b.ry + r.m[7]*b.rz) + s.com > s.H * .8;      // which part of the car came down: the roof?
      if (high) { damageRoof(v, most * s.m * .25, b.x, b.z); if (most > 4) { lose(v, LOST.ROOF, most); v.tip.roofed = true; } } else if (r.m[4] < .8) damageVehicle(v, most * .8, b.x, b.z); ctx.fx?.sparks?.(b.x, .1, b.z, v.vx, v.vz, 6, 3); if (mine) T.driving.shake = Math.max(T.driving.shake || 0, Math.min(.2, most * .02)); return; }
    if (Math.abs(b.ny) > .8) return;
    const l = Math.hypot(b.nx, b.nz) || 1, nx = b.nx / l, nz = b.nz / l, his = b.other ? b.other.s.m : 1e9, share = b.other ? his / (s.m + his) : 1, kind = b.other ? 'vehicle' : b.what?.a ? 'wall' : b.what ? 'post' : 'wall';
    v.vx = w.x; v.vz = w.z;      // the news carries the speed it came with
    if (mine) { T.driving.hurt(v, most * share, b.x, b.z, kind === 'post' ? 1/3 : 1); T.driving.crash(v, most, b.x, b.z, nx, nz, kind, kind === 'wall' ? b.what : null, kind === 'post' ? b.what : null, { x: w.x, z: w.z }); }
    else { damageVehicle(v, most * share, b.x, b.z, kind === 'post' ? 1/3 : 1); hit.report(T, v, most, b.x, b.z, nx, nz, kind, kind === 'wall' ? b.what : null, kind === 'post' ? b.what : null); }
    v.vx = r.svx; v.vz = r.svz;
  }
}

export async function startVehicles(ctx) {
  if (!R) { const lib = await import('../vendor/rapier.mjs'); await lib.init(); R = lib; }
  return ctx.vehicles ||= new Vehicles(ctx);
}
