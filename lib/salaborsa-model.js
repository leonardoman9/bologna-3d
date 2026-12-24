// The inside of Biblioteca Salaborsa, after photographs of the Piazza Coperta and the plan of the excavation in the
// library's leaflet "Gli scavi di Salaborsa": three tiers of arches round the covered square, the coffered iron roof with its
// skylight, the glass floor, the galleries with their shelves and desks, and under it all the remains of Roman Bononia.
// Besides geometry it returns where one can stand (surfaces), what stops (blockers, posts) and where people sit.
import { HX, HZ, GX, GZ, Y1, Y2, EAVE, TOP, DIG, WALK, COLS, ROWS, GLASS, GLASS_Z, DEPTH, ROOMS, BAYS, EXIT_X, EXIT_Z } from './salaborsa-plan.js';

export const STAIRS = {                                  // x0, x1, z at the foot, z at the head, foot and head heights
  A: { x0: 10.9, x1: 13.15, za: 4, zb: -6, ya: 0, yb: Y1 },
  B: { x0: -13.15, x1: -10.9, za: 4, zb: -6, ya: Y1, yb: Y2 },
  dig: { x0: -13.15, x1: -10.9, za: 3.4, zb: 12, ya: WALK, yb: 0 },
};
export const WALKS = [[-13.1, -10.5, -14, 3.4], [-10.5, 10.4, -1.4, 0], [-.7, .7, -13.5, 12.2], [.7, 10.4, 10.8, 12.2], [9, 10.4, -14, 10.8], [-10.5, 9, -14, -12.8], [10.4, 11, -5.6, -3.2]];

// rooms under the square, beside the excavation: music (basement, as in the library's leaflet) and the Enzo Biagi auditorium
export const BASEMENT = [
  { name: 'Musica\ncd e audiolibri', kind: 'music', x0: -20.8, x1: -13.15, z0: -12, z1: 3.4, door: { x: -13.15, z: -7 } },
  { name: 'Auditorium\nEnzo Biagi', kind: 'auditorium', x0: 11, x1: 21, z0: -12, z1: 4, door: { x: 11, z: -4.4 } },
];
// inside the passage to Via Ugo Bassi (hall coordinates): three stretches, and the bar beside them
export const UB = { a: [GX, 19, -19.3, -16.7], b: [19, 22, -31, -16.7], c: [22, EXIT_X + 1.3, EXIT_Z - 1.3, EXIT_Z + 1.3], bar: [22, 29.8, -27.6, -17.6] };

