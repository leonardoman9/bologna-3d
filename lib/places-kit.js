// Building blocks for the hand-modelled places (lib/places-*.js). A Kit collects walls with real openings, mouldings, columns,
// roofs and domes into one mesh. The same description serves twice: K.far draws only what is visible from afar.
//
// Local frame: u to the right along a facade seen from outside, y up, w towards the viewer (right-handed, like Three.js x, y, z).
import * as THREE from 'three';
import { MeshBuilder } from './meshbuilder.js';
import { facadeMaterial, WINDOW_LIGHT } from './facade.js';
import { surfaced, SF } from './surfaces.js';
import { cachedFor, optionsKey } from './mat-cache.js';
import { craterable } from './crater-ground.js';

// Surfaces 20 and up belong to the places; lower numbers are those of lib/facade.js and work too
export const BRICK = 20, STONE = 21, MARBLE = 22, PLASTER = 23, VOID = 24, GLASS = 25, ARCHLETS = 26, TEETH = 27, CHECKER = 28, ZIGZAG = 29,
  METAL = 30, LEAF = 32, DOOR = 33, CLOTH = 34, ROUGH = 35, CARVED = 36, FENCE = 37, STRIPES = 38, TILES = 39, LOZENGE = 40, CURTAIN = 41, CONCRETE = 42, SHUTTER = 43, FACE = 44;
const cache = new Map();
export const col = (h, k = 1) => { if (typeof h !== 'string') return h; const id = h + k; let c = cache.get(id); if (!c) { c = new THREE.Color(h); if (h !== C.roof) { const y = c.r*.3 + c.g*.55 + c.b*.15; for (const q of 'rgb') c[q] = (c[q] + (y - c[q])*.24)*1.24; } c.multiplyScalar(k);      // the warm sun of the map makes brick look orange: start paler
   c.r = Math.min(1, c.r); c.g = Math.min(1, c.g); c.b = Math.min(1, c.b); cache.set(id, c); } return c; };
export const C = { brick: '#b98a6c', brickRed: '#a8694c', brickPale: '#c6a283', brickDark: '#8f6349', cotto: '#b8765a', stone: '#c6b89f', sand: '#b9a27f', marble: '#e6ddcf', istria: '#d9d2c4', roof: '#b57355', dark: '#241d18', bronze: '#3f4a3c', lead: '#7d8580', copper: '#7fa08c', wood: '#5b3d28', red: '#8a392e', plaster: '#d9a066', iron: '#26231f', grey: '#9a948a' };

const SEG = { near: 12, far: 5 };
// Outline of an opening, counter-clockwise from the lower left; h is the full height. r round, p pointed, s segmental, q square, o circle
export function outline(o, n, e = 0, foot = 0) {
  const { u, y, w, h, t = 'r' } = o, hw = w / 2 + e, y0 = y - foot, out = [];
  if (t === 'o') { for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI; out.push([u + Math.cos(a) * hw, y + w / 2 + Math.sin(a) * hw]); } return out; }
  if (t === 'q') return [[u - hw, y0], [u + hw, y0], [u + hw, y + h + e], [u - hw, y + h + e]];
  out.push([u - hw, y0], [u + hw, y0]);
  const rise = (t === 'r' ? w / 2 : o.rise ?? (t === 'p' ? w * .8 : w * .2)) + e, sp = y + h + e - rise;
  if (t === 'p') { const R = (hw * hw + rise * rise) / (2 * hw), a1 = Math.asin(Math.min(1, rise / R)), m = Math.max(2, n >> 1);
    for (let i = 0; i <= m; i++) { const a = a1 * i / m; out.push([u + hw - R + Math.cos(a) * R, sp + Math.sin(a) * R]); }
    for (let i = m - 1; i >= 0; i--) { const a = a1 * i / m; out.push([u - hw + R - Math.cos(a) * R, sp + Math.sin(a) * R]); } return out; }
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; out.push([u + Math.cos(a) * hw, sp + Math.sin(a) * rise]); }
  return out;
}
const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
export const ringArea = area;
export function outset(r, d) {                 // moves every edge outwards by d (rings run like those of the map data)
  const n = r.length, s = Math.sign(area(r)); return r.map((b, i) => { const a = r[(i + n - 1) % n], c = r[(i + 1) % n], l1 = Math.hypot(b[0]-a[0], b[1]-a[1]), l2 = Math.hypot(c[0]-b[0], c[1]-b[1]), n1 = [(b[1]-a[1])/l1*s, -(b[0]-a[0])/l1*s], n2 = [(c[1]-b[1])/l2*s, -(c[0]-b[0])/l2*s], k = Math.max(.35, 1 + n1[0]*n2[0] + n1[1]*n2[1]); return [b[0] + (n1[0]+n2[0])*d/k, b[1] + (n1[1]+n2[1])*d/k]; });
}

