// Hand-made stone fronts (places kit meshes, Galleria Accursio, the front of Sala Borsa) as faces of the walls they stand
// on, so that what cuts the wall cuts the stone too. Registration is queued and runs a little every frame.
import { surfacesFromRecords, edgeSpec, buildingOwner } from './breach-geometry.js';
import { inPoly } from './geo.js';

// every wall of the real footprints that pass within r of (x, z); towers have their own destruction (lib/towers.js)
export function footprintWalls(buildings, x, z, r) {
  const out = [];
  for (const b of buildings) {
    if (b.k === 'tower' || !b.p?.[0]) continue;
    const owner = buildingOwner(b);
    for (let ri = 0; ri < b.p.length; ri++) for (let i = 0; i < b.p[ri].length; i++) {
      const e = edgeSpec(b, ri, i);
      if (!e || e.L < .4) continue;
      const dx = e.b[0] - e.a[0], dz = e.b[1] - e.a[1], t = Math.max(0, Math.min(1, ((x - e.a[0]) * dx + (z - e.a[1]) * dz) / (e.L * e.L)));
      if (Math.hypot(e.a[0] + dx * t - x, e.a[1] + dz * t - z) > r) continue;
      out.push({ a: e.a, b: e.b, y0: e.y0, y1: e.y1, kind: e.kind, owner, building: b });
    }
  }
  return out;
}

// Where a hand-made front has an open arcade on its wall one walks in behind the line, and nothing is drawn on it.
// That is air: it is never damaged (the store is told, lib/breach-store.js), like the porticoes of ordinary houses.
const CELL = .25, ARCADE = 7;
export function frontVoid(ctx, meshes, wall) {
  const [ax, az] = wall.a, ex = wall.b[0] - ax, ez = wall.b[1] - az, L = Math.hypot(ex, ez); if (L < 1 || !ctx.geo?.free || !wall.building?.p) return null;
  const tx = ex / L, tz = ez / L;
  let nx = -tz, nz = tx; if (!inPoly(ax + ex / 2 + nx * .7, az + ez / 2 + nz * .7, wall.building.p)) { nx = -nx; nz = -nz; }      // inwards
  const nu = Math.ceil(L / CELL), walk = new Uint8Array(nu);
  let any = false;
  for (let i = 0; i < nu; i++) { const u = (i + .5) * CELL; walk[i] = ctx.geo.free(ax + tx * u + nx * .8, az + tz * u + nz * .8, .2) ? 1 : 0; any ||= !!walk[i]; }
  if (!any) return null;
  const y0 = -1.6, ny = Math.ceil((ARCADE - y0) / CELL), drawn = new Uint8Array(nu * ny), q = [[0, 0], [0, 0], [0, 0]];
  for (const m of meshes) {
    const g = m.geometry, P = g?.attributes?.position, I = g?.index?.array; if (!P) continue;
    m.updateWorldMatrix?.(true, false); const w = m.matrixWorld.elements;
    for (let t = 0, n = I ? I.length : P.count; t + 2 < n; t += 3) {
      let off = false;
      for (let k = 0; k < 3; k++) {
        const v = I ? I[t + k] : t + k, x = P.getX(v), y = P.getY(v), z = P.getZ(v);
        const wx = w[0] * x + w[4] * y + w[8] * z + w[12] - ax, wz = w[2] * x + w[6] * y + w[10] * z + w[14] - az;
        if (Math.abs(wx * nx + wz * nz) > .65) { off = true; break; }
        q[k][0] = wx * tx + wz * tz; q[k][1] = w[1] * x + w[5] * y + w[9] * z + w[13];
      }
      if (off) continue;
      const [A, B, C] = q, det = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(det) < 1e-6) continue;
      const i0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]) / CELL)), i1 = Math.min(nu - 1, Math.floor(Math.max(A[0], B[0], C[0]) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(A[1], B[1], C[1]) - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((Math.max(A[1], B[1], C[1]) - y0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const u = (i + .5) * CELL, y = y0 + (j + .5) * CELL;
        const r = ((u - A[0]) * (C[1] - A[1]) - (y - A[1]) * (C[0] - A[0])) / det, s = ((B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (u - A[0])) / det;
        if (r >= -.02 && s >= -.02 && r + s <= 1.02) drawn[j * nu + i] = 1;
      }
    }
  }
  return (x, z, y) => {
    const u = (x - ax) * tx + (z - az) * tz; if (u < 0 || u >= L || y >= ARCADE || Math.abs((x - ax) * nx + (z - az) * nz) > .3) return false;
    const i = Math.floor(u / CELL), j = Math.max(0, Math.floor((y - y0) / CELL));
    return !!walk[i] && !drawn[j * nu + i];
  };
}

export function frontQueue(ctx) {
  const jobs = [], aired = new Set();
  function* run(meshes, walls, more) {
    // one triangle goes to one wall only (two owners would each draw its remnant), the longest walls choosing first
    const claimed = new WeakMap(), indexCache = new WeakMap(), len = w => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    for (const w of [...walls].sort((p, q) => len(q) - len(p))) {
      const geometry = ctx.breachGeometry; if (!geometry) return;
      surfacesFromRecords(geometry, [{ a: w.a, b: w.b, y0: w.y0, y1: w.y1 + 6, kind: w.kind }], meshes,
        { role: 'facade', ownerOf: () => w.owner, buildingRef: w.building, claimed, indexCache,
          byPlane: true, overlayOffset: .65, ...more });
      const key = `${w.a}:${w.b}`, air = !aired.has(key) && frontVoid(ctx, meshes, w);
      aired.add(key); if (air) ctx.damageStore?.addVoid?.(key, air);
      yield;
    }
  }
  return {
    get busy() { return jobs.length; },
    add(meshes, walls, more) { if (!meshes.length || !walls.length) return null; const job = { it: run(meshes, walls, more), meshes }; jobs.push(job); return job; },
    drop(job) {      // before its meshes are disposed
      if (!job) return;
      const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1);
      for (const m of job.meshes) ctx.breachGeometry?.unregisterMesh?.(m);
    },
    step(ms = 1.5) {
      if (!jobs.length) return;
      const t = performance.now();
      do { let done = true; try { done = jobs[0].it.next().done; } catch (e) { console.warn('breach-fronts:', e?.message || e); } if (done) jobs.shift(); }
      while (jobs.length && performance.now() - t < ms);
    },
  };
}
