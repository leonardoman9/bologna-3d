// The building of Làbas, after published photos of the courtyard: terracotta arches on reddish columns round all four
// sides, cream walls with two string courses, red blinds at the upper windows, a moulded cornice and tiled eaves; vaulted
// galleries behind, and on Vicolo Bolognetti a front of brick and orange plaster with barred windows.
// Everything is drawn with aGround = 0 (finish level -4096), so it follows the gentle slope like the street does.
import * as THREE from 'three';
import { W, D, DEPTH, WING, PASS, BAR, BLOCK, EAVE, RIDGE } from './labas-plan.js';

const CREAM = '#e6d2a4', WALL = '#e9d6a2', TERRA = '#ad5c43', TRIM = '#b86a4c', STONE = '#b56f58', CAP = '#cdb99a', VAULT = '#efe4c6', WOOD = '#5a3a26', IRON = '#2c2926', TILE = '#a8583c', ORANGE = '#c57a4a', RED = '#8f2a26', GLASS = '#232a30';
const SP = 2.95;                                                  // springing of the arches
// the four sides seen from the courtyard: local x along the side, +z into the court, the gallery at -z
export const SIDES = {
  n: { x: 0, z: 0, ry: 0, L: W, bays: 5, d: DEPTH.n },
  e: { x: W, z: 0, ry: -Math.PI / 2, L: D, bays: 6, d: DEPTH.e },
  s: { x: W, z: D, ry: Math.PI, L: W, bays: 5, d: DEPTH.s },
  w: { x: 0, z: D, ry: Math.PI / 2, L: D, bays: 6, d: DEPTH.w },
};
export const sidePoint = (S, x, z) => { const c = Math.cos(S.ry), s = Math.sin(S.ry); return [S.x + x * c + z * s, S.z - x * s + z * c]; };

function extrude(points, depth, arcs) {
  const s = new THREE.Shape(); s.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) s.lineTo(...points[i]);
  arcs?.(s);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -depth / 2);
}
// a wall from x0 to x1 up to h with an arched opening (centre c, radius r, springing sp)
const archWall = (x0, x1, y0, h, c, r, sp, depth) => extrude([[x0, y0], [c - r, y0]], depth, s => { s.lineTo(c - r, sp); s.absarc(c, sp, r, Math.PI, 0, true); s.lineTo(c + r, y0); s.lineTo(x1, y0); s.lineTo(x1, h); s.lineTo(x0, h); });
const band = (r0, r1, depth) => extrude([[-r1, 0]], depth, s => { s.absarc(0, 0, r1, Math.PI, 0, true); s.lineTo(r0, 0); s.absarc(0, 0, r0, 0, Math.PI, false); s.lineTo(-r1, 0); });

// a groin vault over [x0, x1] x [z0, z1], seen from below (both faces)
function vault(x0, x1, z0, z1, sp, rise) {
  const N = 10, pos = [], idx = [], P = (i, j) => { const s = i / N * 2 - 1, t = j / N * 2 - 1; return [(x0 + x1) / 2 + s * (x1 - x0) / 2, sp + rise * Math.max(Math.sqrt(1 - s * s), Math.sqrt(1 - t * t)), (z0 + z1) / 2 + t * (z1 - z0) / 2]; };
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) pos.push(...P(i, j));
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function lantern(b, x, y, z) { b.box(.04, .04, .24, x, y + .26, z + .12, IRON); b.box(.18, .26, .18, x, y + .06, z + .24, IRON); b.glow(.13, .18, .19, x, y + .06, z + .24, '#ffd896'); }
function door(b, x, z, w = 1.5, h = 2.75) {
  b.box(w + .28, h + .16, .06, x, (h + .16) / 2, z + .02, CAP); b.box(w, h, .06, x, h / 2, z + .05, WOOD);
  for (const s of [-1, 1]) for (const [y, hh] of [[.7, .9], [1.95, 1.2]]) b.box(w / 2 - .18, hh, .03, x + s * w / 4, y, z + .09, '#4a2e1d');
  b.box(.025, h, .02, x, h / 2, z + .095, '#24150c');
}
function grate(b, x, y, z, w = 1.15, h = 1.55) {
  b.box(w + .24, h + .24, .05, x, y, z + .015, CAP); b.box(w, h, .03, x, y, z + .045, GLASS);
  for (let i = 0; i <= 5; i++) b.box(.025, h, .025, x - w / 2 + w * i / 5, y, z + .08, IRON);
  for (let i = 0; i <= 4; i++) b.box(w, .025, .025, x, y - h / 2 + h * i / 4, z + .08, IRON);
}

