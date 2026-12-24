// Painted textures of the Cinema Modernissimo, all drawn here from scratch: the peacock-feather vault, the coffered
// ceiling, the blue diamond bands, the brass scroll railing, the lettering, the red velvet and a few invented posters.
import * as THREE from 'three';

const rnd = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
function tex(w, h, draw, { repeat = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h, rnd(w * 31 + h));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const speckle = (g, w, h, r, n, cols, s = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(r() * w, r() * h, 1 + r() * s, 1 + r() * s); } };
const poly = (g, pts, fill, stroke, lw = 2) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
const diamond = (g, x, y, a, b, fill, stroke, lw) => poly(g, [[x, y - b], [x + a, y], [x, y + b], [x - a, y]], fill, stroke, lw);

// One Art Deco capital at a time: round O, D and C, pointed M, as on the sign. Returns the advance width.
function letter(g, ch, x, y, h, lw) {
  const w = { O: h, C: h * .9, D: h * .74, M: h * .92, E: h * .56, R: h * .56, N: h * .72, I: lw, S: h * .52, A: h * .76, B: h * .52, Z: h * .66, ' ': h * .42 }[ch] ?? h * .5;
  g.lineWidth = lw; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.beginPath(); const r = h / 2, L = (...p) => p.forEach((q, i) => i ? g.lineTo(x + q[0], y + q[1]) : g.moveTo(x + q[0], y + q[1]));
  if (ch === 'O') g.arc(x + r, y + r, r - lw / 2, 0, 7);
  else if (ch === 'C') g.arc(x + r, y + r, r - lw / 2, .7, Math.PI * 2 - .7);
  else if (ch === 'D') { L([lw / 2, 0], [lw / 2, h]); g.moveTo(x, y + lw / 2); g.lineTo(x + w - r, y + lw / 2); g.arc(x + w - r, y + r, r - lw / 2, -Math.PI / 2, Math.PI / 2); g.lineTo(x, y + h - lw / 2); }
  else if (ch === 'M') L([lw / 2, h], [w * .2, 0], [w / 2, h * .68], [w * .8, 0], [w - lw / 2, h]);
  else if (ch === 'E') { L([w, lw / 2], [lw / 2, lw / 2], [lw / 2, h - lw / 2], [w, h - lw / 2]); L([lw, r], [w * .8, r]); }
  else if (ch === 'R') { L([lw / 2, h], [lw / 2, lw / 2], [w * .55, lw / 2]); g.arc(x + w * .55, y + h * .27, h * .25, -Math.PI / 2, Math.PI / 2); g.lineTo(x, y + h * .52); L([w * .45, h * .52], [w, h]); }
  else if (ch === 'B') { L([lw / 2, h], [lw / 2, lw / 2], [w * .5, lw / 2]); g.arc(x + w * .5, y + h * .25, h * .23, -Math.PI / 2, Math.PI / 2); g.lineTo(x, y + h * .48); g.moveTo(x + w * .5, y + h * .48); g.arc(x + w * .5, y + h * .73, h * .25, -Math.PI / 2, Math.PI / 2); g.lineTo(x, y + h - lw / 2); }
  else if (ch === 'N') L([lw / 2, h], [lw / 2, 0], [w - lw / 2, h], [w - lw / 2, 0]);
  else if (ch === 'I') L([lw / 2, 0], [lw / 2, h]);
  else if (ch === 'S') { const q = h * .25 - lw / 4; g.arc(x + w / 2, y + q + lw / 2, q, -.25, Math.PI / 2, true); g.arc(x + w / 2, y + h - q - lw / 2, q, -Math.PI / 2, Math.PI - .25); }
  else if (ch === 'A') { L([lw / 2, h], [w / 2, 0], [w - lw / 2, h]); L([w * .22, h * .68], [w * .78, h * .68]); }
  else if (ch === 'Z') L([0, lw / 2], [w, lw / 2], [0, h - lw / 2], [w, h - lw / 2]);
  g.stroke(); return w;
}
export function lettering(g, text, cx, cy, h, width, color, lw = h * .1) {
  const gap = h * .2, probe = document.createElement('canvas').getContext('2d');
  const total = [...text].reduce((s, ch) => s + letter(probe, ch, 0, 0, h, lw) + gap, -gap), k = Math.min(1, width / total);
  g.save(); g.translate(cx - total * k / 2, cy - h / 2); g.scale(k, 1); g.strokeStyle = color; let x = 0;
  for (const ch of text) x += letter(g, ch, x, 0, h, lw) + gap; g.restore();
}

