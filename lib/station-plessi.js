// The buildings of Bologna Centrale that stand apart from the passenger building (plan block 7f): the two signal towers over
// the tracks (Cabina A at the west throat, Cabina B at the east one, after photographs on Wikimedia Commons), and the list of
// the map's own blocks that are painted as railway buildings, or sunk because nothing stands there. Station coordinates.
import { PLASTER, GLASS, METAL, CONCRETE, col } from './places-kit.js';
import { at } from './station-plan.js';

const OCHRE = '#cda870', RAIL_RED = '#b7765c', GREY = '#b4b2ad';
// Map blocks by the centre of their box [u, d]; they stay the city's own (they break like any other house)
export const PAINT = [
  // viale Pietramellara: RFI's control centre, the offices, Italferr (FER's house is already one of the station's own)
  ...[[-406.4, -61.6], [-406.4, -63.6], [-404.5, -41.4], [-392.7, -51.8], [-388.1, -63.5], [-424.7, -38.1], [-457.4, -28.2], [-232.6, -44.3], [-209.4, -44.8], [-178.2, -45.2]].map(c => ({ c, col: OCHRE, st: 1 })),
  // east of the passenger building, along platform 1 and Piazzale Est
  ...[[151.2, -16.3], [237.8, 7], [357, -18.6]].map(c => ({ c, col: OCHRE, st: 1 })),
  // the sheds along the tracks, west
  ...[[-490.7, -31.5], [-386.7, 22.7], [-378.6, -45.1], [-356, -41], [-355.6, -35.4], [-333, -45.3], [-256.2, -46.2], [-251.1, -44.2], [-238.5, 94.3], [81.1, 93.6]].map(c => ({ c, col: RAIL_RED, st: 1, k: 'house' })),
  // the car park over Piazzale Est's side
  { c: [421.3, 135.5], col: GREY, st: 3, k: 'plain' },
];
// the underground hall of the high-speed station (OSM way 447911005, level -2) that the map raises as a house 14 m high
const HALL_BELOW = [[-365.7, 126.1]];
export const TOWERS = [
  { id: 'A', u0: -390, u1: -381, d0: 36, d1: 64, legs: [41.5, 57.5], wall: '#cbbf9f', frame: '#a89c80', floors: 3 },
  { id: 'B', u0: 344.5, u1: 355, d0: 31.7, d1: 57.7, legs: [35.5, 55], wall: '#a9a295', frame: '#8a857a', floors: 2 },
];
export const SUNK = [...HALL_BELOW,
  // the pieces the map stacks where the two towers are
  [-385.4, 49.6], [-385.5, 49.8], [-385.5, 59.5], [-385.4, 40], [-385.4, 43.4], [-385.6, 56], [-385.5, 49.6],
  [349.5, 44.7], [349.6, 34.7], [349.6, 54.6], [349.5, 38.6], [349.6, 50.6], [344.1, 44.8], [355.1, 44.5]];