export class Kit extends MeshBuilder {
  constructor(far = false) { super(); this.far = far; this.n = far ? SEG.far : SEG.near; this.world(); this.warp = null; this.glow = 1; }
  // ---- frames
  world() { this.o = [0, 0, 0]; this.c = 1; this.s = 0; return this; }
  frame(x, z, yaw = 0, y = 0) { this.o = [x, y, z]; this.c = Math.cos(yaw); this.s = -Math.sin(yaw); return this; }     // yaw turns like rotation.y
  edge(p, q, y = 0) { const L = Math.hypot(q[0]-p[0], q[1]-p[1]); this.o = [p[0], y, p[1]]; this.c = (q[0]-p[0])/L; this.s = (q[1]-p[1])/L; return L; }   // p left, q right, seen from outside
  sub(u, y, w, ry, f) { const { o, c, s } = this, a = -Math.sin(ry), b = Math.cos(ry); this.o = [o[0] + u*c - w*s, o[1] + y, o[2] + u*s + w*c]; this.c = c*b - s*a; this.s = s*b + c*a; f(this); this.o = o; this.c = c; this.s = s; }
  toWorld(u, w) { return [this.o[0] + u*this.c - w*this.s, this.o[2] + u*this.s + w*this.c]; }
  v(p, n, c, a, b, info) {
    let x = this.o[0] + p[0]*this.c - p[2]*this.s, y = this.o[1] + p[1], z = this.o[2] + p[0]*this.s + p[2]*this.c; if (this.warp) [x, y, z] = this.warp(x, y, z);
    this.pos.push(x, y, z); this.nor.push(n[0]*this.c - n[2]*this.s, n[1], n[0]*this.s + n[2]*this.c); this.col.push(c.r, c.g, c.b); this.uv.push(a, b); this.info.push(info[0], info[1], info[2], info[3]); return this.pos.length / 3 - 1;
  }
  // A plain wall of the shared facade shader on a map edge (kinds 1 windows, 3 bare, 5 tower...)
  sideWall(a, c, y0, y1, kind, cl, seed = .5, H = y1) { const f = [this.o, this.c, this.s]; this.world(); super.wall(a, c, y0, y1, col(cl), kind, seed, H); [this.o, this.c, this.s] = f; }
  // ---- flat pieces. Points run counter-clockwise seen from the front; uv defaults to metres along and up the surface
  poly(pts, kind, c, { sd = .5, H = 0, w = 1, uv = null, tri = null } = {}) {
    c = col(c); const a = pts[0]; let nx = 0, ny = 0, nz = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i+1)%pts.length]; nx += (p[1]-q[1])*(p[2]+q[2]); ny += (p[2]-q[2])*(p[0]+q[0]); nz += (p[0]-q[0])*(p[1]+q[1]); }
    const l = Math.hypot(nx, ny, nz); if (l < 1e-7) return; const n = [nx/l, ny/l, nz/l], h = Math.hypot(n[0], n[2]), tx = h > .05 ? n[2]/h : 1, tz = h > .05 ? -n[0]/h : 0, up = h > .05 ? 1/h : 0, info = [H, kind, sd, w];
    const base = this.pos.length / 3; pts.forEach((p, i) => { const t = uv ? uv[i] : [p[0]*tx + p[2]*tz, h > .05 ? p[1]*(h > .95 ? 1 : up) : p[2]]; this.v(p, n, c, t[0], t[1], info); });
    if (tri) for (const t of tri) this.idx.push(base + t[0], base + t[1], base + t[2]); else for (let i = 1; i < pts.length - 1; i++) this.idx.push(base, base + i, base + i + 1);
  }
  quad(a, b, c, d, kind, cl, o) { this.poly([a, b, c, d], kind, cl, o); }
  box(u0, u1, y0, y1, w0, w1, kind, c, { bottom = false, back = false, ...o } = {}) {
    if (u1 - u0 < .001) return; const P = (u, y, w) => [u, y, w];
    this.quad(P(u0,y0,w1), P(u1,y0,w1), P(u1,y1,w1), P(u0,y1,w1), kind, c, o); this.quad(P(u1,y0,w1), P(u1,y0,w0), P(u1,y1,w0), P(u1,y1,w1), kind, c, o); this.quad(P(u0,y0,w0), P(u0,y0,w1), P(u0,y1,w1), P(u0,y1,w0), kind, c, o);
    this.quad(P(u0,y1,w1), P(u1,y1,w1), P(u1,y1,w0), P(u0,y1,w0), kind, c, o); if (bottom) this.quad(P(u0,y0,w0), P(u1,y0,w0), P(u1,y0,w1), P(u0,y0,w1), kind, c, o); if (back) this.quad(P(u1,y0,w0), P(u0,y0,w0), P(u0,y1,w0), P(u1,y1,w0), kind, c, o);
  }
  // A moulding, string course or pilaster on a facade; thin ones vanish from afar
  mould(u0, u1, y0, y1, p, c = C.sand, kind = PLASTER, w0 = 0) { if (this.far && (p < .35 || y1 - y0 < .4) && (u1 - u0 < 1.2 || y1 - y0 < 1.2)) return; this.box(u0, u1, y0, y1, w0, w0 + p, kind, c, { bottom: !this.far }); }
  // Decorated band: uv.y runs 0..1 over the height, w is the pitch of the pattern
  band(u0, u1, y0, y1, w, kind, c, pitch = .5, p = .12) { if (this.far) return; const L = u1 - u0; this.quad([u0,y0,w+p], [u1,y0,w+p], [u1,y1,w+p], [u0,y1,w+p], kind, c, { uv: [[0,0],[L,0],[L,1],[0,1]], w: pitch, H: y1 - y0 });
    this.quad([u0,y1,w+p], [u1,y1,w+p], [u1,y1,w], [u0,y1,w], PLASTER, c); if (p > .05) { this.quad([u0,y0,w], [u1,y0,w], [u1,y0,w+p], [u0,y0,w+p], PLASTER, col(c, .5)); this.quad([u1,y0,w+p],[u1,y0,w],[u1,y1,w],[u1,y1,w+p], PLASTER, c); this.quad([u0,y0,w],[u0,y0,w+p],[u0,y1,w+p],[u0,y1,w], PLASTER, c); } }
  // The same band along a sloping gable, from a to b (points [u, y])
  slope(a, b, h, w, kind, c, pitch = .5, p = .12) { if (this.far) return; const L = Math.hypot(b[0]-a[0], b[1]-a[1]); this.quad([a[0],a[1]-h,w+p], [b[0],b[1]-h,w+p], [b[0],b[1],w+p], [a[0],a[1],w+p], kind, c, { uv: [[0,0],[L,0],[L,1],[0,1]], w: pitch, H: h }); this.quad([a[0],a[1],w+p],[b[0],b[1],w+p],[b[0],b[1],w],[a[0],a[1],w], PLASTER, c); }

  // ---- a wall with openings. holes: { u, y, w, h, t, d depth, fill, f frame [width, projection, colour, kind], c colour of the filling, sill, open }
  // Openings standing on the lower edge become notches of the outline. top: outline of the upper edge from right to left, for gables.
  // thick > 0 draws the back as well, so that open arches can be walked through
  // a wall open down to its foot stands on piers: they are noted too, for the ones that break (lib/portico-hand.js)
  piers(u0, u1, y0, y1, w, thick, holes, c) {
    const open = holes.filter(h => h.open && h.y <= y0 + .01 && h.t !== 'o' && h.h > 2).sort((a, b) => a.u - b.u); if (!open.length) return;
    const us = [], halves = []; let from = u0, spring = 1e9, rise = 0;
    for (const h of [...open, { u: u1, w: 0 }]) { const to = h.u - h.w/2; if (to - from > .08) { us.push((from + to)/2 - u0); halves.push((to - from)/2); } from = h.u + h.w/2; }
    for (const h of open) { const r = Math.min(h.rise ?? (h.t === 'q' ? 0 : h.w/2), h.h - 1.2); if (h.y + h.h - r - y0 < spring) { spring = h.y + h.h - r - y0; rise = r; } }
    const hw = Math.min(1.2, Math.max(.2, ...halves));
    if (us.length) this.note({ l: this.toWorld(u0, w), r: this.toWorld(u1, w), n: us.length - 1, us, base: this.o[1] + y0, spring, rise, top: y1 - y0, thick, rad: hw, hw, square: true, colour: c });
  }
  // what stands, for the columns that break. A warp that only raises and lowers (a portico on a terrace) goes with it
  note(q) {
    const f = this.warp; if (f) { const t = f(q.l?.[0] ?? q.x, 0, q.l?.[1] ?? q.z); if (Math.abs(t[0] - (q.l?.[0] ?? q.x)) > .01 || Math.abs(t[2] - (q.l?.[1] ?? q.z)) > .01) return; q.wy = (x, z) => f(x, 0, z)[1]; }
    this.rec?.push(q);
  }
  wall(u0, u1, y0, y1, w, { k = BRICK, c = C.brick, holes = [], top = null, thick = 0, back = null, sd = .5, inner = null } = {}) {
    if (thick > .3 && !this.quiet) this.piers(u0, u1, y0, y1, w, thick, holes, c);
    const n = this.n, far = this.far; if (far) holes = holes.filter(h => h.w * h.h > .5 || h.fill === VOID); const notch = holes.filter(h => h.y <= y0 + .01 && h.t !== 'o').sort((a, b) => a.u - b.u), inside = holes.filter(h => !notch.includes(h));
    const out = [[u0, y0]]; for (const h of notch) { const o = outline({ ...h, y: y0 }, n); out.push(o[0], ...o.slice(2).reverse(), o[1]); } out.push([u1, y0], ...(top || [[u1, y1], [u0, y1]]));
    const clean = out.filter((p, i) => { const q = out[(i + out.length - 1) % out.length]; return Math.hypot(p[0]-q[0], p[1]-q[1]) > 1e-4; }), rings = inside.map(h => outline(h, n).reverse()), V = p => new THREE.Vector2(p[0], p[1]);
    const tri = THREE.ShapeUtils.triangulateShape(clean.map(V), rings.map(r => r.map(V))), all = [...clean, ...rings.flat()], q = all.map(p => [p[0], p[1], w]);
    const put = (pts, nz, cl, kd) => { const base = this.pos.length / 3, cc = col(cl); for (const p of pts) this.v(p, [0, 0, nz], cc, p[0], p[1], [y1, kd, sd, 1]); for (const t of tri) nz > 0 ? this.idx.push(base+t[0], base+t[1], base+t[2]) : this.idx.push(base+t[0], base+t[2], base+t[1]); };
    put(q, 1, c, k); if (thick && !far) put(all.map(p => [p[0], p[1], w - thick]), -1, back?.[1] ?? c, back?.[0] ?? k);
    for (const h of holes) this.opening(h, w, { thick, k, c, y0, inner: h.inner ?? inner });
  }
  opening(h, w, { thick = 0, k = BRICK, c = C.brick, y0 = 0, inner = null } = {}) {
    const n = this.n, far = this.far, o = outline(h, n), through = h.open && thick, d = far ? 0 : through ? thick : h.d ?? (w > 0 && w < .3 ? w*.6 : .25), stands = h.y <= y0 + .01 && h.t !== 'o', f = h.f, [ik, ic] = inner || (f ? [f[3] ?? PLASTER, col(f[2], .8)] : [k, c]);
    if (d > 0) for (let i = 0; i < o.length; i++) { if (!i && stands) continue; const a = o[i], b = o[(i+1)%o.length]; if (Math.hypot(a[0]-b[0], a[1]-b[1]) > 1e-4) this.quad([b[0],b[1],w-d], [a[0],a[1],w-d], [a[0],a[1],w], [b[0],b[1],w], ik, ic); }
    if (!through || far) this.fill(h, o, w - d, through);
    if (f && !far) this.ring(h, f[0], f[1], f[2], f[3] ?? PLASTER, w, stands);
    if (h.sill && !far) this.box(h.u - h.w/2 - .18, h.u + h.w/2 + .18, h.y - .16, h.y, w, w + h.sill, PLASTER, f?.[2] ?? C.stone, { bottom: true });
    if (h.hood && !far) { this.box(h.u - h.w/2 - .25, h.u + h.w/2 + .25, h.y + h.h + .22, h.y + h.h + .4, w, w + .28, PLASTER, f?.[2] ?? C.stone, { bottom: true }); }
    if (h.balus && !far) { const a = h.w/2 + .45; this.box(h.u-a, h.u+a, h.y-.2, h.y, w, w+.8, STONE, C.stone, { bottom: true }); this.box(h.u-a, h.u+a, h.y+.9, h.y+1.02, w+.64, w+.8, STONE, C.stone, { bottom: true }); for (let q = -a + .1; q <= a; q += .24) this.box(h.u+q-.05, h.u+q+.05, h.y, h.y+.9, w+.67, w+.77, STONE, C.stone); }
  }
  fill(h, o, w, through) {                       // what one sees inside an opening
    const kind = through ? VOID : h.fill ?? GLASS, c = h.c ?? ({ [GLASS]: '#39414a', [VOID]: C.dark, [DOOR]: C.wood, [CURTAIN]: C.red, [SHUTTER]: '#6b4a36' }[kind] ?? C.wood), sd = Math.abs(Math.sin(h.u * 12.9 + h.y * 78.2 + this.o[0]) * 43758.5) % 1;
    const V = p => new THREE.Vector2(p[0], p[1]), tri = THREE.ShapeUtils.triangulateShape(o.map(V), []); this.poly(o.map(p => [p[0], p[1], w]), kind, c, { tri, sd, H: h.h, w: h.w, uv: o.map(p => [p[0] - h.u, p[1] - h.y]) });
  }
  ring(h, m, p, c, kind, w, open = true, e = 0) {      // moulding round an opening; open: no piece along the foot
    const a = outline(h, this.n, e), b = outline(h, this.n, e + m); let run = 0;
    for (let i = 0; i < a.length; i++) { const j = (i+1)%a.length; if (!i && h.t !== 'o' && open !== 'all') continue; const l = Math.hypot(b[i][0]-b[j][0], b[i][1]-b[j][1]); if (l < 1e-4) continue; const [A, A2, B, B2] = [a[i], a[j], b[i], b[j]];
      this.quad([B[0],B[1],w+p], [B2[0],B2[1],w+p], [A2[0],A2[1],w+p], [A[0],A[1],w+p], kind, c, { uv: [[run,1],[run+l,1],[run+l,0],[run,0]], w: .4, H: m }); run += l;
      this.quad([B[0],B[1],w], [B2[0],B2[1],w], [B2[0],B2[1],w+p], [B[0],B[1],w+p], PLASTER, c); this.quad([A2[0],A2[1],w], [A[0],A[1],w], [A[0],A[1],w+p], [A2[0],A2[1],w+p], PLASTER, c); }
  }
  // ---- solids of revolution and prisms
  lathe(u, w, prof, kind, c, { n = null, sd = .5, a0 = 0, a1 = Math.PI * 2, sq = 1 } = {}) {      // prof: [radius, height] from bottom to top
    c = col(c); const N = n ?? (this.far ? 6 : 14), full = a1 - a0 > 6.28;
    for (let j = 1; j < prof.length; j++) { const [r0, y0] = prof[j-1], [r1, y1] = prof[j], l = Math.hypot(r1-r0, y1-y0); if (l < 1e-4) continue; const ny = -(r1-r0)/l, nr = (y1-y0)/l, b = this.pos.length/3, info = [0, kind, sd, 1], R = Math.max(r0, r1);
      for (let i = 0; i <= N; i++) { const t = a0 + (a1-a0)*i/N, x = Math.cos(t), z = Math.sin(t)*sq; this.v([u+x*r0, y0, w+z*r0], [x*nr, ny, z*nr], c, t*R, y0, info); this.v([u+x*r1, y1, w+z*r1], [x*nr, ny, z*nr], c, t*R, y0 + l, info); }
      for (let i = 0; i < N; i++) { const p = b + i*2; if (r0 > 1e-4) this.idx.push(p, p+1, p+2); if (r1 > 1e-4) this.idx.push(p+1, p+3, p+2); } } return full;
  }
  dome(u, w, y, r, h, kind, c, { n = null, k = 1, m = 7 } = {}) { const p = []; const M = this.far ? 4 : m; for (let i = 0; i <= M; i++) { const a = i/M*Math.PI/2; p.push([r*Math.cos(a)**k, y + h*Math.sin(a)]); } this.lathe(u, w, p, kind, c, { n: n ?? (this.far ? 8 : 20) }); }
  ball(u, y, w, r, kind, c, n = 10) { const p = []; const M = this.far ? 3 : 6; for (let i = 0; i <= M; i++) { const a = (i/M - .5)*Math.PI; p.push([Math.max(0, r*Math.cos(a)), y + r*Math.sin(a)]); } this.lathe(u, w, p, kind, c, { n: this.far ? 5 : n }); }
  rod(a, b, r0, r1, kind, c, n = 7) {             // a limb, pole or strut between two points
    c = col(c); const d = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], l = Math.hypot(...d); if (l < 1e-4) return; const D = d.map(q => q/l), s = Math.abs(D[1]) > .9 ? [1,0,0] : [0,1,0], X = [D[1]*s[2]-D[2]*s[1], D[2]*s[0]-D[0]*s[2], D[0]*s[1]-D[1]*s[0]], lx = Math.hypot(...X), x = X.map(q => q/lx), y = [D[1]*x[2]-D[2]*x[1], D[2]*x[0]-D[0]*x[2], D[0]*x[1]-D[1]*x[0]], base = this.pos.length/3; if (this.far) n = 4;
    for (let i = 0; i <= n; i++) { const t = i/n*Math.PI*2, e = x.map((q, j) => q*Math.cos(t) + y[j]*Math.sin(t)); this.v([a[0]+e[0]*r0, a[1]+e[1]*r0, a[2]+e[2]*r0], e, c, t*r0, 0, [0,kind,.5,1]); this.v([b[0]+e[0]*r1, b[1]+e[1]*r1, b[2]+e[2]*r1], e, c, t*r1, l, [0,kind,.5,1]); }
    for (let i = 0; i < n; i++) { const p = base+i*2; this.idx.push(p, p+2, p+1, p+1, p+2, p+3); }
  }
  // Vertical prism over a ring of [u, w] points, any direction of travel; skip: edges left out
  prism(r, y0, y1, kind, c, { top = null, skip = null, sd = .5, bottom = false } = {}) {
    if (area(r) < 0) { const n = r.length; r = r.slice().reverse(); if (skip) skip = skip.map(i => (2*n - 2 - i) % n); }      // now the inside lies on the left, seen with u right and w down
    r.forEach((a, i) => { if (skip?.includes(i)) return; const b = r[(i+1)%r.length]; this.quad([b[0],y0,b[1]], [a[0],y0,a[1]], [a[0],y1,a[1]], [b[0],y1,b[1]], kind, c, { sd, H: y1 }); });
    if (top !== false) this.lid(r, y1, top?.[0] ?? kind, top?.[1] ?? c, 1); if (bottom) this.lid(r, y0, kind, c, -1);
  }
  lid(r, y, kind, c, up = 1, holes = []) { const V = p => new THREE.Vector2(p[0], p[1]), R = area(r) < 0 ? r.slice().reverse() : r, H = holes.map(h => area(h) > 0 ? h.slice().reverse() : h), tri = THREE.ShapeUtils.triangulateShape(R.map(V), H.map(h => h.map(V))), base = this.pos.length/3; c = col(c);
    for (const p of [R, ...H].flat()) this.v([p[0], y, p[1]], [0, up, 0], c, p[0], p[1], [0, kind, .5, 1]); for (const t of tri) up > 0 ? this.idx.push(base+t[0], base+t[2], base+t[1]) : this.idx.push(base+t[0], base+t[1], base+t[2]); }
  spire(r, y0, y1, kind, c, at = null) { if (area(r) < 0) r = r.slice().reverse(); const m = at || r.reduce((s, p) => [s[0]+p[0]/r.length, s[1]+p[1]/r.length], [0,0]); r.forEach((a, i) => { const b = r[(i+1)%r.length]; this.poly([[b[0],y0,b[1]], [a[0],y0,a[1]], [m[0],y1,m[1]]], kind, c); }); }
  frustum(r, y0, q, y1, kind, c, sd = .5) { if (area(r) < 0) { r = r.slice().reverse(); q = q.slice().reverse(); } r.forEach((a, i) => { const j = (i+1)%r.length; this.quad([r[j][0],y0,r[j][1]], [a[0],y0,a[1]], [q[i][0],y1,q[i][1]], [q[j][0],y1,q[j][1]], kind, c, { sd }); }); }
  // ---- roofs
  // Hipped roof with eaves over a ring in this frame. The shared MeshBuilder does the geometry in map coordinates.
  hip(r, y, slope = .36, over = .5, c = C.roof) { let W = r.map(p => this.toWorld(...p)); if (area(W) < 0) W.reverse(); const o = over ? outset(W, over) : W; const s = this.pos.length/3; this.roof([o], y + this.o[1], col(c), .5, slope); if (over) { const k = [this.o, this.c, this.s]; this.world(); this.lid(o, y + k[0][1] - .02, PLASTER, col(C.wood, .7), -1); if (!this.far) this.prism(o, y + k[0][1] - .1, y + k[0][1] + .02, PLASTER, col(C.wood, .8), { top: false }); [this.o, this.c, this.s] = k; } if (this.warp) for (let i = s*3; i < this.pos.length; i += 3) { const q = this.warp(this.pos[i], this.pos[i+1], this.pos[i+2]); [this.pos[i], this.pos[i+1], this.pos[i+2]] = q; } }
  // Two slopes with the ridge running along w (from the front at w1 back to w0)
  gable(u0, u1, w0, w1, y, ridge, c = C.roof, over = .4) { const um = (u0+u1)/2, k = (ridge-y)/(um-u0), a = u0-over, b = u1+over, ya = y-over*k, e = .1;
    this.quad([a,ya+e,w0], [a,ya+e,w1], [um,ridge+e,w1], [um,ridge+e,w0], 0, c); this.quad([b,ya+e,w1], [b,ya+e,w0], [um,ridge+e,w0], [um,ridge+e,w1], 0, c);
    if (!this.far) { const d = .16; for (const s of [1, -1]) { const w = s > 0 ? w1 : w0, q = (p, r) => s > 0 ? [p, r] : [r, p]; const [l, r2] = [[a,ya],[um,ridge]], [m, r3] = [[um,ridge],[b,ya]]; for (const [p, t] of [[l,r2],[m,r3]]) { const [x, y2] = q(p, t); this.quad([x[0],x[1]-d+e,w], [y2[0],y2[1]-d+e,w], [y2[0],y2[1]+e,w], [x[0],x[1]+e,w], PLASTER, col(c, .8)); } } } }
  shed(u0, u1, w0, w1, y0, y1, c = C.roof, kind = 0) { this.quad([u0,y0,w1], [u1,y0,w1], [u1,y1,w0], [u0,y1,w0], kind, c); }      // rises from the front (w1) to the back (w0)
  // ---- column with base and capital
  column(u, w, h, r, { c = C.sand, k = STONE, cap = C.stone, capH = .55, base = .3, y = 0, n = 14, sq = false } = {}) {
    if (r >= .1) this.note({ x: this.toWorld(u, w)[0], z: this.toWorld(u, w)[1], u: [this.c, this.s], base: this.o[1] + y, spring: h, rad: r, colour: c, single: true });      // (lib/portico-hand.js)
    if (this.far) { this.box(u-r, u+r, y, y+h, w-r, w+r, k, c, { back: true }); return; }
    const b = r*1.45; this.box(u-b, u+b, y, y+base*.5, w-b, w+b, STONE, cap, { back: true });
    if (sq) this.box(u-r, u+r, y+base*.5, y+h-capH, w-r, w+r, k, c, { back: true });
    else this.lathe(u, w, [[r*1.35,y+base*.5],[r*1.38,y+base*.75],[r*1.1,y+base],[r,y+base+.03],[r*.9,y+h-capH-.05]], k, c, { n });
    this.lathe(u, w, [[r*1.05,y+h-capH-.05],[r*1.05,y+h-capH],[r*.95,y+h-capH+.01],[r*1.1,y+h-capH*.55],[r*1.5,y+h-.1]], CARVED, cap, { n: 12 }); const a = r*1.62; this.box(u-a, u+a, y+h-.1, y+h, w-a, w+a, STONE, cap, { back: true, bottom: true });
  }
  // Cross vault over a bay, seen from below
  vault(u0, u1, w0, w1, spring, rise, c = '#c9a47c') { if (this.far) return; const N = 6, cc = col(c), id = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const s = i/N*2-1, t = j/N*2-1, a = Math.sqrt(Math.max(0, 1-s*s)), b = Math.sqrt(Math.max(0, 1-t*t)), m = Math.max(a, b), sh = .62 + .3*m - (Math.abs(Math.abs(s)-Math.abs(t)) < .05 ? .14 : 0); id.push(this.v([(u0+u1)/2 + s*(u1-u0)/2, spring + rise*m, (w0+w1)/2 + t*(w1-w0)/2], a > b ? [-s*.7, -.7, 0] : [0, -.7, -t*.7], { r: cc.r*sh, g: cc.g*sh, b: cc.b*sh }, s, t, [0, 7, .7, 1])); }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const k = (p, q) => id[p*(N+1)+q]; this.idx.push(k(i,j), k(i+1,j), k(i+1,j+1), k(i,j), k(i+1,j+1), k(i,j+1)); } }
  merlon(r, y, { c = C.brick, w = 1, gap = .9, h = 1.5, t = .45, tail = true, k = BRICK } = {}) {      // Ghibelline (swallow-tailed) or square battlements along a closed ring
    if (area(r) < 0) r = r.slice().reverse(); const f = [this.o, this.c, this.s]; r.forEach((b, i) => { const a = r[(i+1)%r.length], p = this.toWorld(...a), q = this.toWorld(...b); this.line(p, q, y, { c, w, gap, h, t, tail, k }); [this.o, this.c, this.s] = f; }); }
  line(p, q, y, { c = C.brick, w = 1, gap = .9, h = 1.5, t = .45, tail = true, k = BRICK } = {}) { const L = this.edge(p, q, this.o[1]), n = Math.max(1, Math.floor((L + gap) / (w + gap))), s = (L - n*w) / Math.max(1, n - 1); for (let i = 0; i < n; i++) { const u = i*(w+s); if (!tail || this.far) { this.box(u, u+w, y, y+h, -t, 0, k, c, { back: true }); continue; } const m = u+w/2, top = [[u+w,y+h],[m,y+h*.68],[u,y+h]]; for (const [z, d] of [[0,1],[-t,-1]]) { const P = [[u,y,z],[u+w,y,z],...top.map(e => [...e, z])], T = [[0,1,3],[1,2,3],[0,3,4]]; this.poly(d > 0 ? P : P.map(e => e).reverse(), k, c, d > 0 ? { tri: T } : { tri: T.map(t => t.map(e => 4-e).reverse()) }); }
      this.quad([u+w,y,0],[u+w,y,-t],[u+w,y+h,-t],[u+w,y+h,0], k, c); this.quad([u,y,-t],[u,y,0],[u,y+h,0],[u,y+h,-t], k, c); this.quad([u,y+h,0],[m,y+h*.68,0],[m,y+h*.68,-t],[u,y+h,-t], k, col(c, 1.1)); this.quad([m,y+h*.68,0],[u+w,y+h,0],[u+w,y+h,-t],[m,y+h*.68,-t], k, col(c, 1.1)); } }
  figure(u, w, y, h, c = C.marble, kind = MARBLE, { arm = 0, ry = 0, robe = true } = {}) {      // a standing statue, h metres tall; robe hides the legs
    this.sub(u, y, w, ry, () => { const s = h, R = (r, y0) => [r*s, y0*s], n = 9;
      if (robe) this.lathe(0, 0, [R(.15,0),R(.13,.25),R(.115,.45),R(.1,.58),R(.13,.72),R(.125,.79),R(.05,.835)], kind, c, { n, sq: .75 }); else { for (const q of [-1, 1]) this.rod([q*.07*s,0,q*.03*s], [q*.05*s,.48*s,0], .04*s, .065*s, kind, c); this.lathe(0, 0, [R(.09,.44),R(.095,.55),R(.13,.72),R(.125,.79),R(.05,.835)], kind, c, { n, sq: .7 }); }
      this.ball(0, .91*s, .01*s, .066*s, kind, c, 8); this.rod([-.12*s,.77*s,0], [-.17*s,.56*s,.04*s], .035*s, .03*s, kind, c, 5); this.rod([-.17*s,.56*s,.04*s], [-.06*s,.5*s,.13*s], .03*s, .024*s, kind, c, 5); const a = arm; this.rod([.12*s,.77*s,0], [(.17+.1*a)*s,(.56+.12*a)*s,(.04+.1*a)*s], .035*s, .03*s, kind, c, 5); this.rod([(.17+.1*a)*s,(.56+.12*a)*s,(.04+.1*a)*s], [(.12+.2*a)*s,(.46+.32*a)*s,(.1+.2*a)*s], .03*s, .024*s, kind, c, 5); }); }
  cypress(u, w, h, r) { const n = this.far ? 5 : 9; this.lathe(u, w, [[.12,0],[.12,h*.08],[r*.7,h*.1],[r,h*.28],[r*.92,h*.5],[r*.6,h*.78],[r*.2,h*.95],[0,h]], LEAF, '#4c6142', { n }); }
  shrub(u, w, r, h) { this.lathe(u, w, [[r*.8,0],[r,h*.35],[r*.8,h*.75],[0,h]], LEAF, '#5d7447', { n: 7 }); }
  fence(p, q, h, y = 0) { if (this.far) return; const f = [this.o, this.c, this.s], L = this.edge(p, q, y); this.quad([0,0,0],[L,0,0],[L,h,0],[0,h,0], FENCE, C.iron, { H: h }); this.quad([L,0,0],[0,0,0],[0,h,0],[L,h,0], FENCE, C.iron, { H: h, uv: [[L,0],[0,0],[0,h],[L,h]] }); [this.o, this.c, this.s] = f; }
}

