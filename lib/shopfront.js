import * as THREE from 'three';
import { sharedMaterial, scaleSurfaceUV, addGround } from './interior.js';
import { standard } from './mat-cache.js';
// A traditional Bolognese wooden shop front: stone base, panelled risers, pilasters, tall panes with a transom light, an open glazed
// door, and an entablature with the painted sign. u runs along the front, w grows towards the street (out = sign of local z).
// o: { u0, u1, top, door: [l, r, h], wins: [[l, r, y0, y1]], paint, dark, gold, sign: texture, signH, base, out }
const still = o => { o.matrixAutoUpdate = false; o.updateMatrix(); return o; };
export function shopFront(group, o) {
  const { u0, u1, top, door, wins, out, base } = o, wood = sharedMaterial('wood', o.paint), dark = sharedMaterial('wood', o.dark), stone = sharedMaterial('stone', o.stone || '#b9ab95'), brass = standard(o.gold || '#c4a05a', { roughness: .42, metalness: .45 });
  const B = (a, b, y0, y1, w0, w1, m) => { const g = new THREE.Mesh(scaleSurfaceUV(new THREE.BoxGeometry(b - a, y1 - y0, w1 - w0), 'wood'), m); g.position.set((a + b)/2, (y0 + y1)/2, out*(w0 + w1)/2); g.receiveShadow = true; addGround(g, base); still(g); group.add(g); return g; };
  // panel with a raised field and a shadow line
  const panel = (a, b, y0, y1, w) => { B(a, b, y0, y1, 0, w, wood); if (b - a < .16 || y1 - y0 < .16) return; B(a + .055, b - .055, y0 + .055, y1 - .055, w, w + .006, dark); B(a + .085, b - .085, y0 + .085, y1 - .085, w, w + .022, wood); };
  const pil = (a, b) => { B(a, b, .24, top, 0, .13, wood); B(a - .025, b + .025, 0, .24, 0, .17, stone); B(a - .02, b + .02, .24, .34, 0, .155, wood); const n = Math.max(2, Math.round((b - a)/.06)), s = (b - a)/(n + .5); for (let i = 0; i < n; i++) B(a + s*(i + .5), a + s*(i + .5) + s*.42, .46, top - .3, .13, .137, dark);
    B(a - .015, b + .015, top - .2, top - .15, 0, .16, brass); B(a - .03, b + .03, top - .1, top, 0, .175, wood); };
  // openings sorted along the front, pilasters and solid stretches between them
  const all = [{ l: door[0], r: door[1], door: 1 }, ...wins.map(q => ({ l: q[0], r: q[1], y0: q[2], y1: q[3] }))].sort((a, b) => a.l - b.l); let at = u0;
  for (const q of [...all, { l: u1, r: u1 }]) { if (q.l - at > .05) { if (q.l - at < .62) pil(at, q.l); else { pil(at, at + .24); pil(q.l - .24, q.l); B(at + .24, q.l - .24, 0, .24, 0, .1, stone); panel(at + .26, q.l - .26, .26, .95, .06); panel(at + .26, q.l - .26, 1, top, .06); } } at = q.r; }
  const glass = standard('#cfe3e6', { transparent: true, opacity: .16, roughness: .08, metalness: .1, depthWrite: false, side: THREE.DoubleSide });
  const pane = (a, b, y0, y1, w) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(b - a, y1 - y0), glass); g.position.set((a + b)/2, (y0 + y1)/2, out*w); addGround(g, base); g.renderOrder = 5; still(g); group.add(g); };
  for (const q of all) { if (q.door) continue; const { l, r, y0, y1 } = q, n = Math.max(1, Math.round((r - l)/1.15)), s = (r - l)/n, tr = y1 - .36;
    B(l, r, 0, .2, 0, .13, stone); for (let i = 0; i < n; i++) panel(l + s*i, l + s*(i + 1), .2, y0 - .07, .07); B(l - .03, r + .03, y0 - .07, y0, -.1, .2, wood); B(l - .03, r + .03, y0 - .012, y0 + .004, .02, .205, brass);
    if (top - y1 > .02) B(l, r, y1, top, 0, .1, wood); for (const [a, b] of [[l, l + .05], [r - .05, r]]) B(a, b, y0, y1, -.06, .06, wood); B(l, r, y1 - .05, y1, -.06, .06, wood); B(l, r, tr - .02, tr + .02, -.03, .05, wood);
    for (let i = 1; i < n; i++) B(l + s*i - .022, l + s*i + .022, y0, y1, -.03, .05, wood); const m = Math.round((r - l)/.42); for (let i = 1; i < m; i++) B(l + (r - l)*i/m - .009, l + (r - l)*i/m + .009, tr, y1, -.01, .03, wood); pane(l, r, y0, y1, .01); }
  { const [l, r, h] = door; B(l - .02, r + .02, -.02, .045, -.12, .3, stone); if (top - h > .3) { B(l, r, h, h + .06, -.06, .11, wood); B(l, r, top - .06, top, -.02, .1, wood); pane(l, r, h + .06, top - .06, .01); for (let i = 1; i < 4; i++) B(l + (r - l)*i/4 - .009, l + (r - l)*i/4 + .009, h + .06, top - .06, -.01, .03, wood); } else B(l, r, h, top, -.06, .1, wood);
    for (const [a, b] of [[l, l + .045], [r - .045, r]]) B(a, b, 0, h, -.12, .06, wood);
    // the door stands open, folded back into the shop
    const two = r - l > 1.6, lw = (two ? (r - l)/2 : r - l) - .06; for (const sg of two ? [-1, 1] : [o.hinge || 1]) { const L = new THREE.Group(), x = sg < 0 ? l + .05 : r - .05; L.position.set(x, 0, -out*.1); L.rotation.y = -sg*out*1.42; still(L); group.add(L); const P = (a, b, y0, y1, d, m) => { const g = new THREE.Mesh(scaleSurfaceUV(new THREE.BoxGeometry(b - a, y1 - y0, d), 'wood'), m); g.position.set(-sg*(a + b)/2, (y0 + y1)/2, 0); addGround(g, base); still(g); L.add(g); };
      P(0, .09, .06, h - .02, .045, wood); P(lw - .09, lw, .06, h - .02, .045, wood); P(.09, lw - .09, .06, .16, .045, wood); P(.09, lw - .09, h - .12, h - .02, .045, wood); P(.09, lw - .09, .78, .88, .045, wood); P(.09, lw - .09, .16, .78, .025, dark); P(.15, lw - .15, .22, .72, .04, wood); P(.09, lw - .09, .88, h - .12, .008, glass); P(lw - .065, lw - .03, 1.0, 1.3, .13, brass); } }
  // entablature: architrave, sign board, dentils, cornice on brackets
  const s0 = top + .1, s1 = s0 + o.signH; B(u0 - .03, u1 + .03, top, top + .06, 0, .18, wood); B(u0 - .05, u1 + .05, top + .06, s0, 0, .215, wood); B(u0, u1, s0, s1, 0, .12, wood); B(u0 + .06, u1 - .06, s0 + .03, s1 - .03, .12, .14, brass);
  { const g = new THREE.Mesh(new THREE.PlaneGeometry(u1 - u0 - .17, o.signH - .1), new THREE.MeshLambertMaterial({ map: o.sign, emissive: '#ffffff', emissiveMap: o.sign, emissiveIntensity: .28 })); g.position.set((u0 + u1)/2, (s0 + s1)/2, out*.146); if (out < 0) g.rotation.y = Math.PI; addGround(g, base); still(g); group.add(g); }
  const dn = Math.round((u1 - u0)/.13); for (let i = 0; i < dn; i++) { const x = u0 + (u1 - u0)*(i + .28)/dn; B(x, x + (u1 - u0)/dn*.5, s1 + .02, s1 + .075, .1, .19, wood); }
  B(u0 - .02, u1 + .02, s1, s1 + .09, 0, .13, wood); B(u0 - .07, u1 + .07, s1 + .09, s1 + .14, 0, .25, wood); B(u0 - .11, u1 + .11, s1 + .14, s1 + .2, 0, .31, wood); B(u0 - .11, u1 + .11, s1 + .2, s1 + .215, 0, .32, dark);
  for (const x of [u0 + .08, u1 - .08]) { B(x - .07, x + .07, s0, s1, .12, .2, wood); B(x - .06, x + .06, s1 - .1, s1 + .09, .12, .25, wood); }
  // little brass lamps bending over the sign
  const ln = Math.max(2, Math.round((u1 - u0)/1.6)); for (let i = 0; i < ln; i++) { const x = u0 + (u1 - u0)*(i + .5)/ln; B(x - .012, x + .012, s1 + .2, s1 + .3, .27, .294, brass); B(x - .012, x + .012, s1 + .28, s1 + .3, .27, .5, brass); const c = new THREE.Mesh(new THREE.CylinderGeometry(.03, .085, .1, 12), brass); c.position.set(x, s1 + .25, out*.5); addGround(c, base); still(c); group.add(c); }
  return s1 + .2;
}
export function signTexture(title, sub, { bg = '#1d3326', fg = '#ecd9a4', line = '#c4a05a', w = 1536, h = 256, mark = '' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffffff14'); gr.addColorStop(1, '#00000030'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = line; g.lineWidth = h*.014; g.strokeRect(h*.07, h*.07, w - h*.14, h - h*.14); g.lineWidth = h*.006; g.strokeRect(h*.105, h*.105, w - h*.21, h - h*.21); g.textAlign = 'center'; g.textBaseline = 'middle'; const f = '"Bodoni 72","Didot","Playfair Display",Georgia,serif', y = sub ? h*.43 : h*.52;
  let size = h*.54; g.font = `700 ${size}px ${f}`; g.letterSpacing = size*.07 + 'px'; const k = Math.min(1, w*.8/g.measureText(title).width); size *= k; g.font = `700 ${size}px ${f}`; g.letterSpacing = size*.07 + 'px'; g.fillStyle = '#00000070'; g.fillText(title, w/2 + size*.035, y + size*.045); g.fillStyle = fg; g.fillText(title, w/2, y);
  if (sub) { g.font = `500 ${h*.115}px ${f}`; g.letterSpacing = h*.02 + 'px'; g.fillStyle = line; g.fillText(sub, w/2, h*.77, w*.86); const m = Math.min(w*.8, g.measureText(sub).width)/2 + h*.12; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w/2 + s*m, h*.77); g.lineTo(w/2 + s*Math.min(m + h*.6, w*.44), h*.77); g.lineWidth = h*.008; g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