// ---------------------------------------------------------------- the courtyard sides and the galleries behind them
function side(b, key, S, lights) {
  const Wb = S.L / S.bays, r = Wb / 2 - .24, d = S.d;
  let seed = key.charCodeAt(0) * 97; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  b.at(S.x, S.z, S.ry, () => {
    for (let i = 0; i < S.bays; i++) {
      const x0 = i * Wb, cx = x0 + Wb / 2;
      // the arched wall, its terracotta archivolt and the tie rod
      b.shape(archWall(-Wb / 2, Wb / 2, SP, EAVE, 0, r, SP, .44), cx, 0, 0, CREAM);
      b.shape(band(r - .014, r + .2, .5), cx, SP, 0, TERRA);
      b.cyl(.016, .016, Wb, cx, SP + .06, 0, IRON, 5, Math.PI / 2);
      for (const [y, h, p, c] of [[5.82, .22, .09, TRIM], [6.42, .14, .12, TRIM], [9.45, .3, .2, TERRA], [9.82, .16, .36, TRIM]]) b.box(Wb, h, .44 + p, cx, y, p / 2, c);
      for (let k = .15; k < Wb; k += .3) b.box(.14, .14, .14, x0 + k, 9.22, .26, TRIM);
      // two windows a bay, the red blinds let down as far as whoever is in likes
      for (const x of [x0 + Wb * .26, x0 + Wb * .74]) {
        b.box(1.3, 2.14, .06, x, 7.62, .235, TRIM); b.box(1.06, 1.92, .03, x, 7.62, .272, GLASS); b.box(.05, 1.92, .02, x, 7.62, .29, '#c9bfa6');
        const hh = [.55, .7, 1.0, 1.9, .65][(rnd() * 5) | 0]; b.box(1.1, hh, .05, x, 8.6 - hh / 2, .31, RED);
        b.box(1.4, .08, .16, x, 6.55, .3, CAP);
      }
      // the gallery: floor, vault, corbels and lamps
      for (let a = 0; a < Wb - .01; a += Wb / 6) for (let z = -d; z < -.01; z += d / 6) b.box(Wb / 6 - .012, .03, d / 6 - .012, x0 + a + Wb / 12, .03, z + d / 12, ['#a8705a', '#b17960', '#9f6a55', '#ab745c'][(rnd() * 4) | 0]);
      const v = vault(x0, x0 + Wb, -d, -.2, SP, r); b.shape(v.clone(), 0, 0, 0, VAULT); const under = v.clone(); under.index.array.reverse(); const n = under.attributes.normal.array; for (let k = 0; k < n.length; k++) n[k] = -n[k]; b.shape(under, 0, 0, 0, VAULT); v.dispose();
      if (i) b.box(.36, .16, .22, x0, SP - .02, -d + .11, CAP);
      if (i % 2 === 0) lights.push(sidePoint(S, cx, -d + .5));
    }
    // columns: base, tapering shaft, capital
    for (let i = 0; i <= S.bays; i++) {
      const x = i * Wb;
      b.box(.62, .18, .62, x, .09, 0, CAP);
      b.shape(new THREE.LatheGeometry([[.29, .18], [.3, .26], [.23, .34], [.225, .8], [.185, 2.6], [.22, 2.66], [.19, 2.7]].map(q => new THREE.Vector2(...q)), 14), x, 0, 0, STONE);
      b.shape(new THREE.CylinderGeometry(.3, .2, .24, 4), x, 2.78, 0, CAP, Math.PI / 4);
      b.box(.52, .1, .52, x, 2.94, 0, CAP);
    }
    for (const i of [2, S.bays - 2]) { b.cyl(.055, .055, 6.4, i * Wb, 6.25, .34, '#4a3a30', 7); }
  });
}

// what is on the back wall of each gallery (the west one has the way in and the bar: see wing())
function back(b, key, S) {
  const Wb = S.L / S.bays, d = S.d, z = -d;
  b.at(S.x, S.z, S.ry, () => {
    b.box(S.L, RIDGE, .3, S.L / 2, RIDGE / 2, z - .15, WALL);
    b.box(S.L, .55, .03, S.L / 2, .27, z + .012, '#c9a86e');
    for (let i = 0; i < S.bays; i++) {
      const cx = i * Wb + Wb / 2;
      if (key === 'n' && i === 2) { b.card('cat', 2.9, 2.07, cx, 1.72, z + .03); continue; }
      if (key === 'e' && (i === 1 || i === 2)) { b.card('harvest', 3.1, 2.2, cx, 1.75, z + .03); continue; }
      if ((i + (key === 's' ? 1 : 0)) % 2) door(b, cx, z); else { grate(b, cx, 1.75, z); if (key !== 'e') b.card('poster', .5, .98, cx + 1.15, 1.6, z + .03); }
      if (i % 2 === 0) lantern(b, cx + 1.45, 2.6, z);
    }
  });
}

