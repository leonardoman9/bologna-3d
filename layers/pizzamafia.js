// PIZZA MAFIA, the pizzeria of via San Vitale 45/a (name chosen by the owner of the map). After published photos of
// the real room: rust-red plaster, a white board over a glass door, the menu case beside it; inside, mint-green walls,
// round black tables with red stools, a red bench, a clock, a counter with the pizzas and the oven behind it. The
// lettering, the pizza with a hat and the people are ours.
// Local frame: origin on the shop wall under the portico, +x to the reader's right, +z out towards the street.
import * as THREE from 'three';
import { venue, sheet, frameAt } from '../lib/luoghi-kit.js';
import { TEXTS } from '../lib/story/index.js';
import { oldPhoto } from '../lib/story/foto.js';
import { MODE } from '../lib/game-mode.js';
import { furnish } from '../lib/ufficio-arredo.js';
import { zoneCull } from '../lib/far-cull.js';

const RUST = '#9c3a28', MINT = '#b9d8cc', TEAL = '#2f7a70', RED = '#c22a1e', BLACK = '#1c1a1a', STEEL = '#b9bec2', WOOD = '#8a5a30', BRICK = ['#a8583a', '#96482e', '#b2633f'];
const QUARTER = Math.PI / 2, X0 = -3.6, X1 = 3.6, ZB = -6, H = 3.3;
// the owner's office behind the shop: from the partition (ZB) back to OB, through a doorway beside the fridge
const OB = -9.6, PASS = [1.95, 2.9, 2.2];
// where the papers lie or hang (x, z in the room's frame), for lib/story/ and the note reader
const NOTES = { bonifico: [3.5, -3.35], banca: [-1.75, -8.45], volantino: [-.95, -8.45], lettera: [-.15, -8.45], foto: [-3.52, -7.7] };
const DOOR = { x: 1.3, w: 1.6, h: 2.6 }, WIN = [-2.6, -.15, .8, 2.55];

// where the two of them stand, and where one stands to talk to them (the frame of the room; used by lib/story/)
const SPOT = { marco: [1.45, -4.35], boss: [1.45, -3.55], silvia: [-.95, -4.45], counter: [-.95, -2.85], scooter: [-5.2, 1.15] };

const MENU = [['Trancio di margherita', 3.5, 'pizza'], ['Pizza intera', 8, 'pizzaintera'], ['Bibita', 2, 'bibita'], ['Birra media', 4, 'birramedia'], ['Acqua', 1, 'acqua']];
// The blackboard in the shop is painted from the text file; drawn again when the text is re-read live.
function drawBoard(g, w, h) {
  g.strokeStyle = WOOD; g.lineWidth = 18; g.strokeRect(9, 9, w - 18, h - 18);
  const text = (s, tx, ty, px, color, font, weight = 400) => { g.font = `${weight} ${px}px ${font}`; g.fillStyle = color; g.fillText(s, tx, ty, w - 12); };
  text(MODE.missions ? TEXTS.studenti('lavagna.1') : '', w / 2, 112, 58, '#eef0e6', '"Marker Felt","Comic Sans MS",cursive');
  text(MODE.missions ? TEXTS.studenti('lavagna.2') : '', w / 2, 196, 58, '#eef0e6', '"Marker Felt","Comic Sans MS",cursive');
  g.strokeStyle = '#eef0e6'; g.lineWidth = 3; g.beginPath(); g.moveTo(90, 236); g.quadraticCurveTo(w / 2, 252, w - 90, 232); g.stroke();
}

