// The trains standing at the platforms of Bologna Centrale: regional, intercity and long distance stock of the kinds that
// call there, the Austrian day and night trains, and two high speed trains in the underground station. Every train has one
// coach with its doors open, to walk and sit in. Brand names are garbled on purpose.
import { sitting as seating } from '../lib/sit.js';
import * as THREE from 'three';
import { LIVERY, Shape, car, openCoach } from '../lib/trains.js';
import { at, ROT } from '../lib/station-plan.js';
import { LEVEL, block, floorArea, PIT_HOLES, AV } from '../lib/binari-plan.js';
import { figures } from '../lib/binari-people.js';
import { registerVisitable } from '../lib/visitabili.js';
import { decks } from '../lib/train-deck.js';
import { railNet } from '../lib/rail-net.js';
import { trainRun } from '../lib/train-run.js';
import { trainModels, modelFor } from '../lib/train-models.js';
import { trainBodies, shutCar } from '../lib/train-body.js';

// (the low floor of a double-decker is 60 cm over the rail, about the height of the platform)
const UNDER = 2, RAIL = .17, FLOOR = RAIL + .6, PLATFORM = LEVEL.top, AVF = LEVEL.av + .05, AVDROP = AVF - (LEVEL.pit + .28);
// what the walker needs to know of a modelled coach: its doors on one side, its seats, how wide it is inside
function hollow(q, side) {
  const doors = []; for (const d of q.doors) if (d.side === side) { const e = doors.find(x => Math.abs(x - d.x) < 1); if (e === undefined) doors.push(d.x); else doors[doors.indexOf(e)] = (e + d.x) / 2; }
  // the seats drawn in the model: the aisle is what they leave in the middle
  const iw = q.width / 2 - .16, seats = q.seats.map(s => ({ x: s.x, z: s.z, f: s.f, y: s.h - .48 }));
  const inner = seats.length ? [Math.min(...seats.map(s => s.x)) - .5, Math.max(...seats.map(s => s.x)) + .5] : [-q.length / 2 + 3, q.length / 2 - 3];
  const aisle = seats.length ? Math.min(...q.seats.map(s => Math.abs(s.z) - s.w / 2)) : .36;
  return { iw, doors, seats, rows: inner, aisle, deck: null };
}
// ---- what stands where: [livery, length, kind, nose]; `n` repeats
const coaches = (l, len, n) => Array.from({ length: n }, () => [l, len, 'coach', 0]);
const set = (l, end, mid, n, nose) => [[l, end, 'cab', -nose], ...coaches(l, mid, n), [l, end, 'cab', nose]];
const hauled = (loco, len, l, coach, n, nose = 1.6) => [[loco, len, 'loco', nose], ...coaches(l, coach, n)];
export const TRAINS = [
  // track d, side of its platform (+1: at larger d), west end u
  { name: 'Intercittà · Trenitaglia', sub: 'E.464 e carrozze', d: 28.65, p: -1, u: -188, cars: hauled('e464ic', 15.75, 'ic', 26.4, 7) },
  { name: 'Frecciarosa 1000', sub: 'Trenitaglia', d: 36.85, p: 1, u: -168, cars: set('rossa', 25.9, 24.9, 6, 7.5) },
  { name: 'Tperr · Rokk', sub: 'regionale a due piani', d: 48.55, p: -1, u: -172, cars: set('rock', 27.8, 26.8, 3, 3.2) },
  { name: 'Tperr · Vivalta', sub: 'regionale, E.464', d: 56.35, p: 1, u: -131, cars: hauled('e464', 15.75, 'vivalto', 26.8, 5) },
  { name: 'Frecciabanca', sub: 'Trenitaglia · E.414', d: 68.05, p: -1, u: -199, cars: [['bianca', 20, 'power', -3.4], ...coaches('bianca', 26.4, 8), ['bianca', 20, 'power', 3.4]] },
  { name: 'OBBB Reiljet', sub: 'München · Bologna', d: 72.35, p: 1, u: -168, cars: hauled('taurus', 19.3, 'jet', 26.5, 7, 2) },
  { name: 'OBBB nightget', sub: 'Wien · Roma', d: 84.05, p: -1, u: -194, cars: hauled('taurus', 19.3, 'night', 26.4, 8, 2) },
  { name: 'Tperr · Popp', sub: 'regionale', d: 88.45, p: 1, u: -82, cars: set('pop', 22.5, 19.5, 2, 2.8) },
  { name: 'Tperr · Popp', sub: 'regionale', d: 12.55, p: -1, u: -201, cars: set('pop', 22.5, 20, 1, 2.8) },
  { name: 'Tperr · Rokk', sub: 'regionale a due piani', d: -3.45, p: -1, u: -243, cars: set('rock', 27.8, 26.8, 2, 3.2) },
  { name: 'Tperr · ALn 663', sub: 'automotrice diesel', d: 10, p: 1, u: 272, cars: [['aln', 23.54, 'cab', -1.5], ['aln', 23.54, 'cab', 1.5]] },
  { name: 'Frecciarosa 500', sub: 'Trenitaglia', d: 118.35, p: 1, u: -240, av: true, cars: [['etr500', 20.25, 'power', -6.5], ...coaches('etr500', 26.1, 11), ['etr500', 20.25, 'power', 6.5]] },
  { name: 'Frecciarosa 1000', sub: 'Trenitaglia', d: 144.65, p: -1, u: -152, av: true, cars: set('rossa', 25.9, 24.9, 6, 7.5) },
];
TRAINS[10].d = 19.95; TRAINS[10].p = -1;                                     // the eastern stub: the track north of its first platform

