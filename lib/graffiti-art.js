// Original street art for the university quarter, painted into one canvas atlas: spray writings in a hand-drawn stroke
// alphabet (so it looks the same on every system), hammers and sickles, tags, flyers, stickers and bed-sheet banners.
// Nothing is copied from photographs and no real person is named.
const SIZE = 2048, TALL = 3072;

// Capitals as polylines on a 4 x 6 grid, y down. Strokes are separated by '|'.
const F = {
  A: '0,6 2,0 4,6|.8,3.9 3.2,3.9', B: '0,0 0,6|0,0 3,.2 3.6,1.5 3,2.8 0,3|3,2.9 4,4.3 3.2,5.8 0,6', C: '4,1 2.8,0 1,.3 0,2 0,4 1,5.7 2.8,6 4,5',
  D: '0,0 0,6|0,0 2.6,.3 4,2 4,4 2.6,5.7 0,6', E: '4,0 0,0 0,6 4,6|0,3 3,3', F: '4,0 0,0 0,6|0,3 3,3', G: '4,1 2.8,0 1,.3 0,2 0,4 1,5.7 3,6 4,5 4,3.3 2.4,3.3',
  H: '0,0 0,6|4,0 4,6|0,3 4,3', I: '2,0 2,6', J: '3.6,0 3.6,4.8 2.6,6 1,6 0,4.8', K: '0,0 0,6|4,0 0,3.4|1.3,2.4 4,6', L: '0,0 0,6 3.6,6',
  M: '0,6 .2,0 2,3.4 3.8,0 4,6', N: '0,6 0,0 4,6 4,0', O: '2,0 .5,.8 0,3 .6,5.3 2,6 3.5,5.2 4,3 3.4,.7 2,0', P: '0,6 0,0 3,.1 4,1.5 3,3.1 0,3.2',
  Q: '2,0 .5,.8 0,3 .6,5.3 2,6 3.5,5.2 4,3 3.4,.7 2,0|2.4,4.2 4.3,6.3', R: '0,6 0,0 3,.1 4,1.5 3,3.1 0,3.2|1.8,3.2 4,6', S: '3.8,.9 2.4,0 .7,.5 .4,1.8 1.4,2.8 3,3.3 3.9,4.4 3.3,5.7 1.6,6 0,5.1',
  T: '0,0 4,0|2,0 2,6', U: '0,0 0,4.4 1,5.8 2.6,6 3.8,4.8 4,0', V: '0,0 2,6 4,0', W: '0,0 1,6 2,2.4 3,6 4,0', X: '0,0 4,6|4,0 0,6', Y: '0,0 2,3 4,0|2,3 2,6', Z: '0,0 4,0 0,6 4,6',
  0: '2,0 .5,1 0,3 .5,5 2,6 3.5,5 4,3 3.5,1 2,0|3,1.2 1,4.8', 1: '.8,1.2 2.4,0 2.4,6', 2: '.2,1.4 1.4,0 3,.1 4,1.5 3.2,3 0,6 4,6', 3: '.3,.6 2,0 3.6,.8 3.4,2.3 1.6,3 3.6,3.6 4,5 2.4,6 .2,5.4',
  4: '3,6 3,0 0,4.2 4,4.2', 5: '3.7,0 .5,0 .2,2.8 2.4,2.4 3.8,3.6 3.6,5.3 2,6 .2,5.4', 6: '3.4,0 1,1.8 0,4 1,5.8 3,5.9 4,4.5 3,3 .5,3.4', 7: '0,0 4,0 1.4,6', 8: '2,0 .6,.8 .8,2.2 3.2,3.6 3.6,5.2 2,6 .4,5.2 .8,3.6 3.2,2.2 3.4,.8 2,0', 9: '3.6,2.6 1,3 0,1.6 1,.1 3,.2 4,2 3,4.4 .8,6',
  "'": '1,0 .5,1.6', '!': '2,0 2,4|2,5.6 2,6', '.': '2,5.5 2,6', ':': '2,1.6 2,2.1|2,4.6 2,5.1', '-': '.8,3 3.2,3', '?': '.3,1.2 1.5,0 3,.2 3.8,1.5 2,3.2 2,4.2|2,5.6 2,6', '€': '4,.9 2.8,0 1.4,.8 1,3 1.4,5.2 2.8,6 4,5.1|0,2.4 2.8,2.4|0,3.7 2.6,3.7',
};
export const widthOf = ch => ch === ' ' ? 2.6 : 'I.:!'.includes(ch) ? 1.2 : ch === "'" ? 1.2 : ch === '1' ? 3 : ch === 'M' || ch === 'W' ? 4.8 : 4;
export const strokes = ch => (F[ch] || '').split('|').filter(Boolean).map(s => s.split(' ').map(p => p.split(',').map(Number)));
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const lineWidthOf = (text, gap = 1.3) => [...text].reduce((s, c) => s + widthOf(c) + gap, -gap);

