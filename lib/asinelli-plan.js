// Torre degli Asinelli: the plan and the walking model, shared by the mesh (lib/asinelli-model.js) and the walker
// (layers/asinelli.js). Figures from Bologna Welcome's emergency plan for the tower (rev. 01/2022): door under the portico of
// the rocchetta on the Strada Maggiore side, a spiral stair up to the rocchetta terrace at 7.50 m, then 42 wooden flights
// along the inner walls (498 steps in all), floors at 35 (brick), 54.5, 69 and 83 m (wood), the summit terrace at 89.27 m
// with the old bell chamber in the middle, 97.2 m to the tip of the lightning rod. Room sizes are estimates.
//
// Local frame: u along the south face towards the east, v towards the south, y above the ground. Every barrier below is a
// wall or a rail that is really drawn, and every walkable surface is a floor or a stair that is really drawn.
export const CENTRE = [299.6, -44.35], EX = [.9353, .3532], EZ = [-.3532, .9353];
export const ROC = 7.5, TOP = 89.27, TIP = 97.2, RH = 7.62;          // rocchetta terrace, summit, rocchetta half side
export const W = 2.35, S = 1.15, IN = W - S;                         // half side of the shaft, width of the stair
export const R = .2;                                                  // the walker
// The tower leans 2.23 m west and a little south (published figures); straight as far as the rocchetta
export const lean = y => { const k = Math.max(0, y - ROC) / (TIP - ROC), x = -2.23 * k, z = .35 * k; return [x * EX[0] + z * EX[1], x * EZ[0] + z * EZ[1]]; };
export const outer = y => 3.5 * (1 - .16 * Math.max(0, Math.min(y, TOP)) / TIP);      // half side outside, tapering
export function world(u, v, y = 0) { const [a, b] = lean(y), U = u + a, V = v + b; return [CENTRE[0] + U * EX[0] + V * EZ[0], CENTRE[1] + U * EX[1] + V * EZ[1]]; }
export function local(x, z, y = 0) { const dx = x - CENTRE[0], dz = z - CENTRE[1], [a, b] = lean(y); return [dx * EX[0] + dz * EX[1] - a, dx * EZ[0] + dz * EZ[1] - b]; }

// corners SW, SE, NE, NW; side i runs from corner i to corner i+1 (0 south, 1 east, 2 north, 3 west)
export const K = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
export const corner = k => { const [a, b] = K[k & 3]; return [Math.min(a * W, a * IN), Math.max(a * W, a * IN), Math.min(b * W, b * IN), Math.max(b * W, b * IN)]; };
export const strip = i => { i &= 3; return i === 0 ? [-IN, IN, IN, W] : i === 1 ? [IN, W, -IN, IN] : i === 2 ? [-IN, IN, -W, -IN] : [-W, -IN, -IN, IN]; };
const within = (u, v, r) => u >= r[0] && u <= r[1] && v >= r[2] && v <= r[3];

// ---- flights: [floor below, floor above, flights, steps] between the floors the source gives
const SECTIONS = [[ROC, 35, 14, 153], [35, 54.5, 10, 109], [54.5, 69, 7, 81], [69, 83, 7, 78], [83, TOP, 4, 35]];
export const SPIRAL_STEPS = 42, STEPS = 498;
export const flights = [], floors = [];
{ let side = 3, step = SPIRAL_STEPS;
  for (const [a, b, n, steps] of SECTIONS) {
    floors.push({ y: a, next: side, hole: flights.length ? flights.at(-1).side : null });
    for (let i = 0; i < n; i++) { const count = Math.round(steps * (i + 1) / n) - Math.round(steps * i / n);
      flights.push({ side: side & 3, y0: a + (b - a) * i / n, y1: a + (b - a) * (i + 1) / n, steps: count, first: step, from: a }); step += count; side++; }
    side = (side - 1 + 2) & 3;       // on the next floor one walks along one side and takes the stair after it
  }
}
export const lastSide = flights.at(-1).side;                          // the flight that comes out on the terrace
// ---- where the stair comes through a floor: the last flight below and the landing it starts from
export const holeRects = side => [strip(side), corner(side)];

// along a flight: 0 at its foot, 1 at its head
export function along(f, u, v) { const i = f.side; return i === 0 ? (u + IN) / (2 * IN) : i === 1 ? (IN - v) / (2 * IN) : i === 2 ? (IN - u) / (2 * IN) : (v + IN) / (2 * IN); }

