// Via Alfredo Calzolari 34 (Bolognina, Bologna): plan of the front condominium (building B) and of the rear one (A),
// rebuilt from the public listings of 2026 (floor plans of the 5th-floor three-room flat, photos of the 3rd-floor
// three-room flat and of the 7th-floor attic), the live OSM footprint (surveyed 2026) and satellite imagery.
// Local frame: origin at the centre of the front building, u along Via Calzolari towards Saliceto, v inland (away
// from the street, i.e. south); y is metres above the building's ground floor. Terraces face the street (north).
// The interior arrangement of the flats is an explicit reconstruction based on the published floor plan and photos,
// not a survey of every wall.

export const CENTRE = [700.8, -2865.1];
export const AXIS = [0.9209, 0.3898];                    // Ferrarese -> Saliceto
export const NORMAL = [-0.3898, 0.9209];                  // towards the back of the lot

export const world = (u, v) => [CENTRE[0] + AXIS[0] * u + NORMAL[0] * v, CENTRE[1] + AXIS[1] * u + NORMAL[1] * v];
export const local = (x, z) => {
  const dx = x - CENTRE[0], dz = z - CENTRE[1];
  return [dx * AXIS[0] + dz * AXIS[1], dx * NORMAL[0] + dz * NORMAL[1]];
};
export const yawOf = (du, dv) => {
  const dx = AXIS[0] * du + NORMAL[0] * dv, dz = AXIS[1] * du + NORMAL[1] * dv;
  return Math.atan2(-dx, -dz);
};

// Front building B (civico 34): wide street block (18.8 x 8.2 m) + narrower rear stair block (12.8 x 3.6 m),
// matching the OSM footprint. Main pedestrian entrance on Via Calzolari near the west corner (photo of the front).
export const B_OUTLINE = [
  [-9.4, -7.0], [9.4, -7.0], [9.4, 1.2], [6.4, 1.2], [6.4, 4.8], [-6.4, 4.8], [-6.4, 1.2], [-9.4, 1.2],
];
// Rear building A (second building of the same 2022-23 intervention): footprint from the OSM tile, in local coords.
export const A_WORLD = [
  [692.0, -2860.4], [703.7, -2855.5], [702.3, -2852.0], [705.0, -2850.8], [703.7, -2847.8], [702.2, -2848.4],
  [701.0, -2845.7], [698.8, -2846.7], [698.1, -2845.1], [688.1, -2849.2], [688.9, -2850.9], [686.6, -2851.9],
  [687.7, -2854.4], [686.3, -2855.0], [687.7, -2858.4], [690.6, -2857.2],
];
export const A_OUTLINE = A_WORLD.map(([x, z]) => local(x, z));

export const FLOOR_H = 3.0, FLOORS = 7, TOP_FLOOR = 7, ROOF_Y = 24.0;
export const floorY = n => n * FLOOR_H;
export const STOP_FLOORS = [0, 3, 6, 7];
export const APARTMENT_FLOORS = [3, 6, 7];

