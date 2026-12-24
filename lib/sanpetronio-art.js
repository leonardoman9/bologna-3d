// Painted surfaces of San Petronio, all drawn here: brick, the red and ochre hexagons of the floor, altarpieces and
// frescoes (original compositions in the manner of what hangs there) and the stained glass.
import * as THREE from 'three';

let seed = 1;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
function canvas(w, h, draw, { repeat = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const speck = (g, w, h, n, a, size = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? `rgba(255,255,255,${a})` : `rgba(60,40,25,${a})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * size, 1 + rnd() * size); } };
function mottle(g, w, h, n, a, r) { for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, s = r * (.3 + rnd()), gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, i % 2 ? `rgba(110,90,65,${a})` : `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(128,128,128,0)');
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (x + dx + s < 0 || x + dx - s > w || y + dy + s < 0 || y + dy - s > h) continue; g.save(); g.translate(dx, dy); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2); g.restore(); } } }

// Grain of the walls; near white, the colour comes from the vertices. Metres per repeat in the second value.
export const textures = () => {
  seed = 41;
  const plaster = canvas(256, 256, (g, w, h) => { g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, w, h); mottle(g, w, h, 70, .035, 60); speck(g, w, h, 1500, .05); });
  plaster.repeat.set(1 / 6, 1 / 6);
  const brick = canvas(512, 512, (g, w, h) => { g.fillStyle = '#d8cfc4'; g.fillRect(0, 0, w, h); const rows = 16, rh = h / rows;
    for (let r = 0; r < rows; r++) for (let k = -1; k < 5; k++) { const x = k * 128 + (r % 2) * 64 + (rnd() - .5) * 8, v = 208 + rnd() * 46; g.fillStyle = `rgb(${v},${v - 6},${v - 10})`; g.fillRect(x + 2, r * rh + 2, 124, rh - 3); }
    mottle(g, w, h, 90, .12, 70); speck(g, w, h, 5000, .09); });
  brick.repeat.set(1 / 1.15, 1 / 1.12);
  const stone = canvas(256, 256, (g, w, h) => { g.fillStyle = '#efebe4'; g.fillRect(0, 0, w, h); mottle(g, w, h, 60, .12, 40); speck(g, w, h, 2500, .09); g.strokeStyle = 'rgba(90,75,60,.16)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 64 + .5); g.lineTo(w, i * 64 + .5); g.stroke(); } });
  stone.repeat.set(1 / 2.4, 1 / 2.4);
  const marble = canvas(256, 256, (g, w, h) => { g.fillStyle = '#eeeae4'; g.fillRect(0, 0, w, h); mottle(g, w, h, 60, .16, 45); for (let i = 0; i < 46; i++) { let x = rnd() * w, y = rnd() * h; g.strokeStyle = pick(['rgba(120,100,95,.28)', 'rgba(255,255,255,.55)', 'rgba(150,90,70,.2)']); g.lineWidth = .4 + rnd() * 1.6; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rnd() - .3) * 30; y += (rnd() - .5) * 26; g.lineTo(x, y); } g.stroke(); } });
  marble.repeat.set(1 / 2, 1 / 2);
  const wood = canvas(256, 256, (g, w, h) => { g.fillStyle = '#d9cbb8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const x = rnd() * w; g.strokeStyle = rnd() < .5 ? 'rgba(70,40,20,.22)' : 'rgba(255,240,215,.25)'; g.lineWidth = .5 + rnd() * 2; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (rnd() - .5) * 12, h * .3, x + (rnd() - .5) * 12, h * .7, x, h); g.stroke(); } });
  wood.repeat.set(1 / 1.3, 1 / 1.3);
  // Floor: big flat-topped hexagons of red marble inside broad ochre bands, polished and worn (one repeat = 3 x 1.732 m... x2)
  const floor = canvas(768, 444, (g, w, h) => { const S = 256, Rr = S, ry = h;                // period: 3R across, sqrt(3)R along
    g.fillStyle = '#c2a074'; g.fillRect(0, 0, w, h); mottle(g, w, h, 80, .16, 60); speck(g, w, h, 9000, .2, 3);
    const hex = (x, y, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * (ry / (Math.sqrt(3) * Rr))); } g.closePath(); };
    const C = [[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2], [w / 2, -h / 2], [w / 2, h * 1.5], [-w / 2, h / 2], [w * 1.5, h / 2]];
    for (const [x, y] of C) { const base = (x % w === 0) === (y % h === 0) ? '#a8675a' : '#ad6f60'; hex(x, y, Rr * .80); g.fillStyle = base; g.fill(); g.save(); g.clip(); seed = 77 + (x % w) + (y % h) * 3;
      for (let i = 0; i < 900; i++) { g.fillStyle = pick(['rgba(230,180,150,.30)', 'rgba(90,35,30,.28)', 'rgba(200,120,95,.3)', 'rgba(240,215,185,.18)']); g.beginPath(); g.arc(x + (rnd() - .5) * Rr * 1.6, y + (rnd() - .5) * ry, 1 + rnd() * 5, 0, 7); g.fill(); } g.restore();
      hex(x, y, Rr * .80); g.strokeStyle = 'rgba(95,60,40,.45)'; g.lineWidth = 3; g.stroke(); hex(x, y, Rr * .86); g.strokeStyle = 'rgba(245,225,190,.35)'; g.lineWidth = 2; g.stroke(); }
  }, { aniso: 8 });
  floor.repeat.set(1 / 3.6, 1 / 2.08);
  return { plaster, brick, stone, marble, wood, floor };
};

