// Shared by all places: arcaded palaces on the real footprint, their inner walls and collisions, and small helpers.
import { C, col, BRICK, STONE, PLASTER, VOID, CARVED, CURTAIN, DOOR, GLASS, ringArea } from './places-kit.js';

const edgeOf = (b, ri, i) => [b.p[ri][i], b.p[ri][(i + 1) % b.p[ri].length]], len = (a, b) => Math.hypot(b[0]-a[0], b[1]-a[1]);
export const centre = r => r.reduce((s, q) => [s[0] + q[0]/r.length, s[1] + q[1]/r.length], [0, 0]);
// The arcaded fronts of a building, nearly straight runs joined: { l, r left and right end seen from outside, L, edges }
export function fronts(b, bend = .12) {
  const out = []; for (const o of b.gf?.o || []) { if (o[4] !== 5) continue; const [p, q] = edgeOf(b, o[0], o[1]), a = Math.atan2(q[1]-p[1], q[0]-p[0]), e = out.at(-1), full = o[2] < .3 && o[3] > len(p, q) - .3, P = u => [p[0] + (q[0]-p[0])*u/len(p, q), p[1] + (q[1]-p[1])*u/len(p, q)], s = P(o[2]), t = P(o[3]);
    if (e && len(e.l, s) < .4 && Math.abs(Math.sin(a - e.a)) < bend) { e.l = t; e.edges.push(o); } else out.push({ l: t, r: s, a, edges: [o] }); }
  if (out.length > 1 && len(out.at(-1).l, out[0].r) < .4 && Math.abs(Math.sin(out[0].a - out.at(-1).a)) < bend) { out[0].r = out.at(-1).r; out[0].edges.push(...out.pop().edges); }
  for (const f of out) f.L = len(f.l, f.r); return out;
}
export const along = (l, r, u, w = 0) => { const L = len(l, r), c = (r[0]-l[0])/L, s = (r[1]-l[1])/L; return [l[0] + c*u - s*w, l[1] + s*u + c*w]; };      // w outwards
// Columns or piers of an arcade as obstacles
export function posts(geo, l, r, n, rad = .3, back = .3, ends = true) { const L = len(l, r); for (let i = ends ? 0 : 1; i <= (ends ? n : n - 1); i++) { const u = Math.min(L - rad, Math.max(rad, L*i/n)); geo.addPost(...along(l, r, u, -back), rad); } }

