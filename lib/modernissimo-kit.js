// Geometry for an underground interior: everything is merged by texture into a few meshes, and the light of the lamps
// is baked into vertex colours. No real lights are added, so the city's shaders stay as they are, and the rooms look
// the same by day and by night, as rooms without windows should.
import * as THREE from 'three';
import { addGround } from './interior.js';

// the octagonal lamps of the hall (u, w), and the same as a grid for their light (lib/rooms.js): steps, one of them
export const HALL_LAMPS = [43.2, 48.4, 53.6].flatMap(u => [-1.8, 5.8].map(w => [u, w]));
export const HALL_GRID = [5.2, 7.6, 43.2, -1.8];

const C = new THREE.Color(), WARM = [1, .95, .86];
export class Bake {
  // lamps: [u, y, w, intensity, radius]
  constructor(textures, lamps = [], ambient = .5) { this.T = textures; this.lamps = lamps; this.amb = ambient; this.sets = new Map(); }
  light(x, y, z, n) {
    let l = this.amb + .16 * n[1];
    for (const [a, b, c, i, r] of this.lamps) { const dx = a - x, dy = b - y, dz = c - z, d = Math.hypot(dx, dy, dz) || 1; l += i * Math.max(.2, (dx * n[0] + dy * n[1] + dz * n[2]) / d) / (1 + (d * d) / (r * r)); }
    return Math.min(1.2, l);
  }
  set(key) { let s = this.sets.get(key); if (!s) this.sets.set(key, s = { p: [], c: [], uv: [], i: [] }); return s; }
  // corners a b c d counter-clockwise; o: col, n (normal, else derived), uv [u0, v0, u1, v1], su sv subdivisions, glow (unlit), two sided by material
  quad(key, a, b, c, d, o = {}) {
    const s = this.set(key), first = s.p.length / 3;
    const size = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const su = o.su ?? Math.max(1, Math.ceil(size(a, b) / 1.6)), sv = o.sv ?? Math.max(1, Math.ceil(size(b, c) / 1.6));
    let n = o.n; if (!n) { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l); }
    const [u0, v0, u1, v1] = o.uv || [0, 0, size(a, b), size(b, c)]; C.set(o.col ?? '#ffffff');
    for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) {
      const t = i / su, q = j / sv, P = k => (a[k] + (b[k] - a[k]) * t) * (1 - q) + (d[k] + (c[k] - d[k]) * t) * q, x = P(0), y = P(1), z = P(2);
      const l = o.glow ? 1 : this.light(x, y, z, n); s.p.push(x, y, z); s.c.push(C.r * l * (o.glow ? 1 : WARM[0]), C.g * l * (o.glow ? 1 : WARM[1]), C.b * l * (o.glow ? 1 : WARM[2])); s.uv.push(u0 + (u1 - u0) * t, v0 + (v1 - v0) * q);
    }
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const k = first + j * (su + 1) + i; s.i.push(k, k + 1, k + su + 2, k, k + su + 2, k + su + 1); }
  }
  // a floor or ceiling; uv in metres divided by k
  flat(key, x0, x1, z0, z1, y, up, o = {}) {
    const k = o.k ?? 2, uv = o.uv || [x0 / k, z0 / k, x1 / k, z1 / k];
    this.quad(key, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], { ...o, uv, n: [0, up ? 1 : -1, 0] });
  }
  // upright wall from (x0,z0) to (x1,z1); face is the side it looks to (normal derived from it)
  wall(key, x0, z0, x1, z1, y0, y1, o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), k = o.k ?? 2, n = [-(z1 - z0) / L, 0, (x1 - x0) / L];
    this.quad(key, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], { n, uv: [0, y0 / k, L / k, y1 / k], ...o });
  }
  box(key, x0, x1, y0, y1, z0, z1, o = {}) {
    const k = o.k ?? 1.5, f = o.skip || '', q = (tag, a, b, c, d, n, w, h) => { if (!f.includes(tag)) this.quad(key, a, b, c, d, { ...o, n, uv: o.uv || [0, 0, w / k, h / k] }); };
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    q('s', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], X, Y); q('n', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], X, Y);
    q('e', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], Z, Y); q('w', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], Z, Y);
    q('t', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], X, Z); q('b', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], X, Z);
  }
  // round things standing upright: rings [radius, y]
  turn(key, x, z, rings, o = {}) {
    const n = o.n || 10, P = (r, y, a) => [x + Math.cos(a) * r, y, z - Math.sin(a) * r];
    for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, [r0, y0] = rings[j - 1], [r1, y1] = rings[j], m = (a + b) / 2;
      this.quad(key, P(r0, y0, a), P(r0, y0, b), P(r1, y1, b), P(r1, y1, a), { ...o, n: [Math.cos(m), 0, -Math.sin(m)], su: 1, sv: 1, uv: [i / n, 0, (i + 1) / n, 1] }); }
  }
  // a rod between two points, square section
  rod(key, a, b, r, o = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), p = new THREE.Vector3(0, Math.abs(d.y) > d.length() * .9 ? 0 : 1, Math.abs(d.y) > d.length() * .9 ? 1 : 0).cross(d).normalize().multiplyScalar(r), q = d.clone().cross(p).normalize().multiplyScalar(r);
    const ring = o2 => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => [o2[0] + p.x * s + q.x * t, o2[1] + p.y * s + q.y * t, o2[2] + p.z * s + q.z * t]);
    const A = ring(a), B = ring(b); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(key, A[i], A[j], B[j], B[i], { ...o, su: 1, sv: o.sv ?? 1, uv: [0, 0, 1, 1] }); }
  }
  // Meshes, one per texture key. key "name" or "name:variant"; make(key, texture) returns the material.
  meshes(level, make) {
    const out = [];
    for (const [key, s] of this.sets) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2)); g.setIndex(s.i);
      g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, make(key, this.T[key.split(':')[0]])); addGround(m, level); m.matrixAutoUpdate = false; out.push(m);
    }
    this.sets.clear(); return out;
  }
}

// One cinema armchair: rounded tall back, seat, padded arms on a black foot. Faces +x. Shading is painted on the vertices.
export function seatGeometry() {
  const pos = [], col = [], uv = [], add = (g, shade) => {
    const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal;
    for (let i = 0; i < p.count; i++) { const l = shade * (.62 + .3 * Math.max(0, n.getY(i)) + .22 * Math.max(0, n.getX(i)) + .06 * Math.abs(n.getZ(i))); pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(l, l, l); uv.push(q.attributes.uv.getX(i), q.attributes.uv.getY(i)); }
    q.dispose(); g.dispose();
  };
  const s = new THREE.Shape(); s.moveTo(-.22, 0); s.lineTo(.22, 0); s.lineTo(.235, .5); s.quadraticCurveTo(.23, .66, .09, .68); s.quadraticCurveTo(0, .7, -.09, .68); s.quadraticCurveTo(-.23, .66, -.235, .5); s.closePath();
  const back = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelThickness: .025, bevelSize: .02, bevelSegments: 1, curveSegments: 4 }); back.rotateY(Math.PI / 2); back.rotateZ(.14); back.translate(-.25, .4, 0); add(back, 1);
  const box = (w, h, d, x, y, z, shade = 1) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); add(g, shade); };
  box(.46, .13, .44, .02, .43, 0); for (const z of [-.255, .255]) { box(.44, .09, .075, -.02, .63, z, .95); box(.34, .22, .05, -.05, .47, z, .7); }
  box(.08, .37, .1, -.08, .185, 0, .06); box(.3, .03, .26, -.05, .015, 0, .06);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
