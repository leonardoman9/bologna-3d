// UniBo Store, Piazza Verdi 2/a: the university's shop (with CUSB and Macron) in the old Cooperativa Libraria
// Universitaria, whose doorway is the rolled shutter painted in the mural on the corner (lib/mural-art.js). Shut, that
// painting is left exactly as it is; in opening hours the shutter is up, the two glass leaves with their red banners stand
// open, and the shop behind can be walked into. After published photos: white vaulted room, terracotta floor, the black
// counter, the CUSB rail, the red poster door, the seal painted under the vault. The seal and the lettering are our own
// drawings. Local frame: origin in the middle of the doorway, +x to the right seen from the square, +z out into it.
import * as THREE from 'three';
import { addLightRoom } from '../lib/rooms.js';
import { registerVisitable } from '../lib/visitabili.js';
import { paint, frameAt, builder, openWalls, counterPanel, place, loosen, solid, crowd } from '../lib/verdi-kit.js';

// the mural wall from the Scuderie corner, and where along it (from its far end) the painted shutter is
const A = [641.1, -264.8], B = [648.1, -271.2], L = Math.hypot(B[0] - A[0], B[1] - A[1]), U = [(A[0] - B[0]) / L, (A[1] - B[1]) / L], S = 7.53;
const DW = 1.08, DH = 2.48, Z0 = -.22, X0 = -4.9, X1 = 1.5, ZL = -4.95, ZR = -3.35, TOP = 3.75;
const zBack = x => ZL + (ZR - ZL) * (x - X0) / (X1 - X0);      // the back wall runs at an angle: the Scuderie hall is behind
const OPEN = h => h >= 10 && h < 19;
export const MERCH = [['Felpa CUSP blu', 39, 'felpaCusb'], ['Felpa Alma Matter', 42, 'felpaAlma'], ['T-shirt Alma Matter', 18, 'tshirt'], ['T-shirt CUSP', 16, 'tshirtCusb'], ['Cappellino UniBo', 15, 'cappellino'], ['Tazza con sigillo', 9, 'tazza'], ['Borraccia con tappo in bambù', 14, 'borraccia'], ['Shopper in cotone', 8, 'shopper'], ['Quaderno', 5, 'quaderno']];