// An open arcade on the current edge. The wall rests on columns (o.col) or runs down as piers.
// o: n bays, T top, sp springing height, hw half width of a pier or impost, k/c wall, f frame of the arches, t type, thick
export function arcade(K, u0, u1, o) {
  const { n, T, sp, hw = .32, k = BRICK, c = C.brick, thick = .55, t = 'r', ends = true } = o, W = (u1 - u0) / n, holes = [], w = W - 2*hw;
  const rise = o.rise ?? (t === 'p' ? w*.75 : w/2), cols = !!o.col, y0 = cols && !K.far ? sp : 0;
  // noted for the columns that break (lib/portico-hand.js)
  K.note({ l: K.toWorld(u0, 0), r: K.toWorld(u1, 0), n, base: K.o[1], spring: sp, rise, top: T, thick, rad: o.col && o.col.r > .05 ? o.col.r : hw, hw, square: !o.col, colour: o.col?.c || c, stone: !!o.col });
  for (let i = 0; i < n; i++) holes.push({ u: u0 + W*(i+.5), y: y0, w, h: (cols && !K.far ? 0 : sp) + rise, t, rise, open: true, f: o.f, inner: o.inner });
  K.quiet = true; K.wall(u0, u1, y0, T, 0, { k, c, holes, thick, back: o.back }); K.quiet = false; if (K.far) return W;
  if (cols) { K.quad([u0, sp, -thick], [u1, sp, -thick], [u1, sp, 0], [u0, sp, 0], PLASTER, col(c, .6));      // underside, hidden by the capitals
    for (let i = ends ? 0 : 1; i <= (ends ? n : n-1); i++) { const u = Math.min(u1 - o.col.r*1.2, Math.max(u0 + o.col.r*1.2, u0 + W*i)); K.column(u, -thick/2, sp, o.col.r, o.col); } }
  else if (o.imp !== 0) for (let i = 0; i <= n; i++) { const a = Math.max(u0, u0 + W*i - hw), b = Math.min(u1, u0 + W*i + hw); K.box(a - .04, b + .04, sp - .14, sp, -thick - .04, .05, STONE, o.imp || C.stone, { back: true, bottom: true }); K.box(a - .03, b + .03, 0, .32, -thick - .03, .04, STONE, C.stone, { back: true }); }
  return W;
}
// Everything of a building except its hand-made fronts: other walls, roof, the walls and ceiling under its portico
// s: h, side [kind, colour] of the other walls, skip(ri, i) edges drawn elsewhere, T ceiling height, inn colour inside, vault {n, sp, rise}, roof
export function carcass(K, G, b, s = {}) {
  const h = s.h ?? b.h, T = s.T ?? 5, [sk, sc] = s.side || [1, C.plaster], fr = new Set((b.gf?.o || []).filter(o => o[4] === 5).map(o => o[0] + ',' + o[1])); K.world(); K.at(...centre(b.p[0]));
  b.p.forEach((ring, ri) => ring.forEach((a, i) => { const c = ring[(i+1)%ring.length], w = b.w[ri][i]; if (s.skip?.(ri, i, a, c)) return; const L = len(a, c), os = (b.gf?.o || []).filter(o => o[0] === ri && o[1] === i), kind = w === '2' ? (s.party ?? 3) : sk, P = u => [a[0]+(c[0]-a[0])*u/L, a[1]+(c[1]-a[1])*u/L];
    if (fr.has(ri + ',' + i)) { let u = 0; for (const o of [...os.filter(o => o[4] === 5), [0, 0, L]]) { if (o[2]-u > .3) K.sideWall(P(u), P(o[2]), 0, h, kind, sc, b.r); u = Math.max(u, o[3]); } return; }      // only part of this wall is an arcade
    if (!os.length || K.far && !os.some(o => o[4] === 2 && o[3]-o[2] > L*.8)) return K.sideWall(a, c, 0, h, kind, sc, b.r); K.sideWall(a, c, T, h, kind, sc, b.r); let u = 0; for (const o of os) { if (o[2]-u > .05) K.sideWall(P(u), P(o[2]), 0, T, kind, sc, b.r, h); u = Math.max(u, o[3]);
      if (o[4] === 2) { const e = K.edge(P(o[3]), P(o[2])), r = Math.min(e/2 - .15, T - 2.6); if (r > .3) K.wall(0, e, T - r - .35, T, 0, { k: s.endK ?? PLASTER, c: sc, thick: .4, holes: [{ u: e/2, y: T - r - .35, w: e - .3, h: r, t: 'r', rise: r, open: true }] }); K.world(); } } if (L-u > .05) K.sideWall(P(u), c, 0, T, kind, sc, b.r, h); }));
  if (s.roof !== false) K.hip(b.p[0], h, s.slope ?? .34, s.over ?? .45, s.roofC ?? C.roof); if (b.p.length > 1 && s.roof !== false && false) K.lid(b.p[0], h, 0, C.roof);
  if (!b.gf || K.far) return; const inn = s.inn ?? '#d8a778', [ik, ic] = s.inner || [9, inn];
  for (const [x0, z0, x1, z1, t] of b.gf.i) { const L = K.edge([x0, z0], [x1, z1]); if (t === 3) { K.wall(0, L, 3.4, T, 0, { k: PLASTER, c: inn }); continue; }
    if (s.wallIn && t === 0 && L > 4) s.wallIn(K, L, T); else if (ik === 9 && L > 2) { const n = Math.max(1, Math.round(L/3.7)), w = L/n; for (let j = 0; j < n; j++) K.quad([w*j,0,0], [w*(j+1),0,0], [w*(j+1),T,0], [w*j,T,0], 9, inn, { sd: Math.abs(b.r*97 + (j+1)*.381 + x0*.137) % 1, H: T, w, uv: [[0,0],[1,0],[1,T],[0,T]] }); } else K.wall(0, L, 0, T, 0, { k: ik === 9 ? PLASTER : ik, c: ic }); }
  K.world(); for (const p of b.gf.f) for (const r of s.cut?.(p[0]) ?? [p[0]]) K.lid(r, T - .02, 7, col(inn, .8), -1, s.cut ? [] : p.slice(1));      // cut(ring) may split a ceiling in pieces (a taller gateway through the portico)
  for (const p of b.gf.q) K.lid(p[0], 3.4, 7, col(inn, .6), -1, p.slice(1));
  if (G) for (const p of b.gf.f) G.poly(p, s.floorKind ?? 4, s.floor ?? '#7a5a46'); if (G) for (const p of b.gf.q) G.poly(p, 3, '#8b8174');
}
// Vaults behind an arcade of n bays on the current edge, d deep
export function vaults(K, u0, u1, n, d, spring, rise, c) { const W = (u1-u0)/n; for (let i = 0; i < n; i++) K.vault(u0 + W*i + .05, u0 + W*(i+1) - .05, -d, -.5, spring, rise, c); }
export function chimney(K, x, z, y, h = 1.6, c = C.brick) { if (K.far) return; K.box(x-.35, x+.35, y-1.5, y+h, z-.3, z+.3, BRICK, c, { back: true }); K.box(x-.45, x+.45, y+h, y+h+.15, z-.4, z+.4, PLASTER, C.cotto, { back: true, bottom: true }); K.spire([[x-.4,z-.35],[x+.4,z-.35],[x+.4,z+.35],[x-.4,z+.35]], y+h+.15, y+h+.6, 0, C.roof); }
// A row of equal windows on the current wall: returned as holes
export const row = (n, u0, u1, o) => Array.from({ length: n }, (_, i) => ({ ...o, u: u0 + (u1-u0)*(i+.5)/n }));
export const barrier = (geo, pts, close = false) => { for (let i = close ? 0 : 1; i < pts.length; i++) geo.addWall(pts[(i+pts.length-1)%pts.length], pts[i]); };
// An area nobody can stand in (fenced gardens, basins): people are never put down inside
export function closed(geo, ring) { const p = ringArea(ring) < 0 ? ring.slice().reverse() : ring, xs = p.map(q => q[0]), zs = p.map(q => q[1]), b = { k: 'garden', h: .5, st: 0, p: [p], w: ['0'.repeat(p.length)] }; geo.solid.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), b); barrier(geo, p, true); }
export { ringArea, len };