// The facade shader with more surfaces. One program and one draw call per place cover brick, marble, bronze, glass, foliage...
// Venetian terrazzo: marble chips of many colours in pale mortar, polished, with thin joints. Used inside both ground shaders (c colour, p metres, W metres per pixel)
const TERRAZZO = `{ float f1 = clamp(1.6-W/.012,0.,1.), f2 = clamp(1.6-W/.006,0.,1.); vec3 m = c*(.93+.10*vn(p*.8)), o = m; for (int s=0;s<2;s++) { float k = s == 0 ? .042 : .017, fd = s == 0 ? f1 : f2; if (fd <= 0.) continue; vec2 q = p/k, ip = floor(q); float d = 9., id = 0.; for (int i=-1;i<2;i++) for (int j=-1;j<2;j++) { vec2 g = ip+vec2(i,j), r = q-(g+.5+(vec2(h21(g+3.1),h21(g+9.7))-.5)*.7); float a = h21(g+5.3)*6.28; r = mat2(cos(a),sin(a),-sin(a),cos(a))*r; float e = max(abs(r.x),abs(r.y*1.35+r.x*.4))-.16-.26*h21(g+1.7); if (e < d) { d = e; id = h21(g+2.9); } }
  vec3 chip = id < .34 ? m*1.35 : id < .56 ? m*.68 : id < .74 ? m*vec3(1.12,.78,.62) : id < .88 ? m*vec3(.86,.88,.86) : m*.42; o = mix(o, chip, (1.-smoothstep(-.03,.05,d))*fd*.85); }
  c = mix(o, m*1.0, .12); }`;
