// Piazza Scaravilli in the university quarter (Trenti and Vignali, 1951-55): a square inside a ring of brick porticoes, open to Via Zamboni through a double row of arches.
// Drawn from photographs of the Via Zamboni wing (square side and a view along the portico); the other three sides, not in the photographs, repeat its design.
import { C, BRICK, STONE, PLASTER, GLASS, METAL, DOOR } from './places-kit.js';
import { fronts, along, row, posts, len } from './places-common.js';
const ID = 2005836, H = 9.1, SP = 3.2, RISE = 1.5, brick = '#bd8468', pale = '#d9d4ca', plaster = '#e2ddd2', corten = '#4b2a20', roof = 1.0, IN = 2.9;
const TOP = 5.0;                                            // top of the piece of front that rests on one pair of pillars
const bays = f => Math.max(3, Math.round(f.L/4.2)), cross = (a, b, p) => (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0]);
// a ring moved outwards (d > 0) edge by edge
function offset(r, ds) { let A = 0; r.forEach((p, i) => { const q = r[(i+1)%r.length]; A += p[0]*q[1]-q[0]*p[1]; }); const s = A > 0 ? 1 : -1, n = r.length, line = i => { const p = r[i], q = r[(i+1)%n], L = len(p, q), d = Array.isArray(ds) ? ds[i] : ds, nx = (q[1]-p[1])/L*s*d, nz = -(q[0]-p[0])/L*s*d; return [p[0]+nx, p[1]+nz, q[0]-p[0], q[1]-p[1]]; };
  return r.map((p, i) => { const a = line((i+n-1)%n), b = line(i), D = a[2]*b[3]-a[3]*b[2]; if (Math.abs(D) < 1e-3*len([0,0],[a[2],a[3]])*len([0,0],[b[2],b[3]])) return [b[0], b[1]]; const t = ((b[0]-a[0])*b[3]-(b[1]-a[1])*b[2])/D; return [a[0]+a[2]*t, a[1]+a[3]*t]; }); }
