// Places of remembrance: nothing new that is violent happens there (layers/carry.js only sets things down, and what is
// thrown towards them from outside loses its speed before arriving). Flat coordinates.
import { SQUARE } from './shoah-plan.js';
import { FA, FB } from './salaborsa-plan.js';

const ROUND = [[-8.9, -1351.4, 18], [2.4, -1314.7, 10]];      // the station: the waiting room of 2 August, the stopped clock
const ex = FB[0] - FA[0], ez = FB[1] - FA[1], L2 = ex*ex + ez*ez;

export function quietZone(x, z) {
  for (const [a, b, r] of ROUND) if (Math.hypot(x - a, z - b) < r) return true;
  // the Sacrario and the plaques along the front of Palazzo d'Accursio on Piazza del Nettuno
  const t = Math.max(0, Math.min(1, ((x - FA[0])*ex + (z - FA[1])*ez) / L2));
  if (Math.hypot(x - FA[0] - ex*t, z - FA[1] - ez*t) < 8) return true;
  // the Memoriale della Shoah and its square
  if (Math.abs(x - 225) < 90 && Math.abs(z + 1440) < 120) { const [u, w] = SQUARE.local(x, z); return u > 162 && u < 219 && w > -64 && w < -13; }
  return false;
}
