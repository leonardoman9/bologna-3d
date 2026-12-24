// Autostazione di Bologna, Piazza XX Settembre: the 1967 building with its hall, the coach yard with its three
// canopies and 23 bays, coaches that come and go, departure boards and waiting travellers.
// Plan (from OpenStreetMap) in lib/autostazione-plan.js; models in lib/autostazione-{model,yard,coach,art}.js.
import { sitting } from '../lib/sit.js';
import * as THREE from 'three';
import { Kit, Ground, placeMaterial, groundMaterial } from '../lib/places-kit.js';
import { at, local, W, D, REC, CEIL, Y0, SHOPS, DOORS_W, DOORS_E, BAR, BAYS, AXIS, bay, along, onTerrace, roadway, SOUTH, CENTRAL, NORTH, zAt, ROOFS } from '../lib/autostazione-plan.js';
import { exterior, pavilion, interior, building, furniture } from '../lib/autostazione-model.js';
import * as yard from '../lib/autostazione-yard.js';
import { loopPath, bayCurve, REST, LIVERY } from '../lib/autostazione-coach.js';
import { Breakables } from '../lib/autostazione-poles.js';
import { registerProp } from '../lib/indoor.js';
import { T, ON } from '../lib/vehicles.js';
import * as art from '../lib/autostazione-art.js';

const LANDMARK = 19201185;
const PARKED = [2, 6, 9, 12, 18, 21];
const HOARDINGS = [[41, 51], [54.5, 63]];
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);            // a person or vehicle at yaw 0 faces -z

// ---- take out of the map what this layer draws itself: the generic canopy slabs, and furniture and trees on the yard
function replace(ctx) {
  const ours = (x, z, tol) => ROOFS.some(([a, b]) => Math.abs(a - x) < tol && Math.abs(b - z) < tol);
  const mid = p => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [(x0 + x1)/2, (z0 + z1)/2]; };
  const previous = ctx.sift;
  ctx.sift = (name, d) => {
    if (previous) d = previous(name, d);
    if (name.startsWith('t/')) for (const v of Object.values(d)) {
      v.b = v.b.filter(b => !(b.k === 'roof' && ours(...mid(b.p[0]), 1.5)));
      if (v.t) { const t = []; for (let i = 0; i < v.t.length; i += 2) if (!onTerrace(v.t[i], v.t[i+1])) t.push(v.t[i], v.t[i+1]); v.t = t; }
    } else if (name === 'far') for (const [k, v] of Object.entries(d)) { const [i, j] = k.split(',').map(n => n*500); v.b = v.b.filter(b => { const p = []; for (let q = 3; q < b.length; q += 2) p.push([b[q]/10 + i, b[q+1]/10 + j]); return !ours(...mid(p), 4); }); }
    else if (name.startsWith('props/') && d) for (const [k, v] of Object.entries(d)) {
      if (!k.includes(',')) continue; const [i, j] = k.split(',').map(n => n*500);
      for (const [type, a] of Object.entries(v.p || {})) { const keep = []; for (let q = 0; q < a.length; q += 4) if (!onTerrace(a[q]/100 + i, a[q+1]/100 + j)) keep.push(a[q], a[q+1], a[q+2], a[q+3]); v.p[type] = keep; }
      if (v.m) { const keep = []; for (let q = 0; q < v.m.length; q += 6) if (!onTerrace((v.m[q+2] + v.m[q+4])/200 + i, (v.m[q+3] + v.m[q+5])/200 + j)) keep.push(...v.m.slice(q, q + 6)); v.m = keep; }
    } else if (name === 'lamps') { const keep = []; for (let q = 0; q < d.lamps.length; q += 7) if (!onTerrace(d.lamps[q+1]/10, d.lamps[q+2]/10)) keep.push(...d.lamps.slice(q, q + 7)); d = { ...d, lamps: keep }; }
    return d;
  };
}