// ---- light
const lamps = [[0, 12.6, -7, 9, .85], [0, 12.6, 7, 9, .85], [0, 4.2, -18.6, 5, .5], [0, 4.2, 18.6, 5, .4], [11.4, 3.6, 11, 4, .5], [0, 3.2, 23, 3, .5]];
for (const y of [Y1 - 1, Y2 - 1, EAVE - 1]) { for (let z = -13; z <= 13; z += 5.2) for (const x of [-10.8, 10.8]) lamps.push([x, y, z, 3, .55]); for (let x = -8; x <= 8; x += 5.3) for (const z of [-18.2, 18.2]) lamps.push([x, y, z, 3, .5]); }
const spots = []; for (let z = -12; z <= 12; z += 6) for (const x of [-11.5, -5.5, 0, 5.4, 9.6]) spots.push([x, -1.4, z, 3.2, .75]);
// a row of ceiling lamps for every room
export const ROOM_LAMPS = [];
const lampsIn = (x0, x1, z0, z1, y, list, power) => { const nx = Math.max(1, Math.round((x1 - x0) / 5)), nz = Math.max(1, Math.round((z1 - z0) / 5)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const l = [x0 + (x1 - x0) * (i + .5) / nx, y, z0 + (z1 - z0) * (j + .5) / nz, 3.4, power]; list.push(l); ROOM_LAMPS.push(l); } };
for (const r of ROOMS) lampsIn(r.x0, r.x1, r.z0, r.z1, r.y + r.h - .5, lamps, .5);
for (const [x0, x1, z0, z1] of [UB.a, UB.b, UB.c, UB.bar]) lampsIn(x0, x1, z0, z1, 3.2, lamps, .7);
for (const r of BASEMENT) lampsIn(r.x0, r.x1, r.z0, r.z1, -.8, spots, .6);
// the way in from the square is lit as bright as day, so that it glows from outside
const PASSAGE = [-1.9, 1.9, GZ - .05, DEPTH + 1.3];
export function light(x, y, z, nx, ny, nz, L) {
  let day, night; const pool = list => { let s = 0; for (const l of list) { const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz, r2 = l[3] * l[3]; if (d2 > r2 * 6) continue; const d = Math.sqrt(d2) || 1; s += l[4] / (1 + 2 * d2 / r2) * (.6 + .4 * Math.abs((dx * nx + dy * ny + dz * nz) / d)); } return s; };
  if (x >= PASSAGE[0] && x <= PASSAGE[1] && z >= PASSAGE[2] && z <= PASSAGE[3] && y < 4) { day = .98 + .12 * Math.max(0, ny); night = day - .08; }
  else if (y < -.36) { const s = pool(spots); day = .26 + s * .62; night = .2 + s * .62; }
  else {
    const under = (Math.abs(x) > HX + .5 || Math.abs(z) > HZ + .5) && y < EAVE - .3, h = Math.min(1, Math.max(0, (y + 2) / 20));
    // daylight falls from the glass roof: bright in the square, dim under the galleries, walls darker at their feet
    day = under ? .34 + .12 * Math.max(0, ny) + .08 * Math.abs(nz) + pool(lamps) * .7
      : .48 + .44 * h + .26 * Math.max(0, ny) - (ny < -.5 ? .24 : 0) + .24 * nx + .08 * Math.abs(nz);
    if (Math.abs(ny) < .5 && y < 1.2) day *= .72 + .23 * Math.max(0, y);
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

// drop: the pavement of Via Ugo Bassi below (or above) the floor of the hall
export function* build(B, drop = 0) {
  const ramp = x => drop * Math.max(0, Math.min(1, (x - 24) / (EXIT_X - 1 - 24)));
  const surfaces = [], blockers = [], posts = [], seats = [], items = [], windows = [];
  // a loose piece of furniture: drawn and moved by itself (lib/salaborsa-furniture.js)
  const put = (kind, x, y, z, yaw = 0, variant) => { const it = { kind, x, y, z, yaw, variant }; items.push(it); return it; };
  // a chair somebody can sit on: sitter yaw as for people (0 looks towards -z)
  const sit = (x, z, y, yaw, kind, shell, piece = 'chair') => { const item = put(piece, x, y, z, yaw, shell); seats.push({ x, z, y, yaw, kind, item }); return item; };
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
    yield;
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

  // ================================================================ walls with real doorways
  // A straight wall along x or z from a to b, y0..y1, drawn once (seen from both sides). holes: [{ s (metres from a), w, h
  // (height of the door above floor), floor, square }]. What is left of it stops walkers and loose things.
  function wall(a, b, y0, y1, holes = [], key = 'stucco', col = CREAM, floor = y0) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, at = (s, y, w = 0) => [a[0] + dx * s - dz * w, y, a[1] + dz * s + dx * w];
    const q = (k, s0, s1, v0, v1, w, o) => { if (s1 - s0 > .005 && v1 - v0 > .005) B.quad(k, at(s0, v0, w), at(s1, v0, w), at(s1, v1, w), at(s0, v1, w), o); };
    const stop = (s0, s1, v0, v1) => { if (s1 - s0 < .01) return; const [x0, , z0] = at(s0, 0), [x1, , z1] = at(s1, 0); block(Math.min(x0, x1) - .07, Math.max(x0, x1) + .07, Math.min(z0, z1) - .07, Math.max(z0, z1) + .07, v0, v1); };
    let s = 0;
    for (const h of [...holes].sort((m, n) => m.s - n.s)) {
      const r = h.w / 2, base = h.floor ?? floor, top = base + h.h, spring = h.square ? top : top - r, s0 = h.s - r, s1 = h.s + r;
      q(key, s, s0, y0, y1, 0, { su: 3, col }); stop(s, s0, y0, y1);
      q(key, s0, s1, y0, base, 0, { su: 3, col }); q(key, s0, s1, top, y1, 0, { su: 3, col }); stop(s0, s1, top, y1); if (h.window) stop(s0, s1, y0, base);
      if (!h.square) for (let k = 0; k < 10; k++) { const t = k / 10 * Math.PI, u = (k + 1) / 10 * Math.PI, p = (ang, rr) => [h.s - Math.cos(ang) * rr, spring + Math.sin(ang) * rr];
        const [pa, va] = p(t, r), [pb, vb] = p(u, r); B.quad(key, at(pa, va), at(pb, vb), at(pb, top), at(pa, top), { col, su: 3 });
        for (const w of [.09, -.09]) { const [pc, vc] = p(t, r + .2), [pd, vd] = p(u, r + .2); B.quad('stucco', at(pa, va, w), at(pb, vb, w), at(pd, vd, w), at(pc, vc, w), { col: '#f3dca4' }); }
        B.quad('stucco', at(pa, va, -.09), at(pb, vb, -.09), at(pb, vb, .09), at(pa, va, .09), { col: '#e9cf94' }); }
      for (const [e, side] of [[s0, -1], [s1, 1]]) { for (const w of [.09, -.09]) q('stucco', side < 0 ? e - .2 : e, side < 0 ? e : e + .2, base, spring, w, { col: '#f3dca4' }); B.quad('stucco', at(e, base, -.09), at(e, base, .09), at(e, spring, .09), at(e, spring, -.09), { col: '#e9cf94' }); }
      if (h.square) B.quad('stucco', at(s0, top, -.09), at(s1, top, -.09), at(s1, top, .09), at(s0, top, .09), { col: '#e9cf94' });
      s = s1;
    }
    q(key, s, l, y0, y1, 0, { su: 3, col }); stop(s, l, y0, y1);
  }
  // a flat label on a wall: centre, the way it faces (nx, nz), width, height
  const label = (key, x, y, z, nx, nz, w, h) => { const rx = nz * w / 2, rz = -nx * w / 2; B.quad(key, [x - rx, y, z - rz], [x + rx, y, z + rz], [x + rx, y + h, z + rz], [x - rx, y + h, z - rz], { uv: [0, 0, 1, 1], step: 4 }); };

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
    yield;
  }
  for (const [a, b, c, d] of ringRects([])) B.ceil('panels', a, b, c, d, EAVE - .15, { su: 4.6, sv: 5.2 });
  // ceiling of the first ring of arches is the underside of the first floor; its beams
  for (let z = -HZ; z <= HZ + .1; z += 5.2) for (const sx of [-1, 1]) if (!(sx > 0 && z > STAIRS.A.zb - .2 && z < STAIRS.A.za + .2)) box('stucco', sx < 0 ? -GX : HX + .2, sx < 0 ? -HX - .2 : GX, Y1 - .5, Y1 - .27, z - .12, z + .12, '#e3c88e', { skip: 't' });

  // outer walls: every bay with a room behind it is a doorway into that room
  const LINES = [[[-GX, -GZ], [GX, -GZ]], [[GX, -GZ], [GX, GZ]], [[GX, GZ], [-GX, GZ]], [[-GX, GZ], [-GX, -GZ]]];
  const FLOORS = [[0, Y1, 3.9], [Y1, Y2, 3.7], [Y2, EAVE, 3]];
  for (let side = 0; side < 4; side++) {
    const [a, b] = LINES[side], along = side % 2, dir = Math.sign(along ? b[1] - a[1] : b[0] - a[0]), start = along ? a[1] : a[0];
    for (const [y, top, h] of FLOORS) {
      const holes = [];
      for (const c of BAYS(side)) {
        const room = ROOMS.find(r => r.side === side && r.y === y && c > (along ? r.z0 : r.x0) + 1.1 && c < (along ? r.z1 : r.x1) - 1.1);
        if (room) { const s = (c - start) * dir; holes.push({ s, w: 2.1, h }); (room.bays ||= new Set()).add(c); }
      }
      if (side === 2 && y === 0) holes.push({ s: GX, w: 3.6, h: 3.9, square: true });
      if (side === 1 && y === 0) holes.push({ s: (UB.a[2] + UB.a[3]) / 2 - start, w: 2.2, h: 3.4 });
      wall(a, b, y, top, holes);
    }
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, at = (s, y, w) => [a[0] + dx * s - dz * w, y, a[1] + dz * s + dx * w];
    for (const y of [Y1 - .75, Y2 - .75, EAVE - .7]) for (const [key, v0, v1, w, col] of [['plain', y, y + .1, .03, GOLD], ['stucco', y + .1, y + .3, .06, '#fff8e6']]) B.quad(key, at(0, v0, w), at(l, v0, w), at(l, v1, w), at(0, v1, w), { col });
    yield;
  }

  // ================================================================ the rooms
  for (const r of ROOMS) {
    const { x0, x1, z0, z1, y, h, side } = r, top = y + h;
    B.floor(r.kind === 'study' || r.kind === 'vinyl' || r.kind === 'video' ? 'wood' : r.kind === 'kids' ? 'plain' : 'marblewarm', x0, x1, z0, z1, y + .003, { su: 2.4, col: r.kind === 'kids' ? '#d98f4a' : '#ffffff' });
    B.ceil('panels', x0, x1, z0, z1, top, { su: 3.6 });
    surface(x0, x1, z0, z1, y);
    // the three walls away from the square (the fourth is the wall of the hall)
    const tint = { kids: '#f6d9a0', video: '#c8d2d8', study: '#efe3c4', comics: '#f1e2b0', vinyl: '#d9c7d6', talks: '#d8cbb8', lounge: '#dfe4d2' }[r.kind] || CREAM;
    if (side !== 2) wall([x0, z0], [x1, z0], y, top, [], 'stucco', tint);
    // the rooms along the front look out on Piazza del Nettuno through real windows
    const wins = [];
    if (side === 2) for (const xc of [-10.6, -6.6, -3.6, 3.6, 6.6, 10.6]) if (xc > x0 + 1 && xc < x1 - 1) { wins.push({ s: x1 - xc, w: 1.3, h: 2, floor: y + .95, square: true, window: true }); windows.push({ x: xc, y: y + 1.95, z: z1, w: 1.3, h: 2 });
      for (const [a, b, c, d] of [[-.68, -.6, .9, 3], [.6, .68, .9, 3], [-.025, .025, .9, 3], [-.68, .68, .86, .95], [-.68, .68, 2.95, 3.04], [-.68, .68, 2.28, 2.33]]) box('wood', xc + a, xc + b, y + c, y + d, z1 - .1, z1 - .02, '#6a4a32'); }
    if (side !== 0) wall([x1, z1], [x0, z1], y, top, wins, 'stucco', tint);
    if (side !== 1) wall([x0, z1], [x0, z0], y, top, [], 'stucco', tint);
    if (side !== 3) wall([x1, z0], [x1, z1], y, top, [], 'stucco', tint);
    for (const l of ROOM_LAMPS) if (l[0] > x0 && l[0] < x1 && l[2] > z0 && l[2] < z1 && Math.abs(l[1] - (top - .5)) < .1) B.lathe('glow', l[0], l[2], [[0, top - .12], [.3, top - .09], [.34, top - .01]], 10, { col: '#fff3d6', glow: [1.25, 1.6] });
    // the name of the room over its middle doorway, seen from the gallery
    const bays = [...(r.bays || [])].sort((p, q) => p - q), mid = bays[Math.floor(bays.length / 2)];
    if (mid !== undefined) { const nx = [0, -1, 0, 1][side], nz = [1, 0, -1, 0][side], along = side % 2, edge = [-GZ, GX, GZ, -GX][side], x = along ? edge + nx * .12 : mid, z = along ? mid : edge + nz * .12;
      label('room:' + r.name, x, y + Math.min(h - .55, side === 2 || y === Y2 ? 3.02 : 3.95), z, nx, nz, 1.9, .5); }
    yield;
  }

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
  // the passage from the door on Piazza del Nettuno: open at the far end, the glass leaves are the ones outside
  { const z0 = GZ, z1 = DEPTH - .35; B.floor('marbledark', -1.8, 1.8, z0, z1, 0, { su: 2 }); B.floor('marbledark', -1, 1, z1, DEPTH - .02, 0, { su: 2 }); B.ceil('panels', -1.8, 1.8, z0, z1, 3.9, { su: 3.6 });
    wall([-1.8, z1], [-1.8, z0], 0, 3.9); wall([1.8, z0], [1.8, z1], 0, 3.9); wall([1.8, z1], [-1.8, z1], 0, 3.9, [{ s: 1.8, w: 1.96, h: 3.45 }]);
    block(-1.5, -.99, z1, DEPTH + .2, -.2, 3.9); block(.99, 1.5, z1, DEPTH + .2, -.2, 3.9);
    surface(-1.8, 1.8, z0 - .2, z1, 0); surface(-.98, .98, z1 - .2, DEPTH + 1.3, 0);
    for (const z of [21.6, 23.2]) B.lathe('glow', 0, z, [[0, 3.74], [.34, 3.78], [.38, 3.89]], 12, { col: '#fff1cf', glow: [1.35, 1.7] });
    label('sign-eco', -1.77, 1.5, 22.3, 1, 0, 1.2, .8);
    for (const x of [-1.45, 1.45]) { box('plain', x - .05, x + .05, 0, 1.45, 20.9, 21.5, '#8d9093'); } }                        // anti-theft gates
  yield;

  // ================================================================ the way out on Via Ugo Bassi, and the bar beside it
  { const [ax0, ax1, az0, az1] = UB.a, [bx0, bx1, bz0, bz1] = UB.b, [, cx1, cz0, cz1] = UB.c, [rx0, rx1, rz0, rz1] = UB.bar;
    const flat = (x0, x1, z0, z1, h = 3.6, key = 'marbledark') => { B.floor(key, x0, x1, z0, z1, .002, { su: 2 }); B.ceil('panels', x0, x1, z0, z1, h, { su: 3.6 }); surface(x0 - .2, x1 + .2, z0, z1, 0); };
    flat(ax0, ax1, az0, az1, 3.4); wall([ax0, az0], [ax1, az0], 0, 3.6); wall([ax1, az1], [ax0, az1], 0, 3.6);
    flat(bx0, bx1, bz0, bz1); wall([bx0, bz0], [bx1, bz0], 0, 3.6); wall([bx1, bz1], [bx0, bz1], 0, 3.6); wall([bx0, az0], [bx0, bz0], 0, 3.6); wall([bx0, bz1], [bx0, az1], 0, 3.6);
    wall([bx1, bz0], [bx1, rz1], 0, 3.6, [{ s: cz0 + (cz1 - cz0) / 2 - bz0, w: cz1 - cz0 - .14, h: 3.4, square: true }, { s: -22.5 - bz0, w: 3.6, h: 3.4 }]); wall([bx1, rz1], [bx1, bz1], 0, 3.6);
    // the arch between the way out and the bar goes through two walls: floor, sides and top of the gap between them
    { const x0 = 24.5, x1 = 26.5, z0 = cz1, z1 = rz0, h = (x, z) => ramp(x) * Math.max(0, Math.min(1, (z1 - z) / (z1 - z0))), side = { col: '#e9cf94', su: 3 };
      B.quad('marbledark', [x0, .002, z1], [x1, .002, z1], [x1, ramp(x1) + .002, z0], [x0, ramp(x0) + .002, z0], { uv: [x0 / 2, 0, x1 / 2, .4] });
      const a = z0 + .09, c = z1 - .09;      // (between the jambs of the two walls, never on top of them)
      B.quad('stucco', [x0, ramp(x0), a], [x0, 0, c], [x0, 3, c], [x0, 3, a], side); B.quad('stucco', [x1, 0, c], [x1, ramp(x1), a], [x1, 3, a], [x1, 3, c], side);
      B.quad('stucco', [x0, 3, a], [x1, 3, a], [x1, 3, c], [x0, 3, c], side);
      surface(x0, x1, z0 - .2, z1 + .1, h); }
    // the last stretch drops gently to the level of the pavement outside (the layer says how much)
    { const x0 = 22, x1 = EXIT_X + 1.3, n = 8, ex = EXIT_X - .05; for (let i = 0; i < n; i++) { const p = x0 + (ex - x0) * i / n, q = x0 + (ex - x0) * (i + 1) / n;
        B.quad('marbledark', [p, ramp(p) + .002, cz1], [q, ramp(q) + .002, cz1], [q, ramp(q) + .002, cz0], [p, ramp(p) + .002, cz0], { uv: [p / 2, 0, q / 2, 1.3] }); }
      B.ceil('panels', x0, ex, cz0, cz1, 3.6, { su: 3.6 });
      surfaces.push({ x0: x0 - .2, x1, z0: cz0, z1: cz1, h: x => ramp(x) });
      wall([x0, cz0], [ex, cz0], -.9, 3.6, [], 'stucco', CREAM); wall([ex, cz1], [x0, cz1], -.9, 3.6, [{ s: ex - 25.5, w: 2, h: 3.9 }]);
      block(ex - .15, ex + .3, cz0 - .1, EXIT_Z - .99, -1, 3.6); block(ex - .15, ex + .3, EXIT_Z + .99, cz1 + .1, -1, 3.6);
      for (const [zz, d] of [[EXIT_Z - 1.15, .16], [EXIT_Z + 1.15, .16]]) box('stucco', ex - .12, ex, -.6, 3.4, zz - d, zz + d, '#c4785a');
      for (const x of [23.5, 27.5]) B.lathe('glow', x, EXIT_Z, [[0, 3.44], [.3, 3.48], [.34, 3.59]], 12, { col: '#fff1cf', glow: [1.35, 1.7] });
      label('sign-ugo', ex - .14, 2.9, EXIT_Z, -1, 0, 1.7, .42);
    }
    label('sign-ugo', GX - .12, 3.55, (az0 + az1) / 2, -1, 0, 1.9, .47);
    // ---------------- the bar: a counter with room to work behind it, the coffee machine, cakes, bottles, small tables
    B.floor('wood', rx0, rx1, rz0, rz1, .004, { su: 2.4 }); B.ceil('panels', rx0, rx1, rz0, rz1, 3.5, { su: 3.6 }); surface(rx0 - .2, rx1, rz0, rz1, 0);
    wall([rx0, rz0], [rx1, rz0], 0, 3.6, [{ s: 25.5 - rx0, w: 2, h: 3 }], 'stucco', '#e8c9a0'); wall([rx1, rz0], [rx1, rz1], 0, 3.6, [], 'stucco', '#7a3a2c'); wall([rx1, rz1], [rx0, rz1], 0, 3.6, [], 'stucco', '#e8c9a0');
    const CX0 = 26.9, CX1 = 27.55;                       // the counter; the barista stands behind it, between CX1 and the shelves
    solid('wood', CX0, CX1, 0, 1.02, -25.6, -19.4, '#6d3f28'); box('marblecream', CX0 - .14, CX1 + .05, 1.02, 1.08, -25.7, -19.3, '#ffffff');
    for (let z = -25.3; z < -19.5; z += .5) box('plain', CX0 - .02, CX0, .12, .92, z, z + .3, '#8a5334');
    B.rod('plain', [CX0 - .14, .18, -25.6], [CX0 - .14, .18, -19.4], .025, { col: '#c9a14a' });
    block(CX0, rx1, -25.8, -25.6, 0, 1.3); block(CX0, rx1, -19.4, -19.2, 0, 1.3);      // only staff go behind
    // back shelves with bottles, the espresso machine, the cup warmer
    solid('wood', rx1 - .55, rx1 - .05, 0, .95, -25.6, -19.4, '#5a3522'); box('marblecream', rx1 - .6, rx1 - .05, .95, 1, -25.6, -19.4, '#d8d0c0');
    for (const y of [1.55, 2.05, 2.55]) { box('wood', rx1 - .3, rx1 - .04, y, y + .035, -25.4, -20.2, '#8a5a38'); for (let z = -25.2; z < -20.4; z += .2) { const c = ['#2e6b3a', '#7a1f24', '#c99a2e', '#d8d6c8', '#2a4a7a', '#8a4a1e'][Math.round(Math.abs(z * 17 + y * 7)) % 6]; B.lathe('plain', rx1 - .17, z, [[.052, y + .035], [.052, y + .24], [.018, y + .3], [.016, y + .38], [0, y + .39]], 7, { col: c }); } }
    box('plain', 28.75, 29.35, 1, 1.5, -22.4, -21.2, '#c4c8ca'); box('plain', 28.7, 28.75, 1.28, 1.34, -22.3, -21.3, '#2b2b2e');
    for (const z of [-22.1, -21.5]) { B.lathe('plain', 28.66, z, [[.03, 1.16], [.045, 1.2], [.02, 1.28]], 8, { col: '#6e757a' }); B.lathe('plain', 28.66, z, [[.035, 1.02], [.045, 1.09], [0, 1.085]], 8, { col: '#f4f1e8' }); }
    for (let i = 0; i < 4; i++) B.lathe('plain', 29.05, -22.25 + i * .28, [[.035, 1.5], [.045, 1.57], [0, 1.565]], 8, { col: '#f4f1e8' });
    // the glass case of pastries, the till and the cups on the counter
    box('plain', CX0 + .02, CX1 - .05, 1.08, 1.11, -24.8, -23.2, '#3b332c'); for (let i = 0; i < 14; i++) { const x = CX0 + .18 + (i % 2) * .25, z = -24.65 + (i >> 1) * .22; B.lathe('plain', x, z, [[.085, 1.11], [.07, 1.16], [0, 1.18]], 8, { col: ['#c98a3c', '#b8742e', '#e2b35c', '#8a4a22'][i % 4] }); }
    B.quad('glassfloor', [CX0, 1.08, -23.15], [CX0, 1.08, -24.85], [CX0 + .12, 1.4, -24.85], [CX0 + .12, 1.4, -23.15], { su: 1.6 }); B.quad('glassfloor', [CX0 + .12, 1.4, -23.15], [CX0 + .12, 1.4, -24.85], [CX1 - .1, 1.4, -24.85], [CX1 - .1, 1.4, -23.15], { su: 1.6 });
    box('plain', CX0 + .15, CX1 - .1, 1.08, 1.36, -20.4, -19.9, '#26282c'); label('screen', CX1 - .08, 1.14, -20.15, 1, 0, .4, .2);
    for (const z of [-21.4, -21.1]) B.lathe('plain', CX0 + .1, z, [[.03, 1.08], [.045, 1.155], [0, 1.15]], 8, { col: '#f4f1e8' });
    label('sign-bar', rx1 - .07, 2.95, -22.5, -1, 0, 1.4, .5); label('sign-menu', rx0 + 4.6, 1.55, rz1 - .1, 0, -1, 1.5, 1.1);
    label('sign-bar', bx1 - .14, 3.0, -24.9, -1, 0, 1.1, .42);
    for (const z of [-24.6, -22.5, -20.4]) { B.rod('plain', [27.2, 3.5, z], [27.2, 2.65, z], .008, { col: '#222' }); B.lathe('glow', 27.2, z, [[.18, 2.45], [.14, 2.58], [.04, 2.66]], 10, { col: '#ffd58a', glow: [1.1, 1.8] }); }
    for (const z of [-24.4, -22.6, -20.8]) put('stool', CX0 - .55, 0, z, 0, '#b83a30');
    for (const [x, z] of [[23.6, -19.4], [23.6, -25.6], [25.3, -18.9]]) { put('table', x, 0, z, 0, '#46342a'); sit(x - .68, z, 0, -Math.PI / 2, 'cafe', '#b83a30'); sit(x + .68, z, 0, Math.PI / 2, 'cafe', '#b83a30'); }
    put('plant', 22.5, 0, -18.1); put('plant', 29.3, 0, -26.9);
    put('bin', 19.6, 0, -30.4); put('plant', 21.4, 0, -30.4); put('bench', 19.45, 0, -24.5, Math.PI / 2, '#2f6b5a'); put('totem', 19.5, 0, -20.6, Math.PI / 2);
    box('plain', 19.02, 19.08, 1, 2.3, -28.4, -26.4, '#5a4a3a'); label('posters', 19.1, 1.05, -27.4, 1, 0, 1.9, 1.2);
  }
  yield;

  // ================================================================ rooms under the square
  for (const r of BASEMENT) { const y = WALK, { x0, x1, z0, z1 } = r, near = r.door.x, far = near === x0 ? x1 : x0;
    B.floor('wood', x0, x1, z0, z1, y, { su: 2.4 }); B.ceil('panels', x0, x1, z0, z1, -.37, { su: 3.6 }); surface(x0 - .25, x1 + .25, z0, z1, y);
    const tint = r.kind === 'music' ? '#cdd3e0' : '#c9857a';
    wall([x0, z0], [x1, z0], y, -.36, [], 'stucco', tint); wall([x1, z1], [x0, z1], y, -.36, [], 'stucco', tint); wall([far, z0], [far, z1], y, -.36, [], 'stucco', tint);
    for (const l of ROOM_LAMPS) if (l[0] > x0 && l[0] < x1 && l[2] > z0 && l[2] < z1 && l[1] < 0) B.lathe('glow', l[0], l[2], [[0, -.5], [.3, -.47], [.34, -.38]], 10, { col: '#fff3d6', glow: [1.25, 1.6] });
    const inward = near === x0 ? 1 : -1;
    label('room:' + r.name, near + inward * .14, y + 2.9, r.door.z + 2.6 > z1 ? r.door.z - 2.2 : r.door.z + 2.2, inward, 0, 1.9, .5);
    label('room:' + r.name, near - inward * .14, y + 2.6, r.door.z + 2.2, -inward, 0, 1.7, .45);
  }
  yield;

  // ================================================================ stairs, with a handrail on both sides of every flight
  const BRASS = '#d2ab55', POSTS = '#5d5a55';
  function handrail(x, za, zb, ya, yb, side) {                 // side: which way the flight lies from x
    const n = Math.max(2, Math.round(Math.abs(zb - za) / .95)), d = Math.sign(zb - za), at = (k, h) => [x + side * .1, ya + (yb - ya) * k + h, za + (zb - za) * k];
    B.rod('plain', at(0, .98), at(1, .98), .05, { n: 8, col: BRASS }); B.rod('plain', at(0, .55), at(1, .55), .02, { n: 5, col: POSTS });
    for (let i = 0; i <= n; i++) { const k = i / n; B.rod('plain', at(k, -.02), at(k, .96), .026, { n: 5, col: POSTS }); }
    // the ends run level for a step past the first and last riser
    for (const [k, dir] of [[0, -d], [1, d]]) { const a = at(k, .98); B.rod('plain', a, [a[0], a[1], a[2] + dir * .34], .05, { n: 8, col: BRASS }); B.rod('plain', [a[0], a[1], a[2] + dir * .34], [a[0], a[1] - .2, a[2] + dir * .34], .05, { n: 8, col: BRASS }); }
  }
  function stair(st, key = 'marblecream') {
    const { x0, x1, za, zb, ya, yb } = st, n = Math.round((yb - ya) / .19), dz = (zb - za) / n, dy = (yb - ya) / n;
    for (let i = 0; i < n; i++) { const z = za + dz * i, y = ya + dy * (i + 1); B.floor(key, x0, x1, Math.min(z, z + dz), Math.max(z, z + dz), y, { su: 2 }); B.quad(key, dz < 0 ? [x0, y - dy, z] : [x1, y - dy, z], dz < 0 ? [x1, y - dy, z] : [x0, y - dy, z], dz < 0 ? [x1, y, z] : [x0, y, z], dz < 0 ? [x0, y, z] : [x1, y, z], { col: '#c9c0ac', su: 2 });
      B.floor('plain', x0, x1, Math.min(z, z + dz * .2), Math.max(z, z + dz * .2), y + .004, { col: '#6a625a' }); }      // the dark nosing that shows each step
    B.quad('stucco', [x0, ya - .3, za], [x1, ya - .3, za], [x1, yb - .3, zb], [x0, yb - .3, zb], { col: '#d8c497', su: 2 });
    const lo = Math.min(za, zb), hi = Math.max(za, zb), h = z => ya + (yb - ya) * Math.max(0, Math.min(1, (z - za) / (zb - za)));
    for (const [x, side] of [[x0, 1], [x1, -1]]) { B.quad('stucco', [x, ya - .3, za], [x, yb - .3, zb], [x, yb + .02, zb], [x, ya + .02, za], { col: '#ecd8a4', su: 2 }); if (x > -GX + .2 && x < GX - .2) B.quad('rail', [x, ya, za], [x, yb, zb], [x, yb + .95, zb], [x, ya + .95, za], { uv: [0, 0, 4, 1] }); handrail(x, za, zb, ya, yb, side); }
    surfaces.push({ x0, x1, z0: lo - .3, z1: hi + .3, h: (x, z) => h(z) });
  }
  stair(STAIRS.A); stair(STAIRS.B); stair(STAIRS.dig, 'concrete');
  // a guard with its own handrail round the openings
  const guard = (ax, az, bx, bz, y) => { B.quad('rail', [ax, y, az], [bx, y, bz], [bx, y + 1.02, bz], [ax, y + 1.02, az], { uv: [0, 0, Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.4)), 1] }); B.rod('plain', [ax, y + 1.05, az], [bx, y + 1.05, bz], .05, { n: 8, col: BRASS }); for (const [x, z] of [[ax, az], [bx, bz]]) B.rod('plain', [x, y, z], [x, y + 1.05, z], .03, { col: POSTS }); };
  { const a = STAIRS.A; block(a.x0 - .06, a.x0 + .06, a.zb, a.za, -.2, Y1 + 1.1); block(a.x0, a.x1, a.zb - .06, a.zb + .06, -.2, 3); block(a.x0, a.x1, a.za - .06, a.za + .06, Y1 - .1, Y1 + 1.1); guard(a.x0, a.za, a.x1, a.za, Y1); guard(a.x0, a.za, a.x0, a.zb, Y1); }
  { const b = STAIRS.B; block(b.x1 - .06, b.x1 + .06, b.zb, b.za, Y1 - .1, Y2 + 1.1); block(b.x0, b.x1, b.zb - .06, b.zb + .06, Y1 - .1, Y1 + 3); block(b.x0, b.x1, b.za - .06, b.za + .06, Y2 - .1, Y2 + 1.1); guard(b.x0, b.za, b.x1, b.za, Y2); guard(b.x1, b.za, b.x1, b.zb, Y2); }
  { const d = STAIRS.dig; block(d.x1 - .06, d.x1 + .06, d.za, d.zb, -3.4, 1.1); block(d.x0, d.x1, d.za - .06, d.za + .06, -.15, 1.1); guard(d.x0, d.za, d.x1, d.za, 0); guard(d.x1, d.za, d.x1, d.zb, 0);
    B.quad('sign-dig', [d.x1 + .08, 1.15, d.zb - .1], [d.x1 + .08, 1.15, d.zb - 2.1], [d.x1 + .08, 1.6, d.zb - 2.1], [d.x1 + .08, 1.6, d.zb - .1], { uv: [0, 0, 1, 1], step: 4 }); }
  yield;

  furnish({ B, box, solid, block, post, seats, put, sit, label });
  yield;
  for (const r of ROOMS) { furnishRoom(r, { B, box, solid, put, sit, label, seats }); yield; }
  for (const r of BASEMENT) { furnishRoom({ ...r, y: WALK, h: 3, side: r.door.x === r.x0 ? 1 : 3 }, { B, box, solid, put, sit, label, seats }); yield; }
  yield* dig({ B, box, solid, block, post, surface, wall });
  return { surfaces, blockers, posts, seats, items, windows };
}

