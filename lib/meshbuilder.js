import * as THREE from 'three';
const V2 = THREE.Vector2;

// Collects walls and roofs of many buildings into one geometry.
// aInfo = (wall height, kind, random seed, bay width); kind: 0 roof, 1 windows, 2 portico, 3 plain brick/plaster, 4 church,
// 5 tower or gate, 7 plaster, 8 plaster or brick near eye level, 9 bay under a portico, 10 beams, 11 stone, 12 windows over a 5 m ground floor, 13 railing, 14 awning, 15 lantern
export class MeshBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.info = []; this.idx = []; this.marks = []; }
  // All that follows belongs to a building centred here: it stands level as a whole, even on a slope
  at(x, z) { this.marks.push([this.pos.length / 3, x, z]); }
  center(ring) { let x = 0, z = 0; for (const q of ring) { x += q[0]; z += q[1]; } this.at(x / ring.length, z / ring.length); }
  vert(x, y, z, n, c, u, v, info) {
    this.pos.push(x, y, z); this.nor.push(...n); this.col.push(c.r, c.g, c.b); this.uv.push(u, v); this.info.push(...info);
    return this.pos.length / 3 - 1;
  }
  wall(a, b, y0, y1, c, kind, seed, H = y1) {   // H: height of the whole wall, when this is only a piece of it
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.02) return;
    const n = [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L];
    let bays = Math.round(L / (Math.floor(kind) === 2 ? 3.7 : 3.1));     // a quarter added to the kind means a brick palace: no shutters if (bays < 1) { bays = 1; if (L < 2 && (kind < 3 || kind >= 12)) kind = 3; }
    const inf = [H, kind, seed, L / bays];
    const i = this.vert(a[0], y0, a[1], n, c, 0, y0, inf); this.vert(b[0], y0, b[1], n, c, bays, y0, inf);
    this.vert(b[0], y1, b[1], n, c, bays, y1, inf); this.vert(a[0], y1, a[1], n, c, 0, y1, inf);
    this.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  face(pts, c, seed) {                       // sloped roof face; pts are 3D, wound to face up
    const [p, q] = pts, r = pts.at(-1);
    const u = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = new THREE.Vector3(r[0] - p[0], r[1] - p[1], r[2] - p[2]).cross(u).normalize();
    if (n.y < 0) n.negate(); u.normalize();
    const w = new THREE.Vector3().crossVectors(n, u);
    const ids = pts.map(s => this.vert(...s, n.toArray(), c, (s[0]-p[0])*u.x+(s[1]-p[1])*u.y+(s[2]-p[2])*u.z, (s[0]-p[0])*w.x+(s[1]-p[1])*w.y+(s[2]-p[2])*w.z, [0, 0, seed, 1]));
    for (let i = 1; i < ids.length - 1; i++) this.idx.push(ids[0], ids[i + 1], ids[i]);
  }
  flat(rings, y, c, seed, kind = 0) {
    const tri = THREE.ShapeUtils.triangulateShape(rings[0].map(p => new V2(...p)), rings.slice(1).map(h => h.map(p => new V2(...p))));
    const ids = rings.flat().map(p => this.vert(p[0], y, p[1], [0, 1, 0], c, p[0], p[1], [0, kind, seed, 1]));
    for (const [i, j, k] of tri) this.idx.push(ids[i], ids[k], ids[j]);
  }
  building(b, { wall, roof, kind = null, slope = 0.4, y0 = 0, flat = false }) {
    if (b.ours) return;                     // a hand-modelled place draws it itself
    const seed = b.r ?? (b.id % 9973) / 9973;
    this.center(b.p[0]); b.p.forEach((ring, ri) => ring.forEach((a, i) => {
      const w = b.w?.[ri]?.[i] ?? '0';
      this.wall(a, ring[(i + 1) % ring.length], y0, b.h, wall, kind ?? (w === '2' ? 3 : (w === '1' ? 2 : 1) + (b.pal ? .25 : 0)), seed);
    }));
    flat ? this.flat(b.p, b.h, roof, seed, -1) : this.roof(b.p, b.h, roof, seed, slope);
  }
  merlons(ring, h, c) {                      // battlements for gates and city walls
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], L = Math.hypot(b[0]-a[0], b[1]-a[1]), n = Math.floor(L / 1.9); if (n < 1) return;
      const ux = (b[0]-a[0])/L, uz = (b[1]-a[1])/L;
      for (let k = 0; k < n; k++) { const m = (k + .5) / n * L, at = (u, v) => [a[0] + ux*u - uz*v, a[1] + uz*u + ux*v], q = [at(m-.5, 0), at(m+.5, 0), at(m+.5, .5), at(m-.5, .5)];
        q.forEach((p, j) => this.wall(p, q[(j+1)%4], h, h + 1.1, c, 3, .9)); this.flat([q], h + 1.1, c, .5); } });
  }
  roof(rings, h, c, seed, slope) {
    const o = rings[0];
    if (!slope) return this.flat(rings, h, c, seed);
    if (rings.length === 1 && o.length === 4) {      // four corners: a real ridge
      const L = i => Math.hypot(o[(i+1)%4][0] - o[i][0], o[(i+1)%4][1] - o[i][1]);
      const s = L(0) + L(2) >= L(1) + L(3) ? 0 : 1, p = [0, 1, 2, 3].map(i => o[(i + s) % 4]);
      const len = (L(s) + L((s+2)%4)) / 2, wid = (L((s+1)%4) + L((s+3)%4)) / 2;
      const y = h + Math.min(wid / 2 * slope, 6), k = Math.min(0.42, wid * 0.45 / len);
      const m1 = [(p[1][0]+p[2][0])/2, (p[1][1]+p[2][1])/2], m0 = [(p[3][0]+p[0][0])/2, (p[3][1]+p[0][1])/2];
      const r0 = [m0[0]+(m1[0]-m0[0])*k, y, m0[1]+(m1[1]-m0[1])*k], r1 = [m1[0]+(m0[0]-m1[0])*k, y, m1[1]+(m0[1]-m1[1])*k];
      const e = p.map(q => [q[0], h, q[1]]);
      this.face([e[0], e[1], r1, r0], c, seed); this.face([e[1], e[2], r1], c, seed);
      this.face([e[2], e[3], r0, r1], c, seed); this.face([e[3], e[0], r0], c, seed);
      return;
    }
    for (const d of [5, 3.5, 2.2, 1.2]) {            // otherwise slope the edges inward as far as they fit
      const ins = rings.map(r => inset(r, d)); if (ins.some(r => !r)) continue;
      const y = h + d * slope;
      rings.forEach((r, k) => r.forEach((a, i) => { const j = (i + 1) % r.length, b = r[j], A = ins[k][i], B = ins[k][j];
        this.face([[a[0], h, a[1]], [b[0], h, b[1]], [B[0], y, B[1]], [A[0], y, A[1]]], c, seed); }));
      return this.flat(ins, y, c, seed);
    }
    this.flat(rings, h, c, seed);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    const b = (n, a, K, k) => { const o = new K(a.length / 3 * 4); for (let i = 0, j = 0; i < a.length; i += 3, j += 4) { o[j] = a[i] * k; o[j + 1] = a[i + 1] * k; o[j + 2] = a[i + 2] * k; } g.setAttribute(n, new THREE.BufferAttribute(o, 4, true)); };
    f('position', this.pos, 3); b('normal', this.nor, Int8Array, 127); b('color', this.col, Uint8Array, 255); f('aUv', this.uv, 2); f('aInfo', this.info, 4);
    const n = this.pos.length / 3, an = new Float32Array(n * 2); this.marks.forEach(([s, x, z], i) => { for (let v = s, e = this.marks[i + 1]?.[0] ?? n; v < e; v++) { an[v * 2] = x; an[v * 2 + 1] = z; } }); if (this.marks.length) g.setAttribute('aAnchor', new THREE.BufferAttribute(an, 2));
    g.setIndex(this.idx); return g;
  }
}
function inset(r, d) {
  const n = r.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = r[(i+n-1)%n], b = r[i], c = r[(i+1)%n], l1 = Math.hypot(b[0]-a[0], b[1]-a[1]), l2 = Math.hypot(c[0]-b[0], c[1]-b[1]);
    const n1 = [-(b[1]-a[1])/l1, (b[0]-a[0])/l1], n2 = [-(c[1]-b[1])/l2, (c[0]-b[0])/l2], k = 1 + n1[0]*n2[0] + n1[1]*n2[1];
    if (k < 0.25) return null;
    out.push([b[0] + (n1[0]+n2[0])*d/k, b[1] + (n1[1]+n2[1])*d/k]);
  }
  for (let i = 0; i < n; i++) { const j = (i+1)%n; if ((out[j][0]-out[i][0])*(r[j][0]-r[i][0]) + (out[j][1]-out[i][1])*(r[j][1]-r[i][1]) <= 0.02) return null; }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {      // inset points must keep their distance from every edge
    const a = r[j], b = r[(j+1)%n], dx = b[0]-a[0], dz = b[1]-a[1], u = Math.max(0, Math.min(1, ((out[i][0]-a[0])*dx+(out[i][1]-a[1])*dz)/(dx*dx+dz*dz)));
    if (Math.hypot(out[i][0]-a[0]-u*dx, out[i][1]-a[1]-u*dz) < d * 0.93) return null;
  }
  return out;
}
