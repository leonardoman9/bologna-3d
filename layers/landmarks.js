import * as THREE from 'three';
import { MeshBuilder } from '../lib/meshbuilder.js';
import { cachedMaterial } from '../lib/mat-cache.js';
import { runPlaces } from '../lib/places.js';
import { frontQueue, footprintWalls } from '../lib/breach-fronts.js';
import stefano from '../lib/places-stefano.js';
import maggiore from '../lib/places-maggiore.js';
import ravegnana from '../lib/places-ravegnana.js';
import ordini from '../lib/places-ordini.js';
import chiese from '../lib/places-chiese.js';
import university from '../lib/places-verdi.js';
import scaravilli from '../lib/places-scaravilli.js';
import cuore from '../lib/places-cuore.js';
import montagnola from '../lib/places-montagnola.js';
import galliera from '../lib/places-galliera.js';
import vie from '../lib/places-vie.js';
const PLACES = [...maggiore, ...ravegnana, ...ordini, ...chiese, ...stefano, ...university, ...scaravilli, ...cuore, ...montagnola, ...galliera, ...vie];

const PETRONIO = { 149041143: 44, 149041079: 28, 149041229: 28, 149041238: 19, 149040971: 19, 149040819: 19, 149040735: 25, 149041112: 5, 149041115: 5, 954540942: 60 };
const C = h => new THREE.Color(h);
const lam = (c, o = {}) => cachedMaterial('landmark:' + c + ':' + JSON.stringify(o, Object.keys(o).sort()), () => new THREE.MeshLambertMaterial({ color: c, ...o }));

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


  // Everything that never moves becomes one mesh per material: hundreds of small boxes would each cost a draw call
  for (const [o] of groups) { o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(), by = new Map();
    o.traverse(m => { if (m.isMesh && !m.userData.live && m.material !== ctx.facade) (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m); });
    for (const [mat, l] of by) { const pos = [], nor = []; for (const m of l) { const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(inv.clone().multiply(m.matrixWorld)); for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); m.parent.remove(m); m.geometry.dispose(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.add(new THREE.Mesh(g, mat)); } }
  for (const [o, x, z] of groups) o.traverse(m => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const n = m.geometry.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = x; a[i * 2 + 1] = z; } m.geometry.setAttribute('aAnchor', new THREE.BufferAttribute(a, 2)); });

  const updatePlaces = runPlaces(ctx, PLACES, byId);
  // The stone of the places breaks with the walls it stands on (lib/breach-fronts.js). Places built at real heights
  // (p.abs, p.level) measure y from another zero than the walls of the map and are left out.
  const stonework = frontQueue(ctx), buildings = [...byId.values()], done = new Map();
  const follow = () => {
    for (const it of ctx.placeItems) {
      let q = done.get(it); if (q ? q.near === it.near : !it.near) continue;
      if (!q) done.set(it, q = { near: null, job: null, walls: it.p.abs || it.p.level !== undefined ? [] : footprintWalls(buildings, it.x, it.z, it.r) });
      stonework.drop(q.job); q.near = it.near;
      q.job = it.near ? stonework.add(it.near.children.filter(m => m.isMesh && !m.renderOrder), q.walls) : null;
    }
    stonework.step();
  };
  return (dt) => { lit.emissiveIntensity = uniforms.uNight.value * .45; clock(); updatePlaces(dt); follow(); };
}