function corner(b, u0, u1, v0, v1) {
  b.box(u1 - u0, .03, v1 - v0, (u0 + u1) / 2, .028, (v0 + v1) / 2, '#a8705a');
  const v = vault(u0, u1, v0, v1, SP, 2.15); b.shape(v.clone(), 0, 0, 0, VAULT); const under = v.clone(); under.index.array.reverse(); const n = under.attributes.normal.array; for (let k = 0; k < n.length; k++) n[k] = -n[k]; b.shape(under, 0, 0, 0, VAULT); v.dispose();
}

// tiled roof from the eave (local z = z1, height y1) up and back to (z0, y0)
function roof(b, x0, x1, z0, y0, z1, y1) {
  const run = z1 - z0, rise = y0 - y1, len = Math.hypot(run, rise), a = Math.atan2(rise, run), y = (y0 + y1) / 2, z = (z0 + z1) / 2;
  b.box(x1 - x0, .1, len, (x0 + x1) / 2, y, z, TILE, 0, 0, a);
  for (let x = x0 + .2; x < x1; x += .42) b.box(.16, .07, len, x, y + .08, z, '#96482f', 0, 0, a);
}

// ---------------------------------------------------------------- the front on the alley, the way in, the shell of the bar
function wing(b) {
  const T = .35, zc = WING + T / 2;
  // the front: seen from the alley local x runs south (+v), +z into the street
  b.at(WING + T / 2, 0, -Math.PI / 2, () => {
    const c = (PASS.v0 + PASS.v1) / 2, r = (PASS.v1 - PASS.v0) / 2;
    b.box(PASS.v0 - BLOCK.v0, EAVE, T, (BLOCK.v0 + PASS.v0) / 2, EAVE / 2, 0, ORANGE);
    b.box(BLOCK.v1 - PASS.v1, EAVE, T, (BLOCK.v1 + PASS.v1) / 2, EAVE / 2, 0, ORANGE);
    b.shape(archWall(-r, r, 2.7, EAVE, 0, r - .001, 2.7, T), c, 0, 0, ORANGE);
    b.shape(band(r - .016, r + .28, T + .14), c, 2.7, 0, CAP);
    for (const s of [-1, 1]) b.box(.3, 2.7, T + .14, c + s * (r + .13), 1.35, 0, CAP);
    for (let x = BLOCK.v0; x < BLOCK.v1 - .01; x += 1.1) for (let y = 0; y < 3.2; y += 1.1) { const w = Math.min(1.1, BLOCK.v1 - x); if (x + w > PASS.v0 - .28 && x < PASS.v1 + .28) continue; b.card('brick', w, 1.1, x + w / 2, y + .55, T / 2 + .012); }
    for (const [a, e] of [[PASS.v0 - .28 - ((PASS.v0 - .28 - BLOCK.v0) % 1.1), PASS.v0 - .28], [PASS.v1 + .28, BLOCK.v0 + 1.1 * Math.ceil((PASS.v1 + .28 - BLOCK.v0) / 1.1)]]) for (let y = 0; y < 3.2; y += 1.1) if (e - a > .05) b.card('brick', e - a, 1.1, (a + e) / 2, y + .55, T / 2 + .014);
    for (let x = -3; x < BLOCK.v1 - 1; x += 3.3) {
      if (x < PASS.v0 - 1 || x > PASS.v1 + 1) grate(b, x, 3.75, T / 2 + .03, 1.1, 1.5);
      b.box(1.3, 2.05, .06, x, 7.4, T / 2 + .02, TRIM); b.box(1.06, 1.82, .03, x, 7.4, T / 2 + .055, GLASS); b.box(1.1, .75, .05, x, 7.95, T / 2 + .08, RED); b.box(1.45, .09, .18, x, 6.35, T / 2 + .08, CAP);
    }
    for (const [y, h, p] of [[5.75, .2, .1], [9.55, .28, .22], [9.85, .14, .42]]) b.box(BLOCK.v1 - BLOCK.v0, h, p, (BLOCK.v0 + BLOCK.v1) / 2, y, T / 2 + p / 2, TRIM);
    b.card('graffiti', 9.6, 2.1, 22.2, 1.3, T / 2 + .03);
    b.card('waves', 9.6, 2.1, 4.4, 1.3, T / 2 + .03);
    b.card('two', .26, .26, PASS.v1 + .55, 2.5, T / 2 + .03);
    for (const x of [1, 19]) lantern(b, x, 4.2, T / 2);
  });
  // ends of the front wing and its roof
  for (const v of [BLOCK.v0 + .15, BLOCK.v1 - .15]) b.box(-DEPTH.w - WING - T, EAVE, .3, (WING + T - DEPTH.w) / 2, EAVE / 2, v, ORANGE);
  b.at(-DEPTH.w, 0, -Math.PI / 2, () => roof(b, BLOCK.v0, BLOCK.v1, 0, RIDGE, -DEPTH.w - WING + .45, EAVE + .02));

  // the gallery side of the wing (the back wall of the west gallery), open for the way in and the bar door
  const x = -DEPTH.w - .15, gap = [[PASS.v0, PASS.v1, 4.1], [...BAR.door, 2.7]];
  let v = BLOCK.v0;
  for (const [a, c, h] of gap) { b.box(.3, RIDGE, a - v, x, RIDGE / 2, (v + a) / 2, WALL); b.box(.3, RIDGE - h, c - a, x, (RIDGE + h) / 2, (a + c) / 2, WALL); v = c; }
  b.box(.3, RIDGE, BLOCK.v1 - v, x, RIDGE / 2, (v + BLOCK.v1) / 2, WALL);
  for (const [a, c, h] of gap) { for (const e of [a - .08, c + .08]) b.box(.06, h + .08, .18, -DEPTH.w + .02, (h + .08) / 2, e, CAP); b.box(.06, .2, c - a + .34, -DEPTH.w + .02, h + .1, (a + c) / 2, CAP); }
  b.at(-DEPTH.w, 0, Math.PI / 2, () => {                       // local x runs north (-v), +z into the gallery
    for (const vv of [-2, 3, 8.4]) { door(b, -vv, 0); }
    grate(b, -15.8, 1.75, 0, .95, 1.55); grate(b, -21, 1.75, 0, 1.3, 1.3);
    b.card('bike', 2.4, .57, -26.4, 3.0, .03); door(b, -31.2, 0);
    for (const vv of [6, 15.9, 24]) lantern(b, -vv, 2.6, 0);
    b.card('poster', .55, 1.08, -20, 1.5, .03); b.card('poster', .55, 1.08, -10.4, 1.55, .03);
  });

  // ---- the way in: cobbles, walls, ceiling, the two great leaves folded back against the walls
  const pu0 = WING + T, pu1 = -DEPTH.w, pl = pu1 - pu0, pm = (pu0 + pu1) / 2;
  b.box(pl + T, .03, PASS.v1 - PASS.v0, pm - T / 2, .033, (PASS.v0 + PASS.v1) / 2, '#8d857a');
  for (const [vv, s] of [[PASS.v0, -1], [PASS.v1, 1]]) {
    b.box(pl, 4.2, .25, pm, 2.1, vv + s * .125, CREAM); b.box(pl, .6, .03, pm, .3, vv - s * .012, '#b9a577');
    b.box(1.4, 2.9, .07, pu0 + .72, 1.45, vv - s * .045, WOOD); for (const y of [.75, 2.05]) b.box(1.1, .95, .03, pu0 + .72, y, vv - s * .09, '#4a2e1d');
  }
  b.box(pl, .12, PASS.v1 - PASS.v0, pm, 4.26, (PASS.v0 + PASS.v1) / 2, VAULT);
  for (const [u, s] of [[-6.6, 1], [-5.5, -1]]) b.card('poster', .55, 1.08, u, 1.6, s > 0 ? PASS.v0 + .03 : PASS.v1 - .03, s > 0 ? 0 : Math.PI);
  b.glow(.32, .05, .32, pm, 4.17, (PASS.v0 + PASS.v1) / 2, '#fff0cc');
}

