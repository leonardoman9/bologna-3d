// Walking the two floors of a double-deck coach. The city's ground has one height at each point, so while one is aboard
// this walks the player itself (ctx.driver, like the underground of lib/binari-plan.js): a floor is chosen by the height
// one already has. One comes in and goes out through the open doors. All in the coach's own frame: x along it, z across.
const EYE = 1.7, R = .24, FLOOR = .77;

export function decks(ctx, coaches) {
  const H = (x, z) => ctx.geo.height?.(x, z) ?? 0;
  for (const k of coaches) {
    const { c, o, W } = k, sign = c.flip ? -1 : 1, side = c.side;      // the platform, as a sign of local z
    k.toLocal = (x, z) => { const [u, d] = ctx.station.local(x, z); return [(u - c.u) * sign, (c.d - d) * sign]; };
    k.toWorld = (lx, lz) => k.at(c.u + lx * sign, c.d - lz * sign);
    k.side = side; k.edge = W;
  }
  // floor heights under one point of a coach
  function floors(k, x, z, out) {
    const { deck: D, iw, doors, rows } = k.o, a = Math.abs(x), az = Math.abs(z); out.length = 0;
    if (az >= iw) { if (!k.shut && z * k.side > 0 && az < k.edge + .6 && doors.some(d => Math.abs(x - d) < .66)) out.push(0); return out; }
    if (a > k.c.L / 2 - .34) return out;
    if (!D) { if (!(x > rows[0] && x < rows[1] && az > Math.max(.44, k.o.aisle))) out.push(0); return out; }      // one floor: the aisle and the ends
    const seats = x > rows[0] && x < rows[1] && az > .42;
    if (a >= D.foot) out.push(0);
    else if (a >= D.end) { if (z * k.side < 0) out.push(D.up * (D.foot - a) / D.run); else out.push(0); }
    else if (!seats) out.push(0, D.up);
    return out;
  }
  const tmp = [];
  // the floor one would stand on at (x, z) coming from height y, or null: the four corners of the body must be on it
  function stand(k, x, z, y) {
    let best = null; for (const f of floors(k, x, z, tmp)) if (Math.abs(f - y) < .3 && (best === null || Math.abs(f - y) < Math.abs(best - y))) best = f;
    if (best === null) return null;
    for (const [i, j] of [[-R, -R], [R, -R], [-R, R], [R, R]]) if (!floors(k, x + i, z + j, tmp).some(f => Math.abs(f - best) < .3)) return null;
    return best;
  }
  // pushing along the coach from a little off the aisle: the seat ends ease one into it (the middle is always clear)
  function guide(dx, dz) {
    const D = k.o.deck; if (Math.abs(dx) <= Math.abs(dz) || Math.abs(lz) < .02 || D) return;   // on two floors the stairs are on one side: left as it is
    lz -= Math.sign(lz) * Math.min(Math.abs(lz), Math.abs(dx) * .7);
  }
  const F = () => k?.floor ?? FLOOR;
  let k = null, lx = 0, lz = 0, y = 0, ey = 0, bob = 0;
  const driver = {
    kind: 'walk', deck: true, leave: () => out(), key: () => {},
    update(dt, input) {
      const P = ctx.player, cs = Math.cos(input.yaw), sn = Math.sin(input.yaw), l = Math.max(1, Math.hypot(input.x, input.y)), v = Math.min(input.speed ?? 5.2, 4.2) * dt / l;
      if (Math.hypot(P.x - k.c.x, P.z - k.c.z) > k.c.L / 2 + 4) return out();        // moved away by something else
      const mx = (input.x * cs - input.y * sn) * v, mz = (-input.y * cs - input.x * sn) * v;
      const [ax, az] = k.toLocal(P.x, P.z), [bx, bz] = k.toLocal(P.x + mx, P.z + mz), dx = bx - ax, dz = bz - az, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .08));
      for (let i = 0; i < n; i++) for (const [p, q] of [[dx / n, dz / n], [dx / n, 0], [0, dz / n]]) { if (!p && !q) continue; const f = stand(k, lx + p, lz + q, y); if (f === null) { if (!q) guide(dx / n, dz / n); continue; } lx += p; lz += q; y = f; bob += Math.hypot(p, q) * 2.1; break; }
      const [x, z] = k.toWorld(lx, lz); P.speed = Math.hypot(x - P.x, z - P.z) / (dt || 1); P.x = x; P.z = z; P.yaw = input.yaw; P.floor = F() + y; P.lift = 0;
      ey += (y - ey) * Math.min(1, dt * 14);
      ctx.camera.position.set(x, F() + ey + EYE + Math.sin(bob) * .02, z); ctx.camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      // out through a door: the city's ground takes over again
      if (y < .1 && lz * k.side > k.o.iw + .04) out();
    },
  };
  function out() {
    if (ctx.driver === driver) { ctx.driver = null; const P = ctx.player; ctx.placePlayer?.(P.x, P.z, P.yaw); }
    k = null;
  }
  return {
    get inside() { return ctx.driver === driver || ctx.sit?.current?.was === driver ? { coach: k, x: lx, z: lz, y } : null; },
    // each frame: take over from whoever has stepped aboard, and keep a jump under the ceiling
    update() {
      if (ctx.driver === driver) { const D = k.o.deck, top = !D ? 2.35 : y > D.up - .1 ? D.top : Math.abs(lx) < D.end && y < .5 ? D.low : 4; driver.ceil = Math.max(0, top - y - EYE - .12); if (ctx.mode === 'walk') ctx.camera.position.y = Math.min(ctx.camera.position.y, F() + y + EYE + driver.ceil); return; }      // (the map has the camera to itself)
      if (ctx.driver || ctx.mode !== 'walk' || ctx.player.lift > .5) return;
      const P = ctx.player;
      for (const q of coaches) {
        if (Math.hypot(P.x - q.c.x, P.z - q.c.z) > q.c.L / 2 + 1) continue;
        const [x, z] = q.toLocal(P.x, P.z); if (Math.abs(x) > q.c.L / 2 - .5 || Math.abs(z) > q.o.iw - .12) continue;
        k = q; lx = x; lz = z; y = ey = 0; ctx.driver = driver; return;
      }
    },
  };
}
