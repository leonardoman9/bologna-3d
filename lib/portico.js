// Walkable porticoes: dimensions shared by collisions (lib/geo.js) and drawing, and the geometry itself.
// The plan in b.gf comes from tools/build-city.mjs (see lib/portico-plan.js):
//   g solid ground polygons, f portico floors, q passage floors, d depth
//   o openings [ring, edge, from, to, type]: 1 arcade, 2 open end of a portico, 3 mouth of a passage, 4 nothing there (runs on next door)
//   i walls [x0, z0, x1, z1, type] with the walkable side on the left: 0 inner wall, 1 side of a passage, 2 closed end, 3 only above a passage
import * as THREE from 'three';
export const BAY = 3.7, PIER = .36, SETBACK = .3;
export function heights(b) {
  const porch = b.w.some(w => w.includes('1')), gate = b.k === 'gate' && !b.gf?.low, T = gate ? Math.max(4, b.h - 1.5) : Math.min(porch ? 5 : 3.9, b.h - .5);
  return { porch, T, C: T - .22, crown: T - .62, P: gate ? Math.min(6.2, T - .8) : Math.min(3.65, T - .3) };
}
const seedOf = (b, k) => (b.r * k) % 1;
export function styleOf(b) {                 // arches in the old town, mostly plain beams on square pillars in modern blocks
  if (b.gf?.look === 'scuderia') return { arch: true, column: 0, vault: true, rad: .25, look: true };     // the Scuderie Bentivoglio: see layers/scuderia.js
  if (b.gf?.style) return b.gf.style === 'arch' ? { arch: true, column: 1, vault: true, rad: .27 } : { arch: false, column: 1, vault: false, rad: .25 };     // set by tools/patch-moline.mjs
  const s = seedOf(b, 71), old = b.st === 0 || b.st > 3;
  return { arch: old || s < .25, column: old ? (s < .62 ? 0 : 1) : 1, vault: old ? seedOf(b, 53) < .62 : false, rad: old && s < .62 ? .23 + s * .08 : .27 };
}
export const baysOf = len => Math.max(1, Math.round(len / BAY));
// Every free-standing support of a building as [x, z, radius]
export function supports(b) {
  const out = [], st = styleOf(b);
  for (const [ri, i, u0, u1, t] of b.gf.o) { if (t !== 1) continue;
    const r = b.p[ri], a = r[i], c = r[(i + 1) % r.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L, n = baysOf(u1 - u0), w = (u1 - u0) / n;
    const at = (u, rad) => out.push([a[0] + ux * u - uz * SETBACK, a[1] + uz * u + ux * SETBACK, rad]);
    at(u0 + PIER / 2, .27); at(u1 - PIER / 2, .27); for (let k = 1; k < n; k++) at(u0 + w * k, st.rad + .03); }
  return out;
}

// ---- drawing. A frame is a wall seen from outside: u runs along it, v goes into the building
class Frame {
  constructor(a, c) { this.a = a; this.L = Math.hypot(c[0] - a[0], c[1] - a[1]); this.u = [(c[0] - a[0]) / this.L, (c[1] - a[1]) / this.L]; this.v = [-this.u[1], this.u[0]]; }
  x(u, v) { return this.a[0] + this.u[0] * u + this.v[0] * v; } z(u, v) { return this.a[1] + this.u[1] * u + this.v[1] * v; }
}
const vtx = (B, F, u, v, y, nu, nv, ny, c, s, t, i0, i1, i2, i3) => { B.pos.push(F.x(u, v), y, F.z(u, v)); B.nor.push(F.u[0] * nu + F.v[0] * nv, ny, F.u[1] * nu + F.v[1] * nv); B.col.push(c.r, c.g, c.b); B.uv.push(s, t); B.info.push(i0, i1, i2, i3); return B.pos.length / 3 - 1; };
// Four corners in order around the face, front side given by the normal; flips the winding when needed
function quad(B, F, q, nu, nv, ny, c, kind, glow, uvs, H = 0, w = 1) {
  const k = q.map((p, j) => vtx(B, F, p[0], p[1], p[2], nu, nv, ny, c, uvs ? uvs[j][0] : p[0] + p[1], uvs ? uvs[j][1] : p[2] + (ny ? p[1] : 0), H, kind, glow, w));
  // (u, y, v) is a right-handed frame
  const e = (i, j) => [q[j][0] - q[i][0], q[j][2] - q[i][2], q[j][1] - q[i][1]], [x1, y1, z1] = e(0, 1), [x2, y2, z2] = e(0, 2);
  const d = (y1 * z2 - z1 * y2) * nu + (z1 * x2 - x1 * z2) * ny + (x1 * y2 - y1 * x2) * nv;
  d > 0 ? B.idx.push(k[0], k[1], k[2], k[0], k[2], k[3]) : B.idx.push(k[0], k[2], k[1], k[0], k[3], k[2]);
}
export function boxAt(B, F, u0, u1, v0, v1, y0, y1, c, kind = 7, glow = 0, bottom = false) {
  quad(B, F, [[u0, v0, y0], [u1, v0, y0], [u1, v0, y1], [u0, v0, y1]], 0, -1, 0, c, kind, glow); quad(B, F, [[u0, v1, y0], [u1, v1, y0], [u1, v1, y1], [u0, v1, y1]], 0, 1, 0, c, kind, glow);
  quad(B, F, [[u0, v0, y0], [u0, v1, y0], [u0, v1, y1], [u0, v0, y1]], -1, 0, 0, c, kind, glow); quad(B, F, [[u1, v0, y0], [u1, v1, y0], [u1, v1, y1], [u1, v0, y1]], 1, 0, 0, c, kind, glow);
  quad(B, F, [[u0, v0, y1], [u1, v0, y1], [u1, v1, y1], [u0, v1, y1]], 0, 0, 1, c, kind, glow); if (bottom) quad(B, F, [[u0, v0, y0], [u1, v0, y0], [u1, v1, y0], [u0, v1, y0]], 0, 0, -1, c, kind, glow);
}
const STEPS = 14;
// A slab of wall with one arched hole: [u0, u1] is the slab, [h0, h1] the hole, v0..v1 its thickness
function archSlab(B, F, u0, u1, h0, h1, v0, v1, spring, rise, top, cf, cb, ci, kind, y0 = null) {
  const xs = [], ys = []; for (let k = 0; k <= STEPS; k++) { const t = Math.PI * (1 - k / STEPS); xs.push((h0 + h1) / 2 + Math.cos(t) * (h1 - h0) / 2); ys.push(spring + Math.sin(t) * rise); }
  for (const [v, n, c] of [[v0, -1, cf], [v1, 1, cb]]) { const g = n > 0 ? .45 : 0;
    for (const [a, d] of [[u0, h0], [h1, u1]]) if (d - a > .02) quad(B, F, [[a, v, y0 ?? spring], [d, v, y0 ?? spring], [d, v, top], [a, v, top]], 0, n, 0, c, kind, g);
    for (let k = 0; k < STEPS; k++) quad(B, F, [[xs[k], v, ys[k]], [xs[k + 1], v, ys[k + 1]], [xs[k + 1], v, top], [xs[k], v, top]], 0, n, 0, c, kind, g); }
  for (let k = 0; k < STEPS; k++) { const t = Math.PI * (1 - (k + .5) / STEPS), l = Math.hypot(Math.cos(t) * rise, Math.sin(t) * (h1 - h0) / 2), nu = -Math.cos(t) * rise / l, ny = -Math.sin(t) * (h1 - h0) / 2 / l;
    quad(B, F, [[xs[k], v0, ys[k]], [xs[k + 1], v0, ys[k + 1]], [xs[k + 1], v1, ys[k + 1]], [xs[k], v1, ys[k]]], nu, 0, ny, ci, 7, .4); }
  if (y0 !== null) for (const [u, n] of [[h0, 1], [h1, -1]]) quad(B, F, [[u, v0, y0], [u, v1, y0], [u, v1, spring], [u, v0, spring]], n, 0, 0, ci, 7, .3);
}
function lathe(B, F, u, v, prof, c, kind, glow, n = 10) {      // turned stone: prof is [radius, height] from bottom to top
  for (let j = 1; j < prof.length; j++) { const [r0, y0] = prof[j - 1], [r1, y1] = prof[j], l = Math.hypot(r1 - r0, y1 - y0) || 1, ny = -(r1 - r0) / l, nr = (y1 - y0) / l; let p = -1;
    for (let k = 0; k <= n; k++) { const t = k / n * Math.PI * 2, x = Math.cos(t), z = Math.sin(t), i = vtx(B, F, u + x * r0, v + z * r0, y0, x * nr, z * nr, ny, c, t * r0, y0, 0, kind, glow, 1); vtx(B, F, u + x * r1, v + z * r1, y1, x * nr, z * nr, ny, c, t * r0, y1, 0, kind, glow, 1); if (p >= 0) B.idx.push(p, p + 1, i, i, p + 1, i + 1); p = i; } }
}
function groin(B, F, u0, u1, v0, v1, spring, rise, c) {      // cross vault: the higher of two crossing barrels
  const N = 6, s = Array.from({ length: N + 1 }, (_, k) => Math.sin((k / N - .5) * Math.PI)), cu = (u0 + u1) / 2, hu = (u1 - u0) / 2, cv = (v0 + v1) / 2, hv = (v1 - v0) / 2, id = [[], []];
  for (const f of [0, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const a = Math.sqrt(Math.max(0, 1 - s[i] ** 2)), b = Math.sqrt(Math.max(0, 1 - s[j] ** 2)), y = spring + rise * Math.max(a, b), q = f ? s[j] : s[i], h = f ? hv : hu, nn = [-q / h, -Math.max(f ? b : a, .05) / rise], l = Math.hypot(...nn), sh = .72 + .28 * Math.min(1, Math.max(a, b));
    id[f].push(vtx(B, F, cu + s[i] * hu, cv + s[j] * hv, y, f ? 0 : nn[0] / l, f ? nn[0] / l : 0, nn[1] / l, { r: c.r * sh, g: c.g * sh, b: c.b * sh }, s[i] * hu, s[j] * hv, 0, 7, .8, 1)); }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const k = (p, q) => p * (N + 1) + q, tri = (p, q, r) => { const m = [p, q, r].reduce((t, w) => [t[0] + Math.abs(s[w[0]]), t[1] + Math.abs(s[w[1]])], [0, 0]), f = m[0] < m[1] ? 0 : 1; B.idx.push(id[f][k(...p)], id[f][k(...q)], id[f][k(...r)]); };
    const A = [i, j], C = [i + 1, j], D = [i + 1, j + 1], E = [i, j + 1];
    // cut each cell along the crease of the vault
    if ((i < N / 2) === (j < N / 2)) { tri(A, C, D); tri(A, D, E); } else { tri(A, C, E); tri(C, D, E); } }
}
const mul = (c, k) => ({ r: Math.min(1, c.r * k), g: Math.min(1, c.g * k), b: Math.min(1, c.b * k) });
const blend = (a, b, k) => ({ r: a.r + (b.r - a.r) * k, g: a.g + (b.g - a.g) * k, b: a.b + (b.b - a.b) * k });
// Scuderie Bentivoglio: old brick outside, ochre vaults, red-orange plaster below the stone string course, plastered brick columns
const SC = { brick: new THREE.Color('#bd876a'), ring: new THREE.Color('#a86a52'), ochre: new THREE.Color('#bd9355'), red: new THREE.Color('#cf8566'), column: new THREE.Color('#c2735c') };
const STONE = new THREE.Color('#cdb896'), CREAM = new THREE.Color('#efdcc0'), WOOD = new THREE.Color('#7a5638'), IRON = new THREE.Color('#2a2724');
const hit = (x, z, dx, dz, w) => { const ex = w[2] - w[0], ez = w[3] - w[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) return 99; const t = ((w[0] - x) * ez - (w[1] - z) * ex) / den, s = ((w[0] - x) * dz - (w[1] - z) * dx) / den; return t > .2 && s > -.002 && s < 1.002 ? t : 99; };

// Everything of one building that is only worth drawing nearby. lamps and shops are filled for the caller.
export function buildPortico(B, floor, b, wall, lamps, shops) { const it = porticoSteps(B, floor, b, wall, lamps, shops); while (!it.next().done); }
// The same, stopping after each opening and each inner wall (layers/buildings.js): a long front takes many milliseconds.
export function* porticoSteps(B, floor, b, wall, lamps, shops) {
  const at0 = () => B.pos.length / 3;
  const { T, C, crown, P } = heights(b), st = styleOf(b), gf = b.gf, look = st.look, spring0 = Math.max(2.1, crown - 1.62), out = look ? SC.brick : mul(wall, 1), trim = look ? SC.ring : blend(wall, STONE, .55), inn = look ? SC.ochre : mul(blend(wall, CREAM, .45), .74), ceil = look ? SC.ochre : mul(blend(CREAM, wall, .16), .76), gate = b.k === 'gate', plain = look || gate || b.st > 3 ? 8 : 7;
  for (const [ri, i, u0, u1, t] of gf.o) { yield; const r = b.p[ri], F = new Frame(r[i], r[(i + 1) % r.length]), len = u1 - u0;
    if (t === 1) { const n = baysOf(len), w = len / n;
      for (let k = 0; k < n; k++) { const a = u0 + w * k, c = a + w, h0 = a + (k ? st.rad + .02 : PIER), h1 = c - (k < n - 1 ? st.rad + .02 : PIER), rise = st.arch ? Math.min((h1 - h0) / 2, crown - spring0) : 0, spring = st.arch ? crown - rise : crown;
        // for layers/colonne.js: the vertex runs of this bay (arch, vault, ribs) and of each support, keyed as in supports()
        const bay = B.parts && { type: 'bay', b, F, a, c, h0, h1, spring, rise, crown, T, C, arch: st.arch, column: st.column, look, out, inn, trim, D: 0, ends: [k ? a : a + PIER / 2, k < n - 1 ? c : c - PIER / 2].map(u => [F.x(u, SETBACK), F.z(u, SETBACK)]), arches: [], vault: [], ribs: [[], []], lamp: -1 };
        bay && B.parts.push(bay); const mark = (list, from) => { if (bay && at0() > from) list.push([from, at0()]); };
        const support = (e, from, rad) => { if (bay && at0() > from) { const pier = e ? k === n - 1 : !k, u = e ? (k < n - 1 ? c : c - PIER / 2) : (k ? a : a + PIER / 2);      // u, v: middle of its section, hu, hv: half sides
          B.parts.push({ type: 'col', b, F, x: bay.ends[e][0], z: bay.ends[e][1], u, v: pier ? .28 : st.column ? .28 : SETBACK, hu: pier ? PIER / 2 : st.rad, hv: pier ? .28 : st.column ? .26 : st.rad, square: pier || (st.column === 1 && !look), rad, spring, column: st.column, look, out, run: [from, at0()] }); } };
        let v0 = at0();
        if (st.arch) { archSlab(B, F, a, c, h0, h1, 0, .54, spring, rise, T, out, inn, mul(trim, .85), plain);
          const m = Math.min(.17, st.rad); archRing(B, F, h0, h1, spring, rise, m, trim); }
        else { quad(B, F, [[a, 0, crown], [c, 0, crown], [c, 0, T], [a, 0, T]], 0, -1, 0, out, 7, 0); quad(B, F, [[a, .54, crown], [c, .54, crown], [c, .54, T], [a, .54, T]], 0, 1, 0, inn, 7, .4); quad(B, F, [[a, 0, crown], [c, 0, crown], [c, .54, crown], [a, .54, crown]], 0, 0, -1, mul(trim, .8), 7, .4); }
        bay && mark(bay.arches, v0); v0 = at0();
        // supports: half piers at both ends, columns or pillars between
        for (const e of [0, 1]) { if (e ? k !== n - 1 : k) continue; v0 = at0(); const p0 = e ? c - PIER : a;
          boxAt(B, F, p0, p0 + PIER, 0, .56, 0, spring, k || st.column ? out : trim, plain, .12); boxAt(B, F, e ? c - PIER - .05 : a - .001, e ? c + .001 : a + PIER + .05, -.05, .6, spring - .16, spring, STONE, 11, .12, true); support(e, v0, .27); }
        v0 = at0();
        if (k) { if (look) column(B, F, a, st.rad, spring);
          else if (st.column === 0) { const R = st.rad; boxAt(B, F, a - R - .1, a + R + .1, SETBACK - R - .1, SETBACK + R + .1, 0, .22, STONE, 11);
              lathe(B, F, a, SETBACK, [[R + .09, .22], [R + .1, .3], [R + .02, .38], [R, .42], [R * .88, spring - .52], [R * .98, spring - .5], [R * .98, spring - .44], [R * .9, spring - .42], [R + .1, spring - .16]], STONE, 11, .15);
              boxAt(B, F, a - R - .12, a + R + .12, SETBACK - R - .1, SETBACK + R + .1, spring - .16, spring, STONE, 11, .2, true); }
          else { const R = st.rad; boxAt(B, F, a - R, a + R, .02, .54, 0, spring, out, plain, .12); boxAt(B, F, a - R - .05, a + R + .05, -.04, .6, 0, .35, STONE, 11); if (st.arch) boxAt(B, F, a - R - .06, a + R + .06, -.05, .61, spring - .16, spring, STONE, 11, .15, true); } }
        if (k) support(0, v0, st.rad);
        // vault over the bay when a straight inner wall lies right behind it
        const dp = [.1, .5, .9].map(q => { const x = F.x(a + w * q, 0), z = F.z(a + w * q, 0); let d = 99; for (const s of gf.i) d = Math.min(d, hit(x, z, F.v[0], F.v[1], s)); return d; }), D = Math.min(...dp), D1 = Math.max(...dp);
        if (D1 - D < .2 && D > 1.8 && D < 7) { if (bay) bay.D = D; if (st.vault) { v0 = at0(); groin(B, F, a + .12, c - .12, .54, D, spring0 + .12, C - spring0 - .16, ceil); bay && mark(bay.vault, v0);
              [a, c].forEach((e, side) => { v0 = at0(); rib(B, F, e, .54, D, spring0 + .1, crown - .02, C, mul(trim, .72)); bay && mark(bay.ribs[side], v0); }); }
          else if (st.arch) for (let q = 0; q < 4; q++) { const e = a + w * (q + .5) / 4; boxAt(B, F, e - .09, e + .09, .5, D, C - .26, C, mul(WOOD, .8), 10, .5, true); }
          if (look && k) boxAt(B, F, a - .014, a + .014, SETBACK, D, spring0 + .08, spring0 + .11, IRON, 7);      // iron tie rods under the vaults
          if (k % 2 === (n > 1 ? 1 : 0)) { const y = (st.vault ? C - .05 : C) - .02, g = Math.min(D, 6) / 2 + .2; v0 = at0(); boxAt(B, F, a + w / 2 - .012, a + w / 2 + .012, g - .012, g + .012, y - .55, y, IRON, 7); boxAt(B, F, a + w / 2 - .12, a + w / 2 + .12, g - .12, g + .12, y - .85, y - .55, CREAM, 15, 1, true); if (bay) { mark(bay.vault, v0); bay.lamp = lamps?.length ?? -1; } lamps?.push([F.x(a + w / 2, g), y - .7, F.z(a + w / 2, g)]); } } }
    } else if (t === 2) { const rise = Math.min(len / 2 - PIER, crown - spring0); if (st.arch && rise > .3) { const spring = crown - rise; archSlab(B, F, u0, u1, u0 + PIER, u1 - PIER, 0, .5, spring, rise, T, out, inn, mul(trim, .85), plain);
        // its two jambs apart: a support that falls next to one takes it along (layers/colonne.js)
        for (const [p, q, edge, n] of [[u0, u0 + PIER, u0 + PIER, 1], [u1 - PIER, u1, u1 - PIER, -1]]) { const from = at0(); quad(B, F, [[p, 0, 0], [q, 0, 0], [q, 0, spring], [p, 0, spring]], 0, -1, 0, out, plain, 0); quad(B, F, [[p, .5, 0], [q, .5, 0], [q, .5, spring], [p, .5, spring]], 0, 1, 0, inn, plain, .45);
          quad(B, F, [[edge, 0, 0], [edge, .5, 0], [edge, .5, spring], [edge, 0, spring]], n, 0, 0, mul(trim, .85), 7, .3); B.parts?.push({ type: 'jamb', x: F.x((p + q) / 2, .25), z: F.z((p + q) / 2, .25), run: [from, at0()] }); } } else quad(B, F, [[u0, 0, crown], [u1, 0, crown], [u1, 0, T], [u0, 0, T]], 0, -1, 0, out, 7, 0);
    } else if (t === 3) { const rise = Math.min((len - .3) / 2, P > 5 ? 2.4 : 1.25); archSlab(B, F, u0, u1, u0 + .1, u1 - .1, 0, .5, P - rise, rise, T, out, inn, mul(trim, .85), plain, 0); archRing(B, F, u0 + .1, u1 - .1, P - rise, rise, .22, trim);
    } else if (gf.f.length && st.arch && len > 2 && len < 7 && b.w[ri][i] !== '1') rib(B, new Frame(r[i], r[(i + 1) % r.length]), null, u0, u1, spring0 + .1, crown - .02, C, mul(trim, .72));
  }
  for (const [x0, z0, x1, z1, t] of gf.i) { yield; const F = new Frame([x1, z1], [x0, z0]), y0 = t === 3 ? P : 0, y1 = t === 1 || (t === 2 && !gf.f.length) ? P : C, L = F.L;      // seen from the walkable side, so v points into the wall
    if (look && t === 0) { quad(B, F, [[0, 0, 0], [L, 0, 0], [L, 0, 2.55], [0, 0, 2.55]], 0, -1, 0, SC.red, 7, .45); quad(B, F, [[0, 0, 2.55], [L, 0, 2.55], [L, 0, C], [0, 0, C]], 0, -1, 0, SC.brick, 8, .4); boxAt(B, F, 0, L, -.07, .02, 2.52, 2.66, STONE, 11, .3, true); continue; }
    const o = t === 2 ? -.09 : 0; if (L < 1.6 || (t !== 0 && !(t === 2 && L > 2.8 && gf.f.length))) { quad(B, F, [[0, o, y0], [L, o, y0], [L, o, y1], [0, o, y1]], 0, -1, 0, t === 1 ? mul(blend(wall, CREAM, .3), .62) : inn, plain, t === 1 ? .35 : .5); continue; }
    const n = Math.max(1, Math.round(L / BAY)), w = L / n;
    for (let k = 0; k < n; k++) { const s = Math.round((b.r * 97 + (k + 1) * .381 + x0 * .137 + z0 * .211) % 1 * 1000) / 1000, r = Math.abs(s), kind = w < 2.3 ? .95 : r;
      quad(B, F, [[w * k, o, y0], [w * (k + 1), o, y0], [w * (k + 1), o, y1], [w * k, o, y1]], 0, -1, 0, inn, 9, kind, [[0, y0], [1, y0], [1, y1], [0, y1]], y1, w);
      if (kind < .5) shops?.push({ F, u: w * (k + .5), w: Math.min(w - .7, 2.9), y: 3.32, r: r * 2 }); } }
  const flat = (polys, y, c, kind, glow, B2, up) => { for (const p of polys) { const tri = THREE.ShapeUtils.triangulateShape(p[0].map(q => new THREE.Vector2(...q)), p.slice(1).map(h => h.map(q => new THREE.Vector2(...q)))), base = B2.pos.length / 3;
    for (const q of p.flat()) { B2.pos.push(q[0], y, q[1]); B2.nor.push(0, up ? 1 : -1, 0); B2.col.push(c.r, c.g, c.b); B2.uv.push(q[0], q[1]); B2.info.push(0, kind, glow, 1); }
    for (const [i, j, k] of tri) up ? B2.idx.push(base + i, base + k, base + j) : B2.idx.push(base + i, base + j, base + k); } };
  flat(gf.f, C, st.vault || !st.arch ? ceil : mul(WOOD, .62), st.vault || !st.arch ? 7 : 10, .6, B, false); flat(gf.q, P, mul(blend(wall, CREAM, .3), .5), 7, .4, B, false);
  flat(gf.f, 0, WOOD, 20 + Math.floor(seedOf(b, 41) * 3), .5, floor, true); flat(gf.q, 0, WOOD, 23, .3, floor, true);
}
// Plastered brick shaft with iron straps and the stone capital of the Scuderie: a fluted neck, and at each corner an eagle
// with spread wings, its feathers fanning down from under the abacus
function column(B, F, u, R, spring) {
  const v = SETBACK, h = spring - .52;
  boxAt(B, F, u - R - .07, u + R + .07, v - R - .07, v + R + .07, 0, .16, STONE, 11);
  lathe(B, F, u, v, [[R + .05, .16], [R + .05, .24], [R, .3]], STONE, 11, .15, 14); lathe(B, F, u, v, [[R, .3], [R * .9, h]], SC.column, 7, .2, 14);
  for (const y of [.75, 1.5, 2.2]) if (y < h - .15) lathe(B, F, u, v, [[R * .99, y], [R * .99, y + .035]], IRON, 7, 0, 14);
  lathe(B, F, u, v, [[R * .9, h], [R + .03, h + .03], [R * .9, h + .07], [R * .9, h + .2], [R + .02, h + .23], [R * .95, h + .25], [R + .08, h + .4]], STONE, 11, .2, 16);
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = u + Math.cos(a) * R * .93, z = v + Math.sin(a) * R * .93; boxAt(B, F, x - .014, x + .014, z - .014, z + .014, h + .08, h + .2, CREAM, 11, .2); }
  for (const su of [-1, 1]) for (const sv of [-1, 1]) { const d = (R + .02) * .72, cu = u + su * d, cv = v + sv * d, top = h + .42;
    for (let k = -3; k <= 3; k++) { const t = k / 3, spread = .2 * t, drop = .25 - .08 * Math.abs(t), w = .022, at = (e, out, y) => [cu + su * out - sv * e * .7071, cv + sv * out + su * e * .7071, y];
      quad(B, F, [at(spread * .25 - w * .6, .02, top), at(spread * .25 + w * .6, .02, top), at(spread + w, .1 + .03 * (1 - t * t), top - drop), at(spread - w, .1 + .03 * (1 - t * t), top - drop)], su * .7, sv * .7, .15, k % 2 ? STONE : CREAM, 11, .25); }
    boxAt(B, F, cu + su * .06 - .035, cu + su * .06 + .035, cv + sv * .06 - .035, cv + sv * .06 + .035, top - .06, top + .02, STONE, 11, .25, true); }
  boxAt(B, F, u - R - .13, u + R + .13, v - R - .13, v + R + .13, h + .4, spring, STONE, 11, .25, true);
}
function archRing(B, F, h0, h1, spring, rise, m, c) {        // raised moulding around an arch, on the outer face
  const cu = (h0 + h1) / 2, hw = (h1 - h0) / 2, at = (k, e, v) => { const t = Math.PI * (1 - k / STEPS); return [cu + Math.cos(t) * (hw + e), v, spring + Math.sin(t) * (rise + e)]; };
  for (let k = 0; k < STEPS; k++) { quad(B, F, [at(k, 0, -.05), at(k + 1, 0, -.05), at(k + 1, m, -.05), at(k, m, -.05)], 0, -1, 0, c, 11, 0); const t = Math.PI * (1 - (k + .5) / STEPS);
    quad(B, F, [at(k, m, -.05), at(k + 1, m, -.05), at(k + 1, m, 0), at(k, m, 0)], Math.cos(t), 0, Math.sin(t), c, 11, 0); quad(B, F, [at(k, 0, -.05), at(k + 1, 0, -.05), at(k + 1, 0, 0), at(k, 0, 0)], -Math.cos(t), 0, -Math.sin(t), c, 11, 0); }
}
// Transverse arch across the walkway: at position u from the front to the inner wall, or along the frame itself when u is null
function rib(B, F, u, v0, v1, spring, crown, top, c) {
  const G = u === null ? F : new Frame([F.x(u, v0), F.z(u, v0)], [F.x(u, v1), F.z(u, v1)]), a = u === null ? v0 : 0, d = u === null ? v1 : v1 - v0;
  archSlab(B, G, a, d, a + .06, d - .06, -.13, .13, spring, crown - spring, top, c, c, c, 7);
}