// ==================================================================== furniture of the square and its galleries
function furnish({ B, box, solid, seats, put, sit }) {
  const DARK = '#3b332c', STEEL = '#b9bcbc';
  // blocks of chairs on the glass, facing the little stage
  for (const [cx, n] of [[-5, 4], [0, 5], [5, 4]]) for (let r = 0; r < 16; r++) { const z = -8.4 + r * 1.02 + (r > 7 ? 1.4 : 0); if (z > 10) continue;
    for (let k = 0; k < n; k++) sit(cx + (k - (n - 1) / 2) * .56, z, 0, 0, 'hall', '#e2bd86'); }
  // the stage with its red round armchairs, posts and blue tape
  solid('plain', -3.2, 3.2, 0, .24, -12.6, -10.2, '#4c433c');
  for (const x of [-2, -.7, .7, 2]) put('armchair', x, .24, -11.6, Math.PI, '#d23237');
  for (const [x, z] of [[-3.5, -10], [-1.2, -10], [1.2, -10], [3.5, -10], [-3.5, -12.8], [3.5, -12.8]]) put('stanchion', x, 0, z);
  // reception desks at the far end, their screens and the band of colours over them
  for (const [a, b] of [[-7.4, -1.6], [1.6, 7.4]]) { solid('wood', a, b, 0, 1.02, -18.4, -17.6, '#6a5648'); box('plain', a - .05, b + .05, 1.02, 1.07, -18.5, -17.5, DARK); for (let x = a + .9; x < b - .4; x += 1.7) { box('plain', x - .3, x + .3, 1.2, 1.62, -18.2, -18.16, '#15161a'); B.quad('screen', [x - .27, 1.23, -18.15], [x + .27, 1.23, -18.15], [x + .27, 1.59, -18.15], [x - .27, 1.59, -18.15], { uv: [0, 0, 1, 1], glow: [1, 1] }); box('plain', x - .03, x + .03, 1.07, 1.22, -18.2, -18.16, '#15161a'); } }
  ['#b4262d', '#5d3a86', '#8fc3b6', '#e4ddc8', '#1e2b4f', '#e2b822', '#2a72b5', '#d8702a', '#17181c', '#3d9a4b'].forEach((c, i) => box('plain', -8 + i * 1.6, -6.45 + i * 1.6, 4.3, 4.95, -20.5, -20.43, c));
  B.quad('sign-info', [6.8, 2.2, -18.45], [8, 2.2, -18.45], [8, 2.85, -18.45], [6.8, 2.85, -18.45], { uv: [0, 0, 1, 1], step: 4 }); B.rod('plain', [7.4, 1, -18.46], [7.4, 2.2, -18.46], .03, { col: STEEL });

  // ground floor: the children's globe, self-service points, trolleys of proposed books, a few plants and tables
  put('globe', -10.6, 0, -9);
  for (const z of [-3, -1.6]) put('totem', -12.6, 0, z, Math.PI / 2);
  for (const z of [13.5, 16]) put('trolley', -10.4, 0, z);
  for (const z of [8, 11.5, 15]) { put('table', 10.2, 0, z, 0, '#46342a'); sit(10.2, z - .68, 0, Math.PI, 'read', '#d77b3a'); sit(10.2, z + .68, 0, 0, 'read', '#d77b3a'); }
  for (const [x, z] of [[-12.3, 19.6], [12.3, 19.6], [-12.3, -19.6], [-2.6, 19.9], [2.6, 19.9]]) put('plant', x, 0, z);
  put('bin', -9.3, 0, 19.9); put('bin', 9.3, 0, -19.6);

  // first floor: magazine racks, bookcases and benches round the sides, desks at the ends
  { const y = Y1;
    for (const z of [7.4, 10.6, 13.8]) put('rack', 10.8, y, z, Math.PI / 2);
    for (const z of [-13.5, -10.4, 7.3, 10.4, 13.5]) put('shelf', -11.1, y, z);
    for (let x = -9; x <= 9; x += 4.5) put('lowshelf', x, y, -19.9);
    for (const x of [-6, 0, 6]) { put('desk', x, y, -17.7); for (const dz of [-.75, .75]) { sit(x - .5, -17.7 + dz, y, dz < 0 ? Math.PI : 0, 'read', '#d77b3a'); put('chair', x + .5, y, -17.7 + dz, dz < 0 ? Math.PI : 0, '#d77b3a'); } }
    for (const [x, z, c] of [[10.6, 16.6, '#a82c33'], [-10.3, 0, '#a82c33'], [-10.8, -16.6, '#21539a']]) put('bench', x, y, z, Math.PI / 2, c);
    for (const x of [-6.5, 0, 6.5]) { put('desk', x, y, 17.8, 0, 'pc'); sit(x - .5, 17.05, y, Math.PI, 'read', '#d77b3a'); } }
  // second floor: long study tables with lamps and computers
  { const y = Y2;
    for (const x of [-10.9, 10.9]) for (const z of [-12.5, -8.5, 8, 12]) { put('desk', x, y, z, Math.PI / 2, x > 0 && z > 0 ? 'pc' : ''); for (const s of [-1, 1]) for (const w of [-.45, .45]) sit(x + s * .75, z + w, y, s < 0 ? -Math.PI / 2 : Math.PI / 2, 'read', '#d8722f'); }
    for (const x of [-6, 0, 6]) for (const z of [-18, 18]) { put('desk', x, y, z); for (const w of [-.75, .75]) for (const u of [-.45, .45]) sit(x + u, z + w, y, w < 0 ? Math.PI : 0, 'read', '#d8722f'); }
    for (const z of [-4, 0, 4]) put('lowshelf', 12.6, y, z, Math.PI / 2); }

  // posters hung along the right side, round portraits under the highest arches on the left, the hanging signs
  for (let i = 0; i < 9; i++) { const z = -7 + i * 2.3, x = HX - .34; B.quad('posters', [x, 6.15, z - .95], [x, 6.15, z + .95], [x, 8.9, z + .95], [x, 8.9, z - .95], { uv: [(i % 5) / 5, 0, (i % 5 + 1) / 5, 1], step: 4 }); for (const dz of [-.9, .9]) B.rod('plain', [x, 8.9, z + dz], [HX - .2, 10.3, z + dz], .008, { col: '#222' }); }
  [-13, -7.8, -2.6].forEach((z, i) => { const x = -HX + .3; B.quad('medallions', [x, 11.9, z + .8], [x, 11.9, z - .8], [x, 13.5, z - .8], [x, 13.5, z + .8], { uv: [i / 3, 0, (i + 1) / 3, 1], step: 4 }); });
  const hang = (key, x, y, z, w, h, face) => { const [a, b] = face === 'x' ? [[x, y, z + w / 2], [x, y, z - w / 2]] : [[x - w / 2, y, z], [x + w / 2, y, z]]; B.quad(key, a, b, [b[0], y + h, b[2]], [a[0], y + h, a[2]], { uv: [0, 0, 1, 1], step: 4 }); };
  hang('sign-bebe', -HX + .34, 4.75, -5.2, 1.35, 1.35, 'x'); hang('sign-video', -HX / 3, 5.95, -HZ + .3, 1.5, 1.05, 'z'); hang('sign-libri', HX - .9, 4.7, -HZ + .34, 1.35, 1.45, 'z'); hang('sign-name', 2.75, 5.85, -HZ + .3, 3.6, .6, 'z');
}

