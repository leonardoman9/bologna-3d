// Far-city building blocks (plain boxes with roof triangles), pure over arrays: the main thread (layers/buildings.js
// fallback and main-thread path) and the world worker compute the exact same buffers with this function.
// Three.js only enters as the `three` argument (ShapeUtils + Vector2), so no bare module specifier is needed.
const hex = a => a.map(h => { const n = parseInt(h.slice(1), 16), f = c => { c /= 255; return c < .04045 ? c * .0773993808 : Math.pow(c * .9478672986 + .0521327014, 2.4); }; return { r: f((n >> 16) & 255), g: f((n >> 8) & 255), b: f(n & 255) }; });
const OLD = hex(['#cf8160', '#dca06c', '#c9735a', '#e0b77e', '#c27a5e', '#e3c090', '#d68f6c', '#dcab7a', '#cb8468', '#e6cda3', '#bf6a54', '#dfc4a0']);
const NEW = hex(['#dfc9a6', '#d9b48c', '#c98d6d', '#e6d9c2', '#cfa27c', '#d8cdb9', '#c47d62', '#e3c79a', '#bfb5a4', '#d39f7f', '#e9dfcd', '#b98a70']);
const PLAIN = hex(['#c9c3b6', '#b9b4a8', '#d3c8b2', '#b6a18c', '#c5b9a6', '#aeb0ad']), BRICK = hex(['#b27a5c', '#a97155', '#ba8465']);
const TILES = hex(['#b57355', '#bd7d5c', '#aa6b50', '#c08a68', '#b07c62']), GRAVEL = hex(['#a9a49a', '#b8b1a4', '#9d9a93', '#b3a792']);
const pick = (l, r, k) => l[Math.floor(((r * k) % 1) * l.length)];
const wallOf = (st, r) => pick(st === 0 ? OLD : st < 3 ? NEW : st === 3 ? PLAIN : BRICK, r, 13);
const roofOf = (st, r) => pick(st === 2 || st === 3 ? GRAVEL : TILES, r, 29);
// Same test as Three.js BufferGeometry.setIndex: Uint32 when any index reaches 65535
const needsU32 = idx => { for (let i = idx.length - 1; i >= 0; i--) if (idx[i] >= 65535) return true; return false; };
// t: the far data of one tile ({ b: [...] }), three: { ShapeUtils, Vector2 }
export function buildingsFar(t, three) {
  if (!t.b.length) return null;
  const pos = [], nor = [], c4 = [], idx = [], anc = []; let n = 0;
  const v = (x, y, z, nx, ny, nz, c) => { pos.push(x, y, z); nor.push(nx * 127, ny * 127, nz * 127, 0); c4.push(c.r * 255, c.g * 255, c.b * 255, 0); return pos.length / 3 - 1; };
  for (const [h, r, st, ...d] of t.b) {
    const p = []; for (let i = 0; i < d.length; i += 2) p.push([d[i] / 10, d[i + 1] / 10]); const H = h / 10, R = r / 1000, w = wallOf(st, R), rf = roofOf(st, R);
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, k = v(a[0], 0, a[1], nx, 0, nz, w); v(b[0], 0, b[1], nx, 0, nz, w); v(b[0], H, b[1], nx, 0, nz, w); v(a[0], H, a[1], nx, 0, nz, w); idx.push(k, k + 2, k + 1, k, k + 3, k + 2); });
    const tri = three.ShapeUtils.triangulateShape(p.map(q => new three.Vector2(...q)), []), k = pos.length / 3; for (const q of p) v(q[0], H, q[1], 0, 1, 0, rf); for (const [a, b, c] of tri) idx.push(k + a, k + c, k + b);
    const ax = p.reduce((s, q) => s + q[0], 0) / p.length, az = p.reduce((s, q) => s + q[1], 0) / p.length; while (anc.length < pos.length / 3 * 2) anc.push(ax, az);
    if (++n % 60 === 0) { /* yield point kept in the caller's generator */ }
  }
  return { pos: new Float32Array(pos), nor: new Int8Array(nor), col: new Uint8Array(c4), anc: new Float32Array(anc), idx: needsU32(idx) ? new Uint32Array(idx) : new Uint16Array(idx) };
}
