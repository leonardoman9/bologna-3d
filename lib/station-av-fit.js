// What fills the lower levels of Bologna Centrale: ticket machines, stampers, bins, vending, shops, the yellow and blue
// signs. All painted in the atlas of the station's lettering and merged with the rest of each level; each piece is a loose
// thing (Bake.prop). Looks from photos on Wikimedia Commons; names altered. Where they stand is mostly guessed.
import * as P from './binari-plan.js';
const { LEVEL, SIZE, FITTINGS, HALL_SHOPS } = P;
const F = '"Helvetica Neue", Arial, sans-serif';
export const YELLOW = '#ffd200', BLUE = '#123a8f';

function write(g, text, x, y, max, size, color, font = F, style = '700', align = 'center') {
  let f = size; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
  do g.font = `${style} ${f}px ${font}`; while (g.measureText(text).width > max && (f -= 1) > 8); g.fillText(text, x, y);
}
const fill = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); };

// ---- pictograms, white or black on the sign's colour, in a square of side s at (x, y)
function picto(g, kind, x, y, s, c) {
  g.save(); g.translate(x, y); g.scale(s / 40, s / 40); g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 3.4; g.lineJoin = 'round';
  g.strokeRect(1, 1, 38, 38);
  const man = (mx, my) => { disc(g, c, mx, my, 3.2); fill(g, c, mx - 3, my + 4, 6, 11); fill(g, c, mx - 3, my + 15, 2.4, 9); fill(g, c, mx + .6, my + 15, 2.4, 9); };
  if (kind === 'exit') { man(16, 8); g.beginPath(); g.moveTo(24, 20); g.lineTo(34, 20); g.moveTo(30, 15); g.lineTo(35, 20); g.lineTo(30, 25); g.stroke(); }
  else if (kind === 'lift') { g.strokeRect(8, 8, 24, 26); man(15, 11); man(25, 11); }
  else if (kind === 'train') { g.strokeRect(11, 7, 18, 22); fill(g, c, 14, 11, 12, 8); disc(g, c, 16, 24, 2); disc(g, c, 24, 24, 2); g.beginPath(); g.moveTo(14, 30); g.lineTo(9, 37); g.moveTo(26, 30); g.lineTo(31, 37); g.stroke(); }
  else if (kind === 'stairs') { g.beginPath(); g.moveTo(6, 33); for (let i = 0; i < 4; i++) { g.lineTo(6 + i * 7, 33 - (i + 1) * 6); g.lineTo(13 + i * 7, 33 - (i + 1) * 6); } g.stroke(); }
  else if (kind === 'taxi') { fill(g, c, 7, 19, 26, 9); fill(g, c, 12, 12, 16, 8); disc(g, c, 13, 30, 3.5); disc(g, c, 27, 30, 3.5); }
  else write(g, kind, 20, 22, 30, 28, c);
  g.restore();
}
function arrow(g, way, x, y, s, c) {
  g.save(); g.translate(x, y); g.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[way]); g.fillStyle = c;
  g.beginPath(); g.moveTo(0, -s / 2); g.lineTo(s / 2, 0); g.lineTo(s * .16, 0); g.lineTo(s * .16, s / 2); g.lineTo(-s * .16, s / 2); g.lineTo(-s * .16, 0); g.lineTo(-s / 2, 0); g.closePath(); g.fill(); g.restore();
}
// a direction sign as in the Italian stations: yellow for the way out, blue for trains and services, Italian over English
export const direction = (S, text, sub, { icon = 'exit', way = 'up', bg = YELLOW } = {}) => S.art(`dir|${text}|${sub}|${icon}|${way}|${bg}`, 512, 112, (g, w, h) => {
  const fg = bg === YELLOW ? '#111' : '#fff'; fill(g, bg, 0, 0, w, h); fill(g, 'rgba(0,0,0,.25)', 0, h - 4, w, 4);
  picto(g, icon, 18, 22, 68, fg); write(g, text, 104, 42, w - 190, 46, fg, F, '700', 'left'); write(g, sub, 104, 86, w - 190, 28, fg, F, '400', 'left'); arrow(g, way, w - 48, h / 2, 62, fg);
});
export const platformSquare = (S, n) => S.art('bin' + n, 128, 128, (g, w) => { fill(g, BLUE, 0, 0, w, w); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 50, 0, 6.29); g.stroke(); write(g, String(n), 64, 68, 76, 66, '#fff'); });
const trackPlate = S => S.art('plate', 640, 56, (g, w, h) => { fill(g, '#f3f1ea', 0, 0, w, h); g.strokeStyle = '#c0141c'; g.lineWidth = 6; g.beginPath(); g.arc(28, 28, 18, 0, 6.29); g.moveTo(15, 15); g.lineTo(41, 41); g.stroke(); write(g, 'Vietato attraversare i binari', 58, 29, 300, 30, '#a3131a', F, '700', 'left'); write(g, 'Do not cross the tracks', 380, 29, 250, 24, '#222', F, '400', 'left'); });
const bigNumber = (S, n) => S.art('big' + n, 192, 160, (g, w, h) => { fill(g, '#eceee9', 0, 0, w, h); write(g, String(n), w / 2, h / 2 + 6, w - 12, 150, BLUE); });
const liftBox = S => S.art('liftbox', 144, 176, (g, w, h) => { fill(g, '#1a3c94', 0, 0, w, h); fill(g, '#f7f9ff', 6, 6, w - 12, h - 12); disc(g, '#4d8fd1', 72, 66, 46); picto(g, 'lift', 44, 38, 56, '#fff'); write(g, 'Uscita', 72, 135, 120, 30, '#10245c'); write(g, 'Exit', 72, 158, 120, 18, '#10245c', F, '400'); });