// Material options that change the look of a shared material must be part of its key: side, depthWrite, polygonOffset,
// kitGlass and so on. Without an options object a private material is returned, because some callers (the station's
// inside walls, the bus station's inside walls) replace onBeforeCompile on the material they get back.
const applyOptions = (m, o) => { for (const k in o) if (k === 'kitGlass') m.userData.kitGlass = o[k]; else m[k] = o[k]; return m; };
export function placeMaterial(uniforms, options = null) {
  return options ? cachedFor(uniforms, 'place:' + optionsKey(options), () => buildPlaceMaterial(uniforms, options)) : buildPlaceMaterial(uniforms, null);
}
function buildPlaceMaterial(uniforms, options) {
  const m = facadeMaterial(uniforms), base = m.onBeforeCompile, HOOK = '/* places */ if (kind < -.5) {';
  m.onBeforeCompile = s => { base(s); if (!s.fragmentShader.includes(HOOK)) console.warn('places: lib/facade.js changed, surfaces missing');
    s.fragmentShader = s.fragmentShader.replace('vec3 surfaceOf(', `float gritAt(vec2 i){ i = mod(i, 1021.); return fract(sin(dot(i, vec2(12.9898,78.233)))*43758.5453); }      // crystals of stone: a hash without rows
float grit(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gritAt(i),gritAt(i+vec2(1,0)),f.x),mix(gritAt(i+vec2(0,1)),gritAt(i+vec2(1,1)),f.x),f.y); }
vec3 surfaceOf(`);
    s.fragmentShader = s.fragmentShader.replace(HOOK, `if (kind > 19.5) {
    vec2 p = vF, a = fwidth(vF)*.75+1e-4; float A = max(a.x,a.y), far = smoothstep(.4,1.6,A), n1 = vn(p*.45+sd*13.), n2 = vn(p*3.1);
    if (kind > 44.5) { float W = max(a.x,a.y); ${TERRAZZO} }
    else if (kind < 20.5) { c = brick(c*vec3(1.27,1.2,1.12),p,a); float big = vn(p*vec2(.16,.23)+sd*37.), run = vn(p*vec2(1.3,.12)+sd*5.); c *= .80+.26*n1+.14*(n2-.5)*(1.-far)+.14*(run-.5); c = mix(c, vec3(dot(c,vec3(.4)))*vec3(1.12,1.,.86), .18+.30*smoothstep(.5,.85,big)); c *= mix(.74,1.,smoothstep(-.1,1.3,p.y+n2*.5)); }
    else if (kind < 21.5) { float bh = .42; vec2 q = vec2(p.x/.95+.5*mod(floor(p.y/bh),2.), p.y/bh), f = abs(fract(q)-.5); float j = max(smoothstep(.485-a.x,.5,f.x), smoothstep(.465-a.y,.5,f.y)); c *= (.84+.24*n1)*(.94+.12*vn(p*23.)); c *= 1.+(1.-far)*((h21(floor(q))-.5)*.16-j*.3);
      if (vI.w > 8.5) { float W = max(a.x,a.y);      // the granite underfoot (vI.w = 9): dark and pale crystals, stains and worn edges, each only as fine as a pixel can show
        float g1 = clamp(1.5-W/.0035,0.,1.), g2 = clamp(1.5-W/.009,0.,1.); vec2 r = mat2(.83,.557,-.557,.83)*p;
        if (g1 > 0.) { float k = grit(r/.0048); c *= 1.+g1*(smoothstep(.66,.80,k)*.24-smoothstep(.36,.22,k)*.42); }
        if (g2 > 0.) { float k = grit(r.yx/.013+vec2(r.y,-r.x)*31.); c *= 1.+g2*(k-.5)*.42; }
        sfBump = -(.0021*j + .0009*j*(2.-j))*(1.-far);
        float st = vn(p*1.35+h21(floor(q))*19.), wear = vn(p*7.7+3.); c *= 1.-.16*smoothstep(.55,.85,st)*(.5+wear)-(1.-far)*.18*wear*max(smoothstep(.42,.5,f.x),smoothstep(.36,.5,f.y)); } }
    else if (kind < 22.5) { float v = abs(vn(p*vec2(1.7,2.6)+n1*3.)-.5); c *= .88+.16*n1-.10*(1.-smoothstep(0.,.05,v))*(1.-far); c *= mix(.8,1.,smoothstep(0.,1.,p.y+n2*.4)); }
    else if (kind < 23.5) c *= (.86+.2*n1)*(.95+.1*n2);
    else if (kind < 24.5) { c *= .5+.5*smoothstep(0.,3.,p.y); gGlow += vec3(1.,.55,.24)*(.10+.16*sd); }
    else if (kind < 25.5) { vec2 g = abs(vec2(fract(p.x/.32+.5)-.5, fract(p.y/.42)-.5)); float bar = max(smoothstep(.44-a.x*3.,.47,g.x),smoothstep(.45-a.y*3.,.48,g.y))*(1.-far); c = mix(c*.55, c*1.9, smoothstep(0.,vI.x,p.y)*.8+.2*h21(floor(p/vec2(.32,.42)))); c = mix(c, vec3(.10,.085,.07), bar); if (sd > .45) gGlow += vec3(1.,.62,.30)*(1.-bar)*(.22+.5*fract(sd*17.)); }
    else if (kind < 26.5) { float x = (fract(p.x/vI.w)-.5)*2., y = p.y*vI.x/vI.w*2.; float asp = vI.x/vI.w*2.; float d = y < asp*.55 ? abs(x)-.68 : length(vec2(x,(y-asp*.55)))-.68; float in_ = 1.-smoothstep(-.06-a.x*2.,.06+a.x*2.,d); in_ *= 1.-step(.86,abs(x)); c *= .92+.2*n1; c = mix(c, c*.36, in_*(1.-far*.5)); c *= 1.+.2*(1.-far)*step(.9,p.y); }
    else if (kind < 27.5) { float x = fract(p.x/vI.w); float t = band(x-.5,.27,a.x/vI.w); c *= .95+.15*n1; c = mix(c*.38, c*1.08, mix(t,.5,far)); c = mix(c, col3(c), 0.); }
    else if (kind < 28.5) { vec2 q = mat2(.7071,.7071,-.7071,.7071)*p/vI.w; float k = mod(floor(q.x)+floor(q.y),2.); vec3 w = vec3(.72,.67,.58); vec3 d = h21(floor(q)) > .5 ? vec3(.13,.13,.16) : c*.8; c = mix(mix(w,d,k), (w+c)*.5, far)*(.85+.25*n2); }
    else if (kind < 29.5) { float w = vI.w, z = abs(fract(p.x/w)-.5)*w, r = fract((p.y+z)/.17); float id = floor((p.y+z)/.17); c *= .7+.55*h21(vec2(id,floor(p.x/w*2.)))*(1.-far)+.27*far; c = mix(c, vec3(.55,.48,.38), (1.-far)*band(r,.08,a.y*6.)*.7); }
    else if (kind < 30.5) { c *= .7+.6*n1; c = mix(c, vec3(.20,.33,.27), .30*smoothstep(.5,.8,vn(p*1.7+7.))); }
    else if (kind < 32.5) { float l = vn(p*vec2(7.,4.))*.6+vn(p*vec2(17.,11.))*.4; c *= .45+1.05*mix(l,.5,far); }
    else if (kind < 33.5) { vec2 q = vec2(abs(p.x), p.y); float lf = vI.w*.5; vec2 g = abs(fract(vec2(q.x/lf*2., q.y/.85))-.5); c *= .75+.4*(1.-smoothstep(.34,.4,max(g.x,g.y)))*(1.-far); c *= 1.-.7*band(p.x,.02,a.x); c *= 1.-.4*smoothstep(vI.x-.5,vI.x,p.y); }
    else if (kind < 34.5) { c *= .82+.3*smoothstep(.2,.8,fract(p.x/.22+sin(p.y*1.1)*.1)); }
    else if (kind < 35.5) { c = brick(c,p,a); float id = floor(p.y/.35), r2 = fract(p.y/.35); float hole = box2(vec2(fract(p.x/1.55+.5*mod(floor(p.y/2.1),2.))-.5,fract(p.y/2.1)-.5),vec2(.055,.05),vec2(a.x/1.5,a.y/2.)); float tooth = step(.45,vn(vec2(p.x*3.1,id*7.3))); c *= 1.+(1.-far)*((h21(vec2(id,3.))-.5)*.16+(tooth*.2-.12)*step(.4,r2)); c *= .7+.36*n1+.22*(vn(p*vec2(.4,.55)+4.)-.5)+.16*(vn(p*vec2(2.7,3.3))-.5); c = mix(c, vec3(dot(c,vec3(.36))), .22); c = mix(c, c*.3, hole*(1.-far)); }
    else if (kind < 36.5) { float y = vI.x > .01 && vI.x < .7 ? p.y : fract(p.y*3.), k = vn(p*vec2(31.,27.)), g = abs(sin(p.x*21.+y*3.1416)), m = band(y-.08,.05,a.y*4.)+band(y-.92,.05,a.y*4.); c *= mix((.74+.34*g)*(.82+.36*k)*(1.-.25*m), .92, far); }
    else if (kind < 37.5) { float px = .13, bx = abs(fract(p.x/px)-.5)*px, t = .012+a.x*.5; float al = max(1.-step(t,bx)*1., max(step(abs(p.y-.18),.025+a.y*.5), step(abs(p.y-vI.x+.16),.025+a.y*.5))); al = max(al, step(abs(fract(p.x/2.6)-.5)*2.6,.04)); if (A > .05) { if (fract(gl_FragCoord.x*.5+gl_FragCoord.y*.25) > .45) discard; } else if (al < .5) discard; }
    else if (kind < 38.5) { float r = step(.5,fract(p.y/(vI.w*2.))); vec3 w = vec3(.70,.65,.56); c = mix(c*(.85+.25*n1), w*(.85+.2*n1), mix(r,.5,far)); c *= 1.-.25*(1.-far)*band(fract(p.y/vI.w)-.5,.46,a.y)*0.; }
    else if (kind < 39.5) { float rib = abs(fract(p.x/.24)-.5)*2.; c *= .85+.3*vn(p*vec2(.9,.35)); c *= 1.+clamp(1.2-a.x/.12,0.,1.)*(rib*.42-.26); }
    else if (kind < 40.5) { vec2 q = mat2(.7071,.7071,-.7071,.7071)*p/.13; vec2 f = abs(fract(q)-.5); c *= .8+.4*mix(h21(floor(q)),.5,far); c = mix(c, vec3(.60,.53,.43), max(smoothstep(.36,.42,f.x),smoothstep(.36,.42,f.y))*(1.-far)*.6); }
    else if (kind < 41.5) { float y = p.y/max(vI.x,.1), cut = .15+.65*fract(sd*7.); if (sd > .82) cut = 0.; vec3 gl = mix(vec3(.05,.055,.065),vec3(.14,.155,.17),y); gl = mix(gl, vec3(.42,.38,.32), max(band(p.x,.04,a.x), band(y-cut*.5,.02,a.y/vI.x))*(1.-far)); float bars = max(band(p.x,.04,a.x), band(y-cut*.5,.02,a.y/vI.x))*(1.-far); vec3 cl = c*(.8+.3*smoothstep(.1,.9,fract(p.x/.16)))*(.8+.3*y); float k = step(cut,y); c = mix(gl, cl, k); if (fract(sd*31.) > .5) gGlow += mix(vec3(1.,.6,.28)*.7*${WINDOW_LIGHT}*(1.+clamp(1.4-16.*A,0.,1.)*(.75*(.10-bars)-.14*(y-.5*cut))), c*1.4, k); }
    else if (kind < 42.5) { c *= .85+.2*n1; c *= 1.-.12*(1.-far)*band(fract(p.y/1.2)-.5,.02,a.y); }
    else if (kind < 43.5) { c *= .8+.35*step(.5,fract(p.y/.1))*(1.-far)+.17*far; c *= 1.-.6*band(p.x,.02,a.x); }
    else { gGlow += c*.75; }
  } else ` + HOOK).replace('col3(c)', 'c'); };
  return craterable(options ? applyOptions(m, options) : m);      // steps and raised pavings (the Crescentone) open over a crater
}