// ---- the spiral stair in its brick drum: from the ground room to the rocchetta level
export const DRUM = 1.25, NEWEL = .2, TURN = 945 * Math.PI / 180;       // total angle turned
export const RISE = ROC / TURN;                                         // metres per radian
export const DOOR_A = [-44 * Math.PI / 180, 6 * Math.PI / 180];         // the opening at the foot, facing east
export const HOLE_A = [345 * Math.PI / 180, 585 * Math.PI / 180];       // the floor above is open here (arrival at 225 degrees)
const TAU = Math.PI * 2, norm = a => ((a % TAU) + TAU) % TAU;

// ---- other rooms
export const PORTICO = [-7.2, 7.2, 6.1, 9.4], ARCH = 2.9, ARCHES = [0, 1, 2, 3].map(i => -RH + (2 * RH / 4) * (i + .5));
export const DOOR_U = ARCHES[2], CORR = [1.0, 2.25, W, 6.1], GDOOR = .6;           // the entrance is behind the third arch
export const EAST_DOOR = .55;                                                        // half width of the door to the rocchetta terrace
export const PARA = 7.22, CHAMF = 1.45;                                              // parapet of the rocchetta terrace
export const TPARA = 3.17, TOUT = 3.5;                                               // parapet of the summit (inner face, outer face)
export const CELLA = [-1.2, 1.2, -1.75, .72];

