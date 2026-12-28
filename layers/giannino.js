// Gelateria Giannino (parody name), Via San Vitale 2/a at the corner with Via Zamboni, under the Two Towers: the front
// looks west at them, the flank is the back wall of the San Vitale portico, with its own door.
// No published photo shows this branch's room or front: the inside follows the one photo of the same firm's Via
// Montegrappa room (dark green walls with the owner's motto and the row of flavour cards, the slatted wooden bench,
// wooden tables edged in orange, orange wire chairs, the blue glazed skylight with trailing flowers, the white wall with
// "HERE" on it); the counter, the front and the layout are ours. Flavour names are the ones on the shop's cards.
// Local frame: origin on the front wall line, +x to the right seen from the towers (towards the portico), +z out of it.
import * as THREE from 'three';
import { addLightRoom } from '../lib/rooms.js';
import { addRoom, updateRooms } from '../lib/openings.js';
import { registerVisitable } from '../lib/visitabili.js';
import { sitting } from '../lib/sit.js';
import { paint, frameAt, builder, loosen, solid, crowd } from '../lib/verdi-kit.js';
import { portalBoxAt, portalVisible, breachNearRoom } from '../lib/occlusion.js';
import { FLAVOURS, SIZES, gelatoId, scoopGeometry } from '../lib/gelato.js';

const CORNER = [309.77, -81.91], FAR_END = [315.4, -93.4], BACK_END = [319.15, -78.72];     // the building's own ground floor lines
const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const U = unit(CORNER, FAR_END), V = unit(CORNER, BACK_END), HALF = 4.5;
const X0 = -4.5, X1 = 3.4, Z0 = -.35, ZB = -7.6, H = 4.0, TOP = 5.0;      // room; TOP: the street floor of the house
const DOOR = [.25, 1.95], DH = 2.9, WINDOWS = [[-3.9, -.55], [2.35, 3.3]], SILL = .55;
const SIDE = [1.0, 2.45];                                     // the portico door, in metres along the portico wall from the corner
const GREEN = '#1d5b3a', GREEN_D = '#14432c', ORANGE = '#e2641c', WOOD = '#a9763f', CREAM = '#f2ede2', BLACK = '#1c1c1e';
const CX0 = -3.42, CX1 = -2.55, CZ0 = -1.25, CZ1 = -5.75, BEHIND = -3.95;      // the counter and where the gelataio stands

const R = { sign: [0, 0, 1536, 220], small: [0, 220, 768, 130], quote: [768, 220, 1280, 300], here: [0, 350, 512, 512], board: [512, 520, 640, 800], aboard: [1152, 520, 384, 576],
  art: [1536, 520, 256, 320], art2: [1792, 520, 256, 320], tags: [0, 1330, 2048, 450], cards: [0, 1790, 2048, 170] };
const TAG = i => [(i % 8) * 256, 1330 + Math.floor(i / 8) * 150, 256, 150];
const CARD = i => [i * 128, 1790, 128, 170];
for (let i = 0; i < FLAVOURS.length; i++) R['tag' + i] = TAG(i);
for (let i = 0; i < 16; i++) R['card' + i] = CARD(i);

