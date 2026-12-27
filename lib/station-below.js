// Somebody of the city's people (layers/people.js) on the floors below Bologna Centrale: the city's ground has one height
// at each point and its walls are the street's, so their feet and the walls that hold them are the station's own.
import * as P from './binari-plan.js';

export function stationBelow(ctx, base) {
  const H = (x, z) => ctx.geo.height?.(x, z) ?? 0;
  const level = p => (p.fl || 0) + H(p.x, p.z) - base;
  return {
    floor(x, z, p) { const y = level(p), [u, d] = P.local(x, z); return base + (P.floorAt(u, d, y) ?? y) - H(x, z); },
    room(x, z, p) { const [u, d] = P.local(x, z); return P.canStand(u, d, level(p), .12); },
  };
}
