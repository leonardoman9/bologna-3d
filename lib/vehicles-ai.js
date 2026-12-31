import { hourLevel } from './daily-rhythm.js';
import { CAR, BIKE, ROUND, HIDDEN, OLD, PERMIT } from './roadgraph.js';
import { TYPES, T, ON, paintFor, TAXI_WHITE } from './vehicles.js';
import { damageVehicle, engineHealth } from './vehicle-damage.js';
import { advance, boxes } from './vehicle-hit.js';
import { tumble, prime, upright } from './rollover.js';
import { MODELS, pick, paintOf } from './model-cars.js';
import { trafficMult, carsMin, localCars } from './density.js';
import { react } from './traffic-react.js';
import { pilot } from './pilot.js';
import { flee } from './flee.js';
// Everybody else on the road. Each vehicle follows a queue of paths (lane, curve, lane, ...). Its front axle runs on the
// path and the rear axle is pulled along behind, so long vehicles cut corners the way real ones do.
// "Thinking" (who is ahead, lights, priority) happens about 12 times a second per vehicle and is spread over frames.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const WCAR = [0, 0, 0, .04, .12, .45, .8, 1.6, 2.6, 4, 5, 5], WBIKE = [.5, 2, 1.6, .2, 1, 1, 1, 1.2, .6, .35, 0, 0];
// vehicles per metre of lane at rush hour, by street class
const DENS = [.0003, .002, .0016, .0004, .001, .003, .006, .012, .02, .03, .02, .022];
// With the lighter scale, traffic gathers on main roads/avenues (class >= tertiary) and keeps out of the narrow alleys:
// this steepens the class choice already contained in DENS (which still decides the total wanted).
const roadBias = k => k >= 7 ? 1.35 : k === 6 ? .85 : .55;
const RING_MAX = [14, 34, 64], TAXI_NAME = ['city-taxi'], NO_NAMES = [];
export { hourLevel } from './daily-rhythm.js';
const N = 48, PX = new Float32Array(N), PZ = new Float32Array(N), TX = new Float32Array(N), TZ = new Float32Array(N), LA = new Float32Array(N), bump = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, o1 = {}, o2 = {}, near = [], opts = [], wts = [], claimPool = [];
// Intelligent driver model. A plain function on purpose: a closure over speeds that change would allocate on every write.
function idm(g, w, s0, spd, v0, am, bm, lag) { g = Math.max(g, .05); const ss = s0 + Math.max(0, spd * lag + spd * (spd - w) / (2 * Math.sqrt(am * bm))); return am * (1 - (spd / Math.max(v0, .3)) ** 4 - (ss / g) ** 2); }
const G9 = 9.81, RIDEBOLO = paintFor(T.ebike, 0).clone().set('#b9bec2');   // silver-grey frame like the city's RideMovi e-bikes

const ahead = { x: 0, z: 0, r: 1, vx: 0, vz: 0, mass: 1, by: 'traffic', veh: null };
export class Traffic {
  constructor(ctx, graph, signals) { this.jam = 0;
    this.ctx = ctx; this.graph = graph; this.signals = signals; this.cars = []; this.extra = []; this.now = 0; this.frame = 0; this.cand = []; this.candW = 0; this.spawnT = 0; this.dtAvg = .016; this.deadline = Infinity; this.todo = null; this.px = 1e9; this.pz = 0; this.target = 0; this.id = 0; this.level = 1; this.max = [40, 90, 180];
    this.mx = 1e9; this.mz = 0; this.mvx = 0; this.mvz = 0; this.speed = 0; this.moving = 0; this.fx = 0; this.fz = 0; this.sfx = 0; this.sfz = 0;
    this.reach = 290; this.keepAhead = 460; this.nearW = 0; this.localCand = []; this.localSum = 0; this.corridorCand = []; this.corridorSum = 0; this.corridorGoal = 0; this.corridorSet = new Set(); this.routeTmp = [];
    // Numbers for the telemetry/debug panel: updated in place, never allocated per frame.
    this.metrics = { cars: 0, riders: 0, bikes: 0, ahead: 0, corridor: 0, corridorGoal: 0, close: 0, target: 0, spawned: 0, removed: 0, spawnedNow: 0, speed: 0, moving: 0 };
    this.foot = { x: 0, z: 0, yaw: 0, hw: .35, hl: .35, vx: 0, vz: 0, kind: 'ped', ref: 'player' };      // the player on foot counts as a pedestrian
    this.solid = []; this.bolting = 0; this.stats = { spawned: 0, removed: 0, stuck: 0, turned: 0, left: 0, rerouted: 0, spawnedInView: 0, despawnedInView: 0, adopted: 0, handed: 0 };
    ctx.bus?.on('bang', e => this.scare(e.x, e.z, e.r || 40));
  }
  get radius() { return this.ctx.mode === 'fly' ? 430 : this.ctx.quality < 1 ? 190 : 290; }
  slope(x, z, yaw, v) {
    const g = this.ctx.geo, h = g.height, dx = -Math.sin(yaw) * 2, dz = -Math.cos(yaw) * 2;
    if (v?.deep) return (h(x + dx, z + dz) + g.vfloor(v, x + dx, z + dz) - h(x - dx, z - dz) - g.vfloor(v, x - dx, z - dz)) / 4;
    if (!h) return 0;
    const la = v ? g.vfloor(v, x+dx, z+dz) : g.roadFloor?.(x+dx, z+dz) || 0, lb = v ? g.vfloor(v, x-dx, z-dz) : g.roadFloor?.(x-dx, z-dz) || 0, lc = v ? g.vfloor(v, x, z) : g.roadFloor?.(x, z) || 0;
    let a = h(x + dx, z + dz) + la, b = h(x - dx, z - dz) + lb;
    // on or beside a bridge deck, a probe that falls over its edge (or lands on it from below) says nothing about the road: carry
    // the slope of the other half on, or call it level (without this a car near a parapet leans by sixty degrees)
    if (la || lb || lc) { const c = h(x, z) + lc, A = Math.abs(a - c) > .2, B = Math.abs(b - c) > .2; if (A && B) a = b = c; else if (A) a = 2*c - b; else if (B) b = 2*c - a; }
    return (a - b) / 4; }   // rise per metre, ahead positive

  // some of the cars that come along (never in sight: they are new) are the detailed models, a limited number at a time
  dressable(v) { const M = this.ctx.carModels; return M?.ready.size > 0 && !v.model && (v.t.two ? v.t.n !== 'ebike' : v.t.kind === 'car' && !v.box) && (this.ctx.quality ?? 2) >= 1; }      // phones keep the light city bodies
  dress(v) {
    if (!this.dressable(v)) return; const M = this.ctx.carModels;
    const type = v.t.n, cache = this.dressCache ||= {};
    let c = cache[type]; if (!c || c.size !== M.ready.size) { const names = []; for (const k of M.ready) { const m = MODELS[k]; if ((m.type === type || type === 'estate' && m.type === 'saloon') && !m.fixed) names.push(k); } c = cache[type] = { size: M.ready.size, names }; }
    const names = v.taxi ? M.ready.has('city-taxi') ? TAXI_NAME : NO_NAMES : c.names; if (!names.length) return;
    const k = v.model = v.box && type === 'scooter' && M.ready.has('food-delivery-scooter') ? 'food-delivery-scooter' : pick(names, Math.random());
    if (!v.paint && !MODELS[k].fixed) v.paint = paintOf(v.seed ?? Math.random(), k);      // colour from the vehicle's own seed: never re-rolled out of sight
    v.hw = v.m.hw = MODELS[k].width / 2; v.hl = v.m.hl = MODELS[k].length / 2;
  }
  make(type, x, z, yaw, r = Math.random()) {
    const t = TYPES[type], v = { id: ++this.id, type, t, hw: t.hw, hl: t.hl, x, z, yaw, y: 0, seed: r, nearLod: false, v: 0, a: 0, pitch: 0, roll: 0, spin: 0, steer: 0, flags: ON.DRIVER, col: paintFor(type, r), look: Math.floor(r * 97 % 1 * 90), dmg: 0, mode: 0, q: [], s: 0, lat: 0, latT: 0, rx: 0, rz: 0, fo: t.hl - t.wb / 2, bo: t.hl + t.wb / 2, mood: .88 + r * .2, claims: [], tail: [], wait: 0, stuck: 0, by: null, why: 0, thin: 0, ghost: 0, tick: this.id % 5, dtT: 0, hid: false, vx: 0, vz: 0, w: 0, horn: 0, age: 0, dead: false, odo: .01, halt: 0, idle: 0, gap: 1e9, gapV: 0, full: false, hold: false, slp: 0, blink: 0, lc: 0, taxi: false, blk: 0, patience: 7 + r * 8, actT: 0, man: null, scared: 0, fright: 0, sx: 0, sz: 0, bail: false, kept: null, left: false };
    v.m = { x, z, yaw, hw: t.hw, hl: t.hl, vx: 0, vz: 0, kind: t.kind, ref: v, veh: v }; return v;
  }
  reg(v, on) { if (on === !!v.reg_) return; v.reg_ = on; on ? this.ctx.movers.add(v.m) : this.ctx.movers.remove(v.m); }
  sync(v) { const m = v.m; m.x = v.x; m.z = v.z; m.yaw = v.yaw; m.vx = v.vx; m.vz = v.vz; if (v.reg_) this.ctx.movers.update(m); }

  // ---- Tangenziale delle Biciclette: the cycle ring along the viali has its own steady stream of riders
  async loadRing() {
    const l = await this.ctx.json('bikering').catch(() => null); if (!l) return; const R = this.ring = { cell: new Map(), ver: -1, cand: [], sum: 0 };
    for (const p of l) for (let i = 2; i < p.length; i += 2) { const s = [p[i-2]/10, p[i-1]/10, p[i]/10, p[i+1]/10], N = Math.ceil(Math.hypot(s[2]-s[0], s[3]-s[1]) / 15) || 1; for (let q = 0; q <= N; q++) { const k = Math.floor((s[0] + (s[2]-s[0])*q/N) / 20) * 8192 + Math.floor((s[1] + (s[3]-s[1])*q/N) / 20), c = R.cell.get(k); c ? c.includes(s) || c.push(s) : R.cell.set(k, [s]); } }
  }
  onRing(x, z) { for (let i = Math.floor((x-1)/20); i <= Math.floor((x+1)/20); i++) for (let j = Math.floor((z-1)/20); j <= Math.floor((z+1)/20); j++) for (const s of this.ring.cell.get(i*8192+j) || []) { const dx = s[2]-s[0], dz = s[3]-s[1], u = clamp(((x-s[0])*dx + (z-s[1])*dz) / (dx*dx + dz*dz || 1), 0, 1); if ((x-s[0]-u*dx)**2 + (z-s[1]-u*dz)**2 < .6) return true; } return false; }
  ringEdge(e) {                              // is this edge a piece of the ring? remembered on the edge
    if (e.ring !== undefined) return e.ring; if (!this.ring || !(e.flags & BIKE)) return e.ring = this.ring ? false : undefined; const p = e.p; for (let i = 0; i < p.length; i += 2) if (!this.onRing(p[i], p[i+1])) return e.ring = false; return e.ring = this.onRing((p[0]+p[2])/2, (p[1]+p[3])/2); }
  spawnRing(any) {
    const R = this.ring; if (!R.cand.length) return null; let r = Math.random() * R.sum, i = 0; while (i < R.cand.length - 2 && r > R.cand[i+1]) i += 2; const e = R.cand[i]; if (!e || e.L < 5) return null; const dir = e.lb && Math.random() < .5 ? -1 : 1, G = this.graph; if (!G.count(e, dir)) return null;
    const p = G.lane(e, dir, 0, true), s = .5 + Math.random() * Math.max(0, p.L - 1), f = this.ctx.focus; p.at(s, o1); const X = o1.x, Z = o1.z, D = Math.hypot(X - f.x, Z - f.z); if (D > this.radius || D < (any ? 6 : 18) || !this.ctx.geo.free(X, Z, .45)) return null; for (const m of this.ctx.movers.near(X, Z, 5, near)) if (Math.hypot(m.x - X, m.z - Z) < 3.4 && (m.kind !== 'bike' || Math.sin(m.yaw)*o1.dx + Math.cos(m.yaw)*o1.dz < 0)) return null;
    if (this.seen(X, Z)) return null;
    // city bikes, rented ones, now and then a scooter or a courier with a box; everyone at a pace of their own
    const y = Math.random(), type = y < .2 ? T.ebike : y < .3 ? T.kick : y < .36 ? T.cargo : T.bike, v = this.make(type, X, Z, 0); v.onRing = true; v.pace = type === T.kick ? 5 + Math.random() * .7 : type === T.cargo ? 3.4 + Math.random() * 1.4 : type === T.ebike ? 5.4 + Math.random() * 1.6 : 2.9 + Math.random() ** 1.4 * 4; if (type === T.bike) v.box = Math.random() < .16; if (type === T.ebike) { v.ebike = true; v.col = RIDEBOLO; v.battery = 22 + Math.random() * 58; }
    this.follow(v, p, s); v.v = v.pace * .8; v.crank = Math.random() * 6.28; this.dress(v); this.cars.push(v); this.reg(v, true); this.sync(v); this.think(v, .08); if (v.a < -2.5) v.v *= .3; if (this.seen(X, Z)) this.stats.spawnedInView++; this.stats.spawned++; return v;
  }

