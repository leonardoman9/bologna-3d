// Trains standing at Bologna Centrale: the shapes of the stock that calls there (lengths from the builders' data, liveries
// from photographs), with the brands deliberately garbled. Cars are lofted from a cross-section; in a car's own frame x
// runs along it, z across, and y = 0 is its floor. Wheels reach down to -drop, the rail.
import * as THREE from 'three';

const C = new THREE.Color();
export class Shape {                         // triangles with flat colours, in two lots: painted metal and glass
  constructor() { this.a = [[], []]; this.c = [[], []]; }
  tri(p, q, r, col, lot = 0) { C.set(col); for (const v of [p, q, r]) { this.a[lot].push(v[0], v[1], v[2]); this.c[lot].push(C.r, C.g, C.b); } }
  quad(p, q, r, s, col, lot = 0) { this.tri(p, q, r, col, lot); this.tri(p, r, s, col, lot); }
  // a box cut every few metres along x, so that a long one can follow the ground
  box(x0, x1, y0, y1, z0, z1, col, lot = 0) {
    const n = Math.max(1, Math.ceil((x1 - x0) / 6));
    for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n;
      this.quad([a, y0, z1], [b, y0, z1], [b, y1, z1], [a, y1, z1], col, lot); this.quad([b, y0, z0], [a, y0, z0], [a, y1, z0], [b, y1, z0], col, lot);
      this.quad([a, y1, z1], [b, y1, z1], [b, y1, z0], [a, y1, z0], col, lot); this.quad([a, y0, z0], [b, y0, z0], [b, y0, z1], [a, y0, z1], col, lot); }
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, lot); this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, lot);
  }
  geometry(lot) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.a[lot], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c[lot], 3)); g.computeVertexNormals(); return g; }
}