export const inRect = (u, v, r) => u >= r[0] && u <= r[1] && v >= r[2] && v <= r[3];
export const inOutline = (u, v, ring = B_OUTLINE) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if ((ring[i][1] > v) !== (ring[j][1] > v) && u < (ring[j][0] - ring[i][0]) * (v - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c;
  return c;
};

export const LANDING = [-4.2, 4.2, -1.5, -0.2];
export const LOBBY = [-6.55, 4.2, -6.85, -1.5];
export const CORE = [-2.6, 2.4, -0.2, 4.7];
export const STAIR_A = [-2.55, -1.5, -0.2, 4.0];
export const STAIR_MID = [-2.55, -0.25, 4.0, 4.7];
export const STAIR_B = [-1.35, -0.25, -0.2, 4.0];
export const LIFT_SHAFT = [0.35, 1.85, -0.2, 1.6];
export const LIFT_CABIN = [0.45, 1.75, -0.2, 1.5];
export const LIFT_DOOR = { u0: 0.55, u1: 1.65, v: -0.2 };
export const ENTRY = { u0: -6.4, u1: -5.4, v: -7.0 };
export const DOOR_ENTRY = [-6.45, -5.35, -7.35, -6.65];
export const TERRACE_3 = [-9.25, 9.25, -8.4, -7.0];
export const TERRACE_7 = { north: [-8.9, 8.9, -8.4, -5.2], west: [-8.9, -6.8, -5.2, -1.5], east: [2.8, 8.9, -5.2, -1.5] };

const R = (name, u0, u1, v0, v1, kind = 'room') => ({ name, rect: [u0, u1, v0, v1], kind });
const C = (name, u0, u1, v0, v1) => ({ name, rect: [u0, u1, v0, v1], kind: 'door' });

// Rooms, door connectors and terrace floors for each residential floor (visited: 3, 6, 7).
// Connectors overlap both sides of a wall and are treated as openings by the wall generator and by walking.
export const APTS = {
  3: {
    rooms: [
      R('leftBed', -9.15, -3.6, -6.85, -1.5),
      R('living', -1.4, 4.6, -6.85, -1.5),
      R('northHall', -3.6, -1.4, -6.85, -4.6),
      R('bath', -3.6, -1.4, -4.6, -1.5, 'bath'),
      R('rightBed', 4.6, 9.15, -6.85, -1.5),
    ],
    doors: [
      C('entry', 0.65, 1.65, -1.75, -1.25),          // landing -> living
      C('bathDoor', -1.75, -1.05, -3.35, -2.35),      // living -> bathroom
      C('leftBedDoor', -3.95, -3.25, -5.7, -4.7),     // north hall -> left bedroom
      C('rightBedDoor', 4.25, 4.95, -6.2, -5.2),      // living -> right bedroom
      C('terraceW', -9.65, -9.0, -5.95, -4.65),         // left bedroom -> west gable balcony
      C('terraceE', 9.0, 9.65, -5.55, -4.25),         // right bedroom -> east gable balcony
    ],
    terraces: [R('terraceW', -10.82, -9.4, -6.22, -3.78, 'terrace'), R('terraceE', 9.4, 10.82, -6.22, -3.78, 'terrace')],
    lights: [
      ['living', -1.4, 4.6, -6.85, -1.5, 'hall', [0, -1]],
      ['leftBed', -9.15, -3.6, -6.85, -1.5, 'cosy', [0, -1]],
      ['rightBed', 4.6, 9.15, -6.85, -1.5, 'cosy', [0, -1]],
      ['bath', -3.6, -1.4, -4.6, -1.5, 'cosy', [1, 0]],
      ['northHall', -3.6, -1.4, -6.85, -4.6, 'hall', [0, -1]],
    ],
  },
  6: {
    rooms: [
      R('living', 0.6, 5.2, -6.85, -1.5),
      R('bedroom', 5.2, 9.15, -6.85, -1.5),
      R('bath', -0.8, 0.6, -4.4, -1.5, 'bath'),
    ],
    doors: [
      C('entry', 0.95, 1.85, -1.75, -1.25),
      C('bedDoor', 4.9, 5.5, -3.9, -2.9),
      C('bathDoor', 0.25, 0.95, -3.4, -2.5),
      C('terraceE', 9.0, 9.65, -5.55, -4.25),         // bedroom -> east gable balcony
    ],
    terraces: [R('terraceE', 9.4, 10.82, -6.22, -3.78, 'terrace')],
    lights: [
      ['living', 0.6, 5.2, -6.85, -1.5, 'hall', [0, -1]],
      ['bedroom', 5.2, 9.15, -6.85, -1.5, 'cosy', [0, -1]],
      ['bath', -0.8, 0.6, -4.4, -1.5, 'cosy', [1, 0]],
    ],
  },
  7: {
    rooms: [
      R('living', -3.0, 2.8, -5.2, -1.5),
      R('bedroom', -6.8, -3.0, -3.4, -1.5),
      R('bedroomNorth', -5.2, -3.0, -5.2, -3.4),
      R('ensuite', -6.8, -5.2, -5.2, -3.4, 'bath'),
    ],
    doors: [
      C('entry', 1.0, 1.8, -1.75, -1.25),
      C('bedDoor', -3.3, -2.7, -4.75, -3.9),
      C('ensuiteDoor', -5.5, -4.9, -4.5, -3.7),
      C('terraceLiving', -1.4, 1.6, -5.5, -4.9),
      C('terraceEast', 2.55, 3.05, -4.4, -2.4),
    ],
    terraces: [
      R('terraceNorth', -8.76, 8.76, -8.26, -5.2, 'terrace'),
      R('terraceWest', -8.76, -6.8, -5.2, -1.63, 'terrace'),
      R('terraceEast', 2.8, 8.76, -5.2, -1.63, 'terrace'),
    ],
    lights: [
      ['living', -3.0, 2.8, -5.2, -1.5, 'hall', [0, -1]],
      ['bedroom', -6.8, -3.0, -3.4, -1.5, 'cosy', [0, -1]],
      ['bedroomNorth', -5.2, -3.0, -5.2, -3.4, 'cosy', [0, -1]],
      ['ensuite', -6.8, -5.2, -5.2, -3.4, 'cosy', [1, 0]],
    ],
  },
};

// All walkable flat rectangles on a storey (rooms, door connectors, landing; terrace rects are marked separately)
function flatRects(n) {
  if (n === 0) return [LANDING, LOBBY, DOOR_ENTRY];
  if (n === 1 || n === 2 || n === 4 || n === 5) return [LANDING];
  const A = APTS[n]; if (!A) return [LANDING];
  return [LANDING, ...A.rooms.map(r => r.rect), ...A.doors.map(d => d.rect), ...A.terraces.map(r => r.rect)];
}
export const FLOOR_RECTS = Array.from({ length: TOP_FLOOR + 1 }, (_, n) => flatRects(n));

export function walkableFlat(n, u, v) {
  for (const r of FLOOR_RECTS[n]) if (inRect(u, v, r)) return true;
  // stair/elevator access openings are not flat floor here
  return false;
}

// Highest walkable surface at (u,v) not above y + step. Stairs are continuous ramps for the walker; they are drawn as steps.
export function floorAt(u, v, y, step = .55, cabinY = null, down = .8) {
  let best = null;
  const take = f => { if (f !== null && f <= y + step && f >= y - down && (best === null || f > best)) best = f; };
  if (cabinY !== null && inRect(u, v, LIFT_CABIN)) take(cabinY);
  for (let n = 0; n < FLOORS; n++) {
    const base = n * FLOOR_H;
    if (inRect(u, v, STAIR_A)) take(base + ((v + .2) / 4.2) * FLOOR_H / 2);
    if (inRect(u, v, STAIR_MID)) take(base + FLOOR_H / 2);
    if (inRect(u, v, STAIR_B)) take(base + FLOOR_H - ((v + .2) / 4.2) * FLOOR_H / 2);
  }
  if (cabinY === null && inRect(u, v, LIFT_SHAFT)) return best;       // empty shaft: handled by the lift in the layer
  for (let n = 0; n <= TOP_FLOOR; n++) if (walkableFlat(n, u, v)) take(n * FLOOR_H);
  return best;
}

// Walk test for a body of radius r (8 sample points around the centre)
export function canStand(u, v, y, r = .22, cabinY = null) {
  if (floorAt(u, v, y, .55, cabinY) === null) return false;
  if (blocked(u, v, y, Math.min(.26, r))) return false;
  for (const [du, dv] of [[r, 0], [-r, 0], [0, r], [0, -r], [r * .7, r * .7], [-r * .7, r * .7], [r * .7, -r * .7], [-r * .7, -r * .7]]) {
    if (floorAt(u + du, v + dv, y, .65, cabinY) === null) return false;
  }
  return true;
}

// Move with wall sliding. Returns { u, v, y }. cabinY is the lift floor when the cabin is at a served floor (else null).
export function move(u, v, y, du, dv, cabinY = null, r = .22) {
  const n = Math.max(1, Math.ceil(Math.hypot(du, dv) / .08));
  let lifted = false;
  for (let i = 0; i < n; i++) {
    for (const [a, b] of [[du / n, dv / n], [du / n, 0], [0, dv / n]]) {
      if (!a && !b) continue;
      const nu = u + a, nv = v + b;
      if (!canStand(nu, nv, y, r, cabinY)) continue;
      const f = floorAt(nu, nv, y, .55, cabinY);
      if (f === null) continue;
      u = nu; v = nv;
      if (Math.abs(f - y) > 1e-4) lifted = true;
      y = f;
      break;
    }
  }
  return { u, v, y, lifted };
}

// ------------------------------------------------------------------ walls of the interior
// Every room edge is a wall unless a door connector (or an open passage) covers that stretch: drawn partitions,
// collision and the walkable union all come from the same rectangles and openings.
function stairOpenings() {
  return [[STAIR_A[0], STAIR_A[1], -0.34, -0.12], [STAIR_B[0], STAIR_B[1], -0.34, -0.12]];
}
const LIFT_OPENING = [LIFT_DOOR.u0, LIFT_DOOR.u1, -0.35, -0.1];
export const OPEN_EXTRA = {
  0: [[-4.3, 4.3, -1.6, -1.4]],                 // lobby open to the landing strip
  3: [[-1.55, -1.25, -6.85, -4.62]],            // north hall open to the living room
  7: [[-5.2, -3.02, -3.5, -3.3]],               // bedroom open to its north part
};
export function floorRooms(n) {
  if (n === 0) return [LANDING, LOBBY];
  const A = APTS[n]; return A ? [LANDING, ...A.rooms.map(r => r.rect)] : [LANDING];
}
export function floorOpenings(n) {
  const A = APTS[n];
  return [...(A ? A.doors.map(d => d.rect) : []), ...stairOpenings(), LIFT_OPENING, DOOR_ENTRY, ...(OPEN_EXTRA[n] || [])];
}
function skipVisualEdge(n, e) {
  // stretches drawn by the detailed exterior model (facades, core walls) instead
  if (e.horiz && Math.abs(e.fixed + .2) < .002) return true;
  if (n === 0) return e.horiz && Math.abs(e.fixed + 6.85) < .002;
  if (n === 3 || n === 6) return (e.horiz && Math.abs(e.fixed + 6.85) < .002) || (!e.horiz && Math.abs(Math.abs(e.fixed) - 9.15) < .002);
  if (n === 7) return (e.horiz && Math.abs(e.fixed + 5.2) < .002) || (!e.horiz && (Math.abs(e.fixed + 6.8) < .002 || Math.abs(e.fixed - 2.8) < .002));
  return false;
}
export function generateWalls(n, visual) {
  const rects = floorRooms(n), openings = floorOpenings(n);
  const edges = [];
  for (const r of rects) {
    edges.push({ horiz: true, fixed: r[2], lo: r[0], hi: r[1], out: [0, -1] });
    edges.push({ horiz: true, fixed: r[3], lo: r[0], hi: r[1], out: [0, 1] });
    edges.push({ horiz: false, fixed: r[0], lo: r[2], hi: r[3], out: [-1, 0] });
    edges.push({ horiz: false, fixed: r[1], lo: r[2], hi: r[3], out: [1, 0] });
  }
  const step = .1, out = [];
  for (const e of edges) {
    if (visual && skipVisualEdge(n, e)) continue;
    let start = null, prev = null;
    for (let t = e.lo; t < e.hi - 1e-6; t += step) {
      const a = t, c = Math.min(e.hi, t + step), mid = (a + c) / 2;
      const pu = e.horiz ? mid : e.fixed, pv = e.horiz ? e.fixed : mid;
      let skip = false;
      for (const o of openings) if (pu > o[0] - 1e-4 && pu < o[1] + 1e-4 && pv > o[2] - 1e-4 && pv < o[3] + 1e-4) { skip = true; break; }
      if (skip) { if (start !== null) { out.push({ horiz: e.horiz, fixed: e.fixed, lo: start, hi: prev }); start = null; } prev = null; continue; }
      if (start === null) start = a;
      prev = c;
    }
    if (start !== null && prev > start + .01) out.push({ horiz: e.horiz, fixed: e.fixed, lo: start, hi: prev });
  }
  // merge collinear overlapping/touching pieces
  const merged = [];
  for (const s of out) {
    let m = merged.find(q => q.horiz === s.horiz && Math.abs(q.fixed - s.fixed) < .002 && s.lo <= q.hi + .02 && s.hi >= q.lo - .02);
    if (m) { m.lo = Math.min(m.lo, s.lo); m.hi = Math.max(m.hi, s.hi); }
    else merged.push({ ...s });
  }
  return merged.map(s => s.horiz ? { u0: s.lo, v0: s.fixed, u1: s.hi, v1: s.fixed } : { u0: s.fixed, v0: s.lo, u1: s.fixed, v1: s.hi });
}
export const WALLS_COLL = Array.from({ length: TOP_FLOOR + 1 }, (_, n) => generateWalls(n, false));
export const WALLS_VIS = Array.from({ length: TOP_FLOOR + 1 }, (_, n) => generateWalls(n, true));
export const interiorWalls = n => WALLS_VIS[n];

// collision against the drawn interior walls of the storey the walker is on
export function blocked(u, v, y, r = .22) {
  const n = Math.max(0, Math.min(TOP_FLOOR, Math.round(y / FLOOR_H)));
  const ws = WALLS_COLL[n];
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i], dx = w.u1 - w.u0, dz = w.v1 - w.v0, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((u - w.u0) * dx + (v - w.v0) * dz) / L2));
    if (Math.hypot(u - (w.u0 + dx * t), v - (w.v0 + dz * t)) < r) return true;
  }
  return false;
}

