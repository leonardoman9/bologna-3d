// Exact coarse index over a BufferGeometry's triangles: blocks of BLOCK triangles with their local AABBs,
// cached per geometry. A conservative query (sphere against each block's AABB) lets callers skip triangles that
// cannot intersect the query without changing which triangles are visited or their order.
const BLOCK = 512, cache = new WeakMap();
export { BLOCK };
export const blockStart = b => b * BLOCK * 3;                       // first index position of block b
export const blockEnd = (b, count) => Math.min(count, (b + 1) * BLOCK * 3);
export function getBlocks(geometry) {
  if (!geometry || !geometry.attributes || !geometry.attributes.position) return null;
  let bl = cache.get(geometry); if (bl) return bl;
  const pos = geometry.attributes.position, idx = geometry.index, count = idx ? idx.count : pos.count;
  const nb = Math.ceil(count / 3 / BLOCK), bounds = new Float32Array(nb * 6);
  const pa = pos.array, ps = pos.itemSize, po = pos.offset || 0, ia = idx?.array, is = idx?.itemSize || 1, io = idx?.offset || 0;
  const fast = !pos.isInterleavedBufferAttribute && !(idx && idx.isInterleavedBufferAttribute);
  for (let b = 0; b < nb; b++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    const s = blockStart(b), e = blockEnd(b, count);
    for (let t = s; t + 2 < e; t += 3) for (let k = 0; k < 3; k++) {
      const ii = t + k, i = idx ? (fast ? ia[ii * is + io] : idx.getX(ii)) : ii;
      let x, y, z;
      if (fast) { const o = i * ps + po; x = pa[o]; y = pa[o + 1]; z = pa[o + 2]; }
      else { x = pos.getX(i); y = pos.getY(i); z = pos.getZ(i); }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const o = b * 6; bounds[o] = x0; bounds[o + 1] = y0; bounds[o + 2] = z0; bounds[o + 3] = x1; bounds[o + 4] = y1; bounds[o + 5] = z1;
  }
  bl = { count, nBlocks: nb, bounds }; cache.set(geometry, bl); return bl;
}
// Blocks whose local AABB is within radius of (x, y, z), in ascending block order.
export function nearBlocks(blocks, geometry, x, y, z, radius) {
  const out = [], A = blocks.bounds, r2 = radius * radius, n = blocks.nBlocks;
  for (let b = 0; b < n; b++) {
    const i = b * 6, dx = Math.max(A[i] - x, 0, x - A[i + 3]), dy = Math.max(A[i + 1] - y, 0, y - A[i + 4]), dz = Math.max(A[i + 2] - z, 0, z - A[i + 5]);
    if (dx * dx + dy * dy + dz * dz <= r2) out.push(b);
  }
  return out;
}