export function drawArch(b) {
  const lamps = [];
  // the courtyard paving: pale beaten ground in large squares
  { let n = 7; for (let u = 0; u < W - .01; u += W / 16) for (let v = 0; v < D - .01; v += D / 20) { n = (n * 41 + 13) % 97; b.box(W / 16 - .008, .02, D / 20 - .008, u + W / 32, .035, v + D / 40, ['#c2a78a', '#bda184', '#c7ac90', '#b89d81'][n % 4]); } }
  b.box(W, .012, D, W / 2, .024, D / 2, '#9b836c');
  for (const [key, S] of Object.entries(SIDES)) side(b, key, S, lamps);
  for (const key of ['n', 'e', 's']) back(b, key, SIDES[key]);
  corner(b, -DEPTH.w, 0, -DEPTH.n, 0); corner(b, W, W + DEPTH.e, -DEPTH.n, 0); corner(b, W, W + DEPTH.e, D, D + DEPTH.s); corner(b, -DEPTH.w, 0, D, D + DEPTH.s);
  // the back walls round the corners
  for (const [u, v, w, dep] of [[-DEPTH.w / 2, -DEPTH.n - .15, DEPTH.w, .3], [W + DEPTH.e / 2, -DEPTH.n - .15, DEPTH.e, .3], [-DEPTH.w / 2, D + DEPTH.s + .15, DEPTH.w, .3], [W + DEPTH.e / 2, D + DEPTH.s + .15, DEPTH.e, .3],
    [W + DEPTH.e + .15, -DEPTH.n / 2, .3, DEPTH.n], [W + DEPTH.e + .15, D + DEPTH.s / 2, .3, DEPTH.s]]) b.box(w, RIDGE, dep, u, RIDGE / 2, v, WALL);
  // roofs: the east and west ones run the whole length, the other two butt against them
  for (const [key, a, c] of [['n', .3, .3], ['s', .3, .3], ['e', DEPTH.n, DEPTH.s], ['w', DEPTH.s, DEPTH.n]]) { const S = SIDES[key]; b.at(S.x, S.z, S.ry, () => roof(b, -a, S.L + c, -S.d - .3, RIDGE, .55, EAVE + .04)); }
  // the attic with its round windows above the north gallery
  b.box(W, 2.9, 2.6, W / 2, 11.4, -3.6, CREAM); b.box(W + .5, .2, 2.95, W / 2, 12.92, -3.6, TERRA);
  for (const u of [.2, .5, .8]) { b.cyl(.55, .55, .08, W * u, 11.75, -2.28, TRIM, 20, 0, Math.PI / 2); b.cyl(.4, .4, .09, W * u, 11.75, -2.27, GLASS, 20, 0, Math.PI / 2); }
  b.at(0, -3.6, 0, () => { roof(b, -.3, W + .3, -1.6, 13.9, 1.65, 13.0); });
  b.box(W, 1, .2, W / 2, 13.4, -5.1, CREAM);
  wing(b);
  return lamps;
}

