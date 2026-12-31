// The trains of Bologna Centrale: regional, intercity and long distance stock of the kinds that call there, the Austrian
// day and night trains, and two high speed trains in the underground station. They come and go (lib/train-run.js), every
// passenger car is open and one walks right through them (lib/train-deck.js), people ride, get on and off
// (lib/train-people.js). Brand names are garbled on purpose.
import { sitting as seating } from '../lib/sit.js';
import * as THREE from 'three';
import { LIVERY, Shape, car, openCoach } from '../lib/trains.js';
import { at, local as toStation, ROT } from '../lib/station-plan.js';
import { LEVEL, floorArea, PIT_HOLES } from '../lib/binari-plan.js';
import { registerVisitable } from '../lib/visitabili.js';
import { decks, toWorld, toLocal, doorsOpen } from '../lib/train-deck.js';
import { platformY } from '../lib/binari-surface.js';
import { trainDrive } from '../lib/train-drive.js';
import { railNet } from '../lib/rail-net.js';
import { trainRun } from '../lib/train-run.js';
import { trainModels, modelFor, INSIDE } from '../lib/train-models.js';
import { trainBodies, shutCar } from '../lib/train-body.js';
import { trainPeople } from '../lib/train-people.js';
import { trainBoard } from '../lib/train-board.js';

