// La Scuderia, Piazza Verdi 2: the bar in the old stables of Palazzo Bentivoglio. The portico in front of it is part of the
// city (tools/patch-scuderia.mjs, lib/portico.js); this layer adds the doorway with its Pietà lunette and plaques, and the
// hall behind as it is today: long, white and vaulted, red curtains, food stalls, tables full of students.
// Local frame: origin on the facade line, +x to the right seen from the square (south-west), +z out into the square.
import { sitting } from '../lib/sit.js';
import * as THREE from 'three';
import { addLightRoom } from '../lib/rooms.js';
import { material, scaleSurfaceUV, addGround } from '../lib/interior.js';
import { addRoom, updateRooms, merge, lampLit } from '../lib/openings.js';
import { OPEN, crowdAt } from '../lib/scuderia-hours.js';
import { carveProps } from '../lib/indoor.js';

const F = [635.05, -261.6], NX = -0.467, NZ = -0.884, YAW = Math.atan2(NX, NZ), CS = Math.cos(YAW), SN = Math.sin(YAW);
const wp = (lx, lz) => [F[0] + lx * CS + lz * SN, F[1] - lx * SN + lz * CS];
const local = (x, z) => { const dx = x - F[0], dz = z - F[1]; return [dx * CS - dz * SN, dx * SN + dz * CS]; };
const WALL = -3.2, Z0 = -3.45, Z1 = -25, ZA = -11.65, X0 = -18, XB = -4.6, XA = 2.8, H = 5.3, SPRING = 3.35, CROWN = 5.25;
const XL = -13, XM = -7.9, XC = -2.4, ZS = [Z0, -8.1, ZA, -16.1, -20.55, Z1];       // pillar lines: the central aisle runs straight back from the door
const DOOR = -4.9, DW = .95, DH = 1.97, WINS = [[-1.95, -.75, 1.15, 2.95], [.75, 1.95, 1.15, 2.95]];

