// Low-polygon models of street furniture. Every model stands on y = 0 and faces -z at yaw 0.
// aT per vertex: 0 own colour, 1 instance colour, 2 picture (cell + variant), 3 back of a cut-out picture, 4 picture (fixed cell), 5 glows at night,
// 6 cloth of a flag, its mast at x = 0: it streams downwind, hangs when the air is still and flaps faster when it blows
import * as THREE from 'three';
import { GRID, ART } from './props-art.js';
import { FINISH_ON } from './material-sample.js';
const C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const WHITE = [1, 1, 1], IRON = C('#2b3330'), STEEL = C('#9aa0a2'), WOOD = C('#8a5a34'), DARKWOOD = C('#5d3c22'), STONE = C('#b9b0a0'), PALE = C('#d6cfc0'), BRONZE = C('#3f4a3c'), MARBLE = C('#d9d4c8'), RUBBER = C('#1b1b1c'), LEAF = C('#3c5e26'), EYE = C('#e8b72a'), SOIL = C('#3a2a1c');
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.u = []; this.i = []; this.m = new THREE.Matrix4(); this.q = new THREE.Matrix4(); this.w = new THREE.Vector3(); }
  v(x, y, z, nx, ny, nz, c, t = 0, u = 0, v = 0) { this.w.set(x, y, z).applyMatrix4(this.m); this.p.push(this.w.x, this.w.y, this.w.z); this.w.set(nx, ny, nz).transformDirection(this.m); this.n.push(this.w.x, this.w.y, this.w.z); this.c.push(...c); this.t.push(t); this.u.push(u, v); return this.t.length - 1; }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.m.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).scale(this.w.set(s, s, s)).setPosition(x, y, z); return this; }
  box(x, y, z, w, h, d, c, t = 0) { const a = w/2, b = h/2, e = d/2; for (const [nx, ny, nz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) { const U = nx ? [0,0,1] : [1,0,0], V = ny ? [0,0,1] : [0,1,0], s = this.t.length; for (const [i, j] of [[-1,-1],[1,-1],[1,1],[-1,1]]) this.v(x+(nx+U[0]*i)*a, y+(ny+V[1]*j)*b, z+(nz+U[2]*i+V[2]*j)*e, nx, ny, nz, c, t); const f = (U[1]*V[2]-U[2]*V[1])*nx + (U[2]*V[0]-U[0]*V[2])*ny + (U[0]*V[1]-U[1]*V[0])*nz; f > 0 ? this.i.push(s, s+1, s+2, s, s+2, s+3) : this.i.push(s, s+2, s+1, s, s+3, s+2); } return this; }
  rod(a, b, r, c, n = 5, r1 = r, t = 0) { const d = new THREE.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]).normalize(), x = (Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).cross(d).normalize(), y = d.clone().cross(x), s = this.t.length; for (let i = 0; i <= n; i++) { const A = i/n*6.28319, X = x.x*Math.cos(A)+y.x*Math.sin(A), Y = x.y*Math.cos(A)+y.y*Math.sin(A), Z = x.z*Math.cos(A)+y.z*Math.sin(A); this.v(a[0]+X*r, a[1]+Y*r, a[2]+Z*r, X, Y, Z, c, t); this.v(b[0]+X*r1, b[1]+Y*r1, b[2]+Z*r1, X, Y, Z, c, t); } for (let i = 0; i < n; i++) { const j = s+i*2; this.i.push(j, j+2, j+1, j+1, j+2, j+3); } return this; }
  // a leaf or petal: a pointed blade seen from both sides, from the stalk at (x, y, z) towards heading a, raised by tip
  leaf(x, y, z, a, len, wide, tip, c, t = 0) { const dx = Math.cos(a), dz = Math.sin(a), mx = x+dx*len*.5, mz = z+dz*len*.5, my = y+tip*.55, P = [[x, y, z], [mx-dz*wide, my, mz+dx*wide], [x+dx*len, y+tip, z+dz*len], [mx+dz*wide, my, mz-dx*wide]];
    for (const side of [1, -1]) { const s = this.t.length; for (const p of P) this.v(p[0], p[1], p[2], -dx*.3, 1, -dz*.3, c, t); side > 0 ? this.i.push(s, s+1, s+2, s, s+2, s+3) : this.i.push(s, s+2, s+1, s, s+3, s+2); } return this; }
  // a flower head of five petals round a yellow eye; the petals take the colour of the instance
  bloom(x, y, z, r, turn) { for (let i = 0; i < 5; i++) this.leaf(x, y, z, turn+i*1.2566, r, r*.45, r*.35, WHITE, 1); return this.box(x, y+.008, z, r*.45, .014, r*.45, EYE); }
  // a turned shape: list of [radius, height]
  turn(x, z, prof, n, c, t = 0, sx = 1, sz = 1) { for (let k = 1; k < prof.length; k++) { const [r0, y0] = prof[k-1], [r1, y1] = prof[k], L = Math.hypot(r1-r0, y1-y0) || 1, nr = (y1-y0)/L, ny = -(r1-r0)/L, s = this.t.length; for (let i = 0; i <= n; i++) { const A = i/n*6.28319, X = Math.cos(A), Z = Math.sin(A); this.v(x+X*r0*sx, y0, z+Z*r0*sz, X*nr/sx, ny, Z*nr/sz, c, t); this.v(x+X*r1*sx, y1, z+Z*r1*sz, X*nr/sx, ny, Z*nr/sz, c, t); } for (let i = 0; i < n; i++) { const j = s+i*2; this.i.push(j, j+1, j+2, j+1, j+3, j+2); } } return this; }
  ball(x, y, z, rx, ry, rz, c, n = 7, t = 0) { const pr = []; for (let k = 0; k <= 4; k++) { const A = -Math.PI/2 + k/4*Math.PI; pr.push([Math.cos(A), Math.sin(A)]); } const s = this.t.length; pr.forEach(([r, h]) => { for (let i = 0; i <= n; i++) { const A = i/n*6.28319; this.v(x+Math.cos(A)*r*rx, y+h*ry, z+Math.sin(A)*r*rz, Math.cos(A)*r/rx, h/ry, Math.sin(A)*r/rz, c, t); } }); for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const j = s+k*(n+1)+i; this.i.push(j, j+n+1, j+1, j+1, j+n+1, j+n+2); } return this; }
  // a picture facing -z; t 2 follows the variant of the instance, 4 stays on its cell
  pic(x, y, z, w, h, cell, t = 4, back = false, up = false) { const u0 = (cell % GRID)/GRID, v1 = 1-Math.floor(cell/GRID)/GRID, k = 1/GRID, e = .004, s = this.t.length; for (const [i, j] of [[-1,-1],[1,-1],[1,1],[-1,1]]) { const U = u0+e+(back ? i*.5+.5 : .5-i*.5)*(k-2*e), V = v1-k+e+(j*.5+.5)*(k-2*e); up ? this.v(x+i*w/2, y, z-j*h/2, 0, 1, 0, WHITE, t, U, V) : this.v(x+i*w/2, y+j*h/2, z, 0, 0, back ? 1 : -1, back ? STEEL : WHITE, back ? 3 : t, U, V); } back || up ? this.i.push(s, s+1, s+2, s, s+2, s+3) : this.i.push(s, s+2, s+1, s, s+3, s+2); return this; }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeBoundingBox(); return g; }
}
const K = f => () => { const k = new Kit(); f(k); return k.done(); };
const planks = (back, k) => { for (const x of [-.75, .75]) { k.box(x, .21, -.02, .06, .42, .42, IRON); if (back) k.at(0, 0, 0).box(x, .62, .23, .05, .46, .05, IRON); } for (let i = 0; i < 4; i++) k.box(0, .44, -.19+i*.125, 1.8, .035, .1, WOOD); if (back) for (let i = 0; i < 3; i++) k.box(0, .56+i*.13, .2+i*.02, 1.8, .1, .03, WOOD); };
// The park bench with its wood told apart board by board (material trial, lib/material-sample.js): every slat its own tone,
// one of them newly replaced, faded on top where one sits, dark underneath and at the cut ends, screws over the supports, mud
// at the feet. aT 7 = wood and 8 = iron of a bench: propMaterial adds the grain and the rust. `color0` keeps the flat colours,
// for the before/after switch (the screws then take the colour of the wood and vanish into it).
const SLATS = [[1.9, 1.9, 1.75], [.45, .42, .42], [1.05, 1.05, 1.05], [1.25, 1.55, 2.1], [.72, .55, .42], [1.5, 1.22, .85], [.6, .66, .75]];
const SCREWS = [-.75, .75].flatMap(x => [[x, .4585, -.19], [x, .4585, -.065], [x, .4585, .06], [x, .4585, .185]]), BACK = [-.75, .75].flatMap(x => [0, 1, 2].map(i => [x, .56 + i * .13, .183 + i * .02]));
const bench = back => () => {
  const screws = back ? [...SCREWS, ...BACK] : SCREWS;
  const g = K(k => { planks(back, k); for (const [x, y, z] of screws) k.box(x, y, z, .024, y > .5 && z > .1 ? .024 : .006, y > .5 && z > .1 ? .006 : .024, IRON); })();
  const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, T = g.attributes.aT, iron = back ? 4 : 2, wood = iron + 4 + (back ? 3 : 0), flat = C.clone();
  for (let i = 0; i < P.count; i++) {
    const box = Math.floor(i / 24), y = P.getY(i), ny = N.getY(i);
    let r = 1, gr = 1, b = 1;
    if (box >= wood) { flat.setXYZ(i, ...WOOD); r = gr = b = .55; }      // a screw head
    else if (box >= iron) {      // a slat
      [r, gr, b] = SLATS[(box - iron) % SLATS.length].map(v => 1 + (v - 1) * .75); T.setX(i, 7);
      if (ny > .5) { const worn = P.getZ(i) < -.02 ? 1.18 : 1.02; r *= worn; gr *= worn * 1.05; b *= worn * 1.14; }
      else { const k = ny < -.5 ? .45 : Math.abs(N.getX(i)) > .5 ? .35 : .84; r *= k; gr *= k; b *= k; }
    } else { T.setX(i, 8); if (y < .03) { r = 1.7; gr = 1.35; b = 1.05; } else if (ny > .5 || N.getZ(i) < -.5) { r = 1.25; gr = 1.35; b = 1.55; } }
    C.setXYZ(i, Math.min(1, C.getX(i) * r), Math.min(1, C.getY(i) * gr), Math.min(1, C.getZ(i) * b));
  }
  g.setAttribute('color0', flat);
  return g;
};
const figure = (k, y, col, { robe = 0, arm = 0, hat = 0, book = 0, s = 1 } = {}) => {        // a standing person of about 1.8 m times s
  k.at(0, y, 0, 0, 0, 0, s); if (robe) k.turn(0, 0, [[.36, 0], [.30, .5], [.24, 1.05], [.27, 1.4], [.1, 1.55]], 9, col); else { for (const x of [-.1, .1]) k.rod([x*1.2, 0, x*.6], [x, .86, 0], .09, col, 6, .11); k.turn(0, 0, [[.30, .55], [.22, .95], [.27, 1.38], [.1, 1.55]], 9, col, 0, 1, .75); }
  k.ball(0, 1.68, -.01, .115, .15, .13, col); if (hat) k.turn(0, 0, [[.12, 1.76], [.15, 1.92], [.01, 2.12]], 7, col);
  k.rod([-.27, 1.4, 0], arm ? [-.52, 1.85, -.2] : [-.36, 1.05, -.02], .065, col, 5, .05); if (arm) k.rod([-.52, 1.85, -.2], [-.6, 2.25, -.3], .05, col, 5, .035); else k.rod([-.36, 1.05, -.02], [-.18, .98, -.28], .05, col, 5, .04);
  k.rod([.27, 1.4, 0], [.36, 1.08, -.05], .065, col, 5, .05); k.rod([.36, 1.08, -.05], [.16, 1.05, -.3], .05, col, 5, .04); if (book) k.box(.05, 1.08, -.34, .38, .04, .26, col); if (hat) k.rod([-.38, 0, -.3], [-.38, 2.2, -.3], .025, col, 5); k.at(); };