const sheet = () => paint(2048, 2048, g => {
  const sans = '"Gill Sans","Century Gothic",Futura,Helvetica,Arial,sans-serif', tall = '"Avenir Next Condensed","Oswald","Arial Narrow",Impact,sans-serif';
  const at = (rect, bg, draw) => { const [x, y, w, h] = rect; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.textAlign = 'center'; g.textBaseline = 'middle'; draw(w, h); g.restore(); };
  const text = (s, x, y, size, color, font = sans, weight = 700, max) => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.fillText(s, x, y, max); };
  // our own mark: a cone with two scoops drawn in one orange line
  const mark = (x, y, s, color) => { g.strokeStyle = color; g.lineWidth = s * .09; g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(x - s * .34, y); g.lineTo(x, y + s * .66); g.lineTo(x + s * .34, y); g.closePath(); g.stroke();
    g.beginPath(); g.arc(x - s * .14, y - s * .17, s * .2, 2.2, 6.0); g.stroke(); g.beginPath(); g.arc(x + s * .14, y - s * .2, s * .2, 3.5, 7.3); g.stroke(); };
  at(R.sign, '#f6f0e3', (w, h) => { mark(150, 105, 150, ORANGE); text('GELATERIA GIANNINO', w / 2 + 110, 92, 112, ORANGE, sans, 700, w - 360); text('GELATO ARTIGIANALE BOLOGNESE · DAL 1976', w / 2 + 110, 175, 40, '#8a4a22', sans, 400, w - 380); });
  at(R.small, '#f6f0e3', (w, h) => { mark(72, 58, 86, ORANGE); text('GELATERIA GIANNINO', w / 2 + 55, 54, 54, ORANGE, sans, 700, w - 170); text('via San Vitale 2/a · ingresso dal portico', w / 2 + 55, 104, 25, '#8a4a22', sans, 400); });
  // on the green wall, as in the photo
  at(R.quote, null, (w) => { g.textAlign = 'left'; text('“Io vivo per la passione', 20, 66, 88, '#fff', sans, 700, w - 40); text('la mia passione è il Gelato”', 20, 168, 88, '#fff', sans, 700, w - 40); g.textAlign = 'right'; text('(Giannino)', w - 40, 258, 56, '#fff', sans, 400); });
  at(R.here, null, (w) => { const c = '#24302a'; g.strokeStyle = c; g.lineWidth = 12; g.beginPath(); g.arc(w / 2, 70, 34, 2.6, .55); g.lineTo(w / 2, 146); g.closePath(); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(w / 2, 68, 10, 0, 7); g.fill();
    text('HERE', w / 2, 210, 96, c); ['you can find the typical', 'Bolognese ice cream, which is', 'rich of nutrients, as tradition', 'dictates.'].forEach((s, i) => text(s, w / 2, 300 + i * 46, 36, c, sans, 500)); });
  at(R.board, '#17201b', (w, h) => { text('I NOSTRI GUSTI', w / 2, 46, 52, '#f6b15c', tall, 700); FLAVOURS.forEach(([n], i) => { g.textAlign = 'left'; text(n, 40, 102 + i * 24.5, 22, i >= 21 ? '#a8e08a' : '#f2ede2', sans, 500, 560); });
    g.textAlign = 'center'; SIZES.forEach(([n, k, p], i) => text(`${n} · ${k} gusti · €${p.toFixed(2).replace('.', ',')}`, w / 2, 712 + i * 32, 26, '#f6b15c', sans, 700)); });
  at(R.aboard, '#1f2420', (w, h) => { g.strokeStyle = WOOD; g.lineWidth = 18; g.strokeRect(9, 9, w - 18, h - 18); mark(w / 2, 90, 100, '#ff8a3a'); text('GIANNINO', w / 2, 196, 66, '#fff', tall); text('gelato del giorno', w / 2, 248, 30, '#f6b15c', sans, 500);
    ['Che fatica farlo', 'Le Due Torri', 'Brontolo', 'Bologna ride', 'Crema come una volta'].forEach((s, i) => text(s, w / 2, 310 + i * 42, 30, '#f2ede2', sans, 500, w - 40)); text('coni e coppette', w / 2, 535, 34, '#ff8a3a'); });
  // two flat posters, our own drawings
  for (const [rect, bg, a, b] of [[R.art, '#e9dcc3', '#d5582c', '#23150f'], [R.art2, '#1d1a18', '#e9dcc3', '#d5582c']]) at(rect, bg, (w, h) => { g.fillStyle = a; g.beginPath(); g.arc(w * .5, h * .36, w * .25, 0, 7); g.fill(); g.fillStyle = '#e9a0a8'; g.beginPath(); g.arc(w * .42, h * .25, w * .16, 0, 7); g.fill(); g.fillStyle = b; g.beginPath(); g.moveTo(w * .26, h * .44); g.lineTo(w * .74, h * .44); g.lineTo(w * .5, h * .92); g.fill(); g.strokeStyle = a; g.lineWidth = 4; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(w * (.32 + i * .06), h * .46); g.lineTo(w * (.52 + i * .05), h * (.82 - i * .11)); g.stroke(); } });
  FLAVOURS.forEach(([name], i) => at(TAG(i), '#fdfbf6', (w, h) => { const green = i >= 21, words = name.toUpperCase().split(' '), lines = ['']; for (const s of words) (lines.at(-1) + ' ' + s).trim().length > 14 ? lines.push(s) : lines.push((lines.pop() + ' ' + s).trim());
    g.strokeStyle = green ? '#2f8a3a' : BLACK; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); lines.forEach((s, k) => text(s, w / 2, h / 2 + (k - (lines.length - 1) / 2) * 42, 44, green ? '#2f8a3a' : BLACK, tall, 700, w - 18)); }));
  // the framed flavour cards along the wall: a little figure and two lines
  for (let i = 0; i < 16; i++) at(CARD(i), '#f7f4ec', (w, h) => { g.strokeStyle = '#c9c2b0'; g.lineWidth = 5; g.strokeRect(2, 2, w - 4, h - 4); text(FLAVOURS[i][0].toUpperCase(), w / 2, 22, 15, BLACK, tall, 700, w - 12);
    const c = ['#2f8a4a', '#d5582c', '#1f5a3a', '#e2641c', '#3a3a3c', '#c94f32'][i % 6]; g.fillStyle = c; g.beginPath(); g.arc(w / 2, 84, 26 + i % 3 * 4, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * 28, 66 + (i % 4) * 8, 10, 0, 7); g.fill(); g.fillStyle = '#f7f4ec'; g.beginPath(); g.arc(w / 2 + s * 9, 78, 4, 0, 7); g.fill(); g.fillStyle = c; } g.fillRect(w / 2 - 18, 110, 36, 14);
    g.fillStyle = '#8b857a'; for (let k = 0; k < 3; k++) g.fillRect(16, 136 + k * 9, w - 32 - (k % 2) * 18, 3); });
});

