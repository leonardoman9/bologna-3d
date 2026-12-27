// Palazzo Paleotti, via Zamboni 25: plan in local metres. Origin in the middle of the front, +u towards Piazza Verdi
// (right seen from via Zamboni), +w out towards the street (so the palace is at w < 0), +y up from its ground floor.
// Footprint from OpenStreetMap; bays, portal and widths measured on photographs (Comune/Street View, Affluences).
export const ORIGIN = [653.25, -289.7], YAW = -2.595476684641163, C = Math.cos(YAW), S = Math.sin(YAW);
export const at = (u, w) => [ORIGIN[0] + u * C + w * S, ORIGIN[1] - u * S + w * C];
export const to = (x, z) => { const dx = x - ORIGIN[0], dz = z - ORIGIN[1]; return [dx * C - dz * S, dx * S + dz * C]; };
export const P1 = [16.56, 0], P2 = [-16.56, 0], P3 = [-19.69, -12.79], P4 = [5.91, -17.71], P5 = [6.22, -13.42], P6 = [13.55, -14.48], P7 = [14.01, -13.13];
export const FP = [P1, P2, P3, P4, P5, P6, P7];
export const HALF = 16.56, FRONT = 33.12;
export const UP = 4.5, CEIL0 = 4.2, CEIL1 = UP + 5.0, EAVE = 11.4;
export const PORTAL = 8.4, WIN = [-13.4, -7.9, -2.6, 2.4, 12.6];      // ground and noble-floor windows share these bays
export const WIN_Y = 5.55, WIN_W = 1.25, WIN_H = 2.5, GRATE_Y = 1.05, GRATE_W = 1.15, GRATE_H = 1.9;
// the courtyard inside the footprint: open court, three portico sides and the front wall with the baroque portal
export const COURT = { u0: -6.0, u1: 2.8, w0: -13.2, w1: -7.4 }, CIN = -7.8, CW = 4.6, CB = -14.9, PORTAL_U = 0.8, PORTAL_W = 1.8;
export const ATRIUM = { u0: 3.4, u1: 13.8, w0: -7.0, w1: -0.5 };
export const STAIR = { u0: -16.0, u1: -14.4, wf: -12.6, wt: -7.6, steps: 24 };
export const LANDING = { u0: -16.0, u1: -14.4, w0: -7.6, w1: -5.6 };
export const CORRIDOR = { u0: -14.4, u1: -7.8, w0: -13.4, w1: -12.6 };
// noble floor: enfilade of three halls along via Zamboni (Prudenza, Paesaggi, the great Salone with its two windows)
export const PRUD = { u0: -14.4, u1: -10.0, w0: -7.0, w1: -0.5 }, PAES = { u0: -10.0, u1: -4.6, w0: -7.0, w1: -0.5 };
export const SALONE = { u0: -4.6, u1: 3.4, w0: -7.0, w1: -0.5 };
export const COURT_PORTAL = { u0: 3.55, u1: 4.45, h: 2.5 };      // doorway from the atrium into the courtyard
export const inRect = (u, w, r) => u > r.u0 && u < r.u1 && w > r.w0 && w < r.w1;
export const inCourt = (u, w) => (u > CIN && u < CW && w > CB && w < COURT.w1);
