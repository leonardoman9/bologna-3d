import { local as deckLocal, BRIDGE } from './bridge-plan.js';
import { local as spanLocal, BRIDGE as SPAN } from './stalingrado-plan.js';
import { local as gateLocal } from './portaeuropa-plan.js';
import { trench } from './binari-plan.js';
// The road network: loads data/graph files on demand and joins them at shared node ids, so a car never notices a
// file border. Lanes and the curves across junctions ("paths") are built the first time somebody uses them.
export const CAR = 1, BIKE = 2, ROUND = 4, HIDDEN = 8, OLD = 16, PERMIT = 32, LINK = 64;
const FILE = 1000;
let pathId = 0;

// A path is a polyline with distances along it. `lim` lists the bends that need less than the normal speed.
export class Path {
  constructor(pts, e, dir, lane, v) {
    const n = pts.length / 2; this.id = ++pathId; this.n = n; this.x = new Float32Array(n); this.z = new Float32Array(n); this.s = new Float32Array(n);
    for (let i = 0, L = 0; i < n; i++) { this.x[i] = pts[2*i]; this.z[i] = pts[2*i+1]; if (i) L += Math.hypot(this.x[i]-this.x[i-1], this.z[i]-this.z[i-1]); this.s[i] = L; }
    this.L = Math.max(this.s[n-1], .01); this.e = e; this.dir = dir; this.lane = lane; this.v = v; this.node = null; this.from = this.to = null; this.next = null; this.sig = null; this.cr = null; this.yield = 0; this.turn = 0; this.lim = [];
    for (let i = 1; i < n - 1; i++) { const a = Math.atan2(this.x[i]-this.x[i-1], this.z[i]-this.z[i-1]), b = Math.atan2(this.x[i+1]-this.x[i], this.z[i+1]-this.z[i]); let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d; if (d < .06) continue;
      const w = Math.sqrt(2.7 * Math.max(2.2, Math.min(16, (this.s[i+1] - this.s[i-1]) / 2) / d)); if (w < v) this.lim.push(this.s[i], w); }
  }
  // position and direction at distance s; before the start and after the end it runs straight on
  at(s, o) { const S = this.s; let a = 0, b = this.n - 1; while (b - a > 1) { const m = (a + b) >> 1; S[m] <= s ? a = m : b = m; } const l = S[b] - S[a] || 1, u = (s - S[a]) / l, dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a]; o.x = this.x[a] + dx * u; o.z = this.z[a] + dz * u; o.dx = dx / l; o.dz = dz / l; return o; }
  // distance along the path of the point closest to (x, z)
  project(x, z) { let best = 1e9, r = 0; for (let i = 1; i < this.n; i++) { const dx = this.x[i]-this.x[i-1], dz = this.z[i]-this.z[i-1], l = dx*dx+dz*dz || 1, u = Math.max(0, Math.min(1, ((x-this.x[i-1])*dx+(z-this.z[i-1])*dz)/l)), d = (x-this.x[i-1]-u*dx)**2 + (z-this.z[i-1]-u*dz)**2; if (d < best) { best = d; r = this.s[i-1] + u * (this.s[i] - this.s[i-1]); } } return r; }
}