export function art() {
  const T = {};
  T.plain = tex(8, 8, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 8); });
  T.plaster = tex(256, 256, (g, w, h, r) => { g.fillStyle = '#f4f0ea'; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 2600, ['#00000008', '#ffffff30'], 3); });
  T.concrete = tex(256, 256, (g, w, h, r) => { g.fillStyle = '#e8e4de'; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 3000, ['#00000012', '#ffffff20'], 4); for (let i = 0; i < 9; i++) { g.strokeStyle = '#00000012'; g.lineWidth = 6 + r() * 14; const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 20, h); g.stroke(); } });
  T.wood = tex(512, 512, (g, w, h, r) => { for (let i = 0; i < 16; i++) for (let j = -1; j < 4; j++) { g.fillStyle = ['#a8663a', '#b57344', '#9c5c33', '#bd7d4c'][(r() * 4) | 0]; const x = j * 170 + (i % 3) * 57; g.fillRect(x, i * 32, 169, 31); } for (let i = 0; i < 700; i++) { g.strokeStyle = r() < .5 ? '#4a240f30' : '#e8b88820'; g.beginPath(); const y = r() * h, x = r() * w; g.moveTo(x, y); g.lineTo(x + 30 + r() * 80, y + (r() - .5) * 2); g.stroke(); } });
  T.carpet = tex(256, 256, (g, w, h, r) => { g.fillStyle = '#a81420'; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 7000, ['#60000840', '#e0404030'], 2); });
  T.velvet = tex(256, 256, (g, w, h, r) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 4000, ['#00000018', '#ffffff25'], 2); });
  // bar floor: large black and white triangles running diagonally
  T.checker = tex(256, 256, g => { g.fillStyle = '#e9e5da'; g.fillRect(0, 0, 256, 256); poly(g, [[0, 0], [128, 0], [256, 128], [256, 256], [128, 256], [0, 128]], '#17171a'); poly(g, [[0, 256], [0, 192], [64, 256]], '#17171a'); poly(g, [[256, 0], [192, 0], [256, 64]], '#17171a'); });
  // corridor floor: cream terrazzo tiles with a rectangle of terracotta Greek key (one repeat along the corridor)
  T.mosaic = tex(1024, 768, (g, w, h, r) => { g.fillStyle = '#e6dccb'; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 14000, ['#9a7a6038', '#fff9ec60', '#b0654a24'], 3);
    g.strokeStyle = '#00000016'; g.lineWidth = 2; for (let x = 0; x <= w; x += 73) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 73) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const red = '#9a4a38', x0 = 90, y0 = 110, x1 = w - 90, y1 = h - 110, B = 70; g.fillStyle = '#f0e6d4'; g.fillRect(x0, y0, x1 - x0, B); g.fillRect(x0, y1 - B, x1 - x0, B); g.fillRect(x0, y0, B, y1 - y0); g.fillRect(x1 - B, y0, B, y1 - y0);
    g.strokeStyle = red; g.lineWidth = 9; g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.strokeRect(x0 + B, y0 + B, x1 - x0 - 2 * B, y1 - y0 - 2 * B);
    const key = (len, f) => { const n = Math.round(len / 58), q = len / n; g.lineWidth = 7; for (let i = 0; i < n; i++) { g.beginPath(); [[0, 52], [0, 18], [.72, 18], [.72, 40], [.36, 40], [.36, 30]].forEach(([a, b], k) => g[k ? 'lineTo' : 'moveTo'](...f(i * q + a * q + 4, b))); g.stroke(); } };
    key(x1 - x0 - 2 * B, (a, b) => [x0 + B + a, y0 + b]); key(x1 - x0 - 2 * B, (a, b) => [x1 - B - a, y1 - b]); key(y1 - y0 - 2 * B, (a, b) => [x0 + b, y1 - B - a]); key(y1 - y0 - 2 * B, (a, b) => [x1 - b, y0 + B + a]); });
  // corridor ceiling: tan square panels
  T.tiles = tex(256, 256, (g, w, h, r) => { g.fillStyle = '#c4a07a'; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 1500, ['#00000010', '#ffffff18'], 2); g.strokeStyle = '#8c6d50'; g.lineWidth = 4; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(128, 0); g.lineTo(128, h); g.moveTo(0, 128); g.lineTo(w, 128); g.stroke(); });
  // front of the bar counter: a patchwork of slanted blue-grey and dark panels
  T.patch = tex(512, 128, (g, w, h, r) => { g.fillStyle = '#4a4c52'; g.fillRect(0, 0, w, h); const C = ['#5d6672', '#2c2d32', '#8b8680', '#39465a', '#6d6a66', '#1f2023']; for (let i = 0; i < 8; i++) { const x = i * 64; poly(g, [[x, 0], [x + 64, 0], [x + 24, h]], C[(i * 5) % 6]); poly(g, [[x + 64, 0], [x + 88, h], [x + 24, h]], C[(i * 7 + 2) % 6]); } speckle(g, w, h, r, 2500, ['#ffffff14', '#00000030'], 3); });
  // the yellow speech bubble of the Caffe Pathe
  T.pathe = tex(512, 320, (g, w, h) => { g.fillStyle = '#f5cf1e'; g.beginPath(); g.ellipse(230, 120, 215, 108, -.08, 0, 7); g.fill(); poly(g, [[110, 200], [72, 262], [190, 218]], '#f5cf1e'); g.beginPath(); g.ellipse(466, 110, 34, 56, .5, 0, 7); g.fill();
    g.fillStyle = '#2b251c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 118px Futura, "Trebuchet MS", sans-serif'; g.fillText('PATHÉ', 230, 126, 340); g.fillText('!', 466, 112); g.fillStyle = '#3a2a1c'; g.font = '700 50px Futura, "Trebuchet MS", sans-serif'; g.fillText('CAFFÈ PATHÉ', 270, 292, 420); }, { repeat: false });
  T.marble = tex(256, 256, (g, w, h, r) => { g.fillStyle = '#e4d8c2'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = ['#a8916c30', '#ffffff50', '#8a6f4a25'][i % 3]; g.lineWidth = .5 + r() * 2; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 40, y - 50, x + 60, y + 40, x + 120, y + 10); g.stroke(); } });
  // the coves: big golden plumes, each ending in a peacock eye, on a pale green ground
  T.feathers = tex(512, 512, (g, w, h, r) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#d79a3a'); sky.addColorStop(.6, '#e9c46c'); sky.addColorStop(1, '#a9c7a6'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const plume = (x, y) => {
      g.fillStyle = '#f2cf78'; g.strokeStyle = '#a86e24'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y - 40); g.bezierCurveTo(x + 112, y + 40, x + 104, y + 190, x, y + 236); g.bezierCurveTo(x - 104, y + 190, x - 112, y + 40, x, y - 40); g.fill(); g.stroke();
      for (let k = 0; k < 13; k++) for (const s of [-1, 1]) { g.strokeStyle = k % 2 ? '#c5852b' : '#fce7a6'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y + 4 + k * 14); g.quadraticCurveTo(x + s * 46, y - 10 + k * 14, x + s * (50 + 40 * Math.sin((k + 1) / 15 * Math.PI)), y - 34 + k * 14.5); g.stroke(); }
      for (const [rx, ry, c] of [[46, 56, '#c9a648'], [36, 45, '#5f9a78'], [25, 32, '#d8b45a'], [18, 24, '#2f6f8c'], [9, 13, '#1d2a52']]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y + 165, rx, ry, 0, 0, 7); g.fill(); }
    };
    for (let i = -1; i < 4; i++) { plume(i * 170 + 127, -30); plume(i * 170 + 42, 200); }
    g.fillStyle = '#b4874030'; for (let i = 0; i < 900; i++) g.fillRect(r() * w, r() * h, 2, 2);
  });
  // central ceiling: bands of wavy lines round the coffers, painted corners with blue scrolls
  const scroll = (g, x, y, q, dir, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (let t = 0; t < 10.5; t += .25) { const k = q * (1 - t / 12.5); g[t ? 'lineTo' : 'moveTo'](x + Math.cos(t * dir) * k, y + Math.sin(t * dir) * k); } g.stroke(); };
  T.ceiling = tex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#e9cb92'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c29759'; g.lineWidth = 7; for (let y = 10; y < h; y += 22) { g.beginPath(); for (let x = 0; x <= w; x += 8) g[x ? 'lineTo' : 'moveTo'](x, y + Math.sin(x / 30) * 8); g.stroke(); }
    g.fillStyle = '#efd7a4'; g.fillRect(150, 0, w - 300, 96); g.fillRect(150, h - 96, w - 300, 96); g.lineWidth = 4; for (const y of [18, 40, 62, 84, h - 84, h - 62, h - 40, h - 18]) { g.beginPath(); g.moveTo(150, y); g.lineTo(w - 150, y); g.stroke(); }
    for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) { g.save(); g.translate(cx, cy); g.scale(sx, sy); poly(g, [[0, 0], [330, 0], [220, 100], [100, 220], [0, 330]], '#efdcc4', '#4a70a4', 8);
      for (let i = 0; i < 4; i++) for (const [a, b] of [[48 + i * 66, 36], [36, 48 + i * 66]]) { scroll(g, a, b, 30, 1, '#3d649c', 9); }
      diamond(g, 112, 112, 58, 58, '#dfa49c', '#41689a', 7); diamond(g, 112, 112, 30, 30, '#f3d98c'); g.restore(); }
    for (const [m, c, lw] of [[10, '#b98a3c', 14], [30, '#44699c', 8]]) { g.strokeStyle = c; g.lineWidth = lw; g.strokeRect(m, m, w - m * 2, h - m * 2); }
  });
  // nine lit coffers: a pale star in a field of blue scrolls and pink triangles, between beams of blue diamonds
  T.skylight = tex(768, 768, (g, w, h) => {
    g.fillStyle = '#e8d3a6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { g.save(); g.translate(i * 256 + 128, j * 256 + 128); g.fillStyle = '#fdf1dc'; g.fillRect(-112, -112, 224, 224);
      for (let q = 0; q < 4; q++) { g.save(); g.rotate(q * Math.PI / 2); g.fillStyle = '#7f9ac4'; g.beginPath(); g.moveTo(-112, -112); g.lineTo(112, -112); g.quadraticCurveTo(0, -18, -112, -112); g.fill(); poly(g, [[-52, -96], [52, -96], [0, -44]], '#d9a49c', '#fdf1dc', 4);
        for (const s of [-1, 1]) { scroll(g, s * 78, -82, 24, s, '#fdf1dc', 6); scroll(g, s * 94, -46, 14, -s, '#4a70a4', 5); } g.restore(); }
      diamond(g, 0, 0, 62, 62, '#f2dcae', '#c79a5c', 5); diamond(g, 0, 0, 34, 34, '#d9a49c', '#fdf1dc', 4); g.strokeStyle = '#4a70a4'; g.lineWidth = 6; g.strokeRect(-112, -112, 224, 224); g.restore(); }
    for (let i = 0; i <= 3; i++) { g.fillStyle = '#c29a58'; g.fillRect(i * 256 - 15, 0, 30, h); g.fillRect(0, i * 256 - 15, w, 30); }
    for (let i = 0; i <= 3; i++) for (let k = 8; k < 768; k += 24) { diamond(g, i * 256, k, 9, 11, '#356a92'); diamond(g, k, i * 256, 11, 9, '#356a92'); }
    for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) diamond(g, i * 256, j * 256, 26, 26, '#e8c878', '#33588c', 6);
  }, { repeat: false });
  // pilaster and arch band: a row of blue diamonds between gold fillets (runs along v)
  T.band = tex(128, 128, g => { g.fillStyle = '#ecd9ae'; g.fillRect(0, 0, 128, 128); for (const [x, c, l] of [[8, '#b88a3e', 12], [120, '#b88a3e', 12], [26, '#4d6f9c', 5], [102, '#4d6f9c', 5]]) { g.fillStyle = c; g.fillRect(x - l / 2, 0, l, 128); } diamond(g, 64, 32, 26, 32, '#3d6290', '#e8c878', 4); diamond(g, 64, 96, 26, 32, '#3d6290', '#e8c878', 4); diamond(g, 64, 32, 9, 11, '#e9c36a'); diamond(g, 64, 96, 9, 11, '#e9c36a'); });
  // balcony fascia: blue and green triangles above a cream moulding (runs along u)
  T.frieze = tex(128, 128, g => { g.fillStyle = '#e8cf98'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#b88a3e'; g.fillRect(0, 0, 128, 10); g.fillRect(0, 62, 128, 8); for (let i = 0; i < 4; i++) { poly(g, [[i * 32, 58], [i * 32 + 16, 20], [i * 32 + 32, 58]], '#40628e'); poly(g, [[i * 32 + 6, 16], [i * 32 + 16, 42], [i * 32 + 26, 16]], '#87ac97'); } g.fillStyle = '#f4e4bc'; g.fillRect(0, 70, 128, 40); g.fillStyle = '#a97f38'; g.fillRect(0, 112, 128, 16); });
  // brass railing with scrolls, one 1.1 m panel
  T.rail = tex(256, 256, g => {
    g.strokeStyle = '#e2bd68'; g.lineCap = 'round';
    for (const [x, l] of [[8, 9], [70, 5], [186, 5], [248, 9]]) { g.lineWidth = l; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    g.lineWidth = 12; for (const y of [8, 46, 232]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    g.lineWidth = 6; for (const s of [-1, 1]) for (const [cy, turn] of [[98, 1], [182, -1]]) { g.beginPath(); for (let t = 0; t < 9.5; t += .2) { const q = 34 - t * 3.1; g[t ? 'lineTo' : 'moveTo'](128 + s * (30 - Math.cos(t) * q * .9), cy + turn * Math.sin(t) * q); } g.stroke(); g.beginPath(); g.moveTo(128 + s * 2, 46); g.bezierCurveTo(128 + s * 2, 120, 128 + s * 45, 150, 128 + s * 6, 232); g.stroke(); }
    for (let x = 20; x < 256; x += 36) { g.beginPath(); g.arc(x + 4, 27, 9, 0, 7); g.stroke(); }
  });
  const sign = (w, h, bg, fg, text, size, lw) => tex(w, h, g => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20); } lettering(g, text, w / 2, h / 2, size, w - 50, fg, lw); }, { repeat: false });
  T.plaque = sign(1024, 128, '#ead6a8', '#9c3a24', 'MODERNISSIMO', 74, 11);
  T.ronzani = sign(512, 96, '#d9c396', '#7c6440', 'BIRRA RONZANI', 50, 7);
  T.gold = sign(2048, 256, null, '#e8b860', 'MODERNISSIMO', 180, 32);
  T.cinema = sign(512, 128, null, '#f4efe4', 'CINEMA', 100, 12);
  T.curtain = tex(256, 512, (g, w, h) => { for (let x = 0; x < w; x++) { const k = Math.pow(.5 + .5 * Math.sin(x / w * Math.PI * 16 + Math.sin(x / 19) * 1.3), 1.4); g.fillStyle = `rgb(${96 + 140 * k | 0},${4 + 20 * k | 0},${12 + 22 * k | 0})`; g.fillRect(x, 0, 1, h); } const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#00000070'); s.addColorStop(.3, '#00000000'); s.addColorStop(1, '#00000020'); g.fillStyle = s; g.fillRect(0, 0, w, h); });
  T.fringe = tex(256, 64, (g, w, h) => { g.fillStyle = '#d9a62e'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 6) { g.fillStyle = x % 12 ? '#f4ce5a' : '#a8761c'; g.fillRect(x, 16, 3, h); } g.fillStyle = '#8a1018'; g.fillRect(0, 0, w, 10); });
  // bottles on lit shelves behind the bar
  T.bottles = tex(1024, 256, (g, w, h, r) => { g.fillStyle = '#b9b0a4'; g.fillRect(0, 0, w, h); for (const y of [118, 238]) { g.fillStyle = '#141212'; g.fillRect(0, y, w, 9); for (let x = 10; x < w - 20; x += 24 + r() * 12) { const c = ['#2f5a34', '#7a3a18', '#d8d2c0', '#8a1c1c', '#1d3050', '#c89a3c'][(r() * 6) | 0], bh = 55 + r() * 40, bw = 14 + r() * 7; g.fillStyle = c; g.fillRect(x, y - bh * .68, bw, bh * .68); g.fillRect(x + bw * .33, y - bh, bw * .34, bh * .34); g.fillStyle = '#ffffff55'; g.fillRect(x + 2, y - bh * .66, 2, bh * .6); g.fillStyle = '#efe6d0'; g.fillRect(x + 1, y - bh * .45, bw - 2, bh * .18); } } });
  // invented posters, four on one sheet
  T.posters = tex(1024, 384, (g, w, h) => {
    const P = [['#f2c64a', '#23407a', '#c8321e', 'LUNA', 'ROSSA'], ['#1d2b55', '#f0e6c8', '#e8a23a', 'LE DUE', 'TORRI'], ['#e8ddc4', '#1e5a50', '#a82838', 'IL GATTO', 'ARTISTA'], ['#b4322a', '#f4ead0', '#1c1c24', 'PORTICI', 'NOTTURNI']];
    P.forEach(([bg, a, b, l1, l2], i) => { g.save(); g.translate(i * 256, 0); g.fillStyle = bg; g.fillRect(0, 0, 256, 384); g.strokeStyle = a; g.lineWidth = 8; g.strokeRect(10, 10, 236, 364);
      if (i === 0) { g.fillStyle = b; g.beginPath(); g.arc(128, 150, 78, 0, 7); g.fill(); g.fillStyle = a; poly(g, [[60, 270], [128, 130], [196, 270]], a); }
      if (i === 1) { g.fillStyle = b; g.beginPath(); g.arc(180, 80, 34, 0, 7); g.fill(); poly(g, [[78, 280], [84, 70], [112, 70], [118, 280]], a); poly(g, [[132, 280], [150, 140], [176, 144], [170, 280]], a); }
      if (i === 2) { g.fillStyle = a; g.beginPath(); g.ellipse(128, 210, 55, 70, 0, 0, 7); g.arc(128, 130, 42, 0, 7); g.fill(); poly(g, [[90, 115], [92, 66], [122, 96]], a); poly(g, [[166, 115], [164, 66], [134, 96]], a); g.fillStyle = bg; for (const x of [112, 144]) { g.beginPath(); g.arc(x, 128, 8, 0, 7); g.fill(); } }
      if (i === 3) { g.strokeStyle = a; g.lineWidth = 9; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(34 + k * 66, 270); g.lineTo(34 + k * 66, 160); g.arc(63 + k * 66, 160, 29, Math.PI, 0); g.lineTo(92 + k * 66, 270); g.stroke(); } }
      g.fillStyle = i === 1 ? a : b; g.textAlign = 'center'; g.font = '700 38px Futura, "Trebuchet MS", sans-serif'; g.fillText(l1, 128, 316); g.fillText(l2, 128, 358); g.restore(); });
  }, { repeat: false });
  T.coffer = tex(512, 512, (g, w, h) => { g.fillStyle = '#e6d8b8'; g.fillRect(0, 0, w, h); for (const [m, c, l] of [[14, '#b39460', 14], [40, '#527190', 6], [60, '#c8ac74', 18], [96, '#f2e8d0', 24], [130, '#8a9a80', 5]]) { g.strokeStyle = c; g.lineWidth = l; g.strokeRect(m, m, w - m * 2, h - m * 2); } for (let x = 60; x < w - 50; x += 28) for (const y of [40, h - 40]) { diamond(g, x, y, 9, 9, '#527190'); diamond(g, y, x, 9, 9, '#527190'); } });
  return T;
}
