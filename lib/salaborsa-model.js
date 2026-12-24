// The inside of Biblioteca Salaborsa, after photographs of the Piazza Coperta and the plan of the excavation in the
// library's leaflet "Gli scavi di Salaborsa": three tiers of arches round the covered square, the coffered iron roof with its
// skylight, the glass floor, the galleries with their shelves and desks, and under it all the remains of Roman Bononia.
// Besides geometry it returns where one can stand (surfaces), what stops (blockers, posts) and where people sit.
import { HX, HZ, GX, GZ, Y1, Y2, EAVE, TOP, DIG, WALK, COLS, ROWS, GLASS, GLASS_Z, DEPTH } from './salaborsa-plan.js';

export const STAIRS = {                                  // x0, x1, z at the foot, z at the head, foot and head heights
  A: { x0: 10.9, x1: 13.15, za: 4, zb: -6, ya: 0, yb: Y1 },
  B: { x0: -13.15, x1: -10.9, za: 4, zb: -6, ya: Y1, yb: Y2 },
  dig: { x0: -13.15, x1: -10.9, za: 3.4, zb: 12, ya: WALK, yb: 0 },
};
export const WALKS = [[-13.1, -10.5, -14, 3.4], [-10.5, 10.4, -1.4, 0], [-.7, .7, -13.5, 12.2], [.7, 10.4, 10.8, 12.2], [9, 10.4, -14, 10.8], [-10.5, 9, -14, -12.8]];

// ---- light
const lamps = [[0, 12.6, -7, 9, .85], [0, 12.6, 7, 9, .85], [0, 4.2, -18.6, 5, .5], [0, 4.2, 18.6, 5, .4], [11.4, 3.6, 11, 4, .5], [0, 3.2, 23, 3, .5]];
for (const y of [Y1 - 1, Y2 - 1, EAVE - 1]) { for (let z = -13; z <= 13; z += 5.2) for (const x of [-10.8, 10.8]) lamps.push([x, y, z, 3, .55]); for (let x = -8; x <= 8; x += 5.3) for (const z of [-18.2, 18.2]) lamps.push([x, y, z, 3, .5]); }
const spots = []; for (let z = -12; z <= 12; z += 6) for (const x of [-11.5, -5.5, 0, 5.4, 9.6]) spots.push([x, -1.4, z, 3.2, .75]);
export function light(x, y, z, nx, ny, nz, L) {
  let day, night; const pool = list => { let s = 0; for (const l of list) { const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz, r2 = l[3] * l[3]; if (d2 > r2 * 6) continue; const d = Math.sqrt(d2) || 1; s += l[4] / (1 + 2 * d2 / r2) * (.6 + .4 * Math.abs((dx * nx + dy * ny + dz * nz) / d)); } return s; };
  if (y < -.36) { const s = pool(spots); day = .26 + s * .62; night = .2 + s * .62; }
  else {
    const under = (Math.abs(x) > HX + .5 || Math.abs(z) > HZ + .5) && y < EAVE - .3, h = Math.min(1, Math.max(0, (y + 2) / 20));
    day = .7 + .22 * h + .16 * Math.max(0, ny) - (ny < -.5 ? .08 : 0) + .1 * nx + .06 * Math.abs(nz); if (under) day = day * .7 + pool(lamps) * .25;
    night = .13 + pool(lamps) * .78;
  }
  L[0] = day; L[1] = day * .97; L[2] = day * .92; L[3] = night; L[4] = night * .82; L[5] = night * .6;
}

// rectangle [x0, x1, z0, z1] minus holes
function cut(rect, holes) {
  let out = [rect];
  for (const [a, b, c, d] of holes) out = out.flatMap(([x0, x1, z0, z1]) => { if (b <= x0 || a >= x1 || d <= z0 || c >= z1) return [[x0, x1, z0, z1]]; const r = [], p = Math.max(x0, a), q = Math.min(x1, b);
    if (a > x0) r.push([x0, a, z0, z1]); if (b < x1) r.push([b, x1, z0, z1]); if (c > z0) r.push([p, q, z0, c]); if (d < z1) r.push([p, q, d, z1]); return r; });
  return out;
}

