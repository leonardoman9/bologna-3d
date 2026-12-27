// Bar Freud (& Cantoncino), Piazza Verdi 4/a: the student bar under the arcade west of Via Petroni, after published
// photos of the place (when its boards still read "Piccolo & Sublime"): two dark wooden shop doors on the orange wall,
// black chairs under the arches and out on the square, the cut-out menu board with the moustache; inside, the black
// topped counter with its taps and lit bottle shelves, the drinks fridge, and behind a stone arch the room with the long
// mirror, the white bench and the little slatted tables. The arcade itself and the chairs are city data
// (tools/patch-freud.mjs). Local frame: origin on the column line, +x to the right seen from the square, +z into it.
import * as THREE from 'three';
import { addLightRoom } from '../lib/rooms.js';
import { registerVisitable } from '../lib/visitabili.js';
import { sitting } from '../lib/sit.js';
import { paint, frameAt, builder, openWalls, counterPanel, place, loosen, solid, crowd } from '../lib/verdi-kit.js';

const W = [582.7, -233.6], M = [604.4, -245.6], AT = 14.2;                   // the front, and the middle of the bar along it
const L = Math.hypot(M[0] - W[0], M[1] - W[1]), U = [(M[0] - W[0]) / L, (M[1] - W[1]) / L];
const WALL = -3.2, Z0 = -3.35, ZB = -11.2, X = 4, H = 3.5, DH = 2.95, DW = .85;
const DOORS = [-1.75, 1.8], ARCH_DOOR = 5.35, ZA = -8.6;
const OPEN = h => h >= 8 || h < 2;
const ITEMS = [['Caffè', 1.2, 'caffe'], ['Acqua', 1, 'acqua'], ['Spritz', 3.5, 'spritz'], ['Birra media', 4, 'birramedia'], ['Vino della casa', 3, 'vino'], ['Gin tonic', 6, 'gintonic'], ['Vodka lemon', 6, 'vodkalemon'], ['Panino', 3.5, 'panino'], ['Piadina', 4, 'piadina'], ['Tagliere', 8, 'tagliere']];

const R = { signA: [0, 0, 1024, 180], signB: [0, 180, 1024, 180], chalk: [0, 360, 384, 384], letter: [384, 360, 320, 200], ban: [704, 360, 150, 190], num: [864, 360, 80, 64], numa: [944, 360, 80, 64], board: [864, 424, 160, 320],
  tv: [384, 560, 300, 170], notes: [704, 560, 150, 170], mural: [0, 744, 640, 280], mirror: [640, 744, 384, 280] };
