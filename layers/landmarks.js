import * as THREE from 'three';
import { MeshBuilder } from '../lib/meshbuilder.js';
import { runPlaces } from '../lib/places.js';
import stefano from '../lib/places-stefano.js';
import maggiore from '../lib/places-maggiore.js';
import ravegnana from '../lib/places-ravegnana.js';
import ordini from '../lib/places-ordini.js';
import chiese from '../lib/places-chiese.js';
import university from '../lib/places-verdi.js';
import scaravilli from '../lib/places-scaravilli.js';
import cuore from '../lib/places-cuore.js';
import montagnola from '../lib/places-montagnola.js';
const PLACES = [...maggiore, ...ravegnana, ...ordini, ...chiese, ...stefano, ...university, ...scaravilli, ...cuore, ...montagnola];

const PETRONIO = { 149041143: 44, 149041079: 28, 149041229: 28, 149041238: 19, 149040971: 19, 149040819: 19, 149040735: 25, 149041112: 5, 149041115: 5, 954540942: 60 };
const C = h => new THREE.Color(h);
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

export async function add(ctx) {
  const { scene, data, geo, uniforms } = ctx, byId = new Map(data.buildings.map(b => [b.id, b]));
  // Each monument stands level as one piece: every vertex carries the same anchor (see aAnchor in lib/meshbuilder.js)
  const shade = o => { o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); scene.add(o); return o; }, groups = [];
  const anchor = (o, x, z) => { groups.push([o, x, z]); return o; };
  const at = (g, x, y, z, m, parent, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; parent.add(o); return o; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const stone = lam('#c9b79c'), marble = lam('#eadfce'), pink = lam('#c98f7e'), dark = lam('#17130f'), brickM = lam('#b07a5b'), rose = lam('#d9b3a4');
  const lit = lam('#120f0c', { emissive: '#ff9a45', emissiveIntensity: 0 });

  // The two towers and their rocchetta live in lib/places-ravegnana.js, Neptune in lib/places-maggiore.js
  // ---- Clock of Palazzo d'Accursio, on the tower side that faces the square; it shows the time of the map
  let clock = null;
  { const f = new THREE.Group(); f.position.set(-59.85, 18, 18.3); f.scale.setScalar(.78); f.rotation.y = Math.atan2(.972, .234); anchor(shade(f), -63.6, 17.2);
    const disc = (r, d, z, m) => at(new THREE.CylinderGeometry(r, r, d, 40).rotateX(Math.PI / 2), 0, 0, z, m, f), face = lam('#efe6d2', { emissive: '#ffe2a8', emissiveIntensity: 0 }), navy = lam('#2c3d5c');
    at(box(5.2, 5.2, .3), 0, 0, .1, stone, f); disc(2.25, .3, .2, navy); disc(1.95, .3, .26, face); disc(.18, .3, .4, dark);
    for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, o = at(box(i % 3 ? .1 : .2, i % 3 ? .3 : .45, .1), Math.sin(t) * 1.62, Math.cos(t) * 1.62, .43, dark, f); o.rotation.z = -t; }
    const hand = (w, l, z) => at(box(w, l, .06).translate(0, l / 2 - .2, 0), 0, 0, z, dark, f), hour = hand(.18, 1.25, .5), minute = hand(.11, 1.75, .56); hour.userData.live = minute.userData.live = true;
    clock = () => { const t = ctx.time || 0; hour.rotation.z = -t / 12 * Math.PI * 2; minute.rotation.z = -(t % 1) * Math.PI * 2; face.emissiveIntensity = uniforms.uNight.value * .8; }; }

  // ---- Stadio Renato Dall'Ara: a low open bowl with a red and blue tiered stand, roof ring and floodlights
  { const b = byId.get(1694317); if (b) {
      const outer = b.p[0], inner = b.p[1] || null, mx = (inner || outer).reduce((s, p) => s + p[0], 0) / (inner || outer).length, mz = (inner || outer).reduce((s, p) => s + p[1], 0) / (inner || outer).length;
      const ray = (ring, a) => { const dx = Math.cos(a), dz = Math.sin(a); let best = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const t = ((p[0] - mx) * ez - (p[1] - mz) * ex) / den, u = ((p[0] - mx) * dz - (p[1] - mz) * dx) / den; if (t > 0 && u >= 0 && u <= 1 && t > best) best = t; } return best || 1; };
      const N = 96, ang = i => i / N * Math.PI * 2, ro = [], ri = []; for (let i = 0; i < N; i++) { ro.push(ray(outer, ang(i))); ri.push(inner ? ray(inner, ang(i)) : ro[i] * .42); }
      const g = new THREE.Group(), mats = new Map(), M = c => { let m = mats.get(c); if (!m) mats.set(c, m = new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide })); return m; };
      const strip = (r0, y0, r1, y1, c) => { const pos = [], idx = []; for (let i = 0; i <= N; i++) { const j = i % N, a = ang(i); pos.push(mx + Math.cos(a) * r0[j], y0, mz + Math.sin(a) * r0[j], mx + Math.cos(a) * r1[j], y1, mz + Math.sin(a) * r1[j]); } for (let i = 0; i < N; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, M(c))); };
      const riS = ri.map(v => v * 1.035), roS = ro.map(v => v * .985);
      const tier = (f0, y0, f1, y1, c) => { const A = riS.map((v, i) => v + (roS[i] - v) * f0), B = riS.map((v, i) => v + (roS[i] - v) * f1); strip(A, y0, B, y1, c); };
      tier(0, 2.6, .24, 8.2, '#34527a'); tier(.24, 8.2, .34, 9.1, '#bdb6aa'); tier(.34, 9.1, 1, 22.8, '#a83a2e'); tier(1, 22.8, 1.006, 24.2, '#8d3128');
      strip(ro.map(v => v * 1.005), 0, ro.map(v => v * 1.005), 2.2, '#9a8d7e');
      strip(ro.map(v => v * 1.005), 2.2, ro.map(v => v * 1.005), 17.5, '#b8795d');
      strip(ro.map(v => v * 1.01), 17.5, ro.map(v => v * 1.02), 22.5, '#d4c6b3');
      strip(ro.map(v => v * 1.02), 22.5, ro.map(v => v * 1.055), 25.2, '#e2dcd2');
      for (let i = 0; i < N; i += 3) { const a = ang(i), r = ro[i] * 1.018, x = mx + Math.cos(a) * r, z = mz + Math.sin(a) * r; const p = at(new THREE.BoxGeometry(1.15, 17.2, 1.15), x, 10.9, z, brickM, g); p.rotation.y = -a; }
      const mid = riS.map((v, i) => (v + roS[i]) * .5);
      strip(ro.map(v => v * 1.05), 25.2, mid.map(v => v * .99), 25.2, '#dbd7cf');
      { const pos = [mx, 1.55, mz], idx = []; for (let i = 0; i < N; i++) { const a = ang(i), r = ri[i] * 1.03; pos.push(mx + Math.cos(a) * r, 1.55, mz + Math.sin(a) * r); } for (let i = 0; i < N; i++) idx.push(0, 1 + i, 1 + (i + 1) % N); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, M('#3f7a3a'))); }
      { const ring = inner || outer, xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), w = x1 - x0, l = z1 - z0, y = 1.75, white = lam('#e9e6dc');
        if (w < l) { at(box(w * .36, .08, .35), x0 + w * .68, y, z0 + l * .2, white, g); at(box(w * .36, .08, .35), x0 + w * .32, y, z1 - l * .2, white, g); at(box(.3, .08, l), (x0 + x1) / 2, y, (z0 + z1) / 2, white, g); } else { at(box(.3, .08, l), x0 + w * .2, y, (z0 + z1) / 2, white, g); at(box(.3, .08, l), x1 - w * .2, y, (z0 + z1) / 2, white, g); at(box(w, .08, .3), (x0 + x1) / 2, y, (z0 + z1) / 2, white, g); }
      }
      for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, r = ro[Math.round((k * N / 4 + N / 8)) % N] * 1.16, x = mx + Math.cos(a) * r, z = mz + Math.sin(a) * r; const pole = at(box(.7, 34, .7), x, 17, z, lam('#b9b6ad'), g); pole.rotation.y = -a; const lamp = at(box(4.2, 1.6, .6), x - Math.cos(a) * .6, 34.5, z - Math.sin(a) * .6, lam('#efe9d8'), g); lamp.rotation.y = -a; }
      anchor(shade(g), mx, mz);
  } }

  // ---- Autostazione di Bologna: the low bus station by the railway, main glass entrance on the station side
  { const b = byId.get(19201185); if (b) {
      const ring = b.p[0], n = ring.length, cx = ring.reduce((s, p) => s + p[0], 0) / n, cz = ring.reduce((s, p) => s + p[1], 0) / n, HT = 10.2;
      const area = ring.reduce((s, p, i) => { const q = ring[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, sgn = area > 0 ? 1 : -1;
      const inside = (x, z) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const a = ring[i], q = ring[j]; if ((a[1] > z) !== (q[1] > z) && x < (q[0] - a[0]) * (z - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
      const g = new THREE.Group(), mats = new Map(), M = c => { let m = mats.get(c); if (!m) mats.set(c, m = new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide })); return m; };
      const polyMesh = (tris, c) => { const pos = [], idx = []; for (let i = 0; i < tris.length; i += 4) { const k = pos.length / 3; for (let j = 0; j < 4; j++) { const v = tris[i + j]; pos.push(v[0], v[1], v[2]); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, M(c))); };
      // walls around the curved plan, a base course, a long ribbon of upper windows and a flat roof
      const walls = [], base = [], strip = [], out = ring.map((p, i) => { const q = ring[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1; let nx = sgn * dz / L, nz = -sgn * dx / L; if (inside(p[0] + nx * .3, p[1] + nz * .3)) { nx = -nx; nz = -nz; } return [nx, nz]; });
      for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n], [nx, nz] = out[i];
        walls.push([p[0], 1.1, p[1]], [q[0], 1.1, q[1]], [q[0], HT, q[1]], [p[0], HT, p[1]]);
        base.push([p[0] + nx * .04, 0, p[1] + nz * .04], [q[0] + nx * .04, 0, q[1] + nz * .04], [q[0] + nx * .04, 1.1, q[1] + nz * .04], [p[0] + nx * .04, 1.1, p[1] + nz * .04]);
        strip.push([p[0] + nx * .06, 4.1, p[1] + nz * .06], [q[0] + nx * .06, 4.1, q[1] + nz * .06], [q[0] + nx * .06, 7.2, q[1] + nz * .06], [p[0] + nx * .06, 7.2, p[1] + nz * .06]); }
      polyMesh(walls, '#cdbb9f'); polyMesh(base, '#9d8f7d'); polyMesh(strip, '#56686f');
      { const sh = new THREE.Shape(ring.map(p => new THREE.Vector2(p[0], -p[1]))); const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2); const roof = new THREE.Mesh(geo, M('#8d8880')); roof.position.y = HT; g.add(roof); }
      // the main entrance is on the facade that looks at the railway station
      const S = [-20, -1340]; let fe = null, best = -1e9;
      for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz); if (L < 8) continue; const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, [nx, nz] = out[i], to = Math.hypot(S[0] - mx, S[1] - mz), dot = ((S[0] - mx) * nx + (S[1] - mz) * nz) / to; if (dot > best) { best = dot; fe = { p, q, L, mx, mz, nx, nz, ux: nz, uz: -nx }; } }
      const P = (m, u, y, w) => [m.mx + m.ux * u + m.nx * w, y, m.mz + m.uz * u + m.nz * w], ry = Math.atan2(-fe.uz, fe.ux);
      const Wg = Math.min(fe.L * .68, 27), Hg = 6.6, glass = lam('#3f5159'), frame = lam('#d9d2c3'), cream = lam('#e8decb');
      // recessed glazed hall, door, stone portal
      at(box(Wg, Hg, .14), ...P(fe, 0, Hg / 2 + .55, .08), glass, g).rotation.y = ry;
      for (let u = -Wg / 2; u <= Wg / 2 + .01; u += Wg / 10) at(box(.22, Hg, .24), ...P(fe, u, Hg / 2 + .55, .14), frame, g).rotation.y = ry;
      for (const y of [.55, 2.6, 4.9, 7.15]) at(box(Wg + .3, .24, .26), ...P(fe, 0, y, .14), frame, g).rotation.y = ry;
      at(box(4.6, 3.9, .22), ...P(fe, 0, 2.5, .24), lam('#273237'), g).rotation.y = ry;
      at(box(.18, 2.1, .3), ...P(fe, -.85, 1.6, .27), frame, g).rotation.y = ry; at(box(.18, 2.1, .3), ...P(fe, .85, 1.6, .27), frame, g).rotation.y = ry;
      at(box(6.2, .42, .36), ...P(fe, 0, 4.75, .18), lam('#9a3b2c'), g).rotation.y = ry;
      // cantilevered canopy over the doors, on slim steel posts, with the name board above it
      at(box(Wg + 3.4, .38, 5.4), ...P(fe, 0, 5.55, 2.65), cream, g).rotation.y = ry;
      at(box(Wg + 3.4, .3, .2), ...P(fe, 0, 5.83, 5.3), lam('#b54a32'), g).rotation.y = ry;
      for (const u of [-Wg * .46, -Wg * .2, Wg * .2, Wg * .46]) { const c = at(box(.28, 5.4, .28), ...P(fe, u, 2.7, 4.9), lam('#8d8f8e'), g); }
      { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const c2 = cv.getContext('2d'); c2.fillStyle = '#efe5d2'; c2.fillRect(0, 0, 1024, 128); c2.strokeStyle = '#a8432a'; c2.lineWidth = 8; c2.strokeRect(8, 8, 1008, 112); c2.fillStyle = '#7f2b1f'; c2.font = '700 84px Helvetica,Arial,sans-serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText('AUTOSTAZIONE', 512, 68); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(15, Wg * .68), Math.min(15, Wg * .68) * 128 / 1024), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })); sign.position.set(...P(fe, 0, 8.25, .34)); sign.rotation.y = Math.atan2(fe.nx, fe.nz); sign.userData.live = true; g.add(sign); }
      anchor(shade(g), cx, cz);
  } }

  // ---- Cinema Modernissimo: historic cinema entrance in Piazza Re Enzo, with a lit marquee, sign and poster cases
  { const c = [79.1, -76.8], nx = -.72, nz = -.69, ux = nz, uz = -nx, ry = Math.atan2(nx, nz), g = new THREE.Group();
    const P = (u, y, w) => [c[0] + ux * u + nx * w, y, c[1] + uz * u + nz * w], put = (w, h, d, u, y, z, mat) => { const m = at(box(w, h, d), ...P(u, y, z), mat, g); m.rotation.y = ry; return m; };
    const burg = lam('#32191c'), gold = lam('#c9a46a'), cream = lam('#ead9b8'), glow = lam('#ffd89a', { emissive: '#ffbf72', emissiveIntensity: .45 });
    put(5.6, 4.35, .26, 0, 2.18, .14, burg);
    for (const u of [-2.55, 2.55]) { put(.32, 4.0, .42, u, 2.0, .28, gold); put(.12, 3.4, .44, u * .86, 1.75, .3, cream); }
    put(5.9, .46, .78, 0, 4.05, .42, gold); put(5.3, .18, .62, 0, 3.82, .42, cream);
    // doorway with warm light from the foyer, framed by two brass columns and a red velvet band
    put(2.55, 2.95, .16, 0, 1.48, .3, lam('#2a1716')); put(2.15, 2.55, .1, 0, 1.28, .38, lam('#5f3526', { emissive: '#ff9f55', emissiveIntensity: .28 }));
    for (const u of [-1.32, 1.32]) put(.16, 2.95, .3, u, 1.48, .38, gold); put(2.8, .18, .34, 0, 2.92, .38, lam('#8f2d26'));
    put(3.6, .12, .7, 0, .06, .75, stone); put(3.0, .12, .5, 0, .18, .55, stone); put(2.4, .12, .35, 0, .3, .42, stone);
    // canopy over the entrance with a row of small bulbs
    put(5.3, .22, 1.5, 0, 3.12, .95, burg); put(5.45, .12, 1.62, 0, 3.26, .96, gold);
    for (let i = -5; i <= 5; i++) put(.09, .11, .09, i * .48, 2.98, 1.6, glow);
    // sign band above the canopy
    { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 160; const x = cv.getContext('2d'); x.fillStyle = '#1c1213'; x.fillRect(0, 0, 1024, 160); x.strokeStyle = '#c9a46a'; x.lineWidth = 10; x.strokeRect(8, 8, 1008, 144);
      x.fillStyle = '#f7e3b8'; x.font = '700 78px Georgia,"Times New Roman",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CINEMA MODERNISSIMO', 512, 72); x.fillStyle = '#d55338'; x.font = '600 25px Georgia,serif'; x.fillText('B I L O G N A', 512, 130);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.1, .8), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); sign.position.set(...P(0, 3.55, 1.26)); sign.rotation.y = ry; sign.userData.live = true; g.add(sign); }
    // illuminated poster cases on both sides
    const posters = [['RITORNO AL CINEMA', '#7a2a24', '#d6a15a'], ['CLASSICI RESTAURATI', '#213d5c', '#e5c07b']];
    posters.forEach(([title, bg, fg], i) => { const u = i ? 1.9 : -1.9; put(1.0, 1.45, .12, u, 1.83, .38, gold); put(.86, 1.28, .08, u, 1.83, .45, lam('#1f1718'));
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 384; const x = cv.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, bg); gr.addColorStop(1, '#140f10'); x.fillStyle = gr; x.fillRect(0, 0, 256, 384); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(10, 10, 236, 364); x.fillStyle = fg; x.font = '700 34px Georgia,serif'; x.textAlign = 'center'; title.split(' ').forEach((w, k) => x.fillText(w, 128, 170 + k * 42)); x.font = '600 20px Georgia,serif'; x.fillText('CINETECA DI BOLOGNA', 128, 340, 210);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const pl = new THREE.Mesh(new THREE.PlaneGeometry(.76, 1.16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); pl.position.set(...P(u, 1.83, .5)); pl.rotation.y = ry; pl.userData.live = true; g.add(pl); });
    anchor(shade(g), c[0], c[1]);
  }

  // Everything that never moves becomes one mesh per material: hundreds of small boxes would each cost a draw call
  for (const [o] of groups) { o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(), by = new Map();
    o.traverse(m => { if (m.isMesh && !m.userData.live && m.material !== ctx.facade) (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m); });
    for (const [mat, l] of by) { const pos = [], nor = []; for (const m of l) { const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(inv.clone().multiply(m.matrixWorld)); for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); m.parent.remove(m); m.geometry.dispose(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.add(new THREE.Mesh(g, mat)); } }
  for (const [o, x, z] of groups) o.traverse(m => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const n = m.geometry.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = x; a[i * 2 + 1] = z; } m.geometry.setAttribute('aAnchor', new THREE.BufferAttribute(a, 2)); });

  const updatePlaces = runPlaces(ctx, PLACES, byId);
  return (dt) => { lit.emissiveIntensity = uniforms.uNight.value * .45; clock(); updatePlaces(dt); };
}