export async function add(ctx) {
  const { geo } = ctx;
  const origin = [CORNER[0] + U[0] * HALF, CORNER[1] + U[1] * HALF];
  const F = frameAt(origin, U[1], -U[0]);                   // the front faces west-south-west
  const P2 = frameAt(CORNER, -V[1], V[0]);                  // the portico wall faces south; local x from the corner
  const sideAt = (d, z = 0) => F.to(...P2.at(d, z));        // a point of the portico wall in the room's frame
  const H0 = (x, z) => geo.height?.(x, z) ?? 0, ground = (lx, lz) => H0(...F.at(lx, lz));
  let base = -Infinity; for (const x of [X0, -2, 0, 2, 4.4]) for (const z of [0, -2.5, -5, ZB]) base = Math.max(base, ground(x, z));
  const street = ground((DOOR[0] + DOOR[1]) / 2, .1);
  const root = new THREE.Group(); root.position.set(F.x, 0, F.z); root.rotation.y = F.yaw; ctx.scene.add(root);
  const room = new THREE.Group(), out = new THREE.Group(), side = new THREE.Group(); root.add(room, out);
  side.position.set(P2.x, 0, P2.z); side.rotation.y = P2.yaw; ctx.scene.add(side);
  // ---- holes in the house's walls: the front door and windows, the door in the portico
  let cutFront = false, cutSide = false;
  { const [x, z] = F.at(0, 0); addRoom({ x, z, yaw: F.yaw, out: 1, W: X1 - X0, D: -ZB, far: 80, base: street, w0: -.6, w1: .3, holes: [[DOOR[0], DOOR[1], -.4, DH], ...WINDOWS.map(([a, b]) => [a, b, SILL, DH])], set(o) { cutFront = o; } }); }
  { const c = (SIDE[0] + SIDE[1]) / 2, h = (SIDE[1] - SIDE[0]) / 2, [x, z] = P2.at(c, 0); addRoom({ x, z, yaw: P2.yaw, out: 1, W: h * 2, D: 1, far: 80, base: H0(x, z), w0: -.6, w1: .25, holes: [[-h, h, -.4, 2.75]], set(o) { cutSide = o; } }); }

  // The cut facade is not necessarily in sight: use both street and portico apertures.
  const portals = [portalBoxAt(F.at, DOOR[0], DOOR[1], street - .4, street + DH, -.6, .3)];
  for (const [a, b] of WINDOWS) portals.push(portalBoxAt(F.at, a, b, street + SILL, street + DH, -.6, .3));
  const [sx, sz] = P2.at((SIDE[0] + SIDE[1]) / 2, 0), sideBase = H0(sx, sz);
  portals.push(portalBoxAt(P2.at, SIDE[0], SIDE[1], sideBase - .4, sideBase + 2.75, -.6, .25));
  const vis = { shown: true, hold: 0 };
  let spawnInside = true;
  const maySpawn = s => spawnInside || s.out;

  const lamp = { value: .3 }, atlas = { texture: sheet(), size: 2048, regions: R };
  const specs = [], outSpecs = [];
  const wall = (ax, az, bx, bz) => geo.addWall(F.at(ax, az), F.at(bx, bz));
  const prop = (list, x, z, hx, hz, y0, y1, mass, extra) => list.push({ at: [x, z], half: [hx, hz], y: [y0, y1], mass, ...extra });

  // ================================================================ the front, towards the towers
  const o = builder(atlas), OCHRE = '#b9603c', TRIM = '#cdbfa6';
  const piece = (a, b, y0, y1, c, z = .04, d = .08) => o.box(b - a, y1 - y0, d, (a + b) / 2, (y0 + y1) / 2, z, c);
  { const holes = [...WINDOWS.map(([a, b]) => [a, b, SILL]), [DOOR[0], DOOR[1], -.4]].sort((p, q) => p[0] - q[0]); let x = -HALF - .05;
    for (const [a, b, y] of holes) { piece(x, a, 0, DH, OCHRE); if (y > 0) { piece(a, b, 0, y, OCHRE); piece(a - .06, b + .06, y - .06, y, TRIM, .07, .18); } x = b; }
    piece(x, HALF - .05, 0, DH, OCHRE); piece(-HALF - .05, HALF - .05, DH, TOP, OCHRE); piece(-HALF - .05, HALF - .05, TOP - .14, TOP, TRIM, .09, .18); }
  for (const [a, b, y] of [...WINDOWS.map(w => [...w, SILL]), [...DOOR, 0]]) {        // dark green frames round every opening
    for (const x of [a, b]) o.box(.09, DH - y + .05, .14, x, (DH + y) / 2, .06, GREEN_D); o.box(b - a + .18, .1, .15, (a + b) / 2, DH + .04, .07, GREEN_D);
    if (y > 0) { o.box(b - a, .08, .1, (a + b) / 2, y + .04, .02, GREEN_D); o.glass(b - a, DH - y, .012, (a + b) / 2, (DH + y) / 2, -.02); for (let x = a + (b - a) / 3; x < b - .4; x += (b - a) / 3) if (b - a > 2) o.box(.035, DH - y, .05, x, (DH + y) / 2, -.02, GREEN_D); o.box(b - a, .035, .05, (a + b) / 2, 2.35, -.02, GREEN_D); } }
  o.box(5.5, .82, .06, -.4, 3.55, .1, GREEN_D); o.card('sign', 5.3, .76, -.4, 3.55, .135);
  o.box(DOOR[1] - DOOR[0], .03, .5, (DOOR[0] + DOOR[1]) / 2, .02, -.1, '#8d877c');      // the doorstep
  // an orange awning over the big window
  { const [a, b] = WINDOWS[0]; o.box(b - a + .3, .04, .72, (a + b) / 2, 3.0, .42, ORANGE, 0, 0, .28); for (let x = a - .1; x < b + .1; x += .42) o.box(.2, .14, .02, x + .11, 2.82, .76, x % .84 < .42 ? ORANGE : CREAM); }
  o.finish(out, street, null);
  // on the pavement: the board and two of the orange chairs
  const chairAt = (b, x, z, ry, y0 = 0) => b.at(x, z, ry, () => {
    const C = '#ec5a2a'; for (const sx of [-.19, .19]) for (const sz of [-.19, .19]) b.box(.02, .46, .02, sx, .23, sz, C, 0, sx * -.12, sz * .12);
    for (let k = -3; k <= 3; k++) b.box(.014, .012, .4, k * .063, .462, 0, C); for (const s of [-1, 1]) b.box(.42, .016, .016, 0, .458, s * .2, C);
    for (let k = -3; k <= 3; k++) b.box(.012, .42, .012, k * .063, .68, -.215, C, 0, 0, -.1); b.box(.44, .022, .022, 0, .89, -.236, C); for (const s of [-1, 1]) b.box(.022, .44, .022, s * .212, .68, -.214, C, 0, 0, -.1); }, y0);
  { const s = builder(atlas), z = .8, y = ground(-4, z) - street;
    s.at(-4.15, z, .35, () => { for (const k of [-1, 1]) s.box(.6, .92, .035, 0, .47, k * .13, WOOD, 0, 0, -k * .27); s.card('aboard', .52, .78, 0, .5, .153, 0, -.27); }, y);
    prop(outSpecs, -4.15, z, .36, .3, y, y + 1.0, 6, { yaw: .35 });
    for (const [x, ry] of [[-2.7, .25], [-1.45, -.3]]) { chairAt(s, x, .62, ry, y); prop(outSpecs, x, .62, .25, .27, y, y + .93, 4, { yaw: ry, material: 'metal' }); }
    s.finish(out, street, null); loosen(ctx, out, outSpecs); }
  // ---- and the door under the portico
  { const s = builder(atlas), y0 = H0(...P2.at((SIDE[0] + SIDE[1]) / 2, -.2)), [a, b] = SIDE, c = (a + b) / 2;
    for (const x of [a, b]) s.box(.09, 2.8, .12, x, 1.4, .05, GREEN_D); s.box(b - a + .18, .1, .13, c, 2.8, .06, GREEN_D);
    s.box(1.7, .34, .05, c, 3.06, .06, GREEN_D); s.card('small', 1.62, .28, c, 3.06, .09);
    s.box(.66, 1.06, .04, b + .6, 1.6, .03, WOOD); s.card('board', .58, .72, b + .6, 1.68, .056);
    s.finish(side, y0, null); }

  // ================================================================ inside
  const b = builder(atlas);
  // floor: large pale stone-look tiles
  { let n = 0; for (let x = X0; x < X1 - .01; x += .79) for (let z = Z0 + .35; z > ZB + .01; z -= .795) { n = (n * 37 + 11) % 101; const w = Math.min(.79, X1 - x), d = Math.min(.795, z - ZB); b.box(w - .006, .03, d - .006, x + w / 2, .03, z - d / 2, ['#c9c7c2', '#c2c0bb', '#cecbc5', '#bdbbb7'][n % 4]); } b.box(X1 - X0, .02, -ZB, (X0 + X1) / 2, .012, ZB / 2, '#8f8d89'); }
  // walls: white front and sides, the green back wall; the right one leaves the passage to the portico door
  const [ax, az] = sideAt(SIDE[0]), [bx, bz] = sideAt(SIDE[1]);      // the two jambs of the portico door
  b.box(.1, H, -ZB + .35, X0 - .05, H / 2, ZB / 2 + Z0 / 2 - .1, CREAM);
  b.box(X1 - X0, H, .1, (X0 + X1) / 2, H / 2, ZB - .05, GREEN);
  { const piece = (z0, z1, y0, y1) => b.box(.1, y1 - y0, z0 - z1, X1 + .05, (y0 + y1) / 2, (z0 + z1) / 2, CREAM); piece(Z0 + .2, az, 0, H); piece(az, bz, 2.75, H); piece(bz, ZB, 0, H); }
  // the passage through the thickness of the wall
  for (const [x, z] of [[ax, az], [bx, bz]]) { const s = z === az ? 1 : -1; b.box(x - X1, 2.75, .1, (x + X1) / 2, 1.375, z + s * .05, CREAM); wall(X1, z, x, z); }
  { const x = Math.min(ax, bx), xm = Math.max(ax, bx); b.box(xm - X1, .03, az - bz, (xm + X1) / 2, .028, (az + bz) / 2, '#8d877c'); b.box(xm - X1, .08, az - bz + .2, (xm + X1) / 2, 2.79, (az + bz) / 2, CREAM); }
  // inner face of the front wall, round the door and the windows
  { const holes = [...WINDOWS.map(([a, c]) => [a, c, SILL]), [DOOR[0], DOOR[1], 0]].sort((p, q) => p[0] - q[0]); let x = X0;
    for (const [a, c, y] of holes) { b.box(a - x, H, .08, (x + a) / 2, H / 2, Z0, CREAM); b.box(c - a, H - DH, .08, (a + c) / 2, (H + DH) / 2, Z0, CREAM); if (y > 0) b.box(c - a, y, .08, (a + c) / 2, y / 2, Z0, CREAM);
      for (const e of [a, c]) b.box(.04, DH - y, -Z0, e, (DH + y) / 2, Z0 / 2, CREAM); b.box(c - a, .04, -Z0, (a + c) / 2, DH + .02, Z0 / 2, CREAM); if (y > 0) b.box(c - a, .05, -Z0, (a + c) / 2, y, Z0 / 2, WOOD); x = c; }
    b.box(X1 - x, H, .08, (x + X1) / 2, H / 2, Z0, CREAM); }
  // ceiling, teal green, with the glazed skylight lit blue and flowers trailing round it
  b.box(X1 - X0, .1, -ZB, (X0 + X1) / 2, H + .05, ZB / 2, '#1c6b55');
  { const cx = .35, cz = -4.1, w = 3.0, d = 3.9, c = .7, shape = new THREE.Shape([[-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c]].map(p => new THREE.Vector2(...p)));
    b.shape(new THREE.ShapeGeometry(shape), cx, H - .012, cz, '#2b4fe0', 0, 'glow', Math.PI / 2);
    for (let k = -1.5; k <= 1.5; k += .6) b.box(.035, .02, d - (Math.abs(k) > w / 2 - c ? (Math.abs(k) - w / 2 + c) * 2 : 0), cx + k, H - .03, cz, '#10163c');
    for (let k = -1.6; k <= 1.6; k += .64) b.box(w, .02, .035, cx, H - .03, cz + k, '#10163c');
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const sx of [-1, 1]) for (let z = -d / 2 + .3; z < d / 2 - .2; z += .24) for (let k = 0; k < 3; k++) { const x = cx + sx * (w / 2 + .08 + rnd() * .14), drop = .06 + rnd() * .34;
      b.ball(.05 + rnd() * .06, x, H - drop * .5, cz + z + rnd() * .2, ['#2f6b3a', '#3f8448', '#2a5a44', '#4d7a35'][Math.floor(rnd() * 4)]); if (rnd() < .3) b.ball(.028, x - sx * .06, H - drop, cz + z, ['#d8457a', '#8a5ad8', '#e8e2f2'][Math.floor(rnd() * 3)]); } }
  // the lower green soffit with its curved edge over the bench, spots in it
  { const s = new THREE.Shape(); s.moveTo(X0, 0); s.lineTo(X1, 0); s.lineTo(X1, .75); s.bezierCurveTo(1.6, 1.5, .4, .6, -1.2, 1.1); s.bezierCurveTo(-2.6, 1.55, -3.6, 1.2, X0, 1.35); s.closePath();
    b.shape(new THREE.ExtrudeGeometry(s, { depth: .26, bevelEnabled: false }), 0, H - .01, ZB, '#1f7a52', 0, 'solid', Math.PI / 2);
  }
  for (const x of [-3.3, -1.7, -.1, 1.5, 2.8]) b.cyl(.06, .06, .012, x, H - .28, ZB + .5, '#fff1cf', 12, 0, 0, 'glow');
  // track with spots along the right wall
  b.box(.03, .03, 5.6, X1 - .3, H - .06, -4.2, BLACK); for (let z = -1.8; z > -7; z -= .8) { b.cyl(.05, .065, .12, X1 - .34, H - .16, z, BLACK, 10, -.5); b.cyl(.045, .045, .01, X1 - .37, H - .22, z, '#fff6dc', 10, -.5, 0, 'glow'); }
  // ---- the green wall: motto, cards, posters, light strip, the slatted bench
  b.card('quote', 3.6, .84, -1.55, 2.62, ZB + .012);
  b.card('art', .48, .6, 1.25, 2.6, ZB + .03); b.card('art2', .48, .6, 1.85, 2.6, ZB + .03);
  for (let i = 0; i < 16; i++) b.card('card' + i, .26, .345, -3.3 + i * .42, 1.8, ZB + .014);
  b.glow(6.4, .03, .03, .2, 1.18, ZB + .05, '#8dffc0');
  const BX0 = -2.0, BX1 = 3.35, BC = (BX0 + BX1) / 2;
  for (let k = 0; k < 6; k++) b.box(BX1 - BX0, .055, .075, BC, .44, ZB + .08 + k * .082, k % 2 ? WOOD : '#b98549');
  for (let k = 0; k < 5; k++) b.box(BX1 - BX0, .085, .045, BC, .6 + k * .1, ZB + .06, k % 2 ? WOOD : '#b98549');
  b.box(BX1 - BX0, .4, .46, BC, .2, ZB + .27, '#8d6134'); solid(ctx, F, BC, .235, ZB + .29, (BX1 - BX0) / 2, .235, .28, base);
  wall(BX0, ZB + .56, BX1, ZB + .56); wall(BX0, ZB, BX0, ZB + .56);
  // the white wall with its lettering, a flavour card or two, and the old green machine on its cabinet
  b.card('here', 1.7, 1.7, X1 - .012, 2.35, -5.2, -Math.PI / 2);
  for (let i = 0; i < 4; i++) b.card('card' + (15 - i), .2, .265, X1 - .012, 1.55, -6.45 - i * .28, -Math.PI / 2);
  b.box(.55, .95, .75, X1 - .3, .475, -3.5, '#7b4f2a'); b.box(.6, .05, .8, X1 - .3, .975, -3.5, BLACK);
  b.box(.34, .5, .34, X1 - .3, 1.35, -3.5, '#1f7a52'); b.cyl(.17, .17, .34, X1 - .3, 1.6, -3.5, '#1f7a52', 14, 0, Math.PI / 2); b.cyl(.05, .05, .18, X1 - .52, 1.2, -3.5, '#c9ccd0', 10); b.cyl(.14, .14, .04, X1 - .34, 1.02, -3.5, '#c9ccd0', 14);
  solid(ctx, F, X1 - .3, .5, -3.5, .3, .5, .4, base); wall(X1 - .58, -3.12, X1 - .58, -3.88); wall(X1 - .58, -3.12, X1, -3.12); wall(X1 - .58, -3.88, X1, -3.88);

  // ---- the counter: green fluted front, the two rows of tubs under glass, the till, the cones
  const CM = (CZ0 + CZ1) / 2, CL = CZ0 - CZ1, CXm = (CX0 + CX1) / 2;
  b.box(CX1 - CX0, .86, CL, CXm, .43, CM, GREEN_D); for (let z = CZ0 - .06; z > CZ1; z -= .11) b.cyl(.035, .035, .8, CX1, .45, z, GREEN, 8);
  b.box(.03, .1, CL, CX1 + .03, .05, CM, BLACK); b.box(.1, .035, CL, CX1 + .04, .88, CM, WOOD);
  b.box(CX1 - CX0, .02, CL, CXm, .87, CM, '#c9ccd0');
  const tubZ = i => CZ0 - .22 - i * .335;
  FLAVOURS.forEach((f, i) => {
    const row = i < 12 ? 0 : 1, x = row ? -3.2 : -2.82, z = tubZ(i % 12), y = .99 + row * .1;
    b.box(.34, .1, .3, x, y - .06, z, '#b9bdc2'); b.box(.3, .012, .26, x, y - .006, z, f[2]);
    b.shape(scoopGeometry(.125, i, i, .62), x, y, z, f[2], i);
    b.shape(scoopGeometry(.07, i, i + 9, .7), x - .04, y + .055, z + .03, f[2], i * 2);
    for (let k = 0; k < 7; k++) b.ball(.012, x + Math.cos(k * 2.3 + i) * .07, y + .075 - (k % 3) * .014, z + Math.sin(k * 2.3 + i) * .07, f[3]);
    // its name on a little flag, leaning to be read across the glass
    b.box(.008, .12, .008, x + (row ? -.02 : .14), y + .05, z - .1, '#8d9094'); b.card('tag' + i, .25, .146, x + (row ? .02 : .185), y + (row ? .17 : .06), z - .02, Math.PI / 2, -.5);
  });
  // the sneeze guard
  b.glass(.012, .42, CL, CX1 + .03, 1.2, CM); b.glass(.62, .012, CL, -2.85, 1.42, CM); for (let z = CZ0; z >= CZ1 - .01; z -= CL / 3) b.cyl(.012, .012, .54, CX1 + .03, 1.15, z, '#c9ccd0', 6);
  solid(ctx, F, CXm, .6, CM, (CX1 - CX0) / 2 + .06, .6, CL / 2, base);
  wall(CX0, CZ0, CX1 + .06, CZ0); wall(CX1 + .06, CZ0, CX1 + .06, CZ1); wall(CX1 + .06, CZ1, CX0, CZ1); wall(CX0, CZ1, CX0, CZ0);
  // till and card reader at the far end
  b.box(.3, .03, .32, -2.9, 1.455, CZ1 + .2, BLACK); b.box(.05, .24, .3, -2.95, 1.6, CZ1 + .2, BLACK); b.box(.01, .18, .24, -2.92, 1.6, CZ1 + .2, '#3a5a78'); b.box(.1, .04, .07, -2.7, 1.45, CZ1 + .55, '#2a2a2c');
  // behind: the back bar with stacks of cones and cups, the blast cabinet, the big board of flavours
  b.box(.34, .9, 3.6, X0 + .18, .45, -3.3, CREAM); b.box(.4, .045, 3.66, X0 + .2, .92, -3.3, WOOD); solid(ctx, F, X0 + .18, .47, -3.3, .19, .47, 1.83, base); wall(X0 + .37, -1.47, X0 + .37, -5.13); wall(X0, -1.47, X0 + .37, -1.47); wall(X0, -5.13, X0 + .37, -5.13);
  for (let i = 0; i < 6; i++) { const z = -1.8 - i * .26; for (let k = 0; k < 4 + i % 3; k++) b.cyl(.012, .042, .09, X0 + .2, .99 + k * .035, z, k % 2 ? '#cf8b3c' : '#c17c2e', 10); }
  for (let i = 0; i < 3; i++) { const z = -3.6 - i * .2; for (let k = 0; k < 7; k++) b.cyl(.042, .055, .02, X0 + .2, .955 + k * .022, z, k % 2 ? '#f6f1e6' : ORANGE, 12); }
  b.box(.3, .34, .4, X0 + .18, 1.11, -4.6, '#c9ccd0'); b.cyl(.09, .09, .14, X0 + .2, 1.35, -4.6, '#c9ccd0', 14);
  b.box(.62, 2.05, .7, X0 + .32, 1.03, -6.5, '#b9bdc2'); b.box(.02, 1.9, .02, X0 + .64, 1.03, -6.5, '#6d7074'); for (const s of [-.08, .08]) b.box(.03, .5, .025, X0 + .66, 1.25, -6.5 + s, '#4a4c50');
  solid(ctx, F, X0 + .32, 1.03, -6.5, .31, 1.03, .35, base); wall(X0 + .63, -6.15, X0 + .63, -6.85); wall(X0, -6.15, X0 + .63, -6.15); wall(X0, -6.85, X0 + .63, -6.85);
  b.card('board', 1.5, 1.875, X0 + .012, 2.55, -3.1, Math.PI / 2);

  // ---- tables and chairs
  const table = (x, z) => { b.box(.7, .045, .66, x, .748, z, '#b5813f'); b.box(.72, .04, .68, x, .722, z, ORANGE); b.cyl(.035, .035, .69, x, .375, z, BLACK, 10); b.box(.42, .025, .42, x, .057, z, BLACK);
    b.box(.14, .09, .09, x, .815, z, BLACK); b.box(.1, .006, .06, x, .862, z, '#f2efe8'); prop(specs, x, z, .37, .35, .03, .88, 11, { core: [.3, .77], material: 'wood' }); };
  const seats = [];
  const chair = (x, z, tx, tz) => { const a = Math.atan2(tx - x, tz - z); chairAt(b, x, z, a, .045); prop(specs, x, z, .245, .27, .035, .98, 4, { yaw: a, material: 'metal' }); seats.push({ x, z, a, sit: 1, h: .47, tx, tz }); };
  for (const x of [-1.2, .65, 2.45]) { table(x, -6.55); chair(x, -5.9, x, -6.55); seats.push({ x, z: ZB + .36, a: 0, sit: 1, h: .47, tx: x, tz: -6.55, bench: 1 }); }
  for (const [x, z] of [[-.7, -3.6], [1.3, -4.4]]) { table(x, z); chair(x, z + .66, x, z); chair(x, z - .66, x, z); }
  // bins by the green machine
  b.box(.34, .7, .34, X1 - .22, .38, -2.75, '#22303a'); b.box(.36, .05, .36, X1 - .22, .755, -2.75, '#2a72c8'); prop(specs, X1 - .22, -2.75, .2, .2, .03, .8, 5, { material: 'plastic' });
  // on the counter end: the napkin holder and the little spoons
  b.cyl(.05, .045, .13, -2.68, 1.495, CZ1 + .95, '#c9ccd0', 12); for (let k = 0; k < 7; k++) b.box(.008, .09, .003, -2.68 + Math.cos(k) * .025, 1.6, CZ1 + .95 + Math.sin(k) * .025, k % 2 ? '#2f7d4a' : ORANGE, k, .15);
  prop(specs, -2.68, CZ1 + .95, .06, .06, 1.42, 1.66, .5, { floor: 1.43 });
  b.finish(room, base, lamp);
  loosen(ctx, room, specs);

  // ================================================================ walls, floor, the city's own walls
  wall(X0, Z0, X0, ZB); wall(X0, ZB, X1, ZB); wall(X1, ZB, X1, bz); wall(X1, az, X1, Z0);
  { let x = X0; for (const [a, c] of [[DOOR[0], DOOR[1]], [X1, X1]]) { wall(x, Z0, a, Z0); x = c; } for (const e of DOOR) wall(e, Z0, e, 0); }
  addLightRoom(F.at, X0, X1, ZB, Z0 + .1, -.3, H + .2, 'shop', { window: [0, 1] });
  const inRoom = (x, z) => x > X0 - .05 && x < X1 + .05 && z < Z0 + .05 && z > ZB - .05;
  const inDoor = (x, z) => x > DOOR[0] && x < DOOR[1] && z >= Z0 && z < .15;
  const inPassage = (x, z) => z < az + .02 && z > bz - .02 && x >= X1 && x < Math.max(ax, bx) + .25;
  geo.walkIn.push((x, z) => { const [lx, lz] = F.to(x, z); return inRoom(lx, lz) || inDoor(lx, lz) || inPassage(lx, lz); });
  for (const [x, z, l] of [[-2.9, -3.4, 1], [.4, -4.1, 1], [1.5, -1.8, 0], [-.5, -6.6, 0]]) { const [u, v] = F.at(x, z); ctx.lights?.add({ x: u, y: base - H0(u, v) + 3.3, z: v, color: l ? '#ffe6c0' : '#d8f0e0', intensity: 6, radius: 6, night: true }); }

  // the walls of the house: the two faces keep their doorways, whatever crosses the room goes
  let carved = false;
  function openWalls() {
    const list = [...geo.walls.near(...F.at(0, -4), 18)].filter(w => w.building && !w.off); if (!list.length) return false;
    let found = 0;
    for (const w of list) {
      const onLine = (G, gaps) => { const a = G.to(...w.a), c = G.to(...w.b); if (Math.abs(a[1]) > .25 || Math.abs(c[1]) > .25) return false;
        const lo = Math.min(a[0], c[0]), hi = Math.max(a[0], c[0]), cut = gaps.filter(([u0, u1]) => u1 > lo && u0 < hi).sort((p, q) => p[0] - q[0]); if (!cut.length) return true;
        w.off = true; found++; let u = lo; for (const [u0, u1] of cut) { if (u0 > u + .02) geo.addWall(G.at(u, 0), G.at(u0, 0), w.kind, w.building); u = u1; } if (hi > u + .02) geo.addWall(G.at(u, 0), G.at(hi, 0), w.kind, w.building); return true; };
      if (onLine(F, [DOOR]) || onLine(P2, [SIDE])) continue;
      const a = F.to(...w.a), c = F.to(...w.b);
      for (let k = 0; k <= 60; k++) { const x = a[0] + (c[0] - a[0]) * k / 60, z = a[1] + (c[1] - a[1]) * k / 60; if (inRoom(x, z) || inPassage(x, z)) { w.off = true; break; } }
    }
    return found > 0;
  }

  // ================================================================ people: the gelataio, a short queue, people at the tables
  const crew = crowd(ctx, F, base);
  const server = { x: BEHIND, z: -3, a: Math.PI / 2, role: 'gelataio' };
  const queue = [[-2.05, -2.1], [-1.55, -1.25], [-2.0, -4.95]].map(([x, z]) => ({ x, z, a: Math.atan2(-2.9 - x, -.15) }));
  // never the middle table: it stays free for the walker
  const guests = [seats.find(s => s.bench && s.x === -1.2), seats.find(s => !s.bench && s.x === -1.2 && s.z === -5.9), ...seats.filter(s => s.x === 1.3), seats.find(s => s.bench && s.x === 2.45), seats.find(s => s.x === -.7 && s.z > -3.6)];
  const passers = [[-3.4, 1.25, -2.7, 1.5], [-2.7, 1.5, -3.4, 1.25], [2.9, 1.0, 2.2, .4]].map(([x, z, tx, tz]) => ({ x, z, a: Math.atan2(tx - x, tz - z), out: 1 }));
  function fill(near) {
    const h = ctx.time ?? 12, k = (ctx.quality ?? 2) < 2 ? .5 : 1, busy = h >= 15 && h < 23 ? 1 : h >= 11 && h < 24 ? .7 : .3;
    crew.fill(near ? [server, ...queue.slice(0, Math.round(3 * busy * k)), ...guests.filter((q, i) => i < Math.round(guests.length * busy * k) && !ctx.sit?.mine(...F.at(q.x, q.z))), ...passers.slice(0, Math.round(3 * busy * k))] : [], maySpawn);
  }

  // ================================================================ ordering: cone or cup, size, flavours; the gelataio fills it
  const css = document.createElement('style'); css.textContent = `
#gel-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #f6f0e3; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(520px, calc(calc(100vw / var(--ui, 1)) - 24px)); max-height: calc(86vh / var(--ui, 1)); overflow: auto; padding: 14px 18px; font-size: 14px; }
#gel-panel[hidden] { display: none; } #gel-panel h2 { margin: 0; font-size: 21px; color: #c4521a; } #gel-panel p { margin: 2px 0 8px; font-size: 12.5px; color: #6b5748; }
#gel-panel .gr { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 8px; } #gel-panel button { border: 1px solid #c9b9a0; border-radius: 7px; padding: 5px 9px; background: #fffaf0; color: #2b1d16; font: inherit; font-size: 13px; cursor: pointer; }
#gel-panel button.on { background: #1d5b3a; border-color: #1d5b3a; color: #fff; } #gel-panel button.go { background: #c4521a; border-color: #c4521a; color: #fff; font-weight: 700; padding: 8px 16px; } #gel-panel button:disabled { opacity: .4; cursor: default; }
#gel-panel .gf { display: flex; justify-content: space-between; align-items: center; gap: 8px; position: sticky; bottom: -14px; background: #f6f0e3; padding: 8px 0 2px; }`;
  document.head.append(css);
  const panel = document.createElement('div'); panel.id = 'gel-panel'; panel.hidden = true; document.body.append(panel); panel.addEventListener('pointerdown', e => e.stopPropagation());
  let cone = true, size = 0, picks = [], job = null, message = '';
  const euro = n => '€' + n.toFixed(2).replace('.', ',');
  function draw() {
    const [, max, price] = SIZES[size], money = ctx.tobacco?.state?.money ?? Infinity;
    panel.innerHTML = `<h2>Gelateria Giannino</h2><p>Al banco · portafoglio: <b>${Number.isFinite(money) ? euro(money) : '∞'}</b></p>
      <div class="gr">${[['Cono', true], ['Coppetta', false]].map(([n, v]) => `<button data-c="${+v}" class="${cone === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="gr">${SIZES.map(([n, k, p], i) => `<button data-s="${i}" class="${size === i ? 'on' : ''}">${n} · ${k} gusti · ${euro(p)}</button>`).join('')}</div>
      <p>Scegli fino a ${max} gusti (${picks.length}/${max})</p><div class="gr">${FLAVOURS.map(([n, d], i) => `<button data-f="${i}" title="${d}" class="${picks.includes(i) ? 'on' : ''}" ${!picks.includes(i) && picks.length >= max ? 'disabled' : ''}>${n}</button>`).join('')}</div>
      <p>${picks.length ? picks.map(i => `<b>${FLAVOURS[i][0]}</b>: ${FLAVOURS[i][1]}`).join(' · ') : 'I verdi in fondo alla lista sono vegani.'}</p>
      <div class="gf"><span>${message}</span><span><button data-close>Chiudi</button> <button class="go" data-go ${picks.length ? '' : 'disabled'}>Ordina · ${euro(price)}</button></span></div>`;
    panel.querySelectorAll('[data-c]').forEach(e => e.onclick = () => { cone = !!+e.dataset.c; draw(); });
    panel.querySelectorAll('[data-s]').forEach(e => e.onclick = () => { size = +e.dataset.s; picks.length = Math.min(picks.length, SIZES[size][1]); draw(); });
    panel.querySelectorAll('[data-f]').forEach(e => e.onclick = () => { const i = +e.dataset.f, k = picks.indexOf(i); if (k >= 0) picks.splice(k, 1); else picks.push(i); const y = panel.scrollTop; draw(); panel.scrollTop = y; });
    panel.querySelector('[data-close]').onclick = close; panel.querySelector('[data-go]').onclick = order;
  }
  const close = () => { panel.hidden = true; };
  function order() {
    if (job) { message = 'Un attimo, sto preparando l’altro.'; return draw(); }
    const id = gelatoId(cone, picks), price = SIZES[size][2], money = ctx.tobacco?.state?.money;
    if (!ctx.food) { message = 'Oggi il banco è chiuso.'; return draw(); }
    if (Number.isFinite(money) && money + 1e-6 < price) { message = 'Non hai abbastanza soldi.'; return draw(); }
    // one scoop after another: the gelataio walks to each tub
    job = { id, price, list: [...picks], t: 0 }; picks = []; message = ''; close(); ctx.tobacco?.say?.('«Subito!»');
  }
  const open = () => { picks = []; message = ''; draw(); panel.hidden = false; document.exitPointerLock?.(); };
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) { e.stopPropagation(); close(); } });
  const act = { label: 'Ordina un gelato', dist: .4, run: open };
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk') return null;
    const [x, z] = F.to(ctx.player.x, ctx.player.z); if (x < CX1 || x > CX1 + 1.5 || z > CZ0 + .4 || z < CZ1 - .4) return null;
    act.dist = (x - CX1) * .4; return act;
  });
  // the gelataio's round: at rest drifting along the counter, otherwise to the tubs of the order and then to its end
  let at = -3, clock = 0;
  function serve(dt) {
    clock += dt; let goal = -3 + Math.sin(clock * .23) * 1.1 * (Math.sin(clock * .11) > 0 ? 1 : 0);
    if (job) {
      const k = Math.floor(job.t / 1.1); goal = k < job.list.length ? tubZ(job.list[k] % 12) : -2.4;
      job.t += dt;
      if (k > job.list.length) { const j = job; job = null; const [x, z] = F.to(ctx.player.x, ctx.player.z);
        // whoever walked off before it was ready has not paid
        if (inRoom(x, z) || Math.hypot(x, z) < 8) { if (ctx.food.can(j.price)) { ctx.food.buy(j.id, j.price); ctx.food.hold(j.id); ctx.tobacco?.say?.('«Ecco a te!» · B per mangiare'); } else ctx.tobacco?.say?.('Non hai abbastanza soldi.'); } }
    }
    const step = Math.max(-dt * 1.3, Math.min(dt * 1.3, goal - at)), walking = Math.abs(step) > dt * .5; at += step;
    crew.move(server, BEHIND, at, walking ? (step > 0 ? 0 : Math.PI) : Math.PI / 2, walking);
  }

  // ================================================================ sitting down (lib/sit.js)
  { const S = sitting(ctx), venue = S.venue({ name: 'Gelateria Giannino', service: 'banco', menu: [['Cono crema e nocciola', 2.8, gelatoId(true, [14, 16])], ['Cono Due Torri e Brontolo', 2.8, gelatoId(true, [1, 2])], ['Coppetta Che fatica farlo, pistacchio, fragola', 3.5, gelatoId(false, [0, 15, 21])], ['Coppetta limone e mango', 2.8, gelatoId(false, [22, 23])], ['Acqua', 1, 'acqua'], ['Caffè', 1.3, 'caffe']] });
    const all = seats.map(q => { const [x, z] = F.at(q.x, q.z), [u, v] = F.at(q.tx, q.tz); return { x, z, h: q.h, yaw: F.yaw + q.a + Math.PI, venue, floor: base + .045, table: { x: u, z: v, top: .77 } }; });
    S.add((x, z, feet, push) => { if (Math.hypot(x - F.x, z - F.z) < 30) for (const q of all) push(q); });
  }
  const rect = [F.at(X0, ZB), F.at(X1, ZB), F.at(HALF - .2, 0), F.at(X0, 0)];
  const door = F.at((DOOR[0] + DOOR[1]) / 2, .2);
  ctx.giannino = { name: 'Gelateria Giannino', at: F.at, to: F.to, base, door, side: P2.at((SIDE[0] + SIDE[1]) / 2, .6), rect, seats, npcs: crew.people, open, get job() { return job; } };
  registerVisitable(ctx, { name: 'Gelateria Giannino', x: door[0], z: door[1], yaw: F.yaw, sub: 'via San Vitale 2/a, sotto le Due Torri', poly: rect, h: 0 });

  let tick = 1;
  const fc = Math.cos(F.yaw), fs = Math.sin(F.yaw), fx = F.x, fz = F.z;
  return dt => {
    const p = ctx.camera.position, d = Math.hypot(p.x - fx, p.z - fz);
    root.visible = side.visible = d < 220;
    if (!ctx.tobacco?.shops.length) updateRooms(p, dt);
    // the room lies behind the city wall: it can only be seen where a doorway or window is cut open, or from inside
    // (the room itself, the doorway or the passage from the portico); otherwise the wall already hides it
    const dx = p.x - fx, dz = p.z - fz, lx = dx * fc - dz * fs, lz = dx * fs + dz * fc;
    const inside = inRoom(lx, lz) || inDoor(lx, lz) || inPassage(lx, lz);
    const breached = d < 220 && breachNearRoom(fx, fz, 12);
    room.visible = (cutFront || cutSide || inside || breached) && portalVisible(ctx, vis, portals, inside || breached, dt);
    spawnInside = room.visible || Math.hypot(ctx.player.x - fx, ctx.player.z - fz) < 20;
    if ((tick += dt) > .4) { tick = 0;
      if (!carved && d < 200) carved = openWalls();
      lamp.value = .28 + ctx.uniforms.uNight.value * .12;
      if (!panel.hidden && d > 8) close();
      fill(d < 55);
    }
    if (d < 45) serve(dt);
  };
}