export function build(B) {
  const surfaces = [], blockers = [], posts = [], seats = [], loose = [];      // loose: furniture that can be knocked about (lib/indoor.js)
  const surface = (x0, x1, z0, z1, h) => surfaces.push({ x0, x1, z0, z1, h: typeof h === 'number' ? () => h : h });
  const block = (x0, x1, z0, z1, y0, y1) => blockers.push({ x0, x1, z0, z1, y0, y1 });
  const post = (x, z, r, y0, y1) => posts.push({ x, z, r, y0, y1 });
  const CREAM = '#fff0d0', STONEC = '#f6e4b6', GOLD = '#c99f55', IRON = '#24221f', WOOD = '#b97d4a', DARK = '#3b332c';
  const box = (key, x0, x1, y0, y1, z0, z1, col, o) => B.box(key, x0, x1, y0, y1, z0, z1, { col, ...o });
  const solid = (key, x0, x1, y0, y1, z0, z1, col, o) => { box(key, x0, x1, y0, y1, z0, z1, col, o); block(x0, x1, z0, z1, y0, y1); };

  // ================================================================ the four sides of the square
  const SIDES = [
    { o: [-HX, -HZ], d: [1, 0], n: [0, 1], bays: 3, len: 2 * HX, far: true },
    { o: [HX, -HZ], d: [0, 1], n: [-1, 0], bays: 6, len: 2 * HZ, right: true },
    { o: [HX, HZ], d: [-1, 0], n: [0, -1], bays: 3, len: 2 * HX },
    { o: [-HX, HZ], d: [0, -1], n: [1, 0], bays: 6, len: 2 * HZ, left: true },
  ];
  const P = (S, s, y, w = 0) => [S.o[0] + S.d[0] * s + S.n[0] * w, y, S.o[1] + S.d[1] * s + S.n[1] * w];
  const face = (key, S, s0, s1, y0, y1, w, o) => B.quad(key, P(S, s0, y0, w), P(S, s1, y0, w), P(S, s1, y1, w), P(S, s0, y1, w), o);
  const disc = (key, S, s, y, r, w, col) => { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, b = (i + 1) / 8 * 6.2832; B.quad(key, P(S, s, y, w), P(S, s + Math.cos(a) * r, y + Math.sin(a) * r, w), P(S, s + Math.cos((a + b) / 2) * r, y + Math.sin((a + b) / 2) * r, w), P(S, s + Math.cos(b) * r, y + Math.sin(b) * r, w), { col }); } };
  // one arch of a wall: between s0 and s1, standing on supports of half width hw at height sp, the wall going up to top
  function arch(S, s0, s1, { hw, sp, rise, top, t = .42, key = 'stucco', col = CREAM, ornament = true, painted = false }) {
    const N = 14, a = s0 + hw, b = s1 - hw, c = (a + b) / 2, r = (b - a) / 2, curve = k => { const th = Math.PI * (1 - k / N); return [c + Math.cos(th) * r, sp + Math.sin(th) * rise]; };
    const uv = (p, q, y0, y1, y2, y3) => painted ? { uv: [(p - s0) / (s1 - s0), 0, (q - s0) / (s1 - s0), 1], col: '#ffffff' } : { su: 2.5, col };
    for (const [w, side] of [[t / 2, 1], [-t / 2, -1]]) {
      for (let k = 0; k < N; k++) { const [p, y] = curve(k), [q, z] = curve(k + 1), V = v => painted ? (v - sp) / (top - sp) : v / 2.5, U = v => painted ? (v - s0) / (s1 - s0) : v / 2.5;
        const p2 = B.part(key), i = p2.pos.length / 3, pts = [[p, y], [q, z], [q, top], [p, top]];
        for (const [ps, py] of pts) { const v = P(S, ps, py, w); B.vertex(p2, ...v, S.n[0] * side, 0, S.n[1] * side, U(ps), V(py), painted ? '#ffffff' : col); }
        p2.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); }
      for (const [p, q] of [[s0, a], [b, s1]]) if (q - p > .01) face(key, S, p, q, sp, top, w, uv(p, q));
    }
    for (let k = 0; k < N; k++) { const [p, y] = curve(k), [q, z] = curve(k + 1); B.quad('stucco', P(S, p, y, -t / 2), P(S, q, z, -t / 2), P(S, q, z, t / 2), P(S, p, y, t / 2), { col: '#e9cf94', su: 2 }); }
    if (ornament) for (const w of [t / 2 + .03, -t / 2 - .03]) for (let k = 0; k < N; k++) { const [p, y] = curve(k), [q, z] = curve(k + 1), out = (s, v) => [c + (s - c) * (1 + .2 / r), sp + (v - sp) * (1 + .2 / rise)];
      const [p1, y1] = out(p, y), [q1, z1] = out(q, z); B.quad('stucco', P(S, p, y, w), P(S, q, z, w), P(S, q1, z1, w), P(S, p1, y1, w), { col: '#fff8e2' }); B.quad('plain', P(S, p1, y1, w), P(S, q1, z1, w), P(S, q1, z1 + .05, w), P(S, p1, y1 + .05, w), { col: GOLD }); }
  }
  const mould = (S, y, h, out, col = '#fff2d2', key = 'stucco') => { for (const s of [1, -1]) { face(key, S, -out, S.len + out, y, y + h, s * (.21 + out), { su: 2, col }); B.quad(key, P(S, -out, y + h, 0), P(S, S.len + out, y + h, 0), P(S, S.len + out, y + h, s * (.21 + out)), P(S, -out, y + h, s * (.21 + out)), { col, su: 2 }); B.quad(key, P(S, -out, y, 0), P(S, S.len + out, y, 0), P(S, S.len + out, y, s * (.21 + out)), P(S, -out, y, s * (.21 + out)), { col, su: 2 }); } };
  const rail = (S, s0, s1, y) => { const n = Math.max(1, Math.round((s1 - s0) / 2.7)); face('rail', S, s0, s1, y + .08, y + 1.08, 0, { uv: [0, 0, n, 1], col: '#ffffff' }); B.rod('plain', P(S, s0, y + 1.1), P(S, s1, y + 1.1), .045, { col: '#6b4527' }); };

  for (const S of SIDES) {
    const W = S.len / S.bays;
    for (let i = 0; i < S.bays; i++) {
      const s0 = W * i, s1 = s0 + W;
      arch(S, s0, s1, { hw: .2, sp: 4.1, rise: 1.15, top: Y1 - .05 });
      arch(S, s0, s1, { hw: .23, sp: 8.3, rise: 1.75, top: Y2 - .05 });
      for (const [a, b] of [[s0, s0 + W / 2], [s0 + W / 2, s1]]) arch(S, a, b, { hw: .13, sp: 12.45, rise: (W / 2 - .26) / 2, top: EAVE, key: 'spandrel', painted: true, t: .34 });
      rail(S, s0 + .22, s1 - .22, Y1); rail(S, s0 + .2, s0 + W / 2 - .1, Y2); rail(S, s0 + W / 2 + .1, s1 - .2, Y2);
      for (const s of [s0 + .72, s1 - .72]) { for (const w of [.25, -.25]) { disc('plain', S, s, 5.02, .25, w, '#e6cd92'); disc('plain', S, s, 5.02, .1, w * 1.05, GOLD); disc('plain', S, s, 9.92, .3, w, '#e6cd92'); disc('plain', S, s, 9.92, .12, w * 1.05, GOLD); } }
    }
    mould(S, Y1 - .25, .16, .14); mould(S, Y1 - .09, .09, .06); mould(S, Y2 - .25, .16, .12); mould(S, Y2 - .09, .09, .05); mould(S, EAVE - .02, .14, .1, GOLD, 'plain');
    // supports, every bay below and every half bay at the top
    for (let i = 0; i < S.bays; i++) {
      const s = W * i, [x, , z] = P(S, s, 0), [mx, , mz] = P(S, s + W / 2, 0);
      // ground floor: cast iron column on an octagonal plinth, Corinthian capital
      B.lathe('stucco', x, z, [[.38, 0], [.38, .12], [.33, .16], [.33, .62], [.38, .66], [.3, .76], [.23, .84]], 8, { col: STONEC });
      B.lathe('stucco', x, z, [[.21, .84], [.215, 1], [.19, 1.08], [.165, 3.42], [.2, 3.46], [.17, 3.52], [.19, 3.6], [.25, 3.74], [.22, 3.78], [.33, 3.98], [.36, 4.02]], 12, { col: STONEC });
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; B.rod('stucco', [x + Math.sin(a) * .18, 3.55, z + Math.cos(a) * .18], [x + Math.sin(a) * .32, 3.9, z + Math.cos(a) * .32], .035, { col: '#e2bd74' }); }
      box('stucco', x - .36, x + .36, 4.02, 4.14, z - .36, z + .36, STONEC); post(x, z, .36, 0, 4);
      // first floor: octagonal pillar
      B.lathe('stucco', x, z, [[.32, Y1], [.32, Y1 + .3], [.22, Y1 + .42], [.205, 7.9], [.25, 7.96], [.22, 8.02], [.31, 8.24], [.31, 8.34]], 8, { col: STONEC }); post(x, z, .3, Y1, 8);
      // top floor: slender columns
      for (const [a, b] of [[x, z], [mx, mz]]) { B.lathe('stucco', a, b, [[.18, Y2], [.18, Y2 + .25], [.12, Y2 + .35], [.095, 12.2], [.14, 12.24], [.11, 12.3], [.18, 12.48]], 10, { col: STONEC }); post(a, b, .2, Y2, 12); }
    }
    block(...(() => { const [a, , b] = P(S, 0, 0), [c, , d] = P(S, S.len, 0); return [Math.min(a, c) - .06, Math.max(a, c) + .06, Math.min(b, d) - .06, Math.max(b, d) + .06]; })(), Y1, Y1 + 1.1);
    block(...(() => { const [a, , b] = P(S, 0, 0), [c, , d] = P(S, S.len, 0); return [Math.min(a, c) - .06, Math.max(a, c) + .06, Math.min(b, d) - .06, Math.max(b, d) + .06]; })(), Y2, Y2 + 1.1);
  }

  // ================================================================ the roof: four coffered slopes, iron ribs, skylight
  const SX = 2.4, SZ = 11.4, RY = 18;
  const slope = (a, b, c, d) => { const p = B.part('coffers'), N = 12, M = 8, k = p.pos.length / 3, len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const s = i / N, t = j / M, q = n => (a[n] * (1 - s) + b[n] * s) * (1 - t) + (d[n] * (1 - s) + c[n] * s) * t; const x = q(0), y = q(1), z = q(2);
      B.vertex(p, x, y, z, 0, -1, 0, (Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]) ? x : z) / 2.3, t * 3.4, '#ffffff'); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const q = k + j * (N + 1) + i; p.idx.push(q, q + 1, q + N + 2, q, q + N + 2, q + N + 1); } };
  slope([-HX, EAVE, -HZ], [HX, EAVE, -HZ], [SX, RY, -SZ], [-SX, RY, -SZ]); slope([HX, EAVE, HZ], [-HX, EAVE, HZ], [-SX, RY, SZ], [SX, RY, SZ]);
  slope([HX, EAVE, -HZ], [HX, EAVE, HZ], [SX, RY, SZ], [SX, RY, -SZ]); slope([-HX, EAVE, HZ], [-HX, EAVE, -HZ], [-SX, RY, -SZ], [-SX, RY, SZ]);
  const beam = (a, b, r = .09) => B.rod('plain', [a[0], a[1] - .08, a[2]], [b[0], b[1] - .08, b[2]], r, { col: '#3a2a20' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam([sx * HX, EAVE, sz * HZ], [sx * SX, RY, sz * SZ], .12);
  for (const z of ROWS.slice(1, 6)) for (const sx of [-1, 1]) beam([sx * HX, EAVE, z], [sx * SX, RY, z * SZ / HZ]);
  for (const x of [-HX / 3, HX / 3]) for (const sz of [-1, 1]) beam([x, EAVE, sz * HZ], [x * SX / HX, RY, sz * SZ]);
  for (const sx of [-1, 1]) { const x = sx * (HX + SX) / 2, y = (EAVE + RY) / 2; beam([x, y, -(HZ + SZ) / 2], [x, y, (HZ + SZ) / 2], .06); }
  for (const z of ROWS.slice(1, 6)) B.rod('plain', [-HX, EAVE + .25, z], [HX, EAVE + .25, z], .018, { col: IRON });
  // lantern and skylight
  for (const [a, b] of [[[-SX, -SZ], [SX, -SZ]], [[SX, -SZ], [SX, SZ]], [[SX, SZ], [-SX, SZ]], [[-SX, SZ], [-SX, -SZ]]]) { const at = y => [[a[0], y, a[1]], [b[0], y, b[1]]]; beam(...at(RY), .16); beam(...at(RY + .75), .1); const l = Math.hypot(b[0] - a[0], b[1] - a[1]); B.quad('skylight', ...at(RY), ...at(RY + .7).reverse(), { uv: [0, 0, l / 2.6, .3] }); for (let s = 0; s <= l + .1; s += 1.9) { const x = a[0] + (b[0] - a[0]) * s / l, z = a[1] + (b[1] - a[1]) * s / l; B.rod('plain', [x, RY, z], [x, RY + .72, z], .05, { col: '#ece6d4' }); } }
  B.ceil('skylight', -SX, SX, -SZ, SZ, RY + .72, { su: 2.4, sv: 2.85, glow: [1.05, .16] });
  for (const z of [-SZ * 2 / 3, -SZ / 3, 0, SZ / 3, SZ * 2 / 3]) beam([-SX, RY + .8, z], [SX, RY + .8, z], .08);
  // the two square light rigs that hang under it
  for (const z of [-7, 7]) { const y = 13.3, h = 1.9;
    for (const [a, b] of [[[-h, -h], [h, -h]], [[h, -h], [h, h]], [[h, h], [-h, h]], [[-h, h], [-h, -h]], [[-h, 0], [h, 0]], [[0, -h], [0, h]]]) B.rod('plain', [a[0], y, z + a[1]], [b[0], y, z + b[1]], .08, { col: '#f4f1e6' });
    for (let k = -h; k <= h + .01; k += h / 3) for (const [x, w] of [[k, -h], [k, h], [-h, k], [h, k]]) B.lathe('glow', x, z + w, [[0, y - .28], [.07, y - .24], [.09, y - .12], [.04, y - .08]], 6, { col: '#fff3cf', glow: [1.4, 1.9] });
    for (const [x, w] of [[-h, -h], [h, -h], [h, h], [-h, h]]) B.rod('plain', [x, y, z + w], [x * .9, 16.4, z + w], .012, { col: IRON }); }

  // ================================================================ galleries: floors, ceilings, outer walls, doors
  const ringRects = (holes) => [[-GX, GX, -GZ, -HZ], [-GX, GX, HZ, GZ], [-GX, -HX, -HZ, HZ], [HX, GX, -HZ, HZ]].flatMap(r => cut(r, holes));
  const holeA = [STAIRS.A.x0, STAIRS.A.x1, STAIRS.A.zb, STAIRS.A.za], holeB = [STAIRS.B.x0, STAIRS.B.x1, STAIRS.B.zb, STAIRS.B.za];
  for (const [y, hole, under] of [[Y1, holeA, Y1 - .27], [Y2, holeB, Y2 - .27]]) {
    for (const [a, b, c, d] of ringRects([hole])) { B.floor('terrazzo', a, b, c, d, y, { su: 2 }); B.ceil('panels', a, b, c, d, under, { su: 4.6, sv: 5.2 }); surface(a, b, c, d, y); }
    // glass blocks let into the gallery floor, and its patterned border
    for (let z = -13; z <= 13; z += 5.2) for (const x of [-10.2, 10.2]) if (!(x > hole[0] - 1 && x < hole[1] + 1 && z > hole[2] - 1 && z < hole[3] + 1)) B.floor('galleryglass', x - .65, x + .65, z - .65, z + .65, y + .006, { su: 2.6 });
    for (const x of [-HX - .55, HX + .55]) B.floor('plain', x - .1, x + .1, -HZ, HZ, y + .004, { col: '#5a5148' });
    for (const z of [-HZ - .55, HZ + .55]) B.floor('plain', -HX, HX, z - .1, z + .1, y + .004, { col: '#5a5148' });
    for (let z = -HZ; z <= HZ + .1; z += 5.2) for (const x of [-(HX + GX) / 2, (HX + GX) / 2]) if (!(x > hole[0] - .5 && x < hole[1] + .5 && z > hole[2] - .3 && z < hole[3] + .3)) box('stucco', x - 2.45, x + 2.45, under - .16, under, z - .1, z + .1, '#e3c88e', { skip: 't' });
  }
  for (const [a, b, c, d] of ringRects([])) B.ceil('panels', a, b, c, d, EAVE - .15, { su: 4.6, sv: 5.2 });
  // ceiling of the first ring of arches is the underside of the first floor; its beams
  for (let z = -HZ; z <= HZ + .1; z += 5.2) for (const sx of [-1, 1]) if (!(sx > 0 && z > STAIRS.A.zb - .2 && z < STAIRS.A.za + .2)) box('stucco', sx < 0 ? -GX : HX + .2, sx < 0 ? -HX - .2 : GX, Y1 - .5, Y1 - .27, z - .12, z + .12, '#e3c88e', { skip: 't' });
  // outer walls
  const outer = [[[-GX, -GZ], [GX, -GZ]], [[GX, -GZ], [GX, GZ]], [[GX, GZ], [-GX, GZ]], [[-GX, GZ], [-GX, -GZ]]];
  outer.forEach(([a, b], side) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, nx = -dz, nz = dx, at = (s, y, w = 0) => [a[0] + dx * s + nx * w, y, a[1] + dz * s + nz * w];
    const q = (key, s0, s1, y0, y1, w, o) => B.quad(key, at(s0, y0, w), at(s1, y0, w), at(s1, y1, w), at(s0, y1, w), o);
    if (side === 2) { q('stucco', 0, GX - 1.8, 0, Y1, 0, { su: 3, col: CREAM }); q('stucco', GX + 1.8, l, 0, Y1, 0, { su: 3, col: CREAM }); q('stucco', GX - 1.8, GX + 1.8, 3.9, Y1, 0, { su: 3, col: CREAM }); }
    else q('stucco', 0, l, 0, Y1, 0, { su: 3, col: CREAM });
    q('stucco', 0, l, Y1, EAVE, 0, { su: 3, col: CREAM });
    for (const y of [Y1 - .75, Y2 - .75, EAVE - .7]) { q('plain', 0, l, y, y + .1, .03, { col: GOLD }); q('stucco', 0, l, y + .1, y + .3, .06, { col: '#fff8e6' }); }
    const n = Math.round(l / 5.2), W = l / n;
    for (let i = 0; i < n; i++) for (const [y, h] of [[0, 3.9], [Y1, 3.7], [Y2, 3]]) {
      const s = W * (i + .5); if (side === 2 && y === 0 && Math.abs(s - GX) < 3) continue;
      const [x, , z] = at(s, 0); if (side % 2 && y < Y2 && x > 0 && z > STAIRS.A.zb - 1 && z < STAIRS.A.za + 1) continue;
      q('doorway', s - 1.05, s + 1.05, y, y + h - 1.05, .04, { uv: [0, 0, 1, .72], col: '#ffffff', step: 3 });
      for (let k = 0; k < 10; k++) { const t = k / 10 * Math.PI, u = (k + 1) / 10 * Math.PI, c = y + h - 1.05, p = (ang, r) => at(s - Math.cos(ang) * r, c + Math.sin(ang) * r, .04);
        B.quad('doorway', p(t, 1.05), p(u, 1.05), p(u, .001), p(t, .001), { uv: [.5 - Math.cos(t) * .5, .72 + Math.sin(t) * .28, .5 - Math.cos(u) * .5, .72], col: '#ffffff' });
        B.quad('stucco', p(t, 1.05), p(u, 1.05), p(u, 1.3), p(t, 1.3), { col: '#f3dca4' }); }
      for (const e of [-1.18, 1.18]) q('stucco', s + e - .13, s + e + .13, y, y + h - 1.05, .06, { col: '#f3dca4' });
    }
  });
  block(-GX - 1, -GX + .1, -GZ, GZ, -.2, 20); block(GX - .1, GX + 1, -GZ, GZ, -.2, 20); block(-GX, GX, -GZ - 1, -GZ + .1, -.2, 20); block(-GX, -1.8, GZ - .1, GZ + .4, -.2, 20); block(1.8, GX, GZ - .1, GZ + .4, -.2, 20); block(-1.8, 1.8, GZ - .1, GZ + .4, Y1, 20);

  // ================================================================ ground floor: stone, glass, the way in
  const holeDig = [STAIRS.dig.x0, STAIRS.dig.x1, STAIRS.dig.za, STAIRS.dig.zb];
  const glassHoles = GLASS.map(([a, b]) => [a, b, -GLASS_Z, GLASS_Z]);
  for (const r of cut([-GX, GX, -GZ, GZ], [...glassHoles, holeDig, [-HX, HX, -HZ, HZ]])) B.floor('marbledark', ...r, 0, { su: 3.2 });
  for (const r of cut([-HX, HX, -HZ, HZ], glassHoles)) B.floor('marblewarm', ...r, .002, { su: 3.2 });
  for (const x of COLS.map(v => v).concat([-HX - 2.5, HX + 2.5])) for (const r of cut([x - .22, x + .22, -GZ, GZ], [...glassHoles, holeDig, [-HX, HX, -HZ + .3, HZ - .3]])) B.floor('marblecream', ...r, .006, { su: 2 });
  for (const z of ROWS.concat([-GZ + 2.5, GZ - 2.5])) for (const r of cut([-GX, GX, z - .22, z + .22], [...glassHoles, holeDig, ...(Math.abs(z) < HZ - .1 ? [[-HX + .2, HX - .2, -HZ, HZ]] : [])])) B.floor('marblecream', ...r, .007, { su: 2 });
  for (const [a, b] of GLASS) B.floor('glassfloor', a, b, -GLASS_Z, GLASS_Z, .004, { su: 3.8, sv: 3.8, col: '#ffffff' });
  for (const [a, b, c, d] of glassHoles) { for (const x of [a, b]) box('plain', x - .04, x + .04, -.35, .012, c, d, '#9aa09a'); for (const z of [c, d]) box('plain', a, b, -.35, .012, z - .04, z + .04, '#9aa09a'); for (let z = c + 4.17; z < d - 1; z += 4.17) box('plain', a, b, -.34, -.14, z - .06, z + .06, '#ece5cf'); }
  for (const [a, b, c, d] of cut([-GX, GX, -GZ, GZ], [holeDig])) surface(a, b, c, d, 0);
  // the passage from the door on Piazza del Nettuno
  { const z0 = GZ, z1 = DEPTH - .05; B.floor('marbledark', -1.8, 1.8, z0, z1, 0, { su: 2 }); B.ceil('panels', -1.8, 1.8, z0, z1, 3.9, { su: 3.6 });
    for (const x of [-1.8, 1.8]) { B.quad('stucco', [x, 0, z0], [x, 0, z1], [x, 3.9, z1], [x, 3.9, z0], { su: 2.5, col: CREAM }); block(x - .1, x + .1, z0, z1, -.2, 3.9); }
    B.quad('stucco', [1.8, 0, z1], [-1.8, 0, z1], [-1.8, 3.9, z1], [1.8, 3.9, z1], { su: 2.5, col: CREAM });
    B.quad('doorway', [1, 0, z1 - .02], [-1, 0, z1 - .02], [-1, 3.5, z1 - .02], [1, 3.5, z1 - .02], { uv: [0, 0, 1, .72], col: '#ffffff', glow: [1, .25], step: 4 });
    surface(-1.8, 1.8, z0 - .2, z1, 0);
    B.quad('sign-eco', [-1.77, 1.5, 22.9], [-1.77, 1.5, 21.7], [-1.77, 2.3, 21.7], [-1.77, 2.3, 22.9], { uv: [0, 0, 1, 1], step: 3 });
    for (const x of [-1.45, 1.45]) { box('plain', x - .05, x + .05, 0, 1.45, 20.9, 21.5, '#8d9093'); } }                        // anti-theft gates

  // ================================================================ stairs
  function stair(st, key = 'marblecream') {
    const { x0, x1, za, zb, ya, yb } = st, n = Math.round((yb - ya) / .19), dz = (zb - za) / n, dy = (yb - ya) / n;
    for (let i = 0; i < n; i++) { const z = za + dz * i, y = ya + dy * (i + 1); B.floor(key, x0, x1, Math.min(z, z + dz), Math.max(z, z + dz), y, { su: 2 }); B.quad(key, dz < 0 ? [x0, y - dy, z] : [x1, y - dy, z], dz < 0 ? [x1, y - dy, z] : [x0, y - dy, z], dz < 0 ? [x1, y, z] : [x0, y, z], dz < 0 ? [x0, y, z] : [x1, y, z], { col: '#c9c0ac', su: 2 }); }
    B.quad('stucco', [x0, ya - .3, za], [x1, ya - .3, za], [x1, yb - .3, zb], [x0, yb - .3, zb], { col: '#d8c497', su: 2 });
    const lo = Math.min(za, zb), hi = Math.max(za, zb), h = z => ya + (yb - ya) * Math.max(0, Math.min(1, (z - za) / (zb - za)));
    for (const x of [x0, x1]) { B.quad('stucco', [x, ya - .3, za], [x, yb - .3, zb], [x, yb + .02, zb], [x, ya + .02, za], { col: '#ecd8a4', su: 2 }); B.quad('rail', [x, ya, za], [x, yb, zb], [x, yb + 1, zb], [x, ya + 1, za], { uv: [0, 0, 4, 1] }); B.rod('plain', [x, ya + 1.02, za], [x, yb + 1.02, zb], .045, { col: '#6b4527' }); }
    surfaces.push({ x0, x1, z0: lo - .3, z1: hi + .3, h: (x, z) => h(z) });
    return { x0, x1, lo, hi };
  }
  stair(STAIRS.A); stair(STAIRS.B); stair(STAIRS.dig, 'concrete');
  // sides of the flights and of the openings above them
  { const a = STAIRS.A; block(a.x0 - .06, a.x0 + .06, a.zb, a.za, -.2, Y1 + 1.1); block(a.x0, a.x1, a.zb - .06, a.zb + .06, -.2, 3); block(a.x0, a.x1, a.za - .06, a.za + .06, Y1 - .1, Y1 + 1.1); for (const [z, y] of [[a.za, Y1]]) B.quad('rail', [a.x0, y, z], [a.x1, y, z], [a.x1, y + 1.05, z], [a.x0, y + 1.05, z], { uv: [0, 0, 1, 1] }); }
  { const b = STAIRS.B; block(b.x1 - .06, b.x1 + .06, b.zb, b.za, Y1 - .1, Y2 + 1.1); block(b.x0, b.x1, b.zb - .06, b.zb + .06, Y1 - .1, Y1 + 3); block(b.x0, b.x1, b.za - .06, b.za + .06, Y2 - .1, Y2 + 1.1); B.quad('rail', [b.x0, Y2, b.za], [b.x1, Y2, b.za], [b.x1, Y2 + 1.05, b.za], [b.x0, Y2 + 1.05, b.za], { uv: [0, 0, 1, 1] }); }
  { const d = STAIRS.dig; block(d.x1 - .06, d.x1 + .06, d.za, d.zb, -3.4, 1.1); block(d.x0, d.x1, d.za - .06, d.za + .06, -.15, 1.1); for (const [x0, z0, x1, z1] of [[d.x0, d.za, d.x1, d.za], [d.x1, d.za, d.x1, d.zb]]) { B.quad('rail', [x0, 0, z0], [x1, 0, z1], [x1, 1.05, z1], [x0, 1.05, z0], { uv: [0, 0, Math.hypot(x1 - x0, z1 - z0) / 2.4, 1] }); B.rod('plain', [x0, 1.08, z0], [x1, 1.08, z1], .045, { col: '#6b4527' }); }
    B.quad('sign-dig', [d.x1 + .02, 1.15, d.zb - .1], [d.x1 + .02, 1.15, d.zb - 2.1], [d.x1 + .02, 1.6, d.zb - 2.1], [d.x1 + .02, 1.6, d.zb - .1], { uv: [0, 0, 1, 1], step: 4 }); }

  furnish({ B, box, solid, block, post, seats, loose });
  dig({ B, box, solid, block, post, surface, cut });
  return { surfaces, blockers, posts, seats, loose };
}

