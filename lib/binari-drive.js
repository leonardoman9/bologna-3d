// Vehicles below the street: the one-way lane of the Kiss&Ride with its ramps from and to via de' Carracci, its walls,
// the floor vehicles stand on down there, and the taxis and cars waiting in it.
//
// The collision grids of the city are flat, so what is underground has grids of its own. A vehicle carries `deep`: it
// goes under by driving down a ramp from its mouth and comes back the same way. geo.under(v) gives the grids to use (or
// nothing), geo.vfloor(v, x, z) the height it stands at, relative to the ground above.
import { Geo } from './geo.js';
import { T, TAXI_WHITE, paintFor } from './vehicles.js';
import * as P from './binari-plan.js';
const { at, local, KISS, DRIVE, GROUND, LEVEL, footprint } = P;
const K = LEVEL.kiss;

// the two ramps with their covered ends, each a line of [u, d], and which stretches are open to the sky
const LINES = [P.WEST_IN, DRIVE.slice(P.WEST_IN.length)];
// points `w` metres to each side of a line, mitred at the bends
function sides(line, w) {
  const pts = [line[0][0], ...line.map(s => s[1])], L = [], R = [];
  pts.forEach((p, i) => {
    const n = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [-y / l, x / l]; };
    const a = i ? n(pts[i - 1], p) : n(p, pts[1]), b = i < pts.length - 1 ? n(p, pts[i + 1]) : a;
    let x = a[0] + b[0], y = a[1] + b[1]; const l = Math.hypot(x, y); x /= l; y /= l; const k = w / (x * a[0] + y * a[1]);
    L.push([p[0] + x * k, p[1] + y * k]); R.push([p[0] - x * k, p[1] - y * k]);
  });
  return [L, R, pts];
}

