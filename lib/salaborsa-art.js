// Every painted surface of Salaborsa, drawn here on canvases: nothing is copied from photographs.
import * as THREE from 'three';

const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function paint(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const speckle = (g, w, h, r, n, cols, s = 3) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(r() * w, r() * h, 1 + r() * s, 1 + r() * s); } };
const veins = (g, w, h, r, n, c) => { g.strokeStyle = c; for (let i = 0; i < n; i++) { let x = r() * w, y = r() * h; g.lineWidth = .5 + r() * 1.5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo(x += (r() - .5) * 90, y += (r() - .3) * 50); g.stroke(); } };
const ring = (g, x, y, r, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const rosette = (g, x, y, r, c, n = 8) => { g.fillStyle = c; for (let i = 0; i < n; i++) { const a = i / n * 6.283; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .45, r * .2, a, 0, 7); g.fill(); } disc(g, x, y, r * .25, c); };
// a line of small figures (dentils, meanders, palmettes) along a band
const band = (g, x, y, w, h, c) => { g.fillStyle = c; for (let u = x; u < x + w - h * .4; u += h * 1.1) { g.fillRect(u, y, h * .55, h); g.fillRect(u + h * .55, y + h * .35, h * .35, h * .3); } };

// The coffered iron ceiling of the hall: dark wood squares, ochre frames, gilded rosettes. One tile is 2 x 2 coffers.
export const coffers = () => paint(512, 512, (g, n) => {
  const r = rnd(5); g.fillStyle = '#7a4f2a'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const x = i * 256, y = j * 256;
    g.fillStyle = '#c69a55'; g.fillRect(x + 12, y + 12, 232, 232); g.fillStyle = '#5d3a20'; g.fillRect(x + 26, y + 26, 204, 204);
    band(g, x + 30, y + 30, 198, 12, '#d9b46c'); band(g, x + 30, y + 214, 198, 12, '#d9b46c');
    g.fillStyle = '#b98a48'; g.fillRect(x + 52, y + 52, 152, 152); g.fillStyle = '#4a2c18'; g.fillRect(x + 66, y + 66, 124, 124);
    g.save(); g.translate(x + 128, y + 128); g.rotate(Math.PI / 4); g.strokeStyle = '#d9b46c'; g.lineWidth = 6; g.strokeRect(-42, -42, 84, 84); g.restore();
    rosette(g, x + 128, y + 128, 38, '#e2c07a'); for (const [a, b] of [[80, 80], [176, 80], [80, 176], [176, 176]]) rosette(g, x + a, y + b, 11, '#c99c58', 6);
  }
  speckle(g, n, n, r, 4000, ['#0000001c', '#fff0c012']);
});
// The painted spandrels between the highest arches: a medallion in gilded scrollwork
export const spandrel = () => paint(512, 256, (g, w, h) => {
  g.fillStyle = '#8a5b30'; g.fillRect(0, 0, w, h); g.fillStyle = '#c99f5c'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); band(g, 0, 18, w, 12, '#e0be7a');
  const cx = w / 2, cy = h / 2 + 8;
  g.strokeStyle = '#dcb871'; g.lineWidth = 7; g.lineCap = 'round';
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(cx + s * 76, cy + 60 - k * 46); g.bezierCurveTo(cx + s * 150, cy + 90 - k * 70, cx + s * 210, cy - 10 - k * 24, cx + s * (160 + k * 20), cy - 36 + k * 12); g.arc(cx + s * (150 + k * 20), cy - 30 + k * 12, 14, 0, 4.5, s < 0); g.stroke(); }
  disc(g, cx, cy, 82, '#4d2f1a'); ring(g, cx, cy, 82, '#e0be7a', 12); ring(g, cx, cy, 62, '#b98a48', 6);
  g.fillStyle = '#a97c49'; g.beginPath(); g.ellipse(cx - 4, cy - 14, 22, 28, -.2, 0, 7); g.fill(); g.beginPath(); g.moveTo(cx - 40, cy + 52); g.quadraticCurveTo(cx, cy, cx + 40, cy + 52); g.fill();   // a head in profile
  for (const x of [34, w - 34]) rosette(g, x, 70, 22, '#d9b46c');
});
// Under the galleries: cream ceiling with ochre geometric panels
export const panels = () => paint(512, 512, (g, n) => {
  g.fillStyle = '#e9d9ae'; g.fillRect(0, 0, n, n); g.strokeStyle = '#a88a4f';
  for (const [a, lw] of [[14, 12], [36, 3], [70, 7], [86, 2]]) { g.lineWidth = lw; g.strokeRect(a, a, n - 2 * a, n - 2 * a); }
  for (let u = 40; u < n - 50; u += 26) for (const [x, y] of [[u, 42], [u, n - 62], [42, u], [n - 62, u]]) { g.lineWidth = 3; g.strokeRect(x, y, 18, 18); g.strokeRect(x + 5, y + 5, 8, 8); }
  g.lineWidth = 6; g.beginPath(); g.moveTo(256, 110); g.bezierCurveTo(330, 110, 300, 210, 400, 256); g.bezierCurveTo(300, 302, 330, 402, 256, 402); g.bezierCurveTo(182, 402, 212, 302, 112, 256); g.bezierCurveTo(212, 210, 182, 110, 256, 110); g.stroke();
  rosette(g, 256, 256, 62, '#a9783f', 10); rosette(g, 256, 256, 30, '#e9d9ae'); for (const [x, y] of [[130, 130], [382, 130], [130, 382], [382, 382]]) rosette(g, x, y, 24, '#b9975a');
});
export const stucco = () => paint(256, 256, (g, n) => { const r = rnd(11); g.fillStyle = '#e8d6a8'; g.fillRect(0, 0, n, n); speckle(g, n, n, r, 2600, ['#8a6a3a14', '#fff8e020'], 4); });
export const marble = (base, vein, seed) => paint(512, 512, (g, n) => { const r = rnd(seed); g.fillStyle = base; g.fillRect(0, 0, n, n); speckle(g, n, n, r, 3000, ['#ffffff14', '#00000012'], 6); veins(g, n, n, r, 34, vein); });
export const terrazzo = () => paint(512, 512, (g, n) => { const r = rnd(17); g.fillStyle = '#cfc4ad'; g.fillRect(0, 0, n, n); speckle(g, n, n, r, 9000, ['#8d7a66', '#efe9da', '#6b5b4c', '#b59a80'], 4); });
// One tile: 4 x 4 panes of the glass floor in their white steel grid
export const glassFloor = () => paint(512, 512, (g, n) => {
  g.clearRect(0, 0, n, n); const s = n / 4;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `rgba(182,208,196,${.2 + ((i * 3 + j) % 4) * .025})`; g.fillRect(i * s, j * s, s, s);
    g.fillStyle = '#ffffff2e'; g.beginPath(); g.moveTo(i * s + 12, j * s + 12); g.lineTo(i * s + 60, j * s + 12); g.lineTo(i * s + 12, j * s + 80); g.fill();
    g.strokeStyle = '#dfe2d8'; g.lineWidth = 7; g.strokeRect(i * s + 1, j * s + 1, s - 2, s - 2); g.strokeStyle = '#8d968f'; g.lineWidth = 2; g.strokeRect(i * s + 7, j * s + 7, s - 14, s - 14); }
});
export const skylight = () => paint(256, 256, (g, n) => {
  g.clearRect(0, 0, n, n); g.fillStyle = '#d8e6ee40'; g.fillRect(0, 0, n, n); g.fillStyle = '#e9e4d4';
  for (let i = 0; i <= 4; i++) { g.fillRect(i * 64 - 3, 0, 6, n); g.fillRect(0, i * 64 - 3, n, 6); }
  for (const [x, y] of [[32, 32], [224, 32], [32, 224], [224, 224]]) { ring(g, x, y, 20, '#c9bc9a', 6); ring(g, x, y, 9, '#c9bc9a', 4); }
});
// The wrought iron of the balconies: scrolls in the outer quarters, a pale panel in the middle. One tile is one length of rail.
export const railing = () => paint(768, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.strokeStyle = '#1d1b19'; g.fillStyle = '#1d1b19'; g.lineCap = 'round';
  g.fillRect(0, 0, w, 16); g.fillRect(0, 40, w, 7); g.fillRect(0, h - 40, w, 8); g.fillRect(0, h - 10, w, 10);
  for (const x of [4, 196, 572, 764]) g.fillRect(x - 5, 0, 10, h);
  g.lineWidth = 7;
  const curl = (x, y, r, s) => { g.beginPath(); for (let a = 0; a <= 4.8; a += .2) { const k = r * (1 - a / 6.5), px = x + s * Math.cos(a) * k, py = y - Math.sin(a) * k; a ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); };
  for (const x of [100, 668]) { g.fillRect(x - 4, 45, 8, h - 85); for (const s of [-1, 1]) { for (const [y, r] of [[88, 34], [146, 30], [192, 24]]) curl(x + s * (r + 6), y, r, -s); curl(x + s * 58, 28, 13, s); } }
  for (let x = 30; x < w; x += 46) curl(x, h - 22, 12, 1);
  g.fillStyle = '#d9d3c0'; g.fillRect(222, 66, 324, 122); g.lineWidth = 9; g.strokeRect(222, 66, 324, 122);
}, true);
// Spines of books on five shelves; the same tile serves every bookcase
export const books = () => paint(512, 512, (g, n) => {
  const r = rnd(23), cols = ['#8d3a2c', '#2f4a6b', '#d9cdb0', '#355c45', '#c58a32', '#6b3b5a', '#e8e4d8', '#33302d', '#a9552f', '#5d7f8a', '#b9a27a'];
  g.fillStyle = '#3c2716'; g.fillRect(0, 0, n, n);
  for (let row = 0; row < 4; row++) { const y0 = row * 128; let x = 6; while (x < n - 14) { const w = 7 + r() * 14, hh = 74 + r() * 36; if (r() < .06) { x += 12; continue; } g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x, y0 + 116 - hh, w - 1, hh); g.fillStyle = '#f2e8cc80'; g.fillRect(x + 1, y0 + 116 - hh + 10, w - 3, 5); if (r() < .7) g.fillRect(x + 1, y0 + 100, w - 3, 8); x += w; }
    g.fillStyle = '#a9713f'; g.fillRect(0, y0 + 116, n, 12); }
  g.fillStyle = '#a9713f'; g.fillRect(0, 0, 8, n); g.fillRect(n - 8, 0, 8, n);
});
// Magazines shown face out; the titles are invented
export const magazines = () => paint(512, 256, (g, w, h) => {
  const r = rnd(31), titles = ['il cinema', 'OPERA', 'città', 'DANZA', 'domani', 'ARCHI', 'jazz', 'scienze', 'viaggi', 'teatro', 'FOTO', 'lettere'];
  g.fillStyle = '#8a5a34'; g.fillRect(0, 0, w, h);
  titles.forEach((t, i) => { const x = (i % 6) * 85 + 4, y = Math.floor(i / 6) * 128 + 4; g.fillStyle = '#b9bdb8'; g.fillRect(x, y, 78, 120); g.fillStyle = `hsl(${r() * 360},${30 + r() * 40}%,${30 + r() * 45}%)`; g.fillRect(x + 8, y + 12, 62, 92); g.fillStyle = `hsl(${r() * 360},50%,${55 + r() * 30}%)`; g.beginPath(); g.ellipse(x + 39, y + 70, 14 + r() * 12, 20 + r() * 12, r() * 3, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 15px Georgia,serif'; g.textAlign = 'center'; g.fillText(t, x + 39, y + 30, 58); });
}, false);
// Arched iron and glass doors in the outer walls, with a lit room full of shelves behind them
export const doorway = () => paint(256, 512, (g, w, h) => {
  const r = rnd(43); g.fillStyle = '#e6dfc8'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c9c0a5'; g.fillRect(0, 360, w, 152); for (let k = 0; k < 3; k++) { g.fillStyle = '#7a5130'; g.fillRect(14 + k * 84, 190, 64, 200); for (let y = 196; y < 370; y += 30) for (let x = 18 + k * 84; x < 72 + k * 84; x += 6) { g.fillStyle = `hsl(${r() * 360},40%,${30 + r() * 45}%)`; g.fillRect(x, y + r() * 6, 5, 24); } }
  for (let x = 30; x < w; x += 70) { g.fillStyle = '#fffef2'; g.fillRect(x, 60 + (x % 3) * 20, 40, 8); }
  g.fillStyle = '#1f1c1a'; g.fillRect(0, h - 90, w, 90); for (const x of [0, 58, 122, 184, 246]) g.fillRect(x, 0, 10, h); for (const y of [0, 130, 230, 330, h - 96]) g.fillRect(0, y, w, 8); g.fillRect(121, 0, 14, h); disc(g, 110, 300, 6, '#c9a14a'); disc(g, 146, 300, 6, '#c9a14a');
}, false);
export const sign = (text, { w = 512, h = 128, bg = '#111', fg = '#fff', font = 60, round = 0, weight = 600, sub, family = 'Georgia,serif' } = {}) => paint(w, h, g => {
  g.clearRect(0, 0, w, h); g.fillStyle = bg; if (round) { g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, round); g.fill(); } else g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const lines = text.split('\n');
  lines.forEach((t, i) => { g.font = `${weight} ${font}px ${family}`; g.fillText(t, w / 2, (sub ? h * .4 : h / 2) + (i - (lines.length - 1) / 2) * font * 1.05, w * .9); });
  if (sub) { g.font = `500 ${font * .3}px ${family}`; g.fillText(sub, w / 2, h * .76, w * .92); }
}, false);
// Old film posters, all invented
export const posters = () => paint(1280, 420, (g, w, h) => {
  const r = rnd(57), films = [['LA NEBBIA D’ORO', '#c8432f'], ['SOTTO I PORTICI', '#2e5f8a'], ['ESTATE A RIMINI', '#e3a42c'], ['IL TRAM 27', '#3c7a58'], ['NOTTE ROSSA', '#8d2430']];
  films.forEach(([t, c], i) => { const x = i * 256; g.fillStyle = '#efe6cf'; g.fillRect(x, 0, 256, h); g.fillStyle = c; g.fillRect(x + 12, 12, 232, h - 24);
    g.fillStyle = '#f0c9a4'; for (let k = 0; k < 1 + i % 2; k++) { const cx = x + 90 + k * 80 + r() * 20, cy = 150 + k * 40; g.beginPath(); g.ellipse(cx, cy, 36, 48, -.2 + k * .4, 0, 7); g.fill(); g.fillStyle = k ? '#40241a' : '#d8a93f'; g.beginPath(); g.ellipse(cx, cy - 30, 44, 30, 0, 3.14, 6.28); g.fill(); g.fillStyle = '#2b2622'; g.fillRect(cx - 20, cy - 6, 10, 5); g.fillRect(cx + 10, cy - 6, 10, 5); g.fillStyle = '#9b2a22'; g.fillRect(cx - 12, cy + 20, 24, 6); g.fillStyle = k ? '#20323f' : '#f3ead4'; g.beginPath(); g.moveTo(cx - 70, h - 110); g.quadraticCurveTo(cx, cy + 20, cx + 70, h - 110); g.fill(); g.fillStyle = '#f0c9a4'; }
    g.fillStyle = '#fff4d6'; g.textAlign = 'center'; g.font = '900 34px Georgia,serif'; g.fillText(t, x + 128, h - 62, 216); g.font = 'italic 18px Georgia,serif'; g.fillText('un film in bianco e nero', x + 128, h - 30); });
}, false);
// Round portraits hung under the highest arches: invented faces
export const medallions = () => paint(768, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) { const x = 128 + i * 256; disc(g, x, 128, 122, '#1c1a19'); ring(g, x, 128, 114, '#c9a558', 6); disc(g, x, 108, 44, ['#d9c3a0', '#b89d7c', '#cbb391'][i]); g.fillStyle = ['#3a2a1e', '#8a8378', '#57402a'][i]; g.beginPath(); g.ellipse(x, 82, 52, 30, 0, 3.14, 6.28); g.fill(); g.fillStyle = '#8a7d68'; g.beginPath(); g.moveTo(x - 76, 222); g.quadraticCurveTo(x, 100, x + 76, 222); g.fill(); }
}, false);
// The Sacrario: rows of small oval photographs, each with its name beneath. Faces are deliberately generic: no likeness is invented.
export const portraits = seed => paint(1024, 560, (g, w, h) => {
  const r = rnd(seed); g.fillStyle = '#c4ccc4'; g.fillRect(0, 0, w, h);
  for (let y = 8; y < h - 30; y += 30) for (let x = 8; x < w - 18; x += 21) {
    const v = 190 + r() * 40; g.fillStyle = `rgb(${v},${v - 6},${v - 20})`; g.beginPath(); g.ellipse(x + 8, y + 11, 8, 11, 0, 0, 7); g.fill();
    const d = 50 + r() * 60; g.fillStyle = `rgb(${d},${d - 8},${d - 18})`; g.beginPath(); g.ellipse(x + 8, y + 9, 3.6, 4.6, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x + 1, y + 20); g.quadraticCurveTo(x + 8, y + 9, x + 15, y + 20); g.fill();
    g.fillStyle = '#3d4640'; g.fillRect(x + 2, y + 23, 9 + r() * 6, 2);
  }
  g.strokeStyle = '#59625c'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
}, false);
// A marble plaque: the heading is legible, the body is only the rhythm of carved lines (no text is invented)
export const plaque = (title, lines, w = 768, h = 420) => paint(w, h, g => {
  const r = rnd(title.length * 71 + 3); g.fillStyle = '#e4e0d5'; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 1500, ['#8a847414', '#ffffff30'], 5);
  g.strokeStyle = '#8d877a'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#33302b'; g.textAlign = 'center';
  const t = title.split('\n'); t.forEach((s, i) => { g.font = `700 ${i ? 34 : 40}px Georgia,serif`; g.fillText(s, w / 2, 62 + i * 48, w - 60); });
  for (let k = 0; k < lines; k++) { const y = 62 + t.length * 48 + k * (h - 100 - t.length * 48) / lines; let x = w * .5 - w * (.3 + r() * .1); const end = w - x; while (x < end) { const s = 10 + r() * 30; g.fillStyle = '#5b554a'; g.fillRect(x, y, Math.min(s, end - x), 6); x += s + 9; } }
}, false);
export const inscription = () => paint(2048, 128, (g, w) => {
  g.clearRect(0, 0, w, 128); g.fillStyle = '#211d18'; g.textAlign = 'center'; g.font = '700 46px Georgia,serif';
  g.fillText('BOLOGNA · 8 SETTEMBRE 1943 - 25 APRILE 1945', w * .3, 52, w * .55);
  g.fillText('CADUTI DELLA RESISTENZA PER LA LIBERTÀ E LA GIUSTIZIA PER L’ONORE E L’INDIPENDENZA DELLA PATRIA', w / 2, 110, w - 30);
}, false);
export const screens = () => paint(512, 128, (g, w, h) => { g.fillStyle = '#101418'; g.fillRect(0, 0, w, h); const r = rnd(3); g.fillStyle = '#e9eef2'; g.fillRect(12, 10, w - 24, h - 20); g.fillStyle = '#2f5f9e'; g.fillRect(12, 10, w - 24, 22); for (let y = 42; y < h - 16; y += 13) { g.fillStyle = '#6a747c'; g.fillRect(22, y, 120 + r() * 300, 6); } }, false);
export const stones = (base, joint, n, seed) => paint(256, 256, (g, s) => { const r = rnd(seed); g.fillStyle = joint; g.fillRect(0, 0, s, s); for (let i = 0; i < n; i++) { g.fillStyle = base[i % base.length]; g.beginPath(); g.ellipse(r() * s, r() * s, 8 + r() * 16, 6 + r() * 11, r() * 3, 0, 7); g.fill(); } speckle(g, s, s, r, 1400, ['#00000020', '#ffffff14']); });
export const brickwork = () => paint(256, 256, (g, s) => { const r = rnd(29); g.fillStyle = '#8d7c66'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 26) for (let x = (y / 26 % 2) * -30; x < s; x += 62) { g.fillStyle = ['#a4624a', '#b5775a', '#97573f', '#b08463'][Math.floor(r() * 4)]; g.fillRect(x + 2, y + 2, 58, 21); } speckle(g, s, s, r, 1800, ['#00000022', '#fff0d818']); });
export const grating = () => paint(128, 128, (g, s) => { g.clearRect(0, 0, s, s); g.fillStyle = '#4c5054'; for (let i = 0; i < s; i += 16) { g.fillRect(i, 0, 4, s); g.fillRect(0, i, s, 5); } });
// cases of films and discs, turned cover out on their ledges
export const dvds = () => paint(512, 384, (g, w, h) => {
  const r = rnd(91); g.fillStyle = '#d9d5cc'; g.fillRect(0, 0, w, h);
  for (let y = 4; y < h; y += 96) { g.fillStyle = '#6d7277'; g.fillRect(0, y + 84, w, 8); for (let x = 8; x < w - 50; x += 72) { const hue = r() * 360; g.fillStyle = '#15171a'; g.fillRect(x, y, 56, 84); g.fillStyle = `hsl(${hue},${40 + r() * 40}%,${30 + r() * 30}%)`; g.fillRect(x + 3, y + 3, 50, 78);
    g.fillStyle = `hsl(${(hue + 150) % 360},55%,72%)`; g.beginPath(); g.arc(x + 18 + r() * 20, y + 28 + r() * 18, 9 + r() * 9, 0, 7); g.fill(); g.fillStyle = '#f4f1e8'; g.fillRect(x + 8, y + 62, 40, 6); g.fillRect(x + 14, y + 72, 28, 3); } }
});
