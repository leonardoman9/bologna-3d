// La Scuderia, Piazza Verdi 2: the bar in the old stables of Palazzo Bentivoglio. The portico in front of it is part of the
// city (tools/patch-scuderia.mjs, lib/portico.js); this layer adds the doorway with its Pietà lunette and plaques, and the
// hall behind: groin vaults on two rows of stone columns, terracotta floor, the lit counter, the red one, tables, people.
// Local frame: origin on the facade line, +x to the right seen from the square (south-west), +z out into the square.
import * as THREE from 'three';
import { material, scaleSurfaceUV, addGround } from '../lib/interior.js';
import { addRoom, updateRooms, merge, lampLit } from '../lib/openings.js';
import { OPEN, crowdAt } from '../lib/scuderia-hours.js';

const F = [635.05, -261.6], NX = -0.467, NZ = -0.884, YAW = Math.atan2(NX, NZ), CS = Math.cos(YAW), SN = Math.sin(YAW);
const wp = (lx, lz) => [F[0] + lx * CS + lz * SN, F[1] - lx * SN + lz * CS];
const local = (x, z) => { const dx = x - F[0], dz = z - F[1]; return [dx * CS - dz * SN, dx * SN + dz * CS]; };
const WALL = -3.2, X0 = -15, X1 = 2.6, Z0 = -3.45, Z1 = -11.6, MID = (X0 + X1) / 2, W = X1 - X0, D = Z0 - Z1, H = 4.6, SPRING = 3.0, CROWN = 4.55;
const XS = [0, 1, 2, 3, 4].map(k => X0 + W * k / 4), ZS = [Z0, -6.2, -8.9, Z1];
const DOOR = -4.9, DW = .95, DH = 1.97, WINS = [[-1.95, -.75, 1.15, 2.95], [.75, 1.95, 1.15, 2.95]];

// ---------------------------------------------------------------- painted textures (all original)
function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const floorTexture = () => { const t = paint(512, 512, (g, n) => { const r = rnd(41); g.fillStyle = '#4a2318'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const s = n / 6; g.fillStyle = `hsl(${11 + r() * 6},${52 + r() * 10}%,${31 + r() * 8}%)`; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); for (let k = 0; k < 40; k++) { g.fillStyle = r() < .5 ? '#00000018' : '#ffc0900f'; g.fillRect(i * s + r() * s, j * s + r() * s, 3, 3); } } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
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
// Lit front of the main counter: milk glass with warm light and the shadows of glasses and bottles behind it
const counterTexture = () => paint(1024, 192, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff6d2'); gr.addColorStop(.5, '#ffd97a'); gr.addColorStop(1, '#d98a2c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const r = rnd(77); for (let i = 0; i < 70; i++) { const x = r() * w, hh = 30 + r() * 100, ww = 8 + r() * 18; g.fillStyle = `rgba(${120 + r() * 60},${60 + r() * 40},20,${.18 + r() * .25})`; g.fillRect(x, h - 18 - hh, ww, hh); g.fillRect(x + ww * .32, h - 18 - hh - 20, ww * .36, 22); }
  g.fillStyle = '#2a1a12'; for (let x = 0; x <= w; x += w / 5) g.fillRect(x - 5, 0, 10, h); g.fillRect(0, 0, w, 9); g.fillRect(0, h - 12, w, 12);
});
// Framed pictures of musicians on red: invented silhouettes
const musicianTexture = i => paint(256, 340, (g, w, h) => {
  g.fillStyle = '#a8231d'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9e0d0'; g.fillRect(28, 40, 200, 250);
  g.fillStyle = g.strokeStyle = '#171412'; g.lineCap = 'round';
  g.beginPath(); g.ellipse(118 + i % 3 * 8, 108, 26, 32, -.2, 0, 7); g.fill(); g.beginPath(); g.moveTo(60, 290); g.bezierCurveTo(70, 170, 110, 140, 130, 140); g.bezierCurveTo(190, 150, 200, 220, 204, 290); g.fill();
  g.strokeStyle = g.fillStyle = '#c79a34'; g.lineWidth = 13; g.beginPath();
  if (i % 3 === 0) { g.moveTo(132, 122); g.quadraticCurveTo(190, 170, 160, 250); g.quadraticCurveTo(142, 278, 196, 262); }          // saxophone
  else if (i % 3 === 1) { g.moveTo(130, 126); g.lineTo(214, 112); g.moveTo(214, 96); g.lineTo(214, 130); }                          // trumpet
  else { g.moveTo(68, 250); g.lineTo(214, 126); } g.stroke();                                                                       // guitar neck
  if (i % 3 === 2) { g.beginPath(); g.ellipse(84, 240, 38, 46, .9, 0, 7); g.fill(); }
  g.fillStyle = '#e9e0d0'; g.font = 'italic 600 22px Georgia,serif'; g.textAlign = 'center'; g.fillText(['jazz del lunedì', 'beat del venerdì', 'live in piazza'][i % 3], 128, 318);
});

