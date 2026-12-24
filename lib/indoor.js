// Stand-in for the shared indoor-props module (another piece of work provides the real one, which replaces this file):
// registerProp(ctx, object3d, { mass }) makes a piece of furniture of a walk-in room movable. Here: whoever walks or
// drives into it shoves it, and it slides to a stop against the walls. Positions are flat world coordinates.
const list = [];
let running = false;
export function registerProp(ctx, object3d, { mass = 10 } = {}) {
  const o = { object: object3d, mass, vx: 0, vz: 0, w: 0, r: mass > 40 ? .55 : .28 };
  list.push(o); if (!running) { running = true; run(ctx); }
  return o;
}
function run(ctx) {
  let last = performance.now();
  const hit = (o, x, z, r, vx, vz, mass) => {
    const p = o.object.position, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d >= r + o.r || d < 1e-4) return;
    const into = ((vx - o.vx)*dx + (vz - o.vz)*dz)/d; if (into <= 0) return;
    const k = 1.3*mass/(mass + o.mass)*into; o.vx += dx/d*k; o.vz += dz/d*k; o.w += (dx*vz - dz*vx)/d*k*.6;
  };
  let px = ctx.player.x, pz = ctx.player.z;
  const frame = now => {
    requestAnimationFrame(frame); const dt = Math.min(.05, (now - last)/1000) || .016; last = now;
    const P = ctx.player, vx = (P.x - px)/dt, vz = (P.z - pz)/dt, walk = ctx.mode === 'walk' && !ctx.driver && Math.hypot(vx, vz) < 16; px = P.x; pz = P.z;
    for (const o of list) {
      const p = o.object.position; if ((p.x - P.x)**2 + (p.z - P.z)**2 > 900) continue;
      if (walk) hit(o, P.x, P.z, .32, vx, vz, 75);
      for (const m of ctx.movers.near(p.x, p.z, 8, o.near ||= [])) if (m.kind !== 'ped') hit(o, m.x, m.z, m.hw, m.vx || 0, m.vz || 0, m.veh?.t?.mass || 1200);
      const s = Math.hypot(o.vx, o.vz); if (s < .02) { o.vx = o.vz = o.w = 0; continue; }
      for (const q of list) if (q !== o) hit(q, p.x, p.z, o.r, o.vx, o.vz, o.mass);
      const [x, z] = ctx.geo.move(p.x, p.z, o.vx*dt, o.vz*dt, o.r); if (Math.hypot(x - p.x, z - p.z) < s*dt*.5) { o.vx *= -.3; o.vz *= -.3; } p.x = x; p.z = z;
      o.object.rotation.y += o.w*dt; const k = Math.max(0, 1 - 3.5*dt/Math.max(1, s)); o.vx *= k*(1 - dt); o.vz *= k*(1 - dt); o.w *= 1 - 2*dt;
    }
  };
  requestAnimationFrame(frame);
}
