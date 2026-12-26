// The Quadrilatero (piani/via-pescherie-vecchie.md): Via Pescherie Vecchie, Drapperie, Clavature, degli Orefici and Vicolo
// Ranocchi. The ground floors with their (bent) shop names, shutters, doors, awnings and wall lanterns; the market stalls and
// the tables of the bars, all physical; slab pavements per lane; the jazz stars of Via degli Orefici. Drawn after Street View
// and published photographs; lettering is ours, no logos, every graffito is invented.
import * as THREE from 'three';
import { sheet } from '../lib/luoghi-kit.js';
import { builder } from '../lib/verdi-kit.js';
import { carveProps } from '../lib/indoor.js';
import { merge } from '../lib/merge.js';
import { wall as tags } from '../lib/graffiti-styles.js';
import { faces, assign, PALETTE, AWNING, VENUES } from '../lib/quadrilatero-plan.js';

const SERIF = 'Palatino,"Book Antiqua",Georgia,serif', SANS = '"Gill Sans",Optima,Helvetica,sans-serif';
const STONE = '#cdbfa4', PLINTH = '#8d8a84', IRON = '#27241f', WOOD = '#5a3520';
const hash = (...v) => { let h = 2166136261; for (const x of v) { h ^= Math.floor(x * 97) + 1013; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

// sign looks by kind: [background, ink, font]
const LOOK = { food: ['#241c18', '#f0dcb0', SERIF], deli: ['#6e1f1a', '#f0d890', SERIF], bake: ['#efe3c6', '#6a3a1e', SERIF], butch: ['#4a1512', '#f0e0c4', SANS], green: ['#2f5a34', '#f4ecd0', SANS],
  fish: ['#eef2f2', '#1f3f5c', SANS], bar: ['#1c1a18', '#e8c66a', SERIF], rest: ['#17130f', '#e6cf9a', SERIF], cloth: ['#efede8', '#222', SANS], jewel: ['#23273a', '#e8dcb8', SERIF], hotel: ['#20242c', '#f3ecd8', SERIF],
  book: ['#3a2a1e', '#efe0bc', SERIF], wine: ['#3a1a24', '#efdcc0', SERIF], sweet: ['#f3e4e0', '#7a2440', SERIF], flor: ['#2a4a30', '#f4e8d0', SERIF], shop: ['#e9e4d6', '#2a2a2a', SANS], pizza: ['#161412', '#f4f0e6', SANS] };
const GOODS = { deli: 'goodsDeli', butch: 'goodsDeli', green: 'goodsCrates', fish: 'goodsFish', bake: 'goodsBread', cloth: 'goodsClothes', wine: 'goodsBottles', bar: 'goodsBottles', rest: 'goodsDark', food: 'goodsBread',
  jewel: 'goodsClothes', hotel: 'goodsDark', book: 'goodsBooks', sweet: 'goodsBread', flor: 'goodsCrates', shop: 'goodsClothes', pizza: 'goodsBread' };
const AWN = new Set(['food', 'deli', 'bake', 'butch', 'green', 'fish', 'bar', 'rest', 'pizza', 'flor']);
const LATE = new Set(['bar', 'rest', 'food', 'pizza']);

const PIECES = { blue: [412, 0, 480, 377], yellow: [898, 0, 443, 346], orange: [1347, 0, 480, 304], green: [0, 486, 480, 286], teal: [486, 486, 480, 255], lime: [972, 486, 398, 235], plum: [0, 778, 384, 218], ring: [390, 778, 258, 176] };
const photos = new Image(); photos.src = new URL('../textures/graffiti.webp', import.meta.url).href;
const paste = (g, w, h, list) => { if (!photos.naturalWidth) return; for (const [name, cx, cy, cw, flip] of list) { const [sx, sy, sw, sh] = PIECES[name]; let dw = cw * w, dh = dw * sh / sw; if (dh > h * .96) { dw *= h * .96 / dh; dh = h * .96; }
  g.save(); g.translate(Math.max(0, Math.min(w - dw, cx * w - dw / 2)) + (flip ? dw : 0), Math.max(0, Math.min(h - dh, cy * h - dh / 2))); if (flip) g.scale(-1, 1); g.drawImage(photos, sx, sy, sw, sh, 0, 0, dw, dh); g.restore(); } };
const WORDS = [[], ['NO TAV'], ['AULA LIBERA'], ['ACAB'], [], ['LIBERI TUTTI'], [], ['SMASH'], ['BO'], []];
// looks copied from the real fronts, name by name: [background, ink, font, lines or null, medallion?]
const SCRIPT = SERIF + '#italic';      // marker: drawn in italic (the font string has no room for the style)
const STYLE = {
  'Salumeria Simeoni': ['#121212', '#f1e8d2', SERIF, ['SIMEONI', 'salumeria · gastronomia']], 'Salumeria Simeoni Laboratorio': ['#121212', '#f1e8d2', SERIF, ['SIMEONI', 'salumeria · laboratorio']],
  'Antica Aguzzeria del Cavalletto': ['#1d4535', '#d9b455', SERIF, ['ANTICA AGUZZERIA', 'DEL CAVALLETTO']], 'Baita dei Formaggi': ['#5a1f18', '#f0e2c0', SCRIPT, ['La Baita', 'ristorante · gastronomia'], true],
  'Zerocinquantotto': ['#6a1f2a', '#f0e6d0', SANS, ['058', 'tigelleria'], false], 'Zerocinquantino': ['#6a1f2a', '#f0e6d0', SANS, ['058', 'tigelleria'], false],
  'Forno Atto': ['#2a1a10', '#e0c070', SERIF, ['PAOLO ATTO & FIGLI', 'PANIFICIO']], 'Pane & Pasta': ['#c4402a', '#f0cf70', SERIF, ['PANE & PASTA']], 'La Frasca al Vicoletto': ['#1c1510', '#e8803a', SCRIPT, ['La Frasca', 'al vicoletto']],
};
function atlas(names) {
  const E = {}, R = n => () => (n = (n * 75 + 74) % 65537) / 65537;
  const sign = (name, kind) => { const st = STYLE[name], [bg, ink, font] = st || LOOK[kind] || LOOK.shop;
    if (st?.[3]) return [448, 88, bg, (g, w, h, text) => { g.strokeStyle = ink; g.globalAlpha = .45; g.lineWidth = 3; g.strokeRect(7, 7, w - 14, h - 14); g.globalAlpha = 1; const [a, c] = st[3], x0 = st[4] ? w / 2 + 22 : w / 2, fam = font.replace('#italic', ''), wt = font.includes('#italic') ? 'italic 700' : 700;
      if (st[4]) { g.strokeStyle = ink; g.lineWidth = 3; g.beginPath(); g.arc(44, h / 2, 26, 0, 7); g.stroke(); g.beginPath(); g.arc(44, h / 2, 17, 0, 7); g.stroke(); }
      if (c) { text(a, x0, h * .38, Math.min(40, 460 / Math.max(6, a.length)), ink, fam, wt, w - 60); text(c, x0, h * .76, 19, ink, SANS, 500, w - 70); } else text(a, x0, h / 2 + 2, Math.min(44, 520 / Math.max(6, a.length)), ink, fam, wt, w - 40); }];
    return [448, 88, bg, (g, w, h, text) => { g.strokeStyle = ink; g.globalAlpha = .5; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16); g.globalAlpha = 1;
    const px = Math.max(23, Math.min(46, 560 / Math.max(8, name.length))); text(name, w / 2, h / 2 + 2, px, ink, font, kind === 'cloth' || kind === 'shop' ? 700 : 600, w - 28); }]; };
  for (const [name, kind] of names) E['s:' + name] = sign(name, kind);
  const slats = (g, w, h, base, dark) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 14) { g.fillStyle = dark; g.fillRect(0, y + 10, w, 3); g.fillStyle = '#ffffff22'; g.fillRect(0, y, w, 2); } };
  const BASES = [['#8a8c8e', '#5f6062'], ['#76777a', '#555658'], ['#9a9a94', '#6f6f69'], ['#7d2d27', '#5d201c'], ['#b9b2a4', '#8f897e'], ['#3f5a46', '#2c4033'], ['#6f6a62', '#4d4943'], ['#a49a8a', '#7a7164'], ['#58606a', '#3e444c'], ['#8c7a58', '#675837'], ['#77787a', '#57585a'], ['#91857a', '#6c625a']];
  const KEYS = Object.keys(PIECES), shutter = (i) => { const [base, dark] = BASES[i], r = R(i * 977 + 13), dense = .15 + r() * .85, n = r() < .35 ? 0 : r() < .6 ? 1 : 2, pieces = [];
      for (let k = 0; k < n; k++) pieces.push([KEYS[Math.floor(r() * KEYS.length)], .2 + r() * .6, .3 + r() * .5, .35 + r() * .55, r() < .5]);
      return [288, 336, null, (g, w, h) => { slats(g, w, h, base, dark); tags(g, w, h, i * 131 + 7, { dense, words: WORDS[i % WORDS.length], big: r() < .3 }); paste(g, w, h, pieces); g.globalAlpha = .4; g.fillStyle = dark; for (let y = 10; y < h; y += 14) g.fillRect(0, y, w, 3); g.globalAlpha = 1; }]; };
  for (let i = 0; i < 12; i++) E['sh' + i] = shutter(i);
  Object.assign(E, {
    mesh: [256, 320, '#2b2623', (g, w, h) => { g.strokeStyle = '#a9a7a2'; g.lineWidth = 2.5; for (let x = 0; x <= w; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }],
    door: [192, 384, WOOD, (g, w, h) => { g.strokeStyle = '#2f1b0f'; g.lineWidth = 5; for (const x of [12, w / 2 + 6]) for (const [y, hh] of [[20, 110], [145, 130], [290, 76]]) g.strokeRect(x, y, w / 2 - 18, hh); g.fillStyle = '#2f1b0f'; g.fillRect(w / 2 - 3, 0, 6, h); g.strokeStyle = '#1c1c1c'; g.lineWidth = 4; for (const x of [w / 2 - 20, w / 2 + 20]) { g.beginPath(); g.arc(x, h * .55, 11, 0, 7); g.stroke(); } }],
    portone: [256, 384, '#20211f', (g, w, h) => { g.strokeStyle = '#3a3c3a'; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); for (let y = 30; y < h; y += 54) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.strokeStyle = '#8a6a34'; g.lineWidth = 6; for (const x of [w / 2 - 34, w / 2 + 34]) { g.beginPath(); g.arc(x, h * .5, 16, 0, 7); g.stroke(); } tags(g, w, h, 131, { dense: .6 }); }],
    fan: [256, 128, null, (g, w, h) => { g.fillStyle = '#1b1612'; g.beginPath(); g.arc(w / 2, h, w / 2 - 6, Math.PI, 0); g.fill(); g.strokeStyle = '#b7a27a'; g.lineWidth = 4; for (let i = 1; i < 6; i++) { const a = Math.PI + i * Math.PI / 6; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2 + Math.cos(a) * 118, h + Math.sin(a) * 118); g.stroke(); } }],
    vault: [256, 192, '#efe9dc', (g, w, h) => { g.strokeStyle = '#c9bca4'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); g.fillStyle = '#d99a58'; g.fillRect(0, h * .68, w, h * .32); }],
    oval: [320, 160, '#111', (g, w, h, text) => { g.fillStyle = '#111'; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 4, h / 2 - 4, 0, 0, 7); g.fill(); g.strokeStyle = '#d8d4c8'; g.lineWidth = 5; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 14, h / 2 - 14, 0, 0, 7); g.stroke(); text('PIZZA', w / 2, 52, 52, '#f4f0e6', SANS); text('AL TAGLIO', w / 2, 100, 40, '#f4f0e6', SANS); g.fillStyle = '#f4f0e6'; g.beginPath(); g.moveTo(w / 2 - 34, 130); g.lineTo(w / 2 + 14, 130); g.lineTo(w / 2 + 14, 122); g.lineTo(w / 2 + 40, 134); g.lineTo(w / 2 + 14, 146); g.lineTo(w / 2 + 14, 138); g.lineTo(w / 2 - 34, 138); g.fill(); }],
    plaque: [160, 70, '#efece6', (g, w, h, text) => { g.strokeStyle = '#1a1a1a'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); text('VIA', w / 2, 20, 20, '#1a1a1a', SERIF); text('Pescherie Vecchie', w / 2, 46, 20, '#1a1a1a', SERIF, 700, w - 14); }],
    ranocchi: [160, 70, '#efece6', (g, w, h, text) => { g.strokeStyle = '#1a1a1a'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); text('VICOLO', w / 2, 20, 20, '#1a1a1a', SERIF); text('RANOCCHI', w / 2, 46, 24, '#1a1a1a', SERIF); }],
    paintedname: [200, 90, '#2a2926', (g, w, h, text) => { g.fillStyle = '#e6e2d8'; g.fillRect(8, 8, w - 16, h - 16); text('VIA DRAPPERIE', w / 2, h / 2, 24, '#1a2c52', SERIF, 700, w - 28); }],
    menu: [160, 220, '#201c18', (g, w, h, text) => { text('OGGI', w / 2, 28, 26, '#efe6c8', SERIF); for (let i = 0; i < 6; i++) { g.fillStyle = '#efe6c8aa'; g.fillRect(18, 56 + i * 26, 70 + (i * 37) % 50, 5); g.fillRect(w - 38, 56 + i * 26, 20, 5); } }],
    tag: [64, 64, '#efedea', (g, w, h, text) => text('€', w / 2, h / 2, 40, '#a1201a', SANS)],
  });
  const hsl = (a, s, l) => `hsl(${a},${s}%,${l}%)`;
  const goods = (kind, seed) => [256, 256, '#241d19', (g, w, h) => { const r = R(seed); g.fillStyle = hsl(34, 38, 34); g.fillRect(0, 0, w, h); const lg = g.createRadialGradient(w / 2, h * .2, 10, w / 2, h * .2, w); lg.addColorStop(0, '#fff2c8aa'); lg.addColorStop(1, '#fff2c800'); g.fillStyle = lg; g.fillRect(0, 0, w, h);
    if (kind === 'deli') { for (const y of [90, 170]) { g.fillStyle = '#6a4a2c'; g.fillRect(8, y, w - 16, 5); for (let x = 24; x < w - 30; x += 40 + r() * 10) { g.fillStyle = hsl(40 + r() * 10, 70, 60); g.beginPath(); g.ellipse(x, y - 12, 18, 12, 0, 0, 7); g.fill(); } }
      for (let x = 30; x < w - 20; x += 36 + r() * 12) { g.strokeStyle = '#d8c8a0'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 22); g.stroke(); g.fillStyle = hsl(8 + r() * 14, 55, 28 + r() * 10); g.beginPath(); g.ellipse(x, 52, 11, 26 + r() * 10, 0, 0, 7); g.fill(); } }
    else if (kind === 'crates') { for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) { const x = 10 + c * 80, y = 70 + a * 62, hue = [8, 36, 95, 52, 120, 300][(a * 3 + c + seed) % 6]; g.fillStyle = '#9a7248'; g.fillRect(x, y + 20, 74, 28); for (let i = 0; i < 16; i++) { g.fillStyle = hsl(hue + r() * 20 - 10, 70, 35 + r() * 25); g.beginPath(); g.arc(x + 10 + (i % 8) * 8, y + 18 - (i >> 3) * 6, 6, 0, 7); g.fill(); } } }
    else if (kind === 'fish') { g.fillStyle = '#dfe9ee'; g.fillRect(0, 110, w, 146); for (let i = 0; i < 9; i++) { g.fillStyle = hsl(200 + r() * 20, 12, 62 + r() * 20); g.beginPath(); g.ellipse(24 + (i % 3) * 78, 130 + (i / 3 | 0) * 40, 32, 10, r() * .5 - .25, 0, 7); g.fill(); g.fillStyle = hsl(12 + r() * 20, 60, 55); g.beginPath(); g.ellipse(24 + (i % 3) * 78 + 22, 130 + (i / 3 | 0) * 40, 6, 5, 0, 0, 7); g.fill(); } }
    else if (kind === 'bread') { for (let y = 90; y < h; y += 62) { g.fillStyle = '#7a5434'; g.fillRect(6, y, w - 12, 5); for (let x = 20; x < w - 30; x += 34 + r() * 16) { g.fillStyle = hsl(30 + r() * 12, 55, 42 + r() * 20); g.beginPath(); g.ellipse(x, y - 14, 15 + r() * 10, 10, 0, 0, 7); g.fill(); } } }
    else if (kind === 'clothes') { g.fillStyle = '#d8d0c0'; g.fillRect(6, 34, w - 12, 4); for (let x = 30; x < w - 20; x += 44) { g.fillStyle = hsl(r() * 360, 30 + r() * 25, 35 + r() * 30); g.beginPath(); g.moveTo(x - 8, 46); g.lineTo(x + 8, 46); g.lineTo(x + 20, 66); g.lineTo(x + 13, 74); g.lineTo(x + 17, 160 + r() * 50); g.lineTo(x - 17, 160 + r() * 50); g.lineTo(x - 13, 74); g.lineTo(x - 20, 66); g.fill(); } }
    else if (kind === 'bottles') { for (let y = 60; y < h; y += 62) { g.fillStyle = '#7a5434'; g.fillRect(6, y, w - 12, 5); for (let x = 18; x < w - 16; x += 19 + r() * 6) { const t = 30 + r() * 14; g.fillStyle = hsl([110, 20, 45, 350][r() * 4 | 0], 45, 24 + r() * 30); g.fillRect(x, y - t, 11, t); g.fillRect(x + 3.5, y - t - 10, 4, 10); } } }
    else if (kind === 'books') { for (const y of [70, 150, 230]) { g.fillStyle = '#6a4a2c'; g.fillRect(6, y, w - 12, 5); for (let x = 10; x < w - 14; x += 12 + r() * 8) { g.fillStyle = hsl(r() * 360, 35, 30 + r() * 30); g.fillRect(x, y - 36 - r() * 20, 10, 40 + r() * 16); } } }
    else { g.fillStyle = '#ffe9b022'; g.fillRect(0, 0, w, 90); for (let x = 30; x < w - 40; x += 70) { g.fillStyle = '#6a4a2c'; g.fillRect(x, 130, 46, 70); g.fillStyle = '#ffd98a66'; g.fillRect(x + 4, 134, 38, 22); } }
    const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(.35, '#ffffff00'); l.addColorStop(.5, '#dff0ff30'); l.addColorStop(.65, '#ffffff00'); g.fillStyle = l; g.fillRect(0, 0, w, h); }];
  Object.assign(E, { goodsDeli: goods('deli', 12), goodsCrates: goods('crates', 5), goodsFish: goods('fish', 3), goodsBread: goods('bread', 9), goodsClothes: goods('clothes', 77), goodsBottles: goods('bottles', 501), goodsDark: goods('dark', 1), goodsBooks: goods('books', 31) });
  return sheet(E, 3072);
}