// ---- the fronts of the machines
const FRONTS = {
  tvm: [128, 240, (g, w, h) => { fill(g, '#b51d24', 0, 0, w, h); fill(g, '#8d141a', 0, 0, w, 34); write(g, 'BIGLIETTI · Tickets', 64, 18, 118, 15, '#fff'); fill(g, '#d9dde0', 10, 42, 108, 82); fill(g, '#1c58b0', 15, 47, 98, 72); write(g, 'Scegli il treno', 64, 62, 90, 13, '#fff'); for (let i = 0; i < 4; i++) fill(g, i % 2 ? '#f4b400' : '#e8eef6', 20 + (i % 2) * 47, 74 + (i >> 1) * 22, 42, 17); for (let i = 0; i < 12; i++) fill(g, '#cfd3d6', 18 + (i % 3) * 17, 134 + Math.floor(i / 3) * 14, 13, 10); fill(g, '#222', 80, 136, 36, 8); fill(g, '#2bbb55', 80, 150, 36, 6); fill(g, '#555a60', 80, 166, 36, 22); fill(g, '#222', 24, 198, 80, 14); write(g, 'Trenitaglia', 64, 226, 110, 19, '#fff', 'Georgia, serif', 'italic 700'); }],
  itv: [128, 240, (g, w, h) => { fill(g, '#5c1018', 0, 0, w, h); write(g, 'Itallo', 64, 24, 110, 30, '#fff', 'Georgia, serif', 'italic 700'); fill(g, '#c9ccd0', 14, 46, 100, 86); fill(g, '#2a0a10', 19, 51, 90, 76); write(g, 'Il tuo biglietto', 64, 72, 82, 13, '#fff'); fill(g, '#c8102e', 30, 88, 68, 24); write(g, 'TOCCA QUI', 64, 100, 60, 12, '#fff'); fill(g, '#111', 34, 146, 60, 8); fill(g, '#d8b04a', 34, 162, 60, 4); fill(g, '#222', 24, 196, 80, 14); }],
  val: [64, 96, (g, w, h) => { fill(g, '#f2c500', 0, 0, w, h); fill(g, '#16202c', 8, 8, 48, 24); write(g, 'OK', 32, 21, 40, 15, '#6cff8a'); write(g, 'CONVALIDA', 32, 46, 58, 12, '#111'); write(g, 'Validate', 32, 60, 58, 9, '#111'); fill(g, '#222', 14, 70, 36, 6); arrow(g, 'down', 32, 86, 14, '#111'); }],
  bin: [256, 208, (g, w, h) => { fill(g, '#8b9095', 0, 0, w, h); [['#e8c21c', 'PLASTICA'], ['#1f66b8', 'CARTA'], ['#2f8f4a', 'VETRO'], ['#5b5f64', 'RESIDUO']].forEach(([c, t], i) => { fill(g, c, i * 64 + 4, 6, 56, h - 30); disc(g, '#1c1e21', i * 64 + 32, 46, 18); write(g, t, i * 64 + 32, 96, 52, 14, '#fff'); }); fill(g, '#3a3d42', 0, h - 18, w, 18); }],
  vend: [144, 256, (g, w, h) => { fill(g, '#2a2f38', 0, 0, w, h); fill(g, '#c8202c', 0, 0, w, 30); write(g, 'BIBITE & SNACK', 72, 16, 134, 17, '#fff'); fill(g, '#dce9f0', 8, 36, 100, 176); const C = ['#d02828', '#2a63c0', '#f0a020', '#3a9a50', '#eee', '#7a3fa0']; for (let r = 0; r < 5; r++) { fill(g, '#6a727c', 8, 66 + r * 34, 100, 4); for (let i = 0; i < 5; i++) { const c = C[(r * 2 + i) % C.length]; fill(g, c, 14 + i * 19, 44 + r * 34, 12, 22); fill(g, '#333', 17 + i * 19, 40 + r * 34, 6, 4); } } fill(g, '#c9ccd0', 114, 60, 22, 70); fill(g, '#112', 117, 64, 16, 14); for (let i = 0; i < 6; i++) fill(g, '#555', 117 + (i % 2) * 9, 84 + (i >> 1) * 10, 7, 7); fill(g, '#111', 14, 222, 90, 24); }],
  totem: [128, 384, (g, w, h) => { fill(g, YELLOW, 0, 0, w, h); write(g, 'Uscita', 64, 30, 116, 30, '#111'); write(g, 'Exit', 64, 56, 116, 20, '#111', F, '400'); picto(g, 'exit', 34, 72, 60, '#111'); [['train', 'Binari', '16–19'], ['lift', 'Ascensori', 'Lifts'], ['taxi', 'Taxi', 'Kiss&Ride'], ['i', 'Informazioni', 'Information']].forEach(([k, a, b], i) => { const y = 142 + i * 58; fill(g, BLUE, 4, y, 120, 54); picto(g, k, 9, y + 12, 30, '#fff'); write(g, a, 44, y + 18, 76, 17, '#fff', F, '700', 'left'); write(g, b, 44, y + 39, 76, 14, '#fff', F, '400', 'left'); }); }],
  sos: [64, 224, (g, w, h) => { fill(g, '#c01820', 0, 0, w, h); write(g, 'SOS', 32, 30, 58, 28, '#fff'); fill(g, '#d8dadc', 14, 56, 36, 46); for (let i = 0; i < 5; i++) fill(g, '#444', 19, 62 + i * 8, 26, 3); disc(g, '#f2c500', 32, 126, 13); write(g, 'Emergenza', 32, 160, 60, 12, '#fff'); write(g, 'Help point', 32, 176, 60, 11, '#fff', F, '400'); }],
  cassa: [128, 256, (g, w, h) => { fill(g, '#1b4f9c', 0, 0, w, h); fill(g, '#fff', 36, 10, 56, 56); write(g, 'P', 64, 41, 50, 46, '#1b4f9c'); write(g, 'CASSA', 64, 86, 118, 24, '#fff'); write(g, 'PARCHEGGIO', 64, 108, 118, 17, '#fff'); fill(g, '#0d1a2c', 18, 126, 92, 46); write(g, 'Inserire il ticket', 64, 149, 84, 11, '#7fd6ff'); fill(g, '#111', 30, 188, 68, 8); for (let i = 0; i < 6; i++) disc(g, '#cfd3d6', 36 + (i % 3) * 28, 212 + (i >> 1 & 1) * 20, 7); }],
};
const BODY = { tvm: '#9c1a20', itv: '#4a0d14', val: '#d7b000', bin: '#7d8287', vend: '#a3232b', totem: '#d9b400', sos: '#a8141c', cassa: '#173f80' };

