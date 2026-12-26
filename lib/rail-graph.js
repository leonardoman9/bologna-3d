// The tracks as a graph, for whoever drives a train (lib/train-drive.js): the real ways of data/rail.json, joined where
// they share a point, and the four straight tracks of the underground station, which lead nowhere else. Where more than
// one way leads on without turning back there is a switch. A route is the piece of line a train stands on: it grows at
// either end as the train moves, and what the train has left is forgotten, so that a switch can be set afresh.
import { at } from './station-plan.js';
import { AV } from './binari-plan.js';

const COS = Math.cos(32 * Math.PI / 180), BEYOND = 29;      // the underground walls stand 30 m past the platforms

// The data leaves out the few metres where a track is tagged as running under a street: two ends close by that face
// each other are the same track, and are joined (for the drawing too, lib/rail-net.js)
export function joinGaps(ways) {
  const ends = new Map(), count = new Map();
  for (const w of ways) w.forEach((p, i) => { const k = p.join(); count.set(k, (count.get(k) || 0) + (i === 0 || i === w.length - 1 ? 1 : 2)); });
  for (const w of ways) for (const [p, q] of [[w[0], w[1]], [w[w.length - 1], w[w.length - 2]]]) if (count.get(p.join()) === 1) { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; ends.set(p.join(), { p, hx: (p[0] - q[0]) / l, hz: (p[1] - q[1]) / l }); }
  const out = [...ways], done = new Set();
  for (const [k, e] of ends) {
    if (done.has(k)) continue; let best = null, bk = '', bd = 18;
    for (const [j, f] of ends) { if (j === k || done.has(j)) continue; const x = f.p[0] - e.p[0], z = f.p[1] - e.p[1], l = Math.hypot(x, z); if (l < bd && (x * e.hx + z * e.hz) / l > .97 && e.hx * f.hx + e.hz * f.hz < -.95) { bd = l; best = f; bk = j; } }
    if (best) { done.add(k); done.add(bk); out.push([e.p, best.p]); }
  }
  return out;
}

export function railGraph(data) {
  const X = [], Z = [], AVN = [], adj = [], ids = new Map(), edges = [];
  const node = (x, z, av) => { const k = x.toFixed(2) + ',' + z.toFixed(2); let n = ids.get(k); if (n === undefined) { ids.set(k, n = X.length); X.push(x); Z.push(z); AVN.push(av); adj.push([]); } return n; };
  const join = (a, b) => { if (a === b || adj[a].includes(b)) return; adj[a].push(b); adj[b].push(a); edges.push([a, b]); };
  for (const way of joinGaps(data.ways)) for (let i = 1; i < way.length; i++) join(node(way[i - 1][0], way[i - 1][1], false), node(way[i][0], way[i][1], false));
  for (const d of AV.tracks) { let last = -1; const u0 = AV.u0 - BEYOND, u1 = AV.u1 + BEYOND, n = Math.ceil((u1 - u0) / 20); for (let i = 0; i <= n; i++) { const [x, z] = at(u0 + (u1 - u0) * i / n, d), k = node(x, z, true); if (last >= 0) join(last, k); last = k; } }

  // where one goes from `n` coming from `p`, left to right as the driver sees them; .straight is the one that goes on
  const cache = new Map(), none = Object.assign([], { straight: 0 });
  function ahead(p, n) {
    const key = p * 65536 + n; let out = cache.get(key); if (out) return out;
    let dx = X[n] - X[p], dz = Z[n] - Z[p]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const found = [];
    for (const m of adj[n]) {
      if (m === p) continue; const ex = X[m] - X[n], ez = Z[m] - Z[n], e = Math.hypot(ex, ez) || 1; if ((ex * dx + ez * dz) / e < COS) continue;
      // where this way has gone 30 m on
      let a = n, b = m, run = e, hx = ex / e, hz = ez / e;
      while (run < 30) { let best = -1, bc = COS; for (const q of adj[b]) { if (q === a) continue; const fx = X[q] - X[b], fz = Z[q] - Z[b], f = Math.hypot(fx, fz) || 1, c = (fx * hx + fz * hz) / f; if (c > bc) { bc = c; best = q; } } if (best < 0) break; const fx = X[best] - X[b], fz = Z[best] - Z[b], f = Math.hypot(fx, fz) || 1; run += f; hx = fx / f; hz = fz / f; a = b; b = best; }
      const k = Math.min(1, 30 / run), px = (X[b] - X[n]) * k, pz = (Z[b] - Z[n]) * k;
      found.push({ m, side: -px * dz + pz * dx });
    }
    if (!found.length) { cache.set(key, none); return none; }
    found.sort((a, b) => a.side - b.side);
    out = found.map(f => f.m); out.straight = 0; for (let i = 1; i < found.length; i++) if (Math.abs(found[i].side) < Math.abs(found[out.straight].side)) out.straight = i;
    cache.set(key, out); return out;
  }
  // -1 the leftmost, 1 the rightmost, 0 straight on; -1 if the track ends
  const next = (p, n, choice) => { const c = ahead(p, n); return !c.length ? -1 : c[choice < 0 ? 0 : choice > 0 ? c.length - 1 : c.straight]; };

  function nearest(x, z, av) {
    let best = null, bd = 1e9;
    for (const [a, b] of edges) {
      if (AVN[a] !== av) continue; const ex = X[b] - X[a], ez = Z[b] - Z[a], l = ex * ex + ez * ez || 1, f = Math.max(0, Math.min(1, ((x - X[a]) * ex + (z - Z[a]) * ez) / l)), d = Math.hypot(x - X[a] - ex * f, z - Z[a] - ez * f);
      if (d < bd) { bd = d; best = { a, b, f, d }; }
    }
    return best;
  }
  return { X, Z, adj, ahead, next, nearest, nodes: X.length };
}