// Name boards on the street fronts: [text, u, d of the wall, height, width, style]. Each has its own colours, lettering,
// frame and device (lib/station-plessi.js, paintSign); the names are altered, the logos invented
export const SIGNS = [
  ['RFl Rete · Sala Esercizio', -404.5, -48, 3.7, 6.4, 'rete'], ['ITALFER', -209.4, -52.8, 3.7, 3.6, 'studio'],
  ['FERR · Ferrovie Emiliane', -146.3, -54.9, 5.72, 4.4, 'emilia'], ['HELP CENTER', 357, -21.3, 3, 3.4, 'aiuto'],
];
const LOOK = {
  rete: { bg: '#e9e6dc', fg: '#1d4a38', edge: '#1d4a38', accent: '#a8322a', font: '700 46px "Gill Sans", Helvetica, sans-serif' },
  studio: { bg: '#2a2d31', fg: '#e8e4da', edge: '#9aa0a6', accent: '#4f8fc0', font: '300 62px Futura, "Century Gothic", sans-serif' },
  emilia: { bg: '#efe4c8', fg: '#5a1f1a', edge: '#5a1f1a', accent: '#2f6b4a', font: 'italic 700 42px Georgia, serif' },
  aiuto: { bg: '#f4f1e8', fg: '#b4512a', edge: '#b4512a', accent: '#e8a23c', font: '800 52px "Trebuchet MS", sans-serif' },
};
export function paintSign(g, W, H, text, style) {
  const s = LOOK[style], h = H / 2;
  g.fillStyle = s.bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = s.edge; g.lineWidth = 5; g.strokeRect(4, 4, W - 8, H - 8); g.lineWidth = 1.5; g.strokeRect(11, 11, W - 22, H - 22);
  g.fillStyle = g.strokeStyle = s.accent; g.lineWidth = 5; g.lineCap = 'round';
  if (style === 'rete') { for (const x of [34, 58]) { g.beginPath(); g.moveTo(x, H - 20); g.lineTo(x < 46 ? 44 : 48, 20); g.stroke(); } for (let y = 30; y < H - 20; y += 14) g.fillRect(34, y, 24, 4); }
  else if (style === 'studio') { for (let i = 0; i < 3; i++) g.fillRect(28 + i * 15, 62 - i * 16, 9, i * 16 + 14); g.fillRect(W * .2, H - 19, W * .6, 3); }
  else if (style === 'emilia') { g.beginPath(); g.arc(46, h, 24, 0, 7); g.fill(); g.strokeStyle = s.bg; g.beginPath(); g.moveTo(34, h + 8); g.quadraticCurveTo(46, h - 22, 58, h + 8); g.stroke(); }
  else { g.beginPath(); g.arc(44, h, 22, 0, 7); g.fill(); g.fillStyle = s.bg; g.fillRect(40, h - 14, 8, 28); g.fillRect(30, h - 4, 28, 8); }
  g.fillStyle = s.fg; g.font = s.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2 + 30, h + 2, W - 100);
}