// ---------------------------------------------------------------- painted textures (all original)
function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const floorTexture = () => { const t = paint(512, 512, (g, n) => { const r = rnd(41), s = n / 6; g.fillStyle = '#6d5a4c'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.fillStyle = `hsl(${19 + r() * 4},${48 + r() * 8}%,${28 + r() * 7}%)`; g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); for (let k = 0; k < 40; k++) { g.fillStyle = r() < .5 ? '#00000016' : '#ffd0a00e'; g.fillRect(i * s + r() * s, j * s + r() * s, 3, 3); } } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
// white glazed tiles on the counter fronts
const tileTexture = () => { const t = paint(256, 256, (g, n) => { g.fillStyle = '#b9b6ad'; g.fillRect(0, 0, n, n); for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { g.fillStyle = (i + j) % 5 ? '#e8e6df' : '#dfddd5'; g.fillRect(i * 64 + (j % 2) * 32 + 1, j * 32 + 1, 62, 30); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
// every sign, screen and poster of the hall, painted on one sheet (all names and drawings are our own)
const REG = { buona: [0, 0, 1024, 384], tortellino: [1024, 0, 768, 448], pizza: [0, 448, 1024, 256], cocktail: [0, 704, 768, 448], tv1: [768, 704, 512, 320], tv2: [1280, 704, 384, 256], beer: [1664, 704, 384, 256],
  lunch: [0, 1152, 384, 512], notes: [384, 1152, 320, 240], bag: [704, 1152, 512, 480], smoke: [1216, 1152, 384, 128], fire: [1216, 1280, 192, 192], exit: [1408, 1280, 256, 128], words: [1664, 960, 384, 192],
  poster: [0, 1664, 448, 384], q1: [448, 1664, 420, 384], q2: [868, 1664, 420, 384], q3: [1288, 1664, 420, 384] };
const atlasTexture = () => paint(2048, 2048, g => {
  const sans = 'Helvetica,Arial,sans-serif', serif = 'Georgia,"Times New Roman",serif';
  const at = (key, bg, draw) => { const [x, y, w, h] = REG[key]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.textAlign = 'center'; g.textBaseline = 'middle'; draw(w, h); g.restore(); };
  const text = (s, x, y, size, color, font = sans, weight = 700, max) => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.fillText(s, x, y, max); };
  at('buona', '#b9773c', (w, h) => { text('BUONAFFÈ', w / 2, 165, 210, '#2c2623', sans, 900, w * .94); text('SANO & ALLEGRO', w / 2, 310, 72, '#2c2623', sans, 800, w * .9); });
  at('tortellino', null, (w, h) => { g.fillStyle = '#1e2350'; g.strokeStyle = '#d9b56a'; g.lineWidth = 14; g.beginPath(); g.moveTo(90, 50); g.bezierCurveTo(260, 90, 280, 10, w / 2, 14); g.bezierCurveTo(w - 280, 10, w - 260, 90, w - 90, 50); g.bezierCurveTo(w - 10, 160, w - 10, 280, w - 90, 390); g.bezierCurveTo(w - 260, 350, w - 280, 440, w / 2, 434); g.bezierCurveTo(280, 440, 260, 350, 90, 390); g.bezierCurveTo(10, 280, 10, 160, 90, 50); g.fill(); g.stroke();
    text('TORTELLINO', w / 2, 160, 112, '#e2574a', serif, 700, w * .78); text('PASTA FRESCA D’ASPORTO', w / 2, 260, 40, '#f0e6cc'); text('Bologna', w / 2, 345, 70, '#d9b56a', serif, 'italic 400'); });
  at('pizza', '#23201f', (w, h) => { g.font = `900 200px ${serif}`; g.lineWidth = 34; g.strokeStyle = '#d8d3c6'; g.strokeText('P I Z Z A', w / 2, h / 2, w * .9); g.fillStyle = '#efeadd'; g.fillText('P I Z Z A', w / 2, h / 2, w * .9);
    const img = g.getImageData(REG.pizza[0], REG.pizza[1], w, h).data; for (let y = 18; y < h; y += 30) for (let x = 16; x < w; x += 26) if (img[(y * w + x) * 4] > 225) { g.fillStyle = '#ffd46a'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); } });
  at('cocktail', '#111a2c', (w, h) => { text('COCKTAILS', w / 2, 48, 62, '#fff'); const cols = [['EURO 6', 'Americano', 'Negroni', 'Negroni sbagliato', 'Moscow mule', 'Daiquiri', 'Margarita', 'Mojito'], ['EURO 7', 'Cuba libre', 'Gin fizz', 'Gin lemon', 'Gin tonic', 'Vodka arancia', 'Vodka lemon', 'Vodka tonic'], ['ALTRO', 'Shot', 'Amaro', '', 'VINI EURO 5', 'bianco · rosso', 'bollicine', '']];
    cols.forEach((c, i) => c.forEach((s, k) => text(s, 130 + i * 254, 118 + k * 42, k ? 27 : 36, k ? '#dfe6f4' : '#f2d27a', sans, k ? 400 : 800, 240))); });
  at('tv1', '#eef1ee', (w, h) => { g.fillStyle = '#2f7d5b'; g.fillRect(0, 0, w, 58); text('MENU STUDENTI', w / 2, 30, 36, '#fff'); g.fillStyle = '#e7b45a'; g.beginPath(); g.arc(150, 190, 90, 0, 7); g.fill(); g.fillStyle = '#6da04a'; g.beginPath(); g.arc(120, 170, 38, 0, 7); g.fill(); g.fillStyle = '#c8503c'; g.beginPath(); g.arc(178, 215, 30, 0, 7); g.fill();
    ['primo + acqua', '+ caffè', 'sconto Unibo', '€ 6,50'].forEach((s, k) => text(s, 370, 110 + k * 52, k === 3 ? 50 : 30, '#24382e', sans, k === 3 ? 900 : 500, 230)); });
  at('tv2', '#8fb4e0', (w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#dcecff'); gr.addColorStop(1, '#6d93c8'); g.fillStyle = gr; g.fillRect(0, 0, w, h); text('ordina qui', w / 2, h / 2, 46, '#1f3355', sans, 700); });
  at('beer', '#1d1b1a', (w, h) => { g.fillStyle = '#e8b33a'; g.fillRect(40, 70, 90, 140); g.fillStyle = '#f7f2e4'; g.fillRect(36, 48, 98, 34); text('BIRRA', 260, 90, 50, '#f0e7d2', serif); text('artigianale', 260, 150, 34, '#f0e7d2', serif, 'italic 400'); text('alla spina', 260, 200, 30, '#c9a45c'); });
  at('lunch', '#f4f2ec', w => { text('ZONA PRANZO', w / 2, 70, 46, '#222', sans, 800, w * .9); text('LUNCH ZONE', w / 2, 128, 38, '#222', sans, 500); g.fillStyle = '#26262a'; g.fillRect(34, 180, w - 68, 130); text('DIFFERENZIAMO!', w / 2, 215, 30, '#fff'); text('Lascia il tavolo pulito', w / 2, 265, 24, '#fff', sans, 400);
    ['#c8392f', '#e2a12c', '#4a8a3c', '#2f66a8'].forEach((c, i) => { g.fillStyle = c; g.fillRect(34, 335 + i * 38, w - 68, 26); }); });
  at('notes', '#fbfaf5', w => { text('AVVISO', w / 2, 34, 34, '#222', sans, 800); for (let k = 0; k < 9; k++) { g.fillStyle = '#8b8a86'; g.fillRect(28, 66 + k * 18, w - 56 - (k * 53) % 90, 7); } });
  at('bag', '#14161c', (w, h) => { g.strokeStyle = g.fillStyle = '#f2f0ea'; g.lineWidth = 16; g.lineJoin = 'round'; g.strokeRect(130, 130, 240, 290); g.beginPath(); g.moveTo(130, 130); g.lineTo(158, 62); g.lineTo(344, 62); g.lineTo(370, 130); g.stroke(); g.beginPath(); g.moveTo(370, 130); g.lineTo(410, 90); g.lineTo(410, 370); g.lineTo(370, 420); g.stroke();
    g.fillRect(194, 270, 18, 110); for (const x of [182, 198, 214]) g.fillRect(x, 190, 10, 75); g.fillRect(182, 255, 42, 22); g.fillRect(284, 265, 20, 115); g.beginPath(); g.moveTo(304, 185); g.quadraticCurveTo(264, 215, 284, 285); g.lineTo(304, 285); g.fill(); });
  at('smoke', '#fff', (w, h) => { g.strokeStyle = '#c8202a'; g.lineWidth = 12; g.beginPath(); g.arc(60, h / 2, 44, 0, 7); g.moveTo(30, 34); g.lineTo(90, 94); g.stroke(); g.fillStyle = '#222'; g.fillRect(32, 58, 56, 10); text('VIETATO FUMARE', 248, h / 2, 34, '#222', sans, 800, 250); });
  at('fire', '#b8201c', (w, h) => { g.fillStyle = '#fff'; g.fillRect(70, 62, 52, 100); g.fillRect(82, 34, 28, 30); g.fillRect(96, 34, 44, 12); });
  at('exit', '#1e8a4a', (w, h) => { text('USCITA →', w / 2, h / 2, 52, '#fff', sans, 800, w * .9); });
  at('words', null, (w, h) => { text('ingredienti', w / 2, 60, 78, '#2b2826', serif, 'italic 400'); text('per innovare', w / 2 + 20, 140, 70, '#2b2826', serif, 'italic 400'); });
  at('poster', '#f6f3ea', (w, h) => { text('LA CITTÀ CHE VOGLIAMO', w / 2, 34, 28, '#1d3a5f', sans, 900, w * .92); const c = ['#e2574a', '#e7a82e', '#4f9a57', '#3a7fbf', '#8a5aa8', '#2aa6a0'], words = ['meno sprechi', 'acqua pubblica', 'più alberi', 'bici ovunque', 'cibo giusto', 'aria pulita'];
    for (let i = 0; i < 6; i++) { const x = 115 + (i % 2) * 220, y = 100 + Math.floor(i / 2) * 100; g.fillStyle = c[i]; g.beginPath(); g.arc(x - 60, y, 34, 0, 7); g.fill(); g.fillStyle = '#f2c9a4'; g.beginPath(); g.arc(x - 60, y - 6, 14, 0, 7); g.fill(); text(words[i], x + 40, y, 22, c[i], sans, 800, 120); } });
  [['q1', 'MANGIA BENE', 'STUDIA', 'MEGLIO'], ['q2', 'IL FUTURO', 'È NEL', 'PIATTO'], ['q3', 'NIENTE', 'SI BUTTA', 'VIA']].forEach(([k, ...lines]) => at(k, '#f7f5ef', (w, h) => { g.strokeStyle = '#1f1e1c'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14); lines.forEach((s, i) => text(s, w / 2, 110 + i * 80, 62, '#1f1e1c', sans, i === 1 ? 300 : 900, w * .82)); }));
});
// The lunette over the door: a Pietà after the lay-out of the painted one (dead Christ across the foreground, mourners, a ladder)
function pietaTexture() {
  return paint(1024, 560, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#31485a'); sky.addColorStop(.7, '#8c8a70'); sky.addColorStop(1, '#5a4a34'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const blob = (c, pts) => { g.fillStyle = c; g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 3) g.bezierCurveTo(...pts[i], ...pts[i + 1], ...pts[i + 2]); g.closePath(); g.fill(); };
    const head = (x, y, r, skin, hair) => { g.fillStyle = hair; g.beginPath(); g.ellipse(x, y - 4, r * 1.2, r * 1.3, 0, 0, 7); g.fill(); g.fillStyle = skin; g.beginPath(); g.ellipse(x, y + 3, r * .8, r, -.25, 0, 7); g.fill(); };
    g.strokeStyle = '#4b3522'; g.lineWidth = 16; for (const x of [520, 590]) { g.beginPath(); g.moveTo(x, 30); g.lineTo(x + 22, 330); g.stroke(); } g.lineWidth = 9; for (let y = 60; y < 320; y += 48) { g.beginPath(); g.moveTo(522 + y * .07, y); g.lineTo(596 + y * .07, y); g.stroke(); }
    blob('#33576f', [[250, 500], [230, 330], [330, 190], [420, 170], [520, 180], [600, 330], [590, 500], [500, 520], [350, 520], [250, 500]]);   // the Virgin's blue mantle
    blob('#b9894a', [[372, 190], [400, 120], [500, 130], [500, 230], [470, 270], [400, 260], [372, 190]]); head(440, 185, 34, '#d9ac88', '#c5a46a');
    blob('#8e3f2c', [[640, 500], [650, 300], [700, 210], [760, 200], [850, 250], [880, 420], [900, 500], [820, 515], [700, 515], [640, 500]]); head(742, 195, 33, '#c99b79', '#b8b0a2');
    blob('#ece3cf', [[150, 470], [330, 420], [620, 440], [900, 470], [920, 540], [300, 560], [150, 470]]);
    g.strokeStyle = '#d8b294'; g.lineCap = 'round'; g.lineWidth = 62; g.beginPath(); g.moveTo(300, 380); g.quadraticCurveTo(360, 430, 450, 430); g.stroke(); g.lineWidth = 44; g.beginPath(); g.moveTo(450, 436); g.quadraticCurveTo(580, 390, 680, 470); g.lineTo(820, 488); g.stroke();
    g.lineWidth = 24; g.beginPath(); g.moveTo(305, 385); g.quadraticCurveTo(250, 440, 265, 505); g.stroke(); g.beginPath(); g.moveTo(350, 360); g.quadraticCurveTo(460, 330, 560, 318); g.stroke();
    head(262, 355, 36, '#d3ab8d', '#7a5436');
    blob('#efe7d4', [[430, 400], [480, 390], [560, 400], [580, 450], [520, 480], [450, 470], [430, 400]]);
    const r = rnd(9); for (let i = 0; i < 2600; i++) { g.fillStyle = r() < .5 ? '#2a1c1014' : '#fff4d80d'; g.fillRect(r() * w, r() * h, 4 + r() * 9, 2 + r() * 3); }
  });
}
const plateTexture = (lines, { bg, fg, w = 512, h = 384, round = false, border }) => paint(w, h, g => {
  g.fillStyle = bg; if (round) { g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, 7); g.fill(); } else g.fillRect(0, 0, w, h);
  if (border) { g.strokeStyle = border; g.lineWidth = w * .02; if (round) { g.beginPath(); g.arc(w / 2, h / 2, w / 2 - w * .045, 0, 7); g.stroke(); } else g.strokeRect(w * .035, w * .035, w * .93, h - w * .07); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [text, y, size, weight = 600] of lines) { g.font = `${weight} ${size}px Georgia,"Times New Roman",serif`; g.fillText(text, w / 2, y, w * .86); }
});

export async function add(ctx) {
  const { scene, geo } = ctx;
  const css = document.createElement('style'); css.textContent = `
#bar-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #f6ecdd; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(390px, calc(calc(100vw / var(--ui, 1)) - 28px)); max-height: calc(82vh / var(--ui, 1)); overflow: auto; padding: 16px 18px 14px; }
#bar-panel[hidden] { display: none; } #bar-panel h2 { margin: 0 0 2px; font-size: 21px; color: #8a2a1e; } #bar-panel .bsub { margin: 0 0 10px; font-size: 12.5px; color: #6b5748; }
#bar-panel .brow { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; border-top: 1px solid #e2d3bd; font-size: 14px; } #bar-panel .brow small { color: #8a6f5c; margin-left: 6px; }
#bar-panel .bbtn, #bar-close { border: 0; border-radius: 6px; padding: 6px 11px; background: #8a2a1e; color: #fff8ee; cursor: pointer; font: inherit; font-size: 13px; } #bar-panel .bbtn:hover, #bar-close:hover { background: #6d2017; }
#bar-panel .bfoot { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; } #bar-panel .bmsg { min-height: 1.2em; margin: 8px 0 0; font-size: 13px; color: #7d3a25; }`;
  document.head.append(css);
  const panel = document.createElement('div'); panel.id = 'bar-panel'; panel.hidden = true; document.body.append(panel);

  const g = new THREE.Group(); g.position.set(F[0], 0, F[1]); g.rotation.y = YAW; scene.add(g);
  // one level floor for the hall: the highest ground under it, so the paving never shows through
  let base = -Infinity; for (let lx = X0; lx <= XA; lx += 2.2) for (let lz = WALL; lz >= Z1; lz -= 2.1) base = Math.max(base, geo.height?.(...wp(lx, lz)) ?? 0);
  if (!Number.isFinite(base)) base = 0;
  // the portico and its doorway follow the street; the hall behind is level, a step up (lift)
  let ext = geo.height?.(...wp(DOOR, WALL)) ?? 0; if (!Number.isFinite(ext)) ext = 0;
  const lift = base - ext;
  let level = ext;
  const T = m => addGround(m, level);
  const cache = new Map();
  const M = (c, kind = 'plaster', o) => { const k = c + kind; let m = cache.get(k); if (!m) { cache.set(k, m = material(kind, c, o)); m.userData.surface = kind; } return m; };
  const STONE = M('#d6ccb6', 'stone'), SERENA = M('#b7aa8e', 'stone'), DARK = M('#3a2a22', 'wood'), OAK = M('#6a4a30', 'wood'), BRICK = M('#b98467', 'brick'), IRON = M('#2b2926', 'stone');
  const GOLD = new THREE.MeshStandardMaterial({ color: '#b8964f', metalness: .35, roughness: .55 });
  const GLOW = new THREE.MeshBasicMaterial({ color: '#fff0c4' });
  let target = g;
  const add3 = (m, x, y, z) => { m.position.set(x, y, z); m.receiveShadow = true; T(m); target.add(m); return m; };
  const box = (w, h, d, x, y, z, mat, ry = 0) => { const m = add3(new THREE.Mesh(scaleSurfaceUV(new THREE.BoxGeometry(w, h, d), mat.userData.surface || 'plaster'), mat), x, y, z); m.rotation.y = ry; return m; };
  const cyl = (r0, r1, h, x, y, z, mat, n = 14) => add3(new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, n), mat), x, y, z);
  const plane = (w, h, x, y, z, mat, ry = 0) => { const m = add3(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), x, y, z); m.rotation.y = ry; return m; };
  const lathe = (prof, x, z, mat, n = 14) => add3(new THREE.Mesh(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(...p)), n), mat), x, 0, z);
  const arc = (r, tube, x, y, z, mat, len = Math.PI, sy = 1) => { const m = add3(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 28, len), mat), x, y, z); m.scale.y = sy; return m; };
  const halfDisc = (r, x, y, z, mat, sy = 1) => { const geom = new THREE.CircleGeometry(r, 32, 0, Math.PI), uv = geom.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2 - 1); const m = add3(new THREE.Mesh(geom, mat), x, y, z); m.scale.y = sy; return m; };
  const basic = (map, o) => new THREE.MeshBasicMaterial({ map, ...o });
  const lit = map => new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .22 });

  // ================================================================ outside, on the back wall of the portico (z = WALL)
  const Z = WALL;
  // doorway: stone jambs and imposts, a brick archivolt, the fanlight with its iron spokes
  for (const s of [-1, 1]) { box(.2, DH + .05, .16, DOOR + s * (DW + .1), DH / 2, Z + .06, SERENA); box(.3, .13, .2, DOOR + s * (DW + .1), DH + .1, Z + .08, SERENA); box(.26, .2, .2, DOOR + s * (DW + .1), .1, Z + .08, SERENA); }
  box(DW * 2 + .4, .06, .5, DOOR, .03, Z + .1, SERENA);
  arc(DW + .09, .09, DOOR, DH + .14, Z + .03, BRICK); arc(DW + .22, .045, DOOR, DH + .14, Z + .02, M('#9c6750', 'brick'));
  halfDisc(DW, DOOR, DH + .14, Z + .015, M('#4a2e1e', 'wood'));
  for (let k = 1; k < 6; k++) { const a = Math.PI * k / 6, m = box(.03, DW * .92, .025, DOOR + Math.cos(a) * DW * .46, DH + .14 + Math.sin(a) * DW * .46, Z + .04, IRON); m.rotation.z = a - Math.PI / 2; }
  box(DW * 2 + .05, .12, .12, DOOR, DH + .08, Z + .05, SERENA);
  // lunette: the fresco in its gilded stucco frame, with the scroll on top
  { const R = 1.34, y = 3.34, sy = .66; halfDisc(R, DOOR, y, Z + .05, lit(pietaTexture()), sy); arc(R + .04, .07, DOOR, y, Z + .08, GOLD, Math.PI, sy); arc(R + .14, .03, DOOR, y, Z + .07, STONE, Math.PI, sy);
    box(R * 2 + .34, .13, .2, DOOR, y - .05, Z + .09, STONE); box(R * 2 + .2, .05, .22, DOOR, y + .01, Z + .1, GOLD);
    for (let k = 1; k < 24; k++) { const a = Math.PI * k / 24; add3(new THREE.Mesh(new THREE.SphereGeometry(.055, 6, 4), GOLD), DOOR + Math.cos(a) * (R + .09), y + Math.sin(a) * (R + .09) * sy, Z + .1); }
    plane(.62, .17, DOOR, y + R * sy + .14, Z + .16, lit(plateTexture([['PIETÀ · 1698', 70, 62]], { bg: '#d8cbaa', fg: '#5b4a30', w: 512, h: 140, border: '#8a754c' }))); }
  // grey marble plaque and house number to the right of the door, the city's round historical plaque to the left
  { const px = DOOR + DW + .72; box(.66, .48, .04, px, 1.5, Z + .03, M('#9a9892', 'marble'));
    plane(.6, .42, px, 1.5, Z + .056, lit(plateTexture([['ER.GO', 78, 52], ['———', 135, 40], ['LA', 205, 76], ['SCUDERIA', 292, 76]], { bg: '#a7a59e', fg: '#4a4438', h: 358 })));
    plane(.27, .2, px - .1, 1.92, Z + .035, lit(plateTexture([['2', 150, 270, 700]], { bg: '#f4f1e6', fg: '#1f3f8f', w: 384, h: 288, border: '#1f3f8f' })));
    const hx = DOOR - DW - .68; add3(new THREE.Mesh(new THREE.CircleGeometry(.3, 32), lit(plateTexture([['EX SCUDERIA DEI', 130, 34], ['Bentivoglio', 185, 62, 700], ['Il meglio conservato dei servizi del', 245, 22, 400], ['palazzo distrutto nel 1507. Seconda', 275, 22, 400], ['metà del Quattrocento; poi Monte', 305, 22, 400], ['della Canapa.', 335, 22, 400], ['CITTÀ DI BOLOGNA', 420, 26]], { bg: '#4a352c', fg: '#f1e8d8', w: 512, h: 512, round: true, border: '#e8dfcc' }))), hx, 1.95, Z + .045); }
  // the two grated windows of the hall: stone frame, brick arch, iron bars
  for (const [a, b, y0, y1] of WINS) { const x = (a + b) / 2, w = b - a;
    box(w + .3, .12, .24, x, y0 - .06, Z + .08, SERENA); box(w + .2, .1, .14, x, y1 + .05, Z + .05, SERENA); for (const e of [a - .05, b + .05]) box(.1, y1 - y0, .12, e, (y0 + y1) / 2, Z + .045, SERENA);
    arc(w / 2 + .06, .07, x, y1 + .1, Z + .02, BRICK, Math.PI, .45);
    for (let k = 1; k < 6; k++) box(.028, y1 - y0, .028, a + w * k / 6, (y0 + y1) / 2, Z + .09, IRON); for (let k = 1; k < 5; k++) box(w, .028, .028, x, y0 + (y1 - y0) * k / 5, Z + .09, IRON); }
  // balcony with its iron railing above the fourth arch from the left, over the front wall
  { const bx = .0; box(3.2, .16, .85, bx, 5.62, .4, STONE); for (const s of [-1.35, 1.35]) { box(.2, .3, .5, bx + s, 5.4, .25, STONE); box(.14, .26, .25, bx + s, 5.15, .12, STONE); }
    box(3.2, .05, .05, bx, 6.62, .8, IRON); for (const s of [-1.58, 1.58]) box(.05, .05, .85, bx + s, 6.62, .4, IRON);
    for (let k = 0; k <= 24; k++) box(.025, .92, .025, bx - 1.58 + k * 3.16 / 24, 6.16, .8, IRON); for (const s of [-1.58, 1.58]) for (let k = 1; k < 6; k++) box(.025, .92, .025, bx + s, 6.16, k * .13, IRON); }

  // what stands in the openings when the hall is not drawn (far away, or closed): dark glass, shut wooden leaves
  const shut = new THREE.Group(); shut.userData.own = true; g.add(shut); target = shut;
  const leaf = (w, x, z, ry) => { const L = new THREE.Group(); L.position.set(x, 0, z); L.rotation.y = ry; target.add(L); const keep = target; target = L;
    box(w, DH, .06, w / 2, DH / 2, 0, OAK); for (const [y, h] of [[.5, .7], [1.55, 1.05]]) box(w - .2, h, .085, w / 2, y, 0, DARK); box(.05, .16, .11, w - .09, 1.05, 0, GOLD); target = keep; return L; };
  const doors = [leaf(DW, DOOR - DW, Z + .02, 0), leaf(DW, DOOR + DW, Z + .02, Math.PI)];
  const dusk = paint(64, 128, c => { const gr = c.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#151a20'); gr.addColorStop(.6, '#3a2c22'); gr.addColorStop(1, '#1a120e'); c.fillStyle = gr; c.fillRect(0, 0, 64, 128); });
  const panes = new THREE.Group(); panes.userData.own = true; g.add(panes); target = panes;
  const paneMat = basic(dusk); for (const [a, b, y0, y1] of WINS) plane(b - a, y1 - y0, (a + b) / 2, (y0 + y1) / 2, Z + .012, paneMat);
  target = g;

  // ================================================================ the hall
  // As it is today (the "Scuderia Future Food Living Lab"): a long white vaulted hall running back from the door, square
  // white pillars with grey capitals, dark red curtains tied back along the central aisle, white sails, terracotta tiles,
  // food stalls on scaffold-pipe frames along the left wall, and students with laptops at the tables.
  const roomG = new THREE.Group(); roomG.userData.own = true; g.add(roomG); target = roomG; level = base;
  const WALLM = M('#e6e5df'), VAULT = M('#eeede9'), GREY = M('#8f9092', 'stone'), WHITE = M('#eeece6'), WORN = M('#d6d2c6', 'stone'), PIPE = new THREE.MeshStandardMaterial({ color: '#8d9296', metalness: .6, roughness: .45 }),
    BLK = M('#1c1b1c', 'wood'), VELVET = new THREE.MeshStandardMaterial({ color: '#5e0f17', roughness: .85, side: THREE.DoubleSide }), SAIL = M('#e6e0d2', 'stone'), TIMBER = M('#8a6540', 'wood'),
    POT = M('#3a3b3d'), CLOTH = M('#9c1c22'), BASEBOARD = M('#4a372c', 'wood'), STEEL = new THREE.MeshStandardMaterial({ color: '#7d8083', metalness: .7, roughness: .38 }), EXT = M('#b51f1c'), BREAD = M('#c99452', 'stone'), GREENS = M('#668d3a', 'stone');
  const glassCase = new THREE.MeshStandardMaterial({ color: '#cfe3e6', transparent: true, opacity: .13, roughness: .05, depthWrite: false, side: THREE.DoubleSide });
  const tiles = new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: .35 }); tiles.userData.surface = 'plaster';
  const atlas = atlasTexture(), PRINT = lit(atlas), SCREEN = basic(atlas, { alphaTest: .4 });
  // a plane showing one region of the atlas
  const card = (key, w, h, x, y, z, ry = 0, mat = PRINT) => { const [px, py, pw, ph] = REG[key], geom = new THREE.PlaneGeometry(w, h), uv = geom.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / 2048, 1 - (py + (1 - uv.getY(i)) * ph) / 2048); const m = add3(new THREE.Mesh(geom, mat), x, y, z); m.rotation.y = ry; return m; };
  const pipe = (a, b, r = .028, mat = PIPE) => { const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), m = add3(new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat), 0, 0, 0); m.position.copy(va).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m; };

  // floor: square terracotta tiles laid on the diagonal
  { const floor = new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: .55 });
    for (const [a, b, c, d] of [[X0, XB, Z0 + .25, Z1], [XB, XA, Z0 + .25, ZA]]) { const geom = new THREE.PlaneGeometry(b - a, c - d), uv = geom.attributes.uv, k = Math.SQRT1_2 / 1.8;
      for (let i = 0; i < uv.count; i++) { const x = (a + b) / 2 + geom.attributes.position.getX(i), y = geom.attributes.position.getY(i) - (c + d) / 2; uv.setXY(i, (x + y) * k, (y - x) * k); }
      const m = add3(new THREE.Mesh(geom, floor), (a + b) / 2, .045, (c + d) / 2); m.rotation.x = -Math.PI / 2; } }
  // walls, the front one leaving the door and the windows free
  const wallBox = (ax, az, bx, bz) => box(Math.abs(bx - ax) + .15, H, Math.abs(bz - az) + .15, (ax + bx) / 2, H / 2, (az + bz) / 2, WALLM);
  wallBox(X0 - .075, Z0, X0 - .075, Z1); wallBox(X0, Z1 - .075, XB, Z1 - .075); wallBox(XB + .075, ZA, XB + .075, Z1); wallBox(XB, ZA - .075, XA, ZA - .075); wallBox(XA + .075, Z0, XA + .075, ZA);
  { const doorTop = DH + .14 - lift, holes = WINS.map(([a, b, y0, y1]) => [a, b, y0 - lift, y1 - lift]); for (const [a, b, y0, y1] of [[X0, DOOR - DW, 0, H], [DOOR - DW, DOOR + DW, doorTop, H], [DOOR + DW, WINS[0][0], 0, H], [WINS[0][1], WINS[1][0], 0, H], [WINS[1][1], XA, 0, H], ...holes.flatMap(q => [[q[0], q[1], 0, q[2]], [q[0], q[1], q[3], H]])]) box(b - a, y1 - y0, .1, (a + b) / 2, (y0 + y1) / 2, Z0 - .06, WALLM);
    for (const [a, b, y0, y1] of [[DOOR - DW, DOOR + DW, 0, doorTop], ...holes]) { for (const e of [a - .04, b + .04]) box(.08, y1 - y0, .28, e, (y0 + y1) / 2, (Z + Z0) / 2 - .02, SERENA); box(b - a, .06, .28, (a + b) / 2, y1 + .03, (Z + Z0) / 2 - .02, SERENA); box(b - a, .05, .28, (a + b) / 2, y0 + .02, (Z + Z0) / 2 - .02, SERENA); } }
  box(DW * 2 + .1, .08, .34, DOOR, .02 - lift / 2, Z0 + .1, SERENA);                    // the step at the door
  for (const [w, d, x, z] of [[.04, Z0 - Z1, X0 + .02, (Z0 + Z1) / 2], [XB - X0, .04, (X0 + XB) / 2, Z1 + .02], [.04, ZA - Z1, XB - .02, (ZA + Z1) / 2], [XA - XB, .04, (XA + XB) / 2, ZA + .02], [.04, Z0 - ZA, XA - .02, (Z0 + ZA) / 2]]) box(w, .16, d, x, .08, z, BASEBOARD);

  // ---- white cross vaults, one over each bay
  const bays = [];
  for (let j = 0; j < 5; j++) { const xs = j < 2 ? [X0, XL, XM, XC, XA] : [X0, XL, XM, XB]; for (let i = 0; i < xs.length - 1; i++) bays.push([xs[i], xs[i + 1], ZS[j], ZS[j + 1]]); }
  { const P = [], UV = [], I = [], N = 12, s = Array.from({ length: N + 1 }, (_, k) => Math.sin((k / N - .5) * Math.PI));
    for (const [a, b, za, zb] of bays) { const cu = (a + b) / 2, hu = (b - a) / 2, cv = (za + zb) / 2, hv = (za - zb) / 2, k0 = P.length / 3;
      for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = cu + s[i] * hu, z = cv + s[j] * hv, y = SPRING + (CROWN - SPRING) * Math.sqrt(Math.max(0, 1 - Math.min(s[i] ** 2, s[j] ** 2))); P.push(x, y, z); UV.push(x / 1.2, z / 1.2); }
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = k0 + i * (N + 1) + j, q = p + N + 1; if ((i < N / 2) === (j < N / 2)) I.push(p, q, q + 1, p, q + 1, p + 1); else I.push(p, q, p + 1, q, q + 1, p + 1); } }
    const geom = new THREE.BufferGeometry(); geom.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geom.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geom.setIndex(I); geom.computeVertexNormals(); add3(new THREE.Mesh(geom, VAULT), 0, 0, 0); }
  // the vaults change span where the hall narrows: close the gap between the two arches, or the sky shows through
  { const arch = (x, a, b) => SPRING + (CROWN - SPRING) * Math.sqrt(Math.max(0, 1 - ((2 * x - a - b) / (b - a)) ** 2)), P = [], N = 16;
    for (let i = 0; i < N; i++) { const [x0, x1] = [i, i + 1].map(k => XM + (XB - XM) * k / N), [a0, a1] = [x0, x1].map(x => arch(x, XM, XB)), [b0, b1] = [x0, x1].map(x => arch(x, XM, XC)); P.push(x0, a0, ZA, x1, a1, ZA, x1, b1, ZA, x0, a0, ZA, x1, b1, ZA, x0, b0, ZA); }
    const geom = new THREE.BufferGeometry(); geom.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geom.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((v, i) => i % 3 === 2 ? [] : v / 1.2), 2)); geom.computeVertexNormals(); add3(new THREE.Mesh(geom, VAULT), 0, 0, 0); }
  // ---- square pillars with cut corners, grey bases and capitals
  const columns = [...ZS.slice(1, 5).flatMap(z => [[XL, z], [XM, z]]), ...ZS.slice(1, 3).map(z => [XC, z])];
  const oct = (r0, r1, h, x, y, z, mat) => { const m = cyl(r0 * 1.082, r1 * 1.082, h, x, y, z, mat, 8); m.rotation.y = Math.PI / 8; return m; };
  const pillar = (x, z) => { oct(.33, .33, .34, x, .17, z, GREY); oct(.32, .27, .08, x, .38, z, GREY); oct(.27, .27, 2.45, x, 1.62, z, WHITE); oct(.3, .3, .07, x, 2.86, z, GREY); oct(.27, .29, .22, x, 3.0, z, GREY); oct(.29, .4, .2, x, 3.21, z, GREY); box(.86, .1, .86, x, SPRING + .02, z, GREY); };
  for (const [x, z] of columns) pillar(x, z);
  for (const z of ZS.slice(3, 5)) { box(.2, SPRING, .56, XB - .08, SPRING / 2, z, WHITE); box(.3, .26, .68, XB - .12, SPRING - .12, z, GREY); }
  for (const z of ZS.slice(1, 5)) { box(.2, SPRING, .56, X0 + .08, SPRING / 2, z, WHITE); box(.3, .26, .68, X0 + .12, SPRING - .12, z, GREY); }
  // iron tie rods across every bay, the long white beams with their spotlights and black speakers
  for (const [a, b, za, zb] of bays) if (zb > Z1 + .1) pipe([a, SPRING + .12, zb], [b, SPRING + .12, zb], .016, BLK);
  const bulbs = [];
  for (const [x, z0, z1] of [[XL, Z0, Z1], [XC + .45, Z0, ZA]]) { box(.14, .24, z0 - z1, x, 3.62, (z0 + z1) / 2, WHITE);
    for (let z = z0 - 1.6; z > z1 + 1; z -= 3.2) { box(.34, .06, .2, x + .09, 3.5, z, STEEL); bulbs.push([x + .03, 3.46, z], [x + .16, 3.46, z]); }
    for (let z = z0 - 3.4; z > z1 + 1; z -= 6.4) { const sp = box(.26, .24, .34, x + .24, 3.28, z, BLK); sp.rotation.z = -.3; } }
  // square white posts beside some pillars, carrying the beams
  for (const z of [ZS[2], ZS[4]]) box(.24, 3.55, .24, XL + .55, 1.78, z + .1, WHITE);

  // ---- dark red curtains on black rods, tied back to the pillars either side of the central aisle
  const curtain = (xo, xi, z) => { const geom = new THREE.PlaneGeometry(1, 1, 24, 20), p = geom.attributes.position, top = 3.5, tie = 1.35, dir = Math.sign(xi - xo);
    for (let k = 0; k < p.count; k++) { const u = p.getX(k) + .5, v = .5 - p.getY(k), y0 = top * (1 - v), t = Math.min(1, (top - y0) / (top - tie)), below = Math.max(0, (tie - y0) / tie);
      const inner = xi + (xo + dir * (.26 + below * .28) - xi) * Math.pow(t, 1.5), x = xo + (inner - xo) * u;
      const y = y0 - Math.abs(Math.sin(u * Math.PI * 5)) * .14 * (1 - v) ** 6 - (1 - u) * 0 + (t < 1 ? -Math.sin(t * Math.PI) * u * .22 : 0) + (v > .98 ? .06 : 0);
      p.setXYZ(k, x, y, Math.sin(u * Math.PI * 11) * (.085 - .05 * t * (1 - below)) + Math.sin(u * 23 + v * 3) * .012); }
    geom.computeVertexNormals(); add3(new THREE.Mesh(geom, VELVET), 0, 0, z);
    box(.3, .09, .2, xo + dir * .14, tie, z, VELVET); };
  const curtains = [[ZS[1], XM, XC], [ZS[2], XM, XC], [ZS[3], XM, XB], [ZS[4], XM, XB]];
  for (const [z, a, b] of curtains) { const l = a + .3, r = b - (b === XB ? .06 : .3), w = (r - l) * .44; curtain(l, l + w, z - .34); curtain(r, r - w, z - .34); pipe([a + .2, 3.52, z - .34], [b - (b === XB ? 0 : .2), 3.52, z - .34], .016, BLK);
    for (let k = 0; k <= 12; k++) box(.035, .07, .05, l + (r - l) * k / 12, 3.52, z - .34, BLK); }
  // a long red drape on the right of the door bay
  curtain(XA - .15, XA - 2.0, ZS[1] - .3);
  // ---- white sails slung under the vaults of the central aisle, each on its black cable
  { let i = 0; for (const z of [-7.0, -10.0, -13.9, -18.3, -22.6]) { const x = z > ZA ? (XM + XC) / 2 : (XM + XB) / 2, geom = new THREE.PlaneGeometry(2.0, 1.45, 10, 8), p = geom.attributes.position, sag = i % 2 ? -.34 : .12;
      for (let k = 0; k < p.count; k++) { const u = p.getX(k), v = p.getY(k) / .725; p.setX(k, u * (1 - .1 * (1 - v * v))); p.setZ(k, sag * (1 - u * u) * (1 - v * v * .4)); } geom.rotateX(-Math.PI / 2 + (i % 2 ? 0 : .5)); geom.computeVertexNormals();
      add3(new THREE.Mesh(geom, SAIL), x, 4.0 + (i % 2) * .12, z); pipe([x, 4.0 + (i % 2) * .12 + (i % 2 ? sag : .1), z], [x, CROWN, z], .009, BLK); i++; } }

  // ---- furniture: instanced, one mesh per kind
  const combine = list => { const P = [], N = []; for (const src of list) { const q = src.index ? src.toNonIndexed() : src; for (const v of q.attributes.position.array) P.push(v); for (const v of q.attributes.normal.array) N.push(v); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); return o; };
  const bx = (w, h, d, x, y, z, rx = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z);
  const rod = (r0, r1, h, x, y, z, rx = 0, rz = 0, n = 7) => new THREE.CylinderGeometry(r1, r0, h, n).rotateX(rx).rotateZ(rz).translate(x, y, z);
  const legs = (s, h, r0, r1, splay) => [-1, 1].flatMap(a => [-1, 1].map(b => rod(r0, r1, h, a * s, h / 2, b * s, -b * splay, a * splay)));
  // the transparent "ghost" chair: tapered legs and an oval medallion back; seats face +z
  const ghostG = combine([bx(.42, .04, .4, 0, .455, 0), ...legs(.17, .45, .014, .024, .05), rod(.018, .018, .24, -.13, .59, -.19), rod(.018, .018, .24, .13, .59, -.19), new THREE.TorusGeometry(.165, .022, 6, 22).scale(1, 1.14, 1).translate(0, .86, -.2), new THREE.CircleGeometry(.16, 20).scale(1, 1.14, 1).translate(0, .86, -.2)]);
  const shellG = combine([new THREE.SphereGeometry(.27, 18, 8, 0, Math.PI * 2, Math.PI * .56, Math.PI * .44).scale(1, .5, 1).translate(0, .53, 0), new THREE.CylinderGeometry(.29, .265, .3, 18, 1, true, Math.PI * .55, Math.PI * .9).translate(0, .66, 0), bx(.34, .035, .34, 0, .45, 0)]);
  const shellLegsG = combine([...legs(.17, .46, .016, .026, .13), rod(.012, .012, .4, 0, .2, .2, 0, Math.PI / 2), rod(.012, .012, .4, 0, .2, -.2, 0, Math.PI / 2)]);
  const padG = combine([bx(.44, .07, .42, 0, .46, 0), bx(.44, .22, .05, 0, .82, -.2, -.08)]);
  const frameG = combine([...legs(.19, .44, .016, .016, 0), rod(.014, .014, .42, -.2, .66, -.2), rod(.014, .014, .42, .2, .66, -.2), bx(.03, .03, .4, -.2, .64, 0), bx(.03, .03, .4, .2, .64, 0), rod(.014, .014, .2, -.2, .55, .18), rod(.014, .014, .2, .2, .55, .18)]);
  const stoolG = combine([bx(.32, .045, .32, 0, .74, 0), ...legs(.13, .73, .022, .016, .06), bx(.27, .025, .025, 0, .3, .15), bx(.27, .025, .025, 0, .3, -.15)]);
  const chairs = { ghost: [], shell: [], pad: [], stool: [] }, seats = [], tableAt = [];
  const loose = [], prop = (x, z, hx, hz, y1, mass, o) => loose.push({ at: [x, z], half: [hx, hz], y: [0, y1], mass, ...o }), tables = [];      // what can be knocked about (lib/indoor.js)
  const seat = (kind, x, z, tx, tz, tint) => { const a = Math.atan2(tx - x, tz - z); chairs[kind].push([x, z, a, tint]); seats.push({ x, z, a, kind, tx, tz }); };
  // tables: white tops on a metal post, bent square foot; `sides`: 'z' two chairs up and down the hall, 'x' left and right
  const table = (x, z, { kind = 'ghost', sides = 'z', w = .76, d = .76, top = WHITE, four = false } = {}) => {
    box(w, .055, d, x, .755, z, top); box(.07, .72, .07, x, .37, z, STEEL); box(.46, .025, .46, x, .02, z, STEEL); tableAt.push([x, z, Math.max(w, d) / 2 + .04]); tables.push([x, z]); prop(x, z, w / 2, d / 2, .79, d > 1 ? 30 : 16, { table: [x, z] });
    const off = (sides === 'z' ? d : w) / 2 + .27;
    for (const s of [1, -1]) for (const e of four ? [-.36, .36] : [0]) sides === 'z' ? seat(kind, x + e, z + s * off, x + e, z) : seat(kind, x + s * off, z + e, x, z + e); };
  for (const z of [-10.1, -13.6, -17.8, -21.6]) table(-6.95, z);
  table(-3.4, -9.55); table(-3.4, -11.0, { sides: 'x', w: .7 }); table(-.9, -9.7); table(1.5, -9.7, { sides: 'x', w: .7 });
  // round wooden tables with the white shell chairs, on the right just inside the door
  for (const [x, z] of [[-3.15, -6.35], [.3, -5.2]]) { cyl(.46, .46, .045, x, .745, z, TIMBER, 24); cyl(.035, .035, .72, x, .37, z, STEEL, 8); cyl(.28, .26, .025, x, .02, z, STEEL, 16); tableAt.push([x, z, .48]); prop(x, z, .47, .47, .77, 18, { table: [x, z] });
    for (const [dx, dz] of [[-.68, .1], [.68, -.1], [.05, -.7]]) seat('shell', x + dx, z + dz, x, z); }
  // the middle aisle: tables pushed together, four chairs each
  for (const z of [-5.9, -9.6, -13.7, -16.9, -20.3]) table(-9.35, z, { sides: 'x', d: 1.4, four: true });
  // worn white tables with chrome and white leather chairs, facing the stalls
  for (const z of [-6.0, -10.0, -14.0]) table(-11.35, z, { kind: 'pad', top: WORN, w: .9 });
  for (const z of [-20.2, -23]) table(-15.2, z, { sides: 'x', top: TIMBER });
  for (const z of [-18, -22]) table(-12.1, z, { kind: 'pad', top: WORN });
  // high white counter along the right wall with orange and yellow stools
  box(.5, .06, 8.6, XB - .28, 1.05, -16.4, WHITE); for (const z of [-12.4, -15.2, -17.8, -20.4]) box(.06, 1.02, .06, XB - .45, .51, z, STEEL);
  for (let k = 0; k < 9; k++) chairs.stool.push([XB - .74, -12.6 - k * .95, Math.PI / 2, ['#e8821e', '#efc21c', '#d9cdb4', '#2f3133'][k % 4]]);
  { const d = new THREE.Object3D(), col = new THREE.Color();
    const inst = (geom, mat, list, y = 0) => { const m = new THREE.InstancedMesh(geom, mat, list.length); list.forEach(([x, z, a, tint], i) => { (list.meshes ||= new Set()).add(m); d.position.set(x, y, z); d.rotation.set(0, a, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); if (tint) m.setColorAt(i, col.set(tint)); }); m.computeBoundingSphere(); T(m); roomG.add(m); return m; };
    const ghost = inst(ghostG, new THREE.MeshStandardMaterial({ color: '#e9f4f8', emissive: '#8aa0a8', emissiveIntensity: .35, transparent: true, opacity: .34, roughness: .04, metalness: .2, depthWrite: false, side: THREE.DoubleSide }), chairs.ghost); ghost.renderOrder = 7;
    inst(shellG, new THREE.MeshStandardMaterial({ color: '#e7e4dc', roughness: .4, side: THREE.DoubleSide }), chairs.shell); inst(shellLegsG, TIMBER, chairs.shell);
    inst(padG, M('#d8d3c8', 'plaster'), chairs.pad); inst(frameG, STEEL, chairs.pad);
    inst(stoolG, new THREE.MeshStandardMaterial({ color: '#fff', roughness: .5 }), chairs.stool); }

  // ---- beside the door, on the left: the standing table, the ordering kiosk, the hanging take-away sign, safety signs
  box(1.05, .1, .6, -6.6, 1.08, -5.9, WHITE); box(.09, 1.02, .09, -6.6, .52, -5.9, STEEL); box(.7, .03, .16, -6.6, .02, -5.9, STEEL); box(.16, .03, .7, -6.6, .02, -5.9, STEEL);
  box(.3, .02, .22, -6.75, 1.15, -5.85, TIMBER, .3); card('notes', .24, .18, -6.75, 1.27, -5.89, .3);
  prop(-6.6, -5.9, .53, .31, 1.38, 22); prop(-7.35, -7.6, .3, .26, 1.73, 35);
  box(.34, 1.0, .24, -7.35, .5, -7.6, WHITE); box(.42, .03, .34, -7.35, .015, -7.6, BLK); box(.44, .66, .07, -7.35, 1.38, -7.6, BLK, .35); card('tv2', .36, .54, -7.337, 1.38, -7.564, .35, SCREEN);
  pipe([-8.0, 2.95, -6.4], [-6.35, 2.95, -6.4], .035); pipe([-8.0, 2.15, -6.4], [-6.35, 2.15, -6.4], .035); pipe([-6.4, 2.08, -6.4], [-6.4, 3.02, -6.4], .035); pipe([-8.0, 0, -6.4], [-8.0, 3.0, -6.4], .04);
  box(.82, .74, .05, -6.82, 2.55, -6.4, BLK); card('bag', .76, .7, -6.82, 2.55, -6.368);
  card('smoke', .46, .16, XM, 1.75, ZS[1] + .282); card('fire', .2, .2, XM, 1.45, ZS[1] + .283);
  for (const [x, z] of [[XM, ZS[1] + .36], [XC - .36, ZS[1]]]) { cyl(.09, .09, .5, x, 1.05, z, EXT, 10); cyl(.03, .02, .08, x, 1.34, z, BLK, 8); box(.14, .03, .03, x + .05, 1.36, z, BLK); }

  // ---- the food stalls along the left wall, on frames of scaffold tube
  const SF = -13.05, XK = -15.6, GX = -12.35, STALLS = [[-4.2, -7.75], [-8.45, -11.3], [-12.0, -15.9]];
  box(.12, H, Z0 + 16.4, XK - .06, H / 2, (Z0 - 16.4) / 2, WALLM); box(SF - XK, 1.05, .1, (SF + XK) / 2, .52, -14.55, tiles);
  for (const [k, [za, zb]] of STALLS.entries()) { const zc = (za + zb) / 2, L = za - zb;
    // white tiled counter front with a timber top (the middle one under a red cloth)
    const front = box(.5, 1.0, L, SF, .5, zc, tiles); box(.56, .1, L, SF + .01, .05, zc, BASEBOARD); box(.66, .07, L + .06, SF + .03, 1.04, zc, TIMBER);
    if (k === 2) { box(.69, .09, L - .1, SF + .035, 1.045, zc, CLOTH); const cloth = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 1.7), new THREE.Vector3(0, -.72, 0), new THREE.Vector3(0, 0, -1.7)]), CLOTH); cloth.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, .5, 0, 1, 1], 2)); cloth.geometry.computeVertexNormals(); add3(cloth, SF + .258, 1.0, zc); }
    // the frame: uprights, rails and couplers
    for (const z of [za - .04, zb + .04]) for (const x of [SF + .2, XK + .25]) { pipe([x, x > SF ? 1.05 : 0, z], [x, 3.25, z], .034); for (const y of [2.2, 3.2]) box(.1, .1, .1, x, y, z, STEEL); }
    for (const y of [2.2, 3.2]) { pipe([SF + .2, y, za], [SF + .2, y, zb], .03); pipe([XK + .25, y, za], [XK + .25, y, zb], .03); for (const z of [za - .04, zb + .04]) pipe([SF + .2, y, z], [XK + .25, y, z], .03); }
    pipe([SF + .2, 2.2, za - .04], [SF + .2, 3.2, za - .9], .022);
    // a glass case with what is on offer
    const gc = box(.46, .42, L * .5, SF - .02, 1.29, zc + L * .2, glassCase); gc.renderOrder = 8;
    for (const y of [1.08, 1.5]) box(.48, .02, L * .5, SF - .02, y, zc + L * .2, STEEL);
    for (let i = 0; i < 12; i++) { const z = zc + L * .43 - i * L * .042, x = SF - .1 + (i % 2) * .16; const b = add3(new THREE.Mesh(new THREE.SphereGeometry(.085, 8, 5), BREAD), x, 1.14, z); b.scale.set(1, .6, 1.15); if (i % 3 === 0) box(.14, .03, .1, x, 1.15, z, GREENS); }
  }
  // signs and screens: our own names, in the manner of the stalls that are there
  card('buona', 2.5, .94, SF + .3, 2.85, -5.9, Math.PI / 2); card('cocktail', 1.55, .9, SF + .26, 2.0, -6.7, Math.PI / 2, SCREEN); card('tv1', .9, .56, SF + .26, 2.05, -4.9, Math.PI / 2, SCREEN);
  card('tortellino', 2.0, 1.17, SF + .3, 2.85, -9.9, Math.PI / 2, SCREEN); box(.07, .82, 1.4, SF - .3, 1.95, -10.0, BLK); card('tv2', 1.32, .74, SF - .258, 1.95, -10.0, Math.PI / 2, SCREEN);
  card('pizza', 3.2, .8, SF + .3, 2.85, -13.9, Math.PI / 2, SCREEN); card('tv1', 1.15, .72, SF + .26, 2.05, -12.7, Math.PI / 2, SCREEN);
  // the double-deck pizza oven with its flue, bottles and the espresso machine against the wall
  box(.9, .95, 1.7, XK + .5, .48, -14.4, BLK); for (const y of [1.18, 1.62]) { box(.9, .4, 1.7, XK + .5, y, -14.4, STEEL); box(.03, .14, 1.15, XK + .96, y, -14.5, BLK); box(.05, .025, 1.2, XK + .98, y + .13, -14.5, PIPE); } box(.94, .08, 1.76, XK + .5, 1.88, -14.4, BLK); pipe([XK + .4, 1.9, -14.4], [XK + .4, 4.2, -14.4], .14, STEEL);
  box(.45, .42, .7, XK + .35, 1.32, -5.0, STEEL); box(.5, 1.1, 8.4, XK + .28, .55, -8.9, BASEBOARD);
  for (const y of [1.55, 1.95]) box(.26, .035, 2.6, XK + .16, y, -8.2, TIMBER);
  card('beer', .8, .54, XK + .03, 2.45, -6.6, Math.PI / 2); card('beer', .8, .54, XK + .03, 2.45, -9.6, Math.PI / 2);
  // the white wire grid with its notices, and a stanchion
  { const zc = -13.3, x = GX; for (let i = 0; i <= 10; i++) box(.014, 1.95, .014, x, 1.12, zc - .55 + i * .11, WHITE); for (let i = 0; i <= 18; i++) box(.014, .014, 1.12, x, .16 + i * .107, zc, WHITE); for (const s of [-.55, .55]) { box(.05, 2.1, .05, x, 1.05, zc + s, WHITE); box(.4, .04, .06, x, .02, zc + s, WHITE); }
    card('lunch', .42, .56, x + .02, 1.6, zc + .2, Math.PI / 2); card('notes', .4, .3, x + .02, 1.1, zc - .2, Math.PI / 2); card('notes', .34, .26, x + .02, 1.75, zc - .25, Math.PI / 2);
    for (const z of [-12.1, -14.5]) { cyl(.16, .16, .03, GX + .25, .015, z, STEEL, 14); cyl(.025, .025, .98, GX + .25, .5, z, STEEL, 8); } box(.02, .06, 2.4, GX + .25, .96, -13.3, BLK);
    prop(x, zc, .22, .6, 2.12, 14); prop(GX + .25, -13.3, .17, 1.37, 1.0, 9); }
  // a second grid wall with plant pots at the start of the left-hand aisle, seen from the door
  { const z = -18.6; for (let i = 0; i <= 26; i++) box(.012, 1.9, .012, -14.9 + i * .1, 1.05, z, WHITE); for (let i = 0; i <= 12; i++) box(2.6, .012, .012, -13.6, .2 + i * .155, z, WHITE); for (let i = 0; i < 9; i++) { const x = -14.7 + (i * 7 % 9) * .28, y = .75 + (i % 3) * .46; cyl(.06, .08, .12, x, y, z + .06, TIMBER, 8); add3(new THREE.Mesh(new THREE.IcosahedronGeometry(.11, 0), GREENS), x, y + .13, z + .06); }
    prop(-13.6, z + .04, 1.34, .16, 2.12, 30); }

  // ---- posters on the right-hand walls, lettering on the left, green exit signs
  card('poster', 1.5, 1.3, XA - .03, 1.75, -7.2, -Math.PI / 2); card('q1', .6, .52, XA - .03, 2.0, -9.6, -Math.PI / 2);
  for (const [k, z] of [['q1', -13.2], ['q2', -14.6], ['q3', -17.2], ['q2', -19.0], ['poster', -22.6]]) { box(.03, .82, .9, XB - .02, 2.05, z, BLK); card(k, .82, .74, XB - .04, 2.05, z, -Math.PI / 2); }
  card('q3', .7, .62, -1.2, 2.0, ZA + .03); card('q2', .7, .62, .6, 2.0, ZA + .03);
  card('words', 2.6, 1.3, X0 + .02, 2.25, -21.6, Math.PI / 2, SCREEN);
  card('exit', .4, .2, XM, 2.5, ZS[2] + .284); card('exit', .5, .25, -10.4, 3.3, Z1 + .03);
  // ---- the far end: a low stage with a grey projection screen, stacked chairs, a white beanbag, spotlights on a black truss
  box(5.0, .42, 1.5, -10.45, .21, Z1 + .75, BLK); box(4.0, 2.2, .04, -10.45, 1.75, Z1 + .03, GREY);
  { const bag = add3(new THREE.Mesh(new THREE.SphereGeometry(.42, 14, 10), WHITE), -11.4, .72, Z1 + .8); bag.scale.set(1.1, .8, 1); }
  for (let i = 0; i < 4; i++) { box(.45, .05, .42, -9.0, .5 + i * .14, Z1 + .65, WHITE); box(.45, .4, .05, -9.0, .72 + i * .14, Z1 + .46, WHITE); }
  loose.push({ at: [-9.0, Z1 + .65], half: [.25, .24], y: [.45, 1.4], mass: 12, floor: .42 }, { at: [-11.4, Z1 + .8], half: [.47, .43], y: [.38, 1.1], mass: 6, floor: .42 },
    { at: [-10.45, Z1 + .75], half: [2.5, .75], y: [0, .42], solid: true });      // the stage itself
  box(9.0, .1, .1, -10.5, 3.05, Z1 + 1.6, BLK); box(9.0, .1, .1, -10.5, 2.8, Z1 + 1.6, BLK); for (let x = -14.6; x < -6.4; x += .5) pipe([x, 2.8, Z1 + 1.6], [x + .25, 3.05, Z1 + 1.6], .012, BLK); for (let x = -14; x < -7; x += 1.6) { box(.2, .22, .2, x, 2.63, Z1 + 1.6, BLK); bulbs.push([x, 2.5, Z1 + 1.66]); }

  // ---- big leafy plants in dark pots
  { const leafG = new THREE.PlaneGeometry(.34, .8, 4, 8), p = leafG.attributes.position;
    for (let k = 0; k < p.count; k++) { const t = p.getY(k) / .8 + .5, x = p.getX(k) * Math.sin(Math.PI * Math.min(.96, t * .88 + .06)); p.setXYZ(k, x, t * .8, Math.abs(x) * .45 + t * t * .26); } leafG.computeVertexNormals();
    const pots = [[-13.8, -19.6, 1.1], [-17.3, -18.9, 1], [-17.3, -21.8, 1.15], [-16.6, -24.3, .95], [-13.6, -24.2, 1.05], [-8.45, -23.6, .9], [2.25, -10.9, .85], [-17.4, -3.95, .8]];
    const stems = [];
    const per = 16, leaves = new THREE.InstancedMesh(leafG, new THREE.MeshStandardMaterial({ color: '#fff', roughness: .65, side: THREE.DoubleSide, emissive: '#0d1c08' }), pots.length * per), d = new THREE.Object3D(), col = new THREE.Color(); const r = rnd(5); let n = 0;
    for (const [x, z, s] of pots) { cyl(.22, .3, .55, x, .28, z, POT, 14);
      for (let i = 0; i < per; i++) { const a = i * 2.4 + r(), tilt = .2 + r() * .75, y = .55 + (i / per) * .9 * s; d.position.set(x + Math.sin(a) * tilt * .2, y + .25, z + Math.cos(a) * tilt * .2); d.rotation.set(tilt, a, 0, 'YXZ'); d.scale.setScalar(s * (.75 + r() * .45)); d.updateMatrix(); stems.push(n); leaves.setMatrixAt(n, d.matrix); leaves.setColorAt(n++, col.setHSL(.27 + r() * .06, .48, .17 + r() * .14)); pipe([x, .5, z], [d.position.x, d.position.y, d.position.z], .012, GREENS); } }
    leaves.computeBoundingSphere(); T(leaves); roomG.add(leaves);
    pots.forEach(([x, z, s], k) => loose.push({ at: [x, z], half: [.42, .42], y: [0, .55 + 1.3 * s], mass: 25, core: [.3, .55 + .8 * s], instances: Array.from({ length: per }, (_, i) => [leaves, k * per + i]) })); }

  // ---- instanced small things: bottles, lamps, and the students' laptops
  let laptops, glows;
  { const d = new THREE.Object3D(), col = new THREE.Color();
    const inst = (geom, mat, list) => { const m = new THREE.InstancedMesh(geom, mat, list.length); list.forEach((q, i) => { d.position.set(...q); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.computeBoundingSphere(); T(m); roomG.add(m); return m; };
    const bottles = []; for (const y of [1.58, 1.98]) for (let z = -7.0; z > -9.45; z -= .14) bottles.push([XK + .17, y, z]); for (let i = 0; i < 10; i++) bottles.push([SF + .1, 1.08, -12.6 - i * .14]);
    const profile = [[0, 0], [.038, 0], [.042, .02], [.04, .18], [.016, .24], [.014, .31], [0, .315]].map(q => new THREE.Vector2(...q));
    const bm = inst(new THREE.LatheGeometry(profile, 8), new THREE.MeshStandardMaterial({ color: '#fff', metalness: .2, roughness: .2 }), bottles);
    const cols = ['#3c6850', '#8a5a32', '#d3a850', '#5a6a96', '#a8402e', '#d9d5c4']; bottles.forEach((_, i) => bm.setColorAt(i, col.set(cols[(i * 5 + (i >> 3)) % 6])));
    inst(new THREE.SphereGeometry(.045, 8, 6), GLOW, bulbs);
    // a laptop as seen by the one using it at +z of the origin... base on the table, screen standing at the far edge
    laptops = new THREE.InstancedMesh(combine([bx(.33, .015, .23, 0, 0, 0), bx(.33, .22, .012, 0, .105, .145, .28)]), M('#55585c', 'plaster'), 48);
    glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(.3, .19).rotateY(Math.PI).rotateX(.28).translate(0, .105, .137), new THREE.MeshBasicMaterial({ color: '#cfe2ff' }), 48);
    for (const m of [laptops, glows]) { m.count = 0; m.frustumCulled = false; T(m); roomG.add(m); } }
  target = g;

  // ================================================================ collision
  const inHall = (lx, lz, m = 0) => lz < WALL + m && lz > Z1 - m && lx > X0 - m && lx < (lz > ZA ? XA : XB) + m;
  geo.walkIn.push((x, z) => inHall(...local(x, z), .1));
  addLightRoom(wp, X0, XB, Z1, WALL, -.3, CROWN + .2, 'cosy', { window: [0, 1], depth: 9, gap: 4.2, lampH: 3.7, lamp: [3.8, 3.8], day: [.66, .51, .37], night: [.56, .43, .32], glow: .3 }); addLightRoom(wp, XB - .1, XA, ZA, WALL, -.3, CROWN + .2, 'cosy', { window: [0, 1], depth: 9, gap: 4.2, lampH: 3.7, lamp: [3.8, 3.8], day: [.66, .51, .37], night: [.56, .43, .32], glow: .3 });
  const wall = (ax, az, bx, bz) => geo.addWall(wp(ax, az), wp(bx, bz));
  const post = (lx, lz, r) => geo.addPost(...wp(lx, lz), r);
  wall(X0, Z0, X0, Z1); wall(X0, Z1, XB, Z1); wall(XB, Z1, XB, ZA); wall(XB, ZA, XA, ZA); wall(XA, ZA, XA, Z0);
  wall(X0, Z0 + .05, DOOR - DW, Z0 + .05); wall(DOOR + DW, Z0 + .05, XA, Z0 + .05); wall(DOOR - DW, Z0, DOOR - DW, WALL); wall(DOOR + DW, Z0, DOOR + DW, WALL);
  const doorWall = wall(DOOR - DW, WALL + .02, DOOR + DW, WALL + .02);
  for (const [za, zb] of STALLS) { wall(SF + .33, za, SF + .33, zb); wall(SF - .3, za, SF + .33, za); wall(SF - .3, zb, SF + .33, zb); }
  wall(SF - .3, Z0, SF - .3, -16.35); wall(XK, -16.35, SF - .3, -16.35); wall(XK, Z0, XK, -16.35);
  for (const [x, z] of columns) post(x, z, .34);
  for (const [x, z, r] of tableAt) post(x, z, r);
  for (const s of seats) post(s.x, s.z, .17);
  for (const q of chairs.stool) post(q[0], q[1], .17);
  post(-6.6, -5.9, .36); post(-7.35, -7.6, .24); post(-8, -6.4, .1); post(GX, -13.6, .2); post(GX, -13.0, .2);
  wall(XB - .52, -12.1, XB - .52, -20.7); wall(-14.95, -18.6, -12.3, -18.6); wall(-12.95, Z1 + 1.5, -7.95, Z1 + 1.5);
  // The city's own walls run through the hall (the inner wall of the portico, the backs of houses): open them once their tile is in
  let carved = false;
  function carve() {
    const c = wp((X0 + XA) / 2, (Z0 + Z1) / 2), list = [...geo.walls.near(c[0], c[1], 24)].filter(w => w.building && !w.off);
    if (!list.some(w => w.building.gf?.look === 'scuderia')) return;
    carved = true;
    for (const w of list) { const a = local(...w.a), b = local(...w.b);
      if (Math.abs(a[1] - WALL) < .15 && Math.abs(b[1] - WALL) < .15) {                      // the portico's back wall: leave the doorway
        const lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]); if (hi <= DOOR - DW || lo >= DOOR + DW) continue; w.off = true;
        if (lo < DOOR - DW - .02) geo.addWall(wp(lo, WALL), wp(DOOR - DW, WALL), w.kind, w.building); if (hi > DOOR + DW + .02) geo.addWall(wp(DOOR + DW, WALL), wp(hi, WALL), w.kind, w.building); continue;
      }
      for (let k = 0; k <= 80; k++) { const x = a[0] + (b[0] - a[0]) * k / 80, z = a[1] + (b[1] - a[1]) * k / 80; if (z < Z0 - .2 && inHall(x, z, -.2)) { w.off = true; break; } } }
  }

  // ================================================================ the wall is cut while someone can look in
  g.updateMatrixWorld(true); lampLit(roomG, .3);
  const boost = new Map([[VAULT, .26], [WALLM, .14], [SAIL, .42], [WHITE, .12]]);
  // whitewash under strong lamps: it must read white, not take the brown bounce off the floor
  for (const [m, b] of boost) { m.emissive.set('#eef0f2'); m.emissiveIntensity = .3 + b; }
  const lamped = []; roomG.traverse(m => { const a = m.material; if (a?.isMeshStandardMaterial && a.emissiveMap === a.map && !lamped.includes(a) && a.map) lamped.push(a); });
  for (const d of doors) merge(d);
  merge(roomG); merge(panes); merge(g); roomG.visible = false;
  // ---- chairs, tables, plants and the rest become loose: a chair that is knocked away loses its student, a table its laptops
  const gone = new Set(), lost = new Set();
  const ids = list => list.map((q, i) => ({ instances: [...(list.meshes || [])].map(m => [m, i]), mass: list === chairs.stool ? 6 : 5, seat: seats.find(s => s.x === q[0] && s.z === q[1]), q }));
  carveProps(ctx, roomG, [...loose.map(p => p.table ? { ...p, onMove: () => lost.add(p.table.join()), onReset: () => lost.delete(p.table.join()) } : p),
    ...Object.values(chairs).flatMap(ids).map(p => p.seat ? { ...p, onMove: () => gone.add(p.seat), onReset: () => gone.delete(p.seat) } : p)]);
  let drawn = false, open = true;
  const cx = (X0 + XA) / 2, origin = wp(cx, Z0), ox = q => q - cx, frame = { x: origin[0], z: origin[1], yaw: YAW, out: 1, W: XA - X0, D: Z0 - Z1, far: 75 };
  addRoom({ ...frame, base: ext, w0: -.2, w1: .6, holes: [[ox(DOOR - DW), ox(DOOR + DW), -.4, DH + .14], ...WINS.map(q => [ox(q[0]), ox(q[1]), q[2], q[3]])], set(o) { drawn = o; roomG.visible = o; panes.visible = !o; setDoors(); } });
  // everything of the city inside the volume of the hall (house walls behind the facade) goes too
  addRoom({ ...frame, base, w0: Z1 - Z0 - .1, w1: -.02, holes: [[ox(X0), ox(XB), -.2, CROWN + .1]], set() {} });
  addRoom({ ...frame, base, w0: ZA - Z0 - .1, w1: -.02, holes: [[ox(XB), ox(XA), -.2, CROWN + .1]], set() {} });
  // the leaves stand open into the hall in opening hours, and shut the doorway otherwise
  function setDoors() { const swung = open && drawn; doors[0].rotation.y = swung ? 1.45 : 0; doors[1].rotation.y = swung ? Math.PI - 1.45 : Math.PI; doors[0].position.z = doors[1].position.z = swung ? Z0 - .06 : WALL + .02; }

  // ================================================================ people: staff at the stalls, students by the hour
  // People look along -z at yaw 0, the other way round from meshes: hence the half turn
  const turn = a => YAW + a + Math.PI;
  const spot = (lx, lz, a, extra) => ({ x: lx, z: lz, a, ...extra });
  const toward = (lx, lz, tx, tz) => Math.atan2(tx - lx, tz - lz);
  const staff = [...STALLS.map(([za, zb]) => spot(SF - .75, (za + zb) / 2, Math.PI / 2, { role: 'barista' })), spot(-8.25, -11, 0, { role: 'waiter' })];
  const sitters = seats.map((s, i) => spot(s.x, s.z, s.a, { seat: s, sit: 1, order: (i * 37) % seats.length, table: [s.tx, s.tz], kind: s.kind })).sort((a, b) => a.order - b.order);
  const standing = [[-12.3, -5.2], [-12.3, -9.4], [-12.3, -15.2], [-12.35, -7.0], [-6.6, -5.2], [-7.4, -6.9], [-12.3, -10.8], [-12.2, -23.4], [-11.2, -23.2], [-6.3, -23.4], [-17.0, -17.2], [-13.6, -23.6]].map(([x, z], i) => spot(x, z, toward(x, z, i < 7 && x < -12 ? -18 : -8, i > 6 ? -25 : z)));
  const outside = [[-7.3, -1.9, -6.6, -1.3], [-6.6, -1.2, -7.3, -1.9], [-2.0, -1.7, -1.3, -2.2], [-1.3, -2.3, -2.0, -1.7], [-.3, -1.1, -1.3, -2.0], [2.3, -.3, 3.0, .6], [3.1, .7, 2.3, -.3]].map(([x, z, tx, tz]) => spot(x, z, toward(x, z, tx, tz), { out: 1 }));
  const people = new Map();                                    // spot -> handle
  const dummy = new THREE.Object3D();
  function fill(near) {
    const want = near ? crowdAt(ctx.time ?? 12) : [0, 0, 0, 0], k = (ctx.quality ?? 2) < 2 ? .45 : 1;
    const seated = sitters.slice(0, Math.round(want[1] * k));
    const wanted = new Set([...staff.slice(0, want[0]), ...seated.filter(s => (!gone.has(s.seat) || people.has(s)) && !ctx.sit?.mine(...wp(s.x, s.z))), ...standing.slice(0, Math.round(want[2] * k)), ...outside.slice(0, Math.round(want[3] * k))]);
    for (const [s, h] of people) if (!wanted.has(s) || !h.alive) { if (h.alive) h.remove(); people.delete(s); }
    let made = 0;
    for (const s of wanted) { if (people.has(s) || made >= 6) continue; const [x, z] = wp(s.x, s.z);
      const h = ctx.people?.spawn?.({ x, z, yaw: turn(s.a), seed: .21 + Math.abs(s.x * 3.7 + s.z * 1.3) % 7, age: 1 }); if (!h) break; made++;
      h.set(x, z, turn(s.a), s.out ? 0 : base + .05 - (geo.height?.(x, z) ?? 0)); h.setPose(s.sit ? 'sit' : 'stand'); people.set(s, h); }
    // a laptop in front of every other seated student, not in front of the diners on the shell chairs
    let n = 0; if (near) seated.forEach((s, i) => { if (i % 3 === 2 || s.kind === 'shell' || !people.has(s) || lost.has(s.table.join()) || n >= 48) return; const [tx, tz] = s.table; dummy.position.set(s.x + (tx - s.x) * .62, .795, s.z + (tz - s.z) * .62); dummy.rotation.set(0, s.a, 0); dummy.updateMatrix(); laptops.setMatrixAt(n, dummy.matrix); glows.setMatrixAt(n, dummy.matrix); n++; });
    laptops.count = glows.count = n; laptops.instanceMatrix.needsUpdate = glows.instanceMatrix.needsUpdate = true;
  }
  // the staff work along their counters, the waiter goes round the tables
  const rounds = [[-8.25, -5], [-8.25, -11], [-8.25, -15.3], [-10.6, -15.3], [-10.6, -11.6], [-10.6, -5]];
  let clock = 0;
  function animate(dt) {
    clock += dt;
    for (let n = 0; n < staff.length; n++) { const s = staff[n], h = people.get(s); if (!h?.alive || h.person.home || h.person.state !== 'script') continue;
      let x = s.x, z = s.z, a = s.a, walking = false;
      if (s.role === 'waiter') { const k = Math.floor(clock / 7), u = Math.min(1, (clock / 7 - k) * 1.8), p = rounds[k % rounds.length], q = rounds[(k + 1) % rounds.length]; x = p[0] + (q[0] - p[0]) * u; z = p[1] + (q[1] - p[1]) * u; walking = u < 1; a = Math.atan2(q[0] - p[0], q[1] - p[1]); }
      else { const p = (clock + n * 4.3) % 14, to = p < 4 ? 0 : p < 7 ? (p - 4) / 3 : p < 11 ? 1 : (14 - p) / 3; z = s.z + (to - .5) * 1.4; walking = (p > 4 && p < 7) || p > 11; if (walking) a = p < 7 ? 0 : Math.PI; }
      const wx = F[0] + x * CS + z * SN, wz = F[1] - x * SN + z * CS; h.set(wx, wz, turn(a), base + .05 - (geo.height?.(wx, wz) ?? 0));
      if (walking !== s.walking) { s.walking = walking; h.setPose(walking ? 'walk' : 'stand'); }
      h.person.sp = walking ? .9 : 0;
    }
  }

  // ================================================================ ordering
  const MENU = { bar: ['Buonaffè · cocktail e panini', [['Panino', 6, 'panino'], ['Piadina', 5.5, 'piadina'], ['Spritz', 6, 'spritz'], ['Gin tonic', 7, 'gintonic'], ['Vodka lemon', 7, 'vodkalemon'], ['Birra media', 5, 'birramedia'], ['Caffè', 1.2, 'caffe'], ['Acqua', 1, 'acqua']]],
    pasta: ['Il Tortellino · cucina', [['Tagliere', 9, 'tagliere'], ['Vino della casa', 5, 'vino'], ['Acqua', 1, 'acqua']]], pizza: ['Pizza e birre', [['Birra artigianale', 5, 'birra'], ['Birra media', 5, 'birramedia'], ['Acqua', 1, 'acqua']]] };
  let msg = '', counter = 'bar';
  const money = () => { const m = ctx.tobacco?.state?.money ?? Infinity; return Number.isFinite(m) ? '€' + m.toFixed(2).replace('.', ',') : '∞'; };
  function drawBar() {
    const [title, items] = MENU[counter];
    panel.innerHTML = `<h2>La Scuderia</h2><p class="bsub">${title} · Piazza Verdi 2 · portafoglio: <b>${money()}</b></p>
      ${items.map(([n, p], i) => `<div class="brow"><span>${n}<small>€${p.toFixed(2).replace('.', ',')}</small></span><button class="bbtn" data-o="${i}">Ordina</button></div>`).join('')}
      <p class="bmsg">${msg}</p><div class="bfoot"><span class="bsub">Finisce tutto nello zaino (I).</span><button id="bar-close">Chiudi</button></div>`;
    panel.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const [n, p, id] = items[+b.dataset.o]; const paid = ctx.food?.can(p); msg = ctx.food?.buy(id, p) || `Ordinato: ${n}`; if (paid) ctx.food.hold(id); drawBar(); });
    panel.querySelector('#bar-close').onclick = closeBar;
  }
  function openBar(which) { counter = MENU[which] ? which : 'bar'; msg = ''; drawBar(); panel.hidden = false; document.exitPointerLock?.(); }
  function closeBar() { panel.hidden = true; }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) { e.stopPropagation(); closeBar(); } });
  const acts = [['bar', 'Ordina al banco Buonaffè'], ['pasta', 'Ordina al Tortellino'], ['pizza', 'Ordina alla pizzeria']].map(([id, label]) => ({ label, dist: .4, run: () => openBar(id) }));
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk' || !open) return null;
    const [lx, lz] = local(ctx.player.x, ctx.player.z); if (!inHall(lx, lz) || lz > Z0) return null;
    let best = null, bd = 1.7; STALLS.forEach(([za, zb], i) => { const d = Math.hypot(lx - SF - .6, Math.max(0, lz - za, zb - lz)); if (d < bd) { bd = d; best = acts[i]; } });
    if (best) best.dist = bd * .4; return best;
  });

  // ---- seats for the walker (lib/sit.js)
  { const S = sitting(ctx), venue = S.venue({ name: 'La Scuderia', paper: true, menu: [...MENU.bar[1], ...MENU.pasta[1].slice(0, 2), ...MENU.pizza[1].slice(0, 1)] });
    const all = seats.map(s => { const [x, z] = wp(s.x, s.z), [u, v] = wp(s.tx, s.tz), high = s.kind === 'stool';
      return { x, z, h: high ? .76 : .48, yaw: turn(s.a), venue, floor: base + .03, table: { x: u, z: v, top: high ? 1.1 : .77 }, gone: () => gone.has(s) }; });
    S.add((x, z, feet, push) => { if (Math.hypot(x - F[0], z - F[1]) < 50) for (const q of all) push(q); });
  }
  ctx.scuderia = { open: openBar, close: closeBar, x: F[0], z: F[1], localOf: local, at: wp, base, npcs: people, seats,
    rect: [wp(X0, Z1), wp(XB, Z1), wp(XB, ZA), wp(XA, ZA), wp(XA, WALL), wp(X0, WALL)], door: wp(DOOR, WALL),
    get staff() { return staff.filter(s => people.get(s)?.alive).length; }, get isOpen() { return open; } };
  let tick = 0;
  return dt => {
    const p = ctx.camera.position, d = Math.hypot(p.x - F[0], p.z - F[1]); g.visible = d < 260;
    if ((tick += dt) > .4) { tick = 0;
      if (!carved && d < 200) carve();
      const [lx, lz] = local(ctx.player.x, ctx.player.z), inside = inHall(lx, lz);
      const now = OPEN(ctx.time ?? 12) || inside;                    // nobody gets locked in
      doorWall.off = now; if (now !== open) { open = now; setDoors(); if (!now) closeBar(); }
      const night = ctx.uniforms.uNight.value; for (const m of lamped) m.emissiveIntensity = .3 + (boost.get(m) || 0) + night * (boost.has(m) ? .04 : .22);       // lamps carry the room after dark
      fill(d < 60);
    }
    if (d < 45) animate(dt);
    if (!ctx.tobacco?.shops.length) updateRooms(p, dt);
  };
}
