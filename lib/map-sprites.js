// Small pictures for the big map (names, pills, icons), drawn once and then only moved: cheap, and text that turns or slides
// never re-fits itself to the pixels, which is what made it shiver. Anchor (0, 0) of every sprite = its point on the ground.
const SANS = '"Helvetica Neue",Arial,sans-serif', DISPLAY = 'Optima,Candara,"Gill Sans","Noto Sans",sans-serif';
export const STREET = [12.2, 11.4, 10.6, 9.9, 9.2];
const ICON_R = { train: 11, tram: 9.5, bus: 8.5 };
const FONT = { pill: `600 12.5px ${SANS}`, name: `600 11.5px ${SANS}`, zone: `600 15px ${DISPLAY}`, quartiere: `600 21px ${DISPLAY}`, tag: `700 13px ${SANS}` }, SPACE = { zone: 1.2, quartiere: 2.5 };
STREET.forEach((s, i) => { FONT['street' + i] = `600 ${s}px ${SANS}`; });
const INK = ['rgba(52,38,30,.95)', 'rgba(52,38,30,.95)', 'rgba(65,49,39,.92)', 'rgba(78,60,47,.9)', 'rgba(78,60,47,.9)'];
// Front of a vehicle in white on a disc of radius 10
function glyph(g, kind, color) {
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.lineCap = 'round';
  if (kind === 'bus') { g.beginPath(); g.roundRect(-5, -5.4, 10, 9.6, 1.8); g.fill(); g.fillRect(-4, 3.6, 2.2, 2.2); g.fillRect(1.8, 3.6, 2.2, 2.2); g.fillStyle = color; g.fillRect(-3.7, -3.4, 7.4, 3.7); g.beginPath(); g.arc(-2.8, 2.2, .9, 0, 7); g.arc(2.8, 2.2, .9, 0, 7); g.fill(); }
  else if (kind === 'tram') { g.beginPath(); g.moveTo(-2.6, -7); g.lineTo(2.6, -7); g.moveTo(0, -7); g.lineTo(0, -4.6); g.stroke(); g.beginPath(); g.roundRect(-4, -4.8, 8, 9.2, 2.4); g.fill(); g.beginPath(); g.moveTo(-2.6, 5); g.lineTo(-4, 6.8); g.moveTo(2.6, 5); g.lineTo(4, 6.8); g.stroke(); g.fillStyle = color; g.fillRect(-2.6, -2.9, 5.2, 3.5); g.beginPath(); g.arc(0, 2.6, .95, 0, 7); g.fill(); }
  else { g.beginPath(); g.moveTo(-4.6, 3.6); g.lineTo(-4.6, -2.6); g.quadraticCurveTo(-4.6, -6, 0, -6); g.quadraticCurveTo(4.6, -6, 4.6, -2.6); g.lineTo(4.6, 3.6); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-3.2, 4.4); g.lineTo(-5, 6.8); g.moveTo(3.2, 4.4); g.lineTo(5, 6.8); g.stroke(); g.fillStyle = color; g.fillRect(-3.2, -3.4, 2.7, 3); g.fillRect(.5, -3.4, 2.7, 3); g.beginPath(); g.arc(-2.4, 1.8, .9, 0, 7); g.arc(2.4, 1.8, .9, 0, 7); g.fill(); }
}
export class Sprites {
  constructor() { this.map = new Map(); this.widths = new Map(); this.ss = 2; this.probe = document.createElement('canvas').getContext('2d'); this.left = 0; }
  reset(dpr) { this.map.clear(); this.ss = Math.max(2, dpr * 1.5); }
  // Width of a text, remembered
  width(text, style) {
    const k = style + '|' + text; let w = this.widths.get(k); if (w === undefined) { const p = this.probe; p.font = FONT[style]; w = p.measureText(text).width + (SPACE[style] || 0) * text.length; if (this.widths.size > 9000) this.widths.clear(); this.widths.set(k, w); } return w;
  }
  // Half width and height of what a label occupies, for the collision test
  iconR(kind) { return ICON_R[kind] ?? (kind.startsWith('sign:') ? 10.5 : 9); }
  // Drawing a new picture costs time: only `budget` ms per frame are spent on it, the rest waits for the next frames (returns null)
  frame(budget) { this.left = budget; }
  get(style, text, color = '', must = false) {
    const k = style + '|' + color + '|' + text; let s = this.map.get(k); if (s) return s; if (!must && this.left <= 0) return null; const t0 = performance.now();
    if (this.map.size > 1400) { let n = 500; for (const q of this.map.keys()) { this.map.delete(q); if (--n <= 0) break; } }
    s = this.draw(style, text, color); s.c.label = text; s.c.kind = style.startsWith('street') ? 'street' : style; this.map.set(k, s); this.left -= performance.now() - t0; return s;
  }
  canvas(x, y, w, h) {                       // x, y: top left corner relative to the anchor, CSS pixels
    const c = document.createElement('canvas'), k = this.ss; c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, -x * k, -y * k); g.lineJoin = 'round'; g.textBaseline = 'middle'; return { c, g, x, y, w: c.width / k, h: c.height / k };
  }
  draw(style, text, color) {
    if (ICON_R[style]) { const R = ICON_R[style], s = this.canvas(-R - 3, -R - 3, 2*R + 6, 2*R + 6), g = s.g; g.beginPath(); g.arc(0, .8, R + 1.8, 0, 7); g.fillStyle = '#2b1d1633'; g.fill(); g.beginPath(); g.arc(0, 0, R + 1.2, 0, 7); g.fillStyle = '#fffaf1'; g.fill(); g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = color; g.fill(); g.scale(R / 10, R / 10); glyph(g, style, color); return s; }
    if (style.startsWith('sign:')) { const R = 10.5, s = this.canvas(-R - 3, -R - 3, 2*R + 6, 2*R + 6), g = s.g; g.beginPath(); g.arc(0, .8, R + 1.6, 0, 7); g.fillStyle = '#2b1d1633'; g.fill(); g.beginPath(); g.arc(0, 0, R + .6, 0, 7); g.fillStyle = '#fffaf1'; g.fill(); g.lineWidth = 1.8; g.strokeStyle = color.split('|')[0]; g.stroke(); g.font = `700 13px ${SANS}`; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(style.slice(5), 0, 1); return s; }
    if (style === 'dot') { const s = this.canvas(-17, -17, 34, 34), g = s.g; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fillStyle = '#fff'; g.shadowColor = '#0006'; g.shadowBlur = 6 * this.ss; g.fill(); g.shadowBlur = 0; g.shadowColor = 'transparent'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fillStyle = '#1769e0'; g.fill(); return s; }
    if (style === 'gaze') { const s = this.canvas(-2, -28, 56, 56), g = s.g, q = g.createRadialGradient(0, 0, 8, 0, 0, 52); q.addColorStop(0, 'rgba(23,105,224,.6)'); q.addColorStop(1, 'rgba(23,105,224,0)'); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 52, -.5, .5); g.closePath(); g.fillStyle = q; g.fill(); return s; }
    const tw = this.width(text, style);
    if (style === 'pill') { const [ink, sign] = color.split('|'); color = ink; const bw = tw + 36, bh = 22, s = this.canvas(-bw/2 - 2, -bh - 3, bw + 4, bh + 8), g = s.g; g.beginPath(); g.roundRect(-bw/2, -bh - 1, bw, bh, 7); g.fillStyle = 'rgba(246,236,221,.94)'; g.fill(); g.lineWidth = 1.3; g.strokeStyle = color; g.stroke();
      if (sign) { g.font = `13px ${SANS}`; g.fillStyle = '#000'; g.fillText(sign, -bw/2 + 6, -bh/2); } else { g.fillStyle = color; g.beginPath(); g.arc(-bw/2 + 13, -bh/2 - 1, 3.6, 0, 7); g.fill(); } g.font = FONT.pill; g.fillStyle = '#3d2a1e'; g.fillText(text, -bw/2 + 26, -bh/2); g.beginPath(); g.arc(0, 0, 2.6, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff8ee'; g.stroke(); return s; }
    if (style === 'name') { const s = this.canvas(-4, -11, tw + 8, 22), g = s.g; g.font = FONT.name; g.lineWidth = 3.4; g.strokeStyle = 'rgba(250,244,233,.92)'; g.strokeText(text, 0, 0); g.fillStyle = color; g.fillText(text, 0, 0); return s; }
    if (style === 'tag') { const w = tw + 18, s = this.canvas(-w/2 - 2, -13, w + 4, 26), g = s.g; g.beginPath(); g.roundRect(-w/2, -11, w, 22, 11); g.fillStyle = '#1769e0'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.font = FONT.tag; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(text, 0, .5); return s; }
    if (style === 'zone' || style === 'quartiere') { const big = style === 'quartiere', h = big ? 36 : 27, s = this.canvas(-tw/2 - 20, -h - 14, tw + 40, h + 22), g = s.g, sp = SPACE[style], y = -h/2 - 4; g.font = FONT[style]; if ('letterSpacing' in g) g.letterSpacing = sp + 'px'; g.textAlign = 'center';
      const T = text.toUpperCase(), fit = Math.min(1, tw / (g.measureText(T).width || 1)); g.save(); g.scale(fit, 1); g.shadowColor = '#fff8ee'; for (const b of big ? [18, 10, 3] : [8, 4]) { g.shadowBlur = b * this.ss; g.fillStyle = color; g.fillText(T, sp/2, y); } g.shadowColor = 'transparent'; g.fillText(T, sp/2, y); g.restore();
      g.globalAlpha = .55; g.fillStyle = color; g.beginPath(); g.roundRect(-17, -6, 34, 2, 1); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(0, 1.5, 5, 0, 7); g.fillStyle = '#f6ecdd'; g.fill(); g.beginPath(); g.arc(0, 1.5, 3, 0, 7); g.fillStyle = '#7a2a1c'; g.fill(); return s; }
    const r = +style.slice(6), size = STREET[r], hh = size * .5 + 4, s = this.canvas(-tw/2 - 3, -hh, tw + 6, hh * 2), g = s.g; g.font = FONT[style]; g.textAlign = 'center'; g.lineWidth = Math.max(2.2, size * .24); g.strokeStyle = 'rgba(247,240,228,.8)'; g.strokeText(text, 0, 0); g.fillStyle = INK[r]; g.fillText(text, 0, 0); return s;
  }
}
