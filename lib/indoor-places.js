// What can be knocked about in each room built as one merged mesh: where each piece stands, in the room's own coordinates.
// lib/indoor.js cuts those triangles free. The layers only make one call, so the furniture and this list stay easy to match.
import { carveProps } from './indoor.js';
import { WIDTH as W, ROOM, ROOMS, at, ROT } from './station-plan.js';

// ---- Salaborsa: lib/salaborsa-model.js lists its own loose furniture; rooms: the hall group, floorY: its level
export function salaborsaProps(ctx, hall, model, floorY, room) {
  carveProps(ctx, hall, model.loose.map(l => {
    const seat = l.seat && model.seats.find(s => Math.abs(s.x - l.x) < .01 && Math.abs(s.z - l.z) < .01 && Math.abs(s.y - l.y) < .01);
    return { at: [l.x, l.z], y: [l.y - .03, l.y + l.h], half: [l.hx, l.hz], yaw: l.yaw || 0, mass: l.mass, mat: /armchair|sofa/.test(l.kind || '') ? 'cloth' : /stanchion|trolley/.test(l.kind || '') ? 'metal' : 'wood', walls: false, room,
      ...(seat ? { onMove: () => seat.gone = true, onReset: () => seat.gone = false } : {}) };
  }));
}

// ---- Cinema Modernissimo: the bar (tables, chairs, stools) and the chairs of the foyer (level: the height of both floors)
export const CINEMA_TABLES = [[18, -4.7], [21.5, -4.7], [25, -4.7]];
export function cinemaProps(ctx, bar, foyer, level, room) {
  const spec = (u, w, hx, hz, h, mass) => ({ at: [u, w], y: [level - .02, level + h], half: [hx, hz], mass, walls: false, room });
  const stools = []; for (let u = 15.8; u < 24.6; u += 1.25) stools.push(spec(u, -6.85, .2, .2, .85, 6));
  carveProps(ctx, bar, [...CINEMA_TABLES.map(([u, w]) => spec(u, w, .37, .37, .8, 12)), ...CINEMA_TABLES.flatMap(([u, w]) => [-1, 1].map(s => spec(u + s*.66, w, .27, .28, 1.02, 5))), ...stools]);
  carveProps(ctx, foyer, [[31.2, -4.5], [31.2, -2.5], [32.9, -4.4], [32.9, -3.3], [32.9, -2.2]].map(([u, w]) => spec(u, w, .3, .3, 1.02, 5)));
}

// ---- the station's underground: the long benches of the underpass hall and of the high speed platforms, and those upstairs
export function binariProps(ctx, zones, up, P, benches, room) {
  const spec = (u, d, y, face, both, o) => ({ at: [u, -(both ? d - .3 : d)], y: [y - .02, y + .98], half: [1.23, both ? .58 : .37], mass: 60, ...o });
  carveProps(ctx, zones.hall, P.HALL_BENCHES.map(([u, d]) => spec(u, d, P.LEVEL.hall, 1, true, { walls: false, room })));
  carveProps(ctx, zones.av, P.AV_BENCHES.map(([u, d, f]) => spec(u, d, P.LEVEL.av, f, false, { walls: false, room })));
  carveProps(ctx, up, benches.map(b => spec(b.u, b.d, b.y, 1, true, {})));
}

// ---- Bologna Centrale, ground floor: benches, the red seats of the waiting room, café tables and chairs, book tables
export function stationProps(ctx, rooms) {
  const specs = [], add = (u, d, hx, hz, h, mass) => specs.push({ at: at(u, d), yaw: ROT, y: [-.01, h], half: [hx, hz], mass });
  for (const u of [W/2 - 7.9, W/2 + 7.9]) for (const d of [10.725, 8.275]) add(u, d, 1.22, .29, .52, 45);
  const R = ROOM, a = R.u0 + .12, b = R.u1 - .12, d0 = R.d0 + .42, d1 = R.d1 - .42;
  for (const [u, s] of [[a + .55, 1], [b - .55, -1]]) { const seats = []; for (let d = d0 + 2; d < d1 - 3.6; d += .68) seats.push(d);
    for (let i = 0; i < seats.length; i += 3) { const g = seats.slice(i, i + 3), lo = g[0], hi = g[g.length - 1] + .6; add(u - s*.02, (lo + hi)/2, .36, (hi - lo)/2 + .03, 1, 14*g.length); } }
  for (const Q of ROOMS) { const T = .5, qa = Q.u0 + T, qb = Q.u1 - T, c = Q.d0 + T, e = Q.d1 - T;
    if (Q.id === 'edicola') { for (let u = qa + 3; u < qb - 4; u += 3.6) add(u, (c + e)/2, .92, .46, 1.12, 55); }
    else for (const [u, d] of [[qa + 2.4, c + 2.6], [qa + 2.4, c + 6.2], [qb - 2.4, c + 2.6], [qb - 2.4, c + 6.2]]) { add(u, d, .46, .46, .8, 14); for (const s of [-1, 1]) add(u + s*.83, d, .22, .23, .97, 5); } }
  carveProps(ctx, rooms, specs);
}
