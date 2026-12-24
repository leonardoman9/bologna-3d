// Galleria Accursio: the porticoed galleries round the Cortile d'Onore of Palazzo d'Accursio and their ways out, after the
// ways OpenStreetMap names "Galleria Accursio" and published photographs of the courtyard. Sizes are estimates.
// Plan frame: metres from the middle of the courtyard, u towards Piazza Maggiore (east, turned 11 degrees), v towards the south.
const CU = .9803, SU = .1975;
export const CENTRE = [-67.7, -26.6];
export const at = (u, v) => [CENTRE[0] + u * CU - v * SU, CENTRE[1] + u * SU + v * CU];
export const local = (x, z) => { const dx = x - CENTRE[0], dz = z - CENTRE[1]; return [dx * CU + dz * SU, -dx * SU + dz * CU]; };
export const HU = 10, HV = 12.2;                        // half width and half depth of the open courtyard
export const UW = -15.2, UE = 15.4, VN = -17, VS = 17;  // inner faces of the galleries' outer walls
export const SPRING = 3.1, RISE = 1.75, CEIL = 4.98;    // arcade springing, rise of its arches, top of the galleries
export const H_OLD = 14, H_PALACE = 20.2;               // eaves: medieval north and west, the palace on the south and east
// the front on Piazza Maggiore (the line lib/places-maggiore.js builds, BL -> BR2) seen in the plan frame
export const front = v => 22.07 + .059 * (v - 9.33);
export const PORTAL = { v0: 7.6, v1: 11.1 }, NORTHDOOR = { v0: -15.8, v1: -13.2 }, SOUTH = { v0: 13.4, v1: 15.9, u1: 20.4 };
export const NWDOOR = { v0: -16.9, v1: -14.7 }, WESTDOOR = { v0: 14.1, v1: 16.7 };
export const WEST_PASS = { x0: -95.7, z0: -15.3, z1: -12.7 };
export const porticoBack = v => 16.3 + (v - 16) * .074;          // back wall of the portico on the Piazza, south of the passage
export const FARM = { v: 21.5, w: 3.15, d: 5.9, h: 3.8 };
export const URP = { u: 5.1, w: 3.75, d: 6, h: 3.8 };

const rect = (u0, u1, v0, v1) => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
const within = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
// everything a walker may stand in (the courtyard included)
export const AREAS = [
  rect(UW, UE, VN, VS),
  rect(UE - .1, front(PORTAL.v0) + .3, PORTAL.v0, PORTAL.v1),
  rect(UE - .1, front(NORTHDOOR.v0) + .3, NORTHDOOR.v0, NORTHDOOR.v1),
  rect(UE - .1, SOUTH.u1, SOUTH.v0, SOUTH.v1),
  rect(16, SOUTH.u1, SOUTH.v1 - .1, 17.5),
  [[WEST_PASS.x0, WEST_PASS.z0], [-83.5, WEST_PASS.z0], [-83.5, WEST_PASS.z1], [WEST_PASS.x0, WEST_PASS.z1]],
  rect(porticoBack(FARM.v) - .4 - FARM.d, porticoBack(FARM.v) + .2, FARM.v - FARM.w, FARM.v + FARM.w),
  rect(URP.u - URP.w, URP.u + URP.w, VS - .1, VS + .4 + URP.d),
  [[-80.4, -45], [-78.7, -46.8], at(UW + .1, NWDOOR.v0), at(UW + .1, NWDOOR.v1)],
];
export const inArea = (x, z) => AREAS.some(p => within(x, z, p));
export const OUTLINE = [at(UW, VN), at(front(VN), VN), at(front(VS), VS), at(UW, VS)];      // for the map

// ---- what the generic city must give up. Its blocks round the courtyard are tile buildings; their walls towards it are not
// drawn and not solid any more (ours are), and nothing of their generic ground floor is left in the way.
const edges = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
export function siftTile(b) {
  if (!b.gf) return b;
  const [x, z] = b.p[0][0], is = (r, px, pz) => Math.abs(b.r - r) < 1e-6 && Math.abs(x - px) < .3 && Math.abs(z - pz) < .3;
  if (is(.765, -96.7, -3.5)) {
    const ring = b.p[0], open = new Set(edges(6, 16)), len = i => Math.hypot(ring[(i+1)%ring.length][0] - ring[i][0], ring[(i+1)%ring.length][1] - ring[i][1]);
    const o = [...b.gf.o.filter(q => !open.has(q[1])), ...[...open].map(i => [0, i, 0, Math.ceil(len(i) * 100) / 100, 4])].sort((p, q) => p[1] - q[1] || p[2] - q[2]);
    return { ...b, bare: new Set(edges(7, 15)), gf: { d: b.gf.d, g: b.gf.g, f: [], q: [], i: [], o } };
  }
  return b;
}