function* build(K, G, B, ctx) {
  const b = B.get(ID), hgt = ctx.geo.height, base = hgt?.(740, -362) ?? 0; if (hgt) K.warp = (x, y, z) => [x, y + hgt(x, z) - base, z];
  const far2 = f => Math.abs(cross(street.l, street.r, [(f.l[0]+f.r[0])/2, (f.l[1]+f.r[1])/2]));
  const o = b.p[0], court = b.p[1], fl = fronts(b, .05), street = fl.reduce((a, f) => f.L > a.L ? f : a);
  const zam = fl.filter(f => f !== street).reduce((m, f) => far2(f) < far2(m) ? f : m);
  const windows = (n, L) => row(n, 0, L, { y: 5.35, w: 1.2, h: 2.65, t: 's', rise: .16, fill: GLASS, d: .24, f: [.09, .015, '#8d8378', STONE] });
  const detail = (n, L) => { if (K.far) return; const W = L/n; for (let i = 0; i < n; i++) { const u = W*(i+.5); K.box(u-.6, u+.6, 5.35, 5.42, -.22, -.14, PLASTER, '#efece4'); for (const x of [-.57, 0, .57]) K.box(u+x-.035, u+x+.035, 5.42, 7.86, -.22, -.14, PLASTER, '#efece4'); K.box(u-.6, u+.6, 7.3, 7.36, -.22, -.14, PLASTER, '#efece4');
      K.box(u-.74, u+.74, 5.23, 5.35, -.05, .16, STONE, '#b9b1a4', { bottom: true }); for (const y of [5.42, 6.3]) K.box(u-.68, u+.68, y, y+.035, .1, .14, METAL, C.iron, { bottom: true, back: true }); for (let k = 0; k <= 9; k++) K.box(u-.68+k*.151-.009, u-.68+k*.151+.009, 5.42, 6.3, .11, .13, METAL, C.iron); }
    for (let i = 1; i < n; i += 3) { K.rod([W*i, SP, .07], [W*i, H-.2, .07], .045, .045, METAL, '#5a3427', 6); K.rod([W*i, .1, .1], [W*i, SP, .1], .045, .045, METAL, '#5a3427', 6); }
    K.box(0, L, 5.05, 5.09, 0, .03, METAL, '#5a3427'); K.box(0, L, H-.02, H+.13, .3, .46, METAL, '#6f7f78', { bottom: true }); };
  // ---- the arches: pale cross-shaped pillars, plain blocks for capitals, one storey of brick above
  for (const f of fl) { const n = bays(f), L = K.edge(f.l, f.r), W = L/n, y0 = K.far ? 0 : SP;
    const arches = Array.from({ length: n }, (_, i) => ({ u: W*(i+.5), y: y0, w: W-.52, h: (K.far ? SP : 0)+RISE, t: 'r', rise: RISE, open: true, f: [.26, .012, '#b4775c', BRICK] }));
    const front = { k: BRICK, c: brick, thick: .5, back: [PLASTER, plaster] };
    // one piece of wall a bay under the windows: a bay can be taken out by itself (layers/colonne.js)
    if (K.far) K.wall(0, L, y0, H, 0, { ...front, holes: [...arches, ...windows(n, L)] }); else { arches.forEach((a, i) => K.wall(W*i, W*(i+1), y0, TOP, 0, { ...front, holes: [a] })); K.wall(0, L, TOP, H, 0, { ...front, holes: windows(n, L) }); K.quad([0, TOP, -.5], [L, TOP, -.5], [L, TOP, 0], [0, TOP, 0], PLASTER, plaster); } detail(n, L);
    if (!K.far) for (let i = 0; i <= n; i++) { const u = Math.min(L-.26, Math.max(.26, W*i)); K.box(u-.25, u+.25, 0, SP-.28, -.38, -.12, STONE, pale, { back: true }); K.box(u-.15, u+.15, 0, SP-.28, -.49, -.01, STONE, pale, { back: true }); K.box(u-.29, u+.29, SP-.28, SP, -.55, .05, STONE, '#e3dfd6', { back: true, bottom: true }); K.box(u-.28, u+.28, 0, .12, -.53, .03, STONE, '#8f8a82', { back: true }); }
    K.shed(-.05, L+.05, -.05, .42, H, H+.02); yield; K.edge(f.l, f.r);
    if (!K.far && f !== zam) for (let i = 0; i < n; i++) { K.vault(W*i+.04, W*(i+1)-.04, f === street ? -5.95 : -4.9, -.48, SP-.05, 1.62, plaster); if (i % 2) K.lathe(W*(i+.5), f === street ? -3.1 : -2.6, [[.02,4.72],[.13,4.6],[.16,4.42],[0,4.36]], GLASS, '#fff1cf', { n: 10 }); }
    yield; }
  K.world();
  // ---- the north side, towards Via 20 ottobre: brick, two rows of windows, the passage
  const a = o[6], q = o[0], N = (u, w) => { const L = len(a, q), c = (q[0]-a[0])/L, s = (q[1]-a[1])/L; return [a[0]+c*u-s*w, a[1]+s*u+c*w]; }, LN = len(a, q), gate = { u: LN-26.2, y: 0, w: 4.6, h: 4.7, t: 'r', rise: 1.6, open: true, f: [.3, .03, '#b4775c', BRICK] };
  { const L = K.edge(q, a), n = 11, up = windows(n, L), low = row(n, 0, L, { y: 1.3, w: 1.3, h: 2.1, t: 's', rise: .16, fill: GLASS, d: .24, f: [.09, .015, '#8d8378', STONE] }).filter(h => Math.abs(h.u-gate.u) > 3.4);
    K.wall(0, L, 0, H, 0, { k: BRICK, c: brick, thick: .4, back: [PLASTER, plaster], holes: [gate, ...low, ...up] }); detail(n, L); K.shed(-.05, L+.05, -.05, .42, H, H+.02); K.world(); }
  yield;
  // ---- walls behind the porticoes, seen from the square
  const mid = [734, -364], inner = (p, r, holes = () => []) => { if (cross(p, r, mid) < 0) [p, r] = [r, p]; const L = K.edge(p, r); K.wall(0, L, 0, 5, .26, { k: PLASTER, c: '#d3b79b', holes: holes(L) }); if (!K.far) K.box(0, L, 0, .35, .26, .29, STONE, '#9d958a'); K.world(); };
  const doors = L => row(Math.max(1, Math.round(L/6.5)), 0, L, { y: 0, w: 1.7, h: 2.75, t: 'q', fill: DOOR, c: '#5d3b28', d: .2, f: [.16, .06, '#b9b1a4', STONE] });
  if (!K.far) { inner(o[5], o[6], doors); inner(o[0], o[1], doors); inner(o[1], o[2], doors); inner(o[2], o[4]); inner(N(1.75, 3.5), N(23.7, 3.5), doors); inner(N(28.7, 3.5), N(LN, 3.5), doors);
    for (const [p, r] of [[N(23.7, 3.5), N(23.7, 0)], [N(28.7, 0), N(28.7, 3.5)]]) { let [x, y] = [p, r]; if (cross(x, y, N(26.2, 1.7)) < 0) [x, y] = [y, x]; const L = K.edge(x, y); K.wall(0, L, 0, 5, 0, { k: PLASTER, c: '#d3b79b' }); K.world(); }
    for (const f of b.gf.f) K.lid(f[0], 4.86, PLASTER, '#cfc8ba', -1, f.slice(1));
    // notice boards of the faculty: sheets of paper pinned one over the other
    let s = 7; const R = () => (s = s*16807 % 2147483647)/2147483647; for (const [p, r] of [[o[5], o[6]], [o[0], o[1]], [N(1.75, 3.5), N(23.7, 3.5)], [N(28.7, 3.5), N(LN, 3.5)]]) { const [x, y] = cross(p, r, mid) < 0 ? [r, p] : [p, r], L = K.edge(x, y), n = Math.max(1, Math.round(L/6.5)); for (let i = 1; i < n; i++) { const u = L*i/n; K.box(u-1, u+1, 1, 2.15, .26, .30, METAL, '#565b5e'); for (let k = 0; k < 13; k++) { const x0 = u-.95+R()*1.6, y0 = 1.03+R()*.75, w = .18+R()*.12; K.box(x0, x0+w, y0, y0+w*1.4, .30, .304+k*.0008, PLASTER, ['#f3f0e6', '#f3f0e6', '#e8c93c', '#d85a3a', '#6aa3c8', '#dfe6d4', '#e79ab0'][Math.floor(R()*7)]); } } K.world(); } }
  yield;
  // ---- low tiled roof with its ridge all round
  const n4 = [4, 6].map(i => i), ridgeIn = offset(court, IN), ridgeOut = offset(o, o.map((_, i) => n4.includes(i) ? -3 : 0)), y = H+.02, R = H+roof;
  court.forEach((p, i) => { const j = (i+1)%4, v = [p, court[j], ridgeIn[j], ridgeIn[i]]; const up = cross(v[0], v[1], v[2]) < 0 ? [0,1,2,3] : [1,0,3,2]; const h = [y, y, R, R]; K.quad(...up.map(k => [v[k][0], h[k], v[k][1]]), 0, C.roof); });
  for (const i of n4) { const j = (i+1)%7, v = [o[i], o[j], ridgeOut[j], ridgeOut[i]], h = [y, y, R, R], up = cross(v[0], v[1], v[2]) < 0 ? [0,1,2,3] : [1,0,3,2]; K.quad(...up.map(k => [v[k][0], h[k], v[k][1]]), 0, C.roof); }
  K.lid(ridgeOut, R, 0, C.roof, 1, [ridgeIn]); yield;
  // ---- the square: pale slabs, long benches of rusted steel with white tops in front of the arches, the steel portal, stone cubes, bollards
  const z = zam;
  if (G) { G.turn(z.l[0], z.l[1], Math.atan2(-(z.r[1]-z.l[1]), z.r[0]-z.l[0])); G.poly([court], 1, '#b3aea4'); for (const f of b.gf.f) G.poly(f, 8, '#94705c'); }
  if (!K.far) { const L = K.edge(z.l, z.r), W = L/bays(z); for (const [u0, u1] of BENCH(W)) { K.box(u0, u1, 0, .42, .35, .85, METAL, corten, { back: true }); K.box(u0-.02, u1+.02, .42, .47, .33, .87, STONE, '#ece8df', { back: true, bottom: true }); }
    { const u0 = W*5+.02, u1 = W*7.6; for (const u of [u0, u1]) K.box(u, u+.38, 0, 3.7, .35, .85, METAL, corten, { back: true }); K.box(u0, u1+.38, 3.7, 4.0, .35, .85, METAL, corten, { back: true, bottom: true }); }
    for (const [u, w] of CUBES) { K.box(u-.55, u+.55, 0, .68, w-.55, w+.55, STONE, '#d5cfc2', { back: true }); K.box(u-.58, u+.58, .68, .74, w-.58, w+.58, STONE, '#e6e1d6', { back: true, bottom: true }); }
    for (const u of [W*3+1.4, W*4-1.4]) K.lathe(u, -.3, [[.08,0],[.08,.8],[.06,.88],[0,.9]], METAL, '#3b3f42', { n: 9 }); K.world(); }
  K.warp = null;
}
const BENCH = W => [[.4, W*3-.1], [W*4+.1, W*5]], CUBES = [[6, 7.5], [13, 7.5], [22, 7.5], [29, 7.5], [9.5, 13], [25, 13]];
// The porticoes as layers/colonne.js needs them: pale pillars, and behind each arch the vault that comes down with it
export function scaravilliArcades(B, height) {
  const b = B.get(ID); if (!b) return []; const fl = fronts(b, .05), street = fl.reduce((a, f) => f.L > a.L ? f : a), base = height?.(740, -362) ?? 0;
  const d = f => Math.abs(cross(street.l, street.r, [(f.l[0]+f.r[0])/2, (f.l[1]+f.r[1])/2])), zam = fl.filter(f => f !== street).reduce((m, f) => !m || d(f) < d(m) ? f : m, null);
  return fl.map(f => ({ l: f.l, r: f.r, L: f.L, n: bays(f), spring: SP, rise: RISE, top: TOP, thick: .5, depth: f === zam ? .6 : f === street ? 6.05 : 5, y0: SP - .12, rad: .27, hw: .26, colour: pale, stone: true, square: true,
    warp: height ? (x, z) => height(x, z) - base : null }));
}
export default [{ name: 'Piazza Scaravilli', x: 740, z: -362, r: 42, build, solid(geo, B) { const b = B.get(ID); if (!b) return;
  for (const p of geo.posts.near(740, -362, 60)) if (p.col?.id === ID) p.off = true;      // the supports the map plans for this building are not where its pillars stand: nobody walks into thin air
  const fl = fronts(b, .05), street = fl.reduce((a, f) => f.L > a.L ? f : a); for (const f of fl) posts(geo, f.l, f.r, bays(f), .27, .25);
  const z = fl.filter(f => f !== street).reduce((m, f) => { const d = f => Math.abs(cross(street.l, street.r, [(f.l[0]+f.r[0])/2, (f.l[1]+f.r[1])/2])); return !m || d(f) < d(m) ? f : m; }, null), W = z.L/bays(z), P = (u, w) => along(z.l, z.r, u, w), box = (u0, u1, w0, w1) => { const r = [P(u0, w0), P(u1, w0), P(u1, w1), P(u0, w1)]; r.forEach((p, i) => geo.addWall(p, r[(i+1)%4])); };
  for (const [u0, u1] of BENCH(W)) box(u0, u1, .35, .85); for (const u of [W*5+.02, W*7.6]) box(u, u+.38, .35, .85); for (const [u, w] of CUBES) box(u-.55, u+.55, w-.55, w+.55); for (const u of [W*3+1.4, W*4-1.4]) geo.addPost(...P(u, -.3), .1); } }];
