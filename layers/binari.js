// Bologna Centrale past the station building: the platforms of the through lines and of the western and eastern stubs,
// the underpasses, the Kiss&Ride street and the Alta Velocita station 23 m down. Plan in lib/binari-plan.js.
//
// As at the Cinema Modernissimo, below ground this layer drives the walker itself (ctx.driver) on its own floors, one
// above the other, and only those levels are drawn. From the platforms the stairs show through holes cut in the paving.
import { addPit } from '../lib/pits.js';
import { sitting } from '../lib/sit.js';
import { unbuild } from '../lib/station-plan.js';
import * as THREE from 'three';
import { bakedRoom } from '../lib/rooms.js';
import { textures, Signs, departures, platformBoards, frame, Bake } from '../lib/binari-kit.js';
import { underpasses, kissAndRide, hall, altaVelocita } from '../lib/binari-under.js';
import { build, solids, platformY, PLATFORMS, BENCHES, BOARDS } from '../lib/binari-surface.js';
import { figures } from '../lib/binari-people.js';
import { stationCrowd } from '../lib/station-crowd.js';
import { taxiRank } from '../lib/taxi-rank.js';
import { stationBelow } from '../lib/station-below.js';
import { stationStorey } from '../lib/binari-storey.js';
import { portalDepthReset } from '../lib/interior.js';
import { binariProps } from '../lib/indoor-places.js';
import { carveProps, indoorProps } from '../lib/indoor.js';
import * as P from '../lib/binari-plan.js';
import { stationDamage } from '../lib/binari-damage.js';
import { drive } from '../lib/binari-drive.js';
import { movingSteps, balustrades, showRails, escalatorTime } from '../lib/station-escalators.js';
import { stationLifts } from '../lib/station-lifts.js';
import { boxes } from '../lib/driving.js';
import { carracci, CC_BENCHES, CC_WAITING, FENCE } from '../lib/station-carracci.js';
import { roof, ROOF } from '../lib/station-roof.js';

const { at, local, STAIRS, CARRACCI, FIRST, footprint, stairY, canStand, floorAt, LEVEL } = P;
const { under: U, kiss: K, hall: H_, av: A } = LEVEL;
const UNDER = 2, EYE = 1.7, HALLD1 = P.HALL.d1;
const O = at(0, 0), AXIS_U = [at(1, 0)[0] - O[0], at(1, 0)[1] - O[1]], AXIS_D = [at(0, 1)[0] - O[0], at(0, 1)[1] - O[1]];
// the yaw of somebody looking (du, dd) in the station frame: yaw 0 looks toward -z
const yawFace = (du, dd) => Math.atan2(-(du * AXIS_U[0] + dd * AXIS_D[0]), -(du * AXIS_U[1] + dd * AXIS_D[1]));