// ==================================================================== inside the rooms
// Pieces stand along the wall away from the square and leave the doorways clear. u runs along that wall, v from it inwards.
function furnishRoom(r, { B, box, solid, put, sit, label }) {
  const { x0, x1, z0, z1, y, side, kind } = r, along = side % 2;
  const len = along ? z1 - z0 : x1 - x0, deep = along ? x1 - x0 : z1 - z0;
  // back wall of the room and the two unit vectors: a along it, n from it towards the hall
  const back = side === 0 ? [x0, z0] : side === 1 ? [x1, z0] : side === 2 ? [x0, z1] : [x0, z0];
  const a = along ? [0, 1] : [1, 0], n = side === 0 ? [0, 1] : side === 1 ? [-1, 0] : side === 2 ? [0, -1] : [1, 0];
  const P = (u, v) => [back[0] + a[0] * u + n[0] * v, back[1] + a[1] * u + n[1] * v];
  const face = Math.atan2(-n[0], -n[1]);                       // yaw of a piece whose front looks away from the back wall
  const at = (piece, u, v, turn = 0, variant) => { const [x, z] = P(u, v); return put(piece, x, y, z, face + turn, variant); };
  const seatAt = (u, v, turn, k, shell, piece) => { const [x, z] = P(u, v); return sit(x, z, y, face + turn, k, shell, piece); };
  const onWall = (key, u, h, w, hh) => { const [x, z] = P(u, .12); label(key, x, y + h, z, n[0], n[1], w, hh); };
  const row = (piece, v, pitch, from = 1.4, turn = 0, variant) => { for (let u = from; u <= len - from + .01; u += pitch) at(piece, u, v, turn, variant); };
  if (kind === 'stacks') { row('shelf', .4, 2.3); if (deep > 6) for (let u = 3; u < len - 2; u += 3.6) at('shelf', u, 2.5, Math.PI / 2); else row('lowshelf', 2.4, 3.4, 2.2); row('plant', .5, len - 1, .5); }
  else if (kind === 'comics') { row('comics', .4, 2, 1.2, 0, '#e2b822'); for (let u = 3; u < len - 2; u += 5.6) { at('table', u, 3.2, 0, '#2f6b5a'); const k = n[1] * a[0] - n[0] * a[1]; seatAt(u - .7, 3.2, k * Math.PI / 2, 'read', '#d77b3a'); seatAt(u + .7, 3.2, -k * Math.PI / 2, 'read', '#d77b3a'); } row('lowshelf', 4.9, 8, 3.2); at('plant', .5, .5); at('plant', len - .5, .5); onWall('posters', len / 2, 1.9, 5, 1.6); }
  else if (kind === 'kids') { const cols = ['#c9322f', '#2a72b5', '#e2b822', '#3d9a4b'];
    for (let u = 1.6, i = 0; u < len - 1; u += 2.4, i++) at('comics', u, .4, 0, cols[i % 4]);
    for (const [u, v] of [[len * .2, 3], [len * .5, 3.6], [len * .8, 2.8]]) { at('lowtable', u, v, 0, cols[Math.round(u) % 4]); for (let k = 0; k < 4; k++) at('kidseat', u + [-.9, .9, -.3, .4][k], v + [0, .2, .8, -.8][k], 0, cols[k]); }
    for (let u = 2; u < len; u += 4.5) { const [x, z] = P(u, 2.2); B.lathe('plain', x, z, [[.9, y + .006], [0, y + .012]], 20, { col: cols[Math.round(u) % 4] }); }
    at('sofa', len - 1.4, 4.6, Math.PI, '#2a72b5'); onWall('posters', len / 2, 1.7, 6, 1.7); }
  else if (kind === 'video') { row('dvd', .35, 1.9, 1.1); for (let u = 2.6; u < len - 2; u += 3) at('dvd', u, 2.4, Math.PI / 2);
    for (let u = 1.6; u < len - 1; u += 3) { at('station', u, deep - 2.4, Math.PI); seatAt(u, deep - 1.7, Math.PI, 'video', '#21539a'); }
    onWall('posters', len * .5, 1.75, 6.5, 1.9); at('bin', len - .4, deep - .5); }
  else if (kind === 'music') { row('dvd', .35, 1.9, 1.1); for (let u = 2; u < len - 1.6; u += 3.2) { at('station', u, 3.4, Math.PI); seatAt(u, 4.05, Math.PI, 'music', '#d8722f'); } at('sofa', len - 1.5, 5.6, -Math.PI / 2, '#5d3a86'); onWall('posters', len / 2, 1.6, 5, 1.2); }
  else if (kind === 'vinyl') { row('dvd', .35, 1.9, 1.1); for (let u = 2; u < len - 1.5; u += 3.4) { at('station', u, 3, Math.PI); seatAt(u, 3.8, Math.PI, 'music', '#d8722f', 'armchair'); } at('plant', .5, deep - .6); }
  else if (kind === 'papers') { row('rack', .4, 2.6, 1.3); for (let u = 2.2; u < len - 1.8; u += 3.6) { at('desk', u, 3, 0); seatAt(u - .45, 3.75, Math.PI, 'read', '#d77b3a'); seatAt(u + .45, 2.25, 0, 'read', '#d77b3a'); } at('lowshelf', len - 1.1, 5.2); at('plant', .5, deep - .6); }
  else if (kind === 'study') { const shallow = deep < 4.5;
    for (let u = 2; u < len - 1.6; u += shallow ? 3 : 2.6) { const v = shallow ? 1.3 : 2.2; at('desk', u, v, 0, Math.round(u) % 3 ? '' : 'pc'); seatAt(u - .42, v + .75, Math.PI, 'read', '#d8722f'); seatAt(u + .42, v + .75, Math.PI, 'read', '#d8722f'); if (!shallow) { seatAt(u, v - .75, 0, 'read', '#d8722f'); at('desk', u, v + 2.3, 0); seatAt(u, v + 3.05, Math.PI, 'read', '#d8722f'); } }
    at('plant', .5, .5); at('bin', len - .45, .45); if (shallow && side !== 2) onWall('posters', len / 2, 1.9, 5, 1.2); }
  else if (kind === 'lounge') { for (let u = 1.8; u < len - 1.5; u += 3.6) { seatAt(u - .7, 1.3, 0, 'read', '#2f6b5a', 'armchair'); at('lowtable', u, 2.3, 0, '#d9a86c'); seatAt(u + .7, 3.4, Math.PI, 'read', '#a82c33', 'armchair'); } row('lowshelf', .35, 4, 2.4); at('plant', .5, deep - .6); at('plant', len - .5, deep - .6); }
  else if (kind === 'desk') { at('desk', len / 2, 1.6, Math.PI, 'pc'); seatAt(len / 2, .85, 0, 'staffseat', '#3b332c'); seatAt(len / 2, 2.5, Math.PI, 'read', '#d77b3a'); row('lowshelf', .3, 3, 1.3); at('totem', len - .7, 3.6, Math.PI / 2); at('plant', .5, deep - .6); onWall('sign-info', len / 2, 2.2, 1.2, .65); }
  else if (kind === 'returns') { at('totem', len * .3, .5); at('totem', len * .3 + 1, .5); at('trolley', len * .65, 1, Math.PI / 2); at('lowshelf', len - 1.2, .4); at('bench', 1.4, 2, Math.PI / 2 * 0, '#21539a'); at('plant', len - .5, deep - .6); }
  else if (kind === 'talks') { for (let row = 0; row < 3; row++) for (let u = 3; u < len - 3; u += .62) if (Math.abs(u - len / 2) > .7) seatAt(u, 2.2 + row * 1.15, Math.PI, 'talk', '#8d2430');
    const [x0b, z0b] = P(len / 2 - 2.6, .15), [x1b, z1b] = P(len / 2 + 2.6, .15); label('screen', (x0b + x1b) / 2, y + 1.1, (z0b + z1b) / 2, n[0], n[1], 5, 2.1); at('desk', len - 1.6, 1.2, Math.PI); at('plant', .6, .6); at('plant', len - .6, .6); }
  else if (kind === 'auditorium') { // rows facing the stage at the far (-z) end
    const sx = (x0 + x1) / 2; solid('wood', x0 + .6, x1 - .6, y, y + .3, z0 + .2, z0 + 2.6, '#6a4a32'); label('screen', sx, y + .55, z0 + .14, 0, 1, 6, 2.2); put('desk', sx - 2, y + .3, z0 + 1.4, Math.PI);
    for (let z = z0 + 4.4; z < z1 - .6; z += 1.05) for (let x = x0 + 1.2; x <= x1 - 1.2 + .01; x += .6) if (Math.abs(x - sx) > .6) sit(x, z, y, 0, 'talk', '#b83a30'); }
}

