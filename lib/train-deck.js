// Walking through the trains. The city's ground has one height at each point, and a train may be on the move, so while
// one is aboard this walks the player itself (ctx.driver, like the underground of lib/binari-plan.js): everything is
// worked out in the frame of the car one is in (x along it, z across), goes from car to car through the gangways and
// rides with it. A floor is chosen by the height one already has. One comes in and goes out through the open doors.
//
// A walkable car `c` has: x, z, turn (where it is now), L, floorY(x, z) (height of its floor for the camera), level
// (the same as the game counts it: ctx.player.floor), side (the platform's, as a sign of local z), run (its train, with
// off, open, manual), av, and w = { iw, hw, xmin, xmax, rows, aisle, deck, doors, front, back } where front/back are
// the cars coupled at +x and -x, if one can walk into them.
const EYE = 1.7, R = .24, GANG = .5;

export const toWorld = (c, x, z) => { const cs = Math.cos(c.turn), sn = Math.sin(c.turn); return [c.x + x * cs + z * sn, c.z - x * sn + z * cs]; };
export const toLocal = (c, X, Z) => { const cs = Math.cos(c.turn), sn = Math.sin(c.turn), dx = X - c.x, dz = Z - c.z; return [dx * cs - dz * sn, dx * sn + dz * cs]; };
export const doorsOpen = c => c.run.open > .99;

