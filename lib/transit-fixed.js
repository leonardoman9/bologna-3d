// Everything of the network that does not move: rails, overhead wires with their poles, platforms, shelters, signs.
import * as THREE from 'three';
import { decode } from './transit-net.js';
import { Build, Pool, bar, busPole, busShelter, linePole, totem, tramShelter } from './transit-models.js';
export const WIRE = [5.95, 5.8];             // height of trolleybus and tram wires
const MAXSEG = 10;                           // the terrain lifts vertices one by one, so long straight pieces need extra ones
function dense(a) { const { X, Z } = decode(a), o = [[X[0], Z[0]]]; for (let i = 1; i < X.length; i++) { const L = Math.hypot(X[i]-X[i-1], Z[i]-Z[i-1]), n = Math.max(1, Math.ceil(L / MAXSEG)); for (let k = 1; k <= n; k++) o.push([X[i-1] + (X[i]-X[i-1])*k/n, Z[i-1] + (Z[i]-Z[i-1])*k/n]); } return o; }
const HALF = 1.45;                           // half width of the paved band around the rails

export function rails(ctx, d) {              // one ribbon per track; the shader draws the two rails sharp at any distance
  const pos = [], u = [], idx = [], nor = [];
  for (const [list, kind] of [[d.yard, 1], [d.rails, 0]]) for (const a of list) { const p = dense(a); let s = 0; const k0 = pos.length / 3;
    p.forEach((q, i) => { const a = p[Math.max(0, i-1)], b = p[Math.min(p.length-1, i+1)], L = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1, rx = -(b[1]-a[1])/L*HALF, rz = (b[0]-a[0])/L*HALF; if (i) s += Math.hypot(q[0]-p[i-1][0], q[1]-p[i-1][1]);
      pos.push(q[0]-rx, 0, q[1]-rz, q[0]+rx, 0, q[1]+rz); nor.push(0,1,0,0,1,0); u.push(-HALF, s, kind, HALF, s, kind); if (i) { const j = k0 + i*2; idx.push(j-2, j-1, j, j-1, j+1, j); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 3)); g.setIndex(idx);
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, depthWrite: false }); m.defines = { ON_DECK: 1 };
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aU; varying vec3 vU; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU; vP = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vU; varying vec2 vP; float hh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }').replace('#include <color_fragment>', `#include <color_fragment>
{ float x = abs(vU.x), w = fwidth(vU.x) + .0005, wy = fwidth(vU.y); bool old = length(vP - vec2(-100., -380.)) < 780.;   // stone slabs in the old town, concrete outside
  float L = old ? .9 : 6., row = old ? floor(vU.x / .72) : 0., y = vU.y / L + .5 * mod(row, 2.), j = smoothstep(.5 - .02 / L - wy / L, .5, abs(fract(y) - .5)) * clamp(1.2 - wy / L * 2., 0., 1.); if (old) j = max(j, smoothstep(.5 - .02/.72 - w/.72, .5, abs(fract(vU.x/.72) - .5)) * clamp(1.2 - w / .72 * 2., 0., 1.));
  vec3 c = (old ? vec3(.30,.275,.245) : vec3(.215,.21,.2)) * (.88 + .24 * hh(floor(vec2(y, row)))) * (1. - .28 * j); if (vU.z > .5) c = vec3(.17,.165,.155);
  c = mix(c, vec3(.13), smoothstep(${(HALF - .1).toFixed(2)} - w, ${HALF.toFixed(2)}, x) * .5);
  float r = abs(x - .7525), rail = (1. - smoothstep(.034 - w * .5, .034 + w * .5, r)) * min(1., .07 / w + .15), gr = (1. - smoothstep(.028 - w * .5, .028 + w * .5, abs(x - .69))) * min(1., .05 / w);
  c = mix(c, vec3(.03), gr); c = mix(c, vec3(.46,.47,.48), rail); diffuseColor.rgb = c; }`); };
  const o = new THREE.Mesh(g, m); o.renderOrder = -5.5; o.receiveShadow = true; o.frustumCulled = false; ctx.scene.add(o); return o;
}

export function platforms(ctx, net, mat) {   // slightly raised kerb along the track, with a tactile strip
  const b = new Build(), P = { x: 0, z: 0, i: 0 }, TOP = [.40, .37, .33], SIDE = [.5, .48, .44], TACT = [.62, .5, .2], H = .14, done = new Set();
  // Two tracks sharing one island: split it between them and give it a single row of shelters
  const tr = net.stops.filter(s => s.tram).map(st => { const { r, k } = st.calls[0], s = r.stops[k].s - 17.5, y = r.yaw(s); r.point(s, P); return { st, x: P.x, z: P.z, y }; });
  for (const a of tr) for (const o of tr) { if (a === o || a.st.name !== o.st.name || Math.cos(a.y - o.y) > -.8) continue; const dx = o.x - a.x, dz = o.z - a.z, l = dx * Math.cos(a.y) - dz * Math.sin(a.y), f = Math.abs(dx * Math.sin(a.y) + dz * Math.cos(a.y)); if (f > 34 || l * a.st.side <= 0 || Math.abs(l) > 11) continue; a.st.w = Math.max(.7, Math.min(a.st.w, (Math.abs(l) - 2.72) / 2)); a.st.isle = 1; a.st.guest = a.st.id > o.st.id; }
  for (const st of net.stops) { if (!st.tram || done.has(st.id)) continue; done.add(st.id); const { r, k } = st.calls[0], c = r.stops[k].s - 17.5, rows = []; st.shelters = [];
    for (let t = -19; t <= 19.01; t += 3.8) { const s = c + t, y = r.yaw(s), rx = Math.cos(y) * st.side, rz = -Math.sin(y) * st.side; r.point(s, P); const at = l => [P.x + rx*l, P.z + rz*l]; rows.push([at(1.36), at(1.62), at(Math.min(1.98, 1.36 + st.w)), at(1.36 + st.w), Math.abs(t) > 17 ? .01 : H]); if (Math.abs(t) < 4 && Math.abs(Math.abs(t) - 0) < .1 || (Math.abs(Math.abs(t) - 11.4) < .1 && st.w > 2.2)) { const q = at(st.isle ? 1.36 + st.w - .1 : 1.36 + st.w - 1.05); if (!st.guest && st.w > (st.isle ? 1.1 : 1.9)) st.shelters.push([q[0], q[1], st.side > 0 ? y : y + Math.PI]); } if (Math.abs(t + 15.2) < .1) st.totem = [...at(1.36 + st.w - .75), st.side > 0 ? y : y + Math.PI]; }
    for (let i = 1; i < rows.length; i++) { const [A, B] = [rows[i-1], rows[i]], v = (q, y) => [q[0], y, q[1]], up = [0, 1, 0]; for (const [k, col] of [[0, SIDE], [1, TACT], [2, TOP]]) b.quad(v(A[k], A[4]), v(B[k], B[4]), v(B[k+1], B[4]), v(A[k+1], A[4]), up, col); const n = [A[0][0]-A[3][0], 0, A[0][1]-A[3][1]], L = Math.hypot(n[0], n[2]) || 1; n[0] /= L; n[2] /= L; b.quad(v(A[0], 0), v(B[0], 0), v(B[0], B[4]), v(A[0], A[4]), n, SIDE); b.quad(v(A[3], 0), v(B[3], 0), v(B[3], B[4]), v(A[3], A[4]), [-n[0], 0, -n[2]], SIDE); } }
  const o = new THREE.Mesh(b.geometry(), mat); o.frustumCulled = false; o.receiveShadow = true; ctx.scene.add(o); return o;
}

// Wires are drawn as thin lines in 600 m cells, shown only near the viewer (from far away they are invisible anyway)
export class Wires {
  constructor(ctx, d, mat) {
    this.cells = new Map(); this.grid = new Map(); const add = (x0, z0, x1, z1, y) => { const k = `${Math.floor(x0/600)},${Math.floor(z0/600)}`; (this.cells.get(k) || this.cells.set(k, []).get(k)).push(x0, y, z0, x1, y, z1); };
    for (const [tram, ...a] of d.wires) { const p = dense(a); for (let i = 1; i < p.length; i++) { const [a, b] = [p[i-1], p[i]], L = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1, rx = -(b[1]-a[1])/L, rz = (b[0]-a[0])/L; if (!tram) for (let t = 0; t <= L; t += 20) { const x = a[0] + (b[0]-a[0]) * Math.min(1, t / L), z = a[1] + (b[1]-a[1]) * Math.min(1, t / L), k = Math.floor(x / 40) * 8192 + Math.floor(z / 40), l = this.grid.get(k); l ? l.includes(p[i]) || l.push(a, b) : this.grid.set(k, [a, b]); } for (const o of tram ? [0] : [-.3, .3]) add(a[0]+rx*o, a[1]+rz*o, b[0]+rx*o, b[1]+rz*o, WIRE[tram]); } }
    const lm = new THREE.LineBasicMaterial({ color: '#14161a', transparent: true, opacity: .8 }); this.list = []; this.up = (x, z) => ctx.geo.roadFloor?.(x, z) || 0;
    lm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vD;').replace('#include <project_vertex>', '#include <project_vertex>\nvD = -mvPosition.z;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vD;').replace('#include <opaque_fragment>', 'diffuseColor.a *= clamp(1.15 - vD / 260., 0., 1.);\n#include <opaque_fragment>'); };   // one-pixel lines would look ever thicker with distance
    for (const [k, v] of this.cells) { const [i, j] = k.split(',').map(Number), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const o = new THREE.LineSegments(g, lm); o.visible = false; ctx.scene.add(o); this.list.push([(i+.5)*600, (j+.5)*600, o]); }
    this.poles = d.poles; this.pole = new Pool(ctx.scene, linePole(), mat, 360); this.arm = new Pool(ctx.scene, bar(), mat, 520); this.x = 1e9; this.z = 0; this.pole.m.receiveShadow = true;
    for (let i = 0; i < this.poles.length; i += 6) if (this.poles[i] === 0) ctx.geo.addPost(this.poles[i+3]/10, this.poles[i+4]/10, .16);
  }
  // Closest point of any trolleybus line within r metres, running roughly along (dx, dz): { x, z, dx, dz, d } or null
  closest(x, z, r, dx, dz, o) {
    let best = r; for (let i = Math.floor((x-r)/40); i <= Math.floor((x+r)/40); i++) for (let j = Math.floor((z-r)/40); j <= Math.floor((z+r)/40); j++) { const l = this.grid.get(i*8192+j); if (l) for (let k = 0; k < l.length; k += 2) { const a = l[k], b = l[k+1], X = b[0]-a[0], Z = b[1]-a[1], L = Math.hypot(X, Z) || 1, t = ((x-a[0])*X + (z-a[1])*Z) / (L*L), u = t < 0 ? 0 : t > 1 ? 1 : t, px = a[0]+X*u, pz = a[1]+Z*u, d = Math.hypot(x-px, z-pz), c = (X*dx + Z*dz) / L; if (d >= best || Math.abs(c) < .3) continue; best = d; o.x = px; o.z = pz; o.dx = X/L*Math.sign(c); o.dz = Z/L*Math.sign(c); o.d = d; } }
    return best < r ? o : null;
  }
  update(x, z, high) {                       // called often, works only after the viewer has moved
    if (Math.hypot(x - this.x, z - this.z) < 40) return; this.x = x; this.z = z; for (const [a, b, o] of this.list) o.visible = !high && Math.abs(a - x) < 620 && Math.abs(b - z) < 620;
    const d = this.poles; this.pole.begin(); this.arm.begin();
    if (!high) for (let R = 180, r0 = 0; r0 < 420; r0 = R, R += 120) for (let i = 0; i < d.length; i += 6) { const px = d[i+3]/10, pz = d[i+4]/10, D = Math.max(Math.abs(px - x), Math.abs(pz - z)); if (D >= R || D < r0) continue; const ax = d[i+1]/10, az = d[i+2]/10, h = WIRE[d[i+5]]; const k = this.up(ax, az); if (d[i] === 0) this.pole.put(px, k, pz, 0); const over = .5 / (Math.hypot(ax - px, az - pz) || 1); this.arm.span(px, h + 1.0 + k, pz, ax + (ax - px)*over, h + .45 + k, az + (az - pz)*over, d[i] === 1 ? .035 : .06); if (D < 240) this.arm.span(ax, h + k, az, ax, h + .5 + k, az, .03); }
    this.pole.end(); this.arm.end();
  }
}

// Shelters, poles and readable signs of the stops
const LINE_COL = { Rossa: '#c8202a', Verde: '#2f8f46' };
export class Stops {
  constructor(ctx, net, mat, glass) {
    this.net = net; const sc = ctx.scene, [a, b] = busShelter(), [c, d] = tramShelter(); this.sh = new Pool(sc, a, mat, 220); this.shG = new Pool(sc, b, glass, 220, 2); this.ts = new Pool(sc, c, mat, 240); this.tsG = new Pool(sc, d, glass, 240, 2); this.po = new Pool(sc, busPole(), mat, 720); this.to = new Pool(sc, totem(), mat, 90);
    for (const p of [this.sh, this.ts, this.po, this.to]) p.m.receiveShadow = true;
    const wall = (x, z, yaw, lx, h) => { const c = Math.cos(yaw), s = Math.sin(yaw), at = l => [x + c*lx + s*l, z - s*lx + c*l]; ctx.geo.addWall(at(-h), at(h)); };
    for (const s of net.stops) {
      if (s.tram) { for (const [x, z, y] of s.shelters) { this.ts.put(x, 0, z, y); this.tsG.put(x, 0, z, y); wall(x, z, y, .8, 2.4); } if (s.totem) { this.to.put(s.totem[0], .06, s.totem[1], s.totem[2]); ctx.geo.addPost(s.totem[0], s.totem[1], .2); } continue; }
      s.built = s.room && (s.shelter || s.calls.length > 2); const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
      if (s.built) { this.sh.put(s.x, 0, s.z, s.yaw); this.shG.put(s.x, 0, s.z, s.yaw); wall(s.x, s.z, s.yaw, 1.85, 1.8); }
      s.px = s.x + c*.15 - n*2.9; s.pz = s.z - n*.15 - c*2.9; this.po.put(s.px, 0, s.pz, s.yaw); ctx.geo.addPost(s.px + c*.12, s.pz - n*.12, .06);   // the pole stands at the front door
    }
    for (const p of [this.sh, this.shG, this.ts, this.tsG, this.po, this.to]) { p.end(); p.m.computeBoundingSphere?.(); }
    // one small canvas per nearby sign, painted when the stop comes near
    this.faces = Array.from({ length: ctx.touch ? 6 : 14 }, () => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 448; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshLambertMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0 }), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([.5,-.5,-.5, -.5,-.5,-.5, -.5,.5,-.5, .5,.5,-.5, -.5,-.5,.5, .5,-.5,.5, .5,.5,.5, -.5,.5,.5], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0,0,-1,0,0,-1,0,0,-1,0,0,-1,0,0,1,0,0,1,0,0,1,0,0,1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1,0,0,1,0,1,1,0,1], 2)); g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
      const o = new THREE.Mesh(g, m); o.visible = false; sc.add(o); return { o, t, m, g: cv.getContext('2d'), s: null }; });
  }
  paint(f, s, list) {
    const g = f.g, W = 256, H = 448; g.fillStyle = '#f6f1e4'; g.fillRect(0, 0, W, H); g.fillStyle = s.tram ? '#2f8f46' : '#b8181c'; g.fillRect(0, 0, W, 86); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = '700 19px Helvetica,Arial,sans-serif'; g.fillText(s.tram ? 'TRAM · FERMATA' : 'BUS · FERMATA', 14, 20);
    const words = s.name.split(' '), rows = ['']; g.font = '700 24px Helvetica,Arial,sans-serif'; for (const w of words) { if (g.measureText(rows[rows.length-1] + w).width > W - 28) rows.push(''); rows[rows.length-1] += w + ' '; } rows.slice(0, 2).forEach((r, i) => g.fillText(r.trim(), 14, 43 + i * 26, W - 24));
    g.fillStyle = '#3a2c22'; g.font = '600 16px Helvetica,Arial,sans-serif'; g.fillText('PROSSIMI PASSAGGI', 14, 98);
    g.strokeStyle = '#d6c8b2'; g.lineWidth = 2; g.beginPath(); g.moveTo(12, 112); g.lineTo(W - 12, 112); g.stroke();
    const lines = list && list.length ? list : (s.calls || []).map(({ r }) => ({ r, eta: null }));
    let y = 128; const seen = new Set();
    for (const item of lines) { const r = item.r; if (y > H - 20) break; const key = r.line.ref + r.to + (item.eta ?? ''); if (seen.has(key)) continue; seen.add(key);
      const col = LINE_COL[r.line.ref] || '#262a30'; g.fillStyle = col; g.fillRect(10, y - 15, 54, 30); g.fillStyle = '#fff'; g.font = '700 22px Helvetica,Arial,sans-serif'; g.textAlign = 'center'; g.fillText(r.line.ref[0] === 'R' || r.line.ref[0] === 'V' ? r.line.ref[0] : r.line.ref, 37, y + 1);
      g.textAlign = 'left'; g.fillStyle = '#262a30'; g.font = '500 17px Helvetica,Arial,sans-serif'; let dest = r.to; while (g.measureText(dest).width > 118 && dest.length > 6) dest = dest.slice(0, -2); g.fillText(dest, 72, y + 1);
      if (item.eta != null) { g.textAlign = 'right'; g.fillStyle = item.eta < 45 ? '#a8432a' : '#262a30'; g.font = '700 18px Helvetica,Arial,sans-serif'; g.fillText(item.eta < 45 ? 'ora' : Math.ceil(item.eta / 60) + ' min', W - 12, y + 1); g.textAlign = 'left'; }
      y += 40; }
    if (y <= 128) { g.fillStyle = '#7a6a5b'; g.font = '500 17px Helvetica,Arial,sans-serif'; g.fillText('Nessun passaggio imminente', 14, 150); }
    f.t.needsUpdate = true; f.s = s;
  }
  update(x, z, high, night, dt = .12) {     // at most one static sign is repainted per call; arrival boards refresh once a second
    let free = null; for (const f of this.faces) { f.m.emissiveIntensity = night * .72; if (f.s && (high || Math.hypot(f.s.x - x, f.s.z - z) > 85)) { f.s.face = null; f.s = null; f.o.visible = false; } if (!f.s) free = f; }
    this.t = (this.t || 0) + dt; const refresh = this.t > 1; if (refresh) this.t = 0;
    if (!high && refresh) for (const f of this.faces) if (f.s && Math.hypot(f.s.x - x, f.s.z - z) < 48) { const list = this.arrivals ? this.arrivals(f.s).slice(0, 6).map(([eta, r]) => ({ eta, r })) : []; this.paint(f, f.s, list); }
    if (high || !free) return; let best = null, bd = 75; for (const s of this.net.stops) { if (s.face) continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } } if (!best) return;
    const list = this.arrivals ? this.arrivals(best).slice(0, 6).map(([eta, r]) => ({ eta, r })) : []; this.paint(free, best, list); best.face = free; const o = free.o; if (best.tram) { if (!best.totem) return; const [a, b, y] = best.totem, c = Math.cos(y), n = Math.sin(y); o.position.set(a + c*.3, 2.2, b - n*.3); o.rotation.y = y; o.scale.set(.74, 1.3*1.6, .12); } else { const c = Math.cos(best.yaw), n = Math.sin(best.yaw); o.position.set(best.px + c*.39, 2.48, best.pz - n*.39); o.rotation.y = best.yaw; o.scale.set(.66, 1.16, .08); } o.visible = true;
  }
}