// ==================================================================== furniture
function furnish({ B, box, solid, block, post, seats, loose }) {
  const WOOD = '#c98a52', DARK = '#3b332c', STEEL = '#b9bcbc';
  // the beige shell chairs: seat, curved back, four steel legs; yaw 0 faces the far end
  function chair(x, z, y, yaw, shell = '#e2bd86') {
    loose.push({ x, z, y, yaw, hx: .25, hz: .3, h: .92, mass: 5, seat: true });
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, h, w) => [x + u * c + w * s, y + h, z - u * s + w * c], q = (a, b, d, e, col = shell) => B.quad('plain', at(...a), at(...b), at(...d), at(...e), { col });
    q([-.23, .45, .2], [.23, .45, .2], [.23, .45, -.2], [-.23, .45, -.2]); q([.23, .42, .2], [-.23, .42, .2], [-.23, .45, .2], [.23, .45, .2]);
    q([-.22, .52, .2], [0, .52, .24], [0, .86, .28], [-.21, .84, .24]); q([0, .52, .24], [.22, .52, .2], [.21, .84, .24], [0, .86, .28]);
    for (const u of [-.19, .19]) { B.rod('plain', at(u, 0, -.19), at(u * .85, .43, -.14), .013, { col: STEEL, n: 3 }); B.rod('plain', at(u, 0, .23), at(u * .85, .58, .2), .013, { col: STEEL, n: 3 }); }
  }
  // blocks of chairs on the glass, facing the little stage
  for (const [cx, n] of [[-5, 4], [0, 5], [5, 4]]) {
    for (let r = 0; r < 16; r++) { const z = -8.4 + r * 1.02 + (r > 7 ? 1.4 : 0); if (z > 10) continue;
      for (let k = 0; k < n; k++) { const x = cx + (k - (n - 1) / 2) * .56; chair(x, z, 0, 0); seats.push({ x, z, y: 0, yaw: 0, kind: 'hall', row: r }); } }
  }
  // the stage with its red round armchairs, posts and blue tape
  box('plain', -3.2, 3.2, 0, .24, -12.6, -10.2, '#4c433c'); block(-3.5, 3.5, -12.9, -10, 0, 1);
  for (const x of [-2, -.7, .7, 2]) { B.lathe('plain', x, -11.6, [[.3, .24], [.04, .3], [.04, .55], [.36, .62], [.4, .72], [.3, .74], [0, .72]], 12, { col: '#c4272c' });
    for (let k = 0; k < 8; k++) { const a = Math.PI * (.55 + .9 * k / 8), b = Math.PI * (.55 + .9 * (k + 1) / 8), p = (t, r, y) => [x + Math.sin(t) * r, y, -11.6 + Math.cos(t) * r]; B.quad('plain', p(a, .42, .7), p(b, .42, .7), p(b, .48, 1.18), p(a, .48, 1.18), { col: '#d23237' }); } }
  for (const [x, z] of [[-3.5, -10], [-1.2, -10], [1.2, -10], [3.5, -10], [-3.5, -12.8], [3.5, -12.8]]) { B.rod('plain', [x, 0, z], [x, 1, z], .035, { col: '#17171a' }); B.lathe('plain', x, z, [[.17, 0], [.16, .04], [.04, .06]], 8, { col: '#17171a' }); }
  for (const [a, b] of [[[-3.5, -10], [3.5, -10]], [[-3.5, -10], [-3.5, -12.8]], [[3.5, -10], [3.5, -12.8]]]) B.rod('plain', [a[0], .97, a[1]], [b[0], .97, b[1]], .016, { col: '#2e50a8' });
  // reception desks at the far end, their screens and the band of colours over them
  for (const [a, b] of [[-7.4, -1.6], [1.6, 7.4]]) { solid('wood', a, b, 0, 1.02, -18.4, -17.6, '#6a5648'); box('plain', a - .05, b + .05, 1.02, 1.07, -18.5, -17.5, DARK); for (let x = a + .9; x < b - .4; x += 1.7) { box('plain', x - .3, x + .3, 1.2, 1.62, -18.2, -18.16, '#15161a'); B.quad('screen', [x - .27, 1.23, -18.15], [x + .27, 1.23, -18.15], [x + .27, 1.59, -18.15], [x - .27, 1.59, -18.15], { uv: [0, 0, 1, 1], glow: [1, 1] }); box('plain', x - .03, x + .03, 1.07, 1.22, -18.2, -18.16, '#15161a'); } }
  ['#b4262d', '#5d3a86', '#8fc3b6', '#e4ddc8', '#1e2b4f', '#e2b822', '#2a72b5', '#d8702a', '#17181c', '#3d9a4b'].forEach((c, i) => box('plain', -8 + i * 1.6, -6.45 + i * 1.6, 3.1, 3.75, -20.55, -20.48, c));
  B.quad('sign-info', [6.8, 2.4, -20.4], [8, 2.4, -20.4], [8, 3.05, -20.4], [6.8, 3.05, -20.4], { uv: [0, 0, 1, 1], step: 4 });

  // bookcases: a wooden frame with rows of spines on both faces
  const shelf = (x0, x1, z0, z1, y, h = 2) => { const alongX = x1 - x0 > z1 - z0; solid('wood', x0, x1, y, y + h, z0, z1, WOOD);
    if (alongX) for (const [z, a, b] of [[z1 + .006, x0, x1], [z0 - .006, x1, x0]]) B.quad('books', [a, y + .12, z], [b, y + .12, z], [b, y + h - .08, z], [a, y + h - .08, z], { uv: [0, 0, Math.abs(b - a) / 2, (h - .2) / 1.8] });
    else for (const [x, a, b] of [[x1 + .006, z1, z0], [x0 - .006, z0, z1]]) B.quad('books', [x, y + .12, a], [x, y + .12, b], [x, y + h - .08, b], [x, y + h - .08, a], { uv: [0, 0, Math.abs(b - a) / 2, (h - .2) / 1.8] }); };
  const rack = (x, z0, z1, y) => { solid('wood', x - .28, x + .28, y, y + 1.3, z0, z1, WOOD); for (const [fx, a, b] of [[x + .287, z1, z0], [x - .287, z0, z1]]) B.quad('magazines', [fx, y + .42, a], [fx, y + .42, b], [fx, y + 1.26, b], [fx, y + 1.26, a], { uv: [0, 0, Math.abs(b - a) / 2.2, 1] }); };
  const desk = (x, z, y, alongX, pc) => { const w = alongX ? 1.8 : .9, d = alongX ? .9 : 1.8; box('wood', x - w / 2, x + w / 2, y + .72, y + .76, z - d / 2, z + d / 2, '#e0b783'); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.rod('plain', [x + a * (w / 2 - .08), y, z + b * (d / 2 - .08)], [x + a * (w / 2 - .08), y + .72, z + b * (d / 2 - .08)], .025, { col: '#55585a' }); loose.push({ x, z, y, hx: w / 2 + .02, hz: d / 2 + .02, h: 1.25, mass: 40 });
    // a reading lamp, a computer or open books
    B.rod('plain', [x, y + .76, z], [x, y + 1.12, z], .012, { col: '#2b2b2e' }); B.lathe('glow', x, z, [[.13, y + 1.08], [.09, y + 1.16], [.02, y + 1.19]], 8, { col: '#ffe3a8', glow: [.9, 1.5] });
    for (const s of [-.5, .5]) { const px = x + (alongX ? s : 0), pz = z + (alongX ? 0 : s); if (pc) { box('plain', px - (alongX ? .26 : .02), px + (alongX ? .26 : .02), y + .86, y + 1.22, pz - (alongX ? .02 : .26), pz + (alongX ? .02 : .26), '#141519'); B.quad('screen', ...(alongX ? [[px - .24, y + .88, pz + .03], [px + .24, y + .88, pz + .03], [px + .24, y + 1.2, pz + .03], [px - .24, y + 1.2, pz + .03]] : [[px + .03, y + .88, pz + .24], [px + .03, y + .88, pz - .24], [px + .03, y + 1.2, pz - .24], [px + .03, y + 1.2, pz + .24]]), { uv: [0, 0, 1, 1], glow: [1, 1] }); }
      else { box('plain', px - .16, px + .16, y + .762, y + .79, pz - .11, pz + .11, ['#9b3a2e', '#2f5478', '#e8e1cd'][Math.abs(Math.round(x * 7 + z * 3 + s * 4)) % 3]); } } };
  const bench = (x, z, y, col) => { B.lathe('plain', x, z, [[.3, y], [.28, y + .03], [.05, y + .06], [.05, y + .38]], 10, { col: STEEL }); box('plain', x - .28, x + .28, y + .38, y + .52, z - .8, z + .8, col); loose.push({ x, z, y, hx: .31, hz: .81, h: .55, mass: 35 }); };

  // ground floor: the children's globe, the self-service points, the cafe
  { const cx = -10.6, cz = -9, r = .95; B.lathe('glow', cx, cz, Array.from({ length: 11 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 10; return [Math.cos(a) * r, 1.05 + Math.sin(a) * r]; }), 18, { col: '#f4f1e8', glow: [.85, .5] });
    for (const [a, h] of [[0, 0], [1.1, .4], [2.2, -.2], [3.3, .3], [4.4, -.35], [5.5, .1], [.6, -.45], [1.8, .1]]) { const k = Math.sqrt(1 - h * h), n = [Math.sin(a) * k, h, Math.cos(a) * k], side = [Math.cos(a), 0, -Math.sin(a)], up = [-n[1] * Math.sin(a), k, -n[1] * Math.cos(a)];
      for (let i = 0; i < 8; i++) { const p = t => [0, 1, 2].map(j => [cx, 1.05, cz][j] + n[j] * (r + .012) + (side[j] * Math.cos(t) + up[j] * Math.sin(t)) * .2); B.quad('glow', p(i / 8 * 6.283), p((i + .5) / 8 * 6.283), p((i + 1) / 8 * 6.283), [cx + n[0] * (r + .02), 1.05 + n[1] * (r + .02), cz + n[2] * (r + .02)], { col: '#f2c415', glow: [.9, .5] }); } }
    B.lathe('plain', cx, cz, [[1.15, .02], [1.1, .09], [.5, .12]], 20, { col: '#d8c51e' }); post(cx, cz, 1.05, 0, 2); }
  for (const z of [-3, -1.6]) { solid('plain', -12.9, -12.3, 0, 1.5, z - .35, z + .35, '#c9322f'); B.quad('screen', [-12.29, 1, z + .25], [-12.29, 1, z - .25], [-12.29, 1.4, z - .25], [-12.29, 1.4, z + .25], { uv: [0, 0, 1, 1], glow: [1, 1] }); }
  for (const z of [-16, -13.5]) shelf(-13.05, -12.55, z - 1, z + 1, 0, 2.1);
  for (const z of [-16, -12.5, -9, -5.5]) shelf(12.55, 13.05, z - 1.3, z + 1.3, 0, 2.1);
  solid('wood', 12.2, 13, 0, 1.1, 7.5, 13.5, '#7a4b30'); box('marblecream', 12.05, 13.05, 1.1, 1.16, 7.4, 13.6, '#ffffff'); shelf(12.9, 13.1, 8, 13, 1.35, 1.5);
  box('plain', 12.3, 12.8, 1.16, 1.6, 8.2, 8.9, STEEL);
  B.quad('sign-bar', [13.1, 3.1, 9.6], [13.1, 3.1, 11.4], [13.1, 3.8, 11.4], [13.1, 3.8, 9.6], { uv: [0, 0, 1, 1], step: 4 });
  for (const [x, z] of [[9.6, 8], [10.4, 10.6], [9.5, 13.2], [10.6, 15.5]]) { B.lathe('plain', x, z, [[.26, 0], [.04, .05], [.04, .72], [.4, .74], [.4, .77], [0, .77]], 14, { col: '#46342a' }); loose.push({ x, z, y: 0, hx: .42, hz: .42, h: .79, mass: 14 }); for (const [dz, yaw] of [[-.68, Math.PI], [.68, 0]]) { chair(x, z + dz, 0, yaw, '#b83a30'); seats.push({ x, z: z + dz, y: 0, yaw, kind: 'cafe' }); } }
  // library trolleys with proposed books
  for (const z of [13.5, 16]) for (const x of [-10.4]) { box('plain', x - .25, x + .25, .35, 1.35, z - .7, z + .7, '#c8ccc8'); loose.push({ x, z, y: 0, hx: .28, hz: .72, h: 1.37, mass: 35 }); B.quad('magazines', [x + .26, .45, z + .65], [x + .26, .45, z - .65], [x + .26, 1.28, z - .65], [x + .26, 1.28, z + .65], { uv: [0, 0, .7, 1] }); for (const w of [-.5, .5]) B.lathe('plain', x, z + w, [[.18, 0], [.18, .34]], 10, { col: '#1d1d20' }); }

  // first floor: magazines on the right, bookcases and benches round the other sides
  { const y = Y1;
    for (const z of [-13, -9.8, 7.4, 10.6, 13.8]) rack(10.8, z - 1.1, z + 1.1, y);
    for (const z of [-13.5, -10.4, -7.3, 7.3, 10.4, 13.5]) shelf(-12.4, -9.9, z - .28, z + .28, y, 2);
    for (let z = -15; z < 17; z += 4.4) { if (z + 1.1 < STAIRS.A.zb || z - 1.1 > STAIRS.A.za) shelf(12.65, 13.05, z - 1.1, z + 1.1, y, 1.9); }
    for (let x = -9; x <= 9; x += 4.5) { shelf(x - 1.4, x + 1.4, -20.5, -20.1, y, 1.9); }
    for (const x of [-6, 0, 6]) { desk(x, -17.7, y, true, false); for (const dz of [-.75, .75]) { chair(x - .5, -17.7 + dz, y, dz < 0 ? Math.PI : 0, '#d77b3a'); seats.push({ x: x - .5, z: -17.7 + dz, y, yaw: dz < 0 ? Math.PI : 0, kind: 'read' }); chair(x + .5, -17.7 + dz, y, dz < 0 ? Math.PI : 0, '#d77b3a'); } }
    for (const [x, z, c] of [[10.6, -3.5, '#21539a'], [10.6, 12, '#a82c33'], [-10.3, 0, '#a82c33'], [-10.8, -16, '#21539a']]) if (x > 0 ? z > 5 : true) bench(x, z, y, c);
    for (const x of [-6.5, 0, 6.5]) { desk(x, 17.8, y, true, true); chair(x - .5, 17.05, y, Math.PI, '#d77b3a'); seats.push({ x: x - .5, z: 17.05, y, yaw: Math.PI, kind: 'read' }); } }
  // top floor: long study tables with lamps and computers
  { const y = Y2;
    for (const x of [-10.9, 10.9]) for (const z of [-12.5, -8.5, 8, 12]) { desk(x, z, y, false, x > 0 && z > 0); for (const s of [-1, 1]) for (const w of [-.45, .45]) { const yaw = s < 0 ? -Math.PI / 2 : Math.PI / 2; chair(x + s * .75, z + w, y, yaw, '#d8722f'); seats.push({ x: x + s * .75, z: z + w, y, yaw, kind: 'read' }); } }
    for (const x of [-6, 0, 6]) for (const z of [-18, 18]) { desk(x, z, y, true, false); for (const w of [-.75, .75]) for (const u of [-.45, .45]) { const yaw = w < 0 ? Math.PI : 0; chair(x + u, z + w, y, yaw, '#d8722f'); seats.push({ x: x + u, z: z + w, y, yaw, kind: 'read' }); } }
    for (let z = -15; z < 17; z += 4.4) shelf(12.65, 13.05, z - 1.1, z + 1.1, y, 2.2); }

  // posters hung along the right side, round portraits under the highest arches on the left, the hanging signs
  for (let i = 0; i < 9; i++) { const z = -7 + i * 2.3, x = HX - .34; B.quad('posters', [x, 6.15, z - .95], [x, 6.15, z + .95], [x, 8.9, z + .95], [x, 8.9, z - .95], { uv: [(i % 5) / 5, 0, (i % 5 + 1) / 5, 1], step: 4 }); for (const dz of [-.9, .9]) B.rod('plain', [x, 8.9, z + dz], [HX - .2, 10.3, z + dz], .008, { col: '#222' }); }
  [-13, -7.8, -2.6].forEach((z, i) => { const x = -HX + .3; B.quad('medallions', [x, 11.9, z + .8], [x, 11.9, z - .8], [x, 13.5, z - .8], [x, 13.5, z + .8], { uv: [i / 3, 0, (i + 1) / 3, 1], step: 4 }); });
  const hang = (key, x, y, z, w, h, face) => { const [a, b] = face === 'x' ? [[x, y, z + w / 2], [x, y, z - w / 2]] : [[x - w / 2, y, z], [x + w / 2, y, z]]; B.quad(key, a, b, [b[0], y + h, b[2]], [a[0], y + h, a[2]], { uv: [0, 0, 1, 1], step: 4 }); };
  hang('sign-bebe', -HX + .34, 4.75, -5.2, 1.35, 1.35, 'x'); hang('sign-video', -HX / 3, 5.95, -HZ + .3, 1.5, 1.05, 'z'); hang('sign-libri', HX - .9, 4.7, -HZ + .34, 1.35, 1.45, 'z'); hang('sign-name', 2.75, 5.85, -HZ + .3, 3.6, .6, 'z');
}