// liveries: bands are [from, to, colour] up the side (metres over the floor); rows are the window rows
const DARK = '#14181d', GLASS = '#1c2a36';
export const LIVERY = {
  rossa:  { w: 2.92, top: 3.55, bands: [[-.1, .35, '#3a3d42'], [.35, .8, '#c8102e'], [.8, 1.05, '#e6e6e4'], [1.05, 2.1, '#c8102e'], [2.1, 4, '#a50f26']], rows: [[1.15, 1.95]], roof: '#8b8f94', nose: '#b50f28', seat: '#7a1c2a', band: DARK },
  etr500: { w: 2.86, top: 3.55, bands: [[-.1, .4, '#4a4d52'], [.4, 1.05, '#c8102e'], [1.05, 2.1, '#3d4046'], [2.1, 4, '#d9dad8']], rows: [[1.15, 1.95]], roof: '#b9bcbf', nose: '#c8102e', seat: '#6d1f2c' },
  bianca: { w: 2.83, top: 3.55, bands: [[-.1, .45, '#55595f'], [.45, .72, '#c8102e'], [.72, 1.05, '#8d9298'], [1.05, 2.1, '#e9e9e6'], [2.1, 4, '#f2f2ef']], rows: [[1.15, 1.95]], roof: '#a9adb1', nose: '#e4e4e1', seat: '#2b4a7a' },
  ic:     { w: 2.83, top: 3.55, bands: [[-.1, .45, '#2b4f8c'], [.45, .6, '#c8102e'], [.6, 1.05, '#e8e9e7'], [1.05, 2.1, '#2b4f8c'], [2.1, 4, '#e8e9e7']], rows: [[1.15, 1.95]], roof: '#9aa0a6', nose: '#2b4f8c', seat: '#274b86' },
  vivalto:{ w: 2.78, top: 3.95, bands: [[-.1, .5, '#1f7a4a'], [.5, .7, '#f0f0ec'], [.7, 1.75, '#f0f0ec'], [1.75, 2.2, '#1f5fa8'], [2.2, 4.1, '#eef0ec']], rows: [[.55, 1.45], [2.35, 3.15]], roof: '#9aa0a6', nose: '#1f7a4a', seat: '#2f6b4a' },
  rock:   { w: 2.82, top: 3.95, bands: [[-.1, .45, '#1f8a55'], [.45, 1.7, '#f4f4f1'], [1.7, 2.15, '#2a62b0'], [2.15, 4.1, '#f4f4f1']], rows: [[.55, 1.5], [2.3, 3.2]], roof: '#5d6268', nose: '#2a62b0', seat: '#2a62b0', band: DARK },
  pop:    { w: 2.82, top: 3.55, bands: [[-.1, .45, '#1f8a55'], [.45, .75, '#2a62b0'], [.75, 2.4, '#f4f4f1'], [2.4, 4, '#2a62b0']], rows: [[.95, 2.05]], roof: '#6b7076', nose: '#1f8a55', seat: '#1f7a55', band: DARK },
  jet:    { w: 2.83, top: 3.55, bands: [[-.1, .45, '#2e3136'], [.45, 1.05, '#8e1b22'], [1.05, 2.1, '#54575c'], [2.1, 2.35, '#b3202a'], [2.35, 4, '#8e1b22']], rows: [[1.15, 1.95]], roof: '#6d7075', nose: '#8e1b22', seat: '#7a1f24' },
  night:  { w: 2.83, top: 3.55, bands: [[-.1, .45, '#14171f'], [.45, .75, '#b3202a'], [.75, 4, '#1a2350']], rows: [[1.2, 1.9]], roof: '#3a3f4a', nose: '#8e1b22', seat: '#27306a' },
  aln:    { w: 2.87, top: 3.3, bands: [[-.1, .5, '#14705c'], [.5, 2.2, '#d9dcd8'], [2.2, 4, '#14705c']], rows: [[1.15, 1.95]], roof: '#4a4f55', nose: '#14705c', seat: '#1f5a7a' },
  e464:   { w: 2.9, top: 3.55, bands: [[-.1, .5, '#3a3d42'], [.5, 1.3, '#1f7a4a'], [1.3, 3.1, '#eef0ec'], [3.1, 4, '#2a5fa8']], rows: [], roof: '#6b7076', nose: '#eef0ec' },
  e464ic: { w: 2.9, top: 3.55, bands: [[-.1, .5, '#3a3d42'], [.5, 1.3, '#2b4f8c'], [1.3, 1.45, '#c8102e'], [1.45, 4, '#e8e9e7']], rows: [], roof: '#6b7076', nose: '#e8e9e7' },
  taurus: { w: 2.95, top: 3.55, bands: [[-.1, .5, '#2e3136'], [.5, 4, '#a81e26']], rows: [], roof: '#6d7075', nose: '#a81e26' },
};

// where the side of a car is at height y
const half = (L, y) => { const sh = L.top - .75; return y <= sh ? L.w / 2 : L.w / 2 * Math.sqrt(Math.max(.05, 1 - ((y - sh) / .75) ** 2 * .7)); };
const levels = L => [...new Set([-.1, L.top - .75, L.top - .45, L.top - .2, L.top, ...L.bands.flat().filter(v => typeof v === 'number' && v < L.top)])].sort((a, b) => a - b);
const colorAt = (L, y) => y > L.top - .45 ? L.roof : (L.bands.find(b => y >= b[0] && y < b[1]) || L.bands[L.bands.length - 1])[2];
export const doorsAt = len => [-len / 2 + 2.1, len / 2 - 2.1];

