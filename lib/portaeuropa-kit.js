// The little builder of layers/portaeuropa.js: quads in the frame of the site (u, height, w), gathered by material, and the
// materials themselves (ventilated stone slabs, red steel, mirror glass that lights up at night, cobbles).
import * as THREE from 'three';
import { at } from './portaeuropa-plan.js';

const canvasTexture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
export { canvasTexture };

export function materials(uniforms) {
  let seed = 11; const R = () => (seed = (seed*16807) % 2147483647)/2147483647;
  const speckle = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = R() > .5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; g.fillRect(R()*w, R()*h, 2, 2); } };
  const slabs = canvasTexture(256, 128, (g, w, h) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2600, .06); g.fillStyle = '#8d8d8d'; g.fillRect(0, 0, w, 2.5); g.fillRect(0, 0, 2.5, h); });
  const cobbles = canvasTexture(256, 256, (g, w, h) => { g.fillStyle = '#77716a'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = (y/16 % 2)*11 - 22; x < w; x += 22) { const k = 148 + R()*46 | 0; g.fillStyle = `rgb(${k},${k-7},${k-16})`; g.fillRect(x+1.5, y+1.5, 19, 13); } speckle(g, w, h, 1500, .08); });
  const side = THREE.DoubleSide, std = o => new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: .85, ...o });
  const glass = std({ roughness: .22, metalness: .35 });
  glass.onBeforeCompile = s => { s.uniforms.uNight = uniforms.uNight;
    s.vertexShader = 'attribute float aLit; varying float vLit;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
    s.fragmentShader = 'uniform float uNight; varying float vLit;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .76, .46)*vLit*uNight;'); };
  glass.customProgramCacheKey = () => 'porta-glass';
  return { stone: std({ map: slabs }), plain: std({}), metal: std({ roughness: .5, metalness: .25 }), glass, pave: std({ map: cobbles }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, side }),
    clear: new THREE.MeshStandardMaterial({ color: '#a9c8d2', transparent: true, opacity: .18, roughness: .05, depthWrite: false, side }) };
}
const SCALE = { stone: [1.8, .9], pave: [3, 3] }, tmp = new THREE.Color();