// a stretch of line: points from the end of smaller s to the end of larger s. id -1 is made up, past the end of the data
export class Route {
  constructor(G, a, b) { this.G = G; this.id = [a, b]; this.x = [G.X[a], G.X[b]]; this.z = [G.Z[a], G.Z[b]]; this.s = [0, Math.hypot(G.X[b] - G.X[a], G.Z[b] - G.Z[a])]; }
  get start() { return this.s[0]; }
  get end() { return this.s[this.s.length - 1]; }
  add(m, front) {
    const G = this.G, i = front ? this.id.length - 1 : 0, l = Math.hypot(G.X[m] - this.x[i], G.Z[m] - this.z[i]);
    if (front) { this.id.push(m); this.x.push(G.X[m]); this.z.push(G.Z[m]); this.s.push(this.s[i] + l); }
    else { this.id.unshift(m); this.x.unshift(G.X[m]); this.z.unshift(G.Z[m]); this.s.unshift(this.s[0] - l); }
  }
  // one point further at the front or the back; false where the line stops
  grow(front, choice) {
    const n = this.id.length, last = this.id[front ? n - 1 : 0], before = this.id[front ? n - 2 : 1]; if (last < 0 || before < 0) return false;
    const m = this.G.next(before, last, choice); if (m < 0) return false; this.add(m, front); return true;
  }
  // straight on past the end of the data, for a train that already stands there
  stretch(front, len) {
    const n = this.id.length, i = front ? n - 1 : 0, j = front ? n - 2 : 1, dx = this.x[i] - this.x[j], dz = this.z[i] - this.z[j], l = Math.hypot(dx, dz) || 1;
    const x = this.x[i] + dx / l * len, z = this.z[i] + dz / l * len;
    if (front) { this.id.push(-1); this.x.push(x); this.z.push(z); this.s.push(this.s[i] + len); } else { this.id.unshift(-1); this.x.unshift(x); this.z.unshift(z); this.s.unshift(this.s[0] - len); }
  }
  // forget what lies more than a little beyond [from, to]
  trim(from, to) {
    while (this.s.length > 2 && this.s[1] < from) { this.id.shift(); this.x.shift(); this.z.shift(); this.s.shift(); }
    while (this.s.length > 2 && this.s[this.s.length - 2] > to) { this.id.pop(); this.x.pop(); this.z.pop(); this.s.pop(); }
  }
  // the point at s, written into out {x, z}
  point(s, out) {
    const S = this.s; let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const m = lo + hi >> 1; if (S[m] > s) hi = m; else lo = m; }
    const f = (s - S[lo]) / (S[hi] - S[lo] || 1); out.x = this.x[lo] + (this.x[hi] - this.x[lo]) * f; out.z = this.z[lo] + (this.z[hi] - this.z[lo]) * f; return out;
  }
}
