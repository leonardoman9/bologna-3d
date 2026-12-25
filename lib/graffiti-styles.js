// Graffiti the way writers paint them, on a canvas: handstyle tags (chisel stroke, slant, letters riding on one another,
// underline, arrow, crown, halo, drips), throw-ups (fat bubble letters: shadow, outline, two-tone fill, shine), stencils,
// stickers and torn paste-ups, faded and layered. Every crew name and drawing is invented; no real writer is copied.
// Letter skeletons come from lib/graffiti-art.js, so it looks the same on every system.
import { strokes, widthOf } from './graffiti-art.js';

export const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (R, l) => l[Math.floor(R() * l.length)];

// a letter's strokes as smooth point lists, slanted, jittered and stretched
function shape(ch, x, y, w, h, R, { slant = .3, jit = .08, swell = .1 } = {}) {
  return strokes(ch).map(s => { const P = s.map(([px, py]) => [x + px / 4 * w + (6 - py) / 6 * h * slant + (R() - .5) * w * jit + Math.sin(py) * w * swell, y + py / 6 * h + (R() - .5) * h * jit]);
    // Chaikin twice: the hand does not turn corners
    let Q = P; for (let k = 0; k < 2 && Q.length > 2; k++) { const N = [Q[0]]; for (let i = 0; i < Q.length - 1; i++) { const [a, b] = [Q[i], Q[i + 1]]; N.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } N.push(Q[Q.length - 1]); Q = N; }
    return Q; });
}
const trace = (g, P, dx = 0, dy = 0) => { g.beginPath(); g.moveTo(P[0][0] + dx, P[0][1] + dy); for (let i = 1; i < P.length; i++) g.lineTo(P[i][0] + dx, P[i][1] + dy); if (P.length === 1) g.lineTo(P[0][0] + dx + .1, P[0][1] + dy); g.stroke(); };
function spray(g, x, y, r, n, colour, R, a = .5) { g.fillStyle = colour; g.globalAlpha = a; for (let i = 0; i < n; i++) { const t = R() * 6.283, d = Math.sqrt(R()) * r; g.fillRect(x + Math.cos(t) * d, y + Math.sin(t) * d, 1 + R() * 1.6, 1 + R() * 1.6); } g.globalAlpha = 1; }
function drip(g, x, y, len, w, colour) { g.strokeStyle = g.fillStyle = colour; g.lineCap = 'round'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + len); g.stroke(); g.beginPath(); g.arc(x, y + len, w * .85, 0, 7); g.fill(); }

// ---- a handstyle tag inside the box x, y, w, h
export function tag(g, x, y, w, h, word, colour, R, { tilt = (R() - .5) * .22, alpha = .94, marker = R() < .5, extra = true } = {}) {
  const chars = [...word], overlap = .16, total = chars.reduce((s, c) => s + widthOf(c), 0) / 4 * (1 - overlap) + .4;
  const cw = Math.min(w / total, h * .5), ch = Math.min(h * .72, cw * 2.3), lw = ch * (marker ? .09 : .075);
  g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(tilt); g.translate(-total * cw / 2, -ch / 2); g.globalAlpha = alpha;
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = colour;
  let cx = 0; const all = [];
  chars.forEach((c, i) => { const cwid = widthOf(c) / 4 * cw, big = i === 0 ? 1.32 : 1, P = shape(c, cx, (R() - .5) * ch * .18 - (big - 1) * ch * .7, cwid * big, ch * big, R, { slant: .34, jit: .14 });
    for (const s of P) {
      if (marker) { g.lineWidth = lw * .55; for (let k = -2; k <= 2; k++) trace(g, s, k * lw * .2, -k * lw * .2); }      // a chisel nib: thick one way, thin the other
      else { g.lineWidth = lw * 1.9; g.globalAlpha = alpha * .16; trace(g, s); g.globalAlpha = alpha; g.lineWidth = lw; trace(g, s); }
      const e = s[s.length - 1], b = s[s.length - 2] || s[0]; if (R() < .4) { g.lineWidth = lw * .45; g.beginPath(); g.moveTo(e[0], e[1]); g.lineTo(e[0] + (e[0] - b[0]) * 2.2, e[1] + (e[1] - b[1]) * 2.2); g.stroke(); }      // flick
      all.push(...s); }
    cx += cwid * (1 - overlap) * (i === 0 ? 1.2 : 1); });
  if (extra) {
    const L = cx + cw * .3; g.lineWidth = lw * .8;
    if (R() < .7) { const yy = ch * 1.14; g.beginPath(); g.moveTo(-cw * .3, yy + ch * .05); g.bezierCurveTo(L * .3, yy + ch * .2, L * .7, yy - ch * .12, L + cw * .5, yy - ch * .06); g.lineTo(L + cw * .15, yy - ch * .2); g.moveTo(L + cw * .5, yy - ch * .06); g.lineTo(L + cw * .15, yy + ch * .1); g.stroke(); }
    const k = R();
    if (k < .3) { const a = L * .15, b = -ch * .28; g.beginPath(); g.moveTo(a, b); g.lineTo(a - cw * .1, b - ch * .3); g.lineTo(a + cw * .22, b - ch * .13); g.lineTo(a + cw * .42, b - ch * .36); g.lineTo(a + cw * .62, b - ch * .13); g.lineTo(a + cw * .95, b - ch * .3); g.lineTo(a + cw * .85, b); g.closePath(); g.stroke(); }      // crown
    else if (k < .55) { g.beginPath(); g.ellipse(L * .5, -ch * .3, cw * .75, ch * .11, -.1, 0, 7); g.stroke(); }      // halo
    else if (k < .75) { for (const sx of [-cw * .55, L + cw * .4]) { g.beginPath(); g.moveTo(sx - 7, ch * .1); g.lineTo(sx + 7, ch * .32); g.moveTo(sx + 7, ch * .1); g.lineTo(sx - 7, ch * .32); g.stroke(); } }
  }
  if (!marker) for (let i = 0; i < 2 + R() * 3; i++) { const p = all[Math.floor(R() * all.length)]; if (p && R() < .7) drip(g, p[0], p[1], ch * (.15 + R() * .5), lw * .3, colour); }
  g.restore(); g.globalAlpha = 1;
}

