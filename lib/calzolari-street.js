// Via Alfredo Calzolari, the rest of the street: the generic OSM blocks along the corridor are replaced by houses
// rebuilt from the same OSM footprints and heights, with Bolognina features seen in the 2021 Street View pano and in
// the Bing aerial imagery (3-4 storey plastered houses in yellow, ochre, salmon and cream; terracotta pitched roofs;
// green/brown shutters; portoni and garage doors; a few modern white blocks near the ends). Colours, shutters and
// door positions are a plausible reconstruction, not a survey of every facade; no invented shop names.
import * as THREE from 'three';
import { builder } from './verdi-kit.js';
import { sheet } from './luoghi-kit.js';

export const STREET = [
  [608.4, -2920.6], [618.0, -2916.5], [618.5, -2916.2], [693.3, -2884.7], [759.7, -2856.6],
  [876.9, -2807.1], [879.0, -2806.2], [887.4, -2802.3], [892.2, -2800.3], [1000.0, -2755.0],
  [1002.8, -2753.8], [1008.9, -2751.0], [1014.7, -2747.9], [1045.6, -2729.8], [1051.5, -2726.5],
];
export function nearestStreet(x, z) {
  let best = { d: 1e9, x: 0, z: 0 };
  for (let i = 0; i < STREET.length - 1; i++) {
    const a = STREET[i], b = STREET[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    const px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, x: px, z: pz };
  }
  return best;
}
export const distStreet = (x, z) => nearestStreet(x, z).d;
export const inCorridor = (x, z) => distStreet(x, z) < 32;

const PALETTE = ['#d9b25f', '#d3a55b', '#d98a62', '#c9795c', '#e2c48f', '#d9b98a', '#cf7f62', '#e6d2ab', '#c98d6a', '#e0b77e', '#d4a373', '#e8dcc4'];
const MODERN = ['#e7e3d8', '#dedbd2', '#eae6dc', '#d8d4c9'];
const ROOF = '#b3674b', ROOF2 = '#a65c43';

export function makeStreetAtlas() {
  const win = (shutter, glass = '#28353d', wall = '#d9b25f') => [160, 224, null, (g, w, h) => {
    // outer frame
    g.fillStyle = '#efeae0'; g.fillRect(12, 10, w - 24, h - 20);
    g.fillStyle = glass; g.fillRect(24, 22, w - 48, h - 44);
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#ffffff55'); grd.addColorStop(.45, '#ffffff08'); grd.addColorStop(.55, '#ffffff30'); grd.addColorStop(1, '#ffffff00');
    g.fillStyle = grd; g.fillRect(24, 22, w - 48, h - 44);
    g.fillStyle = '#efeae0'; g.fillRect(w / 2 - 3, 22, 6, h - 44); g.fillRect(24, h / 2 - 3, w - 48, 6);
    if (shutter) {
      for (const [x, sw] of [[0, 22], [w - 22, 22]]) {
        g.fillStyle = shutter; g.fillRect(x, 8, sw, h - 16);
        g.fillStyle = '#00000030'; for (let y = 12; y < h - 10; y += 9) g.fillRect(x + 2, y, sw - 4, 3);
        g.fillStyle = '#ffffff22'; for (let y = 14; y < h - 10; y += 9) g.fillRect(x + 2, y, sw - 4, 1);
      }
    }
    g.strokeStyle = '#c9c2b4'; g.lineWidth = 4; g.strokeRect(12, 10, w - 24, h - 20);
  }];
  const barred = [160, 200, null, (g, w, h) => {
    g.fillStyle = '#e8e2d7'; g.fillRect(12, 10, w - 24, h - 20); g.fillStyle = '#28343b'; g.fillRect(22, 20, w - 44, h - 40);
    g.strokeStyle = '#3a3d40'; g.lineWidth = 4; for (let x = 32; x < w - 24; x += 18) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, h - 20); g.stroke(); }
    for (let y = 48; y < h - 24; y += 38) { g.beginPath(); g.moveTo(22, y); g.lineTo(w - 22, y); g.stroke(); }
    g.fillStyle = '#00000040'; g.fillRect(22, 20, w - 44, h - 40);
  }];
  const door = [176, 320, '#5a3520', (g, w, h) => {
    g.fillStyle = '#4e2d1b'; g.fillRect(10, 8, w - 20, h - 16);
    g.fillStyle = '#6a4128'; g.fillRect(18, 16, w / 2 - 22, h - 32); g.fillRect(w / 2 + 4, 16, w / 2 - 22, h - 32);
    g.strokeStyle = '#2d190e'; g.lineWidth = 4; for (const [x, y, ww, hh] of [[26, 28, w / 2 - 38, 110], [26, 152, w / 2 - 38, 130], [w / 2 + 12, 28, w / 2 - 38, 110], [w / 2 + 12, 152, w / 2 - 38, 130]]) g.strokeRect(x, y, ww, hh);
    g.fillStyle = '#1c1a17'; g.beginPath(); g.arc(w / 2 - 18, h * .55, 7, 0, 7); g.fill();
  }];
  const garage = [240, 220, '#8f8c83', (g, w, h) => {
    g.fillStyle = '#8f8c83'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h; y += 20) { g.fillStyle = '#6f6c65'; g.fillRect(0, y, w, 4); g.fillStyle = '#b6b2a8'; g.fillRect(0, y + 4, w, 2); }
    g.strokeStyle = '#55524c'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  }];
  const shutter = [240, 240, '#7d7f7c', (g, w, h) => {
    g.fillStyle = '#7d7f7c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) { g.fillStyle = '#626461'; g.fillRect(0, y + 12, w, 3); g.fillStyle = '#9a9c98'; g.fillRect(0, y, w, 2); }
    g.strokeStyle = '#565854'; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6);
  }];
  const shop = [260, 240, '#20282d', (g, w, h) => {
    g.fillStyle = '#223038'; g.fillRect(0, 0, w, h); g.fillStyle = '#e6b24a33'; g.fillRect(12, 30, w - 24, 70);
    for (const y of [116, 178]) { g.fillStyle = '#6d5238'; g.fillRect(16, y, w - 32, 5); for (let x = 24; x < w - 30; x += 34) { g.fillStyle = ['#b85c3a', '#d9b65c', '#4e7b5a', '#d8d0c0', '#8b4d68'][(x + y) % 5]; g.fillRect(x, y - 30 - (x % 17), 20, 30 + (x % 17)); } }
    g.fillStyle = '#1b1f22'; g.fillRect(0, 0, 16, h); g.fillRect(w - 16, 0, 16, h); g.fillRect(0, 0, w, 16);
    g.strokeStyle = '#2c2f32'; g.lineWidth = 7; g.beginPath(); g.moveTo(w / 2 - 6, 16); g.lineTo(w / 2 - 6, h); g.stroke();
  }];
  return sheet({
    winGreen: win('#55715a'), winBrown: win('#6b4a35'), winGrey: win('#8d8c87'), winWhite: win(null, '#2b3941'),
    winGreenD: win('#55715a', '#1e292f'), winBrownD: win('#6b4a35', '#1e292f'), winGreyD: win('#8d8c87', '#1e292f'), winWhiteD: win(null, '#1f2b31'),
    barred, door, garage, shutter, shop,
  }, 1024);
}

