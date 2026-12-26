// Piazza delle Medaglie d'Oro, in station coordinates (lib/station-plan.js): positions after OpenStreetMap, see
// piani/via-piazza-medaglie-d-oro.md.
import { at, local } from './station-plan.js';

export const SQUARE = { u0: -32, u1: 70, d0: -66, d1: -5.2 };
export const BED = { u: 19.3, d: -47.45, ru: 9.1, rd: 6.25, top: .34 };          // the round raised bed of the memorial
export const WHEEL = { u: 22.2, d: -47.8 };
export const inSquare = (x, z) => { const [u, d] = local(x, z); return u > SQUARE.u0 && u < SQUARE.u1 && d > SQUARE.d0 && d < SQUARE.d1; };
// ten flagpoles in two arcs inside the bed: [u, d, variant: 0 Italian, 1 European]
export const FLAGS = [-1, 1].flatMap(s => [0, 1, 2, 3, 4].map(i => { const a = (i - 2) * .42; return [BED.u + s * (6.5 - (1 - Math.cos(a)) * 5.4), BED.d - 2.4 + i * 1.2, (i + (s > 0)) % 2]; }));
// bollards at both ends of the crossings in front of the middle door, and along the porch pavement
export const BOLLARDS = [...[10, 12, 14, 16, 18, 20, 22, 24, 26, 28].map(u => [u, -59.6]), ...[-13.6, -34.8].flatMap(d => [15.6, 16.8, 21.6, 22.8].map(u => [u, d])), ...Array.from({ length: 26 }, (_, i) => 1.2 + i * 1.45).filter(u => u < 16.6 || u > 21.6).map(u => [u, -6.4])];
// the two long shelters on the side pavements, each three bays: [u, d, faces (+1 east, -1 west)]
export const LONG_SHELTERS = [[-16.8, -1], [57.3, 1]].flatMap(([u, f]) => [-48.6, -44, -39.4].map(d => [u, d, f]));
export { at, local };

// the tall masts with a disc lamp, round the central island
export const LAMPS = [[3.4, -33.6], [35.6, -33.6], [1.6, -49.5], [37.2, -49.5]];
// road signs [u, d, picture of lib/props-art.js, facing u, facing d]: parking by the bicycle stall, the give way where the
// island's lane meets viale Pietramellara (OSM), the crossings before the middle door
export const SIGNS = [[22.6, -33.4, 5, 0, -1], [37.2, -61.6, 3, 0, 1], [15.4, -8.8, 0, 0, -1], [23, -31.6, 0, 0, 1], [62.6, -12.8, 0, 1, 0]];
// bicycles left on the southern kerb of the island [u, d, paint]
export const BIKES = [[11, -58.4, 0], [12.3, -58.5, 2], [15.8, -58.4, 5], [24.6, -58.5, 1], [26, -58.4, 3], [27.3, -58.5, 6]];
