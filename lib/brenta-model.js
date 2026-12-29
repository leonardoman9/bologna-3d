// Via Brenta: custom facades, gardens, street furniture and three small walk-in interiors (civico 3, Pan Market,
// Al Buon Gusto). The facades are rebuilt as simple three-dimensional models after Street View (June-July 2026):
// plaster/brick volumes on the real footprints, real openings, balconies, gates, shutters and shop fronts; no photos
// or logos are copied. Every sign has an invented, slightly altered name. Interiors are accessible without any map
// entry or POI: apartment 3 is an explicit reconstruction for analogy, Pan Market and Al Buon Gusto are small
// simplified sales floors (not surveys of the real rooms).
import * as THREE from 'three';
import { builder, frameAt, paint } from './verdi-kit.js';
import { sheet, venue, ceilingPanels, bookcase } from './luoghi-kit.js';
import { wall as graffitiWall } from './graffiti-styles.js';
import { carveProps } from './indoor.js';
import * as P from './brenta-plan.js';

const SERIF = 'Palatino,"Book Antiqua",Georgia,serif', SANS = '"Gill Sans",Optima,Helvetica,sans-serif';
const hash = (...v) => { let h = 2166136261; for (const x of v) { h ^= Math.floor(x * 97) + 1013; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

function text(g, s, x, y, size, color, font = SANS, weight = 700, max = 10000) {
  g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, max);
}
function slats(g, w, h, base, dark, step = 12) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += step) { g.fillStyle = dark; g.fillRect(0, y + step - 3, w, 3); g.fillStyle = '#ffffff22'; g.fillRect(0, y, w, 2); }
}

