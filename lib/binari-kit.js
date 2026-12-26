// Geometry and painted textures for the station's platforms and underground levels. Points are [u, y, d] in the station
// frame (put the meshes in a group made by frame()). Vertex colours carry a simple baked shading; one mesh per texture.
import * as THREE from 'three';
import { at } from './station-plan.js';
import { ROT } from './station-plan.js';

export function frame(scene, name) { const g = new THREE.Group(), [x, z] = at(0, 0); g.position.set(x, 0, z); g.rotation.y = ROT; g.name = name; scene.add(g); return g; }

export const canvas = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const speckle = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '0,0,0'},${a * rnd()})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } };
const tiles = (base, joint, nx, ny, vary = 9) => canvas(256, 256, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '0,0,0'},${rnd() * vary / 100})`; g.fillRect(i * w / nx, j * h / ny, w / nx, h / ny); }
  speckle(g, w, h, 1500, .14); g.fillStyle = joint; for (let i = 0; i < nx; i++) g.fillRect(i * w / nx, 0, 2, h); for (let j = 0; j < ny; j++) g.fillRect(0, j * h / ny, w, 2);
});

// every texture, with the size in metres that one copy covers
export function textures() {
  const T = {
    plain: [canvas(4, 4, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); }), 1],
    speck: [canvas(128, 128, (g, w, h) => { g.fillStyle = '#eee'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1400, .25); }), 2],
    paving: [tiles('#a98b84', '#857069', 4, 4), 1.6],               // the reddish slabs of the AV platforms
    floor: [tiles('#c3bfb6', '#98948c', 3, 3), 1.8],                // grey stone of hall and underpasses
    wall: [tiles('#e7e8e4', '#b9bbb6', 2, 3, 4), 2.4],              // white panels
    tile: [tiles('#d9d6c8', '#a9a699', 8, 8, 6), 1.6],
    step: [canvas(64, 64, (g, w, h) => { g.fillStyle = '#b9b6ae'; g.fillRect(0, 0, w, h); speckle(g, w, h, 300, .2); }), 1],
    ceil: [canvas(256, 256, (g, w, h) => { g.fillStyle = '#a9aba8'; g.fillRect(0, 0, w, h); g.fillStyle = '#8f928f'; for (let i = 0; i < 16; i++) g.fillRect(i * 16, 0, 3, h); g.fillStyle = '#d5d7d4'; g.fillRect(0, 100, w, 56); g.fillStyle = '#fffdf2'; g.fillRect(8, 112, w - 16, 32); }), 4],
    glass: [canvas(256, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, '#bcd3d6'); l.addColorStop(.45, '#86a4aa'); l.addColorStop(.55, '#d3e3e4'); l.addColorStop(1, '#7c999f'); g.fillStyle = l; g.fillRect(0, 0, w, h); g.fillStyle = '#d7dad8'; for (let i = 0; i <= 2; i++) g.fillRect(i * 126, 0, 5, h); g.fillRect(0, 0, w, 6); g.fillRect(0, 200, w, 5); }), 3],
    road: [canvas(128, 128, (g, w, h) => { g.fillStyle = '#4c4d50'; g.fillRect(0, 0, w, h); speckle(g, w, h, 900, .2); }), 3],
    // the speckled blue-grey granite slabs of the lower levels, and the grey veined marble of the atrium's stair
    granite: [canvas(256, 256, (g, w, h) => { g.fillStyle = '#a3aaad'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 100 + rnd() * 120; g.fillStyle = `rgba(${v},${v + 6},${v + 10},.75)`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 1 + rnd() * 2); } g.fillStyle = '#7d8487'; for (let i = 0; i < 2; i++) { g.fillRect(i * w / 2, 0, 2, h); g.fillRect(0, i * h / 2, w, 2); } }), 1.8],
    marble: [canvas(256, 256, (g, w, h) => { g.fillStyle = '#d3d0c6'; g.fillRect(0, 0, w, h); speckle(g, w, h, 1500, .1); for (let i = 0; i < 70; i++) { g.strokeStyle = i % 3 ? 'rgba(125,122,112,.22)' : 'rgba(255,255,250,.4)'; g.lineWidth = .5 + rnd() * 1.6; let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + rnd() * 30, y + rnd() * 8, x + 30 + rnd() * 20, y + rnd() * 20, x + 40 + rnd() * 40, y + rnd() * 26); g.stroke(); } g.fillStyle = '#918d82'; for (let r = 0; r < 4; r++) { g.fillRect(0, r * h / 4, w, 2); g.fillRect((r % 2 ? .25 : .75) * w, r * h / 4, 2, h / 4); } }), 2.2],
    ballast: [canvas(128, 128, (g, w, h) => { g.fillStyle = '#5b5148'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { const v = 55 + rnd() * 80; g.fillStyle = `rgb(${v + 8},${v},${v - 8})`; g.fillRect(rnd() * w, rnd() * h, 4, 3); } }), 2],
  };
  for (const [t] of Object.values(T)) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return T;
}

export class Bake {
  // loose: the boxes of what can be knocked off (lib/indoor.js carveProps), in the frame of the meshes; floorY: where it lands
  constructor(T) { this.T = T; this.lists = new Map(); this.tris = 0; this.loose = []; this.floorY = () => undefined; }
  prop(u0, u1, y0, y1, d0, d1, opt = {}) {
    const u = (u0 + u1) / 2, d = (d0 + d1) / 2;
    this.loose.push({ at: [u, -d], y: [y0, y1], half: [Math.abs(u1 - u0) / 2 + .004, Math.abs(d1 - d0) / 2 + .004], floor: this.floorY(u, d), mass: 10, ...opt });
  }
  list(key) { let l = this.lists.get(key); if (!l) this.lists.set(key, l = { p: [], n: [], u: [], c: [] }); return l; }
  // four corners going round; opt: col, glow (no shading), uv [u0,v0,u1,v1] to stretch instead of repeating
  quad(key, a, b, c, d, col = '#ffffff', opt = {}) {
    const L = this.list(key), k = new THREE.Color(col), ux = b[0] - a[0], uy = b[1] - a[1], uz = a[2] - b[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = a[2] - d[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
    const shade = opt.glow || opt.lit ? 1 : Math.abs(ny) > .5 ? 1 : Math.abs(nx) > .5 ? .84 : .93, scale = this.T[key]?.[1] ?? 1;
    const uv = p => Math.abs(ny) > .5 ? [p[0] / scale, p[2] / scale] : Math.abs(nx) > .5 ? [p[2] / scale, p[1] / scale] : [p[0] / scale, p[1] / scale];
    const st = opt.uv && [[opt.uv[0], opt.uv[1]], [opt.uv[2], opt.uv[1]], [opt.uv[2], opt.uv[3]], [opt.uv[0], opt.uv[3]]], P = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) { const p = P[i]; L.p.push(p[0], p[1], -p[2]); L.n.push(nx, ny, nz); L.u.push(...(st ? st[i] : uv(p))); L.c.push(k.r * shade, k.g * shade, k.b * shade); }
    this.tris += 2;
  }
  floor(key, u0, u1, d0, d1, y, col, opt) { this.quad(key, [u0, y, d0], [u1, y, d0], [u1, y, d1], [u0, y, d1], col, opt); }
  // a floor with rectangular openings [u0, u1, d0, d1]
  pierced(key, u0, u1, d0, d1, y, holes, col, opt) {
    const us = [...new Set([u0, u1, ...holes.flatMap(h => [h[0], h[1]])])].filter(v => v >= u0 && v <= u1).sort((a, b) => a - b);
    for (let i = 0; i < us.length - 1; i++) { const m = (us[i] + us[i + 1]) / 2; let d = d0;
      for (const h of holes.filter(h => m > h[0] && m < h[1]).sort((a, b) => a[2] - b[2])) { if (h[2] > d) this.floor(key, us[i], us[i + 1], d, Math.min(d1, h[2]), y, col, opt); d = Math.max(d, h[3]); }
      if (d < d1) this.floor(key, us[i], us[i + 1], d, d1, y, col, opt); }
  }
  // walls: along u at depth d, or along d at position u
  wallU(key, u0, u1, d, y0, y1, col, opt) { this.quad(key, [u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d], col, opt); }
  wallD(key, u, d0, d1, y0, y1, col, opt) { this.quad(key, [u, y0, d0], [u, y0, d1], [u, y1, d1], [u, y1, d0], col, opt); }
  box(key, u0, u1, y0, y1, d0, d1, col, opt = {}) {
    this.wallU(key, u0, u1, d0, y0, y1, col, opt); this.wallU(key, u0, u1, d1, y0, y1, col, opt); this.wallD(key, u0, d0, d1, y0, y1, col, opt); this.wallD(key, u1, d0, d1, y0, y1, col, opt);
    if (!opt.open) this.floor(key, u0, u1, d0, d1, y1, col, opt); if (opt.bottom) this.floor(key, u0, u1, d0, d1, y0, col, opt);
  }
  // a thin square bar from a to b
  rod(key, a, b, s, col) {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A).normalize(), P = new THREE.Vector3(Math.abs(D.y) > .9 ? 1 : 0, Math.abs(D.y) > .9 ? 0 : 1, 0).cross(D).normalize().multiplyScalar(s / 2), Q = D.clone().cross(P);
    const c = (p, i) => { const v = new THREE.Vector3(...p); v.addScaledVector(P, i < 2 ? 1 : -1).addScaledVector(Q, i === 1 || i === 2 ? 1 : -1); return [v.x, v.y, v.z]; };
    for (let i = 0; i < 4; i++) this.quad(key, c(a, i), c(b, i), c(b, (i + 1) % 4), c(a, (i + 1) % 4), col);
  }
  // one mesh per texture; material(key, map) makes each material
  meshes(material) {
    const out = [];
    for (const [key, l] of this.lists) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(l.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(l.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(l.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(l.c, 3));
      g.computeBoundingSphere(); const m = new THREE.Mesh(g, material(key, this.T[key]?.[0])); m.matrixAutoUpdate = false; out.push(m);
    }
    this.lists.clear(); return out;
  }
}

// All the lettering of the station in one texture: add(text, opt) returns uv for Bake.quad with key 'signs'
const POSTERS = [['#f4e9d8', '#7a1f1f', '#d98c8c', 'DAL 1923', 'Mortadella Bolognina', 'quella col pistacchio, se la vuoi'],
  ['#1d4d44', '#f4efe2', '#e2b23c', 'PORTICI DI BOLOGNA', '62 km all’asciutto', 'passeggia anche quando piove'],
  ['#8c1d2c', '#ffffff', '#f2c230', 'FRECCIAROSA', 'Milano in un’ora', 'o quasi · trenitaglia'],
  ['#20355e', '#ffffff', '#e8682a', 'SOTTO LE TORRI', 'Sali sull’Asinelli', '498 gradini, nessun ascensore'],
  ['#efe3c4', '#3b2a16', '#6d8f3c', 'CRESCENTINE & TIGELLE', 'Nonna Alvisa', 'si mangia con le mani'],
  ['#f28c28', '#3a1406', '#fff0c8', 'FAME IN STAZIONE?', 'Burger Kong', 'al piano atrio, vicino ai binari']];

export class Signs {
  constructor(high = 2048) { this.high = high; this.c = document.createElement('canvas'); this.c.width = 2048; this.c.height = high; this.g = this.c.getContext('2d'); this.map = new Map(); this.x = 0; this.y = 0; this.row = 0;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; }
  add(text, { bg = '#143c8c', fg = '#fff', w = 512, h = 96, font = 52 } = {}) {
    const key = [text, bg, fg, w, h].join('|'); let r = this.map.get(key); if (r) return r;
    if (this.x + w > 2048) { this.x = 0; this.y += this.row; this.row = 0; } this.row = Math.max(this.row, h + 4);
    const g = this.g, x = this.x, y = this.y; this.x += w + 4; g.fillStyle = bg; g.fillRect(x, y, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let f = font; do g.font = `700 ${f}px "Helvetica Neue", Arial, sans-serif`; while (g.measureText(text).width > w - 16 && (f -= 2) > 14); g.fillText(text, x + w / 2, y + h / 2 + 2);
    r = [(x + 1) / 2048, 1 - (y + h - 1) / this.high, (x + w - 1) / 2048, 1 - (y + 1) / this.high]; this.map.set(key, r); this.tex.needsUpdate = true; if (y + h > this.high) console.warn('sign atlas full:', text); return r;
  }
  // a drawing of its own in the same texture: paint(g, w, h) with the origin at its corner
  art(key, w, h, paint) {
    let r = this.map.get(key); if (r) return r;
    if (this.x + w > 2048) { this.x = 0; this.y += this.row; this.row = 0; } this.row = Math.max(this.row, h + 4);
    const g = this.g, x = this.x, y = this.y; this.x += w + 4; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); paint(g, w, h); g.restore();
    r = [(x + 1) / 2048, 1 - (y + h - 1) / this.high, (x + w - 1) / 2048, 1 - (y + 1) / this.high]; this.map.set(key, r); this.tex.needsUpdate = true; if (y + h > this.high) console.warn('sign atlas full:', key); return r;
  }
  // a poster on a wall: invented advertisers, in the same atlas as the signs
  poster(i) {
    const key = 'poster' + i; let r = this.map.get(key); if (r) return r;
    const w = 196, h = 128; if (this.x + w > 2048) { this.x = 0; this.y += this.row; this.row = 0; } this.row = Math.max(this.row, h + 4);
    const g = this.g, x = this.x, y = this.y, [bg, fg, accent, top, big, small] = POSTERS[i % POSTERS.length]; this.x += w + 4;
    g.fillStyle = bg; g.fillRect(x, y, w, h); g.fillStyle = accent; g.beginPath(); g.arc(x + w - 34, y + 38, 26, 0, 6.29); g.fill(); g.fillRect(x, y + h - 26, w, 26);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    const line = (t, ly, size, c) => { let f = size; g.fillStyle = c; do g.font = `700 ${f}px "Helvetica Neue", Arial, sans-serif`; while (g.measureText(t).width > w - 16 && (f -= 1) > 9); g.fillText(t, x + 8, y + ly); };
    line(top, 24, 15, fg); line(big, 62, 30, fg); line(small, h - 12, 13, bg);
    r = [(x + 1) / 2048, 1 - (y + h - 1) / this.high, (x + w - 1) / 2048, 1 - (y + 1) / this.high]; this.map.set(key, r); this.tex.needsUpdate = true; if (y + h > this.high) console.warn('sign atlas full:', key); return r;
  }
  // hung flat on a wall at u, looking towards f (+1: larger u), from y0 up
  hoarding(B, u, y0, d, f, i, width = 2, height = 1.3) {
    const o = { uv: this.poster(i), glow: true }, a = d - f * width / 2, b = d + f * width / 2;
    B.prop(u - .01, u + .01, y0 - .01, y0 + height + .01, a, b, { mass: 14 });
    B.loose.push({ solid: true, at: [u - f * .09, -d], y: [y0 - .2, y0 + height + .2], half: [.05, width / 2 + .2] });      // the wall behind it
    B.quad('signs', [u, y0, a], [u, y0, b], [u, y0 + height, b], [u, y0 + height, a], '#fff', o);
  }
  // a sign hanging or fixed, readable from both sides: centre (u, y, d), along 'u' or 'd', height h
  place(B, u, y, d, along, h, text, opt = {}) {
    const uv = this.add(text, opt), w = h * (opt.w ?? 512) / (opt.h ?? 96), o = { uv, glow: true }, e = .03;
    // it comes down with its hangers: `upto` when the caller draws them itself, `half` when they stand wider than the lettering
    if (!opt.keep) { const half = Math.max(w / 2, opt.half ?? 0) + .02, a = along === 'u' ? half : .06, b = along === 'u' ? .06 : half;
      B.prop(u - a, u + a, y - h / 2 - .01, Math.max(y + h / 2, opt.to ?? y, opt.upto ?? y) + .01, d - b, d + b, { mass: 9, ...(opt.floor === undefined ? {} : { floor: opt.floor }) }); }
    if (opt.to !== undefined) for (const s of [-w * .4, w * .4]) { const [a, b] = along === 'u' ? [u + s, d] : [u, d + s]; B.rod('plain', [a, y + h / 2, b], [a, opt.to, b], .03, '#55595e'); }
    if (along === 'u') { B.quad('signs', [u - w / 2, y - h / 2, d - e], [u + w / 2, y - h / 2, d - e], [u + w / 2, y + h / 2, d - e], [u - w / 2, y + h / 2, d - e], '#fff', o);
      if (!opt.one) B.quad('signs', [u + w / 2, y - h / 2, d + e], [u - w / 2, y - h / 2, d + e], [u - w / 2, y + h / 2, d + e], [u + w / 2, y + h / 2, d + e], '#fff', o); }
    else { B.quad('signs', [u - e, y - h / 2, d + w / 2], [u - e, y - h / 2, d - w / 2], [u - e, y + h / 2, d - w / 2], [u - e, y + h / 2, d + w / 2], '#fff', o);
      if (!opt.one) B.quad('signs', [u + e, y - h / 2, d - w / 2], [u + e, y - h / 2, d + w / 2], [u + e, y + h / 2, d + w / 2], [u + e, y + h / 2, d - w / 2], '#fff', o); }
  }
}

// The boards hung over the high speed platforms: black, one train each in yellow, and a round clock. Four rows of one
// canvas (tracks 16 to 19), repainted when the minute changes
const AV_TRAINS = [['FR 9632', 'NAPOLI C.LE'], ['ITA 9984', 'TORINO P. NUOVA'], ['FR 9418', 'VENEZIA S. LUCIA'], ['FR 9540', 'MILANO C.LE'], ['FR 9511', 'ROMA TERMINI'], ['ITA 8917', 'SALERNO']];
export function platformBoards() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const two = n => String(n).padStart(2, '0');
  let last = -1;
  tex.paint = m => {
    m = Math.floor(m); if (m === last) return; last = m; g.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) { const y = i * 128, k = Math.floor((m + i * 4) / 11) + i, [code, to] = AV_TRAINS[k % AV_TRAINS.length], t = (Math.floor((m + i * 4) / 11) + 1) * 11 - i * 4;
      g.fillStyle = '#2b2e33'; g.fillRect(0, y, 512, 128); g.fillStyle = '#07080a'; g.fillRect(8, y + 8, 496, 112);
      g.textAlign = 'left'; g.fillStyle = '#ffc21c'; g.font = '700 38px Arial'; g.fillText(to, 22, y + 38, 350);
      g.font = '700 30px Arial'; g.fillText(`${two(Math.floor(t / 60) % 24)}:${two(t % 60)}`, 22, y + 90); g.fillStyle = '#fff'; g.font = '24px Arial'; g.fillText(code, 128, y + 90); g.fillStyle = '#ffc21c'; g.fillText(`bin. ${16 + i}`, 268, y + 90);
      g.fillStyle = '#f4f4f0'; g.beginPath(); g.arc(440, y + 64, 48, 0, 6.29); g.fill(); g.strokeStyle = '#15171a';
      for (let h = 0; h < 12; h++) { const a = h / 12 * 6.283; g.lineWidth = 3; g.beginPath(); g.moveTo(440 + Math.sin(a) * 38, y + 64 - Math.cos(a) * 38); g.lineTo(440 + Math.sin(a) * 45, y + 64 - Math.cos(a) * 45); g.stroke(); }
      for (const [a, len, w] of [[(m % 720) / 720 * 6.283, 24, 6], [(m % 60) / 60 * 6.283, 37, 4]]) { g.lineWidth = w; g.beginPath(); g.moveTo(440, y + 64); g.lineTo(440 + Math.sin(a) * len, y + 64 - Math.cos(a) * len); g.stroke(); } }
    tex.needsUpdate = true;
  };
  tex.paint(720);
  return tex;
}

// Departure boards: one canvas repainted when the minute changes
const TRAINS = [['Regionale', 'Modena'], ['Frecciarossa', 'Milano Centrale'], ['Regionale', 'Rimini'], ['Italo', 'Napoli Centrale'], ['Regionale', 'Porretta Terme'], ['Frecciarossa', 'Roma Termini'], ['Intercity', 'Ancona'], ['Regionale', 'Ferrara'], ['Frecciargento', 'Venezia S. Lucia'], ['Regionale', 'Ravenna'], ['Frecciarossa', 'Firenze S.M.N.'], ['Regionale', 'Piacenza'], ['Frecciargento', 'Verona Porta Nuova'], ['Regionale', 'Imola']];
export function departures(platformList) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  let last = -1;
  tex.paint = (m, live) => {
    m = Math.floor(m); if (m === last) return; last = m; const rows = live?.(); g.fillStyle = '#0b1020'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#1d4fa8'; g.fillRect(0, 0, 512, 40);
    g.textBaseline = 'middle'; g.font = '700 24px Arial'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText('PARTENZE  Departures', 12, 21); g.textAlign = 'right'; g.fillText(`${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, 500, 21);
    const first = Math.floor(m / 7);
    for (let i = 0; i < 6; i++) { const q = rows?.[i]; if (rows && !q) break;
      const k = first + i, fake = TRAINS[k % TRAINS.length], kind = q ? q.kind : fake[0], to = q ? q.to : fake[1], t = (k + 1) * 7 + (k * 3) % 5, y = 62 + i * 33; g.fillStyle = i % 2 ? '#131a33' : '#0b1020'; g.fillRect(0, y - 16, 512, 33);
      g.textAlign = 'left'; g.font = '700 21px Arial'; g.fillStyle = '#ffc640'; g.fillText(q ? q.time : `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`, 10, y); g.fillStyle = '#fff'; g.fillText(to, 90, y); g.font = '17px Arial'; g.fillStyle = '#9fb4e0'; g.fillText(kind, 320, y); g.textAlign = 'right'; g.font = '700 21px Arial'; g.fillStyle = '#ffc640'; g.fillText(q ? q.platform : platformList[k % platformList.length], 502, y, 80); }
    tex.needsUpdate = true;
  };
  tex.paint(720);
  return tex;
}
