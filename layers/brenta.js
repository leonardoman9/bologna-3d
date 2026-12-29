// Via Brenta (Savena, Bologna): an easter egg street rebuilt in stage from Street View (June-July 2026), OpenStreetMap
// footprints and the Comune's civic numbers. It replaces the generic volumes along the street with dedicated facades,
// gardens, gates, bins, lamps and road markings, and opens three small interiors (apartment 3, Pan Market, Al Buon
// Gusto) without any map entry, POI, map highlight or changelog line.
import * as P from '../lib/brenta-plan.js';
import { makeAtlas, buildBrenta, makeVenues } from '../lib/brenta-model.js';
import { ensureGeometry, surfacesFromRecords } from '../lib/breach-geometry.js';

export async function add(ctx) {
  const prev = ctx.sift;
  ctx.sift = (name, data) => {
    if (prev) data = prev(name, data);
    if (name.startsWith('t/') && data) for (const tile of Object.values(data)) if (tile?.b) tile.b = tile.b.filter(b => {
      const ring = b.p?.[0]; if (!ring?.length) return true;
      let x = 0, z = 0; for (const q of ring) { x += q[0]; z += q[1]; }
      x /= ring.length; z /= ring.length;
      return !P.SIFT.some(t => Math.hypot(t.x - x, t.z - z) < t.r);
    });
    return data;
  };
  const atlas = makeAtlas();
  const built = buildBrenta(ctx, atlas);
  // collision records for the custom buildings (the generic ones were filtered out of the tiles)
  ctx.geo.add?.(built.records, [], []);
  // register the wall faces produced by buildBrenta (patios/interiors remain their own untouched meshes)
  const geo = ctx.breachGeometry || (ctx.breachStore ? ensureGeometry(ctx, ctx.breachStore) : null);
  if (geo && built.houses) for (const h of built.houses) {
    const meshes = []; h.group.traverse(o => { if (o.isMesh) meshes.push(o); });
    surfacesFromRecords(geo, [h.record], meshes, { role: 'facade' });
  }
  // interiors: no registerVisitable / ctx.luoghi entries survive (makeVenues strips them immediately)
  const inside = makeVenues(ctx, atlas, built.venues);
  const pendingLights = [...(built.lights || []), ...(inside.lights || [])], updates = inside.updates || [];
  let lit = false;
  // physical fences: a vehicle crash drops the panel in the same blow and turns off its old collision wall
  const fenceSet = new Map((built.fenceWalls || []).map(s => [s.wall, s]));
  ctx.bus?.on?.('crash', e => {
    const s = e.wall && fenceSet.get(e.wall); if (!s) return;
    e.wall.off = true;
    const sp = e.speed || 5, nx = e.nx || 0, nz = e.nz || 1;
    ctx.indoorProps?.impact?.({ x: s.at[0], z: s.at[1], vx: -nx * sp * 2, vz: -nz * sp * 2, r: 2.0, mass: e.mass || 800 });
  });
  ctx.brenta = { group: built.group, venues: built.venues.length };
  return (dt, now) => {
    if (!lit && ctx.lights?.add) { lit = true; for (const l of pendingLights) ctx.lights.add(l); }
    for (const u of updates) { try { u(dt, now); } catch (e) { /* keep the city alive */ } }
  };
}
