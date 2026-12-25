// Whether a wall or a shut door stands between two spots: nothing is sat on, picked up or reached through one. One rule for
// every "do it from here" action. Only in the open street and on its floor: the walls of the map are flat lines, and say
// nothing of rooms upstairs, underground or with floors of their own. feet: of whoever reaches, above the local ground.
export function behindWall(ctx, ax, az, bx, bz, feet) {
  const geo = ctx.geo; if (ctx.driver || !geo?.walls || Math.abs(feet - (geo.floor?.(ax, az) ?? 0)) > 1.2) return false;
  const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), end = 1 - .12 / d;      // a bench may stand flush against its wall
  for (const w of geo.walls.near((ax + bx) / 2, (az + bz) / 2, d / 2 + .1)) {
    if (w.off) continue; const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
    const x = w.a[0] - ax, z = w.a[1] - az, t = (x * ez - z * ex) / den, u = (x * dz - z * dx) / den;
    if (t > 0 && t < end && u >= 0 && u <= 1) return true;
  }
  return false;
}