  // ---- routes
  choose(v, p) {                             // next lane after lane p; returns the connecting curve
    const n = p.to, ring = v.onRing && this.ring, bike = v.t.kind === 'bike' || !!ring, G = this.graph; opts.length = wts.length = 0; let sum = 0;
    const hq = G.heading(p.e, n), h0 = -hq[0], h1 = -hq[1];
    const lanes = bike ? 1 : G.count(p.e, p.dir);
    for (let ei = 0; ei < n.es.length; ei++) {
      const e = n.es[ei], twoWay = e.a === e.b, nd = twoWay ? 2 : 1;
      for (let di = 0; di < nd; di++) {
        const dir = twoWay ? (di ? -1 : 1) : (e.a === n ? 1 : -1);
        if (!(e.flags & (bike ? BIKE : CAR)) || !G.count(e, dir)) continue; const back = e === p.e && e.a !== e.b; if (back && n.es.length > 1) continue;
        const q = G.heading(e, n), dot = h0*q[0] + h1*q[1], crs = h0*q[1] - h1*q[0]; let w = (bike ? WBIKE : WCAR)[e.k];
        if (!bike) { if (e.flags & PERMIT && !(p.e.flags & PERMIT)) w *= v.taxi ? 1 : .5; if (e.flags & OLD && !(p.e.flags & OLD)) w *= v.taxi ? .9 : .3; if (v.type === T.lorry && e.k < 7) w *= .04; }
        if (ring && this.ringEdge(e)) w = dot < -.7 ? .001 : 5000; else if (dot > .7) w *= 3; else if (dot < -.7) w *= .02; else if (lanes > 1) { if (crs > 0 && p.lane < lanes - 1) w *= .01; if (crs < 0 && p.lane > 0) w *= .01; }
        if (e.flags & ROUND && p.e.flags & ROUND) w *= .8; if (this.now < v.scared && (n.x - v.sx) * q[0] + (n.z - v.sz) * q[1] < 0) w *= .001;      /* away from the shooting, never towards it if there is another way */ if (this.isShut(e, dir)) w *= .002; opts.push(e, dir, dot > .7 ? 0 : crs > 0 ? 1 : -1); wts.push(w); sum += w;
      }
    }
    if (!wts.length) { const d = -p.dir; return G.turn(n, p, G.lane(p.e, d, Math.max(0, G.count(p.e, d) - 1), bike)); }     // a real dead end: turn round
    let r = Math.random() * sum, i = 0; while (i < wts.length - 1 && (r -= wts[i]) > 0) i++;
    const e = opts[3*i], dir = opts[3*i+1], turn = opts[3*i+2], m = G.count(e, dir), lane = turn > 0 ? m - 1 : turn < 0 ? 0 : clamp(m - lanes + p.lane, 0, m - 1);
    return G.turn(n, p, G.lane(e, dir, lane, bike));
  }
  extend(v) { let d = v.q[0].L - v.s; for (let i = 1; i < v.q.length; i++) d += v.q[i].L; const need = 45 + v.v * 4; let g = 0; while ((d < need || v.q[v.q.length-1].L < Math.max(12, v.hl * 2 + 8)) && g++ < 12) { const c = this.choose(v, v.q[v.q.length-1]); if (!c) { v.end = true; return; } v.q.push(c, c.next); d += c.L + c.next.L; } v.end = false; }
  ahead(v, d, o) {                           // point on the route, d metres in front of the front axle
    let s = v.s + d; const q = v.q; for (let i = 0; i < q.length; i++) { if (s <= q[i].L || i === q.length - 1) return q[i].at(s, o); s -= q[i].L; } }

  // ---- right of way. Every junction keeps the list of those who want to cross it.
  before(a, ca, b, cb) {                     // must a let b go first?
    if (ca.yield !== cb.yield) return ca.yield > cb.yield; if (Math.abs(ca.rank - cb.rank) > .6) return ca.rank < cb.rank;
    const x = ca.dx0 ?? (this.dir0(ca), ca.dx0), z = ca.dz0, u = cb.dx0 ?? (this.dir0(cb), cb.dx0), w = cb.dz0, dot = x*u + z*w;
    if (dot < -.6) return ca.turn < 0 && cb.turn >= 0;                                 // oncoming: left turns wait
    return x*w - z*u < 0;                                                              // otherwise priority to the right
  }
  dir0(c) { c.at(0, o2); c.dx0 = o2.dx; c.dz0 = o2.dz; }
  // Ask to cross the junction behind lane i of the route. The whole way through (curve, short street, curve, ...) is granted
  // at once or not at all, so nobody ever stops in the middle and blocks the others.
  request(v, i, dist, red) {
    const q = v.q, c = q[i+1]; let k = null; for (let ci = 0; ci < v.claims.length; ci++) { const o = v.claims[ci]; if (o.segs.includes(c)) k = o; } if (k && k.c !== c) return k.ok;      // part of a passage already asked for
   
    if (red || dist > v.gap + (v.gapV > 2 ? 14 : .5)) { this.giveBack(v); red = true; }      // only the first in the queue may ask
    if (k?.ok) return true; const thr = Math.max(12, v.hl * 2 + 8); let last = i + 1; while (last + 2 < q.length && q[last+1].L < thr) last += 2;
    if (!k) {
      if (claimPool.length) { k = claimPool.pop(); k.v = v; k.c = c; k.hub = this.graph.hub(c.node); k.origin = q[i]; k.segs.length = 0; k.ok = false; k.eta = 9; k.L = 0; k.red = false; k.in = false; }
      else k = { v, c, hub: this.graph.hub(c.node), origin: q[i], segs: [], ok: false, eta: 9, L: 0, red: false, in: false };
      v.claims.push(k); k.hub.claims.push(k);
    }
    k.segs.length = 0; k.L = 0; for (let j = i + 1; j <= last; j++) { k.segs.push(q[j]); k.L += q[j].L; } k.eta = dist / Math.max(v.v, 1.5); k.red = red; v.full = false; if (red || !this.may(v, k)) return false;
    if (v.wait < 45) { let need = k.L + v.hl * 2 + 1.5; for (let j = i + 1; j < q.length && need > 0; j++) { const on = q[j].on; if (on) for (let t = 0; t < on.length; t++) { const o = on[t]; if (o !== v && o.v < 1.2 && o.s - o.bo < need) { v.full = true; return false; } } need -= q[j].L; } }     // go in only if there is room beyond it
    k.ok = true; return true;
  }
  giveBack(v) { for (let ci = 0; ci < v.claims.length; ci++) { const o = v.claims[ci]; if (!o.in) o.ok = false; } }   // a right of way that is not being used
  meet(a, b) {                               // do two ways through the junction cross?
    if (a.origin === b.origin) return false; for (let i = 0; i < a.segs.length; i++) for (let j = 0; j < b.segs.length; j++) { const p = a.segs[i], q = b.segs[j]; if (p === q && b.v.q[0] === q) continue; if (this.graph.clash(p, q)) return true; } return false; }
  may(v, k) {
    const bold = v.wait > 9, clear = (k.L + v.hl * 2) / Math.max(4, v.v) + (bold ? .2 : 1.1); let free;
    const claims = k.hub.claims;
    for (let ci = 0; ci < claims.length; ci++) { const q = claims[ci]; if (q.v === v || !q.segs.length || !this.meet(k, q)) continue; if (q.ok) { if (q.v.ghost > 0 || (q.v.lead === v.m && q.v.v < .3 && v.wait > 2) || (v.wait > 28 && (!q.in || q.v.v < .3) && (free ??= this.vacant(v, k)))) continue; v._denyKind = 1; v._denyId = q.v.id; return false; }
      if (q.red || v.wait > 20 || q.v.stuck > 3) continue; if (q.eta < clear && this.before(v, k.c, q.v, q.c) && !(bold && q.eta > 1.6)) { v._denyKind = 2; v._denyId = q.v.id; return false; } if (!q.v.full && q.v.wait > v.wait && (q.v.wait > 14 || (q.v.wait > 7 && q.eta < k.eta))) { v._denyKind = 3; v._denyId = q.v.id; return false; } }     // let in those who have waited long
    // buses, trams and the player do not queue here: look where they will be
    for (let mi = 0; mi < near.length; mi++) { const m = near[mi]; if (m.kind !== 'bus' && m.kind !== 'tram' && m.ref !== 'player') continue; if (m.vx*m.vx + m.vz*m.vz < 1) continue; for (let t = 0; t < 3.2; t += .4) { const X = m.x + m.vx*t, Z = m.z + m.vz*t; for (let si = 0; si < k.segs.length; si++) { const c = k.segs[si]; for (let i = 1; i < c.n; i += 2) if ((c.x[i]-X)**2 + (c.z[i]-Z)**2 < (m.hl > 2.5 ? 12 : 6)) return false; } } }
    return true;
  }
  vacant(v, k) {                             // last resort against circular waiting: is the way through physically empty right now?
    for (let mi = 0; mi < near.length; mi++) { const m = near[mi]; if (m === v.m || m.kind === 'ped') continue; for (let si = 0; si < k.segs.length; si++) { const c = k.segs[si]; for (let i = 0; i < c.n; i++) { const dx = c.x[i] - m.x, dz = c.z[i] - m.z, f = Math.abs(dx*Math.sin(m.yaw) + dz*Math.cos(m.yaw)), l = Math.abs(dx*Math.cos(m.yaw) - dz*Math.sin(m.yaw)); if (f < m.hl + v.hw + .3 && l < m.hw + v.hw + .3) return false; } } } return true; }
  release(v, k) { for (let i = v.claims.length - 1; i >= 0; i--) if (!k || v.claims[i] === k) { const c = v.claims[i], l = c.hub.claims, j = l.indexOf(c); if (j >= 0) { l[j] = l[l.length-1]; l.length--; } v.claims.splice(i, 1); c.v = null; c.c = null; c.hub = null; c.origin = null; c.segs.length = 0; claimPool.push(c); } }

