// One breached stretch of facade (see layers/breach.js). The piece of the merged city geometry inside its rectangle is cut out and
// redrawn here as a fine lattice of half bricks: every triangle keeps the attributes it had, so at no damage it looks exactly as
// before (windows, shop fronts, night lights), and it can then be dented, lose plaster, crack and lose bricks.
// Panel coordinates: u metres along the wall (towards t), y = the mesh's own y, w = depth into the building.
import * as THREE from 'three';

export const DU = .135, DY = .095, Y0 = -16 * DY, THICK = .38;
const ATTRS = [['normal', 3], ['color', 3], ['aUv', 2], ['aInfo', 4], ['aGround', 1]];
const SIZE = ATTRS.reduce((n, a) => n + a[1], 0);      // numbers kept per corner
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
export const brickColour = k => BRICKS[(k * BRICKS.length) | 0];
const BRICKS = [0xa4492c, 0x8e3d26, 0xb45a36, 0x9a5434, 0x8a4a30, 0xb8704a].map(c => new THREE.Color(c));

// ---- polygons in (u, y), flat lists [u0, y0, u1, y1, …]
function half(p, axis, at, keepBelow) {
  const out = []; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n, a = p[i + axis] - at, b = p[j + axis] - at, ia = keepBelow ? a <= 0 : a >= 0, ib = keepBelow ? b <= 0 : b >= 0;
    if (ia) out.push(p[i], p[i + 1]); if (ia !== ib) { const k = a / (a - b); out.push(p[i] + (p[j] - p[i]) * k, p[i + 1] + (p[j + 1] - p[i + 1]) * k); } }
  return out;
}
const rect = (p, u0, u1, y0, y1) => { let q = half(p, 0, u0, false); if (q.length) q = half(q, 0, u1, true); if (q.length) q = half(q, 1, y0, false); if (q.length) q = half(q, 1, y1, true); return q; };
// attributes of a source triangle at (u, y), pushed to the arrays of `out` in ATTRS order
function sample(T, u, y, out) {
  const [a, b, c] = T.p, den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  const l = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, m = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, n = 1 - l - m;
  const A = T.a[0], B = T.a[1], C = T.a[2]; for (let k = 0; k < SIZE; k++) out[k] = A[k] * l + B[k] * m + C[k] * n;
  return out;
}
const S = new Array(SIZE);

export class Wall {
  // o: { x, z (a point of the wall line), nx, nz (out of the wall), lo, hi, top, building, id }
  constructor(o, materials) {
    Object.assign(this, o); this.tx = this.nz; this.tz = -this.nx; this.mat = materials;
    this.nc = Math.max(4, Math.round((this.hi - this.lo) / DU)); this.du = (this.hi - this.lo) / this.nc; this.nr = Math.max(4, Math.round((this.top - Y0) / DY)); this.dy = (this.top - Y0) / this.nr;
    const cells = this.nc * this.nr, verts = (this.nc + 1) * (this.nr + 1);
    this.dmg = new Float32Array(cells); this.gone = new Uint8Array(cells); this.glass = new Uint8Array(cells); this.shade = new Uint8Array(cells);
    this.depth = new Float32Array(verts); this.loss = new Float32Array(verts); this.crack = new Float32Array(verts); this.scrape = new Float32Array(verts);
    this.src = []; this.sigs = new Set(); this.patch = []; this.patchDirty = false; this.dirty = true; this.holes = 0; this.total = 0; this.seed = (o.x * 13.7 + o.z * 7.3) % 1;
    this.group = new THREE.Group(); this.group.name = 'breach'; this.meshes = {}; this.seen = new WeakSet(); this.hang = []; this.fallen = new Set();
  }
  u(x, z) { return (x - this.x) * this.tx + (z - this.z) * this.tz; }
  w(x, z) { return -((x - this.x) * this.nx + (z - this.z) * this.nz); }
  px(u, w) { return this.x + this.tx * u - this.nx * w; }
  pz(u, w) { return this.z + this.tz * u - this.nz * w; }
  cell(i, j) { return j * this.nc + i; }
  cu(i) { return this.lo + (i + .5) * this.du; }
  cy(j) { return Y0 + (j + .5) * this.dy; }
  // y of the mesh at which the ground is, at u: not zero where the building stands level on a slope
  ground(u, height) { if (this.level == null) return 0; const x = this.px(u, 0), z = this.pz(u, 0); return height(x, z) - (this.level + this.gx * (x - this.x) + this.gz * (z - this.z)); }

