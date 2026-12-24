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
// The walls are rubble-filled masonry ("a sacco"): published about 3 m thick at the foundations, 2.45 m at 9 m and 1 m at
// the top. The outside keeps its profile, so the shaft is what is left inside: narrowest at the foot, wider at each floor,
// where the thinner wall above leaves the ledge the floor sits on. WS: half side of the shaft in each section.
export const WS = [1.8, 1.85, 1.9, 1.95, 2.0];
export const S = .78;                                                 // width of the stair
export const R = .18;                                                 // the walker
// The tower leans 2.23 m west and a little south (published figures); straight as far as the rocchetta
export const lean = y => { const k = Math.max(0, y - ROC) / (TIP - ROC), x = -2.23 * k, z = .35 * k; return [x * EX[0] + z * EX[1], x * EZ[0] + z * EZ[1]]; };
export const outer = y => 3.5 * (1 - .16 * Math.max(0, Math.min(y, TOP)) / TIP);      // half side outside, tapering
export function world(u, v, y = 0) { const [a, b] = lean(y), U = u + a, V = v + b; return [CENTRE[0] + U * EX[0] + V * EZ[0], CENTRE[1] + U * EX[1] + V * EZ[1]]; }
export function local(x, z, y = 0) { const dx = x - CENTRE[0], dz = z - CENTRE[1], [a, b] = lean(y); return [dx * EX[0] + dz * EX[1] - a, dx * EZ[0] + dz * EZ[1] - b]; }

// corners SW, SE, NE, NW; side i runs from corner i to corner i+1 (0 south, 1 east, 2 north, 3 west)
export const K = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
export const corner = (k, W) => { const [a, b] = K[k & 3], IN = W - S; return [Math.min(a * W, a * IN), Math.max(a * W, a * IN), Math.min(b * W, b * IN), Math.max(b * W, b * IN)]; };
export const strip = (i, W) => { i &= 3; const IN = W - S; return i === 0 ? [-IN, IN, IN, W] : i === 1 ? [IN, W, -IN, IN] : i === 2 ? [-IN, IN, -W, -IN] : [-W, -IN, -IN, IN]; };
export const square = h => [-h, h, -h, h];
const within = (u, v, r) => u >= r[0] && u <= r[1] && v >= r[2] && v <= r[3];

// ---- flights: [floor below, floor above, flights, steps] between the floors the source gives
const SECTIONS = [[ROC, 35, 14, 153], [35, 54.5, 10, 109], [54.5, 69, 7, 81], [69, 83, 7, 78], [83, TOP, 4, 35]];
export const SPIRAL_STEPS = 42, STEPS = 498, LAST = 2.25;
export const flights = [], floors = [];
{ let side = 3, step = SPIRAL_STEPS;
  for (let k = 0; k < SECTIONS.length; k++) { const [a, b, n, steps] = SECTIONS[k], w = WS[k];
    floors.push({ y: a, next: side, w, hole: flights.length ? flights.at(-1).side : null, holeW: flights.length ? WS[k - 1] : null });
    // the last flight of a section is the tallest, so that the head stays clear of the floor or terrace it goes up through
    const low = (b - a - LAST) / (n - 1), at = i => i < n ? a + low * i : b, done = i => Math.round(steps * (at(i) - a) / (b - a));
    for (let i = 0; i < n; i++) { const count = done(i + 1) - done(i);
      flights.push({ side: side & 3, y0: at(i), y1: at(i + 1), steps: count, first: step, from: a, w, in: w - S }); step += count; side++; }
    side = (side - 1 + 2) & 3;       // on the next floor one walks along one side and takes the stair after it
  }
}
export const lastSide = flights.at(-1).side;                          // the flight that comes out on the terrace
// ---- where the stair comes through a floor: the last flight below and the landing it starts from
export const holeRects = F => [strip(F.hole, F.holeW), corner(F.hole, F.holeW)];
// on a floor, the corner under the landing of the second flight is too low to stand in
export const lowCorner = F => corner(F.next + 1, F.w);
// and the side under that flight: it leads nowhere else
export const lowSide = F => strip(F.next + 1, F.w);
// half side of the shaft at a height
export const wAt = y => WS[y < 35 ? 0 : y < 54.5 ? 1 : y < 69 ? 2 : y < 83 ? 3 : 4];

