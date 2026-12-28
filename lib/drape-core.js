// Cutting flat shapes so that they lie on the ground, with no Three.js and no DOM: the same code runs on the main
// thread (lib/terrain.js wraps the raw blocks into BufferGeometry) and in the world worker (the city-wide ground
// layers are draped there and the buffers are transferred back). Output order and bytes are identical in both paths.
// Input (packed geometry): { names, items, norm, arrays, index, count }. T is a sampler from lib/terrain-sampler.js
// (or a Terrain: it has the same F, C, L, local, height and cells).
// A generator: it yields often, so on the main thread it can pause between frames; a worker simply drains it.
const BLOCK = 200, KEY = 8192;
export function packGeometry(geo) {
  const names = Object.keys(geo.attributes), items = [], norm = [], arrays = {};
  for (const n of names) { const a = geo.attributes[n]; items.push(a.itemSize); norm.push(a.normalized); arrays[n] = a.array; }
  return { names, items, norm, arrays, index: geo.index ? geo.index.array : null, count: geo.attributes.position.count };
}
function cellSize(T, bx, bz, tol) {          // largest cell that stays within tol metres of the real ground in this block
  const m = (T.cells ||= {})[tol] ||= new Map(), k = bx * KEY + bz; let s = m.get(k); if (s) return s; if (T.local(bx * BLOCK + 100, bz * BLOCK + 100)) { s = tol < 1 ? T.L.s : 25; m.set(k, s); return s; } const F = T.F, i0 = (bx * BLOCK - F.x0) / F.s, j0 = (bz * BLOCK - F.z0) / F.s; s = BLOCK;
  if (i0 >= 0 && j0 >= 0 && i0 + 8 < F.w && j0 + 8 < F.h) test: for (let n = 8; n >= 1; n /= 2) { s = n * F.s; if (n === 1) break; const h = (i, j) => F.v[(j0 + j) * F.w + i0 + i]; let ok = true;
    for (let j = 0; j <= 8 && ok; j++) for (let i = 0; i <= 8; i++) { const a = Math.min(8 - n, Math.floor(i / n) * n), b = Math.min(8 - n, Math.floor(j / n) * n), u = (i - a) / n, v = (j - b) / n, p = h(a, b), q = h(a + n, b), r = h(a, b + n), t = h(a + n, b + n); if (Math.abs((u + v <= 1 ? p + (q-p)*u + (r-p)*v : t + (r-t)*(1-u) + (q-t)*(1-v)) - h(i, j)) > tol) { ok = false; break; } }
    if (ok) break test; }
  m.set(k, s); return s;
}
export function* drapeCore(T, geo, size = 0, tol = .03, small = 0) {
  const { names, items: W, norm: normalized, arrays, count: n0, index: indexArray } = geo, src = names.map(n => arrays[n]), P = names.indexOf('position'), pos = src[P];
  const ix = indexArray || Uint32Array.from({ length: n0 }, (_, i) => i), count = ix.length;
  // Which triangles belong together, and which edges are outlines
  const up = new Int32Array(n0).map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, edges = new Map();
  for (let i = 0; i < count; i += 3) { for (let e = 0; e < 3; e++) { const a = ix[i+e], b = ix[i+(e+1)%3], k = a < b ? a * 67108864 + b : b * 67108864 + a; edges.has(k) ? edges.set(k, 0) : edges.set(k, 1); const p = root(a), q = root(b); if (p !== q) up[p] = q; } if (i % 9000 === 0) yield; }
  const outline = new Map(), sets = r => { let s = outline.get(r); if (!s) outline.set(r, s = { on: new Set(), done: new Set() }); return s; };
  let work = 0; const E = .01;
  // Calls f(x, z, cell size) for every grid cell that meets the box
  const cells = (x0, z0, x1, z1, f) => { for (let bx = Math.floor(x0 / BLOCK); bx <= Math.floor(x1 / BLOCK); bx++) for (let bz = Math.floor(z0 / BLOCK); bz <= Math.floor(z1 / BLOCK); bz++) { const s = cellSize(T, bx, bz, tol), X = bx * BLOCK, Z = bz * BLOCK, n = BLOCK / s - 1;
    for (let i = Math.max(0, Math.floor((x0 - X) / s)), i1 = Math.min(n, Math.floor((x1 - X) / s)); i <= i1; i++) for (let j = Math.max(0, Math.floor((z0 - Z) / s)), j1 = Math.min(n, Math.floor((z1 - Z) / s)); j <= j1; j++) f(X + i * s, Z + j * s, s); } };
  const id = (x, z) => (x / 5 + 16000) * 65536 + z / 5 + 16000;
  let ax, az, bx, bz, S = null; const mark = (x, z, s) => {      // does the edge a-b touch this cell?
    const dx = bx - ax, dz = bz - az, hx = s / 2 + E, cx = x + s / 2, cz = z + s / 2; if (Math.abs((cx - ax) * dz - (cz - az) * dx) <= hx * (Math.abs(dx) + Math.abs(dz))) S.on.add(id(x, z)); };
  for (const [k, one] of edges) { if (!one) continue; const b = k % 67108864, a = (k - b) / 67108864; ax = pos[a*3]; az = pos[a*3+2]; bx = pos[b*3]; bz = pos[b*3+2]; S = sets(root(a)); cells(Math.min(ax, bx) - E, Math.min(az, bz) - E, Math.max(ax, bx) + E, Math.max(az, bz) + E, mark); if ((++work & 1023) === 0) yield; }
  edges.clear();
  // Seen from more than 2 km, patches smaller than about 15 x 15 m are less than a few pixels: leave them out of the far version
  const patch = tol > 1 ? new Map() : null; if (patch) for (let i = 0; i < count; i += 3) { const a = ix[i], b = ix[i+1], c = ix[i+2], r = root(a); patch.set(r, (patch.get(r) || 0) + Math.abs((pos[b*3]-pos[a*3])*(pos[c*3+2]-pos[a*3+2]) - (pos[c*3]-pos[a*3])*(pos[b*3+2]-pos[a*3+2]))/2); }
  // Output, one list per block
  const outs = new Map(), out = (x, z) => { const k = size ? Math.floor(x / size) * KEY + Math.floor(z / size) : 0; let o = outs.get(k); if (!o) outs.set(k, o = { v: names.map(() => []), idx: [], n: 0, old: new Map(), grid: new Map() }); return o; };
  let A, B, C, i0, i1, i2, den, y0; const put = (o, x, z) => {     // new vertex at (x, z) inside the plane of the current triangle
    const u = ((x - A[0]) * (C[1] - A[1]) - (z - A[1]) * (C[0] - A[0])) / den, v = ((B[0] - A[0]) * (z - A[1]) - (B[1] - A[1]) * (x - A[0])) / den, w = 1 - u - v;
    for (let k = 0; k < names.length; k++) { const l = o.v[k], q = src[k], n = W[k]; if (k === P) l.push(x, w * q[i0*3+1] + u * q[i1*3+1] + v * q[i2*3+1], z); else for (let j = 0; j < n; j++) { const p = q[i0*n+j]; l.push(p === q[i1*n+j] && p === q[i2*n+j] ? p : w * p + u * q[i1*n+j] + v * q[i2*n+j]); } } return o.n++; };
  const keep = (o, i) => { let m = o.old.get(i); if (m === undefined) { o.old.set(i, m = o.n++); for (let k = 0; k < names.length; k++) for (let j = 0, n = W[k]; j < n; j++) o.v[k].push(src[k][i*n+j]); } return m; };
  const clip = (p, f) => { const r = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i+1) % p.length], u = f(a), v = f(b); if (u >= 0) r.push(a); if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const swap = a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]), [c, d, g, h] = swap ? [b, a, v, u] : [a, b, u, v], t = g / (g - h); r.push([c[0] + (d[0]-c[0]) * t, c[1] + (d[1]-c[1]) * t]); } } return r; };
  const fan = (o, p) => { if (p.length < 3) return; let s = 0; for (let i = 1; i < p.length - 1; i++) s += Math.abs((p[i][0]-p[0][0])*(p[i+1][1]-p[0][1]) - (p[i+1][0]-p[0][0])*(p[i][1]-p[0][1])); if (s < 1e-4) return; const q = p.map(v => put(o, v[0], v[1])); for (let i = 1; i < q.length - 1; i++) o.idx.push(q[0], q[i], q[i+1]); };
  let face = 1; const node = (o, x, z, r) => { const k = r + ',' + x + ',' + z; let m = o.grid.get(k); if (m === undefined) o.grid.set(k, m = put(o, x, z)); return m; };
  const lay = (x, z, s) => {
    const k = id(x, z), o = out(x, z);
    if (!S.on.has(k)) { if (S.done.has(k)) return; const inside = (px, pz) => { const d = (p, q) => ((q[0]-p[0])*(pz-p[1]) - (q[1]-p[1])*(px-p[0])) * face; return d(A, B) >= -1e-6 && d(B, C) >= -1e-6 && d(C, A) >= -1e-6; };      // whole cell, once, by a triangle that really touches it
      if (!inside(x + s/2, z + s/2)) return; S.done.add(k); const a = node(o, x, z, S.id), b = node(o, x+s, z, S.id), c = node(o, x, z+s, S.id), d = node(o, x+s, z+s, S.id); face > 0 ? o.idx.push(a, b, c, b, d, c) : o.idx.push(a, c, b, b, c, d); return; }
    let p = [A, B, C]; p = clip(p, v => v[0] - x); if (p.length > 2) p = clip(p, v => x + s - v[0]); if (p.length > 2) p = clip(p, v => v[1] - z); if (p.length > 2) p = clip(p, v => z + s - v[1]); if (p.length < 3) return;
    const g = v => x + z + s - v[0] - v[1]; fan(o, clip(p, g)); fan(o, clip(p, v => -g(v)));
  };
  const near = (p, q, h, g) => { const n = Math.max(4, Math.ceil(Math.hypot(q[0]-p[0], q[1]-p[1]) / (T.local(p[0], p[1]) || T.local(q[0], q[1]) ? 5 : 30))); for (let i = 1; i < n; i++) { const t = i / n; if (Math.abs(T.height(p[0] + (q[0]-p[0])*t, p[1] + (q[1]-p[1])*t) - h - (g-h)*t) > tol) return false; } return true; };
  let serial = 0;
  for (let i = 0; i < count; i += 3) {
    i0 = ix[i]; i1 = ix[i+1]; i2 = ix[i+2]; if (patch && patch.get(root(i0)) < small) continue; A = [pos[i0*3], pos[i0*3+2]]; B = [pos[i1*3], pos[i1*3+2]]; C = [pos[i2*3], pos[i2*3+2]]; den = (B[0]-A[0])*(C[1]-A[1]) - (B[1]-A[1])*(C[0]-A[0]); if (Math.abs(den) < 1e-7) continue; if (size && Math.max(A[0], B[0], C[0]) < T.F.x0 || size && (Math.max(A[1], B[1], C[1]) < T.F.z0 || Math.min(A[0], B[0], C[0]) > -T.F.x0 || Math.min(A[1], B[1], C[1]) > -T.F.x0)) continue; face = Math.sign(den);
    const x0 = Math.min(A[0], B[0], C[0]), x1 = Math.max(A[0], B[0], C[0]), z0 = Math.min(A[1], B[1], C[1]), z1 = Math.max(A[1], B[1], C[1]), bX = Math.floor(x0 / BLOCK), bZ = Math.floor(z0 / BLOCK); let easy = false;
    if (Math.floor(x1 / BLOCK) === bX && Math.floor(z1 / BLOCK) === bZ) { const s = cellSize(T, bX, bZ, tol), X = Math.floor(x0 / s) * s, Z = Math.floor(z0 / s) * s; if (x1 <= X + s && z1 <= Z + s) { const g = X + Z + s, a = A[0] + A[1] - g, b = B[0] + B[1] - g, c = C[0] + C[1] - g; easy = (a <= 0 && b <= 0 && c <= 0) || (a >= 0 && b >= 0 && c >= 0); } }
    // Small enough not to notice the next fold of the ground
    if (!easy && x1 - x0 < 700 && z1 - z0 < 700 && (!size || (Math.floor(x0 / size) === Math.floor(x1 / size) && Math.floor(z0 / size) === Math.floor(z1 / size)))) { const a = T.height(A[0], A[1]), b = T.height(B[0], B[1]), c = T.height(C[0], C[1]);
      easy = Math.abs(T.height((A[0]+B[0]+C[0])/3, (A[1]+B[1]+C[1])/3) - (a+b+c)/3) < tol && near(A, B, a, b) && near(B, C, b, c) && near(C, A, c, a) && (x1 - x0 < 60 || near([(A[0]+B[0])/2, (A[1]+B[1])/2], C, (a+b)/2, c)); }
    if (easy) { const o = out(x0, z0); o.idx.push(keep(o, i0), keep(o, i1), keep(o, i2)); }        // already inside one triangle of the ground
    else { S = sets(root(i0)); S.id ??= ++serial; cells(x0, z0, x1, z1, lay); work += 15; }
    if ((++work & 511) < 16 && work > 500) { work = 0; yield; }
  }
  const res = [];
  for (const o of outs.values()) { if (!o.idx.length) continue; res.push({ attrs: names.map((n, k) => ({ name: n, itemSize: W[k], normalized: normalized[k], array: new src[k].constructor(o.v[k]) })), index: o.n < 65536 ? new Uint16Array(o.idx) : new Uint32Array(o.idx) }); yield; }
  return res;
}
