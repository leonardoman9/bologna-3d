// Queries for tram rails and railway land: parked vehicles, bicycles, street furniture and idle people must stay off them.
import { decode } from './transit-net.js';
export function getTracks(ctx) {
  if (ctx._tracksP) return ctx._tracksP;
  return ctx._tracksP = (async () => {
    const d = await ctx.json('transit'), CELL = 24, R0 = 2.1, grid = new Map(), segs = [], key = (i, j) => i * 100000 + j;
    const add = (x1, z1, x2, z2) => { const id = segs.length / 4; segs.push(x1, z1, x2, z2); for (let i = Math.floor((Math.min(x1, x2) - R0) / CELL); i <= Math.floor((Math.max(x1, x2) + R0) / CELL); i++) for (let j = Math.floor((Math.min(z1, z2) - R0) / CELL); j <= Math.floor((Math.max(z1, z2) + R0) / CELL); j++) { const k = key(i, j); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(id); } };
    for (const list of [d.rails || [], d.yard || []]) for (const a of list) { const p = decode(a); for (let i = 1; i < p.X.length; i++) add(p.X[i - 1], p.Z[i - 1], p.X[i], p.Z[i]); }
    const LCELL = 64, lgrid = new Map(), inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], q = p[j]; if ((a[1] > z) !== (q[1] > z) && x < (q[0] - a[0]) * (z - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
    for (const l of ctx.data?.land || []) { if (l.k !== 11 || !l.p?.[0] || l.p[0].length < 4) continue; const p = l.p[0]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
      for (let i = Math.floor(x0 / LCELL); i <= Math.floor(x1 / LCELL); i++) for (let j = Math.floor(z0 / LCELL); j <= Math.floor(z1 / LCELL); j++) { const k = key(i, j); let a = lgrid.get(k); if (!a) lgrid.set(k, a = []); a.push({ p, x0, z0, x1, z1 }); } }
    const railPoint = (x, z, pad = 0) => { const r = R0 + pad, r2 = r * r, i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = grid.get(key(i, j)); if (!l) continue; for (const id of l) { const o = id * 4, ax = segs[o], az = segs[o + 1], dx = segs[o + 2] - ax, dz = segs[o + 3] - az, L2 = dx * dx + dz * dz || 1; let u = ((x - ax) * dx + (z - az) * dz) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u; const qx = ax + dx * u, qz = az + dz * u; if ((x - qx) ** 2 + (z - qz) ** 2 < r2) return true; } } return false; };
    const railLand = (x, z) => { const l = lgrid.get(key(Math.floor(x / LCELL), Math.floor(z / LCELL))); if (l) for (const q of l) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && inside(x, z, q.p)) return true; return false; };
    const blocked = (x, z, pad = 0) => railPoint(x, z, pad) || railLand(x, z);
    return { railPoint, railLand, blocked };
  })();
}
