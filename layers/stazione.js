// Bologna Centrale, Piazza delle Medaglie d'Oro: the historic building drawn on its real outline in place of the generic
// blocks of the map, with the entrance hall, the memorial waiting room and platform 1. Plan in lib/station-plan.js.
import { sitting } from '../lib/sit.js';
import * as THREE from 'three';
import { Kit, Ground, placeMaterial, groundMaterial, col, GLASS } from '../lib/places-kit.js';
import { at, local, ROT, WIDTH as W, DEPTH, AXES, COLUMNS, PORCH, HALL, BACK_DOORS, WINGS, PAVILIONS, PAV, ROOM, PLATFORM, REPLACED, ROOMS, unbuild, HALL_STAIR, HOUSES, PALACE, rebuilt, OVEST, GALLERY, OVEST_EXT, ARCADE } from '../lib/station-plan.js';
import { face as frame, central, wings, pavilions, house, court, palaceRoof, shelter, platformWalls, SHOPFRONTS, PLATFORM_LAMPS, POSTBOXES } from '../lib/station-model.js';
import { hall, waitingRoom, shops, shopPosts } from '../lib/station-inside.js';
import { figures } from '../lib/binari-people.js';
import { stationProps } from '../lib/indoor-places.js';
import { furnish } from '../lib/station-furnish.js';
import { registerVisitable } from '../lib/visitabili.js';
import { ovestOutside, ovestInside, gallery } from '../lib/station-ovest.js';
import { OVEST_STAIR } from '../lib/binari-plan.js';
import { EST, TOWER, STEPS, estLevel, estOutside, estInside, waterTower } from '../lib/station-est.js';
import * as art from '../lib/station-art.js';
import { OFFICE, ITALO, TOTEM, PROMO } from '../lib/station-inside.js';
import * as breakable from '../lib/station-breakables.js';
import { carveProps } from '../lib/indoor.js';
import { facadeFlags } from '../lib/station-flags.js';

// ---- the map's own buildings on this ground: kept for the maps (outline) but sunk out of sight and not solid
function replace(ctx) {
  const ours = (x, z, tol) => rebuilt(x, z) || REPLACED.some(([a, b]) => Math.abs(a - x) < tol && Math.abs(b - z) < tol);
  const mid = p => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [(x0 + x1)/2, (z0 + z1)/2]; };
  const previous = ctx.sift;
  ctx.sift = (name, d) => {
    if (previous) d = previous(name, d);
    if (name.startsWith('t/')) for (const v of Object.values(d)) v.b = v.b.map(b => ours(...mid(b.p[0]), 1.5) ? { ...b, k: 'roof', h: -1.5, gf: undefined, mer: undefined, pal: undefined } : b);
    else if (name === 'far') for (const [k, v] of Object.entries(d)) { const [i, j] = k.split(',').map(n => n*500); v.b = v.b.filter(b => { const p = []; for (let q = 3; q < b.length; q += 2) p.push([b[q]/10 + i, b[q+1]/10 + j]); return !ours(...mid(p), 4); }); }
    return d;
  };
}