export async function add(ctx) {
  const F = frameAt([779.1, -28.3], .054, -.998);
  await ctx.tiles.ensure(F.x, F.z, 60).catch(() => {});
  const pie = (g, x, y, r, hat = true) => {
    g.fillStyle = '#e0a84a'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#c2321c'; g.beginPath(); g.arc(x, y, r * .82, 0, 7); g.fill();
    g.fillStyle = '#f6efd8'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x + Math.cos(i * 1.05) * r * .5, y + Math.sin(i * 1.05) * r * .5, r * .15, 0, 7); g.fill(); }
    if (!hat) return;
    g.fillStyle = BLACK; g.beginPath(); g.ellipse(x, y - r * .72, r * 1.25, r * .22, -.12, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - r * .05, y - r * 1.08, r * .68, r * .46, -.12, 0, 7); g.fill(); g.fillStyle = RED; g.fillRect(x - r * .72, y - r * 1.02, r * 1.34, r * .2);
  };
  const atlas = sheet({
    name: [900, 320, '#f4f1ea', (g, w, h) => { g.fillStyle = BLACK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 130px "Arial Black",Impact,sans-serif'; g.fillText('PIZZA', 340, 100, 520); g.fillStyle = RED; g.fillText('MAFIA', 340, 228, 540); pie(g, 750, 185, 88); }],
    hang: [384, 128, BLACK, (g, w, h, text) => text('PIZZA MAFIA', w / 2, h / 2, 48, '#f4e8d0', '"Arial Black",Impact,sans-serif', w - 30)],
    over: [1100, 190, BLACK, (g, w, h, text) => { g.strokeStyle = RED; g.lineWidth = 9; g.strokeRect(7, 7, w - 14, h - 14); text('PIZZA MAFIA', w / 2, h / 2 - 14, 96, '#f4e8d0', '"Arial Black",Impact,sans-serif'); text('al taglio e al tavolo', w / 2, h - 36, 30, '#f4e8d0', 'Georgia,serif', 400); }],
    menu: [520, 640, '#f2ead6', (g, w, h, text) => { g.strokeStyle = TEAL; g.lineWidth = 12; g.strokeRect(10, 10, w - 20, h - 20); text('LE PIZZE', w / 2, 62, 46, RED); MENU.forEach(([n, p], i) => { g.fillStyle = BLACK; g.font = '600 30px Georgia'; g.textAlign = 'left'; g.fillText(n, 36, 150 + i * 68, w - 170); g.textAlign = 'right'; g.fillText(p.toFixed(2).replace('.', ','), w - 36, 150 + i * 68); }); text('cotte nel forno a legna', w / 2, 510, 28, TEAL); pie(g, w / 2, 580, 36, false); }],
    case: [260, 360, '#f4f1ea', (g, w, h, text) => { text('MENU', w / 2, 28, 26, BLACK); for (let i = 0; i < 4; i++) { pie(g, 62, 90 + i * 70, 28, false); g.fillStyle = '#8a857a'; for (let k = 0; k < 3; k++) g.fillRect(108, 72 + i * 70 + k * 16, 128 - k * 26, 6); } }],
    poster1: [240, 320, '#1f4a3c', (g, w, h, text) => { pie(g, w / 2, 170, 70); text('UN’OFFERTA', w / 2, 40, 30, '#f4e8d0'); text('che non si rifiuta', w / 2, 284, 24, '#f4e8d0', 'Georgia,serif', 400); }],
    board: [420, 300, '#22302a', drawBoard],
    office: [300, 90, '#e8e2d2', (g, w, h, text) => text('UFFICIO', w / 2, h / 2, 46, BLACK)],
    photo: [320, 220, null, oldPhoto],
    // (drawn lines stand for the writing: what a paper says is read on screen)
    slip: [220, 300, '#f4f2ea', (g, w, h) => { g.fillStyle = '#2f4a7a'; g.fillRect(18, 20, w - 36, 34); g.fillStyle = '#8a857a'; for (let i = 0; i < 8; i++) g.fillRect(18, 80 + i * 22, i % 3 === 2 ? 110 : w - 36, 5); g.fillStyle = BLACK; g.fillRect(100, 262, 100, 12); }],
    refusal: [220, 300, '#fbfaf5', (g, w, h) => { g.fillStyle = BLACK; g.fillRect(18, 22, 90, 16); g.fillStyle = '#8a857a'; for (let i = 0; i < 9; i++) g.fillRect(18, 78 + i * 20, i === 8 ? 80 : w - 36, 5); g.save(); g.translate(130, 262); g.rotate(-.22); g.strokeStyle = RED; g.lineWidth = 6; g.strokeRect(-64, -20, 128, 40); g.fillStyle = RED; g.fillRect(-44, -5, 88, 10); g.restore(); }],
    accounts: [300, 220, '#eef0e4', (g, w, h) => { g.strokeStyle = '#9ab0c8'; g.lineWidth = 2; for (let y = 24; y < h; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.strokeStyle = '#c8645a'; for (const x of [170, 240]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.fillStyle = '#3a4a6a'; for (let i = 0; i < 8; i++) { g.fillRect(14, 30 + i * 22, 60 + (i * 37) % 80, 6); g.fillRect(182 + (i % 3) * 8, 30 + i * 22, 34, 6); } g.strokeStyle = RED; g.lineWidth = 4; g.beginPath(); g.ellipse(208, 186, 46, 20, -.1, 0, 7); g.stroke(); }],
    flyer: [220, 300, '#f2c230', (g, w, h) => { g.fillStyle = '#1f4a9a'; g.fillRect(0, 0, w, 70); g.fillStyle = '#fff'; g.fillRect(30, 26, w - 60, 20); pie(g, w / 2, 160, 70, false); g.fillStyle = BLACK; g.fillRect(34, 246, w - 68, 14); g.fillRect(60, 270, w - 120, 8); }],
    envelope: [260, 170, '#e9dfc4', (g, w, h) => { g.strokeStyle = '#a2946e'; g.lineWidth = 3; g.beginPath(); g.moveTo(4, 4); g.lineTo(w / 2, 92); g.lineTo(w - 4, 4); g.stroke(); }],
    poster2: [240, 320, '#e8d8a8', (g, w, h, text) => { g.fillStyle = TEAL; g.fillRect(16, 60, w - 32, 190); g.fillStyle = '#c99a5a'; g.fillRect(50, 90, 140, 130); g.fillStyle = BLACK; g.beginPath(); g.arc(120, 175, 36, Math.PI, 0); g.fill(); text('DAL 1900 E TANTI', w / 2, 36, 20, BLACK); text('forno a legna', w / 2, 284, 26, RED); }],
    clock: [200, 200, null, (g, w, h) => { g.fillStyle = '#f4f1ea'; g.beginPath(); g.arc(100, 100, 92, 0, 7); g.fill(); g.strokeStyle = WOOD; g.lineWidth = 14; g.stroke(); g.fillStyle = BLACK; for (let i = 0; i < 12; i++) g.fillRect(96 + Math.sin(i / 12 * 6.283) * 74, 96 - Math.cos(i / 12 * 6.283) * 74, 8, 8); g.lineWidth = 8; g.strokeStyle = BLACK; g.beginPath(); g.moveTo(100, 100); g.lineTo(100, 45); g.moveTo(100, 100); g.lineTo(138, 118); g.stroke(); }],
  }, 2048);
  const v = venue(ctx, { id: 'pizzamafia', F, name: 'PIZZA MAFIA', sub: 'Via San Vitale 45/a', cat: 'locali', x0: X0, x1: X1, zb: OB, H, top: 3.6, doors: [DOOR], windows: [WIN], atlas,
    light: 'shop', lightMore: { gap: 2.2 }, lamp: .32, walls: MINT, floor: ['#b9694a', '#ae5f42', '#c07352'], tile: .5, ceiling: '#eceae2', reveal: '#6d6f72', doorColour: '#5a5e62',
    open: h => h >= 11 || h < 1 || !!ctx.missions?.active?.startsWith('pm-') });      // nobody is left outside with the money to hand in
  const { b, o } = v;

  // ================================================================ the front under the portico
  { const cuts = [[DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, 0, DOOR.h], WIN];
    const xs = [...new Set([-3.7, 3.7, ...cuts.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], c = xs[i]; if (c - a < .01) continue; const q = cuts.find(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2);
      if (!q) o.box(c - a, 3.9, .05, (a + c) / 2, 1.85, .03, RUST); else { if (q[2] > 0) o.box(c - a, q[2] + .1, .05, (a + c) / 2, (q[2] - .1) / 2, .03, RUST); o.box(c - a, 3.8 - q[3], .05, (a + c) / 2, (3.8 + q[3]) / 2, .03, RUST); } }
    const [a, c, lo, hi] = WIN;
    for (const x of [a, (a + c) / 2, c]) o.box(.06, hi - lo + .08, .08, x, (lo + hi) / 2, .06, '#5a5e62'); for (const y of [lo, hi]) o.box(c - a + .06, .06, .08, (a + c) / 2, y, .06, '#5a5e62');
    for (const s of [-1, 1]) o.box(.07, DOOR.h + .06, .08, DOOR.x + s * (DOOR.w / 2 + .035), (DOOR.h + .06) / 2, .06, '#5a5e62');
    // the iron gate folded beside the door
    for (let k = 0; k < 7; k++) o.box(.022, 2.55, .022, 2.2 + k * .055, 1.28, .09, BLACK); for (const y of [.15, 1.3, 2.5]) o.box(.4, .03, .03, 2.37, y, .09, BLACK);
    o.box(2.2, .82, .08, -1.0, 3.03, .08, '#d8d4ca'); o.card('name', 2.14, .76, -1.0, 3.03, .125, 0, 0, 'screen');
    o.box(.6, .82, .07, 3.0, 1.42, .08, BLACK); o.card('case', .52, .72, 3.0, 1.42, .12, 0, 0, 'screen');
    o.box(.05, .4, 1.0, -3.3, 2.7, 1.45, BLACK); for (const s of [-1, 1]) o.card('hang', .96, .32, -3.3 + s * .03, 2.7, 1.45, s * Math.PI / 2, 0, 'screen'); o.box(.015, .6, .015, -3.3, 3.2, 1.45, BLACK);
    o.box(3.4, .62, .06, 0, 4.98, 3.05, BLACK); o.card('over', 3.25, .56, 0, 4.98, 3.09, 0, 0, 'screen');
  }

  // ================================================================ inside: counter across the back left, the oven behind
  for (const [a, c] of [[X0, PASS[0]], [PASS[1], X1]]) b.box(c - a, .9, .02, (a + c) / 2, .45, ZB + .01, TEAL); for (const s of [-1, 1]) b.box(.02, .9, -.3 - ZB, s * (X1 - .01), .45, (ZB - .3) / 2, TEAL);
  const CX = -1.3, CZ = -3.6, CW = 3.6;
  b.box(CW, .96, .6, CX, .48, CZ, TEAL); for (let x = CX - CW / 2 + .2; x < CX + CW / 2; x += .4) b.box(.18, .82, .012, x, .48, CZ + .31, MINT); b.box(CW + .1, .06, .72, CX, .99, CZ, '#e4e0d6');
  v.block(CX, CZ, CW + .1, .72, 1.02);
  // the glass case with the pizzas by the slice
  for (let i = 0; i < 3; i++) { const x = -2.55 + i * .7; b.cyl(.3, .3, .018, x, 1.035, CZ, STEEL, 22); b.cyl(.27, .27, .022, x, 1.052, CZ, '#d9a55a', 22); b.cyl(.235, .235, .006, x, 1.066, CZ, '#c2321c', 22);
    for (let k = 0; k < 7; k++) b.cyl(.036, .036, .006, x + Math.cos(k * .9) * .14, 1.072, CZ + Math.sin(k * .9) * .14, i === 1 && k % 2 ? '#8a2a22' : i === 2 && k % 2 ? '#3f6a2a' : '#f6efd8', 10); }
  b.glass(2.25, .34, .012, -1.85, 1.2, CZ + .33); b.glass(2.25, .012, .5, -1.85, 1.37, CZ + .08); for (const x of [-2.98, -1.85, -.72]) b.box(.02, .36, .02, x, 1.2, CZ + .33, STEEL);
  b.box(.32, .2, .28, -.05, 1.12, CZ, '#2a2c2e'); b.box(.2, .1, .02, -.05, 1.27, CZ - .06, '#3aa06a');
  for (let i = 0; i < 6; i++) b.box(.36, .045, .36, .28, 1.045 + i * .048, CZ, i % 2 ? '#d8c49a' : '#cdb788');
  // the oven: brick dome, mouth with the fire, chimney; the peels and the wood
  { const x = -2.1, z = ZB + .65;
    b.box(1.9, .95, 1.2, x, .475, z, BRICK[1]); b.box(2.0, .08, 1.3, x, .99, z, '#8f8a80');
    b.cyl(.62, .9, .5, x, 1.28, z, BRICK[0], 18); b.cyl(.3, .62, .34, x, 1.7, z, BRICK[2], 18); b.cyl(.15, .15, H - 1.85, x, 1.86 + (H - 1.85) / 2, z - .1, '#55524d', 12);
    b.box(.78, .46, .1, x, 1.26, z + .82, BRICK[2]); b.box(.6, .3, .04, x, 1.21, z + .88, '#1c0d06'); b.glow(.46, .1, .02, x, 1.11, z + .91, '#ff8a2a'); b.glow(.24, .09, .02, x + .06, 1.17, z + .905, '#ffc04a');
    for (let k = 0; k < 9; k++) b.cyl(.06, .06, .5, x - .6 + (k % 5) * .28, .14 + Math.floor(k / 5) * .12, z + .66, k % 2 ? WOOD : '#74461f', 8, Math.PI / 2);
    v.block(x, z, 2.0, 1.3, 1.9);
    for (const [px, len] of [[-.82, 1.5], [-.66, 1.35]]) { b.box(.03, len, .03, px, len / 2, ZB + .08, WOOD); b.box(.3, .34, .02, px, len + .1, ZB + .08, STEEL); }
  }
  // the dough bench with the toppings
  b.box(2.0, .9, .6, .75, .45, ZB + .32, STEEL); b.box(2.06, .04, .66, .75, .92, ZB + .34, '#e4e0d6'); for (let i = 0; i < 4; i++) { b.cyl(.1, .08, .1, -.05 + i * .26, .99, ZB + .24, STEEL, 12); b.cyl(.085, .085, .02, -.05 + i * .26, 1.035, ZB + .24, ['#c2321c', '#f6efd8', '#3f6a2a', '#8a2a22'][i], 12); }
  for (let i = 0; i < 4; i++) b.ball(.07, 1.05 + (i % 2) * .17, .99, ZB + .26 + Math.floor(i / 2) * .17, '#efe2bc');
  v.block(.75, ZB + .34, 2.06, .66, .95);
  b.card('menu', 1.0, 1.23, .75, 2.05, ZB + .03);
  // the drinks fridge
  { const x = X1 - .34, z = -5.45; b.box(.06, 1.9, .8, X1 - .04, .95, z, RED); for (const s of [-1, 1]) b.box(.6, 1.9, .04, x, .95, z + s * .38, RED); b.box(.6, .18, .8, x, 1.92, z, RED); b.box(.6, .2, .8, x, .1, z, '#44474a');
    for (let r = 0; r < 4; r++) { b.box(.52, .025, .72, x, .24 + r * .4, z, STEEL); for (let k = 0; k < 5; k++) { const col = ['#c4302a', '#1f4a9a', '#e88a1a', '#2f7a3a', '#d8d4ca'][(r * 2 + k) % 5], bz = z - .28 + k * .14; b.cyl(.042, .042, .2, x - .12, .36 + r * .4, bz, col, 8); b.cyl(.016, .016, .07, x - .12, .49 + r * .4, bz, col, 6); } }
    b.glass(.012, 1.62, .74, x - .32, 1.03, z); b.box(.04, .5, .04, x - .35, 1.1, z - .28, BLACK); v.block(x, z, .66, .82, 2.0); }
  // the walls: clock, sign, posters, the long red bench on the right with the coat hooks
  b.card('clock', .46, .46, X0 + .02, 2.55, -2.1, Math.PI / 2); b.card('poster1', .6, .8, X0 + .02, 1.8, -.95, Math.PI / 2); b.card('poster2', .6, .8, X0 + .02, 1.8, -3.0, Math.PI / 2);
  b.card('name', 1.3, .46, X1 - .02, 2.35, -2.4, -Math.PI / 2); if (MODE.missions) b.card('board', .92, .66, X1 - .03, 1.72, -4.15, -Math.PI / 2);
  b.box(.4, .46, 3.2, X1 - .21, .23, -2.45, '#7a1a14'); b.box(.44, .08, 3.2, X1 - .23, .5, -2.45, RED); b.box(.08, .5, 3.2, X1 - .06, .85, -2.45, RED);
  v.block(X1 - .23, -2.45, .46, 3.2, .52, { walls: false });
  b.box(.04, .08, 1.4, X0 + .03, 1.45, -4.6, WOOD); for (let i = 0; i < 4; i++) b.box(.09, .02, .02, X0 + .08, 1.45, -5.1 + i * .34, STEEL);
  for (const [x, z] of [[-1.8, -1.6], [1.8, -1.6], [-1.3, -3.6], [1.4, -4.6]]) { b.box(.012, .5, .012, x, H - .26, z, BLACK); b.cyl(.08, .24, .2, x, H - .6, z, RED, 16); b.glow(.16, .03, .16, x, H - .71, z, '#ffdc9a'); }

  // the tables: round and black, red stools; along the bench their own
  const bar = ctx.sit?.venue({ name: 'PIZZA MAFIA', menu: MENU.map(([, p, id]) => [null, p, id]), paper: true }) ?? null;
  const stool = (x, z, a, t, person) => v.chair(x, z, a, { stool: true, colour: RED, legs: BLACK, seatVenue: bar, table: t, person: person ? 'guest' : null });
  [[-2.3, -1.25, [1, 1]], [-.55, -2.05, [0, 0]]].forEach(([x, z, who]) => { v.table(x, z, .7, .7, { h: 1.0, round: true, colour: BLACK, legs: BLACK });
    [-1, 1].forEach((s, i) => stool(x + s * .62, z, -s * Math.PI / 2, { x: x + s * .15, z, top: 1.0 }, who[i])); });
  for (const [i, z] of [-1.45, -3.25].entries()) { v.table(2.55, z, .62, .62, { h: .75, round: true, colour: BLACK, legs: BLACK });
    v.chair(1.93, z, Math.PI / 2, { colour: BLACK, legs: STEEL, seatVenue: bar, table: { x: 2.4, z }, person: i ? 'guest' : null });
    if (ctx.sit) v.seats.push(seatAt(3.2, z, -Math.PI / 2, 2.7)); }
  function seatAt(x, z, a, tx) { const [wx, wz] = F.at(x, z), [ax, az] = F.at(tx, z); return { x: wx, z: wz, floor: v.base, h: .55, yaw: F.yaw + a + Math.PI, venue: bar, table: { x: ax, z: az, top: .76 } }; }

  // ================================================================ the office
  { // the partition, with the doorway beside the fridge
    const Z = ZB - .06, part = (a, c, lo, hi) => b.box(c - a, hi - lo, .1, (a + c) / 2, (lo + hi) / 2, Z, MINT);
    part(X0, PASS[0], 0, H); part(PASS[1], X1, 0, H); part(PASS[0], PASS[1], PASS[2], H);
    v.wall(X0, Z, PASS[0], Z); v.wall(PASS[1], Z, X1, Z); v.wall(PASS[0], Z - .05, PASS[0], Z + .05); v.wall(PASS[1], Z - .05, PASS[1], Z + .05);
    for (const x of PASS.slice(0, 2)) b.box(.06, PASS[2], .14, x, PASS[2] / 2, Z, WOOD); b.box(PASS[1] - PASS[0] + .12, .06, .14, (PASS[0] + PASS[1]) / 2, PASS[2] + .03, Z, WOOD);
    b.card('office', .5, .15, (PASS[0] + PASS[1]) / 2, PASS[2] + .22, ZB - .005);
    b.box(X1 - X0, .9, .02, 0, .45, OB + .01, TEAL); for (const s of [-1, 1]) b.box(.02, .9, ZB - OB - .1, s * (X1 - .01), .45, (ZB - .1 + OB) / 2, TEAL);

    // the desk (its model, and everything that fills the room, come with lib/ufficio-arredo.js)
    const DX = -.95, DZ = -8.45;
    v.block(DX, DZ, 2.24, .8, .79);
    // the telephone, a mug of pens, heaps of bills and delivery notes where the five papers are not
    b.box(.2, .07, .2, .02, .82, -8.75, BLACK); b.box(.22, .045, .06, .02, .878, -8.75, '#2a2c2e');
    b.cyl(.04, .035, .1, -.55, .835, -8.76, RED, 12); for (let i = 0; i < 3; i++) b.cyl(.006, .006, .14, -.565 + i * .016, .9, -8.76, ['#1f4a9a', BLACK, STEEL][i], 6);
    for (const [x, z, n, turn] of [[-1.42, -8.68, 9, .2], [-.55, -8.22, 5, -.35], [-1.3, -8.19, 3, .5], [-.3, -8.68, 7, -.1], [-1.92, -8.2, 6, .15]]) for (let i = 0; i < n; i++) b.box(.21, .006, .29, x + (i % 3) * .012 - .012, .791 + i * .0062, z, i % 3 ? '#efeadc' : '#d9cfae', 0, turn + (i % 4 - 1.5) * .09);
    if (MODE.missions) {
      // the papers on it: lying flat, read from the front
      const flat = (name, w, h, x, y, z, turn = 0) => b.card(name, w, h, x, y, z, turn, -Math.PI / 2);
      flat('refusal', .23, .31, NOTES.banca[0], .796, NOTES.banca[1], .12);
      flat('accounts', .42, .31, NOTES.volantino[0] - .03, .795, NOTES.volantino[1] + .01, -.06); flat('flyer', .2, .27, NOTES.volantino[0] + .05, .799, NOTES.volantino[1], .3);
      flat('envelope', .24, .16, NOTES.lettera[0], .796, NOTES.lettera[1], -.18);
      // the bank transfer pinned beside «qui siamo una famiglia», out in the shop; the photograph framed in here
      b.card('slip', .2, .27, X1 - .025, 1.55, NOTES.bonifico[1], -Math.PI / 2); b.box(.012, .025, .025, X1 - .032, 1.675, NOTES.bonifico[1], RED);
      b.box(.035, .42, .58, X0 + .02, 1.55, NOTES.foto[1], WOOD); b.card('photo', .5, .34, X0 + .042, 1.55, NOTES.foto[1], Math.PI / 2);
    }
    // the shelf of binders, the calendar, a coat on its hook, the peels and a grate of the oven on the walls
    b.box(1.5, .04, .28, -.9, 1.75, OB + .16, WOOD); for (let i = 0; i < 11; i++) b.box(.09, .3 - (i % 3) * .02, .22, -1.55 + i * .115, 1.92 - (i % 3) * .01, OB + .15, ['#2f4a7a', RED, BLACK, TEAL, '#8a857a'][i % 5]);
    b.box(.4, .52, .015, .2, 1.75, OB + .02, '#f4f1ea'); b.box(.4, .12, .02, .2, 1.96, OB + .025, RED); for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) b.box(.035, .035, .004, .06 + c * .056, 1.78 - r * .07, OB + .032, '#8a857a');
    b.box(.03, .03, .08, X0 + .04, 1.75, -8.6, STEEL); b.box(.09, .7, .34, X0 + .08, 1.38, -8.6, '#3a4652'); b.box(.02, .09, 1.1, X0 + .02, 1.78, -8.6, WOOD);
    for (const [x, len] of [[.45, 1.5], [.82, 1.35]]) { b.box(.035, len, .03, x, 2.5 - len / 2, ZB - .14, WOOD); b.box(.3, .34, .02, x, 2.5 - len - .12, ZB - .14, STEEL); b.box(.04, .04, .05, x, 2.5, ZB - .14, BLACK); }
    for (let i = 0; i < 9; i++) b.box(.012, .5, .012, -1.75 + i * .06, 2.0, ZB - .13, '#55524d'); for (const y of [1.75, 2.0, 2.25]) b.box(.54, .014, .014, -1.51, y, ZB - .13, '#55524d');
    // two high boards for what does not fit below
    b.box(.34, .04, 1.9, X0 + .17, 2.32, -7.9, WOOD); b.box(2.6, .04, .3, -.85, 2.4, OB + .15, WOOD);
    // the safe (no model of one was to be had): a squat steel box with its door, hinges, dial and handle
    { const x = 3.16, z = -9.27; b.box(.62, .8, .56, x, .45, z, '#3c4a44'); b.box(.66, .05, .6, x, .025, z, '#26302c'); b.box(.66, .04, .6, x, .87, z, '#4a5a52');
      b.box(.52, .68, .03, x, .45, z + .29, '#465750'); for (const y of [.22, .68]) b.cyl(.022, .022, .09, x + .27, y, z + .31, STEEL, 10);
      b.cyl(.085, .085, .03, x - .08, .56, z + .32, STEEL, 24, 0, QUARTER); b.cyl(.05, .05, .045, x - .08, .56, z + .34, BLACK, 16, 0, QUARTER); b.box(.012, .03, .006, x - .08, .625, z + .34, BLACK);
      b.box(.16, .035, .035, x - .04, .36, z + .335, STEEL); b.cyl(.03, .03, .05, x - .11, .36, z + .32, STEEL, 12, 0, QUARTER);
      v.prop(x, z, .34, .33, 0, .9, 220); }
    b.box(.012, .5, .012, -.95, H - .26, -8.0, BLACK); b.cyl(.08, .22, .18, -.95, H - .58, -8.0, TEAL, 16); b.glow(.15, .03, .15, -.95, H - .68, -8.0, '#ffdc9a');
  }

  // who bakes and who serves
  // Silvia at the counter, Marco beside it: two faces of their own (lib/people-avatars.js, CHARACTERS)
  v.person(...SPOT.silvia, 0, { role: 'clerk', char: MODE.missions ? 'silvia' : null });
  v.person(...SPOT.marco, 0, { role: 'clerk', char: MODE.missions ? 'marco' : null });
  v.service(-.1, -2.85, { r: 1.5, title: 'PIZZA MAFIA · al banco', menu: MENU });
  v.service(-2.1, -2.85, { r: 1.3, title: 'PIZZA MAFIA · al banco', menu: MENU });
  v.person(-2.0, -2.85, Math.PI, { role: 'customer' }); v.person(.45, -2.95, Math.PI + .3, { role: 'customer' });

  // ---------------------------------------------------------------- outside, along the wall
  let n = 0;
  for (const x of [-2.4, -.5]) { v.table(x, .55, .55, .55, { outside: true, round: true, colour: '#efe6d4', legs: STEEL });
    for (const s of [-1, 1]) { n++; v.chair(x + s * .5, .55, -s * Math.PI / 2, { outside: true, colour: BLACK, legs: STEEL, seatVenue: bar, table: { x: x + s * .12, z: .55, top: .75 }, person: n % 3 === 0 ? 'guest' : null }); } }

  const api = v.done();
  // The storeroom behind the shop is a closed room with its own doorway: its models are only seen once one is inside the
  // shop (or if a piece has been moved or is being carried out). Standing in the street they stay off until one comes in.
  const beforeOffice = new Set(v.room.children);
  furnish(ctx, v, { x: -.95, z: -8.45, lamp: [-1.93, .788, -8.62] }).then(() => {
    const office = new THREE.Group(); office.name = 'ufficio';
    for (const c of [...v.room.children]) if (!beforeOffice.has(c)) office.add(c);
    if (!office.children.length) return;
    v.room.add(office); v.room.updateMatrixWorld(true);
    const [ox, oz] = F.at(0, (ZB + OB) / 2);
    const fc = Math.cos(F.yaw), fs = Math.sin(F.yaw), fx = F.x, fz = F.z;
    const pieces = (ctx.indoorProps?.props || []).filter(p => { const dx = p.at.x - fx, dz = p.at.z - fz, lx = dx * fc - dz * fs, lz = dx * fs + dz * fc; return lx > X0 - .5 && lx < X1 + .5 && lz < ZB + .5 && lz > OB - .5; });
    const keep = () => {
      const c = ctx.camera.position, dx = c.x - fx, dz = c.z - fz, lx = dx * fc - dz * fs, lz = dx * fs + dz * fc;
      if (lx > X0 - .3 && lx < X1 + .3 && lz > OB - .3 && lz < 1.2) return true;       // in the office, the shop or its doorway
      for (let i = 0; i < pieces.length; i++) if (pieces[i].moved || pieces[i].carried) return true;
      return false;
    };
    zoneCull(ctx, office, { x: ox, y: v.base + 1.5, z: oz, r: Math.hypot((X1 - X0) / 2, (ZB - OB) / 2, 2.2) + .5, near: 1, far: 2, keep });
  }).catch(e => console.warn('pizzamafia: office models', e?.message || e));
  api.spot = k => F.at(...SPOT[k]); api.yaw = F.yaw;
  api.reloadTexts = () => {
    const [px, py, w, h] = atlas.regions.board, canvas = atlas.texture.image, g = canvas.getContext('2d');
    g.save(); g.translate(px, py); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.fillStyle = '#22302a'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    drawBoard(g, w, h); g.restore(); atlas.texture.needsUpdate = true;
  };
  const at = Object.fromEntries(Object.entries(NOTES).map(([k, p]) => [k, F.at(...p)]));      // (asked every frame: worked out once)
  api.note = k => MODE.missions ? at[k] ?? null : null;
  ctx.pizzamafia = api;
  return api.update;
}
