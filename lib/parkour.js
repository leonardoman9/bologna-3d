// Grabbing something high and going over it: vehicles and street things of a known height. layers/controls.js asks
// for a plan when Space is pressed and then walks the player along it. The movement is computed, not captured.
const HIGH = { bus: 3.1, tram: 3.4 };
const height = m => m.kind === 'car' ? (m.veh || m.ref)?.t?.h || 1.45 : HIGH[m.kind] || 1.45;
const LOW = .6, REACH = 2.4;          // lower than this a jump is enough; higher than this the hands do not get there

// What is at (x, z) that can be climbed: the height of its top, or 0
function top(ctx, x, z, list) {
  let h = 0;
  for (const m of ctx.movers.near(x, z, 7, list)) {
    if (m.hidden || m.kind === 'ped') continue;
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw), dx = x - m.x, dz = z - m.z;
    if (Math.abs(dx * c - dz * s) < m.hw + .12 && Math.abs(dx * s + dz * c) < m.hl + .12) h = Math.max(h, height(m));
  }
  for (const p of ctx.geo.posts.near(x, z, .4)) if (!p.off && p.h !== undefined && Math.hypot(x - p.x, z - p.z) < (p.r || .1) + .2) h = Math.max(h, p.h);
  return h;
}

export function planVault(ctx, x, z, yaw, R) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), list = [];
  let near = 0, tall = 0;
  for (let d = .35; d <= 1.3 && !near; d += .15) { const h = top(ctx, x + fx * d, z + fz * d, list); if (h >= LOW && h <= REACH) { near = d; tall = h; } }
  if (!near) return null;
  for (let d = near + .3; d <= near + 5.5; d += .15) {
    const nx = x + fx * d, nz = z + fz * d, h = top(ctx, nx, nz, list);
    if (ctx.geo.wallDistance(nx, nz, 1) < .15 || h > REACH) return null;      // never through a wall
    tall = Math.max(tall, h);
    if (!h && ctx.geo.free(nx, nz, R, true) && !top(ctx, nx + fx * R, nz + fz * R, list)) return { x0: x, z0: z, x1: nx, z1: nz, high: tall, t: 0, time: .5 + d * .14 };
  }
  return null;
}

// Advances the plan: where the feet are now. Up first, then across, then down.
export function stepVault(v, dt) {
  v.t = Math.min(1, v.t + dt / v.time);
  const ease = k => k * k * (3 - 2 * k), span = (a, b) => ease(Math.max(0, Math.min(1, (v.t - a) / (b - a))));
  const along = span(.22, .92);
  return { x: v.x0 + (v.x1 - v.x0) * along, z: v.z0 + (v.z1 - v.z0) * along, lift: (v.high + .05) * (span(0, .34) - span(.74, 1)), done: v.t >= 1 };
}