  // Takes out of one city mesh whatever of its facade lies inside the rectangle. Returns how many triangles were cut.
  cut(mesh, boardsToo) {
    const g = mesh.geometry, P = g.attributes.position, I = g.index?.array, N = g.attributes.normal, info = g.attributes.aInfo; if (!I || !P || !N) return 0;
    if (!g.boundingSphere) g.computeBoundingSphere(); const bs = g.boundingSphere, mid = (this.lo + this.hi) / 2;
    if (Math.hypot(bs.center.x - this.px(mid, 0), bs.center.z - this.pz(mid, 0)) > bs.radius + (this.hi - this.lo)) return 0;
    const facade = !boardsToo, at = ATTRS.map(a => g.attributes[a[0]]), corner = k => { const out = new Array(SIZE); let n = 0;
      for (let q = 0; q < ATTRS.length; q++) { const a = at[q], size = ATTRS[q][1]; for (let c = 0; c < size; c++) out[n++] = !a ? 0 : c === 0 ? a.getX(k) : c === 1 ? a.getY(k) : c === 2 ? a.getZ(k) : a.getW(k); } return out; };
    let count = 0, lo = 1e9, hi = -1e9; const hang = new Map();
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2]; if (a === b && b === c) continue;
      const xa = P.getX(a) - this.x, za = P.getZ(a) - this.z, oa = xa * this.nx + za * this.nz; if (oa < -.06 || oa > 1.3) continue;
      const xb = P.getX(b) - this.x, zb = P.getZ(b) - this.z, ob = xb * this.nx + zb * this.nz, xc = P.getX(c) - this.x, zc = P.getZ(c) - this.z, oc = xc * this.nx + zc * this.nz; if (ob < -.06 || ob > 1.3 || oc < -.06 || oc > 1.3) continue;
      const ua = xa * this.tx + za * this.tz, ub = xb * this.tx + zb * this.tz, uc = xc * this.tx + zc * this.tz, ya = P.getY(a), yb = P.getY(b), yc = P.getY(c);
      const u0 = Math.min(ua, ub, uc), u1 = Math.max(ua, ub, uc), y0 = Math.min(ya, yb, yc), y1 = Math.max(ya, yb, yc); if (u1 <= this.lo + .005 || u0 >= this.hi - .005 || y0 >= this.top) continue;
      const plane = facade && Math.abs(oa) < .02 && Math.abs(ob) < .02 && Math.abs(oc) < .02 && N.getX(a) * this.nx + N.getZ(a) * this.nz > .9;
      if (!plane) {      // hung on the wall: awnings and shop boards come down when what is behind them does
        const awning = facade && info && Math.abs(info.getY(a) - 14) < .5, board = boardsToo;
        if ((awning || board) && u0 > this.lo - .3 && u1 < this.hi + .3 && y0 > 1.4 && y1 < this.top + .2) { const key = board ? Math.floor(a / 20) : Math.floor(Math.min(a, b, c) / 4); let h = hang.get(key);
          if (!h) hang.set(key, h = { mesh, tris: [], u0: 1e9, u1: -1e9, y0: 1e9, y1: -1e9, o: 0, board, k: a, done: false }); h.tris.push(t); h.u0 = Math.min(h.u0, u0); h.u1 = Math.max(h.u1, u1); h.y0 = Math.min(h.y0, y0); h.y1 = Math.max(h.y1, y1); h.o = Math.max(h.o, oa, ob, oc); }
        continue; }
      const den = (yb - yc) * (ua - uc) + (uc - ub) * (ya - yc); if (Math.abs(den) < 1e-5) continue;
      const T = { p: [[ua, ya], [ub, yb], [uc, yc]], a: [corner(a), corner(b), corner(c)] }, tri = [ua, ya, ub, yb, uc, yc];
      const sig = `${Math.round(ua * 20)},${Math.round(ub * 20)},${Math.round(uc * 20)},${Math.round(Math.max(y0, -.2) * 10)},${Math.round(y1 * 10)},${Math.round(T.a[0][SIZE - 5] * 10)}`;
      const inside = rect(tri, this.lo, this.hi, Y0, this.top); if (inside.length < 6) continue;
      I[t] = I[t + 1] = I[t + 2] = a; count++; lo = Math.min(lo, t); hi = Math.max(hi, t + 3);
      if (this.sigs.has(sig)) continue; this.sigs.add(sig);      // the same wall drawn again (its cell was rebuilt): only take it out
      T.tri = tri; this.src.push(T); this.dirty = true;
      if (this.level === undefined) { const gr = T.a[0][SIZE - 1]; if (gr > 0) { const q = sample(T, ua, ya, S)[SIZE - 1]; const gu = (sample(T, ua + 1, ya, S)[SIZE - 1]) - q; this.level = q - 4096 - gu * ua; this.gx = gu * this.tx; this.gz = gu * this.tz; } else this.level = null; }
      this.outside(T);
      this.marks(T);
    }
    if (count) { g.index.addUpdateRange(lo, hi - lo); g.index.needsUpdate = true; }
    for (const h of hang.values()) { h.sig = `${Math.round(h.u0 * 10)},${Math.round(h.y0 * 10)},${h.board ? 1 : 0}`; const c = mesh.geometry.attributes.color; h.colour = c ? new THREE.Color(c.getX(h.k), c.getY(h.k), c.getZ(h.k)) : new THREE.Color(0x6b4a2f); this.hang.push(h); if (this.fallen.has(h.sig)) this.drop(h); }
    return count;
  }
  // A later breach beside an earlier one: the wall between them is by now in the earlier one's patch. Take over what falls in here.
  take(o) {
    if (!o.patch.length) return; const shift = this.u(o.x, o.z), keep = [], moved = new Map();
    for (let q = 0; q < o.patch.length; q += 7) { const P = o.patch, T = P[q], tri = [P[q + 1] + shift, P[q + 2], P[q + 3] + shift, P[q + 4], P[q + 5] + shift, P[q + 6]], inside = rect(tri, this.lo, this.hi, Y0, this.top);
      let area = 0; for (let k = 2; k + 3 < inside.length; k += 2) area += Math.abs((inside[k] - inside[0]) * (inside[k + 3] - inside[1]) - (inside[k + 2] - inside[0]) * (inside[k + 1] - inside[1]));
      if (area < 1e-4) { for (let c = 0; c < 7; c++) keep.push(P[q + c]); continue; }
      const N = { p: T.p.map(p => [p[0] + shift, p[1]]), a: T.a, tri }; this.src.push(N); this.dirty = true; this.outside(N); this.marks(N); }
    if (keep.length !== o.patch.length) { o.patch = keep; o.patchDirty = true; }
    if (this.level === undefined && o.level !== undefined) { this.level = o.level; this.gx = o.gx; this.gz = o.gz; if (this.level != null) this.level += this.gx * (this.x - o.x) + this.gz * (this.z - o.z); }
  }
  // what of a source triangle is outside the rectangle stays as it was, in a mesh of ours
  outside(T) {
    for (const q of [rect(T.tri, -1e4, this.lo, -1e4, 1e4), rect(T.tri, this.hi, 1e4, -1e4, 1e4), rect(T.tri, this.lo, this.hi, -1e4, Y0), rect(T.tri, this.lo, this.hi, this.top, 1e4)])
      for (let k = 2; k + 3 < q.length; k += 2) { this.patch.push(T, q[0], q[1], q[k], q[k + 1], q[k + 2], q[k + 3]); this.patchDirty = true; }
  }
  drop(h) { const g = h.mesh.geometry, I = g.index.array; for (const t of h.tris) { I[t] = I[t + 1] = I[t + 2] = I[t]; g.index.addUpdateRange(t, 3); } g.index.needsUpdate = true; h.done = true; this.fallen.add(h.sig); }
  // where the painted facade shows glass (the same pattern as the shader in lib/facade.js): that shatters long before the masonry
  marks(T) {
    const i0 = clamp(Math.floor((Math.min(T.tri[0], T.tri[2], T.tri[4]) - this.lo) / this.du), 0, this.nc - 1), i1 = clamp(Math.floor((Math.max(T.tri[0], T.tri[2], T.tri[4]) - this.lo) / this.du), 0, this.nc - 1);
    const j0 = clamp(Math.floor((Math.min(T.tri[1], T.tri[3], T.tri[5]) - Y0) / this.dy), 0, this.nr - 1), j1 = clamp(Math.floor((Math.max(T.tri[1], T.tri[3], T.tri[5]) - Y0) / this.dy), 0, this.nr - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = this.cu(i), y = this.cy(j), t = T.tri, a = [t[0], t[1]], b = [t[2], t[3]], c = [t[4], t[5]], s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (u - p[0]), x = s(a, b), z = s(b, c), w = s(c, a); if (!((x >= -1e-6 && z >= -1e-6 && w >= -1e-6) || (x <= 1e-6 && z <= 1e-6 && w <= 1e-6))) continue;
      sample(T, u, y, S); const k = this.cell(i, j); this.glass[k] = glassAt(S[6], S[7], S[8], S[9], S[10], S[11]) ? 1 : 0; this.shade[k] = 1; }
  }

  // ---- damage: one blow at (u, y), footprint rx × ry, of momentum p (kg m/s). range = [u0, u1] where bricks may come out.
  // Returns { bricks: [[u, y]], glass: [[u, y]] } newly gone
  blow(u, y, rx, ry, p, range, ceiling) {
    const out = { bricks: [], glass: [] }, { nc, nr, du, dy, lo } = this; this.total += p; this.dirty = true;
    const R = Math.random() * 100, reach = Math.max(rx, ry) * 1.9 + .3;
    const field = (a, b, sx, sy) => { const d = Math.hypot((a - u) / sx, (b - y) / sy); return d * (1 + (noise(a * 2.3 + R, b * 2.7) - .5) * .55 + (noise(a * 7 + R, b * 7) - .5) * .2); };
    for (let j = 0; j <= nr; j++) { const b = Y0 + j * dy; if (Math.abs(b - y) > reach) continue;
      for (let i = 0; i <= nc; i++) { const a = lo + i * du; if (Math.abs(a - u) > reach) continue; const k = j * (nc + 1) + i;
        const d = field(a, b, rx * 1.15, ry * 1.1), f = clamp(1 - d * d * d, 0, 1);
        if (f > 0) this.depth[k] = Math.min(.27, this.depth[k] + p / 90000 * f * (.45 + 1.1 * noise(a * 3.1 + R, b * 3.6)));
        const lf = clamp(1.35 - field(a, b, rx * 1.25, ry * 1.2), 0, 1); this.loss[k] = Math.min(1.4, this.loss[k] + lf * p / 17000);
        const cf = clamp(1 - field(a, b, rx * 1.9, ry * 1.8) * .85, 0, 1); this.crack[k] = Math.min(1, this.crack[k] + cf * p / 14000);
        this.scrape[k] = Math.min(1, this.scrape[k] + clamp(1 - field(a, b, rx * 1.1, ry * .45), 0, 1) * p / 12000); } }
    const before = this.gone.slice();
    for (let j = 0; j < nr - 2; j++) { const b = this.cy(j); if (Math.abs(b - y) > reach) continue;
      for (let i = 2; i < nc - 2; i++) { const bi = (i + (j & 1)) >> 1, a = lo + (bi * 2 + 1 - (j & 1)) * du; if (Math.abs(a - u) > reach) continue;      // judged at the centre of its brick
        const k = this.cell(i, j), d = field(a, b, rx, ry), f = clamp(1 - d * d * d * d, 0, 1); if (f <= 0 || !this.shade[k]) continue;
        this.dmg[k] += p / 26000 * f * (.75 + .5 * h2(bi + this.seed * 50, j));
        const cu = this.cu(i); if (cu < range[0] || cu > range[1] || b > ceiling) continue;
        if (!this.gone[k] && this.dmg[k] > (this.glass[k] ? .16 : 1)) this.gone[k] = 1; } }
    this.settle(range, ceiling);
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) { const k = this.cell(i, j); if (!this.gone[k] || before[k]) continue;
      if (this.glass[k]) { if (h2(i, j) < .2) out.glass.push([this.cu(i), this.cy(j)]); } else if (((i + (j & 1)) & 1) === 0) out.bricks.push([this.cu(i) + du * .5, this.cy(j)]); }
    this.holes = 0; for (let k = 0; k < this.gone.length; k++) this.holes += this.gone[k];
    return out;
  }
  // nothing hangs in the air; a wall knocked through down to shin height loses its last courses too, and so does a sagging top
  settle(range, ceiling) {
    const { nc, nr, gone, dmg, glass } = this;
    for (let i = 0; i < nc; i++) { const cu = this.cu(i); if (cu < range[0] || cu > range[1]) continue; const g = this.groundAt?.(cu) ?? 0;
      let through = 0, total = 0, top = -1; for (let j = 0; j < nr; j++) { const h = this.cy(j) - g; if (h > .45 && h < 1.2) { total++; through += gone[this.cell(i, j)]; } if (gone[this.cell(i, j)] && !glass[this.cell(i, j)]) top = j; }
      if (total && through > total * .8) for (let j = 0; j < nr; j++) { const h = this.cy(j) - g; if (h < 1.2 && h > -.2) gone[this.cell(i, j)] = 1; }
      if (top >= 0 && through > total * .8) { const h = this.cy(top) - g; if (h > 1.4 && h < 1.85) for (let j = top; j < nr; j++) { const k = this.cell(i, j), a = this.cy(j) - g; if (a < 1.85 && this.cy(j) <= ceiling && dmg[k] > .45) gone[k] = 1; } } }
    const seen = new Uint8Array(nc * nr), stack = [];
    const visit = k => { if (!seen[k] && !gone[k]) { seen[k] = 1; stack.push(k); } };
    for (let j = 0; j < nr; j++) { visit(this.cell(0, j)); visit(this.cell(nc - 1, j)); } for (let i = 0; i < nc; i++) visit(this.cell(i, nr - 1));
    while (stack.length) { const k = stack.pop(), i = k % nc, j = (k - i) / nc; if (i) visit(k - 1); if (i < nc - 1) visit(k + 1); if (j) visit(k - nc); if (j < nr - 1) visit(k + nc); }
    for (let k = 0; k < seen.length; k++) if (!seen[k] && !gone[k]) { const j = Math.floor(k / nc); if (this.cy(j) > 0) gone[k] = 1; }
  }
  // the stretches along u that somebody can walk through
  gapsOf(height) {
    const out = []; let from = -1;
    for (let i = 0; i <= this.nc; i++) { let open = i < this.nc && this.holes > 0;
      if (open) { const g = this.ground(this.cu(i), height); for (let j = 0; j < this.nr && open; j++) { const h = this.cy(j) - g; if (h > .42 && h < 1.72 && !this.gone[this.cell(i, j)]) open = false; } if (this.top - g < 1.9) open = false; }
      if (open && from < 0) from = i; if (!open && from >= 0) { const a = this.lo + from * this.du, b = this.lo + i * this.du; if (b - a >= .82) out.push([a, b]); from = -1; } }
    return out;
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
  // dent depth, forced to zero along the border so that the panel stays joined to the wall around it
  dent(u, y) { const e = Math.min(u - this.lo, this.hi - u, this.top - y); return e <= .001 ? 0 : this.field(this.depth, u, y) * Math.min(1, e / .3); }
  build() {
    if (this.patchDirty) { this.patchDirty = false; const A = ATTRS.map(() => []), P = [];
      for (let q = 0; q < this.patch.length; q += 7) { const T = this.patch[q]; for (let k = 0; k < 3; k++) { const u = this.patch[q + 1 + k * 2], y = this.patch[q + 2 + k * 2]; sample(T, u, y, S); P.push(this.px(u, 0), y, this.pz(u, 0)); let n = 0; for (let a = 0; a < ATTRS.length; a++) for (let c = 0; c < ATTRS[a][1]; c++) A[a].push(S[n++]); } }
      set(this.mesh('patch', this.mat.facade), P, ATTRS.map((a, i) => [a[0], A[i], a[1]])); this.meshes.patch.visible = P.length > 0; }
    if (!this.dirty) return; this.dirty = false;
    const P = [], N = [], C = [], U = [], I = [], G = [], D = [], Q = [], e = .03;
    const { nc, nr, du, dy, lo, gone, nx, nz, tx, tz } = this;
    for (const T of this.src) {
      const t = T.tri, i0 = clamp(Math.floor((Math.min(t[0], t[2], t[4]) - lo) / du), 0, nc - 1), i1 = clamp(Math.ceil((Math.max(t[0], t[2], t[4]) - lo) / du) - 1, 0, nc - 1);
      const j0 = clamp(Math.floor((Math.min(t[1], t[3], t[5]) - Y0) / dy), 0, nr - 1), j1 = clamp(Math.ceil((Math.max(t[1], t[3], t[5]) - Y0) / dy) - 1, 0, nr - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (gone[j * nc + i]) continue; const q = rect(t, lo + i * du, lo + (i + 1) * du, Y0 + j * dy, Y0 + (j + 1) * dy); if (q.length < 6) continue;
        for (let k = 2; k + 3 < q.length; k += 2) for (const v of [0, k, k + 2]) { const u = q[v], y = q[v + 1], d = this.dent(u, y); sample(T, u, y, S);
          const du_ = (this.dent(u + e, y) - this.dent(u - e, y)) / (2 * e), dy_ = (this.dent(u, y + e) - this.dent(u, y - e)) / (2 * e), l = Math.hypot(1, du_, dy_);
          P.push(this.px(u, d), y, this.pz(u, d)); N.push((nx + tx * du_) / l, dy_ / l, (nz + tz * du_) / l);
          C.push(S[3], S[4], S[5]); U.push(S[6], S[7]); I.push(S[8], S[9], S[10], S[11]); G.push(S[12]); D.push(this.field(this.loss, u, y), this.field(this.crack, u, y), d, this.field(this.scrape, u, y)); Q.push(u + this.seed * 20, y); }
      }
    }
    set(this.mesh('panel', this.mat.damaged), P, [['normal', N, 3], ['color', C, 3], ['aUv', U, 2], ['aInfo', I, 4], ['aGround', G, 1], ['aDm', D, 4], ['aQ', Q, 2]]);
    this.core();
  }
  // the thickness of the wall round every missing brick, and its inner face
  core() {
    const P = [], N = [], C = [], G = [], Q = [], { nc, nr, du, dy, lo, gone, nx, nz, tx, tz } = this; if (!this.holes) { if (this.meshes.core) this.meshes.core.visible = false; return; }
    const lift = (x, z) => this.level == null ? 0 : 4096 + this.level + this.gx * (x - this.x) + this.gz * (z - this.z);
    const quad = (v, n, c, pat) => { for (const k of [0, 1, 2, 0, 2, 3]) { const [u, y, w] = v[k], x = this.px(u, w), z = this.pz(u, w); P.push(x, y, z); N.push(tx * n[0] - nx * n[2], n[1], tz * n[0] - nz * n[2]); C.push(c.r, c.g, c.b); G.push(lift(x, z)); Q.push(n[0] ? w : u, n[1] ? w : y, pat); } };
    const solid = (i, j) => i < 0 || i >= nc || j >= nr || (j >= 0 && !gone[j * nc + i]) || j < 0;
    const front = (u, y) => this.dent(u, y);
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) {
      const u0 = lo + i * du, u1 = u0 + du, y0 = Y0 + j * dy, y1 = y0 + dy, brick = ((i + (j & 1)) >> 1);
      if (!gone[j * nc + i]) { quad([[u1, y0, THICK], [u0, y0, THICK], [u0, y1, THICK], [u1, y1, THICK]], [0, 0, 1], INNER, 0); continue; }
      // each brick face sticks out by its own amount, so the broken edge is jagged in depth too
      for (const [ni, nj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { if (!solid(i + ni, j + nj)) continue;
        const bj = j + nj, bi = ((i + ni + (bj & 1)) >> 1), c = brickColour(h2(bi + this.seed * 9, bj)), mid = THICK * .55 + (h2(bj, bi) - .5) * .12;
        const face = (a, b, n) => { const fa = front(a[0], a[1]), fb = front(b[0], b[1]);
          quad([[a[0], a[1], fa], [b[0], b[1], fb], [b[0], b[1], Math.max(fb, mid)], [a[0], a[1], Math.max(fa, mid)]], n, c, 1);
          quad([[a[0], a[1], Math.max(fa, mid)], [b[0], b[1], Math.max(fb, mid)], [b[0], b[1], THICK], [a[0], a[1], THICK]], n, h2(bi, bj) > .4 ? INNER : c, h2(bi, bj) > .4 ? 0 : 1); };
        if (ni < 0) face([u0, y0], [u0, y1], [1, 0, 0]); else if (ni > 0) face([u1, y1], [u1, y0], [-1, 0, 0]); else if (nj < 0) face([u1, y0], [u0, y0], [0, 1, 0]); else face([u0, y1], [u1, y1], [0, -1, 0]);
      }
    }
    const m = this.mesh('core', this.mat.inside); m.visible = true; set(m, P, [['normal', N, 3], ['color', C, 3], ['aGround', G, 1], ['aQ', Q, 3]]);
  }
  dispose() { this.group.traverse(o => o.geometry?.dispose()); }
}
const INNER = new THREE.Color(0xb9a58a);
function set(mesh, pos, attrs) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (const [n, a, s] of attrs) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  g.computeBoundingSphere(); mesh.geometry.dispose(); mesh.geometry = g;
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
  vec2 q = vQ, w = fwidth(q) + 1e-4; float rough = (vn(q*3.1)-.5)*.62 + (vn(q*11.)-.5)*.3;
  float bare = smoothstep(-.015, .015, vDm.x + rough - .78), rim = smoothstep(-.11, -.02, vDm.x + rough - .78) - bare;
  float row = floor(q.y/.095), bx = q.x/.27 + .5*mod(row,2.); vec2 f = vec2(fract(bx), fract(q.y/.095)); float k = h21(vec2(floor(bx), row));
  vec3 bc = mix(vec3(.40,.13,.065), vec3(.62,.27,.13), k); if (k > .86) bc = vec3(.55,.37,.22);
  float mortar = 1. - smoothstep(0., w.x+.008, min(f.x,1.-f.x)*.27-.007) * smoothstep(0., w.y+.006, min(f.y,1.-f.y)*.095-.006);
  bc = mix(bc*(.8+.35*vn(q*31.)), vec3(.46,.40,.32), mortar*.8); bc = mix(bc, vec3(.56,.48,.38), smoothstep(.55,.8,vn(q*4.6+7.))*.55);
  vec3 c = mix(diffuseColor.rgb, bc, bare); c = mix(c, vec3(.86,.77,.62), rim*.55);
  // cracks: the borders between irregular cells, wider and more numerous where the wall has taken more
  vec2 cq = q*2.6 + vec2(vn(q*2.), vn(q*2.+5.))*1.3 + vec2(vn(q*9.), vn(q*9.+3.))*.22; vec2 ci = floor(cq), cf = fract(cq); float d1 = 9., d2 = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), p = o + vec2(h21(ci+o), h21(ci+o+19.)) - cf; float d = dot(p,p); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  float line = 1. - smoothstep(0., .012 + .035*vDm.y + w.x*2.5, sqrt(d2) - sqrt(d1)); line *= smoothstep(.18, .6, vDm.y - .5*vn(q*1.3+3.)) * (1. - bare);
  c = mix(c, vec3(.09,.065,.045), line*.7);
  float scr = smoothstep(.6,.82, vn(vec2(q.x*2.2, (q.y + q.x*.07)*38.))) * smoothstep(.15,.7,vDm.w) * (1.-bare); c = mix(c, mix(vec3(.17,.15,.14), vec3(.82,.74,.62), step(.62, vn(q*vec2(5.,29.)))), scr*.55);
  c *= 1. - .34*smoothstep(.015,.2,vDm.z) - .14*smoothstep(.1,.7,vDm.y)*vn(q*4.);
  diffuseColor.rgb = c; gGlow *= 1. - max(bare, line);
}
#include <emissivemap_fragment>`);
  };
  base.customProgramCacheKey = () => 'breach-facade'; return base;
}
