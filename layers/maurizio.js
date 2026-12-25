// Bar Maurizio, via Guerrazzi 22, under the portico. After published photos: salmon plaster, a red-framed glass front
// with posters, the green script sign and the red-and-blue "jazz food" tubes over it, a lit "BAR" hanging in the
// portico, small tables with grey chairs outside; inside, a very small room with a wooden counter, shelves full to the
// ceiling with old bottles, radios and televisions, frames and odds and ends on every wall, a slatted wooden ceiling,
// wooden tables and benches. The pictures, posters and the people are ours: nobody is portrayed and no brand copied.
// Local frame: origin on the portico's back wall, +x towards the south (right seen from the portico), +z out of it.
import { venue, sheet, frameAt } from '../lib/luoghi-kit.js';

const A = [635.8, 351.5], B = [639.7, 342.3];
const SALMON = '#c8603f', RED = '#8e2a20', WOOD = '#8a5428', WOOD_D = '#4e2f18', GREY = '#57575a', STEEL = '#c9ccd0';
const X0 = -4.9, X1 = 4.9, ZB = -4.5, H = 3.15;
const DOOR = { x: 1.35, w: 1.5, h: 2.5 };

const MENU = [['Caffè', 1.2, 'caffe'], ['Cappuccino', 1.6, 'cappuccino'], ['Cornetto', 1.3, 'cornetto'], ['Spritz', 4, 'spritz'], ['Negroni', 5, 'negroni'], ['Vino della casa', 3, 'vino'], ['Birra media', 4, 'birramedia'], ['Panino', 4.5, 'panino']];

