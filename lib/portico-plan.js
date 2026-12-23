// Ground-floor plans of buildings with porticoes and passages, computed once by tools/build-city.mjs.
// A plan answers three questions for one building: what is solid at street level, where can one walk under it,
// and what stands on each border between the two. Everything is decided by asking "what is at this point?" on both
// sides of every small piece of border, which copes with any footprint without special cases.
const EPS = .03, r2 = v => Math.round(v * 100) / 100, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const area2 = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
export const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
export const inPoly = (x, z, rings) => inside(x, z, rings[0]) && !rings.slice(1).some(h => inside(x, z, h));
const inAny = (x, z, polys) => polys.some(p => inPoly(x, z, p));
const edges = ring => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]);
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

// Where segment ab must be cut because cd touches or crosses it (parameters along ab)
function cuts(a, b, c, d, out) {
  const L = dist(a, b), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
  const s = q => (q[0] - a[0]) * ux + (q[1] - a[1]) * uz, h = q => (q[1] - a[1]) * ux - (q[0] - a[0]) * uz;
  const hc = h(c), hd = h(d), sc = s(c), sd = s(d);
  if (Math.abs(hc) < EPS && sc > 0 && sc < L) out.push(sc); if (Math.abs(hd) < EPS && sd > 0 && sd < L) out.push(sd);
  if (hc * hd < 0) { const t = hc / (hc - hd), q = sc + (sd - sc) * t; if (q > -EPS && q < L + EPS) out.push(Math.max(0, Math.min(L, q))); }
}
function split(segs, others) {                 // segs: [a, b, tag]; returns the same list cut at every meeting point
  const res = [];
  for (const [a, b, tag] of segs) {
    const L = dist(a, b); if (L < EPS) continue; const t = [0, L];
    for (const [c, d] of others) if (Math.max(c[0], d[0]) > Math.min(a[0], b[0]) - .1 && Math.min(c[0], d[0]) < Math.max(a[0], b[0]) + .1 && Math.max(c[1], d[1]) > Math.min(a[1], b[1]) - .1 && Math.min(c[1], d[1]) < Math.max(a[1], b[1]) + .1) cuts(a, b, c, d, t);
    t.sort((p, q) => p - q); let u = 0;
    for (let i = 1; i < t.length; i++) { const v = i === t.length - 1 ? L : t[i]; if (v - u < EPS || (L - v < EPS && v !== L)) continue; const at = w => w === 0 ? a : w === L ? b : [a[0] + (b[0] - a[0]) * w / L, a[1] + (b[1] - a[1]) * w / L]; res.push([at(u), at(v), tag, u, v]); u = v; }
  }
  return res;
}
// Chain directed pieces (region on the left) into closed rings
function rings(pieces) {
  const nodes = [], id = q => { for (let i = 0; i < nodes.length; i++) if (Math.abs(nodes[i][0] - q[0]) < .05 && Math.abs(nodes[i][1] - q[1]) < .05) return i; nodes.push([r2(q[0]), r2(q[1])]); return nodes.length - 1; };
  const out = new Map(), seen = new Set(), es = [];
  for (const [a, b] of pieces) { const i = id(a), j = id(b), k = i + ',' + j; if (i === j || seen.has(k)) continue; seen.add(k); const e = { i, j }; es.push(e); (out.get(i) || out.set(i, []).get(i)).push(e); }
  const res = [];
  for (const e0 of es) { if (e0.used) continue; const ring = []; let e = e0;
    while (e && !e.used) { e.used = true; ring.push(nodes[e.i]); const p = nodes[e.i], q = nodes[e.j], l = (out.get(e.j) || []).filter(f => !f.used); if (e.j === e0.i) break;
      const ang = f => { const r = nodes[f.j], x1 = q[0] - p[0], z1 = q[1] - p[1], x2 = r[0] - q[0], z2 = r[1] - q[1]; return Math.atan2(x1 * z2 - z1 * x2, x1 * x2 + z1 * z2); };
      e = l.sort((f, g) => ang(g) - ang(f))[0];
      if (!e) { let m = .4; for (const f of es) if (!f.used) { const d = dist(nodes[f.i], q); if (d < m) { m = d; e = f; } } if (e && dist(nodes[e0.i], q) <= m) e = null; ring.push(q); } }   // bridge a hair-thin gap left by rounding
    const r = tidy(ring); if (r) res.push(r); }
  const outer = res.filter(r => area2(r) > 0).map(r => [r]);
  for (const h of res.filter(r => area2(r) < 0)) outer.find(o => inside((h[0][0] + h[1][0]) / 2, (h[0][1] + h[1][1]) / 2, o[0]))?.push(h);
  return outer;
}
function tidy(p) {                             // drop points on straight lines, but never a corner that merely has a close neighbour
  p = p.slice(); for (let i = 0; i < p.length && p.length > 3;) { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length]; const q = Math.abs(cross(a, c, b)); if ((q / (dist(a, c) || 1) < .03 && q / (dist(a, b) * dist(b, c) || 1) < .12) || dist(a, b) < .03) p.splice(i, 1); else i++; }
  return p.length >= 3 && Math.abs(area2(p)) > .05 ? p : null;
}
const ccw = p => area2(p) < 0 ? p.slice().reverse() : p;

