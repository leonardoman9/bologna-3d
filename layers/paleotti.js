// Sala studio di Palazzo Paleotti, via Zamboni 25. The palace is a model of its own (lib/paleotti-model.js, lib/paleotti-plan.js):
// brick front with barred windows, shutters and the arched portal; the 15th-century courtyard porticoed on three sides with
// its loggia and baroque portal; the stairs; the noble floor with the three halls along via Zamboni (the great Salone with
// its coffered ceiling, frescoes and the painted warrior over the fireplace, and the two smaller frescoed rooms), now a
// multimedia study room (reception, lockers, long counters with red partitions, lamps and chairs). The map's own walls and
// floor under the model stay (terrain.floor, layers/graffiti.js): only the generic building is not drawn (layers/paleotti-sift.js).
import * as THREE from 'three';
import { Kit, placeMaterial } from '../lib/places-kit.js';
import { builder, loosen, solid, frameAt } from '../lib/verdi-kit.js';
import { sheet } from '../lib/luoghi-kit.js';
import { sitting } from '../lib/sit.js';
import { addLightRoom } from '../lib/rooms.js';
import { registerVisitable } from '../lib/visitabili.js';
import { inside } from '../lib/geo.js';
import * as P from '../lib/paleotti-plan.js';
import { drawPaleotti, solidPaleotti } from '../lib/paleotti-model.js';

const RED = '#a3161c', LAMP = '#fff0c8';