// a flat picture facing `face`, centred on (u, d), from y0 up; lit: not shaded
export function panel(B, r, u, d, y0, w, h, face, o = { lit: true }) {
  const s = face[0] === '+' ? 1 : -1;
  if (face[1] === 'd') B.quad('signs', [u + s * w / 2, y0, d], [u - s * w / 2, y0, d], [u - s * w / 2, y0 + h, d], [u + s * w / 2, y0 + h, d], '#fff', { uv: r, ...o });
  else B.quad('signs', [u, y0, d - s * w / 2], [u, y0, d + s * w / 2], [u, y0 + h, d + s * w / 2], [u, y0 + h, d - s * w / 2], '#fff', { uv: r, ...o });
}
// a sign hung from the roof at `top`, readable from both sides, along 'u' or 'd'
export function hang(B, r, u, y, d, along, w, h, top) {
  const [du, dd] = along === 'u' ? [0, .025] : [.025, 0];
  B.box('plain', u - (along === 'u' ? w / 2 : .02), u + (along === 'u' ? w / 2 : .02), y - h / 2, y + h / 2, d - (along === 'u' ? .02 : w / 2), d + (along === 'u' ? .02 : w / 2), '#3a3e44', { bottom: true });
  panel(B, r, u - du, d - dd, y - h / 2, w, h, along === 'u' ? '-d' : '-u', { glow: true }); panel(B, r, u + du, d + dd, y - h / 2, w, h, along === 'u' ? '+d' : '+u', { glow: true });
  for (const s of [-w * .4, w * .4]) { const [a, b] = along === 'u' ? [u + s, d] : [u, d + s]; B.rod('plain', [a, y + h / 2, b], [a, top, b], .03, '#55595e'); }
  const a = along === 'u' ? w / 2 + .03 : .07, b = along === 'u' ? .07 : w / 2 + .03;
  B.prop(u - a, u + a, y - h / 2 - .01, top + .01, d - b, d + b, { mass: 9 });
}

