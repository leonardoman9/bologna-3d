// The entrance of Bologna Centrale Alta Velocita on via de' Carracci: the long low glass hall under its dark curved canopy,
// the sliding doors, the pavement with its bollards and the mesh fence to the west, and what stands inside. Outline, doors
// and lift from OpenStreetMap (way 447910981), the look from street photos of 2025 (piani/stazione-interni.md). Points are
// [u, y, d] in the station frame, y over the ground.
import * as THREE from 'three';
import { Bake, frame, canvas } from './binari-kit.js';
import { bench } from './binari-under.js';
import { canopyBreak } from './canopy-break.js';
import { addLightRoom } from './rooms.js';
import * as P from './binari-plan.js';
import { ROT } from './station-plan.js';

const { at, local, footprint } = P, E = P.ENTRANCE, S = P.CARRACCI;
const GLASS = 3.1, DOOR = 1.75, NEED_PANE = 1800, NEED_BOLLARD = 1200, NEED_FENCE = 2500;
export const FENCE = -121;
export const CC_BENCHES = [[-79, 150], [-62, 146.2], [-24, 150.5], [-9, 146]];
// where people stand about, looking at the boards
export const CC_WAITING = [[-62, 153.5], [-60.8, 154], [-27, 153.2], [-23.5, 154.5], [-31, 144.6]];

// every sign has its own lettering, ground and frame: one atlas of its own (the station's is full)
function atlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  let x = 0, y = 0, row = 0;
  const add = (w, h, paint) => { if (x + w > 1024) { x = 0; y += row + 4; row = 0; } g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); paint(g, w, h); g.restore();
    const uv = [(x + 1) / 1024, 1 - (y + h - 1) / 1024, (x + w - 1) / 1024, 1 - (y + 1) / 1024]; x += w + 4; row = Math.max(row, h); return { uv, w: w / h }; };
  const text = (t, tx, ty, size, col, { align = 'left', weight = 700, font = '"Helvetica Neue", Arial, sans-serif', max = 1000 } = {}) => { let f = size; g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; do g.font = `${weight} ${f}px ${font}`; while (g.measureText(t).width > max && (f -= 2) > 10); g.fillText(t, tx, ty); };
  const round = (rx, ry, w, h, r, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(rx, ry, w, h, r); g.fill(); };
  const arrow = (ax, ay, s, turn, col) => { g.save(); g.translate(ax, ay); g.rotate(turn); g.strokeStyle = col; g.lineWidth = s * .22; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, s / 2); g.lineTo(0, -s / 2); g.moveTo(-s * .38, -s * .12); g.lineTo(0, -s / 2); g.lineTo(s * .38, -s * .12); g.stroke(); g.restore(); };
  // the blue way-finding of the station: a white-rimmed board, the arrow in a square of its own
  const way = (turn, top, sub) => add(512, 112, (g_, w, h) => { round(0, 0, w, h, 10, '#e9edf2'); round(4, 4, w - 8, h - 8, 7, '#10357f'); round(12, 12, 88, 88, 6, '#f2f4f7'); arrow(56, 56, 56, turn, '#10357f');
    text(top, 116, 42, 40, '#fff', { max: 382 }); text(sub, 116, 82, 26, '#ffd24a', { max: 382, weight: 600 }); });
  return { tex, add, text, round, arrow, way };
}