export function makeAtlas() {
  const win = (shutter, glass = '#26353d', bars = false) => [160, 224, null, (g, w, h) => {
    g.fillStyle = '#e9e4d8'; g.fillRect(10, 8, w - 20, h - 16);
    g.fillStyle = glass; g.fillRect(22, 20, w - 44, h - 40);
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ffffff55'); gr.addColorStop(.5, '#ffffff10'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(22, 20, w - 44, h - 40);
    g.fillStyle = '#e9e4d8'; g.fillRect(w / 2 - 3, 20, 6, h - 40); g.fillRect(22, h / 2 - 3, w - 44, 6);
    if (shutter) for (const [x, sw] of [[0, 22], [w - 22, 22]]) {
      g.fillStyle = shutter; g.fillRect(x, 6, sw, h - 12);
      for (let y = 10; y < h - 8; y += 9) { g.fillStyle = '#00000035'; g.fillRect(x + 2, y, sw - 4, 3); g.fillStyle = '#ffffff22'; g.fillRect(x + 2, y - 2, sw - 4, 1); }
    }
    if (bars) { g.strokeStyle = '#4b4d4f'; g.lineWidth = 4; for (let x = 30; x < w - 24; x += 20) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, h - 20); g.stroke(); } for (let y = 54; y < h - 24; y += 42) { g.beginPath(); g.moveTo(22, y); g.lineTo(w - 22, y); g.stroke(); } }
    g.strokeStyle = '#b8b2a4'; g.lineWidth = 4; g.strokeRect(10, 8, w - 20, h - 16);
  }];
  const roller = (base, dark) => [160, 224, null, (g, w, h) => {
    slats(g, w, h, base, dark, 11);
    g.fillStyle = '#8b8880'; g.fillRect(8, 0, w - 16, 16); g.fillStyle = '#6d6a63'; g.fillRect(8, 16, w - 16, 4);
    g.strokeStyle = '#d9d4c8'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
  }];
  const shopWin = (label, sub, bg, fg, signBg, signFg, flowers = false) => [420, 300, null, (g, w, h) => {
    g.fillStyle = '#cfc8b8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#26343b'; g.fillRect(10, 54, w - 20, h - 64);
    const gr = g.createLinearGradient(0, 54, w, h); gr.addColorStop(0, '#9fb9c455'); gr.addColorStop(.5, '#ffffff12'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(10, 54, w - 20, h - 64);
    g.fillStyle = '#22282c'; g.fillRect(w / 2 - 4, 54, 8, h - 64);
    if (flowers) { for (let i = 0; i < 10; i++) { const x = 40 + (i * 67) % (w - 80), y = 120 + (i * 43) % (h - 150); g.save(); g.translate(x, y); g.rotate(i * .7); g.fillStyle = i % 2 ? '#7b4fb5' : '#b38ae0'; for (const [dx, dy] of [[0, -12], [12, 0], [0, 12], [-12, 0]]) { g.beginPath(); g.ellipse(dx, dy, 10, 5, i, 0, 7); g.fill(); } g.fillStyle = '#f1e8ff'; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill(); g.restore(); } }
    g.fillStyle = signBg; g.fillRect(0, 0, w, 54);
    text(g, label, w / 2, sub ? 21 : 28, sub ? 26 : 30, signFg, SERIF, 700, w - 26);
    if (sub) text(g, sub, w / 2, 41, 12, signFg, SANS, 500, w - 30);
  }];
  const doorTex = (base, dark) => [140, 290, null, (g, w, h) => {
    g.fillStyle = base; g.fillRect(4, 4, w - 8, h - 8);
    g.strokeStyle = dark; g.lineWidth = 4; for (const x of [12, w / 2 + 4]) for (const [y, hh] of [[16, 90], [122, 105], [242, 38]]) g.strokeRect(x, y, w / 2 - 16, hh);
    g.fillStyle = '#c6a65c'; g.beginPath(); g.arc(w / 2 - 14, h * .55, 5, 0, 7); g.fill();
    g.fillStyle = '#d9d4c8'; g.fillRect(w / 2 - 18, h * .35, 36, 8);
  }];
  const plaque = n => [112, 78, '#e8e1cf', (g, w, h, t) => { g.strokeStyle = '#7a7568'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#f5f1e5'; g.fillRect(10, 10, w - 20, h - 20); text(g, n, w / 2, h / 2 + 2, 42, '#3c3a33', SERIF); }];
  return sheet({
    winGreen: win('#5d725b'), winBrown: win('#6d4c35'), winGrey: win('#888782'), winWhite: win(null, '#28363e', true),
    winGreenBars: win('#5d725b', '#26343c', true), winBrownBars: win('#6d4c35', '#26343c', true), winGreyBars: win('#888782', '#26343c', true),
    winBlue: win(null, '#2a3941'), winRollWhite: roller('#e4e0d7', '#b9b4a8'), winRollCream: roller('#d8d2c2', '#aaa391'), winRollGrey: roller('#8e9091', '#6a6c6e'),
    doorWood: doorTex('#57351f', '#2c1a0d'), doorDark: doorTex('#3a3836', '#1e1d1c'), doorBrown: doorTex('#6a4a32', '#39261a'),
    shutterGrey: [180, 260, null, (g, w, h) => { slats(g, w, h, '#84868a', '#626468', 12); g.strokeStyle = '#55575a'; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6); }],
    shutterBlue: [180, 260, null, (g, w, h) => { slats(g, w, h, '#6e808f', '#4d5f6d', 12); g.strokeStyle = '#3e4d58'; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6); }],
    shutterCream: [180, 260, null, (g, w, h) => { slats(g, w, h, '#c6c0b2', '#9f998b', 12); g.strokeStyle = '#8c8678'; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6); }],
    garageBlue: [240, 210, null, (g, w, h) => { slats(g, w, h, '#687988', '#485865', 16); g.strokeStyle = '#394652'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); }],
    pariginaDark: shopWin('estetica', 'PARISINA', '#111113', '#f1e9e9', '#121214', '#f5eef0'),
    parisinaGlass: shopWin('', '', '#0f1012', '#fff', '#15161a', '#fff', true),
    parisinaBlind: shopWin('', '', '#0f1012', '#fff', '#15161a', '#fff', true),
    autoscuola: [560, 150, null, (g, w, h) => {
      g.fillStyle = '#e7edf0'; g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffffffaa'); gr.addColorStop(1, '#aebdc6aa'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#185a96'; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 18, w, 18);
      text(g, 'AUTOSCUOLA', 116, 53, 27, '#1a3d5c', SANS, 700, 190);
      text(g, 'MARINELLI', w / 2 + 34, 92, 66, '#185a96', SANS, 800, w - 80);
      g.fillStyle = '#185a96'; g.beginPath(); g.arc(63, 80, 26, 0, 7); g.fill(); g.strokeStyle = '#e7edf0'; g.lineWidth = 6; g.beginPath(); g.arc(63, 80, 13, 0, 7); g.stroke(); g.beginPath(); g.moveTo(63, 54); g.lineTo(63, 80); g.stroke();
      text(g, 'PATENTI · PRATICHE · RINNOVI', w / 2, 126, 15, '#1a3d5c', SANS, 600, w - 40);
    }],
    autoscuolaGlass: [360, 300, null, (g, w, h) => {
      g.fillStyle = '#bfc6c8'; g.fillRect(0, 0, w, h); g.fillStyle = '#4e626b'; g.fillRect(12, 12, w - 24, h - 24);
      const gr = g.createLinearGradient(0, 12, w, h); gr.addColorStop(0, '#cfe3e855'); gr.addColorStop(.5, '#ffffff12'); gr.addColorStop(1, '#ffffff00'); g.fillStyle = gr; g.fillRect(12, 12, w - 24, h - 24);
      g.fillStyle = '#d8d3c4'; g.fillRect(22, 20, 120, 150); g.fillStyle = '#235c93'; g.fillRect(28, 26, 108, 26); text(g, 'MARINELLI', 82, 39, 15, '#fff', SANS); for (let i = 0; i < 6; i++) { g.fillStyle = '#7d7566'; g.fillRect(32, 66 + i * 16, 94 - (i * 19) % 30, 4); }
      g.fillStyle = '#e5e2d9'; g.fillRect(18, 248, 52, 36); g.fillStyle = '#26282b'; g.fillRect(190, 196, 130, 62); g.fillStyle = '#c8d0d4'; g.fillRect(202, 178, 106, 20);
      text(g, 'vetrofania', w / 2, 286, 11, '#ffffffaa', SANS, 500);
    }],
    panSign: [620, 140, null, (g, w, h) => {
      g.fillStyle = '#f3f0e8'; g.fillRect(0, 0, w, h); g.fillStyle = '#ba2d2e'; g.fillRect(0, 0, w, 26); g.fillStyle = '#2f6b3e'; g.fillRect(0, h - 22, w, 22);
      text(g, 'PAN MARKET', w / 2, 70, 64, '#ba2d2e', SANS, 800, w - 40); text(g, 'spesa di quartiere', w / 2, 116, 22, '#356b40', SANS, 600);
    }],
    deliSign: [520, 130, null, (g, w, h) => {
      g.fillStyle = '#5c2a1d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e7c37f'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18);
      text(g, 'AL BUON GUSTO', w / 2, 56, 48, '#f3e2b8', SERIF, 700, w - 44); text(g, 'rosticceria · gastronomia', w / 2, 98, 21, '#e7c37f', SANS, 500);
    }],
    shelfGoods: [256, 128, '#e6dfce', (g, w, h) => {
      g.fillStyle = '#e6dfce'; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 4; r++) { const y = 16 + r * 30; g.fillStyle = '#8d6a44'; g.fillRect(0, y + 22, w, 5); for (let x = 8; x < w - 10; x += 15 + (x * 7 % 9)) { const c = ['#c94b3a', '#e2b43c', '#3f7a4b', '#3566a0', '#d8d2c0', '#7a4f8e'][Math.floor((x * 13 + r * 7) % 6)]; g.fillStyle = c; const hh = 12 + (x * 5 % 9); g.fillRect(x, y + 22 - hh, 10 + (x % 5), hh); } }
    }],
    priceBoard: [260, 180, '#1d2a22', (g, w, h, t) => { text(g, 'OFFERTE', w / 2, 24, 24, '#f2ead2', SERIF); for (let i = 0; i < 5; i++) { g.fillStyle = '#f2ead2bb'; g.fillRect(22, 52 + i * 24, 110 + (i * 31) % 50, 4); g.fillRect(w - 58, 52 + i * 24, 34, 4); } }],
    abiti: [220, 340, null, (g, w, h) => {
      g.fillStyle = '#5d6268'; g.fillRect(0, 0, w, h); g.fillStyle = '#25282d'; g.fillRect(26, 18, w - 52, 46);
      g.fillStyle = '#e3a631'; [0, 1, 2, 3, 4].forEach(i => { g.beginPath(); g.ellipse(38 + i * 36, 260 + (i % 2) * 16, 15, 26, i * .15, 0, 7); g.fill(); g.fillStyle = i % 2 ? '#e3a631' : '#e3c06a'; });
      g.fillStyle = '#e6e1d5'; g.fillRect(18, 86, 106, 32); text(g, 'ABBIGLI', 71, 102, 25, '#23272c', SANS, 800); text(g, 'USATI', w / 2, 146, 34, '#f3e8cb', SANS, 800);
      g.fillStyle = '#c84b3f'; g.fillRect(18, 166, 34, 22); g.fillStyle = '#f3f1e8'; g.fillRect(24, 172, 22, 4); g.fillRect(32, 168, 6, 12);
      g.fillStyle = '#c84b3f'; g.fillRect(w - 52, 166, 34, 22); g.fillStyle = '#f3f1e8'; g.fillRect(w - 46, 172, 22, 4); g.fillRect(w - 40, 168, 6, 12);
    }],
    stoneBase: [256, 128, '#bdb3a1', (g, w, h) => {
      g.fillStyle = '#bcb2a0'; g.fillRect(0, 0, w, h); let n = 43; const r = () => (n = (n * 75 + 74) % 65537) / 65537;
      for (let i = 0; i < 700; i++) { g.fillStyle = ['#d2c8b6', '#a69c8b', '#c7bca8', '#948b7b', '#e0d7c5'][i % 5]; g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 5, 1.5 + r() * 3, r() * 3, 0, 7); g.fill(); }
      g.strokeStyle = '#8f8676'; g.lineWidth = 2; for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    }],
    reed: [256, 128, '#9a7b52', (g, w, h) => {
      g.fillStyle = '#95764d'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 7) { g.fillStyle = ['#b08e5e', '#7f6440', '#a17f50', '#c2a06c', '#6d5638'][x % 5]; g.fillRect(x, 0, 4, h); g.fillStyle = '#00000022'; g.fillRect(x + 4, 0, 2, h); }
      g.fillStyle = '#5a452c33'; for (let y = 40; y < h; y += 52) g.fillRect(0, y, w, 5);
    }],
    ivy: [512, 256, null, (g, w, h) => {
      let n = 17; const r = () => (n = (n * 75 + 74) % 65537) / 65537;
      for (let i = 0; i < 1700; i++) { const x = r() * w, y = r() * h, c = ['#2f5a2d', '#41753a', '#5a8b46', '#274a28', '#6b9a52'][i % 5]; g.fillStyle = c; g.beginPath(); g.ellipse(x, y, 5 + r() * 9, 3 + r() * 6, r() * 3, 0, 7); g.fill(); }
      for (let i = 0; i < 80; i++) { const x = r() * w, y = r() * h; g.fillStyle = i % 3 ? '#e9eedf' : '#f2e6bd'; g.beginPath(); g.arc(x, y, 2 + r() * 3, 0, 7); g.fill(); }
      g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 80; i++) { g.beginPath(); g.arc(r() * w, r() * h, 3 + r() * 7, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over';
    }],
    meshGreen: [256, 256, null, (g, w, h) => {
      g.strokeStyle = '#3d6b4a'; g.lineWidth = 3; for (let x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    }],
    tagA: [260, 130, null, (g, w, h) => graffitiWall(g, w, h, 421, { dense: .7, words: ['ZEF'] })],
    tagB: [260, 130, null, (g, w, h) => graffitiWall(g, w, h, 733, { dense: .55, words: ['OKA'] })],
    tagC: [220, 120, null, (g, w, h) => graffitiWall(g, w, h, 199, { dense: .5, words: ['JAY'] })],
    viaBrenta: [420, 130, null, (g, w, h, t) => { g.fillStyle = '#e8e3d7'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8b867a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#2a2824'; g.fillRect(18, 18, w - 36, 34); text(g, 'Comune di Bologna', w / 2, 35, 19, '#e8e3d7', SERIF, 600); g.fillStyle = '#f2efe6'; g.fillRect(24, 60, w - 48, 52); text(g, 'VIA BRENTA', w / 2, 87, 37, '#1c2b45', SERIF, 700, w - 60); }],
    viaValle: [380, 120, '#ece7da', (g, w, h, t) => { g.strokeStyle = '#8c877a'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#1b3d78'; g.fillRect(8, 8, w - 16, 28); text(g, 'VIA', w / 2, 23, 17, '#f4f1e8', SANS, 600); text(g, "VALLE D'AOSTA", w / 2, 76, 38, '#1b2c4d', SERIF, 700, w - 40); }],
    viaArno: [400, 120, '#e9e5d9', (g, w, h, t) => { g.strokeStyle = '#8c877a'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#1b3d78'; g.fillRect(8, 8, w - 16, 28); text(g, 'VIA', w / 2, 23, 17, '#f4f1e8', SANS, 600); text(g, 'ARNO', w / 2, 76, 46, '#1b2c4d', SERIF, 700); }],
    pSign: [160, 200, '#1d662f', (g, w, h, t) => { g.strokeStyle = '#f2f1e8'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); text(g, 'P', w / 2, 92, 124, '#f2f1e8', SANS, 800); text(g, 'parcheggio', w / 2, 174, 17, '#f2f1e8', SANS, 500); }],
    noEntry: [180, 180, null, (g, w, h) => { g.fillStyle = '#f2efe8'; g.beginPath(); g.arc(w / 2, h / 2, 76, 0, 7); g.fill(); g.fillStyle = '#c1272d'; g.beginPath(); g.arc(w / 2, h / 2, 68, 0, 7); g.fill(); g.fillStyle = '#f4f1ea'; g.fillRect(w / 2 - 48, h / 2 - 12, 96, 24); }],
    noParking: [160, 160, null, (g, w, h) => { g.fillStyle = '#2861a8'; g.beginPath(); g.arc(w / 2, h / 2, 74, 0, 7); g.fill(); g.strokeStyle = '#c1272d'; g.lineWidth = 14; g.beginPath(); g.arc(w / 2, h / 2, 74, 0, 7); g.stroke(); g.beginPath(); g.moveTo(w / 2 - 48, h / 2 - 48); g.lineTo(w / 2 + 48, h / 2 + 48); g.stroke(); }],
    yield: [160, 150, null, (g, w, h) => { g.fillStyle = '#c1272d'; g.beginPath(); g.moveTo(w / 2, h - 8); g.lineTo(8, 12); g.lineTo(w - 8, 12); g.closePath(); g.fill(); g.fillStyle = '#f4f1e8'; g.beginPath(); g.moveTo(w / 2, h - 36); g.lineTo(34, 26); g.lineTo(w - 34, 26); g.closePath(); g.fill(); }],
    giveWay: [160, 150, null, (g, w, h) => { g.fillStyle = '#e2b431'; g.beginPath(); g.moveTo(w / 2, h - 8); g.lineTo(8, 12); g.lineTo(w - 8, 12); g.closePath(); g.fill(); g.strokeStyle = '#2a2824'; g.lineWidth = 8; g.beginPath(); g.moveTo(w / 2, h - 8); g.lineTo(8, 12); g.lineTo(w - 8, 12); g.closePath(); g.stroke(); }],
    arrowBlue: [160, 160, null, (g, w, h) => { g.fillStyle = '#2861a8'; g.beginPath(); g.arc(w / 2, h / 2, 70, 0, 7); g.fill(); g.strokeStyle = '#f4f1ea'; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); g.moveTo(w / 2 - 32, h / 2); g.lineTo(w / 2 + 26, h / 2); g.stroke(); g.beginPath(); g.moveTo(w / 2 + 8, h / 2 - 24); g.lineTo(w / 2 + 34, h / 2); g.lineTo(w / 2 + 8, h / 2 + 24); g.stroke(); }],
    divieto: [220, 280, '#f0eee6', (g, w, h, t) => { g.strokeStyle = '#b4272b'; g.lineWidth = 8; g.strokeRect(7, 7, w - 14, h - 14); text(g, 'DIVIETO', w / 2, 44, 28, '#b4272b', SANS, 800); text(g, 'DI SCARICO', w / 2, 86, 27, '#b4272b', SANS, 800); g.fillStyle = '#2861a8'; g.beginPath(); g.arc(w / 2, 152, 34, 0, 7); g.fill(); text(g, '!', w / 2, 152, 46, '#fff', SANS, 800); text(g, 'R.B. 18/12/2024', w / 2, 218, 16, '#444', SANS, 600); }],
    plaque1: plaque('1'), plaque3: plaque('3'), plaque5: plaque('5'), plaque7: plaque('7'), plaque9: plaque('9'), plaque10: plaque('10'), plaque11: plaque('11'), plaque12: plaque('12'), plaque14: plaque('14'), plaque16: plaque('16'),
    roadBrenta: [640, 170, null, (g, w, h) => { g.clearRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.rotate(0); text(g, 'Via Brenta', 0, 0, 108, '#ecebe4e6', SANS, 700, w - 30); g.restore(); }],
    roadArno: [540, 170, null, (g, w, h) => { g.clearRect(0, 0, w, h); text(g, 'Via Arno', w / 2, h / 2, 108, '#ecebe4e6', SANS, 700, w - 30); }],
    bikeSymbol: [140, 140, null, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#dfe8f2d6'; g.lineWidth = 8; g.beginPath(); g.arc(40, 96, 24, 0, 7); g.stroke(); g.beginPath(); g.arc(100, 96, 24, 0, 7); g.stroke(); g.beginPath(); g.moveTo(40, 96); g.lineTo(62, 54); g.lineTo(94, 54); g.lineTo(100, 96); g.moveTo(62, 54); g.lineTo(78, 96); g.lineTo(40, 96); g.stroke(); }],
    homeArt: [180, 140, '#e6d8bd', (g, w, h) => { g.fillStyle = '#9fb3b9'; g.fillRect(12, 12, w - 24, h - 24); g.fillStyle = '#6f8c6a'; g.fillRect(12, 90, w - 24, 38); g.fillStyle = '#d9b65c'; g.beginPath(); g.arc(126, 40, 16, 0, 7); g.fill(); g.strokeStyle = '#3f3428'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); }],
    tv: [180, 110, '#111417', (g, w, h) => { g.fillStyle = '#101316'; g.fillRect(0, 0, w, h); g.fillStyle = '#2d4b6b'; g.fillRect(8, 8, w - 16, h - 16); g.fillStyle = '#c9d8e4'; g.beginPath(); g.arc(w * .62, h * .5, 20, 0, 7); g.fill(); }],
    mealBoard: [240, 170, '#1d2a22', (g, w, h, t) => { text(g, 'OGGI', w / 2, 22, 22, '#f2ead2', SERIF); for (let i = 0; i < 5; i++) { g.fillStyle = '#f2ead2bb'; g.fillRect(20, 48 + i * 22, 100 + (i * 31) % 50, 4); g.fillRect(w - 54, 48 + i * 22, 32, 4); } }],
  }, 3072);
}

// ---- geometry helpers --------------------------------------------------------------
function edgeData(ring, i) {
  const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, c = P.ringCenter(ring);
  let nx = -dz / L, nz = dx / L;                 // one of the two normals; flip so it points away from the centroid
  if (nx * (mx - c[0]) + nz * (mz - c[1]) < 0) { nx = -nx; nz = -nz; }
  const F = frameAt([mx, mz], nx, nz);
  const near = P.nearestStreet(mx, mz), toS = [near.x - mx, near.z - mz], tl = Math.hypot(toS[0], toS[1]) || 1;
  const faceStreet = (toS[0] * nx + toS[1] * nz) / tl;
  return { a, b, L, mx, mz, nx, nz, F, faceStreet, s: near.s, d: near.d };
}
function frontEdges(ring) { return ring.map((_, i) => edgeData(ring, i)).filter(e => e.L > 1.2 && e.faceStreet > .18 && e.d < 25).sort((a, b) => b.L * b.faceStreet - a.L * a.faceStreet); }
function bestFront(ring) { const list = frontEdges(ring); return list[0] || edgeData(ring, 0); }

function wallWithOpenings(b, e, H, color, openings = [], kind = 'wall', thick = .26, yBase = -.8) {
  const L = e.L, x0 = -L / 2, x1 = L / 2;
  const cuts = openings.map(o => ({ x0: Math.max(x0, o.x - o.w / 2), x1: Math.min(x1, o.x + o.w / 2), y0: o.y0 ?? 0, y1: o.y1 ?? 2.4 })).filter(o => o.x1 > o.x0 + .02);
  const xs = [...new Set([x0, x1, ...cuts.flatMap(o => [o.x0, o.x1])])].sort((p, q) => p - q);
  b.at(e.F.x, e.F.z, e.F.yaw, () => {
    for (let i = 1; i < xs.length; i++) {
      const a = xs[i - 1], c = xs[i], mid = (a + c) / 2; if (c - a < .02) continue;
      const through = cuts.filter(o => o.x0 < mid && o.x1 > mid).sort((p, q) => p.y0 - q.y0);
      let y = yBase;
      for (const o of through) {
        if (o.y0 > y + .02) b.box(c - a, o.y0 - y, thick, mid, (o.y0 + y) / 2, 0, color, 0, 0, 0, kind);
        y = Math.max(y, o.y1);
      }
      if (H > y + .02) b.box(c - a, H - y, thick, mid, (y + H) / 2, 0, color, 0, 0, 0, kind);
    }
  }, 0);
  // NOTE: b.at applies the y offset to its children; boxes already use world-height y, so stack with 0
}

function cardOn(b, e, card, w, h, x, y, z = .145) { b.at(e.F.x, e.F.z, e.F.yaw, () => { b.card(card, w, h, x, y, z); }, 0); }
function boxOn(b, e, w, h, d, x, y, z, color, kind = 'solid') { if (kind === 'wall') z -= .06; b.at(e.F.x, e.F.z, e.F.yaw, () => { b.box(w, h, d, x, y, z, color, 0, 0, 0, kind); }, 0); }

function windowGrid(b, e, H, floors, baseH, opts = {}) {
  const L = e.L, bays = Math.max(1, Math.round((L - .8) / (opts.bay ?? 2.5))), bw = (L - .8) / bays;
  const fh = (H - baseH) / Math.max(1, floors - 1);
  for (let f = 1; f < floors; f++) {
    const y = baseH + (f - 1) * fh + fh * .46;
    for (let k = 0; k < bays; k++) {
      if (opts.skip && opts.skip(k, f)) continue;
      const x = -L / 2 + .4 + bw * (k + .5);
      const card = opts.card ? opts.card(k, f) : ['winGreen', 'winBrown', 'winGrey', 'winWhite'][Math.floor(hash(k, f, L) * 4)];
      cardOn(b, e, card, opts.ww ?? 1.02, opts.wh ?? 1.48, x, y, .15);
      boxOn(b, e, 1.2, .07, .2, x, y - (opts.wh ?? 1.48) / 2 - .06, .11, opts.trim ?? '#d7cdb9');
    }
  }
  // ground floor windows where requested
  if (opts.ground) for (let k = 0; k < bays; k++) {
    if (opts.groundSkip && opts.groundSkip(k)) continue;
    const x = -L / 2 + .4 + bw * (k + .5), card = (opts.groundCard || ['winGreenBars', 'winBrownBars', 'winGreyBars'])[k % (opts.groundCard ? opts.groundCard.length : 3)];
    cardOn(b, e, card, .9, 1.25, x, 1.9, .15);
  }
}

function railing(b, e, x, y, z, width, depth, color = '#4d4f52', slab = '#d4cbb9') {
  // slab + top rail + end bars + vertical bars; local frame is the facade frame (+z outward)
  boxOn(b, e, width + .2, .14, depth + .15, x, y - .12, depth / 2, slab, 'solid');
  const zOut = depth + .02;
  boxOn(b, e, width + .12, .055, .055, x, y + .9, zOut, color);
  for (const s of [-1, 1]) boxOn(b, e, .045, .95, .045, x + s * (width / 2), y + .44, zOut, color);
  const n = Math.max(3, Math.round(width / .22));
  for (let i = 1; i < n; i++) boxOn(b, e, .022, .88, .022, x - width / 2 + width * i / n, y + .44, zOut, color);
  for (const s of [-1, 1]) boxOn(b, e, .03, .6, .03, x + s * width / 2, y + .34, zOut - .12, color);
}

function balconyStack(b, e, x, floors, H, baseH, width = 3.4, depth = 1.05, color = '#4c4e51', slab = '#d7cebc', glass = false) {
  const fh = (H - baseH) / Math.max(1, floors - 1);
  for (let f = 1; f < floors; f++) {
    const y = baseH + (f - 1) * fh + 1.0;
    railing(b, e, x, y, 0, width, depth, color, slab);
    if (glass) boxOn(b, e, width - .1, .82, .035, x, y + .42, depth + .01, '#9fb9b0');
  }
}

function awning(b, e, x, y, width, colorA = '#7d5a3e', colorB = '#d7c8a7', depth = .9) {
  for (let i = 0; i < 6; i++) boxOn(b, e, width / 6, .045, depth, x - width / 2 + width * (i + .5) / 6, y - .14 - .015 * i, depth / 2 + .15, i % 2 ? colorA : colorB);
  for (let i = 0; i < 6; i++) boxOn(b, e, width / 6, .2, .03, x - width / 2 + width * (i + .5) / 6, y - .42, depth + .15, i % 2 ? colorA : colorB);
}

function roofFor(b, ring, H, color, pitched = 1.6) {
  const c = P.ringCenter(ring), n = ring.length, pos = [], nor = [], idx = [];
  const tri = (a, c2, d) => { let A = a, B = c2, C = d; const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]; let N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; if (N[1] < 0) { [B, C] = [C, B]; N = [-N[0], -N[1], -N[2]]; } const l = Math.hypot(...N) || 1, k = pos.length / 3; for (const p of [A, B, C]) { pos.push(p[0], p[1], p[2]); nor.push(N[0] / l, N[1] / l, N[2] / l); } idx.push(k, k + 1, k + 2); };
  const quad = (a, c2, d, e) => { tri(a, c2, d); tri(a, d, e); };
  if (n === 4) {
    // hipped roof with a ridge along the longer pair of sides, as on the condominiums
    const L = i => Math.hypot(ring[(i + 1) % 4][0] - ring[i][0], ring[(i + 1) % 4][1] - ring[i][1]);
    const s0 = L(0) + L(2) >= L(1) + L(3) ? 0 : 1, p = [0, 1, 2, 3].map(i => ring[(i + s0) % 4]);
    const len = (L(s0) + L((s0 + 2) % 4)) / 2, wid = (L((s0 + 1) % 4) + L((s0 + 3) % 4)) / 2, y = H + Math.min(wid * .36, pitched);
    const k = Math.min(.4, wid * .42 / Math.max(1, len));
    const m0 = [(p[3][0] + p[0][0]) / 2, (p[3][1] + p[0][1]) / 2], m1 = [(p[1][0] + p[2][0]) / 2, (p[1][1] + p[2][1]) / 2];
    const r0 = [m0[0] + (m1[0] - m0[0]) * k, y, m0[1] + (m1[1] - m0[1]) * k], r1 = [m1[0] + (m0[0] - m1[0]) * k, y, m1[1] + (m0[1] - m1[1]) * k];
    const e = p.map(q => [q[0], H, q[1]]);
    quad(e[0], e[1], r1, r0); tri(e[1], e[2], r1); quad(e[2], e[3], r0, r1); tri(e[3], e[0], r0);
  } else {
    const apex = [c[0], H + pitched, c[1]];
    for (let i = 0; i < n; i++) { const a = ring[i], d = ring[(i + 1) % n]; tri([a[0], H, a[1]], [d[0], H, d[1]], apex); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  b.shape(g, 0, 0, 0, color);
  // eaves soffit
  for (let i = 0; i < n; i++) { const a = ring[i], d = ring[(i + 1) % n], L = Math.hypot(d[0] - a[0], d[1] - a[1]); if (L < .4) continue; const mx = (a[0] + d[0]) / 2, mz = (a[1] + d[1]) / 2, tx = (d[0] - a[0]) / L, tz = (d[1] - a[1]) / L; let nx = -tz, nz = tx; if (nx * (mx - c[0]) + nz * (mz - c[1]) < 0) { nx = -nx; nz = -nz; } b.box(L + .22, .18, .42, mx + nx * .07, H - .02, mz + nz * .07, '#d8cebb', Math.atan2(nx, nz)); }
}

// property fence + gate along the street; collisions along the line, with the open gate of civico 3 left passable
function addFence(FB, SB, ctx, f, atlas, specs, wallsOut, postsOut) {
  const { s0, s1, d, kind, h, gate } = f;
  const iron = kind === 'ironBlack' ? '#232526' : kind === 'ironGrey' ? '#888c8e' : '#e4e3de';
  const gs = gate?.s, gw = gate?.w ?? 0, g0 = gs !== undefined ? gs - gw / 2 : Infinity, g1 = gs !== undefined ? gs + gw / 2 : -Infinity;
  const step = 2.15, pts = [];
  for (let s = s0; s < s1 - .05; s = Math.min(s1, s + step)) pts.push(s);
  pts.push(s1);
  // one loose panel for each piece of fence; a gate is left out of its panels when open
  const panel = (sA, sB, { gateLeaf = false } = {}) => {
    const A = P.atSD(sA, d), B = P.atSD(sB, d), L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (L < .08) return;
    const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L, ry = Math.atan2(-tz, tx);
    const H = kind === 'ivyWall' ? h : kind === 'whiteFence' ? (f.wall || 2.1) : kind === 'lowWall' ? 1.36 : 1.7;
    FB.at(mx, mz, ry, () => {
      if (gateLeaf) {
        const gc = gate?.green ? '#2f5a39' : kind === 'whitePicket' || kind === 'whiteFence' ? '#e1e0da' : '#7d8184';
        FB.box(L, .05, .05, 0, 1.42, 0, gc); FB.box(L, .05, .05, 0, .52, 0, gc);
        for (let x = -L / 2 + .08; x <= L / 2 - .05; x += .15) FB.box(.024, 1.0, .024, x, .97, 0, gc);
      } else if (kind === 'ivyWall') {
        FB.box(L, h, .28, 0, h / 2, 0, '#b7aa94', 0, 0, 0, 'wall');
        FB.card('ivy', L + .04, h + .12, 0, h / 2 + .04, .16);
        FB.card('ivy', L + .04, h + .12, 0, h / 2 + .04, -.16, Math.PI);
        const n = Math.max(1, Math.round(L / .7));
        for (let k = 0; k < n; k++) { const x = -L / 2 + (k + .5) * L / n; FB.ball(.36 + hash(k, sA) * .14, x, h + .05, (hash(k, sB) - .5) * .18, k % 2 ? '#3d6b35' : '#487a3c'); }
      } else if (kind === 'meshGreen') {
        FB.box(L, .42, .30, 0, .21, 0, '#b9b2a3', 0, 0, 0, 'wall');
        FB.card('meshGreen', L, 1.05, 0, .98, 0, 0, 0, 'print');
        FB.card('meshGreen', L, 1.05, 0, .98, 0, Math.PI, 0, 'print');
        FB.box(L + .02, .045, .045, 0, 1.53, 0, '#3d6b4a'); FB.box(.055, 1.25, .055, -L / 2 + .03, .84, 0, '#b7b2a3'); FB.box(.055, 1.25, .055, L / 2 - .03, .84, 0, '#b7b2a3');
      } else if (kind === 'lowWall') {
        FB.box(L, .62, .28, 0, .31, 0, '#c4bfb0', 0, 0, 0, 'wall');
        FB.box(L, .045, .045, 0, 1.32, 0, '#777c80');
        for (let x = -L / 2 + .08; x <= L / 2 - .04; x += .28) FB.box(.028, .7, .028, x, .97, 0, '#777c80');
      } else if (kind === 'whiteFence' && f.wall && (sA < s0 + 4.6 || sA > s1 - 8.5)) {
        const wh = f.wall ?? 2.1;
        FB.box(L, wh, .25, 0, wh / 2, 0, '#d9d6cd', 0, 0, 0, 'wall'); FB.box(L + .04, .08, .3, 0, wh, 0, '#c4c0b5');
      } else {
        const base = kind === 'ironBlack' ? .30 : kind === 'ironGrey' ? .34 : kind === 'whiteFence' ? .10 : .10;
        const railH = kind === 'ironBlack' ? 1.48 : kind === 'ironGrey' ? 1.66 : kind === 'whitePicket' ? 1.38 : 1.4;
        if (kind !== 'whitePicket' && kind !== 'whiteFence') FB.box(L + .01, base, .30, 0, base / 2, 0, '#c4bfb0', 0, 0, 0, 'wall');
        FB.box(L, .05, .05, 0, base + railH, 0, kind === 'ironBlack' ? '#252727' : kind === 'ironGrey' ? '#85898b' : '#e2e0da');
        FB.box(L, .045, .045, 0, base + .12, 0, kind === 'ironBlack' ? '#252727' : kind === 'ironGrey' ? '#85898b' : '#e2e0da');
        const gap = kind === 'whitePicket' ? .16 : kind === 'ironBlack' ? .135 : .145;
        for (let x = -L / 2 + .05; x <= L / 2 - .03; x += gap) FB.box(.025, railH - .12, .025, x, base + .12 + (railH - .12) / 2, 0, kind === 'ironBlack' ? '#252727' : kind === 'ironGrey' ? '#85898b' : '#e2e0da');
      }
    }, 0);
    const spec = { at: [mx, mz], y: [.02, H + .5], half: [L / 2 + .12, .42], yaw: ry, mass: kind === 'ivyWall' ? 220 : kind === 'lowWall' ? 160 : kind === 'whiteFence' ? 180 : 95, walls: false, brentaFence: true,
      onMove() { if (spec.wall) spec.wall.off = true; }, onReset() { if (spec.wall) spec.wall.off = false; } };
    const wall = ctx.geo.addWall(A, B, 0, null);
    spec.wall = wall;
    specs.push(spec); wallsOut.push(spec);
  };
  // segments, split exactly at the gate
  const spans = gate ? [[s0, Math.max(s0, g0)], [Math.min(s1, g1), s1]] : [[s0, s1]];
  for (const [a0, a1] of spans) {
    if (a1 - a0 < .08) continue;
    let cur = a0;
    for (const s of pts) { if (s <= a0 + .08 || s >= a1 - .08) continue; panel(cur, s); cur = s; }
    if (a1 - cur > .08) panel(cur, a1);
  }
  if (gate) {
    const p = P.pointAt(gs), A = P.atSD(g0, d), B = P.atSD(g1, d), ry = Math.atan2(-p.nx, -p.nz);
    // static masonry pillars and ceramic plaque
    if (gate.pillars || gw > 1.2) for (const q of [A, B]) {
      SB.box(.42, gate.plaque ? 2.05 : 1.8, .42, q[0], .92, q[1], gate.green ? '#c7a17d' : '#cfa172', -ry);
      SB.box(.48, .1, .48, q[0], 1.9, q[1], '#b9b1a0', -ry);
      const post = ctx.geo.addPost(q[0], q[1], .26); postsOut.push(post);
    }
    if (gate.plaque) {
      const pl = { '5': 'plaque5', '7': 'plaque7', '9': 'plaque9', '14': 'plaque14', '16': 'plaque16', '11': 'plaque11', '3': 'plaque3' }[gate.plaque];
      if (pl) SB.at(A[0] + p.nx * .22, A[1] + p.nz * .22, Math.atan2(-p.nx, -p.nz), () => SB.card(pl, .26, .18, 0, 1.55, .225), 0);
    }
    if (gate.open) {
      // gate leaf swung inward against the garden side of the fence
      const hinge = P.atSD(g0, d), len = gw * .96, inx = p.nx * .16, inz = p.nz * .16, ltx = p.tx * .98 + inx, ltz = p.tz * .98 + inz;
      const lL = Math.hypot(ltx, ltz), end = [hinge[0] + ltx / lL * len, hinge[1] + ltz / lL * len];
      const mx = (hinge[0] + end[0]) / 2, mz = (hinge[1] + end[1]) / 2, tx = (end[0] - hinge[0]) / len, tz = (end[1] - hinge[1]) / len, lry = Math.atan2(-tz, tx);
      FB.at(mx, mz, lry, () => {
        FB.box(len, .045, .045, 0, 1.42, 0, '#2f5a39'); FB.box(len, .045, .045, 0, .5, 0, '#2f5a39');
        for (let x = -len / 2 + .08; x <= len / 2 - .05; x += .15) FB.box(.022, 1.02, .022, x, .96, 0, '#2f5a39');
      }, 0);
      const sp = { at: [mx, mz], y: [.02, 1.7], half: [len / 2 + .1, .35], yaw: lry, mass: 80, walls: false, brentaFence: true,
        onMove() { if (sp.wall) sp.wall.off = true; }, onReset() { if (sp.wall) sp.wall.off = false; } };
      sp.wall = ctx.geo.addWall(hinge, end, 0, null); specs.push(sp); wallsOut.push(sp);
    } else {
      // closed gate: bars as part of a physical panel (slightly heavier), collision as well
      panel(g0, g1, { gateLeaf: true });
    }
  }
}

// ---- building shells -----------------------------------------------------------------
function buildShell(BUILD, atlas) {
  const out = [], records = [];
  for (const bd of P.BUILDINGS) {
    const b = builder(atlas);
    const ring = bd.ring, edges = ring.map((_, i) => edgeData(ring, i)), fe = frontEdges(ring);
    const H = bd.h, floors = bd.floors, baseH = bd.baseH || 3.3;
    const venue = bd.venue ? venueFrame(bd) : null;
    // all walls, with a true opening for a walk-in place's door
    edges.forEach((e, i) => {
      const isVenueEdge = venue && venue.edgeIndex === i;
      const openings = isVenueEdge ? [{ x: venue.doorLocal, w: venue.doorW, y0: 0, y1: venue.doorH }] : [];
      const wallCol = (bd.style === 'pam' && i === (venue?.edgeIndex ?? -1)) ? bd.wall : bd.wall;
      wallWithOpenings(b, e, H, wallCol, openings, 'wall');
      // base / plinth, left open at a walk-in door
      if (bd.style !== 'pam' && bd.style !== 'c3') {
        if (isVenueEdge) {
          const dx = venue.doorLocal, dw = venue.doorW + .08, lw = (dx - dw / 2) + e.L / 2, rw = e.L / 2 - (dx + dw / 2);
          if (lw > .02) boxOn(b, e, lw, .55, .27, -e.L / 2 + lw / 2, .22, 0, bd.plinth, 'solid');
          if (rw > .02) boxOn(b, e, rw, .55, .27, e.L / 2 - rw / 2, .22, 0, bd.plinth, 'solid');
        } else boxOn(b, e, e.L + .04, .55, .27, 0, .22, 0, bd.plinth, 'solid');
      }
    });
    // roof
    roofFor(b, ring, H, bd.roof, bd.style === 'c10' || bd.style === 'c14' || bd.style === 'c16' || bd.style === 'c11' || bd.style === 'c270' ? .8 : 1.6);

    // facade detail per style
    if (bd.style === 'c1') {
      const e = fe[0], L = e.L;
      windowGrid(b, e, H, floors, baseH, { bay: 2.7, card: (k) => k % 3 === 0 ? 'winGreenBars' : k % 3 === 1 ? 'winBlue' : 'winGreyBars' });
      // ground floor pale stone cladding + shop units
      boxOn(b, e, L, baseH, .3, 0, baseH / 2, .01, '#d8cdb8', 'wall');
      boxOn(b, e, L + .06, .16, .36, 0, baseH + .04, .02, '#5b5c5d');
      const xs = [-L / 2 + 1.3, -L / 2 + 3.6, -L / 2 + 6.2, -L / 2 + 9.0, -L / 2 + 11.9, -L / 2 + 15.4, L / 2 - 1.2];
      cardOn(b, e, 'shutterGrey', 2.1, 2.45, xs[0], 1.45);
      cardOn(b, e, 'doorDark', 1.45, 2.5, xs[1], 1.35); cardOn(b, e, 'parisinaGlass', 1.8, 2.25, xs[2] - .35, 1.6); cardOn(b, e, 'parisinaBlind', 1.3, 2.25, xs[2] + 1.25, 1.6);
      cardOn(b, e, 'doorBrown', 1.35, 2.45, xs[3], 1.32); cardOn(b, e, 'pariginaDark', 2.7, 2.15, xs[4] + .5, 1.62);
      cardOn(b, e, 'shutterGrey', 2.1, 2.45, xs[5], 1.45);
      // balconies: two stacked stacks
      balconyStack(b, e, -L / 2 + 5.3, floors, H, baseH, 4.6, 1.15, '#50555a', '#d8d1c1'); balconyStack(b, e, L / 2 - 4.6, floors, H, baseH, 3.3, .95, '#50555a', '#d8d1c1');
      // AC units, plaques
      for (const [x, y] of [[-L / 2 + 2.1, 3.05], [L / 2 - 2.1, 3.4], [-L / 2 + 8.2, 4.25]]) boxOn(b, e, .52, .34, .22, x, y, .25, '#d8d6d0');
      cardOn(b, e, 'plaque1', .24, .17, -L / 2 + 4.7, 2.35, .17);
      cardOn(b, e, 'tagA', 1.0, .5, -L / 2 + 2.4, 1.0, .17);
    } else if (bd.style === 'c3') {
      // Civico 3: large four-storey condominium rebuilt from the July 2026 Street View and Google Maps satellite view.
      // Orange plaster, pale pebbled skirt, central glazed door in a recessed frame, three stacked balconies on the left
      // two bays (white/green railings, reed screen, drying rack), brown-shuttered windows on the right, striped awning,
      // tarp shelter at the right end, terracotta hip roof with solar panels; big cedar in the garden (added separately).
      const e = fe[0], L = e.L, dx = venue ? venue.doorLocal : 0, dw = venue ? venue.doorW : 1.3, dh = venue ? venue.doorH : 2.5;
      const wallCol = '#ca8a52', skirt = 1.08, trim = '#e3d7c2';
      // pale pebbled skirt with horizontal top edge, split around the door
      const skirtBox = (x0, x1) => { if (x1 - x0 < .03) return; const w = x1 - x0; boxOn(b, e, w, skirt, .3, (x0 + x1) / 2, skirt / 2, .01, '#b9ae9b', 'wall'); const n = Math.max(1, Math.round(w / 1.6)); for (let i = 0; i < n; i++) cardOn(b, e, 'stoneBase', w / n + .02, skirt, x0 + (i + .5) * w / n, skirt / 2, .066); };
      if (dx - dw / 2 > -L / 2) skirtBox(-L / 2, dx - dw / 2 - .04);
      if (L / 2 > dx + dw / 2) skirtBox(dx + dw / 2 + .04, L / 2);
      boxOn(b, e, L + .05, .12, .34, 0, skirt + .02, .02, trim);
      // door surround (the door itself is the walk-in venue's open glass door)
      boxOn(b, e, .16, dh + .2, .32, dx - dw / 2 - .09, (dh + .2) / 2, .02, '#3a3b3c');
      boxOn(b, e, .16, dh + .2, .32, dx + dw / 2 + .09, (dh + .2) / 2, .02, '#3a3b3c');
      boxOn(b, e, dw + .34, .18, .34, dx, dh + .12, .02, '#3a3b3c');
      boxOn(b, e, dw + .4, .18, .44, dx, .09, .08, '#b8ae9c');
      boxOn(b, e, .28, .08, .28, dx + dw / 2 + .42, 2.25, .2, '#d8d4c9', 'solid');
      cardOn(b, e, 'plaque3', .25, .18, dx - dw / 2 - .42, 1.95, .17);
      boxOn(b, e, .16, .24, .06, dx - dw / 2 - .42, 2.28, .16, '#c8c4ba');
      boxOn(b, e, .22, .12, .14, dx, dh + .34, .19, '#6a6964'); boxOn(b, e, .14, .05, .08, dx, dh + .28, .26, '#fff1c8', 'glow');
      // ground-floor windows: barred windows left, between awning and door, and to the right of the door
      for (const x of [-10.25, -4.25, 2.55, 5.35]) cardOn(b, e, 'winBrownBars', 1.06, 1.38, x, 1.95, .16);
      // awning over the left terrace (striped brown / cream)
      awning(b, e, -7.35, 2.96, 4.0, '#74553b', '#d8c7a5', 1.15);
      // small bits under the awning: table, crates, potted plants
      boxOn(b, e, 1.1, .04, .7, -7.2, .78, .95, '#8a6a48'); for (const [lx, lz] of [[-7.65, .68], [-6.75, .68], [-7.65, 1.22], [-6.75, 1.22]]) boxOn(b, e, .05, .76, .05, lx, .39, lz, '#4b4b4c');
      boxOn(b, e, .5, .42, .45, -9.0, .21, .7, '#7c6a54'); boxOn(b, e, .45, .36, .4, -9.55, .18, .8, '#8a7760');
      for (const [x, z, c] of [[-5.65, .75, '#d08c3a'], [-10.9, .7, '#4e7a3c'], [-3.3, .62, '#b5513d']]) { boxOn(b, e, .26, .3, .26, x, .15, z, '#a8513a'); boxOn(b, e, .38, .42, .34, x, .52, z, c); }
      // right terrace: low tarp canopy / shelter, tarp side drops and clutter
      boxOn(b, e, 3.9, .12, 2.0, 10.05, 2.55, 1.0, '#6e5037');
      boxOn(b, e, 3.92, .16, .05, 10.05, 2.34, 2.0, '#d6c7ad'); boxOn(b, e, .05, 1.55, .05, 8.2, 1.55, 1.85, '#7a756c'); boxOn(b, e, .05, 1.55, .05, 11.9, 1.55, 1.85, '#7a756c');
      boxOn(b, e, .85, 1.35, .06, 8.55, 1.55, 1.9, '#e3ddd0'); boxOn(b, e, 1.0, 1.45, .06, 11.4, 1.5, 1.9, '#d9d2c4');
      boxOn(b, e, 1.2, .65, .55, 10.1, .32, 1.1, '#7e7668'); boxOn(b, e, .8, .45, .5, 9.4, .22, 1.2, '#8d8373'); boxOn(b, e, .55, .85, .55, 11.0, .42, 1.15, '#9c9588');
      // upper floors: windows and three stacked balconies
      const fh = (H - baseH) / Math.max(1, floors - 1);
      for (let f = 1; f < floors; f++) {
        const yb = baseH + (f - 1) * fh;
        // windows on the right side and far left, mostly closed brown shutters
        for (const x of [4.25, 7.25, -10.25]) cardOn(b, e, (f === 2 && x === 7.25) ? 'winRollWhite' : 'winBrown', 1.02, 1.5, x, yb + fh * .5, .16);
        // balcony doors/windows behind the balcony stack
        for (const x of [-5.7, -2.3, .35]) cardOn(b, e, f === 1 && x < -4 ? 'winBrown' : 'winBrown', 1.12, 2.0, x, yb + fh * .47, .16);
        // stacked balcony: slab, brackets, railings with white panels, screens
        const bc = -3.65, bw = 9.1, bd = 1.32, by = yb + .98;
        boxOn(b, e, bw + .2, .16, bd + .12, bc, by - .12, bd / 2, '#d8cfbe');
        boxOn(b, e, bw + .1, .055, .055, bc, by + .95, bd + .02, '#4f555b');
        const bars = Math.round(bw / .24);
        for (let k = 0; k <= bars; k++) boxOn(b, e, .022, .92, .022, bc - bw / 2 + bw * k / bars, by + .47, bd + .02, '#4f555b');
        for (const x of [bc - bw / 2, bc, bc + bw / 2]) boxOn(b, e, .06, 1.02, .06, x, by + .5, bd + .02, '#4f555b');
        // outer white parapet panels (some missing)
        if (!(f === 1 && false)) { for (const [x0, x1] of f === 1 ? [[bc - bw / 2 + .1, bc - 1.6]] : [[bc - bw / 2 + .1, bc - 1.0], [bc + 1.2, bc + bw / 2 - .1]]) boxOn(b, e, x1 - x0, .48, .045, (x0 + x1) / 2, by + .17, bd + .03, '#ece7dc'); }
        // side railings
        for (const s of [-1, 1]) for (let k = 1; k <= 4; k++) boxOn(b, e, .025, .9, .025, bc + s * bw / 2, by + .45, bd * k / 5, '#4f555b');
        if (f === 1) {
          // reed privacy screen on the right half, green tarp on the left
          cardOn(b, e, 'reed', 3.8, 1.55, bc + 1.35, by + .85, bd - .04);
        }
        if (f === 1) boxOn(b, e, 1.35, 1.05, .04, bc - 2.6, by + .6, bd - .01, '#3f7e49');
        if (f === 2) { // drying rack and white cloth on the second balcony
          boxOn(b, e, .95, .03, .5, bc + 3.0, by + .52, bd - .35, '#d9d5cb'); for (const s of [-1, 1]) boxOn(b, e, .03, .95, .03, bc + 3.0 + s * .45, by + .55, bd - .35, '#c9c6be');
          boxOn(b, e, 1.3, .75, .03, bc - 2.5, by + .62, bd - .02, '#e6e2d8');
        }
        // flower pots, AC units, small clutter
        if (f === 1) { boxOn(b, e, .5, .34, .22, bc - 2.0, by + 1.3, bd + .1, '#dedcd5'); boxOn(b, e, .48, .32, .24, 1.3, yb + 2.55, .25, '#dedcd5'); }
        if (f === 2) { boxOn(b, e, .48, .34, .24, -1.1, by + 1.35, .28, '#dedcd5'); boxOn(b, e, .26, .24, .24, bc + 3.6, by + 1.06, bd - .15, '#b85c3c'); boxOn(b, e, .32, .26, .3, bc + 3.25, by + 1.07, bd - .15, '#4e7a3c'); }
        if (f === 3) { boxOn(b, e, .7, .55, .03, bc + 3.2, by + .65, bd - .02, '#e3ded4'); boxOn(b, e, .22, .22, .22, bc - 3.4, by + 1.06, bd - .15, '#7a4f34'); }
      }
      // downpipes and small technical bits
      boxOn(b, e, .07, H - .5, .1, 8.15, H / 2 + .2, .18, '#7a6a58'); boxOn(b, e, .07, H - .5, .1, -L / 2 + .35, H / 2 + .2, .18, '#7a6a58');
      boxOn(b, e, .05, 2.4, .05, 6.05, 2.2, .18, '#2e2e2e');
      // roof: solar panel array on the front slope and two chimney stacks (visible from the map)
      b.at(e.F.x, e.F.z, e.F.yaw, () => {
        for (let i = 0; i < 3; i++) b.box(1.55, .07, 2.0, -1.9 + i * 1.75, H + .62, -2.6, '#16253d', 0, 0, .2);
        b.box(3.2, 1.0, .55, 7.2, H + 1.55, -3.4, '#b7a28c'); b.box(3.35, .14, .68, 7.2, H + 2.08, -3.4, '#9a7b64');
        b.box(.55, 1.2, .55, -7.4, H + 1.35, -3.1, '#b7a28c'); b.box(.68, .12, .68, -7.4, H + 1.98, -3.1, '#9a7b64');
      }, 0);

    } else if (bd.style === 'pam') {
      // long Brenta wall: dark brick base + ribbed copper panels + pale soffit
      const e1 = fe.find(e => e.L > 20) || fe[0];
      boxOn(b, e1, e1.L, baseH, .32, 0, baseH / 2, .01, '#3d4450', 'wall');
      // horizontal brick courses suggestion
      for (let y = .35; y < baseH; y += .28) boxOn(b, e1, e1.L + .02, .025, .335, 0, y, .01, '#596273');
      boxOn(b, e1, e1.L + .12, 2.0, .5, 0, baseH + 1.0, .06, '#a76f56', 'solid');
      for (let y = baseH + .1; y < baseH + 2.0; y += .22) boxOn(b, e1, e1.L + .15, .035, .52, 0, y, .06, '#8e5b45');
      boxOn(b, e1, e1.L + .3, .24, 1.05, 0, baseH + 2.12, .18, '#d3cbb8', 'solid');
      for (let x = -e1.L / 2 + 2; x < e1.L / 2; x += 4.2) boxOn(b, e1, .22, .035, .06, x, baseH + 1.985, .62, '#fff1cb', 'solid');
      // yellow gas pipe + utility boxes + sign at service corner
      boxOn(b, e1, .09, 3.0, .12, e1.L / 2 - 5.1, 1.55, .35, '#d9a92e');
      boxOn(b, e1, .42, .95, .3, e1.L / 2 - 6.2, .62, .33, '#8d9398'); boxOn(b, e1, .55, 1.05, .32, e1.L / 2 - 4.5, .68, .34, '#898f94');
      cardOn(b, e1, 'tagB', .75, .32, e1.L / 2 - 6.2, 1.04, .49); cardOn(b, e1, 'tagA', .65, .3, e1.L / 2 - 4.5, .78, .5);
      cardOn(b, e1, 'divieto', .5, .64, e1.L / 2 - 3.7, 1.75, .3);
      // other sides: plain low pale cladding
      for (let i = 0; i < edges.length; i++) if (edges[i] !== e1) { const e = edges[i]; boxOn(b, e, e.L, 2.0, .4, 0, baseH + 1.0, .05, '#b28a76', 'solid'); }
      if (venue) drawVenueFront(b, venue, 'panSign', 'pSign');
    } else if (bd.style === 'c5') {
      const e = fe[0], L = e.L;
      windowGrid(b, e, H, floors, baseH, { bay: 2.5, card: () => 'winBrown' });
      boxOn(b, e, L + .06, .13, .32, 0, baseH + .03, .01, '#e6dcc4'); boxOn(b, e, L, baseH, .28, 0, baseH / 2, .01, '#ecd09a', 'wall');
      cardOn(b, e, 'doorWood', 1.35, 2.45, -L / 2 + 3.1, 1.32); cardOn(b, e, 'winBrownBars', 1.0, 1.3, L / 2 - 2.4, 1.85); cardOn(b, e, 'plaque5', .23, .17, -L / 2 + 4.3, 2.1, .17);
    } else if (bd.style === 'c7') {
      const e = fe[0], L = e.L;
      // ground yellow, upper brick
      boxOn(b, e, L + .02, baseH, .3, 0, baseH / 2, .01, '#e7d7a6', 'wall');
      boxOn(b, e, L + .02, H - baseH, .3, 0, baseH + (H - baseH) / 2, .01, '#a96448', 'wall');
      cardOn(b, e, 'doorWood', 1.3, 2.4, -L / 2 + 2.6, 1.3); cardOn(b, e, 'winBrownBars', 1.0, 1.3, L / 2 - 2.4, 1.85);
      windowGrid(b, e, H, floors + 1, baseH, { bay: 2.7, card: () => 'winBrown' });
      boxOn(b, e, L + .08, .12, .32, 0, baseH, .01, '#e6d7bd');
    } else if (bd.style === 'c9') {
      const e = fe[0], L = e.L;
      boxOn(b, e, L + .02, baseH, .3, 0, baseH / 2, .01, '#e4ca8f', 'wall');
      boxOn(b, e, L + .02, H - baseH, .3, 0, baseH + (H - baseH) / 2, .01, '#b66b45', 'wall');
      boxOn(b, e, L + .06, .14, .34, 0, baseH, .01, '#e2d4b7'); boxOn(b, e, L + .06, .12, .34, 0, H - .18, .01, '#e2d4b7');
      windowGrid(b, e, H, floors, baseH, { bay: 2.5, card: () => 'winGrey', groundSkip: () => true });
      cardOn(b, e, 'doorWood', 1.2, 2.3, -L / 2 + 2.2, 1.25); cardOn(b, e, 'winGreenBars', 1.0, 1.25, L / 2 - 2.0, 1.8);
      // two stacked balconies in the middle
      balconyStack(b, e, -.2, floors, H, baseH, 3.4, 1.1, '#c9c0ad', '#e2d8c0');
      cardOn(b, e, 'plaque9', .2, .15, -L / 2 + 3.4, 2.1, .17);
    } else if (bd.style === 'c10') {
      const e = fe.find(x => x.L > 35) || fe[0], L = e.L;
      // long slab block: brick ground floor, white/cream balconies above, vertical terracotta bands
      boxOn(b, e, L + .04, baseH, .34, 0, baseH / 2, .01, '#a8674d', 'wall');
      boxOn(b, e, L + .06, .2, .42, 0, baseH, .04, '#e8e2d4');
      // vertical terracotta strips around stair cores
      for (const x of [-L * .31, L * .31]) boxOn(b, e, 3.0, H - baseH, .04, x, baseH + (H - baseH) / 2, .16, '#b46a4d');
      const fh = (H - baseH) / (floors - 1);
      for (let f = 1; f < floors; f++) {
        const y = baseH + (f - 1) * fh + .88;
        // continuous balcony slab
        boxOn(b, e, L - .4, .18, 1.18, 0, y, .59, '#e9e4d8', 'solid');
        boxOn(b, e, L - .4, .06, .06, 0, y + 1.0, 1.16, '#d8d4c8');
        boxOn(b, e, L - .4, .10, .07, 0, y + .42, 1.17, '#a9c4bd');
        for (let x = -L / 2 + 1.4; x <= L / 2 - 1.2; x += 2.6) boxOn(b, e, .07, 1.0, .08, x, y + .5, 1.16, '#eadfd0');
        // windows behind the balcony every bay
        for (let k = 0; k < Math.floor(L / 2.45); k++) {
          const x = -L / 2 + 1.25 + k * 2.45;
          cardOn(b, e, (k + f) % 3 === 0 ? 'winRollWhite' : (k + f) % 3 === 1 ? 'winGreen' : 'winWhite', 1.72, 2.05, x, y + .85, .2);
        }
      }
      // ground floor: shutters, doors, garage ramp openings
      const cardG = ['shutterBlue', 'shutterGrey', 'garageBlue', 'shutterBlue', 'shutterCream', 'garageBlue', 'shutterGrey', 'shutterBlue'];
      const n = Math.max(5, Math.floor(L / 4.1));
      for (let k = 0; k < n; k++) { const x = -L / 2 + (k + .5) * L / n; if (Math.abs(x) < 2.8) continue; cardOn(b, e, cardG[k % cardG.length], k % 3 === 2 ? 2.4 : 1.75, k % 3 === 2 ? 2.35 : 2.2, x, k % 3 === 2 ? 1.28 : 1.35); }
      cardOn(b, e, 'plaque10', .24, .17, -L / 2 + 8.0, 2.35, .17); cardOn(b, e, 'plaque12', .24, .17, L / 2 - 12.0, 2.35, .17);
      // end walls windows
      for (const e2 of edges) if (e2 !== e && e2.L > 8) windowGrid(b, e2, H, floors, baseH, { bay: 3.2, card: () => 'winRollWhite', groundSkip: () => true });
    } else if (bd.style === 'c14') {
      const e = fe[0], L = e.L;
      windowGrid(b, e, H, floors, baseH, { bay: 2.55, card: (k) => k % 3 === 0 ? 'winRollWhite' : 'winGrey', groundSkip: () => true });
      // white end wall on the southern side
      for (const e2 of edges) if (e2 !== e && e2.L > 7) { boxOn(b, e2, e2.L - .02, H, .28, 0, H / 2, 0, '#e7dfd2', 'wall'); windowGrid(b, e2, H, floors, baseH, { bay: 3.0, card: () => 'winRollWhite', groundSkip: () => true }); }
      balconyStack(b, e, -L * .24, floors, H, baseH, 3.2, 1.0, '#d5cec0', '#dcd3c2');
      balconyStack(b, e, L * .24, floors, H, baseH, 3.2, 1.0, '#d5cec0', '#dcd3c2');
      cardOn(b, e, 'plaque14', .24, .17, L / 2 - 2.4, 2.2, .17);
      boxOn(b, e, L, baseH, .3, 0, baseH / 2 - .2, .01, '#c68668', 'wall');
    } else if (bd.style === 'c16') {
      const e = fe[0], L = e.L;
      windowGrid(b, e, H, floors, baseH, { bay: 2.7, card: () => 'winRollWhite' });
      boxOn(b, e, L, baseH, .28, 0, baseH / 2 - .1, .01, '#d9ccb0', 'wall');
      cardOn(b, e, 'plaque16', .24, .17, -L / 2 + 3.5, 2.2, .17);
    } else if (bd.style === 'c11') {
      // find the long Brenta front and the Via Arno side
      const feAll = frontEdges(ring), e = feAll[0], L = e.L;
      // ground floor pale stone blocks
      boxOn(b, e, L + .02, baseH, .34, 0, baseH / 2, .01, '#c8c1b1', 'wall');
      for (let y = .45; y < baseH; y += .48) boxOn(b, e, L + .04, .028, .36, 0, y, .01, '#a39c8c');
      boxOn(b, e, L + .04, .14, .38, 0, baseH, .02, '#dad3c2');
      // brick upper bands + windows
      for (let f = 1; f < floors; f++) boxOn(b, e, L + .05, .12, .26, 0, baseH + (H - baseH) * f / (floors - 1) - .1, 0, '#d3c6ae');
      windowGrid(b, e, H, floors, baseH, { bay: 2.45, card: (k, f) => (k + f) % 3 ? 'winWhite' : 'winGrey', groundSkip: () => true });
      // Autoscuola front near the south-east end of the Brenta facade, entrance at civico 11
      const sx = L / 2 - 2.9;
      cardOn(b, e, 'autoscuola', 3.4, .62, sx - 1.25, 3.02, .24);
      cardOn(b, e, 'autoscuolaGlass', 2.3, 2.45, sx - 2.1, 1.45, .18);
      cardOn(b, e, 'doorDark', 1.5, 2.55, sx + 1.15, 1.35, .18);
      boxOn(b, e, 2.0, .13, 1.15, sx + 1.15, 2.95, .56, '#646260'); for (const s of [-1, 1]) boxOn(b, e, .06, .55, .06, sx + 1.15 + s * .9, 2.7, .98, '#4a4948');
      for (const [x, y] of [[sx - 3.5, 2.55], [sx - 3.5, 1.95], [sx + 2.2, 2.6]]) boxOn(b, e, .48, .34, .24, x, y, .3, '#dedcd5');
      cardOn(b, e, 'tagC', .55, .26, sx + 1.15 - .98, 1.45, .17);
      cardOn(b, e, 'plaque11', .22, .16, sx + 1.15 + 1.05, 2.05, .17);
      // second sign on the Via Arno side if there is another wide street-facing edge
      const eArno = feAll.find(x => x !== e && x.faceStreet > .25);
      if (eArno) { cardOn(b, eArno, 'autoscuola', 3.2, .58, -eArno.L / 2 + 2.1, 3.0, .22); cardOn(b, eArno, 'autoscuolaGlass', 2.4, 2.4, -eArno.L / 2 + 2.3, 1.45, .17); }
      for (const e2 of edges) if (e2 !== e && e2.L > 4 && e2 !== eArno) windowGrid(b, e2, H, floors, baseH, { bay: 2.6, card: () => 'winWhite', groundSkip: () => true });
    } else if (bd.style === 'c270') {
      const e = fe[0], L = e.L;
      windowGrid(b, e, H, floors, baseH, { bay: 2.6, card: () => 'winRollWhite' });
      balconyStack(b, e, -L * .2, floors, H, baseH, 3.0, .95, '#8f8c82', '#d6cdb8'); balconyStack(b, e, L * .22, floors, H, baseH, 3.0, .95, '#8f8c82', '#d6cdb8');
      if (venue) drawVenueFront(b, venue, 'deliSign', null);
      for (const e2 of edges) if (e2 !== e && e2.L > 6) windowGrid(b, e2, H, floors, baseH, { bay: 3.0, card: () => 'winRollWhite', groundSkip: () => true });
    } else if (bd.style === 'plain') {
      for (const e of edges) { boxOn(b, e, e.L, 2.1, .24, 0, 1.1, .01, bd.id === 'gar' ? '#8e8a82' : bd.wall); }
      if (bd.id === 'gar') { const e = fe[0] || edges[0]; for (let k = 0; k < 2; k++) cardOn(b, e, 'shutterGrey', 2.2, 2.2, -e.L / 2 + 1.5 + k * 2.7, 1.2); }
    }
    // a few window cards on rear/side walls for style buildings that have not drawn them yet
    if (!['pam', 'c10', 'c14', 'c270', 'plain'].includes(bd.style)) for (const e of edges) if (!fe.includes(e) && e.L > 5) windowGrid(b, e, H, Math.min(floors, 4), baseH, { bay: 3.0, card: () => 'winGrey', groundSkip: () => true });
    // finish this building's own builder at its ground height
    const groundH = ctxHeight(bd.center[0], bd.center[1]);
    const record = { p: [ring], h: H, k: ['pam', 'gar', 'c11b'].includes(bd.id) ? (bd.id === 'gar' || bd.id === 'c11b' ? 'plain' : 'retail') : 'house', st: ['pam', 'gar', 'c11b'].includes(bd.id) ? 3 : 1, w: ['0'.repeat(ring.length)] };
    out.push({ b, center: bd.center, groundH, H, ring, bd, record });
    records.push(record);
  }
  return { out, records };
}

let Hfn = () => 0;
const ctxHeight = (x, z) => Hfn(x, z);

// venue frame for a building: edge and local door position
function venueFrame(bd) {
  const ring = bd.ring, edges = ring.map((_, i) => edgeData(ring, i));
  if (bd.venue === 'c3') {
    const fe = frontEdges(ring)[0], idx = edges.indexOf(fe);
    return { id: 'c3', edgeIndex: idx, edge: fe, doorLocal: 0, doorW: 1.3, doorH: 2.5, half: 5.0, depth: 7.0, H: 3.0 };
  }
  // Pam door faces Via Bellaria (north-east); deli door faces Via Alfonsine (south-east)
  const target = bd.venue === 'pam' ? [3502.3, 1972.5] : [3562.5, 2142.0];
  let best = 0, bd2 = 1e9;
  edges.forEach((e, i) => { const d = Math.hypot(e.mx - target[0], e.mz - target[1]); if (e.L > 5 && d < bd2) { bd2 = d; best = i; } });
  const e = edges[best];
  return bd.venue === 'pam'
    ? { id: 'pam', edgeIndex: best, edge: e, doorLocal: -.6, doorW: 2.1, doorH: 2.55, half: 4.2, depth: 8.2, H: 3.45 }
    : { id: 'deli', edgeIndex: best, edge: e, doorLocal: 0, doorW: 1.35, doorH: 2.45, half: 2.4, depth: 4.2, H: 3.1 };
}
function drawVenueFront(b, v, signCard, pCard) {
  const e = v.edge;
  cardOn(b, e, signCard, Math.min(4.4, v.half * 1.6), .72, v.doorLocal, v.H + .55, .22);
  if (pCard) cardOn(b, e, pCard, .5, .62, v.half - .7, 2.6, .22);
}

// build all static geometry and props; returns group + building records + venue specs
export function buildBrenta(ctx, atlas) {
  Hfn = (x, z) => ctx.geo.height?.(x, z) ?? 0;
  const group = new THREE.Group(); group.name = 'brenta-architecture'; ctx.scene.add(group);
  const { out, records } = buildShell(ctx, atlas);
  const houses = [];
  for (const { b, center, groundH, ring, bd, record } of out) {
    const g = new THREE.Group(); g.name = 'brenta-house'; group.add(g);
    b.finish(g, groundH, null);
    // make solid/print meshes cast shadows, prints only receive
    g.children.forEach(m => { m.castShadow = m.material?.type !== 'MeshBasicMaterial' && m.material?.transparent !== true; m.receiveShadow = true; });
    houses.push({ group: g, record, ring, bd });
  }

  // ---- fences, trees, bins, signs, lamps, road markings --------------------------------
  const street = new THREE.Group(); street.name = 'brenta-street'; ctx.scene.add(street);
  const fenceGroup = new THREE.Group(); fenceGroup.name = 'brenta-fences'; ctx.scene.add(fenceGroup);
  const SB = builder(atlas), FB = builder(atlas), fenceSpecs = [], fenceWalls = [], fencePosts = [];
  for (const f of [...P.FENCES]) addFence(FB, SB, ctx, f, atlas, fenceSpecs, fenceWalls, fencePosts);
  // paved path of civico 3 from the open gate straight to the front door
  { const c3 = P.FENCES[0], g = P.atSD(c3.gate.s, c3.d + .45), d = P.atSD(c3.gate.s, 12.05);
    const dx = d[0] - g[0], dz = d[1] - g[1], L = Math.hypot(dx, dz), ry = Math.atan2(dx, dz), n = Math.max(4, Math.round(L / .58));
    for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = g[0] + dx * t, z = g[1] + dz * t; SB.box(1.45, .02, L / n - .035, x, .016, z, i % 2 ? '#c8c1b2' : '#d1cabb', ry); }
  }

  // trees: simple solid crowns with collision posts
  const addTree2 = (t) => {
    const H = t.h, kind = t.kind, trunkCol = kind === 'olive' ? '#746a57' : kind === 'cedar' ? '#5a4634' : '#5d4a36';
    const trunkH = kind === 'pine' ? H * .82 : kind === 'cedar' ? H * .25 : kind === 'cypress' ? H * .35 : H * .42;
    SB.cyl(t.trunk * .75, t.trunk * 1.15, Math.max(2.0, trunkH), t.x, Math.max(2.0, trunkH) / 2, t.z, trunkCol, 8);
    const greens = kind === 'cedar' ? ['#2f4d33', '#36583a', '#3f6240'] : kind === 'olive' ? ['#69775b', '#788668', '#5d6b52'] : kind === 'cypress' ? ['#2b4430', '#35523a', '#263d2b'] : kind === 'pine' ? ['#34533a', '#3e5f40', '#2d4a34'] : ['#3d6338', '#4a753f', '#335832'];
    if (kind === 'cedar' || kind === 'cypress') {
      const layers = kind === 'cypress' ? 5 : 6;
      for (let i = 0; i < layers; i++) { const y = H * .2 + (H * .74) * i / layers, rr = t.r * (kind === 'cypress' ? 1.5 : 1.65) * (1 - i / layers * .72); const g = new THREE.ConeGeometry(rr, H * .3, 9); const p = g.attributes.position; for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) + y + H * .08); SB.shape(g, t.x, 0, t.z, greens[i % 3]); }
    } else {
      const baseY = kind === 'pine' ? H * .88 : H * .7;
      const offsets = kind === 'olive' || kind === 'ornamental' ? [[0, 0, 1], [t.r * .55, .12, .6], [-t.r * .5, .06, .58]] : [[0, 0, 1], [t.r * .52, .10, .62], [-t.r * .5, .06, .64], [0, .38, .56], [.12, -.24, .58]];
      for (let i = 0; i < offsets.length; i++) {
        const [ox, oy, k] = offsets[i], rr = t.r * k;
        const g = new THREE.IcosahedronGeometry(rr, 1), pos = g.attributes.position;
        for (let j = 0; j < pos.count; j++) { const vx = pos.getX(j), vy = pos.getY(j), vz = pos.getZ(j); const n = 1 + .12 * Math.sin(vx * 5.1 + vy * 4.3 + vz * 3.7 + i); pos.setXYZ(j, vx * n * (kind === 'pine' ? 1.25 : 1), vy * n * (kind === 'pine' ? .55 : .88), vz * n * (kind === 'pine' ? 1.25 : 1)); }
        g.translate(t.x + ox, baseY + oy * t.r, t.z + (i % 2 ? .18 : -.12) * t.r);
        SB.shape(g, 0, 0, 0, greens[i % 3]);
      }
      if (kind === 'pine') { SB.trunkExtra = true; }
    }
    ctx.geo.addPost(t.x, t.z, .28).tree = true;
  };
  for (const t of P.TREES) addTree2(t);
  // low oleander / shrubs near 14, 9, 11, 5
  const bush = (x, z, r, pink = false) => { for (let i = 0; i < 4; i++) { const g = new THREE.IcosahedronGeometry(r * (.55 + (i % 2) * .2), 1); g.translate(x + Math.cos(i * 1.7) * r * .55, .55 + (i % 2) * .35, z + Math.sin(i * 1.7) * r * .55); SB.shape(g, 0, 0, 0, pink && i % 2 ? '#d88aa8' : '#426b3c'); } };
  for (const [s, d, r, pink] of [[209, 6.7, .65, true], [215, 6.8, .72, true], [155.5, 6.5, .55, true], [153.5, 6.4, .45, false], [251.5, 6.2, .65, true], [248.8, 6.0, .5, false], [111.0, 6.3, .6, false], [104.5, 6.0, .55, false]]) { const p = P.atSD(s, d); bush(p[0], p[1], r, pink); }
  // hedges along fences (simple clipped boxes)
  for (const [s0, s1, d, hh] of [[61.5, 72, 8.85, .9], [148, 164, 8.4, 1.0], [197, 221, 7.95, .9], [239, 260, 7.4, .85], [96, 116, 8.35, .8]]) {
    for (let s = s0; s < s1; s += 2.0) { const p = P.atSD(s + .95, d), p2 = P.atSD(s + 1.05, d); const L = 2.0; const p0 = P.atSD(s, d), p1 = P.atSD(Math.min(s1, s + 2), d); const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2, ry = Math.atan2(p0[0] - p1[0], p1[1] - p0[1]); SB.box(2.02, hh, .52, mx, hh / 2 + .02, mz, '#3f6a3c', -ry); }
  }

  // street lamps: grey posts with curved arm and pale head; lights are handed back and added after layers init
  const lights = [];
  for (const L of P.LAMPS) {
    SB.cyl(.075, .11, L.h, L.x, L.h / 2, L.z, '#8a8d8f', 8);
    const dir = L.d > 0 ? -1 : 1; // arm over the carriageway
    const p = P.pointAt(L.s), ax = p.nx * dir, az = p.nz * dir;
    SB.box(.08, .08, 1.5, L.x + ax * .65, L.h - .04, L.z + az * .65, '#8a8d8f', Math.atan2(ax, az));
    SB.box(.26, .09, .55, L.x + ax * 1.35, L.h - .08, L.z + az * 1.35, '#d6d8d6', Math.atan2(ax, az));
    SB.box(.2, .035, .42, L.x + ax * 1.35, L.h - .13, L.z + az * 1.35, '#fff1c8', Math.atan2(ax, az));
    lights.push({ x: L.x + ax * 1.35, y: L.h - .2, z: L.z + az * 1.35, color: '#ffdca6', intensity: 1.05, radius: 9, night: true, glow: .65 });
    ctx.geo.addPost(L.x, L.z, .13).lamp = true;
  }

  // wheelie bins + clothing container (carved into loose props below)
  const propSpecs = [];
  const binColors = { grey: '#5c6167', green: '#3f6d54', blue: '#3f5f86', brown: '#6a5140', clothes: '#686d73' };
  for (const bn of P.BINS) {
    SB.at(bn.x, bn.z, bn.yaw, () => {
      if (bn.kind === 'clothes') {
        SB.box(.95, 1.72, .78, 0, .86, 0, '#646a70'); SB.box(1.0, .18, .84, 0, 1.77, 0, '#555b61');
        SB.card('abiti', .86, 1.35, 0, .95, .395); SB.box(.48, .16, .06, 0, 1.56, .4, '#30343a');
      } else {
        const col = binColors[bn.kind] || '#5c6167';
        SB.box(.58, .95, .68, 0, .5, 0, col); SB.box(.62, .11, .72, 0, 1.03, 0, col); SB.box(.64, .04, .76, 0, 1.11, 0, '#34383c');
        SB.box(.66, .08, .08, 0, .86, .36, col); SB.box(.1, .18, .24, -.32, .12, 0, '#222426'); SB.box(.1, .18, .24, .32, .12, 0, '#222426');
        SB.card('shelfGoods', .34, .22, 0, .55, .345); SB.box(.12, .12, .18, 0, .96, 0, '#232528');
      }
    }, 0);
    propSpecs.push({ at: [bn.x, bn.z], y: [.02, bn.kind === 'clothes' ? 1.95 : 1.2], half: [bn.kind === 'clothes' ? .52 : .4, bn.kind === 'clothes' ? .46 : .42], yaw: bn.yaw, mass: bn.kind === 'clothes' ? 160 : 42, walls: false, core: bn.kind === 'clothes' ? [.42, 1.75] : [.27, 1.0] });
  }
  // parking sign P, no-entry at end, yield / give way at the mouth, signs on poles
  const poleSign = (x, z, yaw, card, w, h, yH = 2.45, poleH = 2.8) => {
    SB.cyl(.035, .035, poleH, x, poleH / 2, z, '#8b8e90', 6);
    SB.at(x, z, yaw, () => SB.card(card, w, h, 0, yH, .055), 0);
    ctx.geo.addPost(x, z, .09).sign = true;
    propSpecs.push({ at: [x, z], y: [.02, poleH + .02], half: [Math.max(w, .16) / 2 + .03, .12], yaw, mass: 28, walls: false, core: [.04, 2.8] });
  };
  { const p = P.atSD(84, -5.9); poleSign(p[0], p[1], P.pointAt(84).bearing + Math.PI, 'pSign', .55, .69, 2.45, 2.6); }
  { const p = P.atSD(267, 4.2); poleSign(p[0], p[1], P.pointAt(267).bearing + Math.PI, 'noEntry', .52, .52, 2.35, 2.6); }
  { const p = P.atSD(263, 3.0); poleSign(p[0], p[1], P.pointAt(263).bearing + Math.PI, 'yield', .58, .56, 1.95, 2.3); }
  { const p = P.atSD(261, -3.1); poleSign(p[0], p[1], P.pointAt(261).bearing + Math.PI, 'arrowBlue', .5, .5, 1.85, 2.2); }
  { const p = P.atSD(85, 4.0); poleSign(p[0], p[1], P.pointAt(85).bearing + Math.PI, 'giveWay', .5, .48, 1.95, 2.3); }
  { const p = P.atSD(147, 4.7); poleSign(p[0], p[1], P.pointAt(147).bearing - .6, 'noParking', .48, .48, 2.25, 2.5); }
  // street name plates standing on their posts near the corners (also the generic signs layer will add its own)
  { const p = P.atSD(145, -5.4); poleSign(p[0], p[1], P.pointAt(145).bearing + Math.PI, 'viaValle', .92, .29, 2.5, 2.8); }
  { const p = P.atSD(267, -4.4); poleSign(p[0], p[1], P.pointAt(267).bearing + Math.PI, 'viaArno', .92, .29, 2.6, 2.85); }

  // road markings: name, zebra crossings, parking bays, bike symbols, give-way teeth
  const mark = (card, w, h, s, d, rot = 0) => { const p = P.atSD(s, d), pb = P.pointAt(s); SB.at(p[0], p[1], pb.bearing + rot, () => { // horizontal card
      const g = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
      const [px, py, pw, ph] = atlas.regions[card], uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / atlas.size, 1 - (py + (1 - uv.getY(i)) * ph) / atlas.size);
      // draw flat as a card rotated onto the ground
      SB.card(card, w, h, 0, .032, 0, 0, -Math.PI / 2);
    }, 0); };
  const paintBar = (s, d, w, len, rot = 0, col = '#e8e6dd') => { const p = P.atSD(s, d), pb = P.pointAt(s); SB.box(w, .012, len, p[0], .035, p[1], col, pb.bearing + rot); };
  for (const [s, d] of [[24, -1.3], [70, -1.4], [135, -1.1], [188, -1.2], [246, -1.3]]) mark('roadBrenta', 3.2, .85, s, d, 0);
  mark('roadArno', 3.2, .95, 265.5, 0, 0);
  for (const s of [2.2, 88.5, 146.5]) for (let i = -3; i <= 3; i++) paintBar(s, i * .55, 3.6, .42, 0);
  for (let i = 0; i < 9; i++) { // parking bays on the odd side
    paintBar(38 + i * 5.8, 3.1, .07, 4.4, 0); paintBar(38 + i * 5.8 + 5.8, 3.1, .07, 4.4, 0);
  }
  for (const s of [150, 168]) mark('bikeSymbol', 1.15, 1.15, s, 1.7, 0);
  for (let i = -2; i <= 2; i++) { const p = P.atSD(262.8, i * .5), pb = P.pointAt(263); SB.shape(new THREE.ConeGeometry(.2, .42, 3).rotateX(-Math.PI / 2), p[0], .045, p[1], '#e9e7de', 0, 'solid', 0); }

  // finish street builder (terrain-follow) then carve loose props
  SB.finish(street, -4096, null);
  street.traverse(m => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = m.material?.transparent !== true; } });
  FB.finish(fenceGroup, -4096, null);
  fenceGroup.traverse(m => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = m.material?.transparent !== true; } });
  if (propSpecs.length) {
    try { carveProps(ctx, street, propSpecs); } catch (e) { console.warn('brenta props:', e.message); }
  }
  if (fenceSpecs.length) {
    try { carveProps(ctx, fenceGroup, fenceSpecs); } catch (e) { console.warn('brenta fences:', e.message); }
  }

  return { group, records, houses, lights, fenceWalls, fencePosts, venues: P.BUILDINGS.filter(bd => bd.venue).map(bd => ({ bd, ...venueFrame(bd) })) };
}

