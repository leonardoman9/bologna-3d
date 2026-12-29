// One breached stretch of facade (see layers/breach.js). The piece of the merged city geometry inside its rectangle is cut out and
// redrawn here as a lattice of half bricks: every triangle keeps the attributes it had, so at no damage it looks exactly as before
// (windows, shop fronts, night lights). Damaged cells then really change shape: the wall bows in and bulges out, breaks into
// plates along cracks that start at the point of impact, loses its plaster in slabs with a real edge, loses single wythes and
// whole bricks, shows its layers, the broken floor slab above, and drags the window frames out of true.
// Panel coordinates: u metres along the wall (towards t), y = the mesh's own y, w = depth into the building (< 0: bulging out).
// Undamaged cells are merged into large rectangles, so the cost follows the damaged area only.
import * as THREE from 'three';
import { SF } from './surfaces.js';

export const DU = .135, DY = .095, Y0 = -16 * DY, THICK = .42;
const PLASTER = .03, WYTHE = .21, SLAB = .3;
// state of a cell
const SOLID = 0, HALF = 1, GONE = 2, OPENING = 3;      // HALF: the outer wythe has come off; OPENING: a window torn out upstairs
const ATTRS = [['normal', 3], ['color', 3], ['aUv', 2], ['aInfo', 4], ['aGround', 1]];
const SIZE = ATTRS.reduce((n, a) => n + a[1], 0);      // numbers kept per corner
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
const rgb = h => new THREE.Color(h);
export const brickColour = k => BRICKS[(k * BRICKS.length) | 0];
const BRICKS = [0x9c4830, 0x87392a, 0xa85a38, 0x8f5238, 0x7e432e, 0xab6c4c].map(rgb);
const MORTAR = rgb(0x9b8b72), INNER = rgb(0xc9bda6), PLASTERC = rgb(0xc4b096), CRACK = rgb(0x1a120d), DARK = rgb(0x12100e),
  SHADOW = rgb(0x4a3628), RUBBLE = rgb(0x6e5c4a), WOOD = rgb(0x6b4a2e), OLDWOOD = rgb(0x8a6a46), SPLINTER = rgb(0xc29a68), TERRACOTTA = rgb(0xa45a3c), FILL = rgb(0x8d8272), GLASS = rgb(0x2b3840);

// ---- polygons in (u, y), flat lists [u0, y0, u1, y1, …]
function half(p, axis, at, keepBelow) {
  const out = []; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n, a = p[i + axis] - at, b = p[j + axis] - at, ia = keepBelow ? a <= 0 : a >= 0, ib = keepBelow ? b <= 0 : b >= 0;
    if (ia) out.push(p[i], p[i + 1]); if (ia !== ib) { const k = a / (a - b); out.push(p[i] + (p[j] - p[i]) * k, p[i + 1] + (p[j + 1] - p[i + 1]) * k); } }
  return out;
}
const rect = (p, u0, u1, y0, y1) => { let q = half(p, 0, u0, false); if (q.length) q = half(q, 0, u1, true); if (q.length) q = half(q, 1, y0, false); if (q.length) q = half(q, 1, y1, true); return q; };
// attributes of a source triangle at (u, y), in ATTRS order
function sample(T, u, y, out) {
  const [a, b, c] = T.p, den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  const l = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, m = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, n = 1 - l - m;
  const A = T.a[0], B = T.a[1], C = T.a[2]; for (let k = 0; k < SIZE; k++) out[k] = A[k] * l + B[k] * m + C[k] * n;
  return out;
}
const S = new Array(SIZE);
// the hash of the facade shader, in single precision as the graphics card computes it
function glsl21(x, y) { const f = Math.fround, fr = v => f(v - Math.floor(v)); let a = fr(f(x * 123.34)), b = fr(f(y * 456.21)); const d = f(f(a * f(a + 45.32)) + f(b * f(b + 45.32))); a = f(a + d); b = f(b + d); return fr(f(a * b)); }

export class Wall {
  // o: { x, z (a point of the wall line), nx, nz (out of the wall), lo, hi, top, building }
  constructor(o, materials) {
    Object.assign(this, o); this.tx = this.nz; this.tz = -this.nx; this.mat = materials;
    this.nc = Math.max(4, Math.round((this.hi - this.lo) / DU)); this.du = (this.hi - this.lo) / this.nc; this.nr = Math.max(4, Math.round((this.top - Y0) / DY)); this.dy = (this.top - Y0) / this.nr;
    const cells = this.nc * this.nr, verts = (this.nc + 1) * (this.nr + 1);
    this.dmg = new Float32Array(cells); this.gone = new Uint8Array(cells); this.glass = new Uint8Array(cells); this.shade = new Uint8Array(cells);
    this.off = new Float32Array(cells); this.edge = new Float32Array(cells); this.tu = new Float32Array(cells); this.ty = new Float32Array(cells); this.mask = new Uint8Array(cells); this.busy = new Uint8Array(cells);
    this.depth = new Float32Array(verts); this.loss = new Float32Array(verts); this.scrape = new Float32Array(verts);
    this.src = []; this.sigs = new Set(); this.patch = []; this.patchDirty = false; this.dirty = true; this.holes = 0; this.total = 0; this.seed = (Math.abs(o.x * 13.7 + o.z * 7.3)) % 1;
    this.cracks = []; this.windows = new Map(); this.bays = new Map();
    this.group = new THREE.Group(); this.group.name = 'breach'; this.meshes = {}; this.seen = new WeakSet(); this.hang = []; this.fallen = new Set();
  }
  u(x, z) { return (x - this.x) * this.tx + (z - this.z) * this.tz; }
  w(x, z) { return -((x - this.x) * this.nx + (z - this.z) * this.nz); }
  px(u, w) { return this.x + this.tx * u - this.nx * w; }
  pz(u, w) { return this.z + this.tz * u - this.nz * w; }
  cell(i, j) { return j * this.nc + i; }
  cu(i) { return this.lo + (i + .5) * this.du; }
  cy(j) { return Y0 + (j + .5) * this.dy; }
  brick(i, j) { return (i + (j & 1)) >> 1; }
  // y of the mesh at which the ground is, at u: not zero where the building stands level on a slope
  ground(u, height) { if (this.level == null) return 0; const x = this.px(u, 0), z = this.pz(u, 0); return height(x, z) - (this.level + this.gx * (x - this.x) + this.gz * (z - this.z)); }
  lift(x, z) { return this.level == null ? 0 : 4096 + this.level + this.gx * (x - this.x) + this.gz * (z - this.z); }