export function drive(ctx, base, mouths = []) {
  const { geo } = ctx, H = geo.height ? (x, z) => geo.height(x, z) : () => 0, ground = (u, d) => H(...at(u, d)) - base;
  GROUND.set('west', ground(...P.WEST_IN[0][0])); GROUND.set('east', ground(137, 153.5));

  // ---- collision below
  const below = new Geo(); const wall = (a, b, g = below) => g.addWall(at(...a), at(...b), 0, { h: 99 });
  for (const line of LINES) { const [L, R] = sides(line, line[0][4]); for (const S of [L, R]) for (let i = 1; i < S.length; i++) wall(S[i - 1], S[i]); }
  wall([KISS.u0, KISS.d0], [KISS.u1, KISS.d0]); wall([KISS.u0, KISS.d1], [KISS.u1, KISS.d1]);
  for (const [u, w] of [[KISS.u0, 3.8], [KISS.u1, 3.6]]) { wall([u, KISS.d0], [u, 132 - w]); wall([u, 132 + w], [u, KISS.d1]); }
  const holes = [...P.TO_HALL.map(footprint), footprint(P.CARRACCI)];
  for (const [u0, u1, d0, d1] of holes) { wall([u0, d0], [u1, d0]); wall([u0, d1], [u1, d1]); wall([u0, d0], [u0, d1]); wall([u1, d0], [u1, d1]); }
  const columns = [];
  for (let x = KISS.u0 + 6; x < KISS.u1 - 2; x += 12) for (const d of [KISS.road[0] - 1.1, KISS.road[1] + 1.1]) if (!holes.some(f => x > f[0] - 1 && x < f[1] + 1 && d > f[2] - 1 && d < f[3] + 1)) { columns.push([x, d]); below.addPost(...at(x, d), .4); }

  // ---- the trenches as the street sees them: a parapet along both sides and over the low end
  const open = [P.WEST_IN.slice(0, P.WEST_OPEN), LINES[1].slice(1)];
  const parapets = [];
  for (const [i, line] of open.entries()) {
    const [L, R] = sides(line, line[0][4]);
    for (const S of [L, R]) for (let j = 1; j < S.length; j++) parapets.push([S[j - 1], S[j]]);
    parapets.push(i ? [L[0], R[0]] : [L[L.length - 1], R[R.length - 1]]);
  }
  for (const [a, b] of parapets) wall(a, b, geo);

  // ---- the stairs: whatever the player drives goes down (and up) any flight wide enough for it. On the flight and below,
  // it stays where a person could stand
  const flights = new Geo(); flights.inBuilding = (x, z) => { const v = ctx.traffic?.driving.v; if (!v?.stair) return false; const [u, d] = local(x, z); return !P.canStand(u, d, v.uy, Math.min(.4, v.hw * .6)); };
  const mouthOf = (v, u, d) => {
    for (const S of mouths) { const along = S.axis === 'u' ? u : d, across = S.axis === 'u' ? d : u, up = Math.sign(S.a1 - S.a0), depth = (S.a1 - along) * up;
      if (depth < -.2 || depth > 1.8 || v.hw > (S.b1 - S.b0) / 2 - .1 || across < S.b0 + .2 || across > S.b1 - .2) continue;
      // heading down it
      const [x0, z0] = S.axis === 'u' ? at(S.a1, 0) : at(0, S.a1), [x1, z1] = S.axis === 'u' ? at(S.a1 - up, 0) : at(0, S.a1 - up); if ((v.vx || 0) * (x1 - x0) + (v.vz || 0) * (z1 - z0) > .3) return S; }
    return null;
  };

  // ---- which level a vehicle is on
  const under = v => {
    if (!v || v.x === undefined) return null;
    const [u, d] = local(v.x, v.z), q = P.driveAt(u, d, .3);
    if (!v.deep && v === ctx.traffic?.driving.v) { const S = mouthOf(v, u, d); if (S) { v.stair = S; v.deep = true; v.uy = P.stairY(S, S.axis === 'u' ? u : d); } }
    if (v.stair) {
      const S = v.stair, along = S.axis === 'u' ? u : d, out = (along - S.a1) * Math.sign(S.a1 - S.a0), y = P.floorAt(u, d, v.uy); if (y !== null) v.uy = y;
      if (Math.abs(v.uy - S.y1) < .25 && out > .5 || q && q.s[5] && q.t < .02) { v.stair = null; v.deep = false; return null; }
      return flights;
    }
    if (!v.deep) { if (q && q.s[5] && q.t < .3) v.deep = true; }
    else if (q && q.s[5] && q.t < .02 || !q && !P.inKiss(u, d)) v.deep = false;
    return v.deep ? below : null;
  };
  const depth = (x, z, v) => { if (v?.stair) { const [u, d] = local(x, z); return (P.floorAt(u, d, v.uy) ?? v.uy) + base - H(x, z); } const [u, d] = local(x, z), q = P.inKiss(u, d) ? null : P.driveAt(u, d, 2); return (q ? P.rampY(q) : K) + base - H(x, z); };
  geo.under = under;
  geo.vfloor = (v, x, z) => v?.deep ? depth(x, z, v) : geo.roadFloor?.(x, z) || 0;
  const deepOf = m => !!(m.ref === 'player' ? ctx.traffic?.driving.v?.deep : m.ref?.deep);
  geo.apart = (v, m) => !!v?.deep !== deepOf(m);                 // one above, one below: they never touch

  // ---- what one sees of it: drawn with the Kiss&Ride (heights from its floor level) and, above, with the platforms
  function meshes(B) {
    for (const [i, line] of LINES.entries()) {
      const [L, R] = sides(line, line[0][4]), y = (s, t) => P.rampY({ s, t });
      line.forEach((s, j) => {
        const y0 = y(s, s[2]), y1 = y(s, s[3]), a = L[j], b = L[j + 1], c = R[j + 1], e = R[j];
        B.quad('road', [a[0], y0 + .02, a[1]], [b[0], y1 + .02, b[1]], [c[0], y1 + .02, c[1]], [e[0], y0 + .02, e[1]], '#ffffff');
        for (const [p, q] of [[a, b], [e, c]]) {
          const t0 = s[5] ? ground(...p) : y0 + 3.6, t1 = s[5] ? ground(...q) : y1 + 3.6;
          B.quad('wall', [p[0], y0, p[1]], [q[0], y1, q[1]], [q[0], t1, q[1]], [p[0], t0, p[1]], '#c4c6c2');
        }
        if (!s[5]) B.quad('ceil', [a[0], y0 + 3.6, a[1]], [b[0], y1 + 3.6, b[1]], [c[0], y1 + 3.6, c[1]], [e[0], y0 + 3.6, e[1]], '#aeb0ad');
        // lane markings
        const mx = (u, v2) => [(u[0] + v2[0]) / 2, (u[1] + v2[1]) / 2], m0 = mx(a, e), m1 = mx(b, c), n = Math.ceil(Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) / 6);
        for (let k = 0; k < n; k++) { const f = (g) => [m0[0] + (m1[0] - m0[0]) * g, y0 + (y1 - y0) * g + .035, m0[1] + (m1[1] - m0[1]) * g]; const p = f((k + .2) / n), q = f((k + .6) / n); B.quad('plain', [p[0], p[1], p[2] - .08], [q[0], q[1], q[2] - .08], [q[0], q[1], q[2] + .08], [p[0], p[1], p[2] + .08], '#e8e8e4'); }
      });
      // where the trench ends and the tunnel begins: the face above the opening
      const n = i ? 1 : P.WEST_OPEN, p = L[n], q = R[n], s = line[n], yo = P.rampY({ s, t: 1 });
      B.quad('wall', [p[0], yo + 3.6, p[1]], [q[0], yo + 3.6, q[1]], [q[0], ground(...q), q[1]], [p[0], ground(...p), p[1]], '#b9bbb6');
    }
    // the far ends of the Kiss&Ride: wall beside and above the lane
    for (const [u, w] of [[KISS.u0, 3.8], [KISS.u1, 3.6]]) { B.wallD('wall', u, KISS.d0, 132 - w, K, K + KISS.h, '#c8cac6'); B.wallD('wall', u, 132 + w, KISS.d1, K, K + KISS.h, '#c8cac6'); }
  }
  // the hole in the paving over the open ramps (stencil) and the parapet around it; y is over the ground
  function mask(M) { for (const line of open) { const [L, R] = sides(line, line[0][4]); for (let j = 1; j < L.length; j++) M.quad('m', [L[j - 1][0], .06, L[j - 1][1]], [L[j][0], .06, L[j][1]], [R[j][0], .06, R[j][1]], [R[j - 1][0], .06, R[j - 1][1]], '#000'); } }
  function surface(B) {
    for (const [a, b] of parapets) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
      for (let k = 0; k < n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], q = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n];
        B.quad('speck', [p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], .8, q[1]], [p[0], .8, p[1]], '#b7b4ab'); B.rod('plain', [p[0], 1.02, p[1]], [q[0], 1.02, q[1]], .08, '#55595e'); B.rod('plain', [p[0], .8, p[1]], [p[0], 1.02, p[1]], .05, '#55595e'); } }
  }

  // ---- the taxis and cars waiting there: the game's own vehicles. The traffic layer loads after this one
  let spawned = false;
  function update() {
    const tr = ctx.traffic; if (spawned || !tr) return; spawned = true;
    const yaw = (() => { const a = at(0, 0), b = at(1, 0); return Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); })();
    const put = (u, d, type, taxi, i) => { const [x, z] = at(u, d), v = tr.make(type, x, z, yaw, (i * .137) % 1); v.deep = true; v.mode = 3; v.driver = false; v.flags = 0; v.keepParkedBike = true; if (taxi) { v.taxi = true; v.col = TAXI_WHITE; v.flags = 32; } else v.col = paintFor(type, (i * .31) % 1); tr.reg(v, true); tr.drop(v, true); };
    P.TAXIS.forEach(([u, d], i) => put(u, d, i % 3 ? T.saloon : T.estate, true, i));
    P.PARKED.forEach(([u, d], i) => put(u, d, [T.hatch, T.saloon, T.suv, T.estate][i % 4] ?? T.saloon, false, i + 3));
  }
  return { meshes, mask, surface, update, columns, open };
}