// ==================================================================== the excavation
function dig({ B, box, solid, block, post, surface }) {
  const X0 = -13.15, X1 = 11, Z = 15.2; let seed = 71; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  B.floor('earth', X0, X1, -Z, Z, DIG, { su: 3 });
  for (const [a, b] of [[[X0, -Z], [X1, -Z]], [[X1, -Z], [X1, Z]], [[X1, Z], [X0, Z]], [[X0, Z], [X0, -Z]]]) { B.quad('concrete', [a[0], DIG, a[1]], [b[0], DIG, b[1]], [b[0], -.35, b[1]], [a[0], -.35, a[1]], { su: 3, col: '#cfc8ba' }); B.quad('section', [a[0] * .998, DIG, a[1] * .998], [b[0] * .998, DIG, b[1] * .998], [b[0] * .998, DIG + 1.7, b[1] * .998], [a[0] * .998, DIG + 1.7, a[1] * .998], { su: 2.2 }); }
  for (const [a, b, c, d] of [[X0, -6.9, -Z, 3.4], [X0 + 2.4, -6.9, 3.4, 12], [X0, -6.9, 12, Z], [-3.1, -1.9, -Z, Z], [1.9, 3.1, -Z, Z], [6.9, X1, -Z, Z], [-6.9, -3.1, -Z, -GLASS_Z], [-1.9, 1.9, -Z, -GLASS_Z], [3.1, 6.9, -Z, -GLASS_Z], [-6.9, -3.1, GLASS_Z, Z], [-1.9, 1.9, GLASS_Z, Z], [3.1, 6.9, GLASS_Z, Z]]) B.ceil('concrete', a, b, c, d, -.36, { su: 3, col: '#bdb6a8' });
  // thin cream posts carry the floor
  for (const x of [-HX, -HX / 3, HX / 3, 7.6]) for (const z of ROWS.slice(1, 6).map(v => v + 1.1)) { B.lathe('stucco', x, z, [[.2, DIG], [.16, DIG + .15], [.1, DIG + .2], [.1, -.62], [.2, -.55], [.24, -.36]], 10, { col: '#fff4d8' }); post(x, z, .14, DIG, 0); }
  // a wall of the remains: short courses of uneven height
  const wall = (x0, z0, x1, z1, t, h, key, col = '#ffffff') => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / .8)), dx = (x1 - x0) / l, dz = (z1 - z0) / l;
    for (let i = 0; i < n; i++) { const a = l * i / n, b = l * (i + 1) / n + .02, top = DIG + h * (.7 + r() * .45), w = t / 2 * (.9 + r() * .2), P = (s, side, y) => [x0 + dx * s - dz * side * w, y, z0 + dz * s + dx * side * w], o = { su: 1.2, col, step: 2 };
      B.quad(key, P(a, 1, DIG), P(b, 1, DIG), P(b, 1, top), P(a, 1, top), o); B.quad(key, P(b, -1, DIG), P(a, -1, DIG), P(a, -1, top), P(b, -1, top), o); B.quad(key, P(a, 1, top), P(b, 1, top), P(b, -1, top), P(a, -1, top), o); B.quad(key, P(b, 1, DIG), P(b, -1, DIG), P(b, -1, top), P(b, 1, top), o); B.quad(key, P(a, -1, DIG), P(a, 1, DIG), P(a, 1, top), P(a, -1, top), o); } };
  const stone = (x, z, rx, rz, h, key, col) => B.lathe(key, x, z, [[rx, DIG], [rx * .96, DIG + h * .7], [rx * .6, DIG + h], [0, DIG + h * 1.04]], 7, { col });
  // basilica: two long foundations of the first century BC and the enlarged perimeter
  wall(-10, -11, -2.2, -11, 1.5, .8, 'rubble'); wall(-10, -4.6, -1.8, -4.6, 1.5, .75, 'rubble'); wall(-10, 2.4, -3.6, 2.4, .9, .55, 'bricks'); wall(-6.4, 1.4, -6.4, 3.6, 1.6, .55, 'bricks');
  // Augustan paving of a road
  for (let i = 0; i < 110; i++) stone(-9.6 + r() * 7.6, -3.6 + r() * 1.9, .24 + r() * .2, 0, .14 + r() * .08, 'road', '#ffffff');
  // fourteenth century brick well, and the three older shafts
  for (const [x, z, rr, h] of [[-7.2, -2.7, .85, .85], [-5.2, -9, .5, .35], [-6.5, -6.6, .5, .3], [-4.2, -13.8, .5, .3]]) { B.lathe('bricks', x, z, [[rr, DIG], [rr, DIG + h], [rr * .66, DIG + h], [rr * .66, DIG + .04]], 18); B.lathe('plain', x, z, [[rr * .66, DIG + .05], [0, DIG + .05]], 18, { col: '#14100c' }); }
  // the cistern of the sixteenth century, and the cross-shaped basin of Aldrovandi's botanical garden
  { const cx = 5, cz = -7.6; for (const [rr, h] of [[3.7, .9], [3.25, .9]]) B.lathe('bricks', cx, cz, [[rr, DIG], [rr, DIG + h]], 40); B.lathe('bricks', cx, cz, [[3.7, DIG + .9], [3.25, DIG + .9]], 40); B.lathe('earth', cx, cz, [[3.25, DIG + .08], [0, DIG + .08]], 40, { col: '#8a867a' }); }
  { const cx = -8.4, cz = 6.4, pts = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = i % 2 ? .75 : 1.8; pts.push([cx + Math.cos(a) * k, cz + Math.sin(a) * k]); } pts.forEach((p, i) => { const q = pts[(i + 1) % 8]; wall(p[0], p[1], q[0], q[1], .22, .5, 'bricks', '#d5e0dc'); }); B.floor('plain', cx - .9, cx + .9, cz - .9, cz + .9, DIG + .03, { col: '#6f8a88' }); }
  // thirteenth century house walls
  wall(-2.3, -4, -2.3, 8.4, .55, .85, 'bricks', '#ffe7b0'); wall(-2.3, 8.4, 7.6, 9.6, .55, .7, 'bricks', '#ffe7b0'); wall(5.6, 3.4, 5.6, 9, .5, .65, 'bricks', '#ffe7b0'); wall(-10, -13.2, -4, -13.2, .4, .5, 'bricks', '#ffe7b0');
  // the older foundations in river pebbles, the drain, and the piers of the row of rooms
  for (const [x0, z0, x1, z1] of [[1.6, 2, 8, 2], [3.4, 2, 3.4, 14.4], [-9, 9.8, -3, 9.8]]) { const l = Math.hypot(x1 - x0, z1 - z0); for (let s = 0; s < l; s += .24) for (const w of [-.18, .1]) stone(x0 + (x1 - x0) * s / l + (z1 - z0) / l * w, z0 + (z1 - z0) * s / l - (x1 - x0) / l * w, .13 + r() * .06, 0, .22 + r() * .14, 'pebble', '#ffffff'); }
  wall(-6, 5.2, -3.2, 5.6, .9, .35, 'bricks', '#cfc0a0');
  for (const [x, z] of [[2.2, 5], [5, 4.6], [7.6, 5.2], [2.2, 13.4], [5.2, 13.6], [7.8, 13.2], [-7, 11.6], [-4.4, 11.8]]) { wall(x - .8, z, x + .8, z, 1.1, .65, 'rubble'); wall(x, z - .9, x, z + .2, .6, .6, 'rubble'); }
  // the capital and the column base on their plinths
  for (const [x, z, cap] of [[-9.4, -.2 + 1.3, true], [-9.4, -6.4, false]]) { box('concrete', x - .55, x + .55, DIG, DIG + .8, z - .55, z + .55, '#f4efe2'); if (cap) { B.lathe('rubble', x, z, [[.3, DIG + .8], [.34, DIG + 1.1], [.46, DIG + 1.22]], 14, { col: '#fff6e0' }); box('rubble', x - .5, x + .5, DIG + 1.22, DIG + 1.38, z - .5, z + .5, '#fff6e0'); for (const s of [-.42, .42]) B.rod('rubble', [x + s, DIG + 1.16, z - .5], [x + s, DIG + 1.16, z + .5], .13, { n: 8, col: '#fff6e0' }); } else B.lathe('rubble', x, z, [[.55, DIG + .8], [.55, DIG + .92], [.42, DIG + 1], [.5, DIG + 1.1], [.36, DIG + 1.22], [.33, DIG + 1.4], [0, DIG + 1.4]], 18, { col: '#f2ecda' }); }
  // walkways of steel grating with their railings
  const onWalk = (x, z) => WALKS.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) || (x > X0 && x < -10.9 && z > 3.3 && z < 4);
  for (const [a, b, c, d] of WALKS) {
    B.floor('grate', a, b, c, d, WALK, { su: .5 }); surface(a, b, c, d, WALK);
    for (const [x0, z0, x1, z1, ox, oz] of [[a, c, b, c, 0, -1], [b, c, b, d, 1, 0], [b, d, a, d, 0, 1], [a, d, a, c, -1, 0]]) {
      const l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / .35);
      for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n, m = (p + q) / 2, mx = x0 + (x1 - x0) * m, mz = z0 + (z1 - z0) * m; if (onWalk(mx + ox * .12, mz + oz * .12) || mx < X0 + .2) continue;
        const A = [x0 + (x1 - x0) * p, z0 + (z1 - z0) * p], C = [x0 + (x1 - x0) * q, z0 + (z1 - z0) * q];
        for (const [h, rr] of [[1, .03], [.66, .012], [.36, .012]]) B.rod('plain', [A[0], WALK + h, A[1]], [C[0], WALK + h, C[1]], rr, { col: '#c4c6c4', n: 3 });
        if (i % 4 === 0) B.rod('plain', [A[0], WALK - .2, A[1]], [A[0], WALK + 1, A[1]], .025, { col: '#c4c6c4' }); }
    }
  }
  // explaining panels
  [[-12.9, -8, 0], [-12.9, -1, 1]].forEach(([x, z, i]) => B.quad('dig-panels', [x - .2, WALK + .8, z + .7], [x - .2, WALK + .8, z - .7], [x - .2, WALK + 2.1, z - .7], [x - .2, WALK + 2.1, z + .7], { uv: [i / 3, 0, (i + 1) / 3, 1], step: 4 }));
  B.quad('dig-panels', [-1, WALK + .9, -14.9], [1.2, WALK + .9, -14.9], [1.2, WALK + 2.4, -14.9], [-1, WALK + 2.4, -14.9], { uv: [2 / 3, 0, 1, 1], step: 4 });
  for (const x of [-9, -4.5, 0, 4.5, 8.6]) for (const z of [-9, -3, 3, 9]) B.lathe('glow', x, z, [[0, -.56], [.12, -.52], [.16, -.4]], 8, { col: '#fff0cc', glow: [1.2, 1.4] });
}