export async function add(ctx) {
  const F = frameAt(P.ORIGIN, P.S, P.C), geo = ctx.geo, H0 = (x, z) => geo.height?.(x, z) ?? 0;
  let base = -Infinity; for (let i = 0; i <= 24; i++) for (let j = 0; j <= 16; j++) { const u = -18 + 34 * i / 24, w = -17 + 17 * j / 16; if (inside(u, w, P.FP)) base = Math.max(base, H0(...P.at(u, w))); }
  base = Math.max(base, H0(...P.at(P.PORTAL, 1.5))) + .02;

  // the terrain level of the building, kept for layers/graffiti.js (the Piazza Verdi mural is painted on its west wall)
  if (ctx.terrain) { const ring = P.FP.map(q => P.at(...q)), c = ring.reduce((t, q) => [t[0] + q[0] / ring.length, t[1] + q[1] / ring.length], [0, 0]), k = Math.round(c[0] * 10) + ',' + Math.round(c[1] * 10), F0 = ctx.terrain.floors ||= new Map();
    if (!F0.has(k)) F0.set(k, { k, x: c[0], z: c[1], l: base, gx: 0, gz: 0, bend: false, porch: false, drop: 0 }); }

  // ---------------------------------------------------------------- the building (one merged mesh, facade shader)
  const root = new THREE.Group(); ctx.scene.add(root);
  const K = new Kit(false); drawPaleotti(K);
  const kg = K.geometry(); kg.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(kg.attributes.position.count).fill(4096 + base), 1));
  const stone = new THREE.Mesh(kg, placeMaterial(ctx.uniforms)); stone.castShadow = stone.receiveShadow = true; root.add(stone);
  solidPaleotti(geo);

  // floors the walker and loose things stand on: ground floor, stairs, landing, noble rooms (never stacked walkable floors)
  const addFloor = (u0, u1, w0, w1, y) => geo.addFloor?.(P.ORIGIN, P.at(1, 0), u0, u1, w0, w1, (w, u) => typeof y === 'function' ? y(u, w) : lift(u, w, y));
  const lift = (u, w, y) => { const [x, z] = P.at(u, w); return Math.max(0, base + y - H0(x, z)); };
  addFloor(P.ATRIUM.u0, P.ATRIUM.u1, P.ATRIUM.w0, P.ATRIUM.w1, 0);
  addFloor(-8.0, 4.84, -15.0, -7.4, 0);
  addFloor(P.CORRIDOR.u0, P.CORRIDOR.u1, P.CORRIDOR.w0, P.CORRIDOR.w1, 0);
  addFloor(-16.0, -14.4, -13.4, -12.6, 0);
  addFloor(P.STAIR.u0, P.STAIR.u1, P.STAIR.wf, P.STAIR.wt, (u, w) => lift(u, w, P.UP * Math.max(0, Math.min(1, (w - P.STAIR.wf) / (P.STAIR.wt - P.STAIR.wf)))));
  addFloor(P.LANDING.u0, P.LANDING.u1, P.LANDING.w0, P.LANDING.w1, P.UP);
  for (const R of [P.PRUD, P.PAES, P.SALONE]) addFloor(R.u0, R.u1, R.w0, R.w1, P.UP);
  geo.walkIn.push((x, z) => { const [u, w] = P.to(x, z); return inside(u, w, P.FP); });

  // light rooms (the shader lights what stands inside them): atrium, porticoes, corridor, stairs, three noble halls
  const room = (toWorld, u0, u1, v0, v1, y0, y1, kind, opt) => addLightRoom?.(toWorld, u0, u1, v0, v1, y0, y1, kind, opt);
  room((u, w) => P.at(u, w), P.ATRIUM.u0, P.ATRIUM.u1, P.ATRIUM.w0, P.ATRIUM.w1, -.3, P.CEIL0, 'hall', { window: [0, 1], gap: 4.2, lampH: 3.5, lamp: [.8, 1.1] });
  room((u, w) => P.at(u, w), -7.8, -6.0, -14.9, -7.4, -.3, P.CEIL0, 'hall', { window: [1, 0], lampH: 3.6 });
  room((u, w) => P.at(u, w), 2.8, 4.6, -14.9, -7.4, -.3, P.CEIL0, 'hall', { window: [-1, 0], lampH: 3.6 });
  room((u, w) => P.at(u, w), -7.8, 4.6, -14.9, -13.2, -.3, P.CEIL0, 'hall', { window: [0, 1], lampH: 3.6 });
  room((u, w) => P.at(u, w), P.CORRIDOR.u0, P.CORRIDOR.u1, P.CORRIDOR.w0, P.CORRIDOR.w1, -.1, 3.4, 'hall', { window: [1, 0], lampH: 3.0 });
  room((u, w) => P.at(u, w), -16.0, -14.4, -12.6, -5.6, -.1, P.UP + 4.2, 'hall', { window: [-1, 0], lampH: 3.4 });
  const C1 = P.CEIL1 - P.UP;                    // ceiling height above the noble floor (5.0)
  for (const R of [P.PRUD, P.PAES, P.SALONE]) {
    const o = { window: [0, 1], gap: 4.2, lampH: C1 - .5, lamp: [1.2, 1.6] };
    room((u, w) => P.at(u, w), R.u0, R.u1, R.w0, R.w1, -.25, C1, 'hall', o);             // furniture and people of the noble floor (local y from the floor)
    room((u, w) => P.at(u, w), R.u0, R.u1, R.w0, R.w1, P.UP - .25, P.CEIL1, 'hall', o);  // the walls and ceilings drawn in the main model
  }

  // ---------------------------------------------------------------- atlas of signs, screens and paintings (all drawn by us)
  const atlas = sheet({
    plate: [384, 132, '#e8e2d2', (g, w, h, text) => { g.strokeStyle = '#8f8a7a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); text('PALAZZO PALEOTTI', w / 2, 42, 34, '#3a3428', 'Georgia,serif'); text('sala studio · primo piano', w / 2, 86, 23, '#3a3428', 'Georgia,serif', 400); text('via Zamboni 25', w / 2, 112, 18, '#6a6456', 'Georgia,serif', 400); }],
    info: [384, 96, RED, (g, w, h, text) => { text('INFORMAZIONI', w / 2, 38, 40, '#fff'); text('postazioni 200 – 307 · primo piano ↑', w / 2, 76, 20, '#f4d8d8', undefined, 500); }],
    rules: [220, 260, '#fbfaf6', (g, w, h, text) => { text('SALA STUDIO', w / 2, 30, 24, RED); ['lun – ven  8 – 24', 'sab – dom  8 – 22', 'si entra con il badge', 'silenzio', 'niente cibo', 'telefoni spenti'].forEach((s, i) => text(s, w / 2, 74 + i * 30, 18, '#222', undefined, 500)); }],
    screen: [160, 120, '#2a62b8', (g, w, h, text) => { g.fillStyle = '#dfe8f6'; g.fillRect(24, 26, w - 48, h - 58); g.fillStyle = '#8ba2c8'; for (let i = 0; i < 4; i++) g.fillRect(34, 36 + i * 11, w - 76 - i * 11, 4); text('unibo · accedi', w / 2, h - 16, 14, '#fff', undefined, 500); }],
    lodge: [320, 64, '#3a2a1e', (g, w, h, text) => { text('PORTINERIA', w / 2, h / 2 + 2, 38, '#f4ecd8'); }],
    way: [300, 80, '#fbfaf6', (g, w, h, text) => { text('CORTILE · SALE STUDIO ↑', w / 2, 30, 24, RED); text('la scala è in fondo al portico a sinistra', w / 2, 60, 17, '#222', undefined, 500); }],
    // fragments of the 15th-century painted arches and candelabras (our own washes)
    fresco: [1024, 384, '#e7dcc4', (g, w, h) => { let n = 3; const r = () => (n = (n * 75 + 74) % 65537) / 65537; for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(150,120,80,${.03 + r() * .06})`; g.beginPath(); g.arc(r() * w, r() * h, 4 + r() * 24, 0, 7); g.fill(); }
      const frieze = (x, y, fw) => { g.fillStyle = '#9a4a32'; g.fillRect(x, y, fw, 16); g.fillStyle = '#c79a5a'; g.fillRect(x, y + 16, fw, 8); g.fillStyle = '#7a3826'; for (let k = x + 8; k < x + fw - 8; k += 22) g.fillRect(k, y + 4, 10, 8); };
      frieze(250, 120, 300); frieze(700, 270, 240); frieze(40, 40, 160);
      g.strokeStyle = '#9d8a6a'; g.lineWidth = 5; for (const cx of [110, 460, 850]) { g.beginPath(); g.moveTo(cx - 70, h); g.lineTo(cx - 70, 150); g.arc(cx, 150, 70, Math.PI, 0); g.lineTo(cx + 70, h); g.stroke(); }
      g.strokeStyle = '#6a6a3c'; g.lineWidth = 3; for (const [cx, cy, k] of [[160, 300, 16], [420, 340, 22], [640, 310, 14], [870, 260, 18]]) for (let i = 0; i < k; i++) { const x = cx + (r() - .5) * 150, top = cy - 70 - r() * 120; g.beginPath(); g.moveTo(cx + (r() - .5) * 40, cy); g.quadraticCurveTo(cx + (x - cx) * .3, cy - 80, x, top); g.stroke(); for (let j = 1; j < 4; j++) { const t = j / 4; g.beginPath(); g.ellipse(cx + (x - cx) * t, cy + (top - cy) * t, 16, 3, -1 + r() * 2, 0, 7); g.fillStyle = '#7b7a42'; g.fill(); } } }],
    // putti and the six-mount Paleotti shield in yellow ochre and red on the courtyard frieze
    frieze: [1024, 112, '#e9d9b8', (g, w, h) => { for (let i = 0; i < 9; i++) { const x = 60 + i * 112; g.fillStyle = '#c68a1e'; g.beginPath(); g.arc(x, 52, 15, 0, 7); g.fill(); g.fillRect(x - 9, 64, 18, 26); g.beginPath(); g.moveTo(x - 18, 60); g.lineTo(x - 34, 40 + (i % 3) * 8); g.lineTo(x - 16, 54); g.fill(); g.beginPath(); g.moveTo(x + 18, 60); g.lineTo(x + 34, 40 + ((i + 1) % 3) * 8); g.lineTo(x + 16, 54); g.fill(); g.fillStyle = '#9a3a28'; g.beginPath(); g.arc(x + 56, 38, 12, 0, 7); g.fill(); g.fillRect(x + 49, 50, 14, 20); } }],
    // the painted warrior over the Salone fireplace (our own simple painting: lance, laurel, lion, shield)
    warrior: [384, 512, '#2c2a26', (g, w, h) => { g.fillStyle = '#6d6656'; g.fillRect(26, 26, w - 52, h - 52); g.fillStyle = '#8f8774'; g.fillRect(40, 40, w - 80, h - 110);
      g.fillStyle = '#9a6a3e'; g.beginPath(); g.ellipse(w * .52, h * .42, 62, 78, 0, 0, 7); g.fill(); g.fillStyle = '#b57e4f'; g.beginPath(); g.arc(w * .52, h * .24, 32, 0, 7); g.fill(); g.fillStyle = '#5a3a24'; g.beginPath(); g.arc(w * .5, h * .27, 36, Math.PI * .95, Math.PI * 2.05); g.fill(); g.fillStyle = '#7a3a2a'; g.fillRect(w * .52 - 40, h * .5, 80, 36); g.fillStyle = '#c9a15c'; g.fillRect(w * .52 - 8, h * .16, 10, h * .5); g.strokeStyle = '#c9a15c'; g.lineWidth = 9; g.beginPath(); g.ellipse(w * .52, h * .14, 34, 12, 0, 0, 7); g.stroke();
      g.fillStyle = '#a88a54'; g.beginPath(); g.ellipse(w * .78, h * .7, 38, 46, 0, 0, 7); g.fill(); g.fillStyle = '#8a6e3e'; g.beginPath(); g.arc(w * .82, h * .55, 26, 0, 7); g.fill(); g.fillStyle = '#9a3a28'; g.beginPath(); g.moveTo(w * .22, h * .66); g.lineTo(w * .38, h * .62); g.lineTo(w * .38, h * .8); g.lineTo(w * .22, h * .76); g.fill(); g.fillStyle = '#f0e6c8'; g.fillRect(w * .28, h * .67, 4, 12); g.fillRect(w * .3, h * .68, 5, 10); }],
    // one painted coffer of the ceiling (sky opening with a foreshortened figure on a cloud)
    coffer: [256, 256, '#6b4527', (g, w, h) => { g.strokeStyle = '#c9a15c'; g.lineWidth = 12; g.strokeRect(18, 18, w - 36, h - 36); g.fillStyle = '#8a5e36'; g.fillRect(36, 36, w - 72, h - 72); g.fillStyle = '#b8c2c4'; g.fillRect(62, 62, w - 124, h - 124); g.fillStyle = '#d8c9a8'; g.beginPath(); g.ellipse(w / 2, h * .58, 44, 16, 0, 0, 7); g.fill(); g.fillStyle = '#c58a6a'; g.beginPath(); g.arc(w / 2, h * .46, 14, 0, 7); g.fill(); g.fillStyle = '#8f4a3a'; g.fillRect(w / 2 - 12, h * .52, 24, 22); g.fillStyle = '#3f5a48'; g.fillRect(56, 56, 18, 18); g.fillRect(w - 74, 56, 18, 18); g.fillRect(56, h - 74, 18, 18); g.fillRect(w - 74, h - 74, 18, 18); }],
    // Allegory of Prudence over the fireplace in the smaller room (mirror, serpent, the sciences at her feet)
    lady: [384, 512, '#26221f', (g, w, h) => { g.fillStyle = '#7a6a58'; g.fillRect(24, 24, w - 48, h - 48); g.fillStyle = '#a81f1c'; g.beginPath(); g.moveTo(w * .44, h * .3); g.lineTo(w * .64, h * .3); g.lineTo(w * .72, h * .82); g.lineTo(w * .34, h * .82); g.fill(); g.fillStyle = '#c9a15c'; g.fillRect(w * .44, h * .3, w * .2, 10); g.fillStyle = '#d8b28a'; g.beginPath(); g.arc(w * .54, h * .24, 22, 0, 7); g.fill(); g.fillStyle = '#c9a15c'; g.beginPath(); g.ellipse(w * .36, h * .34, 20, 26, 0, 0, 7); g.stroke(); g.strokeStyle = '#8a9a6a'; g.lineWidth = 6; g.beginPath(); g.moveTo(w * .34, h * .5); g.bezierCurveTo(w * .2, h * .42, w * .22, h * .6, w * .36, h * .5); g.stroke(); g.fillStyle = '#b8a88a'; g.fillRect(w * .28, h * .76, 70, 10); g.fillStyle = '#8a8272'; g.beginPath(); g.arc(w * .62, h * .78, 22, 0, 7); g.stroke(); }],
    // the landscapes frieze of the middle room (tiny ruins, hills and northern views)
    land: [1024, 128, '#ded3ba', (g, w, h) => { const cols = ['#7d8a86', '#9a8a68', '#6e7a58', '#a8795a', '#8a93a0']; for (let i = 0; i < 8; i++) { const x = i * 128; g.fillStyle = cols[i % 5]; g.fillRect(x + 6, 22, 116, 86); g.fillStyle = '#c7b89a'; g.beginPath(); g.moveTo(x + 10, h - 20); g.quadraticCurveTo(x + 60, 40 + (i % 3) * 12, x + 122, h - 20); g.fill(); g.fillStyle = '#6a5a44'; g.fillRect(x + 34 + (i % 3) * 12, h - 54, 8, 34); g.fillRect(x + 52, h - 60, 22, 6); g.fillStyle = '#f3ead4'; g.fillRect(x, 106, 128, 6); } }],
  }, 2048);
  const b0 = builder(atlas), b1 = builder(atlas), g0 = new THREE.Group(), g1 = new THREE.Group();
  for (const g of [g0, g1]) { g.position.set(F.x, 0, F.z); g.rotation.y = F.yaw; root.add(g); }
  const specs0 = [], specs1 = [], seats = [], study = ctx.sit?.venue({ name: 'Palazzo Paleotti', paper: true }) ?? null;
  const prop = (list, x, z, hx, hz, y0, y1, mass, yaw = 0) => list.push({ at: [x, z], half: [hx, hz], y: [y0, y1], mass, yaw });

  // ---------------------------------------------------------------- ground floor furniture and signs (b0: plan u, local y, plan w)
  // reception desk in the atrium, with its computer and a chair for the porter
  { const u = 10.9, w = -4.5; b0.at(u, w, 0, () => { b0.box(2.7, .07, .72, 0, 1.06, 0, '#d9d2c2'); b0.box(2.7, 1.02, .06, 0, .52, .33, '#7a5a3a'); for (const s of [-1.3, 1.3]) b0.box(.06, 1.02, .7, s, .52, 0, '#6b4d31'); b0.box(.5, .34, .04, -.7, 1.27, -.1, '#24262a'); b0.card('screen', .44, .3, -.7, 1.27, -.07, 0, 0, 'screen'); b0.box(.42, .022, .15, -.7, 1.085, .08, '#2e3033'); b0.box(.2, .03, .2, .55, 1.11, -.15, '#ded9cc'); });
    solid(ctx, F, u, .53, w, 1.36, .53, .38, base); }
  // lockers along the east wall of the atrium
  for (let w = -6.2; w < -1.3; w += .52) for (let y = 0; y < 4; y++) { b0.box(.42, .46, .5, 13.58, .26 + y * .48, w, y % 2 ? '#8d9296' : '#9aa0a4'); b0.box(.02, .05, .1, 13.36, .26 + y * .48, w - .12, '#24211d'); }
  solid(ctx, F, 13.6, 1.05, -3.9, .24, 1.05, 2.5, base);
  // benches in the atrium (loose), stone benches and plants in the courtyard
  { b0.box(2, .08, .45, 6.3, .46, -1.2, '#8a5a34'); for (const s of [-.9, .9]) b0.box(.08, .42, .4, 6.3 + s, .22, -1.2, '#24211d'); prop(specs0, 6.3, -1.2, 1.01, .24, .008, .51, 22); }
  { b0.box(.42, .1, 2.0, -7.48, .48, -11.2, '#c9bfae'); for (const s of [-.8, .8]) b0.box(.38, .42, .1, -7.48, .22, -11.2 + s, '#b8ae9c'); }
  for (const [u, w] of [[-6.7, -13.9], [1.8, -7.9], [4.0, -13.4]]) { b0.cyl(.34, .26, .55, u, .28, w, '#a4553a', 14); b0.cyl(.03, .06, 1.0, u, 1.0, w, '#3f5a2e', 8); b0.cyl(.28, .36, .55, u, 1.15, w, '#4a6a34', 10); prop(specs0, u, w, .3, .3, .01, 1.45, 28); }
  // wall signs (cards on the walls of the atrium, which faces +w)
  b0.card('info', 2.2, .55, 11.2, 2.72, -6.95, 0); b0.card('lodge', 1.7, .34, 10.7, 3.2, -6.95, 0); b0.card('rules', .42, .5, 6.6, 1.7, -6.95, 0); b0.card('way', 1.5, .4, 11.2, 2.1, -6.95, 0);
  b0.card('plate', 1.2, .41, 9.6, 2.3, -.54, Math.PI);

  // ---------------------------------------------------------------- noble floor (b1: local y above the first floor)
  // Salone: painted coffers between the beams, trompe-l'oeil fragments, the frieze, the warrior over the fireplace
  for (let x = -4.1; x < 3.2; x += 1.28) for (let z = -6.6; z < -.7; z += 1.12) b1.card('coffer', 1.14, 1.04, x, C1 - .19, z, 0, Math.PI / 2);
  b1.card('fresco', 7.2, 2.6, -.6, 2.75, -6.97, 0); b1.card('frieze', 7.4, .8, -.6, C1 - .92, -6.97, 0);
  b1.card('fresco', 5.8, 2.6, -4.57, 2.75, -3.75, Math.PI / 2); b1.card('fresco', 5.8, 2.6, 3.37, 2.75, -3.75, -Math.PI / 2);
  b1.card('warrior', 1.5, 2.05, -.1, 2.62, -.48, 0);
  // small painted rooms: Prudenza (fireplace + Prudence) and Paesaggi (landscapes frieze and grotesques)
  b1.card('frieze', 4.2, .72, -12.2, C1 - .92, -6.97, 0); b1.card('lady', 1.25, 1.7, -12.6, 2.55, -.48, 0);
  b1.card('land', 5.2, .72, -7.3, C1 - 1.0, -6.97, 0); b1.card('land', 5.2, .72, -7.3, C1 - 1.0, -.52, Math.PI);
  // long reading counters against the back wall of the Salone (red partitions, screens, jointed lamps) and their chairs
  const row = (u0, n, w) => { const W = n * 1.15, cx = u0 + W / 2;
    b1.box(W, .045, .62, cx, .74, w, '#c89a5c'); for (let x = u0 + .06; x <= u0 + W + .02; x += 1.15) b1.box(.05, .72, .5, x, .37, w, '#8d9296');
    b1.box(W + .1, .64, .05, cx, 1.07, w - .33, RED);
    let k = 0; for (let i = 0; i < n; i++, k = (k * 31 + 17) % 101) { const x = u0 + .575 + i * 1.15;
      b1.box(.5, .34, .035, x, 1.02, w - .12, '#26282a'); b1.card('screen', .44, .29, x, 1.02, w - .1, 0, 0, 'screen');
      b1.box(.05, .1, .05, x, .81, w - .1, '#9aa0a5'); b1.box(.42, .02, .15, x, .775, w + .08, '#d9dbdd');
      b1.box(.025, .5, .025, x + .42, 1.0, w - .17, '#e8e8e6', 0, -.25); b1.box(.025, .34, .025, x + .42, 1.28, w + .01, '#e8e8e6', 0, 1.25); b1.cyl(.075, .04, .09, x + .42, 1.3, w + .16, '#e8e8e6', 10); b1.glow(.07, .008, .07, x + .42, 1.252, w + .16, LAMP);
      const cz = w + .62, a = Math.PI;       // the reader faces the desk (-w), backrest behind (+w)
      b1.at(x, cz, a, () => { b1.box(.42, .045, .42, 0, .438, 0, '#c8914f'); b1.box(.38, .24, .03, 0, .79, -.19, '#c8914f', 0, -.08); for (const dx of [-.17, .17]) { b1.box(.03, .41, .03, dx, .216, .17, '#c4c7ca'); b1.box(.03, .41, .03, dx, .216, -.17, '#c4c7ca'); b1.box(.03, .3, .025, dx, .63, -.19, '#c4c7ca'); } });
      prop(specs1, x, cz, .235, .235, .008, 1.0, 4.5, a);
      if (i % 3 === 0) { const [wx, wz] = P.at(x, cz); seats.push({ x: wx, z: wz, floor: base + P.UP, h: .46, yaw: F.yaw + a + Math.PI, venue: study, table: { x: P.at(x, w)[0], z: P.at(x, w)[1], top: .74 } }); } }
    solid(ctx, F, cx, P.UP + .5, w, W / 2 + .06, .5, .36, base); };
  row(-4.3, 6, -6.35); row(-4.3, 6, -3.65);
  // a long table in the Paesaggi room and two benches with a table in the Prudenza room
  { b1.box(3.4, .05, .85, -7.3, .76, -4.0, '#c89a5c'); for (const s of [-1.5, 1.5]) b1.box(.08, .74, .74, -7.3 + s, .37, -4.0, '#8d9296'); solid(ctx, F, -7.3, P.UP + .42, -4.0, 1.75, .42, .46, base); }
  // warm lamps in the lobby, portico and halls, lit at night
  const light = (u, w, y, color, intensity, radius) => { const [x, z] = P.at(u, w); ctx.lights?.add?.({ x, z, y: base + y - H0(x, z), color, intensity, radius, night: true }); };
  light(10.5, -3.2, 3.4, '#ffdcaa', 1.3, 9); light(-6.9, -10.8, 3.4, '#ffd9a8', 1.0, 8); light(3.7, -10.8, 3.4, '#ffd9a8', 1.0, 8); light(-1.6, -14.0, 3.4, '#ffd9a8', 1.0, 8);
  light(-1, -3.8, P.UP + 3.6, '#ffe2b8', 1.4, 11); light(-12.2, -3.8, P.UP + 3.2, '#ffe2b8', 1.0, 8); light(-7.3, -3.8, P.UP + 3.2, '#ffe2b8', 1.0, 8);

  // ---------------------------------------------------------------- people (porter, students at the desks, visitors)
  const spots = [
    { u: 10.7, w: -5.3, y: 0, a: 0, role: 'clerk', sit: false },
    { u: 6.4, w: -2.4, y: 0, a: 2.1, role: 'student', sit: false },
    { u: -.1 + 1.15 * .5, w: -6.35 + .62, y: P.UP, a: Math.PI, role: 'student', sit: true },
    { u: -4.3 + 1.15 * 2.5, w: -6.35 + .62, y: P.UP, a: Math.PI, role: 'student', sit: true },
    { u: -4.3 + 1.15 * 4.5, w: -3.65 + .62, y: P.UP, a: Math.PI, role: 'student', sit: true },
    { u: -1.9, w: -10.6, y: 0, a: .9, role: 'student', sit: false },
    { u: 1.6, w: -8.6, y: 0, a: -2.1, role: 'student', sit: false },
    { u: -7.3, w: -3.0, y: P.UP, a: 1.2, role: 'student', sit: false },
  ];
  const people = new Map(), turn = a => F.yaw + a + Math.PI;
  function fill(near) {
    const want = near ? spots.filter((s, i) => (ctx.quality ?? 2) > 1 || i % 2 === 0) : [], set = new Set(want);
    for (const [s, h] of people) if (!set.has(s) || !h.alive) { if (h.alive) h.remove(); people.delete(s); }
    let made = 0;
    for (const s of want) { if (people.has(s) || made >= 5) continue; const [x, z] = P.at(s.u, s.w); if (ctx.sit?.mine(x, z, .55)) continue;
      const h = ctx.people?.spawn?.({ x, z, yaw: turn(s.a), seed: .37 + Math.abs(s.u * 2.9 + s.w * 1.7) % 9, age: 1 }); if (!h) break; made++;
      h.set(x, z, turn(s.a), base + s.y - H0(x, z) + .05); h.setPose(s.sit ? 'sit' : 'stand'); people.set(s, h); }
  }

  // seats: the ones pushed, around the palace
  const S = sitting(ctx);
  S.add((x, z, feet, push) => { if (Math.abs(x - F.x) + Math.abs(z - F.z) < 45) for (const s of seats) push(s); });

  // on the map: the palace block with its studio entrance
  { const [dx, dz] = P.at(P.PORTAL, .9);
    registerVisitable(ctx, { name: 'Sala studio Palazzo Paleotti', x: dx, z: dz, yaw: F.yaw, sub: 'Via Zamboni 25', poly: P.FP.map(p => P.at(...p)), h: 0 });
    ((ctx.luoghi ||= {}).studio ||= []).push({ name: 'Sala studio Palazzo Paleotti', x: dx, z: dz, yaw: F.yaw, sub: 'Via Zamboni 25' });
    ctx.poi?.refresh?.(); }

  // the map's front wall opens at the portal, once the tile is loaded (only the doorway, walls at the jambs stay)
  let opened = false, tick = 1;
  function cutPortal() {
    const A = P.at(...P.P2), B = P.at(...P.P1), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < .3;
    for (const w of ctx.geo.walls.near(...P.at(0, 0), 22)) if (w.building && !w.off && ((near(w.a, A) && near(w.b, B)) || (near(w.a, B) && near(w.b, A)))) {
      w.off = true; ctx.geo.addWall(A, P.at(P.PORTAL - 1.05, 0), w.kind, w.building); ctx.geo.addWall(P.at(P.PORTAL + 1.05, 0), B, w.kind, w.building); return true; }
    return false;
  }

  b0.finish(g0, base, { value: .4 }); b1.finish(g1, base + P.UP, { value: .5 });
  loosen(ctx, g0, specs0); loosen(ctx, g1, specs1);

  return dt => {
    const c = ctx.camera.position, d = Math.hypot(c.x - F.x, c.z - F.z);
    root.visible = d < 300;
    if (!opened && d < 240) opened = cutPortal();
    if ((tick += dt) < .5) return; tick = 0; fill(d < 70);
  };
}