// ---- a throw-up: two or three fat letters, each sitting on the one before
export const FILLS = [['#d9d9d6', '#b9bbbd', '#111013'], ['#f0d23c', '#e8782a', '#161114'], ['#63c7d8', '#2d6fb4', '#10121c'], ['#e86aa0', '#a8327a', '#140c14'], ['#8ed05a', '#2f8f4a', '#0e160e'], ['#e8e4da', '#e8e4da', '#8c1f1c']];
export function throwUp(g, x, y, w, h, word, R, [top, bottom, line] = pick(R, FILLS), { alpha = .97 } = {}) {
  const chars = [...word], cw = Math.min(w / (chars.length * .82 + .5), h * .6), ch = Math.min(h * .72, cw * 1.5), fat = cw * .46, edge = Math.max(4, cw * .09);
  const x0 = x + (w - chars.length * cw * .86) / 2, y0 = y + (h - ch) / 2;
  const letters = chars.map((c, i) => shape(c, x0 + i * cw * .86, y0 + (R() - .5) * ch * .14, cw * .7 * (widthOf(c) > 4 ? 1.15 : 1), ch, R, { slant: .12, jit: .12, swell: .09 }));
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = alpha;
  const draw = (P, lw, style, dx = 0, dy = 0) => { g.lineWidth = lw; g.strokeStyle = style; for (const s of P) trace(g, s, dx, dy); };
  for (const P of letters) draw(P, fat + edge * 2, line, edge * 1.5, edge * 1.7);      // the drop shadow of the whole word
  for (const P of letters) {
    draw(P, fat + edge * 2, line);
    const grad = g.createLinearGradient(0, y0, 0, y0 + ch); grad.addColorStop(0, top); grad.addColorStop(.56, top); grad.addColorStop(.58, bottom); grad.addColorStop(1, bottom);
    draw(P, fat, grad);
    g.globalAlpha = alpha * .9; g.lineWidth = Math.max(2, edge * .7); g.strokeStyle = '#ffffff'; for (const s of P) if (R() < .7) trace(g, s.slice(0, Math.ceil(s.length * .3)), -fat * .22, -fat * .2); g.globalAlpha = alpha;      // shine
    for (const s of P) if (R() < .5) { const p = s[Math.floor(R() * s.length)]; spray(g, p[0], p[1], fat * .35, 14, bottom === top ? line : bottom, R, .6); }
  }
  for (let i = 0; i < 3; i++) if (R() < .6) drip(g, x0 + R() * chars.length * cw * .86, y0 + ch + fat * .4, h * (.04 + R() * .1), edge * .7, line);
  for (let i = 0; i < 3; i++) { const sx = x0 + R() * chars.length * cw, sy = y0 - fat * .4 + R() * ch * .2, r = 5 + R() * 9; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(sx - r, sy); g.lineTo(sx + r, sy); g.moveTo(sx, sy - r); g.lineTo(sx, sy + r); g.stroke(); }
  g.restore(); g.globalAlpha = 1;
}

