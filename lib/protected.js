// Places of remembrance. Nothing new happens there: no fire starts, no blast touches anything, no wall is breached.
// Zones are rectangles in each place's own plan, drawn generously.
import { local as station } from './station-plan.js';
import { SQUARE } from './shoah-plan.js';
import { FA, DU, OUT, L } from './salaborsa-plan.js';

export const ZONES = [
  // Memoriale della Shoah and its square
  { name: 'shoah', has: (x, z, m) => { const [u, w] = SQUARE.local(x, z); return u > 162 - m && u < 221 + m && w > -63 - m && w < -12 + m; } },
  // the memorial wheel in the bed of the station square
  { name: 'piazzale', has: (x, z, m) => { const [u, d] = station(x, z); return u > 20.3 - m && u < 24.6 + m && d > -48.8 - m && d < -46.8 + m; } },
  // Bologna Centrale: the west wing with the memorial waiting room and the breach, the plaques, the clock stopped at 10:25
  { name: 'stazione', has: (x, z, m) => { const [u, d] = station(x, z); return u > -36 - m && u < 42 + m && d > -5.5 - m && d < 24 + m; } },
  // Piazza del Nettuno: the Sacrario of the partisans and the plaques to the victims on the front of Palazzo d'Accursio
  { name: 'sacrario', has: (x, z, m) => { const dx = x - FA[0], dz = z - FA[1], u = dx * DU[0] + dz * DU[1], w = dx * OUT[0] + dz * OUT[1]; return u > -3 - m && u < L + 3 + m && w > -4 - m && w < 7 + m; } },
];
export const isProtected = (x, z, margin = 0) => ZONES.some(q => q.has(x, z, margin));
