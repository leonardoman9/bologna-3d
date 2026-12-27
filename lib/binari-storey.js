// Bologna Centrale below the street, as the engine sees it (lib/geo.js, geo.addStorey): the floors, stairs and ramps of
// lib/binari-plan.js, in the frame of the city. `base`: the station's level zero (metres above sea), H: the ground.
import * as P from './binari-plan.js';
import { STEP } from './geo.js';

export function stationStorey(base, H) {
  const mouths = P.STAIRS.filter(S => S.surf).map(S => P.footprint(S));
  const E = [-640, 660, -130, 300];      // round everything the plan holds (u, d)
  return {
    name: 'stazione',
    has(x, z) { const [u, d] = P.local(x, z); return u > E[0] && u < E[1] && d > E[2] && d < E[3]; },
    floor(x, z, y) { const [u, d] = P.local(x, z), g = H(x, z), f = P.floorBelow(u, d, y + g - base + STEP - .2); return f === null ? null : f + base - g; },
    // the street is open over a stairwell and over the trenches of the ramps
    cut(x, z) { const [u, d] = P.local(x, z); for (let i = 0; i < mouths.length; i++) { const f = mouths[i]; if (u > f[0] + .1 && u < f[1] - .1 && d > f[2] + .1 && d < f[3] - .1) return true; } return !!P.driveAt(u, d, -.4)?.s[5]; },
  };
}