// ---- what stops people: walls with their doorways, columns, and the closed parts of the building
function solids(geo) {
  const wall = (u0, d0, u1, d1) => geo.addWall(at(u0, d0), at(u1, d1));
  const run = (d, u0, u1, gaps) => { let u = u0; for (const [c, w] of gaps.slice().sort((a, b) => a[0] - b[0])) { if (c - w/2 > u) wall(u, d, c - w/2, d); u = c + w/2; } if (u1 > u) wall(u, d, u1, d); };
  const block = (u0, u1, d0, d1) => { const ring = [at(u0, d0), at(u1, d0), at(u1, d1), at(u0, d1)], xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    geo.solid.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), { p: [ring] });      // never spawn anyone inside; no facade for signs or shops
    ring.forEach((p, i) => geo.addWall(p, ring[(i+1)%4])); };
  // entrance hall
  const front = AXES.slice(1, 8).map(u => [u, 2.6]), back = BACK_DOORS.map(u => [u, 2.5]);
  run(.05, 0, W, front); run(.6, .6, W - .6, front); run(DEPTH - .6, .6, W - .6, back); run(DEPTH - .05, 0, W, back);
  for (const [u, d] of [[W - .6, .6], [W, .05]]) wall(u, d, u, DEPTH - d);
  for (const [u, d] of [[0, .05], [.6, .6]]) { wall(u, d, u, HALL_STAIR.d0); wall(u, HALL_STAIR.d1, u, 11.9); wall(u, 14.2, u, DEPTH - d); }      // the door to the underpass stair and the lift (lib/station-lifts.js)
  for (const u of [...front.map(f => f[0])]) for (const s of [-1.3, 1.3]) wall(u + s, .05, u + s, .6);
  for (const u of BACK_DOORS) for (const s of [-1.25, 1.25]) wall(u + s, DEPTH - .6, u + s, DEPTH - .05);
  // the ticket office's counters, the Itallo desk, the tobacconist's counter and fridges (all loose: the walls go with them)
  { for (const [p, q] of OFFICE.panes) { const n = Math.max(1, Math.round((q - p)/1.3)), w = (q - p)/n; for (let i = 0; i < n; i++) wall(OFFICE.u, p + i*w + .03, OFFICE.u, p + (i + 1)*w - .03); }
    const [u0, u1, p, q] = ITALO; wall(u0 + .1, p + .15, u1 - .1, p + .15); wall(u0 + .2, p + .5, u0 + .2, q - .35); wall(u1 - .2, p + .5, u1 - .2, q - .35);
    wall(1.9, 14.65, 1.9, 16.4); wall(1.8, 16.8, 1.8, 17.45); wall(1.8, 17.6, 1.8, 18.25); }
  for (const u of COLUMNS) geo.addPost(...at(u, -PORCH + .45), .46);
  // waiting room
  const R = ROOM, door = [[R.front, 2.2]], rear = [[R.back, 2.0]];
  run(R.d0, R.u0, R.u1, door); run(R.d0 + .42, R.u0 + .12, R.u1 - .12, door); run(R.d1 - .42, R.u0 + .12, R.u1 - .12, rear); run(R.d1, R.u0, R.u1, rear);
  for (const u of [R.u0 + .12, R.u1 - .12]) wall(u, R.d0 + .42, u, R.d1 - .42);
  for (const s of [-1.15, 1.15]) wall(R.front + s, R.d0, R.front + s, R.d0 + .42);
  for (const s of [-1.05, 1.05]) wall(R.back + s, R.d1 - .42, R.back + s, R.d1);
  const cu = R.plaque + .75, e = R.d1 - .42; wall(cu - 1.35, e - .1, cu - 1.35, e - 2.3); wall(cu - 1.35, e - 2.3, cu + 1.35, e - 2.3); wall(cu + 1.35, e - 2.3, cu + 1.35, e - .1);
  for (const u of [R.u0 + .67, R.u1 - .67]) wall(u, R.d0 + 2.3, u, R.d1 - 4.2);
  // closed parts
  const shop = ROOMS.find(r => r.id === 'edicola');
  { const [cafe, kika] = ARCADE, back = kika.d1 - .5, cd = cafe.d1 - .5;      // round the two shops of the arcade, and behind them
    block(kika.u1, R.u0, WINGS.d, DEPTH); block(WINGS.west[0], kika.u1, back + .05, DEPTH); block(R.u1, cafe.u0 + .5, WINGS.d, DEPTH); block(cafe.u0 + .5, -.02, cd + .05, 11.9); block(cafe.u0 + .5, -1.7, 11.9, 14.2); block(cafe.u0 + .5, -.02, 14.2, DEPTH);
    for (const S of ARCADE) { const a = S.u0 + .5, b = S.u1 - .5, c = S.d0 + .5, e = S.d1 - .5, gaps = S.front.map(u => [u, 2.3]);
      run(S.d0, a, b, gaps); run(c, a, b, gaps); wall(a, c, a, e); wall(b, c, b, e); wall(a, e, b, e);
      for (const u of S.front) for (const s of [-1.15, 1.15]) wall(u + s, S.d0, u + s, c); } } block(WINGS.east[0] + .02, shop.u0, WINGS.d, DEPTH); block(shop.u1, WINGS.east[1], WINGS.d, DEPTH);
  for (const [u0, u1] of PAVILIONS) block(u0, u1, ROOMS.find(r => r.u0 === u0).d1, PAV.d1);
  // the open rooms: outer and inner face of each wall, broken at the doors
  for (const S of ROOMS) {
    const side = (u, from, to, doors) => { let v = from; for (const c of doors.slice().sort((a, b) => a - b)) { wall(u, v, u, c - 1.15); v = c + 1.15; } wall(u, v, u, to); };
    run(S.d0, S.u0, S.u1, S.front.map(u => [u, 2.3])); run(S.d0 + .5, S.u0 + .5, S.u1 - .5, S.front.map(u => [u, 2.3]));
    run(S.d1, S.u0, S.u1, S.back.map(u => [u, 2.3])); run(S.d1 - .5, S.u0 + .5, S.u1 - .5, S.back.map(u => [u, 2.3]));
    side(S.u0, S.d0, S.d1, S.west); side(S.u0 + .5, S.d0 + .5, S.d1 - .5, S.west); side(S.u1, S.d0, S.d1, S.east); side(S.u1 - .5, S.d0 + .5, S.d1 - .5, S.east);
    for (const u of S.front) for (const s of [-1.15, 1.15]) wall(u + s, S.d0, u + s, S.d0 + .5);
    for (const u of S.back) for (const s of [-1.15, 1.15]) wall(u + s, S.d1 - .5, u + s, S.d1);
    for (const [u, list] of [[S.u0, S.west], [S.u1 - .5, S.east]]) for (const d of list) for (const s of [-1.15, 1.15]) wall(u, d + s, u + .5, d + s);
  }
  for (const H of HOUSES) if (!H.room && !H.open) block(H.u0, H.u1, H.d0, H.d1);
  block(OVEST_EXT.u0, OVEST_EXT.u1, OVEST_EXT.d0, OVEST_EXT.d1);
  // Piazzale Ovest: the hall's four walls, both faces, open at the doors
  { const O = OVEST, five = O.doors.map(d => [d, 2.4]), three = [1, 2, 3].map(i => [O.d0 + 3.8 * (i + .5), 2.6]);
    const run_d = (u, gaps) => { let v = O.d0; for (const [c, w] of gaps) { wall(u, v, u, c - w/2); v = c + w/2; } wall(u, v, u, O.d1); };
    run_d(O.u1, five); run_d(O.u1 - .45, five); run_d(O.u0, three); run_d(O.u0 + .45, three);
    for (const [u, list, a, b] of [[null, five, O.u1 - .45, O.u1], [null, three, O.u0, O.u0 + .45]]) for (const [c, w] of list) for (const s of [-w/2, w/2]) wall(a, c + s, b, c + s);
    const gaps = [[O.side, 2.4], ...O.bar.map(u => [u, 2.3])];
    run(O.d1, O.u0, -51.6, [gaps[0]]); run(O.d1 - .45, O.u0 + .45, O.u1 - .45, gaps); run(O.d0 + .45, O.u0 + .45, O.u1 - .45, []); wall(O.u0, O.d0, O.u1, O.d0);
    for (const [c, w] of gaps) for (const s of [-w/2, w/2]) wall(c + s, O.d1 - .45, c + s, c === O.side ? O.d1 : -17);
    // no solid box over the hall: whatever stands in geo.solid stops the walker as a wall would, and shut all five doors
  }
  // the stall and the planters of the forecourt
  // (loose things, lib/station-breakables.js: their walls go when they do, so no solid box under them)
  const fence = (u0, u1, d0, d1) => { wall(u0, d0, u1, d0); wall(u1, d0, u1, d1); wall(u1, d1, u0, d1); wall(u0, d1, u0, d0); };
  fence(-76, -72.6, -28.2, -25.6); for (const u of [-93, -83]) fence(u, u + 3.2, -26.2, -25.3);
  // Piazzale Est: the entrance building with its doorways, the ticket counter, the water tower
  { const E = EST; run(E.d0, E.u0, E.u1, [E.front]); run(E.d1, E.u0, E.u1, E.back);
    wall(E.u0, E.d0, E.u0, E.d1); wall(E.u1, E.d0, E.u1, E.d1); fence(E.u0 + 2.3, E.u0 + 3.35, E.d0 + 3.4, E.d0 + 12.6);
    const ring = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2; return at(TOWER.u + Math.cos(a) * TOWER.r, TOWER.d + Math.sin(a) * TOWER.r); }); ring.forEach((p, i) => geo.addWall(p, ring[(i + 1) % 14]));
    for (const u of [STEPS.u0 + .12, STEPS.u1 - .12]) wall(u, STEPS.d0, u, STEPS.d1); }
  // the railing round the stair down to the western underpass: open only at its head, towards the doors
  { const S = OVEST_STAIR; wall(S.a0, S.b0, S.a1, S.b0); wall(S.a0, S.b1, S.a1, S.b1); wall(S.a0, S.b0, S.a0, S.b1); }
  // the columns of the covered forecourt
  for (let u = GALLERY.u0; u < GALLERY.u1 - .1; u += 6.08) for (const d of GALLERY.lantern) geo.addPost(...at(u + .2, d), .16);
  for (const [u, d, r] of shopPosts()) geo.addPost(...at(u, d), r);
  for (let u = PLATFORM.u0 + 1.2; u < PLATFORM.u1; u += 10) geo.addPost(...at(u, PLATFORM.d0 + 6.1), .15);
}
const OFFICE_RUN = DEPTH - 1.4;
const inHall = (u, d) => u > 0 && u < W && d > .02 && d < DEPTH - .02;
const inRoom = (u, d) => u > ROOM.u0 && u < ROOM.u1 && d > ROOM.d0 && d < ROOM.d1;

