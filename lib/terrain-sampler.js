// Ground height sampling, shared by the main thread (lib/terrain.js) and the world worker (lib/world-worker.js).
// Pure code: no Three.js, no DOM. The formulas are the same ones Terrain.height/local have always used, so CPU and
// worker agree to the bit.
export function samplerLocal(L, x, z) {
  return !!L && x >= L.x0 && z >= L.z0 && x < L.x0 + (L.w - 1) * L.s && z < L.z0 + (L.h - 1) * L.s;
}
export function samplerHeight(F, C, L, x, z) {
  let g = L && samplerLocal(L, x, z) ? L : F, u = (x - g.x0) / g.s, v = (z - g.z0) / g.s;
  if (!(u >= 0 && v >= 0 && u < g.w - 1 && v < g.h - 1)) { g = C; u = Math.max(0, Math.min(g.w - 1.001, (x - g.x0) / g.s)); v = Math.max(0, Math.min(g.h - 1.001, (z - g.z0) / g.s)); }
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * g.w + i, h = g.v, q = h[k+1], r = h[k+g.w];
  return a + b <= 1 ? h[k] + (q - h[k]) * a + (r - h[k]) * b : h[k+g.w+1] + (r - h[k+g.w+1]) * (1 - a) + (q - h[k+g.w+1]) * (1 - b);
}
// The minimal stand-in for a Terrain instance that lib/drape-core.js needs.
export function makeSampler(F, C, L = null) {
  const T = { F, C, L, cells: {} };
  T.local = (x, z) => samplerLocal(L, x, z);
  T.height = (x, z) => samplerHeight(F, C, L, x, z);
  return T;
}