// A signal tower: concrete legs astride open ground between two groups of tracks, glazed floors jutting out further at each
// level, flat roofs, an iron stair up the face towards the station. `clock` gives where its clock hangs.
const STAIR = 8;                         // how far from the middle the iron stair climbs: clear of the track that runs beside the tower
export const clockOf = T => ({ u: T.u0 < 0 ? T.u1 + .02 : T.u0 - .02, d: (T.d0 + T.d1) / 2, y: 7.9, side: T.u0 < 0 ? 1 : -1 });
export function* tower(K, T) {
  K.edge(at(0, 0), at(38.55, 0));
  const { u0, u1, d0, d1, legs, wall, frame, floors } = T, mu = (u0 + u1) / 2, side = u0 < 0 ? 1 : -1;
  const slab = (a, b, c, e, y0, y1, color) => K.box(a, b, y0, y1, -e, -c, CONCRETE, color, { bottom: true, back: true });
  const [la, lb] = legs;
  for (const u of [u0 + 1.2, u1 - 1.2]) for (const d of legs) {
    slab(u - .55, u + .55, d - .7, d + .7, -.8, 5.3, frame);
    // the brackets that carry the floor above, like the haunches of an arch
    for (const [s, n] of [[-1, 3], [1, 3]]) for (let i = 0; i < n; i++) { const w = .55 * (i + 1); slab(u - .5, u + .5, s < 0 ? d - .7 - w : d + .7, s < 0 ? d - .7 : d + .7 + w, 5.3 + i * .3 - .3, 5.3 + i * .3, frame); }
  }
  yield;
  // a storey: slab, sill, a band of glazing between mullions, lintel
  const storey = (a, b, c, e, y, h, sill, mull) => {
    slab(a - .15, b + .15, c - .15, e + .15, y - .25, y, frame);
    slab(a, b, c, e, y, y + sill, wall);
    const g0 = y + sill, g1 = y + h - .45;
    for (const [w, from, to] of [[c, a, b], [e, a, b]]) { const z = -w, out = w === c ? .0 : 0;
      K.box(from + .06, to - .06, g0, g1, z - .04 + out, z + .01 + out, GLASS, '#2f3b40', { back: true });
      for (let u = from; u <= to + 1e-6; u += (to - from) / Math.round((to - from) / mull)) K.box(u - .06, u + .06, g0, g1, z - .08, z + .08, PLASTER, wall, { back: true }); }
    for (const [u, from, to] of [[a, c, e], [b, c, e]]) {
      K.box(u - .03, u + .03, g0, g1, -to + .06, -from - .06, GLASS, '#2f3b40', { back: true });
      for (let d = from; d <= to + 1e-6; d += (to - from) / Math.round((to - from) / mull)) K.box(u - .08, u + .08, g0, g1, -d - .06, -d + .06, PLASTER, wall, { back: true }); }
    K.box(a + .06, b - .06, (g0 + g1) / 2 - .03, (g0 + g1) / 2 + .03, -c - .02, -c + .06, PLASTER, wall);
    slab(a, b, c, e, g1, y + h, wall);
  };
  storey(u0 + .7, u1 - .7, la - 2.3, lb + 2.3, 6.4, 2.9, .9, 1.25); yield;
  storey(u0 + .1, u1 - .1, d0 + 1.2, d1 - 1.2, 9.55, floors > 2 ? 2.6 : 3, .85, 1.1); yield;
  const top = floors > 2 ? 12.15 : 12.55;
  slab(u0 - .5, u1 + .5, d0, d1, top, top + .28, frame);
  if (floors > 2) { storey(u0 + 1, u1 - 1, d0 + 3, d1 - 3, 12.68, 2.2, .7, 1.6); slab(u0 + .5, u1 - .5, d0 + 2.5, d1 - 2.5, 14.88, 15.06, frame); }
  // the iron stair: flights to and fro up the face towards the station, with its posts
  const x = side > 0 ? u1 : u0 - 1.3, md = (d0 + d1) / 2 - STAIR, IRON = '#3b4245';
  for (const u of [x + .06, x + 1.24]) for (const d of [md - 1.7, md + 1.7]) K.rod([u, -.5, -d], [u, 10.6, -d], .05, .05, METAL, IRON, 5);
  for (let f = 0; f < 5; f++) { const y = f * 1.92, dir = f % 2 ? -1 : 1, from = md - dir * 1.35, to = md + dir * 1.35, u = f % 2 ? x + .68 : x + .06, w = .56;
    for (let i = 0; i < 10; i++) { const d = from + (to - from) * (i + .5) / 10, yy = y + (i + 1) * .19; K.box(u, u + w, yy - .04, yy, -d - .14, -d + .14, METAL, IRON, { bottom: true, back: true }); }
    for (const uu of [u, u + w]) K.rod([uu, y + 1.05, -from], [uu, y + 2.97, -to], .025, .025, METAL, IRON, 4);
    K.box(x, x + 1.3, y + 1.86, y + 1.92, -to - dir * .02 - .35, -to - dir * .02 + .35, METAL, IRON, { bottom: true, back: true }); }
  yield;
  // the housing of the clock, on the face towards the station
  const c = clockOf(T);
  K.box(c.u - .12, c.u + .12, c.y - .85, c.y + .85, -c.d - .85, -c.d + .85, METAL, col('#2a2e30'), { bottom: true, back: true });
  K.world(); yield;
}
// what stops a walker: the four legs and the cage of the stair
export function towerWalls(geo, T) {
  const block = (a, b, c, e) => { const r = [at(a, c), at(b, c), at(b, e), at(a, e)]; r.forEach((p, i) => geo.addWall(p, r[(i + 1) % 4])); };
  for (const u of [T.u0 + 1.2, T.u1 - 1.2]) for (const d of T.legs) block(u - .55, u + .55, d - .7, d + .7);
  const x = T.u0 < 0 ? T.u1 : T.u0 - 1.3, md = (T.d0 + T.d1) / 2 - STAIR;
  block(x, x + 1.3, md - 1.75, md + 1.75);
}