  // Takes out of one city mesh whatever of its facade lies inside the rectangle. Returns how many triangles were cut.
  // Vertices are transformed into the common game frame and grouped by their real plane offset (never an
  // absolute 2 cm filter: hand-made walls may have layers up to half a metre off the map line).
  cut(mesh, boardsToo, overlay = false) {
    const g = mesh.geometry, P = g.attributes.position, I = g.index?.array, info = g.attributes.aInfo; if (!P) return 0;
    mesh.updateWorldMatrix(true, false);
    const M = mesh.matrixWorld, e = M.elements;
    const wx = k => e[0] * P.getX(k) + e[4] * P.getY(k) + e[8] * P.getZ(k) + e[12];
    const wy = k => e[1] * P.getX(k) + e[5] * P.getY(k) + e[9] * P.getZ(k) + e[13];
    const wz = k => e[2] * P.getX(k) + e[6] * P.getY(k) + e[10] * P.getZ(k) + e[14];
    if (!g.boundingSphere) g.computeBoundingSphere(); const bs = g.boundingSphere, mid = (this.lo + this.hi) / 2;
    // bounding sphere is in mesh local space: compare its centre transformed to the world wall
    const bcx = e[0] * bs.center.x + e[4] * bs.center.y + e[8] * bs.center.z + e[12], bcz = e[2] * bs.center.x + e[6] * bs.center.y + e[10] * bs.center.z + e[14];
    if (Math.hypot(bcx - this.px(mid, 0), bcz - this.pz(mid, 0)) > bs.radius + (this.hi - this.lo) + .5) return 0;
    const facade = !boardsToo, at = ATTRS.map(a => g.attributes[a[0]]), corner = k => { const out = new Array(SIZE); let n = 0;
      for (let q = 0; q < ATTRS.length; q++) { const a = at[q], size = ATTRS[q][1]; for (let c = 0; c < size; c++) out[n++] = !a ? (q === 1 ? .72 : 0) : c === 0 ? a.getX(k) : c === 1 ? a.getY(k) : c === 2 ? a.getZ(k) : a.getW(k); } return out; };
    const verts = I ? I.length : P.count;
    // ---- first pass: find the real masonry planes near this wall (cluster by offset) ----
    let planes = null;
    if (facade) {
      const vals = [];
      for (let t = 0; t < verts; t += 3) {
        const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2; if (a === b && b === c) continue;
        const xa = wx(a) - this.x, za = wz(a) - this.z, ya = wy(a), xb = wx(b) - this.x, zb = wz(b) - this.z, yb = wy(b), xc = wx(c) - this.x, zc = wz(c) - this.z, yc = wy(c);
        const oa = xa * this.nx + za * this.nz, ob = xb * this.nx + zb * this.nz, oc = xc * this.nx + zc * this.nz;
        if (Math.abs(oa - ob) > .02 || Math.abs(oa - oc) > .02) continue;
        if (Math.abs(oa) > 2.2) continue;
        const ua = xa * this.tx + za * this.tz, ub = xb * this.tx + zb * this.tz, uc = xc * this.tx + zc * this.tz;
        const u0 = Math.min(ua, ub, uc), u1 = Math.max(ua, ub, uc), y0 = Math.min(ya, yb, yc), y1 = Math.max(ya, yb, yc);
        if (u1 <= this.lo + .005 || u0 >= this.hi - .005 || y1 <= Y0 || y0 >= this.top) continue;
        // vertical wall triangle (use the world-space geometry, normals may be inverted on either side)
        const ex = xb - xa, ez = zb - za, ey = yb - ya, fx = xc - xa, fz = zc - za, fy = yc - ya;
        const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, l = Math.hypot(nx, ny, nz);
        if (l < 1e-7 || Math.abs(ny) > l * .28 || Math.abs(nx * this.nx + nz * this.nz) < l * .9) continue;
        vals.push((oa + ob + oc) / 3);
      }
      if (!vals.length) planes = new Set();
      else {
        vals.sort((p, q) => p - q);
        // cluster planes closer than 3 cm (the same layer drawn twice), keep the real offsets
        const clusters = []; for (const v of vals) { const c = clusters.at(-1); if (c && Math.abs(v - c.sum / c.n) < .03) { c.sum += v; c.n++; } else clusters.push({ sum: v, n: 1 }); }
        const offs = clusters.map(c => c.sum / c.n);
        // anchor on the plane closest to the map wall line, then include connected layers within thickness
        let ai = 0; for (let i = 1; i < offs.length; i++) if (Math.abs(offs[i]) < Math.abs(offs[ai])) ai = i;
        const maxSpan = Math.max(1.2, THICK * 2.8), lo = ai, hi = ai;
        let l = ai, r = ai;
        while (l > 0 && (offs[l] - offs[l - 1]) <= .34 && (offs[r] - offs[l - 1]) <= maxSpan) l--;
        while (r + 1 < offs.length && (offs[r + 1] - offs[r]) <= .34 && (offs[r + 1] - offs[l]) <= maxSpan) r++;
        planes = new Set(offs.slice(l, r + 1).map(o => Math.round(o * 100) / 100));
      }
    }
    const planeAccepted = o => {
      if (!planes) return false;
      const k = Math.round(o * 100) / 100;
      if (planes.has(k)) return true;
      for (const p of planes) if (Math.abs(p - o) < .026) return true;
      return false;
    };
    let count = 0, lo = 1e9, hi = -1e9; const hang = new Map();
    for (let t = 0; t < verts; t += 3) {
      const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2; if (a === b && b === c) continue;
      const xa = wx(a) - this.x, za = wz(a) - this.z, oa = xa * this.nx + za * this.nz; if (oa < -1.6 || oa > 1.7) continue;
      const xb = wx(b) - this.x, zb = wz(b) - this.z, ob = xb * this.nx + zb * this.nz, xc = wx(c) - this.x, zc = wz(c) - this.z, oc = xc * this.nx + zc * this.nz; if (ob < -1.6 || ob > 1.7 || oc < -1.6 || oc > 1.7) continue;
      const ua = xa * this.tx + za * this.tz, ub = xb * this.tx + zb * this.tz, uc = xc * this.tx + zc * this.tz, ya = wy(a), yb = wy(b), yc = wy(c);
      const u0 = Math.min(ua, ub, uc), u1 = Math.max(ua, ub, uc), y0 = Math.min(ya, yb, yc), y1 = Math.max(ya, yb, yc); if (u1 <= this.lo + .005 || u0 >= this.hi - .005 || y0 >= this.top) continue;
      // both faces of a shared party wall / custom layers may be on different planes: all three vertices
      // must share one real plane of the wall, vertical and parallel (either winding).
      const ex = xb - xa, ez = zb - za, ey = yb - ya, fx = xc - xa, fz = zc - za, fy = yc - ya;
      const cnx = ey * fz - ez * fy, cny = ez * fx - ex * fz, cnz = ex * fy - ey * fx, cl = Math.hypot(cnx, cnz, cny);
      const coplanar = Math.abs(oa - ob) <= .02 && Math.abs(oa - oc) <= .02;
      const vertical = cl > 1e-7 && Math.abs(cny) <= cl * .28 && Math.abs(cnx * this.nx + cnz * this.nz) >= cl * .9;
      const avgO = (oa + ob + oc) / 3;
      const plane = facade && coplanar && vertical && planeAccepted(avgO);
      if (!plane) {      // hung on the wall: awnings and shop boards come down when what is behind them does
        const awning = facade && info && Math.abs(info.getY(a) - 14) < .5, board = boardsToo;
        if ((awning || board) && u0 > this.lo - .3 && u1 < this.hi + .3 && y0 > 1.4 && y1 < this.top + .2) { const key = board ? Math.floor(a / 20) : Math.floor(Math.min(a, b, c) / 4); let h = hang.get(key);
          if (!h) hang.set(key, h = { mesh, tris: [], u0: 1e9, u1: -1e9, y0: 1e9, y1: -1e9, o: 0, board, k: a, done: false }); h.tris.push(t); h.u0 = Math.min(h.u0, u0); h.u1 = Math.max(h.u1, u1); h.y0 = Math.min(h.y0, y0); h.y1 = Math.max(h.y1, y1); h.o = Math.max(h.o, oa, ob, oc); }
        continue; }
      const den = (yb - yc) * (ua - uc) + (uc - ub) * (ya - yc); if (Math.abs(den) < 1e-5) continue;
      const tri = [ua, ya, ub, yb, uc, yc];
      const inside = rect(tri, this.lo, this.hi, Y0, this.top); if (inside.length < 6) continue;
      // corners and signature are needed only for triangles that really fall inside the breach rectangle
      const A0 = [corner(a), corner(b), corner(c)], T = { p: [[ua, ya], [ub, yb], [uc, yc]], a: A0, mat: mesh.material };
      const sig = `${Math.round(ua * 20)},${Math.round(ub * 20)},${Math.round(uc * 20)},${Math.round(Math.max(y0, -.2) * 10)},${Math.round(y1 * 10)},${Math.round(A0[0][SIZE - 5] * 10)}`;
      if (I) { (this.undo ||= []).push([g, t, a, I[t + 1], I[t + 2]]); I[t] = I[t + 1] = I[t + 2] = a; lo = Math.min(lo, t); hi = Math.max(hi, t + 3); }
      else { const lx = P.getX(a), ly = P.getY(a), lz = P.getZ(a); (this.undo ||= []).push([g, t, a, b, c, P.getX(a), P.getY(a), P.getZ(a), P.getX(b), P.getY(b), P.getZ(b), P.getX(c), P.getY(c), P.getZ(c)]); P.setXYZ(b, lx, ly, lz); P.setXYZ(c, lx, ly, lz); P.needsUpdate = true; }
      count++;
      // no cutOnly semantics: an overlay also keeps its outside part (or gets its own derived mesh in the
      // unified geometry path); nothing is dropped silently.
      if (overlay) T.overlay = true;
      if (this.sigs.has(sig)) continue; this.sigs.add(sig);      // the same wall drawn again (its cell was rebuilt): only take it out
      T.tri = tri; this.src.push(T); this.dirty = true;
      if (this.level === undefined) { const gr = T.a[0][SIZE - 1]; if (gr > 0) { const q = sample(T, ua, ya, S)[SIZE - 1]; const gu = (sample(T, ua + 1, ya, S)[SIZE - 1]) - q; this.level = q - 4096 - gu * ua; this.gx = gu * this.tx; this.gz = gu * this.tz; } else this.level = null; }
      // what of the triangle is outside the rectangle stays as it was, in a mesh of ours
      this.outside(T); this.marks(T);
    }
    if (count && I) { g.index.addUpdateRange(lo, hi - lo); g.index.needsUpdate = true; }
    for (const h of hang.values()) { h.sig = `${Math.round(h.u0 * 10)},${Math.round(h.y0 * 10)},${h.board ? 1 : 0}`; const c = mesh.geometry.attributes.color; h.colour = c ? new THREE.Color(c.getX(h.k), c.getY(h.k), c.getZ(h.k)) : rgb(0x6b4a2f); this.hang.push(h); if (this.fallen.has(h.sig)) this.drop(h); }
    return count;
  }
  // Kept as an inert compatibility hook for callers of the old per-breach patch transfer: openings are
  // now aggregated on the shared surface in the unified store, so patches are never handed over.
  take() { }
  // what of a source triangle is outside the rectangle stays as it was, in a mesh of ours
  outside(T) {
    for (const q of [rect(T.tri, -1e4, this.lo, -1e4, 1e4), rect(T.tri, this.hi, 1e4, -1e4, 1e4), rect(T.tri, this.lo, this.hi, -1e4, Y0), rect(T.tri, this.lo, this.hi, this.top, 1e4)])
      for (let k = 2; k + 3 < q.length; k += 2) { this.patch.push(T, q[0], q[1], q[k], q[k + 1], q[k + 2], q[k + 3]); this.patchDirty = true; }
  }
  drop(h) { const g = h.mesh.geometry, I = g.index?.array; if (!I) { h.done = true; this.fallen.add(h.sig); return; } for (const t of h.tris) { (this.undo ||= []).push([g, t, I[t], I[t + 1], I[t + 2]]); I[t] = I[t + 1] = I[t + 2] = I[t]; g.index.addUpdateRange(t, 3); } g.index.needsUpdate = true; h.done = true; this.fallen.add(h.sig); }
  // what the painted facade shows at each cell (the same patterns as the shader in lib/facade.js): glass shatters long before the
  // masonry, and the windows upstairs are remembered so that they can be torn out of true
  marks(T) {
    const i0 = clamp(Math.floor((Math.min(T.tri[0], T.tri[2], T.tri[4]) - this.lo) / this.du), 0, this.nc - 1), i1 = clamp(Math.floor((Math.max(T.tri[0], T.tri[2], T.tri[4]) - this.lo) / this.du), 0, this.nc - 1);
    const j0 = clamp(Math.floor((Math.min(T.tri[1], T.tri[3], T.tri[5]) - Y0) / this.dy), 0, this.nr - 1), j1 = clamp(Math.floor((Math.max(T.tri[1], T.tri[3], T.tri[5]) - Y0) / this.dy), 0, this.nr - 1);
    const t = T.tri, a = [t[0], t[1]], b = [t[2], t[3]], c = [t[4], t[5]];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = this.cu(i), y = this.cy(j), s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (u - p[0]), x = s(a, b), z = s(b, c), w = s(c, a); if (!((x >= -1e-6 && z >= -1e-6 && w >= -1e-6) || (x <= 1e-6 && z <= 1e-6 && w <= 1e-6))) continue;
      sample(T, u, y, S); const k = this.cell(i, j); this.glass[k] = glassAt(S[6], S[7], S[8], S[9], S[10], S[11]) ? 1 : 0; this.shade[k] = 1; }
    this.findWindows(T);
  }
  findWindows(T) {
    const H = Math.round(T.a[0][8] * 100) / 100, kind = T.a[0][9], seed = Math.round(T.a[0][10] * 1000) / 1000, bw = T.a[0][11], k = Math.floor(kind + .5);
    if (k !== 1 && k !== 2 && k !== 12) return;
    // aUv.x runs linearly along the wall: s = a + b*u
    let p = 0, q = 1; if (Math.abs(T.p[1][0] - T.p[0][0]) < .01) q = 2; const du = T.p[q][0] - T.p[p][0]; if (Math.abs(du) < .01) return;
    const b = (T.a[q][6] - T.a[p][6]) / du, a = T.a[p][6] - b * T.p[p][0]; if (!(Math.abs(b) > .05)) return;
    const G0 = k > 1.5 ? 5 : 3.9, G = H < 7 ? Math.min(G0, H - .5) : G0, n = Math.max(1, Math.floor((H - G - .5) / 3.5 + .002)), fh = (H - G - .5) / n; if (!(fh > 2.3)) return;
    const wh = Math.min(.95, fh * .29), grand = (kind + .5) % 1 > .6, oldBrick = !grand && (kind + .5) % 1 > .52, y0 = G + .75, y1 = y0 + wh * 2; if (y1 + .2 > this.top) return;
    const s0 = a + b * this.lo, s1 = a + b * this.hi;
    for (let bay = Math.floor(Math.min(s0, s1)); bay < Math.max(s0, s1); bay++) { const uc = (bay + .5 - a) / b, key = bay + ',' + k; if (this.windows.has(key) || uc - .95 < this.lo + .15 || uc + .95 > this.hi - .15) continue;
      const r = glsl21(bay + seed * 317, seed * 71), closed = r < .28 && !grand, col = T.a[0].slice(3, 6);
      this.windows.set(key, { uc, y0, y1, hw: .5, wh, severity: 0, wall: col, hasShutters: !closed && !grand, closed,
        shutter: new THREE.Color().setRGB(...(oldBrick ? [.23, .26, .21] : seed < .45 ? [.075, .16, .105] : seed < .75 ? [.17, .085, .05] : [.25, .24, .21])),
        trim: new THREE.Color(col[0], col[1], col[2]).multiplyScalar(1.25).lerp(new THREE.Color().setRGB(.74, .68, .58), .55), bw }); }
  }

  // ---- damage: one blow at (u, y), footprint rx × ry, of momentum p (kg m/s). range = [u0, u1] where bricks may come out.
  // dir (optional incidence direction) stretches the footprint along its in-plane projection (max 2.5x).
  // The field is deterministic in wall-local coordinates (no Math.random): large asymmetry, medium
  // cracks / brick groups and small chipping seeded from the wall and the impact point.
  // Returns { bricks: [[u, y]], glass: [[u, y]], torn: [window] }
  blow(u, y, rx, ry, p, range, ceiling, blast = false, dir = null) {
    const out = { bricks: [], glass: [], torn: [], felled: [] }, { nc, nr, du, dy, lo } = this; this.total += p; this.hitAt = u; this.dirty = true;
    const sd = this.seed * 113.7 + u * 7.31 + y * 3.17;
    let eu = 0, ev = 0, stretch = 1;
    if (dir) {
      const dt = dir.x * this.tx + dir.z * this.tz, dn = dir.x * this.nx + dir.z * this.nz, dvy = dir.y;
      const planeLen = Math.hypot(dt, dvy);
      if (planeLen > 1e-3 && Math.abs(dn) > 1e-3) { eu = dt / planeLen; ev = dvy / planeLen; stretch = clamp(1 + 1.5 * Math.min(1, planeLen), 1, 2.5); }
    }
    const dirWeight = 1 / stretch, reach = Math.max(rx * stretch, ry) * 2.3 + .4;
    const field = (a, b, sx, sy) => {
      const aa = a - u, bb = b - y; let d0;
      if (stretch > 1.0001) { const pp = aa * eu + bb * ev, qq = -aa * ev + bb * eu; d0 = Math.hypot(pp / (sx * stretch), qq / sy); }
      else d0 = Math.hypot(aa / sx, bb / sy);
      const large = noise(a * .85 + sd, b * .78 + 4.1) - .5;
      const med = noise(a * 3.1 + sd * 1.7, b * 2.9 + 1.3) - .5;
      const small = noise(a * 8.4 + sd * 2.3, b * 8.9 + 2.7) - .5;
      const ci = Math.floor((a - lo) / du), cj = Math.floor((b - Y0) / dy), bi = (ci + (cj & 1)) >> 1;
      const group = h2(Math.floor(bi / 2) + sd * .37, Math.floor(cj / 2) + sd * .13) - .5;
      return d0 * clamp(1.14 + large * .48 + med * .30 + small * .12 + group * .14, 1.04, 1.5);
    };
    for (let j = 0; j <= nr; j++) { const b = Y0 + j * dy; if (Math.abs(b - y) > reach) continue;
      for (let i = 0; i <= nc; i++) { const a = lo + i * du; if (Math.abs(a - u) > reach) continue; const k = j * (nc + 1) + i;
        // the wall is driven in where it was struck and buckles outwards in a ring round it, mostly above
        const d = field(a, b, rx * 1.2, ry * 1.15), push = clamp(1 - d * d * d, 0, 1), ring = d > .8 && d < 2.4 ? Math.exp(-(((d - 1.45) / .42) ** 2)) * (b > y ? 1 : .35) : 0;
        if (push > 0 || ring > .02) this.depth[k] = clamp(this.depth[k] + p / 85000 * push * (.6 + .8 * noise(a * 2.1 + sd, b * 2.6)) - p / 150000 * ring * (.5 + noise(a * 1.7 + sd, b * 1.3)), -.17, .27);
        const lf = clamp(1.35 - field(a, b, rx * 1.25, ry * 1.2), 0, 1); if (lf > 0) this.loss[k] = Math.min(1.5, this.loss[k] + lf * p / 16000);
        const sc = clamp(1 - field(a, b, rx * 1.1, ry * .45), 0, 1); if (sc > 0) this.scrape[k] = Math.min(1, this.scrape[k] + sc * p / 12000); } }
    const before = this.gone.slice();
    for (let j = 0; j < nr - 2; j++) { const b = this.cy(j); if (Math.abs(b - y) > reach) continue;
      for (let i = 2; i < nc - 2; i++) { const bi = this.brick(i, j), a = lo + (bi * 2 + 1 - (j & 1)) * du; if (Math.abs(a - u) > reach) continue;      // judged at the centre of its brick
        const k = this.cell(i, j), d = field(a, b, rx, ry), f = clamp(1 - d * d * d * d, 0, 1); if (f <= 0 || !this.shade[k]) continue;
        this.dmg[k] += p / 26000 * f * dirWeight * (.6 + .8 * h2(bi + this.seed * 50, j));
        // at the margin a half brick can snap off and leave the other half in the wall
        const snap = this.dmg[k] < 1.3 ? (h2(i * 3.1, j + this.seed) - .5) * .5 : 0;
        const cu = this.cu(i);
        const inRange = cu >= range[0] && cu <= range[1] && b <= ceiling;
        const upperHit = blast && (y - (this.groundAt?.(u) ?? 0) > 3.2);
        const inUpper = upperHit && cu >= this.lo + .25 && cu <= this.hi - .25 && b >= Math.max(0, y - ry * 1.5 - .35) && b <= Math.min(this.top - .2, y + ry * 1.45 + .35);
        if ((!inRange && !inUpper) || this.gone[k] >= GONE) continue;
        if (this.dmg[k] + snap > (this.glass[k] ? .16 : 1)) this.gone[k] = GONE; else if (this.dmg[k] + snap > .72 && !this.glass[k]) this.gone[k] = HALF; } }
    if (blast && y - (this.groundAt?.(u) ?? 0) > 3.2) this.punch(u, y);
    this.settle(range, ceiling);
    this.crack(u, y, rx, ry, p);
    this.tear(u, y, p, out);
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) { const k = this.cell(i, j); const s = this.gone[k]; if (s === before[k] || s === OPENING) continue;
      if (this.glass[k]) { if (h2(i, j) < .2) out.glass.push([this.cu(i), this.cy(j)]); } else if (((i + (j & 1)) & 1) === 0 || s === HALF) out.bricks.push([this.cu(i) + du * .5, this.cy(j)]); }
    this.holes = 0; for (let k = 0; k < this.gone.length; k++) { const s = this.gone[k]; if (s === HALF || s === GONE) this.holes++; }
    return out;
  }
  // a rocket above the ground floor goes through: a ragged hole, with a bit of the flat behind it (niches)
  punch(u, y) {
    if (this.top - y < 1.35) return;      // too close to the top: no orphan hole without a storey above
    const ps = this.seed * 17.3 + u * 5.1 + y * 3.7;
    const a = 1.5 + h2(ps, 1.3) * .4, b = 1.2 + h2(ps,2.7) * .35;
    for (let j = 0; j < this.nr; j++) for (let i = 2; i < this.nc - 2; i++) { const k = this.cell(i, j), d = Math.hypot((this.cu(i) - u) / a, (this.cy(j) - y) / b);
      if (this.gone[k] !== OPENING && d < .75 + h2(i + this.seed * 13, j) * .4) this.gone[k] = GONE; }
    const box = [Math.max(this.lo + .05, u - a - .45), Math.min(this.hi - .05, u + a + .45), y - b - .35, Math.min(this.top - .05, y + b + .35)];
    this.upper ||= [];
    // two hits on the same storey make one hole; one above the other stay apart, each with a floor to stand on
    for (let n = this.upper.length - 1; n >= 0; n--) { const o = this.upper[n]; if (o[0] > box[1] || o[1] < box[0] || o[2] > box[3] || o[3] < box[2]) continue;
      if (Math.abs(o[2] - box[2]) < 1.3) { this.upper.splice(n, 1); box[0] = Math.min(box[0], o[0]); box[1] = Math.max(box[1], o[1]); box[2] = Math.min(box[2], o[2]); box[3] = Math.max(box[3], o[3]); }
      else if (o[2] < box[2]) o[3] = Math.min(o[3], box[2] - .06); else box[3] = Math.min(box[3], o[2] - .06); }
    this.upper.push(box);
  }
  niches(quad, box) {
    if (this.noNiches) return;
    for (const [u0, u1, y0, y1] of this.upper || []) {
      const d = 1.4, paper = [PLASTERC, rgb(0x9fae9c), rgb(0xc7a58c)][(this.seed * 3) | 0];
      quad([u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d], paper); quad([u0, y0, THICK], [u0, y0, d], [u0, y1, d], [u0, y1, THICK], paper); quad([u1, y0, d], [u1, y0, THICK], [u1, y1, THICK], [u1, y1, d], paper); quad([u0, y1, THICK], [u0, y1, d], [u1, y1, d], [u1, y1, THICK], DARK); quad([u0, y0, THICK], [u1, y0, THICK], [u1, y0, d], [u0, y0, d], OLDWOOD, 3);
      box(u0 + .2, Math.min(u1, u0 + .8), y0, y0 + .5, d - .45, d - .02, WOOD, 3); box((u0 + u1) / 2, (u0 + u1) / 2 + .5, y0 + .85, y0 + 1.25, d - .04, d - .01, OLDWOOD, 3);
    }
  }
  // Cracks run out from the point of impact along the mortar joints, stair by stair, and the pieces between them settle each
  // its own way: some pushed in, some standing proud
  crack(u, y, rx, ry, p) {
    const { nc, nr, du, dy, lo } = this, n = 6 + Math.min(4, (p / 14000) | 0), L = clamp(Math.sqrt(this.total) / 190, .45, 2.1), angles = [];
    const cs = this.seed * 19.7 + u * 3.1 + y * 5.3 + p * 1e-4;
    let rc = 0; const rnd = () => h2(cs + (++rc) * 1.37, cs * .71 + rc * 2.11);
    const turn = rnd() * 6.28;
    // each starts where the wall is still whole: at the rim of what has already come out
    const start = a => { const cx = Math.cos(a), cy = Math.sin(a); let i = 1, j = 1;
      for (let d = 0; d < 3.5; d += .07) { i = clamp(Math.round((u + cx * d - lo) / du), 1, nc - 1); j = clamp(Math.round((y + cy * d - Y0) / dy), 1, nr - 1); if (this.gone[this.cell(Math.min(nc - 1, i), Math.min(nr - 1, j))] < GONE) break; }
      return [i, j]; };
    const walk = (i, j, ang, len, width, branch) => {
      const cx = Math.cos(ang), cy = Math.sin(ang); let gone = 0, wx = 0, wy = 0;
      while (gone < len && this.cracks.length < 1400) {
        const want = Math.atan2(cy * gone + cy * .2 - wy, cx * gone + cx * .2 - wx), a = want + (rnd() - .5) * 1.5;
        const bond = ((i + (j & 1)) & 1) === 0, vertical = Math.abs(Math.sin(a)) * (bond ? 1.5 : .8) > Math.abs(Math.cos(a));
        const ni = vertical ? i : i + Math.sign(Math.cos(a) || 1), nj = vertical ? j + Math.sign(Math.sin(a) || 1) : j; if (ni < 0 || ni > nc || nj < 0 || nj > nr) break;
        const step = vertical ? dy : du; this.cracks.push(i, j, ni, nj, width * Math.max(.12, 1 - gone / len)); wx += (ni - i) * du; wy += (nj - j) * dy; i = ni; j = nj; gone += step;
        if (branch && gone > len * .3 && rnd() < .06) walk(i, j, ang + (rnd() < .5 ? -1 : 1) * (.6 + rnd() * .7), len * .4, width * .6, false);
      }
    };
    for (let k = 0; k < n; k++) { const a = turn + (k + (rnd() - .5) * .7) / n * 6.283; angles.push((a % 6.283 + 6.283) % 6.283); walk(...start(a), a, L * (.55 + rnd() * .75) * (Math.sin(a) < -.5 ? .5 : 1), Math.min(.022, .009 + p / 3e6), true); }
    angles.sort((a, b) => a - b); const R = rnd() * 100, amp = Math.min(.055, .012 + p / 900000);
    for (let j = 0; j < nr; j++) for (let i = 2; i < nc - 2; i++) { const a = lo + (this.brick(i, j) * 2 + 1 - (j & 1)) * du - u, b = this.cy(j) - y, d = Math.hypot(a, b * 1.2), R2 = Math.max(rx * 1.8, L); if (d > R2) continue;
      const th = (Math.atan2(b, a) + 6.283) % 6.283; let s = 0; while (s < angles.length && angles[s] < th) s++; s %= angles.length; const ring = d > R2 * .55 ? 1 : 0;
      const k = this.cell(i, j), f = 1 - d / R2; this.off[k] = clamp(this.off[k] + (h2(s + R, ring) - .45) * 2 * amp * Math.min(1, f * 2), -.07, .09); }
  }
  // nothing hangs in the air; a wall knocked through down to shin height loses its last courses too, and so does a sagging top
  settle(range, ceiling) {
    const { nc, nr, gone, dmg, glass } = this;
    for (let i = 0; i < nc; i++) { const cu = this.cu(i); if (cu < range[0] || cu > range[1]) continue; const g = this.groundAt?.(cu) ?? 0;
      let through = 0, total = 0, top = -1; for (let j = 0; j < nr; j++) { const h = this.cy(j) - g, s = gone[this.cell(i, j)]; if (h > .45 && h < 1.2) { total++; through += s === GONE; } if (s === GONE && !glass[this.cell(i, j)]) top = j; }
      if (total && through > total * .8) for (let j = 0; j < nr; j++) { const h = this.cy(j) - g, k = this.cell(i, j); if (h < 1.2 && h > -.2) gone[k] = GONE; }
      if (top >= 0 && through > total * .8) { const h = this.cy(top) - g; if (h > 1.4 && h < 1.85) for (let j = top; j < nr; j++) { const k = this.cell(i, j), a = this.cy(j) - g; if (a < 1.85 && this.cy(j) <= ceiling && dmg[k] > .45 && gone[k] !== OPENING) gone[k] = GONE; } } }
    const e = this.total > 30000 && this.extent();
    if (e && e.u1 - e.u0 > 2) { const mid = (e.u0 + e.u1) / 2, half = (e.u1 - e.u0) / 2, rise = Math.min(1.1, (half - .8) * .45 + this.total / 400000);
      for (let i = 2; i < nc - 2; i++) { const cu = this.cu(i), a = (cu - mid) / (half * .8); if (Math.abs(a) >= 1 || cu < range[0] || cu > range[1]) continue;
        const crown = Math.min(ceiling, e.top + rise) - 1.5 * rise * a * a + (noise(cu * 3.1, this.seed * 31) - .5) * .6 + (h2(i >> 1, this.seed * 7) - .5) * .2; let j = 0; while (j < nr && !(this.cy(j) > 1.5 && gone[this.cell(i, j)] === GONE)) j++;
        if (j < nr) for (; j < nr && this.cy(j) <= crown; j++) { const k = this.cell((((i + (j & 1)) >> 1) << 1) - (j & 1) + (i === 2 ? 1 : 0), j); for (const c of [k, k + 1]) if (gone[c] !== OPENING && this.cy(j) <= crown) gone[c] = GONE; } } }
    const seen = new Uint8Array(nc * nr), stack = [];
    const visit = k => { if (!seen[k] && gone[k] < GONE) { seen[k] = 1; stack.push(k); } };
    for (let j = 0; j < nr; j++) { visit(this.cell(0, j)); visit(this.cell(nc - 1, j)); } for (let i = 0; i < nc; i++) visit(this.cell(i, nr - 1));
    while (stack.length) { const k = stack.pop(), i = k % nc, j = (k - i) / nc; if (i) visit(k - 1); if (i < nc - 1) visit(k + 1); if (j) visit(k - nc); if (j < nr - 1) visit(k + nc); }
    for (let k = 0; k < seen.length; k++) if (!seen[k] && gone[k] < GONE) { const j = Math.floor(k / nc); if (this.cy(j) > 0) gone[k] = GONE; }
  }
  // windows upstairs: the nearer the wall gave way below them, the worse they hang
  tear(u, y, p, out) {
    const { nc, nr, du, dy, lo } = this;
    for (const win of this.windows.values()) {
      if (win.felled) continue;
      const shw = win.hasShutters ? 1.08 : win.hw + .22;
      let wg = 0, wt = 0; for (let j = 0; j < nr; j++) { const cy = this.cy(j); if (cy < win.y0 - .1 || cy > win.y1 + .1) continue; for (let i = 0; i < nc; i++) { const cu = this.cu(i); if (Math.abs(cu - win.uc) > shw) continue; wt++; if (this.gone[this.cell(i, j)] >= GONE) wg++; } }
      if (wt && wg / wt > .55) {
        win.felled = true; (out.felled ||= []).push(win);
        for (let j = 0; j < nr; j++) { const cy = this.cy(j); if (cy < win.y0 - .1 || cy > win.y1 + .1) continue; for (let i = 0; i < nc; i++) { if (Math.abs(this.cu(i) - win.uc) > shw) continue; const k = this.cell(i, j); if (this.gone[k] === OPENING || this.mask[k] || this.glass[k]) this.gone[k] = GONE; } }
        continue;
      }
      if (wt && wg / wt > .3) continue;      // the window already fell inside a blasted hole: no frame left hanging in the void
      let top = -1e9; const a = clamp(Math.floor((win.uc - 1.3 - lo) / du), 0, nc - 1), b = clamp(Math.ceil((win.uc + 1.3 - lo) / du), 0, nc - 1);
      for (let i = a; i <= b; i++) for (let j = nr - 1; j >= 0; j--) if (this.gone[this.cell(i, j)] === GONE && !this.glass[this.cell(i, j)]) { top = Math.max(top, this.cy(j)); break; }
      const gap = win.y0 - top, near = Math.abs(win.uc - u) < 2.6;
      const severity = top > -1e8 && gap < 1.75 ? 2 : (top > -1e8 && gap < 2.7) || (near && this.total > 26000) ? 1 : 0;
      if (severity <= win.severity) continue; if (!win.severity) { win.tilt = (h2(win.uc, this.seed) - .5) * 2; win.side = win.uc > u ? -1 : 1; }
      win.severity = severity; out.torn.push(win);
      // the painted window goes, and its painted shutters with it
      for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) { const cu = Math.abs(this.cu(i) - win.uc), cy = this.cy(j), k = this.cell(i, j);
        if (cu < win.hw + .02 && cy > win.y0 - .02 && cy < win.y1 + .02) this.gone[k] = OPENING; else if (win.hasShutters && cu < 1.06 && cy > win.y0 - .06 && cy < win.y1 + .06) this.mask[k] = 1; }
    }
  }
  // is the masonry gone, or loose, at (u, y)?
  broken(u, y) {
    const i = Math.floor((u - this.lo) / this.du), j = Math.round((y - this.cy(0)) / this.dy);
    return i >= 0 && i < this.nc && j >= 0 && j < this.nr && this.gone[this.cell(i, j)] > 0;
  }
  // the stretches along u that somebody can walk through
  gapsOf(height) {
    const out = []; let from = -1;
    for (let i = 0; i <= this.nc; i++) { let open = i < this.nc && this.holes > 0;
      if (open) { const g = this.ground(this.cu(i), height); for (let j = 0; j < this.nr && open; j++) { const h = this.cy(j) - g; if (h > .42 && h < 1.72 && this.gone[this.cell(i, j)] !== GONE) open = false; } if (this.top - g < 1.9) open = false; }
      if (open && from < 0) from = i; if (!open && from >= 0) { const a = this.lo + from * this.du, b = this.lo + i * this.du; if (b - a >= .82) out.push([a, b]); from = -1; } }
    return out;
  }
  // how high and how wide the opening is: for the slab above and the heap below
  extent() {
    let u0 = 1e9, u1 = -1e9, top = -1e9;
    for (let j = 0; j < this.nr; j++) for (let i = 0; i < this.nc; i++) if (this.gone[this.cell(i, j)] === GONE) { u0 = Math.min(u0, this.cu(i)); u1 = Math.max(u1, this.cu(i)); top = Math.max(top, this.cy(j)); }
    return u1 > u0 ? { u0, u1, top } : null;
  }

  // ---- drawing
  mesh(name, material) {
    let m = this.meshes[name]; if (!m) { m = this.meshes[name] = new THREE.Mesh(new THREE.BufferGeometry(), material); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); }
    return m;
  }
  field(a, u, y) {
    const nc = this.nc, x = clamp((u - this.lo) / this.du, 0, nc - 1e-4), z = clamp((y - Y0) / this.dy, 0, this.nr - 1e-4), i = x | 0, j = z | 0, f = x - i, g = z - j, k = j * (nc + 1) + i;
    return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + nc + 1] * (1 - f) + a[k + nc + 2] * f) * g;
  }
  // forced to zero along the border so that the panel stays joined to the wall around it
  taper(u, y) { const e = Math.min(u - this.lo, this.hi - u, this.top - y); return e <= .001 ? 0 : e >= .35 ? 1 : e / .35; }
  // depth of the surface of cell k at (u, y)
  W(k, u, y) {
    const i = k % this.nc, j = (k - i) / this.nc, t = this.taper(u, y); if (!t) return 0;
    let w = this.field(this.depth, u, y) + this.off[k] + this.edge[k] + this.tu[k] * (u - this.cu(i)) + this.ty[k] * (y - this.cy(j));
    if (this.gone[k] === HALF) w = Math.max(w + WYTHE, WYTHE - .04);
    return clamp(w, -.2, THICK - .07) * t;
  }
  // bricks on the rim of the opening are loose: they stick out, sink or sit askew, both halves together
  *loosenSteps() {
    const { nc, nr, gone } = this;
    for (let j = 0; j < nr; j++) {
      for (let i = 0; i < nc; i++) { const k = this.cell(i, j), bi = this.brick(i, j); let rim = 0;
        if (gone[k] < GONE) { for (const d of [-1, 1, -2, 2]) if (i + d >= 0 && i + d < nc && gone[k + d] === GONE) rim = Math.max(rim, Math.abs(d) === 1 ? 1 : .5); if ((j && gone[k - nc] === GONE) || (j < nr - 1 && gone[k + nc] === GONE)) rim = 1; }
        if (!rim) { this.edge[k] = this.tu[k] = this.ty[k] = 0; continue; }
        const r = h2(bi * 1.7 + this.seed * 31, j * 2.3), s = h2(j * 5.1, bi * 3.7); this.edge[k] = rim * (r < .2 ? -.08 - s * .05 : r < .45 ? .03 + s * .06 : (s - .5) * .025); this.tu[k] = rim * (h2(bi, j * 7) - .5) * (r < .45 ? .45 : .1); this.ty[k] = rim * (h2(j, bi * 7) - .5) * (r < .45 ? .5 : .1); }
      if ((j & 7) === 7) yield;
    }
  }
  loosen() { for (const _ of this.loosenSteps()) {} }
  // cells that look just as the city drew them
  *flagSteps() {
    const { nc, nr, gone, depth, loss, scrape, off } = this, V = nc + 1, b = this.busy;
    for (let j = 0; j < nr; j++) {
      for (let i = 0; i < nc; i++) { const k = this.cell(i, j), v = j * V + i; b[k] = 0;
        if (gone[k] || off[k] || this.mask[k] || this.edge[k] || depth[v] || depth[v + 1] || depth[v + V] || depth[v + V + 1] || loss[v] || loss[v + 1] || loss[v + V] || loss[v + V + 1] || scrape[v] || scrape[v + 1] || scrape[v + V] || scrape[v + V + 1]) b[k] = 1; }
      if ((j & 7) === 7) yield;
    }
  }
  flag() { for (const _ of this.flagSteps()) {} }
  // greedy rectangles of undamaged cells [i0, i1, j0, j1) within the given bounds
  blocks(i0, i1, j0, j1) {
    const out = []; let open = new Map();
    for (let j = j0; j < j1; j++) { const next = new Map(); for (let i = i0; i < i1;) { if (this.busy[this.cell(i, j)]) { i++; continue; } let e = i + 1; while (e < i1 && !this.busy[this.cell(e, j)]) e++;
        const key = i * 1000 + e; let r = open.get(key); if (r) r[3] = j + 1; else out.push(r = [i, e, j, j + 1]); next.set(key, r); i = e; } open = next; }
    return out;
  }
  // where the plaster is off: above zero at a lattice vertex
  bare(i, j) { const v = j * (this.nc + 1) + i, l = this.loss[v]; if (l <= 0) return -1; const u = i * this.du, y = j * this.dy; return l + (noise(u * 2.6 + this.seed * 40, y * 3.1) - .5) * .85 + (noise(u * 9, y * 11) - .5) * .3 - .82; }

  buildSteps(all) { return this._buildSteps(all); }
  *_buildSteps(all) {
    if (this.pendingCore && !all) { yield* this.coreSteps(this.pendingCore); this.pendingCore = null; return; }
    if (this.patchDirty) { this.patchDirty = false; const groups = new Map();
      for (let q = 0; q < this.patch.length; q += 7) {
        const T = this.patch[q], mat = T.mat || this.mat.facade; let grp = groups.get(mat);
        if (!grp) groups.set(mat, grp = { mat, name: mat === this.mat.facade ? 'patch' : 'patch_' + groups.size, A: ATTRS.map(() => []), P: [] });
        for (let k = 0; k < 3; k++) { const u = this.patch[q + 1 + k * 2], y = this.patch[q + 2 + k * 2]; sample(T, u, y, S); grp.P.push(this.px(u, 0), y, this.pz(u, 0)); let n = 0; for (let a = 0; a < ATTRS.length; a++) for (let c = 0; c < ATTRS[a][1]; c++) grp.A[a].push(S[n++]); }
        if (((q / 7) & 255) === 255) yield;
      }
      // keep the original material of every face (the facade shader, a textured overlay, …)
      for (const grp of groups.values()) { set(this.mesh(grp.name, grp.mat), grp.P, ATTRS.map((a, i) => [a[0], grp.A[i], a[1]])); this.meshes[grp.name].visible = grp.P.length > 0; }
      const used = new Set([...groups.values()].map(g => g.name));
      for (const name of Object.keys(this.meshes)) if ((name === 'patch' || name.startsWith('patch_')) && !used.has(name)) this.meshes[name].visible = false;
      yield; }
    if (!this.dirty) return; this.dirty = false;
    yield* this.loosenSteps(); yield* this.flagSteps();
    const P = [], N = [], C = [], U = [], I = [], G = [], D = [], Q = [], iso = [], e = .03;
    const { nc, nr, du, dy, lo, gone, nx, nz, tx, tz } = this;
    let T, k = 0, bare = 0, flat = false;
    const vert = (u, y) => {
      sample(T, u, y, S); let w = 0, a = 0, b = 0, ao = 0, sc = 0;
      if (!flat) { const t = this.taper(u, y); w = this.W(k, u, y) + (bare > 0 ? PLASTER * t : 0); const i = k % nc;
        a = (this.field(this.depth, u + e, y) - this.field(this.depth, u - e, y)) / (2 * e) * t + this.tu[k]; b = (this.field(this.depth, u, y + e) - this.field(this.depth, u, y - e)) / (2 * e) * t + this.ty[k];
        ao = Math.max(0, w) + (gone[k] === HALF ? .1 : 0); sc = this.field(this.scrape, u, y); }
      const l = Math.hypot(1, a, b);
      P.push(this.px(u, w), y, this.pz(u, w)); N.push((nx + tx * a) / l, b / l, (nz + tz * a) / l);
      C.push(S[3], S[4], S[5]); U.push(S[6], S[7]); I.push(S[8], S[9], S[10], S[11]); G.push(S[12]); D.push(bare, flat ? 0 : Math.min(1, this.field(this.loss, u, y)), ao, sc); Q.push((u - lo) / du * DU, (y - Y0) / dy * DY);
    };
    const fan = q => { for (let n = 2; n + 3 < q.length; n += 2) { vert(q[0], q[1]); vert(q[n], q[n + 1]); vert(q[n + 2], q[n + 3]); } };
    for (T of this.src) {
      const t = T.tri, i0 = clamp(Math.floor((Math.min(t[0], t[2], t[4]) - lo) / du), 0, nc - 1), i1 = clamp(Math.ceil((Math.max(t[0], t[2], t[4]) - lo) / du), 1, nc);
      const j0 = clamp(Math.floor((Math.min(t[1], t[3], t[5]) - Y0) / dy), 0, nr - 1), j1 = clamp(Math.ceil((Math.max(t[1], t[3], t[5]) - Y0) / dy), 1, nr);
      flat = true; bare = 0;
      for (const [a, b, c, d] of this.blocks(i0, i1, j0, j1)) { const q = rect(t, lo + a * du, b === nc ? this.hi : lo + b * du, Y0 + c * dy, Y0 + d * dy); if (q.length >= 6) fan(q); }
      flat = false;
      for (let j = j0; j < j1; j++) { for (let i = i0; i < i1; i++) {
        k = j * nc + i; if (!this.busy[k] || gone[k] >= GONE) continue; const x0 = lo + i * du, y0 = Y0 + j * dy, q = rect(t, x0, x0 + du, y0, y0 + dy); if (q.length < 6) continue;
        if (gone[k] === HALF) { bare = 1; fan(q); continue; }
        const f00 = this.bare(i, j), f10 = this.bare(i + 1, j), f01 = this.bare(i, j + 1), f11 = this.bare(i + 1, j + 1), m = this.mask[k] ? -1 : 0;
        if (f00 <= 0 && f10 <= 0 && f01 <= 0 && f11 <= 0) { bare = m; fan(q); continue; }
        if (f00 > 0 && f10 > 0 && f01 > 0 && f11 > 0) { bare = 1; fan(q); continue; }
        // the edge of the fallen plaster crosses this cell: split it along that line
        const F = (u, y) => { const a = (u - x0) / du, b = (y - y0) / dy; return (f00 * (1 - a) + f10 * a) * (1 - b) + (f01 * (1 - a) + f11 * a) * b; };
        const on = [], off = [], cut = [];
        for (let n = 0; n < q.length; n += 2) { const nn = (n + 2) % q.length, a = F(q[n], q[n + 1]), b = F(q[nn], q[nn + 1]); (a > 0 ? on : off).push(q[n], q[n + 1]);
          if ((a > 0) !== (b > 0)) { const s = a / (a - b), u = q[n] + (q[nn] - q[n]) * s, y = q[n + 1] + (q[nn + 1] - q[n + 1]) * s; on.push(u, y); off.push(u, y); cut.push(u, y); } }
        bare = 1; if (on.length >= 6) fan(on); bare = m; if (off.length >= 6) fan(off);
        if (cut.length === 4) iso.push(k, cut[0], cut[1], cut[2], cut[3]);
      } if ((j & 7) === 7) yield; }
    }
    set(this.mesh('panel', this.mat.damaged), P, [['normal', N, 3], ['color', C, 3], ['aUv', U, 2], ['aInfo', I, 4], ['aGround', G, 1], ['aDm', D, 4], ['aQ', Q, 2]]); yield;
    if (all) { this.pendingCore = null; yield* this.coreSteps(iso); } else this.pendingCore = iso;
  }
  build(all) { for (const _ of this.buildSteps(all)) {} }
  // everything that was not there before: the edges of plates and plaster, the thickness of the wall, cracks, the slab, windows
  core(iso) { for (const _ of this.coreSteps(iso)) {} }
  *coreSteps(iso) {
    const P = [], C = [], G = [], Q = [], { nc, nr, du, dy, lo, gone, nx, nz, tx, tz } = this;
    const push = (u, y, w, c, pat) => { const x = this.px(u, w), z = this.pz(u, w); P.push(x, y, z); C.push(c.r, c.g, c.b); G.push(this.lift(x, z)); Q.push(Math.abs(u) > 1e-9 ? u + w : w, y + w * .2, pat); };
    const quad = (a, b, c, d, col, pat = 0) => { const v = [a, b, c, d]; for (const k of [0, 1, 2, 0, 2, 3]) push(v[k][0], v[k][1], v[k][2], col, pat); };
    // eight corners: front face a0..a3, back face b0..b3, each [u, y, w]
    const hexa = (a, b, col, pat = 0, front = col) => { quad(a[0], a[1], a[2], a[3], front, pat); quad(b[1], b[0], b[3], b[2], col, pat); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; quad(a[k], b[k], b[n], a[n], col, pat); } };
    const box = (u0, u1, y0, y1, w0, w1, col, pat = 0) => hexa([[u0, y0, w0], [u1, y0, w0], [u1, y1, w0], [u0, y1, w0]], [[u0, y0, w1], [u1, y0, w1], [u1, y1, w1], [u0, y1, w1]], col, pat);
    const solid = k => gone[k] < GONE;
    // the thickness of the wall in layers, from the face at depth f to the room
    const layers = (ua, ya, ub, yb, fa, fb, brick, plastered, half) => {
      const stops = [];
      if (plastered) stops.push([PLASTER, PLASTERC, 0]);
      stops.push([WYTHE - .012, brick, 1], [WYTHE + .012, MORTAR, 0], [THICK - .028, half, 1], [THICK, INNER, 0]);
      let a = fa, b = fb; for (let s = 0; s < stops.length; s++) { const [to, col, pat] = stops[s], na = s === 0 && plastered ? fa + PLASTER : Math.max(a, to), nb = s === 0 && plastered ? fb + PLASTER : Math.max(b, to);
        if (na > a + .002 || nb > b + .002) quad([ua, ya, a], [ub, yb, b], [ub, yb, nb], [ua, ya, na], col, pat); a = na; b = nb; }
    };
    for (let j = 0; j < nr; j++) {
      for (let i = 0; i < nc; i++) {
        const k = j * nc + i; if (!this.busy[k] || !solid(k) || !this.shade[k]) continue;      // where there never was wall, no broken edge either
      const u0 = lo + i * du, u1 = u0 + du, y0 = Y0 + j * dy, y1 = y0 + dy, bi = this.brick(i, j), col = brickColour(h2(bi + this.seed * 9, j)), col2 = brickColour(h2(bi, j * 3 + 1));
      // the broken edge towards a missing neighbour
      const plastered = gone[k] === SOLID && this.bare(i, j) <= 0;
      if (i && gone[k - 1] === GONE) layers(u0, y0, u0, y1, this.W(k, u0, y0), this.W(k, u0, y1), col, plastered, col2);
      if (i < nc - 1 && gone[k + 1] === GONE) layers(u1, y1, u1, y0, this.W(k, u1, y1), this.W(k, u1, y0), col, plastered, col2);
      if (j && gone[k - nc] === GONE) layers(u1, y0, u0, y0, this.W(k, u1, y0), this.W(k, u0, y0), col, plastered, col2);
      if (j < nr - 1 && gone[k + nc] === GONE) layers(u0, y1, u1, y1, this.W(k, u0, y1), this.W(k, u1, y1), col, plastered, col2);
      // the step between two plates that have moved apart
      for (const [other, a, b] of [[i < nc - 1 ? k + 1 : -1, [u1, y0], [u1, y1]], [j < nr - 1 ? k + nc : -1, [u0, y1], [u1, y1]]]) {
        if (other < 0 || gone[other] === GONE || !this.shade[other]) continue; const oa = gone[other] === OPENING ? 0 : this.W(other, a[0], a[1]), ob = gone[other] === OPENING ? 0 : this.W(other, b[0], b[1]), wa = this.W(k, a[0], a[1]), wb = this.W(k, b[0], b[1]);
        if (Math.abs(wa - oa) < .006 && Math.abs(wb - ob) < .006) continue;
        const deep = gone[k] === HALF || gone[other] === HALF; quad([a[0], a[1], wa], [b[0], b[1], wb], [b[0], b[1], ob], [a[0], a[1], oa], deep ? col : Math.abs(wa - oa) > .045 ? MORTAR : SHADOW, deep ? 1 : 0);
        }
      }
      if ((j & 7) === 7) yield;
    }
    // the edge of the plaster slabs that are still on
    for (let n = 0; n < iso.length; n += 5) { const k = iso[n], a = [iso[n + 1], iso[n + 2]], b = [iso[n + 3], iso[n + 4]], wa = this.W(k, a[0], a[1]), wb = this.W(k, b[0], b[1]);
      quad([a[0], a[1], wa], [b[0], b[1], wb], [b[0], b[1], wb + PLASTER * this.taper(b[0], b[1])], [a[0], a[1], wa + PLASTER * this.taper(a[0], a[1])], PLASTERC); }
    yield;
    // cracks
    for (let n = 0; n < this.cracks.length; n += 5) {
      const i0 = this.cracks[n], j0 = this.cracks[n + 1], i1 = this.cracks[n + 2], j1 = this.cracks[n + 3], wd = this.cracks[n + 4], flat = j0 === j1;
      const a = flat ? (j0 > 0 && j0 < nr ? this.cell(Math.min(i0, i1), j0 - 1) : -1) : (i0 > 0 && i0 < nc ? this.cell(i0 - 1, Math.min(j0, j1)) : -1), b = flat ? this.cell(Math.min(i0, i1), Math.min(j0, nr - 1)) : this.cell(Math.min(i0, nc - 1), Math.min(j0, j1));
      if (a < 0 || !solid(a) || !solid(b) || !this.shade[a] || !this.shade[b] || gone[a] === OPENING || gone[b] === OPENING) continue;
      const u0 = lo + i0 * du, y0 = Y0 + j0 * dy, u1 = lo + i1 * du, y1 = Y0 + j1 * dy;
      for (const c of [a, b]) { const s = c === a ? -1 : 1, ou = flat ? 0 : s * wd, oy = flat ? s * wd : 0, w0 = this.W(c, u0, y0) - .004, w1 = this.W(c, u1, y1) - .004;
        quad([u0, y0, w0], [u1, y1, w1], [u1 + ou, y1 + oy, w1], [u0 + ou, y0 + oy, w0], CRACK); }
      if (((n / 5) & 511) === 511) yield;
    }
    yield;
    // the inner face of the wall, seen from the room
    if (this.holes) { const lim = Math.min(nr, Math.ceil(((Math.max(this.ceil ?? 3.5, this.top) + .1) - Y0) / dy));
      const there = k => solid(k) && this.shade[k];      // where there never was wall (an archway, a passage) it has no inner face
      for (let j = 0; j < lim; j++) { for (let i = 0; i < nc;) { if (!there(j * nc + i)) { i++; continue; } let e = i + 1; while (e < nc && there(j * nc + e)) e++;
        quad([lo + e * du, Y0 + j * dy, THICK], [lo + i * du, Y0 + j * dy, THICK], [lo + i * du, Y0 + (j + 1) * dy, THICK], [lo + e * du, Y0 + (j + 1) * dy, THICK], INNER); i = e; } if ((j & 15) === 15) yield; } }
    yield; this.slab(quad, hexa, box); yield; this.niches(quad, box); yield; this.frames(quad, hexa, box); yield; this.heap(quad, hexa); yield;
    const m = this.mesh('core', this.mat.inside); m.visible = P.length > 0;
    set(m, P, [['color', C, 3], ['aGround', G, 1], ['aQ', Q, 3]]); if (P.length) m.geometry.computeVertexNormals();
  }
  buildSync(all) { this.build(all); }
  // what stays at the foot of the wall: broken bricks, lumps and dust, heaped on both sides. It only grows.
  heap(quad, hexa) {
    let n = 0, sum = 0, u0 = 1e9, u1 = -1e9;
    for (let k = 0; k < this.gone.length; k++) {
      const s = this.gone[k]; if (s !== HALF && s !== GONE || this.glass[k]) continue;
      const i = k % this.nc, j = (k - i) / this.nc, u = this.cu(i), g = this.groundAt?.(u) ?? 0;
      if (this.cy(j) > g + 2.7) continue;      // rubble only piles up at the foot of the wall, not from upper-floor holes
      n += s === GONE ? 1 : .5; sum += u; u0 = Math.min(u0, u); u1 = Math.max(u1, u);
    }
    let peeled = 0; for (let k = 0; k < this.loss.length; k++) { const row = Math.floor(k / (this.nc + 1)), u = this.cu(k % (this.nc + 1)); if (this.cy(row) > (this.groundAt?.(u) ?? 0) + 2.7) continue; peeled += Math.min(1, this.loss[k]); }
    const amount = n + peeled * .12; if (amount < 6) return;
    const mid = n ? sum / n : this.hitAt ?? 0, spread = Math.max(.6, (u1 - u0) * .62), high = Math.min(.5, .06 + amount * .0011), count = Math.min(300, Math.round(amount * .55)), rnd = (k, c) => h2(k * 1.37 + c * 19.1, this.seed * 91 + c);
    this.mound = { mid, spread, high, inside: !!this.room && this.holes > 30 };      // its shape is solid too: layers/breach.js
    for (let k = 0; k < count; k++) {
      const inside = this.room && this.holes > 30 && k % 5 < 2, a = (rnd(k, 1) + rnd(k, 2) - 1) * spread * 1.25, f = rnd(k, 3) ** 1.7, u = mid + a, w = inside ? THICK + .05 + f * 1.1 : -.04 - f * 1.25;
      const top = high * Math.max(0, 1 - (a / (spread * 1.3)) ** 2) * (1 - f), g = this.ground(u, this.height), x = this.px(u, w), z = this.pz(u, w), slope = this.level == null ? 0 : this.height(x, z) - (this.level + this.gx * (x - this.x) + this.gz * (z - this.z)) - g;
      const big = rnd(k, 4) < .16, lx = (big ? .2 + rnd(k, 5) * .14 : .05 + rnd(k, 5) * .1) / 2, ly = (big ? .075 : .02 + rnd(k, 6) * .045) / 2, lz = (.05 + rnd(k, 7) * (big ? .12 : .07)) / 2;
      const y = g + slope + Math.max(ly * .7, top * (.45 + .55 * rnd(k, 8))), t = rnd(k, 9) * 6.3, tip = (rnd(k, 10) - .5) * 1.1, roll = (rnd(k, 11) - .5) * .9, c = Math.cos(t), s = Math.sin(t);
      const P = (p, q, r) => { const yy = q * Math.cos(tip) - r * Math.sin(tip) + p * Math.sin(roll), rr = q * Math.sin(tip) + r * Math.cos(tip); return [u + p * c - rr * s, y + yy, w + p * s + rr * c]; };
      const kind = rnd(k, 12), col = kind < .62 ? brickColour(rnd(k, 13)) : kind < .82 ? PLASTERC : kind < .97 ? MORTAR : WOOD;
      hexa([P(-lx, -ly, -lz), P(lx, -ly, -lz), P(lx, ly, -lz), P(-lx, ly, -lz)], [P(-lx, -ly, lz), P(lx, -ly, lz), P(lx, ly, lz), P(-lx, ly, lz)], col, kind < .62 ? 1 : 0);
    }
    // the fine stuff under it all, a ragged skirt on the pavement
    for (const [dir, from, reach] of [[-1, -.02, .5 + high * 2], [1, THICK + .02, this.holes > 30 && this.room ? .9 : 0]]) { if (!reach) continue;
      const N = 22, edge = i => { const a = (i / N * 2 - 1), u = mid + a * spread * 1.15, d = reach * Math.sqrt(Math.max(0, 1 - a * a)) * (.25 + rnd(i, 14 + dir) * .95), w = from + dir * d; return [u, w]; };
      for (let i = 0; i < N; i++) { const [a, wa] = edge(i), [b, wb] = edge(i + 1), at = (u, w, h) => { const x = this.px(u, w), z = this.pz(u, w); return [u, (this.level == null ? 0 : this.height(x, z) - (this.level + this.gx * (x - this.x) + this.gz * (z - this.z))) + h, w]; };
        quad(at(a, from, high * .45 * Math.max(0, 1 - ((a - mid) / spread) ** 2)), at(b, from, high * .45 * Math.max(0, 1 - ((b - mid) / spread) ** 2)), at(b, wb, .022), at(a, wa, .022), RUBBLE); } }
  }
  // the floor above, where the opening reaches it: tiles, rubble fill, boards and the joists, snapped off and sagging
  slab(quad, hexa, box) {
    const room = this.room, ext = room && this.holes && this.extent(); if (!ext) return;
    const y = (this.groundAt?.((room.u0 + room.u1) / 2) ?? 0) + room.H; if (ext.top < y - .9) return;
    const a = Math.max(room.u0, ext.u0 - .5), b = Math.min(room.u1, ext.u1 + .5), rnd = k => h2(k * 7.31, this.seed * 17);
    const openAt = (u, h) => { const i = Math.floor((u - this.lo) / this.du), j = Math.floor((h - Y0) / this.dy); return i >= 0 && i < this.nc && j >= 0 && j < this.nr && this.gone[this.cell(i, j)] === GONE; };
    if (ext.top > y + .4 && !this.upper) {      // what shows of the floor above: its back wall and sides, papered and bare
      const u0 = Math.max(this.lo + .05, ext.u0 - .35), u1 = Math.min(this.hi - .05, ext.u1 + .35), y0 = y + .3, y1 = Math.min(this.top - .05, ext.top + .25), d = 1.5, paper = [PLASTERC, rgb(0x9fae9c), rgb(0xc7a58c)][(this.seed * 3) | 0];
      quad([u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d], paper); quad([u0, y0, THICK], [u0, y0, d], [u0, y1, d], [u0, y1, THICK], paper); quad([u1, y0, d], [u1, y0, THICK], [u1, y1, THICK], [u1, y1, d], paper); quad([u0, y1, THICK], [u0, y1, d], [u1, y1, d], [u1, y1, THICK], DARK); quad([u0, y0, THICK], [u1, y0, THICK], [u1, y0, d], [u0, y0, d], OLDWOOD, 3);
      box(u0 + .2, u0 + .75, y0, y0 + .5, d - .45, d - .02, WOOD, 3); box((u0 + u1) / 2, (u0 + u1) / 2 + .5, y0 + .75, y0 + 1.2, d - .04, d - .01, OLDWOOD, 3);
    }
    // the front of the slab is jagged: every piece broke at its own depth
    for (let u = a, n = 0; u < b - .02; n++) { const w = .1 + rnd(n) * .2, e = Math.min(b, u + w), broken = openAt((u + e) / 2, y + .15), f = broken ? -.01 + rnd(n + 90) * .22 : THICK, sag = broken && rnd(n + 40) < .35 ? rnd(n + 7) * .11 : 0;
      for (const [y0, y1, col, pat, d] of [[y + .17, y + .2, OLDWOOD, 3, 0], [y + .2, y + .265, FILL, 0, .03], [y + .265, y + .3, TERRACOTTA, 0, -.02]])
        hexa([[u, y0 - sag, f + d], [e, y0 - sag * .8, f + d + .02], [e, y1 - sag * .8, f + d + .01], [u, y1 - sag, f + d - .01]], [[u, y0, THICK + .1], [e, y0, THICK + .1], [e, y1, THICK + .1], [u, y1, THICK + .1]], col, pat);
      u = e; }
    for (let u = a + .2, n = 0; u < b - .1; u += .55, n++) { const over = openAt(u, y + .08), droop = over ? (rnd(n + 3) < .55 ? .1 + rnd(n + 5) * .4 : rnd(n + 8) * .04) : 0, front = over ? -.14 + rnd(n + 11) * .34 : THICK, hinge = front + .75;
      const end = [[u - .06, y + .02 - droop, front], [u + .06, y + .02 - droop, front + rnd(n + 13) * .08], [u + .06, y + .17 - droop, front + .06], [u - .06, y + .17 - droop, front + .14]], back = [[u - .06, y + .02, hinge], [u + .06, y + .02, hinge], [u + .06, y + .17, hinge], [u - .06, y + .17, hinge]];
      hexa(end, back, WOOD, 3, SPLINTER); box(u - .06, u + .06, y + .02, y + .17, hinge, room.D - .02, WOOD, 3);
      if (over) for (let s = 0; s < 3; s++) { const x = u - .05 + s * .04, len = .05 + rnd(n * 3 + s) * .14; quad([x, y + .04 + s * .04 - droop, front + .02], [x + .03, y + .05 + s * .04 - droop, front + .02], [x + .012, y + .03 + s * .03 - droop - len * .5, front - len], [x + .012, y + .03 + s * .03 - droop - len * .5, front - len], SPLINTER, 3); } }
  }
  // windows torn loose upstairs and shop frames left hanging below
  frames(quad, hexa, box) {
    const { nc, nr } = this;
    for (const w of this.windows.values()) { if (!w.severity || w.felled) continue;
      { const shw = w.hasShutters ? 1.08 : w.hw + .22; let wg = 0, wt = 0; for (let j = 0; j < nr; j++) { const cy = this.cy(j); if (cy < w.y0 - .1 || cy > w.y1 + .1) continue; for (let i = 0; i < nc; i++) { const cu = this.cu(i); if (Math.abs(cu - w.uc) > shw) continue; wt++; if (this.gone[this.cell(i, j)] >= GONE) wg++; } } if (wt && wg / wt > .5) continue; }
      const { uc, y0, y1, hw, severity } = w, yc = (y0 + y1) / 2, hh = (y1 - y0) / 2, bad = severity > 1, ang = w.side * (bad ? .17 : .055) * (.7 + Math.abs(w.tilt) * .6), drop = bad ? .16 : .035, outw = bad ? .1 : .03;
      // the reveal behind, dark
      const d = .4; quad([uc - hw, y0, d], [uc + hw, y0, d], [uc + hw, y1, d], [uc - hw, y1, d], DARK);
      for (const [a, b] of [[[uc - hw, y0], [uc + hw, y0]], [[uc + hw, y0], [uc + hw, y1]], [[uc + hw, y1], [uc - hw, y1]], [[uc - hw, y1], [uc - hw, y0]]]) quad([a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], d], [a[0], a[1], d], DARK);
      // the wooden frame, out of true: turned in its own plane, slumped, its top leaning out
      const c = Math.cos(ang), s = Math.sin(ang), at = (a, b, depth) => [uc + a * c - b * s, yc + a * s + b * c - drop, depth - outw * (b / hh + 1) * .5 + .03];
      const bar = (a0, a1, b0, b1, col, pat, d0 = -.02, d1 = .05) => hexa([at(a0, b0, d0), at(a1, b0, d0), at(a1, b1, d0), at(a0, b1, d0)], [at(a0, b0, d1), at(a1, b0, d1), at(a1, b1, d1), at(a0, b1, d1)], col, pat);
      bar(-hw, -hw + .07, -hh, hh, OLDWOOD, 3); bar(hw - .07, hw, -hh, bad ? hh * .55 : hh, OLDWOOD, 3); bar(-hw, hw, -hh, -hh + .08, OLDWOOD, 3); bar(-hw, bad ? hw * .4 : hw, hh - .08, hh, OLDWOOD, 3); bar(-.025, .025, -hh, bad ? hh * .2 : hh, OLDWOOD, 3); bar(-hw, hw, hh * .18, hh * .18 + .045, OLDWOOD, 3);
      // what is left of the panes: shards along the frame
      for (let n = 0; n < (bad ? 9 : 16); n++) { const r = h2(n, uc), r2 = h2(uc, n + 3), side = n % 2 ? 1 : -1, a = side * (hw - .07), b = -hh + .1 + r * (hh * 2 - .3); quad(at(a, b, .01), at(a, b + .12 + r2 * .25, .01), at(a - side * (.05 + r2 * .22), b + .06 + r * .1, .01), at(a - side * (.05 + r2 * .22), b + .06 + r * .1, .01), GLASS); }
      // the stone surround: sill broken in two, lintel cracked
      const t = w.trim, sag = bad ? .14 : .03;
      hexa([[uc - hw - .18, y0 - .14, -.09], [uc - .03, y0 - .14 - sag, -.09], [uc - .03, y0 - .02 - sag, -.09], [uc - hw - .18, y0 - .02, -.09]], [[uc - hw - .18, y0 - .14, .02], [uc - .03, y0 - .14 - sag, .02], [uc - .03, y0 - .02 - sag, .02], [uc - hw - .18, y0 - .02, .02]], t);
      if (!bad) box(uc + .02, uc + hw + .18, y0 - .14, y0 - .02, -.09, .02, t);
      hexa([[uc - hw - .14, y1 + .02, -.035], [uc - .01, y1 + .02 - sag * .7, -.035], [uc - .01, y1 + .14 - sag * .7, -.035], [uc - hw - .14, y1 + .14, -.035]], [[uc - hw - .14, y1 + .02, .02], [uc - .01, y1 + .02 - sag * .7, .02], [uc - .01, y1 + .14 - sag * .7, .02], [uc - hw - .14, y1 + .14, .02]], t);
      box(uc + .02, uc + hw + .14, y1 + .02, y1 + .14, -.035, .02, t); for (const e of [-1, 1]) box(uc + e * (hw + .07) - .06, uc + e * (hw + .07) + .06, y0, y1, -.03, .02, t);
      // shutters: one hangs from its lower pin gone, swinging from the top hinge; the other stays or has fallen
      if (w.hasShutters) for (const e of [-1, 1]) { const loose = e === w.side; if (bad && !loose && h2(uc, 5) < .6) continue;
        const turn = loose ? e * (bad ? .55 : .2) : 0, hx = uc + e * 1.0, hy = y1 - .03, ct = Math.cos(turn), st = Math.sin(turn), sh = (a, b, depth) => [hx + a * ct * 1 - b * st, hy + a * st + b * ct, depth - (loose ? -b * .08 : 0)];
        const x0 = e > 0 ? -.46 : 0, x1 = e > 0 ? 0 : .46, H = y1 - y0 - .06;
        const leaf = (a0, a1, b0, b1, d0, d1, col) => hexa([sh(a0, b0, d0), sh(a1, b0, d0), sh(a1, b1, d0), sh(a0, b1, d0)], [sh(a0, b0, d1), sh(a1, b0, d1), sh(a1, b1, d1), sh(a0, b1, d1)], col, 3);
        leaf(x0, x0 + .06, -H, 0, -.07, -.03, w.shutter); leaf(x1 - .06, x1, -H, 0, -.07, -.03, w.shutter); leaf(x0 + .06, x1 - .06, -.06, 0, -.07, -.03, w.shutter); leaf(x0 + .06, x1 - .06, -H, -H + .06, -.07, -.03, w.shutter); for (let b = -H + .07; b < -.1; b += .085) leaf(x0 + .06, x1 - .06, b, b + (loose && h2(b, uc) < .2 ? 0 : .06), -.062, -.042, w.shutter); }
    }
    // a shop or house front that has lost its glass: what is left of the joinery hangs into the opening
    const hung = [];
    for (let i = 3; i < this.nc - 3; i += 6) for (let j = this.nr - 1; j >= 0; j--) { const k = this.cell(i, j); if (this.gone[k] === GONE && this.glass[k]) { const y = this.cy(j); if (y < 3.6) hung.push([this.cu(i), y + .04, .3 + h2(i, this.seed) * .9, i]); break; } }
    for (const [u, y, h, seed] of hung) { const a = (h2(seed, 1) - .5) * .7, c = Math.cos(a), s = Math.sin(a), at = (p, q, d) => [u + p * c - q * s, y + p * s + q * c, d];
      hexa([at(-.035, -h, -.04), at(.035, -h, -.04), at(.035, 0, .02), at(-.035, 0, .02)], [at(-.035, -h, .02), at(.035, -h, .02), at(.035, 0, .08), at(-.035, 0, .08)], WOOD, 3, OLDWOOD); }
  }
  // the city's meshes get their triangles back (newest first: a later cut may have saved an already emptied one)
  restore() { for (let k = (this.undo?.length || 0) - 1; k >= 0; k--) { const [g, t, a, b, c, ...pos] = this.undo[k], I = g.index?.array; if (I) { I[t] = a; I[t + 1] = b; I[t + 2] = c; g.index.addUpdateRange(t, 3); g.index.needsUpdate = true; } else if (pos.length >= 9) { const P = g.attributes.position; P.setXYZ(a, pos[0], pos[1], pos[2]); P.setXYZ(b, pos[3], pos[4], pos[5]); P.setXYZ(c, pos[6], pos[7], pos[8]); P.needsUpdate = true; } } this.undo = null; }
  dispose() { this.group.traverse(o => o.geometry?.dispose()); }
}
function set(mesh, pos, attrs) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (const [n, a, s] of attrs) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  g.computeBoundingSphere(); mesh.geometry.dispose(); mesh.geometry = g; mesh.dispatchEvent({ type: 'towergeometrychanged' });
}
// The windows and shop fronts as the facade shader paints them: (s, y) = its aUv, [H, kind, seed, w] = its aInfo
function glassAt(s, y, H, kind, seed, w) {
  const k = Math.floor(kind + .5);
  if (k === 9) { const r = seed; if (r >= .5) return false; const cx = (s - .5) * w, hw = Math.min(w * .5 - .42, 1.45); return Math.abs(cx) < hw && y > .45 && y < 2.75; }
  if (kind < .5 || (kind > 2.5 && kind < 11)) return false; if (kind > 6.5 && k !== 12) return false;
  const G0 = kind > 1.5 ? 5 : 3.9, G = H < 7 ? Math.min(G0, H - .5) : G0, arcade = kind > 1.5 && kind < 2.5, cx = (s - Math.floor(s) - .5) * w, bay = Math.floor(s), sd = Math.round(seed * 1000);
  if (y > G) { const n = Math.max(1, Math.floor((H - G - .5) / 3.5 + .002)), fh = (H - G - .5) / n; if (fh <= 2.3) return false; const fl = Math.floor((y - G) / fh), yy = y - G - fl * fh, wh = Math.min(.95, fh * .29); return Math.abs(cx) < .5 && Math.abs(yy - .75 - wh) < wh; }
  if (arcade) return false;
  const r = ((bay * 37 + sd * 17 + (bay * bay % 29) * 11) % 97) / 97; return r > .45 && Math.abs(cx) < Math.min(1.05, w * .36) && Math.abs(y - 1.3) < 1.3;
}