// ---- barriers: [u0, v0, u1, v1, y0, y1]: they stop whoever stands at a height between y0 and y1
export const barriers = [];
const seg = (u0, v0, u1, v1, y0, y1) => barriers.push([u0, v0, u1, v1, y0, y1]);
const box = ([a, b, c, d], y0, y1) => { seg(a, c, b, c, y0, y1); seg(b, c, b, d, y0, y1); seg(b, d, a, d, y0, y1); seg(a, d, a, c, y0, y1); };
export const rails = [];                       // those of the barriers that are drawn as wooden handrails: [u0, v0, u1, v1, y0(height at u0), y1(height at u1)]
export const pillars = [];
{ // portico: its back wall with the door, its ends, the piers of the south front
  const [a, b, c] = PORTICO;
  seg(a, c, DOOR_U - GDOOR, c, -1, 3.5); seg(DOOR_U + GDOOR, c, b, c, -1, 3.5); seg(a, c, a, 7.62, -1, 3.5); seg(b, c, b, 7.62, -1, 3.5);
  for (let i = 0; i <= 4; i++) { const u = -RH + i * (2 * RH / 4), h = (2 * RH / 4 - ARCH) / 2, r = [Math.max(-RH, u - h), Math.min(RH, u + h), 7.12, 7.62]; pillars.push(r); box(r, -1, 3.5); }
  // the passage through the rocchetta and the wall of the tower, the ground room
  seg(DOOR_U - GDOOR, CORR[3], CORR[0], CORR[3], -1, 3.5); seg(CORR[0], W, CORR[0], CORR[3], -1, 3.5); seg(CORR[1], W, CORR[1], CORR[3], -1, 3.5); seg(DOOR_U + GDOOR, CORR[3], CORR[1], CORR[3], -1, 3.5);
  seg(-W, W, CORR[0], W, -1, 6.9); seg(CORR[1], W, W, W, -1, 6.9); seg(-W, -W, W, -W, -1, 6.9); seg(-W, -W, -W, W, -1, 6.9); seg(W, -W, W, W, -1, 6.9);
  // drum, newel, the little wall under the spiral, the rail round the hole above
  const arc = (r, a0, a1, y0, y1) => { const n = Math.ceil((a1 - a0) / .3); for (let i = 0; i < n; i++) { const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n; seg(r * Math.cos(p), r * Math.sin(p), r * Math.cos(q), r * Math.sin(q), y0, y1); } };
  arc(DRUM, DOOR_A[1], DOOR_A[0] + TAU, -1, 6.9); arc(DRUM, DOOR_A[0], DOOR_A[1], 2.0, 6.9);
  seg(NEWEL * Math.cos(DOOR_A[0]), NEWEL * Math.sin(DOOR_A[0]), DRUM * Math.cos(DOOR_A[0]), DRUM * Math.sin(DOOR_A[0]), -1, 1.4);
  arc(NEWEL, 0, TAU, -1, 8.4);
  arc(DRUM, HOLE_A[0], HOLE_A[1], 6.9, 8.6);
  seg(NEWEL * Math.cos(HOLE_A[0]), NEWEL * Math.sin(HOLE_A[0]), DRUM * Math.cos(HOLE_A[0]), DRUM * Math.sin(HOLE_A[0]), 6.9, 8.6);
  // the shaft, with the door to the rocchetta terrace in its east wall
  const H = 88.7;                                    // above this the rails of the stairwell and the parapet take over
  seg(-W, W, W, W, 6.9, H); seg(-W, -W, W, -W, 6.9, H); seg(-W, -W, -W, W, 6.9, H);
  seg(W, -W, W, -EAST_DOOR, 6.9, H); seg(W, EAST_DOOR, W, W, 6.9, H); seg(W, -EAST_DOOR, W, EAST_DOOR, 9.6, H);
  const o = outer(ROC);
  seg(W, -EAST_DOOR, o, -EAST_DOOR, 6.9, 9.6); seg(W, EAST_DOOR, o, EAST_DOOR, 6.9, 9.6);
  seg(-o, -o, o, -o, 6.9, 9.6); seg(-o, o, o, o, 6.9, 9.6); seg(-o, -o, -o, o, 6.9, 9.6); seg(o, -o, o, -EAST_DOOR, 6.9, 9.6); seg(o, EAST_DOOR, o, o, 6.9, 9.6);
  const P = PARA, C = P - CHAMF, oct = [[-C, P], [C, P], [P, C], [P, -C], [C, -P], [-C, -P], [-P, -C], [-P, C]];
  oct.forEach((p, i) => { const q = oct[(i + 1) % 8]; seg(p[0], p[1], q[0], q[1], 6.9, 10); });
}
{ // rails of the flights and of the floors
  const rail = (u0, v0, u1, v1, y0, y1) => { rails.push([u0, v0, u1, v1, y0, y1]); seg(u0, v0, u1, v1, Math.min(y0, y1) - .6, Math.max(y0, y1) + .6); };
  const inner = [[-IN, IN, IN, IN], [IN, IN, IN, -IN], [IN, -IN, -IN, -IN], [-IN, -IN, -IN, IN]];      // inner edge of each side, from foot to head
  for (const f of flights) rail(...inner[f.side], f.y0, f.y1);
  for (const F of floors) {
    rail(...inner[F.next], F.y, F.y);                  // nobody walks under the flight that starts here
    const n = F.next, j = (n + 1) & 3, [a, b] = K[j];    // its far end: close the gap to the next corner (the underside of the stair)
    if (j === 0 || j === 2) rail(a * IN, b * IN, a * IN, b * W, F.y, F.y); else rail(a * IN, b * IN, a * W, b * IN, F.y, F.y);
    if (F.hole === null) continue;
    rail(...inner[F.hole], F.y, F.y);
    // the landing below the hole: its edge towards the floor
    const k = F.hole, [c, d] = K[k]; if (k === 0 || k === 2) rail(c * IN, d * IN, c * W, d * IN, F.y, F.y); else rail(c * IN, d * IN, c * IN, d * W, F.y, F.y);
  }
  // summit: rails round the stairwell, open where one steps out; parapet and bell chamber
  const s = lastSide, [a, b] = K[s];                   // s is the south flight: its hole is the south strip and the SW landing
  if (s !== 0) throw new Error('asinelli: the last flight should come out along the south side');
  rail(-W, IN, IN, IN, TOP, TOP); rail(-W, W, IN, W, TOP, TOP); rail(-W, IN, -W, W, TOP, TOP);
  box([-TPARA, TPARA, -TPARA, TPARA], 88.6, 93); box(CELLA, 88.6, 93);
}

