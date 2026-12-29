// What lies on the ground stays solid and movable. Every knocked prop, snapped post and sizeable piece that has come to
// rest is listed here with its real footprint (one box per part), whatever the physics engine does with it afterwards.
// A vehicle or a walker that reaches one wakes it into a body again and pushes it out of its way, so that nothing visible
// is ever driven or walked through; what is heavy also costs the vehicle speed (and a dent), and stops a person.
// Coordinates are flat (y = height above the local ground). Nothing is allocated per frame.
import { damageVehicle, damageRoof, STREET } from './vehicle-damage.js';
import { collide, push, boxInertia } from './impact.js';

const CELL = 3, GC = 16, MIN = .08, LIGHT = 30, RAD = .26, AWAKE = [32, 56, 90], STEP_H = .25, BODY = 1.75;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const roofOf = m => m.kind === 'car' ? (m.veh || m.ref)?.t?.h || 1.45 : HIGH[m.kind] || 1.45;
const HIGH = { bus: 3, tram: 3, car: 1.45, moto: 1.1, bike: 1.1 }, MASS = { bus: 12000, tram: 30000, car: 1200, moto: 220, bike: 90 };

// the boxes a body is made of, about its centre: [x, y, z, half width, half height, half depth, turn about y]
const shapes = new WeakMap();
function local(b, opt, out) {
  const src = opt?.parts || opt?.shapes;
  if (!src) { const a = out?.length === 7 ? out : new Float64Array(7); a[0] = a[1] = a[2] = a[6] = 0; a[3] = b.hx; a[4] = b.hy; a[5] = b.hz; return a; }
  let a = shapes.get(src);
  if (!a) {
    a = new Float64Array(src.length*7);
    src.forEach((p, i) => a.set(opt.parts ? [p[0]-b.ox, p[1]-b.oy, p[2]-b.oz, p[3], p[4], p[5], p[6] || 0]
      : p[0] === 0 ? [p[1]-b.ox, p[2]-b.oy, p[3]-b.oz, p[4], p[5], p[6], 0] : [p[1]-b.ox, p[2]-b.oy, p[3]-b.oz, p[4], p[5], p[4], 0], i*7));
    shapes.set(src, a);
  }
  return a;
}

// where the parts of body s are now, seen from above: [x, z, yaw, half width, half length, bottom, top], and the bounds of it all
const AX = new Float64Array(9);
function feet(s) {
  const L = s.loc, r = s.r, n = L.length/7; if (!s.foot || s.foot.length < n*7) s.foot = new Float64Array(n*7); const F = s.foot; s.n = n;
  s.x0 = s.z0 = 1e9; s.x1 = s.z1 = -1e9; s.y0 = 1e9; s.y1 = -1e9;
  for (let k = 0; k < n; k++) {
    const i = k*7, x = L[i], y = L[i+1], z = L[i+2], c = Math.cos(L[i+6]), t = Math.sin(L[i+6]);
    const cx = s.px + r[0]*x + r[1]*y + r[2]*z, cy = s.py + r[3]*x + r[4]*y + r[5]*z, cz = s.pz + r[6]*x + r[7]*y + r[8]*z;
    for (let j = 0; j < 3; j++) { AX[j*3] = r[j*3]*c - r[j*3+2]*t; AX[j*3+1] = r[j*3+1]; AX[j*3+2] = r[j*3]*t + r[j*3+2]*c; }      // rows: world x, y, z; columns: the part's axes
    // the footprint is laid along whichever axis of the part is longest on the ground
    let ux = 1, uz = 0, best = -1;
    for (let j = 0; j < 3; j++) { const h = Math.hypot(AX[j], AX[6+j]), e = L[i+3+j]*h; if (e > best && h > .2) { best = e; ux = AX[j]/h; uz = AX[6+j]/h; } }
    let hu = 0, hv = 0, hy = 0;
    for (let j = 0; j < 3; j++) { const h = L[i+3+j]; hu += h*Math.abs(AX[j]*ux + AX[6+j]*uz); hv += h*Math.abs(AX[6+j]*ux - AX[j]*uz); hy += h*Math.abs(AX[3+j]); }
    F[i] = cx; F[i+1] = cz; F[i+2] = Math.atan2(-ux, -uz); F[i+3] = hv; F[i+4] = hu; F[i+5] = cy - hy; F[i+6] = cy + hy;
    const ex = Math.abs(ux)*hu + Math.abs(uz)*hv, ez = Math.abs(uz)*hu + Math.abs(ux)*hv;
    s.x0 = Math.min(s.x0, cx-ex); s.x1 = Math.max(s.x1, cx+ex); s.z0 = Math.min(s.z0, cz-ez); s.z1 = Math.max(s.z1, cz+ez); s.y0 = Math.min(s.y0, cy-hy); s.y1 = Math.max(s.y1, cy+hy);
  }
}