function ringArea(ring) { let s = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }

function roofGeometry(out, ring, H, seed) {
  // additive roof: 4-corner hipped ridge (MeshBuilder-like), otherwise a low pyramid to the centroid
  const col = new THREE.Color(seed % 2 ? ROOF : ROOF2);
  const addTri = (p0, p1, p2) => {
    let a = p0, b = p1, c = p2;
    let e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (n[1] < 0) { [b, c] = [c, b]; n = [-n[0], -n[1], -n[2]]; }
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    const k = out.pos.length / 3;
    for (const p of [a, b, c]) { out.pos.push(p[0], p[1], p[2]); out.nor.push(n[0] / l, n[1] / l, n[2] / l); out.col.push(col.r, col.g, col.b); }
    out.idx.push(k, k + 1, k + 2);
  };
  if (ring.length === 4) {
    const o = ring;
    const L = i => Math.hypot(o[(i + 1) % 4][0] - o[i][0], o[(i + 1) % 4][1] - o[i][1]);
    const s = L(0) + L(2) >= L(1) + L(3) ? 0 : 1, p = [0, 1, 2, 3].map(i => o[(i + s) % 4]);
    const len = (L(s) + L((s + 2) % 4)) / 2, wid = (L((s + 1) % 4) + L((s + 3) % 4)) / 2;
    const y = H + Math.min(wid / 2 * .36, 3.2), k = Math.min(.42, wid * .45 / len);
    const m1 = [(p[1][0] + p[2][0]) / 2, (p[1][1] + p[2][1]) / 2], m0 = [(p[3][0] + p[0][0]) / 2, (p[3][1] + p[0][1]) / 2];
    const r0 = [m0[0] + (m1[0] - m0[0]) * k, y, m0[1] + (m1[1] - m0[1]) * k], r1 = [m1[0] + (m0[0] - m1[0]) * k, y, m1[1] + (m0[1] - m1[1]) * k];
    const e = [0, 1, 2, 3].map(i => [p[i][0], H, p[i][1]]);
    addTri(e[0], e[1], r1); addTri(e[0], r1, r0);
    addTri(e[1], e[2], r1); addTri(e[2], e[3], r0); addTri(e[2], r0, r1); addTri(e[3], e[0], r0);
    return;
  }
  let cx = 0, cz = 0; for (const q of ring) { cx += q[0]; cz += q[1]; } cx /= ring.length; cz /= ring.length;
  let span = 0; for (const q of ring) span = Math.max(span, Math.hypot(q[0] - cx, q[1] - cz));
  const apex = [cx, H + Math.min(2.4, span * .38), cz];
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; addTri([a[0], H, a[1]], [b[0], H, b[1]], apex); }
}