export class Build {
  // origin: meshes of loose things are built round their own point, at(u, w)
  constructor(M, origin = null) { this.M = M; this.b = new Map(); this.o = origin ? at(...origin) : [0, 0]; }
  bucket(k) { let b = this.b.get(k); if (!b) this.b.set(k, b = { pos: [], nor: [], col: [], uv: [], lit: [] }); return b; }
  // corners [u, y, w]; uv in metres when not given: along the longer level direction and up
  poly(k, pts, color, { lit = 0, uv = null, tri = null } = {}) {
    const b = this.bucket(k), W = pts.map(([u, y, w]) => { const [x, z] = at(u, w); return [x - this.o[0], y, z - this.o[1]]; }), p = W[0];
    let n = [0, 0, 0]; for (let i = 0; i < W.length; i++) { const a = W[i], c = W[(i+1) % W.length]; n[0] += (a[1]-c[1])*(a[2]+c[2]); n[1] += (a[2]-c[2])*(a[0]+c[0]); n[2] += (a[0]-c[0])*(a[1]+c[1]); }
    const l = Math.hypot(...n); if (l < 1e-6) return; n = n.map(q => q/l); tmp.set(color); const s = SCALE[k] || [1, 1], flat = Math.abs(n[1]) > .7;
    const T = uv || pts.map(([u, y, w], i) => flat ? [u/s[0], w/s[1]] : [((W[i][0]-p[0])*-n[2] + (W[i][2]-p[2])*n[0])/Math.hypot(n[0], n[2])/s[0], y/s[1]]);
    for (const t of tri || pts.slice(2).map((_, i) => [0, i+1, i+2])) for (const i of t) { b.pos.push(...W[i]); b.nor.push(...n); b.col.push(tmp.r, tmp.g, tmp.b); b.uv.push(...T[i]); b.lit.push(lit); }
  }
  quad(k, a, b, c, d, color, o) { this.poly(k, [a, b, c, d], color, o); }
  box(k, u0, u1, y0, y1, w0, w1, color, { bottom = true, ...o } = {}) {
    const q = (...p) => this.quad(k, ...p, color, o);
    q([u0,y0,w0], [u0,y0,w1], [u0,y1,w1], [u0,y1,w0]); q([u1,y0,w1], [u1,y0,w0], [u1,y1,w0], [u1,y1,w1]); q([u1,y0,w0], [u0,y0,w0], [u0,y1,w0], [u1,y1,w0]); q([u0,y0,w1], [u1,y0,w1], [u1,y1,w1], [u0,y1,w1]);
    q([u0,y1,w0], [u0,y1,w1], [u1,y1,w1], [u1,y1,w0]); if (bottom) q([u0,y0,w0], [u1,y0,w0], [u1,y0,w1], [u0,y0,w1]);
  }
  // a flat lid over a ring of [u, w]
  lid(k, ring, y, color, o) { const tri = THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(...p)), []); this.poly(k, ring.map(([u, w]) => [u, y, w]), color, { ...o, tri }); }
  // a wall from A to B ([u, w]) facing side n (+1: to the left of A→B): frame(s, y, out) → [u, y, w]
  frame(A, B, n = 1) { const du = B[0]-A[0], dw = B[1]-A[1], L = Math.hypot(du, dw), a = du/L, b = dw/L; return { L, f: (s, y, out = 0) => [A[0] + a*s - b*out*n, y, A[1] + b*s + a*out*n] }; }
  rect(k, F, s0, s1, y0, y1, color, out = 0, o) { if (s1 - s0 > .001 && y1 - y0 > .001) this.quad(k, F.f(s0, y0, out), F.f(s1, y0, out), F.f(s1, y1, out), F.f(s0, y1, out), color, o); }
  // the same wall with rectangular openings [s0, s1, y0, y1]: cut into pieces, so that nothing ever lies on top of anything
  pierced(k, F, s0, s1, y0, y1, holes, color) {
    const S = [...new Set([s0, s1, ...holes.flatMap(h => [h[0], h[1]])])].filter(v => v >= s0 && v <= s1).sort((a, b) => a - b);
    for (let i = 1; i < S.length; i++) { const a = S[i-1], b = S[i], mid = (a+b)/2; let y = y0; for (const h of holes.filter(h => h[0] < mid && h[1] > mid).sort((p, q) => p[2] - q[2])) { this.rect(k, F, a, b, y, Math.min(h[2], y1), color); y = Math.max(y, h[3]); } this.rect(k, F, a, b, y, y1, color); }
  }
  // a box standing out of a wall
  stick(k, F, s0, s1, y0, y1, out0, out1, color, o) { const c = [[s0, out0], [s1, out0], [s1, out1], [s0, out1]].map(([s, t]) => [F.f(s, y0, t), F.f(s, y1, t)]);
    for (let i = 0; i < 4; i++) { const [a, A] = c[i], [b, B] = c[(i+1)%4]; this.quad(k, a, b, B, A, color, o); } this.quad(k, c[0][1], c[1][1], c[2][1], c[3][1], color, o); this.quad(k, c[3][0], c[2][0], c[1][0], c[0][0], color, o); }
  mesh(group, { shadow = true } = {}) {
    for (const [k, b] of this.b) { const g = new THREE.BufferGeometry(), a = (n, d, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, s)); a('position', b.pos, 3); a('normal', b.nor, 3); a('uv', b.uv, 2); if (k !== 'clear') a('color', b.col, 3); if (k === 'glass') a('aLit', b.lit, 1);
      const m = new THREE.Mesh(g, this.M[k]); m.castShadow = shadow && k !== 'clear' && k !== 'glow'; m.receiveShadow = true; m.frustumCulled = false; group.add(m); }
    group.position.set(this.o[0], 0, this.o[1]);
    return group;
  }
}
