// Small things that make a street read as a street from nearby: eaves, chimneys, dormers, balconies, downpipes, awnings, shop boards.
import { named } from './vie-data.js';
import { FRONTS } from './luoghi-fronts.js';
import * as THREE from 'three';
import { heights, boxAt } from './portico.js';
const C = h => new THREE.Color(h), WOOD = C('#6d4c35'), IRON = C('#262320'), PIPE = C('#8a6a52'), STONE = C('#bfae92'), DARK = C('#20242a');
const AWN = ['#8c3b2e', '#3f5b46', '#c9a05a', '#5a6470', '#a8552f', '#d8c6a0'].map(C);
// The same integer pattern as in the shader, so awnings and boards sit exactly on the painted shop windows
export const shopAt = (bay, seed) => ((bay * 37 + Math.round(seed * 1000) * 17 + (bay * bay % 29) * 11) % 97) / 97;
export const windowBays = L => Math.max(1, Math.round(L / 3.1));
export class Edge { constructor(a, c) { this.a = a; this.L = Math.hypot(c[0]-a[0], c[1]-a[1]); this.u = [(c[0]-a[0])/this.L, (c[1]-a[1])/this.L]; this.v = [-this.u[1], this.u[0]]; } x(u, v) { return this.a[0]+this.u[0]*u+this.v[0]*v; } z(u, v) { return this.a[1]+this.u[1]*u+this.v[1]*v; } }
// Closed stretches of an edge at street level, between its openings
export function closed(b, ri, i, L) { const os = (b.gf?.o || []).filter(o => o[0] === ri && o[1] === i); if (!os.length) return null; const out = []; let u = 0; for (const o of os) { if (o[2] - u > .05) out.push([u, o[2]]); u = Math.max(u, o[3]); } if (L - u > .05) out.push([u, L]); return out; }
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length-1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) c = !c; return c; };
const edgeDist = (x, z, rings) => { let d = 1e9; for (const r of rings) r.forEach((a, i) => { const b = r[(i+1)%r.length], dx = b[0]-a[0], dz = b[1]-a[1], t = Math.max(0, Math.min(1, ((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1))); d = Math.min(d, Math.hypot(x-a[0]-t*dx, z-a[1]-t*dz)); }); return d; };

// the two walls of the Piazza Verdi mural (layers/graffiti.js): no awnings or shop boards there
const PAINTED = [[[648.1, -271.2], [639.1, -281.1]], [[641.1, -264.8], [648.1, -271.2]]];
const near = (a, p) => Math.hypot(a[0] - p[0], a[1] - p[1]) < .2;
const painted = (a, c, list = PAINTED.concat(FRONTS)) => list.some(([p, q]) => near(a, p) && near(c, q) || near(a, q) && near(c, p));
// a spot of a front drawn by hand (boards under a portico hang on walls that are not building edges)
const onFront = (x, z) => FRONTS.some(([p, q]) => { const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < .8; });
export function trimBuilding(B, b, wall, shops, free) {
  if (b.k !== 'house' || b.h < 4 || b.ours) return;
  const hang = (kind, F, from, u, y, out, w, h, d, color) => (B.hang ||= []).push({ kind, from, to: B.pos.length / 3, x: F.x(u, -out / 2), z: F.z(u, -out / 2), y, w, h, d, color, yaw: Math.atan2(-F.u[1], F.u[0]), nx: -F.v[0], nz: -F.v[1] });
  const { porch } = heights(b), H = b.h, st = b.st, r = b.r, rnd = k => Math.abs(Math.sin(r * 917.3 + k * 12.9898) * 43758.5453) % 1, trim = { r: wall.r * .55 + STONE.r * .5, g: wall.g * .55 + STONE.g * .5, b: wall.b * .55 + STONE.b * .5 };
  const G = Math.min(porch ? 5 : 3.9, H < 7 ? H - .5 : 9), grand = b.pal || b.mer, n = Math.max(1, Math.floor((H - G - .5) / 3.5 + .002)), fh = (H - G - .5) / n, pitched = st < 2;
  b.p.forEach((ring, ri) => ring.forEach((a, i) => {
    const w = b.w[ri][i]; if (w === '2' || !ri && b.bare?.has(i)) return; const m = ring.length, F = new Edge(a, ring[(i+1)%m]), L = F.L; if (L < 1 || !free(F.x(L/2, -.7), F.z(L/2, -.7), b)) return;
    const wp = b.w[ri][(i+m-1)%m], wn = b.w[ri][(i+1)%m];
    if (b.mer) boxAt(B, F, -.15, L + .15, -.22, 0, H - .5, H, trim, 7, 0, true);
    else if (pitched) { const j = rnd(i + 61) * .03 /* no two eaves share a plane where houses meet */, o = .42 + j, e0 = wp === '2' ? 0 : o, e1 = wn === '2' ? 0 : o; boxAt(B, F, -e0 * .9, L + e1 * .9, -o, .05, H - .2 - j, H + .03 + j, WOOD, 7, 0, true); if (st === 0 && L > 3) boxAt(B, F, 0, L, -.16, .02, H - .46, H - .2, trim, 7, 0, true); }
    else if (L > 2) boxAt(B, F, -.08, L + .08, -.1, .3, H - .05, H + .55, trim, 7, 0);
    if (L < 2.6) return;
    if (pitched && wp === '2' && rnd(i + 5) < .55) { const from = B.pos.length / 3; boxAt(B, F, .1, .185, -.11, -.02, w === '1' ? 5.02 : .1, H - .2, PIPE, 7); hang('pipe', F, from, .14, (w === '1' ? 5 : 0) + 1.6, .12, .09, Math.min(3, H - 1), .09, PIPE); }
    const bays = windowBays(L), bw = L / (w === '1' ? Math.max(1, Math.round(L / 3.7)) : bays), nb = w === '1' ? Math.max(1, Math.round(L / 3.7)) : bays;
    if (fh > 2.3 && bw > 2.2 && !painted(a, ring[(i+1)%m], FRONTS)) {      // no balconies on a front drawn by hand
      const bal = (u, y, hw, d) => { const from = B.pos.length / 3; boxAt(B, F, u - hw, u + hw, -d, 0, y, y + .13, trim, 7, 0, true); const y1 = y + 1.05;
        if (st > 0 && rnd(3) < .5) { boxAt(B, F, u - hw, u + hw, -d, -d + .08, y + .13, y1, trim, 7); boxAt(B, F, u - hw, u - hw + .08, -d, 0, y + .13, y1, trim, 7); boxAt(B, F, u + hw - .08, u + hw, -d, 0, y + .13, y1, trim, 7); }
        else { rail(B, F, u - hw, -d, u + hw, -d, y + .13, y1); rail(B, F, u - hw, -d, u - hw, 0, y + .13, y1); rail(B, F, u + hw, -d, u + hw, 0, y + .13, y1); boxAt(B, F, u - hw - .03, u + hw + .03, -d - .03, -d + .03, y1, y1 + .05, IRON, 7); } hang('balcony', F, from, u, y + .59, d, 2 * hw, 1.18, d, trim); };
      if (st === 0) { if (L > 7 && n > 1 && rnd(i + 11) < .4) { const k = Math.floor(nb / 2); bal((k + .5) * bw, G + .38, .95, .62); } }
      else if (L > 5 && n > 1) for (let k = 0; k < nb; k++) if ((k + Math.floor(r * 90) + i) % 3 === 0) for (let f = 0; f < n; f++) bal((k + .5) * bw, G + f * fh + .3, Math.min(1.35, bw * .46), 1.05); }
    // Dormers look out over the eaves
    if (st === 0 && !grand && L > 7 && rnd(i + 23) < .3) { const u = L * (.3 + rnd(i) * .4); if (inside(F.x(u, 2.6), F.z(u, 2.6), ring) && !ri) { boxAt(B, F, u - .75, u + .75, 1, 3.4, H + .1, H + 1.55, wall, 7); boxAt(B, F, u - .95, u + .95, .8, 3.5, H + 1.55, H + 1.68, WOOD, 7, 0, true); boxAt(B, F, u - .42, u + .42, .96, 1.02, H + .62, H + 1.4, DARK, 7); } }
    // Awnings and boards on the shops the wall shader paints
    if (w === '0' && !ri && !grand && !painted(a, ring[(i+1)%m])) for (const [p, q] of closed(b, ri, i, L) || [[0, L]]) { const l = q - p, k2 = windowBays(l), w2 = l / k2; if (l < 2.6) continue;
      for (let k = 0; k < k2; k++) { const s = shopAt(k, r); const u = p + (k + .5) * w2; if (s <= .45 || G < 3.2 || !free(F.x(u, -.7), F.z(u, -.7), b)) continue; const hw = Math.min(1.05, w2 * .36);
        if (s > .55 && s < .73) { const from = B.pos.length / 3, colour = AWN[Math.floor(s * 97) % AWN.length]; awning(B, F, u - hw - .2, u + hw + .2, 2.98, .95, colour); hang('awning', F, from, u, 2.62, .95, 2 * hw + .4, .72, .95, colour); } else if (s > .73) shops.push({ F, u, w: 2 * hw + .3, y: 3.02, r: s * 7.3 % 1 }); } }
  }));
  if (pitched && H > 5 && !b.mer) { const o = b.p[0], c = o.reduce((s, q) => [s[0] + q[0] / o.length, s[1] + q[1] / o.length], [0, 0]); const F = new Edge(o[0], o[1]), cu = (c[0]-o[0][0])*F.u[0] + (c[1]-o[0][1])*F.u[1], cv = (c[0]-o[0][0])*F.v[0] + (c[1]-o[0][1])*F.v[1];
    for (let k = 0, m = 1 + Math.floor(rnd(31) * 3); k < m; k++) { const u = cu + (rnd(40 + k) - .5) * 9, v = cv + (rnd(50 + k) - .5) * 6, x = F.x(u, v), z = F.z(u, v); if (!inside(x, z, o)) continue; const d = edgeDist(x, z, b.p); if (d < .8) continue; const y = H + Math.min(d, 5) * .4, s = .28 + rnd(k) * .16;
      boxAt(B, F, u - s, u + s, v - s * .8, v + s * .8, H, y + 1.05, wall, 7); boxAt(B, F, u - s - .1, u + s + .1, v - s * .8 - .1, v + s * .8 + .1, y + 1.05, y + 1.17, PIPE, 7); }
    if (st === 0 && rnd(77) < .07 && edgeDist(...c, b.p) > 3.5) { const y = H + 1.7, q = 1.9;  // altana, the wooden roof terrace
      boxAt(B, F, cu - q, cu + q, cv - q, cv + q, y - .6, y, WOOD, 7, 0, true); for (const i of [-1, 1]) for (const j of [-1, 1]) boxAt(B, F, cu + i * (q - .15) - .08, cu + i * (q - .15) + .08, cv + j * (q - .15) - .08, cv + j * (q - .15) + .08, y, y + 2.5, WOOD, 7); boxAt(B, F, cu - q - .2, cu + q + .2, cv - q - .2, cv + q + .2, y + 2.5, y + 2.62, PIPE, 7, 0, true); for (const s of [-1, 1]) { boxAt(B, F, cu - q, cu + q, cv + s * q - .04, cv + s * q + .04, y + .9, y + 1, WOOD, 7); boxAt(B, F, cu + s * q - .04, cu + s * q + .04, cv - q, cv + q, y + .9, y + 1, WOOD, 7); } } }
}
function put(B, F, q, nx, ny, nz, c, uv, info, both) {      // plain quad in frame coordinates (u, v, y)
  const k = B.pos.length / 3; q.forEach((p, i) => { B.pos.push(F.x(p[0], p[1]), p[2], F.z(p[0], p[1])); B.nor.push(nx, ny, nz); B.col.push(c.r, c.g, c.b); B.uv.push(...uv[i]); B.info.push(...info); });
  B.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); if (both) B.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
}
function rail(B, F, u0, v0, u1, v1, y0, y1) { const l = Math.hypot(u1 - u0, v1 - v0); put(B, F, [[u0, v0, y0], [u1, v1, y0], [u1, v1, y1], [u0, v0, y1]], -F.v[0], 0, -F.v[1], IRON, [[0, 0], [l, 0], [l, 1], [0, 1]], [0, 13, 0, 1], true); }
function awning(B, F, u0, u1, y, d, c) { const w = u1 - u0, i = [0, 14, 0, 1];
  put(B, F, [[u0, -d, y - .5], [u1, -d, y - .5], [u1, 0, y], [u0, 0, y]], -F.v[0] * .45, .89, -F.v[1] * .45, c, [[0, 0], [w, 0], [w, 1], [0, 1]], i, true);
  put(B, F, [[u0, -d, y - .72], [u1, -d, y - .72], [u1, -d, y - .5], [u0, -d, y - .5]], -F.v[0], 0, -F.v[1], c, [[0, 0], [w, 0], [w, .2], [0, .2]], i, true); }