// one car. kind: 'coach', 'cab' and 'power' (nose towards +x; a power car takes nobody), 'loco' (a cab at each end). side: the side (+1/-1 along z) whose doors stand open
export function car(L, len, { kind = 'coach', nose = 0, side = 1, drop = .36, far = false, last = false }) {
  const S = new Shape(), ys = levels(L), x0 = -len / 2 + .3, x1 = len / 2 - (kind !== 'coach' ? 0 : .3);
  const n0 = kind === 'loco' ? nose : 0, n1 = nose, xs = [x0];
  const cut = (a, b, k) => { for (let i = 1; i <= k; i++) xs.push(a + (b - a) * i / k); };
  if (n0) cut(x0, x0 + n0, far ? 2 : 5);
  cut(xs[xs.length - 1], x1 - n1, far ? Math.ceil(len / 12) : Math.ceil(len / 6));
  if (n1) cut(x1 - n1, x1, far ? 3 : 7);
  // how far into a nose a station is: 0 in the body, 1 at the tip
  const tip = x => n1 && x > x1 - n1 ? (x - x1 + n1) / n1 : n0 && x < x0 + n0 ? (x0 + n0 - x) / n0 : 0;
  const at = (x, y, s) => { const t = tip(x), sharp = n1 > 4 ? .93 : .5, w = half(L, y) * Math.sqrt(1 - sharp * t ** 2.2), low = n1 > 4 ? .72 : .3; return [x, y > .5 ? .5 + (y - .5) * (1 - low * t ** 1.6) : y, s * w]; };
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
    const a = xs[i - 1], b = xs[i], y0 = ys[j - 1], y1 = ys[j], ym = (y0 + y1) / 2, t = (tip(a) + tip(b)) / 2;
    let col = colorAt(L, ym); if (t > (n1 > 4 ? .55 : .7) && ym < L.top - .5) col = L.nose;
    const screen = t > .1 && t < (n1 > 4 ? .72 : .95) && ym > L.top - 1.45 && ym < L.top - .4 && (n1 > 4 || t > .6);
    S.quad(at(a, y0, 1), at(b, y0, 1), at(b, y1, 1), at(a, y1, 1), screen ? GLASS : col, screen ? 1 : 0); S.quad(at(b, y0, -1), at(a, y0, -1), at(a, y1, -1), at(b, y1, -1), screen ? GLASS : col, screen ? 1 : 0);
  }
  // roof and floor strips, and the two ends
  for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], b = xs[i]; S.quad(at(a, L.top, 1), at(b, L.top, 1), at(b, L.top, -1), at(a, L.top, -1), L.roof); S.quad(at(a, -.1, -1), at(b, -.1, -1), at(b, -.1, 1), at(a, -.1, 1), '#24262a'); }
  for (const [x, f] of [[x0, -1], [x1, 1]]) for (let j = 1; j < ys.length; j++) { const p = at(x, ys[j - 1], f), q = at(x, ys[j - 1], -f), r = at(x, ys[j], -f), s = at(x, ys[j], f); S.quad(p, q, r, s, (f > 0 ? n1 : n0) ? L.nose : colorAt(L, (ys[j - 1] + ys[j]) / 2)); }
  if (n1) for (const [end, a] of n0 ? [[x1, -1], [x0, 1]] : [[x1, -1]]) for (const s of [-1.015, 1.015]) { const p = [at(end + a * n1 * .3, .72, s), at(end + a * n1 * .08, .72, s), at(end + a * n1 * .08, .9, s), at(end + a * n1 * .3, .9, s)]; if ((s > 0) === (a < 0)) S.quad(p[0], p[1], p[2], p[3], '#fff6d0', 1); else S.quad(p[1], p[0], p[3], p[2], '#fff6d0', 1); }
  // gangways, bogies, underframe
  if (kind !== 'loco') { S.box(-len / 2, x0, .05, 2.5, -.75, .75, DARK); if (kind === 'coach') { if (!last) S.box(x1, len / 2, .05, 2.5, -.75, .75, DARK); else { S.box(x1, x1 + .04, .05, 2.15, -.5, .5, '#8b9096'); S.box(x1 + .04, x1 + .06, 1.25, 1.9, -.3, .3, GLASS, 1); } } }
  for (const x of [-len / 2 + 3.6, len / 2 - 3.6 - n1 * .5]) { S.box(x - 1.7, x + 1.7, .42 - drop, -.1, -1.02, 1.02, '#1d1e21');
    if (far) for (const dx of [-1.15, 1.15]) S.box(x + dx - .42, x + dx + .42, -drop, .45 - drop, -.8, .8, '#202123');      // the wheels, or it hangs in the air
    if (!far) for (const dx of [-1.15, 1.15]) for (const s of [-.75, .75]) { S.box(x + dx - .46, x + dx + .46, -drop + .14, -drop + .78, s - .09, s + .09, '#2c2d30'); S.box(x + dx - .32, x + dx + .32, -drop, -drop + .92, s - .08, s + .08, '#2c2d30'); } }
  S.box(-len / 2 + 6.2, len / 2 - 6.2 - n1, .55 - drop, -.1, -L.w / 2 + .25, L.w / 2 - .25, '#2b2d31');
  // windows and doors along the flat part of the sides
  const from = x0 + (n0 || .15), to = x1 - (n1 || .15), loco = kind === 'loco' || kind === 'power';
  const doors = loco ? [] : [from + 1.55, to - 1.55];
  for (const s of [-1, 1]) {
    const z = s * (L.w / 2 + .012), pane = (a, b, y0, y1, col, lot = 1, out = 0) => { const k = Math.max(1, Math.ceil((b - a) / 6)); for (let i = 0; i < k; i++) { const p = a + (b - a) * i / k, q = a + (b - a) * (i + 1) / k, zz = z + s * out; if (s > 0) S.quad([p, y0, zz], [q, y0, zz], [q, y1, zz], [p, y1, zz], col, lot); else S.quad([q, y0, zz], [p, y0, zz], [p, y1, zz], [q, y1, zz], col, lot); } };
    if (loco) { pane(from + .6, from + 1.5, 1.5, 2.3, GLASS); pane(to - 1.5, to - .6, 1.5, 2.3, GLASS); for (let x = from + 3; x < to - 3.4; x += 1.5) pane(x, x + 1.1, 1.6, 2.7, '#4a4d52', 0); continue; }
    for (const [y0, y1] of L.rows) {
      const a = doors[0] + 1.1, b = doors[1] - 1.1;
      if (L.band) pane(a - .1, b + .1, y0 - .08, y1 + .08, L.band, 0);
      if (far) pane(a, b, y0, y1, GLASS); else { const n = Math.floor((b - a) / 1.75), w = (b - a) / n; for (let i = 0; i < n; i++) pane(a + i * w + .14, a + (i + 1) * w - .14, y0, y1, GLASS, 1, .006); }
    }
    for (const d of doors) {
      if (s === side) { pane(d - .66, d + .66, .02, 2.12, '#0c0d0f', 0, .008); for (const e of [-1, 1]) pane(d + e * .66 - .06, d + e * .66 + .06, .02, 2.16, '#d8d8d4', 0, .02); pane(d - .7, d + .7, 2.12, 2.2, '#d8d8d4', 0, .02); }
      else { pane(d - .66, d + .66, .02, 2.12, '#7d8289', 0, .008); pane(d - .45, d - .06, .95, 1.85, GLASS, 1, .016); pane(d + .06, d + .45, .95, 1.85, GLASS, 1, .016); }
    }
  }
  // the locomotive's pantograph, folded on the roof but one arm up to the wire
  if (loco || (kind === 'cab' && !far)) { const y = L.top, x = kind === 'cab' ? -len / 2 + 6 : -len / 4; S.box(x - .9, x + .9, y, y + .12, -.7, .7, '#55595e'); if (loco) { for (let i = 0; i < 8; i++) S.box(x - .6 + i * .16, x - .4 + i * .16, y + .12 + i * .13, y + .24 + i * .13, -.05, .05, '#33363a'); S.box(x + .6, x + .8, y + 1.12, y + 1.2, -.85, .85, '#33363a'); } }
  return S;
}