// the machines and furniture of one level (lib/binari-plan.js FITTINGS), each solid until knocked over
export function fittings(B, signs, y, unblock) {
  for (const [kind, u, d, at, face] of FITTINGS) {
    if (at !== y) continue;
    const [w, t, h] = SIZE[kind], alongU = face[1] === 'd', s = face[0] === '+' ? 1 : -1, hu = (alongU ? w : t) / 2, hd = (alongU ? t : w) / 2;
    B.prop(u - hu - .03, u + hu + .03, y, y + h + .03, d - hd - .03, d + hd + .03, { mass: kind === 'val' || kind === 'bin' ? 14 : kind === 'sos' || kind === 'totem' ? 30 : 90, ...unblock(u, d, y) });
    const [fw, fh, paint] = FRONTS[kind], r = signs.art('front-' + kind, fw, fh, paint);
    const out = (k) => alongU ? [u, d + s * k] : [u + s * k, d];
    if (kind === 'val') { B.box('plain', u - .04, u + .04, y, y + h - .42, d - .04, d + .04, '#8b9096'); B.box('plain', u - hu, u + hu, y + h - .42, y + h, d - hd, d + hd, BODY[kind]); panel(B, r, ...out(t / 2 + .012), y + h - .42, w, .42, face); }
    else { B.box('plain', u - hu, u + hu, y, y + h, d - hd, d + hd, BODY[kind], { bottom: true }); panel(B, r, ...out(t / 2 + .012), y + .04, w - .04, h - .08, face);
      if (kind === 'totem') panel(B, r, ...out(-t / 2 - .012), y + .04, w - .04, h - .08, (s > 0 ? '-' : '+') + face[1]); }
  }
}