// vehicle box v against part i of F: how far the part must go along (dx, dz) to come free; 0 when they do not touch
const A = new Float64Array(8);
function exit(v, F, i, dx, dz) {
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), S = Math.sin(F[i+2]), C = Math.cos(F[i+2]), X = F[i] - v.x, Z = F[i+1] - v.z;
  A[0] = -s; A[1] = -c; A[2] = c; A[3] = -s; A[4] = -S; A[5] = -C; A[6] = C; A[7] = -S;
  let t = 1e9;
  for (let k = 0; k < 8; k += 2) {
    const ax = A[k], az = A[k+1], sum = Math.abs(-s*ax - c*az)*v.hl + Math.abs(c*ax - s*az)*v.hw + Math.abs(-S*ax - C*az)*F[i+4] + Math.abs(C*ax - S*az)*F[i+3], d = X*ax + Z*az;
    if (sum - Math.abs(d) <= 0) return 0;
    const q = dx*ax + dz*az; if (Math.abs(q) > 1e-3) t = Math.min(t, (sum - (q > 0 ? d : -d)) / Math.abs(q));
  }
  return t;
}

// where body b really is inside the box of vehicle m (up to its roof): the highest such point of any part, sampled along its length.
// The footprint seen from above is not enough here: a post can stretch over a car three metres up without touching it.
const AT = { x: 0, y: 0, z: 0 };
function meets(b, m, s, c, roof) {
  const L = b.loc, r = b.r; let found = false; AT.y = -1;
  for (let i = 0; i < L.length; i += 7) {
    const hx = L[i+3], hy = L[i+4], hz = L[i+5], long = hx >= hy && hx >= hz ? 0 : hy >= hz ? 1 : 2, half = L[i+3+long], rad = Math.min(.25, Math.max(long === 0 ? Math.max(hy, hz) : long === 1 ? Math.max(hx, hz) : Math.max(hx, hy), .05)), a = Math.cos(L[i+6]), t = Math.sin(L[i+6]);
    for (let k = -8; k <= 8; k++) {
      const u = k/8*half, x = L[i] + (long === 0 ? u*a : long === 2 ? u*t : 0), y = L[i+1] + (long === 1 ? u : 0), z = L[i+2] + (long === 0 ? -u*t : long === 2 ? u*a : 0);
      const X = b.px + r[0]*x + r[1]*y + r[2]*z, Y = b.py + r[3]*x + r[4]*y + r[5]*z, Z = b.pz + r[6]*x + r[7]*y + r[8]*z, dx = X - m.x, dz = Z - m.z;
      if (Y > AT.y && Y < roof + rad + .12 && Y > .25 && Math.abs(dx*c - dz*s) < m.hw + rad && Math.abs(-dx*s - dz*c) < m.hl + rad) { AT.x = X; AT.y = Y; AT.z = Z; found = true; }
    }
  }
  return found ? AT : null;
}
// a circle against part i of F: depth, with the way out in (N.x, N.z)
const N = { x: 0, z: 0 };
function circle(F, i, x, z, r) {
  const s = Math.sin(F[i+2]), c = Math.cos(F[i+2]), X = x - F[i], Z = z - F[i+1], lx = X*c - Z*s, lz = -X*s - Z*c, hw = F[i+3], hl = F[i+4];
  let ex = lx - clamp(lx, -hw, hw), ez = lz - clamp(lz, -hl, hl), d = Math.hypot(ex, ez), depth = r - d;
  if (depth <= 0) return 0;
  if (d > 1e-5) { ex /= d; ez /= d; }
  else if (hw - Math.abs(lx) < hl - Math.abs(lz)) { ex = lx < 0 ? -1 : 1; ez = 0; depth = hw - Math.abs(lx) + r; }
  else { ex = 0; ez = lz < 0 ? -1 : 1; depth = hl - Math.abs(lz) + r; }
  N.x = ex*c - ez*s; N.z = -ex*s - ez*c; return depth;
}

