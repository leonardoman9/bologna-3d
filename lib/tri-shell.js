// A built thing taken exactly as it is drawn, for what has to collide with it: its triangles (for Rapier) and a grid over
// them to ask where a short segment first meets it (the ragdoll, the hand holding something). Coordinates are those of the
// meshes: flat world x, z and y above the level the thing stands on.
const C = .5;
export function shellOf(meshes) {
  const vertices = [], indices = [];
  for (const m of meshes) {
    const g = m.geometry, p = g.attributes.position.array, idx = g.index?.array, base = vertices.length / 3, n = idx ? idx.length : p.length / 3;
    for (let i = 0; i < p.length; i++) vertices.push(p[i]);
    for (let i = 0; i < n; i++) indices.push(base + (idx ? idx[i] : i));
  }
  const V = new Float32Array(vertices), I = new Uint32Array(indices), grid = new Map(), key = (i, j, k) => ((i + 2048) * 4096 + (j + 2048)) * 512 + k + 16;
  for (let t = 0; t < I.length; t += 3) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let c = 0; c < 3; c++) for (let d = 0; d < 3; d++) { const x = V[I[t+c]*3+d]; lo[d] = Math.min(lo[d], x); hi[d] = Math.max(hi[d], x); }
    for (let i = Math.floor(lo[0]/C); i <= Math.floor(hi[0]/C); i++) for (let j = Math.floor(lo[2]/C); j <= Math.floor(hi[2]/C); j++) for (let k = Math.floor(lo[1]/C); k <= Math.floor(hi[1]/C); k++) { const q = key(i, j, k); let l = grid.get(q); if (!l) grid.set(q, l = []); l.push(t); }
  }
  const out = { t: 1, nx: 0, ny: 0, nz: 0 };
  // the first triangle met going from (ox, oy, oz) by (dx, dy, dz): { t: share of the way, n: its normal, towards the origin }, or null.
  // Meant for short segments (up to a few metres).
  function segment(ox, oy, oz, dx, dy, dz) {
    let best = 2;
    for (let i = Math.floor(Math.min(ox, ox+dx)/C); i <= Math.floor(Math.max(ox, ox+dx)/C); i++) for (let j = Math.floor(Math.min(oz, oz+dz)/C); j <= Math.floor(Math.max(oz, oz+dz)/C); j++) for (let k = Math.floor(Math.min(oy, oy+dy)/C); k <= Math.floor(Math.max(oy, oy+dy)/C); k++) {
      const l = grid.get(key(i, j, k)); if (!l) continue;
      for (const t of l) {
        const a = I[t]*3, b = I[t+1]*3, c = I[t+2]*3, ax = V[a], ay = V[a+1], az = V[a+2], ux = V[b]-ax, uy = V[b+1]-ay, uz = V[b+2]-az, vx = V[c]-ax, vy = V[c+1]-ay, vz = V[c+2]-az;
        const px = dy*vz - dz*vy, py = dz*vx - dx*vz, pz = dx*vy - dy*vx, det = ux*px + uy*py + uz*pz; if (Math.abs(det) < 1e-12) continue;
        const sx = ox-ax, sy = oy-ay, sz = oz-az, u = (sx*px + sy*py + sz*pz)/det; if (u < -1e-5 || u > 1.00001) continue;
        const qx = sy*uz - sz*uy, qy = sz*ux - sx*uz, qz = sx*uy - sy*ux, v = (dx*qx + dy*qy + dz*qz)/det; if (v < -1e-5 || u + v > 1.00001) continue;
        const f = (vx*qx + vy*qy + vz*qz)/det; if (f < 0 || f > 1 || f >= best) continue;
        let nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx; const s = (nx*dx + ny*dy + nz*dz > 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1);
        best = f; out.t = f; out.nx = nx*s; out.ny = ny*s; out.nz = nz*s;
      }
    }
    return best <= 1 ? out : null;
  }
  return { vertices: V, indices: I, segment };
}