// ---- shop signs: each with its own lettering, ground, frame and drawing
const cup = (g, x, y, c) => { fill(g, c, x - 16, y - 8, 28, 22); g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.arc(x + 14, y + 1, 8, -1.6, 1.6); g.stroke(); fill(g, c, x - 20, y + 17, 38, 4); for (const k of [-8, 2]) { g.beginPath(); g.moveTo(x + k, y - 13); g.bezierCurveTo(x + k + 8, y - 20, x + k - 8, y - 24, x + k, y - 32); g.stroke(); } };
const frame = (g, w, h, c, k = 5) => { g.strokeStyle = c; g.lineWidth = k; g.strokeRect(k + 2, k + 2, w - 2 * k - 4, h - 2 * k - 4); };
const BRANDS = {
  chef: (g, w, h) => { fill(g, '#3a2015', 0, 0, w, h); frame(g, w, h, '#c9a15a'); cup(g, 62, 54, '#f3e3c2'); write(g, 'Chef Espresso', 286, 46, 360, 52, '#f3e3c2', 'Georgia, serif', 'italic 700'); write(g, 'CAFFÈ · PANINI · PIADINE', 286, 82, 340, 18, '#c9a15a'); },
  club: (g, w, h) => { fill(g, '#2a2d34', 0, 0, w, h); g.fillStyle = '#c4122f'; g.beginPath(); g.moveTo(0, h); g.lineTo(92, 0); g.lineTo(130, 0); g.lineTo(38, h); g.fill(); write(g, 'Frecciarosa', 300, 42, 320, 50, '#fff', F, 'italic 700'); write(g, 'C L U B  ·  sala riservata', 300, 80, 320, 20, '#d9c08a'); fill(g, '#c4122f', 140, 98, 320, 4); },
  lounge: (g, w, h) => { fill(g, '#5c1018', 0, 0, w, h); frame(g, w, h, '#d8b04a', 3); write(g, 'Itallo', 170, 52, 220, 64, '#fff', 'Georgia, serif', 'italic 700'); fill(g, '#d8b04a', 292, 20, 3, 70); write(g, 'LOUNGE', 402, 55, 180, 34, '#d8b04a', '"Gill Sans", sans-serif', '400'); },
  bar: (g, w, h) => { fill(g, '#163b2c', 0, 0, w, h); frame(g, w, h, '#d9b45a'); cup(g, 66, 54, '#d9b45a'); cup(g, 440, 54, '#d9b45a'); write(g, 'Bar della Stazione', 254, 58, 300, 46, '#f6ecd0', 'Georgia, serif', 'italic 700'); },
  edicola: (g, w, h) => { fill(g, '#f1e7cd', 0, 0, w, h); frame(g, w, h, '#1f4a32', 8); for (const x of [42, 424]) { fill(g, '#fff', x, 26, 48, 58); fill(g, '#1f4a32', x + 5, 32, 38, 8); for (let i = 0; i < 5; i++) fill(g, '#777', x + 5, 46 + i * 7, 38, 3); } write(g, 'EDICOLA', 256, 48, 300, 54, '#1f4a32', '"Times New Roman", serif'); write(g, 'giornali · libri · biglietti bus', 256, 84, 300, 19, '#7a1f1f', 'Georgia, serif', 'italic 400'); },
  tickets: (g, w, h) => { fill(g, '#0f4c3a', 0, 0, w, h); fill(g, '#c4122f', 0, h - 16, w, 16); write(g, 'Trenitaglia', 160, 45, 260, 46, '#fff', 'Georgia, serif', 'italic 700'); fill(g, '#fff', 310, 18, 3, 58); write(g, 'Biglietteria', 408, 34, 180, 32, '#fff'); write(g, 'Tickets', 408, 68, 180, 22, '#cfe4da', F, '400'); },
  info: (g, w, h) => { fill(g, BLUE, 0, 0, w, h); disc(g, '#fff', 62, 55, 36); write(g, 'i', 62, 58, 40, 52, BLUE, 'Georgia, serif', 'italic 700'); write(g, 'Informazioni', 296, 42, 350, 46, '#fff'); write(g, 'Customer service', 296, 82, 350, 24, '#bcd0ff', F, '400'); },
};
const brand = (S, k) => S.art('brand-' + k, 512, 112, BRANDS[k]);
// the shelves behind a counter
const shelves = (S, kind) => S.art('shelves-' + kind, 384, 192, (g, w, h) => {
  const [bg, wood, ...C] = { chef: ['#5a3a28', '#b88a54', '#f3e3c2', '#c0392b', '#e2a13a', '#7a9a4a'], bar: ['#20342c', '#8a6a3a', '#3a9a6a', '#d9b45a', '#a33', '#e8e8e0'], edicola: ['#d9d2c0', '#6a5a44', '#c0262c', '#1f66b8', '#f0b020', '#2f8f4a', '#fff'], club: ['#2a2d34', '#777d86', '#c4122f', '#e8e8ea', '#d9c08a'], lounge: ['#3c0a10', '#a07c3a', '#c8102e', '#f0e6d0', '#d8b04a'] }[kind];
  fill(g, bg, 0, 0, w, h);
  for (let r = 0, k = 0; r < 4; r++) { fill(g, wood, 0, 40 + r * 46, w, 6); for (let x = 8; x < w - 16; k++) { const bw = 10 + (k * 7) % 14, bh = 18 + (k * 11) % 20; fill(g, C[(k * 3 + r) % C.length], x, 40 + r * 46 - bh, bw, bh); if (kind === 'edicola') fill(g, 'rgba(0,0,0,.4)', x + 2, 46 + r * 46 - bh, bw - 4, 3); else fill(g, 'rgba(255,255,255,.35)', x + 2, 42 + r * 46 - bh, 3, bh - 4); x += bw + 4; } }
});
const menu = S => S.art('menu', 256, 144, (g, w, h) => { fill(g, '#14100d', 0, 0, w, h); write(g, 'LISTINO', 128, 18, 200, 22, '#f2c94c'); [['Caffè', '1,30'], ['Cappuccino', '1,70'], ['Brioche', '1,50'], ['Piadina crudo', '6,00'], ['Acqua 0,5 l', '1,20']].forEach(([a, b], i) => { write(g, a, 14, 44 + i * 22, 160, 17, '#fff', F, '400', 'left'); write(g, '€ ' + b, 242, 44 + i * 22, 70, 17, '#fff', F, '400', 'right'); }); });