export const _atlas = atlas;      // for the atlas test page

export async function add(ctx) {
  await photos.decode().catch(() => console.warn('quadrilatero: graffiti photos missing'));
  const list = assign(faces()), root = new THREE.Group(); ctx.scene.add(root);
  const names = new Map(); for (const f of list) for (const s of f.shops) names.set(s.name, s.kind);
  const art = atlas([...names]);
  let tick = 1, a = null, b = null, dead = false, day, night, street, built = false;
  const hourNow = () => (((ctx.time ?? 12) % 24) + 24) % 24, openA = h => h >= 8 && h < 19.5, openB = h => h >= 9 || h < 1;
  function toggle() { const A = openA(hourNow()), B = openB(hourNow());
    if (A !== a) { a = A; for (const g of day.A) g.visible = A; for (const g of night.A) g.visible = !A; }
    if (B !== b) { b = B; for (const g of day.B) g.visible = B; for (const g of night.B) g.visible = !B; } }
  const ground = (x, z) => ctx.geo.height?.(x, z) ?? 0, meshes = [], lamps = [];
  function build() {
  const batch = () => { const b = () => builder(art); return { b: b(), dayA: b(), nightA: b(), dayB: b(), nightB: b() }; };
  const STREETS = {}; for (const s of ['pescherie', 'drapperie', 'clavature', 'orefici', 'ranocchi']) STREETS[s] = batch();
  const on = (k, f, fn) => k.at(f.F.x, f.F.z, f.F.yaw, () => fn(k));

  // the room in the street in front of a spot: how far to the house opposite
  const room = (x, z, nx, nz) => { for (let d = 1; d < 11; d += .25) if (ctx.geo.inBuilding?.(x + nx * d, z + nz * d)) return d; return 11; };
  const surround = (k, x, w, h, z, c = STONE) => { for (const s of [-1, 1]) k.box(.13, h, .07, x + s * (w / 2 + .065), h / 2, z, c); k.box(w + .3, .14, .09, x, h + .07, z + .005, c); k.box(w + .16, .07, .2, x, .035, z + .04, PLINTH); };
  function archTop(k, x, w, y, z, c) { const r = w / 2; k.card('fan', w, r, x, y + r / 2, z + .012); k.shape(new THREE.TorusGeometry(r + .07, .08, 6, 20, Math.PI), x, y, z, c); }
  const UNIT = {
    door(k, x, w, o, z) { k.card(o.portone ? 'portone' : 'door', w, 2.5, x, 1.25, z + .012); surround(k, x, w, 2.5, z); archTop(k, x, w, 2.56, z + .02, STONE); },
    shutter(k, x, w, o, z) { k.card(o.tex || 'sh0', w, 2.85, x, 1.425, z + .012); surround(k, x, w, 2.85, z); k.box(w + .1, .2, .12, x, 2.78, z + .03, '#4c4d50'); },
    glass(k, x, w, o, z) { const fr = o.frame || '#2a2b2e'; k.card(o.goods || 'goodsDark', w, 2.3, x, 1.55, z + .008); k.box(w, .4, .05, x, .2, z + .01, fr); for (const e of [x - w / 2, x, x + w / 2]) k.box(.07, 2.85, .08, e, 1.42, z + .03, fr); for (const y of [.4, 2.7]) k.box(w, .07, .08, x, y, z + .03, fr); k.glass(w, 2.4, .02, x, 1.55, z + .04); },
  };
  const awning = (k, x, w, z, c, drop = 1.7, y = 3.05) => { k.box(w + .5, .05, drop, x, y - drop * .1, z + drop / 2, c, 0, 0, .22); k.box(w + .5, .2, .03, x, y - drop * .22 - .1, z + drop, c); for (const s of [-1, 1]) k.box(.03, .6, .03, x + s * (w / 2 + .2), y - .35, z + drop * .95, IRON); };

  const palFor = f => { const b = ctx.geo.inBuilding?.(f.a[0] + (f.b[0] - f.a[0]) / 2 - f.n[0] * .6, f.a[1] + (f.b[1] - f.a[1]) / 2 - f.n[1] * .6); return b?.col || PALETTE[f.street][Math.floor(hash(f.a[0], f.a[1]) * PALETTE[f.street].length)]; };
  const placed = [];       // things standing in the street, so that a lane is never shut from wall to wall
  const stalls = { fruit: [[], [], []], fish: [], tableH: [], tableL: [], stool: [], chair: [], umb: [] };

  for (const f of list) {
    const S = STREETS[f.street], wallC = palFor(f), top = 3.72, z = .045, L = f.L, shops = f.shops.filter(s => s.w > 0);
    const walkIn = shops.filter(s => VENUES.has(s.name));      // their fronts are drawn by layers/quadrilatero-locali.js
    // the shops, then doors and shutters on the bare wall between them
    const used = shops.map(s => [s.m - s.w / 2, s.m + s.w / 2]);
    const fills = []; { let u = 0; for (const [a, c] of [...used.sort((p, q) => p[0] - q[0]), [L, L]]) { if (a - u > 1.8) fills.push([u, a]); u = Math.max(u, c); } }
    const units = [];
    for (const [a, c] of fills) { let m = a + 1.1, i = 0; while (m + 1 < c) { const q = hash(f.a[0], m), door = q < .55, w = door ? 1.5 : 2.4 + hash(m, f.a[1]) * .6; if (m + w / 2 > c) break;
      units.push({ portone: hash(m, f.a[0]) < .5, type: door ? 'door' : q < .85 ? 'glass' : 'shutter', goods: 'goodsDark', frame: '#2a2b2e', m: m + w / 2 - .1, w, tex: 'sh' + Math.floor(hash(m, f.a[1], f.a[0]) * 12) }); m += w + .35 + hash(f.a[0], m) * .9; i++; } }
    on(S.b, f, k => {
      let u = 0; for (const [a, c] of [...walkIn.map(s => [s.m - s.w / 2 - .15, s.m + s.w / 2 + .15]).sort((p, r) => p[0] - r[0]), [L + .2, L + .2]]) { const e = Math.min(a, L); if (e - u > .05) { const cx = (f.at(u) + f.at(e)) / 2, w = e - u;
          k.box(w, top + .3, .03, cx, (top - .3) / 2, z - .02, wallC, 0, 0, 0, 'wall'); k.box(w, .55, .05, cx, .2, z, PLINTH); k.box(w, .14, .14, cx, top + .04, z + .02, STONE); } u = Math.max(u, c); }
    });
    for (const u of units) { const x = f.at(u.m); on(S.b, f, k => UNIT[u.type](k, x, u.w, u, z)); }
    shops.forEach((s, i) => {
      if (VENUES.has(s.name)) return;
      const x = f.at(s.m), late = LATE.has(s.kind), dayK = late ? S.dayB : S.dayA, nightK = late ? S.nightB : S.nightA, w = s.w, goods = GOODS[s.kind] || 'goodsDark', o = { goods, tex: 'sh' + Math.floor(hash(s.m, f.a[0], i + 3) * 12), frame: s.kind === 'green' ? '#2f4a34' : s.kind === 'bar' || s.kind === 'rest' ? '#1c1a18' : '#2a2b2e' };
      on(dayK, f, k => UNIT.glass(k, x, w, o, z)); on(nightK, f, k => UNIT.shutter(k, x, w, o, z));
      if (s.name === 'Pizza al Taglio') { on(S.b, f, k => { const bx = x + w / 2 + .1; k.box(.03, .03, .85, bx, 3.45, .5, IRON); for (const side of [-1, 1]) k.card('oval', .95, .48, bx + side * .03, 3.1, .62, side * Math.PI / 2); }); return; }
      on(S.b, f, k => { const [, , pw, ph] = art.regions['s:' + s.name], sw = Math.min(w + .4, 3.4), sh = sw * ph / pw; k.box(sw + .08, sh + .08, .06, x, 3.2, z + .06, '#1d1a18'); k.card('s:' + s.name, sw, sh, x, 3.2, z + .1); });
      const pal = AWNING[f.street], ac = pal[Math.floor(hash(s.m, f.a[0]) * pal.length)];
      if (AWN.has(s.kind) && L > 2.6) on(S.b, f, k => awning(k, x, w, z, ac));
      // the stalls and tables in front, only where the lane is wide enough
      const p = f.F.at(x, 0), r = room(p[0], p[1], f.n[0], f.n[1]), at = (d, du = 0) => f.F.at(x + du, d);
      const okPlace = (pt, gap) => !placed.some(q => q.f !== f && Math.hypot(q.x - pt[0], q.z - pt[1]) < gap) && !placed.some(q => q.f === f && Math.hypot(q.x - pt[0], q.z - pt[1]) < .9);
      if ((s.kind === 'green' || s.kind === 'butch' || s.kind === 'flor') && r >= 3.1) { const pt = at(.95); if (okPlace(pt, 2.3)) { placed.push({ f, x: pt[0], z: pt[1] }); stalls.fruit[i % 3].push([pt[0], pt[1], f.F.yaw]); } }
      else if (s.kind === 'fish' && r >= 3.1) { const pt = at(.95); if (okPlace(pt, 2.3)) { placed.push({ f, x: pt[0], z: pt[1] }); stalls.fish.push([pt[0], pt[1], f.F.yaw]); } }
      else if ((s.kind === 'bar' || s.kind === 'rest' || s.kind === 'food' || s.kind === 'pizza') && r >= 3.4) {
        const high = f.street === 'pescherie' || f.street === 'ranocchi', big = r >= 4.6, ax = f.F.at(1, 0), a0 = f.F.at(0, 0), ux = ax[0] - a0[0], uz = ax[1] - a0[1];
        for (const du of [-w * .28, w * .28]) { const pt = at(high ? .85 : 1.2, du); if (!okPlace(pt, high ? 2.2 : 2.6)) continue; placed.push({ f, x: pt[0], z: pt[1] }); const j = hash(pt[0], pt[1]);
          (high ? stalls.tableH : stalls.tableL).push([pt[0], pt[1], j * 6.28]);
          // each seat is its own thing, a little off and turned, as people leave them
          for (const sgn of [-1, 1]) { const d = (high ? .56 : .66) + (hash(pt[0], pt[1], sgn) - .5) * .12, sx = pt[0] + ux * d * sgn, sz = pt[1] + uz * d * sgn, yaw = f.F.yaw + (sgn > 0 ? -Math.PI / 2 : Math.PI / 2) + (hash(sx, sz) - .5) * .7;
            (high ? stalls.stool : stalls.chair).push([sx, sz, high ? hash(sx, sz) * 6.28 : yaw]); }
          if (!high && big && du > 0) stalls.umb.push([pt[0], pt[1], f.F.yaw]); }
      }
    });
  }

  // ---------------------------------------------------------------- hanging bits: wall lanterns on iron brackets, street plaques, the Drapperie portal
  const lantern = (S, f, m, y = 4.2) => { const x = f.at(m); on(S.b, f, k => {
      k.box(.05, .34, .04, x, y, .06, IRON); k.box(.03, .03, .55, x, y + .12, .32, IRON); k.box(.02, .02, .4, x, y - .04, .24, IRON, 0, 0, -.6);
      k.glow(.2, .26, .2, x, y - .14, .58, '#ffe3a8'); k.box(.3, .06, .3, x, y + .02, .58, IRON); k.box(.18, .04, .18, x, y - .29, .58, IRON); for (const sx of [-.11, .11]) for (const sz of [-.11, .11]) k.box(.015, .28, .015, x + sx, y - .14, .58 + sz, IRON); });
    const [wx, wz] = f.F.at(x, .6); lamps.push([wx, wz, y - .2]); };
  for (const f of list) { if (f.L < 4) continue; const n = Math.floor(f.L / 9); for (let i = 0; i < Math.max(0, n); i++) if (hash(f.a[0], f.a[1], i) < .55) lantern(STREETS[f.street], f, f.L * (i + .5) / Math.max(1, n)); }
  // plaques with the lane's name at the mouths
  for (const [street, tex, at] of [['pescherie', 'plaque', 1], ['ranocchi', 'ranocchi', 1]]) { const f = list.filter(q => q.street === street)[0]; if (!f) continue; on(STREETS[street].b, f, k => k.card(tex, .75, .33, f.at(Math.min(f.L - .6, 1.5)), 2.5, .075)); }

  // ---------------------------------------------------------------- the street's own things: stalls, tables, stools, umbrellas
  const painted = parts => merge(parts.map(([geo, color]) => { const g = geo.toNonIndexed(), c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }));
  const box = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), cyl = (r0, r1, h, x, y, z, n = 10) => new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y, z);
  street = new THREE.Group(); ctx.scene.add(street);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 }), qd = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), mt = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const stand = (geo, material, spots) => { const m = new THREE.InstancedMesh(geo, material, Math.max(1, spots.length)); spots.forEach(([x, z, yaw], i) => m.setMatrixAt(i, mt.compose(new THREE.Vector3(x, 0, z), qd.setFromAxisAngle(up, yaw), one))); m.count = spots.length; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere?.(); m.frustumCulled = true; street.add(m); return m; };
  // fruit and vegetable stall: a trestle, three sloping trays with the goods, price cards, an awning of cloth over it
  const FRUIT = [[['#e0701c', '#c8281e', '#e8c83a', '#7a1f2a'], '#e0701c'], [['#c8281e', '#e8c83a', '#3d7a2a', '#a8201e'], '#c8281e'], [['#3d7a2a', '#5a9a3a', '#2f5a24', '#7ab04a'], '#3d7a2a']];
  const fruitStall = v => { const [cols] = FRUIT[v], parts = [[box(1.9, .06, .78, 0, .9, 0), WOOD]]; for (const x of [-.85, .85]) parts.push([box(.07, .9, .07, x, .45, -.3), WOOD], [box(.07, .78, .07, x, .39, .3), WOOD]);
    parts.push([box(1.9, .5, .05, 0, .98, -.38), '#3a2616']);
    for (let r = 0; r < 3; r++) { const z = -.2 + r * .26, y = 1.0 - r * .06; parts.push([box(1.8, .06, .22, 0, y, z, .28), '#8a6236']); for (let i = 0; i < 9; i++) parts.push([new THREE.SphereGeometry(.07, 6, 5).translate(-.8 + i * .2 + (r % 2) * .05, y + .1, z + .02), cols[(i + r) % 4]]); parts.push([box(.16, .1, .015, -.7 + r * .6, y + .06, z + .13, .28), '#efedea']); }
    return painted(parts); };
  const fishStall = () => { const parts = [[box(1.9, .06, .8, 0, .9, 0), '#cfd6da']]; for (const x of [-.85, .85]) parts.push([box(.07, .9, .07, x, .45, 0), '#9aa2a6']); parts.push([box(1.8, .14, .7, 0, .98, 0), '#e8f0f4']);
    for (let i = 0; i < 12; i++) { const x = -.78 + (i % 6) * .31, z = -.2 + Math.floor(i / 6) * .38; parts.push([new THREE.SphereGeometry(.1, 7, 5).scale(2.2, .5, .7).rotateY((i * 1.3) % 1 - .5).translate(x, 1.08, z), ['#b8c4cc', '#d4a8a0', '#a8b4bc', '#8a9aa4'][i % 4]]); }
    for (let i = 0; i < 4; i++) parts.push([new THREE.SphereGeometry(.05, 6, 5).translate(-.7 + i * .45, 1.08, .3), '#e8d24a']); parts.push([box(.2, .1, .02, .6, 1.14, .38), '#efedea']); return painted(parts); };
  const tableHigh = () => painted([[cyl(.36, .36, .05, 0, 1.08, 0, 18), '#6a4a2c'], [cyl(.04, .04, 1.05, 0, .52, 0, 8), '#2a2927'], [cyl(.24, .24, .03, 0, .02, 0, 16), '#2a2927']]);
  const tableLow = () => painted([[box(.74, .04, .74, 0, .74, 0), '#d8d0c0'], [cyl(.04, .04, .72, 0, .36, 0, 8), '#2a2927'], [box(.4, .03, .4, 0, .02, 0), '#2a2927']]);
  const stool = () => { const parts = [[cyl(.18, .18, .05, 0, .72, 0, 14), '#c9a06a'], [new THREE.TorusGeometry(.13, .01, 4, 14).rotateX(Math.PI / 2).translate(0, .3, 0), '#e8e6e0']];
    for (const [a, b] of [[-.1, -.1], [.1, -.1], [-.1, .1], [.1, .1]]) parts.push([cyl(.015, .015, .72, a * 1.15, .36, b * 1.15, 5), '#e8e6e0']); return painted(parts); };
  const chair = () => { const parts = [[box(.42, .04, .42, 0, .46, 0), '#3a3a3c'], [box(.42, .4, .04, 0, .7, -.19, -.08), '#3a3a3c']];
    for (const [a, b] of [[-.18, -.18], [.18, -.18], [-.18, .18], [.18, .18]]) parts.push([cyl(.012, .012, .46, a, .23, b, 5), '#2a2927']); return painted(parts); };
  const umbrella = () => painted([[cyl(.03, .03, 2.3, 0, 1.15, 0, 6), '#4a3f33'], [new THREE.ConeGeometry(1.6, .45, 10).translate(0, 2.4, 0), '#e8dfc4'], [cyl(1.6, 1.6, .06, 0, 2.2, 0, 10), '#d9ccaa']]);
  const stallMeshes = [];
  const mk = (geo, spots, mass) => { if (!spots.length) return null; const m = stand(geo, mat, spots); stallMeshes.push([m, mass]); return m; };
  const fr = stalls.fruit.map((s, v) => mk(fruitStall(v), s, 45)), fish = mk(fishStall(), stalls.fish, 55), th = mk(tableHigh(), stalls.tableH, 16), tl = mk(tableLow(), stalls.tableL, 18), st = mk(stool(), stalls.stool, 4), ch = mk(chair(), stalls.chair, 6), um = mk(umbrella(), stalls.umb, 20);
  { const specs = []; for (const [m, mass] of stallMeshes) for (let i = 0; i < m.count; i++) specs.push({ instances: [[m, i]], mass, walls: false }); if (specs.length) carveProps(ctx, street, specs); }

  // ---------------------------------------------------------------- the jazz stars in the paving of Via degli Orefici, and the Drapperie bollards
  { const orefici = list.filter(q => q.street === 'orefici'), starShape = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .22 : .5; starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const sg = new THREE.ShapeGeometry(starShape).rotateX(-Math.PI / 2), S = STREETS.orefici; let n = 0;
    for (const f of orefici) { if (f.L < 6) continue; for (const m of [f.L * .3, f.L * .7]) { if (hash(f.a[0], m) > .6) continue; const [x, z] = f.F.at(f.at(m), 2.5 + (n % 2) * .5); S.b.at(0, 0, 0, () => { S.b.shape(sg.clone().rotateY(n * .7), x, .03, z, '#1c1c1d'); S.b.shape(new THREE.ShapeGeometry(starShape).rotateX(-Math.PI / 2).scale(.78, 1, .78).rotateY(n * .7), x, .035, z, '#8a7a4a'); }); n++; } } }

  // ---------------------------------------------------------------- slab pavement per lane, over the city's own paving
  { const pav = (a, b, c, seed) => { const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'); let n = seed; const r = () => (n = (n * 75 + 74) % 65537) / 65537;
      g.fillStyle = '#6a655e'; g.fillRect(0, 0, 512, 512); for (let y = 0; y < 512; y += 64) for (let x = -r() * 90; x < 512;) { const w = 70 + r() * 110, hh = 60, v = r(); g.fillStyle = [a, b, c][Math.floor(v * 3)]; g.fillRect(x + 3, y + 3, w - 6, hh - 6); g.fillStyle = `rgba(255,255,255,${.03 + r() * .06})`; g.fillRect(x + 3, y + 3, w - 6, 8); g.fillStyle = `rgba(0,0,0,${r() * .1})`; for (let i = 0; i < 6; i++) g.fillRect(x + 8 + r() * (w - 20), y + 10 + r() * 40, 6 + r() * 14, 2); x += w; }
      const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const TEX = { pescherie: pav('#7b7a76', '#86837d', '#6f6e6c', 5), drapperie: pav('#6f747a', '#7a7f85', '#656a70', 9), clavature: pav('#a87a68', '#b4846e', '#9a6e5c', 13), orefici: pav('#86857f', '#908e88', '#7b7a76', 17), ranocchi: pav('#a2503e', '#b25c46', '#92463a', 21) };
    const LINES = { pescherie: [[56.7, 5.9], [64.5, 7.2], [82.7, 11.4], [107.2, 16.7], [135.4, 24.2], [147.5, 28.4], [170.8, 35.1]], drapperie: [[165.8, 71.6], [165.9, 68.6], [170.8, 35.1], [178.5, 0], [180.5, -8.6]],
      clavature: [[58.3, 44.1], [68.3, 46.1], [95.3, 53], [124.8, 62.1], [165.8, 71.6], [197.9, 80], [234.2, 89.5]], orefici: [[62.6, -36.2], [76.7, -32.9], [112.6, -25.1], [122.2, -23], [172.9, -11.9], [177.5, -10.9]], ranocchi: [[107.2, 16.7], [110.8, 0], [116, -24.4]] };
    const walk = (P, step) => { const out = []; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; for (let d = 0; d < L; d += step) out.push([a[0] + ux * d, a[1] + uz * d, ux, uz]); } const e = P.at(-1), q = P.at(-2); out.push([e[0], e[1], (e[0] - q[0]) / Math.hypot(e[0] - q[0], e[1] - q[1]), (e[1] - q[1]) / Math.hypot(e[0] - q[0], e[1] - q[1])]); return out; };
    const wide = (x, z, nx, nz) => { for (let d = .2; d < 6; d += .2) if (ctx.geo.inBuilding?.(x + nx * d, z + nz * d)) return Math.max(.4, d - .12); return 2.5; };
    for (const [name, P] of Object.entries(LINES)) { const pts = walk(P, 3), pos = [], uv = [], idx = []; let v = 0;
      pts.forEach(([x, z, ux, uz], i) => { const nx = -uz, nz = ux, l = wide(x, z, nx, nz), r = wide(x, z, -nx, -nz); pos.push(x + nx * l, .02, z + nz * l, x - nx * r, .02, z - nz * r); uv.push(0, v, (l + r) / 3.2, v); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } if (i < pts.length - 1) v += 3 / 3.2; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: TEX[name], roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; m.renderOrder = -1; root.add(m); } }

  // ---------------------------------------------------------------- into the scene
  day = { A: [], B: [] }; night = { A: [], B: [] }; const groups = [];
  for (const [name, S] of Object.entries(STREETS)) { const mid = list.find(q => q.street === name)?.F ?? { x: 0, z: 0 }, level = ground(mid.x, mid.z);
    const g = new THREE.Group(), dA = new THREE.Group(), nA = new THREE.Group(), dB = new THREE.Group(), nB = new THREE.Group(); root.add(g, dA, nA, dB, nB);
    S.b.finish(g, level, null); S.dayA.finish(dA, level, null); S.nightA.finish(nA, level, null); S.dayB.finish(dB, level, null); S.nightB.finish(nB, level, null);
    day.A.push(dA); night.A.push(nA); day.B.push(dB); night.B.push(nB); groups.push(g, dA, nA, dB, nB); }
  for (const g of groups) for (const m of g.children) { meshes.push(m); const p = m.geometry.attributes.position, a = m.geometry.attributes.aGround; if (a) for (let i = 0; i < p.count; i++) a.setX(i, 4096 + ground(p.getX(i), p.getZ(i))); }
  for (const [x, z, y] of lamps.slice(0, 22)) ctx.lights?.add?.({ x, y, z, color: '#ffbe6a', intensity: 1.1, radius: 7, night: true, glow: .9 });

  // a blast or a lorry takes the front off with the wall
  const hurt = new Map();
  function strip(x, y, z, r) { for (const m of meshes) { const a = m.geometry.attributes.position, p = a.array; let hit = false;
      for (let i = 0; i < p.length; i += 9) { const cx = (p[i] + p[i + 3] + p[i + 6]) / 3, cy = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, cz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3; if (Math.hypot(cx - x, cy - y, cz - z) > r) continue;
        if (!hurt.has(a)) hurt.set(a, p.slice()); p.copyWithin(i + 3, i, i + 3); p.copyWithin(i + 6, i, i + 3); hit = true; }
      if (hit) a.needsUpdate = true; } }
  const balconies = ctx.balconies?.hit;
  if (balconies) ctx.balconies.hit = (x, y, z, r = 4) => { strip(x, y, z, r * .75); return balconies(x, y, z, r); };
  ctx.bus?.on('crash', e => { if (e.wall && (e.mass || 0) * (e.speed || 0) >= 4000) strip(e.x, 1.2, e.z, 2); });
  (ctx.menders ||= []).push(far => { if (hurt.size && far(130, 30)) { for (const [a, p] of hurt) { a.array.set(p); a.needsUpdate = true; } hurt.clear(); } });

  toggle();
  ctx.quadrilatero = { toggle, list, stalls, state: () => ({ hour: hourNow(), A: a, B: b, built, dayA: day.A.map(g => g.visible), nightA: night.A.map(g => g.visible) }) };
  }
  // the map's own buildings are what the fronts hang on: draw only once they stand (and only when someone is near)
  const probe = () => { const f = list[0]; return !!ctx.geo.inBuilding?.((f.a[0] + f.b[0]) / 2 - f.n[0] * .6, (f.a[1] + f.b[1]) / 2 - f.n[1] * .6); };
  return dt => { if ((tick += dt) < .5) return; tick = 0;
    const c = ctx.camera.position;
    if (dead) return;
    try {
    if (!built) { if (Math.hypot(c.x - 130, c.z - 30) < 420 && ctx.tiles?.ready?.(130, 30) && probe()) { built = true; const t0 = performance.now(); build(); console.info('quadrilatero: built in ' + Math.round(performance.now() - t0) + ' ms'); } return; }
    root.visible = street.visible = Math.hypot(c.x - 130, c.z - 30) < 260; toggle();
    } catch (e) { dead = true; console.error('quadrilatero: layer switched off after an error:', e); } };
}