export class Graph {
  constructor(ctx) { this.ctx = ctx; this.files = new Map(); this.exists = null; this.nodes = new Map(); this.edges = new Map(); this.clusters = new Map(); this.pedX = []; this.parked = new Map(); this.version = 0; this.cell = new Map(); }
  async init() { this.exists = new Set(await this.ctx.json('graph/index')); }
  load(k) {
    if (!this.exists.has(k) || this.files.has(k)) return this.files.get(k);
    const p = this.ctx.json('graph/' + k).then(d => { this.add(k, d); }).catch(e => { console.warn('roads', k, e.message); setTimeout(() => this.files.delete(k), 4000); });
    this.files.set(k, p); return p;
  }
  ensure(x, z, r = 420) { const l = []; for (let i = Math.floor((x-r)/FILE); i <= Math.floor((x+r)/FILE); i++) for (let j = Math.floor((z-r)/FILE); j <= Math.floor((z+r)/FILE); j++) { const p = this.load(i + '_' + j); if (p) l.push(p); } return Promise.all(l); }
  add(k, d) {
    for (const [id, x, z, car] of d.n) if (!this.nodes.has(id)) this.nodes.set(id, { id, x: x/10, z: z/10, car, es: [], hub: null, trim: new Map(), turns: new Map() });
    for (const [id, x, z, n] of d.g) if (!this.clusters.has(id)) this.clusters.set(id, { id, x: x/10, z: z/10, n, seed: (id * 37) % 60 });
    for (const x of d.x) this.pedX.push({ x: x[0]/10, z: x[1]/10, c: this.clusters.get(x[2]), g: x[3] });
    // no traffic and no parked car over the open ramps of the Kiss&Ride (lib/binari-plan.js): the street stops there
    const cut = p => { for (let i = 2; i < p.length; i += 2) { const N = Math.ceil(Math.hypot(p[i] - p[i-2], p[i+1] - p[i-1]) / 30) || 1; for (let q = 0; q <= N; q++) if (trench((p[i-2] + (p[i] - p[i-2]) * q / N) / 10, (p[i-1] + (p[i+1] - p[i-1]) * q / N) / 10)) return true; } return false; };
    for (const [id, a, b, cls, flags, lf, lb, v, w, pl, pr, ya, yb, p, cr, sg] of d.e) {
      if (cut(p)) continue;
      const e = { id, a: this.nodes.get(a), b: this.nodes.get(b), k: cls, flags, lf, lb, v: v / 3.6, w: w/10, pl: pl/10, pr: pr/10, ya, yb, p: p.map(q => q / 10), cr: cr.map(q => q / 10), sig: [], L: 0, lanes: new Map(), cars: 0 };
      for (let i = 0; i < sg.length; i += 4) e.sig.push({ s: sg[i]/10, d: sg[i+1], c: this.clusters.get(sg[i+2]), g: sg[i+3], e });
      // OSM puts bridges on layer 1 and the builder hides whatever is above ground together with the tunnels. The Matteotti
      // and Stalingrado bridges are really modelled: what runs on its deck is in the open, so its traffic is seen, collides and can be joined
      // Via Stalingrado under Porta Europa is tagged as a tunnel, but it is level and open at both ends
      if (e.flags & HIDDEN && (onDeck(e.p) || onSpan(e.p) || underGate(e.p))) e.flags &= ~HIDDEN;
      for (let i = 2; i < e.p.length; i += 2) e.L += Math.hypot(e.p[i]-e.p[i-2], e.p[i+1]-e.p[i-1]);
      e.a.es.push(e); if (e.b !== e.a) e.b.es.push(e); e.a.trim.clear(); e.b.trim.clear(); e.a.turns.clear(); e.b.turns.clear();
      this.edges.set(id, e);
      const done = new Set(); for (let i = 2; i < e.p.length; i += 2) { const N = Math.ceil(Math.hypot(e.p[i]-e.p[i-2], e.p[i+1]-e.p[i-1]) / 30) || 1; for (let q = 0; q <= N; q++) { const x = e.p[i-2] + (e.p[i]-e.p[i-2]) * q / N, z = e.p[i-1] + (e.p[i+1]-e.p[i-1]) * q / N, c = Math.floor(x/100)*8192 + Math.floor(z/100); if (!done.has(c)) { done.add(c); (this.cell.get(c) || this.cell.set(c, []).get(c)).push(e); } } }
    }
    // parked vehicles in 100 m cells
    for (let i = 0; i < d.p.length; i += 3) { const x = d.p[i]/10, z = d.p[i+1]/10; if (trench(x, z, 1)) continue; const c = Math.floor(x/100)*8192 + Math.floor(z/100); (this.parked.get(c) || this.parked.set(c, []).get(c)).push({ x, z, yaw: (d.p[i+2] % 360) * Math.PI / 180, cat: Math.floor(d.p[i+2] / 360), v: null, gone: false }); }
    this.version++;
  }
  // edges that may come within r of a point (each once)
  near(x, z, r, out = []) {
    out.length = 0;
    const i0 = Math.floor((x-r)/100), i1 = Math.floor((x+r)/100);
    const j0 = Math.floor((z-r)/100), j1 = Math.floor((z+r)/100);
    // Large population surveys touch hundreds of roads, often in several cells.
    // Keep the cheaper linear search for small collision queries.
    const seen = (i1-i0+1)*(j1-j0+1) >= 16 ? new Set() : null;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = this.cell.get(i*8192+j);
      if (!l) continue;
      for (const e of l) {
        if (seen) { if (seen.has(e)) continue; seen.add(e); }
        else if (out.includes(e)) continue;
        out.push(e);
      }
    }
    return out;
  }
  // where a lane stops short of a junction, so the turn has room
  trim(n, e) {
    let t = n.trim.get(e); if (t !== undefined) return t; t = n.es.length > 2 ? 1 : .6;
    const bike = !(e.flags & CAR), far = e.a === n ? e.b : e.a; if (n.car > 2 || (bike && n.car)) { const d = this.heading(e, n); for (const o of n.es) { if (o === e || !(o.flags & CAR)) continue; const h = this.heading(o, n), dot = d[0]*h[0] + d[1]*h[1]; if (Math.abs(dot) > .92) { if (dot > 0) t = Math.max(t, 5); continue; } t = Math.max(t, (o.w / 2 + 1.6) / Math.max(.45, Math.sqrt(1 - dot*dot))); } }
    t = Math.min(t, 11, e.L * (bike && far.es.length < 3 ? .75 : .36)); n.trim.set(e, t); return t;
  }
  heading(e, n) { const p = e.p, m = p.length, f = e.a === n; let i = f ? 2 : m - 4; const x0 = f ? p[0] : p[m-2], z0 = f ? p[1] : p[m-1]; while (Math.hypot(p[i]-x0, p[i+1]-z0) < 4 && (f ? i + 2 < m : i > 0)) i += f ? 2 : -2; const l = Math.hypot(p[i]-x0, p[i+1]-z0) || 1; return [(p[i]-x0)/l, (p[i+1]-z0)/l]; }   // pointing away from the node
  count(e, dir) { return dir > 0 ? e.lf : e.lb; }
  // Lane i (0 = leftmost) of an edge in one direction. Bikes keep to the right-hand edge of the outer lane.
  // How far to the side bicycles may keep on a lane of their own: less where the map draws it along a wall
  clear(e, dir, off) { const G = this.ctx.geo; if (!off || !G?.inBuilding || e.flags & HIDDEN) return off;
    for (const o of [off, off / 2]) { let ok = true; for (let i = 2; ok && i < e.p.length; i += 2) { const dx = e.p[i] - e.p[i-2], dz = e.p[i+1] - e.p[i-1], L = Math.hypot(dx, dz) || 1, N = Math.ceil(L / 1.5); for (let q = 0; ok && q <= N; q++) { const x = e.p[i-2] + dx * q / N, z = e.p[i-1] + dz * q / N, m = (o + .35) * dir / L; if (G.inBuilding(x - dz * m, z + dx * m) && !G.inBuilding(x, z)) ok = false; } } if (ok) return o; }
    return 0; }
  lane(e, dir, i, bike = false) {
    const n = this.count(e, dir), key = (dir > 0 ? 0 : 64) + (bike ? 32 : i); let q = e.lanes.get(key); if (q) return q;
    const room = e.w - e.pl - e.pr, all = Math.max(1, e.lf + e.lb), lw = Math.min(3.5, room / all), mid = (e.pl - e.pr) / 2 * dir;      // right is positive, seen in driving direction
    let off; if (!(e.flags & CAR)) off = this.clear(e, dir, (e.lf && e.lb) || e.w > 3 ? Math.max(.52, Math.min(.8, e.w / 4)) : 0);
    else { off = e.lb ? mid + (i + .5) * lw + (e.lf - e.lb) * dir * -lw / 2 : mid + (i + .5 - n / 2) * lw; if (bike) off = Math.min(mid + room / 2 - .55, (e.lb ? mid + (n - .5) * lw + (e.lf - e.lb) * dir * -lw / 2 : mid + (n / 2 - .5) * lw) + Math.max(.35, lw / 2 - .5)); if (bike && dir < 0 && !e.lb) off = mid + room / 2 - .5; }
    const src = e.p, m = src.length / 2, P = []; for (let j = 0; j < m; j++) { const k = dir > 0 ? j : m - 1 - j; P.push(src[2*k], src[2*k+1]); }
    const O = []; for (let j = 0; j < m; j++) { const a = Math.max(0, j-1), b = Math.min(m-1, j+1); let nx = 0, nz = 0, c = 0;
      for (const [u, w] of [[a, j], [j, b]]) { if (u === w) continue; const dx = P[2*w]-P[2*u], dz = P[2*w+1]-P[2*u+1], l = Math.hypot(dx, dz) || 1; nx += -dz / l; nz += dx / l; c++; } const l = Math.hypot(nx, nz) || 1, k = Math.min(1.35, c / l); O.push(P[2*j] + nx / l * off * k, P[2*j+1] + nz / l * off * k); }
    const A = dir > 0 ? e.a : e.b, B = dir > 0 ? e.b : e.a, t0 = this.trim(A, e), t1 = this.trim(B, e);
    q = new Path(cut(O, t0, t1), e, dir, i, Math.min(e.v, bike ? 5.5 : 99)); q.from = A; q.to = B; q.bike = bike; q.lw = lw; q.off = off; q.rank = e.flags & ROUND ? 20 : e.flags & CAR ? e.k - (e.flags & LINK ? .5 : 0) : 0; q.yield = dir > 0 ? e.yb : e.ya;
    for (const s of e.sig) if (s.d === dir || (bike && !e.lb && dir < 0)) { const at = Math.min(q.L - .3, Math.max(.5, (dir > 0 ? s.s : e.L - s.s) - t0 - 1)); if (!q.sig || at > q.sig.at) q.sig = { at, c: s.c, g: s.g }; }
    if (e.cr.length) q.cr = e.cr.map(s => (dir > 0 ? s : e.L - s) - t0).filter(s => s > -1 && s < q.L + 2).sort((a, b) => a - b);
    e.lanes.set(key, q); return q;
  }
  // the curve from the end of one lane to the start of the next
  turn(n, a, b) {
    const key = a.id * 1048576 + b.id; let q = n.turns.get(key); if (q) return q;
    const A = a.at(a.L, {}), B = b.at(0, {}), d = Math.hypot(B.x-A.x, B.z-A.z), dot = A.dx*B.dx + A.dz*B.dz, crs = A.dx*B.dz - A.dz*B.dx, k = dot < -.7 ? Math.max(2.5, d * .9) : d * .38, P = [], N = d < 2.5 ? 3 : 10;
    for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t, c0 = u*u*u, c1 = 3*u*u*t, c2 = 3*u*t*t, c3 = t*t*t; P.push(c0*A.x + c1*(A.x+A.dx*k) + c2*(B.x-B.dx*k) + c3*B.x, c0*A.z + c1*(A.z+A.dz*k) + c2*(B.z-B.dz*k) + c3*B.z); }
    q = new Path(P, a.e, 1, 0, Math.min(Math.max(a.v, b.v), 14)); q.node = n; q.from = a; q.to = b; q.next = b; q.turn = dot > .8 ? 0 : crs > 0 ? 1 : -1; q.uturn = dot < -.7; q.rank = a.rank - (q.turn === 0 ? 0 : .3); q.yield = a.yield; if (q.uturn) q.v = 2.5; else if (q.turn) q.v = Math.min(q.v, 8);
    n.turns.set(key, q); return q;
  }
  // Do two paths get in each other's way? Sampled every metre, remembered per pair.
  clash(a, b) {
    let r = a.hits?.get(b.id); if (r !== undefined) return r; r = a === b || (!!a.node && !!b.node && a.to === b.to); const p = {}, q = {};
    for (let s = 0; s <= a.L + .9 && !r; s += 1) { a.at(Math.min(s, a.L), p); for (let t = 0; t <= b.L + .9; t += 1) { b.at(Math.min(t, b.L), q); if ((p.x-q.x)**2 + (p.z-q.z)**2 < 4.6) { r = true; break; } } }
    (a.hits ||= new Map()).set(b.id, r); (b.hits ||= new Map()).set(a.id, r); return r;
  }
  // Crossroads of wide avenues are several nodes joined by very short streets: they share one list of claims
  hub(n) {
    if (n.hub) return n.hub; const l = [n]; let h = null; for (let i = 0; i < l.length && l.length < 16; i++) { if (l[i].hub) h = l[i].hub; for (const e of l[i].es) if (e.L < 17) { const o = e.a === l[i] ? e.b : e.a; if (!l.includes(o)) l.push(o); } }
    h ||= { claims: [] }; for (const o of l) o.hub ||= h; return n.hub;
  }
  // closest point on any drivable street: used to put a stray car back on the road
  nearest(x, z, r = 220, mask = CAR) { let best = null, bd = r; const o = {}; for (const e of this.near(x, z, r)) { if (!(e.flags & mask) || e.flags & HIDDEN) continue; const dir = e.lf ? 1 : -1, q = this.lane(e, dir, this.count(e, dir) - 1), s = q.project(x, z); if (q.L < 6) continue; q.at(s, o); const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = { x: o.x, z: o.z, yaw: Math.atan2(-o.dx, -o.dz), path: q, s }; } } return best; }
}
function onDeck(p) { for (let i = 0; i < p.length; i += 2) { const [u, w] = deckLocal(p[i], p[i+1]); if (u < BRIDGE.from - 6 || u > BRIDGE.to + 12 || w < BRIDGE.W0 - 1 || w > BRIDGE.W1 + 1) return false; } return true; }
function underGate(p) { for (let i = 0; i < p.length; i += 2) { const [u, w] = gateLocal(p[i], p[i+1]); if (u < -10 || u > 106 || Math.abs(w) > 17) return false; } return true; }
function onSpan(p) { for (let i = 0; i < p.length; i += 2) { const [u, w] = spanLocal(p[i], p[i+1]); if (u < SPAN.from - 6 || u > SPAN.to + 6 || Math.abs(w) > SPAN.HALF) return false; } return true; }
function cut(P, t0, t1) {                   // shorten a polyline at both ends
  const n = P.length / 2, S = [0]; for (let i = 1; i < n; i++) S.push(S[i-1] + Math.hypot(P[2*i]-P[2*i-2], P[2*i+1]-P[2*i-1])); const L = S[n-1]; if (t0 + t1 > L * .8) { const k = L * .8 / (t0 + t1); t0 *= k; t1 *= k; }
  const at = s => { let i = 1; while (i < n - 1 && S[i] < s) i++; const u = (s - S[i-1]) / (S[i] - S[i-1] || 1); return [P[2*i-2] + (P[2*i]-P[2*i-2])*u, P[2*i-1] + (P[2*i+1]-P[2*i-1])*u]; };
  const o = [...at(t0)]; for (let i = 1; i < n - 1; i++) if (S[i] > t0 + .3 && S[i] < L - t1 - .3) o.push(P[2*i], P[2*i+1]); o.push(...at(L - t1)); return o;
}