// ---- what stops people, and what keeps the rain off
function solids(geo, ctx) {
  // the generic block of the map stood on the whole footprint: forget it
  for (const grid of [geo.solid, geo.walls, geo.fronts]) for (const [k, list] of grid.m) grid.m.set(k, list.filter(e => e.id !== LANDMARK && e.building?.id !== LANDMARK));
  // the open canopies: the chase camera of a vehicle under one stays below it (lib/driving.js)
  const canopies = [], under = (x, z, ring) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if (az > z !== bz > z && x < ax + (bx - ax)*(z - az)/(bz - az)) odd = !odd; } return odd; };
  ctx.lowRoof = (x, z) => canopies.find(c => under(x, z, c.ring))?.h || 0;
  const roof = (ring, h, hall) => { const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]); if (h < 5) canopies.push({ ring, h });
    geo.solid.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), { p: [ring], h, k: 'house', r: .5, st: 0, w: [ring.map(() => '0').join('')], gf: { g: [], q: hall ? [[ring]] : [], f: [], o: [], i: [], d: 0 } }); };
  roof([at(0, 0), at(W, 0), at(W, D), at(0, D)], 10, true);
  roof([at(0, D), at(6, D), at(6, 63.5), at(0, 63.5)], 5.6);
  { const [x0, x1] = yard.SOUTH_X, f = [], b = []; for (let x = x0; x <= x1; x += 12.3) { f.push([x, zAt(SOUTH.front, x)]); b.unshift([x, zAt(SOUTH.back, x)]); } roof([...f, [x1, zAt(SOUTH.front, x1)], [x1, zAt(SOUTH.back, x1)], ...b], 4.6); }
  roof(CENTRAL, 4);
  roof([...NORTH.front, ...NORTH.back.slice().reverse()], 3.9);
  // walls of the building, in (u, d), with the doorways left open
  const wall = (u0, d0, u1, d1) => geo.addWall(at(u0, d0), at(u1, d1));
  const run = (d, gaps) => { let u = 0; for (const [c, w] of gaps.slice().sort((a, b) => a[0] - b[0])) { if (c - w/2 > u) wall(u, d, c - w/2, d); u = c + w/2; } if (W > u) wall(u, d, W, d); };
  for (const d of [REC, REC + .25]) run(d, DOORS_W.map(u => [u, 2.2]));
  for (const d of [D - .25, D]) run(d, DOORS_E);
  for (const [list, d] of [[DOORS_W.map(u => [u, 2.2]), REC], [DOORS_E, D - .25]]) for (const [u, w] of list) for (const s of [-w/2, w/2]) wall(u + s, d, u + s, d + .25);
  for (const u of [0, .25, W - .25, W]) wall(u, REC, u, D);
  for (const s of SHOPS) { const n = s.face[0] === '+' ? .02 : -.02; if (s.face[1] === 'u') { const u = (s.face === '+u' ? s.u1 : s.u0) + n; wall(u, s.d0, u, s.d1); } else { const d = (s.face === '+d' ? s.d1 : s.d0) + n; wall(s.u0, d, s.u1, d); } }
  for (const [a, b, c, e] of [[49.2, REC, 49.2, BAR.door[0]], [49.2, BAR.door[1], 49.2, 36.45], [49.2, 36.45, 49.2, D - .25], [8.2, 36.4, 10, 36.4], [8.2, 36.4, 8.2, D - .25], [17.3, 36.45, 17.3, D - .25], [40.9, 36.45, 40.9, D - .25], [43, 36.45, 43, D - .25], [33.75, REC, 33.75, 16.4],
    [10.05, 23.1, 10.05, 36.4], [6.1, 23.1, 10.05, 23.1], [BAR.u0, BAR.d0, BAR.u1, BAR.d0], [BAR.u1, BAR.d0, BAR.u1, BAR.d1], [BAR.u0, BAR.d1, BAR.u1, BAR.d1],
    [54.45, 15.8, 54.45, 27.2], [54.45, 15.8, 58.9, 15.8], [54.45, 27.2, 58.9, 27.2]]) wall(a, b, c, e);
  const P = (u, d, r) => geo.addPost(...at(u, d), r);
  for (const u of [.35, 10.3, 18.6, 26.9, 35.2, 45.6, 53.9, W - .35]) P(u, 1.1, .2);
  for (const [u, d] of [[17, 33.6], [30, 33.6], [44, 33.6], [17, 26], [30, 26], [44, 26]]) P(u, d, .22);
  // outside: the stair, the pavilion, racks, bollards
  wall(52.8, D + 1.5, 62.6, D + 1.5); wall(62.6, D, 62.6, D + 1.5); wall(52.8, D, 52.8, D + 1.5);
  wall(0, D, 0, 63.5); wall(6, D, 6, 63.5); wall(0, 63.5, 6, 63.5);
  for (const [x, z] of yard.northColumns) geo.addPost(x, z, .22);
  const back = [[298.9, -1173], ...NORTH.back.slice(1, -1), [460, -1105.5]]; for (let i = 1; i < back.length; i++) geo.addWall(back[i-1], back[i]);
  for (let i = 1; i < yard.wallLine.length; i++) geo.addWall(yard.wallLine[i-1], yard.wallLine[i]);
  for (const [p, q] of [[[460.5, -1103.5], [469.5, -1100.5]], [[460, -1095.5], [469, -1092.5]], [[469.5, -1100.5], [469, -1092.5]]]) geo.addWall(p, q);
  for (const [p, q] of [[[452.5, -1111.2], [456, -1111.2]], [[456, -1111.2], [456, -1108.6]], [[456, -1108.6], [452.5, -1108.6]], [[452.5, -1108.6], [452.5, -1111.2]]]) geo.addWall(p, q);
}