export async function add(ctx) {
  const { scene, geo } = ctx;
  const css = document.createElement('style'); css.textContent = `
#bar-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #f6ecdd; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(390px, calc(100vw - 28px)); max-height: 82vh; overflow: auto; padding: 16px 18px 14px; }
#bar-panel[hidden] { display: none; } #bar-panel h2 { margin: 0 0 2px; font-size: 21px; color: #8a2a1e; } #bar-panel .bsub { margin: 0 0 10px; font-size: 12.5px; color: #6b5748; }
#bar-panel .brow { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; border-top: 1px solid #e2d3bd; font-size: 14px; } #bar-panel .brow small { color: #8a6f5c; margin-left: 6px; }
#bar-panel .bbtn, #bar-close { border: 0; border-radius: 6px; padding: 6px 11px; background: #8a2a1e; color: #fff8ee; cursor: pointer; font: inherit; font-size: 13px; } #bar-panel .bbtn:hover, #bar-close:hover { background: #6d2017; }
#bar-panel .bfoot { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; } #bar-panel .bmsg { min-height: 1.2em; margin: 8px 0 0; font-size: 13px; color: #7d3a25; }`;
  document.head.append(css);
  const panel = document.createElement('div'); panel.id = 'bar-panel'; panel.hidden = true; document.body.append(panel);

  const g = new THREE.Group(); g.position.set(F[0], 0, F[1]); g.rotation.y = YAW; scene.add(g);
  // one level floor for the hall: the highest ground under it, so the paving never shows through
  let base = -Infinity; for (let lx = X0; lx <= X1; lx += 2.2) for (let lz = WALL; lz >= Z1; lz -= 2.1) base = Math.max(base, geo.height?.(...wp(lx, lz)) ?? 0);
  if (!Number.isFinite(base)) base = 0;
  // the portico and its doorway follow the street; the hall behind is level, a step up (lift)
  let ext = geo.height?.(...wp(DOOR, WALL)) ?? 0; if (!Number.isFinite(ext)) ext = 0;
  const lift = base - ext;
  let level = ext;
  const T = m => addGround(m, level);
  const cache = new Map();
  const M = (c, kind = 'plaster', o) => { const k = c + kind; let m = cache.get(k); if (!m) { cache.set(k, m = material(kind, c, o)); m.userData.surface = kind; } return m; };
  const STONE = M('#d6ccb6', 'stone'), SERENA = M('#b7aa8e', 'stone'), PLASTER = M('#dfc292'), VAULT = M('#ead7ae'), DARK = M('#3a2a22', 'wood'), BLACK = M('#1d1b1a', 'wood'),
    OAK = M('#6a4a30', 'wood'), RED = M('#8f1f1a', 'wood'), CURTAIN = M('#5e3420'), CANVAS = M('#f1e2bd'), WHITE = M('#f4eddc'), BRICK = M('#b98467', 'brick'), IRON = M('#2b2926', 'stone');
  const METAL = new THREE.MeshStandardMaterial({ color: '#c9cbcc', metalness: .85, roughness: .22 }), GOLD = new THREE.MeshStandardMaterial({ color: '#b8964f', metalness: .35, roughness: .55 });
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
  const roomG = new THREE.Group(); roomG.userData.own = true; g.add(roomG); target = roomG; level = base;
  { const geom = new THREE.PlaneGeometry(W, D + .25), uv = geom.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W / 1.8, uv.getY(i) * (D + .25) / 1.8);
    const floor = new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: .5 }); const m = add3(new THREE.Mesh(geom, floor), MID, .045, (Z0 + .25 + Z1) / 2); m.rotation.x = -Math.PI / 2; }
  // walls: the front one leaves the door and the windows free
  box(W + .3, H, .15, MID, H / 2, Z1 - .075, PLASTER); box(.15, H, D, X0 - .075, H / 2, (Z0 + Z1) / 2, PLASTER); box(.15, H, D, X1 + .075, H / 2, (Z0 + Z1) / 2, PLASTER);
  { const doorTop = DH + .14 - lift, holes = WINS.map(([a, b, y0, y1]) => [a, b, y0 - lift, y1 - lift]); for (const [a, b, y0, y1] of [[X0, DOOR - DW, 0, H], [DOOR - DW, DOOR + DW, doorTop, H], [DOOR + DW, WINS[0][0], 0, H], [WINS[0][1], WINS[1][0], 0, H], [WINS[1][1], X1, 0, H], ...holes.flatMap(q => [[q[0], q[1], 0, q[2]], [q[0], q[1], q[3], H]])]) box(b - a, y1 - y0, .1, (a + b) / 2, (y0 + y1) / 2, Z0 - .06, PLASTER);
    // reveals through the thickness of the wall
    for (const [a, b, y0, y1] of [[DOOR - DW, DOOR + DW, 0, doorTop], ...holes]) { for (const e of [a - .04, b + .04]) box(.08, y1 - y0, .28, e, (y0 + y1) / 2, (Z + Z0) / 2 - .02, SERENA); box(b - a, .06, .28, (a + b) / 2, y1 + .03, (Z + Z0) / 2 - .02, SERENA); box(b - a, .05, .28, (a + b) / 2, y0 + .02, (Z + Z0) / 2 - .02, SERENA); } }
  box(DW * 2 + .1, .08, .34, DOOR, .02 - lift / 2, Z0 + .1, SERENA);                    // the step at the door
  // dark wooden skirting
  box(W, .14, .03, MID, .07, Z1 + .015, DARK); for (const x of [X0 + .015, X1 - .015]) box(.03, .14, D, x, .07, (Z0 + Z1) / 2, DARK);
  // groin vaults, one over each bay of the three aisles
  { const P = [], UV = [], I = [], N = 10, s = Array.from({ length: N + 1 }, (_, k) => Math.sin((k / N - .5) * Math.PI));
    for (let bi = 0; bi < 4; bi++) for (let bj = 0; bj < 3; bj++) { const cu = (XS[bi] + XS[bi + 1]) / 2, hu = (XS[bi + 1] - XS[bi]) / 2, cv = (ZS[bj] + ZS[bj + 1]) / 2, hv = (ZS[bj] - ZS[bj + 1]) / 2, k0 = P.length / 3;
      for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = cu + s[i] * hu, z = cv + s[j] * hv, y = SPRING + (CROWN - SPRING) * Math.sqrt(Math.max(0, 1 - Math.min(s[i] ** 2, s[j] ** 2))); P.push(x, y, z); UV.push(x / 1.2, z / 1.2); }
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = k0 + i * (N + 1) + j, b = a + N + 1; if ((i < N / 2) === (j < N / 2)) I.push(a, b, b + 1, a, b + 1, a + 1); else I.push(a, b, a + 1, b, b + 1, a + 1); } }
    const geom = new THREE.BufferGeometry(); geom.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geom.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geom.setIndex(I); geom.computeVertexNormals(); add3(new THREE.Mesh(geom, VAULT), 0, 0, 0); }
  // lunettes left open between wall tops and vaults
  box(W, H - SPRING, .02, MID, (H + SPRING) / 2, Z1 + .005, PLASTER);
  // stone columns with their capitals; half columns against the end walls
  const columns = [];
  for (const x of XS.slice(1, 4)) for (const z of ZS.slice(1, 3)) { columns.push([x, z]);
    box(.52, .14, .52, x, .07, z, SERENA); lathe([[.25, .14], [.26, .2], [.21, .27], [.2, .34], [.172, 2.62], [.2, 2.64], [.2, 2.69], [.175, 2.71], [.19, 2.78], [.28, 2.92]], x, z, STONE, 16);
    box(.6, .1, .6, x, 2.97, z, SERENA);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(.09, .14, .09, x + sx * .2, 2.85, z + sz * .2, STONE, Math.PI / 4);
    // black speakers hung under some capitals
    if (z === ZS[1] && x !== XS[2]) { const sp = box(.42, .28, .3, x, 2.5, z + .34, BLACK); sp.rotation.x = .25; box(.05, .3, .05, x, 2.68, z + .2, BLACK); } }
  for (const z of ZS.slice(1, 3)) for (const [x, s] of [[X0, 1], [X1, -1]]) { box(.24, SPRING, .44, x + s * .1, SPRING / 2, z, STONE); box(.34, .12, .54, x + s * .14, SPRING - .06, z, SERENA); }
  // white curved light tracks from column to column, with their little lamps
  const bulbs = [];
  for (const z of ZS.slice(1, 3)) for (let i = 0; i < 4; i++) { const a = XS[i], b = XS[i + 1], n = 8;
    for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n, y = t => 3.12 + Math.sin(t * Math.PI) * .22, x0 = a + (b - a) * t0, x1 = a + (b - a) * t1; const m = box(Math.hypot(x1 - x0, y(t1) - y(t0)) + .01, .07, .05, (x0 + x1) / 2, (y(t0) + y(t1)) / 2, z + .22, WHITE); m.rotation.z = Math.atan2(y(t1) - y(t0), x1 - x0); if (k % 2) bulbs.push([x0, y(t0) - .08, z + .22]); } }
  // canvas sails slung under the vaults of the middle aisle
  for (const i of [1, 2]) { const cu = (XS[i] + XS[i + 1]) / 2, cv = (ZS[1] + ZS[2]) / 2, geom = new THREE.PlaneGeometry(2.6, 1.7, 8, 4), p = geom.attributes.position;
    for (let k = 0; k < p.count; k++) { const u = p.getX(k) / 1.3, v = p.getY(k) / .85; p.setZ(k, -.3 * (1 - u * u) * (1 - v * v * .3)); } geom.rotateX(-Math.PI / 2); geom.computeVertexNormals(); add3(new THREE.Mesh(geom, CANVAS), cu, 3.95, cv);
    for (const sx of [-1.3, 1.3]) for (const sz of [-.85, .85]) box(.012, .5, .012, cu + sx, 4.2, cv + sz, IRON); }
  // the cluster of mirrored discs that hangs near the entrance
  { const cx = DOOR, cz = -5.0; box(.02, .9, .02, cx, 4.05, cz, IRON); for (const [dx, dy, dz, r] of [[0, 0, 0, .34], [.34, .1, .12, .22], [-.3, .08, .18, .24], [.06, .14, -.34, .2], [-.12, -.14, -.08, .18]]) { const m = add3(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 8), METAL), cx + dx, 3.6 + dy, cz + dz); m.scale.y = .42; } }

  // ---- the lit counter across the right end, with bottle shelves behind
  const BAR = { x: .25, z0: -5.1, z1: -10.1 }, barZ = (BAR.z0 + BAR.z1) / 2, barL = BAR.z0 - BAR.z1;
  box(.62, 1.02, barL, BAR.x + .03, .51, barZ, DARK); plane(barL - .06, .82, BAR.x - .29, .53, barZ, basic(counterTexture()), -Math.PI / 2);
  box(.86, .07, barL + .2, BAR.x, 1.08, barZ, M('#2b2420', 'marble', { roughness: .3 })); box(.05, .05, barL, BAR.x - .42, .2, barZ, METAL);
  box(.4, .45, .7, BAR.x + .08, 1.34, BAR.z1 + .7, METAL); box(.3, .08, .6, BAR.x + .08, 1.6, BAR.z1 + .7, BLACK);
  for (let k = 0; k < 3; k++) { const z = BAR.z0 - 1.1 - k * .35; box(.06, .34, .06, BAR.x + .1, 1.28, z, METAL); box(.16, .05, .05, BAR.x + .02, 1.46, z, METAL); box(.05, .16, .05, BAR.x + .1, 1.54, z, BLACK); }
  const glasses = []; for (let k = 0; k < 14; k++) glasses.push([BAR.x - .2 + (k % 3) * .06, 1.18, BAR.z0 - .3 - k * .1]);
  box(.06, 2.3, barL + .3, X1 - .03, 1.75, barZ, DARK); const shelves = [1.05, 1.55, 2.05, 2.55];
  for (const y of shelves) box(.3, .04, barL, X1 - .18, y, barZ, OAK); box(.55, .95, barL, X1 - .3, .48, barZ, DARK);
  plane(2.2, .42, X1 - .07, 3.05, barZ, lit(plateTexture([['La Scuderia', 62, 74, 700]], { bg: '#3a1410', fg: '#f3ddb0', w: 640, h: 122, border: '#b8964f' })), -Math.PI / 2);

  // ---- the red counter at the left end: coffee and food, with its glass case
  const RED2 = { x: X0 + 1.45, z0: -5.0, z1: -9.0 }, rz = (RED2.z0 + RED2.z1) / 2, rl = RED2.z0 - RED2.z1;
  box(.66, 1.0, rl, RED2.x, .5, rz, RED); box(.82, .06, rl + .16, RED2.x, 1.03, rz, M('#d9d2c4', 'marble', { roughness: .35 })); box(.02, .1, rl - .1, RED2.x + .345, .78, rz, METAL);
  for (let k = 0; k < 2; k++) { const z = RED2.z0 - .8 - k * 1.1; box(.5, .03, .9, RED2.x, 1.09, z, OAK); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) box(.17, .07, .15, RED2.x - .12 + j * .24, 1.14, z - .32 + i * .21, M(['#c98f45', '#e0b56a', '#a9632f', '#d9a35a'][i], 'stone')); }
  box(.45, .42, .6, X0 + .35, 1.3, -8.2, METAL); box(.6, 1.08, rl, X0 + .32, .54, rz, DARK);
  { const glass = new THREE.MeshStandardMaterial({ color: '#cfe3e6', transparent: true, opacity: .14, roughness: .05, depthWrite: false }); const m = box(.55, .36, 2.1, RED2.x, 1.26, RED2.z0 - 1.35, glass); m.renderOrder = 6; }
  plane(1.5, .95, X0 + .02, 2.3, rz, lit(plateTexture([['CAFFETTERIA', 56, 46, 700], ['Caffè  1,20   Cappuccino  1,60', 130, 26, 400], ['Panino  6,00   Piadina  5,50', 180, 26, 400], ['Insalatona  8,00   Zuppa  7,00', 230, 26, 400], ['Sconto studenti Unibo', 285, 24, 400]], { bg: '#211c18', fg: '#efe3c8', w: 512, h: 320, border: '#7a5a35' })), Math.PI / 2);

  // ---- tall dark display cabinets and the red framed pictures on the walls
  const cabinets = [-8.4, -3.9];
  for (const x of cabinets) { box(1.9, 2.55, .34, x, 1.28, Z1 + .18, BLACK); box(1.74, 2.2, .02, x, 1.35, Z1 + .36, M('#4a3526', 'wood')); for (const y of [.55, 1.1, 1.65, 2.2]) box(1.74, .03, .06, x, y, Z1 + .39, OAK); for (const s of [-.87, 0, .87]) box(.05, 2.3, .06, x + s, 1.35, Z1 + .42, BLACK); box(2.0, .1, .42, x, 2.6, Z1 + .21, DARK); }
  const pics = [-13.3, -11.0, -6.15, -1.4, 1.0].map((x, i) => [x, Z1 + .02, 0, i]).concat([[-9.3, Z0 - .12, Math.PI, 1], [-12.2, Z0 - .12, Math.PI, 2]]);
  const picMats = [0, 1, 2].map(i => lit(musicianTexture(i)));
  for (const [x, z, ry, i] of pics) { const s = ry ? -1 : 1; box(.92, 1.2, .04, x, 1.95, z + s * .01, BLACK); plane(.8, 1.06, x, 1.95, z + s * .04, picMats[i % 3], ry); }
  // brown curtains at the windows and along the street wall
  for (const x of [WINS[0][0] - .2, WINS[0][1] + .2, WINS[1][0] - .2, WINS[1][1] + .2, -10.8, -13.7]) for (let k = -1; k <= 1; k++) cyl(.075, .06, 2.2, x + k * .11, 1.95, Z0 - .2, CURTAIN, 8);

  // ---- dark tables with black chairs; the way from the door to both counters stays clear
  const tables = [[-12.3, -4.75], [-10.3, -7.55], [-8.1, -4.75], [-8.2, -10.2], [-12.0, -10.2], [-4.6, -10.2], [-3.9, -7.55], [-7.6, -7.55], [-1.9, -4.75], [-1.7, -10.2], [-1.6, -7.55]];
  const seats = [], candles = [];
  for (const [i, [tx, tz]] of tables.entries()) {
    box(.74, .045, .74, tx, .76, tz, DARK); cyl(.04, .04, .72, tx, .37, tz, METAL, 8); cyl(.24, .22, .025, tx, .06, tz, BLACK, 16);
    candles.push([tx + .08, .82, tz - .05]);
    for (const s of (i % 3 === 1 ? [-1, 1] : [1, -1])) { const sx = tx + s * .68, sz = tz; if (sx < X0 + 2.2 || sx > BAR.x - .7) continue;
      const c = new THREE.Group(); c.position.set(sx, 0, sz); c.rotation.y = Math.atan2(tx - sx, tz - sz); roomG.add(c); target = c;
      box(.42, .05, .42, 0, .46, 0, BLACK); for (const x of [-.17, .17]) for (const z of [-.17, .17]) box(.035, .45, .035, x, .225, z, BLACK); for (const x of [-.18, .18]) box(.035, .46, .035, x, .7, -.19, BLACK); box(.4, .24, .035, 0, .82, -.19, BLACK); target = roomG;
      seats.push({ x: sx, z: sz, yaw: YAW + Math.atan2(tx - sx, tz - sz) }); }
  }

  // ---- instanced small things: bottles, glasses, candle flames, lamps of the tracks
  { const d = new THREE.Object3D(), col = new THREE.Color();
    const inst = (geom, mat, list, scale) => { const m = new THREE.InstancedMesh(geom, mat, list.length); list.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.scale.set(1, scale?.(i) ?? 1, 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.computeBoundingSphere(); T(m); roomG.add(m); return m; };
    const bottles = []; for (const [k, y] of shelves.entries()) for (let z = BAR.z0 - .15; z > BAR.z1 + .1; z -= .17) bottles.push([X1 - .2, y + .02, z - (k % 2) * .05]);
    for (const x of cabinets) for (const y of [.57, 1.12, 1.67]) for (let i = 0; i < 9; i++) bottles.push([x - .76 + i * .19, y, Z1 + .4]);
    const profile = [[0, 0], [.042, 0], [.046, .02], [.045, .19], [.018, .255], [.015, .33], [0, .335]].map(q => new THREE.Vector2(...q));
    const bm = inst(new THREE.LatheGeometry(profile, 8), new THREE.MeshStandardMaterial({ color: '#fff', metalness: .2, roughness: .2, emissive: '#3a2a14' }), bottles, i => .75 + (i * 7 % 5) * .09);
    const cols = ['#3c6850', '#8a5a32', '#d3a850', '#5a6a96', '#a8402e', '#d9d5c4']; bottles.forEach((_, i) => bm.setColorAt(i, col.set(cols[(i * 5 + (i >> 3)) % 6])));
    inst(new THREE.CylinderGeometry(.032, .024, .12, 8, 1, true), new THREE.MeshStandardMaterial({ color: '#e4f0f2', transparent: true, opacity: .45, roughness: .05, depthWrite: false }), glasses);
    inst(new THREE.SphereGeometry(.028, 6, 5), GLOW, candles);
    inst(new THREE.SphereGeometry(.045, 8, 6), GLOW, bulbs);
  }
  // round wall lamps between the pictures, warm pools of light on the plaster
  for (const x of [-12.15, -9.75, -5.05, -2.65, 0]) add3(new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), GLOW), x, 2.55, Z1 + .12);
  target = g;

  // ================================================================ collision
  geo.walkIn.push((x, z) => { const [lx, lz] = local(x, z); return lx > X0 - .1 && lx < X1 + .1 && lz > Z1 - .1 && lz < WALL + .1; });
  const wall = (ax, az, bx, bz) => geo.addWall(wp(ax, az), wp(bx, bz));
  const post = (lx, lz, r) => geo.addPost(...wp(lx, lz), r);
  wall(X0, Z0, X0, Z1); wall(X1, Z0, X1, Z1); wall(X0, Z1, X1, Z1);
  wall(X0, Z0 + .05, DOOR - DW, Z0 + .05); wall(DOOR + DW, Z0 + .05, X1, Z0 + .05); wall(DOOR - DW, Z0, DOOR - DW, WALL); wall(DOOR + DW, Z0, DOOR + DW, WALL);
  const doorWall = wall(DOOR - DW, WALL + .02, DOOR + DW, WALL + .02);
  for (const [a, b] of [[BAR.z0, BAR.z1]]) { wall(BAR.x - .43, a + .1, BAR.x - .43, b - .1); wall(BAR.x - .43, a + .1, X1, a + .1); wall(BAR.x - .43, b - .1, X1, b - .1); }
  wall(RED2.x + .41, RED2.z0 + .08, RED2.x + .41, RED2.z1 - .08); wall(X0, RED2.z0 + .08, RED2.x + .41, RED2.z0 + .08); wall(X0, RED2.z1 - .08, RED2.x + .41, RED2.z1 - .08);
  for (const [x, z] of columns) post(x, z, .26);
  for (const [x, z] of tables) post(x, z, .4);
  for (const s of seats) geo.addPost(...wp(s.x, s.z), .18);
  for (const x of cabinets) wall(x - .95, Z1 + .4, x + .95, Z1 + .4);
  // The city's own walls run through the hall (the inner wall of the portico, the backs of houses): open them once their tile is in
  let carved = false;
  function carve() {
    const c = wp(MID, (Z0 + Z1) / 2), list = [...geo.walls.near(c[0], c[1], 14)].filter(w => w.building && !w.off);
    if (!list.some(w => w.building.gf?.look === 'scuderia')) return;
    carved = true;
    for (const w of list) { const a = local(...w.a), b = local(...w.b);
      if (Math.abs(a[1] - WALL) < .15 && Math.abs(b[1] - WALL) < .15) {                      // the portico's back wall: leave the doorway
        const lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]); if (hi <= DOOR - DW || lo >= DOOR + DW) continue; w.off = true;
        if (lo < DOOR - DW - .02) geo.addWall(wp(lo, WALL), wp(DOOR - DW, WALL), w.kind, w.building); if (hi > DOOR + DW + .02) geo.addWall(wp(DOOR + DW, WALL), wp(hi, WALL), w.kind, w.building); continue;
      }
      for (let k = 0; k <= 40; k++) { const x = a[0] + (b[0] - a[0]) * k / 40, z = a[1] + (b[1] - a[1]) * k / 40; if (x > X0 + .2 && x < X1 - .2 && z < Z0 - .2 && z > Z1 + .2) { w.off = true; break; } } }
  }

  // ================================================================ the wall is cut while someone can look in
  g.updateMatrixWorld(true); lampLit(roomG, .5);
  for (const c of [...roomG.children]) if (c.isGroup) { for (const m of [...c.children]) roomG.attach(m); roomG.remove(c); }
  for (const d of doors) merge(d);
  merge(roomG); merge(panes); merge(g); roomG.visible = false;
  roomG.traverse(m => { if (m.isInstancedMesh && m.material.isMeshStandardMaterial) m.material.emissiveIntensity = .1; });   // or the bottles wash out white
  let drawn = false, open = true;
  const origin = wp(MID, Z0), ox = q => q - MID;
  addRoom({ x: origin[0], z: origin[1], yaw: YAW, base: ext, out: 1, W, D, w0: -.2, w1: .6, far: 70,
    holes: [[ox(DOOR - DW), ox(DOOR + DW), -.4, DH + .14], ...WINS.map(q => [ox(q[0]), ox(q[1]), q[2], q[3]])], set(o) { drawn = o; roomG.visible = o; panes.visible = !o; setDoors(); } });
  // everything of the city inside the volume of the hall (house walls behind the facade) goes too
  addRoom({ x: origin[0], z: origin[1], yaw: YAW, base, out: 1, W, D, w0: -D - .1, w1: -.02, far: 70, holes: [[-W / 2, W / 2, -.2, CROWN + .1]], set() {} });
  // the leaves stand open into the hall in opening hours, and shut the doorway otherwise
  function setDoors() { const swung = open && drawn; doors[0].rotation.y = swung ? 1.45 : 0; doors[1].rotation.y = swung ? Math.PI - 1.45 : Math.PI; doors[0].position.z = doors[1].position.z = swung ? Z0 - .06 : WALL + .02; }

  // ================================================================ people: staff behind the counters, customers by the hour
  const spot = (lx, lz, yaw, extra) => ({ x: lx, z: lz, yaw, ...extra });
  const toward = (lx, lz, tx, tz) => YAW + Math.atan2(tx - lx, tz - lz);
  const staff = [spot(1.35, -7.4, toward(1.35, -7.4, -3, -7.4), { role: 'barista' }), spot(X0 + .8, -6.6, toward(X0 + .8, -6.6, -8, -6.6), { role: 'barista' }), spot(-5.4, -8.9, 0, { role: 'waiter' })];
  const chairs = seats.map((s, i) => spot(s.x, s.z, s.yaw, { sit: 1, order: (i * 7) % seats.length })).sort((a, b) => a.order - b.order);
  const standing = [[-.75, -6.2, 1, -6.2], [-.7, -8.6, 1, -8.6], [RED2.x + .75, -6.0, X0, -6.0], [-.8, -7.0, -.6, -6.2], [RED2.x + .8, -8.3, X0, -8.3], [-3.3, -5.0, -2.8, -4.2], [-2.8, -4.3, -3.3, -5.0]].map(([x, z, tx, tz]) => spot(x, z, toward(x, z, tx, tz)));
  const outside = [[-7.3, -1.9, -6.6, -1.3], [-6.6, -1.2, -7.3, -1.9], [-2.0, -1.7, -1.3, -2.2], [-1.3, -2.3, -2.0, -1.7], [-.3, -1.1, -1.3, -2.0], [2.3, -.3, 3.0, .6], [3.1, .7, 2.3, -.3]].map(([x, z, tx, tz]) => spot(x, z, toward(x, z, tx, tz), { out: 1 }));
  const people = new Map();                                    // spot -> handle
  function fill(near) {
    const want = near ? crowdAt(ctx.time ?? 12) : [0, 0, 0, 0], k = (ctx.quality ?? 2) < 2 ? .5 : 1;
    const wanted = new Set([...staff.slice(0, want[0]), ...chairs.slice(0, Math.round(want[1] * k)), ...standing.slice(0, Math.round(want[2] * k)), ...outside.slice(0, Math.round(want[3] * k))]);
    for (const [s, h] of people) if (!wanted.has(s) || !h.alive) { if (h.alive) h.remove(); people.delete(s); }
    let made = 0;
    for (const s of wanted) { if (people.has(s) || made >= 4) continue; const [x, z] = wp(s.x, s.z);
      const h = ctx.people?.spawn?.({ x, z, yaw: s.yaw + Math.PI, seed: .21 + (s.x * 3.7 + s.z * 1.3 + 90) % 7 }); if (!h) break; made++;
      h.set(x, z, s.yaw + Math.PI, s.out ? 0 : base + .05 - (geo.height?.(x, z) ?? 0)); h.setPose(s.sit ? 'sit' : 'stand'); people.set(s, h); }
  }
  // the barista works along the counter, the waiter goes round the tables
  const rounds = [[-5.4, -8.9], [-2.9, -8.9], [-2.9, -6.2], [-5.4, -6.2], [-9.4, -6.2], [-9.4, -8.9]];
  let clock = 0;
  function animate(dt) {
    clock += dt;
    for (const s of staff) { const h = people.get(s); if (!h?.alive || h.person.home || h.person.state !== 'script') continue;
      let x = s.x, z = s.z, yaw = s.yaw, walking = false;
      if (s.role === 'waiter') { const T0 = 7, k = Math.floor(clock / T0), u = Math.min(1, (clock / T0 - k) * 1.8), a = rounds[k % rounds.length], b = rounds[(k + 1) % rounds.length]; x = a[0] + (b[0] - a[0]) * u; z = a[1] + (b[1] - a[1]) * u; walking = u < 1; yaw = YAW + Math.atan2(b[0] - a[0], b[1] - a[1]); }
      else { const p = (clock + (s.x > 0 ? 0 : 5)) % 14, to = p < 4 ? 0 : p < 7 ? (p - 4) / 3 : p < 11 ? 1 : (14 - p) / 3; z = s.z + (to - .5) * 1.7; walking = (p > 4 && p < 7) || p > 11; yaw = walking ? YAW + (p < 7 ? 0 : Math.PI) : s.yaw; }
      const wx = F[0] + x * CS + z * SN, wz = F[1] - x * SN + z * CS; h.set(wx, wz, yaw + Math.PI, base + .05 - (geo.height?.(wx, wz) ?? 0));
      if (walking !== s.walking) { s.walking = walking; h.setPose(walking ? 'walk' : 'stand'); }
      h.person.sp = walking ? .9 : 0;
    }
  }

  // ================================================================ ordering
  const MENU = { bar: [['Birra artigianale', 5, 'birra'], ['Spritz', 6, 'spritz'], ['Vino della casa', 4.5, 'vino'], ['Tagliere', 9, 'tagliere'], ['Acqua', 1, 'acqua']], caffe: [['Caffè', 1.2, 'caffe'], ['Panino', 6, 'panino'], ['Piadina', 5.5, 'piadina'], ['Acqua', 1, 'acqua']] };
  let msg = '', counter = 'bar';
  const money = () => { const m = ctx.tobacco?.state?.money ?? Infinity; return Number.isFinite(m) ? '€' + m.toFixed(2).replace('.', ',') : '∞'; };
  function drawBar() {
    const items = MENU[counter];
    panel.innerHTML = `<h2>La Scuderia</h2><p class="bsub">${counter === 'bar' ? 'Banco bar' : 'Caffetteria'} · Piazza Verdi 2 · portafoglio: <b>${money()}</b></p>
      ${items.map(([n, p], i) => `<div class="brow"><span>${n}<small>€${p.toFixed(2).replace('.', ',')}</small></span><button class="bbtn" data-o="${i}">Ordina</button></div>`).join('')}
      <p class="bmsg">${msg}</p><div class="bfoot"><span class="bsub">Finisce tutto nello zaino (I).</span><button id="bar-close">Chiudi</button></div>`;
    panel.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const [n, p, id] = items[+b.dataset.o]; msg = ctx.food?.buy(id, p) || `Ordinato: ${n}`; drawBar(); });
    panel.querySelector('#bar-close').onclick = closeBar;
  }
  function openBar(which = 'bar') { counter = which === 'caffe' ? 'caffe' : 'bar'; msg = ''; drawBar(); panel.hidden = false; document.exitPointerLock?.(); }
  function closeBar() { panel.hidden = true; }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) { e.stopPropagation(); closeBar(); } });
  const acts = { bar: { label: 'Ordina al banco della Scuderia', dist: .4, run: () => openBar('bar') }, caffe: { label: 'Ordina alla caffetteria', dist: .4, run: () => openBar('caffe') } };
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk' || !open) return null;
    const [lx, lz] = local(ctx.player.x, ctx.player.z); if (lz > Z0 || lz < Z1 || lx < X0 || lx > X1) return null;
    const bar = Math.hypot(lx - BAR.x + .9, Math.max(0, lz - BAR.z0, BAR.z1 - lz)), caf = Math.hypot(lx - RED2.x - .8, Math.max(0, lz - RED2.z0, RED2.z1 - lz));
    const a = bar < caf ? acts.bar : acts.caffe; a.dist = Math.min(bar, caf) * .4; return Math.min(bar, caf) < 1.5 ? a : null;
  });

  ctx.scuderia = { open: openBar, close: closeBar, x: F[0], z: F[1], localOf: local, at: wp, base, npcs: people, seats,
    rect: [wp(X0, Z1), wp(X1, Z1), wp(X1, WALL), wp(X0, WALL)], door: wp(DOOR, WALL),
    get staff() { return staff.filter(s => people.get(s)?.alive).length; }, get isOpen() { return open; } };
  let tick = 0;
  return dt => {
    const p = ctx.camera.position, d = Math.hypot(p.x - F[0], p.z - F[1]); g.visible = d < 260;
    if ((tick += dt) > .4) { tick = 0;
      if (!carved && d < 200) carve();
      const [lx, lz] = local(ctx.player.x, ctx.player.z), inside = lx > X0 && lx < X1 && lz < WALL && lz > Z1;
      const now = OPEN(ctx.time ?? 12) || inside;                    // nobody gets locked in
      doorWall.off = now; if (now !== open) { open = now; setDoors(); if (!now) closeBar(); }
      fill(d < 60);
    }
    if (d < 45) animate(dt);
    if (!ctx.tobacco?.shops.length) updateRooms(p, dt);
  };
}
