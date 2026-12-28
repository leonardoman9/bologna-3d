// Via Brenta, Bologna (Savena / Mazzini): the whole street, 269 m from Via Calabria to Via Arno, rebuilt in stage
// from OpenStreetMap footprints, the Comune's civic numbers, Street View (June-July 2026) and public listings, as an
// easter egg: no map entry, no POI, no map highlight and no changelog line. Local coordinates are the game's metres
// from Piazza Maggiore (x east, z south); `s` is metres along the street from Via Calabria and `d` metres sideways
// (positive = south-west / odd numbers, negative = north-east / even numbers).

export const STREET = [
  [3429.8, 1964.0], [3493.5, 2023.7], [3533.6, 2064.1], [3544.9, 2075.9], [3551.6, 2085.1], [3555.2, 2090.2],
  [3562.2, 2099.7], [3565.6, 2104.3], [3574.3, 2116.3], [3596.8, 2142.3], [3605.8, 2152.0], [3609.5, 2155.0], [3615.0, 2158.3],
];
const CUM = [0];
for (let i = 1; i < STREET.length; i++) CUM.push(CUM[i - 1] + Math.hypot(STREET[i][0] - STREET[i - 1][0], STREET[i][1] - STREET[i - 1][1]));
export const LENGTH = CUM[CUM.length - 1];

export function pointAt(s) {
  s = Math.max(0, Math.min(LENGTH - 1e-4, s));
  let i = 1; while (i < STREET.length - 1 && s > CUM[i]) i++;
  const a = STREET[i - 1], b = STREET[i], t = (s - CUM[i - 1]) / (CUM[i] - CUM[i - 1]);
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
  // d positive is the south-west side (odd numbers): normal (-tz, tx)
  const nx = -tz, nz = tx;
  return { x: a[0] + dx * t, z: a[1] + dz * t, tx, tz, nx, nz, s, bearing: Math.atan2(dx, -dz) };
}
export const atSD = (s, d) => { const p = pointAt(s); return [p.x + p.nx * d, p.z + p.nz * d]; };

export function nearestStreet(x, z) {
  let best = { d: 1e9, s: 0, x: 0, z: 0 };
  for (let i = 1; i < STREET.length; i++) {
    const a = STREET[i - 1], b = STREET[i], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    const px = a[0] + dx * t, pz = a[1] + dz * t, dist = Math.hypot(x - px, z - pz);
    if (dist < best.d) best = { d: dist, s: CUM[i - 1] + t * Math.sqrt(L2), x: px, z: pz };
  }
  return best;
}
export const distStreet = (x, z) => nearestStreet(x, z).d;

export const ringCenter = ring => {
  let x = 0, z = 0; for (const q of ring) { x += q[0]; z += q[1]; }
  return [x / ring.length, z / ring.length];
};

