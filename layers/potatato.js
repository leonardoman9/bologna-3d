// POTATATO, the fries place at via San Vitale 80/a (name chosen by the owner of the map). After published photos of
// the real shop: a red front with a big yellow lightbox name, an open counter window, orange-red walls, menu boards
// over the fryers, drinks fridges, big upside-down sauce dispensers on a white frame, paper cones, white plastic chairs
// outside and a queue under the portico. The lettering, the cone on the sign and the people are ours.
// Local frame: origin on the shop wall under the portico, +x to the reader's right, +z out towards the street.
import { venue, sheet, frameAt } from '../lib/luoghi-kit.js';

const RED = '#b5261a', ORANGE = '#e0662a', YELLOW = '#f2b81c', WHITE = '#f2efe8', STEEL = '#c3c8cb', DARK = '#3a2a24';
const X0 = -2.8, X1 = 2.9, ZB = -5.4, H = 3.15;
const DOOR = { x: -1.55, w: 1.7, h: 2.55 }, WIN = [-.35, 2.45, .95, 2.45];

const MENU = [['Cartoccio di patatine', 3.5, 'patatine'], ['Cartoccio grande', 5, 'patatone'], ['Bibita', 2, 'bibita'], ['Birra media', 4, 'birramedia'], ['Acqua', 1, 'acqua']];
const SAUCES = [['#b8241a', 'ketchup'], ['#f4efe2', 'maionese'], ['#e2a41c', 'senape'], ['#e8a070', 'rosa'], ['#5f7f28', 'pesto'], ['#8a3a1a', 'bbq']];

