// Hand-made stone fronts (places kit meshes, Galleria Accursio, the front of Sala Borsa) as faces of the walls they stand
// on, so that what cuts the wall cuts the stone too. Registration is queued and runs a little every frame.
import { surfacesFromRecords, edgeSpec, buildingOwner } from './breach-geometry.js';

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

export function frontQueue(ctx) {
  const jobs = [];
  function* run(meshes, walls) {
    // one triangle goes to one wall only (two owners would each draw its remnant), the longest walls choosing first
    const claimed = new WeakMap(), indexCache = new WeakMap(), len = w => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    for (const w of [...walls].sort((p, q) => len(q) - len(p))) {
      const geometry = ctx.breachGeometry; if (!geometry) return;
      surfacesFromRecords(geometry, [{ a: w.a, b: w.b, y0: w.y0, y1: w.y1 + 6, kind: w.kind }], meshes,
        { role: 'facade', ownerOf: () => w.owner, buildingRef: w.building, claimed, indexCache,
          byPlane: true, overlayOffset: .65 });
      yield;
    }
  }
  return {
    get busy() { return jobs.length; },
    add(meshes, walls) { if (!meshes.length || !walls.length) return null; const job = { it: run(meshes, walls), meshes }; jobs.push(job); return job; },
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