// Footprints from data/t/3_1.json (6,3) and data/t/3_2.json (6,4 / 7,4): replacing the generic volumes keeps the
// collision outlines close to the ones the rest of the city already knows.
export const BUILDINGS = [
  { id: 'c1', name: 'Civico 1', tile: '6,3', seed: .885, ring: [[3422.3, 1991.1], [3431.7, 1981.3], [3445.5, 1994.6], [3436.1, 2004.4]],
    h: 13.8, floors: 4, wall: '#c9874d', baseH: 3.5, plinth: '#d6c8ae', roof: '#9c5c43', style: 'c1', entrance: 'south' },
  { id: 'c3', name: 'Civico 3', tile: '6,4', seed: .838, ring: [[3447.3, 2015.3], [3456.7, 2005.6], [3474.2, 2022.6], [3464.7, 2032.2]],
    h: 13.6, floors: 4, wall: '#c97b3f', baseH: 3.4, plinth: '#d2c4a8', roof: '#a15f45', style: 'c3', venue: 'c3' },
  { id: 'pam', name: 'Muro Pam', tile: '6,3', seed: .687, ring: [[3459.9, 1983.5], [3482.4, 1956], [3522.3, 1989.1], [3510.1, 2003.8], [3506.9, 2001.1], [3494, 2016]],
    h: 5.7, floors: 1, wall: '#4b5058', baseH: 3.5, plinth: '#343b46', roof: '#8a8075', style: 'pam', venue: 'pam' },
  { id: 'c5', name: 'Civico 5', tile: '6,4', seed: .515, ring: [[3489.8, 2042.1], [3496.4, 2037.8], [3503.9, 2045.1], [3508, 2051.3], [3503, 2054.5], [3502.2, 2053.2], [3500.5, 2054.3], [3502, 2056.6], [3498.4, 2058.9], [3496.1, 2055.3], [3497.7, 2054.3]],
    h: 9.4, floors: 3, wall: '#e3b55f', baseH: 3.2, plinth: '#d8c7a5', roof: '#9b5b43', style: 'c5' },
  { id: 'c7', name: 'Civico 7', tile: '7,4', seed: .097, ring: [[3501.4, 2070.4], [3504, 2068.9], [3502.8, 2066.9], [3507, 2064.6], [3505.4, 2061.7], [3512.9, 2057.5], [3519.2, 2066.9], [3507.9, 2073.3], [3508.6, 2074.5], [3504.9, 2076.5]],
    h: 7.8, floors: 2, wall: '#e7d7a6', upper: '#a96448', baseH: 3.1, plinth: '#cbbd9f', roof: '#9a5a42', style: 'c7' },
  { id: 'c9', name: 'Civico 9', tile: '7,4', seed: .198, ring: [[3521.4, 2084.2], [3531.6, 2077.6], [3536.9, 2085.8], [3532.2, 2088.9], [3533.7, 2091.3], [3528.3, 2094.8]],
    h: 10.6, floors: 3, wall: '#b66b45', upper: '#b66b45', baseH: 3.1, plinth: '#d9c9a6', roof: '#995a43', style: 'c9' },
  { id: 'c10', name: 'Civico 10/12', tile: '7,4', seed: .228, ring: [[3523.1, 2029.6], [3528.9, 2022.6], [3529.9, 2023.2], [3526.5, 2027.3], [3537.3, 2036.3], [3538.8, 2034.6], [3547.4, 2041.7], [3550.5, 2038.1], [3553.7, 2040.7], [3550.7, 2044.2], [3554.5, 2047.4], [3551.6, 2050.8], [3556.6, 2055.2], [3558.1, 2053.5], [3568.6, 2062.5], [3565.6, 2066], [3523.3, 2031.1], [3523.9, 2030.3]],
    h: 24.8, floors: 8, wall: '#e6e0d2', baseH: 3.5, plinth: '#a8674d', roof: '#8e8578', style: 'c10' },
  { id: 'c14', name: 'Civico 14', tile: '7,4', seed: .896, ring: [[3571.4, 2104.1], [3578.1, 2092.6], [3583.5, 2095.8], [3583.1, 2096.4], [3592.3, 2101.7], [3592.7, 2101], [3598, 2104.1], [3591.5, 2115.4], [3587.5, 2113.1], [3587.8, 2112.5], [3576.1, 2105.8], [3575.7, 2106.6]],
    h: 17.6, floors: 6, wall: '#b96a4d', baseH: 3.2, plinth: '#cbb99d', roof: '#8e8174', style: 'c14' },
  { id: 'c16', name: 'Civico 16', tile: '7,4', seed: .222, ring: [[3600.7, 2136.5], [3603.5, 2130.9], [3604.5, 2131.3], [3609.4, 2121.9], [3608.6, 2121.4], [3611.4, 2116], [3622.9, 2122], [3620.9, 2125.9], [3620, 2125.4], [3613.5, 2138], [3614.4, 2138.5], [3612.3, 2142.5]],
    h: 16.2, floors: 5, wall: '#dfd0b1', baseH: 3.1, plinth: '#c8bda8', roof: '#968b7e', style: 'c16' },
  { id: 'c11', name: 'Civico 11', tile: '7,4', seed: .213, ring: [[3581.2, 2156.9], [3585.8, 2147.6], [3591.8, 2150.6], [3597.5, 2153.7], [3596.3, 2155.8], [3602.4, 2159.1], [3598.5, 2166.3]],
    h: 16.4, floors: 5, wall: '#b56343', baseH: 3.4, plinth: '#c9c0ac', roof: '#8d8174', style: 'c11' },
  { id: 'c11b', name: 'Annesso 11', tile: '7,4', seed: .255, ring: [[3585.8, 2147.6], [3586.8, 2145.5], [3592.8, 2148.5], [3591.8, 2150.6]],
    h: 3.2, floors: 1, wall: '#a47a62', baseH: 3.2, plinth: '#a47a62', roof: '#8d8174', style: 'plain' },
  { id: 'c270', name: 'Via Alfonsine 2/4', tile: '7,4', seed: .728, ring: [[3556.6, 2138.5], [3558.3, 2135.2], [3556.8, 2134.4], [3561.1, 2126.1], [3562.2, 2126.7], [3564.1, 2122.9], [3573.9, 2128], [3570.2, 2135.1], [3572.3, 2136.2], [3567.9, 2144.5]],
    h: 15.6, floors: 5, wall: '#d7b783', baseH: 3.2, plinth: '#cbb994', roof: '#8d8274', style: 'c270', venue: 'deli' },
  { id: 'gar', name: 'Garage 16', tile: '7,4', seed: .272, ring: [[3599.9, 2129.1], [3607.3, 2114.3], [3611.2, 2116.3], [3608.6, 2121.4], [3609.4, 2121.9], [3604.5, 2131.3]],
    h: 3.4, floors: 1, wall: '#bdb5a4', baseH: 3.4, plinth: '#a79f8f', roof: '#8d8379', style: 'plain' },
];
for (const b of BUILDINGS) { b.center = ringCenter(b.ring); b.sifted = true; }

// exact generic volumes to remove from the map tiles (their centres, within 2.5 m)
export const SIFT = BUILDINGS.map(b => ({ x: b.center[0], z: b.center[1], r: 2.6, id: b.id }));

