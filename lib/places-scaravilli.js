// Piazza Scaravilli in the university quarter (Trenti and Vignali, 1951-55): a square inside a ring of brick porticoes, open to Via Zamboni through a double row of arches.
// Drawn from photographs of the Via Zamboni wing (square side and a view along the portico); the other three sides, not in the photographs, repeat its design.
import { C, BRICK, STONE, PLASTER, GLASS, METAL, DOOR } from './places-kit.js';
import { fronts, along, row, len } from './places-common.js';
const ID = 2005836, H = 9.1, SP = 3.2, RISE = 1.5, brick = '#bd8468', pale = '#d9d4ca', plaster = '#e2ddd2', corten = '#4b2a20', roof = 1.0, IN = 2.9;
const TOP = 5.0;                                            // top of the piece of front that rests on one pair of pillars
const bays = f => Math.max(3, Math.round(f.L/4.2)), even = f => Array.from({ length: bays(f)+1 }, (_, i) => f.L*i/bays(f)), foot = (f, i) => Math.min(f.L-.26, Math.max(.26, even(f)[i])), cross = (a, b, p) => (b[0]-a[0])*(p[1]-a[1]) - (b[1]-a[1])*(p[0]-a[0]);
// a ring moved outwards (d > 0) edge by edge
function offset(r, ds) { let A = 0; r.forEach((p, i) => { const q = r[(i+1)%r.length]; A += p[0]*q[1]-q[0]*p[1]; }); const s = A > 0 ? 1 : -1, n = r.length, line = i => { const p = r[i], q = r[(i+1)%n], L = len(p, q), d = Array.isArray(ds) ? ds[i] : ds, nx = (q[1]-p[1])/L*s*d, nz = -(q[0]-p[0])/L*s*d; return [p[0]+nx, p[1]+nz, q[0]-p[0], q[1]-p[1]]; };
  return r.map((p, i) => { const a = line((i+n-1)%n), b = line(i), D = a[2]*b[3]-a[3]*b[2]; if (Math.abs(D) < 1e-3*len([0,0],[a[2],a[3]])*len([0,0],[b[2],b[3]])) return [b[0], b[1]]; const t = ((b[0]-a[0])*b[3]-(b[1]-a[1])*b[2])/D; return [a[0]+a[2]*t, a[1]+a[3]*t]; }); }