export async function fetchCorridorBuildings() {
  const all = [];
  for (const f of ['0_-3', '1_-3']) {
    try {
      const r = await fetch(new URL(`../data/t/${f}.json`, import.meta.url).href); if (!r.ok) continue;
      const data = await r.json();
      for (const tile of Object.values(data)) for (const b of tile.b || []) {
        const ring = b.p?.[0]; if (!ring || ring.length < 3) continue;
        let cx = 0, cz = 0; for (const q of ring) { cx += q[0]; cz += q[1]; } cx /= ring.length; cz /= ring.length;
        if (!inCorridor(cx, cz) || b.k === 'roof') continue;
        // keep away from B and A (drawn in detail by the building model)
        if (Math.hypot(cx - 700.8, cz + 2865.1) < 4 || Math.hypot(cx - 695.2, cz + 2851.8) < 4) continue;
        all.push({ ...b, cx, cz });
      }
    } catch (e) { console.warn('calzolari street: tile', f, e.message); }
  }
  const seen = new Set();
  return all.filter(b => { const k = Math.round(b.cx * 2) + ',' + Math.round(b.cz * 2); if (seen.has(k)) return false; seen.add(k); return true; });
}

// Build the corridor houses. Returns { group, records, attGroup, attItems } where records are ready
// for geo.add() and attached elements (balconies) are registered separately with their wall supports.
export function buildStreetBuildings(ctx, buildings, atlas, H0) {
  const group = new THREE.Group(); group.name = 'calzolari-street';
  const b = builder(atlas);
  const attRaw = builder(atlas), attItems = [];
  let attN = 0;
  const ab = { ...attRaw, box: (...a) => { attRaw.box(...a); attN += 36; } };
  ab.record = (kind, meta, fn) => { const from = attN; fn(); const to = attN; if (to > from) attItems.push({ kind, ...meta, from, to }); };
  const records = [];
  const roof = { pos: [], nor: [], col: [], idx: [] };
  const WIN = ['winGreen', 'winBrown', 'winGrey', 'winWhite'];
  const WIN_D = ['winGreenD', 'winBrownD', 'winGreyD', 'winWhiteD'];
  let counter = 0;
  for (const bd of buildings) {
    const ring = bd.p[0];
    const area = Math.abs(ringArea(ring));
    if (area < 8) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const q of ring) { minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); minZ = Math.min(minZ, q[1]); maxZ = Math.max(maxZ, q[1]); }
    const span = Math.max(maxX - minX, maxZ - minZ);
    const hIn = Number.isFinite(bd.h) && bd.h > 3 ? bd.h : 12;
    const modern = hIn >= 17 || span > 26;
    const floors = Math.max(2, Math.min(7, Math.round((hIn - .6) / 3.0)));
    const H = floors * 3.0 + .55;
    const seed = (bd.r ?? 0) * 9973 + (bd.cx * 17 + bd.cz * 31);
    const sInt = Math.floor(Math.abs(seed));
    const wall = modern ? MODERN[sInt % MODERN.length] : PALETTE[sInt % PALETTE.length];
    const ground = modern ? '#d6d2c7' : '#c4b296';
    const trim = modern ? '#c9c4b9' : '#e3d7bf';
    const ccw = ringArea(ring) > 0;
    const record = { p: [ring], h: H, k: 'house', st: modern ? 2 : 1, w: ['0'.repeat(ring.length)] };
    records.push(record);
    // walls + openings
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz);
      if (L < .5) continue;
      const tx = dx / L, tz = dz / L, ox = (ccw ? 1 : -1) * tz, oz = (ccw ? -1 : 1) * tx;    // outward normal
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      const ry = Math.atan2(ox, oz);
      // wall box (height H, thickness .24)
      b.box(L, H, .24, mx, H / 2, mz, wall, ry);
      // plinth
      b.box(L + .02, 1.0, .27, mx, .5, mz, ground, ry);
      // string course above the ground floor
      b.box(L + .04, .12, .3, mx + ox * .01, 3.08, mz + oz * .01, trim, ry);
      // cornice at the eaves
      b.box(L + .2, .2, .45, mx + ox * .08, H - .1, mz + oz * .08, trim, ry);
      // determine if this edge faces the street
      const near = nearestStreet(mx, mz);
      const toS = [near.x - mx, near.z - mz], tl = Math.hypot(toS[0], toS[1]) || 1;
      const streetFace = near.d < 19 && (toS[0] * ox + toS[1] * oz) / tl > .35;
      const local = (t, d = 0, y = 0) => [a[0] + tx * t + ox * d, y, a[1] + tz * t + oz * d];
      const faceRy = Math.atan2(ox, oz);
      // upper floors: windows
      const bays = Math.max(1, Math.floor(L / 2.7));
      const bayW = L / bays;
      for (let f = 0; f < floors; f++) {
        const y0 = f * 3.0;
        if (f === 0) {
          if (!streetFace) continue;
          // ground floor: doors/shop windows/garage according to the building and bay
          for (let k = 0; k < bays; k++) {
            const t = bayW * (k + .5);
            const r = (sInt + k * 7 + f * 3) % 11;
            if (k === 0 && r < 7) {
              const [px, py, pz] = local(t, .135, 1.32);
              b.card(hIn > 14 && modern ? 'shop' : 'door', 1.35, 2.45, px, py, pz, faceRy);
            } else if (k === 1 && r < 5) {
              const [px, py, pz] = local(t, .135, 1.18);
              b.card('garage', 2.3, 2.2, px, py, pz, faceRy);
            } else if (k === 0 && r >= 8) {
              const [px, py, pz] = local(t, .135, 1.18);
              b.card('shutter', 2.2, 2.25, px, py, pz, faceRy);
            } else {
              const [px, py, pz] = local(t, .135, 1.95);
              b.card('barred', .86, 1.1, px, py, pz, faceRy);
            }
          }
          continue;
        }
        // balcony on some windows of the street face
        for (let k = 0; k < bays; k++) {
          const t = bayW * (k + .5);
          const variant = (sInt + k * 3 + f * 5) % 4;
          const card = modern ? (variant % 2 ? 'winWhite' : 'winGrey') : (variant % 3 === 0 ? WIN[(sInt + k) % 4] : WIN_D[(sInt + k) % 4]);
          const wh = modern ? 1.45 : 1.42, wy = y0 + 1.95;
          const [px, py, pz] = local(t, .135, wy);
          b.card(card, .98, wh, px, py, pz, faceRy);
          // sill
          b.box(.14 + 1.08, .07, .18, px + ox * .03, y0 + 1.2, pz + oz * .03, trim, ry);
          // balcony
          const wantBalcony = streetFace && !modern && ((sInt + k * 5 + f * 7) % 5 === 0) && f <= Math.min(4, floors - 2);
          if (wantBalcony) {
            const [bx, by, bz] = local(t, .52, y0 + .92);
            ab.record('balcony', { rec: record, edge: i, t0: t - .84, t1: t + .84, y0: y0 + .82, y1: y0 + 1.95 }, () => {
              ab.box(1.65, .14, .82, bx, by, bz, '#c7bfb2', ry);
              ab.box(1.65, .06, .88, bx + ox * .02, y0 + 1.9, bz + oz * .02, '#4c4f52', ry);
              for (const s of [-1, 1]) ab.box(.05, .95, .82, bx + tx * s * .8, y0 + 1.43, bz + tz * s * .8, '#4c4f52', ry);
              ab.box(.05, .95, .86, bx + ox * .41, y0 + 1.43, bz + oz * .41, '#4c4f52', ry);
              for (let j = -3; j <= 3; j++) ab.box(.025, .88, .025, bx + tx * j * .24 + ox * .41, y0 + 1.43, bz + tz * j * .24 + oz * .41, '#4c4f52');
            });
          }
        }
      }
    }
    roofGeometry(roof, ring, H, sInt);
    counter++;
  }
  b.finish(group, -4096, null);
  const attGroup = new THREE.Group(); attGroup.name = 'calzolari-street-attached'; group.add(attGroup);
  ab.finish(attGroup, -4096, null);
  attGroup.traverse(o => { if (o.isMesh) o.userData.calzolariAttached = true; });
  group.traverse(o => { if (o.isMesh && o.material?.type === 'MeshStandardMaterial') { o.castShadow = true; o.receiveShadow = true; } });
  // one merged roof mesh
  if (roof.pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(roof.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(roof.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(roof.col, 3));
    g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(roof.pos.length / 3), 1));
    g.setIndex(roof.idx);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }));
    m.castShadow = true; m.receiveShadow = true; m.name = 'calzolari-roofs';
    group.add(m);
  }
  return { group, records, attGroup, attItems };
}
