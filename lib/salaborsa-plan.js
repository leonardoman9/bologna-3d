// Biblioteca Salaborsa: where it stands and how big it is. The front is the north wall of Palazzo d'Accursio on Piazza del
// Nettuno; the covered square lies behind it. Hall frame: +x to the right of somebody who comes in, +z back towards the
// door, y from the floor of the hall. Sizes are estimated from photographs (no measured plan is published).
export const FA = [-52.6, -62.8], FB = [-43.4, -107.8];              // south and north end of the front, seen from the square
export const L = Math.hypot(FB[0] - FA[0], FB[1] - FA[1]);
export const DU = [(FB[0] - FA[0]) / L, (FB[1] - FA[1]) / L];        // along the front, towards the north
export const OUT = [-DU[1], DU[0]];                                   // towards the square
export const DOOR_U = 23.1;                                           // middle of the door, metres from the south end
export const DOOR = [FA[0] + DU[0] * DOOR_U, FA[1] + DU[1] * DOOR_U];
export const YAW = Math.atan2(OUT[0], OUT[1]);                        // rotation.y of the hall and of the front pieces
export const STEP = .45;                                              // threshold above the square
export const HX = 8.25, HZ = 15.6;                                    // half width and half length of the open middle
export const GX = 13.25, GZ = 20.6;                                   // outer walls of the galleries
export const DEPTH = GZ + 4;                                          // from the door to the middle of the hall
export const CENTRE = [DOOR[0] - OUT[0] * DEPTH, DOOR[1] - OUT[1] * DEPTH];
export const Y1 = 5.6, Y2 = 10.6, EAVE = 14.6, TOP = 18.2, DIG = -4.6, WALK = -3.4;
export const COLS = [-HX, -HX / 3, HX / 3, HX], ROWS = [0, 1, 2, 3, 4, 5, 6].map(k => -HZ + k * HZ / 3);
export const GLASS = [[-6.9, -3.1], [-1.9, 1.9], [3.1, 6.9]], GLASS_Z = 12.5;     // strips of glass floor over the excavation
// Listed hours: Monday afternoon, Tuesday to Friday 10-20, Saturday 10-19, closed Sunday. The map has no weekdays.
export const OPEN = h => h >= 10 && h < 20;

// ---- the way out on Via Ugo Bassi, beside the Fontana Vecchia. The north front runs straight from NE (east end) to NW; its
// positions are in metres from the east end. OSM: fountain at (-85.5, -125.5), the walls of ways 1378352710 and 149040751.
export const NE = [-49.9, -115.3], NW = [-114.2, -131.3];
export const NL = Math.hypot(NW[0] - NE[0], NW[1] - NE[1]);
export const NDU = [(NW[0] - NE[0]) / NL, (NW[1] - NE[1]) / NL], NOUT = [-NDU[1], NDU[0]];
export const FOUNTAIN_U = 36.7, EXIT_U = 46.5;
export const EXIT = [NE[0] + NDU[0] * EXIT_U, NE[1] + NDU[1] * EXIT_U];
export const NYAW = Math.atan2(NOUT[0], NOUT[1]);
const c = Math.cos(YAW), s = Math.sin(YAW), dx = EXIT[0] - CENTRE[0], dz = EXIT[1] - CENTRE[1];
export const EXIT_X = dx * c - dz * s, EXIT_Z = dx * s + dz * c;      // about (30.9, -29.5): the way out faces +x

// ---- the rooms round the square. side: which wall of the hall they open from (0 far end, 1 +x, 2 door side, 3 -x); every bay
// of that wall that falls within a room is a real doorway. Names and floors after the library's own leaflets (video and
// periodicals on the first floor, music in the basement, the Scuderie at the far end of the ground floor).
const R = (name, kind, side, y, h, x0, x1, z0, z1) => ({ name, kind, side, y, h, x0, x1, z0, z1 });
export const ROOMS = [
  R('Sala Scuderie\nfumetti · cucina · sport', 'comics', 0, 0, 4.6, -GX, GX, -27.6, -GZ),
  R('Salaborsa Ragazzi', 'kids', 3, 0, 4.6, -20.4, -GX, -GZ, 5.15),
  R('Narrativa', 'stacks', 3, 0, 4.6, -20.4, -GX, 5.15, GZ),
  R('Informazioni\ne prestito', 'desk', 1, 0, 4.6, GX, 19, -15.45, -5.15),
  R('Saggistica', 'stacks', 1, 0, 4.6, GX, 19.6, 5.15, GZ),
  R('Restituzioni', 'returns', 2, 0, 4.4, -GX, -2.4, GZ, 24.1),
  R('Novità', 'returns', 2, 0, 4.4, 2.4, GX, GZ, 24.1),
  R('Bologna\ne dintorni', 'study', 0, Y1, 4.4, -GX, GX, -27.6, -GZ),
  R('Videoteca\nfilm e documentari', 'video', 3, Y1, 4.4, -20.4, -GX, -GZ, -5.15),
  R('Sala lettura', 'lounge', 3, Y1, 4.4, -20.4, -GX, 5.15, GZ),
  R('Arte e viaggi', 'stacks', 1, Y1, 4.4, GX, 19.6, -GZ, -5.15),
  R('Emeroteca\nquotidiani e riviste', 'papers', 1, Y1, 4.4, GX, 19.6, 5.15, GZ),
  R('Sala studio', 'study', 2, Y1, 4.4, -GX, GX, GZ, 24.1),
  R('Sala conferenze', 'talks', 0, Y2, 3.8, -GX, GX, -27.6, -GZ),
  R('Ascolto vinili', 'vinyl', 3, Y2, 3.8, -20.4, -GX, -GZ, -5.15),
  R('Sala studio', 'study', 3, Y2, 3.8, -20.4, -GX, 5.15, GZ),
  R('Sala studio', 'study', 1, Y2, 3.8, GX, 19.6, -GZ, -5.15),
  R('Sala silenziosa', 'study', 1, Y2, 3.8, GX, 19.6, -5.15, 10.3),
  R('Sala lettura', 'lounge', 1, Y2, 3.8, GX, 19.6, 10.3, GZ),
  R('Sala studio', 'study', 2, Y2, 3.8, -GX, GX, GZ, 24.1),
];
// the bays of a wall of the hall: [centre along the wall as a hall coordinate (x for sides 0 and 2, z for 1 and 3)]
export const BAYS = side => { const l = side % 2 ? 2 * GZ : 2 * GX, n = Math.round(l / 5.2), w = l / n; return Array.from({ length: n }, (_, i) => -l / 2 + w * (i + .5)); };