// a shop's fascia with its sign, and the shelves at its back looking to smaller `back` side
function fascia(B, signs, k, u, d, y, w, face) {
  const s = face[0] === '+' ? 1 : -1, sw = Math.min(4.6, w);
  B.box('plain', u - sw / 2 - .12, u + sw / 2 + .12, y + 2.72, y + 3.78, d - .06, d + .06, '#2b2e33', { bottom: true });
  panel(B, brand(signs, k), u, d + s * .072, y + 2.75, sw, 1.0, face, { glow: true });
  B.prop(u - w / 2 - .02, u + w / 2 + .02, y + 2.71, y + 3.8, d - .1, d + .1, { mass: 30 });
}
export function hallShops(B, signs, unblock) {
  const H = LEVEL.hall, d0 = P.HALL.d0;
  for (const [a, b, kind] of HALL_SHOPS) {
    const u = (a + b) / 2, w = b - a;
    panel(B, shelves(signs, kind), u, d0 + .12, H + .9, w - .4, 1.8, '+d');
    B.box('speck', a, b, H, H + .88, d0 + .05, d0 + .5, '#5b4a3c'); B.prop(a - .02, b + .02, H, H + 2.72, d0 + .03, d0 + .52, { mass: 120 });
    for (const x of [a, b]) { B.quad('glass', [x, H, d0 + .55], [x, H, 116], [x, H + 2.7, 116], [x, H + 2.7, d0 + .55], '#cfe0e2'); B.box('plain', x - .05, x + .05, H + 2.7, H + 2.76, d0, 117, '#8b9096'); }
    B.prop(u - w / 2 + 1.39, u + w / 2 - 1.39, H, H + 1.14, 116.19, 117.0, { mass: 140, ...unblock(u, 116.6, H) });
    B.box('speck', u - w / 2 + 1.5, u + w / 2 - 1.5, H, H + 1.05, 116.25, 116.93, kind === 'chef' ? '#8a5a36' : kind === 'club' ? '#5a5f68' : '#6d2028');
    B.box('plain', u - w / 2 + 1.42, u + w / 2 - 1.42, H + 1.05, H + 1.12, 116.2, 116.98, '#e9e7e2', { bottom: true });
    fascia(B, signs, kind, u, 117, H, w, '+d');
    for (const x of [a + .4, b - .4]) B.rod('plain', [x, H + 3.78, 117], [x, H + P.HALL.h, 117], .04, '#55595e');
    if (kind === 'chef') { panel(B, menu(signs), u + w / 2 - 1.3, d0 + .2, H + 1.9, 1.5, .85, '+d', { glow: true }); }
  }
}
// the four counters of the hall (P.HALL_COUNTERS): an open-backed ring with the shelves behind whoever serves
export function hallCounters(B, signs, unblock) {
  const H = LEVEL.hall, KIND = { 'BIGLIETTERIA · TICKETS': 'tickets', BAR: 'bar', EDICOLA: 'edicola', INFORMAZIONI: 'info' };
  for (const [u, d, w, t, name] of P.HALL_COUNTERS) {
    const k = KIND[name], l = u - w / 2, r = u + w / 2, f = d - t / 2, z = d + t / 2, col = k === 'tickets' ? '#3f6f5e' : k === 'bar' ? '#4a3222' : k === 'edicola' ? '#2f5a40' : '#2c4a86';
    B.prop(l - .11, r + .11, H, H + 1.13, f - .11, z + .11, { mass: 160, ...unblock(u, d, H) });
    for (const [a, b, c, e] of [[l, r, f, f + .6], [l, l + .3, f + .6, z], [r - .3, r, f + .6, z], [l + .3, r - .3, z - .3, z]]) { B.box('speck', a, b, H, H + 1.05, c, e, col); B.box('plain', a - .06, b + .06, H + 1.05, H + 1.11, c - .06, e + .06, '#e9e7e2', { bottom: true }); }
    if (k === 'tickets') for (let x = l + 1.4; x < r - 1; x += 2.6) { B.quad('glass', [x - 1.1, H + 1.11, f + .1], [x + 1.1, H + 1.11, f + .1], [x + 1.1, H + 2.1, f + .1], [x - 1.1, H + 2.1, f + .1], '#d4e2e2'); B.box('plain', x - .25, x + .25, H + 1.11, H + 1.5, f + .35, f + .42, '#22262c'); B.prop(x - 1.12, x + 1.12, H + 1.1, H + 2.12, f + .08, f + .45, { mass: 8 }); }
    if (k === 'bar' || k === 'edicola') { panel(B, shelves(signs, k), u, z - .32, H + 1.15, w - .8, 1.4, '-d'); B.box('plain', l + .35, r - .35, H + 1.11, H + 2.6, z - .3, z - .24, '#2b2e33'); B.prop(l + .33, r - .33, H + 1.1, H + 2.62, z - .34, z - .22, { mass: 40 }); }
    if (k === 'bar') { B.box('plain', u - 2.4, u - 1.7, H + 1.11, H + 1.55, f + .1, f + .5, '#b9bdc2'); B.prop(u - 2.42, u - 1.68, H + 1.1, H + 1.57, f + .08, f + .52, { mass: 20 }); }
    fascia(B, signs, k, u, f + .1, H, Math.min(w, 6), '-d');
    for (const x of [-Math.min(w, 6) / 2 + .2, Math.min(w, 6) / 2 - .2]) B.rod('plain', [u + x, H + 3.78, f + .1], [u + x, H + P.HALL.h, f + .1], .04, '#55595e');
  }
}

