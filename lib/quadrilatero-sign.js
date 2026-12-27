// Signs and boards of the Quadrilatero drawn with some material in them (layers/quadrilatero*.js): worn painted fascias with
export const SERIF = 'Palatino,"Book Antiqua",Georgia,serif', SANS = '"Gill Sans",Optima,Helvetica,sans-serif', HAND = '"Segoe Print","Bradley Hand","Comic Sans MS","Marker Felt",cursive';
const rnd = seed => { let n = (seed | 0) || 7; return () => (n = (n * 75 + 74) % 65537) / 65537; };
const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c); const v = m ? parseInt(m[1], 16) : 0x808080; return [v >> 16, (v >> 8) & 255, v & 255]; };
const mix = (c, t, a) => { const [r, g, b] = hex(c), [R, G, B] = hex(t); return `rgb(${Math.round(r + (R - r) * a)},${Math.round(g + (G - g) * a)},${Math.round(b + (B - b) * a)})`; };
const lum = c => { const [r, g, b] = hex(c); return (.299 * r + .587 * g + .114 * b) / 255; };
const hashOf = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 65521; return h; };

// worn paint with one of eight surfaces (plain, wood grain, stripes, tiles, marble, brushed metal, planks, diamonds)
function paint(g, w, h, bg, seed, wear = 1, surface = 0) {
  const r = rnd(seed), grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, mix(bg, '#ffffff', .1)); grad.addColorStop(.5, bg); grad.addColorStop(1, mix(bg, '#000000', .16));
  g.fillStyle = grad; g.fillRect(0, 0, w, h); g.save(); g.globalAlpha = .5;
  if (surface === 1) for (let y = 0; y < h; y += 2 + r() * 3) { g.fillStyle = `rgba(0,0,0,${.04 + r() * .09})`; g.fillRect(0, y, w, 1); g.fillStyle = 'rgba(0,0,0,.14)'; g.beginPath(); g.ellipse(r() * w, y, 10 + r() * 30, 2, 0, 0, 7); g.fill(); }
  else if (surface === 2) for (let x = 0; x < w; x += 22) { g.fillStyle = (x / 22) % 2 ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.1)'; g.fillRect(x, 0, 22, h); }
  else if (surface === 3) { g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; for (let x = 0; x < w; x += 30) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }
  else if (surface === 4) for (let k = 0; k < 7; k++) { g.strokeStyle = `rgba(255,255,255,${.12 + r() * .18})`; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * w, y = 0; g.moveTo(x, y); for (let t = 0; t < 8; t++) { x += (r() - .5) * 50; y += h / 8; g.lineTo(x, y); } g.stroke(); }
  else if (surface === 5) for (let x = 0; x < w; x += 2) { g.fillStyle = `rgba(255,255,255,${r() * .09})`; g.fillRect(x, 0, 1, h); g.fillStyle = `rgba(0,0,0,${r() * .08})`; g.fillRect(x + 1, 0, 1, h); }
  else if (surface === 6) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2; for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.fillStyle = 'rgba(0,0,0,.08)'; for (let k = 0; k < 5; k++) g.fillRect(x + 4 + r() * 50, r() * h, 10 + r() * 30, 1); } }
  else if (surface === 7) { g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1.5; for (let x = -h; x < w + h; x += 26) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.moveTo(x + h, 0); g.lineTo(x, h); g.stroke(); } }
  g.restore();
  for (let i = 0; i < 260 * wear; i++) { g.fillStyle = r() < .5 ? `rgba(255,255,255,${.02 + r() * .06})` : `rgba(0,0,0,${.03 + r() * .08})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
  for (let i = 0; i < 7 * wear; i++) { const x = r() * w; g.fillStyle = `rgba(0,0,0,${.03 + r() * .05})`; g.fillRect(x, 0, 1 + r() * 2, h * (.4 + r() * .6)); }
  const sh = g.createLinearGradient(0, 0, w, 0); sh.addColorStop(0, 'rgba(0,0,0,.18)'); sh.addColorStop(.06, 'rgba(0,0,0,0)'); sh.addColorStop(.94, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = sh; g.fillRect(0, 0, w, h);
}
// small drawings that flank the name, by what the shop sells (paths in the ink colour over a dark shadow)
const ICONS = {
  wheat: (g, c, u) => { g.lineWidth = u * .07; g.beginPath(); g.moveTo(0, u * .5); g.lineTo(0, -u * .4); g.stroke(); for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * u * .14, -u * .35 + k * u * .17, u * .06, u * .13, s * .6, 0, 7); g.fill(); } },
  fish: (g, c, u) => { g.beginPath(); g.ellipse(0, 0, u * .42, u * .22, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(u * .35, 0); g.lineTo(u * .62, -u * .2); g.lineTo(u * .62, u * .2); g.fill(); g.fillStyle = c.back; g.beginPath(); g.arc(-u * .22, -u * .05, u * .04, 0, 7); g.fill(); },
  ham: (g, c, u) => { g.beginPath(); g.ellipse(0, u * .1, u * .3, u * .4, .3, 0, 7); g.fill(); g.lineWidth = u * .06; g.beginPath(); g.moveTo(-u * .1, -u * .3); g.lineTo(-u * .22, -u * .5); g.stroke(); g.beginPath(); g.arc(-u * .22, -u * .52, u * .07, 0, 7); g.fill(); },
  cheese: (g, c, u) => { g.beginPath(); g.moveTo(-u * .45, u * .25); g.lineTo(u * .45, u * .25); g.lineTo(u * .45, -u * .05); g.lineTo(u * .1, -u * .3); g.closePath(); g.fill(); g.fillStyle = c.back; for (const [x, y] of [[.2, .12], [-.1, .17], [.3, -.05]]) { g.beginPath(); g.arc(u * x, u * y, u * .05, 0, 7); g.fill(); } },
  grape: (g, c, u) => { for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) { g.beginPath(); g.arc((k - r / 2) * u * .22, -u * .25 + r * u * .2, u * .1, 0, 7); g.fill(); } g.lineWidth = u * .05; g.beginPath(); g.moveTo(0, -u * .35); g.quadraticCurveTo(u * .1, -u * .5, u * .25, -u * .45); g.stroke(); },
  cup: (g, c, u) => { g.beginPath(); g.moveTo(-u * .3, -u * .1); g.lineTo(u * .3, -u * .1); g.quadraticCurveTo(u * .28, u * .35, 0, u * .38); g.quadraticCurveTo(-u * .28, u * .35, -u * .3, -u * .1); g.fill(); g.lineWidth = u * .06; g.beginPath(); g.arc(u * .34, u * .06, u * .12, -1.5, 1.5); g.stroke(); for (const x of [-.12, .06]) { g.beginPath(); g.moveTo(u * x, -u * .2); g.quadraticCurveTo(u * (x + .1), -u * .32, u * x, -u * .45); g.stroke(); } },
  fork: (g, c, u) => { g.lineWidth = u * .07; g.beginPath(); g.moveTo(-u * .2, u * .45); g.lineTo(-u * .2, -u * .1); g.stroke(); for (const x of [-.32, -.2, -.08]) { g.beginPath(); g.moveTo(u * x, -u * .1); g.lineTo(u * x, -u * .45); g.stroke(); } g.beginPath(); g.moveTo(u * .22, u * .45); g.lineTo(u * .22, -u * .45); g.quadraticCurveTo(u * .42, -u * .2, u * .22, u * .1); g.fill(); },
  bread: (g, c, u) => { g.beginPath(); g.ellipse(0, u * .05, u * .48, u * .27, 0, 0, 7); g.fill(); g.strokeStyle = c.back; g.lineWidth = u * .05; for (const x of [-.25, 0, .25]) { g.beginPath(); g.moveTo(u * (x - .08), -u * .1); g.lineTo(u * (x + .05), u * .15); g.stroke(); } },
  tomato: (g, c, u) => { g.beginPath(); g.arc(0, u * .08, u * .33, 0, 7); g.fill(); g.fillStyle = c.back; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(Math.cos(k * 1.26) * u * .1, -u * .22 + Math.sin(k * 1.26) * u * .03, u * .1, u * .04, k * 1.26, 0, 7); g.fill(); } },
  pizza: (g, c, u) => { g.beginPath(); g.moveTo(0, u * .5); g.lineTo(-u * .4, -u * .25); g.quadraticCurveTo(0, -u * .45, u * .4, -u * .25); g.closePath(); g.fill(); g.fillStyle = c.back; for (const [x, y] of [[-.1, -.1], [.15, -.12], [0, .15]]) { g.beginPath(); g.arc(u * x, u * y, u * .06, 0, 7); g.fill(); } },
  book: (g, c, u) => { g.beginPath(); g.moveTo(0, -u * .25); g.quadraticCurveTo(-u * .3, -u * .4, -u * .5, -u * .3); g.lineTo(-u * .5, u * .3); g.quadraticCurveTo(-u * .3, u * .2, 0, u * .35); g.quadraticCurveTo(u * .3, u * .2, u * .5, u * .3); g.lineTo(u * .5, -u * .3); g.quadraticCurveTo(u * .3, -u * .4, 0, -u * .25); g.fill(); },
  gem: (g, c, u) => { g.beginPath(); g.moveTo(-u * .3, -u * .15); g.lineTo(-u * .15, -u * .35); g.lineTo(u * .15, -u * .35); g.lineTo(u * .3, -u * .15); g.lineTo(0, u * .4); g.closePath(); g.fill(); g.strokeStyle = c.back; g.lineWidth = u * .03; g.beginPath(); g.moveTo(-u * .3, -u * .15); g.lineTo(u * .3, -u * .15); g.moveTo(-u * .1, -u * .15); g.lineTo(0, u * .4); g.moveTo(u * .1, -u * .15); g.lineTo(0, u * .4); g.stroke(); },
  flower: (g, c, u) => { for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(Math.cos(k * 1.047) * u * .2, Math.sin(k * 1.047) * u * .2 - u * .1, u * .1, u * .17, k * 1.047 + 1.57, 0, 7); g.fill(); } g.fillStyle = c.back; g.beginPath(); g.arc(0, -u * .1, u * .08, 0, 7); g.fill(); },
  bottle: (g, c, u) => { g.beginPath(); g.moveTo(-u * .08, -u * .45); g.lineTo(u * .08, -u * .45); g.lineTo(u * .08, -u * .2); g.quadraticCurveTo(u * .3, -u * .05, u * .3, u * .15); g.lineTo(u * .3, u * .45); g.lineTo(-u * .3, u * .45); g.lineTo(-u * .3, u * .15); g.quadraticCurveTo(-u * .3, -u * .05, -u * .08, -u * .2); g.fill(); },
  star: (g, c, u) => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -1.57 + k * .628, rr = k % 2 ? u * .16 : u * .38; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); },
};
const KIND_ICONS = { deli: ['ham', 'cheese', 'wheat'], butch: ['ham', 'star'], green: ['tomato', 'grape', 'wheat'], fish: ['fish'], bake: ['bread', 'wheat'], bar: ['cup', 'bottle', 'grape'], rest: ['fork', 'bottle', 'tomato'], food: ['fork', 'pizza', 'bread'], pizza: ['pizza', 'tomato'],
  sweet: ['cup', 'star', 'flower'], wine: ['bottle', 'grape'], book: ['book', 'star'], jewel: ['gem', 'star'], flor: ['flower'], hotel: ['star'], cloth: [], shop: ['star'], market: ['wheat', 'fish', 'cheese', 'tomato'] };
const icon = (g, name, x, y, u, ink, back) => { g.save(); g.translate(x, y); g.lineCap = 'round'; g.fillStyle = g.strokeStyle = 'rgba(0,0,0,.45)'; g.translate(u * .03, u * .04); ICONS[name](g, { back }, u); g.translate(-u * .03, -u * .04); g.fillStyle = g.strokeStyle = ink; ICONS[name](g, { back }, u); g.restore(); };

// Many different lettering looks (the real fronts all differ). Only system font stacks are used (no files to carry): each look
// also bends the letters (condensed or wide, capitals or small caps, spaced, italic, painted by hand) so that they differ
// even where a font is missing. [family stack, weight, style, width factor, spacing in em, capitals, small caps, hand-painted]
export const LOOKS = {
  serif: [['"Times New Roman",Times,"Liberation Serif",serif', 700, '', 1, .06, 1, 0, 0], ['Georgia,"DejaVu Serif",serif', 700, 'italic', 1, 0, 0, 0, 0], ['"Palatino Linotype",Palatino,"Book Antiqua",serif', 700, '', 1, .1, 0, 1, 0],
    ['"Bodoni MT",Didot,"Playfair Display",serif', 800, '', .88, .02, 1, 0, 0], ['Baskerville,"Libre Baskerville",Georgia,serif', 600, '', 1, .04, 0, 0, 0], ['Rockwell,"Roboto Slab","Courier New",serif', 800, '', 1.05, .02, 0, 0, 0],
    ['Garamond,"EB Garamond",serif', 700, '', 1, .14, 1, 0, 0], ['Georgia,"DejaVu Serif",serif', 800, '', 1.12, .05, 1, 0, 1]],
  sans: [['Impact,"Arial Narrow","Liberation Sans Narrow",sans-serif', 400, '', .84, .03, 1, 0, 0], ['"Gill Sans",Optima,Calibri,"Liberation Sans",sans-serif', 700, '', 1, .1, 1, 0, 0], ['Futura,"Century Gothic","Trebuchet MS",sans-serif', 700, '', 1, .05, 0, 0, 0],
    ['"Arial Black",Verdana,sans-serif', 900, '', .9, 0, 0, 0, 0], ['Verdana,"DejaVu Sans",sans-serif', 700, '', 1, .02, 0, 0, 1], ['"Courier New","Liberation Mono",monospace', 700, '', 1, .04, 1, 0, 0],
    ['"Trebuchet MS",Helvetica,sans-serif', 700, 'italic', 1, .02, 0, 0, 0], ['"Gill Sans",Optima,"Liberation Sans",sans-serif', 500, '', 1.15, .16, 1, 0, 0]],
  script: [['"Brush Script MT","Lucida Handwriting","Segoe Script",cursive', 400, 'italic', 1, 0, 0, 0, 0], ['"Segoe Print","Bradley Hand","Comic Sans MS",cursive', 700, '', 1, 0, 0, 0, 1],
    ['"Snell Roundhand","Apple Chancery","URW Chancery L",cursive', 600, 'italic', 1, .02, 0, 0, 0], ['"Lucida Handwriting","Z003",cursive', 400, '', .95, 0, 0, 0, 1]],
};
const classOf = font => font.includes('#italic') ? 'script' : font === SANS ? 'sans' : 'serif';
export const pickLook = (font, key) => { const list = LOOKS[classOf(font)], [f, w, st, sx, sp, up, sc, hand] = list[hashOf(key) % list.length]; return { f, w, st, sx, sp, up: !!up, sc: !!sc, hand: !!hand }; };

// raised, shaded lettering: a dark shadow, an outline, then a vertical gradient of the ink
function letters(g, s0, x, y, px, look, ink, back, maxW, seed = 1) {
  const s = look.up ? s0.toUpperCase() : s0, r = rnd(seed); g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(x, y); g.scale(look.sx, 1);
  const font = size => `${look.st} ${look.w} ${size}px ${look.f}`.trim(); g.font = font(px); if ('fontVariantCaps' in g) g.fontVariantCaps = look.sc ? 'small-caps' : 'normal'; if ('letterSpacing' in g) g.letterSpacing = `${(px * look.sp).toFixed(1)}px`;
  const lim = maxW / look.sx, w = g.measureText(s).width; if (w > lim) { px *= lim / w; g.font = font(px); if ('letterSpacing' in g) g.letterSpacing = `${(px * look.sp).toFixed(1)}px`; }
  const gr = g.createLinearGradient(0, -px * .5, 0, px * .5); gr.addColorStop(0, mix(ink, '#ffffff', .35)); gr.addColorStop(.5, ink); gr.addColorStop(1, mix(ink, '#000000', .3));
  const draw = (str, dx, dy, rot) => { g.save(); g.translate(dx, dy); g.rotate(rot); g.lineJoin = 'round';
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillText(str, px * .045, px * .06); g.lineWidth = Math.max(2, px * .07); g.strokeStyle = mix(back, '#000000', .45); g.strokeText(str, 0, 0); g.fillStyle = gr; g.fillText(str, 0, 0); g.restore(); };
  if (!look.hand) draw(s, 0, 0, 0);
  else { g.textAlign = 'left'; let tot = g.measureText(s).width, cx = -tot / 2; for (const ch of s) { const cw = g.measureText(ch).width; g.save(); g.translate(cx + cw / 2, 0); g.textAlign = 'center'; draw(ch, 0, (r() - .5) * px * .09, (r() - .5) * .09); g.restore(); cx += cw; } }
  g.restore();
}
const frame = (g, w, h, ink, seed) => { const r = rnd(seed); g.save(); g.strokeStyle = mix(ink, '#000000', .1); g.globalAlpha = .75; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); g.lineWidth = 1.2; g.strokeRect(12, 12, w - 24, h - 24);
  g.fillStyle = mix(ink, '#000000', .1); for (const [cx, cy] of [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]]) { g.beginPath(); g.arc(cx, cy, 3.2, 0, 7); g.fill(); } g.restore(); void r; };
const rule = (g, x, y, len, ink) => { g.save(); g.strokeStyle = ink; g.globalAlpha = .7; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - len / 2, y); g.lineTo(x - 7, y); g.moveTo(x + 7, y); g.lineTo(x + len / 2, y); g.stroke(); g.fillStyle = ink; g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x + 5, y); g.lineTo(x, y + 4); g.lineTo(x - 5, y); g.fill(); g.restore(); };

// a shop fascia: lines = [big, small?]; medal = a ring on the left (as on some real fronts). Every name gets its own lettering look,
// surface, tint, border and (by kind) its own little drawings. exact: colours copied from a real front, no tint.
const TINTS = ['#8a1f1a', '#1f4a30', '#1f2f52', '#6a3a1e', '#4a2a52', '#b98a2a', '#1f5560', '#7a2a44'];
export function signEntry([w, h], { bg, ink, font = SERIF, lines, medal = false, seed = 1, kind = 'shop', exact = false }) {
  return [w, h, bg, g => {
    const key = lines.join('|'), sd = seed + hashOf(key), look = pickLook(font, key), tinted = exact ? bg : mix(bg, TINTS[hashOf(key + 't') % TINTS.length], lum(bg) > .75 ? .12 : .22);
    paint(g, w, h, tinted, sd, 1, exact ? hashOf(key) % 2 : hashOf(key + 's') % 8);
    const style = hashOf(key + 'b') % 4;      // border: double rule, heavy single, rope dots, none
    if (style === 0) frame(g, w, h, ink, sd); else if (style === 1) { g.save(); g.strokeStyle = ink; g.globalAlpha = .7; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16); g.restore(); }
    else if (style === 2) { g.save(); g.fillStyle = ink; g.globalAlpha = .75; for (let x = 12; x < w - 8; x += 14) for (const y of [8, h - 8]) { g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); } g.restore(); }
    const [a, c] = lines, icons = KIND_ICONS[kind] || [], ic = icons.length && !medal ? icons[hashOf(key + 'i') % icons.length] : null, x0 = medal ? w / 2 + h * .26 : w / 2;
    if (ic) { const u = h * .6; icon(g, ic, h * .56, h / 2, u, ink, tinted); icon(g, icons[(hashOf(key + 'i') + 1) % icons.length], w - h * .56, h / 2, u, ink, tinted); }
    if (medal) { g.save(); g.strokeStyle = ink; g.globalAlpha = .85; g.lineWidth = 3; g.beginPath(); g.arc(h * .62, h / 2, h * .3, 0, 7); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.arc(h * .62, h / 2, h * .22, 0, 7); g.stroke(); g.restore(); }
    const avail = w - (medal ? h * 1.5 : ic ? h * 1.7 : h * .7), big = Math.min(h * (c ? .46 : .58), avail * 1.5 / Math.max(5, a.length));
    letters(g, a, x0, c ? h * .38 : h / 2 + 1, big, look, ink, tinted, avail, sd);
    if (c) { rule(g, x0, h * .62, Math.min(avail * .7, 220), ink); letters(g, c, x0, h * .78, h * .2, { f: SANS, w: 500, st: '', sx: 1, sp: .1, up: false, sc: false, hand: false }, ink, tinted, avail, sd); }
  }];
}

// a board: dark ones are chalkboards written by hand, light ones are painted menu boards with dotted leaders and prices
export function boardEntry([w, h], title, rows, bg = '#1e211d', fg = '#e9e6da', seed = 3) {
  const dark = lum(bg) < .4;
  return [w, h, bg, (g, W, H) => {
    const r = rnd(seed + hashOf(title)), wood = dark ? '#5a3c22' : mix(fg, bg, .6);
    if (dark) { g.fillStyle = '#23282a'; g.fillRect(0, 0, W, H); for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(255,255,255,${.012 + r() * .02})`; g.beginPath(); g.ellipse(r() * W, r() * H, 30 + r() * 90, 12 + r() * 40, r() * 3, 0, 7); g.fill(); } }
    else paint(g, W, H, bg, seed + hashOf(title), .6);
    // wooden frame with grain
    g.fillStyle = wood; const t = 10; g.fillRect(0, 0, W, t); g.fillRect(0, H - t, W, t); g.fillRect(0, 0, t, H); g.fillRect(W - t, 0, t, H);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${.05 + r() * .1})`; g.fillRect(r() * W, r() < .5 ? 2 + r() * 6 : H - 8 + r() * 6, 14 + r() * 40, 1); }
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
    const lk = dark ? null : pickLook(hashOf(title) % 2 ? SANS : SERIF, title), ink = dark ? 'rgba(244,240,226,.92)' : fg, font = dark ? HAND : lk.f, tpx = Math.min(36, W / (title.length * .62 + 2));
    g.font = `${dark ? '' : '700 '}${tpx}px ${font}`; g.fillStyle = ink; g.save(); g.translate(W / 2, 40); g.rotate((r() - .5) * .03); g.fillText(title, 0, 0, W - 40); g.restore();
    g.strokeStyle = ink; g.globalAlpha = .75; g.lineWidth = 2; g.beginPath(); g.moveTo(W * .2, 62); for (let x = W * .2; x <= W * .8; x += 8) g.lineTo(x, 62 + Math.sin(x * .12) * 2); g.stroke(); g.globalAlpha = 1;
    const step = Math.min(44, (H - 100) / Math.max(1, rows.length));
    rows.forEach((row, i) => { const y = 96 + i * step, px = Math.min(22, step * .6); g.save(); g.translate(W / 2, y); g.rotate((r() - .5) * .025); g.font = `${dark ? '' : '500 '}${px}px ${font}`; g.fillStyle = dark ? `rgba(244,240,226,${.75 + r() * .2})` : fg; g.textAlign = 'left';
      const price = `${5 + (hashOf(row) % 9)},${['00', '50'][hashOf(row + 'p') % 2]}`; g.fillText(row, -W / 2 + 26, 0, W - 130); g.textAlign = 'right'; g.fillText(price, W / 2 - 24, 0);
      g.globalAlpha = .4; g.textAlign = 'left'; const used = Math.min(g.measureText(row).width, W - 130); g.fillText('.'.repeat(Math.max(2, Math.floor((W - 160 - used) / (px * .32)))), -W / 2 + 30 + used, 0, W - 160 - used); g.restore(); });
    if (dark) { g.globalAlpha = .5; g.strokeStyle = ink; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(W - 36 - i * 16, H - 32, 6, 0, 7); g.stroke(); } }
    g.restore();
  }];
}
