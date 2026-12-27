// The lifts of Bologna Centrale (where they are: LIFTS in lib/binari-plan.js): call one, walk in, choose the floor. The
// cabin is a closed steel box that looks the same on every floor, so while the doors are shut the rider is simply put in
// the cabin of the floor they are going to. In the open the walls are the city's, below the street they are P.BLOCKS.
import * as THREE from 'three';
import { Bake, Signs, frame } from './binari-kit.js';
import * as P from './binari-plan.js';
import { trainShot } from './train-sound.js';

const { LIFTS, CAB, LEVEL } = P;
const W = CAB.half, T = CAB.wall, D = CAB.door, HIGH = CAB.high, IN = W - T, SLIDE = D - .05;
// how far up the casing of a cabin goes, from each floor to the ceiling over it
const casing = s => s.surface === 'atrium' ? 2.7 : s.surface ? 3.1 : s.y === LEVEL.under ? 2.9 : s.y === LEVEL.kiss ? P.KISS.h : s.y === LEVEL.hall ? P.HALL.h : P.AV.h;

export function stationLifts(ctx, { base, T: textures, inMat, surfaceMat, zones, up, fixed, yawFace }) {
  const { geo, scene } = ctx, H = geo.height ? (x, z) => geo.height(x, z) : () => 0, { at, local } = P;
  // the lettering of the lifts in a small atlas of its own: the station's is full
  const signs = new Signs(256), signMat = new THREE.MeshBasicMaterial({ map: signs.tex, vertexColors: true, fog: false, toneMapped: false });
  const atrium = frame(scene, 'binari-lift-atrium');
  const places = { under: zones.under, kiss: zones.kiss, hall: zones.hall, av: zones.av, street: up, atrium };
  const nameOf = s => s.surface === 'atrium' ? 'atrium' : s.surface ? 'street' : s.y === LEVEL.under ? 'under' : s.y === LEVEL.kiss ? 'kiss' : s.y === LEVEL.hall ? 'hall' : 'av';
  const bakes = new Map(), stops = [], lifts = [];
  const bakeOf = key => { let b = bakes.get(key); if (!b) bakes.set(key, b = { B: new Bake(textures), stops: [] }); return b; };
  // a point of the cabin of a stop: s across the door, t towards it (from the middle of the cabin)
  const uOf = (stop, s, t) => stop.u + stop.fu * t - stop.fd * s, dOf = (stop, s, t) => stop.d + stop.fd * t + stop.fu * s;
  for (const L of LIFTS) {
    const lift = { L, car: 0, to: -1, next: -1, wait: 0, t: 0, hold: 0, rider: false, stops: [] }; lifts.push(lift);
    L.stops.forEach((s, i) => {
      const f = [s.dir[1] === 'u' ? (s.dir[0] === '+' ? 1 : -1) : 0, s.dir[1] === 'd' ? (s.dir[0] === '+' ? 1 : -1) : 0];
      const stop = { lift, i, y: s.y, surface: s.surface, name: s.name, u: L.u, d: L.d, fu: f[0], fd: f[1], open: 0, shut: true, key: nameOf(s), n: 0, walls: null, block: null };
      lift.stops.push(stop); stops.push(stop); const K = bakeOf(stop.key); stop.n = K.stops.push(stop) - 1;
      draw(K.B, stop, casing(s)); solid(stop);
    });
  }

  function draw(B, stop, top) {
    const y = stop.y, pt = (s, t, h) => [uOf(stop, s, t), y + h, dOf(stop, s, t)];
    const face = (key, s0, t0, s1, t1, h0, h1, col, o) => B.quad(key, pt(s0, t0, h0), pt(s1, t1, h0), pt(s1, t1, h1), pt(s0, t0, h1), col, o);
    const flat = (key, s0, s1, t0, t1, h, col, o) => B.quad(key, pt(s0, t0, h), pt(s1, t0, h), pt(s1, t1, h), pt(s0, t1, h), col, o);
    const lit = { glow: true };
    // inside: the same on every floor
    flat('cab', -IN, IN, -IN, IN + T, .02, '#4b4e53', lit); flat('cab', -IN, IN, -IN, IN, 2.5, '#d4d8dc', lit); flat('cab', -.55, .55, -.55, .55, 2.49, '#fff7dd', lit);
    face('cab', -IN, -IN, IN, -IN, 0, 2.5, '#a9b0b7', lit);
    for (const s of [-IN, IN]) face('cab', s, -IN, s, IN, 0, 2.5, '#bcc2c8', lit);
    for (const [a, b] of [[-IN, -D], [D, IN]]) face('cab', a, IN, b, IN, 0, 2.5, '#c6ccd1', lit);
    face('cab', -D, IN, D, IN, HIGH, 2.5, '#c6ccd1', lit);
    for (const s of [-D, D]) face('cab', s, IN, s, W, 0, HIGH, '#6d737a', lit);
    B.rod('cab', pt(-IN + .06, -IN + .05, .98), pt(IN - .06, -IN + .05, .98), .05, '#5d636a');
    face('cab', D + .09, IN - .012, D + .33, IN - .012, .95, 1.55, '#2b2e33', lit);
    for (let k = 0; k < 4; k++) face('cab', D + .18, IN - .016, D + .24, IN - .016, 1.02 + k * .13, 1.08 + k * .13, k === 3 - stop.i ? '#ffc640' : '#dfe3e7', lit);
    // the casing outside, its door frame and the call button
    const steel = '#8f979f', dark = '#3b4046';
    face('speck', -W, -W, W, -W, 0, top, steel);
    for (const s of [-W, W]) face('speck', s, -W, s, W, 0, top, steel);
    for (const [a, b] of [[-W, -D], [D, W]]) face('speck', a, W, b, W, 0, top, '#a7aeb5');
    face('speck', -D, W, D, W, HIGH, top, '#a7aeb5'); flat('speck', -W, W, -W, W, top, '#6f767e');
    for (const s of [-D - .06, D]) face('plain', s, W + .012, s + .06, W + .012, 0, HIGH + .06, dark);
    face('plain', -D, W + .012, D, W + .012, HIGH, HIGH + .06, dark);
    face('plain', D + .16, W + .014, D + .34, W + .014, 1.0, 1.3, dark); face('plain', D + .22, W + .018, D + .28, W + .018, 1.12, 1.18, '#ffc640', lit);
    const along = stop.fu ? 'd' : 'u';
    if (stop.surface !== 'atrium') signs.place(B, uOf(stop, 0, W + .06), y + Math.min(top - .14, 2.62), dOf(stop, 0, W + .06), along, .24, 'Ascensore  ▲▼', { bg: '#143c8c', one: false, keep: true, w: 384, h: 48, font: 28 });
    signs.place(B, uOf(stop, 0, IN - .05), y + 2.425, dOf(stop, 0, IN - .05), along, .14, stop.name, { bg: '#111418', fg: '#ffc640', keep: true, w: 384, h: 48, font: 28 });
  }

  // the walls of a cabin, and its door shut
  function solid(stop) {
    const t = W - T / 2;
    if (stop.surface) {
      const wall = (s0, t0, s1, t1) => geo.addWall(at(uOf(stop, s0, t0), dOf(stop, s0, t0)), at(uOf(stop, s1, t1), dOf(stop, s1, t1)));
      wall(-t, -t, t, -t); wall(-t, -t, -t, t); wall(t, -t, t, t); wall(-t, t, -D, t); wall(D, t, t, t);
      stop.walls = wall(-D, t, D, t);
      // the one of the atrium stands behind the wall (layers/stazione.js leaves its room in the west wing): on the hall's floor
      if (stop.surface === 'atrium') geo.addSurface?.((x, z) => { const [u, d] = local(x, z); return Math.abs(u - stop.u) < W && Math.abs(d - stop.d) < W ? base - H(x, z) : 0; });
    } else {
      const box = (s0, s1, t0, t1) => { const u0 = uOf(stop, s0, t0), u1 = uOf(stop, s1, t1), d0 = dOf(stop, s0, t0), d1 = dOf(stop, s1, t1); return [Math.min(u0, u1), Math.max(u0, u1), Math.min(d0, d1), Math.max(d0, d1), stop.y]; };
      P.BLOCKS.push(box(-W, W, -W, -IN), box(-W, -IN, -W, W), box(IN, W, -W, W), box(-W, -D, IN, W), box(D, W, IN, W));
      stop.block = box(-D, D, IN, W); P.BLOCKS.push(stop.block);
    }
  }

  // ---- below the street, the way from the underpasses to the cabins that stand behind their wall
  { const B = bakeOf('under').B, U = LEVEL.under, top = U + P.UNDER_H;
    for (const G of P.LIFT_GAPS) {
      const lift = LIFTS.find(L => Math.abs(L.d - (G.d0 + G.d1) / 2) < .1 && L.stops.some(s => s.y === U)), end = lift.u - W;
      P.floorArea(G.u - .4, lift.u + W, G.d0 + .05, G.d1 - .05, U);
      if (end - G.u > .05) { B.floor('floor', G.u, end, G.d0, G.d1, U + .004, '#d9d6cf'); B.floor('ceil', G.u, end, G.d0, G.d1, top, '#c9cbc8'); for (const d of [G.d0, G.d1]) B.wallU('tile', G.u, end, d, U, top, '#e4e0d2');
        if (end - G.u > .3) signs.place(B, G.u - .08, U + 2.62, (G.d0 + G.d1) / 2, 'd', .3, 'Ascensore · ' + lift.stops[0].name + '  ▶', { bg: '#143c8c', keep: true, one: true, w: 512, h: 48, font: 28 }); }
    } }

  // ---- meshes and doors
  const inside = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  const leaf = new THREE.BoxGeometry(D, HIGH, .045), shade = [], n = leaf.attributes.normal, silver = new THREE.Color('#b9c0c6');
  for (let i = 0; i < n.count; i++) { const k = Math.abs(n.getZ(i)) > .5 ? 1 : .6; shade.push(silver.r * k, silver.g * k, silver.b * k); }
  leaf.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3();
  const made = [];
  for (const [key, K] of bakes) {
    const open = key === 'street', surface = open || key === 'atrium', group = open ? new THREE.Group() : surface ? atrium : frame(scene, 'binari-lift-' + key);
    if (open) { group.position.copy(up.position); group.rotation.copy(up.rotation); scene.add(group); }
    for (const m of K.B.meshes((k, map) => k === 'cab' ? inside : k === 'signs' ? signMat : surface ? surfaceMat(k, map) : inMat(k, map))) {
      if (!open) { fixed(m); if (!surface) m.renderOrder = 814; m.layers.enable(2); } group.add(m); }
    const g = leaf.clone(); if (!open) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + base), 1));
    const doors = new THREE.InstancedMesh(g, inside, K.stops.length * 2); doors.frustumCulled = false; doors.userData.noPunch = true; doors.userData.loose = true;
    if (!open) { doors.layers.enable(2); if (!surface) doors.renderOrder = 814; }
    group.add(doors);
    for (const s of K.stops) { s.doors = doors; pose(s); }
    made.push({ key, group });
  }
  function pose(stop) {
    X.set(-stop.fd, 0, -stop.fu); Z.set(stop.fu, 0, -stop.fd); M.makeBasis(X, Y, Z);
    for (let k = 0; k < 2; k++) { const s = (k ? 1 : -1) * (D / 2 + SLIDE * stop.open), t = W - T / 2; M.setPosition(uOf(stop, s, t), stop.y + HIGH / 2 + .02, -dOf(stop, s, t)); stop.doors.setMatrixAt(stop.n * 2 + k, M); }
    stop.doors.instanceMatrix.needsUpdate = true;
  }
  function collide(stop) {
    const shut = stop.open < .8; if (shut === stop.shut) return; stop.shut = shut;
    if (stop.walls) stop.walls.off = !shut;
    else if (shut) P.BLOCKS.push(stop.block); else P.BLOCKS.splice(P.BLOCKS.indexOf(stop.block), 1);
  }

  // ---- where the player is with respect to the cabin doors (kept, not remade each frame)
  const me = { u: 0, d: 0, y: 0, below: false, stop: null, s: 0, t: 0 };
  function find() {
    me.stop = null; if (ctx.mode !== 'walk') return me;
    const st = ctx.binari?.state; me.below = !!st?.inside;
    if (me.below) { if (ctx.driver?.kind !== 'walk') return me; me.u = st.u; me.d = st.d; me.y = st.y; }
    else { if (ctx.driver) return me; const q = local(ctx.player.x, ctx.player.z); me.u = q[0]; me.d = q[1]; }
    for (let i = 0; i < stops.length; i++) {
      const p = stops[i], du = me.u - p.u, dd = me.d - p.d; if (du * du + dd * dd > 16) continue;
      if (me.below ? p.surface || Math.abs(p.y - me.y) > .6 : !p.surface) continue;
      const t = du * p.fu + dd * p.fd, s = -du * p.fd + dd * p.fu;
      if (t > -IN && t < W + 1.8 && Math.abs(s) < (t > W ? 1.4 : IN)) { me.stop = p; me.s = s; me.t = t; break; }
    }
    return me;
  }
  const inCab = () => me.t < IN && Math.abs(me.s) < IN;

  const ding = stop => { const [x, z] = at(stop.u, stop.d); trainShot(ctx, 'chime', x, z, .5, 8); };
  function start(lift, to) { if (to === lift.car) { lift.hold = 6; return; } lift.to = to; lift.wait = lift.stops[lift.car].open > 0 ? 1.1 : .1; lift.t = 1.2 + 1.6 * Math.abs(to - lift.car); lift.hold = 0; lift.rider = false; }
  function arrive(lift) {
    const from = lift.stops[lift.car], to = lift.stops[lift.to]; lift.car = lift.to; lift.to = -1; lift.hold = 6;
    if (lift.rider) { find(); if (me.stop === from && inCab()) carry(from, to); lift.rider = false; }
    ding(to);
    if (lift.next >= 0 && lift.next !== lift.car) lift.hold = 2.5;
  }
  // the same place in the cabin of another floor
  function carry(from, to) {
    const u = uOf(to, me.s, me.t), d = dOf(to, me.s, me.t), yaw = ctx.player.yaw + yawFace(to.fu, to.fd) - yawFace(from.fu, from.fd), B = ctx.binari;
    if (to.surface) { if (me.below) { B.jump(u, d, from.y); B.leave(); } const [x, z] = at(u, d); ctx.placePlayer?.(x, z, yaw); }
    else if (me.below) B.jump(u, d, to.y);
    else B.enter(u, d, to.y);
    ctx.look?.(yaw); ctx.player.yaw = yaw;
  }

  const go = i => () => { find(); const p = me.stop; if (!p || !inCab()) return; const l = p.lift, to = i ? p.i - 1 : p.i + 1; if (l.to >= 0 || to < 0 || to >= l.stops.length) return; start(l, to); l.rider = true; };
  const down = go(0), rise = go(1), nothing = () => {};
  const call = () => { find(); const p = me.stop; if (!p || inCab()) return; const l = p.lift; if (l.to >= 0) { if (l.to !== p.i) l.next = p.i; } else start(l, p.i); };
  const first = { label: '', dist: .1, run: nothing }, second = { key: 'c', label: '', dist: .11, run: rise };
  function offer(which) {
    find(); const p = me.stop; if (!p) return null; const l = p.lift;
    if (inCab()) {
      const below = p.i + 1 < l.stops.length, above = p.i > 0;
      if (which) { if (l.to >= 0 || !(below && above)) return null; second.label = `Sali · ${l.stops[p.i - 1].name}`; return second; }
      if (l.to >= 0) { first.label = 'Ascensore in movimento…'; first.run = nothing; }
      else if (below) { first.label = `Scendi · ${l.stops[p.i + 1].name}`; first.run = down; }
      else { first.label = `Sali · ${l.stops[p.i - 1].name}`; first.run = rise; }
      return first;
    }
    if (which || l.to < 0 && l.car === p.i && p.open > .5) return null;
    const coming = l.to === p.i || l.next === p.i; first.label = coming ? 'Ascensore in arrivo…' : 'Chiama l’ascensore'; first.run = coming ? nothing : call; return first;
  }
  ctx.actions?.push(() => offer(0));
  ctx.actions?.push(() => offer(1));

  return {
    stops, lifts,
    // E or C pressed while walking below the street: true when a lift took it
    key(code) { const a = offer(code === 'KeyC' ? 1 : 0); if (!a) return false; a.run(); return true; },
    update(dt) {
      find(); const here = me.stop;
      for (let i = 0; i < lifts.length; i++) {
        const l = lifts[i];
        if (l.to >= 0) {
          if (l.wait > 0) { l.wait -= dt; if (here && here.lift === l && here.i === l.car && me.t > IN - .25 && me.t < W + .35 && Math.abs(me.s) < D + .2) l.wait = .7; }
          else if ((l.t -= dt) <= 0) arrive(l);
        } else {
          if (l.hold > 0) l.hold -= dt; else if (l.next >= 0) { const to = l.next; l.next = -1; start(l, to); }
          // nobody is shut out half way, nor is the door shut on whoever stands in it or waits inside
          if (here && here.lift === l && here.i === l.car && here.open > 0 && me.t < W + .35) l.hold = Math.max(l.hold, l.next >= 0 ? .5 : 2);
        }
        for (let k = 0; k < l.stops.length; k++) {
          const s = l.stops[k], want = l.to < 0 && l.car === k && l.hold > 0 ? 1 : 0; if (s.open === want) continue;
          s.open = want ? Math.min(1, s.open + dt / .8) : Math.max(0, s.open - dt / .8); pose(s); collide(s);
        }
      }
      const c = ctx.camera.position, [cu, cd] = local(c.x, c.z);
      for (let i = 0; i < made.length; i++) { const m = made[i];
        m.group.visible = m.key === 'atrium' ? cu > -40 && cu < 80 && cd > -60 && cd < 70 : m.key === 'street' ? up.visible : places[m.key].visible; }
    },
  };
}