// the Alta Velocita platforms: numbers, the plates on the track edge, the ways out, the lamps under the slanting fascia,
// glazed rooms, steel doors and hydrant cabinets on the walls beyond the tracks
export function platformDress(B, signs) {
  const { u0, u1, platforms, pits, h } = P.AV, A = LEVEL.av, top = A + h, plate = trackPlate(signs);
  platforms.forEach(([p0, p1], i) => {
    const c = (p0 + p1) / 2, nums = i ? [18, 19] : [16, 17];
    B.floor('speck', u0, u1, c - .2, c + .2, A + .007, '#6f6a68');
    for (const [edge, s] of [[p0, -1], [p1, 1]]) for (let u = u0 + 12; u < u1 - 8; u += 30) { const d = edge + s * .012; panel(B, plate, u, d, A - .36, 3.6, .31, s > 0 ? '+d' : '-d'); }
    P.AV_COLUMNS.filter(q => q[1] === c).forEach(([u], k) => {
      for (const [d, face] of [[c - .562, '-d'], [c + .562, '+d']]) panel(B, platformSquare(signs, nums[face === '-d' ? 0 : 1]), u, d, A + 2.0, .5, .5, face);
      if (k % 4 === 1) for (const [x, face] of [[u - .562, '-u'], [u + .562, '+u']]) panel(B, bigNumber(signs, nums[k % 8 < 4 ? 0 : 1]), x, c, A + 2.7, .96, .8, face);
      if (k % 4 === 3) for (const [x, face] of [[u - .562, '-u'], [u + .562, '+u']]) panel(B, liftBox(signs), x, c, A + 2.2, .7, .86, face, { glow: true });
    });
    for (const S of P.TO_TRAINS) if ((S.b0 + S.b1) / 2 > p0 && (S.b0 + S.b1) / 2 < p1) { const x = S.a0 + (S.a0 > S.a1 ? 3 : -3);
      hang(B, direction(signs, 'Uscita', 'Exit · Sala Alta Velocità', { way: S.a1 > S.a0 ? 'right' : 'left' }), x, A + 3.0, c, 'd', 2.6, .57, top); }
  });
  for (const [d, s] of [[pits[0][0], 1], [pits[2][1], -1]]) {
    const face = s > 0 ? '+d' : '-d';
    for (let u = u0 + 9, k = 0; u < u1 - 10; u += 17, k++) {
      const z = d + s * .03;
      if (k % 3 === 0) { B.wallU('glass', u - 3.5, u + 3.5, z, A - .1, A + 3.1, '#e6f0ee'); for (let x = u - 3.5; x <= u + 3.5; x += 1.4) B.wallU('plain', x - .05, x + .05, z + s * .006, A - .1, A + 3.1, '#c8cbc6'); B.wallU('plain', u - 3.55, u + 3.55, z + s * .008, A + 3.1, A + 3.22, '#8d9290'); }
      else { B.wallU('plain', u - 1, u + 1, z, A, A + 2.2, '#82878b'); B.wallU('plain', u - .015, u + .015, z + s * .006, A, A + 2.2, '#4d5155');
        panel(B, signs.art('idrante', 96, 128, (g, w, h) => { fill(g, '#c01820', 0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16); write(g, 'IDRANTE', 48, 48, 74, 18, '#fff'); disc(g, '#fff', 48, 86, 18); disc(g, '#c01820', 48, 86, 9); }), u + 2.4, z + s * .006, A + .5, .7, .95, face);
        panel(B, platformSquare(signs, d < 130 ? 16 : 19), u - 2.2, z + s * .006, A + 1.8, .6, .6, face); }
    }
  }
  // the round lamps along the lower edge of the slanting fascia
  for (const d of [127.6, 134.6]) for (let u = u0 + 4; u < u1 - 2; u += 6) B.floor('plain', u - .16, u + .16, d - .16, d + .16, A + 3.99, '#e6dcff', { glow: true });
}