const plinth = (k, w, h, d = w, c = STONE) => k.box(0, .12, 0, w*1.7, .24, d*1.7, PALE).box(0, .33, 0, w*1.35, .18, d*1.35, c).box(0, .42+h/2, 0, w, h, d, c).box(0, .42+h, 0, w*1.18, .12, d*1.18, PALE);
const STATUES = [,
  k => { plinth(k, 1.7, 2.9, 3); const y = 3.4, c = BRONZE; k.at(0, y, 0); k.ball(0, 1.55, .05, .42, .47, .95, c, 9); for (const [x, z, f] of [[-.22, -.6, -.35], [.22, -.6, .1], [-.22, .75, .1], [.22, .75, .3]]) { k.rod([x, 1.3, z], [x, .65, z+f*.5], .13, c, 6, .08); k.rod([x, .65, z+f*.5], [x, .05, z+f*.2], .075, c, 6, .07); } k.rod([0, 1.75, -.7], [0, 2.45, -1.2], .26, c, 7, .16); k.rod([0, 2.45, -1.12], [0, 2.1, -1.6], .16, c, 7, .09); k.rod([0, 1.7, .95], [0, .8, 1.25], .1, c, 5, .04);
    k.at(0, y+1.15, .1); k.turn(0, 0, [[.26, .75], [.22, 1.05], [.29, 1.45], [.1, 1.6]], 8, c, 0, 1, .8); k.ball(0, 1.75, -.02, .13, .17, .15, c); k.turn(0, 0, [[.17, 1.86], [.15, 1.98], [.02, 2]], 8, c); for (const s of [-1, 1]) { k.rod([s*.2, .85, 0], [s*.45, .35, -.3], .12, c, 6, .09); k.rod([s*.45, .35, -.3], [s*.44, -.2, -.1], .08, c, 6, .07); k.rod([s*.28, 1.42, 0], [s*.32, 1.05, -.35], .08, c, 5, .06); } k.at(); },
  k => { plinth(k, 1.9, 3); k.box(0, 3.75, 0, 1.6, .5, 1.6, STONE); figure(k, 4, BRONZE, { arm: 1, s: 1.5 }); k.rod([-.9, 5.6, -.45], [-.9, 8.6, -.45], .04, BRONZE); k.box(-.35, 8, -.45, 1.1, .8, .05, BRONZE); },
  k => { plinth(k, 1.3, 3.2, 1.3, MARBLE); figure(k, 3.75, MARBLE, { robe: 1, hat: 1, arm: 1, s: 1.55 }); },
  k => { plinth(k, 1.4, 2.4); figure(k, 2.9, BRONZE, { arm: 1, s: 1.45 }); },
  k => { plinth(k, 1.5, 2.6); figure(k, 3.1, BRONZE, { book: 1, s: 1.5 }); },
  k => { k.box(0, .25, 0, 2.6, .5, 2.6, PALE).box(0, .75, 0, 1.9, .5, 1.9, STONE); k.turn(0, 0, [[.55, 1], [.62, 1.2], [.46, 1.4], [.4, 8], [.62, 8.4], [.62, 8.6]], 12, C('#b06a4c')); k.box(0, 8.68, 0, 1.3, .16, 1.3, PALE); figure(k, 8.76, BRONZE, { robe: 1, arm: 1, s: 1.15 }); },
  k => { plinth(k, .75, 1.35); k.turn(0, 0, [[.12, 1.83], [.36, 2.02], [.34, 2.2], [.12, 2.36], [.1, 2.45]], 9, BRONZE, 0, 1, .65); k.ball(0, 2.62, 0, .16, .21, .18, BRONZE, 9); },
  k => { plinth(k, .95, .8); figure(k, 1.3, C('#5a4433'), { robe: 1, s: 1.1 }); },
  k => { plinth(k, 1.5, 2.5, 1.5, MARBLE); figure(k, 3, MARBLE, { robe: 1, book: 1, s: 1.55 }); }];