// ---- paintings. Cells in a 2048 x 2048 atlas; uv rectangles [u0, v0, u1, v1] are returned with it.
function figure(g, x, y, s, robe, cloak, { halo = false, lean = 0 } = {}) {       // standing figure, feet at y, s pixels tall
  g.save(); g.translate(x, y); g.rotate(lean);
  if (halo) { g.strokeStyle = '#d9b65c'; g.lineWidth = s * .02; g.beginPath(); g.ellipse(0, -s * .9, s * .12, s * .12, 0, 0, 7); g.stroke(); }
  const shape = (c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(-s * .09 * k, -s * .78); g.quadraticCurveTo(-s * .26 * k, -s * .5, -s * .2 * k, 0); g.quadraticCurveTo(0, s * .03, s * .22 * k, 0); g.quadraticCurveTo(s * .22 * k, -s * .55, s * .09 * k, -s * .78); g.closePath(); g.fill(); };
  shape(robe, 1); shape(cloak, .72);
  for (let i = 0; i < 9; i++) { const a = -s * .14 + rnd() * s * .28; g.strokeStyle = i % 2 ? 'rgba(255,240,210,.22)' : 'rgba(30,10,5,.3)'; g.lineWidth = s * .012 * (1 + rnd()); g.beginPath(); g.moveTo(a * .4, -s * .62); g.quadraticCurveTo(a * 1.4, -s * .32, a, -s * .02); g.stroke(); }
  g.fillStyle = '#d7a783'; g.beginPath(); g.ellipse(0, -s * .87, s * .062, s * .082, lean * 2, 0, 7); g.fill();
  g.fillStyle = pick(['#4a3020', '#7b5a35', '#cfc6b4']); g.beginPath(); g.ellipse(0, -s * .915, s * .072, s * .05, 0, Math.PI, 0); g.fill();
  g.strokeStyle = '#d7a783'; g.lineWidth = s * .035; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * .1, -s * .68); g.quadraticCurveTo(-s * .2, -s * .52, -s * .04 + rnd() * s * .1, -s * .58); g.stroke();
  g.restore();
}
function clouds(g, x, y, w, h, n, c) { for (let i = 0; i < n; i++) { const px = x + rnd() * w, py = y + rnd() * h, r = 8 + rnd() * w * .14, gr = g.createRadialGradient(px, py - r * .3, 1, px, py, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(180,170,160,0)'); g.fillStyle = gr; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); } }
const ROBES = ['#8c2f27', '#2c4a7a', '#b6862f', '#3f6045', '#6b3a62', '#e2d8c2', '#4a3a2c', '#1f2c4a'];
function altarpiece(g, x, y, w, h, k) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const sky = g.createLinearGradient(0, y, 0, y + h); sky.addColorStop(0, pick(['#c9a15a', '#7f97b6', '#b9a070', '#59708f'])); sky.addColorStop(.45, pick(['#9a8a72', '#6d6a74', '#a5855c'])); sky.addColorStop(1, '#2c2118'); g.fillStyle = sky; g.fillRect(x, y, w, h);
  clouds(g, x, y, w, h * .5, 34, 'rgba(236,222,196,.75)');
  if (k % 3 !== 1) { g.fillStyle = 'rgba(70,55,42,.8)'; for (const s of [.04, .84]) { g.fillRect(x + w * s, y + h * .12, w * .12, h); g.fillStyle = 'rgba(190,170,140,.55)'; g.fillRect(x + w * (s + .03), y + h * .12, w * .03, h); g.fillStyle = 'rgba(70,55,42,.8)'; } }
  const top = k % 2 === 0; if (top) { clouds(g, x + w * .2, y + h * .3, w * .6, h * .12, 20, 'rgba(244,232,205,.85)'); figure(g, x + w * .5, y + h * .42, h * .34, ROBES[1], ROBES[0], { halo: true }); for (const s of [-1, 1]) figure(g, x + w * (.5 + s * .27), y + h * (.32 + rnd() * .08), h * .17, pick(ROBES), pick(ROBES), { lean: s * .5 }); }
  else figure(g, x + w * .5, y + h * .72, h * .55, pick(ROBES), pick(ROBES), { halo: true });
  const n = 3 + (k % 3); for (let i = 0; i < n; i++) { const s = (i + .5) / n; figure(g, x + w * (.08 + s * .84) + (rnd() - .5) * w * .08, y + h * (.95 + rnd() * .06) - (i % 2) * h * .06, h * (.32 + rnd() * .12), pick(ROBES), pick(ROBES), { halo: rnd() < .5, lean: (rnd() - .5) * .3 }); }
  mottle(g, 4096, 4096, 0, 0, 1); const v = g.createRadialGradient(x + w / 2, y + h * .42, w * .2, x + w / 2, y + h / 2, h * .7); v.addColorStop(0, 'rgba(255,230,180,.08)'); v.addColorStop(1, 'rgba(15,8,4,.55)'); g.fillStyle = v; g.fillRect(x, y, w, h);
  g.restore();
}
// Gothic wall painting: tiers of scenes with gilded skies, as in the Bolognini chapel and on the chapel walls
function tiers(g, x, y, w, h, rows, cols) {
  g.fillStyle = '#6e4a32'; g.fillRect(x, y, w, h); const cw = w / cols, ch = h / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const X = x + c * cw + 5, Y = y + r * ch + 5, W = cw - 10, Hh = ch - 10;
    g.save(); g.beginPath(); g.rect(X, Y, W, Hh); g.clip(); g.fillStyle = pick(['#33476b', '#8e6a34', '#7c3d2c', '#41563f']); g.fillRect(X, Y, W, Hh);
    g.fillStyle = 'rgba(214,186,128,.85)'; for (let i = 0; i < 3; i++) { const bx = X + rnd() * W; g.fillRect(bx, Y + Hh * (.25 + rnd() * .3), W * .18, Hh); g.beginPath(); g.moveTo(bx - 4, Y + Hh * .32); g.lineTo(bx + W * .09, Y + Hh * .12); g.lineTo(bx + W * .2, Y + Hh * .32); g.fill(); }
    for (let i = 0; i < 6; i++) figure(g, X + rnd() * W, Y + Hh * (.95 + rnd() * .1), Hh * (.42 + rnd() * .2), pick(ROBES), pick(ROBES), { halo: rnd() < .35 });
    g.restore(); g.strokeStyle = '#c9a662'; g.lineWidth = 2; g.strokeRect(X, Y, W, Hh); }
  // five centuries of dust, lost plaster and damp
  g.fillStyle = 'rgba(120,100,75,.24)'; g.fillRect(x, y, w, h); for (let i = 0; i < 2600; i++) { g.fillStyle = pick(['rgba(215,205,185,.22)', 'rgba(60,42,28,.18)', 'rgba(190,170,140,.16)']); g.fillRect(x + rnd() * w, y + rnd() * h, 2 + rnd() * 7, 2 + rnd() * 6); }
}
// The painted altar of the main apse: a feigned marble tabernacle held open by a pink curtain
function apse(g, x, y, w, h) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.clearRect(x, y, w, h);
  g.fillStyle = '#b8787a'; g.beginPath(); g.moveTo(x + w * .5, y); g.bezierCurveTo(x + w * 1.05, y + h * .06, x + w * .9, y + h * .5, x + w * .93, y + h * .84); g.lineTo(x + w * .07, y + h * .84); g.bezierCurveTo(x + w * .1, y + h * .5, x - w * .05, y + h * .06, x + w * .5, y); g.fill();
  for (let i = 0; i < 60; i++) { const s = rnd(); g.strokeStyle = i % 2 ? 'rgba(240,200,190,.35)' : 'rgba(100,40,45,.35)'; g.lineWidth = 2 + rnd() * 7; g.beginPath(); g.moveTo(x + w * (.1 + s * .8), y + h * .06); g.quadraticCurveTo(x + w * (s < .5 ? .0 : 1), y + h * .4, x + w * (.1 + s * .8), y + h * .83); g.stroke(); }
  g.fillStyle = '#cbbfa6'; g.fillRect(x + w * .16, y + h * .16, w * .68, h * .84);
  for (const s of [.18, .25, .71, .78]) { g.fillStyle = '#a89c88'; g.fillRect(x + w * s, y + h * .22, w * .045, h * .7); g.fillStyle = '#efe7d4'; g.fillRect(x + w * (s + .008), y + h * .22, w * .012, h * .7); g.fillStyle = '#c4a057'; g.fillRect(x + w * (s - .008), y + h * .2, w * .06, h * .035); }
  g.fillStyle = '#d8ccb2'; g.fillRect(x + w * .14, y + h * .14, w * .72, h * .06); g.fillStyle = '#c4a057'; g.fillRect(x + w * .14, y + h * .2, w * .72, h * .012);
  g.fillStyle = '#8b6a32'; g.fillRect(x + w * .3, y + h * .23, w * .4, h * .66); altarpiece(g, x + w * .32, y + h * .245, w * .36, h * .63, 2);
  g.restore();
}
export function paintAtlas() {
  seed = 907;
  const cells = { alt: [], wall: [], apse: null };
  const t = canvas(2048, 2048, (g) => {
    g.clearRect(0, 0, 2048, 2048);
    const uv = (x, y, w, h) => [(x + 2) / 2048, 1 - (y + h - 2) / 2048, (x + w - 2) / 2048, 1 - (y + 2) / 2048];
    for (let i = 0; i < 16; i++) { const x = (i % 8) * 256, y = Math.floor(i / 8) * 400; altarpiece(g, x, y, 256, 400, i); cells.alt.push(uv(x, y, 256, 400)); }
    for (let i = 0; i < 4; i++) { const x = i * 384, y = 800; tiers(g, x, y, 384, 600, 5 - (i % 2), 2 + (i % 2)); cells.wall.push(uv(x, y, 384, 600)); }
    apse(g, 1536, 800, 512, 832); cells.apse = uv(1536, 800, 512, 832);
  }, { repeat: false });
  return { map: t, cells };
}