// underpasses: the way up to each platform, and clocks
export function underDress(B, signs) {
  const U = LEVEL.under;
  for (const S of P.STAIRS) if (S.surf && S.corridor !== undefined && S.platform) {
    const C = P.CORRIDORS[S.corridor], s = Math.sign(S.a1 - S.a0), d = (S.b0 + S.b1) / 2;
    panel(B, direction(signs, 'Binari ' + S.platform.tracks, 'Platforms', { icon: 'stairs', bg: BLUE, way: 'up' }), S.a0 - s * .09, d, U + 2.38, 2.2, .48, s > 0 ? '-u' : '+u', { glow: true });
    B.prop(S.a0 - s * .09 - .03, S.a0 - s * .09 + .03, U + 2.37, U + 2.88, d - 1.12, d + 1.12, { mass: 9 });
  }
  const clock = signs.art('clock', 128, 128, (g) => { fill(g, '#2b2e33', 0, 0, 128, 128); disc(g, '#f4f4f0', 64, 64, 56); g.strokeStyle = '#15171a'; for (let h = 0; h < 12; h++) { const a = h / 12 * 6.283; g.lineWidth = 5; g.beginPath(); g.moveTo(64 + Math.sin(a) * 44, 64 - Math.cos(a) * 44); g.lineTo(64 + Math.sin(a) * 53, 64 - Math.cos(a) * 53); g.stroke(); } g.lineWidth = 8; g.beginPath(); g.moveTo(34, 47); g.lineTo(64, 64); g.lineTo(78, 24); g.stroke(); });
  for (const C of P.CORRIDORS) for (let d = C.d0 + 21; d < C.d1 - 8; d += 48) { hang(B, clock, C.u, U + 2.55, d, 'u', .5, .5, U + P.UNDER_H); hang(B, direction(signs, 'Uscita', 'Exit · Piazza Medaglie d\'Oro', { way: 'down' }), C.u, U + 2.58, d + 6, 'u', 2.6, .57, U + P.UNDER_H); }
}
// the Alta Velocita hall and the Kiss&Ride: the yellow and blue signs hung from the roof
export function hallSigns(B, signs) {
  const H = LEVEL.hall, top = H + P.HALL.h;
  for (const u of [-112, -66, -12]) { hang(B, direction(signs, 'Binari 16–19', 'Platforms · Alta Velocità', { icon: 'train', bg: BLUE, way: 'down' }), u, H + 3.5, 132, 'd', 3.2, .7, top);
    hang(B, direction(signs, 'Uscita', 'Exit · Kiss&Ride · Taxi', { way: 'up' }), u, H + 3.5, 138.5, 'd', 3.2, .7, top); }
}
export function kissSigns(B, signs) {
  const K = LEVEL.kiss, top = K + P.KISS.h;
  for (const u of [-168, -118, -72, -24, 18]) { hang(B, direction(signs, 'Uscita · Binari', 'Exit · Trains', { way: 'right' }), u, top - .5, 118.5, 'd', 2.6, .57, top);
    hang(B, direction(signs, 'Taxi', 'Kiss&Ride', { icon: 'taxi', way: 'left' }), u, top - .5, 147, 'd', 2.6, .57, top); }
}
