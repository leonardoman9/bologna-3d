// Climbing on things: Space in front of something high grabs it and hauls one up onto it, where one stands, walks and
// drops off again. Vehicles, street things and buildings. layers/controls.js asks for a plan and walks the player along
// it. The movement is computed, not captured.
import { inPoly } from './geo.js';

const HIGH = { bus: 3.1, tram: 3.4 };
const height = m => m.kind === 'car' ? (m.veh || m.ref)?.t?.h || 1.45 : HIGH[m.kind] || 1.45;
const PROPS = { bin: 1.05, planter: .8, table: .75, bench: .5, chair: .5, kiosk: 2.3, box: .9 };
const LOW = .6;                    // lower than this a jump is enough
const REACH = 3;                   // the highest climb, above where one stands: walls of houses are out of reach
const PITCH = .4;                  // how steeply the roofs rise (layers/buildings.js)

const edge = (x, z, ring) => ring.reduce((best, a, i) => { const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.min(best, Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz)); }, Infinity);
function roof(b, x, z) {
  const flat = b.st === 2 || b.st === 3 || b.k === 'tower' || b.mer;
  return b.h + (flat ? 0 : Math.min(6, PITCH * Math.min(...b.p.map(r => edge(x, z, r)))));
}

// The height of the top of whatever is at (x, z), or 0 in the open. `from`: where one stands, so that the building one is
// under (a portico) is not taken for something to stand on.
export function surface(ctx, x, z, from, list = [], reach = REACH) {
  let h = 0;
  for (const m of ctx.movers.near(x, z, 7, list)) {
    if (m.hidden || m.kind === 'ped') continue;
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw), dx = x - m.x, dz = z - m.z;
    if (Math.abs(dx * c - dz * s) < m.hw + .12 && Math.abs(dx * s + dz * c) < m.hl + .12) h = Math.max(h, height(m));
  }
  for (const p of ctx.geo.posts.near(x, z, .4)) if (!p.off && p.h !== undefined && Math.hypot(x - p.x, z - p.z) < (p.r || .1) + .2) h = Math.max(h, p.h);
  for (const o of ctx.props?.solidNear?.(x, z, .6) || []) if (PROPS[o.type] && Math.hypot(x - o.x, z - o.z) < (o.r || .3) + .15) h = Math.max(h, PROPS[o.type]);
  const P = ctx.player, ledge = ctx.breach?.ledge?.(x, z, from, reach);
  if (ledge !== undefined) return Math.max(h, ledge);      // inside a hole in a wall: its floor, not the roof above
  for (const b of ctx.geo.solid.near(x, z)) if (b.h && inPoly(x, z, b.p) && !(from < b.h - .6 && inPoly(P.x, P.z, b.p))) h = Math.max(h, roof(b, x, z));
  return h;
}

export function planClimb(ctx, x, z, yaw, from) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), list = [], at = d => surface(ctx, x + fx * d, z + fz * d, from, list);
  const plan = (x1, z1, top) => ({ x0: x, z0: z, x1, z1, from, top, t: 0, time: .45 + (top - from) * .2 });
  // in a hole up a wall, whichever way one faces: up to the hole above, or from the last one onto the roof
  const over = ctx.breach?.ledge?.(x, z, from);
  if (over !== undefined && over > from + LOW && over - from <= REACH) return plan(x, z, over);
  const spot = ctx.breach?.roofSpot?.(x, z, from);
  if (spot) { const top = roof(spot.b, spot.x, spot.z); if (top > from + .2 && top - from <= REACH + .8) return plan(spot.x, spot.z, top); }
  let near = 0, high = 0;
  for (let d = .35; d <= 1.3 && !near; d += .15) { const h = at(d); if (h - from >= LOW) { near = d; high = h; } }
  if (!near || high - from > REACH) return null;
  let far = near;                              // as far in as the top goes, up to a good step
  while (far < near + 1.6 && Math.abs(at(far + .15) - high) < .6) far += .15;
  const d = (near + far) / 2, top = at(d), x1 = x + fx * d, z1 = z + fz * d;
  if (!top || top - from > REACH) return null;
  return plan(x1, z1, top);
}

// Advances the plan: up first, then onto it
export function stepClimb(v, dt) {
  v.t = Math.min(1, v.t + dt / v.time);
  const ease = k => k * k * (3 - 2 * k), span = (a, b) => ease(Math.max(0, Math.min(1, (v.t - a) / (b - a))));
  const along = span(.68, 1);
  return { x: v.x0 + (v.x1 - v.x0) * along, z: v.z0 + (v.z1 - v.z0) * along, lift: v.from + (v.top - v.from) * span(0, .75) + .08 * Math.sin(Math.PI * span(.6, 1)), done: v.t >= 1 };
}