const painted = (w, h, paint) => { const t = canvas(w, h, paint); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

export function carracci(ctx, { T, lambert }) {
  const { geo, scene } = ctx, group = frame(scene, 'binari-carracci'), A = atlas();
  const hole = footprint(S), B = new Bake(T), L = new Bake(T), G = new Bake(T), C = new Bake(T); B.floorY = L.floorY = () => 0;
  T.louvre = [painted(64, 128, (g, w, h) => { g.fillStyle = '#5e6266'; g.fillRect(0, 0, w, h); for (let i = 0; i < h; i += 16) { g.fillStyle = '#c3c6c6'; g.fillRect(0, i, w, 8); g.fillStyle = '#8d9193'; g.fillRect(0, i + 8, w, 2); } }), .9];
  T.mesh = [painted(128, 128, (g, w, h) => { g.fillStyle = '#e6e8e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#8f9695'; for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { g.beginPath(); g.ellipse(i * 8 + (j % 2) * 4, j * 8 + 4, 2.6, 3.2, 0, 0, 6.3); g.fill(); } }), 1.2];
  // the glass: nearly clear, a sheen across it and the row of white squares people do not walk into
  const pane = painted(128, 128, (g, w, h) => { const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, 'rgba(190,222,220,.34)'); l.addColorStop(.45, 'rgba(150,188,190,.16)'); l.addColorStop(.6, 'rgba(225,240,240,.38)'); l.addColorStop(1, 'rgba(150,185,188,.2)'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(240,250,250,.85)'; for (let i = 5; i < w; i += 21) g.fillRect(i, h - Math.round(h * 1.12 / GLASS), 7, 3); });
  G.T = { glass: [pane, 1], ...T };

  // ---- pieces that can be broken off: their vertex ranges in the merged meshes, their walls and posts
  const ranges = [], walls = [], posts = [], panes = [];
  const piece = (name, bake, key, make) => { const l = bake.list(key), start = l.p.length / 3; make(); ranges.push({ name, bake, key, start, count: l.p.length / 3 - start }); };

  // a glass front from a to b: panes about 3 m wide between slim white mullions, each pane its own wall until broken
  const glazed = (ax, ad, bx, bd) => {
    const len = Math.hypot(bx - ax, bd - ad), n = Math.max(1, Math.round(len / 3)), du = (bx - ax) / len, dd = (bd - ad) / len;
    const p = s => [ax + du * s, ad + dd * s];
    for (let i = 0; i <= n; i++) { const [u, d] = p(len * i / n); B.box('plain', u - .045, u + .045, 0, GLASS, d - .045, d + .045, '#e8eae8', { open: true }); posts.push([u, d, .07]); }
    for (let i = 0; i < n; i++) { const [u0, d0] = p(len * i / n + .06), [u1, d1] = p(len * (i + 1) / n - .06), name = 'cc-glass' + panes.length;
      piece(name, G, 'glass', () => G.quad('glass', [u0, .06, d0], [u1, .06, d1], [u1, GLASS - .03, d1], [u0, GLASS - .03, d0], '#ffffff', { uv: [0, 0, 1, 1], glow: true }));
      const e0 = p(len * i / n), e1 = p(len * (i + 1) / n); walls.push([name, e0, e1, NEED_PANE]); panes.push({ name, u: (u0 + u1) / 2, d: (d0 + d1) / 2 }); }
    B.rod('plain', [ax, .04, ad], [bx, .04, bd], .09, '#aeb2b3'); B.rod('plain', [ax, GLASS, ad], [bx, GLASS, bd], .1, '#e8eae8');
  };
  // over the glass: the grey louvres, and on the street side the round heads of the columns that carry the canopy
  const crown = (u0, u1, d) => B.quad('louvre', [u0, GLASS, d], [u1, GLASS, d], [u1, 4.2, d], [u0, 4.2, d], '#ffffff');
  const column = (u, d, r, y0, y1, col, n = 10) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; B.quad('plain', [u + Math.cos(a) * r, y0, d + Math.sin(a) * r], [u + Math.cos(b) * r, y0, d + Math.sin(b) * r], [u + Math.cos(b) * r, y1, d + Math.sin(b) * r], [u + Math.cos(a) * r, y1, d + Math.sin(a) * r], col); } };

  // ---- the front: glass between the doors
  { let u = E.u0; for (const c of E.doors) { glazed(u, E.d1, c - DOOR, E.d1); u = c + DOOR; } glazed(u, E.d1, E.u1, E.d1); }
  glazed(E.u0, E.d0, E.u1, E.d0); glazed(E.u0, E.d0, E.u0, E.d1); glazed(E.u1, E.d0, E.u1, E.d1);
  for (let u = E.u0; u < E.u1; u += 10) { const e = Math.min(E.u1, u + 10); crown(u, e, E.d1); crown(u, e, E.d0); }
  for (const u of [E.u0, E.u1]) B.quad('louvre', [u, GLASS, E.d0], [u, GLASS, E.d1], [u, 4.2, E.d1], [u, 4.2, E.d0], '#ffffff');
  for (let u = E.u0 + 3; u < E.u1; u += 6) column(u, E.d1 + .16, .24, GLASS + .05, 4.5, '#d9d5c8');
  for (const c of E.doors) { for (const s of [-DOOR, DOOR]) { B.box('plain', c + s - .09, c + s + .09, 0, GLASS, E.d1 - .14, E.d1 + .1, '#f0f1ef', { open: true }); posts.push([c + s, E.d1, .11]); }
    B.box('plain', c - DOOR, c + DOOR, 2.62, GLASS, E.d1 - .14, E.d1 + .1, '#f0f1ef', { bottom: true }); B.box('plain', c - .12, c + .12, 2.54, 2.62, E.d1 + .02, E.d1 + .12, '#2b2e32', { bottom: true }); }
  const plate = A.add(512, 64, (g, w, h) => { A.round(0, 0, w, h, 8, '#c9ced4'); A.round(3, 3, w - 6, h - 6, 6, '#14171c'); A.round(10, 12, 70, 40, 4, '#c3232c'); A.text('AV', 45, 33, 30, '#fff', { align: 'center' }); A.text('INGRESSO  ·  Kiss&Ride  ·  Taxi', 96, 33, 30, '#eef1f4', { max: 402, weight: 600 }); });
  const label = (s, u, y, d, h, face = 1, bake = B) => { const w = h * s.w; bake.quad('signs', [u + face * w / 2, y - h / 2, d], [u - face * w / 2, y - h / 2, d], [u - face * w / 2, y + h / 2, d], [u + face * w / 2, y + h / 2, d], '#ffffff', { uv: s.uv, glow: true }); };
  for (const c of E.doors) label(plate, c, 2.86, E.d1 + .112, .36);
  // the emergency door at the western end: a sticker on its pane
  const sos = A.add(192, 144, (g, w, h) => { A.round(0, 0, w, h, 6, '#fff'); A.round(5, 5, w - 10, h - 10, 4, '#c2202a'); ['QUESTA PORTA', 'DEVE ESSERE USATA', 'SOLO PER', 'EMERGENZA'].forEach((t, i) => A.text(t, w / 2, 30 + i * 28, i === 3 ? 27 : 20, '#fff', { align: 'center', max: w - 20 })); });
  label(sos, -91, 1.6, E.d1 + .02, .42);
  // the name across the glass, in the pale mint of the real one, and the railway's mark beside it (our own drawing)
  const name = A.add(1016, 128, (g, w, h) => { g.clearRect(0, 0, w, h); A.text('Bologna Centrale', w / 2, h / 2 + 4, 112, 'rgba(206,240,226,.95)', { align: 'center', max: w - 12, font: '"Century Gothic", Futura, "Trebuchet MS", sans-serif' }); });
  const mark = A.add(160, 160, g => { g.clearRect(0, 0, 160, 160); const band = (col, y, x0, x1) => { g.strokeStyle = col; g.lineWidth = 20; g.beginPath(); g.moveTo(x0, y + 26); g.quadraticCurveTo(x0 + 16, y, x1, y); g.stroke(); }; band('#178a4c', 34, 30, 146); band('#178a4c', 66, 20, 112); band('#c9262f', 98, 40, 150); band('#c9262f', 130, 14, 100); });

  // ---- the floors: grey tiles inside, round the stairwell; the yellow guide from the doors to the stair and the lift
  for (let u = E.u0; u < E.u1; u += 10) B.pierced('floor', u, Math.min(E.u1, u + 10), E.d0, E.d1, .02, [hole], '#b9bbbd', { lit: true });
  const guide = (u0, u1, d0, d1) => B.floor('plain', u0, u1, d0, d1, .032, '#e2b92a', { lit: true });
  for (const c of E.doors) guide(c - .2, c + .2, 156.9, E.d1);
  guide(E.doors[0], E.doors[2], 156.7, 157.1); guide(-40.2, -39.8, S.a1 + .2, 156.7); guide(-52.7, -52.3, 148.8, 156.7);
  // ---- roof and ceiling, with the lamps let into it
  for (let u = E.u0; u < E.u1; u += 10) { const e = Math.min(E.u1, u + 10);
    B.floor('wall', u, e, E.d0, E.d1, 4.2, '#eceeec', { lit: true }); B.floor('plain', u, e, E.d0 - .5, E.d1, 4.7, '#8c9094'); }
  B.wallU('plain', E.u0, E.u1, E.d0 - .5, 4.2, 4.7, '#d5d7d4'); for (const u of [E.u0, E.u1]) B.wallD('plain', u, E.d0 - .5, E.d1, 4.2, 4.7, '#d5d7d4');
  for (let u = E.u0 + 4; u < E.u1 - 2; u += 6) for (const d of [145, 151, 156.5]) { if (d < 156 && u > hole[0] - 1 && u < hole[1] + 1) continue; L.floor('plain', u, u + .55, d - .27, d + .27, 4.19, '#fffbee', { glow: true }); }
  for (let u = E.u0 + 5; u < E.u1; u += 9) for (const d of [145.6, 154.6]) { if (u > hole[0] - 2 && u < hole[1] + 2 || Math.abs(u + 52.5) < 2.5 || CC_BENCHES.some(b => Math.hypot(b[0] - u, b[1] - d) < 2)) continue; column(u, d, .27, 0, 4.2, '#eef0ee', 12); column(u, d, .3, 0, .12, '#8e9296', 12); posts.push([u, d, .3]); }
  // the rails round the stairwell, open at the top of the flight
  { const [a, b, c, d] = hole, rail = (p, q) => { B.quad('glass', [p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], 1.05, q[1]], [p[0], 1.05, p[1]], '#dbe8e8'); B.rod('plain', [p[0], 1.08, p[1]], [q[0], 1.08, q[1]], .08, '#5f656b'); };
    rail([a, c], [a, d]); rail([b, c], [b, d]); rail([a, c], [b, c]); }

  // ---- what stands in the hall (loose: carveProps in layers/binari.js)
  const hang = (s, u, y, d, h, top = 4.2) => { const w = h * s.w; B.prop(u - w / 2 - .02, u + w / 2 + .02, y - h / 2 - .01, top - .02, d - .06, d + .06, { mass: 9 });
    B.box('plain', u - w / 2, u + w / 2, y - h / 2, y + h / 2, d - .02, d + .02, '#3a3f46', { bottom: true }); label(s, u, y, d + .025, h, 1); label(s, u, y, d - .025, h, -1);
    for (const k of [-w * .4, w * .4]) B.rod('plain', [u + k, y + h / 2, d], [u + k, top - .02, d], .03, '#55595e'); };
  const down = A.way(Math.PI, 'Kiss&Ride · Taxi · AV', 'Binari 16–19  ·  Platforms'), out = A.way(0, 'Uscita · via de\' Carracci', 'Exit · Bolognina'), air = A.way(0, 'Marconi Espress', 'Aeroporto · Airport: biglietti qui');
  hang(down, -40, 3.1, S.a1 + .5, .62);
  for (const c of [-70, -14]) hang(out, c, 3.15, 155.6, .55);
  hang(down, -20, 3.15, 152, .55); hang(down, -68, 3.15, 152, .55);
  // ticket machines along the back: a cabinet, a lit screen, its own head
  const machine = (u, body, head, d = 142.5) => { B.box('plain', u - .42, u + .42, 0, 1.72, d - .34, d + .34, body); B.wallU('plain', u - .27, u + .27, d + .345, .98, 1.4, '#9fd6ee', { glow: true }); B.wallU('plain', u - .26, u + .06, d + .345, .7, .88, '#2b2e33'); B.wallU('plain', u + .12, u + .28, d + .345, .7, .88, '#c8ccd0');
    B.wallU('plain', u - .3, u + .3, d + .345, .3, .42, '#1c1f23'); B.box('plain', u - .44, u + .44, 1.72, 2.02, d - .34, d + .36, body, { bottom: true }); label(head, u, 1.87, d + .366, .24); B.prop(u - .45, u + .45, 0, 2.04, d - .36, d + .38, { mass: 120 }); };
  const head = (t, bg, fg, font, extra) => A.add(256, 72, (g, w, h) => { A.round(0, 0, w, h, 6, bg); g.fillStyle = extra; g.fillRect(0, h - 14, w, 6); A.text(t, w / 2, 30, 38, fg, { align: 'center', max: w - 16, font }); });
  const tren = head('Trenitaglia', '#a8141f', '#fff', 'Verdana, sans-serif', '#1f8a4c'), itallo = head('itallo', '#8d1026', '#fff', 'Georgia, serif', '#d9b56a'), marc = head('marconi espress', '#16327c', '#fff', '"Trebuchet MS", sans-serif', '#8cc63f');
  for (const u of [-33, -31.6, -30.2]) machine(u, '#b01e28', tren);
  machine(-28.2, '#96122a', itallo); machine(-26.8, '#96122a', itallo);
  for (const u of [-23, -21.6]) machine(u, '#1b3a8c', marc);
  hang(air, -22.3, 2.95, 143.6, .55);
  // drinks and snacks by the western end
  const snack = head('PAUSA & Via', '#1f6f68', '#ffe9b0', '"Arial Rounded MT Bold", Arial, sans-serif', '#f08a3c');
  for (const u of [-88, -86.4]) { B.box('plain', u - .65, u + .65, 0, 1.9, 142.1, 142.9, '#2d3236'); B.wallU('plain', u - .5, u + .28, 142.91, .55, 1.6, '#cfe6ee', { glow: true }); for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) B.wallU('plain', u - .45 + k * .18, u - .33 + k * .18, 142.915, .65 + r * .25, .82 + r * .25, ['#c2452f', '#e2b33a', '#3f7d4a', '#3b62a8'][(r + k) % 4]);
    label(snack, u, 1.76, 142.92, .2); B.prop(u - .66, u + .66, 0, 1.91, 142.08, 142.94, { mass: 180 }); }
  for (const [u, d] of CC_BENCHES) bench(B, u, d, 0, 1, true);
  // help points, the defibrillator, bins, extinguishers
  const help = A.add(128, 128, (g, w) => { A.round(0, 0, w, w, 10, '#fff'); A.round(5, 5, w - 10, w - 10, 8, '#b5202a'); A.text('SOS', w / 2, 48, 46, '#fff', { align: 'center' }); A.text('INFO', w / 2, 94, 30, '#fff', { align: 'center' }); });
  const heart = A.add(128, 128, (g, w) => { A.round(0, 0, w, w, 10, '#12804a'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 104); g.bezierCurveTo(6, 66, 22, 18, 64, 46); g.bezierCurveTo(106, 18, 122, 66, 64, 104); g.fill(); g.strokeStyle = '#12804a'; g.lineWidth = 9; g.beginPath(); g.moveTo(70, 40); g.lineTo(52, 68); g.lineTo(72, 66); g.lineTo(58, 94); g.stroke(); });
  const post = (u, d, col, s) => { B.box('plain', u - .14, u + .14, 0, 1.45, d - .1, d + .1, col); label(s, u, 1.25, d + .105, .28); B.prop(u - .16, u + .16, 0, 1.47, d - .12, d + .12, { mass: 30 }); };
  post(-93.5, 156, '#b5202a', help); post(-2, 156.2, '#b5202a', help); post(-90.5, 147, '#12804a', heart);
  for (const [u, d] of [[-73.5, 157.8], [-48.5, 157.8], [-11, 157.8], [-67, 148], [-18, 144]]) { column(u, d, .24, 0, .82, '#4c545c'); column(u, d, .27, .82, .9, '#2f353b'); B.prop(u - .28, u + .28, 0, .92, d - .28, d + .28, { mass: 12 }); }
  for (const u of [-83, -36, -6]) { column(u, 141.9, .09, .15, .72, '#c22a24', 8); column(u, 141.9, .03, .72, .84, '#22262a', 6); B.prop(u - .12, u + .12, .14, .86, 141.78, 142.02, { mass: 9 }); }
  // the red tape that keeps people off the emergency door
  for (const u of [-93.2, -91, -88.8]) { column(u, 157.4, .035, 0, .95, '#3a3f45', 6); column(u, 157.4, .16, 0, .04, '#3a3f45', 8); if (u < -89) B.rod('plain', [u, .9, 157.4], [u + 2.2, .9, 157.4], .05, '#c2202a'); B.prop(u - .18, u + (u < -89 ? 2.2 : .18), 0, .97, 157.22, 157.58, { mass: 6 }); }

  // ---- the street side: the canopy, a dark curved wing that runs on west over the fence
  { const sect = [[E.d1 - .3, 4.2], [160.4, 4.32], [161.8, 4.62], [163, 5.05], [163.25, 5.3], [162.4, 5.38], [160, 5.3], [E.d1 - .5, 4.85]];
    const along = (u0, u1, shift) => { for (let i = 0; i < sect.length; i++) { const [d0, y0] = sect[i], [d1, y1] = sect[(i + 1) % sect.length], k = d => d > 160 ? d + shift : d; C.quad('plain', [u0, y0, k(d0)], [u1, y0, k(d0)], [u1, y1, k(d1)], [u0, y1, k(d1)], i < 3 ? (i % 2 ? '#62666c' : '#6b6f75') : i < 4 ? '#a3a6ab' : '#55585e', { glow: true }); }
      for (const u of [u0, u1]) { const k = d => d > 160 ? d + shift : d; for (let i = 1; i < sect.length - 2; i += 2) C.quad('plain', [u, sect[0][1], sect[0][0]], [u, sect[i][1], k(sect[i][0])], [u, sect[i + 1][1], k(sect[i + 1][0])], [u, sect[i + 2][1], k(sect[i + 2][0])], '#4a4d53', { glow: true }); } };
    for (let u = E.u0 - .5; u < E.u1 + 1; u += 6) along(u, Math.min(E.u1 + 1, u + 5.94), 0);
    for (let u = FENCE, i = 0; u < E.u0 - 1; u += 6, i++) along(u, Math.min(E.u0 - .6, u + 5.9), i % 2 ? -.35 : -.7);
    for (let u = E.u0 + 6; u < E.u1; u += 8) L.floor('plain', u, u + .35, 160.2, 160.55, 4.28, '#fff6dc', { glow: true }); }
  // the pavement: dark asphalt, the ribbed guide in it, the drain along the front and the kerb
  for (let u = FENCE; u < E.u1 + 3; u += 8) { const e = Math.min(E.u1 + 3, u + 8);
    B.floor('speck', u, e, E.d1, 161.5, .016, '#6a6c70', { lit: true }); B.floor('plain', u, e, E.d1 + .06, E.d1 + .26, .024, '#3b3d40', { lit: true });
    for (let k = 0; k < 4; k++) B.floor('plain', u, e, 160.2 + k * .12, 160.27 + k * .12, .024, '#cfd1d0', { lit: true });
    B.floor('speck', u, e, 161.5, 161.72, .03, '#c9c8c2', { lit: true }); }
  // steel bollards with their yellow band along the kerb
  const bollards = []; for (let u = FENCE + 2, i = 0; u < E.u1 + 2; u += 3.1, i++) { const id = 'cc-bollard' + i; piece(id, B, 'plain', () => { column(u, 161.35, .065, 0, .78, '#b7bcc0', 8); column(u, 161.35, .072, .78, .86, '#e2c12a', 8); column(u, 161.35, .065, .86, .95, '#b7bcc0', 8); B.floor('plain', u - .055, u + .055, 161.295, 161.405, .95, '#d5d9dc'); }); bollards.push([id, u]); }
  // the perforated white screen west of the hall
  const fence = (ax, ad, bx, bd) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bd - ad) / 3)); for (let i = 0; i < n; i++) { const p = k => [ax + (bx - ax) * k / n, ad + (bd - ad) * k / n], [u0, d0] = p(i + .03), [u1, d1] = p(i + .97), id = 'cc-fence' + walls.length;
      piece(id, B, 'mesh', () => B.quad('mesh', [u0, .12, d0], [u1, .12, d1], [u1, 2.8, d1], [u0, 2.8, d0], '#ffffff')); walls.push([id, p(i), p(i + 1), NEED_FENCE]); }
    for (let i = 0; i <= n; i++) { const u = ax + (bx - ax) * i / n, d = ad + (bd - ad) * i / n; B.box('plain', u - .06, u + .06, 0, 2.9, d - .06, d + .06, '#e8eae8'); posts.push([u, d, .08]); } };
  fence(FENCE, 158.8, E.u0 - .2, 158.8); fence(FENCE, 152, FENCE, 158.8);
  for (let u = FENCE + 3; u < E.u0 - 2; u += 6) column(u, 158.55, .14, 2.8, 4.5, '#d9d5c8', 8);
  // the green post for cigarette ends beside the western door, and the blue crossing sign
  const butt = A.add(96, 224, (g, w, h) => { A.round(0, 0, w, h, 12, '#63a92f'); A.text('BUTTALO', w / 2, 34, 22, '#fff', { align: 'center' }); A.text('QUI', w / 2, 64, 30, '#fff', { align: 'center' }); A.round(20, 100, 56, 96, 6, '#1d2420'); g.fillStyle = '#fff'; g.fillRect(42, 122, 12, 46); g.fillStyle = '#e08a32'; g.fillRect(42, 156, 12, 12); });
  { const u = E.doors[0] + 2.6, d = E.d1 + .35; B.box('plain', u - .2, u + .2, 0, 1.15, d - .08, d + .08, '#63a92f'); label(butt, u, .62, d + .085, .98); B.prop(u - .22, u + .22, 0, 1.17, d - .1, d + .1, { mass: 18 }); }

  // ---- meshes. The glass is lit as it is (it is seen from both sides) and can be struck out (lib/panes.js)
  const signMat = new THREE.MeshBasicMaterial({ map: A.tex, vertexColors: true, fog: false, toneMapped: false, alphaTest: .35 });
  const glassMat = new THREE.MeshBasicMaterial({ map: pane, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true });
  // the lettering and the marks stand on the glass: they come down with the pane behind them
  const onGlass = new Bake(T);
  { const w = 13.6, u = -76.5; label(name, u, 2.12, E.d1 + .03, w / name.w, 1, onGlass); for (const k of [-95, -63]) label(mark, k, 2.05, E.d1 + .03, 1.25, 1, onGlass); }
  const shade = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });      // the canopy: seen from below, it would be black under the sky's light
  const meshes = new Map();
  for (const bake of [B, L, G, onGlass, C]) { const keys = [...bake.lists.keys()]; bake.meshes((key, map) => key === 'signs' ? signMat : bake === G && key === 'glass' ? glassMat : bake === L ? lampMat : bake === C ? shade : lambert(key, map))
    .forEach((m, i) => { m.receiveShadow = bake === B; group.add(m); if (!meshes.has(bake)) meshes.set(bake, new Map()); meshes.get(bake).set(keys[i], m); }); }

  const broken = canopyBreak(ctx, { canopy: null, flat: true, yaw: ROT, H0: 0, world: (x, z) => at(x, -z),
    pieces: new Map(ranges.map(r => [r.name, [{ mesh: meshes.get(r.bake).get(r.key), start: r.start, count: r.count }]])) });
  const wallOf = new Map();
  for (const [id, a, b, need] of walls) wallOf.set(id, broken.wall(id, [a[0], -a[1]], [b[0], -b[1]], need));
  for (const [id, u] of bollards) broken.post(id, u, -161.35, .09, NEED_BOLLARD);
  for (const [u, d, r] of posts) geo.addPost(...at(u, d), r);
  // a fist takes the pane out (lib/panes.js), a blast all those round it
  const struck = [];
  ctx.bus?.on('glass', e => { const [u, d] = local(e.x, e.z); for (const q of panes) if (Math.abs(q.u - u) < 1.3 && Math.abs(q.d - d) < 1.3) { const w = wallOf.get(q.name); if (!w.off) { w.off = true; struck.push([q, w]); } break; } });
  ctx.bus?.on('impact', e => { if (e.by !== 'explosion') return; const [u, d] = local(e.x, e.z), r = (e.r || 4) + 1; for (const q of panes) { const l = Math.hypot(q.u - u, q.d - d); if (l < r) broken.broke(q.name, (e.vx || 0) * .4, (e.vz || 0) * .4); } });
  (ctx.menders ||= []).push(far => { if (!struck.length || !struck.every(([q]) => far(...at(q.u, q.d)))) return; for (const [q, w] of struck) if (!broken.down.has(q.name)) w.off = false; struck.length = 0; });

  // ---- the sliding doors: they open for whoever comes, on foot or on wheels
  const leafGeo = new THREE.PlaneGeometry(DOOR - .09, 2.55).translate(0, 1.3, 0), frameGeo = [];
  for (const [x, y, w, h] of [[0, 2.55, DOOR - .09, .08], [0, .08, DOOR - .09, .14], [-(DOOR - .15) / 2, 1.3, .07, 2.55], [(DOOR - .15) / 2, 1.3, .07, 2.55]]) frameGeo.push(new THREE.BoxGeometry(w, h, .05).translate(x, y, 0).toNonIndexed());
  const rim = new THREE.BufferGeometry(); rim.setAttribute('position', new THREE.Float32BufferAttribute(frameGeo.flatMap(g => [...g.attributes.position.array]), 3)); rim.setAttribute('normal', new THREE.Float32BufferAttribute(frameGeo.flatMap(g => [...g.attributes.normal.array]), 3));
  const doorMeshes = [new THREE.InstancedMesh(leafGeo, glassMat, E.doors.length * 2), new THREE.InstancedMesh(rim, new THREE.MeshLambertMaterial({ color: '#eef0ee' }), E.doors.length * 2)];
  for (const m of doorMeshes) { m.userData.noPunch = m.userData.loose = true; m.frustumCulled = false; group.add(m); }
  const doors = E.doors.map(c => ({ c, open: 0, want: 0, x: at(c, E.d1)[0], z: at(c, E.d1)[1] })), M = new THREE.Matrix4(), near = [];
  const pose = i => { const q = doors[i]; for (let k = 0; k < 2; k++) { M.makeTranslation(q.c + (k ? 1 : -1) * (DOOR / 2 + q.open * (DOOR - .12)), 0, -(E.d1 - .09)); for (const m of doorMeshes) { m.setMatrixAt(i * 2 + k, M); m.instanceMatrix.needsUpdate = true; } } };
  doors.forEach((q, i) => pose(i));

  addLightRoom(at, E.u0, E.u1, E.d0, E.d1, -.3, 4.3, 'hall', { window: [0, 1], back: .8, lampH: 3.8, lamp: [1.5, 1.6] });
  let tick = 0;
  return {
    group, loose: B.loose.concat(L.loose), doors, panes, broken,
    update(dt, visible) {
      broken.update(dt); const c = ctx.camera.position, [cu, cd] = local(c.x, c.z);
      group.visible = visible && Math.hypot(Math.max(FENCE - cu, 0, cu - E.u1), Math.max(E.d0 - cd, 0, cd - E.d1)) < 320; if (!group.visible) return;
      shade.color.setScalar(1 - .65 * ctx.uniforms.uNight.value);
      const look = (tick += dt) > .15; if (look) tick = 0;
      for (let i = 0; i < doors.length; i++) { const q = doors[i];
        if (look) { q.want = Math.hypot(ctx.player.x - q.x, ctx.player.z - q.z) < 3.4 && ctx.mode === 'walk' || ctx.movers?.near(q.x, q.z, 2.6, near).length ? 1 : 0; }
        if (q.open !== q.want) { q.open = q.want ? Math.min(1, q.open + dt * 2.2) : Math.max(0, q.open - dt * 1.4); pose(i); } }
    },
  };
}