export async function add(ctx) {
  const { scene, geo, camera, renderer } = ctx, H = geo.height ? (x, z) => geo.height(x, z) : () => 0;
  const base = ctx.station?.base ?? H(...at(19, 9)) + .03, mouths = STAIRS.filter(S => S.surf);
  for (const S of mouths) { S.f = footprint(S); S.lid = S.indoor ? .03 : S.street || S.platform === FIRST ? 0 : LEVEL.top;
    const m = (S.b0 + S.b1) / 2; S.ends = [S.a0, S.a1].map(a => H(...at(...(S.axis === 'u' ? [a, m] : [m, a])))); }          // kept: looked at every frame
  for (const S of mouths) { const [u0, u1, d0, d1] = S.f; addPit(geo, [at(u0, d0), at(u1, d0), at(u1, d1), at(u0, d1)]); }
  for (const S of mouths) if (!S.indoor) S.y1 = H(...at(...(S.axis === 'u' ? [S.a1, (S.b0 + S.b1) / 2] : [(S.b0 + S.b1) / 2, S.a1]))) + (S.street || S.platform === FIRST ? 0 : LEVEL.top) - base;

  // the block of the map on via de' Carracci gives way to the glazed entrance, seen and walked
  const av = (x, z) => { const [u, d] = local(x, z), E = P.ENTRANCE; return u > E.u0 - 3 && u < E.u1 + 4 && d > E.d0 - 3 && d < E.d1 + 2; };
  unbuild(geo, av);
  // the map's generic platform roofs give way to ours
  { const previous = ctx.sift, ours = ring => { let x = 0, z = 0; for (const p of ring) { x += p[0]; z += p[1]; } const [u, d] = local(x / ring.length, z / ring.length); return u > -440 && u < 470 && d > -36 && d < 106 && (d > 27.5 || d < 12 || u < -100 || u > 240); };
    ctx.sift = (name, data) => { if (previous) data = previous(name, data); if (name.startsWith('t/')) for (const v of Object.values(data)) v.b = v.b.map(b => { const xs = b.p[0].map(q => q[0]), zs = b.p[0].map(q => q[1]);
        return av((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2) ? { ...b, k: 'roof', h: -1.5, gf: undefined, mer: undefined, pal: undefined } : b.k === 'roof' && ours(b.p[0]) ? { ...b, h: -1.5 } : b; });
      else if (name === 'lamps') {                              // no street lamp stands on a platform or in a ramp
        const l = data.lamps, keep = [];
        for (let j = 0; j < l.length; j += 7) { const [u, d] = local(l[j + 1] / 10, l[j + 2] / 10); if (!onStation(u, d) && !P.driveAt(u, d, 1.5)?.s[5]) keep.push(...l.slice(j, j + 7)); }
        data = { ...data, lamps: keep }; }
      return data; }; }
  // platforms, the glazed entrance: nothing of the street belongs there
  function onStation(u, d) { const E = P.ENTRANCE; return (u > ROOF.west && u < ROOF.gate && d > ROOF.south && d < 158.8) || PLATFORMS.some(p => u > p.u0 - 3 && u < p.u1 + 3 && d > P.edge0(p, u) - 1.5 && d < P.edge1(p, u) + 1.5) || (u > -240 && u < 205 && d > 18.5 && d < 30) || (u > FENCE && u < E.u1 && d > E.d0 && d < E.d1 + 2); }

  solids(geo, at);
  const storey = geo.addStorey?.(stationStorey(base, H));
  geo.addSurface?.((x, z) => { const [u, d] = local(x, z); return platformY(u, d); });

  const cars = drive(ctx, base, mouths); for (const [x, d] of cars.columns) P.block(x, d, .8, .8, K);
  // the map's blocks give way to the trenches of the ramps too
  unbuild(geo, (x, z) => { const [u, d] = local(x, z), q = P.driveAt(u, d, 7); return !!q && q.s[5]; });
  const T = textures(), signs = new Signs(4096), zones = {};
  const pause = () => new Promise(r => setTimeout(r, 0));
  const fixed = mesh => { const g = mesh.geometry; g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + base), 1)); mesh.frustumCulled = false; return mesh; };
  const basic = o => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, ...o });
  const signMat = basic({ map: signs.tex, toneMapped: false }), made = new Map();
  const inMat = (key, map) => { if (key === 'signs') return signMat; let m = made.get(key); if (!m) { made.set(key, m = bakedRoom(basic({ map, side: THREE.DoubleSide }), 1.2, .38, 1.15)); if (key === 'glass') m.userData.decal = true; } return m; };
  // what can be knocked off, level by level; carved once everything is drawn
  const moving = [], rails = [], loose = new Map(), more = (g, list) => (loose.get(g) || loose.set(g, []).get(g)).push(...list);
  for (const [name, maker] of [['under', underpasses], ['kiss', kissAndRide], ['hall', hall], ['av', altaVelocita]]) {
    const g = frame(scene, 'binari-' + name); zones[name] = g;
    const made = maker(T, signs); if (name === 'kiss') cars.meshes(made);
    more(g, made.loose);
    for (const m of made.meshes(inMat)) { fixed(m); m.renderOrder = 814; m.layers.enable(UNDER); g.add(m); }
    g.visible = false;
    if (made.belts) { const steps = frame(scene, 'binari-steps-' + name); const b = balustrades(made.belts, base, inMat('glass', T.glass[0])); rails.push(...b.pieces); steps.add(movingSteps(made.belts, base), b.mesh); steps.visible = false; moving.push([steps, g]); }
    await pause();
  }
  // ---- the platforms
  const up = frame(scene, 'binari-platforms'), lamps = new Map(), glow = new THREE.Color();
  const [B, L] = build(T, signs); cars.surface(B, signs);
  more(up, B.loose); more(up, L.loose);
  const lambert = (key, map) => { if (key === 'signs') return signMat; return new THREE.MeshLambertMaterial({ userData: key === 'glass' ? { decal: true } : {}, map, vertexColors: true, side: THREE.DoubleSide, ...(key === 'glass' ? { transparent: true, opacity: .4, depthWrite: false } : {}) }); };
  for (const m of B.meshes(lambert)) { m.receiveShadow = true; up.add(m); }
  for (const m of L.meshes((key, map) => { const mat = basic({ map, fog: true }); lamps.set(key, mat); return mat; })) up.add(m);

  // ---- the entrance on via de' Carracci
  const gate = carracci(ctx, { T, lambert }); more(gate.group, gate.loose);
  // ---- and all round it the roof of the AV station, between the tracks and the street
  const deck = ctx.stationRoof = roof(ctx, { T, lambert }); for (const q of deck.groups) more(q.group, q.loose);

  // ---- departure boards, above and below
  const platformNames = ['1', '3', '4', '6', '7', '8', '9', '10', '2 Ovest', '1 Est', '16', '18'];
  const board = departures(platformNames), boardAV = departures(['16', '17', '18', '19']), boardPlat = platformBoards();
  const boards = (list, texture, parent, under) => {
    const S = new Bake(T);
    for (const [u, y, d, along, w, hang, row] of list) { const h = w / (row === undefined ? 2 : 4), o = { uv: row === undefined ? [0, 0, 1, 1] : [0, .75 - row * .25, 1, 1 - row * .25], glow: true };
      if (along === 'u') { S.quad('b', [u - w / 2, y, d - .08], [u + w / 2, y, d - .08], [u + w / 2, y + h, d - .08], [u - w / 2, y + h, d - .08], '#fff', o); S.quad('b', [u + w / 2, y, d + .08], [u - w / 2, y, d + .08], [u - w / 2, y + h, d + .08], [u + w / 2, y + h, d + .08], '#fff', o); }
      else { S.quad('b', [u - .08, y, d + w / 2], [u - .08, y, d - w / 2], [u - .08, y + h, d - w / 2], [u - .08, y + h, d + w / 2], '#fff', o); S.quad('b', [u + .08, y, d - w / 2], [u + .08, y, d + w / 2], [u + .08, y + h, d + w / 2], [u + .08, y + h, d - w / 2], '#fff', o); }
      S.rod('rod', [u, y + h, d], [u, hang ?? y + h + .45, d], .05, '#44484d');
      const a = along === 'u' ? h + .02 : .12, b = along === 'u' ? .12 : h + .02; S.prop(u - a, u + a, y - .01, (hang ?? y + h + .45) + .01, d - b, d + b, { mass: 25, floor: under ? parent === zones.under ? U : parent === zones.hall ? H_ : A : platformY(u, d) }); }
    more(parent, S.loose);
    for (const m of S.meshes(key => key === 'b' ? basic({ map: texture, toneMapped: false }) : basic({}))) { if (under) { fixed(m); m.renderOrder = 814; m.layers.enable(UNDER); } parent.add(m); }
  };
  boards(BOARDS.map(b => [b.u, 2.9, P.mid(b.p, b.u), 'd', 2.4]), board, up, false);
  boards([[-12, U + 1.9, 36, 'u', 1.6], [-97, U + 1.9, 36, 'u', 1.6]], board, zones.under, true);
  boards([[-80, H_ + 2.7, 128, 'u', 4.4], [-30, H_ + 2.7, 140, 'd', 4.4], [-115, H_ + 2.7, 135, 'd', 4.4]], boardAV, zones.hall, true);
  { const l = []; for (let u = P.AV.u0 + 44; u < P.AV.u1 - 10; u += 40) for (const c of [124, 138.5]) l.push([u, A + 2.9, c, 'd', 2.4, A + P.AV.h, (c > 131 ? 2 : 0) + (u > -80 ? 1 : 0)]); boards(l, boardPlat, zones.av, true); }

  boards([[-62, 2.6, 151, 'u', 3.4], [-27, 2.6, 150, 'u', 3.4]].map(q => [...q, 4.2]), boardAV, gate.group, false);

  // ---- the hole in the paving: a stencil over each stairwell, then the depth behind it is cleared
  const maskMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 5, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, side: THREE.DoubleSide });
  const M = new Bake(T);
  for (const S of mouths) { if (S.indoor) continue; const [u0, u1, d0, d1] = footprint(S); M.floor('m', u0, u1, d0, d1, S.lid + .012, '#000'); }
  cars.mask(M);
  const mask = new THREE.Group(); up.add(mask);
  for (const m of M.meshes(() => maskMat)) { m.renderOrder = 812.4; mask.add(m); }
  { const I = new Bake(T); for (const S of [P.FROM_HALL, P.OVEST_STAIR]) { const f = footprint(S); I.floor('m', f[0], f[1], f[2], f[3], .03, '#000'); } for (const m of I.meshes(() => maskMat)) { fixed(m); m.renderOrder = 812.4; mask.add(m); } }
  const reset = portalDepthReset(scene); reset.material.stencilRef = 5; reset.renderOrder = 813; reset.visible = false;
  ctx.shadowsDirty = true;
  // the benches are loose (lib/indoor.js): they no longer stop the walker as fixed blocks
  for (const [u, d] of [...P.HALL_BENCHES, ...P.AV_BENCHES]) { const i = P.BLOCKS.findIndex(b => Math.abs((b[0] + b[1]) / 2 - u) < .01 && Math.abs((b[2] + b[3]) / 2 - d) < .01); if (i >= 0) P.BLOCKS.splice(i, 1); }
  const room = (x, z, f) => canStand(...local(x, z), f - base, .3);
  binariProps(ctx, zones, up, P, BENCHES, room);
  // (below the street the map's walls are not there: what stands on a floor there stays where one can stand)
  for (const [g, list] of loose) carveProps(ctx, g, g === up || g === gate.group || deck.groups.some(q => q.group === g) ? list : list.map(s => s.solid || s.y[0] - s.floor > .3 ? { ...s, walls: false } : { ...s, walls: false, room }));
  // a seat knocked over is no longer offered
  const gone = (x, z, floor) => indoorProps(ctx).props.some(p => p.moved && Math.abs(p.x - x) < 1.4 && Math.abs(p.z - z) < 1.4 && Math.abs(p.floor - floor) < 1);

  // ---- people waiting down below
  const F = [];
  const person = (u, d, y, du, dd, sit = false) => F.push({ u, d, y, sit, yaw: yawFace(du, dd) });
  let seed = 99; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [u, c, f] of P.AV_BENCHES) { if (R() < .8) person(u - .7, c, A, 0, f, true); if (R() < .5) person(u + .6, c, A, 0, f, true); }
  for (const [p0, p1] of P.AV.platforms) for (let u = -190; u < 80; u += 5.5) if (R() < .55) { const far = R() < .5, d = far ? p1 - 1.7 - R() * .5 : p0 + 1.7 + R() * .5, x = u + R() * 3; if (canStand(x, d, A, .4)) { person(x, d, A, R() - .5, far ? 1 : -1); if (R() < .3 && canStand(x + .8, d, A)) person(x + .8, d, A, -1, (far ? .4 : -.4)); } }
  for (const [u, d] of P.HALL_BENCHES) { if (R() < .7) person(u - .8, d, H_, 0, 1, true); if (R() < .7) person(u + .7, d - .6, H_, 0, -1, true); }
  for (const [u, d, w, t] of P.HALL_COUNTERS) for (let i = 0; i < 2; i++) person(u - 1 + i * 2.1, d - t / 2 - .7 - R() * .4, H_, 0, 1);
  // who serves, behind the counters and the shops; queues at the machines and the counters
  for (const [u, d, w] of P.HALL_COUNTERS) { person(u - w / 4, d + .2, H_, 0, -1); if (w > 5) person(u + w / 4, d + .2, H_, 0, -1); }
  for (const [a, b] of P.HALL_SHOPS) { person((a + b) / 2 - .9, 115.3, H_, 0, 1); person((a + b) / 2 + 1.2, 117.7, H_, 0, -1); if (R() < .7) person((a + b) / 2 + 1.1, 118.6, H_, 0, -1); }
  for (const u of [-48, -45.2, -42.4, -39]) for (let i = 0; i < 3; i++) if (R() < .75 - i * .2) person(u + R() * .2 - .1, 154 - i * .85, H_, 0, 1);
  for (let i = 1; i < 4; i++) person(-13 + R() * .2, 148.5 - .7 - i * .85, H_, 0, 1);
  for (const [u, d] of [[-100, 130], [-55, 141], [-30, 127], [-126, 148], [-5, 145]]) { person(u, d, H_, 1, .2); person(u + .9, d + .1, H_, -1, -.2); }
  for (let u = -46; u <= -38; u += 2) if (R() < .8) person(u, HALLD1 - 2.1, H_, 0, 1);
  for (let u = -168; u < 24; u += 7.4) if ((u > -96 || u < -128) && R() < .22) person(u + R(), 123.7, K, R() - .5, 1);      // waiting by the lane
  for (const [u, d] of [[-13, 33], [-10.6, 64], [-96, 47], [-98.5, 80], [-176, 12], [-178, 52]]) person(u, d, U, u > -50 ? -1 : 1, 0);
  const crowd = figures(ctx, F, base, at, UNDER);
  // seats for the walker (lib/sit.js): the long benches underground and on the platforms upstairs
  { const S = sitting(ctx), venue = S.venue({ name: 'Bologna Centrale · binari' }), all = [];
    const bench = (u, d, y, f) => { for (const k of [-.62, 0, .62]) { const [x, z] = at(u + k, d); all.push({ x, z, h: .48, yaw: yawFace(0, f), floor: base + y, venue, taken: () => F.some(q => q.sit && Math.abs(q.y - y) < 1 && Math.hypot(q.u - u - k, q.d - d) < .5) }); } };
    for (const b of BENCHES) { bench(b.u, b.d, b.y, 1); bench(b.u, b.d - .6, b.y, -1); }
    for (const [u, d] of P.HALL_BENCHES) { bench(u, d, P.LEVEL.hall, 1); bench(u, d - .6, P.LEVEL.hall, -1); }
    for (const [u, d, f] of P.AV_BENCHES) bench(u, d, P.LEVEL.av, f);
    for (const [u, d] of CC_BENCHES) { bench(u, d, 0, 1); bench(u, d - .6, 0, -1); }
    S.add((x, z, feet, push) => { for (const q of all) if (Math.abs(x - q.x) < 3 && Math.abs(z - q.z) < 3 && !gone(q.x, q.z, q.floor)) push(q); });
  }
  scene.traverse(o => { if (o.isLight) o.layers.enable(UNDER); });

  // ---- people waiting on the platforms: the city's own, put there when you come near
  const spots = [];
  for (const b of BENCHES) { if (R() < .75) spots.push({ u: b.u - .6, d: b.d, yaw: yawFace(0, 1), sit: true }); if (R() < .6) spots.push({ u: b.u + .6, d: b.d - .6, yaw: yawFace(0, -1), sit: true }); }
  for (const p of PLATFORMS) for (let u = p.u0 + 14; u < p.u1 - 10; u += 8) if (R() < .45) { const s = R() < .5 ? 1 : -1, d = P.mid(p, u) + s * ((P.edge1(p, u) - P.edge0(p, u)) / 2 - 1.3 - R() * .4); if (!STAIRS.some(S => { const f = footprint(S); return S.surf && u > f[0] - 1.5 && u < f[1] + 1.5 && d > f[2] - 1 && d < f[3] + 1; })) spots.push({ u: u + R() * 4, d, yaw: yawFace((R() - .5) * .8, s) }); }
  for (const [u, d] of CC_WAITING) spots.push({ u, d, yaw: yawFace((R() - .5) * .6, u < -40 ? (d > 151 ? -1 : 1) : (d > 150 ? -1 : 1)) });
  let live = 0, tick = 0;
  const waiting = (dt, cx, cz, show) => {
    if ((tick += dt) < .4) return; tick = 0; const cap = ctx.quality > 1 ? 34 : ctx.quality ? 20 : 10;
    for (const s of spots) { const [x, z] = s.w || (s.w = at(s.u, s.d)), dist = Math.hypot(x - cx, z - cz);
      if (s.h && (!show || dist > 110)) { s.h.remove(); s.h = null; live--; }
      else if (!s.h && show && dist < 70 && live < cap && ctx.people && !ctx.sit?.mine(x, z)) { const h = ctx.people.spawn({ x, z, yaw: s.yaw, age: 1 }); if (h) { if (s.sit) h.setPose('sit'); s.h = h; live++; } } }
  };

  const lifts = stationLifts(ctx, { base, T, inMat, surfaceMat: lambert, zones, up, fixed, yawFace });
  ctx.deepAt = stationBelow(ctx, base);      // whoever is put out of a vehicle down here
  const busy = stationCrowd(ctx, base), ranks = taxiRank(ctx, busy); ctx.taxiRank = ranks;

  // ---- walking below
  let fall = null, ey = 0, was = 1, u = 0, d = 0, y = 0, inside = false, far = camera.far, layers = camera.layers.mask, background = scene.background, sky = new THREE.Color(), bob = 0;
  let below = false;
  const surface = () => { if (!below) return; below = false; camera.layers.mask = layers; scene.background = background; if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); } };
  const near = [], body = { x: 0, z: 0, yaw: 0, hw: .28, hl: .28 }, hit = { d: 0, nx: 0, nz: 0, x: 0, z: 0 };
  const carAt = (a, b) => { [body.x, body.z] = at(a, b); body.yaw = 0; return y > -9 && y < -.6 && ctx.movers?.near(body.x, body.z, 6, near).some(m => m.kind !== 'ped' && m.ref?.deep && boxes(body, m, hit)); };      // (people are not cars: whoever is on one's shoulder would hold one still)
  // the opening one is in or under, and how high its lid is over the ground here (the quad that marks it is flat between
  // its ends, the ground is not; indoors it is the floor of the hall)
  // (an open trench counts as one, its lid just over the ground)
  const TRENCH = { trench: true, lid: .06 };
  const mouthAt = (a, b) => mouths.find(S => a > S.f[0] - .5 && a < S.f[1] + .5 && b > S.f[2] - .5 && b < S.f[3] + .5) || (P.driveAt(a, b, .5)?.s[5] ? TRENCH : null);
  const lidOver = (S, a, b, x, z) => { if (S.trench) return S.lid; const t = Math.max(0, Math.min(1, ((S.axis === 'u' ? a : b) - S.a0) / (S.a1 - S.a0))); return (S.indoor ? base : S.ends[0] + (S.ends[1] - S.ends[0]) * t) + S.lid - H(x, z); };
  // the opening to the open air (or to the hall) whose top one can look up to from where one stands, by it: the sky,
  // the roofs and the trains over it are drawn already from there, never a blank hole that fills as one climbs
  const mouthSeen = (a, b, y) => mouths.find(S => P.seesUp(S, a, b, y)) || (P.trenchNear(a, b) ? TRENCH : null);
  // the eye crossing that lid (called once it has been placed, so that nothing lags a frame behind it): never right on
  // it, the near plane drawn in so that the quad is not cut away, and underground drawn inside or outside the opening
  const eyeAtLid = () => {
    const S = mouthAt(u, d), c = camera.position; let close = false;
    if (S) { const lid = lidOver(S, u, d, c.x, c.z); close = Math.abs(c.y - lid) < .25;
      if (close && Math.abs(c.y - lid) < .08) c.y = lid + (c.y < lid ? -.08 : .08);
      const m = reset.material; if (reset.visible && m.stencilFunc !== THREE.AlwaysStencilFunc && (!S.indoor || c.y >= lid)) { const through = c.y < lid; m.stencilFunc = through ? THREE.NotEqualStencilFunc : THREE.EqualStencilFunc; maskMat.depthTest = !through; mask.visible = true; } }
    driver.near = close ? .04 : undefined;      // (layers/controls.js applies it, every frame)
    if (camera.near !== (driver.near ?? .2)) { camera.near = driver.near ?? .2; camera.updateProjectionMatrix(); }
  };
  // whoever is set down or thrown by the walker stands on these floors (layers/carry.js); deep: drawn with what is below
  const underFloors = { ...stationBelow(ctx, base), deep: true }, stairFloors = { ...underFloors, deep: false };
  const driver = {
    kind: 'walk', floors: () => y < -.5 ? underFloors : stairFloors, leave, key: code => { if ((code === 'KeyE' || code === 'KeyC') && !lifts.key(code) && code === 'KeyE') ctx.traffic?.pickDown(); },
    update(dt, input) {
      const pl = ctx.player, c = Math.cos(input.yaw), s = Math.sin(input.yaw), l = Math.max(1, Math.hypot(input.x, input.y)), v = (input.speed ?? 5.2) * dt / l;
      const mx = (input.x * c - input.y * s) * v, mz = (-input.y * c - input.x * s) * v, du = mx * AXIS_U[0] + mz * AXIS_U[1], dd = mx * AXIS_D[0] + mz * AXIS_D[1];
      [u, d] = P.settle(u, d, y);
      // an escalator adds its own pace to the walker's, with or against
      const carried = P.belt(u, d, y), tu = du + (carried ? carried[0] * dt : 0), td = dd + (carried ? carried[1] * dt : 0), own = Math.hypot(du, dd);
      const steps = Math.max(1, Math.ceil(Math.hypot(tu, td) / .12));
      for (let i = 0; i < steps; i++) { const a = tu / steps, b = td / steps;
        for (const [p, q] of [[a, b], [a, 0], [0, b]]) if ((p || q) && canStand(u + p, d + q, y) && !carAt(u + p, d + q)) { u += p; d += q; y = floorAt(u, d, y) ?? y; if (own > 1e-4) bob += Math.hypot(p, q) * 2.1; break; } }
      // back in the open at the head of a vehicle ramp
      { const q = P.driveAt(u, d); if (q && q.s[5] && q.t < .006 && q.t < was) return leave(); was = q ? q.t : 1; }
      // back in the open at the head of a stair
      for (const S of mouths) { const along = S.axis === 'u' ? u : d, across = S.axis === 'u' ? d : u; if (across > S.b0 && across < S.b1 && Math.abs(y - S.y1) < .15 && (along - S.a1) * Math.sign(S.a1 - S.a0) > .5 && (along - S.a1) * Math.sign(S.a1 - S.a0) < 2) return leave(); }
      const [x, z] = at(u, d); pl.speed = Math.hypot(x - pl.x, z - pl.z) / (dt || 1); pl.x = x; pl.z = z; pl.yaw = input.yaw; pl.floor = y; pl.lift = 0;
      if (fall !== null) { fall += 12.5 * dt; ey = Math.max(y, ey - fall * dt); if (ey === y) fall = null; }      // jumped in over an edge
      else ey = Math.abs(y - ey) > 2 ? y : ey + (y - ey) * Math.min(1, dt * 12);      // the step off a platform is eased
      camera.position.set(x, base - H(x, z) + ey + EYE + Math.sin(bob) * .025, z); camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      eyeAtLid();
    },
  };
  function enter(a, b, c) {
    if (ctx.driver || ctx.mode !== 'walk') return false;
    [u, d] = P.settle(a, b, c); y = c; fall = null; inside = true; ctx.driver = driver; return true;
  }
  function leave() {
    if (!inside) return;
    inside = false; if (ctx.driver === driver) ctx.driver = null; surface();
    spare = at(u, d);      // put back up over an opening (a teleport from below): not to fall straight in again
    ctx.placePlayer?.(...at(u, d), ctx.player.yaw);
  }

  // over an opening anywhere but at its head (jumped over the parapet or the deep end): there is no floor there, one
  // falls in. The walking code asks each storey, each frame one stands on the ground
  let spare = null;
  storey.fall = (x, z, floor) => {
    if (spare) { if (Math.hypot(x - spare[0], z - spare[1]) < 1.5) return false; spare = null; }
    const [a, b] = local(x, z), from = floor + H(x, z) - base;
    const S = mouths.find(S => { const f = S.f; return a > f[0] + .1 && a < f[1] - .1 && b > f[2] + .1 && b < f[3] - .1 && from - stairY(S, S.axis === 'u' ? a : b) > .8; });
    const q = !S && P.driveAt(a, b, -.4), to = S ? stairY(S, S.axis === 'u' ? a : b) : q && q.s[5] && from - P.rampY(q) > .8 ? P.rampY(q) : null;
    if (to === null || !enter(a, b, to)) return false;
    ey = from; fall = 0; if (q) was = q.t; return true;
  };

  // getting out of a vehicle below the street
  ctx.below = (x, z, yaw, v) => { const [a, b] = local(x, z); if (v?.stair) return void enter(a, b, v.uy); const q = P.inKiss(a, b) ? null : P.driveAt(a, b, 2); enter(a, b, q ? P.rampY(q) : K); };

  // rockets below the street: (x, z) of the world, y over the ground. Nothing met: null
  // (from px, py real, pz: walls, columns, ceilings, signs and rails are met where they are drawn, and break there: lib/binari-damage.js.
  // The ray looks one step further on: the walkable floor ends a little before a wall does)
  const damage = stationDamage(ctx, base, Object.values(zones));
  storey.hit = (x, y, z, px, py, pz) => { const Y = y + H(x, z) - base, was = py + H(px, pz) - base, face = damage.ray(px, was, pz, 2 * x - px, 2 * Y - was, 2 * z - pz); if (face) { face.y = face.yl + base - H(face.x, face.z); return face; } const [a, b] = local(x, z); return P.airAt(a, b, Y) === null ? { kind: 'room' } : null; };
  // Height of the actual underside over an explosion, in the city's flat coordinates.
  storey.particleCeiling = (x, y, z) => {
    const shift = H(x, z) - base, Y = y + shift;
    const face = damage.ray(x, Y - .06, z, x, Y + 10, z);
    return face && face.n.y < -.6 ? face.yl - shift : null;
  };
  // a blow takes the pieces of the escalators' balustrades with it, glass and handrail; they are put back once one is far
  const smash = (x, y, z) => { const [a, b] = local(x, z), n = P.breakRails(a, b, y, 1.3); if (n) { damage.rubble(x, y, z, y - .8, 0, 0, 3 + n); ctx.audio?.play?.('glass', 1, { x, z }); ctx.shadowsDirty = true; } return n; };
  ctx.stationBlast = storey.blast = (x, y, z, n, aim, loose) => {
    const Y = loose ? y + H(x, z) - base : y;
    smash(x, Y, z); return damage.blast(x, Y, z, n, aim);
  };
  // a car going up below the street (layers/fire.js)
  ctx.stationWreck = (x, z, v) => { const Y = geo.vfloor(v, x, z) + H(x, z) - base + 1, [a, b] = local(x, z); if (P.breakRails(a, b, Y, 3.5)) ctx.shadowsDirty = true; return damage.wreck(x, Y, z); };
  // Fists and feet of somebody walking down there. A balustrade just ahead goes at one blow, like any glass (true: the
  // blow is spent); then what punchSurface met, walls and columns giving way after a few
  ctx.stationKick = (yaw, leg) => {
    if (!inside) return false; const hu = -Math.sin(yaw) * AXIS_U[0] - Math.cos(yaw) * AXIS_U[1], hd = -Math.sin(yaw) * AXIS_D[0] - Math.cos(yaw) * AXIS_D[1];
    for (const r of [.35, .65, .95]) { const a = u + hu * r, b = d + hd * r, Y = y + (leg ? .7 : 1.15); if (P.breakRails(a, b, Y, .25)) { const [x, z] = at(a, b); damage.rubble(x, Y, z, y, 0, 0, 3); ctx.audio?.play?.('glass', 1, { x, z }); ctx.shadowsDirty = true; return true; } }
    return false;
  };
  ctx.stationStrike = (hit, n) => {
    if (!inside || hit.what !== 'mesh') return; const c = camera.position, Y = c.y + H(c.x, c.z) - base, hy = hit.y + H(hit.x, hit.z) - base;
    const q = damage.ray(c.x, Y, c.z, hit.x + (hit.x - c.x) * .15, hy + (hy - Y) * .15, hit.z + (hit.z - c.z) * .15);
    if (q && Math.abs(q.n.y) <= .6) damage.punch(q.x, q.yl, q.z, q.n.x, q.n.z, n);
  };
  (ctx.menders ||= []).push(far => { const R = P.RAILS.find(R => R.off); if (R && far(...(R.S.axis === 'u' ? at(R.lo, R.b) : at(R.b, R.lo)))) for (const R of P.RAILS) R.off = false; });
  let lit = -1, shown = false;
  // vehicles and their riders are seen below the street too, and drawn after the hole in the paving is opened
  const show = () => { const f = ctx.traffic?.fleet; if (shown || !f) return; shown = true; for (const m of [...f.m.flat(), f.sh, f.beam, f.glow]) { m.layers.enable(UNDER); m.renderOrder = Math.max(m.renderOrder, 815); } ctx.riders?.group.traverse(o => { o.layers.enable(UNDER); if (o.isMesh) o.renderOrder = 815; }); };
  ctx.binari = { base, crowd: busy, enter, leave, at, local, figures: F, spots, stairs: STAIRS, get state() { return { inside, u, d, y, live }; }, resume: (a, b, c) => { inside = true; [u, d] = P.settle(a, b, c); y = c; ey = c; fall = null; ctx.driver = driver; }, lifts, jump: (a, b, c, yaw) => { if (inside) { u = a; d = b; y = c; return true; } const ok = enter(a, b, c); if (ok && yaw !== undefined) ctx.look?.(yaw, 0); return ok; }, yawFace };
  // the modelled vehicles are drawn one by one (or in batches): those below the street have to be seen there too
  let modelTick = 0;
  const showModels = () => { const M = ctx.traffic?.fleet?.models; if (!M) return; const on = o => { o.layers.enable(UNDER); if (o.isMesh) o.renderOrder = Math.max(o.renderOrder, 815); };
    for (const [v, q] of M.shown) if (v.deep || v === ctx.traffic.driving.v) { q.group.traverse(on); for (const l of q.loose) l.g.traverse(on); }
    if (modelTick++ % 60 === 0) for (const b of Object.values(M.batches)) for (const m of [b, b.mesh]) if (m?.isMesh) on(m); };
  return dt => {
    const walking = ctx.mode === 'walk', pl = ctx.player, c = camera.position;
    if (inside && ctx.driver !== driver && ctx.driver?.kind !== 'seat' && !ctx.driver?.deck) { inside = false; surface(); }      // sitting down in a train is still being there
    // walking into the mouth of a stair takes you down
    if (!inside && walking && !ctx.driver && pl.lift < .2 && pl.speed > .3) {
      const [a, b] = local(pl.x, pl.z), hu = -Math.sin(pl.yaw) * AXIS_U[0] - Math.cos(pl.yaw) * AXIS_U[1], hd = -Math.sin(pl.yaw) * AXIS_D[0] - Math.cos(pl.yaw) * AXIS_D[1];
      for (const S of mouths) { const along = S.axis === 'u' ? a : b, across = S.axis === 'u' ? b : a, up = Math.sign(S.a1 - S.a0), depth = (S.a1 - along) * up, heading = (S.axis === 'u' ? hu : hd) * -up;
        if (across > S.b0 + .15 && across < S.b1 - .15 && depth > .05 && depth < 1.2 && heading > .3) { enter(a, b, stairY(S, along)); break; } }
    }
    // and walking down a ramp's mouth, the way the cars go
    if (!inside && walking && !ctx.driver && pl.lift < .2 && pl.speed > .3) {
      const [a, b] = local(pl.x, pl.z), q = P.driveAt(a, b, -.5);
      if (q && q.s[5] && q.t > .004 && q.t < .09) { const hx = -Math.sin(pl.yaw) * .8, hz = -Math.cos(pl.yaw) * .8, n = P.driveAt(...local(pl.x + hx, pl.z + hz));
        if (n && n.t > q.t) { was = q.t; enter(a, b, P.rampY(q)); } }
    }
    cars.update(); gate.update(dt, !ctx.deep || up.visible); deck.update(dt, !ctx.deep || up.visible); ranks.update(dt); show(); showModels();
    escalatorTime.value = (escalatorTime.value + dt) % 3600;
    lifts.update(dt); showRails(rails);
    // driven down a flight, a vehicle goes through the balustrades and takes them away
    { const v = ctx.traffic?.driving.v; if (v?.stair && Math.hypot(v.vx || 0, v.vz || 0) > 1) { const [a, b] = local(v.x, v.z); smash(v.x, v.uy + .6, v.z); } }
    const [lu, ld] = local(c.x, c.z), ride = !['walk', 'seat'].includes(ctx.driver?.kind) && ctx.traffic?.driving.v?.deep && !ctx.traffic.driving.v.cinema, under = inside && walking || !!ride;
    if (ride) y = geo.vfloor(ctx.traffic.driving.v, pl.x, pl.z) + H(pl.x, pl.z) - base;
    // eye below the street: the city cannot be seen, draw only the station
    const mouth = under ? mouthAt(lu, ld) : null, lid = mouth ? lidOver(mouth, lu, ld, c.x, c.z) : 0, seen = mouth || (under ? mouthSeen(lu, ld, y) : null);
    // (a stair inside a building is "below" until the eye is over the floor of its hall, which stands above the ground)
    const deep = under && (c.y < -.15 || !!mouth?.indoor && c.y < lid);
    ctx.deep = deep;
    if (deep && !below) { below = true; layers = camera.layers.mask; background = scene.background; far = camera.far; }
    // on a ramp, with the eye still above the street, it is seen through the hole in the paving like any stairwell
    const ramp = !!P.driveAt(lu, ld, 70)?.s[5] || !!P.driveAt(...local(pl.x, pl.z), 3)?.s[5];
    // in an open trench there is still the sky and the city overhead: they are drawn first, the trench over them
    // (and on a flight of stairs out in the open: looking up one sees the roofs and the city, not a blank lid)
    // (inside a building too: the hall one climbs to is the real one)
    const open = deep && !!seen && (y > -6 || !!seen.street || !!seen.trench);      // (an open trench has the sky over it all the way down)
    // with the city drawn too and the eye below the lid of the opening, what is underground goes over everything except
    // what is seen through the openings: otherwise other stairs and passages show across the platforms
    const through = open || under && !deep && !!mouth && c.y < lid;
    // with the eye over the lid it is the other way round: underground only through the openings
    const above = under && !deep && (mouth ? c.y >= lid : ramp);
    const whole = under && !through && !above;
    if (open) { camera.layers.mask = layers; camera.layers.enable(UNDER); scene.background = background; if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); } }
    else if (deep) { camera.layers.set(UNDER);
      // (once something has been blown open, what shows through a hole is the dark, not the sky)
      scene.background = y > -6 && !ctx.broken?.length ? sky.setRGB(.55, .68, .85).multiplyScalar(1 - .9 * ctx.uniforms.uNight.value) : sky.setRGB(.05, .05, .055); if (camera.far !== 420) { camera.far = 420; camera.updateProjectionMatrix(); } }
    else surface();
    const all = whole || through;          // drawn as from inside
    let near = !all && ramp; if (!all) for (const S of mouths) { const f = S.f; if (lu > f[0] - 45 && lu < f[1] + 45 && ld > f[2] - 45 && ld < f[3] + 45) { near = true; break; } }
    mask.visible = through || near; maskMat.depthTest = !through; reset.visible = all || near;
    reset.material.stencilFunc = whole ? THREE.AlwaysStencilFunc : through ? THREE.NotEqualStencilFunc : THREE.EqualStencilFunc;
    zones.under.visible = all ? y > -9.5 : near;
    zones.kiss.visible = all ? y > -16 && y < -.5 || y > -.5 && (Math.abs(d - 150) < 20 || !!P.driveAt(lu, ld, 6)) : ramp || near && Math.abs(ld - 150) < 60 && Math.abs(lu + 40) < 60;
    zones.hall.visible = all && y < -5; zones.av.visible = all && y < -12;
    for (let i = 0; i < moving.length; i++) moving[i][0].visible = moving[i][1].visible;
    up.visible = Math.hypot(Math.max(-430 - lu, 0, lu - 450), Math.max(-30 - ld, 0, ld - 100)) < 900;
    const night = ctx.uniforms.uNight.value; if (night !== lit) { lit = night; lamps.get('plain')?.color.setScalar(.6 + .4 * night); lamps.get('speck')?.color.setScalar(1 - .68 * night); }
    const m = Math.floor((((ctx.time % 24) + 24) % 24) * 60); board.paint(m, ctx.trains?.departures); boardAV.paint(m, ctx.trains?.departures && (() => ctx.trains.departures(false, true))); boardPlat.paint(m, ctx.trains?.departures);
    crowd.update(c.x, c.z, y, under);
    waiting(dt, c.x, c.z, walking);      // (seen from the stairs: they do not come and go as one climbs)
    busy.update(dt, inside ? { u, d, y } : null, under || near);
  };
}
