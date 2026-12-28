// Where people can walk: points along pavements, footways, squares and arcades, joined by links with a known free width.
// A walker that stays within `c` metres of its link can never touch a wall, a post or the roadway, so no collision test is
// needed while walking. Built in 100 m chunks around the player, a few points per frame, from the same data the city is drawn from.
import { inPoly } from './geo.js';
const WIDTH = { motorway: 13, trunk: 11, primary: 9.5, secondary: 9, tertiary: 8.5, unclassified: 6, residential: 6, living_street: 5.5, pedestrian: 7, busway: 5, service: 4, track: 2.6, footway: 2.2, steps: 2.4, cycleway: 2, path: 1.5 };
export const roadWidth = s => Math.min(s.w || (s.link ? 6 : WIDTH[s.k]) || 4, 16);      // same rule as layers/streets.js
const CAR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'busway', 'service', 'raceway']);
const FOOT = new Set(['pedestrian', 'footway', 'path', 'steps', 'track']), NOWALK = new Set(['motorway', 'trunk', 'busway', 'raceway']);
const MINOR = new Set(['service', 'living_street', 'residential', 'unclassified']);        // may be crossed anywhere with care
export const isCar = s => CAR.has(s.k) && !s.cov;
const CH = 100, G = 6, BODY = .30, GC = 16;           // chunk size, point grid, half a person's width, cell size of Geo's grids
const EMPTY = [];
const gkey = (x, z) => Math.floor(x / G) * 65536 + Math.floor(z / G), ckey = (i, j) => i * 4096 + j;
const segPt = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))), ex = px - ax - u * dx, ez = pz - az - u * dz; return Math.sqrt(ex * ex + ez * ez); };
const side = (ax, az, bx, bz, px, pz) => (bx - ax) * (pz - az) - (bz - az) * (px - ax);
export const cuts = (a, b, c, d, e, f, g, h) => side(a, b, c, d, e, f) * side(a, b, c, d, g, h) < 0 && side(e, f, g, h, a, b) * side(e, f, g, h, c, d) < 0;
const segSeg = (a, b, c, d, e, f, g, h) => cuts(a, b, c, d, e, f, g, h) ? 0 : Math.min(segPt(a, b, e, f, g, h), segPt(c, d, e, f, g, h), segPt(e, f, a, b, c, d), segPt(g, h, a, b, c, d));