export async function add(ctx) {
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]), U = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
  const F = frameAt([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], U[1], -U[0]);
  const neon = (g, s, x, y, size, color, font, max) => { g.font = `${size}px ${font}`; g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = color; g.fillText(s, x, y, max); g.shadowBlur = 5; g.fillText(s, x, y, max); g.shadowBlur = 0; g.lineWidth = 1.2; g.strokeStyle = '#ffffffcc'; g.strokeText(s, x, y, max); };
  const atlas = sheet({
    name: [960, 140, null, (g, w, h) => { g.font = 'italic 92px "Snell Roundhand","Brush Script MT",cursive'; neon(g, 'Caffetteria Maurizio', w / 2, h / 2, 92, '#4dff7a', '"Snell Roundhand","Brush Script MT",cursive', w - 30); }],
    jazz: [300, 90, null, (g, w, h) => neon(g, 'JAZZ', w / 2, h / 2, 66, '#4aa8ff', 'Helvetica,Arial,sans-serif')],
    food: [300, 90, null, (g, w, h) => neon(g, 'FOOD', w / 2, h / 2, 66, '#ff4a3c', 'Helvetica,Arial,sans-serif')],
    bar: [420, 150, '#14161c', (g, w, h) => neon(g, 'B A R', w / 2, h / 2, 100, '#6ac0ff', 'Helvetica,Arial,sans-serif')],
    hours: [384, 96, '#1b1a18', (g, w, h, text) => text('aperto dalle 5 alle 22 · chiuso la domenica', w / 2, h / 2, 22, '#e8dcb8', 'Georgia,serif', 400)],
    poster1: [220, 320, '#eee6d2', (g, w, h, text) => { g.fillStyle = '#1d2a4a'; g.fillRect(14, 70, w - 28, 170); g.fillStyle = '#e8b23a'; g.beginPath(); g.arc(w / 2, 155, 56, 0, 7); g.fill(); g.fillStyle = '#1d2a4a'; g.fillRect(w / 2 - 8, 90, 16, 120); text('APERTO PER MUSICA', w / 2, 36, 19, '#222'); text('jazz dal vivo · il giovedì', w / 2, 272, 17, '#222', 'Georgia,serif', 400); text('ingresso libero', w / 2, 298, 15, '#8e2a20'); }],
    poster2: [220, 320, '#8e2a20', (g, w, h, text) => { g.fillStyle = '#f4e6c4'; for (let i = 0; i < 5; i++) g.fillRect(24, 80 + i * 34, w - 48 - (i % 2) * 40, 14); text('TORNEO', w / 2, 40, 40, '#f4e6c4'); text('di briscola', w / 2, 270, 28, '#f4e6c4', 'Georgia,serif', 400); }],
    mural: [384, 384, '#d9b487', (g, w, h) => { g.fillStyle = '#2a211c'; g.beginPath(); g.arc(150, 130, 50, 0, 7); g.fill(); g.fillRect(105, 175, 100, 180); g.fillRect(80, 70, 140, 22); g.fillRect(110, 40, 80, 40); g.strokeStyle = '#2a211c'; g.lineWidth = 26; g.beginPath(); g.moveTo(190, 210); g.lineTo(300, 180); g.lineTo(330, 120); g.stroke(); g.fillStyle = '#e8a23a'; g.beginPath(); g.arc(336, 100, 26, 0, 7); g.fill(); g.fillStyle = '#8e2a20'; g.fillRect(105, 250, 100, 30); }],
    art: [1024, 160, null, (g, w, h) => { let n = 9; const r = () => (n = (n * 75 + 74) % 65537) / 65537;
      for (let i = 0; i < 8; i++) { const x = i * 128; g.fillStyle = ['#2b2420', '#b08a3e', '#5a2a22', '#d8d0bc'][i % 4]; g.fillRect(x + 6, 4, 116, 152); g.fillStyle = ['#e9dfc4', '#2e4a66', '#c9b084', '#3a4a30'][(i * 3) % 4]; g.fillRect(x + 16, 14, 96, 132);
        for (let k = 0; k < 7; k++) { g.fillStyle = `hsl(${r() * 360},45%,${30 + r() * 40}%)`; if (i % 2) g.fillRect(x + 20 + r() * 60, 20 + r() * 90, 12 + r() * 30, 8 + r() * 30); else { g.beginPath(); g.arc(x + 28 + r() * 70, 30 + r() * 100, 6 + r() * 20, 0, 7); g.fill(); } } } }],
    papers: [256, 180, '#efeadd', (g, w, h, text) => { text('IL GIORNALE DEL BAR', w / 2, 22, 20, '#222', 'Georgia,serif'); g.fillStyle = '#88847a'; for (let c = 0; c < 3; c++) for (let i = 0; i < 11; i++) g.fillRect(10 + c * 82, 46 + i * 11, 70 - (i * 17 + c * 9) % 25, 4); }],
  });
  const v = venue(ctx, { id: 'maurizio', F, name: 'Bar Maurizio', sub: 'Via Guerrazzi 22', cat: 'locali', x0: X0, x1: X1, zb: ZB, H, top: 3.6, doors: [DOOR],
    windows: [[-3.6, -.2, .75, 2.5], [2.45, 3.9, .75, 2.5]], atlas, light: 'cosy', lightMore: { gap: 2.2 }, lamp: .34, walls: '#c9a46a', floor: ['#8c4a2c', '#96533a', '#84442a'], tile: .5, ceiling: '#7a4a24', reveal: RED, doorColour: RED,
    open: h => h >= 5 && h < 22 });
  const { b, o } = v;

  // ================================================================ the front under the portico
  { const cuts = [[DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, 0, DOOR.h], [-3.6, -.2, .75, 2.5], [2.45, 3.9, .75, 2.5]];
    const xs = [...new Set([-4.95, 4.95, ...cuts.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], c = xs[i]; if (c - a < .01) continue; const q = cuts.find(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2);
      if (!q) o.box(c - a, 4.1, .05, (a + c) / 2, 1.95, .03, SALMON); else { if (q[2] > 0) o.box(c - a, q[2] + .1, .05, (a + c) / 2, (q[2] - .1) / 2, .03, SALMON); o.box(c - a, 4 - q[3], .05, (a + c) / 2, (4 + q[3]) / 2, .03, SALMON); } }
    // red wooden frames of the glass front, with the glazing bars of the windows
    for (const [a, c, lo, hi] of cuts.slice(1)) { for (const x of [a, (a + c) / 2, c]) o.box(.09, hi - lo + .12, .09, x, (lo + hi) / 2, .07, RED); for (const y of [lo, hi - .5, hi]) o.box(c - a + .09, .08, .09, (a + c) / 2, y, .07, RED); o.box(c - a + .2, .1, .16, (a + c) / 2, lo - .06, .09, RED); }
    for (const s of [-1, 1]) o.box(.14, DOOR.h + .1, .1, DOOR.x + s * (DOOR.w / 2 + .07), (DOOR.h + .1) / 2, .08, RED);
    // signs: the script tube over the windows, the two coloured words under it, the hanging BAR
    o.box(4.4, .56, .05, -1.1, 3.14, .06, '#1b1d1a'); o.card('name', 4.2, .5, -1.1, 3.14, .09, 0, 0, 'screen');
    o.box(2.3, .34, .05, DOOR.x, 2.72, .06, '#17171a'); o.card('jazz', .9, .27, DOOR.x - .5, 2.72, .09, 0, 0, 'screen'); o.card('food', .9, .27, DOOR.x + .55, 2.72, .09, 0, 0, 'screen');
    o.box(.06, .42, .9, -2.6, 3.33, 1.7, '#14161c'); for (const s of [-1, 1]) o.card('bar', .86, .34, -2.6 + s * .034, 3.33, 1.7, s * Math.PI / 2, 0, 'screen'); o.box(.015, .5, .015, -2.6, 3.75, 1.7, GREY);
    o.card('poster1', .48, .7, -4.2, 1.65, .065); o.card('poster2', .44, .64, 4.4, 1.6, .065); o.card('hours', 1.1, .28, -1.9, .48, .065); o.card('poster1', .3, .44, -.55, 1.55, -.02);
    o.box(.42, .3, .14, 4.45, 2.5, .1, '#d8d4ca'); for (let k = 0; k < 5; k++) o.box(.36, .02, .02, 4.45, 2.4 + k * .05, .18, GREY);
  }

  // ================================================================ inside: the counter and what is behind it
  const CX = -1.4, CZ = -2.95, CW = 5.4;
  b.box(CW, 1.04, .5, CX, .52, CZ, WOOD_D); for (let x = CX - CW / 2 + .3; x < CX + CW / 2; x += .6) b.box(.46, .74, .02, x, .55, CZ + .26, WOOD);
  b.box(CW + .1, .06, .66, CX, 1.07, CZ + .03, '#a06a36'); b.cyl(.025, .025, CW, CX, .2, CZ + .36, STEEL, 8, Math.PI / 2);
  v.block(CX, CZ, CW + .1, .66, 1.1);
  b.box(X0 + 4.9 + .06, 1.1, .5, X0 + .03, .55, CZ, WOOD_D);
  // the espresso machine with its cups, the taps, the till, glasses left on the counter
  b.box(.7, .38, .42, -3.4, 1.29, CZ - .02, '#a3251c'); b.box(.72, .05, .44, -3.4, 1.5, CZ - .02, STEEL); for (let i = 0; i < 6; i++) b.cyl(.032, .04, .07, -3.65 + (i % 3) * .2, 1.56 + Math.floor(i / 3) * .072, CZ - .1 + Math.floor(i / 3) * .03, '#f3f0e8', 10); for (const x of [-3.55, -3.25]) b.cyl(.03, .03, .09, x, 1.2, CZ + .23, STEEL, 8);
  b.box(.3, .22, .28, .55, 1.21, CZ, '#3a3a3e'); b.box(.2, .1, .02, .55, 1.37, CZ - .06, '#2f9b6a');
  for (const x of [-.4, .02]) { b.box(.05, .34, .05, x, 1.26, CZ, STEEL); b.box(.06, .1, .06, x, 1.48, CZ, '#1c1c1e'); }
  for (let i = 0; i < 9; i++) { const x = -2.6 + i * .31; b.cyl(.03, .036, .11, x, 1.155, CZ + .12 + (i % 3) * .05, ['#e8743a', '#c9e0ea', '#8a1a20', '#e8b23a'][i % 4], 8); }
  // the back wall: shelves to the ceiling full of bottles, then radios, televisions, cups
  { let n = 11; const inks = ['#2f5a34', '#6a3a1a', '#d8d0bc', '#8a1a20', '#c99a3a', '#1f3a5a', '#3a1a12', '#e8e4da'];
    b.box(8.4, 2.2, .04, -.6, 1.6, ZB + .03, WOOD_D);
    for (const y of [.85, 1.33, 1.81, 2.3]) { b.box(8.4, .04, .24, -.6, y, ZB + .14, WOOD);
      for (let x = -4.7; x < 3.5; ) { n = (n * 37 + 17) % 101; const r = .028 + n % 3 * .009, h = .2 + n % 5 * .03;
        if (n % 17 === 0) { b.box(.34, .22, .16, x + .17, y + .13, ZB + .14, '#7a4a2a'); b.box(.2, .12, .02, x + .14, y + .14, ZB + .23, '#c9b98a'); b.cyl(.02, .02, .02, x + .29, y + .1, ZB + .23, STEEL, 8, 0, Math.PI / 2); x += .4; continue; }
        b.cyl(r, r, h, x + r, y + .02 + h / 2, ZB + .14, inks[n % inks.length], 8); b.cyl(r * .35, r * .35, .08, x + r, y + .06 + h, ZB + .14, inks[(n + 3) % inks.length], 6); x += r * 2 + .016; } }
    for (const [x, w] of [[-4.2, .6], [-1.6, .5], [1.1, .66]]) { b.box(w, .42, .34, x, 2.62, ZB + .2, '#6b4a30'); b.box(w * .66, .3, .02, x - w * .12, 2.62, ZB + .38, '#46584f'); b.cyl(.025, .025, .02, x + w * .36, 2.68, ZB + .38, '#d9c9a0', 8, 0, Math.PI / 2); }
    for (const x of [-3, -.4, 2.4, 3.1]) { b.cyl(.09, .05, .22, x, 2.53, ZB + .18, '#c9a23a', 10); b.ball(.07, x, 2.7, ZB + .18, '#c9a23a'); }
  }
  // frames, a painted figure, a rack of newspapers: every free bit of wall
  b.card('art', 3.2, .5, X0 + .02, 2.05, -2.1, Math.PI / 2); b.card('art', 3.2, .5, X0 + .02, 2.6, -1.9, Math.PI / 2); b.card('mural', 1.25, 1.25, X1 - .02, 1.75, -1.5, -Math.PI / 2); b.card('art', 2.6, .4, X1 - .02, 2.68, -2.2, -Math.PI / 2);
  b.card('papers', .5, .35, X1 - .03, 1.5, -3.5, -Math.PI / 2); b.card('poster2', .34, .5, X1 - .03, 1.55, -2.7, -Math.PI / 2);
  b.box(.3, .04, 3.6, X0 + .16, 1.55, -1.9, WOOD); for (let i = 0; i < 9; i++) { const z = -3.4 + i * .38; if (i % 3 === 0) { b.box(.2, .18, .3, X0 + .18, 1.66, z, '#7a4a2a'); b.box(.02, .1, .18, X0 + .29, 1.66, z, '#c9b98a'); } else b.cyl(.04, .04, .22 + (i % 2) * .08, X0 + .18, 1.7, z, ['#2f5a34', '#8a1a20', '#c99a3a'][i % 3], 8); }
  // the slats of the ceiling and the lamps
  for (let x = X0 + .15; x < X1; x += .3) b.box(.17, .05, -.3 - ZB, x, H - .02, (ZB - .3) / 2, x % .6 < .3 ? '#9a6232' : '#8a5428');
  for (const x of [-3.2, -.8, 1.6, 3.6]) { b.box(.012, .35, .012, x, H - .22, -1.9, GREY); b.cyl(.14, .07, .13, x, H - .44, -1.9, '#2e5a44', 12); b.glow(.08, .04, .08, x, H - .52, -1.9, '#ffd28a'); }

  // who serves
  v.person(-2.2, -3.72, 0, { role: 'clerk' });
  v.service(-1.6, -2.15, { r: 2.1, title: 'Bar Maurizio · al banco', menu: MENU });
  v.service(2.2, -2.2, { r: 1.2, title: 'Bar Maurizio · al banco', menu: MENU });
  v.person(-3.1, -2.2, Math.PI, { role: 'customer' }); v.person(-1.5, -2.25, Math.PI - .5, { role: 'customer' }); v.person(-.85, -2.15, Math.PI + .9, { role: 'customer' }); v.person(.4, -2.25, Math.PI, { role: 'customer' });

  // two small wooden tables by the windows and a bench on the right wall
  const bar = ctx.sit?.venue({ name: 'Bar Maurizio', menu: MENU, paper: true }) ?? null;
  for (const [x, people] of [[-3.2, [1, 0]], [-1.0, [0, 0]]]) { v.table(x, -.95, .62, .62, { colour: WOOD, legs: WOOD_D, pedestal: true });
    for (const [i, s] of [-1, 1].entries()) v.chair(x + s * .62, -.95, -s * Math.PI / 2, { colour: WOOD, legs: WOOD_D, seatVenue: bar, table: { x: x + s * .15, z: -.95 }, person: people[i] ? 'guest' : null }); }
  v.table(3.95, -1.6, .6, 1.3, { colour: WOOD, legs: WOOD_D });
  for (const [i, z] of [-1.95, -1.25].entries()) v.chair(3.28, z, Math.PI / 2, { colour: WOOD, legs: WOOD_D, seatVenue: bar, table: { x: 3.8, z }, person: i ? 'guest' : null });

  // ---------------------------------------------------------------- outside, along the wall under the portico
  let n = 0;
  for (const x of [-3.8, -1.7, 3.6]) { v.table(x, .55, .55, .55, { outside: true, round: true, colour: '#6e6e72', legs: GREY });
    for (const s of [-1, 1]) { n++; v.chair(x + s * .52, .55, -s * Math.PI / 2, { outside: true, colour: GREY, legs: '#3a3a3c', seatVenue: bar, table: { x: x + s * .12, z: .55, top: .75 }, person: n % 3 === 1 ? 'guest' : null }); } }
  v.person(.1, .75, -Math.PI / 2, { role: 'guest' }); v.person(-.5, .8, Math.PI / 2, { role: 'guest' });

  const api = v.done();
  ctx.maurizio = api;
  return api.update;
}