// Fixed things one runs into: the walls (the columns are posts)
export function solidArch(geo, at) {
  const line = (a, c) => geo.addWall(at(...a), at(...c));
  for (const [key, S] of Object.entries(SIDES)) {
    for (let i = key === 'e' || key === 'w' ? 0 : 1; i <= S.bays - (key === 'e' || key === 'w' ? 0 : 1); i++) geo.addPost(...at(...sidePoint(S, S.L * i / S.bays, 0)), .27);
  }
  const u0 = -DEPTH.w, u1 = W + DEPTH.e, v0 = -DEPTH.n, v1 = D + DEPTH.s;
  line([u0, v0], [u1, v0]); line([u1, v0], [u1, v1]); line([u1, v1], [u0, v1]);
  // the west gallery's wall, the way in, the front on the alley and the bar
  let v = v0; for (const [a, c] of [[PASS.v0, PASS.v1], BAR.door]) { line([u0, v], [u0, a]); v = c; } line([u0, v], [u0, v1]);
  line([WING, BLOCK.v0], [WING, PASS.v0]); line([WING, PASS.v1], [WING, BLOCK.v1]); line([WING, v0], [u0, v0]); line([WING, v1], [u0, v1]);
  for (const vv of [PASS.v0, PASS.v1]) line([WING, vv], [u0, vv]);
  for (const [a, c] of [BAR.door]) for (const e of [a, c]) line([BAR.u1, e], [u0, e]);
  line([BAR.u0, BAR.v0], [BAR.u1, BAR.v0]); line([BAR.u1, BAR.v0], [BAR.u1, BAR.door[0]]); line([BAR.u1, BAR.door[1]], [BAR.u1, BAR.v1]); line([BAR.u1, BAR.v1], [BAR.u0, BAR.v1]); line([BAR.u0, BAR.v1], [BAR.u0, BAR.v0]);
}
