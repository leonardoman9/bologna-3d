// Geometry for the inside of Salaborsa. There are no real lights: every vertex carries its colour by day and by night,
// worked out once from where it is (under the skylight, under a gallery, in the excavation, near a lamp).
import * as THREE from 'three';

const DAY = new THREE.Color(), C = new THREE.Color();
export class Bake {
  // light(x, y, z, nx, ny, nz, out) fills out = [dr, dg, db, nr, ng, nb]
  constructor(light) { this.light = light; this.parts = new Map(); this.L = [0, 0, 0, 0, 0, 0]; }
  part(key) { let p = this.parts.get(key); if (!p) this.parts.set(key, p = { pos: [], uv: [], day: [], night: [], idx: [] }); return p; }
  vertex(p, x, y, z, nx, ny, nz, u, v, col, glow) {
    p.pos.push(x, y, z); p.uv.push(u, v); C.set(col); const L = this.L;
    if (glow) { L[0] = L[1] = L[2] = glow[0]; L[3] = L[4] = L[5] = glow[1]; } else this.light(x, y, z, nx, ny, nz, L);
    p.day.push(C.r * L[0], C.g * L[1], C.b * L[2]); p.night.push(C.r * L[3], C.g * L[4], C.b * L[5]);
  }
  // a, b, c, d anticlockwise seen from the front. o: col, su/sv metres per texture tile (or uv: [u0, v0, u1, v1]), glow
  quad(key, a, b, c, d, o = {}) {
    const p = this.part(key), ex = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ey = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = ex[1] * ey[2] - ex[2] * ey[1], ny = ex[2] * ey[0] - ex[0] * ey[2], nz = ex[0] * ey[1] - ex[1] * ey[0]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const len = (p0, p1) => Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), w = Math.max(len(a, b), len(d, c)), h = Math.max(len(a, d), len(b, c)), step = o.step ?? 1.6;
    const n = Math.max(1, Math.ceil(w / step)), m = Math.max(1, Math.ceil(h / step)), uv = o.uv || [0, 0, w / (o.su || 1), h / (o.sv || 1)], k = p.pos.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const s = i / n, t = j / m, q = axis => (a[axis] * (1 - s) + b[axis] * s) * (1 - t) + (d[axis] * (1 - s) + c[axis] * s) * t;
      this.vertex(p, q(0), q(1), q(2), nx, ny, nz, uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * t, o.col || '#ffffff', o.glow); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = k + j * (n + 1) + i; p.idx.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
  }
  floor(key, x0, x1, z0, z1, y, o = {}) { const su = o.su || 1, sv = o.sv || su; this.quad(key, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], { uv: [x0 / su, -z1 / sv, x1 / su, -z0 / sv], ...o }); }
  ceil(key, x0, x1, z0, z1, y, o = {}) { const su = o.su || 1, sv = o.sv || su; this.quad(key, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], { uv: [x0 / su, z0 / sv, x1 / su, z1 / sv], ...o }); }
  box(key, x0, x1, y0, y1, z0, z1, o = {}) {
    const skip = o.skip || '';
    if (!skip.includes('s')) this.quad(key, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], o);
    if (!skip.includes('n')) this.quad(key, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], o);
    if (!skip.includes('e')) this.quad(key, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], o);
    if (!skip.includes('w')) this.quad(key, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], o);
    if (!skip.includes('t')) this.quad(key, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], o);
    if (!skip.includes('b')) this.quad(key, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], o);
  }
  // turned shapes: profile is [[radius, y], ...] from the bottom; n sides (8 = octagonal)
  lathe(key, x, z, prof, n = 8, o = {}) {
    const p = this.part(key);
    for (let j = 1; j < prof.length; j++) for (let i = 0; i < n; i++) {
      const a0 = (i + .5) / n * Math.PI * 2, a1 = (i + 1.5) / n * Math.PI * 2, [r0, y0] = prof[j - 1], [r1, y1] = prof[j], k = p.pos.length / 3, am = (a0 + a1) / 2;
      const up = r0 - r1, run = y1 - y0, l = Math.hypot(up, run) || 1;
      for (const [r, y, a] of [[r0, y0, a0], [r0, y0, a1], [r1, y1, a1], [r1, y1, a0]]) { const s = n > 10 ? a : am; this.vertex(p, x + Math.sin(a) * r, y, z + Math.cos(a) * r, Math.sin(s) * run / l, up / l, Math.cos(s) * run / l, i / n * 2, y, o.col || '#ffffff', o.glow); }
      p.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
  rod(key, a, b, r, o = {}) {
    const p = this.part(key), A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A).normalize(), S = new THREE.Vector3(0, 1, 0).cross(D); if (S.lengthSq() < 1e-4) S.set(1, 0, 0); S.normalize(); const T = D.clone().cross(S), n = o.n || 4, k = p.pos.length / 3;
    for (const q of [a, b]) for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2 + .78, c = Math.cos(t), s = Math.sin(t), nx = S.x * c + T.x * s, ny = S.y * c + T.y * s, nz = S.z * c + T.z * s; this.vertex(p, q[0] + nx * r, q[1] + ny * r, q[2] + nz * r, nx, ny, nz, i / n, q === a ? 0 : 1, o.col || '#ffffff', o.glow); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; p.idx.push(k + i, k + j, k + n + j, k + i, k + n + j, k + n + i); }
  }
  // one mesh per material
  mesh(key, materials, ground, group) {
    const p = this.parts.get(key); this.parts.delete(key); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(p.day, 3)); g.setAttribute('aNight', new THREE.Float32BufferAttribute(p.night, 3)); g.setIndex(p.idx);
    g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(p.pos.length / 3).fill(4096 + ground), 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, materials(key)); m.name = key; if (m.material.transparent) m.renderOrder = key === 'glassfloor' ? 6 : 7; m.matrixAutoUpdate = false; group.add(m);
  }
  meshes(materials, ground, group) { for (const key of [...this.parts.keys()]) this.mesh(key, materials, ground, group); }
}
export function litMaterial(uniforms, o = {}) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, ...o });
  m.onBeforeCompile = s => { s.uniforms.uNight = uniforms.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aNight; uniform float uNight;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(color.rgb, aNight, uNight);\n#ifdef USE_INSTANCING_COLOR\n vColor.rgb *= instanceColor;\n#endif'); };
  m.customProgramCacheKey = () => 'salaborsa-baked'; return m;
}