export function decks(ctx, cars) {
  // floor heights under one point of a car
  function floors(c, x, z, out) {
    const w = c.w, D = w.deck, a = Math.abs(x), az = Math.abs(z); out.length = 0;
    if (az >= w.iw) { if (doorsOpen(c) && z * c.side > 0 && az < w.hw + .65) for (const d of w.doors) if (Math.abs(x - d) < .66) { out.push(0); break; } return out; }
    if (x > w.xmax || x < w.xmin) { if ((x > 0 ? w.front : w.back) && az < GANG - .06 && a < c.L / 2 + .7) out.push(0); return out; }
    if (!D) { if (!(x > w.rows[0] && x < w.rows[1] && az > Math.max(.44, w.aisle))) out.push(0); return out; }      // one floor: the aisle and the ends
    const left = x < 0, foot = left ? D.footL : D.footR, end = left ? D.endL : D.endR, seats = x > w.rows[0] && x < w.rows[1] && az > .42;
    if (a >= foot) out.push(0);
    else if (a >= end) { if (z * c.side < 0) out.push(D.up * (foot - a) / D.run); else out.push(0); }
    else if (!seats) out.push(0, D.up);
    return out;
  }
  const tmp = [];
  // the floor one would stand on at (x, z) coming from height y, or null: the four corners of the body must be on it
  function stand(c, x, z, y) {
    let best = null; for (const f of floors(c, x, z, tmp)) if (Math.abs(f - y) < .3 && (best === null || Math.abs(f - y) < Math.abs(best - y))) best = f;
    if (best === null) return null;
    for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) { let ok = false; for (const f of floors(c, x + i * R * .7, z + j * R * .7, tmp)) if (Math.abs(f - best) < .3) ok = true; if (!ok) return null; }
    return best;
  }
  // pushing along the car from a little off the aisle: the seat ends ease one into it (the middle is always clear). By
  // the stairs of a double-decker, from the middle one is eased to the side of the way through, past the foot of the stair
  function guide(dx, dz) {
    if (Math.abs(dx) <= Math.abs(dz)) return;
    const D = k.w.deck, a = Math.abs(lx), by = D && y < .1 && a > (lx < 0 ? D.endL : D.endR) - .5 && a < (lx < 0 ? D.footL : D.footR) + .5, to = by && Math.abs(lz) < .21 ? k.side * .21 : 0;
    if (!by && D && a > Math.min(D.endL, D.endR)) return;
    lz += Math.max(-Math.abs(dx) * .7, Math.min(Math.abs(dx) * .7, to - lz));
  }
  // whoever is set down or thrown in here (layers/carry.js) stands on the car's floors and goes where it goes: one such
  // place per car, the same object each time
  const places = new Map(), spot = [];
  function placeOf(c) {
    let p = places.get(c);
    if (!p) places.set(c, p = { deep: !!c.av, frame: () => c, room: (x, z) => floors(c, ...toLocal(c, x, z), spot).length > 0,
      floor(x, z, who) { const at = (who?.fl ?? c.level) - c.level, l = floors(c, ...toLocal(c, x, z), spot); let best = null; for (let i = 0; i < l.length; i++) if (best === null || Math.abs(l[i] - at) < Math.abs(best - at)) best = l[i]; return c.level + (best || 0); } });
    return p;
  }
  let k = null, lx = 0, lz = 0, y = 0, ey = 0, bob = 0;
  const driver = {
    kind: 'walk', deck: true, leave: () => out(), key: () => {}, floors: () => k && placeOf(k),
    update(dt, input) {
      const P = ctx.player, cs = Math.cos(input.yaw), sn = Math.sin(input.yaw), l = Math.max(1, Math.hypot(input.x, input.y)), v = Math.min(input.speed ?? 5.2, 4.2) * dt / l;
      const [px, pz] = toWorld(k, lx, lz);
      if (Math.hypot(P.x - px, P.z - pz) > 45) return out();        // moved away by something else (a train covers less in one step)
      const mx = (input.x * cs - input.y * sn) * v, mz = (-input.y * cs - input.x * sn) * v, tc = Math.cos(k.turn), ts = Math.sin(k.turn);
      const dx = mx * tc - mz * ts, dz = mx * ts + mz * tc, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .08)), ox = lx, oz = lz, was = k;
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const p = j === 2 ? 0 : dx / n, q = j === 1 ? 0 : dz / n; if (!p && !q) continue; const f = stand(k, lx + p, lz + q, y); if (f === null) { if (!q) guide(dx / n, dz / n); continue; } lx += p; lz += q; y = f; bob += Math.hypot(p, q) * 2.1; break; }
      P.speed = was === k ? Math.hypot(lx - ox, lz - oz) / (dt || 1) : 0;
      cross();
      place(input.yaw, dt);
      ctx.camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      // out through a door: the ground outside takes over again
      if (y < .1 && lz * k.side > k.w.iw + .04) out();
    },
  };
  // past the middle of a gangway: on into the next car
  function cross() {
    if (Math.abs(lx) <= k.L / 2) return;
    const next = lx > 0 ? k.w.front : k.w.back; if (!next) return;
    const [X, Z] = toWorld(k, lx, lz), [x, z] = toLocal(next, X, Z);
    k = next; lx = x; lz = Math.max(-.25, Math.min(.25, z));
  }
  function place(yaw, dt) {
    const P = ctx.player, [x, z] = toWorld(k, lx, lz), F = k.floorY(x, z);
    P.x = x; P.z = z; P.yaw = yaw; P.floor = k.level + y; P.lift = 0;
    ey += (y - ey) * Math.min(1, dt * 14);
    ctx.camera.position.set(x, F + ey + EYE + Math.sin(bob) * .02, z);
  }
  function out() {
    if (ctx.driver === driver) {
      ctx.driver = null; const P = ctx.player;
      if (k?.av && ctx.binari) { const [u, d] = ctx.station.local(P.x, P.z); ctx.binari.resume(u, d, k.level); }
      else ctx.placePlayer?.(P.x, P.z, P.yaw);
    }
    k = null;
  }
  return {
    get inside() { return ctx.driver === driver || ctx.sit?.current?.was === driver ? { coach: k, c: k, x: lx, z: lz, y } : null; },
    // put the walker in a car (for tests and for whoever takes the driver's seat)
    board(c, x = 0, z = 0) { k = c; lx = x; lz = z; y = ey = 0; ctx.driver = driver; place(ctx.player.yaw, 1); },
    // each frame: take over from whoever has stepped aboard, and keep a jump under the ceiling
    update() {
      if (ctx.driver === driver) {
        const D = k.w.deck, top = !D ? 2.35 : y > D.up - .1 ? D.top : lx > -D.endL && lx < D.endR && y < .5 ? D.low : 4; driver.ceil = Math.max(0, top - y - EYE - .12);
        if (ctx.mode === 'walk') ctx.camera.position.y = Math.min(ctx.camera.position.y, k.floorY(ctx.player.x, ctx.player.z) + y + EYE + driver.ceil);
        return;                                                                      // (the map has the camera to itself)
      }
      if (ctx.mode !== 'walk') return;
      const below = !!ctx.binari?.state.inside, d = ctx.driver;
      if (below ? d && (d.deck || d.kind !== 'walk') : d || ctx.player.lift > .5) return;
      const P = ctx.player;
      for (const c of cars) {
        if (!c.av === below || Math.abs(P.x - c.x) > c.L || Math.abs(P.z - c.z) > c.L || !doorsOpen(c) || c.run.wreck || c.run.off !== 0 && !c.run.manual || c.av && Math.abs(ctx.binari.state.y - c.level) > .7) continue;
        const [x, z] = toLocal(c, P.x, P.z); if (x < c.w.xmin || x > c.w.xmax || Math.abs(z) > c.w.iw - .1) continue;
        k = c; lx = x; lz = z; y = ey = 0; ctx.driver = driver; return;
      }
    },
  };
}