// ---- interiors (no map registration: strip venue's automatic map entry) ---------------
function stripMapEntry(ctx, api) {
  if (ctx.visitable) { const i = ctx.visitable.findIndex(v => v.name === api.name && Math.abs(v.x - api.door[0]) < .2 && Math.abs(v.z - api.door[1]) < .2); if (i >= 0) ctx.visitable.splice(i, 1); }
  for (const k of Object.keys(ctx.luoghi || {})) { const l = ctx.luoghi[k]; if (!Array.isArray(l)) continue; const j = l.findIndex(v => v.name === api.name); if (j >= 0) l.splice(j, 1); if (!l.length) delete ctx.luoghi[k]; }
  ctx.poi?.refresh?.();
}

export function makeVenues(ctx, atlas, venueSpecs) {
  const updates = [], lights = [];
  for (const vs of venueSpecs) {
    const bd = vs.bd, e = vs.edge, F = e.F;
    let spec, fill;
    if (vs.id === 'c3') {
      spec = { id: 'brenta-c3', F, name: 'Palazzo Via Brenta 3', sub: 'Via Brenta 3 · androne e appartamento', cat: 'brenta', x0: -vs.half, x1: vs.half, zb: -vs.depth, z0: -.16, H: 3.0, top: 3.15,
        doors: [{ x: vs.doorLocal, w: vs.doorW, h: vs.doorH }], windows: [], open: () => true, light: 'cosy', lamp: .35, atlas,
        walls: '#efe4ce', floor: ['#c8bfae', '#d6cdbc', '#b9af9c'], ceiling: '#f2eee5', tile: .48, doorColour: '#4a443e', reveal: '#d7cbb5' };
      fill = v => {
        const b = v.b, D = vs.depth, X = vs.half, H = vs.H;
        const sitHome = ctx.sit?.venue?.({ name: 'Palazzo Via Brenta 3', menu: [] }) ?? null;
        // ---- walls and doors in local coordinates (x right, z into the building negative)
        const wallBox = (x0, x1, z0, z1, yy0, yy1, col = '#e9dfc9') => { const w = Math.abs(x1 - x0), d = Math.abs(z1 - z0); if (w > .015 && d > .015 && yy1 > yy0) b.box(w, yy1 - yy0, d, (x0 + x1) / 2, (yy0 + yy1) / 2, (z0 + z1) / 2, col); };
        // corridor (androne): x -1.3 .. 1.3, z -.16 .. -4.35; apartment on the left; closed stair door at the end
        const cx0 = -1.3, cx1 = 1.3, cz = -4.35, doorZ0 = -1.95, doorZ1 = -2.85, doorH = 2.15;
        // left wall of the corridor, with the apartment doorway
        wallBox(cx0 - .05, cx0 + .05, -.2, doorZ0, 0, H); wallBox(cx0 - .05, cx0 + .05, doorZ1, cz, 0, H); wallBox(cx0 - .05, cx0 + .05, doorZ0, doorZ1, doorH, H);
        v.wall(cx0, -.16, cx0, doorZ0); v.wall(cx0, doorZ1, cx0, cz);
        // right wall of the corridor and back wall with the closed stair door
        wallBox(cx1 - .05, cx1 + .05, -.2, cz, 0, H); v.wall(cx1, -.16, cx1, cz);
        wallBox(cx0, cx1, cz - .05, cz + .05, 0, H); v.wall(cx0, cz, cx1, cz);
        // corridor floor runner + entry mat
        b.box(1.5, .015, 1.1, 0, .012, -1.1, '#7a3d38'); b.box(1.1, .018, .45, 0, .014, -.55, '#4d4c49');
        // apartment door frame and the leaf standing open into the flat
        for (const z of [doorZ0, doorZ1]) b.box(.13, doorH + .08, .12, cx0, (doorH + .08) / 2, z, '#5e5044');
        b.box(.16, .16, .98, cx0, doorH + .08, (doorZ0 + doorZ1) / 2, '#5e5044');
        b.box(1.02, .05, .12, cx0, .03, (doorZ0 + doorZ1) / 2, '#8f8676');
        b.box(.86, 2.02, .045, cx0 - .43, 1.02, doorZ0 - .03, '#5e3b25');
        b.box(.06, .32, .05, cx0 - .78, 1.15, doorZ0 - .09, '#c9a85c');
        // closed door of the other flat / stairwell on the right wall and at the end
        b.box(.05, 2.08, .95, cx1 - .075, 1.04, -2.1, '#4e3727'); b.box(.055, .07, 1.02, cx1 - .078, 2.1, -2.1, '#6d6254');
        b.box(.06, .08, .06, cx1 - .12, 1.05, -2.42, '#c9a85c');
        b.card('plaque1', .22, .16, cx1 - .115, 2.3, -2.1, -Math.PI / 2);
        // stair door at the end of the corridor (closed)
        b.box(1.08, 2.15, .06, 0, 1.075, cz + .08, '#4a3224'); b.box(1.22, .1, .09, 0, 2.2, cz + .085, '#5e5044');
        b.box(.05, .05, .09, .38, 1.05, cz + .13, '#c9a85c');
        b.card('plaque3', .24, .17, -.85, 2.25, cz + .09);
        // mailboxes panel, intercom, light switch, notice board in the corridor
        b.box(.08, .82, .72, cx1 - .085, 1.42, -1.25, '#6d7072'); b.box(.1, .05, .78, cx1 - .08, 1.86, -1.25, '#4b4e50');
        for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) b.box(.012, .11, .2, cx1 - .13, 1.78 - r * .145, -1.5 + c * .235, '#b9b8b1');
        b.box(.035, .22, .14, cx1 - .09, 1.45, -.58, '#3c3f41'); b.box(.02, .06, .1, cx1 - .11, 1.48, -.58, '#c5c3bc');
        b.box(.035, .2, .3, cx0 + .09, 1.45, -.55, '#d9d3c4');
        b.card('homeArt', .7, .54, cx1 - .095, 1.55, -3.25, -Math.PI / 2);
        // ceiling lamps of the corridor and apartment
        for (const [x, z] of [[0, -1.25], [0, -3.3], [-3.1, -2.1], [-3.5, -5.5]]) { b.box(.012, .34, .012, x, H - .17, z, '#2a2a2a'); b.cyl(.19, .1, .13, x, H - .38, z, '#e9dfc8', 12); b.glow(.12, .05, .12, x, H - .46, z, '#ffe0a0'); }
        // ---- apartment (left side x -5 .. -1.3): partition between living/kitchen and bedroom at z = -4.3
        const pz = -4.3, gap0 = -3.45, gap1 = -2.45;
        wallBox(-X, gap0, pz - .05, pz + .05, 0, H); wallBox(gap1, cx0, pz - .05, pz + .05, 0, H); wallBox(gap0, gap1, pz - .05, pz + .05, doorH, H);
        v.wall(-X, pz, gap0, pz); v.wall(gap1, pz, cx0, pz);
        // living / kitchen
        const kx = -X + .32;
        b.box(.62, .88, 2.5, kx, .45, -1.9, '#d9c3a0'); b.box(.67, .06, 2.56, kx, .92, -1.9, '#4d4f54'); v.block(kx, -1.9, .66, 2.56, .95);
        b.box(.62, .62, 2.5, -X + .17, 1.85, -1.9, '#e6dfd0'); b.box(.68, .5, 1.25, kx + .0, 1.52, -1.5, '#c7c3b8');
        b.box(.55, .03, .4, kx, .955, -1.25, '#9da3a6'); b.box(.5, .03, .36, kx, .955, -2.45, '#222528');
        b.box(.68, 1.92, .7, -X + .37, .96, -3.42, '#e8e8e4'); v.block(-X + .37, -3.42, .72, .72, 1.92);
        // table and chairs
        v.table(-3.15, -1.5, 1.0, .72, { colour: '#b98a58', legs: '#3b2c20', pedestal: true });
        v.chair(-3.15, -2.2, 0, { colour: '#4f5b60', legs: '#2f2b28', seatVenue: sitHome, table: { x: -3.15, z: -1.65 } });
        v.chair(-3.15, -.8, Math.PI, { colour: '#4f5b60', legs: '#2f2b28', seatVenue: sitHome, table: { x: -3.15, z: -1.35 } });
        v.chair(-3.9, -1.5, Math.PI / 2, { colour: '#4f5b60', legs: '#2f2b28', seatVenue: sitHome, table: { x: -3.35, z: -1.5 } });
        // sofa against the partition, TV on the right wall partition near the front
        const sx = -2.0, sz = -3.55;
        b.box(1.35, .44, .78, sx, .23, sz, '#6f7f86'); b.box(1.35, .58, .2, sx, .62, sz - .32, '#61717a'); b.box(.5, .13, .68, sx - .42, .5, sz, '#8b9aa0'); b.box(.5, .13, .68, sx + .42, .5, sz, '#8b9aa0'); v.block(sx, sz, 1.35, .8, .58);
        b.box(.42, .38, 1.1, cx0 - .28, .21, -1.25, '#e2d9c7'); b.box(.05, .58, .92, cx0 - .045, .72, -1.25, '#15191c'); b.box(.012, .52, .86, cx0 - .07, .72, -1.25, '#2c3d4d'); v.block(cx0 - .28, -1.25, .42, 1.1, .5);
        b.box(2.2, .018, 1.6, -3.0, .02, -2.65, '#a66f58');
        // bedroom behind the partition: bed, wardrobe, nightstand
        const bz = -5.65;
        b.box(1.6, .42, 2.0, -4.0, .21, bz, '#d8d2c6'); b.box(1.5, .18, 1.9, -4.0, .48, bz, '#e9e5da'); b.box(1.2, .07, 1.55, -4.0, .62, bz - .1, '#8b9e8e'); b.box(.64, .12, .36, -4.0, .62, bz + .78, '#f5f1e8'); v.block(-4.0, bz, 1.6, 2.0, .6);
        b.box(.66, 1.95, 1.3, cx0 - .4, .975, -6.15, '#c8b28e'); b.box(.7, .08, 1.34, cx0 - .4, 1.99, -6.15, '#a98f6d'); v.block(cx0 - .4, -6.15, .7, 1.34, 2.0);
        b.box(.46, .52, .42, -X + .3, .26, bz + .75, '#b9a58a'); b.box(.2, .2, .2, -X + .3, .64, bz + .75, '#efe5ce', 0, 0, 0, 'glow');
        b.card('homeArt', .85, .64, -2.9, 1.74, -D + .02);
        b.box(.9, .02, .5, cx0 - .55, .01, pz + .45, '#7d6c56'); // mat at apartment door
        // no NPCs inside (the apartment is empty, ready to be looked at)
        void bz;
      };
    } else if (vs.id === 'pam') {
      spec = { id: 'brenta-pan', F, name: 'Pan Market', sub: 'Via Bellaria 47 (ingresso dal retro)', cat: 'brenta', x0: -vs.half, x1: vs.half, zb: -vs.depth, z0: -.16, H: vs.H, top: vs.H + .15,
        doors: [{ x: vs.doorLocal, w: vs.doorW, h: 2.55 }], windows: [], open: h => h >= 8 && h < 21, light: 'shop', lamp: .43, atlas,
        walls: '#eef0eb', floor: ['#d9d7cf', '#cfcdc4'], ceiling: '#f4f3ee', tile: .8, doorColour: '#4d555a', reveal: '#d5d2c8' };
      fill = v => {
        const b = v.b, D = vs.depth, X = vs.half;
        // shelves: two along the back wall, two along the side walls, a central island and the till
        for (const [x, z, w] of [[-1.75, -D + .33, 3.2], [1.75, -D + .33, 3.2]]) { b.box(w, 2.2, .58, x, 1.1, z, '#d7d3c8'); b.card('shelfGoods', w - .1, 1.85, x, 1.2, z + .3); b.box(w + .05, .08, .64, x, 2.24, z, '#9a9790'); v.block(x, z, w, .62, 2.2); }
        for (const [x, ry] of [[-X + .32, Math.PI / 2], [X - .32, -Math.PI / 2]]) b.at(x, -4.9, ry, () => { b.box(2.8, 2.15, .55, 0, 1.075, 0, '#d7d3c8'); b.card('shelfGoods', 2.7, 1.8, 0, 1.17, .29); b.box(2.85, .08, .6, 0, 2.19, 0, '#9a9790'); });
        v.block(-X + .32, -4.9, .62, 2.8, 2.15); v.block(X - .32, -4.9, .62, 2.8, 2.15);
        b.box(2.2, 1.05, .75, -.9, .53, -3.2, '#c9c7c0'); b.card('shelfGoods', 2.1, .82, -.9, 1.12, -2.81); v.block(-.9, -3.2, 2.2, .78, 1.05);
        b.box(3.0, 1.02, .65, 2.15, .51, -2.35, '#bdb8ac'); b.box(3.06, .06, .7, 2.15, 1.05, -2.35, '#6e7274'); v.block(2.15, -2.35, 3.0, .7, 1.08);
        b.card('panSign', 3.0, .68, 0, 3.02, -.3, Math.PI); b.card('priceBoard', .8, .56, 3.6, 2.2, -D + .63); b.card('priceBoard', .8, .56, -.2, 2.2, -D + .63);
        ceilingPanels(v, -X, X, -D, 0, 2.6, 2.6, vs.H);
        v.person(2.6, -3.2, 0, { role: 'clerk' });
        v.service(2.15, -1.55, { r: 1.7, title: 'Pan Market · cassa', menu: [['Panino', 3.5, 'panino'], ['Acqua', 1, 'acqua'], ['Caffè', 1.3, 'caffe'], ['Birra', 2.5, 'birra'], ['Patatine', 3, 'patatine']] });
      };
    } else {
      spec = { id: 'brenta-deli', F, name: 'Al Buon Gusto', sub: 'Via Alfonsine 2/4', cat: 'brenta', x0: -vs.half, x1: vs.half, zb: -vs.depth, z0: -.16, H: vs.H, top: vs.H + .15,
        doors: [{ x: vs.doorLocal, w: vs.doorW, h: vs.doorH }], windows: [], open: () => true, light: 'shop', lamp: .4, atlas,
        walls: '#f0e7d3', floor: ['#c9a170', '#d1aa7c'], ceiling: '#f4efe2', tile: .45, doorColour: '#4f2a20', reveal: '#dfd5c0' };
      fill = v => {
        const b = v.b, D = vs.depth, X = vs.half, cz = -D + 1.25;
        b.box(3.2, 1.0, .62, -X + 1.9, .5, cz, '#7a4b2e'); b.box(3.26, .06, .68, -X + 1.9, 1.03, cz, '#d7d2c4'); v.block(-X + 1.9, cz, 3.2, .66, 1.08);
        b.box(2.0, .06, .52, -X + 1.3, 1.18, cz, '#e3ded2'); b.glass(1.85, .42, .44, -X + 1.3, 1.4, cz, '#cfe3e8');
        for (let i = 0; i < 7; i++) { const g = new THREE.IcosahedronGeometry(.09, 1); b.shape(g, -X + .45 + i * .27, 1.27, cz, ['#b06a42', '#d8b06c', '#7a8a4a', '#c9a06a', '#9c5a3a'][i % 5]); }
        b.box(1.6, 2.2, .12, X - 1.05, 1.1, -D + .09, '#e3d4b8'); b.card('shelfGoods', 1.5, 1.5, X - 1.05, 1.45, -D + .16);
        v.block(X - 1.05, -D + .15, 1.7, .32, 2.2);
        b.card('deliSign', 2.8, .7, 0, 2.85, -.3, Math.PI); b.card('mealBoard', .72, .51, X - .9, 2.25, -D + .18);
        ceilingPanels(v, -X, X, -D, 0, 2.4, 2.4, vs.H);
        const sitD = ctx.sit?.venue?.({ name: 'Al Buon Gusto', menu: [] }) ?? null;
        v.table(.65, -1.75, .72, .72, { colour: '#d4c6aa', legs: '#6a472c', pedestal: true });
        v.chair(.65, -1.1, 0, { colour: '#7a4b2e', legs: '#3a2a20', seatVenue: sitD, table: { x: .65, z: -1.6 } });
        v.chair(.65, -2.4, Math.PI, { colour: '#7a4b2e', legs: '#3a2a20', seatVenue: sitD, table: { x: .65, z: -1.9 } });
        v.person(-.9, cz - .55, 0, { role: 'clerk' });
        v.service(-.5, cz + .7, { r: 1.5, title: 'Al Buon Gusto', menu: [['Panino', 5, 'panino'], ['Tagliere', 9, 'tagliere'], ['Piadina', 6, 'piadina'], ['Acqua', 1, 'acqua'], ['Caffè', 1.3, 'caffe']] });
      };
    }
    const v = venue(ctx, spec);
    if (fill) fill(v);
    const api = v.done();
    stripMapEntry(ctx, api);
    updates.push(api.update);
    const [lx, lz] = F.at(vs.doorLocal, .75);
    lights.push({ x: lx, y: v.base + 2.65, z: lz, color: '#ffdcaa', intensity: 1.05, radius: 8, night: true });
  }
  return { updates, lights };
}