export async function add(ctx) {
  const O_boards = [];
  const { scene, geo, uniforms } = ctx, H = geo.height ? (x, z) => geo.height(x, z) : () => 0;
  replace(ctx);
  unbuild(geo, (x, z) => rebuilt(x, z) || REPLACED.some(([a, b]) => Math.abs(a - x) < 1.5 && Math.abs(b - z) < 1.5));
  solids(geo);
  // one level floor for the whole building, just over the highest ground it covers
  let base = -1e9; for (let u = -24; u <= W; u += 4) for (let d = 0; d <= DEPTH; d += 4) base = Math.max(base, H(...at(u, d)));
  for (const R of ROOMS) if (!R.kind) for (let u = R.u0; u <= R.u1; u += 4) for (let d = R.d0; d <= R.d1; d += 3) base = Math.max(base, H(...at(u, d)));
  for (const R of ARCADE) for (let u = R.u0; u <= R.u1; u += 2) for (let d = R.d0; d <= 7; d += 1) base = Math.max(base, H(...at(u, d)));
  for (let u = OVEST.u0; u <= OVEST.u1; u += 3) for (let d = OVEST.d0; d <= OVEST.d1; d += 3) base = Math.max(base, H(...at(u, d)));
  base += .03;
  // the western part and the front pavilions stand on ground of their own, further off: each house has its own floor level
  const level = (u0, u1, d0, d1) => { let y = -1e9; for (let u = u0; u <= u1 + 1e-6; u += (u1 - u0)/6) for (let d = d0; d <= d1 + 1e-6; d += (d1 - d0)/6) y = Math.max(y, H(...at(u, d))); return y + .03; };
  const palace = level(PALACE.u0, PALACE.u1, PALACE.d0, PALACE.d1), far = new Map(HOUSES.filter(h => h.room).map(h => [h.room, level(h.u0, h.u1, h.d0, h.d1)]));
  const baseOf = R => R.arcade ? base : R.kind ? far.get(R.id) ?? palace : base;
  let estY = base;
  geo.addSurface?.((x, z) => { const [u, d] = local(x, z);
    if (u > EST.u0 - .1 && u < EST.u1 + .1 && d > EST.d0 - .3 && d <= STEPS.d0) return estY - H(x, z);
    if (u > STEPS.u0 && u < STEPS.u1 && d > STEPS.d0 && d < STEPS.d1) { const low = H(...at(274, STEPS.d1)), i = Math.ceil((d - STEPS.d0) / (STEPS.d1 - STEPS.d0) * STEPS.n); return Math.max(0, estY + (low - estY) * i / STEPS.n - H(x, z)); }
    return 0; });
  geo.addSurface?.((x, z) => { const [u, d] = local(x, z); if (inHall(u, d) || inRoom(u, d) || u > OVEST.u0 - .1 && u < OVEST.u1 + .1 && d > OVEST.d0 && d < OVEST.d1) return base - H(x, z); const R = ROOMS.find(R => u > R.u0 && u < R.u1 && d > R.d0 - .1 && d < R.d1 + .1); if (ARCADE.some(S => u > S.u0 + .5 && u < S.u1 - .5 && d > S.d0 - .1 && d < S.d1 - .5)) return base - H(x, z); return R ? baseOf(R) - H(x, z) : 0; });
  const lift = (mesh, y = base) => { const g = mesh.geometry; g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + y), 1)); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); return mesh; };
  // ---- masonry
  const outside = placeMaterial(uniforms), inside = placeMaterial(uniforms), compile = inside.onBeforeCompile;
  inside.onBeforeCompile = s => { compile(s); s.fragmentShader = s.fragmentShader.replace('gGlow * uNight;', 'gGlow * uNight + diffuseColor.rgb * (.20 + .30 * uNight);'); };      // the rooms have their lamps on day and night
  inside.customProgramCacheKey = () => 'station-inside';
  outside.userData.kitGlass = inside.userData.kitGlass = GLASS;      // a fist cracks their windows (lib/panes.js)
  const group = new THREE.Group(), rooms = new THREE.Group(); scene.add(group, rooms); group.name = rooms.name = 'stazione';
  const make = async (parts, material, parent, { fixed = true, shadow = true, y = base } = {}) => {
    const K = new Kit(false); K.at(...at(W/2, DEPTH/2));
    let t = performance.now();
    for (const part of parts) for (const _ of part(K)) if (performance.now() - t > 12) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); }
    const g = K.geometry(); g.deleteAttribute('aAnchor');      // levels are set here, not by the terrain's settling
    const mesh = new THREE.Mesh(g, material); if (fixed) lift(mesh, y); mesh.castShadow = shadow; mesh.receiveShadow = shadow; parent.add(mesh); return mesh;
  };
  await make([central, wings, pavilions], outside, group);
  await make([K => shelter(K, PLATFORM)], outside, group, { fixed: false });
  const walls = new THREE.Group(); group.add(walls); await make([platformWalls], outside, walls);
  await make([hall, waitingRoom, K => shops(K, [...ROOMS.filter(R => !R.kind), ...ARCADE])], inside, rooms, { shadow: false });
  const west = new THREE.Group(); scene.add(west); west.name = 'stazione';
  let east;
  { const E = EST, y = estLevel(H, at); east = new THREE.Group(); scene.add(east); east.name = 'stazione'; estY = y;
    await make([K => estOutside(K, y - H(...at(274, STEPS.d1)))], outside, east, { y }); await make([estInside], inside, east, { shadow: false, y }); await make([waterTower], outside, east, { y: level(TOWER.u - 4, TOWER.u + 4, TOWER.d - 4, TOWER.d + 4) }); }
  await make([ovestOutside], outside, west); await make([ovestInside], inside, west, { shadow: false });
  await make([gallery], outside, west, { fixed: false });
  await make([K => house(K, { ...OVEST_EXT, skip: ['east'] })], outside, west, { y: level(OVEST_EXT.u0, OVEST_EXT.u1, OVEST_EXT.d0, OVEST_EXT.d1) });
  for (const h of HOUSES) { if (h.open) continue; const R = ROOMS.find(r => r.id === h.room), y = R ? baseOf(R) : level(h.u0, h.u1, h.d0, h.d1);
    await make([K => house(K, { ...h, doors: R || null })], outside, west, { y }); if (R) await make([K => shops(K, [R])], inside, west, { shadow: false, y }); }
  const inner = ROOMS.filter(R => R.kind && !far.has(R.id));
  const doors = { front: inner.find(R => R.id === 'atrio-ovest').front, back: inner.find(R => R.id === 'sala-ovest').back, west: inner.flatMap(R => R.id === 'servizi' ? [] : R.west), east: inner.flatMap(R => R.id === 'polfer' ? [] : R.east) };
  await make([K => house(K, { ...PALACE, doors, roof: false }), K => court(K, PALACE), K => palaceRoof(K, PALACE)], outside, west, { y: palace });
  await make([K => shops(K, inner)], inside, west, { shadow: false, y: palace });
  const furniture = furnish(ctx, [...ROOMS.filter(R => R.id !== 'edicola'), ...ARCADE], baseOf);
  // the places one can walk into, starred on the maps
  for (const [name, u, d, sub] of [['Caffè del Piazzale', -41.8, -50, 'Bologna Centrale'], ['B-café', -4, 6, 'Bologna Centrale'], ['KIKA', -28, 8, 'Bologna Centrale'], ['Burger Kong', 80.6, -50, 'Piazza delle Medaglie d\'Oro'], ['Atrio Ovest · biglietteria', -82.5, -12, 'Bologna Centrale'], ['Stazione Ovest · atrio', -40, -26.9, 'Piazzale Ovest'], ['Piazzale Est · biglietteria', 272, -13, 'via Iacopo Barozzi'],
    ['Sala d\'attesa Ovest', -82.5, 15.5, 'Bologna Centrale'], ['Polizia Ferroviaria', -96.4, 1.7, 'Bologna Centrale'], ['Bagni e deposito bagagli', -68.6, 1.7, 'Bologna Centrale']]) { const [x, z] = at(u, d); registerVisitable(ctx, { name, x, z, yaw: -.18, sub }); }
  stationProps(ctx, rooms);      // benches and seats of the hall and the waiting room are loose
  const triangles = [group, rooms].map(g => g.children.reduce((n, m) => n + (m.geometry?.index.count || 0)/3, 0));
  // ---- painted pieces, in the frame of the facade: x = u, y, z = -d
  const front = new THREE.Vector2(...at(0, 0));
  // (`keep`: a place of memory, or carried by something else; every other panel can be knocked off)
  const painted = [];
  const panel = (w, h, u, y, d, map, { turn = 0, parent = group, glow = .25, rough = .8, side = THREE.FrontSide, opacity = 1, keep = false } = {}) => {
    const material = new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: glow, side, transparent: opacity < 1, opacity });
    const g = new THREE.PlaneGeometry(w, h); if (turn) g.rotateY(turn); g.translate(u, y, -d); g.rotateY(ROT); g.translate(front.x, 0, front.y);
    const mesh = new THREE.Mesh(g, material); lift(mesh); parent.add(mesh); if (!keep) painted.push(mesh); return mesh;
  };
  const back = Math.PI;
  // Piazzale Est: the white board over the door, and inside the names and the trains
  { const E = EST, y = estY - base, f = E.front[0];
    panel(7.4, 1.05, f - 4, y + 4.32, E.d0 - .86, art.sign('BOLOGNA C.  PIAZZALE EST', { bg: '#f4f3ee', fg: '#20308c' }), { glow: .4 });
    panel(3.4, .42, f, y + 3.45, E.d0 + .4, art.sign('Uscita · via Barozzi', { bg: '#1c6b3c' }), { turn: back, glow: .6 });
    panel(3, .42, 266, y + 3.45, E.d1 - .4, art.sign('Binari 1–4 Est', { bg: '#143c8c' }), { glow: .6 });
    panel(3, .42, f, y + 3.45, E.d1 - .4, art.sign('Binari 1–4 Est', { bg: '#143c8c' }), { glow: .6 });
    panel(4, .5, E.u0 + .42, y + 2.9, E.d0 + 8, art.sign('Biglietteria', { bg: '#143c8c' }), { turn: -Math.PI / 2, glow: .5 });
    const b = art.board('PARTENZE '); O_boards.push(b); panel(4.4, 1.6, 272, y + 2.7, E.d1 - .4, b, { glow: .9 }); }
  // Piazzale Ovest: departure times in the fanlights of the five doors, the big boards over the way to the platforms
  { const fan = [0, 1].map(i => art.board(i ? 'ARRIVI  ' : 'PARTENZE'));
    O_boards.push(...fan);
    OVEST.doors.forEach((d, i) => panel(1.9, .72, OVEST.u1 + .34, 4.05, d, fan[i % 2], { turn: Math.PI / 2, parent: west, glow: .9 }));
    for (const [i, t] of ['ARRIVI ', 'PARTENZE '].entries()) { const b = art.board(t); O_boards.push(b); panel(5.2, 1.9, OVEST.u0 + .6, 6.4 , OVEST.d0 + 6.6 + i * 5.8, b, { turn: Math.PI / 2, parent: west, glow: .9 }); }
    panel(3.2, .42, OVEST.u0 + .55, 5.15, (OVEST.d0 + OVEST.d1) / 2, art.sign('Piazzale Ovest  →', { bg: '#143c8c' }), { turn: Math.PI / 2, parent: west, glow: .6 });
    panel(2.3, .36, OVEST.u1 + .05, 3.25, OVEST.doors[4], art.sign('Assistenza clienti', { bg: '#1b57b5' }), { turn: Math.PI / 2, parent: west, glow: .5 });
    panel(2.6, .42, OVEST.u1 - .52, 5.15, (OVEST.d0 + OVEST.d1) / 2, art.sign('←  Piazza · Taxi', { bg: '#143c8c' }), { turn: -Math.PI / 2, parent: west, glow: .6 });
    OVEST.bar.forEach((u, i) => panel(2.6, .4, u, 4.75, OVEST.d1 - .52, art.sign(i ? 'VYTTA' : 'BAR · CAFFÈ', { bg: '#15120f', fg: '#e8d7a6' }), { parent: west, glow: .5 }));
    for (const u of [-56.5, -48.9, -41.3]) panel(2.8, .4, u, 3.6, OVEST.d0 + .62, art.sign(u < -50 ? 'Itallo · biglietti' : 'VYTTA', { bg: u < -50 ? '#8a1030' : '#15120f', fg: '#f3e6c4' }), { turn: back, parent: west, glow: .5 });
    for (const s of [-1, 1]) panel(3.6, .55, GALLERY.u0 + 1.5 + s * .03, 3.9, -26.6, art.sign('Piazzale ovest', { bg: '#143c8c' }), { turn: s * Math.PI / 2, parent: west, glow: .4 }); }
  // the plaque on the facade of the west wing (glass, outside) and the one beside the breach (marble, inside)
  panel(1.9, 2.05, -15.45, 2.55, WINGS.d - .06, art.plaque(true), { glow: .12, rough: .35 });
  panel(2.2, 2.36, ROOM.plaque, 2.38, ROOM.d1 - .42 - .045, art.plaque(false), { parent: rooms });
  // the signs of the entrance hall, the shop signs under the wing's canopy: one picture, one mesh per group
  const atlas = art.hallAtlas(), signs = (list, parent) => {
    const pos = [], nor = [], uv = [], idx = [], specs = [];
    for (const [name, w, h, u, y, d, turn] of list) {
      const [x0, y0, x1, y1] = atlas.uv[name], n = pos.length / 3, c = Math.cos(turn), s = Math.sin(turn), [ax, az] = at(u, d), [bx, bz] = at(u + s, d - c);
      for (const [dx, dy, tu, tv] of [[-w/2, -h/2, x0, y0], [w/2, -h/2, x1, y0], [w/2, h/2, x1, y1], [-w/2, h/2, x0, y1]]) { const [x, z] = at(u + dx * c, d + dx * s); pos.push(x, y + dy, z); nor.push(bx - ax, 0, bz - az); uv.push(tu, tv); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      const flat = Math.abs(c) > .5;
      specs.push({ at: [ax, az], yaw: ROT, y: [y - h/2 - .01, y + h/2 + .01], half: flat ? [w/2 + .01, .02] : [.02, w/2 + .01], mass: 5, floor: 0 });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const holder = new THREE.Group(), mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: atlas.texture, roughness: .6, emissive: '#ffffff', emissiveMap: atlas.texture, emissiveIntensity: .45 })); lift(mesh); holder.add(mesh); parent.add(holder); return [holder, specs];
  };
  const turnW = Math.PI / 2, turnE = -Math.PI / 2, S = HALL_STAIR, mid = (S.d0 + S.d1) / 2;
  const hallSigns = signs([
    ['binari', 2.6, .42, .83, 3.45, mid, turnW], ['directions', 3.3, .92, S.a0 + .06, 1.5, mid, turnW],
    ['screen', 4.6, 2.3, .66, 5.45, 6.4, turnW], ['banner', 4.2, 1.35, .66, 4.55, 14.6, turnW],
    ['servizi', 2.2, .9, .66, 3.5, 13.1, turnW], ['lift', 1.3, .3, .78, 2.75, 13.05, turnW], ['estintore', .46, .56, .66, 2.45, 11.34, turnW],
    ['notice', .62, .42, .66, 1.9, 5.85, turnW], ['rules', .5, .66, .66, 1.3, 5.75, turnW], ['tabacchi', 3.6, .55, .78, 2.95, 16.35, turnW], ['tsign', .7, .7, .66, 3.75, 15, turnW],
    ['office', OFFICE_RUN, .58, OFFICE.u - .15, 3.03, DEPTH / 2, turnE], ['gate', 2.3, .3, OFFICE.u - .78, 2.775, (OFFICE.entries[0][0] + OFFICE.entries[0][1]) / 2, turnE],
    ...[[0, -1, 0], [0, 1, Math.PI]].map(([, k, t]) => ['italo', 2.6, .4, (ITALO[0] + ITALO[1]) / 2, 2.54, k < 0 ? ITALO[2] - .03 : ITALO[3] + .03, t]),
    ['italo', 2.1, .4, ITALO[0] - .03, 2.54, (ITALO[2] + ITALO[3]) / 2, turnE], ['italo', 2.1, .4, ITALO[1] + .03, 2.54, (ITALO[2] + ITALO[3]) / 2, turnW],
    ['totem', .8, 1.9, TOTEM[0], 1.45, TOTEM[1] - .07, 0], ['totem', .8, 1.9, TOTEM[0], 1.45, TOTEM[1] + .07, Math.PI],
    ['promo', .88, 1.9, PROMO[0], 1.05, PROMO[1] + .06, Math.PI], ['promo', .88, 1.9, PROMO[0], 1.05, PROMO[1] - .06, 0],
    ['ovest', 2.7, .36, (AXES[1] + AXES[2]) / 2, 4.62, DEPTH - .82, 0], ['est', 2.7, .36, (AXES[6] + AXES[7]) / 2, 4.62, DEPTH - .82, 0],
  ], rooms);
  const wingSigns = signs([...[-30, -26].map(u => ['kika', 1.7, .42, u, 3.3, WINGS.d - .02, 0]), ...[-6, -2].map(u => ['cafe', 1.7, .42, u, 3.3, WINGS.d - .02, 0])], group);
  // the breach is closed by a pane of glass
  const glass = new THREE.MeshStandardMaterial({ color: '#bcd4d8', transparent: true, opacity: .14, roughness: .1, side: THREE.DoubleSide, depthWrite: false });
  { const w = ROOM.breach[1] - ROOM.breach[0] + .8, g = new THREE.PlaneGeometry(w, 4.75); g.translate((ROOM.breach[0] + ROOM.breach[1])/2, 2.37, -(ROOM.d1 - .2)); g.rotateY(ROT); g.translate(front.x, 0, front.y); rooms.add(lift(new THREE.Mesh(g, glass))); }
  // signs
  panel(3.4, .42, ROOM.front, 4.04, WINGS.d - 3.16, art.sign("SALA D'ATTESA"), { glow: .5 });
  panel(3.2, .42, ROOM.back, 4.4, ROOM.d1 + .06, art.sign("SALA D'ATTESA"), { turn: back, glow: .5 });
  panel(2.6, .34, ROOM.back, 4.4, ROOM.d1 - .47, art.sign('BINARIO 1  →', {}), { parent: rooms, glow: .5 });
  // the departure and arrival boards: one band right across the platform wall
  const boards = [art.board('ARRIVI'), art.board('PARTENZE ')];
  for (let i = 0; i < 6; i++) panel(5.3, 1.9, 3.5 + i*5.36, 6.08, DEPTH - .62 - .18, boards[i < 3 ? 0 : 1], { parent: rooms, glow: .9 });
  const digital = art.digital(); panel(3.1, 1.16, W/2, 8.7, -PORCH - .09, digital, { glow: .9, keep: true });      // goes with its housing
  panel(4, .5, 6, 3.9, PLATFORM.d0 + 7.6, art.sign('Bologna Centrale', { font: 56 }), { side: THREE.DoubleSide });
  panel(1.1, 1.1, 14, 3.6, PLATFORM.d0 + 7.6, art.sign('1', { w: 96, h: 96, font: 70 }), { side: THREE.DoubleSide });
  for (const R of ROOMS.filter(R => !R.kind)) { const mu = (R.u0 + R.u1) / 2, pav = R.d1 < 0;
    if (pav) panel(5.2, .55, mu, 5.85, R.d0 - .24, art.sign(R.sign, { bg: '#5c1f1a' }), { glow: .5 });
    else { panel(4.8, .5, R.back[0] + 2, 5.75, R.d1 + .22, art.sign(R.sign, { bg: '#5c1f1a' }), { turn: back, glow: .5 }); }
    panel(3.2, .4, pav ? mu : mu - 3, 4.45, R.d1 - .53, art.sign(R.sign, { bg: '#5c1f1a' }), { parent: rooms, glow: .5 }); }
  // the signs of the western rooms and the front pavilions, over their doors
  for (const R of ROOMS) if (R.kind) { const y = baseOf(R), burger = R.kind === 'burger', sign = art.sign(R.sign, { bg: burger ? '#d62300' : '#5c1f1a', fg: burger ? '#fff3da' : undefined, w: 768, h: 64, font: 42 }), mu = (R.u0 + R.u1) / 2;
    const hang = (w, h, u, yy, d, turn) => { const m = panel(w, h, u, yy, d, sign, { parent: west, glow: .6, turn }); lift(m, y); };
    if (far.has(R.id)) { hang(9, .75, mu, 5.75, R.d0 - .24, 0); if (R.west.length) hang(7, .6, R.u0 - .24, 5.75, R.west[0], -Math.PI / 2); if (R.east.length) hang(7, .6, R.u1 + .24, 5.75, R.east[0], Math.PI / 2); }
    else if (R.id === 'atrio-ovest') hang(11, .75, mu, 5.75, R.d0 - .24, 0);
    else if (R.id === 'sala-ovest') hang(9, .65, mu, 5.75, R.d1 + .22, back);
    if (R.id === 'atrio-ovest') hang(5, .42, mu, 4.45, R.d1 - .53, 0); else if (R.id === 'sala-ovest') hang(5, .42, mu, 4.45, R.d0 + .53, back); else if (R.id === 'polfer') hang(4.4, .42, R.u1 - .53, 4.45, 1.7, -Math.PI / 2); else if (R.id === 'servizi') hang(4.4, .42, R.u0 + .53, 4.45, 1.7, Math.PI / 2); }
  // café tables on platform 1, before the wing's arches
  { const T = new Kit(false); T.at(...at(W/2, DEPTH/2)); frame(T, 0, 0, W, 0);
    for (let u = 45; u < 58; u += 3.2) { T.sub(0, H(...at(u, 20.6)) + .3 - base, 0, 0, () => { T.rod([u, 0, -20.6], [u, .74, -20.6], .04, .04, 30, '#2c2e31', 6); T.box(u - .4, u + .4, .74, .78, -21, -20.2, 30, '#b98a5a', { back: true, bottom: true });
      for (const s of [-.7, .7]) { T.box(u + s - .2, u + s + .2, .44, .48, -20.8, -20.4, 30, '#1d1b1a', { back: true, bottom: true }); T.box(u + s*1.28 - .03, u + s*1.28 + .03, .48, .95, -20.8, -20.4, 30, '#1d1b1a', { back: true }); for (const x of [-.16, .16]) for (const z of [-.16, .16]) T.rod([u + s + x, 0, -20.6 + z], [u + s + x, .45, -20.6 + z], .018, .018, 30, '#1d1b1a', 4); }
      });
      geo.addPost(...at(u, 20.6), .5); }
    const g = T.geometry(); g.deleteAttribute('aAnchor'); group.add(lift(new THREE.Mesh(g, outside))); }
  // ---- the clocks: the west one stands at 10:25, the hour of the bomb; the east one keeps the city's time
  const face = art.clockFace(), black = new THREE.MeshBasicMaterial({ color: '#15171c' });
  const hand = (len, w, u) => { const g = new THREE.BoxGeometry(w, len, .02); g.translate(0, len*.38, 0); const m = new THREE.Mesh(g, black); const n = g.attributes.position.count; g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(n).fill(4096 + base), 1));
    const [x, z] = at(u, -.76); m.position.set(x, 14, z); m.rotation.order = 'YXZ'; m.rotation.y = ROT; group.add(m); return m; };
  const turn = (hands, minutes) => { hands[0].rotation.z = -(minutes % 720)/720*Math.PI*2; hands[1].rotation.z = -(minutes % 60)/60*Math.PI*2; };
  for (const u of [-.12, W + .12]) { const g = new THREE.CircleGeometry(.6, 32); g.translate(u, 14, .735); g.rotateY(ROT); g.translate(front.x, 0, front.y); group.add(lift(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: face, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: .28, roughness: .5 })))); }
  const stopped = [hand(.36, .06, -.12), hand(.55, .04, -.12)], live = [hand(.36, .06, W + .12), hand(.55, .04, W + .12)];
  turn(stopped, 10*60 + 25);
  const hands = { stop: false };
  // ---- the pavements: platform 1 with its yellow line, and the paving before the doors
  const G = new Ground();
  for (let u = PLATFORM.u0; u < PLATFORM.u1; u += 10) {
    const e = Math.min(u + 10, PLATFORM.u1), q = (d0, d1, k, c) => G.poly([[at(u, d0), at(e, d0), at(e, d1), at(u, d1)]], k, c);
    q(u < 90 && e > -52 ? DEPTH : 20, 26.3, 3, '#bebbb4'); q(26.3, 26.55, 3, '#d9b53c'); q(26.55, 27.1, 1, '#8d8980');
  }
  for (let u = GALLERY.u0; u < GALLERY.u1 - .1; u += 6.08) G.poly([[at(u, GALLERY.d0), at(u + 6.08, GALLERY.d0), at(u + 6.08, GALLERY.d1), at(u, GALLERY.d1)]], 1, '#aaa49a');
  for (let u = 0; u < W - 1; u += 6.4) G.poly([[at(u, -PORCH - .9), at(Math.min(W, u + 6.4), -PORCH - .9), at(Math.min(W, u + 6.4), 0), at(u, 0)]], 1, '#b7aa98');
  const paving = new THREE.Mesh(G.geometry(), groundMaterial(uniforms)); paving.renderOrder = -6.4; paving.receiveShadow = true; scene.add(paving); ctx.terrain?.adopt(paving);
  // ---- everything that hangs or stands on the masonry comes off it; the rooms built apart at their own levels too
  breakable.panels(ctx, painted);
  breakable.facade(ctx, group, { base, H, hands, roof: PLATFORM.roof });
  breakable.platformWalls(ctx, walls, PLATFORM_LAMPS, POSTBOXES);
  // the shop windows in the arches of platform 1: one mesh, one picture
  { const pos = [], nor = [], uv = [], idx = [], map = art.shopAtlas();
    SHOPFRONTS.forEach(([u, d, y], i) => {
      const n = pos.length / 3, k = (i * 5) % 12, x0 = (k % 4) / 4, y1 = 1 - Math.floor(k / 4) * 341 / 1024, [a, b] = at(u, d), [c, e] = at(u, d + 1), dn = d + .04;
      for (const [du, h, s, t] of [[1.1, 0, 0, 0], [-1.1, 0, 1, 0], [-1.1, 3.1, 1, 1], [1.1, 3.1, 0, 1]]) { const [x, z] = at(u + du, dn); pos.push(x, y + h, z); nor.push(c - a, 0, e - b); uv.push(x0 + s / 4, y1 - (1 - t) * 341 / 1024); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const shops = new THREE.Group(), mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: .5, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .35 })); lift(mesh); shops.add(mesh); group.add(shops);
    breakable.shopfronts(ctx, shops, SHOPFRONTS); }
  facadeFlags(ctx, group, base);
  breakable.inside(ctx, rooms);
  for (const [holder, specs] of [hallSigns, wingSigns]) carveProps(ctx, holder, specs);
  breakable.shops(ctx, west, ROOMS.filter(R => R.kind));
  breakable.ovest(ctx, west);
  breakable.est(ctx, east);
  ctx.shadowsDirty = true;
  // ---- per frame: only the clock, a repaint when the minute changes, and the rooms switched off when far away
  const [cx, cz] = at(W/2, DEPTH/2); let minute = -1, lit = false;
  // who serves and who sits in the rooms: still figures, facing what they are busy with
  const o = at(0, 0), facing = (du, dd) => { const [x, z] = at(du, dd); return Math.atan2(o[0] - x, o[1] - z); }, folk = [];
  const put = (u, d, du, dd, sit) => folk.push({ u, d, y: .03, yaw: facing(du, dd), sit });
  for (const R of ROOMS.filter(r => r.id === 'edicola')) { const a = R.u0 + .5, b = R.u1 - .5, c = R.d0 + .5, e = R.d1 - .5, mu = (a + b)/2;
    if (R.id === 'edicola') { put(b - .8, (c + e)/2, -1, 0); put(a + 3, (c + e)/2 - 1.1, 0, 1); put(a + 10.2, (c + e)/2 + 1.1, 0, -1); }
    else { put(mu - 1.5, e - .6, 0, -1); put(mu + 1.6, e - 2.5, 0, 1); put(mu - .4, e - 2.5, .4, 1); put(a + 1.65, c + 2.6, 1, 0, true); put(a + 3.15, c + 2.6, -1, 0, true); put(b - 1.65, c + 6.2, -1, 0, true); } }
  for (const [u, d, du, dd] of [[-57, -34.6, 0, -1], [-55.6, -34.4, 0, -1], [-44, -32, 1, .3], [-43.1, -32.3, -1, -.2], [-51, -24, -1, 0], [-36, -31, 1, 0], [-60, -30, -1, 0]]) put(u, d, du, dd);
  // the entrance hall: travellers under the boards and at the machines, clerks in the ticket office and at the desks
  for (const [u, d, lu, ld, sit] of [[12, 15.6, 0, 1], [12.8, 15.9, .2, 1], [22.4, 14.8, 0, 1], [21.6, 16.1, -.1, 1], [26.6, 14.2, 0, 1], [9.4, 17, 0, 1], [25.2, 2, 0, -1], [13.3, 2, 0, -1], [8, 5, 1, .3], [9, 5.3, -1, -.3],
    [24.5, 6, 0, -1], [31.9, 4.6, 1, 0], [32, 10, 1, 0], [32.1, 16.2, 1, 0], [15, 10.2, 0, 1], [23.6, 11.5, 0, -1], [2.7, 15.4, -1, 0], [34.6, 4.8, 1, 0], [34.6, 10, 1, 0]]) put(u, d, lu, ld, sit);
  for (const d of [2.2, 4.8, 10, 16.3]) put(36.6, d, -1, 0);
  put(15, 12.2, 0, -1); put(1.35, 15.8, 1, 0);
  const crowd = figures(ctx, folk, base, at, 0);
  // seats for the walker (lib/sit.js): the red seats of the waiting room
  { const S = sitting(ctx), venue = S.venue({ name: 'Bologna Centrale' }), all = [];
    const put = (u, d, du, dd) => { const [x, z] = at(u, d); all.push({ x, z, h: .48, yaw: facing(du, dd), floor: base, venue, taken: () => folk.some(f => f.sit && Math.hypot(f.u - u, f.d - d) < .5) }); };
    for (const [u, s] of [[ROOM.u0 + .67, 1], [ROOM.u1 - .67, -1]]) for (let d = ROOM.d0 + .42 + 2; d < ROOM.d1 - .42 - 3.6; d += .68) put(u, d + .29, s, 0);
    S.add((x, z, feet, push) => { for (const q of all) if (Math.abs(x - q.x) < 4 && Math.abs(z - q.z) < 4) push(q); });
  }
  ctx.station = { base, at, local, triangles };
  return () => {
    const c = ctx.camera.position, dist = Math.hypot(c.x - cx, c.z - cz);
    rooms.visible = dist < 160; furniture(.016);
    crowd.update(c.x, c.z, .03, dist < 120);
    const m = Math.floor((((ctx.time % 24) + 24) % 24)*60);
    if (m !== minute && dist < 250) { minute = m; if (!hands.stop) turn(live, m); digital.paint(m); for (const b of boards) b.paint(m, ctx.trains?.departures); for (const b of O_boards) b.paint(m, ctx.trains?.departures); }
    if (!lit && ctx.lights) { lit = true;
      for (const u of [AXES[1], AXES[3], AXES[5], AXES[7]]) { const [x, z] = at(u, -2.6); ctx.lights.add({ x, y: 6.2, z, color: '#ffd29a', intensity: 1.1, radius: 11, night: true }); }
      for (const [u, d] of [[W/2 - 9, 9], [W/2 + 9, 9], [-40, -27], [-55, -27], [263, -13], [279, -13], [(ROOM.u0 + ROOM.u1)/2, 12], ...ROOMS.map(R => [(R.u0 + R.u1)/2, (R.d0 + R.d1)/2])]) { const [x, z] = at(u, d); ctx.lights.add({ x, y: 4.8, z, color: '#ffe3bc', intensity: .8, radius: 10, night: true }); }
    }
  };
}
