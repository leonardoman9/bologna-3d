// Biblioteca Walter Bigiavi, via delle Belle Arti 33 (economics and management; Enzo Zacchiroli, 1963–1972). The regional
// heritage record says the front on the street is wide, massive and without openings, with the entrance and the book
// stores above it, and that the reading rooms are at the back, lit softly from above, their upper walls lined with wood.
// The reading room follows the library's own photo on its Affluences page: red floor, dark panelled ceiling with round
// lamps and square vents, translucent white walls under a wooden band, wooden posts, long tables with grey tops, orange
// wooden chairs. No photo of the front or of the entrance was found: brick, bands, doorway and atrium are our guess.
// Local frame: origin on the front, +x towards the west (right seen from via delle Belle Arti), +z out into the street.
import { venue, sheet, frameAt, bookcase } from '../lib/luoghi-kit.js';

const BRICK = '#9a5138', CONCRETE = '#b9b3a6', DARK = '#2c2b2b', WOOD = '#a0672f', WOOD_D = '#74451f', ORANGE = '#c9782e';
const X0 = -11.2, X1 = 1.2, ZB = -21.5, Z0 = -1.2, H = 4.1, PART = -7.4;
const DOOR = { x: -2.2, w: 2.4, h: 2.9 };

export async function add(ctx) {
  const F = frameAt([699.5, -437.2], 0, -1);
  const atlas = sheet({
    name: [900, 150, '#2c2b2b', (g, w, h, text) => { text('BIBLIOTECA WALTER BIGIAVI', w / 2, 58, 56, '#f2b92c'); text('discipline economiche · via delle Belle Arti 33', w / 2, 116, 30, '#e8e4da', undefined, 500); }],
    logo: [360, 320, '#fbfaf6', (g, w, h, text) => { text('B I B L I O', w / 2, 40, 46, '#dca31a'); text('WALTER', w / 2, 112, 72, '#141414'); text('BIGIAVI', w / 2, 188, 72, '#141414'); text('T E C A', w / 2, 260, 46, '#dca31a'); }],
    hours: [220, 260, '#fbfaf6', (g, w, h, text) => { text('ORARI', w / 2, 30, 26, '#8c1f24'); ['lun – ven  8 – 24', 'sabato  8 – 12.45', 'domenica chiuso', '300 posti', 'prestito al banco', 'silenzio'].forEach((s, i) => text(s, w / 2, 74 + i * 30, 19, '#222', undefined, 500)); }],
    desk: [420, 90, '#2c2b2b', (g, w, h, text) => text('PRESTITO · CONSULENZA', w / 2, h / 2, 32, '#f2b92c')],
    hall: [420, 90, '#f4f0e6', (g, w, h, text) => text('SALA DI LETTURA', w / 2, h / 2, 40, '#3a2a1a', 'Georgia,serif')],
    quiet: [256, 90, '#8c1f24', (g, w, h, text) => text('SILENZIO', w / 2, h / 2, 42, '#fff')],
  });
  const v = venue(ctx, { id: 'bigiavi', F, name: 'Biblioteca Walter Bigiavi', sub: 'Via delle Belle Arti 33', cat: 'studio', x0: X0, x1: X1, zb: ZB, z0: Z0, H, doors: [DOOR], atlas,
    light: 'hall', lightMore: { window: [0, -1], gap: 3.2, win: 1.6, depth: 7 }, lamp: .4, walls: '#e6e2d8', floor: ['#a52f24', '#a12c22', '#aa3428'], tile: 1.8, ceiling: '#6e3a2c', reveal: '#3a3838', doorColour: '#262626',
    open: h => h >= 8 || h < .02 });
  const { b, o } = v;

  // ================================================================ the front: a massive wall with only the way in
  { const part = (u0, u1, z) => {
      const hole = DOOR.x - DOOR.w / 2 > u0 && DOOR.x + DOOR.w / 2 < u1;
      for (const [a, c, lo] of hole ? [[u0, DOOR.x - DOOR.w / 2, -.5], [DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, DOOR.h], [DOOR.x + DOOR.w / 2, u1, -.5]] : [[u0, u1, -.5]]) o.box(c - a, 13.2 - lo, .06, (a + c) / 2, (13.2 + lo) / 2, z + .035, BRICK);
      for (let y = .15; y < 13; y += .16) for (const [a, c] of hole && y < DOOR.h ? [[u0, DOOR.x - DOOR.w / 2], [DOOR.x + DOOR.w / 2, u1]] : [[u0, u1]]) o.box(c - a, .012, .004, (a + c) / 2, y, z + .068, '#83412c');
      for (const y of [4.3, 8.1, 11.9]) o.box(u1 - u0, .34, .12, (u0 + u1) / 2, y, z + .1, CONCRETE);
      o.box(u1 - u0 + .1, .5, .3, (u0 + u1) / 2, 13.35, z + .12, CONCRETE);
    };
    part(-5.55, 5.55, 0); part(-11.5, -5.55, -.9);
    // upright concrete fins across the blind wall of the stores
    for (const x of [-9.4, -7, -4.6, 1.6, 4]) o.box(.22, 8.6, .16, x, 8.6, x < -5.55 ? -.78 : .12, CONCRETE);
    // the way in: a dark metal frame and canopy, the name and the hours
    for (const s of [-1, 1]) o.box(.22, DOOR.h + .1, .24, DOOR.x + s * (DOOR.w / 2 + .11), (DOOR.h + .1) / 2, .12, DARK);
    o.box(DOOR.w + .7, .16, 1.0, DOOR.x, DOOR.h + .12, .52, DARK); o.card('name', 4.2, .7, DOOR.x, 3.65, .13);
    o.card('hours', .5, .59, DOOR.x + DOOR.w / 2 + .75, 1.6, .085); o.card('logo', .62, .55, DOOR.x - DOOR.w / 2 - .8, 1.65, .085);
  }

  // ================================================================ the atrium: the desk, the catalogue, the new books
  b.box(3.2, 1.08, .65, -8, .54, -3.6, WOOD_D); b.box(3.3, .05, .74, -8, 1.11, -3.6, '#6f7276'); b.card('desk', 2.1, .45, -8, .66, -3.265);
  for (const x of [-8.8, -7.2]) { b.box(.42, .28, .03, x, 1.4, -3.75, '#101113'); b.box(.05, .15, .05, x, 1.2, -3.75, '#101113'); }
  v.block(-8, -3.6, 3.2, .65, 1.1);
  v.chair(-8, -4.45, 0, { colour: ORANGE }); v.person(-8, -4.45, 0, { sit: true, role: 'clerk' });
  bookcase(v, X0 + .2, -3.6, Math.PI / 2, 4.6, 2.4, { colour: WOOD_D });
  bookcase(v, X1 - .2, -4.2, -Math.PI / 2, 4, 2.4, { colour: WOOD_D });
  v.table(-.9, -2.6, .9, 1.6, { colour: '#8a8d90', legs: WOOD });
  v.person(-.2, -2.7, -Math.PI / 2, { role: 'student' }); v.person(-10.2, -5.4, -Math.PI / 2, { role: 'student' }); v.person(-7.6, -2.6, Math.PI, { role: 'student' });

  // the glazed wooden screen between the atrium and the reading room
  for (const [a, c] of [[X0, -6.8], [-3.6, X1]]) {
    b.box(c - a, 1.0, .12, (a + c) / 2, .5, PART, WOOD); b.glass(c - a, 1.7, .02, (a + c) / 2, 1.85, PART); b.box(c - a, .1, .14, (a + c) / 2, 2.72, PART, WOOD_D);
    for (let x = a + .06; x < c; x += (c - a - .12) / Math.max(1, Math.round((c - a) / 1.3))) b.box(.08, 1.72, .12, x, 1.86, PART, WOOD_D);
    v.wall(a, PART, c, PART);
  }
  b.box(X1 - X0, H - 2.75, .12, (X0 + X1) / 2, (H + 2.75) / 2, PART, '#e6e2d8');
  b.card('hall', 2.2, .47, -5.2, 3.2, PART + .07); b.card('quiet', .9, .32, -2.7, 1.9, PART + .08);

  // ================================================================ the reading room
  // translucent walls under the wooden band
  const glowing = '#f3f1ea';
  for (let x = X0 + .8; x < X1 - .4; x += 1.55) b.glow(1.45, 2.5, .012, x, 1.95, ZB + .01, glowing);
  for (let z = PART - 1; z > ZB + .5; z -= 1.55) for (const [x, ry] of [[X0 + .01, 0], [X1 - .01, 0]]) b.glow(.012, 2.5, 1.45, x, 1.95, z, glowing);
  for (const [y, h] of [[3.45, .5], [.68, .06]]) { b.box(X1 - X0, h, .08, (X0 + X1) / 2, y, ZB + .05, WOOD); for (const x of [X0 + .05, X1 - .05]) b.box(.08, h, PART - ZB, x, y, (PART + ZB) / 2, WOOD); }
  for (let x = X0 + .03; x < X1; x += 1.55) b.box(.09, 2.55, .09, Math.min(x, X1 - .06), 1.95, ZB + .06, WOOD_D);
  // the panelled ceiling, the round lamps and the square vents
  for (let x = X0; x <= X1; x += 1.24) b.box(.025, .02, PART - ZB, x, H - .01, (PART + ZB) / 2, '#4f271d');
  for (let z = PART; z > ZB; z -= 1.2) b.box(X1 - X0, .02, .025, (X0 + X1) / 2, H - .012, z, '#4f271d');
  for (const x of [-8.6, -5, -1.4]) for (const z of [-9.8, -13.4, -17, -20.2]) { b.cyl(.56, .56, .05, x, H - .04, z, '#d9d2c4', 24); b.glow(.01, .01, .01, x, H, z, '#fff'); b.shape(new ctx.THREE.CircleGeometry(.48, 24), x, H - .072, z, '#fff7e4', 0, 'glow', Math.PI / 2); }
  for (const x of [-6.8, -3.2]) for (const z of [-11.6, -18.6]) { b.box(.66, .06, .66, x, H - .04, z, '#c9c6bd'); for (let k = -2; k <= 2; k++) b.box(.5, .012, .05, x, H - .075, z + k * .11, '#6e6a62'); }
  // pairs of wooden posts
  for (const x of [-10.2, -5.2, .2]) for (const z of [-11.1, -17.5]) { for (const s of [-.09, .09]) b.box(.1, H, .16, x + s, H / 2, z, WOOD_D); b.box(.3, .22, .24, x, H - .2, z, WOOD); v.block(x, z, .3, .18, H); }

  const study = ctx.sit?.venue({ name: 'Biblioteca Bigiavi', paper: true }) ?? null;
  let n = 7;
  for (const x of [-7.7, -2.4]) for (const z of [-9.4, -12.6, -15.8, -19]) {
    const t = v.table(x, z, 3.0, 1.15, { colour: '#7d8083', legs: WOOD, mass: 45 }); t.y[1] = 1.0;
    for (const s of [-1, 1]) b.box(3.06, .05, .04, x, .725, z + s * .575, WOOD);
    for (let k = -1; k <= 1; k++) for (const s of [-1, 1]) {
      n = (n * 31 + 17) % 101; const px = x + k * .9, pz = z + s * .28;
      if (n % 4 === 0) { b.box(.34, .035, .24, px, .768, pz, ['#e8e2d0', '#23405e', '#7a2a24'][n % 3]); b.box(.3, .02, .21, px + .02, .796, pz, '#f6f3ea', .25); }
      else if (n % 4 === 1) { b.box(.3, .006, .22, px, .753, pz, '#fbfaf4', .12); b.box(.012, .012, .14, px + .19, .756, pz, '#23405e', .4); }
      else if (n % 7 === 2) { b.cyl(.032, .032, .2, px, .85, pz, '#bfe0ee', 8); b.cyl(.016, .016, .03, px, .965, pz, '#3a7ab8', 8); }
      v.chair(px, z + s * .9, s > 0 ? Math.PI : 0, { colour: ORANGE, legs: '#c4c7ca', seatVenue: study, table: { x: px, z: z + s * .3 }, person: (n >> 1) % 4 === 0 ? 'student' : null });
    }
  }
  v.person(-10.4, -14.2, Math.PI / 2, { role: 'student' });

  const api = v.done();
  ctx.bigiavi = api;
  return api.update;
}
