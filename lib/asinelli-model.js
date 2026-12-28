// Torre degli Asinelli and its rocchetta, inside and out. Built in the tower's own frame (lib/asinelli-plan.js), then leaned
// and turned into the world, so that every wall and rail is where the walker finds it. From photographs: brick shaft with
// putlog holes and iron straps, wooden stairs open underneath with two-rail banisters, small splayed openings, iron bars on
// the summit, the bell chamber with its copper cap, weather instruments and lightning rod.
import * as THREE from 'three';
import { Kit, placeMaterial, BRICK, STONE, PLASTER, VOID, GLASS, ARCHLETS, METAL, DOOR, ROUGH, CARVED } from './places-kit.js';
import * as P from './asinelli-plan.js';

const { S, ROC, TOP, RH, WS } = P;
const C = { out: '#a87c5e', outDark: '#93694f', inn: '#a88a70', floor: '#8f6a55', wood: '#8b6440', tread: '#6f4d31', beam: '#5c3f28', stone: '#b7ab97', iron: '#2b2723', copper: '#7fa08c', cella: '#b79c85', paving: '#958677' };

// the little openings: { side, s (metres from the middle of the wall, towards the next corner), y, w, h }
export const slits = [];
for (let j = 1; j < P.flights.length; j += 3) { const f = P.flights[j]; slits.push({ side: f.side, s: (j % 2 ? .25 : -.25), y: (f.y0 + f.y1) / 2 + 1.25, w: .4, h: .55 }); }