// along a flight: 0 at its foot, 1 at its head
export function along(f, u, v) { const i = f.side, IN = f.in; return i === 0 ? (u + IN) / (2 * IN) : i === 1 ? (IN - v) / (2 * IN) : i === 2 ? (IN - u) / (2 * IN) : (v + IN) / (2 * IN); }

// ---- the spiral stair in its brick drum: from the ground room to the rocchetta level
export const DRUM = 1.1, DRUM_OUT = 1.32, NEWEL = .18, TURN = 945 * Math.PI / 180;       // total angle turned
export const RISE = ROC / TURN;                                         // metres per radian
export const DOOR_A = [-44 * Math.PI / 180, 6 * Math.PI / 180];         // the opening at the foot, facing east
export const HOLE_A = [315 * Math.PI / 180, 585 * Math.PI / 180];       // the floor above is open here (arrival at 225 degrees)
const TAU = Math.PI * 2, norm = a => ((a % TAU) + TAU) % TAU;

// ---- other rooms
export const PORTICO = [-7.2, 7.2, 6.1, 9.4], ARCH = 2.9, ARCHES = [0, 1, 2, 3].map(i => -RH + (2 * RH / 4) * (i + .5));
// the entrance is behind the third arch: a door through a wall, then the passage cut in the masonry at the foot of the
// tower (CORR), which widens a little in front of the door of the spiral stair (VEST: its north end)
export const DOOR_U = ARCHES[2], CORR = [1.25, 2.45, 6.1], GDOOR = .53, DOORWALL = 5.65, VEST = -.95;
export const EAST_DOOR = .55, EAST_IN = .75;                                         // the door to the rocchetta terrace, splayed: half widths outside and inside
export const FRONT = .75;                                                            // thickness of the south front of the portico
export const PARA = 7.07, CHAMF = 1.45;                                              // parapet of the rocchetta terrace
export const TPARA = 3.0, TOUT = 3.5;                                               // parapet of the summit (inner face, outer face)
export const CELLA = [-1.2, 1.2, -1.75, .72];
// the wooden take-off on the summit: it rises along the west walk, clears the north parapet and sticks out over the street.
// u0..u1 its width; from v0 (on the terrace) to v1 (above the parapet) to v2 (the tip), h1 and h2 above the terrace there
export const RAMP = { u0: -2.75, u1: -1.45, v0: .9, v1: -3.0, v2: -4.6, h1: 2.35, h2: 2.75 };
export const rampY = v => { const r = RAMP; return v >= r.v1 ? r.h1 * (r.v0 - v) / (r.v0 - r.v1) : r.h1 + (r.h2 - r.h1) * (r.v1 - v) / (r.v1 - r.v2); };
export const onRamp = (u, v) => u >= RAMP.u0 && u <= RAMP.u1 && v <= RAMP.v0 && v >= RAMP.v2;