export async function add(ctx) {
  const { scene, geo, uniforms } = ctx;
  if (!geo.height) return;                                 // without the terrain the terrace cannot be levelled
  replace(ctx); solids(geo, ctx);
  const level = 4096 + Y0;
  const lift = mesh => { const g = mesh.geometry, n = g.attributes.position.count; g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(n).fill(level), 1)); return mesh; };
  const still = mesh => { lift(mesh); mesh.matrixAutoUpdate = false; return mesh; };
  // ---- masonry, in groups that are hidden with distance
  const outside = placeMaterial(uniforms); outside.side = THREE.DoubleSide;
  const inside = placeMaterial(uniforms), compile = inside.onBeforeCompile; inside.side = THREE.DoubleSide;
  inside.onBeforeCompile = s => { compile(s); s.fragmentShader = s.fragmentShader.replace('gGlow * uNight;', 'gGlow * uNight + diffuseColor.rgb * (.14 + .34 * uNight);'); };
  inside.customProgramCacheKey = () => 'autostazione-inside';
  const windows = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .12, metalness: .55, emissive: '#ffd9a0', emissiveIntensity: 0, side: THREE.DoubleSide });
  const lamps = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const shell = new THREE.Group(), detail = new THREE.Group(), rooms = new THREE.Group(); scene.add(shell, detail, rooms);
  const mesh = (K, material, parent, shadow = true) => {
    const g = K.geometry(); g.deleteAttribute('aAnchor');
    const m = still(new THREE.Mesh(g, material)); m.castShadow = shadow; m.receiveShadow = material !== lamps; parent.add(m); return m;
  };
  const pause = () => new Promise(r => setTimeout(r, 0));
  { const K = new Kit(false), G = new Kit(false); exterior(K, G, { hoardings: HOARDINGS }); pavilion(K, G); mesh(K, outside, shell); mesh(G, windows, shell, false); }
  await pause();
  const broken = new Breakables(ctx);
  let columns, stalls, fittings;
  { const K = new Kit(false), L = new Kit(false); yard.southCanopy(K, L, broken); columns = yard.centralCanopy(K, L, broken); yard.northCanopy(K, L, broken); mesh(K, outside, shell); mesh(L, lamps, detail, false); }
  await pause();
  { const K = new Kit(false); yard.cityWall(K, (x, z) => geo.height(x, z)); mesh(K, outside, shell); }
  await pause();
  { const K = new Kit(false), L = new Kit(false); stalls = yard.islands(K, broken); fittings = yard.fittings(K, L, broken); yard.forecourt(broken); mesh(K, outside, detail); mesh(L, lamps, detail, false); }
  const loose = { K: mesh(broken.K, outside, detail), L: mesh(broken.L, lamps, detail, false) };
  await pause();
  { const K = new Kit(false), L = new Kit(false); interior(K, L); mesh(K, inside, rooms, false); mesh(L, lamps, rooms, false); }

  // ---- every painted sign goes into one atlas; quads are merged into one mesh per group
  const atlas = document.createElement('canvas'); atlas.width = atlas.height = 2048; const ag = atlas.getContext('2d');
  const map = new THREE.CanvasTexture(atlas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  let sx = 0, sy = 0, sh = 0;
  const slot = (tex, w = tex.image.width) => { const img = tex.image, k = w/img.width, h = Math.round(img.height*k); if (sx + w > 2048) { sx = 0; sy += sh + 4; sh = 0; } if (sy + h > 2048) console.warn('autostazione: sign atlas full'); const r = [sx, sy, w, h]; ag.drawImage(img, sx, sy, w, h); sx += w + 4; sh = Math.max(sh, h); tex.dispose(); return r; };
  const paint = new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .16, roughness: .7, alphaTest: .5 });
  const bucket = () => ({ pos: [], uv: [], idx: [], nor: [] }), signs = { out: bucket(), in: bucket(), loose: bucket() };
  // a panel: centre, direction it faces (world x, z), size in metres
  const panel = (x, y, z, nx, nz, w, h, rect, b = signs.out) => {
    const rx = nz, rz = -nx, base = b.pos.length/3, [px, py, pw, ph] = rect, u0 = px/2048, u1 = (px + pw)/2048, v0 = 1 - (py + ph)/2048, v1 = 1 - py/2048;
    for (const [s, t, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) { b.pos.push(x + rx*s*w/2, y + t*h/2, z + rz*s*w/2); b.uv.push(u, v); b.nor.push(nx, 0, nz); }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const NORMAL = { '+d': [.9527, .304], '-d': [-.9527, -.304], '+u': [.304, -.9527], '-u': [-.304, .9527] };
  const front = (u, y, d, face, w, h, rect, b) => { const [x, z] = at(u, d); panel(x, y, z, ...NORMAL[face], w, h, rect, b); };
  const sign = (text, o = {}, px = 384) => slot(art.board([text], { w: px, h: Math.round(px/(o.ratio || 6)), ...o }));
  // the two great inscriptions
  front(W - 13.5, 9.03, -.05, '-d', 14, 1.1, slot(art.letters('STAZIONE', '#e0b03c', 768, 56, .55)));
  front(W - 34.5, 9.03, -.05, '-d', 18.6, 1.1, slot(art.letters('AUTOLINEE', '#e0b03c', 1024, 56, .6)));
  front(W/2 + 4, 9.0, D + .05, '+d', 34, 1.08, slot(art.letters('AUTOSTAZIONE DI BOLOGNA', '#f0c32e', 2040, 61, .12)));
  // shop fronts under the cantilever
  const shops = ['#23406b', '#2f6b57', '#7a2f36'].map((t, i) => slot(art.windowDisplay(t, i + 1), 320));
  for (const [u, w] of [[4.5, 7], [14.5, 7], [23, 6.6], [30.5, 6.6], [50.5, 6.6], [59.5, 7]]) front(u, 1.35, REC - .02, '-d', w, 2.2, shops[Math.floor(u) % 3]);
  for (const [u, w, t, bg] of [[10, 14, 'ASSICURAZIONI', '#23406b'], [27.5, 10, 'BANCA', '#245c46'], [40.4, 8, 'INGRESSO', '#33363a'], [50.5, 8, 'BAR · BISTROT', '#7a2f36'], [59.5, 7, 'INFORMAZIONI', '#23406b']]) front(u, 3.08, REC - .03, '-d', Math.min(w, 7), .5, sign(t, { bg, ratio: 14 }, 448));
  // yard front
  for (const [u, w] of [[4.5, 6], [21, 6], [28, 6], [35, 5.6], [48, 5], [63, 5]]) front(u, 1.35, D + .02, '+d', w, 2.2, shops[Math.floor(u) % 3]);
  { const exit = sign('USCITA · PARTENZE', { bg: '#24406e', ratio: 8 }, 384), name = sign('AUTOSTAZIONE · BIGLIETTERIA', { bg: '#e8e4d8', fg: '#24406e', ratio: 12 }, 480);
    for (const [u] of DOORS_E) front(u, 3.02, D + .02, '+d', u > 30 ? 3 : 2.6, .38, exit); front(28, 3.02, D + .02, '+d', 9, .5, name); front(3, 2.95, 63.62, '+d', 3, .38, sign('SERVIZI  ·  WC', { bg: '#2d4874' }, 256)); front(6.08, 2.5, 49.55, '+u', 2.2, .36, sign('WC  ·  TOILETTE', { bg: '#2d4874' }, 256)); }
  // interior shops: what is behind the glass, and the board above
  const inner = SHOPS.map((s, i) => ({ s, show: s.kind === 'shutter' ? slot(art.shutter(), 128) : slot(art.windowDisplay(s.tint, i + 4), 256), name: sign(s.name, { bg: s.tint, ratio: 9 }, 448) }));
  for (const { s, show, name } of inner) {
    const flat = s.face[1] === 'u', line = flat ? (s.face === '+u' ? s.u1 : s.u0) : (s.face === '+d' ? s.d1 : s.d0), a = flat ? s.d0 : s.u0, b = flat ? s.d1 : s.u1, n = s.face[0] === '+' ? 1 : -1, m = (a + b)/2, len = b - a;
    const put = (off, y, w, h, r) => front(flat ? line + n*off : m, y, flat ? m : line + n*off, s.face, w, h, r, signs.in), bw = Math.min(len - .2, 5.6);
    put(-.3, 1.42, len - .15, 2.14, show); put(.025, 3.02, bw, bw/9, name);
  }
  { const big = sign('BIGLIETTERIA', { bg: '#e9e7e0', fg: '#2f3a46', ratio: 9 }, 448), bar = sign('BAR · BISTROT · NEW LINE', { bg: '#5f8f2c', ratio: 11 }, 448), ad = sign('L’EUROPA IN PULLMAN', { bg: '#a8323a', ratio: 4 }, 256), ad2 = sign('BOLOGNA WELCOME', { bg: '#f1ede2', fg: '#8a3324', ratio: 4 }, 256);
    front(9.62, 3.02, 29.8, '+u', 7, .72, big, signs.in); front(49.06, 3.03, 29.8, '-u', 6, .55, bar, signs.in);
    for (const d of [26, 29.8, 33.6]) front(6.12, 1.9, d, '+u', 2.6, .65, d === 29.8 ? ad2 : ad, signs.in);
    front(12, 3.03, 23.13, '+d', 3, .75, ad, signs.in); front(46, 3.0, 23.4, '+d', 2, .5, ad2, signs.in);
    front(17.45, 2.3, 40, '+u', 3, .75, ad2, signs.in); }
  // the hoardings on the roof carry invented posters
  { const a = sign('BOLOGNA  ·  CITTÀ DEI PORTICI', { bg: '#e9e2cf', fg: '#8a3324', ratio: 3.6 }, 448), b = sign('IN VIAGGIO DA PIAZZA XX SETTEMBRE', { bg: '#24406e', ratio: 3.6 }, 448);
    HOARDINGS.forEach(([u0, u1], i) => front((u0 + u1)/2, 12.7, 2.22, '-d', u1 - u0 - .2, 2.6, i ? b : a)); }
  // yard: stall numbers, barrier notices, canopy boards, the road sign at the garage end
  { const W0 = -AXIS[0], W1 = -AXIS[1];
    for (let n = 1; n <= BAYS; n++) { const r = slot(art.board([String(n)], { w: 72, h: 72, bg: '#f2efe6', fg: '#1c2230', size: 46 })), [x, z] = along(bay(n), 2.2); broken.sign(stalls[n-1], signs.loose, () => { for (const s of [1, -1]) panel(x + W0*s*.06, 2.5, z + W1*s*.06, W0*s, W1*s, .52, .52, r, signs.loose); }); }
    const no = slot(art.board(['VIETATO', 'ATTRAVERSARE', 'IL PIAZZALE'], { w: 192, h: 132, bg: '#f4f1e8', fg: '#b3242c' })), no2 = slot(art.board(['FORBIDDEN', 'TO GO ACROSS', 'THE SQUARE'], { w: 192, h: 132, bg: '#f4f1e8', fg: '#b3242c' }));
    [1, 3, 5, 7].forEach((i, k) => { const [x, z] = yard.HOOPS[i]; broken.sign(fittings.hoops[i], signs.loose, () => { for (const s of [1, -1]) panel(x - .29*s*.06, .72, z + .957*s*.06, -.29*s, .957*s, .9, .62, k % 2 ? no2 : no, signs.loose); }); });
    const cap = slot(art.board(['CAP.', '25'], { w: 128, h: 144, bg: '#f4f1e8', fg: '#b3242c', size: 58 }));
    for (const i of [0, 7]) { const [x, z] = yard.centralColumns[i]; broken.sign(columns[i], signs.loose, () => { for (const s of [1, -1]) panel(x + (i ? .22 : -.22) + .957*s*.04, 3.3, z + (i ? .07 : -.07) + .29*s*.04, .957*s, .29*s, .72, .82, cap, signs.loose); }); }
    const arrivi = sign('ARRIVI', { bg: '#5c5a44', fg: '#f2d24a', ratio: 3.4 }, 192);
    for (const x of [322, 372, 436]) { const z = zAt(NORTH.front, x), s = (zAt(NORTH.front, x + 1) - zAt(NORTH.front, x - 1))/2, l = Math.hypot(1, s); panel(x - s/l*.06, 3.17, z + 1/l*.06, -s/l, 1/l, 2, .58, arrivi); panel(x + s/l*.06, 3.17, z - 1/l*.06, s/l, -1/l, 2, .58, arrivi); }
    const [p, q] = yard.SIGNPOSTS, L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1])/L, -(q[0] - p[0])/L], entry = slot(art.entranceSign(), 576);
    broken.sign(fittings.entry, signs.loose, () => { for (const s of [1, -1]) panel((p[0] + q[0])/2 + n[0]*s*.09, 4.5, (p[1] + q[1])/2 + n[1]*s*.09, n[0]*s, n[1]*s, 5.2, 3.68, entry, signs.loose); });
    panel(454.2, 2.34, -1108.52, 0, 1, 2.4, .5, arrivi);
    panel(464.7, .62, -1101.83, -.316, .949, 5.4, .62, sign('P  PARCHEGGIO DEL CENTRO  h24', { bg: '#1f5287', ratio: 9 }, 448)); }
  const toMesh = (b, parent) => { let m; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setIndex(b.idx); parent.add(m = still(new THREE.Mesh(g, paint))); return m; };
  toMesh(signs.out, detail); toMesh(signs.in, rooms); loose.S = toMesh(signs.loose, detail);
  // ---- departure and arrival boards, repainted each minute
  const boards = [art.departures('PARTENZE · DEPARTURES', 1), art.departures('ARRIVI · ARRIVALS', 2)];
  const screen = boards.map(t => new THREE.MeshBasicMaterial({ map: t }));
  const screenAt = (x, y, z, nx, nz, w, h, k, parent) => { const g = new THREE.PlaneGeometry(w, h); g.rotateY(Math.atan2(nx, nz)); g.translate(x, y, z); const m = still(new THREE.Mesh(g, screen[k])); parent.add(m); return m; };
  for (const s of [1, -1]) {
    { const [x, z] = at(35.2 + s*.075, 29.8); screenAt(x, 2.54, z, ...NORMAL[s > 0 ? '+u' : '-u'], 2.6, 1.04, 0, rooms); }
    { const [x, z] = at(40.4, 9.5 + s*.075); screenAt(x, 2.54, z, ...NORMAL[s > 0 ? '+d' : '-d'], 2.6, 1.04, 1, rooms); }
    const [bx, bz] = yard.BOARD; for (const [o, k] of [[-.85, 0], [.85, 1]]) fittings.board.extra.push(screenAt(bx + .957*o - .29*s*.095, 2.85, bz + .29*o + .957*s*.095, -.29*s, .957*s, 1.6, 1.5, k, detail));
  }
  broken.finish(loose);
  // ---- the yard's paving
  { const G = new Ground(), ring = [at(-1, -7), at(W + 2, -7), [298.9, -1175], [384.4, -1146], [419, -1131], [460, -1108], [472, -1099], [470, -1064], [444, -1065.7], [363.8, -1082.3], [335.8, -1088], [298, -1096], [280, -1107], at(-1.5, 45)];
    G.poly([ring], 10, '#77746e', 8);
    G.poly([[at(-1, -7), at(W + 2, -7), at(W + 2, 0), at(-1, 0)]], 9, '#8d7f78', 8);
    G.poly([[at(0, D), at(W, D), at(W, D + 3.2), at(0, D + 3.2)]], 9, '#8a827a', 8);
    const under = [], over = []; for (let x = 299; x <= 446; x += 14.7) { under.push([x, zAt(SOUTH.front, x) + 6]); over.unshift([x, zAt(SOUTH.back, x)]); } G.poly([[...under, ...over]], 9, '#847b73', 8);
    G.poly([[...NORTH.front, ...NORTH.back.slice().reverse()]], 3, '#b0a999', 8);
    for (let n = 1; n <= BAYS; n++) for (const s of [-.62, .62]) G.strip([along(bay(n), -12.5, s), along(bay(n), 2.4, s)], .13, 10, '#d8a92c');
    for (let u = 6; u < W; u += 2.6) if (u < 33 || u > 47) G.strip([at(u, -6.2), at(u, -3.4)], .1, 10, '#d9d6cc');
    for (let x = 318; x < 438; x += 6) G.strip([[x, zAt(SOUTH.front, x) - 12.5], [x + 3, zAt(SOUTH.front, x + 3) - 12.5]], .12, 10, '#d9d6cc');
    const ground = new THREE.Mesh(G.geometry(), groundMaterial(uniforms)); ground.renderOrder = -4.6; ground.receiveShadow = true; shell.add(ground); ctx.terrain?.adopt(ground); }

  // ================================================================ coaches: vehicles of the traffic system like any other
  // (lib/vehicles.js 'coach'): E gets in, they are damaged, pushed and burnt the same way. Some stand at their bays with
  // nobody aboard; two, with their drivers, work the yard: round the lane, into a bay, wait, back out. A worker that is
  // hit or taken stops following the path and is from then on just a vehicle.
  const loop = loopPath(), curves = new Map(), curve = n => curves.get(n) || curves.set(n, bayCurve(loop, n)).get(n), A = [0, 0], Bp = [0, 0];
  const coaches = [
    ...PARKED.map((n, i) => ({ home: () => [...REST(n), yawTo(...AXIS)], i, n, v: null })),
    { i: 6, bays: [4, 15], start: 'wait', v: null, home: () => [...REST(4), yawTo(...AXIS)] },
    { i: 1, bays: [11, 23], start: 'loop', v: null, home: () => { loop.at(loop.len*.6, A); loop.at(loop.len*.6 + 3, Bp); return [A[0], A[1], yawTo(Bp[0] - A[0], Bp[1] - A[1])]; } },
  ];
  const spawn = c => {
    const t = ctx.traffic, [x, z, yaw] = c.home(), v = c.v = t.make(T.coach, x, z, yaw, 0);
    v.col = LIVERY[c.i % LIVERY.length]; v.mode = 0; v.keepParkedBike = true;      // (never trimmed from the list of standing vehicles)
    if (c.bays) { v.flags = ON.DRIVER; c.mode = c.start; c.k = 0; c.t = 18; c.s = c.start === 'wait' ? curve(c.bays[0]).path.len : loop.len*.6; }
    else { v.flags = 0; v.driver = false; v.mode = 3; }
    t.reg(v, true); t.drop(v, true); t.sync(v);
  };
  const remove = c => { ctx.traffic.reg(c.v, false); ctx.traffic.drop(c.v, false); c.v = null; };
  // is this still the coach we put there, doing what we left it doing?
  const held = c => c.v && c.v.mode === 0 && !c.v.burnt && ctx.traffic.dropped.includes(c.v);
  const place = (c, path, s, dt) => {
    const v = c.v; path.at(s, A); const x = A[0], z = A[1];
    const s0 = path.closed ? s - 3 : Math.max(0, Math.min(path.len - 3, s - 3)), s1 = path.closed ? s + 3 : Math.min(path.len, s0 + 6);
    path.at(s0, A); path.at(s1, Bp); const yaw = yawTo(Bp[0] - A[0], Bp[1] - A[1]), turn = Math.atan2(Math.sin(yaw - v.yaw), Math.cos(yaw - v.yaw)), moved = Math.hypot(x - v.x, z - v.z);
    v.vx = dt ? (x - v.x)/dt : 0; v.vz = dt ? (z - v.z)/dt : 0; const ahead = -(v.vx*Math.sin(yaw) + v.vz*Math.cos(yaw));
    v.spin = (v.spin + ahead*dt/v.t.wr) % 6283.185; v.steer = moved > .02 ? Math.max(-.6, Math.min(.6, Math.atan(turn/moved*v.t.wb)*(ahead < 0 ? -1 : 1))) : v.steer;
    v.v = Math.abs(ahead); v.x = x; v.z = z; v.yaw = yaw; ctx.traffic.sync(v);
  };
  // How much clear way there is beyond the nose (sense 1) or the tail (-1), looking along the path itself up to `reach`
  // metres: the driver eases off as it shrinks and stops for the player, people and vehicles
  const near = [], Q = [0, 0];
  const clearance = (c, path, sense, reach) => {
    const v = c.v, people = ctx.people?.list || [], walker = ctx.mode === 'walk' && !ctx.driver;
    ctx.movers.near(v.x, v.z, v.hl + reach + 8, near);
    for (let gap = 0; gap <= reach; gap += .8) {
      const s = c.s + sense*(v.hl + gap), end = path.closed ? s : Math.max(0, Math.min(path.len, s));
      path.at(end, Q); let x = Q[0], z = Q[1];
      if (end !== s) { x -= Math.sin(v.yaw)*(s - end); z -= Math.cos(v.yaw)*(s - end); }      // past the end of the curve: straight on
      const hit = (px, pz, r) => (px - x)**2 + (pz - z)**2 < (v.hw + r)**2;
      if (walker && hit(ctx.player.x, ctx.player.z, .7)) return gap;
      for (const p of people) if (hit(p.x, p.z, .6)) return gap;
      for (const m of near) if (m !== v.m && m.kind !== 'ped') { const sx = -Math.sin(m.yaw)*(m.hl - 1), sz = -Math.cos(m.yaw)*(m.hl - 1); if (hit(m.x, m.z, m.hw) || hit(m.x + sx, m.z + sz, m.hw*.7) || hit(m.x - sx, m.z - sz, m.hw*.7)) return gap; }
    }
    return reach;
  };
  // metres to go this frame at full speed `full`: nothing under 1.2 m of clearance, all of it from 9 m
  const pace = (c, path, sense, full, dt) => full*Math.max(0, Math.min(1, (clearance(c, path, sense, 10) - 1.2)/7.8))*dt;
  const work = (c, dt) => {
    const v = c.v, cv = curve(c.bays[c.k]); v.vx = v.vz = v.v = 0;
    if (c.mode === 'loop') {
      const step = pace(c, loop, 1, 4.2, dt), gap = (((cv.from - c.s) % loop.len) + loop.len) % loop.len;
      if (gap <= 4.2*dt + .01) { c.mode = 'in'; c.s = 0; } else if (step > 0) { c.s = (c.s + step) % loop.len; place(c, loop, c.s, dt); return; }
    } else if (c.mode === 'in') {
      const step = pace(c, cv.path, 1, 2.4, dt); if (c.s >= cv.path.len) { c.mode = 'wait'; c.t = 45; }
      else if (step > 0) { c.s = Math.min(cv.path.len, c.s + step); place(c, cv.path, c.s, dt); return; }
    } else if (c.mode === 'wait') { if ((c.t -= dt) <= 0) c.mode = 'out'; }
    else { const step = pace(c, cv.path, -1, 1.5, dt); if (step > 0) { c.s = Math.max(0, c.s - step); place(c, cv.path, c.s, dt); if (c.s <= 0) { c.mode = 'loop'; c.s = cv.from; c.k = 1 - c.k; } return; } }
    ctx.traffic.sync(v);
  };
  let filled = false;
  const run = (dt, dist) => {
    if (!ctx.traffic) return;
    if (!filled) { if (dist > 600) return; filled = true; for (const c of coaches) { spawn(c); if (c.bays) place(c, c.start === 'loop' ? loop : curve(c.bays[0]).path, c.s, 0); } }
    for (const c of coaches) if (c.bays && held(c)) work(c, Math.min(dt, .05));
  };
  // out of sight: a coach that was taken or wrecked is replaced, and fewer stand at night
  const tend = dist => {
    if (!filled || dist < 260) return;
    const h = ((ctx.time % 24) + 24) % 24, busy = h > 5.5 && h < 22;
    coaches.forEach((c, i) => {
      const [x, z] = c.home(), v = c.v, f = ctx.focus, far = Math.hypot(x - f.x, z - f.z) > 260 && (!v || Math.hypot(v.x - f.x, v.z - f.z) > 260), wanted = c.bays || busy || i % 3 === 1;
      if (!far || v === ctx.traffic.driving.v) return;
      const gone = v && (!ctx.traffic.dropped.includes(v) || v.burnt || v.dmg > .05 || (c.bays ? v.mode !== 0 : Math.hypot(v.x - x, v.z - z) > 1));
      if (v && (gone || !wanted)) remove(c);
      if (!c.v && wanted) { spawn(c); if (c.bays) place(c, c.start === 'loop' ? loop : curve(c.bays[0]).path, c.s, 0); }
    });
  };

  // people keep off the coach lanes and the standing places (lib/crowd-nav.js): pavements, platforms and the walkway only
  ctx.keepOff = (x, z) => roadway(x, z, yard.ISLAND);
  ctx.keepOffNear = (x, z) => x > 260 && x < 480 && z > -1200 && z < -1040;
  // ================================================================ travellers
  const spots = [];
  const person = (x, z, yaw, o = {}) => spots.push({ x, z, yaw, ...o });
  const inHall = (u, d, tu, td, o) => { const [x, z] = at(u, d), [a, b] = at(tu, td); person(x, z, yawTo(a - x, b - z), o); };
  // under the bay canopy, watching their coach
  for (const [i, n] of [2, 4, 6, 9, 11, 12, 15, 18, 21, 23].entries()) for (let k = 0; k < (i % 3 ? 2 : 3); k++) { const [x, z] = along(bay(n), 3.3 + k*.85, (k - 1)*.7); person(x, z, yawTo(-AXIS[0] - (k - 1)*.2, -AXIS[1]), { luggage: k !== 1, rank: i + k*7 }); }
  yard.southBenches.forEach((b, i) => { if (i % 3 === 2) return; for (const t of i % 2 ? [.19, .81] : [.5]) person(b.a[0] + (b.b[0] - b.a[0])*t, b.a[1] + (b.b[1] - b.a[1])*t, yawTo(.23, -.97), { sit: true, rank: i*3 + 1 }); });
  yard.northBenches.forEach((b, i) => { if (i % 2) return; person((b.a[0] + b.b[0])/2, (b.a[1] + b.b[1])/2, yawTo(-.33, .94), { sit: true, rank: i + 4 }); });
  for (const [i, x] of [330, 356, 388, 431].entries()) { const z = zAt(NORTH.back, x) + 2.2; person(x, z, yawTo(.3, 1), { luggage: true, rank: 3 + i*5 }); }
  for (const [x, z] of [[348, -1131.6], [371, -1124.3], [397, -1116]]) person(x, z, yawTo(.3, -.95), { luggage: true, rank: 6 });
  // inside: queue at the counters, clerks, left luggage, benches, the bar
  for (let i = 0; i < 4; i++) inHall(12.4 + i*.9, 29.6 - (i % 2)*.25, 9, 29.6, { luggage: i % 2 === 0, rank: i*2 });
  for (const d of [24.5, 29.7, 34.9]) inHall(8.45, d, 12, d, { staff: true });
  inHall(25, 35.4, 25, 38, { luggage: true, rank: 2 }); inHall(34.8, 35.2, 34.8, 38, { rank: 8 });
  for (const [u, d, s] of [[14.5, 33.2, -1], [21.62, 34, 1], [27.5, 33.2, -1], [20.38, 33.2, -1]]) inHall(u, d, u, d + s*4, { sit: true, rank: Math.floor(u) % 9 });
  inHall(36, 28, 35.2, 30, { luggage: true, rank: 1 }); inHall(38.5, 11.5, 40.4, 9.5, { luggage: true, rank: 5 }); inHall(27, 24.6, 27, 22, { rank: 9 });
  inHall(56.4, 19.4, 54, 19.4, { staff: true }); inHall(56.4, 23.4, 54, 23.4, { staff: true }); inHall(53.8, 19.4, 56, 19.4, { rank: 0 }); inHall(53.8, 24, 56, 23.4, { rank: 4 });
  const who = new Map();
  const share = () => { const h = ((ctx.time % 24) + 24) % 24; return h < 5 ? .12 : h < 7 ? .45 : h < 20.5 ? 1 : h < 23 ? .6 : .25; };
  function fill(near) {
    const q = ctx.quality ?? 2, k = near ? share()*(q > 1 ? 1 : q ? .6 : .35) : 0; let made = 0;
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i], want = near && (s.staff || (s.rank*7 + i*3) % 20 < k*20), h = who.get(s);
      if (h && (!want || !h.alive)) { if (h.alive) h.remove(); who.delete(s); }
      else if (!h && want && made < 4 && !ctx.sit?.mine(s.x, s.z)) {
        const p = ctx.people?.spawn?.({ x: s.x, z: s.z, yaw: s.yaw, seed: .2 + i*.37 % 5 }); if (!p) continue; made++;
        p.set(s.x, s.z, s.yaw, 0); p.setPose(s.sit ? 'sit' : 'stand'); if (s.luggage && !s.sit && p.person) p.person.prop = 'trolley'; who.set(s, p);
      }
    }
  }

  // ================================================================ furniture that can be pushed about
  // Outside it is the street's own (layers/streetlife.js takes the list): benches that people sit on, racks, real bicycles
  const seeds = ctx.propSeeds ||= [], benches = [];
  const bench = (b, yaw) => { const s = { type: 'bench', v: 7, x: (b.a[0] + b.b[0])/2, z: (b.a[1] + b.b[1])/2, yaw, placed: o => benches.push({ x: o.x, z: o.z, moved: () => o.state !== 0 }) }; seeds.push(s); };
  for (const b of yard.southBenches) bench(b, yawTo(.23, -.97));
  for (const b of yard.northBenches) bench(b, yawTo(-.33, .94));
  { const yaw = yawTo(.9527, .304); let k = 0;
    for (const u0 of yard.RACKS) for (let i = 0; i < 8; i++) { const u = u0 + .2 + i*.6, [x, z] = at(u - .02, -1.55); seeds.push({ type: 'rack', x, z, yaw }); if ((i*7 + u0) % 3 === 0) continue; const [bx, bz] = at(u + .12, -1.25); seeds.push({ type: 'bike', x: bx, z: bz, yaw, v: k++ }); } }
  // inside: one object each, registered with the shared indoor physics
  const things = [], made = new Map(), S = sitting(ctx), seats = [];
  const cafe = S.venue({ name: 'Bar dell’Autostazione', paper: true, menu: [['Caffè', 1.2, 'caffe'], ['Cappuccino', 1.7, 'cappuccino'], ['Cornetto', 1.4, 'cornetto'], ['Panino', 4.5, 'panino'], ['Piadina', 5, 'piadina'], ['Acqua', 1.2, 'acqua'], ['Birra media', 4.5, 'birramedia']] }), wait = S.venue({ name: 'Autostazione' });
  S.add((px, pz, feet, push) => { for (const s of seats) if (Math.abs(px - s.x) < 4 && Math.abs(pz - s.z) < 4) push(s); });
  for (const f of furniture()) {
    let g = made.get(f.key);
    if (!g) { const K = new Kit(false); building(K); K.o = [0, 0, 0]; f.draw(K); g = K.geometry(); g.deleteAttribute('aAnchor'); g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(level), 1)); made.set(f.key, g); }
    const m = new THREE.Mesh(g, inside); m.receiveShadow = true; const [x, z] = at(f.u, f.d); m.position.set(x, 0, z); rooms.add(m); things.push(m); registerProp(ctx, m, { mass: f.mass });
    // seats for the walker (lib/sit.js): the café chairs at their tables, the metal benches down the hall
    if (/^(chair|bench)/.test(f.key)) {
      const chair = f.key.startsWith('chair'), way = chair ? -Math.sign(+f.key.slice(5)) : +f.key.slice(5), yaw = ((a, b) => yawTo(a - x, b - z))(...at(f.u, f.d + way));
      for (const k of chair ? [0] : [-.62, 0, .62]) { const [sx, sz] = at(f.u + k, f.d); const [tx, tz] = at(f.u, f.d + way * .62);
        seats.push({ x: sx, z: sz, h: chair ? .47 : .46, yaw, floor: () => level - 4096, venue: chair ? cafe : wait, table: chair ? { x: tx, z: tz, top: .76 } : null, bench: !chair }); }
    }
    if (f.key.startsWith('bench')) benches.push({ x, z, moved: () => Math.hypot(m.position.x - x, m.position.z - z) > .25 });
  }

  // the street data parks cars and bicycles by the kerbs of the coach lanes: none belong on the yard
  const unpark = () => { const g = ctx.traffic?.graph; if (g?.parked) for (let i = 2; i <= 4; i++) for (let j = -12; j <= -11; j++) for (const p of g.parked.get(i*8192 + j) || []) if (onTerrace(p.x, p.z)) { p.gone = true; if (p.on) { p.on = false; ctx.movers.remove(p.m); } } };
  // ================================================================ per frame
  const [cx, cz] = at(W/2, D/2);
  let tick = 0, minute = -1, lit = false;
  ctx.autostazione = { at, local, npcs: who, spots, coaches, broken, things, benches, door: at(40.4, -1),
    get tris() { let n = 0; for (const g of [shell, detail, rooms]) g.traverse(m => { if (m.isMesh) n += m.geometry.index.count/3; }); return n; } };
  return dt => {
    const c = ctx.camera.position, hall = Math.hypot(c.x - cx, c.z - cz), dist = Math.min(hall, Math.hypot(c.x - 370, c.z + 1122)), night = uniforms.uNight.value;
    rooms.visible = hall < 150; detail.visible = dist < 480;
    broken.update(dt); run(dt, dist);
    if ((tick -= dt) <= 0) { tick = .4; fill(dist < 170); unpark(); tend(dist);
      // nobody stays sitting on a bench that has been knocked away
      for (const q of benches) if (q.moved()) for (const [s, h] of who) if (s.sit && Math.hypot(s.x - q.x, s.z - q.z) < 1.2) { h.setPose('stand'); s.sit = false; } }
    const m = Math.floor((((ctx.time % 24) + 24) % 24)*60);
    if (m !== minute && dist < 250) { minute = m; for (const b of boards) b.paint(m); }
    if (!lit && ctx.lights) { lit = true;
      const L = (x, y, z, color, intensity, radius, night = true) => ctx.lights.add({ x, y, z, color, intensity, radius, night });
      for (let x = 310; x < 445; x += 19) L(x, 3.9, zAt(SOUTH.front, x) + 4, '#fff0d0', .9, 12);
      for (let x = 320; x < 450; x += 32) L(x, 3.2, zAt(NORTH.front, x) + 2, '#ffe6b8', .7, 10);
      for (const u of [12, 30, 40.4, 56]) { const [x, z] = at(u, 2.6); L(x, 3, z, '#ffe3bc', .8, 10); }
      for (const [u, d] of [[14, 30], [28, 30], [42, 30], [41, 13], [54, 25]]) { const [x, z] = at(u, d); L(x, 3.1, z, '#fff3dc', .75, 11, false); }
      for (const u of [12, 40]) { const [x, z] = at(u, D + 2); L(x, 3, z, '#ffe3bc', .8, 11); }
    }
  };
}