const R = { seal: [0, 0, 384, 384], words: [0, 384, 640, 140], banner: [640, 0, 128, 640], counter: [0, 528, 640, 190], cusbHead: [768, 0, 256, 140], cusb: [768, 144, 192, 96], alma: [768, 244, 192, 128], poster: [0, 720, 256, 304], sealW: [260, 720, 128, 128], notice: [392, 720, 128, 160], mac: [768, 376, 192, 56], tote: [528, 720, 192, 192] };
function seal(g, x, y, r, col) {      // a seal in the manner of the university's: our own simplified drawing
  g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = col; g.lineWidth = r * .035;
  for (const k of [1, .93, .7]) { g.beginPath(); g.arc(0, 0, r * k, 0, 7); g.stroke(); }
  const s = 'ALMA MATTER STUDIORVM · A.D. 1089 ·'; g.font = `700 ${r * .15}px Georgia,serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...s].forEach((c, i) => { g.save(); g.rotate(i / s.length * Math.PI * 2 - Math.PI * .8); g.fillText(c, 0, -r * .815); g.restore(); });
  for (const [dx, dy] of [[-.32, -.3], [.32, -.3], [-.32, .28], [.32, .28]]) { g.strokeRect((dx - .11) * r, (dy - .1) * r, .22 * r, .22 * r); g.beginPath(); g.moveTo((dx - .13) * r, (dy - .1) * r); g.lineTo(dx * r, (dy - .2) * r); g.lineTo((dx + .13) * r, (dy - .1) * r); g.stroke(); }
  g.fillRect(-r * .06, -r * .5, r * .12, r * .95); g.fillRect(-r * .3, -r * .04, r * .6, r * .08); g.beginPath(); g.arc(0, -r * .5, r * .08, 0, 7); g.fill(); g.restore();
}
const sheet = () => paint(1024, 1024, g => {
  const sans = 'Helvetica,Arial,sans-serif', serif = '"Times New Roman",Georgia,serif';
  const at = (key, bg, draw) => { const [x, y, w, h] = R[key]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.textAlign = 'center'; g.textBaseline = 'middle'; draw(w, h); g.restore(); };
  const text = (s, x, y, size, color, font = sans, weight = 700, max) => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.fillText(s, x, y, max); };
  at('seal', null, w => seal(g, w / 2, w / 2, w * .48, '#9c2a22'));
  at('words', null, w => { text('ALMA MATTER STUDIORVM', w / 2, 40, 48, '#2a2624', serif, 400, w - 10); text('UNIVERSITÀ DI BOLOGNA', w / 2, 100, 48, '#2a2624', serif, 400, w - 10); });
  at('banner', '#b4141c', (w, h) => { seal(g, w / 2, 62, 40, '#fff'); g.translate(w / 2, h / 2 + 8); g.rotate(-Math.PI / 2); text('UNIBÒ/STORE', 0, -12, 68, '#fff', sans, 300, h - 250); text('marcon', 195, 40, 30, '#fff', sans, 800); g.rotate(Math.PI / 2); g.translate(-w / 2, -h / 2 - 8); text('CUSP', w / 2, h - 44, 36, '#fff', sans, 800); });
  at('counter', '#121113', (w, h) => { seal(g, 160, 66, 52, '#e9e6df'); text('ALMA MATTER STUDIORVM', 160, 142, 21, '#e9e6df', serif, 400, 290); text('UNIVERSITÀ DI BOLOGNA', 160, 168, 21, '#e9e6df', serif, 400, 290); g.fillStyle = '#d9d6cf'; g.fillRect(320, 36, 3, h - 72); text('marcon', 480, h / 2 + 2, 80, '#e9e6df', sans, 800, 270); });
  at('cusbHead', '#3b3b3d', (w, h) => text('CUSP', w / 2, h / 2 + 4, 86, '#f4f4f2', sans, 800, w - 20));
  at('cusb', null, (w, h) => text('CUSP', w / 2, h / 2, 74, '#f4f4f2', sans, 800, w - 8));
  at('alma', null, (w) => { text('ALMA MATTER', w / 2, 26, 30, '#d9dce6', serif, 700, w - 6); text('STUDIORVM', w / 2, 62, 30, '#d9dce6', serif, 700, w - 6); text('A.D. 1089', w / 2, 102, 22, '#d9dce6', serif, 400); });
  at('sealW', null, w => seal(g, w / 2, w / 2, w * .47, '#d9dce6'));
  at('tote', null, w => seal(g, w / 2, w / 2, w * .47, '#9c2a22'));
  // the red poster on the door: two students in the collection, drawn as figures without faces
  at('poster', '#b4141c', (w, h) => { const fig = (x, top, skin, shirt, hair, big) => { g.fillStyle = hair; g.beginPath(); g.arc(x, top, big ? 38 : 26, 0, 7); g.fill(); g.fillStyle = skin; g.beginPath(); g.ellipse(x, top + 6, 20, 24, 0, 0, 7); g.fill(); g.fillStyle = shirt; g.beginPath(); g.moveTo(x - 20, top + 34); g.lineTo(x + 20, top + 34); g.lineTo(x + 52, top + 66); g.lineTo(x + 44, top + 150); g.lineTo(x - 44, top + 150); g.lineTo(x - 52, top + 66); g.fill(); g.fillStyle = '#8f9093'; g.fillRect(x - 34, top + 150, 68, h); };
    fig(84, 96, '#8a5a3c', '#1d2444', '#1c1210', true); fig(174, 70, '#d9a883', '#a9a9ab', '#3a2416', false); text('ALMA MATTER', 84, 178, 14, '#cfd4e6', serif); seal(g, 174, 156, 22, '#55565a'); });
  at('notice', '#fbfaf6', w => { text('UNIBO STORE', w / 2, 24, 16, '#9c2a22', sans, 800); ['lunedì – venerdì', '10.00 – 19.00'].forEach((s, i) => text(s, w / 2, 56 + i * 22, 14, '#222', sans, 600)); g.fillStyle = '#8b8a86'; for (let i = 0; i < 4; i++) g.fillRect(14, 108 + i * 11, w - 28 - (i * 23) % 40, 4); });
  at('mac', null, (w, h) => text('marcon', w / 2, h / 2, 34, '#e9e6df', sans, 800));
});

export async function add(ctx) {
  const { geo } = ctx;
  const F = frameAt([B[0] + U[0] * S, B[1] + U[1] * S], -U[1], U[0]);          // out of the wall, towards the square
  const ground = (x, z) => geo.height?.(...F.at(x, z)) ?? 0;
  let base = -Infinity; for (let x = X0; x <= X1; x += 1.6) for (let z = 0; z >= zBack(x); z -= 1.1) base = Math.max(base, ground(x, z));
  const street = ground(0, 0);
  const P = place(ctx, F, { base, street, wallZ: 0, x0: X0, x1: X1, z0: Z0, depth: Z0 - ZL, top: TOP, doors: [[-DW, DW, DH]] });
  const lamp = { value: .44 }, atlas = { texture: sheet(), size: 1024, regions: R };
  const WHITE = '#ebe7de', BLACK = '#161517', METAL = '#232325', NAVY = '#1b2340', BORD = '#7a1c28', GREY = '#a7a8ab', CREAM = '#e8e0cf';
  const specs = [];
  const wall = (ax, az, bx, bz) => geo.addWall(F.at(ax, az), F.at(bx, bz));
  const prop = (x, z, hx, hz, y0, y1, mass, extra) => specs.push({ at: [x, z], half: [hx, hz], y: [y0, y1], mass, ...extra });
  const back = Math.atan2(-(ZR - ZL), X1 - X0);                                 // the turn of the back wall

  // ---- shut again: nothing of ours on the mural. Open: the leaves stand out square from the jambs
  const o = builder(atlas);
  for (const s of [-1, 1]) { const x = s * (DW + .02);
    for (const z of [.09, 1.05]) o.box(.05, DH - .04, .07, x, (DH - .04) / 2, z, '#3d4144');
    for (const y of [.08, DH - .08]) o.box(.05, .14, .96, x, y, .57, '#3d4144'); o.glass(.016, DH - .2, .9, x, DH / 2, .57);
    for (const side of [-1, 1]) o.card('banner', .42, 2.05, x + side * .012, 1.22, .57, side * Math.PI / 2);
    o.box(.09, .3, .03, x - s * .02, 1.05, .98, '#c9ccd0'); }
  // the white reveal of the doorway, and the threshold
  for (const s of [-1, 1]) o.box(.09, DH, .26, s * (DW + .045), DH / 2, -.11, '#c9b89c');
  o.box(DW * 2 + .2, .12, .26, 0, DH + .06, -.11, '#c9b89c'); o.box(DW * 2, .04, .5, 0, .02, -.08, '#8f8779');
  o.finish(P.out, street, null);
  P.out.visible = false;
  const leafWalls = [-1, 1].map(s => wall(s * (DW + .03), .08, s * (DW + .03), 1.05));

  // ================================================================ inside
  const b = builder(atlas);
  { let n = 0; for (let x = X0; x < X1 - .01; x += .4) for (let z = Z0; z > zBack(x + .2) + .02; z -= .4) { n = (n * 29 + 7) % 97; b.box(.39, .03, .39, x + .2, .03, z - .2, ['#a9573a', '#b25f40', '#9d5036', '#ab5b3e'][n % 4]); } }
  const DEEP = Z0 - ZL, mid = (Z0 + ZL) / 2, wide = X1 - X0, cx = (X0 + X1) / 2, len = Math.hypot(wide, ZR - ZL) + .1;
  for (const [x, z] of [[X0, zBack(X0)], [X1, zBack(X1)]]) b.box(.1, TOP, Z0 - z, x + (x < 0 ? -.05 : .05), TOP / 2, (Z0 + z) / 2, WHITE);
  b.box(len, TOP, .1, cx, TOP / 2, (ZL + ZR) / 2 - .05, WHITE, back);
  for (const [a, c] of [[X0, -DW], [DW, X1]]) b.box(c - a, TOP, .08, (a + c) / 2, TOP / 2, Z0 + .02, WHITE);
  b.box(DW * 2, TOP - DH, .08, 0, (TOP + DH) / 2, Z0 + .02, WHITE);
  // the barrel vault, springing from the side walls
  { const N = 12, spring = 2.75, rise = .85, pts = i => [cx - Math.cos(Math.PI * i / N) * wide / 2, spring + Math.sin(Math.PI * i / N) * rise];
    for (let i = 0; i < N; i++) { const [xa, ya] = pts(i), [xb, yb] = pts(i + 1); b.box(Math.hypot(xb - xa, yb - ya) + .02, .05, DEEP, (xa + xb) / 2, (ya + yb) / 2, mid, i % 2 ? '#eeeae1' : '#e9e5dc', 0, Math.atan2(yb - ya, xb - xa)); }
    for (const x of [-3.4, -1.6, .2]) b.box(.1, .06, .1, x, spring + rise - .14, -1.8, '#2a2a2c'); for (const x of [-3.4, -1.6, .2]) b.shape(new THREE.CircleGeometry(.07, 10), x, spring + rise - .175, -1.8, '#fff4da', 0, 'glow', Math.PI / 2); }
  // the track of the vault's edge on the back wall, then the seal and the name painted under it
  b.at(-2.2, zBack(-2.2), back, () => { b.shape(new THREE.TorusGeometry(1.9, .045, 5, 30, Math.PI), 0, 2.0, .02, '#d6d1c6'); b.card('seal', .72, .72, 0, 3.22, .06); b.card('words', 2.3, .5, 0, 2.62, .06); });
  // the red poster door behind the counter
  b.at(-1.55, zBack(-1.55), back, () => { b.box(1.16, 2.3, .05, 0, 1.15, .035, '#d8d4ca'); b.card('poster', .98, 2.14, 0, 1.13, .065); b.box(.14, .03, .05, -.38, 1.02, .1, '#222'); });
  // a garment on its hanger (seen from the side on a rail: front towards +z, the print on it)
  const garment = (x, y, z, color, print, hood) => { b.box(.012, .09, .012, x, y + .42, z, '#888'); b.box(.3, .025, .02, x, y + .37, z, '#999');
    b.box(.34, .5, .05, x, y + .1, z, color); for (const s of [-1, 1]) b.box(.09, .44, .05, x + s * .2, y + .12, z, color, 0, s * .16); if (hood) b.box(.18, .12, .08, x, y + .33, z - .02, color);
    if (print) b.card(print, .24, print === 'alma' ? .16 : print === 'sealW' ? .2 : .12, x, y + .15, z + .03); };
  // a black rail on wheels, the garments hanging square to it so that each shows its shoulder; the end one faces out
  const rail = (x, z, ry, colors, print, header, hood = true) => { b.at(x, z, ry, () => {
    for (const s of [-.72, .72]) { b.box(.035, 1.95, .035, s, .99, 0, METAL); b.box(.05, .035, .46, s, .04, 0, METAL); }
    for (const y of [1.68, .9]) b.box(1.47, .03, .03, 0, y, 0, METAL);
    for (let i = 0; i < 9; i++) b.at(-.58 + i * .135, 0, Math.PI / 2, () => { garment(0, 1.21, 0, colors[i % colors.length], null, hood); garment(0, .43, 0, colors[(i + 1) % colors.length], null, false); });
    garment(0, 1.21, .24, colors[0], print, hood);
    if (header) { b.box(1.47, .46, .03, 0, 2.18, 0, '#3b3b3d'); b.card('cusbHead', .9, .42, 0, 2.18, .02); for (const s of [-.72, .72]) b.box(.035, .5, .035, s, 2.18, 0, METAL); } });
  };
  // ---- the CUSB rail by the counter, and more along the walls
  rail(-3.75, zBack(-3.75) + .42, back, [NAVY, GREY, NAVY, '#2a3560'], 'cusb', true); prop(-3.75, zBack(-3.75) + .42, .76, .32, .02, 2.45, 28, { yaw: back });
  rail(X0 + .42, -2.25, Math.PI / 2, [BORD, NAVY, GREY, '#1f1f22'], 'alma'); prop(X0 + .42, -2.25, .3, .76, .02, 1.95, 25);
  rail(X1 - .42, -2.2, -Math.PI / 2, [GREY, CREAM, NAVY, BORD], 'sealW', false, false); prop(X1 - .42, -2.2, .3, .76, .02, 1.95, 25);
  // ---- the counter, its front with the seal and the sponsor, two screens, the till
  const CX = -2.55, CZ = -3.0;
  b.box(2.6, 1.0, .5, CX, .5, CZ, BLACK); b.box(2.68, .05, .58, CX, 1.025, CZ, '#242326'); b.card('counter', 2.55, .76, CX, .55, CZ + .254);
  for (const s of [-.9, .95]) { b.box(.42, .28, .03, CX + s, 1.33, CZ - .08, '#0e0e10'); b.box(.38, .24, .004, CX + s, 1.33, CZ - .098, '#31476a'); b.box(.05, .14, .05, CX + s, 1.11, CZ - .08, '#111'); b.box(.2, .015, .16, CX + s, 1.058, CZ - .06, '#111'); b.card('notice', .17, .21, CX + s * .72, 1.16, CZ + .2); }
  b.box(.28, .12, .26, CX - .2, 1.11, CZ, '#1c1c1f'); b.box(.02, .2, .02, CX + .2, 1.15, CZ + .08, '#111'); b.box(.2, .09, .03, CX + .2, 1.28, CZ + .08, '#111'); b.box(.17, .06, .004, CX + .2, 1.28, CZ + .097, '#2f9bff', 0, 0, 0, 'glow');
  solid(ctx, F, CX, .525, CZ, 1.34, .525, .29, base); wall(CX - 1.34, CZ + .29, CX + 1.34, CZ + .29); wall(CX + 1.34, CZ + .29, CX + 1.34, zBack(CX + 1.34)); wall(CX - 1.34, CZ + .29, CX - 1.34, zBack(CX - 1.34));
  // ---- the table of folded clothes in the middle
  { const x = -2.9, z = -1.55; b.box(1.3, .05, .7, x, .78, z, '#d9d5cc'); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(.05, .76, .05, x + a * .58, .39, z + c * .29, METAL); b.box(1.2, .03, .6, x, .3, z, '#cfcabf');
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4 - i % 2; k++) b.box(.25, .045, .3, x - .45 + i * .3, .83 + k * .047, z + (i % 2 ? .1 : -.1), [NAVY, BORD, GREY, CREAM][(i + (k > 1 ? 1 : 0)) % 4]);
    for (let i = 0; i < 3; i++) b.box(.3, .12, .4, x - .36 + i * .36, .38, z, [NAVY, '#1f1f22', BORD][i]);
    prop(x, z, .67, .37, .02, 1.04, 22); }
  // ---- shelves of mugs, bottles with bamboo caps and notebooks, by the window side
  { const x = -4.25, z = -.5; for (const s of [-.6, .6]) b.box(.04, 1.7, .32, x + s, .86, z, METAL); for (const y of [.35, .82, 1.29, 1.7]) b.box(1.24, .03, .34, x, y, z, '#c9a06a');
    for (let i = 0; i < 7; i++) { const mx = x - .48 + i * .16; b.cyl(.045, .045, .1, mx, .885, z, i % 2 ? '#f3f1ea' : BORD, 10); b.box(.018, .055, .03, mx + .055, .885, z, i % 2 ? '#f3f1ea' : BORD); b.card('tote', .055, .055, mx, .885, z - .047, Math.PI);
      b.cyl(.04, .04, .2, mx, 1.405, z, [NAVY, '#e8e6e0', BORD][i % 3], 10); b.cyl(.026, .026, .045, mx, 1.528, z, '#c9a06a', 8); }
    for (let i = 0; i < 6; i++) b.box(.13, .2 - (i % 2) * .03, .05, x - .45 + i * .18, .465, z, [NAVY, BORD, '#1f1f22'][i % 3]);
    for (let i = 0; i < 4; i++) { const hx = x - .42 + i * .28; b.ball(.085, hx, 1.74, z, [NAVY, BORD, '#1f1f22', GREY][i]); b.box(.13, .015, .09, hx, 1.725, z - .11, [NAVY, BORD, '#1f1f22', GREY][i]); }
    prop(x, z, .64, .19, .02, 1.84, 24); }
  // ---- the shoppers on their stand, and a torso in a hoodie inside the door
  { const x = .95, z = -.55; b.cyl(.2, .2, .03, x, .04, z, METAL, 12); b.cyl(.02, .02, 1.5, x, .79, z, METAL); b.box(.5, .025, .025, x, 1.5, z, METAL);
    for (const [s, c] of [[-.17, CREAM], [.17, '#1f1f22']]) { b.box(.3, .36, .06, x + s, 1.12, z, c); b.box(.012, .2, .012, x + s - .07, 1.4, z, c); b.box(.012, .2, .012, x + s + .07, 1.4, z, c); b.card('tote', .17, .17, x + s, 1.12, z - .034, Math.PI); }
    prop(x, z, .36, .2, .02, 1.54, 6); }
  { const x = -1.55, z = -.7; b.cyl(.17, .17, .03, x, .04, z, METAL, 12); b.cyl(.025, .025, .9, x, .5, z, METAL); b.box(.38, .55, .22, x, 1.22, z, NAVY); for (const s of [-1, 1]) b.box(.1, .5, .12, x + s * .25, 1.2, z, NAVY, 0, s * .12); b.cyl(.06, .05, .12, x, 1.55, z, '#d9d5cc'); b.box(.22, .14, .12, x, 1.44, z - .1, NAVY); b.card('cusb', .28, .14, x, 1.3, z + .115);
    prop(x, z, .33, .18, .02, 1.63, 9, { core: [.2, 1.6] }); }
  b.finish(P.room, base, lamp);
  loosen(ctx, P.room, specs);

  // ================================================================ walls, floor, the city's own walls
  wall(X0, Z0, X0, zBack(X0)); wall(X0, zBack(X0), X1, zBack(X1)); wall(X1, zBack(X1), X1, Z0);
  wall(X0, Z0, -DW, Z0); wall(DW, Z0, X1, Z0); for (const s of [-1, 1]) wall(s * DW, Z0, s * DW, 0);
  const shutWall = wall(-DW, .02, DW, .02);
  addLightRoom(F.at, X0, X1, ZL, Z0 + .1, -.3, TOP + .1, 'shop', { window: [0, 1] });
  const inRoom = (x, z) => x > X0 - .05 && x < X1 + .05 && z < .1 && z > zBack(Math.min(X1, Math.max(X0, x))) - .05;
  geo.walkIn.push((x, z) => inRoom(...F.to(x, z)));
  let carved = false;

  // ================================================================ people
  const crew = crowd(ctx, F, base);
  const clerk = { x: -2.6, z: -3.62, a: 0, role: 'clerk' }, folder = { x: -2.9, z: -2.35, a: Math.PI, role: 'clerk' };
  const look = (x, z, tx, tz) => ({ x, z, a: Math.atan2(tx - x, tz - z), role: 'customer' });
  const shoppers = [look(-3.95, -2.2, -4.5, -2.2), look(.45, -2.4, 1.1, -2.4), look(-4.2, -1.15, -4.25, -.5)];
  const rounds = [[.3, -1.3], [-.9, -2.0], [-.3, -.9]], browser = { x: .3, z: -1.3, a: 0, role: 'customer' };
  function fill(near) {
    const k = (ctx.quality ?? 2) < 2;
    crew.fill(near && P.open ? [clerk, ...(k ? [shoppers[0]] : [folder, browser, ...shoppers])] : []);
  }

  // ================================================================ buying
  const merch = () => { const st = ctx.tobacco?.state; return st ? st.merch ||= {} : {}; };
  ctx.merch = { rows() { const have = MERCH.filter(m => merch()[m[2]] > 0); return have.length ? `<h2 style="margin-top:14px">UniBo Store</h2>${have.map(([n, , id]) => `<div class="tc-row"><span><b>${n}</b> × ${merch()[id]}</span></div>`).join('')}` : ''; } };
  const panel = counterPanel(ctx);
  const open = () => panel.open({ title: 'UniBo Store', sub: 'Piazza Verdi 2/a', items: MERCH, verb: 'Compra', note: 'Finisce tutto nello zaino (I).', buy: ([n, price, id]) => {
    const T = ctx.tobacco, st = T?.state; if (!st) return `Preso: ${n}`;
    if (Number.isFinite(st.money)) { if (st.money + 1e-6 < price) return 'Non hai abbastanza soldi.'; st.money = Math.round((st.money - price) * 100) / 100; }
    merch()[id] = (merch()[id] || 0) + 1; T.save?.(); T.refreshHud?.(); ctx.audio?.play?.('door', .2); return `${n}: è nello zaino.`; } });
  const act = { label: 'Compra al banco UniBo Store', dist: .5, run: open };
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk' || !P.open) return null;
    const [x, z] = F.to(ctx.player.x, ctx.player.z), d = Math.hypot(Math.max(0, Math.abs(x - CX) - 1.34), z - CZ - .29); if (d > 1.3 || !inRoom(x, z)) return null;
    act.dist = d * .4; return act;
  });
  ctx.unibostore = { name: 'UniBo Store', door: F.at(0, .3), at: F.at, to: F.to, base, open, npcs: crew.people, rect: [F.at(X0, zBack(X0)), F.at(X1, zBack(X1)), F.at(X1, 0), F.at(X0, 0)], get isOpen() { return P.open; } };

  { const [x, z] = F.at(0, 2.4); registerVisitable(ctx, { name: 'UniBo Store', x, z, yaw: F.yaw, sub: 'Piazza Verdi 2/a', poly: ctx.unibostore.rect, h: 0 }); }

  P.setOpen(false, false);
  let tick = 1, clock = 0;
  return dt => {
    const p = ctx.camera.position, d = Math.hypot(p.x - F.x, p.z - F.z);
    P.root.visible = d < 220;
    if ((tick += dt) > .4) { tick = 0;
      const [x, z] = F.to(ctx.player.x, ctx.player.z), now = OPEN(ctx.time ?? 12) || inRoom(x, z) && z < -.1;          // nobody gets locked in
      P.setOpen(now, false); P.out.visible = now; shutWall.off = now; for (const w of leafWalls) w.off = !now; if (!now && panel.title === 'UniBo Store') panel.close();
      if (!carved && d < 200) carved = openWalls(geo, F, { zf: 0, gaps: [[-DW, DW]], inRoom: (x, z) => x > X0 && x < X1 && z < -.3 && z > zBack(x), centre: [-1.5, -2] });
      lamp.value = .44 + ctx.uniforms.uNight.value * .14;
      fill(d < 40);
    }
    if (d < 35 && P.open) { clock += dt; const k = Math.floor(clock / 6), u = Math.min(1, (clock / 6 - k) * 2), a = rounds[k % 3], c = rounds[(k + 1) % 3];
      crew.move(browser, a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, Math.atan2(c[0] - a[0], c[1] - a[1]), u < 1); }
    P.update(dt);
  };
}