// ---- materials
export function damagedMaterial(base) {
  const before = base.onBeforeCompile;
  base.onBeforeCompile = function (s, r) {
    before.call(this, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aDm; attribute vec2 aQ; varying vec4 vDm; varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDm = aDm; vQ = aQ;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec4 vDm; varying vec2 vQ;\nvoid main() {').replace('#include <emissivemap_fragment>', `{
  vec2 q = vQ, w = fwidth(q) + 1e-4; float bare = step(.5, vDm.x), painted = step(vDm.x, -.5);
  if (painted > 0.) { diffuseColor.rgb = vColor.rgb * (.86 + .22*vn(q*vec2(.35,.22))); gGlow = vec3(0.); }
  float row = floor(q.y/.095), bx = q.x/.27 + .5*mod(row,2.); vec2 f = vec2(fract(bx), fract(q.y/.095)); float k = h21(vec2(floor(bx), row));
  vec3 bc = mix(vec3(.27,.085,.045), vec3(.46,.19,.095), k); if (k > .87) bc = vec3(.40,.27,.16);
  float mortar = 1. - smoothstep(0., w.x+.007, min(f.x,1.-f.x)*.27-.006) * smoothstep(0., w.y+.005, min(f.y,1.-f.y)*.095-.006);
  bc *= (.75+.45*vn(q*31.)) * (1. - .28*smoothstep(.55,.9,vn(q*75.)));
  bc = mix(bc, vec3(.34,.29,.22)*(.8+.4*vn(q*55.)), mortar); bc = mix(bc, vec3(.42,.36,.28), smoothstep(.56,.8,vn(q*4.6+7.))*.6);
  bc *= 1. - .25*smoothstep(.018, .0, min(f.y,1.-f.y)*.095 - .006) * step(f.y, .5);
  if (sfOn > .5) bc *= sfPut(${SF.BRICK}., q/1.1, dFdx(q)/1.1, dFdy(q)/1.1, .75, .8, 0.);
  vec3 c = mix(diffuseColor.rgb, bc, bare);
  float scr = smoothstep(.62,.84, vn(vec2(q.x*2.2, (q.y + q.x*.07)*38.))) * smoothstep(.15,.7,vDm.w) * (1.-bare); c = mix(c, mix(vec3(.13,.12,.11), vec3(.66,.6,.5), step(.64, vn(q*vec2(5.,29.)))), scr*.6);
  // plaster dust and shadow: the deeper a plate has gone the darker, loosened plaster is blotched
  c *= 1. - .4*smoothstep(.02,.25,vDm.z); c = mix(c, c*(.72+.4*vn(q*6.+3.)) + vec3(.035,.03,.022)*smoothstep(.5,.8,vn(q*19.)), smoothstep(.1,.9,vDm.y)*(1.-bare));
  diffuseColor.rgb = c; gGlow *= 1. - bare;
}
#include <emissivemap_fragment>`);
  };
  base.customProgramCacheKey = () => 'breach-facade'; return base;
}