// a mast of the station square with its flag: bands from the mast outwards, waved by the material (aT 6)
const flag = band => K(k => { const M = C('#7fb3a6'); k.turn(0, 0, [[.16, 0], [.16, .12], [.08, .2], [.065, 4], [.045, 9], [.01, 9.05]], 8, M); k.ball(0, 9.1, 0, .08, .08, .08, C('#c9a13a'));
  for (let i = 0; i < 9; i++) band(k, i, .05 + i * .14 + .07, 8.3, .14); });
export const GEO = {
  flagpole0: flag((k, i, x, y, w) => k.box(x, y, 0, w, .82, .02, C(['#1f8a4c', '#e9e7e0', '#c8303a'][Math.floor(i / 3)]), 6)),
  flagpole1: flag((k, i, x, y, w) => { k.box(x, y, 0, w, .82, .02, C('#1b3f94'), 6); if (i > 1 && i < 7) for (const s of [-1, 1]) for (const f of [-1, 1]) k.box(x, y + s * (i === 4 ? .23 : i % 2 ? .17 : .08), f * .016, .06, .06, .004, C('#e8c630'), 6); }),
  // three perforated-steel seats on one beam (the coach station)
  bench7: K(k => { for (let i = -1; i <= 1; i++) { k.box(i*.62, .44, 0, .54, .04, .44, STEEL); k.box(i*.62, .71, .26, .54, .42, .05, STEEL); k.box(i*.62, .5, .24, .06, .1, .04, IRON); } k.box(0, .39, 0, 1.9, .06, .1, IRON); for (const x of [-.9, .9]) { k.box(x, .19, 0, .06, .38, .4, IRON); k.box(x, .52, 0, .04, .2, .04, IRON); } }),
  bench0: bench(1), bench2: bench(0), bench1: K(k => k.box(0, .22, 0, 1.5, .44, .4, STONE).box(0, .47, 0, 1.8, .1, .55, PALE)),
  bin0: K(k => { k.turn(0, 0, [[.2, .12], [.24, .9], [.26, .92], [.26, .96], [.15, .97]], 10, IRON); k.turn(0, 0, [[.14, 0], [.14, .13]], 8, IRON); k.turn(0, 0, [[.16, 1.1], [.27, 1.08], [.2, 1.2], [.01, 1.24]], 10, IRON); for (const a of [0, 2.1, 4.2]) k.rod([Math.cos(a)*.22, .95, Math.sin(a)*.22], [Math.cos(a)*.22, 1.1, Math.sin(a)*.22], .015, IRON, 3); }),
  bin1: K(k => { k.rod([0, 0, .16], [0, 1.15, .16], .03, STEEL); k.turn(0, 0, [[.01, .42], [.17, .42], [.21, .95], [.19, .95], [.18, .9]], 9, C('#3f6f4a')); k.box(0, 1.1, 0, .4, .03, .4, C('#3f6f4a')); }),
  bollard: K(k => k.turn(0, 0, [[.09, 0], [.09, .08], [.06, .12], [.055, .78], [.08, .82], [.08, .87], [.05, .9], [.06, .96], [.01, 1.01]], 8, IRON)),
  rack: K(k => { for (const z of [-.38, .38]) k.rod([0, 0, z], [0, .78, z], .025, STEEL); k.rod([0, .78, -.38], [0, .78, .38], .025, STEEL); }),
  bike: K(k => { const wheel = z => { const s = 12; for (let i = 0; i < s; i++) { const a = i/s*6.283, b = (i+1)/s*6.283; k.rod([0, .33+Math.sin(a)*.32, z+Math.cos(a)*.32], [0, .33+Math.sin(b)*.32, z+Math.cos(b)*.32], .02, RUBBER, 3); } for (let i = 0; i < 4; i++) { const a = i*.785; k.rod([0, .33+Math.sin(a)*.31, z+Math.cos(a)*.31], [0, .33-Math.sin(a)*.31, z-Math.cos(a)*.31], .004, STEEL, 3); } }; wheel(-.52); wheel(.52); const F = (a, b, r = .018) => k.rod([0, ...a], [0, ...b], r, WHITE, 5, r, 1); F([.33, .52], [.30, .08]); F([.30, .08], [.8, .2]); F([.33, .52], [.72, .18]); F([.30, .08], [.78, -.32], .022); F([.72, .18], [.80, -.32]); F([.33, -.52], [.96, -.3]);
    k.box(0, .87, .22, .13, .05, .25, RUBBER); k.rod([-.26, .99, -.24], [.26, .99, -.24], .013, STEEL, 4); for (const x of [-.26, .26]) k.rod([x, .99, -.24], [x*.95, .98, -.12], .017, RUBBER, 4); k.rod([-.1, .24, .08], [.1, .36, .08], .012, STEEL, 3); k.box(0, .8, -.52, .3, .02, .2, STEEL).box(0, .92, -.52, .32, .2, .22, C('#7a6a50')); }),
  recycle: K(k => { k.box(0, .75, 0, 1.36, 1.16, 1.06, C('#5e6466')); k.box(0, .14, 0, 1.2, .1, .9, IRON); for (const x of [-.55, .55]) for (const z of [-.4, .4]) k.rod([x-.04, .08, z], [x+.04, .08, z], .08, RUBBER, 7); k.box(0, 1.43, .02, 1.3, .13, 1, WHITE, 1).box(0, 1.54, .06, 1.08, .1, .74, WHITE, 1); k.box(0, 1.33, 0, 1.44, .09, 1.14, WHITE, 1); k.box(0, 1.42, -.42, .62, .13, .34, RUBBER); k.pic(0, .82, -.535, .5, .5, ART.label); k.rod([-.74, 1.1, 0], [-.74, 1.1, .3], .03, STEEL, 4); k.rod([.74, 1.1, 0], [.74, 1.1, .3], .03, STEEL, 4); }),
  recycle2: K(k => { k.turn(0, 0, [[.55, .06], [.72, .1], [.74, .8], [.62, 1.3], [.3, 1.62], [.12, 1.66], [.01, 1.66]], 14, WHITE, 1); k.rod([0, 1.6, 0], [0, 1.86, 0], .05, STEEL); for (const a of [0, Math.PI]) { k.at(0, 1.2, 0, 0, a); k.turn(0, -.62, [[.13, -.1], [.13, .1]], 8, RUBBER, 0, 1, .5); } k.at(); k.pic(0, .72, -.76, .42, .42, ART.label); }),
  post: K(k => { const R = C('#b3221c'); k.box(0, 1.2, 0, .44, .62, .3, R).box(0, 1.54, -.01, .5, .07, .36, R).box(0, 1.38, -.156, .3, .035, .02, RUBBER).box(0, 1.12, -.156, .26, .2, .01, C('#f2efe6')); k.box(0, .45, .04, .1, .9, .1, IRON); }),
  fountain: K(k => { k.turn(0, 0, [[.2, 0], [.2, .1], [.12, .16], [.11, 1.02], [.16, 1.08], [.16, 1.14], [.07, 1.26], [.01, 1.3]], 9, IRON); k.rod([0, .82, -.1], [0, .84, -.27], .022, C('#a98644'), 5); k.rod([0, .84, -.27], [0, .77, -.29], .018, C('#a98644'), 5); k.turn(0, -.34, [[.2, 0], [.24, .1], [.2, .1], [.17, .04], [.01, .04]], 9, STONE); }),
  planter: K(k => { k.box(0, .28, 0, 1, .56, .5, C('#8d8478')).box(0, .55, 0, 1.06, .07, .56, C('#a39a8c')).box(0, .59, 0, .94, .02, .44, SOIL);
    const r = i => Math.abs(Math.sin(i*12.9898)*43758.5453) % 1;
    for (let i = 0; i < 110; i++) { const x = -.45+.9*r(i), z = -.2+.4*r(i+200), y = .59+.2*r(i+400)*(1-Math.abs(z)*2); k.leaf(x, y, z, r(i+600)*6.283, .09+.06*r(i+800), .032, .02+.08*r(i+900), i%3 ? LEAF : C('#5a8236')); }
    for (let i = 0; i < 17; i++) { const x = -.42+.84*(i+.5)/17, z = (r(i+40)-.5)*.34, y = .78+.14*r(i+60); k.rod([x, .59, z], [x, y, z], .007, LEAF, 3); k.bloom(x, y, z, .055+.02*r(i+80), i); } }),
  table: K(k => { k.turn(0, 0, [[.36, .71], [.37, .735], [.01, .74]], 12, C('#ddd8cc')); k.rod([0, .03, 0], [0, .72, 0], .028, IRON, 5); k.turn(0, 0, [[.23, 0], [.22, .025], [.03, .05]], 9, IRON); k.rod([.1, .74, .06], [.1, .8, .06], .035, WHITE, 6, .04); k.box(-.08, .755, -.1, .14, .03, .1, WHITE, 1); }),
  chair: K(k => { for (const x of [-.19, .19]) { k.rod([x, 0, -.2], [x*.95, .45, -.18], .014, IRON, 4); k.rod([x, 0, .22], [x, .86, .2], .014, IRON, 4); } k.box(0, .455, 0, .43, .03, .42, WHITE, 1); k.box(0, .74, .2, .4, .2, .025, WHITE, 1); }),
  parasol: K(k => { k.box(0, .05, 0, .55, .1, .55, C('#8d8a84')); k.rod([0, .1, 0], [0, 2.62, 0], .024, C('#c9b58c'), 5); k.at(0, 2.1, 0, 0, .39); k.turn(0, 0, [[1.42, -.12], [1.42, 0], [.03, .52], [.01, .54]], 8, WHITE, 1); k.turn(0, 0, [[.03, .50], [1.41, -.01]], 8, [.55, .55, .55], 1); k.at(); }),
  menu: K(k => { for (const s of [-1, 1]) { k.at(0, 0, s*.18, -s*.17); k.box(0, .5, 0, .58, .92, .025, DARKWOOD); } for (const a of [0, Math.PI]) { k.at(Math.sin(a)*.18, 0, -Math.cos(a)*.18, .17, a); k.pic(0, .5, -.02, .54, .86, ART.menu, 2); } k.at(); }),
  crate: K(k => { k.at(0, 0, 0, .0); for (const z of [-.27, .27]) k.box(0, .3, z*.95, .76, .6, .02, WOOD); k.at(0, .62, 0, -.32); k.box(0, 0, 0, .8, .05, .6, WOOD); for (const z of [-.3, .3]) k.box(0, .07, z, .8, .14, .02, C('#b98a52')); for (const x of [-.4, .4]) k.box(x, .07, 0, .02, .14, .6, C('#b98a52')); k.pic(0, .115, 0, .78, .58, ART.fruit, 2, false, true); k.at(); }),
  flowers: K(k => { k.turn(0, 0, [[.01, 0], [.17, 0], [.23, .24], [.25, .25], [.21, .25], [.19, .22]], 9, C('#a8532f')); k.turn(0, 0, [[.01, .22], [.2, .22]], 9, SOIL);
    const r = i => Math.abs(Math.sin(i*12.9898)*43758.5453) % 1;
    for (let i = 0; i < 60; i++) { const a = i*2.39996, q = .17*Math.sqrt(r(i)); k.leaf(Math.cos(a)*q, .22+.14*r(i+100), Math.sin(a)*q, a+(r(i+200)-.5), .1+.05*r(i+300), .035, .03+.07*r(i+400), i%3 ? LEAF : C('#5a8236')); }
    for (let i = 0; i < 13; i++) { const a = i*2.4+.6, q = .05*Math.sqrt(i), y = .4+.06*r(i+500); k.rod([Math.cos(a)*q*.5, .22, Math.sin(a)*q*.5], [Math.cos(a)*q, y, Math.sin(a)*q], .006, LEAF, 3); k.bloom(Math.cos(a)*q, y, Math.sin(a)*q, .048, a); } }),
  box: K(k => { const c = C('#b08a5a'), d = C('#8f6d42'); k.box(0, .19, 0, .52, .38, .4, c).box(0, .385, 0, .1, .012, .4, d); k.at(.06, .38, .02, 0, .5).box(0, .14, 0, .36, .28, .3, C('#bd9868')); k.at(); }),
  cone: K(k => { const o = C('#e2541a'); k.box(0, .02, 0, .36, .04, .36, RUBBER); k.turn(0, 0, [[.13, .04], [.095, .25]], 9, o); k.turn(0, 0, [[.095, .25], [.07, .4]], 9, C('#f3f1ec')); k.turn(0, 0, [[.07, .4], [.03, .62], [.01, .63]], 9, o); }),
  barrier: K(k => { const r = C('#c9281f'), w = C('#f3f1ec'); for (const x of [-.65, .65]) { k.rod([x, 0, -.22], [x, .95, 0], .02, STEEL, 4); k.rod([x, 0, .22], [x, .95, 0], .02, STEEL, 4); } for (let i = 0; i < 6; i++) k.box(-.625+i*.25, .84, 0, .25, .2, .03, i%2 ? r : w); }),
  sign: K(k => { k.rod([0, 0, .03], [0, 2.75, .03], .03, STEEL, 6); k.pic(0, 2.42, -.012, .62, .62, ART.sign, 2); k.pic(0, 2.42, 0, .62, .62, ART.sign, 2, true); }),
  poster: K(k => { for (const x of [-1, 1]) k.rod([x, 0, .03], [x, 2.35, .03], .035, C('#59605c'), 6); k.box(0, 1.5, .02, 2.1, 1.5, .05, C('#7b827d')); k.pic(-.5, 1.5, -.012, .94, 1.36, ART.poster, 2); k.pic(.5, 1.5, -.012, .94, 1.36, ART.poster+2); k.at(0, 0, .04, 0, Math.PI); k.pic(-.5, 1.5, -.012, .94, 1.36, ART.poster+4); k.pic(.5, 1.5, -.012, .94, 1.36, ART.poster+1); k.at(); }),
  kiosk: K(k => { const g = C('#2f5a45'), d = C('#24463a'); k.box(0, 1.25, .1, 2.9, 2.3, 1.9, g).box(0, .1, 0, 3.1, .2, 2.2, STONE).box(0, 2.5, 0, 3.5, .16, 2.8, d); k.box(0, 2.68, 0, 2.9, .2, 2.2, d).box(0, 2.86, 0, 2.1, .16, 1.4, C('#2f5a45')); k.box(0, 1.55, -.86, 1, .9, .04, C('#ffe9b8'), 5).box(0, 1.02, -1.02, 1.3, .06, .4, WOOD); for (const x of [-1, 1]) { k.pic(x, 1.3, -.87, .78, 1.6, x < 0 ? ART.mags : ART.mag2); k.at(x*.95, .55, -1.12, -.35); k.box(0, 0, 0, .8, .06, .5, WOOD); k.pic(0, .035, 0, .78, .48, ART.mags, 4, false, true); k.at(); } for (const s of [-1, 1]) { k.at(0, 0, 0, 0, s*Math.PI/2); k.pic(0, 1.3, -1.47, 1.5, 1.5, ART.mag2); k.at(); } k.box(0, 2.28, -1.36, 3.3, .22, .05, WHITE, 1); }),
  stall: K(k => { for (const x of [-1.45, 1.45]) { k.rod([x, 0, -1], [x, 2.25, -1], .03, STEEL, 4); k.rod([x, 0, 1], [x, 2.6, 1], .03, STEEL, 4); } const s = k.t.length; for (let i = 0; i < 6; i++) { const x0 = -1.6+i*.5333, x1 = x0+.5333, t = i%2 ? 1 : 0, c = i%2 ? WHITE : C('#f1ece0'); const L = Math.hypot(.4, 2.7), n = [0, 2.7/L, -.4/L], j = k.t.length; k.v(x0, 2.2, -1.45, ...n, c, t); k.v(x1, 2.2, -1.45, ...n, c, t); k.v(x1, 2.6, 1.25, ...n, c, t); k.v(x0, 2.6, 1.25, ...n, c, t); k.i.push(j, j+2, j+1, j, j+3, j+2); const q = k.t.length; const e = [.5, .5, .48].map((v, m) => v*c[m]); k.v(x0, 2.19, -1.45, 0, -1, 0, e, t); k.v(x1, 2.19, -1.45, 0, -1, 0, e, t); k.v(x1, 2.59, 1.25, 0, -1, 0, e, t); k.v(x0, 2.59, 1.25, 0, -1, 0, e, t); k.i.push(q, q+1, q+2, q, q+2, q+3); k.box((x0+x1)/2, 2.09, -1.45, .5333, .24, .02, c, t); } void s;
    k.box(0, .4, -.45, 2.8, .8, .9, C('#6b5a48')); for (let i = 0; i < 4; i++) { k.at(-1.05+i*.7, .92, -.45, -.28); k.box(0, 0, 0, .66, .12, .92, C('#b98a52')); k.pic(0, .065, 0, .6, .86, ART.fruit+[0, 2, 1, 3][i], 4, false, true); k.at(); } k.box(0, .9, .75, 2.2, .06, .5, WOOD); }),
  fence0: K(k => { for (const x of [-.95, .95]) k.box(x, .5, 0, .08, 1, .08, DARKWOOD); for (const y of [.35, .8]) k.box(0, y, 0, 1.9, .09, .03, WOOD); for (let i = 0; i < 8; i++) k.box(-.82+i*.235, .52, -.03, .09, .86, .02, C('#a06f42')); }),
  fence1: K(k => { const g = C('#2f6a46'); for (const y of [.12, 1]) k.box(0, y, 0, 1.9, .035, .03, g); for (let i = 0; i < 13; i++) k.box(-.95+i*.158, .55, 0, .022, .95, .022, g); }),
  slide: K(k => { const r = C('#c9341f'), b = C('#2b62a8'), y = C('#e2b22c'); for (const x of [-.4, .4]) for (const z of [.5, 1.3]) k.box(x, 1.05, z, .08, 2.1, .08, y); k.box(0, 1.25, .9, .85, .06, .85, WOOD); k.at(0, .72, -.45, -.62); k.box(0, 0, 0, .55, .04, 2.35, r); for (const x of [-.29, .29]) k.box(x, .1, 0, .04, .2, 2.35, r); k.at(0, .62, 1.62, .35); for (let i = 0; i < 5; i++) k.rod([-.3, -.45+i*.27, 0], [.3, -.45+i*.27, 0], .02, STEEL, 4); for (const x of [-.32, .32]) k.box(x, .05, 0, .05, 1.4, .05, b); k.at(0, 2.1, .9); k.turn(0, 0, [[.75, 0], [.01, .55]], 4, b); k.at(); }),
  swing: K(k => { const g = C('#2b62a8'); for (const x of [-1.5, 1.5]) for (const z of [-.75, .75]) k.rod([x, 0, z], [x*.93, 2.2, 0], .045, g, 5); k.rod([-1.42, 2.2, 0], [1.42, 2.2, 0], .045, g, 5); for (const x of [-.7, .7]) { for (const e of [-.22, .22]) k.rod([x+e, .45, 0], [x+e, 2.2, 0], .008, STEEL, 3); k.box(x, .44, 0, .5, .04, .2, RUBBER); } }),
  spring: K(k => { k.turn(0, 0, [[.13, 0], [.1, .1], [.13, .2], [.1, .3], [.12, .4]], 7, STEEL); k.ball(0, .62, 0, .17, .2, .42, WHITE, 8, 1); k.ball(0, .92, -.36, .13, .15, .17, WHITE, 7, 1); k.rod([-.2, .88, -.2], [.2, .88, -.2], .018, RUBBER, 4); k.box(0, .7, .4, .06, .2, .2, WHITE, 1); }),
  carousel: K(k => { k.turn(0, 0, [[1.05, .1], [1.05, .2], [.01, .2]], 14, C('#c9341f')); k.rod([0, .2, 0], [0, .85, 0], .05, STEEL, 6); k.turn(0, 0, [[.3, .82], [.3, .86], [.01, .87]], 10, C('#e2b22c')); for (let i = 0; i < 4; i++) { const a = i*1.571; k.at(Math.cos(a)*.75, 0, Math.sin(a)*.75, 0, -a); k.box(0, .42, 0, .3, .05, .5, C('#2b62a8')).box(.16, .58, 0, .04, .32, .5, C('#2b62a8')); k.at(); } }),
  pool: K(k => { k.turn(0, 0, [[1.06, 0], [1.06, .1], [1, .14], [1, .5], [1.05, .54], [1.05, .62], [.9, .62], [.88, .4]], 20, PALE); k.turn(0, 0, [[.9, .42], [.01, .42]], 20, C('#3f7f8c')); k.turn(0, 0, [[.14, .4], [.1, .9], [.36, 1.2], [.38, 1.26], [.3, 1.26], [.05, 1.18], [.05, 1.5], [.1, 1.6], [.01, 1.7]], 10, STONE); })
};
// RideBolo e-bike: the city's shared bikes, modelled after the silver-grey RideMovi fleet with orange rims, black basket
// and battery on the rear rack. Same footprint as GEO.bike so stations and collision boxes are unchanged.
export const RIDEBIKE = K(k => {
  const FR = C('#b7bcc0'), OR = C('#ef7b1f'), BK = C('#1b1c1e'), DK = C('#2a2c2f'), TY = C('#121314'), ST = C('#bcc1c4'), CY = C('#25b7c7'), RD = C('#c4261c'), WH = C('#eeeeea'), GR = C('#505357'), LAMP = C('#e4e8ea');
  const R = .335;
  const wheel = z => {
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28319, b = (i + 1) / 16 * 6.28319; k.rod([0, R + Math.sin(a) * (R - .03), z + Math.cos(a) * (R - .03)], [0, R + Math.sin(b) * (R - .03), z + Math.cos(b) * (R - .03)], .03, TY, 4); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28319, b = (i + 1) / 16 * 6.28319; k.rod([0, R + Math.sin(a) * .284, z + Math.cos(a) * .284], [0, R + Math.sin(b) * .284, z + Math.cos(b) * .284], .015, OR, 4); }
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28319; k.rod([0, R, z], [0, R + Math.sin(a) * .268, z + Math.cos(a) * .268], .0035, ST, 3); }
    k.rod([-.06, R, z], [.06, R, z], .025, DK, 6); k.rod([-.078, R, z], [-.06, R, z], .034, BK, 6); k.rod([.06, R, z], [.078, R, z], .034, BK, 6);
  };
  const arc = (zc, Rr, a0, a1, n, w, th, col) => { const d = (a1 - a0) / n; for (let i = 0; i < n; i++) { const a = a0 + (i + .5) * d, len = Math.abs(d) * Rr * 1.05 + .012; k.at(0, R + Math.cos(a) * Rr, zc + Math.sin(a) * Rr, a, 0, 0); k.box(0, 0, 0, w, th, len, col); k.at(); } };
  wheel(-.54); wheel(.52);
  // fenders: black mudguard over the front wheel, large rear guard over the rear wheel
  arc(-.54, .378, -1.75, .85, 9, .075, .022, BK);
  arc(.52, .383, -1.05, 2.25, 10, .095, .024, BK);
  // silver step-through frame
  k.rod([0, .76, -.35], [0, .99, -.365], .033, FR, 7);
  k.rod([0, .86, -.35], [0, .67, -.24], .036, FR, 7);
  k.rod([0, .67, -.24], [0, .46, -.07], .040, FR, 7);
  k.rod([0, .46, -.07], [0, .31, .07], .040, FR, 7);
  k.rod([0, .29, .08], [0, .86, .225], .031, FR, 7);
  k.rod([-.06, .29, .08], [.06, .29, .08], .036, DK, 8);
  for (const q of [-1, 1]) {
    k.rod([q * .045, .29, .08], [q * .06, R, .50], .018, FR, 5);
    k.rod([q * .04, .73, .20], [q * .06, R, .50], .016, FR, 5);
  }
  k.box(0, .82, -.365, .12, .035, .05, FR);
  for (const q of [-1, 1]) k.rod([q * .05, .81, -.365], [q * .055, R, -.54], .023, FR, 6);
  // orange chainguard and motor cover on both sides
  for (const q of [-1, 1]) {
    k.rod([q * .055, .30, .08], [q * .085, .30, .08], .072, OR, 10);
    k.rod([q * .082, .30, .08], [q * .098, .30, .08], .036, BK, 8);
    k.box(q * .070, .335, .30, .030, .105, .34, OR);
    k.rod([q * .055, R, .47], [q * .085, R, .47], .05, OR, 8);
    k.rod([q * .06, R, .52], [q * .088, R, .52], .03, DK, 8);
    const up = q > 0 ? .15 : -.15;
    k.rod([q * .10, .30, .08], [q * .11, .30 + up, .08], .012, DK, 4);
    k.box(q * .125, .30 + up, .08, .08, .022, .07, BK);
  }
  // rear rack, battery and light
  k.box(0, .82, .44, .16, .025, .36, BK);
  for (const q of [-1, 1]) k.rod([q * .06, .70, .22], [q * .07, .81, .60], .01, DK, 4);
  k.box(0, .885, .44, .155, .115, .32, BK);
  k.box(0, .946, .44, .13, .012, .27, GR);
  k.box(0, .905, .603, .13, .04, .012, OR);
  k.box(0, .874, .603, .05, .016, .012, CY);
  k.box(0, .855, .62, .055, .03, .015, RD);
  // saddle and seatpost
  k.rod([0, .86, .225], [0, .94, .245], .018, DK, 6);
  k.ball(0, .958, .25, .095, .038, .14, BK, 9);
  k.box(0, .955, .13, .085, .04, .13, BK);
  // front basket, black with slats and orange badge
  const bx = .18, z0 = -.735, z1 = -.485, yb = .925, yt = 1.105;
  k.box(0, yb, -.61, .36, .022, .25, BK);
  for (const sx of [-bx, bx]) for (const sz of [z0, z1]) k.box(sx, (yb + yt) / 2, sz, .026, yt - yb, .026, BK);
  for (const sz of [z0, z1]) k.box(0, yt, sz, .36, .026, .026, BK);
  for (const sx of [-bx, bx]) k.box(sx, yt, (z0 + z1) / 2, .026, .026, .25, BK);
  for (const x of [-.12, 0, .12]) { k.box(x, 1.015, z0, .03, .15, .026, BK); k.box(x, 1.015, z1, .03, .15, .026, BK); }
  for (const z of [-.67, -.55]) { k.box(-bx, 1.015, z, .026, .15, .03, BK); k.box(bx, 1.015, z, .026, .15, .03, BK); }
  k.box(0, 1.06, z0 - .016, .095, .07, .014, OR);
  k.box(-.018, 1.06, z0 - .024, .022, .034, .006, WH); k.box(.012, 1.06, z0 - .024, .022, .034, .006, WH);
  k.rod([0, .91, -.50], [0, .80, -.38], .012, ST, 4);
  // handlebar, grips with orange rings, phone mount
  k.rod([0, .98, -.36], [0, 1.045, -.33], .020, DK, 6);
  k.rod([-.29, 1.045, -.33], [.29, 1.045, -.33], .014, BK, 5);
  for (const q of [-1, 1]) {
    k.rod([q * .21, 1.045, -.33], [q * .345, 1.045, -.33], .020, TY, 6);
    k.rod([q * .195, 1.045, -.33], [q * .215, 1.045, -.33], .023, OR, 6);
    k.ball(q * .35, 1.045, -.33, .022, .022, .022, OR, 6);
    k.rod([q * .25, 1.03, -.35], [q * .20, 1.01, -.43], .007, DK, 4);
  }
  k.at(0, 1.085, -.305, -.45, 0, 0); k.box(0, 0, 0, .075, .055, .02, BK); k.at();
  k.box(0, .88, -.455, .07, .045, .04, LAMP);
  k.rod([.07, .27, .14], [.21, .012, .30], .009, DK, 4);
});
STATUES.forEach((f, i) => { if (f) GEO['statue' + i] = K(f); });
// flags: `phase` runs with the flapping (radians), `blow` is how hard the wind blows, 0 to 1; downwind is south-east, as for
// the rain and the trees (layers/weather.js)
export function propMaterial(uNight, tex, flags = { phase: { value: 0 }, blow: { value: .3 } }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex }); m.customProgramCacheKey = () => 'props';
  m.onBeforeCompile = s => { s.uniforms.uFinOn = FINISH_ON; s.uniforms.uNight = uNight; s.uniforms.uWave = flags.phase; s.uniforms.uBlow = flags.blow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aT; attribute vec4 iV; varying float vT; varying vec4 vWood; uniform float uWave, uBlow; vec2 downwind(){ vec3 w=vec3(.72,0.,.69); return normalize(vec2(dot(instanceMatrix[0].xyz,w),dot(instanceMatrix[2].xyz,w))+1e-5); }')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif(aT>5.5&&aT<6.5){ vec2 d=downwind(); objectNormal.xz=vec2(d.x*objectNormal.x-d.y*objectNormal.z, d.y*objectNormal.x+d.x*objectNormal.z); }').replace('#include <uv_vertex>', `#include <uv_vertex>\nvT=aT; vWood = vec4(position, instanceMatrix[3].x*1.7 + instanceMatrix[3].z*2.3); if(aT>1.5&&aT<3.5) { vMapUv.x+=mod(iV.w,${GRID}.)/${GRID}.; vMapUv.y-=floor(iV.w/${GRID}.)/${GRID}.; }`).replace('#include <color_vertex>', '#include <color_vertex>\nif(iV.r<0.) vColor.rgb*=vec3(.09,.075,.065); else if(aT>.5&&aT<1.5) vColor.rgb*=iV.rgb;')
      // a negative iV.w: an umbrella squeezed against a house, its canopy folded to that share of the width
      .replace('#include <begin_vertex>', `#include <begin_vertex>
if(iV.w<0.&&position.y>1.8) transformed.xz*=-iV.w;
if(aT>5.5&&aT<6.5){ vec2 d=downwind(); float x=position.x, ph=uWave-x*5.5+instanceMatrix[3].x*1.7+instanceMatrix[3].z, gust=.85+.15*sin(uWave*.12+instanceMatrix[3].z);
  float droop=mix(1.3,.05,clamp(uBlow*gust,0.,1.)), along=x*cos(droop), side=position.z+sin(ph)*x*(.07+.13*uBlow);
  transformed=vec3(d.x*along-d.y*side, position.y-x*sin(droop)+sin(ph*.8+1.3)*x*.06*uBlow, d.y*along+d.x*side); vColor.rgb*=1.+.28*cos(ph)*min(1.,x*2.)*(.4+.6*uBlow); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying vec4 vWood; uniform float uNight, uFinOn;').replace('#include <color_fragment>', `#include <color_fragment>
if(vT>6.5){ vec3 q = vWood.xyz, c = diffuseColor.rgb; float seed = vWood.w + floor((q.z + q.y)*9.)*2.7, near_ = 1. - smoothstep(7., 16., length(vViewPosition));
  if(vT<7.5){      // grain along the board, a knot here and there, the cut ends dark
    float wave = sin((q.z*1.7 + q.y)*150. + 3.5*sin(q.x*3.1 + seed) + 1.5*sin(q.x*9.7 + seed*2.)), fine = sin((q.z + q.y*1.3)*420. + 2.*sin(q.x*7. + seed));
    c *= 1. - near_*(.34*smoothstep(.35, .95, wave) + .14*smoothstep(.4, 1., fine) - .08);
    c *= 1. - .6*smoothstep(.975, 1., sin(q.x*7.3 + seed)*sin((q.z + q.y)*55. + seed)*.5 + .5)*near_;
    c *= 1. - .55*smoothstep(.82, .895, abs(q.x));
  } else {         // rust: in patches, more low down
    float n = .5 + .5*sin(q.x*71. + 2.*sin(q.y*33.))*sin(q.y*57. + 2.*sin(q.z*41. + seed))*sin(q.z*63. + seed);
    c = mix(c, vec3(.17, .058, .014)*(.7 + n*.6), smoothstep(.55, .8, n*.7 + (.34 - q.y)*1.1));
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, c, uFinOn); }`).replace('#include <map_fragment>', `
 if(vT>1.5&&vT<4.5){ vec4 q=texture2D(map,vMapUv); if(q.a<.5) discard; if(vT<2.5||vT>3.5) diffuseColor.rgb*=q.rgb; }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(vT>4.5&&vT<5.5) totalEmissiveRadiance+=vColor.rgb*(.12+uNight*1.1);'); };
  return m;
}