// (the low floor of a double-decker is 60 cm over the rail, about the height of the platform)
const UNDER = 2, RAIL = .17, FLOOR = RAIL + .6, PLATFORM = LEVEL.top, AVF = LEVEL.av + .05, AVDROP = AVF - (LEVEL.pit + .28);
// what the walker needs to know of a modelled car: its doors on the platform side, its seats, how wide it is inside
function hollow(q, side) {
  const doors = []; for (const d of q.doors) if (d.side === side && !doors.some(x => Math.abs(x - d.mid) < .1)) doors.push(d.mid);
  // the seats drawn in the model: the aisle is what they leave in the middle
  const iw = q.width / 2 - .16, seats = q.seats.map(s => ({ x: s.x, z: s.z, f: s.f, y: s.h - .48 }));
  const rows = seats.length ? [Math.min(...seats.map(s => s.x)) - .5, Math.max(...seats.map(s => s.x)) + .5] : [-q.length / 2 + 3, q.length / 2 - 3];
  const aisle = seats.length ? Math.min(...q.seats.map(s => Math.abs(s.z) - s.w / 2)) : .36;
  return { iw, doors, seats, rows, aisle, deck: null };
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
TRAINS[10].d = 20.55; TRAINS[10].p = -1; TRAINS[10].u = 303;                  // the eastern stub: the track north of its first platform, where it is laid
TRAINS[10].snap = true;                                                     // (that track slants: the cars lie along it, not along u)


export async function add(ctx) {
  const { scene, geo, camera, uniforms } = ctx, H = geo.height ? (x, z) => geo.height(x, z) : () => 0, base = ctx.binari?.base ?? ctx.station?.base ?? 0;
  // Every floor asks for the same spot: turn it into station coordinates once
  let lastX = NaN, lastZ = NaN, lastQ = null; const local = (X, Z) => { if (X !== lastX || Z !== lastZ) { lastX = X; lastZ = Z; lastQ = toStation(X, Z); } return lastQ; };
  // the doors: each corner of a leaf slides by aSlide, as far open as its car's iOpen says for that side
  const sliding = m => { m.onBeforeCompile = function (s, r) { THREE.Material.prototype.onBeforeCompile.call(this, s, r); s.vertexShader = 'attribute vec3 aSlide;\nattribute vec2 iOpen;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += aSlide.xy * (aSlide.z > 0. ? iOpen.y : iOpen.x);'); };
    m.customProgramCacheKey = function () { return THREE.Material.prototype.customProgramCacheKey.call(this) + 'door'; }; return m; };
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), glass = new THREE.MeshBasicMaterial({ vertexColors: true }), lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const see = sliding(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide })), dark = sliding(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const doorPaint = sliding(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), avPaint = sliding(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  // the lamps inside, at night: what aLamp marks (lib/train-models.js) gives back some of its own colour, warm
  { const before = doorPaint.onBeforeCompile, key = doorPaint.customProgramCacheKey;
    doorPaint.onBeforeCompile = function (s, r) { before.call(this, s, r); s.uniforms.uTrainNight = uniforms.uNight;
      s.vertexShader = 'attribute float aLamp;\nvarying float vLamp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = aLamp;');
      s.fragmentShader = 'uniform float uTrainNight;\nvarying float vLamp;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .93, .8) * (vLamp * uTrainNight);'); };
    doorPaint.customProgramCacheKey = function () { return key.call(this) + 'lamps'; }; }
  const fixed = (g, av) => { if (av) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + base), 1)); return g; };
  const root = new THREE.Group(), deep = new THREE.Group(); root.name = 'treni'; deep.name = 'treni-av'; scene.add(root, deep);
  const pause = () => new Promise(r => setTimeout(r, 0));
  const stock = await trainModels();
  const twoFloors = liv => liv === 'rock' || liv === 'vivalto';
  // where a car's own y = 0 (the rail for the modelled ones) and its floor stand: the double-deckers keep the low floor,
  // the single-deckers have the real one, up steps from the platform
  const heights = (liv, kind, av) => { const f = stock.info[modelFor(liv, kind)].floor;
    return twoFloors(liv) ? { base: av ? AVF - f : RAIL, floor: av ? AVF : FLOOR, drop: FLOOR } : { base: av ? AVF - f : RAIL, floor: av ? AVF : RAIL + f, drop: av ? AVDROP : f }; };

  // ---- lay the trains out: every car its place
  const cars = [], walk = [];
  for (const t of TRAINS) {
    // the modelled cars have their own lengths (the double-deckers keep theirs); a short car makes room for more of them
    { const want = t.cars.reduce((s, c) => s + c[1], 0), sized = t.cars.map(c => twoFloors(c[0]) ? c : [c[0], +stock.info[modelFor(c[0], c[2])].length.toFixed(2), c[2], c[3]]), at = sized.findIndex(c => c[2] === 'coach');
      if (at >= 0) while (sized.reduce((s, c) => s + c[1], 0) + sized[at][1] <= want + 4) sized.splice(at, 0, [...sized[at]]);
      t.cars = sized; }
    let u = t.u; const len = t.cars.reduce((s, c) => s + c[1], 0), own = [];
    t.len = len;
    for (const [i, [liv, L, kind, nose]] of t.cars.entries()) {
      // the nose of an end car points away from the train
      const flip = kind === 'cab' || kind === 'power' ? nose < 0 : kind === 'loco' && i > 0, side = (flip ? 1 : -1) * t.p;
      const h = heights(liv, kind, !!t.av), c = { t, last: kind === 'coach' && i === t.cars.length - 1, liv, L, kind, nose: Math.abs(nose), side, flip, u: u + L / 2, d: t.d, av: !!t.av,
        walkable: (kind === 'coach' || kind === 'cab') && liv !== 'aln', floor: h.floor, base: h.base, level: AVF, turn: ROT + (flip ? Math.PI : 0), roll: 0, ends: 0, hidden: false };
      [c.x, c.z] = at(c.u, c.d); c.floorY = c.av ? (x, z) => base - H(x, z) + AVF : () => c.floor;
      own.push(c); cars.push(c); u += L;
    }
    // who is coupled to whom: +x of a car is towards +u unless it is turned round
    for (const [i, c] of own.entries()) if (c.walkable) {
      const next = own[i + (c.flip ? -1 : 1)], prev = own[i + (c.flip ? 1 : -1)];
      c.front = next?.walkable ? next : null; c.back = prev?.walkable ? prev : null; c.ends = (c.front ? 1 : 0) | (c.back ? 2 : 0); walk.push(c);
    }
    // underground the train takes from the trench only what it fills: taking the whole trench, with the second track and
    // the metres of ballast beside it, left walls nobody could see. It takes it with it when it goes (lib/train-run.js)
    if (t.av) { const w = LIVERY[t.cars[0][0]].w / 2, n0 = Math.abs(t.cars[0][3] || 0), n1 = Math.abs(t.cars.at(-1)[3] || 0); t.holes = [];
      const hole = (a, b, k) => { const h = [a, b, t.d - w * k - .02, t.d + w * k + .02]; PIT_HOLES.push(h); t.holes.push({ h, a, b }); };
      hole(t.u + n0 * .7, t.u + len - n1 * .7, 1); if (n0) hole(t.u, t.u + n0 * .7, .6); if (n1) hole(t.u + len - n1 * .7, t.u + len, .6); }      // the noses taper
  }

  // ---- the insides, and what stops a walker
  const inner = new Map();
  for (const c of cars) {
    let into = c.walls = [];
    // each wall remembers where it is on its car, to go with it
    const hold = w => { const [ax, az] = toLocal(c, w.a[0], w.a[1]), [bx, bz] = toLocal(c, w.b[0], w.b[1]); w.local = [ax, az, bx, bz]; return w; };
    const wall = (u0, d0, u1, d1) => { const w = hold(geo.addWall(at(u0, d0), at(u1, d1))); into.push(w); return w; };
    if (!c.walkable) { if (!c.av) shutCar(wall, c, LIVERY[c.liv].w / 2); continue; }
    const q = stock.get(c.liv, c.kind, c.ends), kind = modelFor(c.liv, c.kind), spec = INSIDE[kind], cab = c.kind === 'cab';
    let o;
    if (twoFloors(c.liv)) {
      const doors = [...new Set(q.doors.map(d => +d.mid.toFixed(2)))].sort((a, b) => a - b), k = [c.side, c.ends, cab ? 1 : 0].join();
      let e = inner.get(k); if (!e) inner.set(k, e = openCoach(LIVERY[c.liv], c.L, c.side, { doors, cab, gang: { front: !!c.front, back: !!c.back } }));
      o = e;
    } else o = hollow(q, c.side);
    const W = q.width / 2, xmax = cab ? (spec.cab ?? o.doors.at(-1) + 1) : c.L / 2 - spec.rear;
    c.w = { iw: o.iw, hw: W, xmin: -(c.L / 2 - spec.rear), xmax, rows: o.rows, aisle: o.aisle, deck: o.deck, doors: o.doors, seats: o.seats, inn: o.inn, front: c.front, back: c.back };
    if (c.av) {
      // the sill of each open door, which the walker below steps over on to the train
      const p = c.t.p, a = c.d + p * (c.w.iw - .7), b = c.d + p * (W + .6);
      c.sills = o.doors.map(lx => { const du = c.u + lx * (c.flip ? -1 : 1), s = floorArea(du - .62, du + .62, Math.min(a, b), Math.max(a, b), AVF); s.on0 = s.u0; s.on1 = s.u1; return s; });
      continue;
    }
    const p = c.t.p, dp = c.d + p * W, dq = c.d - p * W, lowU = c.flip ? c.front : c.back, highU = c.flip ? c.back : c.front;
    const u0 = c.u - c.L / 2 + (lowU ? 0 : .3), u1 = c.u + c.L / 2 - (highU ? 0 : .3), doors = o.doors.map(lx => c.u + lx * (c.flip ? -1 : 1)).sort((a, b) => a - b);
    wall(u0, dq, u1, dq); let a = u0; for (const d of doors) { wall(a, dp, d - .66, dp); a = d + .66; } wall(a, dp, u1, dp);
    c.gates = doors.map(d => { const w = hold(geo.addWall(at(d - .66, dp), at(d + .66, dp))); w.off = true; return w; });      // the shut doors
    if (!lowU) wall(u0, c.d - W, u0, c.d + W); if (!highU) wall(u1, c.d - W, u1, c.d + W);
  }
  // the floors one steps on from outside (further in, lib/train-deck.js takes over), wherever the car now stands
  const stepped = walk.filter(c => !c.av);
  geo.addSurface?.((X, Z) => {
    for (let i = 0; i < stepped.length; i++) {
      const c = stepped[i], dx = X - c.x, dz = Z - c.z, r = c.L / 2 + 3; if (dx > r || dx < -r || dz > r || dz < -r || !doorsOpen(c) || c.run.off !== 0 && !c.run.manual) continue;
      const cs = Math.cos(c.turn), sn = Math.sin(c.turn), x = dx * cs - dz * sn, z = dx * sn + dz * cs; if (x > c.L / 2 || x < -c.L / 2 || Math.abs(z) > c.w.hw + .75) continue;
      if (Math.abs(z) < c.w.iw) return x > -c.L / 2 + .3 && x < c.L / 2 - .3 ? c.floor : 0;
      if (z * c.side > 0) for (let k = 0; k < c.w.doors.length; k++) if (Math.abs(x - c.w.doors[k]) < .7) { const q = local(X, Z), from = c.run.off === 0 ? PLATFORM : platformY(q[0], q[1]); return from + (c.floor - from) * Math.min(1, (c.w.hw + .75 - Math.abs(z)) / (c.w.hw + .75 - c.w.iw)); }
      return 0;
    }
    return 0;
  });

  // ---- drawing: every car is an instance, detailed close by and simple far off
  const kinds = new Map();
  const nearKey = c => [c.liv, c.kind, c.walkable ? c.side : 0, c.ends, c.av ? 1 : 0].join();
  const farKey = c => ['far', c.liv, c.L, c.kind, c.nose, c.side, c.av ? 1 : 0, c.last ? 1 : 0].join();
  for (const c of cars) for (const [k, far] of [[nearKey(c), false], [farKey(c), true]]) { let e = kinds.get(k); if (!e) kinds.set(k, e = { c, far, n: 0, k: 0 }); e.n++; c[far ? 'farKind' : 'nearKind'] = e; }
  for (const e of kinds.values()) {
    const { c, far } = e, h = heights(c.liv, c.kind, c.av);
    const mesh = (geometry, material, doors) => {
      if (!geometry.attributes.position.count) return null;
      if (doors) { const g = new THREE.BufferGeometry(); for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]); const a = new THREE.InstancedBufferAttribute(new Float32Array(e.n * 2), 2); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iOpen', a); geometry = g; }
      const m = new THREE.InstancedMesh(fixed(geometry, c.av), material, e.n); m.count = 0; m.visible = false; if (c.av) { m.layers.enable(UNDER); m.renderOrder = material === see ? 815 : 814; } (c.av ? deep : root).add(m); return m;
    };
    // far off the simple drawn car stands in for the model
    if (far) { const S = car(LIVERY[c.liv], c.L, { kind: c.kind, nose: c.nose, side: c.side, drop: h.drop, far, last: c.last }); e.body = [mesh(S.geometry(0), c.av ? lit : paint), mesh(S.geometry(1), glass)].filter(Boolean); }
    else if (c.liv === 'aln') e.body = stock.textured.map(q => mesh(q.geometry.clone(), q.material));
    else {
      const q = stock.get(c.liv, c.kind, c.ends);
      e.body = [mesh(q.paint, c.av ? avPaint : doorPaint, true)];
      e.see = mesh(q.glass, see, true); e.dark = mesh(q.glass, dark, true);
      if (c.walkable) {
        let S;
        if (twoFloors(c.liv)) S = c.w.inn;
        else {      // the steps up from the platform, at each door on that side
          S = new Shape(); const W = c.w.hw, down = h.floor - (c.av ? AVF : PLATFORM);
          if (down > .15) for (const dx of c.w.doors) for (let k = 1; k <= 3; k++) { const y = -down * k / 3.6, a = c.side * (W - .25 + k * .24), b = c.side * (W - .25 + (k - 1) * .24); S.box(dx - .55, dx + .55, y - .04, y, Math.min(a, b), Math.max(a, b), '#8b9096'); }
        }
        e.extra = mesh(S.geometry(0), twoFloors(c.liv) ? lit : paint);
      }
    }
    await pause();
  }
  for (const c of cars) delete c.w?.inn;

  // ---- on the map: the trains (one mark for each place to go looking)
  for (const [name, sub, i] of [['Treni · binario 1', 'Intercittà, si sale', 0], ['Treni · binari 2–11', 'si sale e si passa di carrozza in carrozza', 2], ['Frecciarose · Alta Velocità', 'sotto terra', 11]]) {
    const own = walk.filter(c => c.t === TRAINS[i]), c = own[own.length >> 1], [x, z] = at(c.u + c.w.doors[0] * (c.flip ? -1 : 1), c.d + c.t.p * 2.5);
    const poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(c.u + a * c.L / 2, c.d + b * 1.5)), o = at(0, 0), q = at(0, 1), yaw = Math.atan2(o[0] - q[0], o[1] - q[1]);
    registerVisitable(ctx, { name, sub, x, z, yaw: yaw + (c.t.p > 0 ? Math.PI : 0), ...(c.av ? { noOutline: true } : { poly, h: 4 }) });
  }
  // ---- the tracks, all of them, on their real course (those underground are built by lib/binari-under.js)
  const rails = await railNet(ctx, root, paint);
  ctx.shadowsDirty = true;

  // ---- sitting down (lib/sit.js): every empty seat of the open cars, made when one comes near
  const S = seating(ctx);
  const chairs = c => c.chairs ||= c.w.seats.map((s, i) => {
    const q = { h: .48, av: c.av, train: true, of: { c, i }, venue: c.t.venue ||= S.venue({ name: c.t.name }), gone: () => c.drawn.has(i),
      floor: () => (c.av ? base + AVF : H(q.x, q.z) + c.floor) + s.y,
      follow() { [q.x, q.z] = toWorld(c, s.x, s.z); q.yaw = Math.atan2(-s.f * Math.cos(c.turn), s.f * Math.sin(c.turn)); } };
    q.follow(); return q;
  });
  S.add((x, z, feet, push) => { const below = !!ctx.binari?.state.inside; for (const c of walk) if (c.av === below && Math.abs(c.x - x) < c.L && Math.abs(c.z - z) < c.L) for (const q of chairs(c)) if (Math.abs(q.x - x) < 3 && Math.abs(q.z - z) < 3) push(q); });

  let tick = 1;
  const moved = () => { tick = 1; };
  const bodies = trainBodies(ctx, { TRAINS, cars, deep, root });
  const runs = await trainRun(ctx, { TRAINS, cars, bodies, moved });
  const aboard = decks(ctx, walk); ctx.decks = aboard;
  const people = trainPeople(ctx, { runs: runs.runs, cars: walk, base });
  const board = trainBoard(ctx, runs);
  const drive = await trainDrive(ctx, { trains: runs, cars, bodies, deck: aboard, root, deep, base, moved });
  ctx.trainDrive = drive;

  // ---- per frame: which car is drawn how
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  // a car off the rails on its flank turns about the edge it lies on, not the middle of the floor
  const tipped = (c, y) => { const up = y - c.base, s = Math.sign(c.roll), k = s * c.hw * (1 - Math.cos(c.roll)) + up * Math.sin(c.roll);
    return P.set(c.x + Math.sin(c.turn) * k, c.base + up * Math.cos(c.roll) + c.hw * Math.abs(Math.sin(c.roll)), c.z + Math.cos(c.turn) * k); };
  const at3 = (c, y) => c.wreck && c.roll ? tipped(c, y) : P.set(c.x, y, c.z);
  const put = (mesh, k, c, open) => { mesh.setMatrixAt(k, M); if (open !== undefined) { const a = mesh.geometry.attributes.iOpen.array; a[k * 2] = c.side < 0 ? open : 0; a[k * 2 + 1] = c.side > 0 ? open : 0; } };
  function draw(p) {
    const near = [30, 45, 70, 110][ctx.quality] ?? 70, mine = drive.run ?? aboard.inside?.coach?.run ?? ctx.sit?.current?.seat.of?.c.run;
    for (const e of kinds.values()) { e.k = 0; e.ks = 0; e.kd = 0; }
    for (const c of cars) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      c.hidden = c.run.phase === 'away' && c.run !== mine && d > 200;
      if (c.hidden || c.ghost || d > 1500) continue;      // (ghost: the car whose cab the player is looking out of)
      const far = d >= near && c.run !== mine, e = far ? c.farKind : c.nearKind, y = far ? c.floor : c.base;
      Q.setFromAxisAngle(UP, c.turn); if (c.roll) Q.multiply(Q2.setFromAxisAngle(X, c.roll));
      M.compose(at3(c, y), Q, ONE);
      if (far || c.liv === 'aln') { for (const m of e.body) put(m, e.k, c); e.k++; continue; }
      const open = c.walkable ? c.open1 ?? 1 : 0;
      for (const m of e.body) put(m, e.k, c, open);
      // see-through only close to: seen from further the windows are dark glass, which costs much less
      if (d < 30 || c.run === mine) { if (e.see) put(e.see, e.ks++, c, open); } else if (e.dark) put(e.dark, e.kd++, c, open);
      if (e.extra) { M.compose(at3(c, c.floor), Q, ONE); put(e.extra, e.k, c); }
      e.k++;
    }
    const show = (m, n) => { if (!m) return; m.count = n; m.visible = n > 0; if (!n) return; m.instanceMatrix.needsUpdate = true; m.boundingSphere = null; if (m.geometry.attributes.iOpen) m.geometry.attributes.iOpen.needsUpdate = true; };
    for (const e of kinds.values()) { for (const m of e.body) show(m, e.k); show(e.extra, e.k); show(e.see, e.ks); show(e.dark, e.kd); }
  }
  const update = dt => {
    const moving = runs.update(dt) | drive.update(dt); aboard.update(); if (bodies.update(dt) || moving) tick = 1;
    const p = camera.position, st = ctx.binari?.state, belowNow = p.y < -3 && !!st?.inside || !!ctx.sit?.current?.seat.av;
    root.visible = !belowNow; deep.visible = belowNow;
    people.update(dt, belowNow);
    if ((tick += dt) < .25) return; tick = 0;
    rails.update(p); draw(p);
    const night = uniforms.uNight.value; glass.color.setScalar(1 + night * 5); dark.color.setScalar(1 + night * 5);
    for (const q of stock.textured) q.material.emissiveIntensity = night;
    lit.color.setScalar(1 - .3 * night);      // the two-floor cars are already lit: by night their white walls would glare
  };
  ctx.trains = { run: runs, drive, departures: board.rows, platform: board.number, people, rails: rails.stats, list: TRAINS, cars, walk, vehicles: bodies.vehicles, board: aboard.board, get aboard() { return aboard.inside; }, get sitting() { return !!ctx.sit?.current?.seat.train; } };
  // the underground camera sees only its own layer, so it must be asked every frame
  return update;
}
