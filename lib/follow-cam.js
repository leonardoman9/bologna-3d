// The camera behind a long vehicle that runs where it likes not: trams, buses, trains. One rule for all of them: it is
// centred on the wagon one sits in, one wagon away, and never inside anything. A ray goes from the wagon to where the
// camera would like to be; where something is in the way the camera comes closer (gently, warned by two rays beside it)
// and climbs to see over its own roof. Coordinates as the camera has them: x, z, and y above the ground under it.
const STEP = .35, SIDE = .14, MARGIN = .4, MIN = .6;

// how far one may go from (x, z) along (dx, dz) before something is in the way, looking from height y0 up to y1 at `want`
function reach(geo, o, dx, dz, want) {
  const { x, z, y0, y1 } = o; let free = want;
  if (!o.deep && geo.walls?.near) for (const w of geo.walls.near(x + dx * want / 2, z + dz * want / 2, want / 2 + 1)) {
    if (w.off) continue;
    const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
    const t = ((w.a[0] - x) * ez - (w.a[1] - z) * ex) / den, u = ((w.a[0] - x) * dz - (w.a[1] - z) * dx) / den;
    if (t <= 0 || t >= free + MARGIN || u < 0 || u > 1) continue;
    const y = y0 + (y1 - y0) * t / want;
    if (y > (w.y0 ?? -1.5) - .2 && y < (w.y1 ?? (w.building ? w.building.h ?? 8 : 3)) + .2) free = Math.max(0, t - MARGIN);
  }
  for (let t = STEP; t < free + MARGIN; t += STEP) {
    const X = x + dx * t, Z = z + dz * t, y = y0 + (y1 - y0) * Math.min(1, t / want);
    const b = !o.deep && geo.inBuilding?.(X, Z);
    if (b && y < (b.h ?? 8) + .3 || o.blocked?.(X, y, Z)) return Math.max(0, Math.min(free, t - MARGIN));
  }
  return free;
}

// S: kept between frames ({}); o: { x, z: the wagon, y0: a height inside it, y1: the wanted height of the camera,
// yaw: the way the camera looks (it stands at x + sin yaw, z + cos yaw), dist, dt, deep: below the street (only
// `blocked` and `ceil` count), blocked(x, y, z), ceil(x, z) }. Sets S.x, S.y, S.z, S.d and S.lift.
export function followCam(geo, S, o) {
  const want = o.dist, s = Math.sin(o.yaw), c = Math.cos(o.yaw);
  const mid = reach(geo, o, s, c, want);
  const left = reach(geo, o, Math.sin(o.yaw + SIDE), Math.cos(o.yaw + SIDE), want), right = reach(geo, o, Math.sin(o.yaw - SIDE), Math.cos(o.yaw - SIDE), want);
  const to = Math.max(MIN, Math.min(mid, left, right));
  if (S.d === undefined) S.d = to; else S.d += (to - S.d) * (1 - Math.exp(-o.dt * (to < S.d ? 10 : 2.5)));
  S.d = Math.min(S.d, Math.max(MIN, mid));
  const up = Math.min(3.5, Math.max(0, want - S.d) * .5);
  S.lift = S.lift === undefined ? up : S.lift + (up - S.lift) * (1 - Math.exp(-o.dt * 3));
  S.x = o.x + s * S.d; S.z = o.z + c * S.d; S.y = o.y1 + S.lift;
  // under a portico, a bridge or a vault: below it
  const roof = o.deep ? o.ceil?.(S.x, S.z) : geo.ceiling?.(S.x, S.z);
  if (Number.isFinite(roof)) S.y = Math.min(S.y, roof - .35);
  return S;
}