export class Loose {
  constructor(ctx) {
    this.ctx = ctx; this.pools = []; this.entries = new Map(); this.grid = new Map(); this.now = 0; this.stamp = 0;
    this.awake = []; this.awakeX0 = this.awakeZ0 = Infinity; this.awakeX1 = this.awakeZ1 = -Infinity; this.found = []; this.ppx = null; this.ppz = 0; this.thud = 0; this.woken = 0; this.blockedHits = 0;
    this.orphans = [];      // supports that left: what lay on them is woken at the next update, never from inside add/sleep or a loop over near()
    this._mc = []; this._md = []; this._mnx = []; this._mnz = []; this._mt = []; this._pile = []; this.stepInfo = { feet: 0, floor: 0, lift: 0, grounded: true };
  }
  // ---- the list of what lies still
  rest(b, pool) {
    if (!b.o || !pool.onWake || Math.max(b.hx, b.hy, b.hz) < MIN) return;
    this.forget(b.o);
    const e = { o: b.o, pool, opt: b.opt, mass: b.mass, px: b.px, py: b.py, pz: b.pz, q: Float64Array.from(b.q), r: Float64Array.from(b.r), ox: b.ox, oy: b.oy, oz: b.oz, hx: b.hx, hy: b.hy, hz: b.hz,
      box: { min: { x: b.ox-b.hx, y: b.oy-b.hy, z: b.oz-b.hz }, max: { x: b.ox+b.hx, y: b.oy+b.hy, z: b.oz+b.hz } }, loc: null, foot: null, n: 0, x0: 0, x1: 0, z0: 0, z1: 0, y0: 0, y1: 0, seen: 0, hitM: null, hitT: 0, keys: [] };
    e.loc = local(e, e.opt); if (!(e.opt?.parts || e.opt?.shapes)) e.loc = Float64Array.from(e.loc);
    feet(e); this.entries.set(e.o, e);
    for (let i = Math.floor(e.x0/CELL); i <= Math.floor(e.x1/CELL); i++) for (let j = Math.floor(e.z0/CELL); j <= Math.floor(e.z1/CELL); j++) { const k = i*8192+j; let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(e); e.keys.push(k); }
  }
  forget(o) {
    const e = this.entries.get(o); if (!e) return; this.entries.delete(o);
    for (const k of e.keys) { const l = this.grid.get(k), i = l.indexOf(e); if (i >= 0) { l[i] = l[l.length-1]; l.length--; } if (!l.length) this.grid.delete(k); }
    this.orphans.push(e);
  }
  // a supporting piece disappeared: wake what lay on top of it so it falls to the next valid support
  wakeAbove(e) {
    if (!e || e.on !== undefined || !this.entries.size) return 0;
    const cx = (e.x0 + e.x1) * .5, cz = (e.z0 + e.z1) * .5, r = Math.max(e.x1 - e.x0, e.z1 - e.z0) * .5 + .35;
    const l = this.near(cx, cz, r), list = [];
    for (let i = 0; i < l.length; i++) { const f = l[i]; if (f === e || f.on !== undefined) continue; if (f.y0 < e.y1 - .06 || f.y0 > e.y1 + .3) continue; if (f.x0 >= e.x1 || f.x1 <= e.x0 || f.z0 >= e.z1 || f.z1 <= e.z0) continue; list.push(f); }
    let n = 0; for (let i = 0; i < list.length; i++) { const b = this.wake(list[i]); if (b) { b.calm = 0; n++; } }
    return n;
  }
  // lying things whose bounds meet the square of half side r about (x, z), into this.found
  near(x, z, r) {
    const out = this.found, stamp = ++this.stamp; out.length = 0;
    const x0 = x - r, x1 = x + r, z0 = z - r, z1 = z + r;
    if (this.entries.size) for (let i = Math.floor(x0/CELL); i <= Math.floor(x1/CELL); i++) for (let j = Math.floor(z0/CELL); j <= Math.floor(z1/CELL); j++) {
      const l = this.grid.get(i*8192+j); if (l) for (const e of l) if (e.seen !== stamp) { e.seen = stamp; if (e.x0 < x1 && e.x1 > x0 && e.z0 < z1 && e.z1 > z0) out.push(e); } }
    // Bodies are often concentrated around one impact. Only search their list when
    // its conservative bounds overlap the query; include every new or moved body below.
    if (this.awakeX0 < x1 && this.awakeX1 > x0 && this.awakeZ0 < z1 && this.awakeZ1 > z0)
      for (const b of this.awake) if (b.on && b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0) out.push(b);
    return out;
  }
  // a lying thing becomes a body again, where and how it lay
  wake(e) {
    if (e.on !== undefined || this.entries.get(e.o) !== e) return null;      // near() also returns flying bodies, and a list may hold what has already woken
    const P = e.pool, o = e.o;
    if (this.awake.length >= (AWAKE[this.ctx.quality] ?? AWAKE[2])) {      // too many things in the air: the one longest at it lies down
      let old = null; for (const b of this.awake) if (b.on && this.now - (b.hitT || 0) > .5 && (!old || b.age > old.age)) old = b; if (!old) return null; old.pool.sleep(old); }
    const m = e.o.m, q = e.o.q, M = new Float32Array(16); P.matrix(e, M); o.m = M; o.q = e.q;
    const b = P.add(o, e.box, e.mass, 0, 0, 0, 0, 0, 0, e.opt);      // also takes it off the list
    o.m = m; o.q = q; this.forget(o); this.woken++; P.onWake(b); this.prepare(b, P); this.awake.push(b); return b;
  }
  prepare(b, pool) {
    b.pool = pool; b.loc = local(b, b.opt, b.own); if (!(b.opt?.parts || b.opt?.shapes)) b.own = b.loc; feet(b);
    if (b.x0 <= b.x1 && b.z0 <= b.z1) {
      this.awakeX0 = Math.min(this.awakeX0, b.x0); this.awakeX1 = Math.max(this.awakeX1, b.x1);
      this.awakeZ0 = Math.min(this.awakeZ0, b.z0); this.awakeZ1 = Math.max(this.awakeZ1, b.z1);
    }
  }
  // would moving body s by (dx, dz) take a part of it through a facade?
  walled(s, dx, dz) {
    const W = this.ctx.geo.walls.m, F = s.foot;
    for (let k = 0; k < s.n; k++) { const i = k*7, fx = -Math.sin(F[i+2])*F[i+4]*.9, fz = -Math.cos(F[i+2])*F[i+4]*.9;
      for (let end = -1; end <= 1; end++) { const x = F[i] + fx*end, z = F[i+1] + fz*end, X = x + dx, Z = z + dz;
        for (let a = Math.floor(Math.min(x, X)/GC); a <= Math.floor(Math.max(x, X)/GC); a++) for (let c = Math.floor(Math.min(z, Z)/GC); c <= Math.floor(Math.max(z, Z)/GC); c++) {
          const l = W.get(a*4096+c); if (l) for (const w of l) { if (w.off || F[i+5] > Math.max(3, Math.min(14, w.building?.h || 4))) continue; const ex = w.b[0]-w.a[0], ez = w.b[1]-w.a[1], d = dx*ez - dz*ex; if (!d) continue;
            const t = ((w.a[0]-x)*ez - (w.a[1]-z)*ex)/d, u = ((w.a[0]-x)*dz - (w.a[1]-z)*dx)/d; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true; } } } }
    return false;
  }
  // ---- every frame, after everything has moved
  update(dt) {
    dt = Math.min(dt, .1); if (!(dt > 0)) return; this.now += dt;
    const list = this.awake; list.length = 0;
    this.awakeX0 = this.awakeZ0 = Infinity; this.awakeX1 = this.awakeZ1 = -Infinity;
    for (const P of this.pools) if (P.count) for (const b of P.bodies) if (b.on && b.carried !== b.o && !(b.o?.armed && b.o.was === 0)) { this.prepare(b, P); list.push(b); }      // armed from standing: not yet touched
    // one layer of a pile per frame: what these wake queues its own supports for the next one
    const gone = this.orphans, n = gone.length;
    if (n) { for (let i = 0; i < n; i++) this.wakeAbove(gone[i]); gone.splice(0, n); }
    this.others();
    if (!this.entries.size && !list.length) { this.ppx = null; return; }
    const f = this.ctx.focus;
    this.falls(list);      // first: the pushing below moves things out of the vehicles again
    for (const m of this.ctx.movers.all) {
      if (m.hidden || m.fade === 0 || Math.abs(m.x - f.x) > 300 || Math.abs(m.z - f.z) > 300) continue;
      if (m.kind === 'ped') this.walker(m, dt); else this.vehicle(m, dt);
    }
    this.player(dt);
  }
  // loose things in motion wake the lying ones they are about to hit
  others() {
    if (!this.entries.size) return;
    let budget = 4;
    for (let k = 0, n = this.awake.length; k < n && budget > 0; k++) {
      const a = this.awake[k]; if (!a.on) continue; const sp = Math.hypot(a.vx, a.vz); if (sp < 1.2) continue;
      const x = (a.x0 + a.x1)/2 + a.vx*.06, z = (a.z0 + a.z1)/2 + a.vz*.06, r = Math.max(a.x1 - a.x0, a.z1 - a.z0)/2, l = this.near(x, z, r);
      for (let i = 0; i < l.length && budget > 0; i++) { const e = l[i]; if (e.on !== undefined || e.y0 > a.y1 + .05 || e.y1 < a.y0 - .05 || a.mass*sp < e.mass*.8) continue;
        const b = this.wake(e); if (!b) continue; budget--;
        if (!b.rb) { const s = a.mass/(a.mass + b.mass); a.vx *= s; a.vz *= s; b.pool.shove(b, 0, 0, a.vx, a.vz, 0); } }      // the simple solver has no contacts between bodies
    }
  }
  vehicle(m, dt) {
    const sp = Math.hypot(m.vx || 0, m.vz || 0); if (sp < .15) return;
    const l = this.near(m.x, m.z, m.hl + m.hw + .2); if (!l.length) return;
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw), dir = -(m.vx*s + m.vz*c) < 0 ? -1 : 1, top = roofOf(m), tall = (HIGH[m.kind] || 1.45)*.75;
    for (let n = l.length-1; n >= 0; n--) {
      let e = l[n]; if (e.y0 > (e.on === undefined ? tall : top) || e.on === false || m.air > 0 && e.y1 < m.air + .12) continue;
      const F = e.foot, lx = (e.x0 + e.x1)/2 - m.x, lz = (e.z0 + e.z1)/2 - m.z, along = -lx*s - lz*c, across = lx*c - lz*s;
      const way = along*dir < -m.hl*.5 ? -dir : dir, side = across < 0 ? -1 : 1, high = e.on === undefined ? tall : top;
      let tf = 0, ts = 0, low = 1e9, hi = -1e9, cx = 0, cz = 0;
      for (let k = 0; k < e.n; k++) { if (F[k*7+5] > high) continue; const f = exit(m, F, k*7, -s*way, -c*way), g = exit(m, F, k*7, c*side, -s*side); if (!f && !g) continue;
        tf = Math.max(tf, f); ts = Math.max(ts, g); if (F[k*7+5] < low) { low = F[k*7+5]; hi = F[k*7+6]; cx = F[k*7]; cz = F[k*7+1]; } }
      if (!tf && !ts) continue;
      let dx = -s*way, dz = -c*way, t = tf, ox = c*side, oz = -s*side, u = ts; if (ts < tf*.55) { dx = ox; dz = oz; t = ts; ox = -s*way; oz = -c*way; u = tf; }
      const b = e.on === undefined ? this.wake(e) : e; const v = m.ref === 'player' ? m.veh : m.ref?.t ? m.ref : null;
      let step = Math.min(t + .02, sp*dt*1.7 + .05), free = !!b;
      if (free && this.walled(b, dx*step, dz*step)) { const q = Math.min(u + .02, sp*dt*1.7 + .05); if (this.walled(b, ox*q, oz*q)) free = false; else { dx = ox; dz = oz; step = q; } }
      if (!free) { this.blockedHits++; if (v) this.stop(m, v, dx, dz, step, sp); continue; }      // pinned against a house: it is a solid like any other
      const first = b.hitM !== m || this.now - b.hitT > .5, closing = Math.max(0, (m.vx - b.vx)*dx + (m.vz - b.vz)*dz);
      b.pool.shove(b, dx*step, dz*step, b.vx, b.vz, 0);
      // the contact: the point of the vehicle's outline nearest to the part that was met, at bumper height
      const X = cx + dx*step - m.x, Z = cz + dz*step - m.z, a = clamp(-X*s - Z*c, -m.hl, m.hl), q = clamp(X*c - Z*s, -m.hw, m.hw), px = m.x + c*q - s*a, pz = m.z - s*q - c*a, py = hi < .55 ? b.py : clamp(.5, low, hi);      // what lies flat is shoved through its middle, not rolled over its axis
      if (v) { const since = this.now - b.hitT, w = b.pool.spin(b), k = w ? Math.min(1, 6/(Math.hypot(w.x, w.y, w.z) || 1)) : 0, j = w && collide(v, m, { mass: b.mass, I: boxInertia(b.mass, b.hx, b.hy, b.hz), x: b.px, y: b.py, z: b.pz, vx: b.vx, vy: b.vy, vz: b.vz, wx: w.x*k, wy: w.y*k, wz: w.z*k }, dx, dz, px, py, pz); if (j) b.pool.kick(b, j, px, py, pz);
        // still against the bumper and nothing to exchange: the car is dragging it, and pays for its friction on the road
        else if (!first && low < .25) { const f = .8*b.mass*9.81*Math.min(.1, since); push(v, -dx*f, -dz*f, px, pz, m); }
        this.cost(m, v, b, sp, first, closing); }
      else if (closing > 0) b.pool.shove(b, 0, 0, b.vx + dx*closing*1.25, b.vz + dz*closing*1.25, 0);      // a bus or a tram does not notice
      this.prepare(b, b.pool);
      b.hitM = m; b.hitT = this.now;
    }
  }
  // a dent, a thud and a shake from heavy things, at the first blow (the speed it costs is settled by the impulse)
  cost(m, v, b, sp, first, closing) {
    if (!first || !closing) return;
    const k = b.mass/(b.mass + v.t.mass);
    if (b.mass >= 60 && sp > 4) damageVehicle(v, 2.2 + Math.min(4, sp*k*.8), b.px, b.pz, STREET);
    if (b.mass > 15 && sp > 2 && this.now - this.thud > .25) { this.thud = this.now; this.ctx.audio?.play?.('thud', clamp(sp*k*.8, .2, .8), m); }
    if (m.ref === 'player' && b.mass > LIGHT && sp > 3) { const D = this.ctx.traffic?.driving; if (D) D.shake = Math.max(D.shake || 0, Math.min(.2, sp*k*.12)); }
  }
  // Something heavy that falls or is thrown onto a vehicle, moving or parked: damage and a jolt in proportion to the momentum
  // it brings. Once per blow: while it stays in touch it is only resting there, and costs nothing more.
  falls(list) {
    for (const b of list) {
      if (!b.on || !b.rb || !b.pv || b.mass < 12 || b.age < .12) continue;
      const v0 = b.pv, size = Math.max(b.hx, b.hy, b.hz), I = b.mass*size*size/3;      // a rod's inertia about its middle
      if (Math.hypot(v0.x, v0.y, v0.z) + Math.hypot(v0.wx, v0.wz)*size < 2 && !b.dented) continue;
      for (const m of this.ctx.movers.near((b.x0 + b.x1)/2, (b.z0 + b.z1)/2, size + 8, this.hitList ||= [])) {
        if (m.hidden || m.kind === 'ped' || m.kind === 'bus' || m.kind === 'tram' || !m.ref) continue;
        const roof = roofOf(m), s = Math.sin(m.yaw), c = Math.cos(m.yaw), at_ = meets(b, m, s, c, roof); if (!at_) continue;
        if (b.dented === m && this.now - b.dentT < .6) { b.dentT = this.now; continue; }
        const px = at_.x, py = at_.y, pz = at_.z;
        const rx = px - b.px, ry = py - b.py, rz = pz - b.pz, q = Math.min(1, 6/(Math.hypot(v0.wx, v0.wy, v0.wz) || 1)), ux = v0.x + q*(v0.wy*rz - v0.wz*ry), uy = v0.y + q*(v0.wz*rx - v0.wx*rz), uz = v0.z + q*(v0.wx*ry - v0.wy*rx);
        // only what the thing itself brings: coming down, or flying at the vehicle
        const L = Math.hypot(m.x - px, m.z - pz) || 1, nx = (m.x - px)/L, nz = (m.z - pz)/L, down = py > .6 ? Math.max(0, -uy) : 0, at = Math.max(0, ux*nx + uz*nz), rel = at > 1.5 ? Math.max(0, (ux - m.vx)*nx + (uz - m.vz)*nz) : 0;
        const speed = Math.hypot(down, rel), eff = b.mass/(1 + b.mass*(rx*rx + ry*ry + rz*rz)/I), p = eff*speed; if (speed < 2 || p < 80) continue;
        let v = m.ref === 'player' ? m.veh : m.ref; if (v?.slot) v = this.ctx.traffic?.wake(v); if (!v?.t) continue;
        b.dented = v.m; b.dentT = this.now;
        // a vehicle that is standing still is thrown back by what the thing lost against it (a moving one has had its impulse)
        if (Math.hypot(m.vx, m.vz) < .15) { let jx = b.mass*(v0.x - b.vx), jz = b.mass*(v0.z - b.vz); const max = p*1.3, l = Math.hypot(jx, jz); if (l > max) { jx *= max/l; jz *= max/l; }
          if (l/v.t.mass > .15) { if (m.ref !== 'player' && v.mode !== 1) this.ctx.traffic?.knock(v, 0, 0, 0); push(v, jx, jz, px, pz); } else if (m.ref === 'player') push(v, jx, jz, px, pz); }
        const before = v.dmg || 0; damageVehicle(v, 3 + p/70, px, pz, STREET); if (down > 1.5) damageRoof(v, p * down / speed, px, pz); this.fell = { mass: b.mass, p, speed, damage: (v.dmg || 0) - before, type: v.t.n }; this.falls_ = (this.falls_ || 0) + 1;
        const side = (px - m.x)*c - (pz - m.z)*s < 0 ? -1 : 1, D = this.ctx.traffic?.driving;
        if (m.ref === 'player' && D) { D.shake = Math.max(D.shake || 0, Math.min(.3, p/3000)); D.heaveV = (D.heaveV || 0) - Math.min(.8, p/1500); D.rollV = (D.rollV || 0) + side*Math.min(.9, p/1500); }
        else { v.nod = (v.nod || 0) + Math.min(.05, p/20000); v.roll = (v.roll || 0) + side*Math.min(.07, p/15000); }
        this.ctx.audio?.play?.('crash', clamp(p/1500, .2, .8), m);
      }
    }
  }
  // it will not give way: the vehicle is put back and loses its speed into it
  stop(m, v, dx, dz, step, sp) {
    if (v.mode === 0) { v.v = 0; v.s = Math.max(0, v.s - sp*.02); return; }
    const vn = v.vx*dx + v.vz*dz; v.x -= dx*step; v.z -= dz*step; if (vn > 0) { v.vx -= 1.15*vn*dx; v.vz -= 1.15*vn*dz; if (vn > 4) damageVehicle(v, vn*.5, v.x + dx*v.hl, v.z + dz*v.hl, STREET); }
    m.x = v.x; m.z = v.z; this.ctx.movers.update(m);
  }
  // a walker at (p.x, p.z) with velocity (vx, vz): light things are pushed along, heavy ones push back. Moves p.
  // height is the feet height above the local ground (street floor + lift); parts below those feet are already cleared.
  // With stepInfo (the player), low pure-debris piles whose effective rotated top is within STEP_H of the feet are stepped
  // over automatically if there is headroom and a valid landing support; walls, tall furniture, parapets and structural
  // pieces are never in the steppable flag (opt.debris and non-structural kind).
  meet(p, vx, vz, dt, height, stepInfo = null) {
    const l = this.near(p.x, p.z, RAD); if (!l.length) return false;
    const sp = Math.hypot(vx, vz), feet = height || 0, ctx = this.ctx;
    const mc = this._mc, md = this._md, mnx = this._mnx, mnz = this._mnz, mt = this._mt; mc.length = md.length = mnx.length = mnz.length = mt.length = 0;
    for (let n = 0; n < l.length; n++) {
      const e = l[n]; if (e.on === false || e.y0 - feet > 1.3 || feet >= e.y1 - .01) continue;
      const F = e.foot; let depth = 0, nx = 0, nz = 0, top = -Infinity;
      for (let k = 0; k < e.n; k++) {
        const lo = F[k*7+5], hi = F[k*7+6];
        if (lo - feet > 1.3 || feet >= hi - .01) continue;
        const d = circle(F, k*7, p.x, p.z, RAD);
        if (d > 0) { if (d > depth) { depth = d; nx = N.x; nz = N.z; } if (hi > top) top = hi; }
      }
      if (!depth) continue;
      mc.push(e); md.push(depth); mnx.push(nx); mnz.push(nz); mt.push(top);
    }
    if (!mc.length) return false;
    if (stepInfo && stepInfo.grounded && mc.length) {
      let can = true, pileTop = -Infinity, pileSum = 0;
      const pile = this._pile; pile.length = 0;
      for (let i = 0; i < mc.length && can; i++) {
        const e = mc[i], o = e.o || {};
        if (!e.opt?.debris || o.noStep) { can = false; break; }
        const kind = o.kind ? String(o.kind) : '';
        if (kind && /balcon|railing|parapet|gate|floor|large|stairs|wall|column|pillar|beam|door|window|frame|shutter|sill|awning|lantern|sign/i.test(kind)) { can = false; break; }
        if (e.y1 > pileTop) pileTop = e.y1;
        if (pile.indexOf(e) < 0) pile.push(e);
        // the whole pile overlapping this piece counts, including an upper piece resting on it
        const cx = (e.x0 + e.x1) * .5, cz = (e.z0 + e.z1) * .5, r = Math.max(e.x1 - e.x0, e.z1 - e.z0) * .5 + .35;
        const near = this.near(cx, cz, r);
        for (let q = 0; q < near.length; q++) {
          const f = near[q]; if (f === e || f.on === false) continue;
          const ox = Math.min(f.x1, e.x1) - Math.max(f.x0, e.x0), oz = Math.min(f.z1, e.z1) - Math.max(f.z0, e.z0);
          if (ox <= .015 || oz <= .015) continue;
          if (f.y1 > pileTop) pileTop = f.y1;
          if (f.y1 > feet + STEP_H + 1e-4) { can = false; break; }
          if (pile.indexOf(f) < 0) pile.push(f);
        }
      }
      if (can) for (let i = 0; i < pile.length; i++) pileSum += Math.max(.01, pile[i].y1 - pile[i].y0);
      if (can && pileTop - feet <= STEP_H + 1e-4 && pileSum <= STEP_H + 1e-4 && pileTop >= feet - .02) {
        const ceil = (() => { let c = Infinity; try { const v = ctx.geo?.ceiling?.(p.x, p.z); if (Number.isFinite(v) && v > feet + .05 && v < c) c = v; } catch {} return c; })();
        const room = ceil - pileTop >= BODY;
        const sup = (x, z) => {
          let best = -Infinity;
          try { if (ctx.spaces?.floor) { const f = ctx.spaces.floor(x, z, feet + .1); if (Number.isFinite(f)) best = Math.max(best, f); } } catch {}
          try { if (ctx.geo?.floor) { const f = ctx.geo.floor(x, z, feet + .1); if (Number.isFinite(f)) best = Math.max(best, f); } } catch {}
          return Number.isFinite(best) ? best : 0;
        };
        const land = sup(p.x, p.z);
        let ok = room && Math.abs(land - feet) <= .35;
        if (ok) {
          const g = ctx.geo, yLow = feet + .05, yMid = feet + .4;
          try {
            if (typeof g?.penetrates === 'function' && (g.penetrates(p.x, p.z, .22, yLow) || g.penetrates(p.x, p.z, .22, yMid))) ok = false;
            if (ok && typeof g?.free === 'function' && !g.free(p.x, p.z, .22, true, yLow)) ok = false;
            if (ok && typeof ctx.geo?.ceiling === 'function') { const c2 = ctx.geo.ceiling(p.x, p.z); if (Number.isFinite(c2) && c2 > feet + .05 && c2 - pileTop < BODY) ok = false; }
          } catch { ok = false; }
        }
        if (ok) return false;      // step over without jump, pushing or waking the low debris
      }
    }
    let hit = false;
    for (let idx = mc.length - 1; idx >= 0; idx--) {
      const e = mc[idx], depth = md[idx], nx = mnx[idx], nz = mnz[idx];
      if (e.mass <= LIGHT) {
        if (sp < .2) continue;
        const b = e.on === undefined ? this.wake(e) : e; if (b) { const q = Math.min(depth + .01, sp*dt*1.5 + .03);
          if (!this.walled(b, -nx*q, -nz*q)) { const now = -(b.vx*nx + b.vz*nz), add = Math.max(0, Math.min(3.5, sp*.8 + .3) - now); b.pool.shove(b, -nx*q, -nz*q, b.vx - nx*add, b.vz - nz*add, 0); this.prepare(b, b.pool); b.hitT = this.now; continue; } }
      }
      const q = Math.min(depth, sp*dt*1.5 + .06); p.x += nx*q; p.z += nz*q; hit = true;
    }
    return hit;
  }
  // people on foot who are not the player: they stop at what is heavy and edge round its end
  walker(p, dt) {
    if (p.state === 'fall' || p.state === 'sit' || p.state === 'chat' || p.y > .5) return;
    const vx = p.vx || 0, vz = p.vz || 0; if (vx*vx + vz*vz < .02) return;
    const x = p.x, z = p.z; if (!this.meet(p, vx, vz, dt, 0)) return;
    const X = p.x - x, Z = p.z - z, L = Math.hypot(X, Z); if (L > 1e-5) { const k = (vz*X - vx*Z) < 0 ? -.5 : .5; p.x += -Z*k; p.z += X*k; }
    if (this.ctx.geo.inBuilding(p.x, p.z) && !this.ctx.geo.inBuilding(x, z)) { p.x = x; p.z = z; }
    this.ctx.movers.update(p);
  }
  player(dt) {
    const c = this.ctx, P = c.player;
    if (c.mode !== 'walk' || c.driver || !c.walker) { this.ppx = null; return; }
    let px = this.ppx ?? P.x, pz = this.ppx === null ? P.z : this.ppz; if (Math.hypot(P.x - px, P.z - pz) > 3) { px = P.x; pz = P.z; }
    const mx = P.x - px, mz = P.z - pz, n = Math.max(1, Math.ceil(Math.hypot(mx, mz)/.12)), p = this.self ||= { x: 0, z: 0 }; p.x = px; p.z = pz;
    const floor0 = P.floor || 0, lift = P.lift || 0, feet = floor0 + lift;
    const st = this.stepInfo; st.feet = feet; st.floor = floor0; st.lift = lift; st.grounded = lift <= .05 || !!P.perched;
    if (!st.grounded) {
      let sup = -Infinity;
      try { if (c.spaces?.floor) { const f = c.spaces.floor(px, pz, feet + .1); if (Number.isFinite(f)) sup = Math.max(sup, f); } } catch {}
      try { if (c.geo?.floor) { const f = c.geo.floor(px, pz, feet + .1); if (Number.isFinite(f)) sup = Math.max(sup, f); } } catch {}
      if (Number.isFinite(sup) && Math.abs(sup - feet) <= .35) st.grounded = true;
    }
    for (let i = 0; i < n; i++) { const x = p.x, z = p.z; p.x += mx/n; p.z += mz/n; if (this.meet(p, mx/dt, mz/dt, dt/n, feet, st) && !c.geo.free(p.x, p.z, .25, true)) { p.x = x; p.z = z; } }
    if (Math.hypot(p.x - P.x, p.z - P.z) > 1e-4) { const w = c.walker.get(); c.walker.set(p.x, p.z, w.yaw, w.pitch); P.x = p.x; P.z = p.z; }
    this.ppx = P.x; this.ppz = P.z;
  }
  get count() { return this.entries.size; }
}