export async function add(ctx) {
  const F = frameAt([830, -38.78], -.079, .997);
  await ctx.tiles.ensure(F.x, F.z, 60).catch(() => {});
  const cone = (g, x, y, s) => {
    g.fillStyle = '#f6c83a'; for (let i = -5; i <= 5; i++) g.fillRect(x + i * 9 * s - 4 * s, y - (70 - Math.abs(i) * 6 + (i & 1) * 16) * s, 8 * s, 74 * s);
    g.fillStyle = '#c42a1a'; g.beginPath(); g.moveTo(x - 58 * s, y); g.lineTo(x + 58 * s, y); g.lineTo(x + 22 * s, y + 92 * s); g.lineTo(x - 22 * s, y + 92 * s); g.fill();
    g.fillStyle = '#fff4d8'; g.fillRect(x - 45 * s, y + 18 * s, 90 * s, 14 * s);
  };
  const atlas = sheet({
    name: [1100, 220, RED, (g, w, h, text) => { g.strokeStyle = YELLOW; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16); cone(g, 110, 100, 1); cone(g, w - 110, 100, 1); g.fillStyle = '#ffd23a'; g.font = '900 140px "Arial Black",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.strokeStyle = '#5a0c06'; g.strokeText('POTATATO', w / 2, h / 2 + 4, w - 400); g.fillText('POTATATO', w / 2, h / 2 + 4, w - 400); }],
    hang: [384, 128, YELLOW, (g, w, h, text) => text('POTATATO', w / 2, h / 2, 56, '#8a1a12', '"Arial Black",Impact,sans-serif', w - 30)],
    menu1: [420, 300, '#17130f', (g, w, h, text) => { text('LE PATATE', w / 2, 38, 34, '#ffd23a'); [['Cartoccio', '3,50'], ['Cartoccio grande', '5,00'], ['Spicchi', '4,00'], ['Con wurstel', '5,50']].forEach(([n, p], i) => { g.fillStyle = '#f4ecd8'; g.font = '600 26px Georgia'; g.textAlign = 'left'; g.fillText(n, 22, 98 + i * 48); g.textAlign = 'right'; g.fillStyle = '#ffd23a'; g.fillText(p, w - 22, 98 + i * 48); }); }],
    menu2: [420, 300, '#17130f', (g, w, h, text) => { text('LE SALSE', w / 2, 38, 34, '#ffd23a'); SAUCES.forEach(([c, n], i) => { const x = 40 + (i % 2) * 200, y = 100 + Math.floor(i / 2) * 68; g.fillStyle = c; g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill(); g.fillStyle = '#f4ecd8'; g.font = '600 25px Georgia'; g.textAlign = 'left'; g.fillText(n, x + 32, y); }); }],
    menu3: [420, 300, '#17130f', (g, w, h, text) => { text('DA BERE', w / 2, 38, 34, '#ffd23a'); [['Bibita', '2,00'], ['Birra media', '4,00'], ['Acqua', '1,00']].forEach(([n, p], i) => { g.fillStyle = '#f4ecd8'; g.font = '600 26px Georgia'; g.textAlign = 'left'; g.fillText(n, 22, 100 + i * 52); g.textAlign = 'right'; g.fillStyle = '#ffd23a'; g.fillText(p, w - 22, 100 + i * 52); }); cone(g, w / 2, 245, .45); }],
    notice: [220, 160, WHITE, (g, w, h, text) => { text('SOLO AL BANCO', w / 2, 40, 22, '#b5261a'); text('si ordina,', w / 2, 80, 20, '#222', 'Georgia,serif', 400); text('si paga, si aspetta', w / 2, 108, 20, '#222', 'Georgia,serif', 400); }],
    poster: [220, 300, ORANGE, (g, w, h, text) => { text('TUTTI I TIPI', w / 2, 40, 27, '#fff4d8'); text('DI PATATE', w / 2, 74, 27, '#fff4d8'); cone(g, w / 2, 160, 1.05); }],
    here: [500, 100, YELLOW, (g, w, h, text) => { text('ORDINA QUI · CASSA', w / 2, h / 2 + 2, 42, '#7a140c'); }],
    out: [220, 320, '#17130f', (g, w, h, text) => { text('PATATINE', w / 2, 40, 30, '#ffd23a'); text('fritte al momento', w / 2, 76, 18, '#f4ecd8', 'Georgia,serif', 400); cone(g, w / 2, 170, .95); text('da € 3,50', w / 2, 292, 28, '#ffd23a'); }],
  });
  const v = venue(ctx, { id: 'potatato', F, name: 'POTATATO', sub: 'Via San Vitale 80/a', cat: 'locali', x0: X0, x1: X1, zb: ZB, H, top: 3.6, doors: [DOOR], windows: [WIN], atlas,
    light: 'shop', lightMore: { gap: 2 }, lamp: .36, walls: ORANGE, floor: ['#d8d2c4', '#cfc8b8'], tile: .45, ceiling: '#efe9dc', reveal: DARK, doorColour: DARK,
    open: h => h >= 11 || h < 1.5 });
  const { b, o } = v;

  // ================================================================ the front under the portico
  { const cuts = [[DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, 0, DOOR.h], WIN];
    const xs = [...new Set([-2.85, 2.95, ...cuts.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], c = xs[i]; if (c - a < .01) continue; const q = cuts.find(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2);
      if (!q) o.box(c - a, 3.9, .05, (a + c) / 2, 1.85, .03, RED); else { if (q[2] > 0) o.box(c - a, q[2] + .1, .05, (a + c) / 2, (q[2] - .1) / 2, .03, RED); o.box(c - a, 3.8 - q[3], .05, (a + c) / 2, (3.8 + q[3]) / 2, .03, RED); } }
    const [a, c, lo, hi] = WIN;
    for (const x of [a, c]) o.box(.08, hi - lo + .1, .09, x, (lo + hi) / 2, .07, DARK); o.box(c - a + .08, .08, .09, (a + c) / 2, hi, .07, DARK);
    o.box(c - a + .2, .06, .34, (a + c) / 2, lo, .17, STEEL); for (let x = a + .3; x < c; x += .55) { o.box(.05, .34, .05, x, lo - .2, .1, DARK); }
    o.card('notice', .5, .36, 1.75, .5, .065); o.card('out', .42, .61, 2.71, 1.55, .065);
    // the lit name over door and window, one hanging under the portico, one over the arches for the street
    o.box(4.9, .66, .08, .15, 3.05, .08, DARK); o.card('name', 4.7, .58, .15, 3.05, .125, 0, 0, 'screen');
    o.box(.05, .4, 1.0, -2.5, 2.72, 1.5, DARK); for (const s of [-1, 1]) o.card('hang', .96, .32, -2.5 + s * .03, 2.72, 1.5, s * Math.PI / 2, 0, 'screen'); o.box(.015, .6, .015, -2.5, 3.2, 1.5, DARK);
    o.box(3.4, .72, .06, 0, 4.98, 3.05, DARK); o.card('name', 3.25, .64, 0, 4.98, 3.09, 0, 0, 'screen');
  }

  // ================================================================ inside: the counter right across, facing whoever comes in
  const CX = .25, CZ = -2.75, CW = 4.1, TOP = 1.03;
  b.box(CW, .98, .55, CX, .49, CZ, RED); for (const y of [.8, .22]) b.box(CW, .1, .02, CX, y, CZ + .285, YELLOW); b.box(CW + .12, .06, .72, CX, 1.0, CZ, '#d9d4c8');
  for (const x of [-1.2, 1.55]) b.card('poster', .5, .68, x, .52, CZ + .29);
  b.card('notice', .62, .44, .2, .55, CZ + .29);
  v.block(CX, CZ, CW + .12, .72, TOP);
  // the till at the door end, then cones of fries ready, sauces in pots, and the glazed warmer full of potatoes
  b.box(.34, .2, .3, -1.45, 1.13, CZ, '#2a2c2e'); b.box(.24, .12, .02, -1.45, 1.3, CZ - .06, '#3aa06a');
  for (let i = 0; i < 4; i++) { const x = -.95 + i * .22; b.cyl(.07, .035, .16, x, 1.11, CZ + .14, WHITE, 10); for (let k = 0; k < 8; k++) b.box(.016, .13, .016, x + Math.cos(k * 2.4) * .034, 1.23, CZ + .14 + Math.sin(k * 2.4) * .034, '#eebc48', 0, Math.sin(k) * .2); }
  { const x = .75, w = 1.3; b.box(w, .04, .5, x, 1.05, CZ, STEEL); for (const s of [-1, 1]) for (const d of [-1, 1]) b.box(.025, .4, .025, x + s * (w / 2 - .02), 1.25, CZ + d * .23, STEEL); b.box(w, .03, .5, x, 1.46, CZ, STEEL);
    for (let i = 0; i < 40; i++) b.box(.11, .024, .024, x - .52 + (i % 8) * .15, 1.09 + Math.floor(i / 16) * .03, CZ - .14 + (i % 5) * .07, '#eebc48', (i * 1.7) % 3);
    b.glass(w, .38, .012, x, 1.26, CZ + .245); b.glow(w - .1, .012, .3, x, 1.44, CZ, '#ffdf9a'); }
  for (const x of [1.75, 1.93]) { b.cyl(.06, .06, .14, x, 1.1, CZ, STEEL, 10); for (let k = 0; k < 10; k++) b.box(.006, .2, .006, x + Math.cos(k * 2.1) * .03, 1.24, CZ + Math.sin(k * 2.1) * .03, '#d9b98a'); }
  // the sign over it, hung from the ceiling
  b.box(1.9, .42, .05, -.35, 2.3, CZ + .3, DARK); b.card('here', 1.8, .36, -.35, 2.3, CZ + .33, 0, 0, 'screen'); for (const x of [-1.2, .5]) b.box(.015, H - 2.5, .015, x, (H + 2.5) / 2, CZ + .3, DARK);
  // the sauces: big jars upside down on a white frame, on the back wall
  { const z = ZB + .2, at = -1.55;
    for (const x of [-1, 1]) b.box(.05, 1.5, .05, at + x, .75, z, WHITE); for (const y of [1.0, 1.45]) b.box(2.05, .045, .34, at, y, z, WHITE); v.block(at, z, 2.05, .36, 1.5);
    SAUCES.forEach(([col], i) => { const x = at - .82 + i * .33; b.cyl(.1, .1, .24, x, 1.62, z, col, 14); b.cyl(.1, .04, .08, x, 1.46, z, col, 14); b.cyl(.025, .025, .09, x, 1.39, z, DARK, 8); b.cyl(.05, .04, .08, x, 1.065, z + .02, WHITE, 8); }); }
  // a shelf inside the window, where the orders from the street are handed out
  b.box(2.7, .05, .26, 1.05, WIN[2] - .02, -.2, '#d9d4c8');
  // behind: fryers with their baskets, the hood, the bench, the boards with the menu
  for (const x of [.35, 1.1]) { b.box(.7, .9, .66, x, .45, ZB + .36, STEEL); b.box(.55, .02, .5, x, .91, ZB + .36, '#8a5a18'); for (const dx of [-.14, .14]) { b.box(.22, .1, .3, x + dx, .97, ZB + .38, '#8a8e90'); b.box(.18, .06, .24, x + dx, 1.02, ZB + .38, '#e8b23a'); b.box(.025, .025, .3, x + dx, 1.06, ZB + .62, DARK); } for (const dx of [-.2, .2]) b.cyl(.03, .03, .03, x + dx, .72, ZB + .7, DARK, 8, Math.PI / 2); }
  b.box(1.7, .3, .75, .72, 2.05, ZB + .4, STEEL); b.box(.5, .9, .4, .72, 2.65, ZB + .22, STEEL);
  b.box(.9, .9, .66, 2.0, .45, ZB + .36, STEEL); b.box(.9, .03, .66, 2.0, .915, ZB + .36, '#d9d4c8'); b.cyl(.2, .12, .14, 1.9, 1.0, ZB + .36, STEEL, 14); for (let i = 0; i < 3; i++) b.box(.22, .05, .24, 2.3, .96 + i * .055, ZB + .36, '#c9a46a');
  v.block(1.2, ZB + .36, 2.5, .72, .95);
  for (const [id, x] of [['menu1', -.95], ['menu2', .35], ['menu3', 1.65]]) { b.box(1.2, .86, .04, x, 2.62, -2.6, DARK); b.card(id, 1.14, .8, x, 2.62, -2.575, 0, 0, 'screen'); }
  // drinks fridges against the right wall, glazed and lit
  for (const [i, z] of [-2.2, -2.95].entries()) {
    b.box(.06, 1.9, .7, X1 - .04, .95, z, i ? RED : WHITE); b.box(.6, .16, .7, X1 - .32, 1.92, z, i ? RED : WHITE); b.box(.6, .2, .7, X1 - .32, .1, z, '#44474a'); for (const s of [-1, 1]) b.box(.6, 1.9, .03, X1 - .32, .95, z + s * .34, i ? RED : WHITE);
    for (let r = 0; r < 4; r++) { b.box(.52, .025, .64, X1 - .32, .24 + r * .4, z, STEEL); for (let k = 0; k < 5; k++) { const col = ['#c4302a', '#1f4a9a', '#e88a1a', '#2f7a3a', '#d8d4ca'][(r * 2 + k + i) % 5], bz = z - .24 + k * .12; b.cyl(.04, .04, .2, X1 - .44, .36 + r * .4, bz, col, 8); b.cyl(.015, .015, .07, X1 - .44, .49 + r * .4, bz, col, 6); } }
    b.glow(.02, .05, .6, X1 - .5, 1.8, z, '#eaf6ff'); b.glass(.012, 1.62, .66, X1 - .63, 1.03, z); b.box(.04, .5, .04, X1 - .66, 1.1, z - .24, DARK);
  }
  v.block(X1 - .33, -2.575, .66, 1.45, 2.0);
  // cones for the fries, a clock, the posters
  for (let i = 0; i < 7; i++) b.cyl(.07, .01, .2, -1.3 + i * .16, 1.95, ZB + .12, i % 2 ? '#c99a5a' : '#d8b06a', 10); b.box(1.2, .03, .2, -.82, 1.84, ZB + .12, DARK);
  b.cyl(.18, .18, .04, -2.1, 2.55, ZB + .06, DARK, 20, Math.PI / 2); b.cyl(.155, .155, .045, -2.1, 2.55, ZB + .065, WHITE, 20, Math.PI / 2); b.box(.015, .11, .01, -2.1, 2.6, ZB + .095, DARK); b.box(.08, .015, .01, -2.065, 2.55, ZB + .095, DARK);
  b.card('poster', .5, .68, X0 + .02, 1.85, -3.6, Math.PI / 2); b.card('notice', .55, .4, X0 + .02, 1.55, -2.4, Math.PI / 2);
  // a narrow ledge with two stools along the left wall
  b.box(.34, .045, 1.9, X0 + .19, 1.06, -1.45, '#c99a5a'); v.block(X0 + .19, -1.45, .34, 1.9, 1.08, { walls: false });
  const bar = ctx.sit?.venue({ name: 'POTATATO', menu: MENU.map(([, p, id]) => [null, p, id]) }) ?? null;
  for (const z of [-1.95, -.95]) v.chair(X0 + .65, z, -Math.PI / 2, { stool: true, colour: RED, legs: DARK, seatVenue: bar, table: { x: X0 + .28, z, top: 1.08 } });
  for (const x of [-1.2, 1.1]) { b.box(1.2, .04, .14, x, H - .03, -1.9, WHITE); b.glow(1.14, .012, .1, x, H - .058, -1.9, '#fff6e2'); b.box(1.2, .04, .14, x, H - .03, -4, WHITE); b.glow(1.14, .012, .1, x, H - .058, -4, '#fff6e2'); }

  // who fries and who serves
  v.person(.7, -4.3, Math.PI, { role: 'clerk' });
  v.person(-1.3, -3.45, 0, { role: 'clerk' });
  v.service(-1.1, -2.0, { r: 1.5, title: 'POTATATO · al banco', menu: MENU });
  v.service(1.1, .65, { r: 1.2, title: 'POTATATO · al banco', menu: MENU });

  // ---------------------------------------------------------------- outside: the queue at the window, white chairs
  v.person(.55, .72, Math.PI, { role: 'customer' }); v.person(1.95, .75, Math.PI + .3, { role: 'customer' }); v.person(2.55, 1.25, -Math.PI / 2 - .5, { role: 'customer' });
  v.table(-3.5, .55, .55, .55, { outside: true, round: true, colour: WHITE, legs: STEEL });
  for (const s of [-1, 1]) v.chair(-3.5 + s * .52, .55, -s * Math.PI / 2, { outside: true, colour: WHITE, legs: WHITE, seatVenue: bar, table: { x: -3.5 + s * .12, z: .55, top: .75 }, person: s > 0 ? 'guest' : null });

  const api = v.done();
  ctx.potatato = api;
  return api.update;
}