// Bands of depth D behind the portico walls of a building; at the ends they reach the oblique party walls, at corners they meet
export function bands(b, depth) {
  const out = [];
  b.p.forEach((ring, ri) => ring.forEach((a, i) => {
    if (b.w[ri][i] !== '1') return; const D = depth(ri, i); if (!D) return;
    const n = ring.length, c = ring[(i + 1) % n], L = dist(a, c), u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], v = [-u[1], u[0]];
    const ext = (corner, away, k) => {         // how far the band may run on past this corner, still behind the same front
      const e = [(away[0] - corner[0]), (away[1] - corner[1])], l = Math.hypot(...e) || 1, along = (e[0] * u[0] + e[1] * u[1]) * k / l, deep = (e[0] * v[0] + e[1] * v[1]) / l;
      return deep > .35 && along > 0 ? Math.min(D * along / deep, D * 1.6) + .05 : 0; };
    const skip = (from, dir) => { let j = from; for (let k = 0; k < 3 && k < n - 3 && dist(ring[(j + n) % n], ring[(j + dir + n) % n]) < 1.2; k++) j += dir; return [ring[(j + n) % n], ring[(j + dir + n) % n]]; };   // look past small steps in the front
    const e0 = ext(...skip(i, -1), -1), e1 = ext(...skip(i + 1, 1), 1), P = (s, t) => [a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t];
    out.push(ccw([P(-e0, -.02), P(L + e1, -.02), P(L + e1, D), P(-e0, D)]));
    if (b.w[ri][(i + 1) % n] === '1') {        // inward bend of a curved front: fill the wedge between the two bands
      const d = ring[(i + 2) % n], l2 = dist(c, d), v2 = [-(d[1] - c[1]) / l2, (d[0] - c[0]) / l2], D2 = depth(ri, (i + 1) % n) || D;
      if (cross(a, c, d) < 0) { const k = 1 + v[0] * v2[0] + v[1] * v2[1]; const m = [c[0] + v[0] * D, c[1] + v[1] * D], w = [c[0] + v2[0] * D2, c[1] + v2[1] * D2], q = k > .4 ? [c[0] + (v[0] + v2[0]) * Math.max(D, D2) / k, c[1] + (v[1] + v2[1]) * Math.max(D, D2) / k] : null; out.push(ccw(q ? [c, m, q, w] : [c, m, w])); }
    }
  }));
  return out;
}
// A corridor of width w along a line, a little longer than the line so that it always comes out of the building
export function corridor(line, w, over = .6) {
  const out = [];
  for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], L = dist(a, b); if (L < .05) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1] * w / 2, u[0] * w / 2], s = i === 1 ? over : 0, e = i === line.length - 1 ? over : 0;
    const A = [a[0] - u[0] * s, a[1] - u[1] * s], B = [b[0] + u[0] * e, b[1] + u[1] * e]; out.push(ccw([[A[0] + n[0], A[1] + n[1]], [A[0] - n[0], A[1] - n[1]], [B[0] - n[0], B[1] - n[1]], [B[0] + n[0], B[1] + n[1]]]));
    if (i < line.length - 1) out.push(ccw(Array.from({ length: 8 }, (_, k) => [b[0] + Math.cos((k + .5) * Math.PI / 4) * w * .541, b[1] + Math.sin((k + .5) * Math.PI / 4) * w * .541]))); }
  return out;
}
// First pass: what lies where inside this footprint. 0 outside, 1 solid, 2 portico, 3 passage, 4 taken by the portico of an overlapping building
// Roads win over porticoes, so that no column can ever stand in one; footpaths only open what a portico leaves closed.
// Where two mapped volumes overlap, one of them owns the space below (others: zones of the losing one, which only keep it clear).
export function plan(b, zones, passages, roads = [], foreign = [], others = []) {
  let fill = [], solid = [], shut = [];
const cls = (x, z) => !inPoly(x, z, b.p) ? 0 : inAny(x, z, foreign) ? 4 : roads.some(p => inside(x, z, p)) ? 3 : zones.some(p => inside(x, z, p)) && !inAny(x, z, solid) ? 2
    : inAny(x, z, others) ? 4 : inAny(x, z, fill) ? (zones.length ? 2 : 3) : passages.some(p => inside(x, z, p)) && !inAny(x, z, shut) ? 3 : 1;
  const foot = b.p.flatMap((r, ri) => edges(r).map(([a, c], i) => [a, c, [ri, i]]));
  let res;
  for (let turn = 0; turn < 3; turn++) {
    const lines = [...foot, ...zones.flatMap(edges), ...passages.flatMap(edges), ...roads.flatMap(edges), ...foreign.flat().flatMap(edges), ...others.flat().flatMap(edges)];
    const cut = split(lines, lines), sides = [];
    for (const [a, c, tag, u0, u1] of cut) { const L = dist(a, c), nx = -(c[1] - a[1]) / L * .012, nz = (c[0] - a[0]) / L * .012, mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2; const l = cls(mx + nx, mz + nz), r = cls(mx - nx, mz - nz); if (l !== r) sides.push({ a, b: c, l, r, tag, u0, u1 }); }
    const region = k => rings(sides.flatMap(s => s.l === k ? [[s.a, s.b]] : s.r === k ? [[s.b, s.a]] : []));
    res = { sides, solid: region(1), portico: region(2), passage: region(3) };
    const net = p => p.reduce((s, r) => s + area2(r), 0), crumbs = res.solid.filter(p => net(p) < 5);
    const lost = res.portico.filter(p => net(p) < 3.5), tiny = res.passage.filter(p => net(p) < .5);
    if (!crumbs.length && !lost.length && !tiny.length) break;
    if (turn === 2) break; fill.push(...crumbs); if (!turn) { solid.push(...lost); shut.push(...tiny); }
  }
  return res;
}
// Second pass: name every border. around(x, z) says what the rest of the city has there: 0 open air, 1 solid, 2 walkable
// Result: g solid ground polygons, f floors, q passage floors, o openings per footprint edge, i inner walls
export function borders(b, res, around, near, D) {
  const o = [], inner = new Map();
  const add = (a, c, t) => { const k = t; (inner.get(k) || inner.set(k, []).get(k)).push([a, c]); };
  const seen = new Set();
  for (const s of res.sides) {
    const key = [s.a, s.b].map(q => q.map(v => Math.round(v * 20)).join()).sort().join('|'); if (seen.has(key)) continue; seen.add(key);
    let { a, b: c, l, r } = s; if (l < r) [a, c, l, r] = [c, a, r, l];                          // walkable or higher class on the left
    if (r === 1 && (l === 2 || l === 3)) { add(a, c, l === 2 ? 0 : 1); continue; }
    if (l === 3 && r === 2) { add(c, a, 3); continue; }                                          // portico on the left of a lintel
    if (r !== 0 || !s.tag || !Array.isArray(s.tag)) continue;
    const [ri, i] = s.tag, ring = b.p[ri], A = ring[i], B = ring[(i + 1) % ring.length], L = dist(A, B);
    if (l === 4) { o.push([ri, i, s.u0, s.u1, 4]); continue; }
    if (l !== 2 && l !== 3) continue;
    const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, P = u => [A[0] + ux * u, A[1] + uz * u], out = [uz, -ux];
    for (const [p, q, , v0, v1] of split([[P(s.u0), P(s.u1), 0]], near)) {
      const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; let k = 0; for (const d of [.12, .35]) if ((k = around(mx + out[0] * d, mz + out[1] * d))) break;
      const u0 = s.u0 + v0, u1 = s.u0 + v1, front = b.w[ri][i] === '1' && l === 2;
      if (k === 1) add(p, q, 2); else if (k === 2) o.push([ri, i, u0, u1, front ? 1 : 4]); else o.push([ri, i, u0, u1, l === 3 ? 3 : front ? 1 : 2]);
    }
  }
  o.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  let open = []; for (const q of o) { const p = open.at(-1); p && p[0] === q[0] && p[1] === q[1] && p[4] === q[4] && q[2] - p[3] < .06 ? p[3] = Math.max(p[3], q[3]) : open.push(q); }
  // The far side of a very thin building is a back wall, not the end of a portico; narrow leftovers are walls too
  open = open.filter(q => { const len = q[3] - q[2], [ri, i, u0, u1] = q; if (q[4] === 4 || (q[4] === 1 && len > 1.6) || (q[4] === 3 && len > 1.3) || (q[4] === 2 && len > 1.5 && len < D * 1.7)) return true;
    const ring = b.p[ri], A = ring[i], B = ring[(i + 1) % ring.length], L = dist(A, B), P = u => [A[0] + (B[0] - A[0]) * u / L, A[1] + (B[1] - A[1]) * u / L]; add(P(u0), P(u1), 2); return false; });
  const walls = [];                            // join straight runs of the same type
  for (const [t, l] of inner) { const rest = l.slice(); while (rest.length) { let [a, c] = rest.pop(), grew = true;
    while (grew) { grew = false; for (let i = 0; i < rest.length; i++) { const [p, q] = rest[i]; const u = Math.abs(cross(a, c, p)) / dist(a, c) < .04 && Math.abs(cross(a, c, q)) / dist(a, c) < .04; if (!u) continue; if (dist(q, a) < .06) a = p; else if (dist(c, p) < .06) c = q; else continue; rest.splice(i, 1); grew = true; break; } }
    if (dist(a, c) > .05) walls.push([r2(a[0]), r2(a[1]), r2(c[0]), r2(c[1]), t]); } }
  return { g: res.solid, f: res.portico, q: res.passage, o: open.map(q => [q[0], q[1], r2(q[2]), r2(q[3]), q[4]]), i: walls };
}