// ---- shop boards: one small atlas of generic trade names, no real businesses
const NAMES = ['Forno', 'Caffè', 'Libreria', 'Farmacia', 'Tabacchi', 'Sartoria', 'Ottica', 'Gelateria', 'Fiori', 'Ferramenta', 'Merceria', 'Enoteca', 'Cartoleria', 'Osteria', 'Pizzeria', 'Barbiere', 'Calzature', 'Antichità', 'Frutta e verdura', 'Dischi e vinili', 'Biciclette', 'Salumeria', 'Orologeria', 'Profumeria'];
const BOARD = [['#2f3b34', '#e9dcb8'], ['#5a2a22', '#f0dfba'], ['#e6d9bd', '#3a2b22'], ['#26313f', '#e8d9b0'], ['#6b4a2f', '#f3e3c0'], ['#d9c9a4', '#5a2a22']];
export function boardMaterial(uniforms) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 1024;
  NAMES.forEach((n, i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 85, [bg, fg] = BOARD[(i * 5 + (i >> 2)) % 6]; g.fillStyle = bg; g.fillRect(x, y, 512, 85); g.strokeStyle = fg; g.globalAlpha = .5; g.lineWidth = 2; g.strokeRect(x + 7, y + 7, 498, 71); g.globalAlpha = 1; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${i % 3 === 0 ? 'italic 600' : '600'} 50px ${i % 2 ? '"Optima","Gill Sans",sans-serif' : 'Palatino,Georgia,serif'}`; g.fillText(i % 3 === 1 ? n.toUpperCase() : n, x + 256, y + 46, 470); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0 }); m.onBeforeRender = () => { m.emissiveIntensity = uniforms.uNight.value * .75; }; return m;
}
export function boards(list, anchors) {      // list of { F, u, w, y, r }: thin boxes, only the front carries the name
  const pos = [], nor = [], uv = [], idx = [], anc = [];
  list.forEach((s, j) => { const { F, u, y } = s; s.from = s.to = pos.length / 3; if (named(F.x(u, 0), F.z(u, 0)) || onFront(F.x(u, 0), F.z(u, 0))) return; const w = Math.max(1.5, s.w) / 2, h = .21, i = Math.floor(s.r * NAMES.length) % NAMES.length, x0 = (i % 2) * .5, v1 = 1 - Math.floor(i / 2) * 85 / 1024, v0 = v1 - 85 / 1024, d = -.09;
    const f = (q, nx, ny, nz, t) => { const k = pos.length / 3; q.forEach((p, m) => { pos.push(F.x(p[0], p[1]), p[2], F.z(p[0], p[1])); nor.push(nx, ny, nz); uv.push(...t[m]); anc.push(...anchors[j]); }); idx.push(k, k + 2, k + 1, k, k + 3, k + 2); };
    const e = [[x0 + .003, v0 + .003], [x0 + .008, v0 + .003], [x0 + .008, v0 + .006], [x0 + .003, v0 + .006]];
    f([[u - w, d, y - h], [u + w, d, y - h], [u + w, d, y + h], [u - w, d, y + h]], -F.v[0], 0, -F.v[1], [[x0 + .5, v0], [x0, v0], [x0, v1], [x0 + .5, v1]]);   // seen from outside, u runs right to left
    f([[u - w, 0, y - h], [u + w, 0, y - h], [u + w, d, y - h], [u - w, d, y - h]], 0, -1, 0, e); f([[u - w, d, y + h], [u + w, d, y + h], [u + w, 0, y + h], [u - w, 0, y + h]], 0, 1, 0, e);
    f([[u - w, 0, y - h], [u - w, d, y - h], [u - w, d, y + h], [u - w, 0, y + h]], -F.u[0], 0, -F.u[1], e); f([[u + w, d, y - h], [u + w, 0, y - h], [u + w, 0, y + h], [u + w, d, y + h]], F.u[0], 0, F.u[1], e); s.to = pos.length / 3; });
  const g = new THREE.BufferGeometry(), a = (n, v, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); a('position', pos, 3); a('normal', nor, 3); a('uv', uv, 2); a('aAnchor', anc, 2); g.setIndex(idx); return g;
}