// ---- barriers: [u0, v0, u1, v1, y0, y1]: they stop whoever stands at a height between y0 and y1
export const barriers = [];
const seg = (u0, v0, u1, v1, y0, y1) => barriers.push([u0, v0, u1, v1, y0, y1]);
const box = ([a, b, c, d], y0, y1) => { seg(a, c, b, c, y0, y1); seg(b, c, b, d, y0, y1); seg(b, d, a, d, y0, y1); seg(a, d, a, c, y0, y1); };
export const rails = [];                       // those of the barriers that are drawn as wooden handrails: [u0, v0, u1, v1, y0(height at u0), y1(height at u1)]
export const pillars = [];
{ // portico: its back wall with the door, its ends, the piers of the south front
  const [a, b, c] = PORTICO, [cw, ce, cz] = CORR, d0 = DOOR_U - GDOOR, d1 = DOOR_U + GDOOR, back = 7.62 - FRONT;
  seg(a, c, d0, c, -1, 3.5); seg(d1, c, b, c, -1, 3.5); seg(a, c, a, 7.62, -1, 3.5); seg(b, c, b, 7.62, -1, 3.5);
  for (let i = 0; i <= 4; i++) { const u = -RH + i * (2 * RH / 4), h = (2 * RH / 4 - ARCH) / 2, r = [Math.max(-RH, u - h), Math.min(RH, u + h), back, 7.62]; pillars.push(r); box(r, -1, 3.5); }
  // the door through its wall, the passage, the little room before the spiral
  seg(d0, c, d0, DOORWALL, -1, 3.5); seg(d1, c, d1, DOORWALL, -1, 3.5); seg(cw, DOORWALL, d0, DOORWALL, -1, 3.5); seg(d1, DOORWALL, ce, DOORWALL, -1, 3.5);
  const meet = Math.sqrt(DRUM_OUT * DRUM_OUT - cw * cw), north = Math.sqrt(DRUM_OUT * DRUM_OUT - VEST * VEST);
  seg(d1 - .07, DOORWALL, d1 - .07, DOORWALL - 1.0, -1, 3.5);          // and of the entrance door
  seg(cw, meet, cw, DOORWALL, -1, 6.9); seg(ce, VEST, ce, DOORWALL, -1, 6.9); seg(north, VEST, ce, VEST, -1, 6.9);
  // drum (a thick wall with a door), newel, the little wall under the spiral, the rail round the hole above
  const arc = (r, a0, a1, y0, y1) => { const n = Math.ceil((a1 - a0) / .3); for (let i = 0; i < n; i++) { const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n; seg(r * Math.cos(p), r * Math.sin(p), r * Math.cos(q), r * Math.sin(q), y0, y1); } };
  const radial = (r0, r1, t, y0, y1) => seg(r0 * Math.cos(t), r0 * Math.sin(t), r1 * Math.cos(t), r1 * Math.sin(t), y0, y1);
  for (const r of [DRUM, DRUM_OUT]) { arc(r, DOOR_A[1], DOOR_A[0] + TAU, -1, r === DRUM ? 6.9 : 3.5); arc(r, DOOR_A[0], DOOR_A[1], 2.0, 6.9); }
  for (const t of DOOR_A) radial(DRUM, DRUM_OUT, t, -1, 2.0);
  radial(NEWEL, DRUM, DOOR_A[0], -1, 1.4);
  arc(NEWEL, 0, TAU, -1, 8.4);
  arc(DRUM, HOLE_A[0], HOLE_A[1], 6.9, 8.6);
  radial(NEWEL, DRUM, HOLE_A[0], 6.9, 8.6);
  // the shaft, section by section, with the door to the rocchetta terrace splayed through its east wall
  const H = 88.7;                                    // above this the rails of the stairwell and the parapet take over
  SECTIONS.forEach(([y0, y1], k) => { const w = WS[k], lo = k ? y0 - .3 : 6.9, hi = k < 4 ? y1 - .3 : H;
    seg(-w, w, w, w, lo, hi); seg(-w, -w, w, -w, lo, hi); seg(-w, -w, -w, w, lo, hi);
    if (k) seg(w, -w, w, w, lo, hi); else { seg(w, -w, w, -EAST_IN, lo, hi); seg(w, EAST_IN, w, w, lo, hi); seg(w, -EAST_IN, w, EAST_IN, 9.6, hi); } });
  const w = WS[0], o = outer(ROC);
  seg(w, -EAST_IN, o, -EAST_DOOR, 6.9, 9.6); seg(w, EAST_IN, o, EAST_DOOR, 6.9, 9.6);
  seg(o, -EAST_DOOR - .07, o + 1.0, -EAST_DOOR - .07, 6.9, 9.6);      // the leaf of that door, standing open
  seg(-o, -o, o, -o, 6.9, 9.6); seg(-o, o, o, o, 6.9, 9.6); seg(-o, -o, -o, o, 6.9, 9.6); seg(o, -o, o, -EAST_DOOR, 6.9, 9.6); seg(o, EAST_DOOR, o, o, 6.9, 9.6);
  const P = PARA, C = P - CHAMF, oct = [[-C, P], [C, P], [P, C], [P, -C], [C, -P], [-C, -P], [-P, -C], [-P, C]];
  oct.forEach((p, i) => { const q = oct[(i + 1) % 8]; seg(p[0], p[1], q[0], q[1], 6.9, 10); });
}
{ // rails of the flights and of the floors
  const rail = (u0, v0, u1, v1, y0, y1) => { rails.push([u0, v0, u1, v1, y0, y1]); seg(u0, v0, u1, v1, Math.min(y0, y1) - .6, Math.max(y0, y1) + .6); };
  const inner = (i, w) => { const n = w - S; return [[-n, n, n, n], [n, n, n, -n], [n, -n, -n, -n], [-n, -n, -n, n]][i & 3]; };      // inner edge of a side, from foot to head
  // the edge between the landing of corner k and the side that starts there (ahead) or ends there
  const edge = (k, w, ahead) => { const [a, b] = K[k & 3], n = w - S; return (((k & 1) === 0) === ahead) ? [a * n, b * n, a * n, b * w] : [a * n, b * n, a * w, b * n]; };
  for (const f of flights) rail(...inner(f.side, f.w), f.y0, f.y1);
  for (const F of floors) {
    rail(...inner(F.next, F.w), F.y, F.y);             // nobody walks under the flight that starts here
    // its far end is closed, and so is the low corner under the second flight's landing
    rail(...edge(F.next + 1, F.w, false), F.y, F.y); rail(...inner(F.next + 1, F.w), F.y, F.y); if (F.hole === null) rail(...edge(F.next + 2, F.w, false), F.y, F.y);
    if (F.hole === null) continue;
    rail(...inner(F.hole, F.holeW), F.y, F.y);
    // the hole over the landing below: its edge towards the floor, run on into the wall across the ledge
    { const [c, d] = K[F.hole], n = F.holeW - S; if (F.hole & 1) rail(c * n, d * n, c * n, d * F.w, F.y, F.y); else rail(c * n, d * n, c * F.w, d * n, F.y, F.y); }
  }
  // summit: rails round the stairwell, open where one steps out; parapet and bell chamber
  if (lastSide !== 0) throw new Error('asinelli: the last flight should come out along the south side');
  const w = WS[4], n = w - S;
  rail(-w, n, n, n, TOP, TOP); rail(-w, w, n, w, TOP, TOP); rail(-w, n, -w, w, TOP, TOP);
  { const t = TPARA, r = RAMP; seg(-t, -t, r.u0, -t, 88.6, 93); seg(r.u1, -t, t, -t, 88.6, 93); seg(t, -t, t, t, 88.6, 93); seg(t, t, -t, t, 88.6, 93); seg(-t, t, -t, -t, 88.6, 93);
    // the sides of the take-off (where it is low it can be stepped over only from its foot)
    for (const u of [r.u0, r.u1]) seg(u, r.v0 - .2, u, r.v2, 88.6, 96); }
  box(CELLA, 88.6, 93);
}