export class Nav {
  constructor(ctx, cross) {
    this.ctx = ctx; this.geo = ctx.geo; this.grid = new Map(); this.chunks = new Map(); this.list = []; this.job = null; this.nodes = 0; this.R = 190;
    this.cross = new Map();                            // mapped crossings by 100 m chunk: [x, z, traffic lights]
    for (let i = 0; i < cross.length; i += 3) { const x = cross[i] / 10, z = cross[i+1] / 10, k = ckey(Math.floor(x / CH), Math.floor(z / CH)); (this.cross.get(k) || this.cross.set(k, []).get(k)).push([x, z, cross[i+2]]); }
  }
  // ---- distance queries straight on Geo's grids, without creating garbage
  wall(x, z, r) { let d = r; const m = this.geo.walls.m; for (let i = Math.floor((x-r)/GC); i <= Math.floor((x+r)/GC); i++) for (let j = Math.floor((z-r)/GC); j <= Math.floor((z+r)/GC); j++) { const l = m.get(i*4096+j); if (l) for (let k = 0; k < l.length; k++) { const w = l[k], q = segPt(x, z, w.a[0], w.a[1], w.b[0], w.b[1]); if (q < d) d = q; } } return d; }
  post(x, z, r) { let d = r; const m = this.geo.posts.m; for (let i = Math.floor((x-r)/GC); i <= Math.floor((x+r)/GC); i++) for (let j = Math.floor((z-r)/GC); j <= Math.floor((z+r)/GC); j++) { const l = m.get(i*4096+j); if (l) for (let k = 0; k < l.length; k++) { const p = l[k], q = Math.hypot(x - p.x, z - p.z) - p.r; if (q < d) d = q; } } for (const p of this.geo.navPosts || []) { const q = Math.hypot(x - p.x, z - p.z) - p.r; if (q < d) d = q; } return d; }
  road(x, z, r = 9) { let d = r; const m = this.geo.roads.m; for (let i = Math.floor((x-r)/GC); i <= Math.floor((x+r)/GC); i++) for (let j = Math.floor((z-r)/GC); j <= Math.floor((z+r)/GC); j++) { const l = m.get(i*4096+j); if (l) for (let k = 0; k < l.length; k++) { const w = l[k]; if (!isCar(w.s)) continue; const q = segPt(x, z, w.a[0], w.a[1], w.b[0], w.b[1]) - roadWidth(w.s) / 2; if (q < d) d = q; } } return d; }   // < 0 on the roadway
  blocked(ax, az, bx, bz) {                          // is there a building between two points? (buildings are taller than people)
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 7), m = this.geo.walls.m; let last = -1;
    for (let s = 0; s <= n; s++) { const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n, k = Math.floor(x/GC)*4096 + Math.floor(z/GC); if (k === last) continue; last = k; const l = m.get(k); if (l) for (let q = 0; q < l.length; q++) { const w = l[q]; if (cuts(ax, az, bx, bz, w.a[0], w.a[1], w.b[0], w.b[1])) return true; } }
    return false;
  }
  toWall(x, z, r, out) { let d = r, hit = false; const m = this.geo.walls.m; for (let i = Math.floor((x-r)/GC); i <= Math.floor((x+r)/GC); i++) for (let j = Math.floor((z-r)/GC); j <= Math.floor((z+r)/GC); j++) for (const w of m.get(i*4096+j) || EMPTY) { const dx = w.b[0]-w.a[0], dz = w.b[1]-w.a[1], u = Math.max(0, Math.min(1, ((x-w.a[0])*dx+(z-w.a[1])*dz)/(dx*dx+dz*dz||1))), px = w.a[0]+u*dx, pz = w.a[1]+u*dz, q = Math.hypot(x-px, z-pz); if (q < d) { d = q; out.x = px; out.z = pz; hit = true; } } return hit; }
  // ---- points
  at(x, z, r, f) { for (let i = Math.floor((x-r)/G); i <= Math.floor((x+r)/G); i++) for (let j = Math.floor((z-r)/G); j <= Math.floor((z+r)/G); j++) { const l = this.grid.get(i*65536+j); if (l) for (let k = 0; k < l.length; k++) { const n = l[k]; if ((n.x-x)**2 + (n.z-z)**2 <= r*r) f(n); } } }
  nearest(x, z, r, ok) { let b = null, bd = r; this.at(x, z, r, n => { const d = Math.hypot(n.x - x, n.z - z); if (d < bd && (!ok || ok(n))) { bd = d; b = n; } }); return b; }
  // t: 0 pavement, 1 footway or pedestrian street, 2 square, 3 along the edge of a narrow road, 4 arcade or passage, 5 kerb at a crossing
  add(ch, x, z, t, cap, w, dx = 0, dz = 0, street = null, gap = 1.6) {
    if (!this.ctx.tiles.ready(x, z) || this.off(x, z)) return null; let near = null; this.at(x, z, gap, n => { near = n; }); if (near) return near;
    const wl = this.wall(x, z, 3.6), po = this.post(x, z, 3.6), rd = this.road(x, z); if (wl < BODY + .1 || po < BODY + .08) return null;
    if (t !== 3 && t !== 4 && rd < .12) return null; if (t === 3 && rd < -1.35) return null; if (this.geo.inBuilding(x, z)) return null;
    const c = Math.min(cap, wl - BODY, po - BODY, t === 3 || t === 4 ? 9 : rd, this.ctx.keepOffNear?.(x, z) ? .5 : 9), n = { x, z, c, t, w, dx, dz, k: street?.k, name: street?.n, L: [], ch, d: 0, ok: undefined };
    ch.nodes.push(n); const k = gkey(x, z), l = this.grid.get(k); l ? l.push(n) : this.grid.set(k, [n]); this.nodes++; return n;
  }
  *points(ch) {
    const x0 = ch.i * CH, z0 = ch.j * CH, geo = this.geo, inC = (x, z) => x >= x0 && x < x0 + CH && z >= z0 && z < z0 + CH; let work = 0;
    const segs = [...geo.roads.near(x0 + CH/2, z0 + CH/2, CH/2 + 8)];
    for (const [cx, cz, sig] of this.cross.get(ckey(ch.i, ch.j)) || EMPTY) {          // both kerbs of every mapped crossing
      let best = null, bd = 6; for (const q of segs) { if (!isCar(q.s) || NOWALK.has(q.s.k) && q.s.k !== 'busway') continue; const d = segPt(cx, cz, q.a[0], q.a[1], q.b[0], q.b[1]); if (d < bd) { bd = d; best = q; } } if (!best) continue;
      const L = Math.hypot(best.b[0]-best.a[0], best.b[1]-best.a[1]) || 1, nx = -(best.b[1]-best.a[1])/L, nz = (best.b[0]-best.a[0])/L, end = [];
      for (const s of [-1, 1]) for (let d = 1.5; d < 13; d += .5) { const x = cx + nx*s*d, z = cz + nz*s*d; if (this.road(x, z) > .45) { const n = this.add(ch, x, z, 5, 1, .3, nx*s, nz*s, null, 1.2); if (n) end.push(n); break; } }
      if (end.length === 2 && end[0] !== end[1] && Math.hypot(end[0].x-end[1].x, end[0].z-end[1].z) < 24) ch.cross.push([end[0], end[1], sig ? 2 : 1, cx, cz]); if (++work % 3 === 0) yield;
    }
    for (const pass of [0, 1]) for (const { a, b, s } of segs) {
      const L = Math.hypot(b[0]-a[0], b[1]-a[1]); if (L < .3) continue; const dx = (b[0]-a[0])/L, dz = (b[1]-a[1])/L, w = roadWidth(s), foot = FOOT.has(s.k) || s.cov;
      if (foot ? pass : !pass || !CAR.has(s.k) || NOWALK.has(s.k)) continue;
      const step = foot && s.k === 'pedestrian' && !s.cov ? 3.6 : 3, n = Math.max(1, Math.round(L / step));
      for (let q = 0; q <= n; q++) { const x = a[0]+dx*L*q/n, z = a[1]+dz*L*q/n; if (x < x0-20 || x > x0+CH+20 || z < z0-20 || z > z0+CH+20) continue;
        if (foot) { if (inC(x, z)) this.add(ch, x, z, s.cov ? 4 : 1, s.k === 'pedestrian' ? w/2 + 1 : w/2 + .15, s.k === 'pedestrian' ? 2 : 1, dx, dz, s); if (++work % 8 === 0) yield; continue; }
        for (const sd of [-1, 1]) for (const off of [.95, .6, .3, -.3, -.7, -1.1]) {        // pavement; in narrow streets the edge of the road
          const h = w/2 + off, px = x - dz*sd*h, pz = z + dx*sd*h; if (!inC(px, pz)) { if (off > 0) continue; break; } if (off < 0 && !MINOR.has(s.k) && s.k !== 'tertiary') break;
          if (this.add(ch, px, pz, off < 0 ? 3 : 0, off < 0 ? .3 : 1.1, off < 0 ? .5 : 1, dx, dz, s)) break; }
        if (++work % 4 === 0) yield; }
    }
    for (let i = Math.floor((x0-60)/500); i <= Math.floor((x0+CH+60)/500); i++) for (let j = Math.floor((z0-60)/500); j <= Math.floor((z0+CH+60)/500); j++) for (const ar of this.ctx.tiles.subs.get(i+','+j)?.a || EMPTY) {
      if (!/square|pedestrian|footway/.test(ar.k)) continue; let ax = 1e9, az = 1e9, bx = -1e9, bz = -1e9; for (const p of ar.p[0]) { ax = Math.min(ax, p[0]); az = Math.min(az, p[1]); bx = Math.max(bx, p[0]); bz = Math.max(bz, p[1]); }
      for (let x = Math.ceil(Math.max(ax, x0)/4.4)*4.4; x < Math.min(bx, x0+CH); x += 4.4) for (let r = Math.ceil(Math.max(az, z0)/4.4); r*4.4 < Math.min(bz, z0+CH); r++) { const px = x + (r & 1)*2.2, z = r*4.4; if (inC(px, z) && inPoly(px, z, ar.p)) this.add(ch, px, z, 2, 3, 2.2, 0, 0, null, 2.4); if (++work % 8 === 0) yield; }
    }
  }
  // Free width of the straight line between two points; crossing = how it meets roadways
  test(a, b, wantCross) {
    let c = Math.min(3, Math.max(a.c, b.c)), x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z), rd = 9, minor = true, r = c + BODY; T.x = 0;
    const cells = (m, f) => { const R = c + BODY; for (let i = Math.floor((x0-R)/GC); i <= Math.floor((x1+R)/GC); i++) for (let j = Math.floor((z0-R)/GC); j <= Math.floor((z1+R)/GC); j++) { const l = m.get(i*4096+j); if (l) for (let k = 0; k < l.length; k++) if (f(l[k])) return true; } return false; };
    if (cells(this.geo.walls.m, w => { const q = segSeg(a.x, a.z, b.x, b.z, w.a[0], w.a[1], w.b[0], w.b[1]); if (q < r) r = q; return r < BODY + .1; })) return 0;
    if (cells(this.geo.posts.m, p => { const q = segPt(p.x, p.z, a.x, a.z, b.x, b.z) - p.r; if (q < r) r = q; return r < BODY + .1; })) return 0;
    for (const p of this.geo.navPosts || []) { const q = segPt(p.x, p.z, a.x, a.z, b.x, b.z) - p.r; if (q < r) r = q; if (r < BODY + .1) return 0; }
    c = Math.min(c, r - BODY);
    const m = this.geo.roads.m, R = 9; for (let i = Math.floor((x0-R)/GC); i <= Math.floor((x1+R)/GC); i++) for (let j = Math.floor((z0-R)/GC); j <= Math.floor((z1+R)/GC); j++) for (const w of m.get(i*4096+j) || EMPTY) { if (!isCar(w.s)) continue; const q = segSeg(a.x, a.z, b.x, b.z, w.a[0], w.a[1], w.b[0], w.b[1]) - roadWidth(w.s)/2; if (q < 0 && !MINOR.has(w.s.k)) minor = false; if (q < rd) rd = q; }
    if (a.t === 4 || b.t === 4) c = Math.min(c, .8);
    if (a.t === 3 || b.t === 3) return rd > -1.4 || wantCross && minor ? (T.x = rd <= -1.4 ? 1 : 0, Math.min(c, .35)) : 0;
    if (rd < .1) { if (!wantCross || !minor && !this.zebra(a, b)) return 0; T.x = 1; return Math.min(c, 1); }
    return Math.min(c, rd);
  }
  zebra(a, b) { const mx = (a.x+b.x)/2, mz = (a.z+b.z)/2; for (let i = Math.floor((mx-9)/CH); i <= Math.floor((mx+9)/CH); i++) for (let j = Math.floor((mz-9)/CH); j <= Math.floor((mz+9)/CH); j++) for (const q of this.cross.get(ckey(i, j)) || EMPTY) if (segPt(q[0], q[1], a.x, a.z, b.x, b.z) < 3.5) return true; return false; }
  // ground that a place keeps people off (ctx.keepOff, the coach yard): no point there and no link across it
  off(x, z) { return !!this.ctx.keepOff?.(x, z); }
  across(ax, az, bx, bz) { if (!this.ctx.keepOffNear?.(ax, az) && !this.ctx.keepOffNear?.(bx, bz)) return false; const n = Math.ceil(Math.hypot(bx - ax, bz - az)); for (let i = 1; i < n; i++) if (this.off(ax + (bx - ax)*i/n, az + (bz - az)*i/n)) return true; return false; }
  join(a, b, c, x, cx = 0, cz = 0) { if (a === b || this.across(a.x, a.z, b.x, b.z)) return; for (const l of a.L) if (l.b === b) return; const len = Math.hypot(b.x-a.x, b.z-a.z), dx = (b.x-a.x)/len, dz = (b.z-a.z)/len, mx = cx || (a.x+b.x)/2, mz = cz || (a.z+b.z)/2;
    a.L.push({ a, b, len, c, x, dx, dz, mx, mz }); b.L.push({ a: b, b: a, len, c, x, dx: -dx, dz: -dz, mx, mz }); }
  *links(ch) {
    for (const [a, b, sig, cx, cz] of ch.cross) { let c = this.test(a, b, true); if (a.t === 4 || b.t === 4) c = 0; if (this.wall((a.x+b.x)/2, (a.z+b.z)/2, 1) > .6 && !this.blocked(a.x, a.z, b.x, b.z)) this.join(a, b, Math.max(.3, Math.min(1.3, c || .5)), sig, cx, cz); }
    const best = new Array(8), bd = new Float64Array(8); let work = 0;
    for (const a of ch.nodes) {
      best.fill(null); bd.fill(1e9); this.at(a.x, a.z, 6.4, b => { if (b === a) return; const dx = b.x-a.x, dz = b.z-a.z, d = Math.hypot(dx, dz), s = Math.floor((Math.atan2(dz, dx) + Math.PI) / (Math.PI / 4) + .0001) & 7; if (d < bd[s]) { bd[s] = d; best[s] = b; } });
      for (const b of best) if (b) { let have = false; for (const l of a.L) if (l.b === b) have = true; if (have) continue; const c = this.test(a, b, false); if (c >= .1) this.join(a, b, c, 0); }
      yield;
    }
    for (const a of ch.nodes) {                      // a pavement or path interrupted by a side street goes on beyond it
      if (!a.dx && !a.dz || a.t === 5) continue;
      for (const s of [-1, 1]) { const ux = a.dx*s, uz = a.dz*s; if (a.L.some(l => l.dx*ux + l.dz*uz > .6)) continue; const cand = []; this.at(a.x, a.z, 13, b => { const d = Math.hypot(b.x-a.x, b.z-a.z); if (d > .5 && ((b.x-a.x)*ux + (b.z-a.z)*uz)/d > .93) cand.push([d, b]); }); cand.sort((p, q) => p[0]-q[0]);
        for (const [, b] of cand.slice(0, 5)) { const c = this.test(a, b, true); if (c >= .1) { this.join(a, b, c, T.x); break; } } if (++work % 2 === 0) yield; }
    }
    for (const a of ch.nodes) { let c = 0; for (const l of a.L) if (!l.x) c = Math.max(c, l.c); if (a.t !== 2) a.c = Math.min(a.c, Math.max(c, .1)); }
  }
  *build(ch) { if (ch.state === 0) { yield* this.points(ch); ch.state = 1; } else { yield* this.links(ch); ch.state = 2; ch.dirty = true; } }
  dropChunk(k, ch) {
    for (const n of ch.nodes) { n.dead = true; for (const l of n.L) { const o = l.b.L, i = o.findIndex(q => q.b === n); if (i >= 0) o.splice(i, 1); } const g = this.grid.get(gkey(n.x, n.z)); if (g) { const i = g.indexOf(n); if (i >= 0) g.splice(i, 1); if (!g.length) this.grid.delete(gkey(n.x, n.z)); } }
    this.nodes -= ch.nodes.length; this.chunks.delete(k); const li = this.list.indexOf(ch); if (li >= 0) this.list.splice(li, 1);
  }
  // Is everything a chunk needs (detail tiles with their benches and posts) already there?
  tilesReady(i, j) { const x = i*CH, z = j*CH, T = this.ctx.nearTiles; for (const a of [-5, CH+5]) for (const b of [-5, CH+5]) { if (!this.ctx.tiles.ready(x+a, z+b)) return false; const k = Math.floor((x+a)/500)+','+Math.floor((z+b)/500); if (T && this.ctx.tiles.subs.has(k) && !T.get(k)?.ready) return false; } return true; }
  plan(x, z) {
    for (let i = 0; i < this.list.length; ) { const ch = this.list[i]; if (Math.hypot((ch.i+.5)*CH - x, (ch.j+.5)*CH - z) > this.R + 260 && this.job?.ch !== ch) this.dropChunk(ckey(ch.i, ch.j), ch); else i++; }
    const R = this.R + 100; let pick = null, pd = 1e9; this.want = 0;
    for (let i = Math.floor((x-R)/CH); i <= Math.floor((x+R)/CH); i++) for (let j = Math.floor((z-R)/CH); j <= Math.floor((z+R)/CH); j++) {
      const d = Math.hypot(Math.max(i*CH - x, 0, x - (i+1)*CH), Math.max(j*CH - z, 0, z - (j+1)*CH)); if (d > R) continue; const k = ckey(i, j); let ch = this.chunks.get(k), pr;
      if (!ch) { if (!this.tilesReady(i, j)) continue; this.chunks.set(k, ch = { i, j, nodes: [], cross: [], state: 0, sum: 0, dirty: true }); this.list.push(ch); }
      if (ch.state === 0) pr = d; else if (ch.state === 1 && d < this.R) { let ok = true; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = this.chunks.get(ckey(i+a, j+b)); if (q ? q.state < 1 : this.tilesReady(i+a, j+b)) ok = false; } if (!ok) continue; pr = d - 60; } else continue;
      this.want++; if (pr < pd) { pd = pr; pick = ch; }
    }
    if (pick) this.job = { ch: pick, g: this.build(pick) };
  }
  run(x, z, ms) { const t = performance.now(); do { if (!this.job) { this.plan(x, z); if (!this.job) return true; } if (this.job.g.next().done) this.job = null; } while (performance.now() - t < ms); return false; }
  // Tiny leftovers (a yard with three points) would make people pace up and down: only places connected to many others count
  connected(n) { if (n.ok !== undefined) return n.ok; const seen = new Set([n]), q = [n]; for (let i = 0; i < q.length && q.length < 26; i++) for (const l of q[i].L) if (!seen.has(l.b)) { seen.add(l.b); q.push(l.b); } const ok = q.length >= 26; for (const m of ok ? [n] : q) m.ok = ok; return ok; }
  route(a, b) {                                       // shortest way between two points (A*, at most a few hundred steps)
    const G0 = new Map([[a, 0]]), from = new Map(), open = [a], done = new Set(), h = n => Math.hypot(n.x-b.x, n.z-b.z); let steps = 0;
    while (open.length && steps++ < 900) { let bi = 0; for (let i = 1; i < open.length; i++) if (G0.get(open[i]) + h(open[i]) < G0.get(open[bi]) + h(open[bi])) bi = i; const n = open.splice(bi, 1)[0]; if (n === b) { const r = [b]; let q = b; while ((q = from.get(q))) r.push(q); return r.reverse(); } done.add(n);
      for (const l of n.L) { if (done.has(l.b)) continue; const g = G0.get(n) + l.len + (l.x ? 6 : 0); if (g < (G0.get(l.b) ?? 1e9)) { if (!G0.has(l.b)) open.push(l.b); G0.set(l.b, g); from.set(l.b, n); } } }
    return null;
  }
}
const T = { x: 0 };
