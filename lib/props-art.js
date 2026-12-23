// One small picture atlas for everything flat on the props: road signs, posters, magazines, chalk menus. Drawn here, invented names.
import * as THREE from 'three';
import { MENUS } from './props-menus.js';
export const GRID = 8;                         // the atlas is 8 x 8 cells
export const ART = { sign: 0, poster: 8, mags: 14, menu: 24, fruit: 16, label: 22, mag2: 23 };
const LOOK = [['#23282a', '#8a5a34', '#f1efe4', '#f2c14e'], ['#1f3b2f', '#6d4a2c', '#f4f1e2', '#f3b562'], ['#2b2523', '#2b2523', '#f6e9cf', '#e98a6b'], ['#efe3c8', '#7a2a1c', '#3a2a20', '#a8322a'], ['#f7f4ee', '#c9a46a', '#51453c', '#c2496b']];      // board, frame, writing, title
function menu(g, [style, title, lines, foot], n) {
  const [bg, frame, ink, hot] = LOOK[style], font = style < 3 ? '"Chalkduster","Bradley Hand","Segoe Print",cursive' : 'Georgia,serif', fit = (t, w, s, b = '') => { do g.font = `${b} ${s}px ${font}`; while (g.measureText(t).width > w && (s -= .5) > 6); };
  g.save();
  g.fillStyle = frame; g.fillRect(0, 0, 128, 128); g.fillStyle = bg; g.fillRect(6, 4, 116, 120); if (style < 3) { g.globalAlpha = .06; g.fillStyle = '#fff'; for (let i = 0; i < 9; i++) g.fillRect(8+(i*37+n*13)%90, 8+(i*23+n*7)%110, 26, 5); g.globalAlpha = 1; }
  g.fillStyle = hot; fit(title, 108, 17, 'bold'); g.fillText(title, 64, 17); g.fillRect(24+(n*7)%18, 27, 80-(n*14)%36, 1.4);
  const y0 = 40, dy = Math.min(20, (foot ? 66 : 80)/lines.length); g.fillStyle = ink;
  lines.forEach((l, i) => { const y = y0+dy*(i+.15); if (Array.isArray(l)) { g.textAlign = 'left'; fit(l[0], 78, 11.5); g.fillText(l[0], 11, y); g.textAlign = 'right'; fit(l[1], 26, 11.5, 'bold'); g.fillText(l[1], 117, y); g.textAlign = 'center'; } else { fit(l, 104, 12.5); g.fillText(l, 64, y); } });
  if (foot) { g.fillStyle = hot; fit(foot, 104, 10, 'italic'); g.fillText(foot, 64, 113); } g.restore();
}
export function atlas() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = 2*S*GRID; const g = c.getContext('2d'); g.scale(2, 2); let s = 11; const rnd = () => (s = s*16807 % 2147483647) / 2147483647;
  const cell = (n, f) => { g.save(); g.translate(n % GRID * S, Math.floor(n / GRID) * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle'; f(); g.restore(); };
  const disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(64, 64, r, 0, 7); g.fill(); }, tri = (r, up, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 3; i++) { const a = i*2.0944 + (up ? -1.5708 : 1.5708); g.lineTo(64+Math.cos(a)*r, (up ? 78 : 50)+Math.sin(a)*r); } g.fill(); };
  const man = (x, y, k, col) => { g.fillStyle = g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = 6*k; g.beginPath(); g.arc(x, y-22*k, 5*k, 0, 7); g.fill(); g.beginPath(); g.moveTo(x, y-14*k); g.lineTo(x, y+4*k); g.lineTo(x-9*k, y+20*k); g.moveTo(x, y+4*k); g.lineTo(x+9*k, y+20*k); g.moveTo(x-11*k, y); g.lineTo(x, y-11*k); g.lineTo(x+11*k, y); g.stroke(); };
  cell(0, () => { g.fillStyle = '#1d4fa0'; g.fillRect(8, 8, 112, 112); tri(54, 1, '#fff'); man(64, 78, 1, '#111'); });
  cell(1, () => { disc(60, '#c4201c'); g.fillStyle = '#fff'; g.fillRect(22, 52, 84, 24); });
  cell(2, () => { g.fillStyle = '#c4201c'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i+.5)*Math.PI/4; g.lineTo(64+Math.cos(a)*60, 64+Math.sin(a)*60); } g.fill(); g.fillStyle = '#fff'; g.font = 'bold 40px Helvetica, Arial, sans-serif'; g.fillText('STOP', 64, 66); });
  cell(3, () => { tri(74, 0, '#c4201c'); tri(48, 0, '#fff'); });
  cell(4, () => { disc(60, '#c4201c'); disc(46, '#fff'); g.fillStyle = '#111'; g.font = 'bold 56px Helvetica, Arial, sans-serif'; g.fillText('30', 64, 68); });
  cell(5, () => { g.fillStyle = '#1d4fa0'; g.fillRect(8, 8, 112, 112); g.fillStyle = '#fff'; g.font = 'bold 100px Helvetica, Arial, sans-serif'; g.fillText('P', 66, 70); });
  cell(6, () => { g.fillStyle = '#1d4fa0'; g.fillRect(8, 8, 112, 112); g.fillStyle = '#fff'; g.fillRect(54, 44, 20, 62); g.beginPath(); g.moveTo(64, 16); g.lineTo(98, 56); g.lineTo(30, 56); g.fill(); });
  cell(7, () => { disc(60, '#1d4fa0'); g.strokeStyle = '#fff'; g.lineWidth = 6; for (const x of [42, 86]) { g.beginPath(); g.arc(x, 76, 16, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(42, 76); g.lineTo(56, 48); g.lineTo(78, 48); g.lineTo(62, 76); g.lineTo(42, 76); g.moveTo(86, 76); g.lineTo(76, 40); g.stroke(); });
  const P = [['#d9482f', '#f7e3bd', 'CONCERTO', 'AL PARCO'], ['#174a63', '#f2c14e', 'MOSTRA', 'DEI COLORI'], ['#f0e6d2', '#8c1c13', 'TEATRO', 'IN PIAZZA'], ['#2f6b46', '#f4f1de', 'FESTA', 'DI QUARTIERE'], ['#f2b134', '#2b2b2b', 'CINEMA', 'ALL’APERTO'], ['#5b2a4a', '#f3d1dc', 'MERCATO', 'DEI LIBRI']];
  P.forEach(([a, b, t, u], i) => cell(8+i, () => { g.fillStyle = '#e9e4d8'; g.fillRect(0, 0, S, S); g.fillStyle = a; g.fillRect(5, 5, 118, 118); g.fillStyle = b; if (i === 0) for (let q = 0; q < 7; q++) g.fillRect(16+q*14, 70-Math.abs(3-q)*9, 8, 20+Math.abs(3-q)*4); if (i === 1) for (let q = 0; q < 5; q++) { g.globalAlpha = .75; g.beginPath(); g.arc(28+q*18, 66+(q%2)*14, 17, 0, 7); g.fill(); } if (i === 2) { g.beginPath(); g.arc(50, 74, 20, 0, 7); g.arc(80, 82, 16, 0, 7); g.fill(); } if (i === 3) for (let q = 0; q < 9; q++) { g.beginPath(); g.moveTo(8+q*13, 54); g.lineTo(20+q*13, 54); g.lineTo(14+q*13, 74); g.fill(); } if (i === 4) { g.beginPath(); g.moveTo(24, 78); g.lineTo(104, 54); g.lineTo(104, 102); g.fill(); } if (i === 5) for (let q = 0; q < 6; q++) g.fillRect(22+q*15, 60+(q*7)%13, 11, 40); g.globalAlpha = 1; g.font = 'bold 21px Helvetica, Arial, sans-serif'; g.fillText(t, 64, 24); g.font = 'bold 15px Helvetica, Arial, sans-serif'; g.fillText(u, 64, 43); g.fillRect(20, 110, 88, 3); }));
  for (const n of [14, 23]) cell(n, () => { g.fillStyle = '#2a2622'; g.fillRect(0, 0, S, S); for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { const h = rnd()*360; g.fillStyle = `hsl(${h},${40+rnd()*40}%,${38+rnd()*35}%)`; g.fillRect(3+x*21, 3+y*25, 18, 22); g.fillStyle = '#fff'; g.fillRect(5+x*21, 5+y*25, 14, 4); g.fillStyle = `hsl(${h+140},45%,40%)`; g.fillRect(6+x*21, 13+y*25, 8+rnd()*5, 8); } });
  MENUS.forEach((m, i) => cell(ART.menu+i, () => menu(g, m, i)));
  // six crates of fruit and flowers seen from above: the instance colour picks the kind
  [['#e8861b', '#c96a10'], ['#b8271d', '#8f1a14'], ['#7fae33', '#5f8a22'], ['#eec73c', '#cfa11f'], ['#512a5c', '#371b40'], ['#d43a2a', '#a92318']].forEach(([a, b], i) => cell(16+i, () => { g.fillStyle = '#2f3a18'; g.fillRect(0, 0, S, S); for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) { const X = 10+x*18+(y%2)*8+rnd()*4, Y = 10+y*18+rnd()*4; g.fillStyle = b; g.beginPath(); g.arc(X, Y, 11, 0, 7); g.fill(); g.fillStyle = a; g.beginPath(); g.arc(X-1.5, Y-2, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(X-4, Y-5, 2.5, 0, 7); g.fill(); } }));
  cell(22, () => { g.fillStyle = '#f4f4ef'; g.fillRect(0, 0, S, S); g.strokeStyle = '#3a7d44'; g.lineWidth = 11; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(64, 64, 38, i*2.094+.25, i*2.094+1.6); g.stroke(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