// ==================================================================== the excavation
function* dig({ B, box, solid, block, post, surface, wall: cutWall }) {
  const X0 = -13.15, X1 = 11, Z = 15.2; let seed = 71; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  B.floor('earth', X0, X1, -Z, Z, DIG, { su: 3 });
  // the two walls with a door into the basement rooms
  for (const r of BASEMENT) cutWall([r.door.x, -Z], [r.door.x, Z], DIG, -.35, [{ s: r.door.z + Z, w: 2, h: 3.6, floor: WALK }], 'concrete', '#cfc8ba', WALK);
  for (const [a, b] of [[[X0, -Z], [X1, -Z]], [[X1, Z], [X0, Z]]]) { B.quad('concrete', [a[0], DIG, a[1]], [b[0], DIG, b[1]], [b[0], -.35, b[1]], [a[0], -.35, a[1]], { su: 3, col: '#cfc8ba' }); B.quad('section', [a[0] * .998, DIG, a[1] * .998], [b[0] * .998, DIG, b[1] * .998], [b[0] * .998, DIG + 1.7, b[1] * .998], [a[0] * .998, DIG + 1.7, a[1] * .998], { su: 2.2 }); }
  for (const [a, b, c, d] of [[X0, -6.9, -Z, 3.4], [X0 + 2.4, -6.9, 3.4, 12], [X0, -6.9, 12, Z], [-3.1, -1.9, -Z, Z], [1.9, 3.1, -Z, Z], [6.9, X1, -Z, Z], [-6.9, -3.1, -Z, -GLASS_Z], [-1.9, 1.9, -Z, -GLASS_Z], [3.1, 6.9, -Z, -GLASS_Z], [-6.9, -3.1, GLASS_Z, Z], [-1.9, 1.9, GLASS_Z, Z], [3.1, 6.9, GLASS_Z, Z]]) B.ceil('concrete', a, b, c, d, -.36, { su: 3, col: '#bdb6a8' });
  // thin cream posts carry the floor
  for (const x of [-HX, -HX / 3, HX / 3, 7.6]) for (const z of ROWS.slice(1, 6).map(v => v + 1.1)) { B.lathe('stucco', x, z, [[.2, DIG], [.16, DIG + .15], [.1, DIG + .2], [.1, -.62], [.2, -.55], [.24, -.36]], 10, { col: '#fff4d8' }); post(x, z, .14, DIG, 0); }
  // a wall of the remains: short courses of uneven height
  const wall = (x0, z0, x1, z1, t, h, key, col = '#ffffff') => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / .8)), dx = (x1 - x0) / l, dz = (z1 - z0) / l;
    for (let i = 0; i < n; i++) { const a = l * i / n, b = l * (i + 1) / n + .02, top = DIG + h * (.7 + r() * .45), w = t / 2 * (.9 + r() * .2), P = (s, side, y) => [x0 + dx * s - dz * side * w, y, z0 + dz * s + dx * side * w], o = { su: 1.2, col, step: 2 };
      B.quad(key, P(a, 1, DIG), P(b, 1, DIG), P(b, 1, top), P(a, 1, top), o); B.quad(key, P(b, -1, DIG), P(a, -1, DIG), P(a, -1, top), P(b, -1, top), o); B.quad(key, P(a, 1, top), P(b, 1, top), P(b, -1, top), P(a, -1, top), o); B.quad(key, P(b, 1, DIG), P(b, -1, DIG), P(b, -1, top), P(b, 1, top), o); B.quad(key, P(a, -1, DIG), P(a, 1, DIG), P(a, 1, top), P(a, -1, top), o); } };
  const stone = (x, z, rx, rz, h, key, col) => B.lathe(key, x, z, [[rx, DIG], [rx * .96, DIG + h * .7], [rx * .6, DIG + h], [0, DIG + h * 1.04]], 7, { col });
  yield;
  // the old strata round the foot of the walls with the doors
  for (const q of BASEMENT) { const x = q.door.x * .998; for (const [a, b] of [[-Z, q.door.z - 1], [q.door.z + 1, Z]]) B.quad('section', [x, DIG, a], [x, DIG, b], [x, DIG + 1.7, b], [x, DIG + 1.7, a], { su: 2.2 }); }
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
  yield;
  // walkways of steel grating with their railings
  const onWalk = (x, z) => WALKS.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) || (x > X0 && x < -10.9 && z > 3.3 && z < 4);
  for (const [a, b, c, d] of WALKS) {
    B.floor('grate', a, b, c, d, WALK, { su: .5 }); surface(a, b, c, d, WALK);
    for (const [x0, z0, x1, z1, ox, oz] of [[a, c, b, c, 0, -1], [b, c, b, d, 1, 0], [b, d, a, d, 0, 1], [a, d, a, c, -1, 0]]) {
      const l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / .35);
      for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n, m = (p + q) / 2, mx = x0 + (x1 - x0) * m, mz = z0 + (z1 - z0) * m; if (onWalk(mx + ox * .12, mz + oz * .12) || mx < X0 + .2 || mx > X1 - .1) continue;      // no railing across the doors in the side walls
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
