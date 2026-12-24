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