// The two floors of a double-deck coach (metres over the vestibule): at each end a stair on one side of the gangway goes
// up to the upper saloon, and beside it one walks on into the lower one. `end` is |x| of the upper floor's edge.
export const DECK = { up: 2.02, low: 1.92, top: 3.88, run: 3 };
export const deckOf = (L, len) => L.rows.length > 1 ? { ...DECK, foot: len / 2 - 2.1 - .8, end: len / 2 - 2.1 - .8 - DECK.run } : null;

// a coach one can walk into: the same outside, but hollow, with seats. `doors` open on side `side`
export function openCoach(L, len, side, drop = .36) {
  const out = new Shape(), inn = new Shape(), x0 = -len / 2 + .3, x1 = len / 2 - .3, W = L.w / 2, doors = doorsAt(len), D = .66, deck = deckOf(L, len), ceil = deck ? deck.top : 2.45, iw = W - .12;
  const ys = [...new Set([...levels(L), ...(deck ? [DECK.low, DECK.up] : [])])].sort((a, b) => a - b);
  const holes = s => { const h = []; if (s === side) for (const d of doors) h.push([d - D, d + D, .0, 2.12]); else for (const d of doors) h.push([d - .45, d + .45, .95, 1.85]);
    for (const [y0, y1] of L.rows) { if (y0 > ceil - .5) continue; if (deck && y0 > 1.9) { const e = deck.end - .15, n = Math.floor(2 * e / 1.75), w = 2 * e / n; for (let i = 0; i < n; i++) h.push([-e + i * w + .12, -e + (i + 1) * w - .12, y0, y1]); continue; } const a = doors[0] + 1.1, b = doors[1] - 1.1, n = Math.floor((b - a) / 1.75), w = (b - a) / n; for (let i = 0; i < n; i++) h.push([a + i * w + .14, a + (i + 1) * w - .14, Math.max(y0, .75), Math.min(y1, deck ? 1.5 : 2.15)]); } return h; };
  for (const s of [-1, 1]) {
    const hs = holes(s), xs = [...new Set([x0, x1, ...hs.flatMap(h => [h[0], h[1]])])].sort((a, b) => a - b);
    const ye = [...new Set([...ys, ...hs.flatMap(h => [h[2], h[3]]), ceil])].sort((a, b) => a - b);
    const quad = (S, a, b, y0, y1, z0, z1, col, lot = 0, flip = false) => { const p = [a, y0, s * z0], q = [b, y0, s * z0], r = [b, y1, s * z1], t = [a, y1, s * z1]; (s > 0) !== flip ? S.quad(p, q, r, t, col, lot) : S.quad(q, p, t, r, col, lot); };
    for (let i = 1; i < xs.length; i++) for (let j = 1; j < ye.length; j++) {
      const a = xs[i - 1], b = xs[i], y0 = ye[j - 1], y1 = ye[j], xm = (a + b) / 2, ym = (y0 + y1) / 2, hole = hs.find(h => xm > h[0] && xm < h[1] && ym > h[2] && ym < h[3]);
      if (!hole) { quad(out, a, b, y0, y1, half(L, y0), half(L, y1), colorAt(L, ym)); if (y1 <= ceil) quad(inn, a, b, y0, y1, Math.min(iw, half(L, y0) - .1), Math.min(iw, half(L, y1) - .1), ym < .9 || deck && ym > deck.up && ym < deck.up + .3 ? '#8b8f95' : '#e9e7e0', 0, true); }
      else if (!(s === side && Math.abs(Math.abs(xm) - Math.abs(doors[0])) < D + .01)) quad(out, a, b, y0, y1, W, W, '#9fc4d4', 1);
    }
    // upper windows of a coach whose upper floor is not fitted out, painted outside
    for (const [y0, y1] of L.rows) if (!deck && y0 > ceil - .5) for (let x = doors[0] + 1.3; x < doors[1] - 2.6; x += 1.75) quad(out, x, x + 1.45, y0, y1, half(L, y0) + .012, half(L, y1) + .012, GLASS);
    // the frames of the open doors
    if (s === side) for (const d of doors) { for (const e of [-1, 1]) out.box(d + e * D - .05, d + e * D + .05, 0, 2.16, s * W - .03, s * W + .03, '#e8c22a'); out.box(d - D, d + D, -.14, 0, s > 0 ? W - .1 : -W - .12, s > 0 ? W + .12 : -W + .1, '#8b9096'); }
  }
  for (let j = 1; j < ys.length; j++) if (ys[j - 1] >= L.top - .76) for (const s of [-1, 1]) { /* the curve above is part of the sides already */ }
  out.quad([x0, L.top, half(L, L.top)], [x1, L.top, half(L, L.top)], [x1, L.top, -half(L, L.top)], [x0, L.top, -half(L, L.top)], L.roof);
  out.box(x0, x1, -.12, -.02, -W, W, '#24262a');
  for (const x of [x0, x1]) { for (let j = 1; j < ys.length; j++) { const a = half(L, ys[j - 1]), b = half(L, ys[j]); if (x === x0) out.quad([x, ys[j - 1], -a], [x, ys[j - 1], a], [x, ys[j], b], [x, ys[j], -b], colorAt(L, ys[j - 1] + .01)); else out.quad([x, ys[j - 1], a], [x, ys[j - 1], -a], [x, ys[j], -b], [x, ys[j], b], colorAt(L, ys[j - 1] + .01)); }
    const i = x === x0 ? x + .02 : x - .02; inn.box(i - .01, i + .01, 0, deck ? DECK.low : ceil, -iw, iw, '#cfd1cc'); if (deck) inn.box(i - .01, i + .01, DECK.low, 3.2, -iw, iw, '#cfd1cc'); inn.box(i - .03, i + .03, 0, 2.1, -.5, .5, '#56606a'); }
  out.box(-len / 2, x0, .05, 2.5, -.75, .75, DARK); out.box(x1, len / 2, .05, 2.5, -.75, .75, DARK);
  for (const x of [-len / 2 + 3.6, len / 2 - 3.6]) { out.box(x - 1.7, x + 1.7, .42 - drop, -.12, -1.02, 1.02, '#1d1e21'); for (const dx of [-1.15, 1.15]) for (const s of [-.75, .75]) out.box(x + dx - .4, x + dx + .4, -drop, -drop + .85, s - .09, s + .09, '#2c2d30'); }
  // inside: floor, ceiling with its lamps, seats in pairs either side of the aisle, racks
  inn.box(x0, x1, -.02, 0, -iw, iw, '#54585f');
  const seats = [], lamps = (a, b, y) => { for (let x = a + 1; x < b - 2; x += 3) inn.box(x, x + 1.6, y - .02, y - .005, -.14, .14, '#fffbe8'); };
  const bays = (a, b, y) => { for (let x = a, i = 0; x < b; x += 1.15, i++) {
    const f = i % 2 ? -1 : 1;                                  // facing each other, table-less bays
    for (const s of [-1, 1]) for (const k of [0, 1]) { const z = s * (iw - .26 - k * .5);
      inn.box(x - .25, x + .25, y + .4, y + .5, z - .23, z + .23, L.seat); inn.box(x - f * .27 - .06, x - f * .27 + .06, y + .45, y + 1.22, z - .23, z + .23, L.seat); inn.box(x - f * .27 - .07, x - f * .27 + .07, y + 1.02, y + 1.2, z - .14, z + .14, '#e8e6df'); inn.box(x - .08, x + .08, y, y + .4, z - .06, z + .06, '#3a3d42');
      seats.push({ x, z, f, y }); } } };
  if (!deck) {
    const hw = half(L, ceil) - .1; inn.quad([x0, ceil, -hw], [x1, ceil, -hw], [x1, ceil, hw], [x0, ceil, hw], '#dcdbd4'); lamps(x0, x1, ceil);
    bays(doors[0] + 1.7, doors[1] - 1.2, 0);
    for (const s of [-1, 1]) inn.box(doors[0] + 1.2, doors[1] - 1.2, 1.9, 1.94, s > 0 ? iw - .4 : -iw, s > 0 ? iw : -iw + .4, '#b9bcbf');
  } else {
    const { up, low, end, foot, run, top } = deck, hw = half(L, top) - .1;
    // the upper floor, which is the lower saloon's ceiling, and the roof over it
    inn.box(-end, end, low, up, -iw, iw, '#6a6e76'); lamps(-end, end, low); lamps(-end, end, top);
    inn.quad([-end - 1.2, top, -hw], [end + 1.2, top, -hw], [end + 1.2, top, hw], [-end - 1.2, top, hw], '#dcdbd4');
    const q = -side, zs = (a, b) => q > 0 ? [a, b] : [-b, -a];      // the stair is across the gangway from the doors
    for (const s of [-1, 1]) {
      // ceiling of the vestibules, past the head of the stair
      inn.box(s > 0 ? end + 1.2 : x0, s > 0 ? x1 : -end - 1.2, 2.6, 2.63, -iw, iw, '#dcdbd4'); inn.box(s * (end + 1.2) - .02, s * (end + 1.2) + .02, 2.6, top, -iw, iw, '#e9e7e0');
      // the wall the stair climbs along: whatever the body outside leaves open there is closed from within
      inn.box(s > 0 ? end - .3 : -foot - .1, s > 0 ? foot + .1 : -end + .3, -.02, 2.6, ...zs(iw - .02, iw + .02), '#e9e7e0');
      // the stair: treads, the wall between it and the way to the lower saloon, its handrail
      for (let i = 0; i < 9; i++) { const a = s * (foot - run * i / 9), b = s * (foot - run * (i + 1) / 9), y = up * (i + 1) / 9, l = Math.min(a, b), r = Math.max(a, b);
        inn.box(l, r, y - .1, y, ...zs(.04, iw), '#8b8f95'); inn.box(s > 0 ? r - .05 : l, s > 0 ? r : l + .05, y - .04, y + .005, ...zs(.04, iw), '#e8c22a');
        inn.box(l, r, 0, Math.min(low, y - .1), -.03, .03, '#cfd1cc');
        inn.quad([a, y - up / 9, q * .04], [a, y - up / 9, q * iw], [a, y - .1, q * iw], [a, y - .1, q * .04], '#73777f'); if (i % 3 === 1) inn.box((l + r) / 2 - .02, (l + r) / 2 + .02, y - .1, y + .86, -.02, .02, '#8b9096'); }
      // one sloping handrail and the string under the treads
      for (const [h0, h1, col] of [[.86, .93, '#e8c22a'], [-.3, -.02, '#8b9096']]) inn.quad([s * foot, h0, 0], [s * end, up + h0, 0], [s * end, up + h1, 0], [s * foot, h1, 0], col);
      // the rail where the upper floor stops over the gangway
      const e = s * (end - .02); inn.box(e - .025, e + .025, up + .9, up + .97, ...zs(-iw, 0), '#e8c22a'); inn.box(e - .012, e + .012, up + .15, up + .85, ...zs(-iw, -.04), '#9fc4d4'); for (const z of [q * (-iw + .03), q * -iw / 2, q * -.02]) inn.box(e - .025, e + .025, up, up + .9, z - .02, z + .02, '#8b9096');
    }
    const last = end - 1.5; for (const y of [0, up]) bays(-last, last, y);
  }
  const xs = seats.map(q => q.x), rows = [Math.min(...xs) - .35, Math.max(...xs) + .35];
  return { out, inn, seats, doors, rows, aisle: iw - 1.0, iw, deck };
}