// One line of spray or brush lettering with its top left corner at x, y; returns nothing. cap = letter height in pixels
export function letters(g, text, x, y, cap, colour, R, { weight = .12, wobble = .28, drip = .05, gap = 1.3, halo = true, maxW = 1e9 } = {}) {
  const k = cap / 6, sx = Math.min(k * .9, maxW / lineWidthOf(text, gap));
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = colour;
  const drips = [];
  let cx = x;
  for (const ch of text) {
    const tilt = (R() - .5) * .14, lift = (R() - .5) * cap * .08, w = widthOf(ch) * sx;
    for (const s of strokes(ch)) {
      const P = s.map(([px, py]) => { const X = cx + (px / 4) * w + (R() - .5) * wobble * k + (6 - py) * tilt * sx * .6, Y = y + py * k + lift + (R() - .5) * wobble * k; return [X, Y]; });
      const path = () => { g.beginPath(); g.moveTo(...P[0]); for (let i = 1; i < P.length; i++) { const [ax, ay] = P[i - 1], [bx, by] = P[i]; g.quadraticCurveTo((ax + bx) / 2 + (R() - .5) * wobble * k, (ay + by) / 2 + (R() - .5) * wobble * k, bx, by); } g.stroke(); };
      if (halo) { g.globalAlpha = .16; g.lineWidth = cap * weight * 2.1; path(); }
      g.globalAlpha = .93; g.lineWidth = cap * weight; path();
      if (drip && R() < drip * 3) drips.push(P[Math.floor(R() * P.length)]);
      if (halo) { g.globalAlpha = .5; for (let i = 0; i < 10; i++) { const p = P[Math.floor(R() * P.length)]; g.fillRect(p[0] + (R() - .5) * cap * .3, p[1] + (R() - .5) * cap * .3, 1.5 + R() * 1.5, 1.5 + R() * 1.5); } }
    }
    cx += w + gap * sx;
  }
  g.globalAlpha = .85;
  for (const [px, py] of drips) { const len = cap * (.12 + R() * .4); g.lineWidth = cap * weight * .32; g.beginPath(); g.moveTo(px, py); g.lineTo(px + (R() - .5) * 2, py + len); g.stroke(); g.beginPath(); g.arc(px, py + len, cap * weight * .26, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
// Lines centred in a box, each in its own colour
export function writing(g, W, H, lines, R, o = {}) {
  const pad = H * .09, step = (H - 2 * pad) / lines.length;
  lines.forEach(([text, colour], i) => {
    const cap = step * .74, natural = lineWidthOf(text) * cap / 6 * .9, w = Math.min(natural, W - 2 * pad);
    letters(g, text, (W - w) / 2 + (R() - .5) * pad, pad + i * step + step * .1, cap, colour, R, { ...o, maxW: w });
  });
}
export function hammerSickle(g, W, H, colour, R, ring) {
  const s = Math.min(W, H) / 100; g.save(); g.translate(W / 2, H / 2); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = colour;
  const shape = () => {
    // sickle: a crescent blade with its handle low on the right
    g.beginPath(); g.moveTo(-8, -40); g.bezierCurveTo(26, -38, 42, -6, 24, 18); g.bezierCurveTo(12, 32, -10, 32, -24, 18); g.bezierCurveTo(-6, 24, 12, 20, 20, 6); g.bezierCurveTo(30, -10, 22, -30, -8, -40); g.closePath(); g.fill();
    g.lineWidth = 8; g.beginPath(); g.moveTo(-21, 19); g.lineTo(-33, 33); g.stroke();
    // hammer: long handle from the lower right, head across its top
    g.lineWidth = 7.5; g.beginPath(); g.moveTo(31, 34); g.lineTo(-17, -14); g.stroke();
    g.save(); g.translate(-20, -17); g.rotate(-Math.PI / 4); g.fillRect(-15, -7, 30, 13); g.restore();
  };
  g.globalAlpha = .18; g.shadowColor = colour; g.shadowBlur = 9 * s; shape(); g.globalAlpha = .94; g.shadowBlur = 0; shape();
  if (ring) { g.lineWidth = 3.5; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 38 * Math.PI * 2 - 1, r = 45 + R() * 1.6; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
  g.lineWidth = 1.8; g.globalAlpha = .8; for (const [x, y] of [[-33, 34], [31, 35], [22, 19]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 6 + R() * 9); g.stroke(); }
  g.restore(); g.globalAlpha = 1;
}
// A writer's tag: one quick looping line with a flourish, sometimes a crown or a star
function tag(g, W, H, colour, R, extra) {
  g.strokeStyle = g.fillStyle = colour; g.lineCap = g.lineJoin = 'round';
  const name = ['ZEKO', 'MIRA', 'LUZ', 'NOVE', 'KRI', 'OTTO', 'PIKA', 'SVEVA'][Math.floor(R() * 8)];
  g.save(); g.translate(W * .06, H * .25); g.transform(1, -.06 - R() * .08, -.28, 1, H * .14, 0);
  letters(g, name, 0, 0, H * .48, colour, R, { weight: .1, wobble: 1.5, gap: .25, drip: .09, maxW: W * .82 });
  g.restore();
  g.lineWidth = H * .032; g.beginPath(); g.moveTo(W * .08, H * .86); g.bezierCurveTo(W * .35, H * (.72 + R() * .2), W * .7, H * .9, W * .94, H * (.66 + R() * .1)); g.lineTo(W * .86, H * .65); g.stroke();
  if (extra % 3 === 0) { g.beginPath(); const x = W * .3, y = H * .17; g.moveTo(x, y); g.lineTo(x - H * .02, y - H * .13); g.lineTo(x + H * .08, y - H * .05); g.lineTo(x + H * .14, y - H * .15); g.lineTo(x + H * .2, y - H * .05); g.lineTo(x + H * .3, y - H * .13); g.lineTo(x + H * .28, y); g.stroke(); }
}
function doodle(g, W, H, i, R) {
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = W * .035;
  if (i === 0) { g.strokeStyle = '#b8231f'; g.beginPath(); g.moveTo(W * .5, H * .82); g.bezierCurveTo(W * .05, H * .5, W * .18, H * .12, W * .5, H * .33); g.bezierCurveTo(W * .85, H * .1, W * .95, H * .52, W * .5, H * .82); g.stroke(); }
  else if (i === 1) { g.strokeStyle = '#1b1a1a'; g.beginPath(); g.arc(W / 2, H / 2, W * .34, .3, 6.7); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, W * .2, .5, 2.6); g.stroke(); for (const x of [.4, .6]) { g.beginPath(); g.moveTo(W * x, H * .36); g.lineTo(W * x, H * .43); g.stroke(); } }
  else if (i === 2) { g.strokeStyle = '#b8231f'; g.beginPath(); for (let k = 0; k <= 5; k++) { const a = k * 4 * Math.PI / 5 - Math.PI / 2; g[k ? 'lineTo' : 'moveTo'](W / 2 + Math.cos(a) * W * .38, H / 2 + Math.sin(a) * H * .38); } g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, W * .42, 0, 6.5); g.stroke(); }
  else {             // small handwritten lines, the way students fill a pillar
    const lines = [['SIAMO STATI QUI', '#1c1b1b'], ['TI AMO BOLOGNA', '#1d3f8a'], ['26 - 11', '#1c1b1b'], ['ERASMUS 4EVER', '#8a2430'], ['STASERA QUI?', '#1c1b1b'], ['LAUREA!!', '#1d3f8a']];
    for (let k = 0; k < 6; k++) { const [t, c] = lines[(k + Math.floor(R() * 6)) % 6]; g.save(); g.translate(W * (.04 + R() * .18), H * (.04 + k * .155)); g.rotate((R() - .5) * .14); letters(g, t, 0, 0, H * .07, c, R, { weight: .13, wobble: .8, halo: false, drip: 0, maxW: W * .74 }); g.restore(); }
  }
}
function paper(g, W, H, colour, R) {
  g.fillStyle = colour; g.beginPath(); g.moveTo(3 + R() * 6, 3 + R() * 6); g.lineTo(W - 3 - R() * 8, 2 + R() * 6); g.lineTo(W - 3 - R() * 5, H - 4 - R() * 9); g.lineTo(3 + R() * 7, H - 3 - R() * 6); g.closePath(); g.fill();
  for (let i = 0; i < 500; i++) { g.fillStyle = R() < .5 ? '#0000000d' : '#ffffff17'; g.fillRect(3 + R() * (W - 8), 3 + R() * (H - 8), 2 + R() * 5, 1 + R() * 3); }
}
const type = (g, text, x, y, size, colour, W, weight = 800) => { g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${weight} ${size}px "Helvetica Neue",Arial,sans-serif`; g.fillText(text, x, y, W); };
function flyer(g, W, H, i, R) {
  const P = [
    ['#e8e1cf', '#1d1b19', '#b3231d', ['ASSEMBLEA', 'PUBBLICA'], 'mercoledì · ore 18', 'PIAZZA VERDI'],
    ['#b92b24', '#f7ecd8', '#14110f', ['CORTEO PER', 'LA PALESTINA'], 'sabato · ore 15', 'DA PIAZZA VERDI'],
    ['#e9c13b', '#1b1917', '#7a2a86', ['CONCERTO', 'SOTTO I PORTICI'], 'venerdì sera', 'INGRESSO LIBERO'],
    ['#eeeade', '#22242a', '#1e5b9a', ['CERCASI', 'STANZA'], 'studentessa fuorisede', 'max 400 euro'],
    ['#2f7f5f', '#f2ecd9', '#e9c13b', ['SCIOPERO', 'STUDENTESCO'], 'casa, mense, borse', 'TUTTƏ IN PIAZZA'],
    ['#e7e2d6', '#171515', '#b3231d', ['CINEFORUM', 'IN FACOLTÀ'], 'ogni lunedì · ore 21', 'gratis'],
  ][i];
  const [bg, ink, accent, title, sub, foot] = P;
  paper(g, W, H, bg, R);
  title.forEach((t, k) => type(g, t, W / 2, H * (.13 + k * .12), H * .11, ink, W * .86, 900));
  g.fillStyle = accent; g.strokeStyle = accent;
  if (i === 1) { const y = H * .36, h = H * .24; g.fillStyle = '#171412'; g.fillRect(W * .18, y, W * .64, h / 3); g.fillStyle = '#efeadc'; g.fillRect(W * .18, y + h / 3, W * .64, h / 3); g.fillStyle = '#2b7a46'; g.fillRect(W * .18, y + h * 2 / 3, W * .64, h / 3); g.fillStyle = '#a3141a'; g.beginPath(); g.moveTo(W * .18, y); g.lineTo(W * .46, y + h / 2); g.lineTo(W * .18, y + h); g.fill(); }
  else if (i === 3) { for (let k = 0; k < 4; k++) g.fillRect(W * .14, H * (.38 + k * .055), W * (.72 - R() * .2), H * .014); g.fillStyle = bg; g.strokeStyle = ink; g.lineWidth = 2; for (let k = 0; k < 7; k++) { const x = W * .05 + k * W * .129; g.strokeRect(x, H * .78, W * .129, H * .2); g.save(); g.translate(x + W * .064, H * .88); g.rotate(-Math.PI / 2); type(g, 'stanza · tel.', 0, 0, H * .03, ink, H * .18, 500); g.restore(); } }
  else { g.lineWidth = W * .045; g.beginPath(); g.arc(W / 2, H * .47, W * .17, 0, 7); g.stroke(); g.beginPath(); if (i === 2) { g.arc(W * .46, H * .5, W * .045, 0, 7); g.fill(); g.fillRect(W * .495, H * .39, W * .025, H * .11); g.fillRect(W * .495, H * .39, W * .1, H * .03); } else { g.arc(W / 2, H * .47, W * .075, 0, 7); g.fill(); } }
  type(g, sub, W / 2, H * .65, H * .058, ink, W * .84, 600); type(g, foot, W / 2, H * (i === 3 ? .73 : .76), H * .062, i === 1 ? '#f7ecd8' : accent, W * .84, 800);
  if (i !== 3) for (let k = 0; k < 3; k++) { g.fillStyle = ink; g.globalAlpha = .5; g.fillRect(W * .16, H * (.83 + k * .035), W * (.68 - R() * .2), H * .011); g.globalAlpha = 1; }
  // a torn corner, showing the wall
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); const c = i % 2 ? W : 0; g.moveTo(c, 0); g.lineTo(c + (c ? -1 : 1) * W * (.08 + R() * .2), 0); g.lineTo(c + (c ? -1 : 1) * W * .06, H * .06); g.lineTo(c, H * (.08 + R() * .1)); g.fill(); g.globalCompositeOperation = 'source-over';
}
// What is left of layers of old posters
function scraps(g, W, H, R) {
  const c = ['#e8e1cf', '#dcd3be', '#b9443a', '#d8b64a', '#8fa7b8', '#efece4'];
  for (let i = 0; i < 16; i++) { const x = W * (.05 + R() * .7), y = H * (.05 + R() * .7), w = W * (.08 + R() * .25), h = H * (.06 + R() * .22); g.fillStyle = c[Math.floor(R() * c.length)]; g.beginPath(); g.moveTo(x, y); for (let k = 1; k <= 4; k++) g.lineTo(x + w * k / 4, y + (R() - .5) * h * .3); g.lineTo(x + w * (.8 + R() * .3), y + h * R()); for (let k = 4; k >= 0; k--) g.lineTo(x + w * k / 4, y + h * (.5 + R() * .6)); g.closePath(); g.fill(); g.fillStyle = '#20202060'; for (let k = 0; k < 4; k++) g.fillRect(x + w * .1, y + h * (.12 + k * .14), w * R() * .7, 2); }
}
function stickers(g, W, H, R) {
  const s = [['#d22b25', '#fff', 'NO'], ['#161616', '#f2d03c', 'DJ SET'], ['#f4f1e6', '#1d1d1d', 'free'], ['#2a7e4f', '#fff', 'BICI'], ['#1f5fa8', '#fff', 'UNIBO?'], ['#e8c22e', '#1b1b1b', 'ZEKO'], ['#e9e4da', '#b3231d', '★'], ['#7b2f8c', '#fff', 'RADIO']];
  for (let i = 0; i < 22; i++) { const [bg, fg, t] = s[Math.floor(R() * s.length)], x = 30 + R() * (W - 60), y = 24 + R() * (H - 48), r = 13 + R() * 14; g.save(); g.translate(x, y); g.rotate((R() - .5) * .8); g.fillStyle = bg; if (i % 2) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); } else g.fillRect(-r * 1.4, -r * .7, r * 2.8, r * 1.4); type(g, t, 0, 1, r * .8, fg, r * (i % 2 ? 1.7 : 2.5)); g.restore(); }
}
// Bed sheets painted by hand: creased cotton, sagging lettering, knots at the corners
function sheet(g, W, H, lines, R, flag, cloth = '#e9e4d6') {
  g.fillStyle = cloth; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { const x = R() * W, gr = g.createLinearGradient(x - 30, 0, x + 30, H * (R() - .5)); gr.addColorStop(0, '#00000000'); gr.addColorStop(.5, i % 2 ? '#0000001c' : '#ffffff55'); gr.addColorStop(1, '#00000000'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  g.strokeStyle = '#00000025'; g.lineWidth = 3; g.strokeRect(7, 7, W - 14, H - 14);
  if (flag) { const h = H - 30, w = W * .13; g.fillStyle = '#1a1716'; g.fillRect(16, 15, w, h / 3); g.fillStyle = '#fbf8ef'; g.fillRect(16, 15 + h / 3, w, h / 3); g.fillStyle = '#2b7a46'; g.fillRect(16, 15 + h * 2 / 3, w, h / 3); g.fillStyle = '#b01b20'; g.beginPath(); g.moveTo(16, 15); g.lineTo(16 + w * .55, 15 + h / 2); g.lineTo(16, 15 + h); g.fill(); g.save(); g.translate(w + 10, 0); writing(g, W - w - 14, H, lines, R, { weight: .17, halo: false, drip: .03 }); g.restore(); }
  else writing(g, W, H, lines, R, { weight: .17, halo: false, drip: .03 });
}
function flagCloth(g, W, H) {
  g.fillStyle = '#1a1716'; g.fillRect(0, 0, W, H / 3); g.fillStyle = '#eeeae0'; g.fillRect(0, H / 3, W, H / 3); g.fillStyle = '#2b7a46'; g.fillRect(0, H * 2 / 3, W, H / 3);
  g.fillStyle = '#b01b20'; g.beginPath(); g.moveTo(0, 0); g.lineTo(W * .4, H / 2); g.lineTo(0, H); g.fill();
}

const RED = '#b3201c', BLACK = '#181616', GREEN = '#1f6b3c', BLUE = '#1e3f8c', TEAL = '#19b3b8', PINK = '#d6327a';

// -> { canvas, cells: name -> { u0, v0, u1, v1, aspect } }
export function graffitiAtlas() {
  const canvas = document.createElement('canvas'); canvas.width = SIZE; canvas.height = TALL;
  const g = canvas.getContext('2d'), cells = {}, R = rnd(90127);
  let x = 0, y = 0, row = 0;
  // shelf packing with a gutter, so that mipmaps do not bleed from one piece into the next
  const cell = (name, W, H, draw) => {
    if (x + W > SIZE) { x = 0; y += row + 6; row = 0; }
    if (y + H > TALL) throw new Error('graffiti atlas full at ' + name);
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, W, H); g.clip(); draw(g, W, H); g.restore();
    cells[name] = { u0: x / SIZE, u1: (x + W) / SIZE, v0: 1 - (y + H) / TALL, v1: 1 - y / TALL, aspect: W / H };
    x += W + 6; row = Math.max(row, H);
  };
  const say = (name, W, H, lines, o) => cell(name, W, H, (g, w, h) => writing(g, w, h, lines, R, o));
  // banners first: they are the largest and opaque
  cell('bFree', 660, 250, (g, w, h) => sheet(g, w, h, [['FREE', BLACK], ['PALESTINE', RED]], R, true));
  cell('bGaza', 660, 250, (g, w, h) => sheet(g, w, h, [['PALESTINA', GREEN], ['LIBERA', RED]], R, true));
  cell('bGuerra', 660, 250, (g, w, h) => sheet(g, w, h, [['FUORI LA GUERRA', BLACK], ["DALL'UNIVERSITA'", RED]], R));
  cell('bCasa', 660, 250, (g, w, h) => sheet(g, w, h, [['CASA E STUDIO', RED], ['PER TUTTI', BLACK]], R));
  cell('flag', 360, 220, flagCloth);
  cell('blank', 120, 120, (g, w, h) => sheet(g, w, h, [], R));
  say('freeRed', 520, 250, [['FREE', RED], ['PALESTINE', RED]]);
  say('freeBlack', 660, 130, [['FREE PALESTINE', BLACK]]);
  say('freeGaza', 420, 200, [['FREE', GREEN], ['GAZA', GREEN]]);
  say('libera', 560, 230, [['PALESTINA', BLACK], ['LIBERA', RED]]);
  say('guerra', 500, 300, [['FUORI', RED], ['LA GUERRA', RED], ['DALLE AULE', RED]]);
  say('affitti', 520, 230, [['BASTA', BLACK], ['CARO AFFITTI', BLACK]]);
  say('casa', 520, 230, [['CASA PER', RED], ['TUTTI', RED]]);
  say('studio', 560, 230, [['LO STUDIO NON', BLACK], ["E' UN LUSSO", BLACK]]);
  say('notav', 460, 150, [['NO TAV', BLACK]], { weight: .2 });
  say('antifa', 500, 140, [['ANTIFA SEMPRE', BLACK]]);
  say('resist', 540, 230, [['ORA E SEMPRE', RED], ['RESISTENZA', RED]]);
  say('verdi', 560, 230, [['PIAZZA VERDI', BLUE], ["E' DI TUTTE", BLUE]]);
  say('corteo', 340, 300, [['CORTEO', BLACK], ['H 10', BLACK], ['PIAZZA', BLACK], ['VERDI', BLACK]]);
  say('saperi', 540, 130, [['SAPERI LIBERI', BLUE]]);
  cell('falce', 256, 256, (g, w, h) => hammerSickle(g, w, h, RED, R, false));
  cell('falceRing', 256, 256, (g, w, h) => hammerSickle(g, w, h, RED, R, true));
  cell('falceBlack', 256, 256, (g, w, h) => hammerSickle(g, w, h, BLACK, R, false));
  [BLACK, BLACK, TEAL, '#efece2', PINK, BLACK, BLUE, RED].forEach((c, i) => cell('tag' + i, 330, 170, (g, w, h) => tag(g, w, h, c, R, i)));
  for (let i = 0; i < 3; i++) cell('doodle' + i, 160, 160, (g, w, h) => doodle(g, w, h, i, R));
  cell('notes', 300, 360, (g, w, h) => doodle(g, w, h, 3, R));
  for (let i = 0; i < 6; i++) cell('flyer' + i, 230, 320, (g, w, h) => flyer(g, w, h, i, R));
  cell('scraps0', 320, 260, (g, w, h) => scraps(g, w, h, R));
  cell('scraps1', 320, 260, (g, w, h) => scraps(g, w, h, R));
  cell('stickers', 300, 220, (g, w, h) => stickers(g, w, h, R));
  return { canvas, cells };
}