// Paving of the squares: painted at y = 0 over the streets without depth, like all ground. kind: 0 river cobbles, 1 granite slabs, 2 rows of white cobbles, 3 large grey slabs,
// 4 terrazzo of the porticoes, 5 pink and white panels, 6 grass, 7 gravel, 8 brick on edge, 9 porphyry setts, 10 asphalt, 11 steps, 12 water, 13 running track, 14 Venetian terrazzo with visible chips
export function groundMaterial(uniforms, options = {}) {
  return cachedFor(uniforms, 'ground:' + optionsKey(options), () => buildGroundMaterial(uniforms, options));
}
function buildGroundMaterial(uniforms, options) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.depthWrite = false;
  m.onBeforeCompile = s => { s.uniforms.uNight = uniforms.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; attribute vec4 aInfo; varying vec2 vF; varying vec4 vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aUv; vI = aInfo;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight; varying vec2 vF; varying vec4 vI; vec3 gGlow;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 slab(vec3 c, vec2 p, vec2 sz, vec2 w, float amt){ float row = floor(p.y/sz.y); vec2 q = vec2(p.x/sz.x+.5*mod(row,2.),p.y/sz.y), f = abs(fract(q)-.5); float fade = clamp(1.3-max(w.x/sz.x,w.y/sz.y)*2.,0.,1.); vec2 j = smoothstep(.5-.014/sz-w/sz,vec2(.5),f); float joint = max(j.x,j.y), bevel = joint*(2.-joint); sfBump = -(.00245*joint + .00105*bevel)*fade; return c*(1.+fade*((h21(floor(q))-.5)*amt - joint*(sfOn > .5 ? .34 : .4))); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
{ float k = floor(vI.y+.5); vec2 p = vF, w = fwidth(p)+1e-4; float W = max(w.x,w.y), big = vn(p*.17), md = vn(p*1.3); vec3 c = diffuseColor.rgb; gGlow = vec3(0.);
  if (k < .5 || abs(k-2.) < .5) { float s = k < .5 ? .105 : .13; vec2 q = p/s; vec2 best = vec2(9.); vec2 ip = floor(q); float fade = clamp(1.4-W/s*1.6,0.,1.); float id = 0.; if (fade > 0.) for (int i=-1;i<2;i++) for (int j=-1;j<2;j++) { vec2 g = ip+vec2(i,j), o = g+.5+(vec2(h21(g),h21(g+7.))-.5)*.62; float d = length(q-o); if (d < best.x) { best.x = d; id = h21(g+3.); } }
    c *= mix(1., (.66+.72*id)*(1.12-.8*smoothstep(.32,.62,best.x)), fade); c *= .76+.2*md+.18*big; if (k < .5) c = mix(c, vec3(.22,.23,.12), .28*smoothstep(.62,.85,vn(p*.31+9.))); }
  else if (k < 1.5) c = slab(c, p, vec2(.95,.5), w, .16)*(.9+.14*md);
  else if (k < 3.5) c = slab(c, p, vec2(1.25,.62), w, .16)*(.86+.2*big+.08*md);
  else if (k < 4.5) { c *= (.85+.3*mix(vn(p*46.),.5,clamp(W*20.,0.,1.)))*(.86+.2*big); gGlow = c*vec3(1.,.6,.28)*.3; }
  else if (k < 5.5) c = slab(c, p, vec2(.62,.62), w, .12)*(.9+.16*big);
  else if (k < 6.5) c *= .65+.45*md+.3*big;
  else if (k < 7.5) c *= .8+.25*md+.2*vn(p*9.);
  else if (k < 8.5) c = slab(c, p, vec2(.27,.07), w, .4)*(.85+.25*md);
  else if (k < 9.5) c = slab(c, p, vec2(.2,.12), w, .4)*(.85+.25*big);
  else if (k < 10.5) c *= .9+.2*md;
  else if (k < 11.5) { c = slab(c, p, vec2(1.6,.36), w, .12); c *= .72+.45*fract(p.y/.36); }
  else if (k > 13.5) { ${TERRAZZO} gGlow = c*vec3(1.,.6,.28)*.3; }
  else if (k < 12.5) c = mix(c*.8, c*1.5, vn(p*1.6)*vn(p*.6+3.));
  else c *= .92+.12*md;
  if (sfOn > .5) {
    float layer = ${SF.STONE}., mt = 1.7, amount = .6, relief = .55;
    if (k > 5.5 && k < 7.5) { layer = ${SF.GRASS}.; mt = 1.8; amount = .85; relief = 1.; }
    else if (k > 9.5 && k < 10.5) { layer = ${SF.ASPHALT}.; mt = 2.4; amount = .8; relief = .9; }
    else if (k > 3.5 && k < 4.5) { amount = .35; relief = .15; }      // polished floors
    c *= sfPut(layer, p/mt, dFdx(p)/mt, dFdy(p)/mt, amount, relief, 0.);
    if (k > 3.5 && k < 4.5 || k > 13.5) sfRough *= .55;
  }
  diffuseColor.rgb = c; }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow*uNight;'); surfaced(s); };
  return craterable(applyOptions(m, options));
}
export class Ground extends MeshBuilder {
  constructor() { super(); this.a = [0, 0, 1, 0]; }
  turn(x, z, yaw = 0) { this.a = [x, z, Math.cos(yaw), Math.sin(yaw)]; return this; }      // direction of the slabs
  poly(rings, kind, c, sub = 14) {                // cut finely enough for the ground to follow a slope
    if (typeof rings[0][0] === 'number') rings = [rings]; const V = p => new THREE.Vector2(p[0], p[1]), fix = (r, s) => Math.sign(area(r)) === s ? r : r.slice().reverse(), R = [fix(rings[0], 1), ...rings.slice(1).map(h => fix(h, -1))], all = R.flat(), cc = col(c), [ox, oz, cs, sn] = this.a, i0 = [0, kind, .5, 1];
    const put = p => { const x = p[0]-ox, z = p[1]-oz; return this.vert(p[0], 0, p[1], [0,1,0], cc, x*cs - z*sn, x*sn + z*cs, i0); }, D = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]), M = (a, b) => [(a[0]+b[0])/2, (a[1]+b[1])/2];
    const cut = (a, b, d, n) => { const l = [D(a,b), D(b,d), D(d,a)], m = Math.max(...l); if (m < sub || n > 7) { const i = put(a), j = put(b), k = put(d); this.idx.push(i, k, j); return; } if (l[0] === m) { const q = M(a,b); cut(a, q, d, n+1); cut(q, b, d, n+1); } else if (l[1] === m) { const q = M(b,d); cut(a, b, q, n+1); cut(a, q, d, n+1); } else { const q = M(d,a); cut(a, b, q, n+1); cut(q, b, d, n+1); } };
    for (const t of THREE.ShapeUtils.triangulateShape(R[0].map(V), R.slice(1).map(h => h.map(V)))) cut(all[t[0]], all[t[1]], all[t[2]], 0); }
  strip(line, w, kind, c) { for (let i = 1; i < line.length; i++) { const [a, b] = [line[i-1], line[i]], L = Math.hypot(b[0]-a[0], b[1]-a[1]), nx = -(b[1]-a[1])/L*w/2, nz = (b[0]-a[0])/L*w/2, s = this.a; this.a = [a[0], a[1], (b[0]-a[0])/L, -(b[1]-a[1])/L]; const n = Math.ceil(L/12); for (let k = 0; k < n; k++) { const P = t => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t], p = P(k/n), q = P((k+1)/n); this.poly([[p[0]+nx,p[1]+nz],[p[0]-nx,p[1]-nz],[q[0]-nx,q[1]-nz],[q[0]+nx,q[1]+nz]], kind, c, 40); } this.a = s; } }
  disc(x, z, r, kind, c, n = 32) { this.poly(Array.from({ length: n }, (_, i) => [x + Math.cos(i/n*6.2832)*r, z + Math.sin(i/n*6.2832)*r]), kind, c); }
}