const sheet = () => paint(1024, 1024, g => {
  const sans = 'Helvetica,Arial,sans-serif', serif = 'Georgia,"Times New Roman",serif';
  let seed = 311; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const at = (key, bg, draw) => { const [x, y, w, h] = R[key]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.textAlign = 'center'; g.textBaseline = 'middle'; draw(w, h); g.restore(); };
  const text = (s, x, y, size, color, font = sans, weight = 700, max) => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.fillText(s, x, y, max); };
  for (const [key, a, b] of [['signA', 'BAR', 'FREUD'], ['signB', 'BAR', 'FREUD & CANTONCINO']]) at(key, '#2e211c', (w, h) => {
    g.strokeStyle = '#8b6c48'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
    g.textAlign = 'left'; text(a, 60, h / 2 + 4, 62, '#efe6d2', serif, 700); text(b, 200, h / 2 + 4, b.length > 6 ? 70 : 104, '#efe6d2', serif, 700, w - 250); });
  at('chalk', '#1d201e', (w, h) => { g.strokeStyle = '#7a5434'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14); text('DEGUSTAZIONI', w / 2, 48, 42, '#e8604a', serif, 700, w - 50);
    [['Tagliere della casa', '8'], ['Crostini misti', '5'], ['Piadina', '4'], ['Panino', '3,50'], ['Spritz', '3,50'], ['Birra media', '4'], ['Buffet aperitivo', '7']].forEach(([n, p], i) => { g.textAlign = 'left'; text(n, 34, 105 + i * 38, 26, '#e9e6dc', sans, 400); g.textAlign = 'right'; text('€' + p, w - 34, 105 + i * 38, 26, '#f2d27a', sans, 700); }); });
  at('letter', '#4a2c1e', (w, h) => { g.strokeStyle = '#d9c29a'; g.lineWidth = 8; g.beginPath(); g.arc(62, 62, 26, 0, Math.PI); g.stroke(); g.strokeRect(34, 58, 56, 4); text('Caffè', 200, 62, 62, '#f3e8d2', serif, 'italic 700'); text('Letterario', w / 2, 124, 52, '#f3e8d2', serif, 700); text('Piccolo e Sublime', w / 2, 172, 30, '#d9c29a', serif, 'italic 400'); });
  at('ban', '#f7f5ee', (w) => { g.strokeStyle = '#c0261f'; g.lineWidth = 9; g.beginPath(); g.arc(w / 2, 46, 30, 0, 7); g.moveTo(w / 2 - 21, 25); g.lineTo(w / 2 + 21, 67); g.stroke(); ['DIVIETO', 'DI VENDITA', 'ALCOLICI', 'AI MINORI', 'DI 18 ANNI'].forEach((s, i) => text(s, w / 2, 96 + i * 20, 18, '#c0261f', sans, 800)); });
  at('num', '#f2eee2', (w, h) => { g.strokeStyle = '#4a453c'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); text('4', w / 2, h / 2 + 3, 46, '#222', serif); });
  at('numa', '#f2eee2', (w, h) => { g.strokeStyle = '#4a453c'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); text('4/a', w / 2, h / 2 + 3, 36, '#222', serif); });
  // the black cut-out board: a moustachioed head on a neck, the list chalked down the body
  at('board', null, (w, h) => { g.fillStyle = '#151516'; g.beginPath(); g.ellipse(80, 62, 50, 56, 0, 0, 7); g.fill(); g.fillRect(62, 100, 36, 34); g.beginPath(); g.moveTo(34, 124); g.lineTo(126, 124); g.lineTo(150, h); g.lineTo(10, h); g.fill();
    text('Menu', 80, 48, 38, '#f4f1e8', serif, 700); g.fillStyle = '#f4f1e8'; g.beginPath(); g.moveTo(80, 82); g.bezierCurveTo(100, 68, 112, 90, 128, 80); g.bezierCurveTo(120, 104, 94, 100, 80, 90); g.bezierCurveTo(66, 100, 40, 104, 32, 80); g.bezierCurveTo(48, 90, 60, 68, 80, 82); g.fill();
    [['Caffè', '1,20'], ['Spritz', '3,50'], ['Caraffa 1 l', '10'], ['Birra media', '4'], ['Vino', '3'], ['Cocktail', '6'], ['Piadina', '4'], ['Panino', '3,50'], ['Tagliere', '8']].forEach(([n, p], i) => { g.textAlign = 'left'; text(n, 30, 150 + i * 17, 13, '#eceade', sans, 400); g.textAlign = 'right'; text(p, 130, 150 + i * 17, 13, '#eceade'); g.textAlign = 'center'; }); });
  at('tv', '#101522', (w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3b6fb8'); gr.addColorStop(1, '#2b7a3a'); g.fillStyle = gr; g.fillRect(8, 8, w - 16, h - 16); g.strokeStyle = '#ffffffaa'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, 120, 30, 0, 7); g.moveTo(w / 2, 92); g.lineTo(w / 2, h - 8); g.stroke(); text('2 - 1', 60, 30, 26, '#fff'); });
  at('notes', '#d9e2e0', (w, h) => { for (let i = 0; i < 6; i++) { g.fillStyle = ['#fbf9f0', '#f3d94f', '#7fc4c0', '#f0a0a0'][i % 4]; const x = 8 + (i % 2) * 72, y = 8 + Math.floor(i / 2) * 54; g.fillRect(x, y, 62, 46); g.fillStyle = '#555'; for (let k = 0; k < 4; k++) g.fillRect(x + 6, y + 10 + k * 9, 30 + rnd() * 20, 3); } });
  // black and white mural: an old car in a city street, our own drawing
  at('mural', '#b9b7b2', (w, h) => { for (let i = 0, x = 0; x < w; i++) { const bw = 50 + rnd() * 60, bh = 110 + rnd() * 110; g.fillStyle = `hsl(40,3%,${30 + rnd() * 32}%)`; g.fillRect(x, 190 - bh, bw, bh); g.fillStyle = '#26262688'; for (let a = 8; a < bw - 10; a += 18) for (let b = 190 - bh + 10; b < 170; b += 24) g.fillRect(x + a, b, 8, 13); x += bw; }
    g.fillStyle = '#77756f'; g.fillRect(0, 190, w, 90); g.fillStyle = '#161616'; g.beginPath(); g.moveTo(150, 238); g.lineTo(160, 196); g.quadraticCurveTo(230, 190, 262, 150); g.lineTo(390, 150); g.quadraticCurveTo(440, 192, 490, 200); g.lineTo(505, 238); g.fill(); g.fillStyle = '#cfccc4'; g.fillRect(276, 160, 48, 34); g.fillRect(332, 160, 50, 34);
    for (const x of [205, 440]) { g.fillStyle = '#0c0c0c'; g.beginPath(); g.arc(x, 238, 30, 0, 7); g.fill(); g.fillStyle = '#d6d3cc'; g.beginPath(); g.arc(x, 238, 13, 0, 7); g.fill(); } });
  at('mirror', '#c9ccca', (w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#e6e8e4'); gr.addColorStop(1, '#8e9698'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#5c5a55aa'; for (let x = 20; x < w; x += 46) { const hh = 60 + rnd() * 90; g.fillRect(x, 200 - hh, 30, hh); g.beginPath(); g.arc(x + 15, 188 - hh, 12, 0, 7); g.fill(); } g.fillStyle = '#ffffff55'; g.beginPath(); g.moveTo(40, h); g.lineTo(140, 0); g.lineTo(190, 0); g.lineTo(90, h); g.fill(); });
});

export async function add(ctx) {
  const { geo } = ctx, inward = [-U[1], U[0]];
  const F = frameAt([W[0] + U[0] * AT, W[1] + U[1] * AT], -inward[0], -inward[1]);
  const ground = (x, z) => geo.height?.(...F.at(x, z)) ?? 0;
  let base = -Infinity; for (let x = -X; x <= X; x += 2) for (let z = WALL; z >= ZB; z -= 1.6) base = Math.max(base, ground(x, z));
  const street = ground(0, WALL);
  const P = place(ctx, F, { base, street, wallZ: WALL, x0: -X, x1: X, z0: Z0, depth: Z0 - ZB, top: H + .1, doors: DOORS.map(x => [x - DW, x + DW, DH]) });
  const lamp = { value: .42 }, atlas = { texture: sheet(), size: 1024, regions: R };
  const WOOD = '#3a261d', ORANGE = '#c96f45', STONE = '#9c968a', WOODLIGHT = '#a67c4e';
  const specs = [], outSpecs = [];
  const wall = (ax, az, bx, bz) => geo.addWall(F.at(ax, az), F.at(bx, bz));

  // ================================================================ on the back wall of the arcade
  const o = builder(atlas), FZ = -3.14;
  // the orange plaster, leaving the two doorways open
  for (const [a, b] of [[-6, DOORS[0] - DW], [DOORS[0] + DW, DOORS[1] - DW], [DOORS[1] + DW, 6.4]]) o.box(b - a, 4.8, .07, (a + b) / 2, 2.4, FZ, ORANGE);
  for (const x of DOORS) o.box(DW * 2, 4.8 - DH, .07, x, (4.8 + DH) / 2, FZ, ORANGE);
  DOORS.forEach((x, i) => {
    for (const s of [-1, 1]) o.box(.16, DH + .42, .09, x + s * (DW + .08), (DH + .42) / 2, FZ + .06, WOOD);
    o.box(DW * 2 + .32, .46, .1, x, DH + .23, FZ + .065, WOOD); o.card(i ? 'signB' : 'signA', DW * 2 + .14, .32, x, DH + .23, FZ + .121);
    o.box(DW * 2 + .42, .07, .14, x, DH + .48, FZ + .08, WOOD); o.box(DW * 2, .04, .34, x, .02, WALL + .1, STONE);
  });
  o.box(.34, 7, 2.05, 13.99, 2.7, -2.48, ORANGE);      // the west end of the arcade, shut: nothing is behind it
  o.card('numa', .2, .16, DOORS[1] + DW + .34, 2.35, FZ + .04);
  // a small lantern between the doors, the little barred window and its red cloth above, the air vents, the alarm box
  o.box(.05, .05, .28, 0, 3.62, FZ + .16, '#24211d'); o.box(.22, .3, .22, 0, 3.4, FZ + .28, '#2b2722'); o.glow(.14, .2, .14, 0, 3.4, FZ + .29, '#ffd9a0');
  o.box(.9, .9, .05, .05, 4.05, FZ + .03, '#2a2521'); for (let k = -3; k <= 3; k++) o.box(.025, .9, .03, .05 + k * .13, 4.05, FZ + .07, '#141210'); o.box(.8, .3, .03, .05, 3.78, FZ + .09, '#9a1f1c');
  for (const x of [-.25, .25]) o.cyl(.09, .09, .04, x, 2.5, FZ + .05, '#3a241c', 10, 0, Math.PI / 2);
  o.box(.16, .22, .07, -3.05, 2.6, FZ + .07, '#c0271f');
  // number 4 next door: the great arched wooden door in its grey stone frame
  { const x = ARCH_DOOR, r = .72, y = 2.5;
    for (const s of [-1, 1]) o.box(.2, y, .12, x + s * (r + .1), y / 2, FZ + .07, STONE);
    o.shape(new THREE.TorusGeometry(r + .1, .1, 6, 18, Math.PI), x, y, FZ + .08, STONE); o.shape(new THREE.CircleGeometry(r, 18, 0, Math.PI), x, y, FZ + .05, '#4a2c1c');
    o.box(r * 2, y, .05, x, y / 2, FZ + .045, '#5a3522'); for (const s of [-1, 1]) for (const [yy, h] of [[.55, .7], [1.6, 1.05]]) o.box(r - .2, h, .04, x + s * r / 2, yy, FZ + .085, '#4a2a1a');
    o.box(.03, y, .03, x, y / 2, FZ + .09, '#22150e'); o.box(r * 2 + .1, .1, .1, x, y, FZ + .07, STONE); o.ball(.05, x + .12, 1.1, FZ + .12, '#c2a05a'); o.card('num', .2, .16, x - r - .45, 2.35, FZ + .04); }
  o.finish(P.out, street, null);
  // shut: the two shop doors closed, dark glass in wooden frames
  const s = builder(atlas);
  for (const x of DOORS) { s.box(DW * 2, DH, .04, x, DH / 2, WALL + .02, '#1a1c20'); for (const e of [-DW + .05, 0, DW - .05]) s.box(.1, DH, .06, x + e, DH / 2, WALL + .05, WOOD); for (const y of [.12, 1.0, 2.35, DH - .05]) s.box(DW * 2, y < .5 ? .24 : .1, .06, x, y, WALL + .05, WOOD); s.card('notes', .5, .56, x - DW / 2, 1.55, WALL + .085); }
  s.finish(P.shut, street, null);

  // ================================================================ inside
  const b = builder(atlas);
  { let n = 0; for (let x = -X; x < X - .01; x += .5) for (let z = Z0; z > ZB + .01; z -= .49) { n = (n * 37 + 11) % 101; b.box(.488, .03, .478, x + .25, .03, z - .245, ['#56514d', '#5c5752', '#514c49', '#605a54'][n % 4]); }
    b.box(X * 2, .02, Z0 - ZB, 0, .012, (Z0 + ZB) / 2, '#33302d'); }
  for (const x of [-X, X]) b.box(.1, H, Z0 - ZB, x + Math.sign(x) * .04, H / 2, (Z0 + ZB) / 2, '#e9e3d8');
  b.box(X * 2, H, .1, 0, H / 2, ZB - .04, '#e9e3d8'); b.box(X * 2, .1, Z0 - ZB, 0, H + .05, (Z0 + ZB) / 2, '#d7d2c8');
  for (const [a, c] of [[-X, DOORS[0] - DW], [DOORS[0] + DW, DOORS[1] - DW], [DOORS[1] + DW, X]]) b.box(c - a, H, .08, (a + c) / 2, H / 2, Z0 - .02, '#e9e3d8');
  for (const x of DOORS) { b.box(DW * 2, H - DH, .08, x, (H + DH) / 2, Z0 - .02, '#e9e3d8'); for (const e of [-DW, DW]) b.box(.04, DH, .16, x + e, DH / 2, WALL - .09, WOOD);
    b.box(DW * 2, .03, .3, x, .02, WALL - .1, STONE);
    // the glazed leaf, open against the inside of the doorway, with the notices taped to it
    const lx = x + (x < 0 ? -DW + .03 : DW - .03), z = Z0 - .48;
    for (const zz of [-.4, .4]) b.box(.05, 2.3, .07, lx, 1.17, z + zz, WOOD); for (const y of [.14, .95, 2.3]) b.box(.05, y < .5 ? .24 : .08, .86, lx, y, z, WOOD); b.glass(.02, 2.2, .76, lx, 1.2, z); b.card('notes', .42, .5, lx + (x < 0 ? .04 : -.04), 1.5, z, x < 0 ? Math.PI / 2 : -Math.PI / 2);
    wall(lx, Z0, lx, z - .43); }
  for (const x of [-2.6, 0, 2.6]) for (const z of [-4.4, -6.4, -8, -9.9]) { b.shape(new THREE.CircleGeometry(.09, 12), x, H - .005, z, '#fff3d6', 0, 'glow', Math.PI / 2); }
  // the stone arch to the back room, a line of red light under it
  for (const s of [-1, 1]) { b.box(1.4, 2.5, .3, s * 3.3, 1.25, ZA, '#b5aea2'); wall(s * X, ZA, s * 2.6, ZA); }
  b.box(X * 2, H - 2.5, .3, 0, (H + 2.5) / 2, ZA, '#b5aea2'); b.glow(5.2, .045, .045, 0, 2.47, ZA + .17, '#ff2b3a'); b.glow(5.2, .045, .045, 0, 2.47, ZA - .17, '#ff2b3a');
  b.box(2.2, H, .03, -2.88, H / 2, ZB + .03, '#9c2430');
  // ---- the counter: white front, black top, the chalk board, taps, sugar, cakes under glass
  const CX = 1.3, C0 = -4.55, C1 = -8.1, CM = (C0 + C1) / 2, CL = C0 - C1;
  b.box(.07, 1.06, CL, CX + .04, .53, CM, '#efece5'); b.box(.75, 1.06, .07, CX + .38, .53, C1 + .035, '#efece5'); b.box(.86, .07, CL + .12, CX + .34, 1.095, CM, '#141315');
  b.box(.03, .1, CL, CX - .006, .05, CM, '#222'); b.card('chalk', 1.05, .85, CX - .001, .57, -6.3, -Math.PI / 2);
  solid(ctx, F, CX + .38, .565, CM, .42, .565, CL / 2, base);
  wall(CX, C0, CX, C1); wall(CX, C1, X, C1); wall(CX, C0, CX + .75, C0);
  // taps with their three round badges, facing the room
  b.cyl(.03, .03, .3, CX + .5, 1.28, -5.5, '#c9ccd0'); b.cyl(.05, .05, .7, CX + .5, 1.45, -5.5, '#c9ccd0', 8, 0, Math.PI / 2);
  for (const [k, c] of [[-.25, '#b8231d'], [0, '#e6e2d8'], [.25, '#2f6b46']]) { b.cyl(.085, .085, .03, CX + .42, 1.62, -5.5 + k, '#c9ccd0', 14, Math.PI / 2); b.cyl(.065, .065, .032, CX + .415, 1.62, -5.5 + k, c, 14, Math.PI / 2); b.cyl(.012, .016, .1, CX + .45, 1.4, -5.5 + k, '#222'); }
  b.cyl(.2, .22, .06, CX + .22, 1.16, -6.3, '#b9bdc2', 16); for (let i = 0; i < 40; i++) b.box(.07, .014, .035, CX + .22 + Math.cos(i * 2.4) * .16 * ((i % 5) / 5 + .1), 1.2 + (i % 3) * .012, -6.3 + Math.sin(i * 2.4) * .16 * ((i % 5) / 5 + .1), ['#f2efe6', '#e2574a', '#7fb4d8', '#f3d94f'][i % 4], i);
  b.box(.14, .2, .14, CX + .2, 1.23, -5.05, '#1a1a1c'); b.box(.01, .07, .1, CX + .128, 1.24, -5.05, '#e8c35a');
  // cakes and brioches in their case
  b.glass(.5, .42, 1.0, CX + .35, 1.34, -7.3); for (const y of [1.14, 1.34]) { b.box(.46, .015, .96, CX + .35, y, -7.3, '#c9ccd0'); for (let i = 0; i < 10; i++) b.ball(.055, CX + .24 + (i % 2) * .2, y + .045, -7.72 + Math.floor(i / 2) * .2, ['#c98d45', '#b9732f', '#d9a35a'][i % 3]); }
  // behind: the back bar with three shelves of bottles lit blue, the coffee machine, the under-counter fridges
  b.box(.55, .92, CL - .3, X - .3, .46, CM, '#d8d4cc'); b.box(.62, .05, CL - .3, X - .33, .945, CM, '#1c1b1d');
  b.box(.4, .42, .75, X - .35, 1.19, -5.1, '#b9bdc2'); b.box(.42, .08, .77, X - .35, 1.42, -5.1, '#2a2a2c'); for (const z of [-4.9, -5.3]) { b.cyl(.04, .04, .06, X - .58, 1.14, z, '#222'); b.cyl(.035, .03, .07, X - .56, 1.01, z, '#f4f1ea'); }
  const COLS = ['#3c6850', '#8a5a32', '#d3a850', '#5a6a96', '#a8402e', '#d9d5c4', '#1f4a2a'];
  for (const [j, y] of [1.62, 2.05, 2.48].entries()) { b.box(.28, .04, 2.8, X - .16, y, -6.8, WOODLIGHT); b.glow(.03, .025, 2.8, X - .29, y - .03, -6.8, '#2f6bff');
    for (let z = -5.5, i = j * 3; z > -8.1; z -= .13, i++) { const c = COLS[(i * 5 + (i >> 2)) % 7]; b.cyl(.042, .042, .22, X - .15, y + .13, z, c, 6); b.cyl(.016, .016, .1, X - .15, y + .29, z, c, 5); } }
  b.card('ban', .42, .53, X - .02, 1.85, -4.5, -Math.PI / 2); b.card('letter', 1.05, .66, -X + .02, 2.35, -4.9, Math.PI / 2); b.card('mural', 2.7, 1.2, -X + .02, 2.0, -6.9, Math.PI / 2);
  // screens, the mirror, a wall fan
  for (const [x, z, ry] of [[2.6, ZA - .2, Math.PI], [-X + .06, -9.6, Math.PI / 2], [-2.9, Z0 - .12, Math.PI]]) b.at(x, z, ry, () => { b.box(1.0, .6, .06, 0, 2.7, 0, '#111'); b.card('tv', .94, .53, 0, 2.7, .034); });
  b.box(4.3, 1.34, .04, .5, 1.95, ZB + .03, '#5b5752'); b.card('mirror', 4.16, 1.2, .5, 1.95, ZB + .055); b.glow(4.3, .03, .03, .5, 2.66, ZB + .06, '#ff2b3a');
  b.at(X - .05, -9.5, -Math.PI / 2, () => { b.shape(new THREE.TorusGeometry(.24, .015, 5, 18), 0, 2.55, .14, '#cfd2d4'); for (let k = 0; k < 4; k++) b.box(.4, .015, .01, 0, 2.55, .14, '#9a9ea2', 0, k * Math.PI / 4); b.cyl(.06, .06, .14, 0, 2.55, .07, '#55585c', 8, 0, Math.PI / 2); });

  // ---- loose things
  const prop = (list, x, z, hx, hz, y0, y1, mass, extra) => list.push({ at: [x, z], half: [hx, hz], y: [y0, y1], mass, ...extra });
  // the drinks fridge by the door, rows of cans behind its glass
  b.at(-X + .36, -3.95, Math.PI / 2, () => { b.box(.62, 1.95, .5, 0, 1.0, -.06, '#e9e9e6'); b.box(.56, 1.6, .02, 0, 1.0, .2, '#20242a'); for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) b.cyl(.036, .036, .16, -.22 + i * .088, .36 + r * .31, .235, ['#d92f2a', '#f2c200', '#2a72c8', '#2f9a4a', '#f28a1c', '#e9e9e6'][(i + r * 2) % 6], 7); b.glass(.56, 1.6, .02, 0, 1.0, .29); b.box(.62, .16, .03, 0, 1.88, .22, '#7a2a1e'); });
  prop(specs, -X + .36, -3.95, .33, .33, .02, 2.0, 90);
  // the white bench along the back wall
  b.box(4.6, .12, .6, .3, .42, ZB + .4, '#efede8'); b.box(4.6, .5, .14, .3, .7, ZB + .16, '#e6e3dc'); for (let x = -1.9; x <= 2.5; x += 1.1) b.box(.06, .36, .5, x, .2, ZB + .4, '#8b8d90'); for (let x = -1.85; x < 2.6; x += .55) b.box(.012, .12, .6, x, .425, ZB + .405, '#c9c5bc');
  prop(specs, .3, ZB + .38, 2.34, .34, .02, .96, 55);
  const table = (x, z) => { for (let k = -3; k <= 3; k++) b.box(.075, .03, .62, x + k * .09, .74, z, WOODLIGHT); b.box(.64, .03, .05, x, .71, z - .24, '#2a2724'); b.box(.64, .03, .05, x, .71, z + .24, '#2a2724'); for (const s of [-1, 1]) { b.box(.03, .84, .03, x + s * .24, .36, z, '#2a2724', 0, s * .55); b.box(.5, .025, .025, x, .1, z, '#2a2724'); } prop(specs, x, z, .36, .33, .02, .78, 8); };
  const stool = (x, z) => { b.box(.34, .05, .34, x, .465, z, WOODLIGHT); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(.03, .42, .03, x + a * .13, .23, z + c * .13, '#2a2724'); b.box(.28, .02, .02, x, .18, z + .13, '#2a2724'); b.box(.28, .02, .02, x, .18, z - .13, '#2a2724'); prop(specs, x, z, .18, .18, .02, .5, 4); };
  const seats = [];
  const seat = (x, z, tx, tz) => { stool(x, z); seats.push({ x, z, a: Math.atan2(tx - x, tz - z), sit: 1 }); };
  for (const x of [-2.5, -.6, 1.3, 2.9]) { table(x, -10.15); seat(x, -9.55, x, -10.15); }
  for (const x of [-1.55, 2.1]) seat(x, -10.75, x, -10.15);
  for (const z of [-5.6, -7.4]) { table(-3.05, z); seat(-3.05, z + .6, -3.05, z); seat(-3.05, z - .6, -3.05, z); }
  // on the counter: the bowl of oranges and the menu stand
  b.cyl(.14, .19, .09, CX + .3, 1.175, -7.95, '#6b4a2f', 14); for (let i = 0; i < 7; i++) b.ball(.055, CX + .3 + Math.cos(i) * .09 * (i ? 1 : 0), 1.25 + (i ? 0 : .06), -7.95 + Math.sin(i) * .09 * (i ? 1 : 0), '#e8861c');
  prop(specs, CX + .3, -7.95, .2, .2, 1.12, 1.37, 2, { floor: 1.13 });
  b.box(.1, .02, .18, CX + .15, 1.14, -4.75, '#222'); b.box(.015, .34, .22, CX + .15, 1.32, -4.75, '#a8262b'); b.box(.02, .24, .17, CX + .15, 1.32, -4.75, '#f4efe2');
  prop(specs, CX + .15, -4.75, .07, .12, 1.12, 1.5, .6, { floor: 1.13 });
  b.finish(P.room, base, lamp);
  loosen(ctx, P.room, specs);

  // ---- the cut-out menu board on the paving, by the columns
  { const m = builder(atlas), x = -3.9, z = .75, y = ground(x, z); m.cyl(.2, .2, .04, x, .02, z, '#1c1c1e', 14); m.cyl(.025, .025, .5, x, .28, z, '#1c1c1e'); m.card('board', .66, 1.32, x, 1.15, z, 0, 0, 'screen'); m.finish(P.out, y, null);
    loosen(ctx, P.out, [{ at: [x, z], half: [.34, .21], y: [0, 1.82], mass: 9, core: [.2, 1.4] }]); }

  // ================================================================ walls, floor, the city's own walls
  wall(-X, Z0, -X, ZB); wall(-X, ZB, X, ZB); wall(X, ZB, X, Z0);
  for (const [a, c] of [[-X, DOORS[0] - DW], [DOORS[0] + DW, DOORS[1] - DW], [DOORS[1] + DW, X]]) wall(a, Z0, c, Z0);
  for (const x of DOORS) for (const e of [-DW, DW]) wall(x + e, Z0, x + e, WALL);
  const shutWalls = DOORS.map(x => wall(x - DW, WALL + .02, x + DW, WALL + .02));
  addLightRoom(F.at, -X, X, ZB, Z0 + .1, -.3, H + .2, 'shop', { window: [0, 1] });
  const inRoom = (x, z) => Math.abs(x) < X + .1 && z < Z0 + .1 && z > ZB - .1;
  // the doorsteps too, up to the face of the wall: a gap between street and room would snag whoever walks through
  geo.walkIn.push((x, z) => { const [lx, lz] = F.to(x, z); return inRoom(lx, lz) || lz >= Z0 && lz < WALL + .1 && DOORS.some(d => Math.abs(lx - d) < DW); });
  let carved = false;

  // ================================================================ people
  const crew = crowd(ctx, F, base);
  const barista = { x: 2.55, z: -6, a: -Math.PI / 2, role: 'barista' };
  const standing = [[.75, -5.4, 2.4, -5.4], [.8, -6.9, 2.4, -6.9], [-.9, -5.1, -1.6, -6], [-1.6, -6, -.9, -5.1], [-1.2, -8, -.2, -7.6]].map(([x, z, tx, tz]) => ({ x, z, a: Math.atan2(tx - x, tz - z) }));
  // the crowd on the doorsteps and by the columns
  const outside = [[-3, -2.3, -2.2, -2.0], [-2.2, -2.0, -3, -2.3], [.2, -2.2, .7, -1.5], [.7, -1.5, .2, -2.2], [3.6, .9, 4.4, 1.3], [4.4, 1.3, 3.6, .9], [-1.2, 4.2, -.4, 4.7], [-.4, 4.7, -1.2, 4.2]].map(([x, z, tx, tz]) => ({ x, z, a: Math.atan2(tx - x, tz - z), out: 1 }));
  // and whoever takes the chairs outside (they are the city's: whoever sat on a chair that goes, gets up)
  let chairs = [];
  const taken = new Map();
  function outdoors(n) {
    chairs = ctx.props?.seatsNear?.(...F.at(0, .5), 16, chairs) || [];
    const used = [];
    for (const c of chairs) { const [x, z] = F.to(c.x, c.z); if (c.v !== 99 || used.length >= n || ctx.sit?.mine(c.x, c.z) && !taken.has(c)) continue; let q = taken.get(c);
      if (!q) taken.set(c, q = { x, z, sit: 1, out: 1, a: c.yaw - F.yaw + Math.PI, chair: c, free: taken.size % 4 === 3 }); if (!q.free) used.push(q); }
    // a chair that is knocked away: whoever was on it gets up and stays, nobody vanishes
    for (const [c, q] of taken) if (c.state !== 0) { const h = crew.people.get(q); if (!h?.alive) { taken.delete(c); continue; } if (!q.up) { q.up = true; h.setPose('stand'); } used.push(q); }
    return used;
  }
  function fill(near) {
    const h = ctx.time ?? 12, k = (ctx.quality ?? 2) < 2 ? .5 : 1, open = P.open;
    const inN = !near || !open ? 0 : Math.round((h >= 18 || h < 2 ? 10 : h >= 12 && h < 15 ? 8 : 5) * k), outN = !near || !open ? 0 : h >= 17 || h < 2 ? 1 : h >= 11 ? .6 : .3;
    crew.fill(inN || outN ? [...(near && open ? [barista] : []), ...[...seats.filter((q, i) => i % 2 === 0).concat(seats.filter((q, i) => i % 2)).slice(0, Math.ceil(inN * .7))].filter(q => !ctx.sit?.mine(...F.at(q.x, q.z))), ...standing.slice(0, Math.floor(inN * .4)), ...outside.slice(0, Math.round(outside.length * outN * k)), ...outdoors(Math.round(44 * outN * k))] : []);
  }

  // ================================================================ ordering
  const panel = counterPanel(ctx);
  const open = () => panel.open({ title: 'Bar Freud', sub: 'Piazza Verdi 4/a', items: ITEMS, verb: 'Ordina', note: 'Finisce tutto nello zaino (I).', buy: ([n, p, id]) => { const paid = ctx.food?.can(p), answer = ctx.food?.buy(id, p); if (paid) ctx.food.hold(id); return answer || `Ordinato: ${n}`; } });
  const act = { label: 'Ordina al banco del Bar Freud', dist: .5, run: open };
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk' || !P.open) return null;
    const [x, z] = F.to(ctx.player.x, ctx.player.z); if (x < -.3 || x > CX + .05 || z > C0 + .3 || z < C1 - .3 || !inRoom(x, z)) return null;
    act.dist = (CX - x) * .4; return act;
  });
  // ---- seats for the walker (lib/sit.js): the stools, the white bench; the chairs outside are the street's own
  { const S = sitting(ctx), [zx, zz] = F.at(0, .5), venue = S.venue({ name: 'Bar Freud', paper: true, menu: ITEMS, zone: [zx, zz, 17] });
    const make = (lx, lz, a, h, tx, tz) => { const [x, z] = F.at(lx, lz), [u, v] = F.at(tx, tz); return { x, z, h, yaw: F.yaw + a + Math.PI, venue, floor: base + .05, table: { x: u, z: v, top: .76 } }; };
    const all = [...seats.map(q => make(q.x, q.z, q.a, .49, q.x + Math.sin(q.a) * .6, q.z + Math.cos(q.a) * .6)), ...[-.6, .5, 1.35, 2.55].map(x => make(x, ZB + .5, 0, .48, x, -10.15))];
    S.add((x, z, feet, push) => { if (Math.hypot(x - F.x, z - F.z) < 30) for (const q of all) push(q); });
  }
  ctx.freud = { name: 'Bar Freud', door: F.at(DOORS[0], WALL), at: F.at, to: F.to, base, open, npcs: crew.people, rect: [F.at(-X, ZB), F.at(X, ZB), F.at(X, WALL), F.at(-X, WALL)], get isOpen() { return P.open; } };

  { const [x, z] = F.at(DOORS[0], 1.6); registerVisitable(ctx, { name: 'Bar Freud', x, z, yaw: F.yaw, sub: 'Piazza Verdi 4/a', poly: ctx.freud.rect, h: 0 }); }

  let tick = 1, clock = 0;
  return dt => {
    const p = ctx.camera.position, d = Math.hypot(p.x - F.x, p.z - F.z);
    P.root.visible = d < 220;
    if ((tick += dt) > .4) { tick = 0;
      if (!carved && d < 200) carved = openWalls(geo, F, { zf: WALL, gaps: DOORS.map(x => [x - DW, x + DW]), inRoom: (x, z) => Math.abs(x) < X + .1 && z < WALL - .15 && z > ZB - .1, centre: [0, -7] });
      const [x, z] = F.to(ctx.player.x, ctx.player.z), now = OPEN(ctx.time ?? 12) || inRoom(x, z);          // nobody gets locked in
      P.setOpen(now); for (const w of shutWalls) w.off = now; if (!now && panel.title === 'Bar Freud') panel.close();
      lamp.value = .42 + ctx.uniforms.uNight.value * .16;
      fill(d < 55);
    }
    if (d < 45) { clock += dt; const t = clock % 16, k = t < 5 ? 0 : t < 8 ? (t - 5) / 3 : t < 13 ? 1 : (16 - t) / 3, walking = (t > 5 && t < 8) || t > 13;
      crew.move(barista, barista.x, -5.2 - k * 2.3, walking ? (t < 8 ? Math.PI : 0) : -Math.PI / 2, walking); }
    P.update(dt);
  };
}