// ---- glass
function leading(g, x, y, w, h, sx, sy, a = .75) { g.strokeStyle = `rgba(28,24,22,${a})`; g.lineWidth = 2.5; for (let i = x; i <= x + w; i += sx) { g.beginPath(); g.moveTo(i, y); g.lineTo(i, y + h); g.stroke(); } for (let j = y; j <= y + h; j += sy) { g.beginPath(); g.moveTo(x, j); g.lineTo(x + w, j); g.stroke(); } }
const GLASS = ['#2442a8', '#1d6fb4', '#8e1f2c', '#c8881c', '#2f7a46', '#6a2d8c', '#d9b648', '#b7d3e8'];
function saint(g, x, y, w, h) {             // one light of a window: two saints under painted canopies
  g.fillStyle = '#c9a13c'; g.fillRect(x, y, w, h);
  for (let k = 0; k < 2; k++) { const Y = y + k * h / 2, Hh = h / 2;
    const bg = pick(['#2442a8', '#8e1f2c', '#355ec0', '#2f7a46']); g.fillStyle = bg; g.fillRect(x + 10, Y + Hh * .14, w - 20, Hh * .82);
    for (let i = 0; i < 90; i++) { g.fillStyle = pick(['rgba(255,255,255,.14)', 'rgba(0,0,20,.18)']); g.fillRect(x + 10 + rnd() * (w - 24), Y + Hh * .14 + rnd() * Hh * .8, 8, 8); }
    g.fillStyle = '#e8ddb6'; g.beginPath(); g.moveTo(x + 8, Y + Hh * .22); g.quadraticCurveTo(x + w / 2, Y - Hh * .06, x + w - 8, Y + Hh * .22); g.lineTo(x + w - 14, Y + Hh * .24); g.quadraticCurveTo(x + w / 2, Y + Hh * .06, x + 14, Y + Hh * .24); g.fill();
    figure(g, x + w / 2, Y + Hh * .95, Hh * .8, pick(GLASS), pick(GLASS), { halo: true, lean: (rnd() - .5) * .12 }); }
  leading(g, x, y, w, h, w / 3, h / 16, .55); g.lineWidth = 7; g.strokeStyle = '#211d1b'; g.strokeRect(x + 3, y + 3, w - 6, h - 6);
}
function rose(g, x, y, s) {
  const c = x + s / 2, m = y + s / 2; g.fillStyle = '#242020'; g.fillRect(x, y, s, s);
  const disc = (px, py, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); };
  disc(c, m, s * .49, '#8b7e6c');
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; disc(c + Math.cos(a) * s * .42, m + Math.sin(a) * s * .42, s * .055, GLASS[(i % 2) ? 6 : 2]); }
  disc(c, m, s * .34, '#1d2440'); disc(c, m, s * .31, '#2e58b8'); g.fillStyle = '#3f8150'; g.fillRect(c - s * .28, m + s * .12, s * .56, s * .14); figure(g, c, m + s * .25, s * .5, pick(['#e8ddc4', '#8e1f2c', '#b6862f']), pick(GLASS), { halo: true });
  g.strokeStyle = '#1b1816'; g.lineWidth = s * .012; for (const r of [.34, .49]) { g.beginPath(); g.arc(c, m, s * r, 0, 7); g.stroke(); }
}
function clear(g, x, y, s) {                // the plain leaded oculi of the nave: a ring of small circles
  g.fillStyle = '#e7e6dc'; g.fillRect(x, y, s, s); const c = x + s / 2, m = y + s / 2;
  for (let i = 0; i < 260; i++) { g.fillStyle = pick(['rgba(170,185,190,.35)', 'rgba(255,250,225,.6)', 'rgba(200,190,160,.3)']); g.fillRect(x + rnd() * s, y + rnd() * s, 14, 14); }
  g.strokeStyle = 'rgba(70,62,52,.8)'; g.lineWidth = 3; const ring = (px, py, r) => { g.beginPath(); g.arc(px, py, r, 0, 7); g.stroke(); };
  ring(c, m, s * .48); ring(c, m, s * .17); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; ring(c + Math.cos(a) * s * .31, m + Math.sin(a) * s * .31, s * .155); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; g.beginPath(); g.moveTo(c + Math.cos(a) * s * .1, m + Math.sin(a) * s * .1); g.lineTo(c + Math.cos(a) * s * .48, m + Math.sin(a) * s * .48); g.stroke(); }
}
function pale(g, x, y, w, h) {              // clear glass in rectangles: the front window, the apse, many chapels
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#eef0ea'); gr.addColorStop(1, '#d9d6c6'); g.fillStyle = gr; g.fillRect(x, y, w, h);
  for (let i = 0; i < 180; i++) { g.fillStyle = pick(['rgba(180,195,200,.3)', 'rgba(255,248,220,.45)']); g.fillRect(x + rnd() * w, y + rnd() * h, w / 8, h / 22); }
  leading(g, x, y, w, h, w / 4, h / 18, .5); g.strokeStyle = '#6d6458'; g.lineWidth = 10; g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke();
}
export function glassAtlas() {
  seed = 311;
  const cells = { saint: [], rose: [], clear: null, pale: null };
  const t = canvas(1024, 1024, (g) => {
    const uv = (x, y, w, h) => [(x + 1) / 1024, 1 - (y + h - 1) / 1024, (x + w - 1) / 1024, 1 - (y + 1) / 1024];
    for (let i = 0; i < 8; i++) { const x = i * 128; saint(g, x, 0, 128, 640); cells.saint.push(uv(x, 0, 128, 640)); }
    for (let i = 0; i < 4; i++) { rose(g, i * 192, 640, 192); cells.rose.push(uv(i * 192, 640, 192, 192)); }
    clear(g, 768, 640, 256); cells.clear = uv(768, 640, 256, 256);
    pale(g, 0, 832, 192, 192); cells.pale = uv(0, 832, 192, 192);
  }, { repeat: false });
  return { map: t, cells };
}
// The signs of the zodiac that mark the meridian line: brass on marble, twelve cells in a row
export function zodiac() {
  const signs = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
  return canvas(1536, 128, (g) => signs.forEach((s, i) => { const x = i * 128 + 64; g.fillStyle = '#e4ddcd'; g.fillRect(i * 128, 0, 128, 128); g.strokeStyle = '#8a6b30'; g.lineWidth = 6; g.beginPath(); g.arc(x, 64, 56, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(x, 64, 46, 0, 7); g.stroke(); g.fillStyle = '#6d5424'; g.font = '66px "Apple Symbols", "Segoe UI Symbol", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s + '︎', x, 68); }), { repeat: false });
}
// Cane seats of the chairs
export function sunburst() {
  return canvas(256, 256, (g) => { g.clearRect(0, 0, 256, 256); g.translate(128, 128); g.strokeStyle = '#7a4a26'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 120, 0, 7); g.stroke();
    for (let i = 0; i < 32; i++) { g.rotate(Math.PI / 16); g.fillStyle = i % 2 ? '#a8662c' : '#8c4f22'; g.beginPath(); g.moveTo(-9, 22); g.lineTo(0, i % 2 ? 84 : 112); g.lineTo(9, 22); g.fill(); }
    g.fillStyle = '#c28a3c'; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill(); g.fillStyle = '#1a120c'; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); }, { repeat: false });
}