// ---- the height of the floor at a point, the one nearest to where the walker stands (null: nothing to stand on)
export function floorAt(u, v, y) {
  let best = null, d = .55;
  const take = h => { const e = Math.abs(h - y); if (e < d) { d = e; best = h; } };
  const au = Math.abs(u), av = Math.abs(v), r = Math.hypot(u, v), a = norm(Math.atan2(v, u)), door = a >= norm(DOOR_A[0]) || a <= DOOR_A[1];
  if (y < 6.9) {
    const [cw, ce] = CORR;
    if (r < DRUM) { if (a >= norm(DOOR_A[0])) take(0); for (let t = a; t <= TURN + .02; t += TAU) take(Math.min(ROC, t * RISE)); }
    else if ((r >= DRUM_OUT || door) && (u <= ce && v >= VEST && v <= DOORWALL && (u >= cw || (v < 1 && u > 0)) || (Math.abs(u - DOOR_U) < GDOOR && v > DOORWALL - .2 && v < 6.2) || within(u, v, PORTICO))) take(0);
    return best;
  }
  // rocchetta terrace and the door through the tower wall
  const w0 = WS[0];
  if (y < 10) {
    const o = outer(ROC);
    if ((au > o || av > o) && au <= PARA && av <= PARA) take(ROC);
    if (u >= w0 && u <= o + .05 && av <= EAST_IN) take(ROC);
    if (r < DRUM) { for (let t = a; t <= TURN + .02; t += TAU) take(Math.min(ROC, t * RISE));
      if (a > norm(HOLE_A[1]) && a < norm(HOLE_A[0])) take(ROC); }
  }
  const shaft = au <= WS[4] && av <= WS[4];
  if (shaft) {
    for (const f of flights) {
      if (f.y0 > y + 1 || f.y1 < y - 1) continue;
      if (within(u, v, strip(f.side, f.w))) take(f.y0 + (f.y1 - f.y0) * along(f, u, v));
      if (within(u, v, corner(f.side, f.w))) take(f.y0);
      if (within(u, v, corner(f.side + 1, f.w))) take(f.y1);
    }
    for (const F of floors) {
      if (Math.abs(F.y - y) > .6 || !within(u, v, square(F.w)) || within(u, v, strip(F.next, F.w)) || within(u, v, lowSide(F)) || within(u, v, lowCorner(F))) continue;
      if (F.hole === null) { if (r >= DRUM) take(F.y); }
      else if (!holeRects(F).some(q => within(u, v, q))) take(F.y);
    }
  }
  const wt = WS[4];
  if (y > TOP - 1 && onRamp(u, v)) { take(TOP + rampY(v)); return best; }
  if (y > TOP - 1 && au <= TPARA && av <= TPARA && !within(u, v, CELLA) && !(u < wt - S && u >= -wt && v > wt - S && v <= wt)) take(TOP);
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
  const r = Math.hypot(u, v), w = WS[4];
  if (y < ROC - .5) { if (r < DRUM) { const a = norm(Math.atan2(v, u)); if (a < norm(HOLE_A[0]) && a > norm(HOLE_A[1])) over(ROC - .25); for (let t = a; t <= TURN; t += TAU) over(t * RISE - .24); } else if (y < 3) over(Math.abs(u - DOOR_U) < GDOOR && v > DOORWALL - .1 && v < 6.2 ? 2.5 : 2.9); }
  else if (Math.abs(u) <= w && Math.abs(v) <= w) {
    for (const f of flights) { if (f.y1 < y + 1 || f.y0 > y + 5) continue; if (within(u, v, strip(f.side, f.w))) over(f.y0 + (f.y1 - f.y0) * along(f, u, v) - .28); if (within(u, v, corner(f.side, f.w))) over(f.y0 - .22); }
    for (const F of floors) if (F.hole !== null && !holeRects(F).some(q => within(u, v, q))) over(F.y - .3);
    if (!(u < w - S && v > w - S)) over(TOP - .3);
  } else if (y < 10 && u > WS[0] - .01 && u < outer(ROC) + .05 && Math.abs(v) < EAST_IN) over(9.7);
  return c === Infinity ? 9 : Math.max(0, c - y - 1.8);
}
// steps climbed at a height (the count shown while one is on the stairs)
export function stepAt(y) {
  if (y <= ROC) return Math.round(SPIRAL_STEPS * y / ROC);
  for (const f of flights) if (y <= f.y1 + 1e-6) return f.first + Math.round(f.steps * Math.max(0, y - f.y0) / (f.y1 - f.y0));
  return STEPS;
}