// ---- a stencil: one flat colour, cut bridges, overspray round it. kind: 'wheel' (a mill), 'cat', 'fish'
export function stencil(g, x, y, s, kind, colour, R) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.fillStyle = g.strokeStyle = colour; g.lineCap = 'butt';
  spray(g, 50, 50, 64, 220, colour, R, .25); g.globalAlpha = .92;
  if (kind === 'wheel') { g.lineWidth = 7; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(50, 50, 34, i * .785 + .08, i * .785 + .7); g.stroke(); const a = i * .785 + .39; g.beginPath(); g.moveTo(50 + Math.cos(a) * 10, 50 + Math.sin(a) * 10); g.lineTo(50 + Math.cos(a) * 46, 50 + Math.sin(a) * 46); g.stroke(); } g.beginPath(); g.arc(50, 50, 7, 0, 7); g.fill(); }
  else if (kind === 'cat') { g.beginPath(); g.moveTo(22, 62); g.quadraticCurveTo(18, 34, 26, 10); g.lineTo(40, 30); g.lineTo(60, 30); g.lineTo(74, 10); g.quadraticCurveTo(82, 34, 78, 62); g.quadraticCurveTo(50, 92, 22, 62); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const ex of [37, 63]) { g.beginPath(); g.ellipse(ex, 50, 9, 5, ex < 50 ? .3 : -.3, 0, 7); g.fill(); } g.fillRect(48, 28, 4, 16); g.fillRect(30, 70, 40, 4); }
  else { g.beginPath(); g.moveTo(12, 50); g.quadraticCurveTo(46, 14, 76, 50); g.quadraticCurveTo(46, 86, 12, 50); g.fill(); g.beginPath(); g.moveTo(72, 50); g.lineTo(96, 28); g.lineTo(92, 72); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(30, 44, 6, 0, 7); g.fill(); g.fillRect(48, 20, 5, 62); }
  g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

// ---- stickers ("ciao, sono …") and torn paste-ups
export function sticker(g, x, y, w, word, R) {
  const h = w * .68; g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((R() - .5) * .4); g.fillStyle = '#f2efe6'; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = pick(R, ['#c0322c', '#1f55a8', '#1b1a1d']); g.fillRect(-w / 2, -h / 2, w, h * .3);
  tag(g, -w / 2 + 4, -h * .2, w - 8, h * .68, word, '#141316', R, { marker: true, extra: false, tilt: 0 }); g.restore();
}
export function paste(g, x, y, w, h, R) {
  g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((R() - .5) * .12); g.fillStyle = pick(R, ['#e8e2d0', '#f2d24a', '#e8a0b0', '#cfe0e6']); g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2 + R() * 8);
  for (let i = 1; i <= 6; i++) g.lineTo(w / 2 - R() * 14, -h / 2 + h * i / 6); for (let i = 5; i >= 0; i--) g.lineTo(-w / 2 + w * i / 6, h / 2 - R() * h * .25); g.closePath(); g.fill();
  g.fillStyle = '#1b1a1d'; g.fillRect(-w * .36, -h * .38, w * .72, h * .1); for (let i = 0; i < 5; i++) g.fillRect(-w * .36, -h * .18 + i * h * .075, w * (.3 + R() * .42), h * .026); g.restore();
}

// ---- a patch of wall as a street leaves it: old faded paint underneath, fresher writing on top
export const CREWS = ['MUZ', 'OKA', 'ZEF', 'KRAM', 'SBAM', 'VOLT', 'NEMO', 'BRUMA', 'TARLO', 'ELKO', 'PIUMA', 'GRIP', 'MOSTO', 'RUGA'];
const INKS = ['#121114', '#121114', '#121114', '#b32a24', '#e6e2da', '#2f8a46', '#2a52a0', '#7a3090', '#c9cbce'];
export function wall(g, W, H, seed, { words = [], big = false, dense = 1 } = {}) {
  const R = rnd(seed);
  for (let i = 0; i < 6 * dense; i++) tag(g, R() * W * .72 - W * .05, R() * H * .7 - H * .02, W * (.22 + R() * .24), H * (.2 + R() * .2), pick(R, CREWS), pick(R, INKS), R, { alpha: .22 + R() * .2 });      // what has been there for years
  if (big) throwUp(g, W * (.04 + R() * .1), H * .16, W * .8, H * .72, pick(R, CREWS).slice(0, 3 + (R() < .3)), R);
  if (R() < .5 || !big) spray(g, W * R(), H * R(), H * .12, 180, pick(R, INKS), R, .35);
  for (let i = 0; i < 4 * dense; i++) tag(g, R() * W * .66, H * .08 + R() * H * .62, W * (.26 + R() * .26), H * (.22 + R() * .22), pick(R, CREWS), pick(R, INKS), R);
  words.forEach(w => tag(g, R() * W * .3, H * .5 + R() * H * .25, W * .66, H * .3, w, pick(R, ['#121114', '#b32a24', '#2f8a46']), R, { marker: false, extra: false }));
  if (R() < .7) stencil(g, R() * W * .75, R() * H * .55, H * .28, pick(R, ['wheel', 'cat', 'fish']), pick(R, ['#121114', '#b32a24', '#e6e2da']), R);
  for (let i = 0; i < 2 + R() * 3; i++) sticker(g, R() * W * .86, H * .25 + R() * H * .6, W * .07 + R() * W * .04, pick(R, CREWS), R);
}
