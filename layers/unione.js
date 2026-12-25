// Sala studio UNIone, via Azzo Gardino 33: the study room on the ground floor of the university's polyvalent centre (the
// only study room the university lists under that name). Front after a published photo of the street (ochre plaster below,
// brick above, red blinds, a glazed door, an iron gate at one end); inside, no photo of the room itself was found: the look
// follows the published photos of the gym of the same building (panel ceiling, square lamps, red pillars, grey floor) and
// the plan of the tables is ours. Local frame: origin in the middle of the south front, +x towards the east.
import { venue, sheet, frameAt, ceilingPanels } from '../lib/luoghi-kit.js';

const A = [-484.1, -805.3], B = [-453.6, -782.8];                    // the front, on the building's own outline
const OCHRE = '#d3a15c', BRICK = '#a8654a', STONE = '#d9b777', RED = '#8c1f24', IRON = '#27282a';
const X0 = -17, X1 = 10, ZB = -11.5, H = 3.4, HALF = 18.95;
const DOOR = { x: -13.6, w: 1.9, h: 2.75 };
const WINDOWS = [-10, -6.4, -2.8, .8, 4.4, 8].map(x => [x - .65, x + .65, .95, 2.85]);

export async function add(ctx) {
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]), U = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
  const F = frameAt([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], -U[1], U[0]);
  const atlas = sheet({
    name: [640, 120, '#f4efe4', (g, w, h, text) => { g.fillStyle = RED; g.fillRect(0, 0, 14, h); text('UNIone', w / 2, 46, 62, RED); text('CENTRO POLIFUNZIONALE · SALA STUDIO', w / 2, 96, 24, '#2b2b2e'); }],
    num: [96, 96, '#f4efe4', (g, w, h, text) => text('33', w / 2, h / 2, 60, '#2b2b2e', 'Georgia,serif')],
    hours: [200, 240, '#fbfaf6', (g, w, h, text) => { text('SALA STUDIO', w / 2, 34, 24, RED); ['lun – ven  9 – 22', 'sabato  9.30 – 19', 'domenica  11 – 19'].forEach((s, i) => text(s, w / 2, 86 + i * 34, 19, '#222', undefined, 500)); text('118 posti', w / 2, 204, 20, '#555', undefined, 500); }],
    quiet: [384, 128, '#8c1f24', (g, w, h, text) => { text('SILENZIO', w / 2, 52, 56, '#fff'); text('si studia · telefoni senza suoneria', w / 2, 100, 21, '#f3d9d9', undefined, 500); }],
    room: [512, 112, '#ece8df', (g, w, h, text) => { text('UNIone', w / 2, 44, 58, RED); text('sala studio', w / 2, 90, 30, '#555', undefined, 500); }],
    board: [384, 256, '#b98f5e', (g, w, h, text) => { for (let i = 0; i < 9; i++) { const x = 14 + (i % 3) * 122, y = 14 + Math.floor(i / 3) * 80; g.fillStyle = ['#fbf9f0', '#f3d94f', '#9fd0cc', '#f0b0b0'][i % 4]; g.fillRect(x, y, 108, 68); text(['CERCO STANZA', 'RIPETIZIONI', 'CORO', 'APPUNTI', 'CALCETTO', 'TANDEM', 'PERSO UN QUADERNO', 'CINEFORUM', 'BICI IN VENDITA'][i], x + 54, y + 20, 14, '#333', undefined, 700, 100); g.fillStyle = '#77736a'; for (let k = 0; k < 3; k++) g.fillRect(x + 10, y + 36 + k * 9, 88 - (k * 31 + i * 17) % 40, 3); } }],
    vend: [256, 416, '#1f2a44', (g, w, h, text) => { g.fillStyle = '#0d1220'; g.fillRect(16, 60, 170, 270); for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) { g.fillStyle = ['#d84a3a', '#e8b23a', '#4a9a5a', '#d8d4c8', '#3a7ab8'][(r * 3 + c) % 5]; g.fillRect(26 + c * 40, 72 + r * 52, 26, 34); g.fillStyle = '#8890a0'; g.fillRect(22 + c * 40, 110 + r * 52, 34, 4); } text('MERENDE', w / 2, 32, 34, '#fff'); g.fillStyle = '#c9ccd0'; g.fillRect(200, 110, 40, 90); g.fillStyle = '#0a0a0a'; g.fillRect(40, 352, 130, 40); }],
    coffee: [256, 416, '#4a1418', (g, w, h, text) => { text('CAFFÈ', w / 2, 36, 40, '#fff'); g.fillStyle = '#f2e6d0'; g.fillRect(30, 70, 196, 140); ['espresso', 'lungo', 'cappuccino', 'cioccolata', 'tè al limone'].forEach((s, i) => text(s, w / 2, 90 + i * 25, 18, '#3a2015', undefined, 500)); g.fillStyle = '#111'; g.fillRect(60, 240, 136, 110); g.fillStyle = '#c9ccd0'; g.fillRect(100, 246, 56, 18); }],
    yard: [384, 256, '#cfe0ea', (g, w) => { g.fillStyle = '#d8b476'; g.fillRect(0, 90, w, 166); g.fillStyle = '#a8654a'; g.fillRect(0, 70, w, 30); g.fillStyle = '#6a4a3a'; for (let x = 30; x < w; x += 90) g.fillRect(x, 122, 40, 70); g.fillStyle = '#5c7a44'; for (let x = 10; x < w; x += 70) { g.beginPath(); g.arc(x, 214, 34, 0, 7); g.fill(); } g.fillStyle = '#8c8a80'; g.fillRect(0, 226, w, 30); }],
  });
  const v = venue(ctx, { id: 'unione', F, name: 'Sala studio UNIone', sub: 'Via Azzo Gardino 33', cat: 'studio', x0: X0, x1: X1, zb: ZB, H, doors: [DOOR], windows: WINDOWS, atlas, light: 'hall',
    lightMore: { gap: 3.2 }, lamp: .4, walls: '#efece5', floor: ['#8f8e89', '#94938e', '#8a8984'], tile: 1.2, reveal: STONE, open: h => h >= 9 && h < 22 });
  const { b, o } = v;

  // ================================================================ the front on via Azzo Gardino
  { const cuts = [[DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, 0, DOOR.h], ...WINDOWS];
    const xs = [...new Set([-HALF, HALF, ...cuts.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], c = xs[i]; if (c - a < .01) continue; const q = cuts.find(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2);
      if (!q) o.box(c - a, 4.55, .05, (a + c) / 2, 1.725, .03, OCHRE); else { if (q[2] > 0) o.box(c - a, q[2] + .55, .05, (a + c) / 2, (q[2] - .55) / 2, .03, OCHRE); o.box(c - a, 4 - q[3], .05, (a + c) / 2, (4 + q[3]) / 2, .03, OCHRE); } }
    o.box(HALF * 2, 4.6, .05, 0, 6.3, .03, BRICK);
    for (let y = 4.14; y < 8.55; y += .13) o.box(HALF * 2, .012, .006, 0, y, .058, '#8a4e39');
    o.box(HALF * 2, .16, .1, 0, 4.02, .07, STONE); o.box(HALF * 2 + .2, .3, .24, 0, 8.7, .1, STONE); o.box(HALF * 2 + .3, .1, .36, 0, 8.9, .14, '#8d4a36');
    // ground-floor windows: stone frame, the red blind half down
    WINDOWS.forEach(([a, c, lo, hi], i) => { const x = (a + c) / 2, w = c - a;
      for (const s of [-1, 1]) o.box(.14, hi - lo + .24, .09, x + s * (w / 2 + .07), (lo + hi) / 2, .07, STONE);
      o.box(w + .28, .14, .09, x, hi + .07, .07, STONE); o.box(w + .34, .1, .16, x, lo - .05, .1, STONE);
      const drop = [.5, .8, .35, .62, .5, .42][i]; o.box(w - .04, drop, .025, x, hi - drop / 2, .05, RED); o.box(w - .02, .04, .045, x, hi - drop, .055, '#5c1216'); });
    // first floor: tall windows with red awnings and iron guards
    for (let x = -16.6; x < 17; x += 3.6) {
      for (const s of [-1, 1]) o.box(.13, 2.35, .08, x + s * .72, 6.15, .08, STONE); o.box(1.56, .13, .08, x, 7.36, .08, STONE); o.box(1.66, .1, .18, x, 4.98, .12, STONE);
      o.box(1.3, 2.26, .02, x, 6.16, .06, '#3d4a52'); o.box(.05, 2.26, .03, x, 6.16, .075, '#d9d2c2'); o.box(1.3, .05, .03, x, 6.5, .075, '#d9d2c2');
      o.box(1.34, .5, .14, x, 7.04, .15, RED, 0, 0, -.45);
      for (let k = -5; k <= 5; k++) o.box(.022, .95, .022, x + k * .125, 5.52, .2, IRON); o.box(1.36, .045, .05, x, 6.0, .2, IRON); o.box(1.36, .03, .04, x, 5.12, .2, IRON);
    }
    o.box(.09, 8.6, .09, 12.2, 4.3, .1, '#77736a');                  // the drainpipe
    // the door's frame, the canopy, the sign and the hours
    for (const s of [-1, 1]) o.box(.2, DOOR.h + .2, .12, DOOR.x + s * (DOOR.w / 2 + .1), (DOOR.h + .2) / 2, .09, STONE);
    o.box(DOOR.w + .6, .18, .14, DOOR.x, DOOR.h + .14, .1, STONE); o.box(DOOR.w + .9, .09, .8, DOOR.x, DOOR.h + .32, .44, '#8d9093');
    o.card('name', 2.6, .49, DOOR.x, 3.57, .085); o.card('num', .3, .3, DOOR.x + 1.42, 2.4, .085); o.card('hours', .42, .5, DOOR.x + 1.46, 1.55, .085);
    // the iron gate at the far end, shut
    o.box(2.9, 3.35, .02, 15.4, 1.68, .065, '#3b3a36'); for (let x = 14; x <= 16.81; x += .17) o.box(.035, 3.25, .035, x, 1.66, .11, IRON); for (const y of [.25, 1.15, 2.75, 3.2]) o.box(2.9, .07, .05, 15.4, y, .11, IRON);
  }

  // ================================================================ inside
  ceilingPanels(v, X0, X1, -.3, ZB, 3, 2.6);
  b.box(X1 - X0, .09, .03, (X0 + X1) / 2, .06, ZB + .02, '#77756f');
  // the back wall: windows onto the courtyard (painted), radiators, the notices
  for (const x of [-7.6, -3.4, .8, 5]) { b.card('yard', 2.2, 1.5, x, 1.85, ZB + .02); for (const s of [-1, 0, 1]) b.box(.05, 1.54, .05, x + s * 1.1, 1.85, ZB + .04, '#d9d7d0'); b.box(2.3, .06, .1, x, 1.08, ZB + .06, '#d9d7d0'); b.box(2.3, .06, .05, x, 2.63, ZB + .04, '#d9d7d0');
    for (let k = 0; k < 14; k++) b.box(.06, .55, .09, x - .72 + k * .11, .45, ZB + .1, '#e2e0da'); }
  b.card('quiet', 1.5, .5, -10.6, 2.35, ZB + .02); b.card('room', 3, .66, -1.3, 3.02, ZB + .02); b.card('board', 1.7, 1.13, -13.2, 1.6, ZB + .02);
  // two red pillars down the middle
  for (const x of [-8.1, 1.3]) { b.box(.42, H, .42, x, H / 2, -5.9, '#a12a2c'); v.block(x, -5.9, .42, .42, H); }

  // the reception desk by the door, with whoever looks after the room
  b.box(2.2, 1.05, .6, -15.2, .53, -3.6, '#e4e1da'); b.box(2.28, .05, .68, -15.2, 1.08, -3.6, '#6a6c70'); b.box(2.22, .25, .015, -15.2, .7, -3.29, '#a12a2c');
  b.box(.4, .27, .03, -14.8, 1.36, -3.72, '#101113'); b.box(.05, .14, .05, -14.8, 1.17, -3.72, '#101113'); v.block(-15.2, -3.6, 2.2, .6, 1.08);
  v.chair(-15.4, -4.35, 0, { colour: '#8c1f24' }); v.person(-15.4, -4.35, 0, { sit: true, role: 'clerk' });

  // the machines for coffee and snacks, the water, the bins: at the west end
  [['coffee', -8.2], ['vend', -9.3]].forEach(([name, z]) => { b.box(.7, 1.86, .9, X0 + .37, .93, z, '#2b2d33'); b.card(name, .82, 1.78, X0 + .73, .93, z, Math.PI / 2); v.block(X0 + .37, z, .7, .9, 1.86); });
  b.cyl(.17, .17, .95, X0 + .3, .49, -10.4, '#dfe3e6', 12); b.cyl(.15, .15, .4, X0 + .3, 1.17, -10.4, '#8cc4e0', 12); v.prop(X0 + .3, -10.4, .19, .19, .008, 1.38, 18);
  for (const [x, c] of [[-15.4, '#3a6a3a'], [-14.8, '#2f5a8a'], [-14.2, '#b08a2a']]) { b.box(.42, .7, .36, x, .362, ZB + .3, c); b.box(.44, .05, .38, x, .735, ZB + .3, '#2b2b2e'); v.prop(x, ZB + .3, .23, .2, .008, .77, 4); }

  // ---------------------------------------------------------------- the long tables
  const study = ctx.sit?.venue({ name: 'Sala studio UNIone', paper: true }) ?? null;
  let n = 0;
  for (const x of [-11.4, -6.3, -1.7, 3.2, 7.6]) for (const z of [-3.2, -8.5]) {
    const t = v.table(x, z, 3.1, 1.05, { turn: Math.PI / 2, colour: '#e6e4de', legs: '#55585d', mass: 40 }); t.y[1] = 1.18;
    // what is left on them: laptops, books, a bottle; all part of the table
    for (let k = -1; k <= 1; k++) for (const s of [-1, 1]) {
      n = (n * 31 + 17) % 101; const px = x + s * .22, pz = z + k * .95;
      if (n % 5 < 2) { b.box(.24, .016, .34, px, .758, pz, '#b9bcc0'); b.box(.014, .23, .34, px - s * .14, .87, pz, '#2b2c30', 0, s * .22); b.glow(.004, .18, .28, px - s * .128, .875, pz, '#7fa6c8'); }
      else if (n % 5 === 2) { b.box(.3, .035, .22, px, .768, pz, ['#7a2a24', '#23405e', '#3d5a3a'][n % 3]); b.box(.28, .02, .2, px + .01, .796, pz, '#efe9da', .2); }
      else if (n % 5 === 3) { b.box(.22, .006, .3, px, .753, pz, '#f6f4ec', .1); b.cyl(.035, .035, .2, px + s * .08, .85, pz + .2, '#3a7ab8', 8); }
    }
    for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) {
      const cz = z + k * .95, cx = x + s * .86; n = (n * 31 + 17) % 101;
      v.chair(cx, cz, -s * Math.PI / 2, { seatVenue: study, table: { x: x + s * .25, z: cz }, person: n % 6 === 0 ? 'student' : null });
    }
  }
  v.person(-13.2, -10.2, Math.PI, { role: 'student' });            // reading the notices
  v.person(X0 + 1.4, -8.4, -Math.PI / 2, { role: 'student' });     // at the coffee machine

  const api = v.done();
  ctx.unione = api;
  return api.update;
}
