// Geometry and light of the inside of San Petronio. Everything is described in church coordinates: u across (0 = left
// corner of the front, seen from outside), y above the church floor, d into the church. The light (from the windows by
// day, from the lamps by night) is worked out once per vertex, so the room costs no shader lights, never burns out under
// the strong sun of the city and casts nothing on the rest of the map.
import * as THREE from 'three';

export const M = 31.93;                       // axis of the church
export const D0 = 1.4, BAY = 18.4;            // inner face of the front, nave bay (six of them: the real ones are ~19 m square)
export const pierD = k => D0 + k * BAY;
export const NAVE = 9.6, LINE = 18.9, BACK = 29.6;   // half widths: nave piers, chapel fronts, chapel back walls
export const H = { cap: 12.4, spring: 15, arcade: 27.4, cap2: 27.6, nave: 29.6, naveRise: 12.4, aisleRise: 13, chapel: 11.8, chapelTop: 17.8 };

const cc = new Map();
export const rgb = h => { let c = cc.get(h); if (!c) { const k = new THREE.Color(h); cc.set(h, c = [k.r, k.g, k.b]); } return c; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// A pointed profile: 1 at the crown (x = 0), 0 at the springing (x = ±1)
const R = 1.28;
export const prof = x => Math.sqrt(Math.max(0, R * R - (Math.min(1, Math.abs(x)) + R - 1) ** 2)) / Math.sqrt(2 * R - 1);
// A two-centred arch in metres: height above the springing at distance x from the axis
export const arch = (x, half, rise) => { const r = (half * half + rise * rise) / (2 * half), a = Math.abs(x) + r - half; return Math.abs(x) >= half ? 0 : Math.sqrt(Math.max(0, r * r - a * a)); };

const FEET = .5;      // height of the extra row at the foot of a wall
export class Mesher {
  constructor() { this.b = new Map(); this.flames = []; }      // flames: [u, y, d, kind] of those that light the room at night
  bucket(name) { let q = this.b.get(name); if (!q) this.b.set(name, q = { pos: [], nor: [], uv: [], col: [], idx: [] }); return q; }
  vert(q, p, n, c, t) { q.pos.push(p[0], p[1], p[2]); q.nor.push(n[0], n[1], n[2]); q.col.push(c[0], c[1], c[2]); q.uv.push(t[0], t[1]); return q.pos.length / 3 - 1; }
  // metres across the face, so that brick courses and grain keep their size
  auto(p, n) { const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]); return ay > ax && ay > az ? [p[0], p[2]] : ax > az ? [p[2], p[1]] : [p[0], p[1]]; }
  tri(mat, a, b, c, col, n = null, uv = null) {
    const q = this.bucket(mat), k = typeof col === 'string' ? rgb(col) : col, nn = n || norm(cross(sub(b, a), sub(c, a))), i = q.pos.length / 3;
    [a, b, c].forEach((p, j) => this.vert(q, p, nn, k, uv ? uv[j] : this.auto(p, nn))); q.idx.push(i, i + 1, i + 2);
  }
  quad(mat, a, b, c, d, col, n = null, uv = null) {
    const q = this.bucket(mat), k = typeof col === 'string' ? rgb(col) : col, nn = n || norm(cross(sub(b, a), sub(d, a))), i = q.pos.length / 3;
    [a, b, c, d].forEach((p, j) => this.vert(q, p, nn, k, uv ? uv[j] : this.auto(p, nn))); q.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // A surface f(s, t) over 0..1 x 0..1, cut finely enough for the baked light to shade it
  surf(mat, ns, nt, f, col, nf, uvf = null) {
    const q = this.bucket(mat), k = typeof col === 'string' ? rgb(col) : col, base = q.pos.length / 3;
    for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) { const s = i / ns, t = j / nt, p = f(s, t), n = typeof nf === 'function' ? nf(s, t, p) : nf; this.vert(q, p, n, k, uvf ? uvf(s, t, p) : this.auto(p, n)); }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const a = base + j * (ns + 1) + i, b = a + ns + 1; q.idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  // A flat rectangle: origin, the two edges, the normal
  rect(mat, o, ex, ey, col, n, step = 2.2, uv = null) {
    const lx = Math.hypot(...ex), ly = Math.hypot(...ey), ns = Math.max(1, Math.ceil(lx / step)), nt = Math.max(1, Math.ceil(ly / step));
    // a wall standing on the floor gets a row of vertices just above it, so that the shade of the join stays at its foot
    const feet = Math.abs(o[1]) < .05 && ey[1] >= 3 && !ex[1], rows = feet ? nt + 1 : nt, k = FEET / ly;
    const up = t => { if (!feet) return t; const j = Math.round(t * rows); return j ? k + (1 - k) * (j - 1) / nt : 0; };
    this.surf(mat, ns, rows, (s, t) => { const v = up(t); return [o[0] + ex[0] * s + ey[0] * v, o[1] + ex[1] * s + ey[1] * v, o[2] + ex[2] * s + ey[2] * v]; }, col, n, uv && ((s, t) => [uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * up(t)]));
  }
  // A box [u0,u1] x [y0,y1] x [d0,d1]; faces: which of -u +u -y +y -d +d are drawn
  box(mat, u0, u1, y0, y1, d0, d1, col, { skip = '', step = 2.5 } = {}) {
    const du = u1 - u0, dy = y1 - y0, dd = d1 - d0;
    if (!skip.includes('l')) this.rect(mat, [u0, y0, d0], [0, 0, dd], [0, dy, 0], col, [-1, 0, 0], step);
    if (!skip.includes('r')) this.rect(mat, [u1, y0, d0], [0, 0, dd], [0, dy, 0], col, [1, 0, 0], step);
    if (!skip.includes('b')) this.rect(mat, [u0, y0, d0], [du, 0, 0], [0, 0, dd], col, [0, -1, 0], step);
    if (!skip.includes('t')) this.rect(mat, [u0, y1, d0], [du, 0, 0], [0, 0, dd], col, [0, 1, 0], step);
    if (!skip.includes('f')) this.rect(mat, [u0, y0, d0], [du, 0, 0], [0, dy, 0], col, [0, 0, -1], step);
    if (!skip.includes('k')) this.rect(mat, [u0, y0, d1], [du, 0, 0], [0, dy, 0], col, [0, 0, 1], step);
  }
  // Extrudes a closed plan section [[x, z]...] through rows [scale, y], around (u, d); ry turns it
  extrude(mat, u, d, section, rows, col, { ry = 0, cap = false } = {}) {
    const n = section.length, c = Math.cos(ry), s = Math.sin(ry), P = section.map(([x, z]) => [x * c - z * s, x * s + z * c]);
    for (let j = 1; j < rows.length; j++) { const [k0, y0, c1] = rows[j - 1], [k1, y1] = rows[j];
      for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n];
        let nx = b[1] - a[1], nz = a[0] - b[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * (a[0] + b[0]) + nz * (a[1] + b[1]) < 0) { nx = -nx; nz = -nz; }
        const r = Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ny = -(k1 - k0) * r, dy = y1 - y0, m = Math.hypot(dy, ny) || 1, nr = [nx * Math.abs(dy) / m, ny / m * Math.sign(dy || 1), nz * Math.abs(dy) / m];
        const nrm = Math.abs(dy) < 1e-4 ? [0, k1 > k0 ? -1 : 1, 0] : nr;
        this.quad(mat, [u + a[0] * k0, y0, d + a[1] * k0], [u + b[0] * k0, y0, d + b[1] * k0], [u + b[0] * k1, y1, d + b[1] * k1], [u + a[0] * k1, y1, d + a[1] * k1], c1 || col, nrm);
      } }
    if (cap) { const [k, y] = rows[rows.length - 1]; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; this.tri(mat, [u, y, d], [u + a[0] * k, y, d + a[1] * k], [u + b[0] * k, y, d + b[1] * k], col, [0, 1, 0]); } }
  }
  // Solid of revolution: rows [radius, y]
  lathe(mat, u, d, rows, col, n = 10, sq = 1) { if (n > 5) n = Math.max(4, Math.round(n * .6)); const sec = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.cos(a), Math.sin(a) * sq]; }); this.extrude(mat, u, d, sec, rows, col); }
  ball(mat, u, y, d, r, col, n = 8) { const rows = []; for (let i = 0; i <= 4; i++) { const a = (i / 4 - .5) * Math.PI; rows.push([Math.max(.001, r * Math.cos(a)), y + r * Math.sin(a)]); } this.lathe(mat, u, d, rows, col, n); }
  // A rod between two points
  rod(mat, a, b, r0, r1, col, n = 6) {
    const D = norm(sub(b, a)), s = Math.abs(D[1]) > .9 ? [1, 0, 0] : [0, 1, 0], X = norm(cross(D, s)), Y = cross(D, X);
    for (let i = 0; i < n; i++) { const t0 = i / n * 6.2832, t1 = (i + 1) / n * 6.2832, e = t => [X[0] * Math.cos(t) + Y[0] * Math.sin(t), X[1] * Math.cos(t) + Y[1] * Math.sin(t), X[2] * Math.cos(t) + Y[2] * Math.sin(t)], p = e(t0), q = e(t1), at = (o, v, r) => [o[0] + v[0] * r, o[1] + v[1] * r, o[2] + v[2] * r];
      this.quad(mat, at(a, p, r0), at(a, q, r0), at(b, q, r1), at(b, p, r1), col, e((t0 + t1) / 2)); }
  }
  // A moulding (rib, archivolt) following a line of points: width w across, depth h towards `down`
  rib(mat, pts, w, h, col, down) {
    const n = pts.length, F = pts.map((p, i) => { const t = norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), dn = typeof down === 'function' ? down(p, t) : down; const side = norm(cross(t, dn)), out = norm(cross(side, t)), s = out[0] * dn[0] + out[1] * dn[1] + out[2] * dn[2] < 0 ? -1 : 1, o = [out[0] * s, out[1] * s, out[2] * s];
      const at = (a, b) => [p[0] + side[0] * a + o[0] * b, p[1] + side[1] * a + o[1] * b, p[2] + side[2] * a + o[2] * b];
      return { v: [at(-w / 2, 0), at(-w * .3, h), at(w * .3, h), at(w / 2, 0)], n: [[-side[0], -side[1], -side[2]], o, side] }; });
    for (let i = 1; i < n; i++) for (let k = 0; k < 3; k++) this.quad(mat, F[i - 1].v[k], F[i - 1].v[k + 1], F[i].v[k + 1], F[i].v[k], col, F[i].n[k]);
  }
  // A wall in a vertical plane, between two curves, with openings. at(x, y) -> point; lo(x), hi(x) give the edges; holes: x -> [y0, y1] | null
  band(mat, at, x0, x1, lo, hi, col, n, holes = [], { dx = 1.9, dy = 5 } = {}) {
    const xs = [x0, x1]; for (let x = x0 + dx; x < x1 - .05; x += dx) xs.push(x);
    for (const h of holes) { for (let i = 0; i <= 16; i++) xs.push(h.x - h.half * Math.cos(i / 16 * Math.PI)); }
    const X = [...new Set(xs.filter(x => x >= x0 && x <= x1).map(x => +x.toFixed(4)))].sort((a, b) => a - b);
    const sorted = holes.slice().sort((a, b) => a.y - b.y);
    const edges = (x, k) => { const a = k === 0 ? lo(x) : Math.min(hi(x), Math.max(lo(x), sorted[k - 1].top(x))), b = k === sorted.length ? hi(x) : Math.min(hi(x), Math.max(lo(x), sorted[k].bottom(x))); return [a, Math.max(a, b)]; };
    for (let k = 0; k <= sorted.length; k++) { let rows = 1, feet = false; for (const x of X) { const [a, b] = edges(x, k); rows = Math.max(rows, Math.ceil((b - a) / dy)); if (Math.abs(a) < .05 && b > 3) feet = true; }
      const nt = feet ? rows + 1 : rows;
      this.surf(mat, X.length - 1, nt, (s, t) => { const x = X[Math.round(s * (X.length - 1))], [a, b] = edges(x, k), j = Math.round(t * nt);
        if (!feet) return at(x, a + (b - a) * t);
        const low = Math.min(b, a + FEET); return at(x, j ? low + (b - low) * (j - 1) / rows : a); }, col, n); }
  }
}
// openings for band(): round, or with a pointed head (sill y0, springing ys, crown y1)
export const round = (x, y, r) => ({ x, y, half: r, bottom: v => Math.abs(v - x) < r ? y - Math.sqrt(r * r - (v - x) ** 2) : y, top: v => Math.abs(v - x) < r ? y + Math.sqrt(r * r - (v - x) ** 2) : y });
export const lancet = (x, half, y0, ys, y1) => ({ x, y: y0, half, ys, y1, bottom: v => y0, top: v => Math.abs(v - x) < half - 1e-3 ? ys + arch(v - x, half, y1 - ys) : y0 });