export async function add(ctx) {
  const { scene, geo, camera, uniforms } = ctx, H = geo.height ? (x, z) => geo.height(x, z) : () => 0, base = ctx.binari?.base ?? ctx.station?.base ?? 0;
  // Every coach floor asks for the same spot: turn it into station coordinates once
  let lastX = NaN, lastZ = NaN, lastQ = null; const local = (X, Z) => { if (X !== lastX || Z !== lastZ) { lastX = X; lastZ = Z; lastQ = ctx.station.local(X, Z); } return lastQ; };
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), glass = new THREE.MeshBasicMaterial({ vertexColors: true }), lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const see = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide }), avPaint = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const fixed = (g, av) => { if (av) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + base), 1)); return g; };
  const root = new THREE.Group(), deep = new THREE.Group(); root.name = 'treni'; deep.name = 'treni-av'; scene.add(root, deep);
  const pause = () => new Promise(r => setTimeout(r, 0));
  const stock = await trainModels();
  const twoFloors = liv => liv === 'rock' || liv === 'vivalto';
  // where a car's own y = 0 (the rail for the modelled ones) and its floor stand: the double-deckers keep the low floor
  // of their walkable coach, the single-deckers have the real one, up steps from the platform
  const heights = (liv, kind, av) => { const f = stock.info[modelFor(liv, kind)].floor;
    return twoFloors(liv) ? { base: av ? AVF - f : RAIL, floor: av ? AVF : FLOOR, drop: FLOOR } : { base: av ? AVF - f : RAIL, floor: av ? AVF : RAIL + f, drop: av ? AVDROP : f }; };

  // ---- lay the trains out: every car its place; one coach of each is hollow
  const cars = [], opens = [], walls = (u0, d0, u1, d1) => { const w = geo.addWall(at(u0, d0), at(u1, d1)); cars.at(-1) && into.push(w); return w; };
  let into = [];
  for (const t of TRAINS) {
    // the modelled cars have their own lengths (the double-deckers keep theirs); a short car makes room for more of them
    { const want = t.cars.reduce((s, c) => s + c[1], 0), sized = t.cars.map(c => twoFloors(c[0]) ? c : [c[0], +stock.info[modelFor(c[0], c[2])].length.toFixed(2), c[2], c[3]]), at = sized.findIndex(c => c[2] === 'coach');
      if (at >= 0) while (sized.reduce((s, c) => s + c[1], 0) + sized[at][1] <= want + 4) sized.splice(at, 0, [...sized[at]]);
      t.cars = sized; }
    let u = t.u; const len = t.cars.reduce((s, c) => s + c[1], 0), coachIx = t.cars.map((c, i) => c[2] === 'coach' ? i : -1).filter(i => i >= 0), pick = coachIx[Math.floor(coachIx.length / 2)];
    t.len = len;
    for (const [i, [liv, L, kind, nose]] of t.cars.entries()) {
      // the nose of an end car points away from the train
      const flip = kind === 'cab' || kind === 'power' ? nose < 0 : kind === 'loco' && i > 0, side = (flip ? 1 : -1) * t.p;
      const c = { t, last: kind === 'coach' && i === t.cars.length - 1, liv, L, kind, nose: Math.abs(nose), side, flip, u: u + L / 2, d: t.d, open: i === pick, av: !!t.av };
      cars.push(c); if (c.open) opens.push(c); u += L;
    }
    // what stops a walker (the underground walker has floors instead: only the hollow coach is given to him, below)
    // underground the train takes from the trench only what it fills: taking the whole trench, with the second track and
    // the metres of ballast beside it, left walls nobody could see
    if (t.av) { const w = LIVERY[t.cars[0][0]].w / 2, n0 = Math.abs(t.cars[0][3] || 0), n1 = Math.abs(t.cars.at(-1)[3] || 0);
      const hole = (a, b, k) => PIT_HOLES.push([a, b, t.d - w * k - .02, t.d + w * k + .02]);
      hole(t.u + n0 * .7, t.u + len - n1 * .7, 1); if (n0) hole(t.u, t.u + n0 * .7, .6); if (n1) hole(t.u + len - n1 * .7, t.u + len, .6); }      // the noses taper
    if (!t.av) for (const c of cars) if (c.t === t && !c.open) { into = c.walls = []; shutCar(walls, c, LIVERY[c.liv].w / 2); }
  }

  // ---- closed cars: instances, detailed close by and simple far off
  const kinds = new Map();
  const key = (c, far) => [c.liv, c.L, c.kind, c.nose, c.side, c.av ? 1 : 0, c.last ? 1 : 0, far ? 1 : 0].join();
  for (const c of cars) for (const far of [false, true]) { const k = key(c, far); let e = kinds.get(k); if (!e) kinds.set(k, e = { c, far, n: 0 }); e.n++; }
  for (const e of kinds.values()) {
    const { c, far } = e, h = heights(c.liv, c.kind, c.av);
    // far off the simple drawn car stands in for the model
    const S = far ? car(LIVERY[c.liv], c.L, { kind: c.kind, nose: c.nose, side: c.side, drop: h.drop, far, last: c.last }) : null, own = !far && c.liv === 'aln', whole = far || own ? null : stock.whole(stock.get(c.liv, c.kind));
    const pieces = own ? stock.textured.map(q => [q.geometry, q.material]) : (far ? [S.geometry(0), S.geometry(1)] : [whole.paint, whole.glass]).map((g, lot) => [g, lot ? glass : c.av ? avPaint : paint]);
    e.meshes = pieces.map(([geometry, material]) => { const m = new THREE.InstancedMesh(fixed(geometry, c.av), material, e.n); m.count = 0; m.frustumCulled = false; if (c.av) { m.layers.enable(UNDER); m.renderOrder = 814; } (c.av ? deep : root).add(m); return m; });
    await pause();
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  const place = c => { const [x, z] = at(c.u, c.d); Q.setFromAxisAngle(UP, ROT + (c.flip ? Math.PI : 0)); const h = heights(c.liv, c.kind, c.av); return M.compose(P.set(x, h.floor, z), Q, ONE); };
  // the same car as a model: its y = 0 is the rail
  const lower = c => { const h = heights(c.liv, c.kind, c.av); return c.m.clone().setPosition(c.x, h.base, c.z); };
  for (const c of cars) { [c.x, c.z] = at(c.u, c.d); c.m = place(c).clone(); c.low = lower(c); }

  // ---- the hollow coaches
  const people = [], under = [], seats = [], double = [];
  let seed = 31337; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const c of opens) {
    const L = LIVERY[c.liv], h = heights(c.liv, c.kind, c.av), g = new THREE.Group(), [x, z] = [c.x, c.z];
    const q = stock.get(c.liv, c.kind), drawn = twoFloors(c.liv) ? openCoach(L, c.L, c.side, h.drop) : null, o = drawn || hollow(q, c.side);
    const add = (geometry, mat, dx = 0, dy = 0) => { if (!geometry.attributes.position.count) return; const m = new THREE.Mesh(fixed(geometry, c.av), mat); m.position.set(dx, dy, 0); if (c.av) { m.layers.enable(UNDER); m.renderOrder = 814; } g.add(m); };
    // the doors on the platform side are slid open, along the body
    add(q.paint, c.av ? avPaint : paint, 0, h.base - h.floor); add(q.glass, see, 0, h.base - h.floor);
    for (const d of q.doors) { const open = d.side === c.side, mid = q.doors.filter(e => e.side === d.side && Math.abs(e.x - d.x) < 1).reduce((s, e, _, l) => s + e.x / l.length, 0), dx = open ? (Math.abs(d.x - mid) > .1 ? Math.sign(d.x - mid) : Math.sign(d.x)) * d.w * .95 : 0, dz = open ? d.side * .07 : 0;
      for (const [geometry, mat] of [[d.paint, c.av ? avPaint : paint], [d.glass, see]]) { if (!geometry.attributes.position.count) continue; add(geometry, mat, dx, h.base - h.floor); const mesh = g.children[g.children.length - 1]; mesh.position.z = dz; if (open) (c.sliding ||= []).push({ mesh, dx, dz }); } }
    if (drawn) add(drawn.inn.geometry(0), lit);
    else {      // the steps up from the platform, at each open door
      const S = new Shape(), W = q.width / 2, down = h.floor - (c.av ? AVF : PLATFORM);
      if (down > .15) for (const dx of o.doors) for (let k = 1; k <= 3; k++) { const y = -down * k / 3.6, a = c.side * (W - .25 + k * .24), b = c.side * (W - .25 + (k - 1) * .24); S.box(dx - .55, dx + .55, y - .04, y, Math.min(a, b), Math.max(a, b), '#8b9096'); }
      add(S.geometry(0), paint);
    }
    g.position.set(x, h.floor, z); g.rotation.y = ROT + (c.flip ? Math.PI : 0); (c.av ? deep : root).add(g); c.group = g; c.floor = h.floor;
    // local (x, z) of the coach -> station (u, d): local z is towards smaller d
    const s = c.flip ? -1 : 1, U = lx => c.u + lx * s, D = lz => c.d - lz * s, floor = h.floor;
    const W = drawn ? L.w / 2 : q.width / 2, iw = o.iw, p = c.t.p, u0 = c.u - c.L / 2 + .3, u1 = c.u + c.L / 2 - .3, dp = c.d + p * W, dq = c.d - p * W;
    const doors = o.doors.map(lx => U(lx)).sort((a, b) => a - b), [r0, r1] = [U(o.rows[0]), U(o.rows[1])].sort((a, b) => a - b), aisle = Math.max(.42, o.aisle);
    if (!c.av) {
      double.push(c.deck = { c, o, W, at, floor });
      into = c.walls = [];
      walls(u0, dq, u1, dq); let a = u0; for (const d of doors) { walls(a, dp, d - .66, dp); a = d + .66; } walls(a, dp, u1, dp);
      c.gates = doors.map(d => { const w = geo.addWall(at(d - .66, dp), at(d + .66, dp)); w.off = true; return w; });      // the shut doors
      walls(u0, c.d - W, u0, c.d + W); walls(u1, c.d - W, u1, c.d + W);
      if (!o.deck) for (const e of [-1, 1]) { const inner = c.d + e * aisle, outer = c.d + e * (iw - .02); walls(r0, inner, r1, inner); walls(r0, inner, r0, outer); walls(r1, inner, r1, outer); }
      const outer = W + .75, F = floor, home = c.u;
      geo.addSurface?.((X, Z) => { if (c.u !== home || c.open1 < .99) return 0; const l = local(X, Z), a = l[0], b = l[1], across = (b - c.d) * p; if (a > u0 && a < u1 && Math.abs(b - c.d) < iw) return F;
        if (!(across > 0 && across < outer)) return 0; for (let i = 0; i < doors.length; i++) if (Math.abs(a - doors[i]) < .7) return PLATFORM + (F - PLATFORM) * Math.min(1, (outer - across) / (outer - iw)); return 0; });
    } else {
      floorArea(u0 + .05, u1 - .05, c.d - iw, c.d + iw, AVF);
      for (const d of doors) floorArea(d - .62, d + .62, Math.min(c.d + p * (iw - .5), c.d + p * (W + .6)), Math.max(c.d + p * (iw - .5), c.d + p * (W + .6)), AVF);
      for (const e of [-1, 1]) block((r0 + r1) / 2, c.d + e * (aisle + iw) / 2, r1 - r0, iw - aisle, AVF);
    }
    // who is aboard, and where one can sit
    for (const q of o.seats) { const su = U(q.x), sd = D(q.z); if (R() < .16) (c.av ? under : people).push({ u: su, d: sd, du: q.f * s, sit: true, c, y: q.y }); else seats.push({ u: su, d: sd, du: q.f * s, c, y: q.y, of: c.av ? null : { c, du: su - c.u, dd: sd - c.d } }); }
    const mid = U(0); [c.cx, c.cz] = at(mid, c.d); c.doors = doors;
  }
  const yawOf = du => { const [x, z] = at(du, 0), o = at(0, 0); return Math.atan2(o[0] - x, o[1] - z); };
  const crowd = figures(ctx, people.map(q => { const [x, z] = at(q.u, q.d); return { u: q.u, d: q.d, y: H(x, z) + q.c.floor + .02 + q.y, yaw: yawOf(q.du), sit: true }; }), 0, at, 0, true);
  const crowdAv = figures(ctx, under.map(q => ({ u: q.u, d: q.d, y: AVF + .02, yaw: yawOf(q.du), sit: true })), base, at, UNDER);

  // ---- on the map: the trains one can board (one mark for each place to go looking)
  for (const [name, sub, i] of [['Treni fermi · binario 1', 'Intercittà, carrozza aperta', 0], ['Treni fermi · binari 2–11', 'una carrozza aperta per treno', 2], ['Frecciarose · Alta Velocità', 'sotto terra, carrozze aperte', opens.findIndex(c => c.av)]]) {
    const c = opens[i], [x, z] = at(c.doors[0], c.d + c.t.p * 2.5); // the carriage is tinted, like a building; the ones underground have nothing to tint on the surface
    const poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(c.u + a * c.L / 2, c.d + b * 1.5));
    registerVisitable(ctx, { name, sub, x, z, yaw: yawOf(0), ...(c.av ? { noOutline: true } : { poly, h: 4 }) });
  }
  // ---- the name of each train on its two ends
  for (const t of TRAINS) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const g = cv.getContext('2d');
    g.fillStyle = '#ffffffee'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#b3121b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 700 46px sans-serif'; g.fillText(t.name, 256, 36, 490); g.fillStyle = '#22262b'; g.font = '500 24px sans-serif'; g.fillText(t.sub, 256, 76, 490);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const mat = new THREE.MeshBasicMaterial({ map: tex });
    const ends = cars.filter(c => c.t === t); for (const c of [ends[0], ends[ends.length - 1]]) for (const p of [t.p, -t.p]) {
      const pg = new THREE.PlaneGeometry(4.2, .78); if (p > 0) pg.rotateY(Math.PI); const m = new THREE.Mesh(fixed(pg, c.av), mat), W = LIVERY[c.liv].w / 2 + .05;
      const [x, z] = at(c.u - (c.u > t.u + t.len / 2 ? 1 : -1) * 2, t.d + p * W); m.position.set(x, heights(c.liv, c.kind, c.av).floor + (twoFloors(c.liv) ? 2.62 : 2.15), z); m.rotation.y = ROT; if (c.av) { m.layers.enable(UNDER); m.renderOrder = 814; } (c.av ? deep : root).add(m); if (!c.av) (c.plates ||= []).push({ mesh: m, du: -(c.u > t.u + t.len / 2 ? 1 : -1) * 2, dd: p * W });
    }
  }
  // ---- the tracks, all of them, on their real course (those underground are built by lib/binari-under.js)
  const rails = await railNet(ctx, root, paint);
  ctx.shadowsDirty = true;

  // ---- sitting down (lib/sit.js): every empty seat of the open coaches
  let all; { const S = seating(ctx), venue = c => c.venue ||= S.venue({ name: c.t.name });
    all = seats.map(q => { const [x, z] = at(q.u, q.d); return { x, z, h: .48, yaw: yawOf(q.du), av: q.c.av, train: true, of: q.of, venue: venue(q.c), floor: q.c.av ? base + AVF : () => H(x, z) + q.c.floor + q.y }; });
    S.add((x, z, feet, push) => { const below = !!ctx.binari?.state.inside; for (const q of all) if (q.av === below && Math.abs(q.x - x) < 3 && Math.abs(q.z - z) < 3) push(q); });
  }

  const aboard = decks(ctx, double), bodies = trainBodies(ctx, { TRAINS, cars, place, deep, root }); ctx.decks = aboard;
  // the passengers of the surface coaches ride with them
  const riders = people.map((q, i) => ({ i, c: q.c, du: q.u - q.c.u, dd: q.d - q.c.d, lift: q.c.floor + .02 + q.y }));
  const runs = await trainRun(ctx, { TRAINS, cars, seats: all, people: riders, move: crowd.move, bodies });
  // ---- per frame: which car is drawn how
  let tick = 1;
  const update = dt => {
    const moving = runs.update(dt); aboard.update(); if (bodies.update(dt) || moving) tick = 1;
    const p = camera.position, st = ctx.binari?.state, belowNow = p.y < -3 && !!st?.inside || !!ctx.sit?.current?.seat.av;
    root.visible = !belowNow; deep.visible = belowNow;
    crowd.update(p.x, p.z, H(p.x, p.z), !belowNow); crowdAv.update(p.x, p.z, st?.y ?? AVF, belowNow);
    if ((tick += dt) < .25) return; tick = 0;
    rails.update(p);
    const near = [40, 70, 110, 160][ctx.quality] ?? 110;
    for (const e of kinds.values()) e.k = 0;
    for (const c of cars) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (c.open) { c.group.visible = d < near; if (c.group.visible) continue; }
      if (d > 1500) continue;
      const far = d >= near, e = kinds.get(key(c, far)); if (!far) c.low.copy(c.m).elements[13] = heights(c.liv, c.kind, c.av).base; for (const m of e.meshes) m.setMatrixAt(e.k, far ? c.m : c.low); e.k++;
    }
    for (const e of kinds.values()) for (const m of e.meshes) { m.count = e.k; m.visible = e.k > 0; m.instanceMatrix.needsUpdate = true; m.boundingSphere = null; }
    const night = uniforms.uNight.value; glass.color.setScalar(1 + night * 5);
  };
  ctx.trains = { run: runs, rails: rails.stats, list: TRAINS, cars, opens, seats, vehicles: bodies.vehicles, get aboard() { return aboard.inside; }, get sitting() { return !!ctx.sit?.current?.seat.train; } };
  // the underground camera sees only its own layer, so it must be asked every frame
  return update;
}