// the street front, the court front behind it, and where the pillars of each front stand (distances from its left end).
// The street pillars answer the court's, and the two corners of the side porticoes: a cross vault has a support at all four corners.
function layout(b) {
  const fl = fronts(b, .05), street = fl.reduce((a, f) => f.L > a.L ? f : a), far = f => Math.abs(cross(street.l, street.r, [(f.l[0]+f.r[0])/2, (f.l[1]+f.r[1])/2]));
  const zam = fl.filter(f => f !== street).reduce((m, f) => !m || far(f) < far(m) ? f : m, null), on = p => ((p[0]-street.l[0])*(street.r[0]-street.l[0]) + (p[1]-street.l[1])*(street.r[1]-street.l[1]))/street.L;
  const keys = [0, ...even(zam).map((_, i) => on(along(zam.l, zam.r, foot(zam, i), -.25))), on(b.p[0][1]), street.L].sort((a, c) => a-c), us = [0];
  for (let k = 1; k < keys.length; k++) { const gap = keys[k]-keys[k-1], n = Math.round(gap/4.2) || 1; if (gap > 1) for (let i = 1; i <= n; i++) us.push(keys[k-1] + gap*i/n); }
  return { fl, street, zam, stops: f => f === street ? us : even(f) };
}
// distance from a point, going in the direction d, to the nearest of the walls
const reach = (p, d, walls) => walls.reduce((m, [a, c]) => { const ex = c[0]-a[0], ez = c[1]-a[1], den = d[0]*ez - d[1]*ex; if (Math.abs(den) < 1e-6) return m; const t = ((a[0]-p[0])*ez - (a[1]-p[1])*ex)/den, s = ((a[0]-p[0])*d[1] - (a[1]-p[1])*d[0])/den; return t > 0 && s > -.01 && s < 1.01 && t < m ? t : m; }, 1e9);
function* build(K, G, B, ctx) {
  const b = B.get(ID);      // drawn flat: the shader lays every vertex on the ground by itself (adding the height here would count it twice)
  const o = b.p[0], court = b.p[1], { fl, street, zam, stops } = layout(b);
  const a6 = o[6], q0 = o[0], north = (u, w) => { const L = len(a6, q0), c = (q0[0]-a6[0])/L, s = (q0[1]-a6[1])/L; return [a6[0]+c*u-s*w, a6[1]+s*u+c*w]; };
  // the walls at the back of the porticoes: the vaults reach them
  const backs = [[o[5], o[6]], [o[0], o[1]], [o[1], o[2]], [o[2], o[4]], [north(.05, 3.5), north(23.7, 3.5)], [north(28.7, 3.5), north(len(a6, q0), 3.5)]];
  const win = { y: 5.35, w: 1.2, h: 2.65, t: 's', rise: .16, fill: GLASS, d: .24, f: [.09, .015, '#8d8378', STONE] }, mids = us => us.slice(1).map((u, i) => (u+us[i])/2), windows = us => mids(us).map(u => ({ ...win, u }));
  const detail = us => { if (K.far) return; const L = us.at(-1), n = us.length-1; for (const u of mids(us)) { K.box(u-.6, u+.6, 5.35, 5.42, -.22, -.14, PLASTER, '#efece4'); for (const x of [-.57, 0, .57]) K.box(u+x-.035, u+x+.035, 5.42, 7.86, -.22, -.14, PLASTER, '#efece4'); K.box(u-.6, u+.6, 7.3, 7.36, -.22, -.14, PLASTER, '#efece4');
      K.box(u-.74, u+.74, 5.23, 5.35, -.05, .16, STONE, '#b9b1a4', { bottom: true }); for (const y of [5.42, 6.3]) K.box(u-.68, u+.68, y, y+.035, .1, .14, METAL, C.iron, { bottom: true, back: true }); for (let k = 0; k <= 9; k++) K.box(u-.68+k*.151-.009, u-.68+k*.151+.009, 5.42, 6.3, .11, .13, METAL, C.iron); }
    for (let i = 1; i < n; i += 3) for (const [y0, y1] of [[0, SP], [SP, H-.2]]) K.rod([us[i], y0, .07], [us[i], y1, .07], .045, .045, METAL, '#5a3427', 6);      // two lengths: the lower one falls with its pillar
    K.box(0, L, 5.05, 5.09, 0, .03, METAL, '#5a3427'); K.box(0, L, H-.02, H+.13, .3, .46, METAL, '#6f7f78', { bottom: true }); };
  // ---- the arches: pale cross-shaped pillars, plain blocks for capitals, one storey of brick above
  for (const f of fl) { const us = stops(f), n = us.length-1, mid = mids(us), L = K.edge(f.l, f.r), y0 = K.far ? 0 : SP;
    const arches = mid.map((u, i) => ({ u, y: y0, w: us[i+1]-us[i]-.52, h: (K.far ? SP : 0)+RISE, t: 'r', rise: RISE, open: true, f: [.26, .012, '#b4775c', BRICK] }));
    const front = { k: BRICK, c: brick, thick: .5, back: [PLASTER, plaster] };
    // one piece of wall a bay under the windows: a bay can be taken out by itself (layers/colonne.js)
    if (K.far) K.wall(0, L, y0, H, 0, { ...front, holes: [...arches, ...windows(us)] }); else { arches.forEach((a, i) => K.wall(us[i], us[i+1], y0, TOP, 0, { ...front, holes: [a] })); K.wall(0, L, TOP, H, 0, { ...front, holes: windows(us) }); K.quad([0, TOP, -.5], [L, TOP, -.5], [L, TOP, 0], [0, TOP, 0], PLASTER, plaster); } detail(us);
    if (!K.far) for (let i = 0; i <= n; i++) { const u = Math.min(L-.26, Math.max(.26, us[i])); K.box(u-.25, u+.25, 0, SP-.28, -.38, -.12, STONE, pale, { back: true }); K.box(u-.15, u+.15, 0, SP-.28, -.49, -.01, STONE, pale, { back: true }); K.box(u-.29, u+.29, SP-.28, SP, -.55, .05, STONE, '#e3dfd6', { back: true, bottom: true }); K.box(u-.28, u+.28, 0, .12, -.53, .03, STONE, '#8f8a82', { back: true }); }
    K.shed(-.05, L+.05, -.05, .42, H, H+.02); yield; K.edge(f.l, f.r);
    if (!K.far && f !== zam) { const c = (f.r[0]-f.l[0])/L, s = (f.r[1]-f.l[1])/L, inward = [s, -c], deep = u => { const t = reach(along(f.l, f.r, u), inward, backs) - .26; return t > 3 && t < 7 ? t : 0; };
      for (let i = 0; i < n; i++) { const d = Math.max(deep(us[i]+.1), deep(us[i+1]-.1)) || (f === street ? 5.95 : 4.9); K.vault(us[i]+.04, us[i+1]-.04, -d, -.48, SP-.05, 1.62, plaster); if (i % 2) K.lathe(mid[i], f === street ? -3.1 : -2.6, [[.02,4.72],[.13,4.6],[.16,4.42],[0,4.36]], GLASS, '#fff1cf', { n: 10 }); }
      // a stone corbel under each corner of a vault that lands on a wall
      for (const u of us) { const v = Math.min(L-.18, Math.max(.18, u)), d = deep(v); if (d) { K.box(v-.16, v+.16, SP-.17, SP+.02, -d-.04, -d+.17, STONE, pale, { bottom: true }); K.box(v-.09, v+.09, SP-.36, SP-.17, -d-.04, -d+.09, STONE, pale, { bottom: true }); } } }
    yield; }
  K.world();
  // ---- the north side, towards Via 20 ottobre: brick, two rows of windows, the passage
  const a = o[6], q = o[0], N = (u, w) => { const L = len(a, q), c = (q[0]-a[0])/L, s = (q[1]-a[1])/L; return [a[0]+c*u-s*w, a[1]+s*u+c*w]; }, LN = len(a, q), gate = { u: LN-26.2, y: 0, w: 4.6, h: 4.7, t: 'r', rise: 1.6, open: true, f: [.3, .03, '#b4775c', BRICK] };
  { const L = K.edge(q, a), n = 11, us = Array.from({ length: n+1 }, (_, i) => L*i/n), up = windows(us), low = row(n, 0, L, { y: 1.3, w: 1.3, h: 2.1, t: 's', rise: .16, fill: GLASS, d: .24, f: [.09, .015, '#8d8378', STONE] }).filter(h => Math.abs(h.u-gate.u) > 3.4);
    K.wall(0, L, 0, H, 0, { k: BRICK, c: brick, thick: .4, back: [PLASTER, plaster], holes: [gate, ...low, ...up] }); detail(us); K.shed(-.05, L+.05, -.05, .42, H, H+.02); K.world(); }
  yield;
  // ---- walls behind the porticoes, seen from the square
  // a wall of the portico is drawn towards the side where the portico's floor is
  const floor = b.gf.f[0][0], under = (x, z) => floor.reduce((v, a, i) => { const c = floor[(i+floor.length-1)%floor.length]; return (a[1] > z) !== (c[1] > z) && x < (c[0]-a[0])*(z-a[1])/(c[1]-a[1])+a[0] ? !v : v; }, false);
  const turned = (p, r) => { const d = .6/len(p, r); return under((p[0]+r[0])/2 - (r[1]-p[1])*d, (p[1]+r[1])/2 + (r[0]-p[0])*d) ? [p, r] : [r, p]; };
  const inner = (p, r, holes = () => [], way = null, from = 1.5) => { [p, r] = turned(p, r); const L = K.edge(p, r);
    // way: the corner from which the neighbour's portico runs on into this one, through an arch as wide as theirs
    const u = way && (len(p, way) < 1 ? from : L-from), gap = way ? [{ u, y: 0, w: 2.28, h: 4.38, t: 'r', rise: 1.14, open: true, f: [.18, .03, '#b9b1a4', STONE] }] : [];
    K.wall(0, L, 0, 5, .26, { k: PLASTER, c: '#d3b79b', holes: [...gap, ...holes(L).filter(h => !way || Math.abs(h.u-u) > 2.6)], ...(way && { thick: .26, back: [PLASTER, plaster] }) });
    if (!K.far) for (const [x0, x1] of way ? [[0, u-1.14], [u+1.14, L]] : [[0, L]]) K.box(x0, x1, 0, .35, .26, .29, STONE, '#9d958a'); K.world(); };
  const doors = L => row(Math.max(1, Math.round(L/6.5)), 0, L, { y: 0, w: 1.7, h: 2.75, t: 'q', fill: DOOR, c: '#5d3b28', d: .2, f: [.16, .06, '#b9b1a4', STONE] });
  if (!K.far) { inner(o[5], o[6], doors, o[5]); inner(o[0], o[1], doors); inner(o[1], o[2], doors); inner(o[2], o[4], undefined, o[4], 1.15); inner(N(.05, 3.5), N(23.7, 3.5), doors); inner(N(28.7, 3.5), N(LN, 3.5), doors);
    for (const [p, r] of [[N(23.7, 3.5), N(23.7, 0)], [N(28.7, 0), N(28.7, 3.5)]]) { let [x, y] = [p, r]; if (cross(x, y, N(26.2, 1.7)) < 0) [x, y] = [y, x]; const L = K.edge(x, y); K.wall(0, L, 0, 5, 0, { k: PLASTER, c: '#d3b79b' }); K.world(); }
    for (const f of b.gf.f) K.lid(f[0], 4.86, PLASTER, '#cfc8ba', -1, f.slice(1));
    // notice boards of the faculty: sheets of paper pinned one over the other
    let s = 7; const R = () => (s = s*16807 % 2147483647)/2147483647; for (const [p, r] of [[o[5], o[6]], [o[0], o[1]], [N(.05, 3.5), N(23.7, 3.5)], [N(28.7, 3.5), N(LN, 3.5)]]) { const [x, y] = turned(p, r), L = K.edge(x, y), n = Math.max(1, Math.round(L/6.5)); for (let i = 1; i < n; i++) { const u = L*i/n; K.box(u-1, u+1, 1, 2.15, .26, .30, METAL, '#565b5e'); for (let k = 0; k < 13; k++) { const x0 = u-.95+R()*1.6, y0 = 1.03+R()*.75, w = .18+R()*.12; K.box(x0, x0+w, y0, y0+w*1.4, .30, .304+k*.0008, PLASTER, ['#f3f0e6', '#f3f0e6', '#e8c93c', '#d85a3a', '#6aa3c8', '#dfe6d4', '#e79ab0'][Math.floor(R()*7)]); } } K.world(); } }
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
}
const BENCH = W => [[.4, W*3-.1], [W*4+.1, W*5]], CUBES = [[6, 7.5], [13, 7.5], [22, 7.5], [29, 7.5], [9.5, 13], [25, 13]];
// The porticoes as layers/colonne.js needs them: pale pillars, and behind each arch the vault that comes down with it
export function scaravilliArcades(B) {
  const b = B.get(ID); if (!b) return []; const { fl, street, zam, stops } = layout(b);
  return fl.map(f => ({ l: f.l, r: f.r, L: f.L, n: stops(f).length-1, us: stops(f), spring: SP, rise: RISE, top: TOP, thick: .5, depth: f === zam ? .6 : f === street ? 6.05 : 5.5, y0: SP - .12, rad: .27, hw: .26, colour: pale, stone: true, square: true, warp: () => 0 }));      // warp: stands on the ground itself, not at one level
}
export default [{ name: 'Piazza Scaravilli', x: 740, z: -362, r: 42, build, solid(geo, B) { const b = B.get(ID); if (!b) return;
  for (const p of geo.posts.near(740, -362, 60)) if (p.col?.id === ID) p.off = true;      // the supports the map plans for this building are not where its pillars stand: nobody walks into thin air
  const { fl, zam: z, stops } = layout(b); for (const f of fl) for (const u of stops(f)) geo.addPost(...along(f.l, f.r, Math.min(f.L-.27, Math.max(.27, u)), -.25), .27);
  const W = z.L/bays(z), P = (u, w) => along(z.l, z.r, u, w), box = (u0, u1, w0, w1) => { const r = [P(u0, w0), P(u1, w0), P(u1, w1), P(u0, w1)]; r.forEach((p, i) => geo.addWall(p, r[(i+1)%4])); };
  for (const [u0, u1] of BENCH(W)) box(u0, u1, .35, .85); for (const u of [W*5+.02, W*7.6]) box(u, u+.38, .35, .85); for (const [u, w] of CUBES) box(u-.55, u+.55, w-.55, w+.55); for (const u of [W*3+1.4, W*4-1.4]) geo.addPost(...P(u, -.3), .1); } }];