// ---- the light
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function lights(flames = []) {
  const day = [], night = [];
  const win = (u, y, d, nu, nd, area, c, range) => day.push([u, y, d, nu, nd, area, c[0], c[1], c[2], range * range]);
  const clear = [1.0, .97, .91], tint = [1.0, .93, .82];
  for (let k = 0; k < 6; k++) { const d = pierD(k) + BAY / 2;
    for (const s of [-1, 1]) { win(M + s * (NAVE - .4), 34.4, d, -s, 0, 17, clear, 48); if (k < 6) win(M + s * (LINE - .4), 22.4, d, -s, 0, 14, clear, 34); } }
  for (let k = 0; k < 11; k++) for (const s of [-1, 1]) win(M + s * (BACK - .5), 11.5, D0 + 9.2 * k + 4.6, -s, 0, 11, tint, 24);
  win(M, 33, D0 + .3, 0, 1, 34, clear, 55); win(M, 5, D0 + .6, 0, 1, 7, tint, 16);
  for (const s of [-1, 1]) { win(M + s * 8.6, 16, 115.5, -s, 0, 12, tint, 34); win(M + s * 4.5, 20, 119.6, -s * .5, -.86, 9, tint, 30); }
  const lamp = (u, y, d, i, range, c = [1, .72, .42]) => night.push([u, y, d, i, c[0], c[1], c[2], range * range]);
  // the night is lit by what is drawn alight: the lamp of each chapel, the candles of each altar taken together
  const groups = [];
  for (const [u, y, d, kind] of flames) {
    if (kind === 'lamp') { lamp(u, y, d, 4.2, 13, [1, .62, .34]); continue; }
    let g = groups.find(g => Math.hypot(g.u - u, g.d - d) < 4); if (!g) groups.push(g = { u, y, d, kind, n: 0, su: 0, sy: 0, sd: 0 });
    g.n++; g.su += u; g.sy += y; g.sd += d;
  }
  for (const g of groups) lamp(g.su / g.n, g.sy / g.n + .2, g.sd / g.n, g.kind === 'altar' ? 13 : 2.6, g.kind === 'altar' ? 30 : 10);
  lamp(M - 9.3, 1.4, pierD(2) - 4.9, 3, 10, [1, .6, .3]);      // the votive stands by the patron (lib/sanpetronio-props.js)
  // where nothing is drawn alight, only enough to read the shape of the vaults
  for (let k = 1; k < 6; k++) for (const s of [-1, 1]) lamp(M + s * (NAVE - 2.6), 9, pierD(k), 1.3, 22);
  lamp(M, 14, 112, 1.8, 30); lamp(M, 6, 4, 1.0, 18);
  return { day, night };
}
// Light arriving at a point of a surface; n is the side that is seen. By day it also leaves in `lean` how much of the
// side windows' light comes from the u-low side (+1) rather than the u-high one (-1)
let lean = 0;
function shade(L, p, n, out, night) {
  const [u, y, d] = p, down = Math.max(0, -n[1]), up = Math.max(0, n[1]);
  // Corners, feet of walls, the springing of the vaults and the depths of the chapels keep less of the sky
  const x = Math.abs(u - M), wall = up < .7;
  const foot = wall ? (.62 + .38 * smooth(0, 1.1, y)) * (.84 + .16 * smooth(0, 7, y)) : 1;
  let corner = 1;
  if (!wall && y < 2) { for (const q of [NAVE, LINE]) { const dz = Math.abs(((d - D0 + BAY / 2) % BAY + BAY) % BAY - BAY / 2), r = Math.hypot(x - q, dz); corner *= .62 + .38 * smooth(1.6, 4.6, r); } corner *= .72 + .28 * smooth(0, 3.5, BACK - x); }
  // where the vaults spring from their capitals the webs close into dark pockets
  const spring = x < NAVE + .4 ? H.nave : x < LINE + .4 ? H.spring : 12.2;
  const haunch = 1 - .30 * (1 - smooth(0, 4.5, Math.abs(y - spring)));
  // a chapel is lit by its own window, high in the back wall: what is far from it stays in the dark
  let chapel = 1;
  if (x > LINE + .4) { const dz = (((d - D0) % 9.2) + 9.2) % 9.2 - 4.6; chapel = .54 + .36 * (1 - smooth(3.5, 11, Math.hypot(x - (BACK - 2), y - 11.5, dz))); }
  const ao = foot * corner * haunch * chapel;
  if (night) {
    let r = .068, g = .070, b = .096;
    for (const l of L.night) { const dx = l[0] - u, dy = l[1] - y, dz = l[2] - d, q = dx * dx + dy * dy + dz * dz; if (q > l[7]) continue; const dist = Math.sqrt(q) || 1, cos = Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / dist) * .8 + .2, f = l[3] * cos / (q + 6) * (1 - q / l[7]); r += f * l[4]; g += f * l[5]; b += f * l[6]; }
    out[0] = r * ao; out[1] = g * ao; out[2] = b * ao; return out;
  }
  // skylight that has bounced about the white vaults, and the warm light given back by the red floor
  const amb = .45 + .03 * up + .10 * smooth(6, 30, y);
  let r = amb + .075 * down, g = amb + .050 * down, b = amb + .028 * down, low = 0, high = 0;
  for (const l of L.day) { const dx = l[0] - u, dy = l[1] - y, dz = l[2] - d, q = dx * dx + dy * dy + dz * dz; if (q > l[9]) continue; const dist = Math.sqrt(q) || 1;
    const cos = Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / dist) * .82 + .18, out_ = Math.max(0, -(dx * l[3] + dz * l[4]) / dist) * .85 + .15;
    // a chapel wall hides the windows of the other chapels
    const f = 2.5 * l[5] * cos * out_ / (q * 1.4 + l[5] * 2.2) * (1 - q / l[9]); r += f * l[6]; g += f * l[7]; b += f * l[8];
    // (for the lean only a window the surface looks at, from in front of it, counts: not the light that wraps round)
    if (dx * n[0] + dy * n[1] + dz * n[2] > 0 && dx * l[3] < 0) { if (l[3] === 1) low += f; else if (l[3] === -1) high += f; } }
  lean = (low - high) / (low + high + .008);
  out[0] = r * ao; out[1] = g * ao; out[2] = b * ao; return out;
}
// soft shoulder: nothing in the room ever reaches flat white
const knee = v => v < .68 ? v : .68 + .27 * (1 - Math.exp(-(v - .68) / .35));
const RAW = new Set(['glass', 'flame', 'spot']);            // things that are light themselves