// property line along the street: [from s, to s, offset d from centre line]
export const FENCES = [
  { id: 'c3', s0: 47.2, s1: 72.6, d: 8.4, kind: 'ironBlack', h: 1.6, gate: { s: 60.27, w: 1.7, pillars: true, plaque: '3', open: true }, hedge: .35 },
  { id: 'c5', s0: 96.0, s1: 117.5, d: 8.0, kind: 'ironGrey', h: 1.7, gate: { s: 111.0, w: 3.6, pillars: true, plaque: '5' } },
  { id: 'c7', s0: 122.0, s1: 137.0, d: 8.2, kind: 'ivyWall', h: 2.35, gate: { s: 132.2, w: 3.0, pillars: true, plaque: '7', green: true } },
  { id: 'c9', s0: 148.5, s1: 164.0, d: 8.0, kind: 'meshGreen', h: 1.55, gate: { s: 157.0, w: 1.1, pillars: true, plaque: '9' } },
  { id: 'c10', s0: 113.0, s1: 168.0, d: 6.2, kind: 'lowWall', h: 1.35, gate: { s: 133.0, w: 3.2, ramp: true } },
  { id: 'c14', s0: 196.0, s1: 222.0, d: 7.6, kind: 'ironGrey', h: 1.65, gate: { s: 213.0, w: 3.4, pillars: true, plaque: '14' } },
  { id: 'c16', s0: 234.0, s1: 257.0, d: 6.2, kind: 'whiteFence', h: 1.65, wall: 2.15, gate: { s: 242.0, w: 3.0, plaque: '16' } },
  { id: 'c11', s0: 239.0, s1: 261.0, d: 7.0, kind: 'whitePicket', h: 1.45, gate: { s: 250.6, w: 1.2, plaque: '11' } },
];

export const TREES = [
  // park edge and existing trees are already in the map trees layer; these are the private gardens and street trees
  { x: 3470.55, z: 2016.31, h: 12.0, r: 3.3, trunk: .42, kind: 'cedar' },     // civico 3, big cedar in the front garden
  { x: 3502.2, z: 2048.2, h: 9.5, r: 2.6, trunk: .32, kind: 'cedar' },        // civico 5, big cedar
  { x: 3509.5, z: 2069.0, h: 10.8, r: 3.4, trunk: .48, kind: 'broad' },       // civico 7, old tree
  { x: 3525.1, z: 2086.3, h: 5.2, r: 1.35, trunk: .16, kind: 'olive' },       // civico 9 olives
  { x: 3531.5, z: 2083.4, h: 4.7, r: 1.25, trunk: .14, kind: 'olive' },
  { x: 3581.5, z: 2105.0, h: 10.2, r: 2.6, trunk: .34, kind: 'cedar' },       // civico 14
  { x: 3587.0, z: 2111.5, h: 8.6, r: 2.1, trunk: .28, kind: 'broad' },
  { x: 3610.0, z: 2132.0, h: 5.0, r: 1.3, trunk: .15, kind: 'olive' },        // civico 16 garden
  { x: 3596.5, z: 2160.0, h: 3.6, r: 1.0, trunk: .09, kind: 'ornamental' },   // civico 11 entrance
  { x: 3564.0, z: 2130.0, h: 11.5, r: 3.0, trunk: .3, kind: 'pine' },         // behind 11, via Alfonsine
  { x: 3601.0, z: 2166.0, h: 8.5, r: 1.5, trunk: .2, kind: 'cypress' },       // end corner
  { x: 3478.5, z: 2053.0, h: 5.5, r: 1.2, trunk: .15, kind: 'cypress' },      // garden behind 5
];

export const BINS = [
  // start: large wheelie bins along the park edge (left/north-east, d negative)
  ...Array.from({ length: 9 }, (_, i) => { const p = atSD(10 + i * 1.18, -7.8); return { x: p[0], z: p[1], yaw: -Math.PI / 2, kind: ['grey', 'green', 'grey', 'blue', 'grey', 'grey', 'brown', 'grey', 'green'][i], label: ['ORGANICO', 'VETRO', 'PLASTICA', 'CARTA', 'INDIFFERENZIATO', 'ORGANICO', 'PLASTICA', 'CARTA', 'VETRO'][i] }; }),
  // civico 10/12 cluster on the north-east side
  { x: 3545.0, z: 2041.0, yaw: .95, kind: 'clothes', label: 'ABBIGLI USATI' },
  { x: 3547.8, z: 2043.4, yaw: .85, kind: 'brown', label: 'ORGANICO' },
  { x: 3549.9, z: 2045.4, yaw: .85, kind: 'grey', label: 'PLASTICA' },
  { x: 3552.0, z: 2047.4, yaw: .85, kind: 'blue', label: 'CARTA' },
  { x: 3554.0, z: 2049.4, yaw: .85, kind: 'green', label: 'VETRO' },
  { x: 3556.0, z: 2051.4, yaw: .85, kind: 'grey', label: 'INDIFFERENZIATO' },
];

export const LAMPS = [15, 19, 49, 70, 87, 112, 142, 174, 205, 235, 260].map((s, i) => {
  const d = i % 2 ? 3.9 : -3.9, p = atSD(s, d);
  return { x: p[0], z: p[1], d, s, h: 7.6, double: i === 8 || i === 10 };
});