// ---- the height of the floor at a point, the one nearest to where the walker stands (null: nothing to stand on)
export function floorAt(u, v, y) {
  let best = null, d = .55;
  const take = h => { const e = Math.abs(h - y); if (e < d) { d = e; best = h; } };
  const au = Math.abs(u), av = Math.abs(v), shaft = au <= W && av <= W;
  if (y < 6.9) {
    const r = Math.hypot(u, v);
    if (r < DRUM) { const a = norm(Math.atan2(v, u)); if (a >= norm(DOOR_A[0])) take(0); for (let t = a; t <= TURN + .02; t += TAU) take(Math.min(ROC, t * RISE)); }
    else if (shaft || within(u, v, CORR) || within(u, v, PORTICO) || (Math.abs(u - DOOR_U) < GDOOR && v > 5.9 && v < 6.2)) take(0);
    return best;
  }
  // rocchetta terrace and the door through the tower wall
  if (y < 10) {
    const o = outer(ROC);
    if ((au > o || av > o) && au <= PARA && av <= PARA) take(ROC);
    if (u >= W && u <= o + .05 && av <= EAST_DOOR) take(ROC);
    const r = Math.hypot(u, v);
    if (r < DRUM) { const a = norm(Math.atan2(v, u)); for (let t = a; t <= TURN + .02; t += TAU) take(Math.min(ROC, t * RISE));
      if (a > norm(HOLE_A[1]) && a < norm(HOLE_A[0])) take(ROC); }
  }
  if (!shaft && y < TOP - 1) return best;
  if (shaft) {
    for (const f of flights) {
      if (f.y0 > y + 1 || f.y1 < y - 1) continue;
      if (within(u, v, strip(f.side))) take(f.y0 + (f.y1 - f.y0) * along(f, u, v));
      if (within(u, v, corner(f.side))) take(f.y0);
      if (within(u, v, corner(f.side + 1))) take(f.y1);
    }
    for (const F of floors) {
      if (Math.abs(F.y - y) > .6) continue;
      if (F.hole === null) { if (Math.hypot(u, v) >= DRUM && !within(u, v, strip(F.next))) take(F.y); }
      else if (!holeRects(F.hole).some(r => within(u, v, r)) && !within(u, v, strip(F.next))) take(F.y);
    }
  }
  if (y > TOP - 1 && au <= TPARA && av <= TPARA && !within(u, v, CELLA) && !(u < IN && u >= -W && v > IN && v <= W)) take(TOP);
  return best;
}
export function blocked(u, v, y) {
  for (let i = 0; i < barriers.length; i++) {
    const b = barriers[i]; if (y < b[4] || y > b[5]) continue;
    const dx = b[2] - b[0], dz = b[3] - b[1], L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, ((u - b[0]) * dx + (v - b[1]) * dz) / L)) : 0, ex = u - b[0] - dx * t, ez = v - b[1] - dz * t;
    if (ex * ex + ez * ez < R * R) return true;
  }
  return false;
}
// one small step: the new height, or null if it cannot be taken
export function step(u, v, y) { const h = floorAt(u, v, y); return h === null || blocked(u, v, h) ? null : h; }

// the underside of whatever is above a head (floors and stairs): how high a jump may lift the walker
export function headroom(u, v, y) {
  let c = Infinity;
  const over = h => { if (h > y + 1.2 && h < c) c = h; };
  if (y < ROC - .5) { if (Math.abs(u) <= W && Math.abs(v) <= W) over(ROC - .12); if (Math.hypot(u, v) < DRUM) { const a = norm(Math.atan2(v, u)); for (let t = a; t <= TURN; t += TAU) over(t * RISE - .1); } else if (y < 3) over(3.3); }
  else if (Math.abs(u) <= W && Math.abs(v) <= W) {
    for (const f of flights) { if (f.y1 < y + 1 || f.y0 > y + 5) continue; if (within(u, v, strip(f.side))) over(f.y0 + (f.y1 - f.y0) * along(f, u, v) - .25); if (within(u, v, corner(f.side))) over(f.y0 - .2); }
    for (const F of floors) if (F.hole !== null && !holeRects(F.hole).some(r => within(u, v, r))) over(F.y - .12);
    if (!(u < IN && v > IN)) over(TOP - .12);
    if (Math.abs(u) > IN - .01 && y < 10 && Math.abs(v) < EAST_DOOR) over(9.7);
  }
  return c === Infinity ? 9 : Math.max(0, c - y - 1.8);
}
// steps climbed at a height (the count shown while one is on the stairs)
export function stepAt(y) {
  if (y <= ROC) return Math.round(SPIRAL_STEPS * y / ROC);
  for (const f of flights) if (y <= f.y1 + 1e-6) return f.first + Math.round(f.steps * Math.max(0, y - f.y0) / (f.y1 - f.y0));
  return STEPS;
}
