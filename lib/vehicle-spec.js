// What a vehicle weighs in three dimensions, one row per type of lib/vehicles.js: the only place these numbers live.
//   com    height of the centre of mass, as a share of the height of the body
//   track  half the distance between the wheels of an axle, as a share of the half width
//   k      radii of gyration, squared, over (half track)² for rolling, (half wheelbase)² for pitching and turning: the
//          normalisation of NHTSA's "Measured Vehicle Inertial Parameters" (SAE 1999-01-1336)
//   hz, damp  the springs: natural frequency, share of the critical damping
//   box    the body is as wide at the top as at the bottom (vans, lorries), instead of narrowing above the belt
// They are starting values for this game from piani/ribaltamento-astra.md, not measurements of single models.
const ROW = {
  mini:      { com: .38, track: .84, k: [.72, .9, .98], hz: 1.6, damp: .42 },
  hatch:     { com: .375, track: .86, k: [.65, .86, .95], hz: 1.55, damp: .4 },
  saloon:    { com: .375, track: .86, k: [.68, .88, .97], hz: 1.45, damp: .4 },
  estate:    { com: .38, track: .86, k: [.68, .88, .97], hz: 1.45, damp: .4 },
  suv:       { com: .405, track: .87, k: [.72, .9, .98], hz: 1.45, damp: .42 },
  ferraresi: { com: .37, track: .87, k: [.6, .84, .94], hz: 1.9, damp: .38 },
  van:       { com: .33, track: .9, k: [.8, .95, 1.02], hz: 1.7, damp: .5, box: true },
  lorry:     { com: .33, track: .9, k: [1.1, 1, 1.1], hz: 1.8, damp: .55, box: true },
  coach:     { com: .38, track: .86, k: [1.1, 1, 1.1], hz: 1.7, damp: .55, box: true },
};
export const G = 9.81;
// however tall the body, its weight is down in the chassis: the half track is never less than this many times its height, so
// that a high van leans in a bend but only a kerb or a blow turns it over
const STANDS = 1.3;
// friction: sheet metal on the road, a tyre that slides, a tyre that holds (shares of the grip in lib/vehicles.js, m/s²)
export const METAL = .42, SLIDES = .85, HOLDS = 1.12;

const made = new Map();
// `v`: its type, and its own size when a downloaded model gives it one
export function bodyOf(v) {
  const t = v.t, H = v.roof || t.h || 1.5, hw = v.hw, hl = v.hl, key = `${t.n} ${H.toFixed(2)} ${hw.toFixed(2)} ${hl.toFixed(2)}`; let s = made.get(key); if (s) return s;
  const r = ROW[t.n] || ROW.saloon, m = t.mass || 1400, half = hw * r.track, wb = (t.wb || hl * 1.3) / 2, w = 2 * Math.PI * r.hz, k = m / 4 * w * w;
  s = { m, H, hw, hl, com: Math.min(H * r.com, half / STANDS), half, wb, wr: t.wr || .32, box: !!r.box, sag: G / (w * w), k, c: 2 * r.damp * Math.sqrt(k * m / 4),
    // pitching (x), turning (y), rolling (z)
    I: { x: r.k[1] * m * wb * wb, y: r.k[2] * m * wb * wb, z: r.k[0] * m * half * half } };
  made.set(key, s); return s;
}