export function buildTower(ctx, H0) {
  const material = placeMaterial(ctx.uniforms, {});
  const make = () => { const k = new Kit(false); k.world(); return k; };
  const E = make(), I = make(), G = make();            // exterior, interior, plugs (dark squares when the inside is not drawn)
  const plain = (x, y, z) => { const [a, b] = P.world(x, z, y); return [a, y, b]; };
  const taper = (x, y, z) => { const k = P.outer(y) / 3.5, [a, b] = P.world(x * k, z * k, y); return [a, y, b]; };
  I.warp = plain; G.warp = plain; E.warp = plain;
  const corner = (h, i) => [P.K[i & 3][0] * h, P.K[i & 3][1] * h];
  // a rectangle of a facade frame minus rectangular holes [u0, u1, y0, y1]
  const holed = (Kt, u0, u1, y0, y1, w, kind, c, holes) => {
    const ys = [y0, y1, ...holes.flatMap(h => [h[2], h[3]])].filter(y => y >= y0 && y <= y1).sort((a, b) => a - b);
    for (let i = 0; i + 1 < ys.length; i++) { const a = ys[i], b = ys[i + 1]; if (b - a < 1e-3) continue;
      const cut = holes.filter(h => h[2] < b - 1e-3 && h[3] > a + 1e-3).sort((p, q) => p[0] - q[0]); let u = u0;
      for (const h of [...cut, [u1, u1]]) { if (h[0] > u + 1e-3) Kt.quad([u, a, w], [h[0], a, w], [h[0], b, w], [u, b, w], kind, c); u = Math.max(u, h[1]); } }
  };
  // a flat floor: a square minus rectangles [u0, u1, v0, v1]; top, underside and the edges of the openings
  const slab = (Kt, half, y, t, kind, c, holes = []) => {
    const cut = (i) => [-half, half, ...holes.flatMap(h => [h[i], h[i + 1]])].filter(a => a >= -half && a <= half).sort((a, b) => a - b);
    const xs = cut(0), zs = cut(2);
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
      const a = xs[i], b = xs[i + 1], c0 = zs[j], d = zs[j + 1], m = (a + b) / 2, n = (c0 + d) / 2; if (b - a < 1e-3 || d - c0 < 1e-3 || holes.some(h => m > h[0] && m < h[1] && n > h[2] && n < h[3])) continue;
      Kt.quad([a, y, d], [b, y, d], [b, y, c0], [a, y, c0], kind, c); Kt.quad([a, y - t, c0], [b, y - t, c0], [b, y - t, d], [a, y - t, d], kind, c);
    }
    for (const [a, b, c0, d] of holes) for (const [p, q] of [[[a, c0], [b, c0]], [[b, c0], [b, d]], [[b, d], [a, d]], [[a, d], [a, c0]]])
      Kt.quad([p[0], y - t, p[1]], [q[0], y - t, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], kind, c);
  };
  const beam = (a, b, r, kind = PLASTER, c = C.beam, Kt = I) => { Kt.world(); Kt.rod(a, b, r, r, kind, c, 4); };

  // ================= the shaft: walls, openings =================
  const door = { u0: -P.EAST_DOOR, u1: P.EAST_DOOR, y0: ROC, y1: ROC + 2.2 };
  const SPLAY = .36, sill = .3, head = .4;          // how much wider an opening is on the inside than on the outer face
  const limits = [ROC, ...P.floors.slice(1).map(F => F.y), TOP - .25];
  for (let i = 0; i < 4; i++) {
    const own = slits.filter(h => h.side === i);
    // inside, seen from within: u runs from the far corner back. Section by section, the shaft wider going up
    WS.forEach((w, k) => {
      const lo = limits[k] - (k ? .02 : 0), hi = limits[k + 1];
      I.edge(corner(w, i + 1), corner(w, i));
      const holes = own.filter(h => h.y > lo && h.y < hi).map(h => [w - h.s - h.w / 2 - SPLAY, w - h.s + h.w / 2 + SPLAY, h.y - sill, h.y + h.h + head]);
      if (i === 1 && !k) holes.push([w - P.EAST_IN, w + P.EAST_IN, door.y0, door.y1 + .25]);
      holed(I, 0, 2 * w, lo, hi, 0, BRICK, C.inn, holes);
    });
    // outside, tapering to the top
    E.warp = taper; const h = 3.5; E.edge(corner(h, i), corner(h, i + 1));
    const outside = own.map(o => { const k = P.outer(o.y) / 3.5; return [h + (o.s - o.w / 2) / k, h + (o.s + o.w / 2) / k, o.y, o.y + o.h]; });
    if (i === 1) { const k = P.outer(ROC) / 3.5; outside.push([h + door.u0 / k, h + door.u1 / k, door.y0, door.y1]); }
    holed(E, 0, 2 * h, ROC - .1, 33, 0, ROUGH, C.outDark, outside);
    holed(E, .08, 2 * h - .08, 33, TOP - 1.9, 0, ROUGH, C.out, outside);
    // iron straps with their ties, the line of corbels where the wall steps in
    for (const y of [13.5, 18.5, 23.5, 28.5]) { E.box(0, 2 * h, y, y + .09, 0, .05, METAL, C.iron); for (let u = .7; u < 2 * h; u += 1.4) E.box(u, u + .08, y - .3, y + .4, .02, .08, METAL, C.iron); }
    for (let u = .1; u < 2 * h - .2; u += .62) E.box(u, u + .32, 32.4, 33.2, 0, .22, BRICK, C.outDark, { bottom: true });
    E.box(-.05, 2 * h + .05, 33.2, 33.5, -.1, .24, BRICK, C.out, { bottom: true });
    // the empty niche on the west face
    if (i === 3) { E.box(h - .75, h - .6, 15.2, 18.6, 0, .14, STONE, C.stone); E.box(h + .6, h + .75, 15.2, 18.6, 0, .14, STONE, C.stone); E.box(h - .9, h + .9, 14.9, 15.2, 0, .3, STONE, C.stone, { bottom: true }); E.ring({ u: h, y: 17.2, w: 1.2, h: 1.9, t: 'r' }, .16, .14, C.stone, STONE, 0); E.box(h - .6, h + .6, 15.2, 18.4, 0, .02, BRICK, '#7d5a46'); }
    E.warp = plain; E.world();
  }
  // the openings through the whole thickness of the wall: splayed brick cheeks, stone sill sloping out, brick head, and a
  // stone frame round the light on the outer face
  const wall = (side) => { const a = P.K[side], b = P.K[(side + 1) & 3], n = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t = [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2]; return (half, s, y) => [n[0] * half + t[0] * s, y, n[1] * half + t[1] * s]; };
  for (const h of slits) {
    const at = wall(h.side), W = P.wAt(h.y), o = P.outer(h.y);
    const i0 = h.s - h.w / 2 - SPLAY, i1 = h.s + h.w / 2 + SPLAY, o0 = h.s - h.w / 2, o1 = h.s + h.w / 2, lo = h.y - sill, hi = h.y + h.h + head;
    I.world();
    // wound to face into the opening
    I.quad(at(o, o0, h.y), at(o, o1, h.y), at(W, i1, lo), at(W, i0, lo), STONE, C.stone);
    I.quad(at(W, i0, hi), at(W, i1, hi), at(o, o1, h.y + h.h), at(o, o0, h.y + h.h), BRICK, C.inn);
    I.quad(at(W, i0, hi), at(o, o0, h.y + h.h), at(o, o0, h.y), at(W, i0, lo), BRICK, C.inn);
    I.quad(at(o, o1, h.y + h.h), at(W, i1, hi), at(W, i1, lo), at(o, o1, h.y), BRICK, C.inn);
    E.warp = taper; E.edge(corner(3.5, h.side), corner(3.5, h.side + 1)); const k = o / 3.5, u0 = 3.5 + o0 / k, u1 = 3.5 + o1 / k;
    E.box(u0 - .1, u0, h.y, h.y + h.h, -.05, .04, STONE, C.stone); E.box(u1, u1 + .1, h.y, h.y + h.h, -.05, .04, STONE, C.stone);
    E.box(u0 - .14, u1 + .14, h.y - .12, h.y, -.05, .07, STONE, C.stone, { bottom: true }); E.box(u0 - .14, u1 + .14, h.y + h.h, h.y + h.h + .14, -.05, .05, STONE, C.stone, { bottom: true }); E.warp = plain; E.world();
    G.world(); G.quad(at(o - .02, o0, h.y), at(o - .02, o1, h.y), at(o - .02, o1, h.y + h.h), at(o - .02, o0, h.y + h.h), VOID, '#2c211a');
  }

  // ================= the wooden stairs =================
  const floorYs = P.floors.map(f => f.y);
  for (const f of P.flights) {
    const W = f.w, IN = f.in, [p, q] = [[[-IN, IN], [IN, IN]], [[IN, IN], [IN, -IN]], [[IN, -IN], [-IN, -IN]], [[-IN, -IN], [-IN, IN]]][f.side], h = f.y1 - f.y0, L = 2 * IN, n = f.steps, d = L / n;
    I.edge(p, q);                                     // u up the flight, w from the stairwell towards the wall
    for (let i = 0; i < n; i++) { const y = f.y0 + h * (i + .5) / n; I.box(i * d - .01, (i + 1) * d + .01, y - .06, y, .03, S, PLASTER, i % 3 ? C.tread : '#765336', { bottom: true, back: true }); }
    const at = (t, y, w) => { const [u, v] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l; return [u + nx * w, y, v + nz * w]; };
    for (const w of [.04, S - .05]) beam(at(0, f.y0 - .14, w), at(1, f.y1 - .14, w), .075);
    for (const t of [0, .5]) beam(at(t, f.y0 + h * t - .18, .03), at(t, f.y0 + h * t + 1.02, .03), .045, PLASTER, C.wood);
    beam(at(0, f.y0 + 1.0, .02), at(1, f.y1 + 1.0, .02), .045, PLASTER, '#a57c52');
    beam(at(0, f.y0 + .56, .02), at(1, f.y1 + .56, .02), .03, PLASTER, C.wood);
    // the landing it starts from: planks on two joists let into the masonry (on the floors themselves there is none)
    const [u0, u1, v0, v1] = P.corner(f.side, W), k = P.K[f.side];
    if (!floorYs.includes(f.y0)) { I.world(); I.box(u0, u1, f.y0 - .1, f.y0, v0, v1, PLASTER, C.wood, { bottom: true, back: true });
      beam([k[0] * (W + .2), f.y0 - .15, k[1] * IN], [k[0] * IN, f.y0 - .15, k[1] * IN], .06); beam([k[0] * IN, f.y0 - .15, k[1] * IN], [k[0] * IN, f.y0 - .15, k[1] * (W + .2)], .06); }
    beam([k[0] * IN, f.y0 - .18, k[1] * IN], [k[0] * IN, f.y0 + 1.05, k[1] * IN], .055, PLASTER, C.wood);
  }
  // rails that are not part of a flight (floors, stairwell)
  for (const [u0, v0, u1, v1, y0, y1] of P.rails) {
    if (y0 !== y1) continue; const l = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.ceil(l / 1.1)), top = y0 >= TOP - .1, c = top ? C.iron : C.wood, k = top ? METAL : PLASTER;
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, v = v0 + (v1 - v0) * i / n; beam([u, y0, v], [u, y0 + 1.02, v], top ? .025 : .04, k, c); }
    for (const y of [1.0, .56]) beam([u0, y0 + y, v0], [u1, y0 + y, v1], y > .9 ? .038 : .026, k, c);
  }

  // ================= the floors =================
  // Each sits on the ledge where the wall above is thinner; its joists stop at the opening for the stair
  P.floors.forEach((F, i) => {
    I.world(); if (!i) return;
    const hole = P.holeRects(F), brick = F.y < 40, W = F.w, t = brick ? .16 : .12;
    slab(I, W, F.y - .005, t, brick ? BRICK : PLASTER, brick ? C.floor : C.wood, hole);
    if (!brick) for (let u = -W + .28; u < W; u += .28) { let from = -W; for (const h of [...hole.filter(h => u > h[0] - .01 && u < h[1] + .01).sort((a, b) => a[2] - b[2]), [0, 0, W, W]]) { if (h[2] > from + .01) I.box(u, u + .012, F.y - .004, F.y - .002, from, h[2], PLASTER, C.beam); from = Math.max(from, h[3]); } }
    for (const v of [-.8, 0, .8]) {
      let from = -W; const cuts = hole.filter(h => v > h[2] - .1 && v < h[3] + .1).sort((a, b) => a[0] - b[0]);
      for (const h of [...cuts, [W, W]]) { if (h[0] > from + .05) beam([from - (from <= -W ? .2 : 0), F.y - t - .05, v], [h[0] + (h[0] >= W ? .2 : 0), F.y - t - .05, v], .06); from = Math.max(from, h[1]); }
    }
  });
  // the floor at the level of the rocchetta, open where the spiral stair comes up
  const sq = h => [[-h, h], [h, h], [h, -h], [-h, -h]];
  const arcPts = (r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [r * Math.cos(a), r * Math.sin(a)]; });
  const pie = [...arcPts(P.DRUM, ...P.HOLE_A, 18), [0, 0]];
  I.world(); I.lid(sq(WS[0]), ROC, BRICK, C.floor, 1, [pie]); I.lid(sq(WS[0]), ROC - .2, BRICK, C.inn, -1, [pie]);

  // ================= the foot of the tower: solid masonry, with the passage and the spiral stair cut in it =================
  const [cw, ce] = P.CORR, meet = Math.sqrt(P.DRUM_OUT ** 2 - cw * cw), north = Math.sqrt(P.DRUM_OUT ** 2 - P.VEST ** 2), HV = 2.9;
  // a vertical face from p to q (p on the left of whoever looks at it)
  const face = (Kt, p, q, y0, y1, kind = BRICK, c = C.inn) => Kt.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], kind, c);
  I.world();
  // floor and vault of the passage and the little room, round the drum; the floor of the drum
  const am = Math.atan2(meet, cw), an = Math.atan2(P.VEST, north), ringIn = [[ce, P.DOORWALL], [cw, P.DOORWALL], ...Array.from({ length: 9 }, (_, i) => { const a = am + (an - am) * i / 8; return [P.DRUM_OUT * Math.cos(a), P.DRUM_OUT * Math.sin(a)]; }), [ce, P.VEST]];
  I.lid(ringIn, .014, STONE, C.paving, 1); I.lid(ringIn, HV, PLASTER, '#b9a58c', -1);
  I.lid(Array.from({ length: 20 }, (_, i) => [P.DRUM_OUT * Math.cos(i * Math.PI / 10), P.DRUM_OUT * Math.sin(i * Math.PI / 10)]), .012, BRICK, C.floor, 1);
  face(I, [cw, P.DOORWALL], [cw, meet], 0, HV); face(I, [ce, P.VEST], [ce, P.DOORWALL], 0, HV); face(I, [north, P.VEST], [ce, P.VEST], 0, HV);
  const ring = (r, a0, a1, y0, y1, c, inside, kind = BRICK) => { const n = Math.max(2, Math.ceil((a1 - a0) / .16)), pts = arcPts(r, a0, a1, n); for (let i = 0; i < n; i++) { const [m, l] = inside ? [pts[i], pts[i + 1]] : [pts[i + 1], pts[i]]; face(I, m, l, y0, y1, kind, c); } };
  const [d0, d1] = P.DOOR_A, TAU = 2 * Math.PI;
  ring(P.DRUM, d1, d0 + TAU, 0, ROC - .2, C.inn, true); ring(P.DRUM, d0, d1, 2.0, ROC - .2, C.inn, true);
  // its outer face, where it shows in the little room, and the deep jambs and head of its door
  const seen = [d1, Math.atan2(meet, cw)];
  ring(P.DRUM_OUT, seen[0], seen[1], 0, HV, C.inn, false); ring(P.DRUM_OUT, d0, d1, 2.0, HV, C.inn, false); ring(P.DRUM_OUT, Math.atan2(P.VEST, north), d0, 0, HV, C.inn, false);
  const pt = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  face(I, pt(P.DRUM_OUT, d0), pt(P.DRUM, d0), 0, 2.0, STONE, C.stone); face(I, pt(P.DRUM, d1), pt(P.DRUM_OUT, d1), 0, 2.0, STONE, C.stone);
  { const inr = arcPts(P.DRUM, d0, d1, 6), out = arcPts(P.DRUM_OUT, d0, d1, 6); for (let i = 0; i < 6; i++) { const q = [inr[i], out[i], out[i + 1], inr[i + 1]]; I.quad(...q.map(a => [a[0], 2.0, a[1]]), STONE, C.stone); I.quad(...q.slice().reverse().map(a => [a[0], .016, a[1]]), STONE, C.paving); } }
  ring(P.DRUM, P.HOLE_A[0], P.HOLE_A[1], ROC - .2, ROC + .01, C.floor, true);
  I.lathe(0, 0, [[P.NEWEL, 0], [P.NEWEL, ROC + 1], [0, ROC + 1.08]], STONE, C.stone, { n: 10 });
  for (let k = 0; k < P.SPIRAL_STEPS; k++) {
    const a = P.TURN * k / P.SPIRAL_STEPS, b = P.TURN * (k + 1) / P.SPIRAL_STEPS, m = (a + b) / 2, y = ROC * (k + .5) / P.SPIRAL_STEPS + .03;
    I.prism([pt(P.NEWEL, a), pt(P.DRUM, a), pt(P.DRUM + .05, m), pt(P.DRUM, b), pt(P.NEWEL, b)], Math.max(0, y - .24), y, STONE, k % 2 ? C.stone : '#aea18d', { bottom: true });
  }
  { const a = P.DOOR_A[0], u = Math.cos(a), v = Math.sin(a); I.edge([u * P.NEWEL, v * P.NEWEL], [u * P.DRUM, v * P.DRUM]); I.box(0, P.DRUM - P.NEWEL, 0, 1.3, -.06, .02, BRICK, C.inn, { back: true }); I.world(); }
  // the rail round the opening above
  { const posts = arcPts(P.DRUM, ...P.HOLE_A, 12);
    posts.forEach((p, i) => { beam([p[0], ROC, p[1]], [p[0], ROC + 1, p[1]], .022, METAL, C.iron); const q = posts[i + 1]; if (q) for (const y of [1, .55]) beam([p[0], ROC + y, p[1]], [q[0], ROC + y, q[1]], .025, METAL, C.iron); });
    const a = P.HOLE_A[0]; for (const y of [1, .55]) beam([P.NEWEL * Math.cos(a), ROC + y, P.NEWEL * Math.sin(a)], [P.DRUM * Math.cos(a), ROC + y, P.DRUM * Math.sin(a)], .025, METAL, C.iron); }
  // the passage goes into the wall of the tower: a stone portal where it enters
  { const z = 3.5; I.world(); for (const [a, b] of [[cw, cw + .07], [ce - .07, ce]]) I.box(a, b, 0, HV - .2, z - .1, z + .1, STONE, C.stone, { back: true }); I.box(cw, ce, HV - .2, HV, z - .1, z + .1, STONE, C.stone, { back: true, bottom: true }); }
  // the door through the tower wall on to the rocchetta terrace: splayed, brick cheeks and head, iron and glass standing open
  { const o = P.outer(ROC), e = P.EAST_DOOR, i = P.EAST_IN, W = WS[0]; I.world();
    I.quad([W, ROC + .003, i], [o, ROC + .003, e], [o, ROC + .003, -e], [W, ROC + .003, -i], STONE, C.stone);
    I.quad([W, ROC + 2.45, -i], [o, ROC + 2.2, -e], [o, ROC + 2.2, e], [W, ROC + 2.45, i], BRICK, C.inn);
    I.quad([W, ROC, -i], [o, ROC, -e], [o, ROC + 2.2, -e], [W, ROC + 2.45, -i], BRICK, C.inn); I.quad([o, ROC, e], [W, ROC, i], [W, ROC + 2.45, i], [o, ROC + 2.2, e], BRICK, C.inn);
    E.warp = plain; E.world(); for (const [y0, y1] of [[0, .08], [1.02, 1.1], [2.1, 2.18]]) E.box(o + .02, o + 1.0, ROC + y0, ROC + y1, -e - .09, -e - .04, METAL, C.iron, { back: true, bottom: true });
    for (const u of [o + .02, o + .51, o + .96]) E.box(u, u + .06, ROC, ROC + 2.18, -e - .09, -e - .04, METAL, C.iron, { back: true });
    for (const [u, v] of [[o, -e - .14], [o, e]]) E.box(u - .02, u + .08, ROC, ROC + 2.2, v, v + .14, STONE, C.stone); E.box(o - .02, o + .08, ROC + 2.2, ROC + 2.42, -e - .14, e + .14, STONE, C.stone, { bottom: true }); }

  // ================= the summit =================
  const W = WS[4], stairwell = [[-W, W - S, W - S, W]];
  I.world(); slab(I, P.TOUT, TOP, .18, BRICK, C.floor, stairwell);
  E.world(); E.warp = plain;
  for (const [u0, v0, u1, v1] of P.rails.filter(r => r[4] === TOP && r[5] === TOP)) E.box(Math.min(u0, u1) - .05, Math.max(u0, u1) + .05, TOP, TOP + .3, Math.min(v0, v1) - .05, Math.max(v0, v1) + .05, BRICK, C.cella, { back: true });
  for (let i = 0; i < 4; i++) {
    const h = P.TOUT, o = P.outer(TOP - 1.9);
    // the crown: corbels carrying the parapet out past the shaft
    E.edge(corner(o, i), corner(o, i + 1)); for (let u = .05; u < 2 * o - .3; u += .72) { E.box(u, u + .34, TOP - 1.3, TOP - .55, 0, h - o, BRICK, C.outDark, { bottom: true }); E.poly([[u, TOP - 1.9, .01], [u + .34, TOP - 1.9, .01], [u + .34, TOP - 1.3, h - o], [u, TOP - 1.3, h - o]], BRICK, C.outDark); }
    E.box(0, 2 * o, TOP - 1.9, TOP - .55, -.05, 0, BRICK, C.out);
    const th = h - P.TPARA; E.edge(corner(h, i), corner(h, i + 1)); E.box(0, 2 * h, TOP - .55, TOP + 1.02, -th, 0, BRICK, C.out, { back: true, bottom: true });
    E.box(-.04, 2 * h + .04, TOP - .62, TOP - .5, -.1, .07, STONE, C.stone, { bottom: true });
    E.box(0, 2 * h, TOP + 1.02, TOP + 1.09, -th - .02, .03, STONE, C.stone, { back: true, bottom: true });
    const pw = .95, gap = (2 * h - 4 * pw) / 3;
    for (let k = 0; k < 4; k++) { const u = k * (pw + gap); E.box(u, u + pw, TOP + 1.09, TOP + 2.05, -th, 0, BRICK, C.out, { back: true }); E.box(u - .03, u + pw + .03, TOP + 2.05, TOP + 2.13, -th - .03, .03, STONE, C.stone, { back: true, bottom: true });
      if (k === 3) continue; const a = u + pw, b = a + gap;
      for (const y of [1.3, 2.02]) E.box(a, b, TOP + y, TOP + y + .014, -.25, -.236, METAL, C.iron, { back: true, bottom: true });
      for (let x = a + gap / 4; x < b - .1; x += gap / 4) E.box(x, x + .011, TOP + 1.09, TOP + 2.02, -.248, -.237, METAL, C.iron, { back: true }); }
    // the iron bars that close the terrace overhead, leaning in to the bell chamber
    // (none over the take-off: along the west side and the western end of the north one)
    for (let u = .5; u < (i === 3 ? 0 : i === 2 ? 4.4 : 2 * h); u += .98) beam([u, TOP + 2.13, -.25], [h + (u - h) * .45, TOP + 2.9, -(h - 1.3)], .018, METAL, C.iron, E);
    E.world(); E.warp = plain;
  }
  // the wooden take-off: planks with cleats, closed sides where it stands on the terrace, struts under the part that sticks out
  { const r = P.RAMP, y = v => TOP + P.rampY(v), wood = ['#8b6440', '#7d5938', '#946c45'], w = r.u1 - r.u0; E.world();
    const n = 26;
    for (let k = 0; k < n; k++) { const a = r.v0 + (r.v2 - r.v0) * k / n, b = r.v0 + (r.v2 - r.v0) * (k + 1) / n, c = wood[k % 3];
      E.quad([r.u0, y(a), a], [r.u1, y(a), a], [r.u1, y(b), b], [r.u0, y(b), b], PLASTER, c);
      E.quad([r.u1, y(a) - .09, a], [r.u0, y(a) - .09, a], [r.u0, y(b) - .09, b], [r.u1, y(b) - .09, b], PLASTER, C.beam);
      for (const [u, d] of [[r.u0, 1], [r.u1, -1]]) { const q = [[u, y(a) - .09, a], [u, y(b) - .09, b], [u, y(b), b], [u, y(a), a]]; E.quad(...(d < 0 ? q : q.slice().reverse()), PLASTER, c); }
      if (k % 3 === 2) beam([r.u0 + .06, y(b) + .012, b], [r.u1 - .06, y(b) + .012, b], .022, PLASTER, '#5c3f28', E); }
    E.quad([r.u1, y(r.v2) - .09, r.v2], [r.u0, y(r.v2) - .09, r.v2], [r.u0, y(r.v2), r.v2], [r.u1, y(r.v2), r.v2], PLASTER, C.beam);
    for (const u of [r.u0 + .05, r.u1 - .05]) {
      beam([u, y(r.v0) - .1, r.v0], [u, y(r.v1) - .16, r.v1], .07, PLASTER, C.beam, E); beam([u, y(r.v1) - .16, r.v1], [u, y(r.v2) - .14, r.v2], .06, PLASTER, C.beam, E);
      for (const v of [-.3, -1.5, -2.7]) beam([u, TOP, v], [u, y(v) - .12, v], .065, PLASTER, C.wood, E);
      beam([u, TOP + .35, -2.85], [u, y(-4.2) - .15, -4.2], .065, PLASTER, C.wood, E);
    }
    for (const u of [r.u0, r.u1]) { const vs = [r.v0 - .2, -1.3, -2.8, -3.7, r.v2 + .05]; vs.forEach((v, k) => { beam([u, y(v) - .05, v], [u, y(v) + .5, v], .032, PLASTER, C.wood, E); if (k) beam([u, y(vs[k - 1]) + .5, vs[k - 1]], [u, y(v) + .5, v], .036, PLASTER, '#a57c52', E); });
      // boards closing the space under it on the terrace
      for (let v = r.v0 - .4; v > -2.9; v -= .62) beam([u, TOP, v], [u, y(v - .5) - .1, v - .5], .028, PLASTER, C.wood, E); }
    E.world(); E.warp = plain; }

  // the old bell chamber
  { const [a, b, c, d] = P.CELLA, y = TOP + 4.6, m = [(a + b) / 2, (c + d) / 2];
    const faces = [[[a, d], [b, d]], [[b, d], [b, c]], [[b, c], [a, c]], [[a, c], [a, d]]];
    faces.forEach(([p, q], i) => { const l = E.edge(p, q); E.wall(0, l, TOP, y, 0, { k: BRICK, c: C.cella, holes: [{ u: l / 2, y: TOP + 2.5, w: 1.0, h: 1.6, fill: DOOR, c: '#4b3626', d: .15 }, ...(i === 1 ? [{ u: l / 2, y: TOP, w: .9, h: 2, t: 'q', fill: DOOR, c: '#3d2b1e', d: .08 }] : [])] });
      E.mould(-.15, l + .15, y - .25, y, .18, C.stone, STONE);
      E.box(l / 2 - .7, l / 2 + .7, TOP + 4.1, TOP + 4.14, .3, .33, METAL, '#a9adb0', { back: true, bottom: true }); for (let u = -.66; u <= .66; u += .22) E.box(l / 2 + u, l / 2 + u + .025, TOP + 3.7, TOP + 4.1, .3, .325, METAL, '#a9adb0', { back: true }); });
    E.world(); E.warp = plain; E.lid([[a - .15, d + .15], [b + .15, d + .15], [b + .15, c - .15], [a - .15, c - .15]], y, PLASTER, '#8b7d6c', 1);
    E.dome(m[0], m[1], y, 1.15, 1.25, METAL, C.copper, { n: 8 });
    beam([m[0], y + 1.2, m[1]], [m[0], P.TIP, m[1]], .035, METAL, C.iron, E); E.ball(m[0], y + 1.45, m[1], .14, METAL, C.copper, 8);
    beam([m[0] - .35, P.TIP - .9, m[1]], [m[0] + .35, P.TIP - .9, m[1]], .02, METAL, C.iron, E);
    for (const [u, v] of [[a, c], [b, d]]) { beam([u, y, v], [u, y + 1.7, v], .03, METAL, '#c9ccce', E); E.ball(u, y + 1.75, v, .09, PLASTER, '#e4e4e0', 6); }
    beam([a, TOP + 2.6, d], [a - .45, TOP + 2.75, d + .2], .03, METAL, '#c9ccce', E); E.ball(a - .5, TOP + 2.75, d + .22, .16, PLASTER, '#eeeeea', 8); E.ball(b + .12, TOP + 3.1, d + .1, .09, PLASTER, '#c23b2e', 8);
  }
  E.world();

  // ================= the rocchetta =================
  const rc = corner, half = 2 * RH;
  for (let i = 0; i < 4; i++) {
    E.edge(rc(RH, i), rc(RH, i + 1)); const south = i === 0;
    const holes = [...P.ARCHES.map(u => ({ u: u + RH, y: 0, w: P.ARCH, h: 4.1, ...(south ? { open: true } : { fill: VOID, c: '#4a3426', d: .6 }), f: [.32, .08, '#a5785b', BRICK] })), ...P.ARCHES.map(u => ({ u: u + RH, y: 4.75, w: .55, h: .75, fill: GLASS, d: .1, f: [.1, .05, C.stone, STONE] }))];
    E.wall(0, half, 0, ROC + 1, 0, { c: '#a57a60', holes, thick: south ? P.FRONT : 0, back: [BRICK, '#a57a60'] });
    for (let k = 0; k <= 16; k++) { const u = Math.min(half - .12, Math.max(.12, half * k / 16)); E.box(u - .12, u + .12, 5.6, 6.9, 0, .5, BRICK, '#a5785b', { bottom: true }); E.poly([[u - .12, 5.1, .02], [u + .12, 5.1, .02], [u + .12, 5.6, .5], [u - .12, 5.6, .5]], BRICK, '#a5785b'); }
    E.band(-.3, half + .3, 6.5, ROC, 0, ARCHLETS, '#a57a60', .95, .55);
    E.box(-.1, half + .1, ROC, ROC + .15, 0, .58, BRICK, '#a57a60', { bottom: true });
    // inner face of the parapet, the merlons above it
    E.box(.0, half, ROC, ROC + 1, -(RH - P.PARA), -(RH - P.PARA) + .02, BRICK, '#a57a60', { back: true });
    E.box(0, half, ROC + .98, ROC + 1.06, -(RH - P.PARA), .06, STONE, C.stone, { back: true });
    E.line(rc(RH, i), rc(RH, i + 1), ROC + 1.06, { c: '#a57a60', w: 1.1, gap: .82, h: 1.35, t: RH - P.PARA });
    // the corners of the terrace, closed by a low wall
    const k = P.K[(i + 1) & 3], p = [k[0] * P.PARA, k[1] * (P.PARA - P.CHAMF)], q = [k[0] * (P.PARA - P.CHAMF), k[1] * P.PARA];
    const l = E.edge(p, q); E.box(0, l, ROC, ROC + 1, -.25, .25, BRICK, '#a57a60', { back: true }); E.box(-.05, l + .05, ROC + 1, ROC + 1.07, -.28, .28, STONE, C.stone, { back: true, bottom: true });
  }
  E.world(); { const o = P.outer(ROC) - .03; E.lid(sq(RH - .02), ROC, BRICK, '#97735d', 1, [sq(o)]); }
  // under the portico: the wall with the door and two closed shops, the vaulted ceiling, the ends
  { const [a, b, c] = P.PORTICO, u = P.DOOR_U; E.world();
    E.edge([a, c], [b, c]); const l = b - a, g = P.GDOOR, back = P.DOORWALL, mz = 7.62 - P.FRONT;
    holed(E, 0, l, 0, 4.4, 0, PLASTER, '#b98a68', [[u - g - a, u + g - a, 0, 2.5]]);
    E.ring({ u: u - a, y: 0, w: 2 * g, h: 2.5, t: 'q' }, .2, .08, C.stone, STONE, 0, true);
    for (const v of [P.ARCHES[0], P.ARCHES[1]]) { E.box(v - a - 1.2, v - a + 1.2, .5, 2.9, 0, .05, GLASS, '#39414a'); E.box(v - a - 1.3, v - a + 1.3, 2.9, 3.1, 0, .1, PLASTER, '#5a3b28'); }
    // the thickness of the wall round the door, and its face towards the passage
    E.world(); E.quad([u - g, 0, c], [u - g, 0, back], [u - g, 2.5, back], [u - g, 2.5, c], STONE, C.stone); E.quad([u + g, 0, back], [u + g, 0, c], [u + g, 2.5, c], [u + g, 2.5, back], STONE, C.stone);
    E.quad([u - g, 2.5, back], [u + g, 2.5, back], [u + g, 2.5, c], [u - g, 2.5, c], STONE, C.stone); E.quad([u - g, .018, c], [u + g, .018, c], [u + g, .018, back], [u - g, .018, back], STONE, C.stone);
    E.edge([P.CORR[1], back], [P.CORR[0], back]); holed(E, 0, P.CORR[1] - P.CORR[0], 0, 2.9, 0, BRICK, C.inn, [[P.CORR[1] - u - g, P.CORR[1] - u + g, 0, 2.5]]);
    // the wooden leaf, swung in against the side of the passage
    E.world(); E.box(u + g - .07, u + g - .01, 0, 2.45, back - 1.0, back - .02, DOOR, '#5a3b28', { back: true, bottom: true });
    E.quad([a, 4.4, mz], [b, 4.4, mz], [b, 4.4, c], [a, 4.4, c], PLASTER, '#cfa57c');
    E.quad([a, 4.4, c], [b, 4.4, c], [b, 4.4, 7.62], [a, 4.4, 7.62], PLASTER, '#cfa57c');
    E.edge([a, 7.62], [a, c]); E.quad([0, 0, 0], [7.62 - c, 0, 0], [7.62 - c, 4.4, 0], [0, 4.4, 0], PLASTER, '#b98a68');
    E.edge([b, c], [b, 7.62]); E.quad([0, 0, 0], [7.62 - c, 0, 0], [7.62 - c, 4.4, 0], [0, 4.4, 0], PLASTER, '#b98a68');
    E.world(); E.lid([[a, 7.62], [b, 7.62], [b, c], [a, c]], .03, STONE, C.paving, 1);
  }
  // the warps have leaned and turned the positions; the normals are still those of the tower frame
  const turn = kit => {
    const g = kit.geometry(), p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) { const x = n.getX(i), z = n.getZ(i); n.setXYZ(i, x * P.EX[0] + z * P.EZ[0], n.getY(i), x * P.EX[1] + z * P.EZ[1]); }
    g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(p.count).fill(4096 + H0), 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  };
  const meshes = [E, I, G].map(kit => { const m = new THREE.Mesh(turn(kit), material); m.matrixAutoUpdate = false; m.receiveShadow = true; return m; });
  meshes[0].castShadow = true;
  return { outside: meshes[0], inside: meshes[1], plugs: meshes[2] };
}

// lamps on the walls of the shaft, every few metres
export const lamps = [[P.CORR[1] - .1, -.3, 2.5], ...Array.from({ length: 15 }, (_, i) => { const k = P.K[(i * 3 + 1) & 3], y = ROC + 2.8 + i * 5.3, w = P.wAt(y); return [k[0] * (w - .08), k[1] * (w - S - .1), y]; })];
export function buildLamps(H0) {
  const parts = [];
  for (const [u, v, y] of lamps) { const [x, z] = P.world(u, v, y), g = new THREE.SphereGeometry(.09, 8, 6).translate(x, y, z); parts.push(g); }
  const pos = [], idx = []; let base = 0;
  for (const g of parts) { pos.push(...g.attributes.position.array); for (const i of g.index.array) idx.push(base + i); base += g.attributes.position.count; g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(base).fill(4096 + H0), 1));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffd9a0' }));
}