// Exterior opening list for the street facade of B per floor: [u0, u1, y0, y1, kind]
// kind: 'door' (terrace door, walkable), 'window', 'slit' (narrow vertical window), 'shop' (ground door/garage), 'entry'
export function facadeOpenings(n) {
  const h = FLOOR_H;
  if (n === 0) return [
    { u0: -9.02, u1: -6.62, y0: 0, y1: 2.3, kind: 'garage' },
    { u0: ENTRY.u0, u1: ENTRY.u1, y0: 0, y1: 2.25, kind: 'entry' },
  ];
  if (n === 7) return [];
  const base = n * h, out = [];
  // white/cream street facade with narrow vertical slit windows (photo); the boxed balconies are on the gables
  for (const u of [-8.3, -7.0, -5.35, -3.75, -1.5, 0.7, 2.8, 4.95, 7.05, 8.5]) {
    out.push({ u0: u - .22, u1: u + .22, y0: base + (u % 2 ? 1.05 : .95), y1: base + 2.5, kind: 'slit' });
  }
  return out;
}
// Side/gable openings (slit windows on the west gable and a few on the east side)
export function gableWindows() {
  const out = [];
  for (let n = 0; n <= 6; n++) {
    const b = n * FLOOR_H;
    out.push({ side: -1, v0: -4.6, v1: -4.15, y0: b + 1.0, y1: b + 2.5 });
    out.push({ side: -1, v0: -2.4, v1: -1.95, y0: b + 1.0, y1: b + 2.5 });
  }
  return out;
}
// Penthouse (floor 7) openings on its set-back walls
export const PENTHOUSE = { u0: -6.8, u1: 2.8, v0: -5.2, v1: -1.5 };
export const ROOF_TERRACE = TERRACE_7;
export const ROOF_MISC = {
  solarBandY0: floorY(7) + 1.9, solarBandY1: floorY(7) + 2.95,        // photovoltaic fascia over the attic terrace
};

// Floor finish colours
export const FLOOR_COLORS = {
  parquet: '#c99a60', parquetLight: '#d2a873', tile: '#b8b6b0', terrace: '#c8ad86', hall: '#bab7b0', lobby: '#b0ada7', landing: '#bcb9b2',
  wall: '#ece8df', wallWarm: '#e9e2d4', ceiling: '#f0ede6', skirting: '#d8d2c6',
};