  // ---- one decision: sets v.a (acceleration), and starts or ends a pass around an obstacle
  think(v, dt) {
    const t = v.t, bike = t.kind === 'bike', two = t.two; if (v.fright && this.now >= v.fright) { this.startle(v); if (v.man) return; }
    const scared = this.now < v.scared; if (scared && !v.fright && !v.bail && this.mayBolt(v)) { this.bolt(v); return; } if (!v.onRing) this.reroute(v); let p = v.q[0], spd = v.v; this.extend(v); if (spd < .2) { v.idle += dt; if ((v.halt += dt) > 5) { v.halt = 0; this.giveBack(v); } } else v.halt = v.idle = 0;
    v.slp = this.slope(v.x, v.z, v.yaw); const climb = Math.max(0, v.slp);
    let v0 = p.v * v.mood; if (v.pace) v0 = Math.min(p.e.v || 6, v.pace) * clamp(1 - climb * 7, .4, 1); else if (bike) v0 = Math.min(v0, (v.type === T.ebike ? 6.6 : 4.6) * v.mood + .5) * clamp(1 - climb * 7, .28, 1); else if (v.type === T.lorry) v0 = Math.min(v0 * .85, 22) * clamp(1 - climb * 4.5, .35, 1); else if (v.type === T.ferraresi) v0 = v0 * 1.32 * clamp(1 - climb * .5, .8, 1); else v0 *= clamp(1 - climb * .8, .7, 1); v0 *= (.25+.75*engineHealth(v)) * (v.punctured ? .82 : 1); if (v0 < 1.2) v0 = 1.2; if (scared) v0 = Math.min(16, v0 * 1.8);
    if (scared && !bike) v0 = Math.min(17, Math.max(v0 * 2, 11));
    const am = (scared ? 2.4 : 1) * (bike ? (v.type === T.ebike ? 1.5 : .9) : v.type === T.ferraresi ? 3.3 : Math.min(2.1, t.acc * .42))*(.2+.8*engineHealth(v)), bm = 2.4, look = clamp(spd * spd / 4.4 + spd * 1.3 + 7, 10, 105), ds = Math.max(1.35, look / (N - 1)), n = Math.min(N, Math.ceil(look / ds) + 1);
    // walk down the route once: sample points, bends, lights, crossings, junctions
    let stop = 1e9, why = 0, base = -v.s - v.fo, acc = 9, turn = 0;      // base: distance from the front bumper to the start of each path
    this.ahead(v, v.fo + look / 2, o1); this.ctx.movers.near(o1.x, o1.z, look / 2 + 9, near); if (this.onFoot) near.push(this.foot);
    if (this.ctx.geo.apart) for (let j = near.length; j--;) if (this.ctx.geo.apart(v, near[j])) near.splice(j, 1);      // over and under a bridge never meet
    for (let i = 0; i < v.q.length && base < look; i++) { const c = v.q[i];
      for (let j = 0; j < c.lim.length; j += 2) { const d = base + c.lim[j] + v.fo; if (d > -1 && d < look) { const w = c.lim[j+1] * (two ? 1.05 : 1), a = d < 1 ? (spd > w ? -2 : 9) : (w * w - spd * spd) / (2 * d); if (spd > w && a < acc) acc = Math.max(a, -4); if (d < 2) v0 = Math.min(v0, w); } }
      if (c.v < v0) { const d = base + v.fo; if (d < 1) v0 = Math.min(v0, c.v * v.mood); else if (spd > c.v) acc = Math.min(acc, (c.v * c.v - spd * spd) / (2 * d)); }
      if (c.node) { if (base < 32 && !turn) turn = c.uturn ? -1 : c.turn; }
      else {
        let red = false; if (c.sig) { const d = base + c.sig.at; if (d > -1.2) { const ph = this.signals.phase(c.sig.c, c.sig.g); if (!scared && (ph === 2 || (ph === 1 && d > spd * spd / 6.5))) { red = true; if (d - .4 < stop) { stop = d - .4; why = 1; } } } }
        if (c.cr && !bike) for (let ci = 0; ci < c.cr.length; ci++) { const cs = c.cr[ci], d = base + cs; if (d < 1 || d > look || (c.sig && Math.abs(cs - c.sig.at) < 9)) continue; if (this.walkers(c, cs, v)) { if (d - 2.6 < stop) { stop = d - 2.6; why = 2; } } }
        const nx = v.q[i+1], end = base + c.L; if (nx && end < look && end > -1.5) { const brake = spd * spd / 4 + 6; if (!scared && nx.node.es.length > 2 && end < Math.max(brake, 14)) { if (!this.request(v, i, Math.max(0, end), red) && end - .3 < stop) { stop = end - .3; if (!red) why = 3; } } }
      }
      base += c.L; }
    { let i0 = 0, b = v.fo, s = v.s + v.fo, qi = 0, q = v.q; for (; i0 < n; i0++, s += ds) { while (qi < q.length - 1 && s > q[qi].L) s -= q[qi++].L; q[qi].at(s, o1); const f = v.latT + (v.lat - v.latT) * Math.max(0, 1 - i0 * ds / (3 + spd * 1.6)); PX[i0] = o1.x - o1.dz * f; PZ[i0] = o1.z + o1.dx * f; TX[i0] = o1.dx; TZ[i0] = o1.dz; LA[i0] = f; } }
    // whoever stands or moves in the strip we are about to use
    // Going round somebody who stands in the road: his place no longer counts as "in the way" once there is room to swing past in time
    let past = null; if (v.dodge) { const m = v.dodge, X0 = m.x - PX[0], Z0 = m.z - PZ[0], f0 = X0*TX[0] + Z0*TZ[0], l0 = Z0*TX[0] - X0*TZ[0], hx = Math.abs(-Math.sin(m.yaw)*TX[0] - Math.cos(m.yaw)*TZ[0]), hs = Math.sqrt(Math.max(0, 1 - hx*hx)), e0 = m.hl*hx + m.hw*hs, w0 = m.hl*hs + m.hw*hx; if (!v.latT || f0 < -2 * v.hl - e0 - .5 || Math.hypot(X0, Z0) > 24) v.dodge = null; else { const side = Math.sign(v.latT - v.dodgeL) || 1, need = v.hw + w0 + .06 - Math.abs(l0) * (Math.sign(l0) === -side ? 1 : -1), g = f0 - e0; v.short = need <= 0 ? 0 : need * 1.15 - .25 - g; if (v.short <= 0) past = m; v0 = Math.min(v0, 2.4); } }
    let gap = 1e9, vL = 0, by = null, bl = 0, bw = 0, bi = 0, keep = false; v.hold = false; const way = Math.sign(v.latT - v.lat);
    // the box round the sampled path: whoever is well outside it cannot be in the strip, and is not walked point by point
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { const X = PX[i], Z = PZ[i]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z; }
    for (let mi = 0; mi < near.length; mi++) { const m = near[mi]; if (m === v.m) continue; const r = m.ref, X0 = m.x - PX[0], Z0 = m.z - PZ[0], f0 = X0*TX[0] + Z0*TZ[0]; if (f0 < -m.hl - v.hl * 2) continue; if (m === v.dodge) keep = true; if (m === past) continue; if (v.ghost > 0 && r !== 'player' && m.kind !== 'ped' && !r?.mode && !r?.slot) continue;
      if (way || v.latT) { const l0 = Z0*TX[0] - X0*TZ[0], hx = Math.abs(-Math.sin(m.yaw)*TX[0] - Math.cos(m.yaw)*TZ[0]), hs = Math.sqrt(Math.max(0, 1 - hx*hx)), e0 = m.hl*hx + m.hw*hs, w0 = m.hl*hs + m.hw*hx, room = Math.abs(l0) - v.hw - w0;
        if (way && f0 < e0 + 1.2 && f0 > -2 * v.hl - e0 - .4 && Math.sign(l0) === way && room < .4) v.hold = true;      // somebody is beside us: no drifting that way
        if (v.latT && f0 < 12 && f0 > -2 * v.hl - e0 - 1 && Math.abs(l0 + v.lat) < v.hw + w0 + .3) keep = true; }
      const ped = m.kind === 'ped', mv = m.vx*m.vx + m.vz*m.vz, fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), M = ds * .5 + .8 + v.hw + 2 * (m.hl + m.hw);
      for (let pass = 0; pass < (ped && mv > .1 ? 2 : 1); pass++) { const X = m.x + (pass ? m.vx * 1.1 : 0), Z = m.z + (pass ? m.vz * 1.1 : 0); if (X < x0 - M || X > x1 + M || Z < z0 - M || Z > z1 + M) continue; const far = Math.hypot(X - PX[0], Z - PZ[0]);
        for (let i = Math.max(0, Math.floor((far * .75 - m.hl - 2) / ds) - 2 * (i0turn(v) ? 3 : 0)); i < n; i++) { const dx = X - PX[i], dz = Z - PZ[i], al = dx*TX[i] + dz*TZ[i], c = Math.abs(fx*TX[i] + fz*TZ[i]), s = Math.sqrt(Math.max(0, 1 - c*c)), el = m.hl*c + m.hw*s; if (al > ds * .5 + el) continue; if (al < -el - ds * .5 - (i ? 0 : .3)) { if (i === 0) break; continue; }
          const ew = m.hl*s + m.hw*c, l = dz*TX[i] - dx*TZ[i]; /* right positive */ const along = m.vx*TX[i] + m.vz*TZ[i], mar = ped ? v.dodge ? .16 : v.stuck > 5 ? .24 : .5 : v.thin > 0 ? .04 : along < -.5 ? .16 : two ? .22 : .3;
          if (Math.abs(l) < v.hw + ew + mar) { const g = i * ds + al - el - (ped ? 1.2 : 0); if (g < 0 && ((f0 < -v.hl) || (v.stuck > 3 && !r?.mode && r?.id > v.id))) break;      // already side by side: whoever is ahead moves off first
            if (g < gap && g > -v.hl * 1.6) { gap = g; vL = pass ? 0 : along; by = m; bl = l; bw = ew; bi = i; } break; } } } }
    v.gap = gap; v.gapV = vL; v.stop = stop; v.lead = by;
    // intelligent driver model for the car ahead and for stop lines
    const lag = bike ? .8 : 1.15;
    if (v.latT && Math.abs(v.latT) > .7 && !bike && by && by.kind !== 'bike') v0 = Math.min(v0, 5);
    acc = Math.min(acc, idm(1e4, 0, 1, spd, v0, am, bm, lag)); if (by) acc = Math.min(acc, idm(gap, Math.max(0, vL), bike ? .9 : by.kind === 'ped' ? 1.2 : 1.7, spd, v0, am, bm, lag)); if (two && !scared && this.onFoot && (this.foot.x - v.x)**2 + (this.foot.z - v.z)**2 < 25) acc = Math.min(acc, spd > .05 ? -5 : 0);      // a rider pulls up beside whoever walks up to them
    if (stop < 1e8) acc = Math.min(acc, stop < .7 ? (spd > .05 ? -3 : 0) : idm(stop + 1, 0, 1.2, spd, v0, am, bm, lag));
    if (v.bail) acc = -7; v.a = clamp(acc, -7.5, am); v.by = by && gap < 7 ? by : null; v.why = stop < 5 ? why : 0;
    // standing still: is it a queue, or is something in the way?
    const idle = spd < .35; if (idle && v.why === 3) v.wait += dt; else if (spd > 1.5) v.wait = 0;
    if (idle && v.by) { let r = v.by.ref, g = 0, queue = false; while (r && r.q && !r.mode && g++ < 12) { if (r.why === 1 || r.why === 3 || r.why === 2) { queue = true; break; } if (!r.by || r.mode) break; if (r.by === v.m) break; r = r.by.ref; } if (v.why === 1) queue = true; v.stuck += queue ? dt * .12 : dt; } else if (idle) v.stuck += v.why === 1 || v.why === 2 ? 0 : dt * .4; else if (spd > 1) v.stuck = Math.max(0, v.stuck - dt * 2);
    if (v.bail && spd < .3) { v.bail = false; this.abandon(v, v.sx, v.sz, 4.2); return; }
    this.blocked(v, dt, idle); if (v.man || v.dead || v.mode) return;
    // too close to swing out: back up a little first, if nobody is behind
    if (v.dodge && !past && idle && v.by === v.dodge && v.short > 0 && v.stuck > 3.8 && !(v.back > 0) && this.now > (v.backT || 0)) { const w = Math.min(2.2, v.short + .3), X = v.x + Math.sin(v.yaw) * (v.hl + w * .5 + .4), Z = v.z + Math.cos(v.yaw) * (v.hl + w * .5 + .4); v.backT = this.now + 4; let ok = v.s > w + .3; for (let mi = 0; mi < near.length; mi++) { const m = near[mi]; if (m !== v.m && Math.hypot(m.x - X, m.z - Z) < v.hw + w * .5 + Math.max(m.hw, m.hl * .8)) { ok = false; break; } } if (ok) v.back = w; }
    if (v.latT && !v.dodge && idle && v.stuck > 3.6 && by && (by.kind === 'ped' || by.ref === 'player') && v.why !== 1) v.latT = 0;      // an old sidestep must not stop a new try
    if (v.latT) { if (!keep) { v.latT = 0; v.lc = 0; v.dodge = null; } else if (v.dodge && idle && v.stuck > 9 && !past) { v.latT = 0; v.dodge = null; } }
    else if (v.pace && by && by.kind !== 'ped' && !c0(v) && v.why !== 1 && gap < 9 && vL > .5 && vL < v0 - .5 && this.now > (v.tryT || 0)) { v.tryT = this.now + .7; this.overtake(v, by, bl, bw, bi, vL); }
    else if (by && !c0(v) && ((by.kind === 'bike' && !bike && vL > -.3 && vL < v0 * .7 && gap < 16 && v.why !== 1) || (idle && v.stuck > (by.kind === 'ped' ? 4.5 : 2.2) && stop > gap + 4))) this.pass(v, by, bl, bw, bi, vL);
    if (!v.latT && idle && by && gap < 7 && v.why !== 1 && vL < .3 && v.stuck > (by.kind === 'ped' || by.ref === 'player' ? 3.6 : 6) && this.now > (v.tryT || 0)) { v.tryT = this.now + .5; this.around(v, by, bl, bw, bi, n, ds); }
    if (idle && by && gap < 7 && (by.ref === 'player' || by.kind === 'ped')) {
      if (v.stuck > 2.6 && this.now > v.horn) { v.horn = this.now + 4.5 + Math.random() * 5; v.asked = this.now + 9; this.ctx.bus.emit('horn', { x: v.x, z: v.z, by: v }); }
      // everybody loitering in the next few metres of lane steps aside, not only the first
      if (v.asked > this.now && this.now > (v.askT || 0)) { v.askT = this.now + .4; const f = Math.max(0, v.hw + .45); for (let mi = 0; mi < near.length; mi++) { const m = near[mi]; if (m.kind !== 'ped' || m.ref === 'player') continue; for (let i = 0; i < n && i * ds < 9; i++) { const dx = m.x - PX[i], dz = m.z - PZ[i], al = dx*TX[i] + dz*TZ[i]; if (Math.abs(al) > ds * .6) continue; const l = dz*TX[i] - dx*TZ[i]; if (Math.abs(l) < f) this.nudge(m, l, f, TX[i], TZ[i]); break; } } }
    }
    if (v.stuck > 11 && v.thin <= 0) v.thin = 5;
    if (!turn && v.latT && Math.abs(v.latT) > .8) turn = v.latT > 0 ? 1 : -1;
    const night = this.ctx.uniforms.uNight.value > .22; v.flags = ON.DRIVER | (v.taxi ? ON.TAXI : 0) | (v.box ? ON.DELIVERY : 0) | (night || (two && !bike) ? ON.LIGHTS : 0) | (!bike && (v.a < -.7 || (idle && v.a < .2)) ? ON.BRAKE : 0) | (!bike && turn && (this.now * 1.4 + v.id * .37) % 1 < .5 ? (turn > 0 ? ON.RIGHT : ON.LEFT) : 0);
  }
  walkers(c, s, v) { c.at(s, o2); const w = c.e.w / 2 + 1.3; if (v.pat > 7) return false; for (let mi = 0; mi < near.length; mi++) { const m = near[mi]; if (m.kind !== 'ped') continue; const dx = m.x - o2.x, dz = m.z - o2.z, al = Math.abs(dx*o2.dx + dz*o2.dz), l = dz*o2.dx - dx*o2.dz + c.off; if (al > 2.4 || Math.abs(l) > w) continue; if (Math.abs(l) < w - 1.6 || (m.vx*o2.dz - m.vz*o2.dx) * Math.sign(l) > .25) { v.pat = (v.pat || 0) + (v.v < .4 ? .08 : 0); return true; } } v.pat = 0; return false; }
  // steer around something that is slow or not moving at all
  pass(v, m, l, ew, i, vL) {
    const p = v.q[0], e = p.e, half = e.w / 2, left = l - (v.hw + ew + .42) + LA[i], right = l + (v.hw + ew + .42) + LA[i], two = e.lb > 0, L = p.off + left, R = p.off + right;
    if (p.node) return; const n = this.graph.count(e, p.dir), room = p.L - v.s; if (room < v.fo + m.hl * 2 + 7) return; if (n > 1 && room > 26 && this.change(v, p)) return;
    let to = 0; if (L - v.hw > -half - .25 && !(e.flags & HIDDEN)) { const over = two && L - v.hw < -.15; if (!over || this.oncoming(v, 22 + v.v * 5)) to = left; }
    if (!to && R + v.hw < half + .1 && (v.t.two || vL < .3)) to = right; if (!to) return;
    const X = PX[i] - TZ[i] * (to - LA[i]), Z = PZ[i] + TX[i] * (to - LA[i]); if (this.ctx.geo.wallDistance(X, Z, v.hw + .3) < v.hw + .25 || !this.strip(v, to)) return; v.latT = to; v.lc = this.now; if (v.v < .5 && (m.kind === 'ped' || m.ref === 'player')) { v.dodge = m; v.dodgeL = LA[0]; v.stuck = 3; }      // starting from a standstill: swing out round this very person
  }
  // Something stands in the road and the lane itself is too narrow: use whatever free ground there is beside it, slowly.
  around(v, m, l, ew, i, n, ds) {
    const e = v.q[0].e, half = (e?.w || 6) / 2, off = v.q[0].off || 0, c = m.kind === 'ped' ? .38 : .3, spare = v.stuck > 8 ? 2.8 : 1.7, G = this.ctx.geo, last = Math.min(n - 1, i + Math.ceil((v.hl * 2 + 1.5) / ds)); let to = 0, best = 1e9;
    for (let si = 0; si < 2; si++) { const side = si ? 1 : -1, T = l + LA[i] + side * (v.hw + ew + c), edge = Math.abs(off + T) + v.hw - half; if (edge > spare || Math.abs(T) > 4.5) continue; const cost = Math.abs(T) + Math.max(0, edge) * 2 + (e?.lb > 0 && side < 0 && !this.oncoming(v, 20) ? 99 : 0); if (cost >= best || cost > 90) continue;
      let ok = this.strip(v, T, m); for (let j = 1; ok && j <= last; j++) { const t = LA[0] + (T - LA[0]) * Math.min(1, j * ds / 2.6), X = PX[j] - TZ[j] * (t - LA[j]), Z = PZ[j] + TX[j] * (t - LA[j]); if (!G.free(X, Z, v.hw + .12)) ok = false; } if (ok) { best = cost; to = T; } }
    if (!to) return; v.latT = to; v.dodge = m; v.dodgeL = LA[0]; v.lc = this.now; v.stuck = 3;
  }
  // Ask somebody idling on the carriageway to step to the side. Only people who are just standing there; those crossing are left alone.
  nudge(p, l, room, tx, tz) {
    if (!p.on || p.state === undefined || p.lockPose || (p.nudgeT || 0) > this.now) return; p.nudgeT = this.now + 7; const G = this.ctx.geo;
    if (p.script) { if (p.path) return; const s = Math.sign(l) || 1; for (let di = 0; di < 2; di++) { const d = di ? -s : s; for (let ki = 0; ki < 3; ki++) { const k = ki === 0 ? .9 : ki === 1 ? 1.8 : 3, t = d * (room + k) - l, X = p.x - tz * t, Z = p.z + tx * t; if (!G.free(X, Z, .35) || G.inBuilding((X + p.x) / 2, (Z + p.z) / 2)) continue; p.path = [X, Z]; p.pi = 0; p.t = 7; p.wantYaw = null; p.state = 'script'; return; } } }
    else if (p.state === 'chat' && p.group) p.group.life = 0; else if (p.state === 'idle' || p.state === 'sit') p.t = 0;
  }
  // Riders pass each other by a small swing to the left, when nobody is coming the other way
  overtake(v, m, l, ew, i, vL) {
    const p = v.q[0], to = l + LA[i] - (v.hw + ew + .22), wide = p.e.w / 2 + .35; if (to < -1.7 || Math.abs(p.off + to) + v.hw > wide + .25) return; if (p.L - v.s + (v.q[2]?.L || 0) < 8) return;
    const need = 6 + 12 * v.v / Math.max(.4, v.v - vL) * .35, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw); for (let oi = 0; oi < near.length; oi++) { const o = near[oi]; if (o === v.m || o === m) continue; const dx = o.x - v.x, dz = o.z - v.z, f = dx*fx + dz*fz, r = dz*fx - dx*fz; if (f < -3 || f > Math.min(34, need + 10) || Math.abs(r - to + v.lat) > v.hw + o.hw + .25) continue; return; }
    v.latT = to; v.lc = this.now;
  }
  bound(v) {                                 // on a new stretch of road a sidestep must still fit
    const p = v.q[0]; if (v.dodge) return; if (p.node) { if (Math.abs(v.latT) > 1) v.latT = 0; return; } if (!v.latT) return; const h = Math.max(0, p.e.w / 2 - v.hw - .1), at = clamp(p.off + v.latT, -h, h); v.latT = at - p.off; if (Math.abs(v.latT) < .15) v.latT = 0; }
  strip(v, to, skip) {                       // is the strip we want to move into empty for the next few metres?
    for (let mi = 0; mi < near.length; mi++) { const m = near[mi]; if (m === v.m || m === skip || (skip && m.kind === 'ped' && m.ref !== 'player' && (m.script ? !m.lockPose : true))) continue; const X0 = m.x - PX[0], Z0 = m.z - PZ[0], f = X0*TX[0] + Z0*TZ[0], l = Z0*TX[0] - X0*TZ[0], hx = Math.abs(-Math.sin(m.yaw)*TX[0] - Math.cos(m.yaw)*TZ[0]), hs = Math.sqrt(Math.max(0, 1 - hx*hx)), e0 = m.hl*hx + m.hw*hs, w0 = m.hl*hs + m.hw*hx; if (f > e0 + 9 + v.v * 1.5 || f < -2 * v.hl - e0 - 2 - Math.max(0, m.vx*TX[0] + m.vz*TZ[0] - v.v) * 2.5) continue; if (Math.abs(l + v.lat - to) < v.hw + w0 + .12) return false; } return true; }
  oncoming(v, D) { const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw); for (let mi = 0; mi < near.length; mi++) { const m = near[mi]; if (m === v.m || m.kind === 'ped') continue; const dx = m.x - v.x, dz = m.z - v.z, al = dx*fx + dz*fz, l = dz*fx - dx*fz; if (al < 3 || al > D || Math.abs(l) > 6) continue; if (-Math.sin(m.yaw)*fx - Math.cos(m.yaw)*fz < -.3 && l < v.hw + m.hw) return false; } return v.q[0].L - v.s > 14; }
  change(v, p) {                             // move to the next lane if there is room
    const n = this.graph.count(p.e, p.dir); if (this.now - (v.lcT || 0) < 5) return false;
    for (let di = 0; di < 2; di++) {
      const d = di ? 1 : -1, i = p.lane + d; if (i < 0 || i >= n) continue; const q = this.graph.lane(p.e, p.dir, i); let ok = true; p.at(v.s, o1); const Fx = o1.x - o1.dz * v.lat, Fz = o1.z + o1.dx * v.lat, s = q.project(Fx, Fz); if (s > q.L - 8 || s < .5) continue;
      const on = q.on; if (on) for (let oi = 0; oi < on.length; oi++) { const o = on[oi], g = o.s - s; if (g > -10 - o.v * 1.2 && g < 9 + v.v) { ok = false; break; } } if (!ok) continue;
      this.release(v); v.tail.length = 0; this.leavePath(v, p); v.q.length = 0; v.q.push(q); v.s = s; q.at(s, o1); v.lat = (Fz - o1.z) * o1.dx - (Fx - o1.x) * o1.dz; v.latT = 0; this.enterPath(v, q); v.lcT = this.now; v.blink = d; v.stuck = 0; this.extend(v); return true;
    }
    return false;
  }
  enterPath(v, p) { (p.on ||= []).push(v); } leavePath(v, p) { const l = p.on; if (!l) return; const i = l.indexOf(v); if (i >= 0) { l[i] = l[l.length-1]; l.length--; } }

  // ---- motion
  move(v, dt) {
    v.age += dt; if (v.thin > 0) v.thin -= dt; if (v.ghost > 0) v.ghost -= dt;
    const s0 = v.s, rx0 = v.rx, rz0 = v.rz, yaw0 = v.yaw;
    v.v = Math.max(0, v.v + v.a * dt); if (v.v < .06 && v.a <= 0) v.v = 0; let d = v.v * dt; if (v.back > 0) { if (v.v > .1 || !v.dodge) v.back = 0; else { d = -Math.min(v.back, .75 * dt, Math.max(0, v.s - .1)); v.back += d; if (!d) v.back = 0; } } v.s += d;
    while (v.s > v.q[0].L) { const p = v.q[0]; if (v.q.length < 2) { this.extend(v); if (v.q.length < 2) { v.s = p.L; v.v = 0; v.over = true; break; } } v.s -= p.L; this.leavePath(v, p); v.q.shift(); this.enterPath(v, v.q[0]); if (v.q[0].node) for (let ci = 0; ci < v.claims.length; ci++) { const k = v.claims[ci]; if (k.c === v.q[0]) k.in = true; } this.bound(v); v.tail.push(p, v.odo + d); }
    v.odo += d; while (v.tail.length && v.odo > v.tail[1] + v.bo) { const p = v.tail.shift(); v.tail.shift(); for (let i = v.claims.length - 1; i >= 0; i--) { const k = v.claims[i]; if (k.segs[0] === p) { k.segs.shift(); if (!k.segs.length) this.release(v, k); } } }     // the tail has left this piece of the junction
    const p = v.q[0], k = Math.min(1, dt * (.5 + v.v * .16)), dl = v.latT - v.lat; v.lat += clamp(dl, -(v.dodge ? v.v * .85 : .25 + v.v * .22) * dt, (v.dodge ? v.v * .85 : .25 + v.v * .22) * dt) * (v.v > .02 && !v.hold ? 1 : 0);
    p.at(v.s, o1); const fx = o1.x - o1.dz * v.lat, fz = o1.z + o1.dx * v.lat, wb = v.t.wb, ox = v.x, oz = v.z; let dx = fx - v.rx, dz = fz - v.rz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; v.rx = fx - dx * wb; v.rz = fz - dz * wb;
    const yaw = Math.atan2(-dx, -dz); let dy = yaw - v.yaw; if (dy > Math.PI) dy -= 2*Math.PI; if (dy < -Math.PI) dy += 2*Math.PI; v.yaw = yaw; v.x = fx - dx * wb / 2; v.z = fz - dz * wb / 2;
    if (d > .001) { const st = clamp(Math.atan2(dy / d * wb, 1), -.6, .6); v.steer += (st - v.steer) * Math.min(1, dt * 7); } v.spin = (v.spin + d / v.t.wr) % 6283.185;
    v.vx = dt ? (v.x - ox) / dt : 0; v.vz = dt ? (v.z - oz) / dt : 0; if (v.age < .1) v.vx = v.vz = 0;
    const hurry = this.now < v.scared ? 2.2 : 1, lean = v.t.two ? clamp(v.steer * v.v * v.v / wb / G9, -.5, .5) : clamp(-v.steer * v.v * v.v / wb * .006, -.05, .05) * hurry;      /* in a fright the body rolls and pitches on its springs */ v.roll += (lean - v.roll) * Math.min(1, dt * 5); v.nod = (v.nod || 0) + (clamp(-v.a * .008, -.02, .035) * hurry - (v.nod || 0)) * Math.min(1, dt * 6); v.pitch = Math.atan(v.slp); if (v.t.two) { v.foot = clamp((v.foot || 0) + (v.v < .25 ? dt * 3.5 : -dt * 5), 0, 1); if (v.t.kind === 'bike') { if (v.a > -.3 && v.v > .1) v.crank = ((v.crank || 0) + Math.max(d, .5 * dt) / v.t.wr * (this.now < v.scared ? .72 : .42)) % 6.28318; else if (v.v > .3) { const l = ((1.5708 - (v.crank || 0)) % 3.14159 + 3.14159) % 3.14159; if (l > .03 && l < 3.1) v.crank = (v.crank || 0) + Math.min(l, dt * 2.6); } } }
    if (this.solid.length && d && v.age > .1 && !v.hid) this.bumpInto(v, ox, oz, yaw0, rx0, rz0, s0);
    const hid = !!(p.e.flags & HIDDEN); if (hid !== v.hid || v.reg_ === undefined) { v.hid = hid; this.reg(v, !hid); }
    this.sync(v);
  }
  // knocked about: slides and spins until friction wins, then the driver collects himself and drives on
  slide(v, dt) {
    const W = this.ctx.vehicles; if (W?.takes(v) && (v.rig || (Math.hypot(v.vx, v.vz) > .05 || Math.abs(v.w) > .05 || v.blow?.n) && W.enter(v))) return this.loose(v, dt);
    const sp = Math.hypot(v.vx, v.vz), fx0 = -Math.sin(v.yaw), fz0 = -Math.cos(v.yaw), own = false, air = v.up !== undefined && v.y > .1, f = air ? 1 : Math.max(0, 1 - (v.free ? v.t.two ? 2.6 : 1.1 : 6.5) * dt / Math.max(sp, .01)); v.vx *= f; v.vz *= f; if (!own) v.w *= Math.exp(-(v.free ? .8 : 3) * dt);      // off its wheels: lib/rollover.js has the friction
    // nobody at the wheel: it rolls on along its own heading until something stops it; a two-wheeler soon falls over
    if (v.free && !own) { const u = v.vx * fx0 + v.vz * fz0, r = v.vx * -fz0 + v.vz * fx0, k0 = r * Math.exp(-(v.t.two && Math.abs(v.roll) > .8 ? 1 : 5) * dt), k = v.t.two ? k0 : r + clamp(k0 - r, -v.t.grip * dt, v.t.grip * dt);      // no tyre holds more than its grip
      v.vx = fx0 * u - fz0 * k; v.vz = fz0 * u + fx0 * k; v.u = u; v.spin = (v.spin || 0) + u * dt / v.t.wr; if (!v.t.two) v.steer *= Math.exp(-dt); if (v.roll2) { v.lay = (v.lay || .06) * (1 + dt * 4.5); v.roll = v.roll2 * Math.min(1.36, v.lay); if (v.lay > 1.36 && !v.down) { v.down = true; this.ctx.audio?.play?.('crash', .35, v); this.ctx.fx?.sparks(v.x, .15, v.z, -v.vx, -v.vz, 8, 3); } } if (sp < .15 && !(v.roll2 && !v.down)) v.free = false; } 
    // two wheels with nobody on them do not stand up by themselves once anything has moved them
    if (v.t.two && !v.roll2 && (v.driver === false || !(v.flags & ON.DRIVER))) { v.roll2 = v.roll < 0 ? -1 : v.roll > 0 ? 1 : Math.random() < .5 ? -1 : 1; v.lay = 0; v.down = false; v.free = true; v.lost = true; }
    tumble(v, dt, this.ctx);
    // asleep: nothing to do until something hits it
    if (sp > .01 || Math.abs(v.w) > .02 || !(v.rest > 1)) advance(this, v, dt);
    v.v = 0; if (!v.roll2) v.roll *= Math.exp(-4 * dt); if (v.nod) v.nod *= Math.exp(-5 * dt); if (sp > 4 && v.t.kind !== 'bike' && !v.free) this.ctx.fx?.tyres(v, .5, .7, dt); else if (v.marks) for (let mi = 0; mi < v.marks.length; mi++) v.marks[mi].on = false; v.age += dt; this.sync(v);
    if (!(own && v.tip?.world) && Math.hypot(v.vx, v.vz) < .15 && Math.abs(v.w) < .2) { v.vx = v.vz = 0; v.rest = (v.rest || 0) + dt; if (v.driver !== false && v.rest > 2.5) {
      if (v.dmg > .86) { v.driver=false;v.lost=true;v.flags&=~ON.DRIVER; const side=-(v.hw+.85);this.ctx.bus.emit('eject',{v,x:v.x+Math.cos(v.yaw)*side,z:v.z-Math.sin(v.yaw)*side,yaw:v.yaw+Math.PI/2,vx:0,vz:0}); }
      else if (!v.deep) this.rejoin(v);      // below the street there are no lanes to go back to
    } }
    v.flags = (v.driver === false ? 0 : ON.DRIVER) | (v.taxi ? ON.TAXI : 0) | (v.box ? ON.DELIVERY : 0) | (v.driver !== false && this.now * 1.4 % 1 < .5 ? ON.LEFT | ON.RIGHT : 0);
  }
  // A struck car is a body (lib/vehicle-world.js), which has moved already: here only its looks, and its driver
  loose(v, dt) {
    const sp = Math.hypot(v.vx, v.vz), u = -v.vx * Math.sin(v.yaw) - v.vz * Math.cos(v.yaw); v.u = u; v.v = 0; v.age += dt; v.rest = 0;
    if (v.free) { v.steer *= Math.exp(-dt); if (sp < .15) v.free = false; } if (v.free || v.rig.load < .3) v.spin = (v.spin || 0) + u * dt / v.t.wr;
    if (sp > 4 && !v.free && v.rig.load > .4) this.ctx.fx?.tyres(v, .5, .7, dt); else if (v.marks) for (let i = 0; i < v.marks.length; i++) v.marks[i].on = false;
    if (sp > 2 && (v.run = (v.run || 0) + sp * dt) > .5) { v.run = 0; const e = u < 0 ? -1 : 1; ahead.x = v.x - Math.sin(v.yaw) * (v.hl + .1) * e; ahead.z = v.z - Math.cos(v.yaw) * (v.hl + .1) * e; ahead.r = v.hw + .3; ahead.vx = v.vx; ahead.vz = v.vz; ahead.mass = v.t.mass; ahead.veh = v; this.ctx.bus.emit('impact', ahead); }
    v.flags = (v.driver === false ? 0 : ON.DRIVER) | (v.taxi ? ON.TAXI : 0) | (v.box ? ON.DELIVERY : 0) | (v.driver !== false && this.now * 1.4 % 1 < .5 ? ON.LEFT | ON.RIGHT : 0);
  }
  // A driven vehicle meeting a wreck, or anything else lying in its lane: at speed it is a crash, otherwise it just stops short
  bumpInto(v, ox, oz, yaw0, rx0, rz0, s0) {
    for (let si = 0; si < this.solid.length; si++) {
      const o = this.solid[si];
      if (o === v || (o.x - v.x)**2 + (o.z - v.z)**2 > (o.hl + v.hl) ** 2 || !boxes(v, o, bump)) continue;
      const depth = bump.d, x = v.x, z = v.z, yaw = v.yaw; v.x = ox; v.z = oz; v.yaw = yaw0; const was = boxes(v, o, bump) ? bump.d : 0;
      if (depth <= was + .002) { v.x = x; v.z = z; v.yaw = yaw; continue; }      // already touching and getting out of it
      if (v.v > 2.5) { this.knock(v, v.vx, v.vz, 0); advance(this, v, 0); return; }
      v.rx = rx0; v.rz = rz0; if (Math.abs(v.s - s0) < 1.5) v.s = s0; v.v = v.vx = v.vz = 0; return;
    }
  }
  knock(v, vx, vz, w) { if (!v.claims) return; v.man = null; if (!v.mode) { this.release(v); for (const p of v.q) this.leavePath(v, p); v.q.length = 0; } prime(v); v.mode = 1; v.rest = 0; v.vx = vx; v.vz = vz; v.w = w; v.hid = false; this.reg(v, true); }
  rejoin(v) {
    if (!upright(v)) return;
    v.rest = 0; const bike = v.t.kind === 'bike', G = this.graph, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw); let best = null, bd = 5;
    const list = G.near(v.x, v.z, 12); for (let ei = 0; ei < list.length; ei++) { const e = list[ei]; if (!(e.flags & (bike ? BIKE : CAR)) || e.flags & HIDDEN) continue; for (let di = 0; di < 2; di++) { const dir = di ? -1 : 1, n = G.count(e, dir); for (let i = 0; i < n; i++) { const p = G.lane(e, dir, i, bike), s = p.project(v.x + fx * v.t.wb / 2, v.z + fz * v.t.wb / 2); if (s > p.L - 1) continue; p.at(s, o1); const d = Math.hypot(o1.x - v.x - fx * v.t.wb / 2, o1.z - v.z - fz * v.t.wb / 2) + (1 - o1.dx*fx - o1.dz*fz) * 3; if (d < bd) { bd = d; best = p; v.s = s; } } } }
    if (!best) { v.driver = undefined; v.lost = true; return; } this.follow(v, best, v.s, true);
  }
  follow(v, p, s, soft = false) { v.mode = 0; v.q.length = 0; v.q.push(p); v.s = s; v.end = v.over = false; v.stuck = v.wait = 0; v.tail.length = 0; v.claims.length && this.release(v); this.enterPath(v, p); p.at(s, o1);
    if (soft) { const fx = v.x - Math.sin(v.yaw) * v.t.wb / 2, fz = v.z - Math.cos(v.yaw) * v.t.wb / 2; v.lat = (fz - o1.z) * o1.dx - (fx - o1.x) * o1.dz; v.rx = v.x + Math.sin(v.yaw) * v.t.wb / 2; v.rz = v.z + Math.cos(v.yaw) * v.t.wb / 2; } else { v.lat = 0; v.rx = o1.x - o1.dx * v.t.wb; v.rz = o1.z - o1.dz * v.t.wb; v.yaw = Math.atan2(-o1.dx, -o1.dz); v.x = o1.x - o1.dx * v.t.wb / 2; v.z = o1.z - o1.dz * v.t.wb / 2; } v.latT = 0; v.dodge = null; v.vx = v.vz = 0; v.reg_ = v.reg_ || undefined; this.extend(v); }

  // ---- population
  seen(x, z) {                               // could the viewer notice something popping up here?
    const c = this.ctx.camera, dx = x - c.position.x, dz = z - c.position.z, d = Math.hypot(dx, dz), e = c.matrixWorld.elements, fly = this.ctx.mode === 'fly'; if (d > (fly ? 900 : 460)) return false; if (d > 12 && (-e[8]*dx - e[10]*dz) / d < (fly ? -1 : .12)) return false; if (fly || c.position.y > 25) return true;
    for (let s = 6; s < d - 3; s += 6) if (this.ctx.geo.inBuilding(c.position.x + dx * s / d, c.position.z + dz * s / d)) return false; return true;
  }
  survey() {                                 // streets around the viewer and how many vehicles they deserve
    const f = this.ctx.focus, R = this.radius, G = this.graph, sp = this.speed, fx = sp > 0 ? this.fx : 0, fz = sp > 0 ? this.fz : 0, mv = this.moving;
    // When moving, look ahead of the viewer as well: streets that will enter the view in the next seconds must already
    // be in the candidate list, so that vehicles can be placed out of sight before the player gets there.
    const shift = sp > 4 ? Math.min(170, Math.max(130, (485 - R) / 2, sp * 5)) : 0, reach = R + shift * 2;
    this.px = f.x; this.pz = f.z; this.ver = G.version; this.reach = reach; this.keepAhead = Math.max(R + 170, reach + 90); this.sfx = fx; this.sfz = fz;
    this.cand.length = 0; let sum = 0, nsum = 0; const list = G.near(f.x + fx * shift, f.z + fz * shift, R + shift, this.list ||= []);
    const lc = this.localCand ||= []; lc.length = 0; let lsum = 0;
    const cc = this.corridorCand ||= []; cc.length = 0;
    const bc = this.bikeCand ||= [], bw = this.bikeW ||= []; bc.length = 0; bw.length = 0; let bsum = 0;
    const maxD = reach + 20;
    for (const e of list) { if (!(e.flags & CAR)) continue; let w = DENS[e.k] * e.L * Math.max(1, e.lf + e.lb) * roadBias(e.k); if (e.flags & PERMIT) w *= 1.5; else if (e.flags & OLD) w *= e.k > 3 ? 1.0 : 1.4;   /* the T zone and the old town get ordinary traffic too */ if (e.flags & HIDDEN || e.L < 9) w *= .2; const m = e.p.length >> 2 << 1, rx = e.p[m] - f.x, rz = e.p[m+1] - f.z, d = Math.hypot(rx, rz), along = shift ? rx * fx + rz * fz : 0; if (d > maxD || (shift && along < -R - 20)) continue; if (d < 150) w *= 1.25; if (d <= R + 20) nsum += w; if (shift) { const a = d ? along / d : 0; w *= 1 + (a > 0 ? 2.4 * a : .5 * a) * mv; } sum += w; this.cand.push(e, sum); if (d <= 150) { lsum += w; lc.push(e, lsum); } }
    this.candW = sum; this.nearW = nsum; this.localSum = lsum;
    // Bike lanes: the ring boulevards (the bike ring) and the old-town lanes carry the busiest bicycle traffic.
    for (const e of list) { if (!(e.flags & BIKE) || e.flags & HIDDEN || e.flags & PERMIT || e.L < 12) continue; const m = e.p.length >> 2 << 1, rx = e.p[m] - f.x, rz = e.p[m+1] - f.z, d = Math.hypot(rx, rz); if (d > maxD) continue;
      let w = e.L * ((e.flags & CAR) ? (e.flags & OLD ? (e.k <= 3 ? 3.4 : 1.0) : e.k >= 8 ? 3.2 : e.k >= 6 ? 1.5 : .7) : 1.8); if (e.L < 20) w *= .5; if (d < 150) w *= 1.2; if (shift) { const a = d ? (rx * fx + rz * fz) / d : 0; w *= 1 + (a > 0 ? 1.5 * a : .4 * a) * mv; } bsum += w; bc.push(e, bsum); }
    this.bikeWsum = bsum;
    if (this.ring) { const C = this.ring.cand; C.length = 0; let k = 0; for (const e of list) if (this.ringEdge(e) && e.L > 3 && !(e.flags & HIDDEN)) { const m = e.p.length >> 2 << 1; if (Math.hypot(e.p[m] - f.x, e.p[m+1] - f.z) < R + 20) { k += e.L; C.push(e, k); } } this.ring.sum = k; }
    // Follow the actual road ahead from the nearest carriageway, choosing the straightest way at each junction: its
    // far part is the corridor where new vehicles are placed out of sight before the viewer reaches them.
    const set = this.corridorSet; set.clear(); let ccsum = 0;
    if (shift) {
      const rl = G.near(f.x, f.z, 35, this.routeTmp); let be = null, bd = 35, bs = 0, btx = 0, btz = 0;
      for (let ri = 0; ri < rl.length; ri++) { const e = rl[ri]; if (!(e.flags & CAR) || e.flags & HIDDEN || e.L < 9) continue; const p = e.p, n = p.length / 2; let acc = 0;
        for (let i = 1; i < n; i++) { const ax = p[2*i-2], az = p[2*i-1], bx = p[2*i], bz = p[2*i+1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, u = clamp(((f.x - ax) * dx + (f.z - az) * dz) / (l * l), 0, 1), d = Math.hypot(f.x - ax - dx * u, f.z - az - dz * u); if (d < bd) { bd = d; be = e; bs = acc + l * u; btx = dx / l; btz = dz / l; } acc += l; } }
      if (be) {
        let forward = btx * fx + btz * fz >= 0, cur = be, curNode = forward ? be.b : be.a, total = forward ? Math.max(0, be.L - bs) : Math.min(be.L, bs), hx = fx, hz = fz, steps = 0;
        const add = (edge, endDist) => { set.add(edge); if (endDist > 420 && endDist < reach + 25) { let w = (DENS[edge.k] * edge.L * Math.max(1, edge.lf + edge.lb) * roadBias(edge.k) + 1) * 1.5; if (edge.flags & PERMIT) w *= 1.5; else if (edge.flags & OLD) w *= edge.k > 3 ? 1 : 1.4; ccsum += w; cc.push(edge, ccsum); } };
        add(be, total);
        while (total < 660 && steps++ < 12) {
          let next = null, bestDot = -2, nhx = 0, nhz = 0;
          for (let qi = 0; qi < curNode.es.length; qi++) { const q = curNode.es[qi]; if (!(q.flags & CAR) || q.flags & HIDDEN || q.L < 8 || q === cur) continue; const h = G.heading(q, curNode), d = h[0] * hx + h[1] * hz; if (d > bestDot) { bestDot = d; next = q; nhx = h[0]; nhz = h[1]; } }
          if (!next || bestDot < -.35) break;
          total += next.L; add(next, total); hx = nhx; hz = nhz;
          // continue from the far end of next in the direction away from curNode
          curNode = next.a === curNode ? (next.b === next.a ? next.a : next.b) : next.a; cur = next;
        }
      }
    }
    this.corridorSum = ccsum;
  }
  pickCand(list, sum) { let r = Math.random() * sum, a = 0, b = list.length / 2 - 1; while (a < b) { const m = (a + b) >> 1; list[2*m+1] < r ? a = m + 1 : b = m; } return list[2*a]; }
  spawn(any, wantBike = false, onlyCar = false, nearRange = 0, aheadOnly = false) {
    const f = this.ctx.focus, sp = this.speed, fx = this.fx, fz = this.fz, attempts = nearRange ? 28 : (this.moving > .15 ? (aheadOnly ? 14 : 8) : 4);
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt && performance.now() > this.deadline) return null;
      let e = null;
      if (wantBike) { if (!this.bikeCand?.length || !this.bikeWsum) return null; e = this.pickCand(this.bikeCand, this.bikeWsum); }
      else if (nearRange) { if (!this.localCand?.length || !this.localSum) return null; e = this.pickCand(this.localCand, this.localSum); }
      else if (aheadOnly || (this.moving > .15 && this.corridorSum > 0 && Math.random() < .65)) { if (!this.corridorCand.length || !this.corridorSum) { if (aheadOnly) return null; e = this.cand.length && this.candW ? this.pickCand(this.cand, this.candW) : null; } else e = this.pickCand(this.corridorCand, this.corridorSum); }
      else { if (!this.cand.length || !this.candW) return null; e = this.pickCand(this.cand, this.candW); }
      if (!e || e.L < 9 || e.flags & HIDDEN) continue;
      // Spread the few vehicles over many stretches: a single edge does not take more than its length can hold.
      { let here = 0; const cs = this.cars; for (let ci = 0; ci < cs.length; ci++) { const q0 = cs[ci].q[0]; if (q0 && q0.e === e) here++; } if (here >= Math.max(2, (e.L / 55) | 0)) continue; }
      if (nearRange) { const m = e.p.length >> 2 << 1; if (Math.hypot(e.p[m] - f.x, e.p[m+1] - f.z) > nearRange + 60) continue; }
      const G = this.graph, x = Math.random(), old = e.flags & OLD, hour = this.ctx.time, night = hour > 21 || hour < 6; let type, taxi = false, box = false;
      if (wantBike || (!onlyCar && !(e.flags & CAR))) type = Math.random() < .28 ? T.ebike : T.bike; else if (!onlyCar && (e.flags & BIKE) && x < (night ? .22 : old ? .5 : e.k >= 8 ? .34 : .22)) type = Math.random() < .28 ? T.ebike : T.bike;
      else { const y = Math.random(), permit = e.flags & PERMIT; if (y < (old ? .22 : .05) || (permit && y < .3)) { taxi = true; type = Math.random() < .5 ? T.estate : T.saloon; } else if (y < (old ? .45 : .2)) type = T.scooter; else if (y < (old ? .48 : .25)) type = T.moto; else if (y < (old ? .58 : .33) + (hour >= 6 && hour < 11 ? .10 : 0)) type = T.van; else if (y < .37 && !old && e.k > 6 && !night && !permit) type = T.lorry; else { const z = Math.random(); type = z < .2 ? T.mini : z < .55 ? T.hatch : z < .68 ? T.saloon : z < .8 ? T.estate : z < .982 ? T.suv : T.ferraresi; } }
      if ((type === T.bike || type === T.scooter) && Math.random() < (hour > 11.5 && hour < 14.5 || hour > 18.5 && hour < 22.5 ? .3 : .07)) box = true;
      const dir = e.lf && (!e.lb || Math.random() < e.lf / (e.lf + e.lb)) ? 1 : -1, n = G.count(e, dir); if (!n || this.isShut(e, dir)) continue; const p = G.lane(e, dir, Math.floor(Math.random() * n), type === T.bike || type === T.ebike), s = 4 + Math.random() * Math.max(0, p.L - 6); if (p.L < 7) continue; p.at(s, o1); const X = o1.x, Z = o1.z, rx = X - f.x, rz = Z - f.z, D = Math.hypot(rx, rz);
      if (nearRange) { if (D < 32 || D > nearRange) continue; }
      else {
        // Ahead of a moving viewer the reach extends beyond the normal ring, but only where nothing can pop into sight:
        // behind buildings or bends, or past the distance at which seen() says a new thing cannot be noticed.
        // Even after a jump (any) a new vehicle is never placed where the viewer could notice it appearing.
        const along = sp > 1 ? rx * fx + rz * fz : 0, limit = !any && along > 8 && sp > 1 ? this.reach : this.radius;
        if (D > limit || D < (any ? 9 : 18)) continue;
      }
      // A legal, free spot: not inside buildings/porticoes, not against walls or fixed posts (lib/geo.js), with space around.
      const t = TYPES[type], geo = this.ctx.geo; if (geo.inBuilding(X, Z) || !geo.free(X, Z, t.hw + .25)) continue;
      const nl = this.ctx.movers.near(X, Z, 30, near); let blocked = false; for (let ni = 0; ni < nl.length; ni++) { const m = nl[ni]; if (Math.hypot(m.x - X, m.z - Z) < m.hl + t.hl + (Math.abs(-Math.sin(m.yaw)*o1.dx - Math.cos(m.yaw)*o1.dz) > .7 && Math.abs((m.x-X)*o1.dz - (m.z-Z)*o1.dx) > 2.6 ? -9 : 4 + p.v * .35)) { blocked = true; break; } } if (blocked || this.seen(X, Z)) continue;      // (the line of sight is the dearest test: only for a spot that would do)
      const v = this.make(type, X, Z, 0); if (taxi) { v.taxi = true; v.col = TAXI_WHITE; } if (type === T.ebike) { v.ebike = true; v.col = RIDEBOLO; v.battery = 22 + Math.random() * 58; } v.box = box; this.follow(v, p, s); this.dress(v); v.v = Math.min(p.v, 9) * .7; if (type === T.bike) v.v = 3; else if (type === T.ebike) v.v = 4.2; v.tick = v.id % 5; this.cars.push(v); this.reg(v, !(e.flags & HIDDEN)); this.sync(v); this.think(v, .08); if (v.a < -2.5) v.v *= .3; if (this.seen(X, Z)) this.stats.spawnedInView++; this.stats.spawned++; return v;
    }
    return null;
  }
  // A pretend car of the far traffic (lib/far-traffic.js) that has come near becomes a real one where it stands: edge `id`,
  // direction, lane, and its looks if it was real before (type 255: chosen here). Null where it cannot be put.
  adopt(id, x, z, dir, lane, speed, type, r, look) {
    const G = this.graph, e = G.edges.get(id); if (!e || !(e.flags & CAR) || e.flags & HIDDEN || this.isShut(e, dir) || this.cars.length - this.metrics.riders >= this.target + 8) return null;
    const n = G.count(e, dir); if (!n) return null; const p = G.lane(e, dir, Math.min(lane, n - 1)), s = p.project(x, z); p.at(s, o1); if (Math.hypot(o1.x - x, o1.z - z) > .8) return null;      // (in the gap a lane leaves at a junction: not yet)
    if (type === 255) type = r < .19 ? T.mini : r < .55 ? T.hatch : r < .66 ? T.saloon : r < .79 ? T.estate : r < .96 ? T.suv : T.van;
    const t = TYPES[type], front = s + t.wb / 2, X = o1.x, Z = o1.z; if (front > p.L) return null; if (this.ctx.geo.inBuilding(X, Z) || !this.ctx.geo.free(X, Z, t.hw + .25)) return null;
    const nl = this.ctx.movers.near(X, Z, 16, near); for (let i = 0; i < nl.length; i++) { const m = nl[i]; if (Math.hypot(m.x - X, m.z - Z) < m.hl + t.hl + 1.5) return null; }
    const v = this.make(type, X, Z, 0, r); if (look?.col) v.col = look.col; if (look?.taxi) v.taxi = true; if (look?.paint) v.paint = look.paint; this.follow(v, p, front);      // (follow takes where the front axle is)
    if (look?.model && this.ctx.carModels?.ready.has(look.model)) { v.model = look.model; v.hw = v.m.hw = MODELS[v.model].width / 2; v.hl = v.m.hl = MODELS[v.model].length / 2; } else this.dress(v);
    v.v = Math.min(p.v, speed); v.tick = v.id % 5; this.cars.push(v); this.reg(v, true); this.sync(v); this.think(v, .08); this.stats.adopted++; return v;      // (in sight on purpose: not one of spawnedInView)
  }
  // a bus is held up by this one: it goes as soon as nobody looks (lib as in `idle` above), never while it is seen
  makeWay(v) { if (v && !v.mode && v.q?.length) v.stuck = Math.max(v.stuck, 21); }
  kill(v) { this.release(v); for (const p of v.q) this.leavePath(v, p); this.reg(v, false); v.dead = true; const i = this.cars.indexOf(v); if (i >= 0) { this.cars[i] = this.cars[this.cars.length-1]; this.cars.length--; } this.stats.removed++; }
  take(v) { v.man = null; this.release(v); for (const p of v.q) this.leavePath(v, p); v.q.length = 0; const i = this.cars.indexOf(v); if (i >= 0) { this.cars[i] = this.cars[this.cars.length-1]; this.cars.length--; } }  // the player drives it now
  populate(dt) {
    const f = this.ctx.focus, jump = Math.hypot(f.x - this.px, f.z - this.pz), high = this.ctx.mode === 'fly' && this.ctx.camera.position.y > 1300;
    { // viewer motion, smoothed from the focus (the same on foot, in a car or in a bus)
      const dx = f.x - this.mx, dz = f.z - this.mz, md = Math.hypot(dx, dz);
      if (this.mx === 1e9 || md > 60 || !(dt > 0)) { this.mvx = 0; this.mvz = 0; }
      else { const k = Math.min(1, dt * 3); this.mvx += (clamp(dx / dt, -45, 45) - this.mvx) * k; this.mvz += (clamp(dz / dt, -45, 45) - this.mvz) * k; }
      this.mx = f.x; this.mz = f.z; let sp = Math.hypot(this.mvx, this.mvz); if (sp < .8) sp = 0; else if (sp > 45) { this.mvx *= 45 / sp; this.mvz *= 45 / sp; sp = 45; }
      this.speed = sp; this.moving = Math.min(1, sp / 6); if (sp) { this.fx = this.mvx / sp; this.fz = this.mvz / sp; }
    }
    const turn = this.speed > 2 && this.sfx * this.fx + this.sfz * this.fz < .55;
    if (jump > 40 || turn || this.ver !== this.graph.version || this.lastR !== this.radius) { this.lastR = this.radius; this.survey(); }
    if ((this.spawnT += dt) < .12 && jump < 150) return; this.spawnT = 0; const any = jump > 150 || this.fresh > 0; if (jump > 150) this.fresh = 12; else if (this.fresh > 0) this.fresh--;
    const dens = trafficMult(this.ctx);
    { const q = this.ctx.quality, hl = hourLevel(this.ctx.time), raw = Math.round(this.nearW * hl * this.level * (q < 1 ? .6 : 1)), base = Math.round((q > 1 ? 52 : q ? 30 : 11) * Math.max(.25, hl));
      // A very dense junction (the station, a boulevard interchange) gets a little more than the ordinary target, not a flood:
      // the raw weight is capped at 1.3x the base before the density multiplier, so the lighter scale stays light everywhere.
      const want = Math.max(Math.min(raw, Math.round(base * 1.3)), base);
      this.target = high ? 0 : Math.max(Math.round(Math.min((this.max[q] ?? 60) * Math.max(1, hl), want) * dens), carsMin(this.ctx)); }   // never completely empty: the T zone and the old town get their share of cars; the menu density scales them all, with a floor so the player's streets are never deserted
    if (this.cars.length > 20) { let n = 0; const cs = this.cars; for (let i = 0; i < cs.length; i++) { const v = cs[i]; if (v.wait > 15 || v.stuck > 12) n++; } this.jam += (n / this.cars.length - this.jam) * .02; this.target = Math.round(this.target * clamp(1.15 - this.jam * 2.5, .5, 1)); }      // when the junctions are full, fewer new cars arrive
    const cs = this.cars; for (let i = 0; i < cs.length; i++) { const v = cs[i]; if (this.dressable(v) && !this.seen(v.x, v.z)) this.dress(v); }      // those that came before the models had loaded change out of sight
    const R = this.radius, spd = this.speed, fx = this.fx, fz = this.fz;
    let bikes = 0, riders = 0, ahead = 0, close = 0, corridor = 0;
    for (let i = 0; i < cs.length; i++) { const v = cs[i]; if (v.onRing) riders++; else if (v.t.kind === 'bike') bikes++; if (!v.onRing && v.t.kind !== 'bike') { const rx = v.x - f.x, rz = v.z - f.z, d2 = rx * rx + rz * rz; if (d2 < 14400) close++; if (spd > 1.5) { const along = rx * fx + rz * fz; if (d2 < 32400 && along > 15) ahead++; if (along > 40 && v.q.length && this.corridorSet.has(v.q[0].e)) corridor++; } } }
    // Many more bicycles: a share of the moving vehicles, concentrated on the bike lanes and the ring boulevards.
    const centre = Math.hypot(f.x, f.z) < 1150;
    this.bikeTarget = high ? 0 : Math.max(0, Math.round(this.target * (this.ctx.quality > 1 ? .4 : this.ctx.quality ? .32 : .2)) + (centre ? Math.round((this.ctx.quality > 1 ? 16 : this.ctx.quality ? 9 : 4) * Math.min(1, dens)) : 0));
    // One rider every 11 m of ring by day (both ways together), about half as many in the evening, never fewer than one every 30 m
    { const q = this.ctx.quality, h = this.ctx.time; this.ringTarget = high || !this.ring ? 0 : Math.round(Math.min(RING_MAX[q] ?? 34, Math.round(this.ring.sum / 11 * clamp(hourLevel(h) * 1.15, .36, 1) * (q < 1 ? .4 : q < 2 ? .65 : 1))) * dens); }
    const keepAhead = this.keepAhead, fast = spd > 1.5, nearLimit = Math.max(140, R * .62);
    // While driving, reserve a quota of motor vehicles for the road corridor ahead (see survey's corridorCand): they
    // come from out of sight and become the traffic one actually meets, instead of hidden side streets behind.
    const goal = high || spd < 3 || !this.corridorSum ? 0 : Math.min(32, Math.round(localCars(this.ctx) * 2.5)); this.corridorGoal = goal;
    // one at a time leaves unnoticed; many more than wanted (the traffic was just set lower) go in a few seconds
    let spares = Math.max(1, Math.min(4, Math.ceil((this.cars.length - riders - this.target) / 6)));
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const v = this.cars[i], rx = v.x - f.x, rz = v.z - f.z, d = Math.hypot(rx, rz);
      const along = fast ? rx * fx + rz * fz : 0, aheadNow = fast && along > 8, inCorr = fast && along > 8 && v.q.length > 0 && this.corridorSet.has(v.q[0].e);
      const idle = (v.stuck > 20 || v.over || v.lost || v.wait > 45 || v.blk > 12), spare = v.onRing ? riders > this.ringTarget + 5 && d > 60 : this.cars.length - riders > this.target + 4 && d > 60 && !inCorr && !(v.t.kind === 'bike' && bikes <= this.bikeTarget);
      // A healthy car inside its guaranteed retention radius never needs a visibility test.
      // seen() samples buildings along the entire line of sight, so defer it until it can affect the decision.
      const maxLimit = inCorr ? keepAhead : R + 170;
      if (!(high && d > 0) && d <= R && (aheadNow || !fast || d <= nearLimit) && d <= maxLimit && !idle && !spare) continue;
      const seen = this.seen(v.x, v.z);
      const limit = aheadNow ? maxLimit : (fast && !seen ? nearLimit : R + 170);
      const gone = (high && d > 0) || d > limit || (d > R && !seen && !(inCorr && d <= keepAhead));
      if (gone || ((idle || spare) && !seen)) { if (idle) this.stats.stuck++; if (v.onRing) riders--; else if (v.t.kind === 'bike') bikes--; if (gone && this.far?.take(v, d)) this.stats.handed++; else if (gone && seen) this.stats.despawnedInView++; this.kill(v); if (!gone && --spares <= 0) break; }  }
    const left = this.dropped; if (left) for (let i = left.length - 1; i >= 0; i--) { const v = left[i]; if (v.left && Math.hypot(v.x - f.x, v.z - f.z) > R && !this.seen(v.x, v.z)) { this.reg(v, false); left.splice(i, 1); } }
    // What is missing is only noted down here: fill() makes it a few at a time, within a time budget each frame.
    let q = this.todo; if (!q) q = this.todo = { busy: false, any: false, goal: 0, cars: 0, ring: 0, bikes: 0, local: 0, riders: 0, nBikes: 0, close: 0, corridor: 0, cor: 0 };
    if (!q.busy || jump > 150) { q.busy = true; q.any = any; q.cor = goal && corridor < goal ? Math.min(2, goal - corridor) : 0; q.cars = any ? 30 : this.moving > .2 ? 8 : 5; q.ring = any ? 40 : 6; q.bikes = any ? 10 : 4; q.local = high ? 0 : any ? 6 : 2; }
    q.goal = goal; q.riders = riders; q.nBikes = bikes; q.close = close; q.corridor = corridor;
    const M = this.metrics; M.cars = this.cars.length; M.riders = riders; M.bikes = bikes; M.ahead = ahead; M.corridor = corridor; M.corridorGoal = goal; M.close = close; M.target = this.target; M.spawned = this.stats.spawned; M.removed = this.stats.removed; M.speed = spd; M.moving = this.moving;
  }
  fill() {
    const q = this.todo; if (!q?.busy) return;
    const before = this.cars.length; this.deadline = performance.now() + (q.any ? 3 : 1);      // just after a jump the streets fill faster
    do {
      if (q.cor > 0 && q.corridor < q.goal && this.cars.length - q.riders < this.target + q.goal + 8) { q.cor--; if (this.spawn(false, false, true, 0, true)) q.corridor++; }
      else if (q.cars > 0 && this.cars.length - q.riders < this.target) { q.cars--; this.spawn(q.any, false, true); }
      else if (q.ring > 0 && q.riders < this.ringTarget) { q.ring--; if (this.spawnRing(q.any)) q.riders++; }
      else if (q.bikes > 0 && q.nBikes < this.bikeTarget && this.cars.length - q.riders < this.target + 8) { q.bikes--; if (this.spawn(q.any, true)) q.nBikes++; }   // bikes come after cars, so a small target never ends up all bicycles
      // Some traffic always in the streets around the player, even at night, with low density, or in quiet quarters
      else if (q.local > 0 && q.close < localCars(this.ctx)) { q.local--; if (this.spawn(false, false, true, 120)) q.close++; }
      else q.busy = false;
    } while (q.busy && performance.now() < this.deadline);
    this.deadline = Infinity;
    const born = this.cars.length - before, M = this.metrics; M.cars = this.cars.length; M.spawned = this.stats.spawned; M.spawnedNow = born;
    if (born && this.ctx.perf?.mark) this.ctx.perf.mark('spawn', born);
  }
  step(dt) {
    this.now += dt; this.frame++; const D = this.driving; if (!D?.steps) this.ctx.vehicles?.advance(this, dt); if (D) D.steps = false; const P = this.ctx.player; this.onFoot = this.ctx.mode === 'walk' && !this.ctx.driver; if (this.onFoot) { const F = this.foot; F.vx = dt ? clamp((P.x - F.x) / dt, -9, 9) : 0; F.vz = dt ? clamp((P.z - F.z) / dt, -9, 9) : 0; F.x = P.x; F.z = P.z; F.yaw = P.yaw; }
    this.populate(dt); this.fill(); this.bolting = 0; for (let i = 0; i < this.cars.length; i++) if (this.cars[i].man?.phase === 'flee') this.bolting++; this.dtAvg += (dt - this.dtAvg) * .08; const n = this.dtAvg > .028 ? 2 : 4, f = this.ctx.focus, e = this.ctx.camera.matrixWorld.elements, cx = this.ctx.camera.position.x, cz = this.ctx.camera.position.z, high = this.ctx.mode === 'fly';
    const S = this.solid; S.length = 0; for (let i = 0; i < this.cars.length; i++) { const v = this.cars[i]; if (v.mode === 1) S.push(v); } if (this.dropped) for (let i = 0; i < this.dropped.length; i++) { const v = this.dropped[i]; if (v.mode) S.push(v); }
    // Far off, drivers make up their minds less often; far off and behind the viewer (or a long way ahead), they also move every other frame
    for (let i = this.cars.length - 1; i >= 0; i--) { const v = this.cars[i]; if (v.mode === 1) { this.slide(v, dt); continue; }
      const dx = v.x - cx, dz = v.z - cz, d = Math.hypot(v.x - f.x, v.z - f.z), unseen = !high && d > 60 && -e[8]*dx - e[10]*dz < .4 * Math.hypot(dx, dz), slow = unseen || d > 140, m = n * (unseen ? 3 : d > 200 ? 3 : d > 110 ? 2 : 1);
      v.dtT += dt; v.owed = (v.owed || 0) + dt; if (slow && v.age > .1 && (this.frame + v.tick) & 1) continue;
      if (v.man) { this.drive(v, v.owed < .1 ? v.owed : .1); v.owed = 0; v.dtT = 0; continue; }
      if ((this.frame + v.tick) % m === 0 || v.age === 0) { this.think(v, v.dtT); v.dtT = 0; if (v.man || v.dead || v.mode) continue; } this.move(v, v.owed < .1 ? v.owed : .1); v.owed = 0; }
  }
}
Object.assign(Traffic.prototype, react, pilot, flee);
// The reason a driver yielded, built only when somebody reads it (keeping a string per junction check would allocate every frame).
const DENY_KIND = ['', 'g', 'p', 'w'];
Object.defineProperty(Traffic.prototype, 'deny', { get() { const k = this._denyKind; return k ? DENY_KIND[k] + this._denyId : undefined; } });
const i0turn = v => v.q.length > 1 && (v.q[0].node || v.q[0].L - v.s < 30), c0 = v => !!v.q[0].node;