// The one material: baked colour by day, the lamps by night. uDay tints the daylight with the hour, and uSun throws the
// shapes of the windows on whatever the sun reaches through them (lib/interior-light.js). The place in the church is
// taken from the world (uPlan: corner and u axis, uBase: floor), so pieces broken off and moved are lit where they are.
export function makeMaterial(uniforms, sky, map, { opacity = 1, alphaTest = 0, emissive = 0, side = THREE.DoubleSide, floor = false } = {}) {
  const m = new THREE.MeshBasicMaterial({ map, vertexColors: true, side, toneMapped: false, alphaTest, transparent: opacity < 1, opacity });
  const sun = !emissive && !!sky.glsl, shade = sun && floor && !!sky.contact;      // floor: takes the contact shade (lib/rooms.js)
  m.onBeforeCompile = function (s) {
    THREE.Material.prototype.onBeforeCompile.call(this, s);
    s.uniforms.uNight = uniforms.uNight; s.uniforms.uDay = sky.uDay; s.uniforms.uGlass = sky.uGlass;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aNight; uniform float uNight; uniform vec3 uDay, uGlass;' + (sun ? ' attribute float aSide; uniform vec3 uSide;' : ''))
      .replace('#include <color_vertex>', `#include <color_vertex>\nvColor.rgb *= ${emissive ? 'uGlass' : 'mix(uDay, aNight, uNight)'};${sun ? '\nvColor.rgb *= 1. + aSide*uSide;' : ''}`);
    if (!sun) return;
    s.uniforms.uSun = sky.uSun; s.uniforms.uPlan = sky.uPlan; s.uniforms.uBase = sky.uBase; s.uniforms.uSide = sky.uSide;
    s.vertexShader = 'varying vec3 vChurch;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 cw = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  cw = instanceMatrix*cw;
#endif
  vChurch = (modelMatrix*cw).xyz; }`);
    if (shade) { Object.assign(s.uniforms, sky.contact);
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `if (roomO.w > 0.) {
  vec2 t = (vChurch.xz - roomO.xy)*roomO.z + .5; float h = vChurch.y - uBase;
  if (h > -.2 && h < 1.4 && t.x > 0. && t.x < 1. && t.y > 0. && t.y < 1. && normalize(cross(dFdx(vChurch), dFdy(vChurch))).y > .6)
    outgoingLight *= 1. - roomO.w*(1. - textureLod(roomOcc, t, 0.).r);
}
#include <opaque_fragment>`); }
    s.fragmentShader = 'uniform vec4 uSun, uPlan; uniform float uBase; varying vec3 vChurch;\n' + (shade ? 'uniform vec4 roomO; uniform sampler2D roomOcc;\n' : '') + sky.glsl + s.fragmentShader.replace('#include <opaque_fragment>', `if (uSun.w > 0.) {
  vec3 sn = normalize(cross(dFdx(vChurch), dFdy(vChurch)));
  float facing = dot(vec3(dot(sn.xz, uPlan.zw), sn.y, sn.x*uPlan.w - sn.z*uPlan.z), uSun.xyz);
  if (facing > .02) {
    vec2 o = vChurch.xz - uPlan.xy;
    vec4 q = sunThrough(vec3(dot(o, uPlan.zw), vChurch.y - uBase, o.x*uPlan.w - o.y*uPlan.z), uSun.xyz);
    float k = uSun.w*q.a*min(1., .25 + facing*1.5);
    outgoingLight = mix(outgoingLight, min(outgoingLight*(1. + q.rgb*1.9) + q.rgb*.10, vec3(1.)), k);
  }
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'sanpetronio' + emissive + (map ? 'm' : '') + alphaTest + (sun ? 's' : '') + (shade ? 'f' : '');
  return m;
}
// Turns the buckets into meshes. Church (u, y, d) becomes group coordinates (u, y, -d); the long buckets are cut in three
// along the nave so that what is behind the viewer is not drawn.
export { lights };
export function finish(mesher, materials, group, { chunk = true, light = true } = {}) {
  const L = lights(mesher.flames), meshes = [], day = [0, 0, 0], night = [0, 0, 0];
  for (const [name, q] of mesher.b) {
    const nv = q.pos.length / 3, col = new Float32Array(nv * 3), an = new Float32Array(nv * 3), lit = new Float32Array(nv), raw = RAW.has(name);
    for (let i = 0; i < nv; i++) {
      const p = [q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2]], n = [q.nor[i * 3], q.nor[i * 3 + 1], q.nor[i * 3 + 2]];
      if (raw || !light) { for (let k = 0; k < 3; k++) { col[i * 3 + k] = q.col[i * 3 + k]; an[i * 3 + k] = raw ? 1 : .42; } continue; }
      shade(L, p, n, day, false); lit[i] = lean; shade(L, p, n, night, true);
      for (let k = 0; k < 3; k++) { const a = q.col[i * 3 + k], v = knee(a * day[k]); col[i * 3 + k] = v; an[i * 3 + k] = Math.min(2.5, knee(a * night[k]) / Math.max(.004, v)); }
    }
    const parts = [[], [], []];
    for (let i = 0; i < q.idx.length; i += 3) { const d = (q.pos[q.idx[i] * 3 + 2] + q.pos[q.idx[i + 1] * 3 + 2] + q.pos[q.idx[i + 2] * 3 + 2]) / 3; parts[!chunk || q.idx.length < 9000 ? 0 : d < 44 ? 0 : d < 84 ? 1 : 2].push(q.idx[i], q.idx[i + 1], q.idx[i + 2]); }
    for (const idx of parts) { if (!idx.length) continue;
      const map = new Map(), order = [], ix = idx.map(i => { let j = map.get(i); if (j === undefined) { map.set(i, j = order.length); order.push(i); } return j; });
      const pick = (src, size, f) => { const a = new Float32Array(order.length * size); order.forEach((i, j) => { for (let k = 0; k < size; k++) a[j * size + k] = src[i * size + k]; if (f) a[j * size + 2] *= -1; }); return new THREE.BufferAttribute(a, size); };
      const g = new THREE.BufferGeometry(); g.setAttribute('position', pick(q.pos, 3, true)); g.setAttribute('normal', pick(q.nor, 3, true)); g.setAttribute('uv', pick(q.uv, 2)); g.setAttribute('color', pick(col, 3)); g.setAttribute('aNight', pick(an, 3)); g.setAttribute('aSide', pick(lit, 1)); g.setIndex(ix);
      const m = new THREE.Mesh(g, materials[name] || materials.plain); m.name = 'sp-' + name; m.matrixAutoUpdate = false; group.add(m); meshes.push(m);
    }
  }
  return meshes;
}
// Light on a single spot, for instanced furniture
export function lightAt(u, y, d) { const L = lightAt.L ||= lights(), day = shade(L, [u, y, d], [0, 1, 0], [0, 0, 0], false); return day.map(v => Math.min(1.15, v * 1.15)); }
