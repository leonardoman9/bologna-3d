// Buses and trams: timetable for the whole city, real simulation and drawing only near the viewer, rides for the player.
import { tumble } from '../lib/rollover.js';
import { damageVehicle } from '../lib/vehicle-damage.js';
import * as THREE from 'three';
import { saloonLining } from '../lib/fp-lining.js';
import { BRAKE, Net, crowd, runs } from '../lib/transit-net.js';
import { DOORH, Pool, bar, bellows, doorLeaf, flat, glassMaterial, pantograph, section, softTexture, vehicleMaterial, wheel } from '../lib/transit-models.js';
import { People, rnd } from '../lib/transit-people.js';
import { Stops, WIRE, Wires, platforms, rails } from '../lib/transit-fixed.js';
import { boxes } from '../lib/driving.js';
import { ManualTransit, bellowsBox } from '../lib/transit-driving.js';
import { top as stepTop, stepped } from '../lib/treads.js';
import { crackMaterial, dentMaterial, dentTransit, fill, fine, slots } from '../lib/bus-damage.js';
import { realSections } from '../lib/transit-real.js';
import { deferBoot } from '../lib/prewarm.js';
import { F, figure, seated, standing } from '../lib/riders.js';
const NAMES = ['mini', 'bus', 'artF', 'artR', 'cab', 'cabR', 'mid', 'pan'], FLOOR = .36, EYE = 1.62;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lineName = l => l.ref === 'Rossa' ? 'the Red Line tram' : l.ref === 'Verde' ? 'the Green Line tram' : `line ${l.ref}`;

function signAtlas(routes) {                  // number and destination of every route, amber on black like the real displays
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64 * Math.ceil(routes.length / 2); const g = c.getContext('2d'); g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, c.width, c.height); g.textBaseline = 'middle';
  routes.forEach((r, i) => { const x = (i & 1) * 512, y = (i >> 1) * 64, tram = r.type.tram, ref = tram ? r.line.ref[0] === 'R' ? '1' : '2' : r.line.ref; g.save(); g.beginPath(); g.rect(x, y, 512, 64); g.clip(); if (tram) { g.fillStyle = ref === '1' ? '#c8202a' : '#2f8f46'; g.fillRect(x + 4, y + 4, 104, 56); g.fillStyle = '#fff'; } else g.fillStyle = '#ffb52e'; g.textAlign = 'center'; g.font = '700 54px Helvetica,Arial,sans-serif'; g.fillText(ref, x + 56, y + 35, 104); g.fillStyle = '#ffb52e'; g.textAlign = 'left'; g.font = '700 36px Helvetica,Arial,sans-serif'; g.fillText(r.to.toUpperCase(), x + 124, y + 34, 378); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export async function add(ctx) {
  const { scene, camera, geo } = ctx, data = await ctx.json('transit'), net = new Net(data), R = net.routes, height = (x, z) => (ctx.geo.height?.(x, z) ?? 0)+(ctx.geo.roadFloor?.(x,z)||0);
  const before = new Set(scene.children);
  const mat = vehicleMaterial(ctx), glass = glassMaterial(ctx), low = ctx.quality < 2;
  rails(ctx, data); platforms(ctx, net, mat); const wires = new Wires(ctx, data, mat), stops = new Stops(ctx, net, mat, glass), people = new People(ctx, net);
  // ---- moving things: one instanced mesh per kind of part
  const M = {}, MAX = { mini: 14, bus: 30, artF: 40, artR: 40, cab: 14, cabR: 14, mid: 28, pan: 14 };
  const dented = dentMaterial(mat), cracked = crackMaterial(glass);
  for (const n of NAMES) { const near = section(n), far = section(n, true); near.body = fine(near.body); near.glass = fine(near.glass); const hurt = slots(near.body, near.glass, MAX[n]); M[n] = { ...near, hurt, body: new Pool(scene, near.body, dented, MAX[n]), glass: new Pool(scene, near.glass, cracked, MAX[n], 3), far: new Pool(scene, far.body, mat, MAX[n]) }; M[n].body.m.receiveShadow = M[n].far.m.receiveShadow = true; }
  const [leafF, leafG] = doorLeaf(), leaf = new Pool(scene, leafF, mat, 420), leafGl = new Pool(scene, leafG, glass, 420, 3), joint = new Pool(scene, bellows(), mat, 110), wh = new Pool(scene, wheel(), mat, 260), panto = new Pool(scene, pantograph(), mat, 14), rod = new Pool(scene, bar(), mat, 60);
  const soft = softTexture(), shade = new Pool(scene, flat(), new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: null, map: soft, transparent: true, opacity: .5, depthWrite: false }), 520, -3), beam = new Pool(scene, flat(), new THREE.MeshBasicMaterial({ color: '#ffe2ae', map: soft, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), 160, -2);
  const atlas = signAtlas(R), rows = Math.ceil(R.length / 2), sg = new THREE.PlaneGeometry(1, 1), signUv = new THREE.InstancedBufferAttribute(new Float32Array(200 * 4), 4); sg.rotateY(Math.PI); sg.setAttribute('iUv', signUv); signUv.setUsage(THREE.DynamicDrawUsage);
  const sm = new THREE.MeshBasicMaterial({ map: atlas }); sm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iUv;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = iUv.xy + uv * iUv.zw;'); }; const sign = new Pool(scene, sg, sm, 200);
  const leanM = new THREE.Matrix4(), leanT = new THREE.Matrix4(), leanI = new THREE.Matrix4();
  const all = [...NAMES.flatMap(n => [M[n].body, M[n].glass, M[n].far]), leaf, leafGl, joint, wh, panto, rod, shade, beam, sign];
  let raise = 0;      // the step under the vehicle being drawn (lib/treads.js): it is lifted onto it whole
  const bridgeHeight = (x,z) => (geo.roadFloor?.(x,z) || 0) + raise;
  // the answer is kept until the vehicle moves (a standing bus asked for some two hundred floors every frame)
  const stepUnder = (v, far) => { const h = v.sec[0], t = v.sec[v.sec.length - 1], tol = far > 40 ? .25 : .004; if (v.stepKnown && Math.abs(h.x - v.sx0) + Math.abs(h.z - v.sz0) + Math.abs(t.x - v.sx1) + Math.abs(t.z - v.sz1) < tol) return v.stepH;
    let y = 0, known = true; for (const e of v.sec) { const on = stepped(geo, e.x, e.z, e.m.hl + .5, far > 40); if (on === null) known = false; if (!on) continue; const n = Math.ceil(e.m.hl * 2 / .6); for (let i = 0; i <= n; i++) { const k = (i / n * 2 - 1) * e.m.hl; for (const side of [-.8, 0, .8]) y = Math.max(y, stepTop(geo, e.x + e.dx * k - e.dz * side * e.m.hw, e.z + e.dz * k + e.dx * side * e.m.hw)); } }
    if (!known) return v.stepH || 0; v.stepKnown = true; v.sx0 = h.x; v.sz0 = h.z; v.sx1 = t.x; v.sz1 = t.z; return v.stepH = y; };
  const tall = p => { const put = p.put; p.put = function(x, y, z, yaw, sx, sy, sz) { return put.call(this, x, y + bridgeHeight(x, z), z, yaw, sx, sy, sz); }; return p; };
  for (const p of all) tall(p);
  // which section model this vehicle shows: about half of the ordinary buses are the electric ones
  const model = (v, i) => { const n = v.r.type.sec[i].m; return n === 'bus' && M.busE && rnd(v.seed + 4.7) < .5 ? M.busE : M[n]; };
  const deck = (m, z) => m.deck ? m.deck(z) : FLOOR;
  // the modelled buses take the place of the plain ones as soon as they are here; if they do not come, those stay
  async function realBuses() {
    const real = await realSections().catch(e => { console.warn('modelled buses not loaded', e); return null; }); if (!real) return;
    for (const n in real) {
      const q = real[n], old = M[n], base = n === 'busE' ? 'bus' : n, cap = Math.ceil(MAX[base] * (n === 'busE' ? .7 : 1)), pool = (g, m, order) => g ? tall(new Pool(scene, g, m, cap, order)) : null;
      const hurt = slots(q.body, q.glass, cap), next = { ...q, hurt, body: pool(q.body, dented), glass: pool(q.glass, cracked, 3), far: M[base].far, leaves: [pool(q.leaves[0], mat), pool(q.leaves[1], glass, 3), pool(q.leaves[2], mat), pool(q.leaves[3], glass, 3)] };
      next.body.m.receiveShadow = true; if (old) for (const p of [old.body, old.glass]) { scene.remove(p.m); p.m.dispose(); p.m.geometry.dispose(); all.splice(all.indexOf(p), 1); }
      all.push(next.body, next.glass, ...next.leaves.filter(Boolean)); M[n] = next; if (q.wheel) next.wheel = tall(new Pool(scene, q.wheel, mat, cap * 6)), all.push(next.wheel);
    }
  }
  deferBoot(ctx, 1200, realBuses);
  const putSign = (x, y, z, yaw, w, h, i, numberOnly) => { const n = sign.put(x, y, z, yaw, w, h, 1); if (n < 0) return; const a = signUv.array; a[n*4] = (i & 1) / 2; a[n*4+1] = 1 - ((i >> 1) + 1) / rows; a[n*4+2] = numberOnly ? 112/1024 : .5; a[n*4+3] = 1 / rows; return n; };
  // on a leaning face the display leans with it (`k` metres outwards, towards ox, oz, for each metre up)
  const lean = (n, ox, oz, k, h) => { if (n === undefined) return; sign.a[n*16+4] = ox * k * h; sign.a[n*16+6] = oz * k * h; };

  // ---- vehicles
  const live = new Map(), list = [], late = new Map(), O = { s: 0, v: 0, wait: 0, next: 0, at: 0 }, A = { x: 0, z: 0, i: 0 }, B = { x: 0, z: 0, i: 0 }, D = { x: 0, z: 0, yaw: 0, side: 1 }, near = [];
  let clock = 90000 + (Date.now() / 1000) % 36000, scanAt = 0, ride = null, tick = 0, peopleT = 0, hudT = 0, boardAct = null;
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(); let camH = 0;
  const inView = (x, z, r) => { ball.center.set(x, 1.6 + height(x, z) - camH, z); ball.radius = r; return frustum.intersectsSphere(ball); };
  const seen = (x, z) => Math.hypot(x - camera.position.x, z - camera.position.z) < 120 && inView(x, z, 1.5);
  // could the player notice this one come, go or pass through something? Any of its sections counts
  const watched = v => { for (const e of v.sec) if (Math.hypot(e.x - camera.position.x, e.z - camera.position.z) < 260 && inView(e.x, e.z, e.m.hl + 2)) return true; return ride?.v === v; };
  const departure = (r, k) => k * r.head + r.phase;

  function pose(v) {                         // put every section on the path; the rear part of a bus hangs on its joint
    const r = v.r, T = r.type; let hx = 0, hz = 0;
    for (let i = 0; i < T.sec.length; i++) { const q = T.sec[i], e = v.sec[i]; if (q.hitch) { A.x = hx; A.z = hz; } else { r.point(v.s - q.p, A, e.i); e.i = A.i; } r.point(v.s - q.q, B, e.j); e.j = B.i;
      const L = Math.hypot(A.x - B.x, A.z - B.z) || 1, dx = (A.x - B.x) / L, dz = (A.z - B.z) / L, c = (q.a + q.b) / 2 - q.p; e.dx = dx; e.dz = dz; e.ax = A.x; e.az = A.z; e.x = A.x - dx*c; e.z = A.z - dz*c; e.yaw = Math.atan2(-dx, -dz);
      // off the rails each wagon is a body of its own (simulate), not a point on the line
      if (v.off) { const o = v.off[i]; e.x = o.x; e.z = o.z; e.yaw = o.yaw; e.dx = -Math.sin(o.yaw); e.dz = -Math.cos(o.yaw); e.ax = e.x + e.dx*c; e.az = e.z + e.dz*c; }
      if (T.joints && T.joints[i] !== undefined) { const j = T.joints[i] - q.p; hx = A.x - dx*j; hz = A.z - dz*j; }
      if (v.side) { e.x -= dz * v.side; e.z += dx * v.side; e.ax -= dz * v.side; e.az += dx * v.side; }
      if (v.blend) { const f = v.blend.from[i], k = v.blend.k * v.blend.k * (3 - 2 * v.blend.k); e.x = f[0] + (e.x - f[0]) * k; e.z = f[1] + (e.z - f[1]) * k; e.yaw = f[2] + wrap(e.yaw - f[2]) * k; e.dx = -Math.sin(e.yaw); e.dz = -Math.cos(e.yaw); e.ax = e.x + e.dx*c; e.az = e.z + e.dz*c; }
      const m = e.m; m.x = e.x; m.z = e.z; m.yaw = e.yaw; m.vx = dx * v.v; m.vz = dz * v.v; if (m._k !== undefined) ctx.movers?.update(m); }
    bellowsBox(v, ctx.movers);
  }
  // a crash or a blast close by: those aboard are thrown about, then the doors open and they run
  function alarm(v, x, z) { if (!v?.r || v.alarm || v === manual.v) return; v.alarm = { x, z, t: clock, out: false }; v.dead = true; v.v = Math.max(v.v, .5); }
  function escape(v) {
    const a = v.alarm, T = v.r.type, st = net.stops[v.r.stops[v.next].id], doors = []; a.out = true;
    T.sec.forEach((q, i) => { for (const d of model(v, i).doors) { doorAt(v, i, d, .55); if (D.side === (T.tram ? st.side : 1)) doors.push([D.x, D.z, Math.cos(D.yaw) * D.side, -Math.sin(D.yaw) * D.side]); } });
    const n = v.d < 200 && doors.length ? Math.min(v.load, 14) : 0;
    for (let i = 0; i < n; i++) { const b = doors[i % doors.length]; setTimeoutish(i * .16 + rnd(v.seed + i) * .3, () => { if (!live.has(v.key)) return; const f = people.add(b[0], b[1], v.sec[0].yaw); if (!f) return; stepOut(f, b);
      const dx = b[0] - a.x, dz = b[1] - a.z, l = Math.hypot(dx, dz) || 1, far = 18 + rnd(f.seed) * 22, side = (rnd(f.seed + 3) - .5) * 14;
      f.busy = true; people.go(f, b[0] + dx / l * far - dz / l * side, b[1] + dz / l * far + dx / l * side, 3 + rnd(f.seed + 1), 'out', q => people.drop(q)); }); }
    v.load = 0; ctx.people?.panic?.(v.sec[0].x, v.sec[0].z, 25, 8);
  }
  // A blow on a tram at (x, z), pushing along (nx, nz), worth `dv` m/s to the wagon it lands on. Hard enough and the tram
  // leaves its rails: from then on every wagon slides and spins under its own weight, coupled to its neighbours.
  const lengthOf = (v, i) => v.r.type.sec[i].b - v.r.type.sec[i].a;
  function derail(v, x, z, nx, nz, dv) {
    if (!v?.r || v === manual.v || !(dv > 1.2)) return false;
    if (v.struck === clock) return true; v.struck = clock;      // each wagon is in the list of movers: one blow counts once
    alarm(v, x, z); v.dead = true; v.abandoned = v.pushed = false; v.manualPose = v.slid = v.blend = null;      // one left in the street goes the same way
    if (v.r.type.trolley && !v.dewired && !v.off) lose(v);      // a trolleybus thrown about loses its poles
    if (!v.off) { v.off = v.sec.map(e => ({ x: e.x, z: e.z, yaw: e.yaw, vx: e.dx * v.v, vz: e.dz * v.v, w: 0 })); ctx.audio?.play?.('rubble', 1, { x, z }); }
    // where on the tram it landed: the nearest point of the nearest wagon
    let hit = 0, px = 0, pz = 0, best = 1e9;
    v.off.forEach((o, i) => { const dx = -Math.sin(o.yaw), dz = -Math.cos(o.yaw), h = lengthOf(v, i) / 2, along = clamp((x - o.x) * dx + (z - o.z) * dz, -h, h), X = o.x + dx * along, Z = o.z + dz * along, d = Math.hypot(x - X, z - Z); if (d < best) { best = d; hit = i; px = X; pz = Z; } });
    const o = v.off[hit], L = lengthOf(v, hit), torque = nx * (pz - o.z) - nz * (px - o.x), J = Math.min(11, dv);
    o.vx += nx * J; o.vz += nz * J; o.w += clamp(J * torque * 12 / (L * L), -2.5, 2.5);
    return true;
  }
  const corners = (v, i, o) => { const dx = -Math.sin(o.yaw), dz = -Math.cos(o.yaw), h = lengthOf(v, i) / 2 - .2, w = v.r.type.w / 2; return [[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => geo.inBuilding(o.x + dx * h * a - dz * w * b, o.z + dz * h * a + dx * w * b)); };
  // A wagon off the rails is many tonnes going where it likes: it snaps the poles and trees in its way, throws cars and people,
  // goes into house walls, and every such blow dents it.
  const hitPosts = [], hitCars = [];
  function crash(v, i, o) {
    const speed = Math.hypot(o.vx, o.vz) + Math.abs(o.w) * lengthOf(v, i) / 3; if (speed < 2) return;
    const dx = -Math.sin(o.yaw), dz = -Math.cos(o.yaw), h = lengthOf(v, i) / 2, w = v.r.type.w / 2, mass = 14000, hurt = (x, z, hard) => { dentTransit(v, x, z, hard, .9 + Math.random() * .8); ctx.fx?.sparks?.(x, .7, z, o.vx / speed, o.vz / speed, 8, 4); };
    const inside = (x, z, grow) => Math.abs((x - o.x) * dx + (z - o.z) * dz) < h + grow && Math.abs((x - o.x) * -dz + (z - o.z) * dx) < w + grow;
    hitPosts.length = 0; for (const p of geo.posts.near(o.x, o.z, h + 2)) hitPosts.push(p);
    for (const p of hitPosts) {
      if (p.off || !(p.r > 0) || p.owner || !inside(p.x, p.z, p.r + .15)) continue;
      const ux = o.vx / speed, uz = o.vz / speed;
      if (p.tree || p.col) { if (ctx.breakables?.hit(p, null, Math.max(8, speed), -ux, -uz, p.x, p.z, mass)) { hurt(p.x, p.z, speed); o.vx *= .82; o.vz *= .82; } continue; }
      const need = p.pole ? p.need : p.lamp !== undefined ? 4200 : p.stopHit?.need || p.wireHit?.need || p.signHit?.need || p.snap?.need || 0; if (!need || mass * speed < need) continue;
      ctx.bus.emit('crash', { x: p.x, z: p.z, nx: ux, nz: uz, speed, kind: 'post', wall: null, post: p, vehicle: null, mass, need, taken: false }); p.r = Math.min(p.r, -99); hurt(p.x, p.z, speed * .7);
    }
    // cars, scooters, bikes
    hitCars.length = 0; ctx.movers?.near(o.x, o.z, h + 3, hitCars);
    for (const m of hitCars) {
      if (m.hidden || !m.t || !inside(m.x, m.z, (m.hw || .8) * .8)) continue;
      const mx = m.x - o.x, mz = m.z - o.z, d = Math.hypot(mx, mz) || 1, push = speed * 1.15;
      if (m.wagonAt && clock - m.wagonAt < .6) continue; m.wagonAt = clock;
      const X = o.vx * 1.15 + mx / d * push * .5, Z = o.vz * 1.15 + mz / d * push * .5; ctx.traffic?.knock?.(m, X, Z, (Math.random() - .5) * speed * .5); damageVehicle(m, speed * 1.4, m.x - mx / d, m.z - mz / d);
      hurt((o.x + m.x) / 2, (o.z + m.z) / 2, speed); o.vx *= .9; o.vz *= .9; ctx.audio?.play?.('crash', Math.min(1, speed / 9), m);
    }
    // people, chairs, tables, bins at its front and sides
    if ((v.rammed || 0) + .12 < clock) { v.rammed = clock; for (const k of [-1, 0, 1]) ctx.bus.emit('impact', { x: o.x + dx * h * k, z: o.z + dz * h * k, r: w + .6, vx: o.vx * 1.2, vz: o.vz * 1.2, mass, by: 'wagon' }); }
  }
  // walls the wagon runs into, end on or sideways, under a portico too: every one its footprint reaches gives way as to a
  // rocket (a tram is as heavy as they come), and takes some of its way off it. True: one was struck just now
  function intoWall(v, i, o) {
    const speed = Math.hypot(o.vx, o.vz); if (speed < 2 || (o.walled || 0) + .25 > clock) return (o.walled || 0) + .25 > clock && speed >= 2;
    const dx = -Math.sin(o.yaw), dz = -Math.cos(o.yaw), h = lengthOf(v, i) / 2 + .5, w = v.r.type.w / 2 + .5, ux = o.vx / speed, uz = o.vz / speed, struck = [];
    for (const q of geo.walls.near(o.x, o.z, h + 1)) {
      if (q.off || !q.building || struck.length >= 3) continue;
      // the point of the wall nearest the leading side of the wagon, if it lies within its footprint
      const ex = q.b[0] - q.a[0], ez = q.b[1] - q.a[1], L2 = ex * ex + ez * ez || 1;
      const t = clamp(((o.x + ux * w - q.a[0]) * ex + (o.z + uz * w - q.a[1]) * ez) / L2, 0, 1);
      let x = q.a[0] + ex * t, z = q.a[1] + ez * t;
      if (Math.abs((x - o.x) * dx + (z - o.z) * dz) > h || Math.abs((x - o.x) * -dz + (z - o.z) * dx) > w) continue;
      let nx = -ez / Math.sqrt(L2), nz = ex / Math.sqrt(L2); if (nx * ux + nz * uz > 0) { nx = -nx; nz = -nz; }
      if (-(nx * ux + nz * uz) < .15 || struck.some(p => Math.hypot(p.x - x, p.z - z) < 3)) continue;
      struck.push({ q, x, z, nx, nz });
    }
    if (!struck.length) return false; o.walled = clock;
    for (const p of struck) {
      ctx.bus.emit('crash', { x: p.x, z: p.z, nx: p.nx, nz: p.nz, speed: Math.max(12, speed * 2.5), mass: 14000, kind: 'wall', wall: p.q, post: null, vehicle: null, blast: true, taken: false });
      dentTransit(v, p.x, p.z, speed * 1.4, 1.2); ctx.fx?.sparks?.(p.x, 1, p.z, p.nx, p.nz, 14, 5);
    }
    o.vx *= .75; o.vz *= .75; ctx.audio?.play?.('rubble', Math.min(1, speed / 8), struck[0]);
    return true;
  }
  function simulate(v, dt) {
    const S = v.off, n = S.length, was = S.map(o => [o.x, o.z, o.yaw]);
    for (const o of S) { o.x += o.vx * dt; o.z += o.vz * dt; o.yaw += o.w * dt; }
    // the couplings: the tail of each wagon stays with the head of the next
    for (let it = 0; it < 6; it++) for (let i = 0; i + 1 < n; i++) {
      const a = S[i], b = S[i+1], qa = v.r.type.sec[i], qb = v.r.type.sec[i+1], ha = lengthOf(v, i) / 2, hb = lengthOf(v, i+1) / 2;
      const ax = Math.sin(a.yaw) * ha, az = Math.cos(a.yaw) * ha, bx = -Math.sin(b.yaw) * hb, bz = -Math.cos(b.yaw) * hb;      // coupling points from each centre
      const gap = Math.max(0, qb.a - qa.b), cx = a.x + ax - (b.x + bx) - Math.sin(a.yaw) * -gap, cz = a.z + az - (b.z + bz) - Math.cos(a.yaw) * -gap, c = Math.hypot(cx, cz); if (c < .005) continue;
      const nx = cx / c, nz = cz / c, ta = nx * az - nz * ax, tb = nx * bz - nz * bx, Ia = 3 / (ha * ha), Ib = 3 / (hb * hb), l = c / (2 + ta * ta * Ia + tb * tb * Ib);
      a.x -= nx * l; a.z -= nz * l; a.yaw -= l * ta * Ia; b.x += nx * l; b.z += nz * l; b.yaw += l * tb * Ib;
      const bend = wrap(b.yaw - a.yaw); if (Math.abs(bend) > .8) { const over = (Math.abs(bend) - .8) / 2 * Math.sign(bend); a.yaw += over; b.yaw -= over; }
    }
    let fastest = 0;
    S.forEach((o, i) => {
      o.vx = (o.x - was[i][0]) / dt; o.vz = (o.z - was[i][1]) / dt; o.w = wrap(o.yaw - was[i][2]) / dt;
      crash(v, i, o); const struck = intoWall(v, i, o);
      // inside a house: it waits for the wall it has just struck to open; with nothing to give way, it is stopped
      if (corners(v, i, o)) { [o.x, o.z, o.yaw] = was[i]; const k = struck ? .9 : -.2; o.vx *= k; o.vz *= k; o.w *= k; return; }
      // steel on asphalt
      const s = Math.hypot(o.vx, o.vz), k = s > 0 ? Math.max(0, s - 3.5 * dt) / s : 0; o.vx *= k; o.vz *= k; o.w = Math.sign(o.w) * Math.max(0, Math.abs(o.w) - 1.6 * dt); fastest = Math.max(fastest, s * k);
    });
    v.v = fastest;
  }
  // Shots: a bus or tram keeps to its route (it cannot leave the rails, and a bus full of people goes where it knows),
  // but shuts the doors, skips the stops, runs the reds and goes as fast as it can. It still stops for what is in front.
  // One coming towards the shooting instead stands where it is, doors shut, until it is over.
  ctx.bus?.on('bang', e => { for (const v of live.values()) { const q = v.sec[0]; if (v.dead || (q.x - e.x) ** 2 + (q.z - e.z) ** 2 > (e.r + v.r.type.len) ** 2) continue; v.scared = clock + 16; v.sx = e.x; v.sz = e.z; } });
  ctx.bus?.on('impact', e => { if (e.deep) return;      // (below the street: not up here)
    const s = Math.hypot(e.vx || 0, e.vz || 0); if (s < 5 || e.by === 'explosion' || e.by === 'wagon') return;
    // A car (or the player's bus) says `impact` every half metre it covers, long before it touches anything. A bus on tyres is
    // never thrown by that: it takes the one real blow of the contact (lib/driving.js meets, lib/vehicle-hit.js). A tram has no
    // other way to leave its rails: one blow for each contact, worth what its tonnes allow
    const car = !!e.veh || e.by === 'player', reach = car ? .3 : 1.2, m = e.mass || 1300;
    for (let vi = 0; vi < list.length; vi++) { const v = list[vi]; let hit = false; if (car && (!v.r.type.tram || clock < (v.bumped || 0))) continue;
      for (let si = 0; si < v.sec.length; si++) { const q = v.sec[si], t = v.r.type.sec[si], dx = e.x - q.x, dz = e.z - q.z; if (Math.abs(dx * q.dx + dz * q.dz) < (t.b - t.a) / 2 + reach && Math.abs(-dx * q.dz + dz * q.dx) < v.r.type.w / 2 + reach) { hit = true; break; } }
      if (!hit) continue; if (car) v.bumped = clock + .5;
      if (!derail(v, e.x, e.z, e.vx / s, e.vz / s, car ? s * m / (m + 14000) : s * m / 6000)) alarm(v, e.x, e.z); }
  });
  // Manual driving of a bus or tram: T near a vehicle takes the wheel, E gets out. A bus left off its line stays parked where it was left.
  const releaseTransit = v => {
    v.off = v.alarm = v.slid = v.blend = null; v.side = v.shift = v.backing = 0; v.pushed = false; v.abandoned = false; v.dead = false; v.occupied = false; v.manual = false; v.manualPose = null; v.force = 0; v.wait = -1; v.open = 0; v.exchanged = false; v.stuck = 0;
    let n = v.r.stops.findIndex(s => s.s > v.s + .5); v.next = n < 0 ? v.r.stops.length - 1 : n;
  };
  const manual = new ManualTransit(ctx, pose, releaseTransit);
  // A bus somebody pushed, once it has stood a while still on its line and facing the right way, takes up its run again:
  // eased back onto the line in two seconds (v.blend), never a jump
  function rejoin(v) {
    const q = manual.routePosition(v); if (!q || q.d >= 1.8 || q.angle >= .24) return false;
    const from = v.sec.map(e => [e.x, e.z, e.yaw]); manual.rewire(v); v.s = q.s; releaseTransit(v); v.v = 0; v.blend = { k: 0, from }; pose(v); return true;
  }
  function pushed(v, dt) {                    // knocked off its run: passengers get out, then it stands, then maybe goes on
    if (v.alarm) { v.wait = v.v < .3 ? 30 : -1; v.open = clamp(v.open + (v.wait > 0 ? dt : -dt) / 1.1, 0, 1); if (!v.alarm.out && v.open > .6) escape(v); }
    if (!v.pushed || v.slid || v.roller) return; if ((v.rest += dt) > 6 && !rejoin(v)) v.rest = 5;
  }
  manual.driverOf = v => model(v, 0).driver;
  const doorAt = (v, i, d, out) => { const q = v.r.type.sec[i], e = v.sec[i], f = q.flip ? -1 : 1, c = Math.cos(e.yaw), s = Math.sin(e.yaw), lx = d.side * f * (model(v, i).W / 2 + out), lz = d.z * f; D.x = e.x + c*lx + s*lz; D.z = e.z - s*lx + c*lz; D.yaw = e.yaw; D.side = d.side * f; D.along = (q.a + q.b) / 2 + lz; return D; };
  function spawn(r, k, key, t) {
    r.place(t - (late.get(key) || 0), O); r.point(O.s, A); for (const o of list) if (Math.hypot(o.sec[0].x - A.x, o.sec[0].z - A.z) < 16 && Math.abs(wrap(o.sec[0].yaw - r.yaw(O.s))) < .8) return;
    const T = r.type, dead = lost(r, O.s); if (dead) { let n = 0; for (const o of list) if (o.dead && Math.hypot(o.sec[0].x - A.x, o.sec[0].z - A.z) < 80) n++; if (n > 1) return; }   // do not pile up under a fallen line
    const v = { r, k, key, s: O.s, v: O.v, next: O.next, wait: O.at ? O.wait : -1, open: O.at && O.wait > 2 ? 1 : 0, gap: 1e9, gv: 0, red: 1e9, stuck: 0, patience: 14, force: 0, over: 0, near: false, d: 0, tick: key % 12, n: 0, load: 0, seed: key * 13 % 9973, exchanged: !!O.at, sec: T.sec.map((q, i) => ({ i: 0, j: 0, x: 0, z: 0, yaw: 0, dx: 0, dz: 0, ax: 0, az: 0, m: { x: 0, z: 0, yaw: 0, hw: T.w / 2, hl: (q.b - q.a) / 2, vx: 0, vz: 0, kind: T.tram ? 'tram' : 'bus', ref: null } })) };
    v.load = Math.round(T.cap * crowd(ctx.time) * (.35 + rnd(v.seed) * .6)); pose(v); for (const e of v.sec) { e.m.ref = v; ctx.movers?.add(e.m); }
    const gap = T.sec.length === 2 ? T.sec[1].a - T.sec[0].b : 0; if (gap > 1) { v.joint = { x: 0, z: 0, yaw: 0, hw: T.w / 2 - .05, hl: gap / 2 + .12, vx: 0, vz: 0, kind: 'bus', ref: v }; bellowsBox(v); ctx.movers?.add(v.joint); } live.set(key, v); list.push(v); if (dead) lose(v, true);
  }
  // ---- fallen wires (lib/wires-fall.js): a trolleybus or tram that reaches them loses the line, coasts and stands there
  function lost(r, s) {                      // is the line lying in the street where this one takes its power?
    const T = r.type; if (!(T.trolley || T.tram) || !wires.net.deadCount) return false; const at = s - (T.tram ? 17 : 16), y = r.yaw(at); r.point(at, B); return wires.net.dead(B.x, B.z, -Math.sin(y), -Math.cos(y));
  }
  function lose(v, quiet) {
    v.dead = true; if (quiet) v.v = 0; if (!v.r.type.trolley) return;
    if (quiet) { v.poles = { on: false, x: 0, z: 0, rods: [0, 1].map(() => ({ yaw: 0, wy: 0, el: .03, we: 0, len: 6.4 })), broken: [] }; v.dewired = true; }   // appeared like this: no sparks
    else { manual.poles(v, 0); manual.dewire(v); }
  }
  function coast(v, dt) {
    if (v.off) { if (dt > 0) simulate(v, Math.min(dt, .05)); v.wait = v.v < .3 ? 30 : -1; v.open = clamp(v.open + (v.wait > 0 ? dt : -dt) / 1.1, 0, 1); if (v.alarm && !v.alarm.out && v.open > .6) escape(v); return pose(v); }
    if ((v.tick += dt * 60) > 12) { v.tick = 0; look(v); }
    const near = v.gap < 6 || v.red < 6; v.gap = Math.max(0, v.gap - (v.v - v.gv) * dt); v.red -= v.v * dt;
    v.v = Math.max(0, v.v - (near ? 4.5 : 1.1) * dt); if (v.alarm && !v.alarm.out && v.v < .3 && v.open > .6) escape(v); v.s = Math.min(v.r.end, v.s + v.v * dt);
    v.wait = v.v < .05 ? 30 : -1; v.open = clamp(v.open + (v.wait > 0 ? dt : -dt) / 1.1, 0, 1); pose(v);   // once stopped the doors open and stay open
  }
  function remove(v) { const t = clock - departure(v.r, v.k); late.set(v.key, clamp(t - v.r.time(v.s) - (v.wait > 0 ? v.r.stops[v.next].wait - v.wait : 0), 0, 3000)); if (late.size > 300) late.delete(late.keys().next().value); for (const e of v.sec) ctx.movers?.remove(e.m); if (v.joint) ctx.movers?.remove(v.joint); live.delete(v.key); const i = list.indexOf(v); list[i] = list[list.length-1]; list.pop(); }
  function scan(r, range, fresh) {                  // which trips of this route are near enough to exist?
    const f = ctx.focus, k0 = Math.floor((clock - r.dur - r.phase - 3000) / r.head), k1 = Math.floor((clock + 50 - r.phase) / r.head);
    for (let k = k0; k <= k1; k++) { if (!runs(k, ctx.time, r.id)) continue; const key = r.id * 1000000 + (k % 1000000), t = clock - departure(r, k); if (t - (late.get(key) || 0) >= r.dur || live.has(key)) continue; r.place(t - (late.get(key) || 0), O); r.point(O.s, A); const d = Math.hypot(A.x - f.x, A.z - f.z); if (d < range && (fresh || d > 330 || !inView(A.x, A.z, r.type.len)) && list.length < (low ? 24 : 64)) spawn(r, k, key, t); }
  }
  // Look along the path for whatever is in the way (5 times a second is enough)
  function look(v) {
    v.watched = watched(v); const r = v.r, reach = 14 + v.v * v.v / 1.6, w = r.type.w / 2 + .3; v.gap = 1e9; v.gv = 0; v.red = 1e9; r.point(v.s + reach / 2, A); ctx.movers?.near(A.x, A.z, reach / 2 + 16, near); const p = ctx.player, walk = ctx.mode === 'walk' && !ctx.driver;
    v.ahead = null; const side = v.shift || v.side || 0;
    for (let d = .6; d < reach && v.gap > 1e8; d += 1.6) { r.point(v.s + d, A, v.sec[0].i); if (side) { const y = r.yaw(v.s + d); A.x += Math.cos(y) * side; A.z -= Math.sin(y) * side; } if (walk && Math.hypot(p.x - A.x, p.z - A.z) < w + .08) { v.gap = d - .6; v.gv = 0; v.player = true; break; }
      for (const o of near) { if (o.ref === v) continue; const dx = A.x - o.x, dz = A.z - o.z, c = Math.cos(o.yaw), s = Math.sin(o.yaw), lx = Math.abs(dx*c - dz*s), lz = Math.abs(dx*s + dz*c); if (lx > o.hw + w * .82 || lz > o.hl + .5) continue; if ((o.kind === 'ped' && lx > o.hw + w * .7) || (o.kind === 'car' && lx > o.hw + w * (v.watched ? .81 : .55) && o.vx*o.vx + o.vz*o.vz < .1)) continue;   // squeeze past what is badly parked
        const e = v.sec[0]; v.gap = Math.max(0, d - .8); v.gv = Math.max(0, o.vx * e.dx + o.vz * e.dz); v.ped = o.kind === 'ped' ? o : null; v.ahead = o.ref?.r ? o.ref : null; v.still = o.vx*o.vx + o.vz*o.vz < .1; v.by = o.kind === 'ped' || o.ref?.r ? null : o.ref; v.patience = o.ref?.r && o.ref.dead ? 1e9 : o.kind === 'ped' ? 25 : o.ref?.r && Math.cos(o.yaw - e.yaw) > .6 ? 45 : 7; v.player = false; break; } }
    if (ctx.signals?.state && v.d < 320) {  // state() tells the next light within some distance; the stop line is where it stops answering
      const e = v.sec[0]; r.point(v.s, A); const st = ctx.signals.state(A.x, A.z, e.yaw); if (st === 'red' || (st === 'amber' && v.v < 6)) { let d = 0; while (d < 54) { d += 3; r.point(v.s + d, A, e.i); if (!ctx.signals.state(A.x, A.z, r.yaw(v.s + d))) break; } if (d > 4) v.red = d - 4; } }
  }
  // Nothing is driven through in view, so two buses nose to nose, or a car left in the lane, would hold one for ever. Of two
  // buses blocking each other the one with the higher number gives way, backing up to three metres after 12 s; past something
  // standing still a bus swings out by up to 1.2 m after 20 s, if the way there is clear, and comes back once past it
  const probe = { x: 0, z: 0, yaw: 0, hw: 0, hl: 0 }, contact = { d: 0, nx: 0, nz: 0, x: 0, z: 0 };
  function clearAt(v, s, side, ahead) {       // would its leading section fit there?
    const r = v.r, e = v.sec[0], y = r.yaw(s - e.m.hl); r.point(s - e.m.hl, A, e.i); probe.x = A.x + Math.cos(y) * side; probe.z = A.z - Math.sin(y) * side; probe.yaw = y; probe.hw = e.m.hw; probe.hl = e.m.hl;
    for (const o of ctx.movers.near(probe.x, probe.z, probe.hl + 8, near)) if (o.ref !== v && o.kind !== 'ped' && boxes(probe, o, contact)) return false;
    return !ahead || !geo.inBuilding(probe.x + Math.cos(y) * Math.sign(side) * probe.hw, probe.z - Math.sin(y) * Math.sign(side) * probe.hw);
  }
  function unblock(v, dt) {
    const o = v.ahead;
    if (v.backing > 0) { const step = Math.min(v.backing, .8 * dt), tail = v.sec[v.sec.length - 1];      // nothing behind the tail?
      probe.x = tail.x - tail.dx * 1.2; probe.z = tail.z - tail.dz * 1.2; probe.yaw = tail.yaw; probe.hw = tail.m.hw; probe.hl = tail.m.hl;
      for (const q of ctx.movers.near(probe.x, probe.z, probe.hl + 8, near)) if (q.ref !== v && boxes(probe, q, contact)) { v.backing = 0; return; }
      v.s = Math.max(v.r.start, v.s - step); v.backing -= step; return; }
    if (v.v > .2 || v.gap > 4) return;
    if (o && !o.abandoned) { if (v.stuck > 12 && o.ahead === v && v.key > o.key) { v.backing = 3; v.stuck = 0; } return; }
    if ((v.by || o) && v.still && v.stuck > 20 && !v.shift) {
      for (const k of [-.6, .6, -.9, .9, -1.2, 1.2]) { let free = true; for (let d = 2; d <= v.gap + v.r.type.len + 4 && free; d += 2) free = clearAt(v, v.s + d, k, true);
        if (free) { v.shift = k; v.passed = v.s + v.gap + v.r.type.len + 5; v.stuck = 0; v.tick = 99; return; } }
      v.stuck = 15;      // no room: try again in a while
    }
  }
  const stepOut = (f, d) => f.h?.stepDown(d[0] - d[2] * 1.1, d[1] - d[3] * 1.1, FLOOR);      // seen coming down out of the doorway (lib/alight.js)
  function exchange(v) {                     // doors just opened: some get off, some of those waiting get on
    v.exchanged = true; const st = net.stops[v.r.stops[v.next].id], T = v.r.type, last = v.next === v.r.stops.length - 1, doors = []; T.sec.forEach((q, i) => { for (const d of model(v, i).doors) { doorAt(v, i, d, .55); if (D.side === (T.tram ? st.side : 1)) doors.push([D.x, D.z, Math.cos(D.yaw) * D.side, -Math.sin(D.yaw) * D.side]); } }); if (!doors.length) return;
    if (st.who && !last) st.who.forEach((f, i) => { if (!f || f.busy || rnd(v.seed + i * 3.3) > .3 + 1.2 / Math.max(1, st.calls.length) || v.load >= T.cap) return; let b = doors[0]; for (const d of doors) if (Math.hypot(d[0]-f.x, d[1]-f.z) < Math.hypot(b[0]-f.x, b[1]-f.z)) b = d; f.busy = true; v.load++; setTimeoutish(i * .55 + .6, () => people.list.includes(f) && people.go(f, b[0], b[1], 1.5, 'board', q => people.drop(q))); });
    const n = Math.min(v.load, last ? 9 : Math.round(rnd(v.seed + v.next) * (T.tram ? 6 : 3.4))); if (v.d < 150) for (let i = 0; i < n; i++) { const b = doors[(i * 7 + v.next) % doors.length]; setTimeoutish(.7 + i * .8, () => { if (v.wait < 1.5 || !live.has(v.key)) return; const f = people.add(b[0], b[1], v.sec[0].yaw - Math.PI/2); if (!f) return; stepOut(f, b); const e = v.sec[0], s = i % 2 ? 1 : -1, d = 12 + rnd(f.seed) * 22, side = T.tram ? st.side : 1, o = .7 + rnd(f.seed + 1) * 1.2, x1 = b[0] - e.dz * side * o, z1 = b[1] + e.dx * side * o; f.busy = true; people.go(f, x1, z1, 1.3, 'out', q => { q.age = 0; people.go(q, x1 + e.dx * s * d, z1 + e.dz * s * d, 1.2 + rnd(q.seed) * .4, 'leave'); }); }); } v.load = Math.max(0, v.load - n);
  }
  const T2 = v => v.r.type.w / 2 + .35;
  const queue = []; const setTimeoutish = (s, f) => queue.push([s, f]);      // follows the simulation clock, so a paused tab stays consistent

  function drive(v, dt) {
    if (v.blend) { v.v = 0; if ((v.blend.k += dt / 2) >= 1) v.blend = null; return pose(v); }
    if (v.dead) return coast(v, dt); if (v.tick + dt * 60 > 12 && lost(v.r, v.s)) lose(v);
    const r = v.r, st = r.stops[v.next], ctxStop = net.stops[st.id], last = v.next === r.stops.length - 1;
    const scared = v.scared > clock && !(ride && ride.v === v && ride.want);      // (the player who asked to get off still can)
    const q0 = v.sec[0], at = scared ? (v.sx - q0.x) * q0.dx + (v.sz - q0.z) * q0.dz : 0, towards = scared && at > Math.max(8, .25 * Math.hypot(v.sx - q0.x, v.sz - q0.z));
    if (v.wait >= 0) {                       // at a stop
      if (scared && !last) { if (towards) v.wait = Math.max(v.wait, 1.7); else if (v.wait > .1) v.wait = .1; }
      v.v = 0; v.wait -= dt; const mine = ride && ride.v === v; if (!v.exchanged && v.open > .8) { v.near ? exchange(v) : (v.exchanged = true); }
      v.open = clamp(v.open + (v.wait > 1.6 || last ? dt : -dt) / 1.1, 0, 1); if (v.wait <= 0) { if (last) { v.over += dt; if (mine) getOff('Terminus'); if (!watched(v)) return remove(v); v.wait = 0; } else if (v.open <= 0) { v.wait = -1; v.next++; v.exchanged = false; } else v.wait = 0; } return pose(v);
    }
    if ((v.tick += dt * 60) > 12) { v.tick = 0; look(v); } v.open = 0;
    unblock(v, dt); if (v.shift && v.s > v.passed) v.shift = 0;
    if ((v.side || 0) !== (v.shift || 0) && (v.v > .1 || v.shift)) { const to = v.shift || 0; v.side = (v.side || 0) + clamp(to - (v.side || 0), -.5 * dt, .5 * dt); }
    if (v.backing > 0) { v.v = 0; return pose(v); }
    let t = r.limit(v.s); const D = st.s - v.s; if (!scared || last) t = Math.min(t, Math.sqrt(2 * BRAKE * Math.max(0, D)) + .05); if (scared) t = towards ? 0 : Math.min(t * 1.4, t + 6); if (v.gap < 1e8 && v.force <= 0) t = Math.min(t, v.gv * .9 + Math.sqrt(2 * .95 * Math.max(0, v.gap - 1.9))); if (v.red < 1e8 && !scared) t = Math.min(t, Math.sqrt(2 * BRAKE * Math.max(0, v.red - 1.5)));
    if (v.gap < 1e8) v.gap = Math.max(0, v.gap - (v.v - v.gv) * dt); if (v.red < 1e8) v.red -= v.v * dt;
    // Two vehicles that block each other would wait forever: after a while the obstacle is ignored for a few seconds, unless it is a person
    if (v.v < .2 && v.gap < 4) { if (v.red > 1e8) v.stuck += dt; if (v.stuck % 6 > 2.5 && (v.stuck - dt) % 6 <= 2.5 && (v.player || v.ped?.on || v.by && v.watched)) { ctx.bus?.emit('horn', { x: v.sec[0].x, z: v.sec[0].z, by: v.sec[0].m }); if (v.ped?.on && !v.player) ctx.traffic?.nudge?.(v.ped, 0, T2(v), v.sec[0].dx, v.sec[0].dz); } if (v.stuck > v.patience && !v.player) { if (!v.watched) { v.force = 8; v.stuck = 0; } else if (v.by) ctx.traffic?.makeWay?.(v.by, v); } } else if (v.v > 1) v.stuck = 0; if (v.force > 0) { v.force = v.watched ? 0 : v.force - dt; t = Math.min(t, 4); }
    const a = t - v.v; v.v = Math.max(0, v.v + clamp(a, -(v.gap < 5 || towards ? 4.5 : 2.2) * dt, r.rate * (scared ? 1.8 : 1) * dt)); v.s = Math.min(st.s, v.s + v.v * dt);
    if (st.s - v.s < .12) { v.s = st.s; if (scared && !last) { v.next++; v.exchanged = false; } else { v.v = 0; v.wait = st.wait; v.exchanged = false; } }
    pose(v);      // (in a fright the stop is driven past)
  }

  // ---- drawing
  const Q = { near: [45, 85, 135], doors: [30, 60, 110] };
  function draw(v) {
    const r = v.r, T = r.type, e0 = v.sec[0], cam = camera.position, mine = ride && ride.v === v, i0 = v.sec.length >> 1; v.d = Math.hypot(v.sec[i0].x - cam.x, v.sec[i0].z - cam.z); const D3 = Math.hypot(v.d, cam.y); v.near = D3 < Q.near[ctx.quality]; const inside = mine || v === manual.v && manual.first; if (!mine && v !== manual.v && !inView(v.sec[i0].x, v.sec[i0].z, T.len * .6 + 1)) return; if (D3 > 1500) return;
    raise = stepUnder(v, v.d);
    const side = T.tram ? net.stops[r.stops[v.next].id].side : 1, close = D3 < Q.doors[ctx.quality], night = ctx.uniforms.uNight.value;
    for (let i = 0; i < v.sec.length; i++) { const e = v.sec[i], q = T.sec[i], m = model(v, i), yaw = q.flip ? e.yaw + Math.PI : e.yaw, len = q.b - q.a; if (D3 < 420) shade.put(e.x, .015, e.z, e.yaw, T.w * 1.55, 1, len * 1.16);
      if (!v.near) { m.far.put(e.x, 0, e.z, yaw); continue; } fill(m.hurt, m.body.put(e.x, 0, e.z, yaw), e); m.glass.put(e.x, 0, e.z, yaw); if (inside && !m.real) line(m.body.m.geometry, e.x, 0, e.z, yaw, 1, 1, 1); if (q.m === 'pan') { let on = false; for (const w of r.wire) if (w < v.s - 17) on = !on; const y = on && !v.dead ? 1 : .32; panto.put(e.x, 3.35 * (1 - y), e.z, yaw, 1, y, 1); }
      if (m.real) leavesOf(m, e, v.open, yaw); else for (const d of m.doors) { const f = q.flip ? -1 : 1, ws = d.side * f, o = ws === side ? v.open : 0; if (!close && !o) { doorLeafs(v, i, d, 0, ws); continue; } doorLeafs(v, i, d, o, ws); }
      if (close) passengers(v, i, e, m, yaw, mine); }
    if (v.near) drive1(v, v.d);
    if (T.joints && v.near) for (let i = 0; i < T.joints.length; i++) { const a = v.sec[i], b = v.sec[i+1], qa = T.sec[i], qb = T.sec[i+1], c1 = qa.b - qa.p, c2 = qb.a - qb.p, x0 = a.ax - a.dx*c1, z0 = a.az - a.dz*c1, x1 = b.ax - b.dx*c2, z1 = b.az - b.dz*c2; joint.put((x0+x1)/2, T.tram ? -.04 : -.01,      /* floor level with the sections' floors: a raised one leaves a slot under its edge */ (z0+z1)/2, Math.atan2(x0-x1, z0-z1) + Math.PI, T.w * .97, T.tram ? 1.11 : 1.03, Math.hypot(x0-x1, z0-z1) + .3); if (inside) line(joint.m.geometry, (x0+x1)/2, T.tram ? -.05 : -.02, (z0+z1)/2, Math.atan2(x0-x1, z0-z1) + Math.PI, T.w * 1.03,      /* a little wider and lower than the bellows themselves: they leave slivers at floor and sides */ T.tram ? 1.11 : 1.03, Math.hypot(x0-x1, z0-z1) + .3); }
    if (v.near) for (let w = 0; w < T.wheels.length; w++) { const i = T.wheels[w][0], m = model(v, i), c = m.axles ? m.axles[w] : T.wheels[w][1], pool = (T.sec.length > 1 ? M.artF : m).wheel || wh, R = m.r || .48, big = pool === wh ? R / .48 : 1; const e = v.sec[i], q = T.sec[i], o = c - q.p, front = c < 3, y = front && v.manualPose ? e.yaw + v.manualPose.steer : front ? e.yaw + clamp(wrap(r.yaw(v.s - c + .8) - e.yaw), -.4, .4) : e.yaw, x = e.ax - e.dx*o, z = e.az - e.dz*o , W = T.w / 2 - .13, cy = Math.cos(e.yaw), sy = Math.sin(e.yaw); const h = R + bridgeHeight(x, z), a = (v.wheel || 0) * .48 / R; pool.wheel(x + cy*W, h, z - sy*W, y, -a, big); pool.wheel(x - cy*W, h, z + sy*W, y + Math.PI, a, big); }
    // destination displays: front, right side, back
    if (D3 < 180) { const m = model(v, 0), L = T.sec[0].b - T.sec[0].a, small = T.name === 'mini' && !!m.real, y = T.tram ? 2.92 : small ? 2.42 : 2.75, f = L/2 + (T.tram ? -.72 : small ? -1.11 : .0), F = v.near && m.real && m.sign?.front, c = Math.cos(e0.yaw), s = Math.sin(e0.yaw), W = T.w/2 + .012; if (F) lean(putSign(e0.x + e0.dx*F.z, F.y, e0.z + e0.dz*F.z, e0.yaw, small ? 1.2 : 1.75, F.h, r.id), e0.dx, e0.dz, F.k, F.h); else putSign(e0.x + e0.dx*f, y, e0.z + e0.dz*f, e0.yaw, T.tram ? 1.3 : small ? 1.2 : 1.75, T.tram ? .2 : small ? .19 : .28, r.id); const z = T.tram ? .5 : small ? -.6 : 1.7, signs = T.tram ? 2 : 1; for (let j = 0; j < signs; j++) { const k = T.tram && j ? -1 : 1; putSign(e0.x + c*W*k + e0.dx*z, small ? 2.4 : 2.62, e0.z - s*W*k + e0.dz*z, e0.yaw - Math.PI/2*k, 1.4, .2, r.id); }
      const el = v.sec[v.sec.length-1], ql = T.sec[T.sec.length-1], last = model(v, v.sec.length-1), B1 = v.near && last.real && last.sign?.rear;
      if (B1) lean(putSign(el.x - el.dx*B1.z, B1.y, el.z - el.dz*B1.z, el.yaw + Math.PI, .52, B1.h, r.id, true), -el.dx, -el.dz, B1.k, B1.h);
      else { const g = (ql.b - ql.a)/2 + (T.tram ? -.72 : T.name === 'mini' && model(v, 0).real ? -.085 : .035); putSign(el.x - el.dx*g, T.tram ? 2.92 : T.name === 'mini' && model(v, 0).real ? 2.32 : 2.62, el.z - el.dz*g, el.yaw + Math.PI, T.tram ? 1.3 : .52, T.tram ? .2 : T.name === 'mini' && model(v, 0).real ? .2 : .28, r.id, !T.tram); } }
    if (T.trolley && v.near && v.poles) drawPoles(v); else if (T.trolley && v.near) { const e = v.sec[1], c = 12.4 - T.sec[1].p, x = e.ax - e.dx*c, z = e.az - e.dz*c, y = r.yaw(v.s - 18.2), cy = Math.cos(y), sy = Math.sin(y), c1 = Math.cos(e.yaw), s1 = Math.sin(e.yaw); r.point(v.s - 18.2, B); const top = WIRE[0] - wires.net.dip(B.x, B.z); for (const k of [-.3, .3]) rod.span(x + c1*k, 3.2, z - s1*k, B.x + cy*k, top, B.z - sy*k, .055); }
    if (night > .05 && D3 < 260 && !(v.manual && v.lamps === 2)) { beam.put(e0.x + e0.dx * 10.5, .03, e0.z + e0.dz * 10.5, e0.yaw, 5, 1, 13); for (const e of v.sec) beam.put(e.x, .025, e.z, e.yaw, T.w * 2.5, 1, e.m.hl * 2.5); }
    raise = 0;
  }
  // Inside the one the player is in: its own shell seen from within (lib/fp-lining.js), so that one looks out only
  // through the glass. Meshes are kept and moved, one for each section and joint.
  const linings = [];
  function line(geometry, x, y, z, yaw, sx, sy, sz) {
    let l = null;
    for (let i = 0; i < linings.length; i++) { const q = linings[i]; if (q.geometry === geometry && !q.userData.used) { l = q; break; } }
    if (!l) { l = saloonLining(geometry); l.userData.lining = true; l.layers.enableAll(); scene.add(l); linings.push(l); }
    l.userData.used = l.visible = true; l.position.set(x, y + bridgeHeight(x, z), z); l.rotation.y = yaw; l.scale.set(sx, sy, sz);
  }
  function drawPoles(v) {                    // on the wire they reach to the shoes; off it they hang from their springs
    const e = v.sec[1], p = v.poles, c1 = Math.cos(e.yaw), s1 = Math.sin(e.yaw), up = bridgeHeight(p.bx, p.bz); if (p.bx === undefined) return;
    for (let i = 0; i < 2; i++) { const k = i ? .3 : -.3, R = p.rods[i], x = p.bx + c1*k, z = p.bz - s1*k; if (p.on) { rod.span(x, 3.2 + up, z, p.x + p.nx*k, WIRE[0] + up, p.z + p.nz*k, .055); continue; }
      const h = Math.cos(R.el) * R.len, a = e.yaw + R.yaw; rod.span(x, 3.2 + up, z, x + Math.sin(a) * h, 3.2 + up + Math.sin(R.el) * R.len, z + Math.cos(a) * h, .055); }
    for (const b of p.broken) { const h = 2.7 * Math.cos(b.tilt), y = 2.7 * Math.sin(b.tilt), X = Math.sin(b.a) * h, Z = Math.cos(b.a) * h; rod.span(b.x - X, Math.max(.04, b.y - y) + up, b.z - Z, b.x + X, b.y + y + up, b.z + Z, .055); }
  }
  // the leaves of a modelled bus slide along its side, a little out of it
  function leavesOf(m, e, o, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw), out = Math.min(1, o * 4) * .09;
    for (let k = 0; k < 4; k++) { const p = m.leaves[k]; if (!p) continue; const lz = (k < 2 ? -1 : 1) * o * m.slide; p.put(e.x + c*out + s*lz, 0, e.z - s*out + c*lz, yaw); }
  }
  function doorLeafs(v, i, d, o, ws) { const e = v.sec[i], q = v.r.type.sec[i], f = q.flip ? -1 : 1, lx = ws * (model(v, i).W / 2 - .02 + Math.min(1, o * 4) * .09), c = Math.cos(e.yaw), s = Math.sin(e.yaw); for (let j = 0; j < 2; j++) { const k = j ? 1 : -1, lz = d.z * f + k * (d.half / 2 + o * d.half * .96), x = e.x + c*lx + s*lz, z = e.z - s*lx + c*lz, y = ws > 0 ? e.yaw : e.yaw + Math.PI; leaf.put(x, 0, z, y, 1, 1, d.half); leafGl.put(x, 0, z, y, 1, 1, d.half); } }
  // The people on board are the pedestrians' own bodies (lib/riders.js). `at` stands for the vehicle, placed where the person is
  const at = { x: 0, z: 0, y: 0, yaw: 0, roll: 0, pitch: 0, t: { two: false } }, fig = figure(), cap = [36, 80, 130]; let aboard = 0;
  let psE = null, psC = 1, psS = 0, psJolt = 0, psRiders = null, psV = null, psI = 0;
  function passengerSpot(lx, lz) { at.x = psE.x + psC*lx + psS*lz + Math.sin(clock * 21 + lz * 7 + lx * 13) * psJolt; at.z = psE.z - psS*lx + psC*lz + Math.cos(clock * 17 + lz * 5) * psJolt; return Math.hypot(at.x - camera.position.x, at.z - camera.position.z); }
  function passengerWho(n) { return psRiders.who(psV.key * 1000 + psI * 100 + n + 1e10, rnd(psV.seed + psI * 61 + n * 3.1), 'bus'); }
  function drive1(v, d) {                    // whoever is at the controls, with the hands on the wheel
    const D = model(v, 0).driver, e = v.sec[0], me = v === manual.v; if (!D || !ctx.riders || v.abandoned || me && manual.first) return;
    const p = me ? ctx.riders.who('player', .6137, 'player') : ctx.riders.who(v.key, rnd(v.seed + 5), 'bus'); if (!p || !me && v.shotKilled?.has('driver')) return; if (!me) { p.shotVehicle = v; p.shotSection = e.m; p.shotSeat = 'driver'; } if (me && p.hel) { p.hel = false; ctx.riders.wear(p, 'player'); } const s = p.scale, c = Math.cos(e.yaw), n = Math.sin(e.yaw), st = v.manualPose ? v.manualPose.steer : clamp(wrap(v.r.yaw(v.s + 1.5) - e.yaw), -.4, .4);
    at.x = e.x + c*D.x + n*D.z; at.z = e.z - n*D.x + c*D.z; at.yaw = e.yaw; seated(fig, 0, D.y, 0, s, .5); fig[F.pitch] = -.1; fig[F.nod] = .04; fig[F.turn] = clamp(st * 1.2, -.6, .6) + (me ? 0 : .12 * Math.sin(clock * .4 + v.seed)); fig[F.grip] = D.tram ? .5 : 1;
    for (let j = 0; j < 2; j++) { const k = j ? 1 : -1, w = k < 0 ? F.hL : F.hR, a = (k > 0 ? .25 : Math.PI - .25) + clamp(st * 2.6, -.8, .8); if (D.tram) { fig[w] = k * .24; fig[w+1] = D.wy + .02; fig[w+2] = D.wz - D.z; } else { fig[w] = Math.cos(a) * D.r; fig[w+1] = D.wy + Math.sin(a) * D.r * .48 + .02; fig[w+2] = D.wz - D.z - Math.sin(a) * D.r * .88; } const f = k < 0 ? F.fL : F.fR; fig[f] = k * .13; fig[f+1] = (D.floor ?? FLOOR) + .09; fig[f+2] = -.44 * s; }
    if (me) { ctx.riders.phone(p, fig, clock); ctx.riders.thing?.hand(fig, s); }
    ctx.riders.pose(p, fig, at); if (me) ctx.riders.thing?.place(ctx.riders, at, fig, s); ctx.riders.draw(p, d);
  }
  function passengers(v, i, e, m, yaw, mine) {
    const T = v.r.type, S = ctx.riders, f = v.load / T.cap, c = Math.cos(yaw), s = Math.sin(yaw), px = mine ? camera.position.x : 1e9, pz = camera.position.z; let k = 0; if (!S) return; at.yaw = yaw;
    psE = e; psC = c; psS = s; psJolt = v.alarm ? Math.max(0, 1 - (clock - v.alarm.t) / 2.5) * .2 : 0; psRiders = S; psV = v; psI = i;
    const seats = m.seats;
    for (let n = 0; n < seats.length; n++) { const lx = seats[n][0], lz = seats[n][1]; k++; if (aboard >= cap[ctx.quality] || rnd(v.seed + i * 61 + k * 2.7) > f * 1.05) continue; const d = passengerSpot(lx, lz); if (mine && d < .7) continue; const p = passengerWho(k); if (!p) return; if (v.shotKilled?.has(`${i}:${k}`)) continue; p.shotVehicle = v; p.shotSection = e.m; p.shotSeat = `${i}:${k}`; aboard++; const pad = seats[n][2] ?? FLOOR + .48; seated(fig, 0, pad + .09, .03, p.scale, p.seed); fig[F.fL+1] = fig[F.fR+1] = m.real ? Math.max(deck(m, lz), pad - .5) + .09 : FLOOR + .09; S.pose(p, fig, at); S.draw(p, d); }
    // standing: one hand on the rail, the body giving a little with the ride
    const stand = m.stand;
    for (let n = 0; n < stand.length; n++) { const lx = stand[n][0], lz = stand[n][1]; k++; if (aboard >= cap[ctx.quality] || rnd(v.seed + i * 31 + k * 1.9) > (f - .45) * 1.1) continue; const d = passengerSpot(lx, lz); if (mine && Math.hypot(at.x - px, at.z - pz) < 1.1) continue; const p = passengerWho(k); if (!p) return; if (v.shotKilled?.has(`${i}:${k}`)) continue; p.shotVehicle = v; p.shotSection = e.m; p.shotSeat = `${i}:${k}`; aboard++;
      const y = (lx > 0 ? -1.57 : 1.57) + (p.seed - .5) * 1.6, X = Math.sign(lx) * .42 - lx, h = Math.cos(y) * X + Math.sin(y) * .06 > 0 ? F.hR : F.hL, sway = Math.sin(clock * 1.7 + p.seed * 30) * .012 * Math.min(1, v.v); standing(fig, 0, 0, y, p.scale, deck(m, lz)); fig[F.x] += sway; fig[h] = X; fig[h+1] = 2.27; fig[h+2] = -.06; fig[F.nod] = p.seed > .6 ? .3 : 0; fig[F.turn] = (p.seed * 7 % 1 - .5) * .8; S.pose(p, fig, at); S.draw(p, d); }
  }

  // ---- the player: getting on, riding, getting off
  const hud = document.createElement('div'); hud.id = 'transit-hud'; hud.setAttribute('role', 'status'); hud.hidden = true; hud.style.cssText = 'position:fixed;z-index:2;right:14px;top:calc(140px + env(safe-area-inset-top));max-width:300px;padding:10px 14px;border-radius:9px;background:#f6ecdd;color:#2b1d16;font-size:14px;line-height:1.45;box-shadow:0 2px 14px #2b1d1640;pointer-events:none'; document.body.append(hud);
  let shown = ''; const setHud = h => { if (h === shown) return; shown = h; hud.innerHTML = h; hud.hidden = !h; };
  const chip = l => `<b style="display:inline-block;min-width:26px;text-align:center;padding:1px 6px;border-radius:5px;color:#fff;background:${l.ref === 'Verde' ? '#2f8f46' : l.ref === 'Rossa' ? '#c8202a' : '#a8432a'}">${l.ref === 'Rossa' ? 'Red' : l.ref === 'Verde' ? 'Green' : l.ref}</b>`;
  const mins = t => t < 45 ? 'now' : `${Math.round(t / 60) || 1} min`;
  const LATE = 90;      // from here on it counts as late, on the boards too
  const DOCK = { side: 1, x: 0, z: 0 };
  function nearestDoor(v, x, z) { const T = v.r.type, side = T.tram ? net.stops[v.r.stops[v.next].id].side : 1; let bd = 1e9; DOCK.d = 1e9; for (let i = 0; i < T.sec.length; i++) for (const d of model(v, i).doors) { doorAt(v, i, d, .1); if (D.side !== side) continue; const e = Math.hypot(D.x - x, D.z - z); if (e < bd) { bd = e; DOCK.d = e; DOCK.x = D.x; DOCK.z = D.z; DOCK.along = D.along; const c = Math.cos(D.yaw), s = Math.sin(D.yaw); DOCK.ox = c * side; DOCK.oz = -s * side; } } return DOCK; }
  // Which seat would one sit down on: a free one within reach, the one looked at first. Passengers sit on the others (passengers)
  const SEAT = { i: -1, n: -1, x: 0, z: 0, y: 0 };
  function pickSeat() {
    const { v } = ride, cam = camera.position, f = v.load / v.r.type.cap, lx0 = -Math.sin(camera.rotation.y), lz0 = -Math.cos(camera.rotation.y); let best = 1e9; SEAT.i = -1;
    for (let i = 0; i < v.sec.length; i++) { const e = v.sec[i], m = model(v, i), c = Math.cos(e.yaw), s = Math.sin(e.yaw), g = v.r.type.sec[i].flip ? -1 : 1; if (!m.seats) continue;
      for (let n = 0; n < m.seats.length; n++) { const q = m.seats[n]; if (taken(v, i, n, f)) continue; const x = e.x + (c*q[0] + s*q[1]) * g, z = e.z + (-s*q[0] + c*q[1]) * g, dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz); if (d > 1.9) continue;
        const k = d + 1.1 * (1 - (dx*lx0 + dz*lz0) / (d || 1)); if (k < best) { best = k; SEAT.i = i; SEAT.n = n; SEAT.x = x; SEAT.z = z; SEAT.y = q[2] ?? FLOOR + .48; SEAT.yaw = e.yaw; } } }
    return SEAT.i >= 0;
  }
  const taken = (v, i, n, f) => rnd(v.seed + i * 61 + (n + 1) * 2.7) <= f * 1.05 && !v.shotKilled?.has(`${i}:${n + 1}`);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(.44, .03, .42), new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: .45, depthWrite: false })); cushion.visible = false; cushion.layers.enableAll(); scene.add(cushion);
  function toggleSit() { if (!ride) return; if (!ride.sit) { if (!pickSeat()) return; ride.at = { i: SEAT.i, n: SEAT.n }; }
    else { const q = ride.v.r.type.sec[ride.at.i], lz = model(ride.v, ride.at.i).seats[ride.at.n][1] * (q.flip ? -1 : 1); ride.c = (q.a + q.b) / 2 + lz; ride.lx = 0; }      // up again beside that very seat
    ride.sit = !ride.sit; ride.from = 0; ride.x0 = camera.position.x; ride.z0 = camera.position.z; ride.y0 = camera.position.y; ctx.audio?.play?.('door', .25, { x: ride.v.sec[0].x, z: ride.v.sec[0].z }); }
  function getOn(v) {
    const W = ctx.player, d = nearestDoor(v, W.x, W.z); ride = { v, c: d.along + (v.r.type.tram ? 1.6 : 1), lx: 0, want: false, yaw: v.sec[0].yaw, from: 0, x0: camera.position.x, z0: camera.position.z, y0: camera.position.y, sit: false }; v.wait = Math.max(v.wait, 3);
    ctx.look?.(v.sec[0].yaw, -.04); ctx.driver = { update: riding, leave: () => getOff(), key: c => { if (c === 'KeyE') ask(); else if (c === 'KeyC') toggleSit(); }, kind: v.r.type.tram ? 'tram' : 'bus', vehicle: v, get sitting() { return !!ride?.sit; } };
  }
  const doorsOpen = v => v.wait > 0 && v.open > .6;
  function ask() { const v = ride?.v; if (!v) return; if (doorsOpen(v) || (v.v < .1 && v.wait >= 0)) getOff(); else ride.want = !ride.want; }
  function getOff() {
    if (!ride) return; const { v } = ride, W = ctx.player; ride = null; ctx.driver = null; const d = nearestDoor(v, W.x, W.z); let x = d.x + d.ox * .75, z = d.z + d.oz * .75;
    for (const o of [.75, 1.2, 1.7, 2.3, 3]) { x = d.x + d.ox * o; z = d.z + d.oz * o; if (geo.free(x, z, .4)) break; } if (!geo.free(x, z, .4)) [x, z] = geo.nearestFree(x, z, .4); W.x = x; W.z = z; W.speed = 0; ctx.placePlayer?.(x, z, Math.atan2(-d.ox, -d.oz)); ctx.look?.(Math.atan2(-d.ox, -d.oz), 0); setHud('');
  }
  function riding(dt, input) {
    if (ctx.mode !== 'walk') return;                 // map open: remain on board, camera belongs to the map
    const { v } = ride, T = v.r.type, W = ctx.player; if (doorsOpen(v) && ride.want) return getOff();
    if (ride.sit) {
      // on the seat chosen (pickSeat): no walking inside, only looking around
      const { i, n } = ride.at, e = v.sec[i], g = T.sec[i].flip ? -1 : 1, seat = model(v, i).seats[n] || model(v, i).seats[0], lx = seat[0] * g, lz = seat[1] * g, c = Math.cos(e.yaw), s = Math.sin(e.yaw);
      const x = e.x + c * lx + s * lz, z = e.z - s * lx + c * lz; W.x = x; W.z = z; W.speed = v.v; W.lift = 0; W.yaw = e.yaw;
      const turn = wrap(e.yaw - ride.yaw); ride.yaw = e.yaw; const yaw = input.yaw + turn; if (turn) ctx.look?.(yaw);
      ride.from = Math.min(1, ride.from + dt / .5); const f = ride.from * ride.from * (3 - 2 * ride.from), h0 = height(x + e.dx * 4, z + e.dz * 4), h1 = height(x - e.dx * 4, z - e.dz * 4), sl = Math.atan((h0 - h1) / 8), a = wrap(yaw - e.yaw);
      camera.position.set(ride.x0 + (x - ride.x0) * f, ride.y0 + ((seat[2] ?? FLOOR + .48) + .68 + bridgeHeight(x,z) - ride.y0) * f + Math.sin(v.s * 1.9) * .004 * Math.min(1, v.v / 5), ride.z0 + (z - ride.z0) * f);
      camera.rotation.set(input.pitch + sl * Math.cos(a), yaw, -sl * Math.sin(a), 'YXZ'); return;
    }
    let i = 0; while (i < T.sec.length - 1 && ride.c > (T.sec[i].b + T.sec[i+1].a) / 2) i++; const e = v.sec[i], rel = input.yaw - e.yaw, sx = input.x, sy = input.y; ride.lx = clamp(ride.lx + (-Math.sin(rel)*sy + Math.cos(rel)*sx) * 1.6 * dt, -.32, .32); ride.c = clamp(ride.c + (-Math.cos(rel)*sy - Math.sin(rel)*sx) * 1.6 * dt, T.tram ? 2.5 : 2, T.len - (T.tram ? 2.5 : 1));
    const o = ride.c - T.sec[i].p, c = Math.cos(e.yaw), s = Math.sin(e.yaw), x = e.ax - e.dx*o + c*ride.lx, z = e.az - e.dz*o - s*ride.lx; W.x = x; W.z = z; W.speed = v.v; W.lift = 0; W.yaw = input.yaw;
    const turn = wrap(e.yaw - ride.yaw); ride.yaw = e.yaw; const yaw = input.yaw + turn; if (turn) ctx.look?.(yaw); ride.from = Math.min(1, ride.from + dt / .7); const f = ride.from * ride.from * (3 - 2 * ride.from), sway = Math.sin(v.s * .31) * .012 * Math.min(1, v.v / 6);
    // the cabin follows the slope of the street, and the view tilts with it
    const h0 = height(x + e.dx*4, z + e.dz*4), h1 = height(x - e.dx*4, z - e.dz*4), sl = Math.atan((h0 - h1) / 8), a = wrap(yaw - e.yaw);
    camera.position.set(ride.x0 + (x - ride.x0) * f, ride.y0 + (deck(model(v, i), ride.c - (T.sec[i].a + T.sec[i].b) / 2) + EYE + bridgeHeight(x,z) - ride.y0) * f + Math.sin(v.s * 1.9) * .006 * Math.min(1, v.v / 5), ride.z0 + (z - ride.z0) * f); camera.rotation.set(input.pitch + sl * Math.cos(a), yaw, sway - sl * Math.sin(a), 'YXZ');
  }
  const bodyDist = (v, x, z) => { let best = 1e9; for (const e of v.sec) { const dx = x - e.x, dz = z - e.z, c = Math.cos(e.yaw), s = Math.sin(e.yaw), lx = Math.abs(dx*c - dz*s) - e.m.hw, lz = Math.abs(dx*s + dz*c) - e.m.hl; best = Math.min(best, Math.hypot(Math.max(0, lx), Math.max(0, lz))); } return best; };
  let driveAct = null;
  ctx.actions.push(() => {
    if (ride) { const v = ride.v; ride.act ||= { label: '', dist: 0, run: ask }; ride.act.label = doorsOpen(v) ? 'Get off here' : ride.want ? 'Stay on board' : 'Get off at the next stop'; return ride.act; } if (ctx.driver) return null;
    let best = null, bd = 2.4; const W = ctx.player; for (const v of list) { if (v.d > 45 || v.manual || v.abandoned || v.dead || !doorsOpen(v) || v.wait < 2 || v.next === v.r.stops.length - 1) continue; const d = nearestDoor(v, W.x, W.z); if (d.d < bd) { bd = d.d; best = v; } } if (!best) { boardAct = null; return null; }
    if (boardAct?.v !== best) boardAct = { v: best, label: `Get on ${lineName(best.r.line)}, direction ${best.r.to}`, dist: 0, run: () => { if (doorsOpen(best)) getOn(best); } }; boardAct.dist = bd * .5; return boardAct;
  });
  // Sit / stand button for touch and mouse while riding as a passenger (C works too)
  ctx.actions.push(() => {
    if (!ride || !ctx.driver) return null; ride.sitAct ||= { key: 'c', dist: .5, label: '', run: toggleSit };
    ride.sitAct.label = ride.sit ? 'Alzati' : 'Siediti qui'; return ride.sit || SEAT.i >= 0 ? ride.sitAct : null;      // (looked for once a frame, below)
  });
  // T takes the wheel of any bus or tram near the player, at a stop or anywhere else. E only boards as a passenger at a stop.
  ctx.actions.push(() => {
    if (ctx.driver) { driveAct = null; return null; } const W = ctx.player; let best = null, bd = 2.8;
    for (const v of list) { if (v.d > 45 || v.off) continue;      // off the rails: nobody drives it any more
      const d = bodyDist(v, W.x, W.z); if (d < bd) { bd = d; best = v; } }
    if (!best) { driveAct = null; return null; }
    if (driveAct?.v !== best) driveAct = { v: best, key: 'T', label: `Drive ${lineName(best.r.line)}`, dist: 0, run: () => { const v = driveAct?.v; if (v && !ctx.driver) manual.enter(v); } };
    driveAct.dist = bd; return driveAct;
  });
  // seconds behind the timetable: a trip held up in the traffic stays behind, it never jumps ahead
  const delay = v => Math.max(0, clock - departure(v.r, v.k) - v.r.time(v.s) - (v.wait > 0 ? v.r.stops[v.next].wait - v.wait : 0));
  function arrivals(st) {                    // next departures of a stop, worked out from the timetable plus the real delay
    const out = []; for (const { r, k, s } of st.calls) { if (k === r.stops.length - 1) continue; const T = r.time(s); let n = 0; for (let i = Math.floor((clock - T - r.phase - 3000) / r.head); n < 1 && i < 1e7; i++) { if (!runs(i, ctx.time, r.id)) continue; const key = r.id * 1000000 + (i % 1000000), v = live.get(key); let eta = departure(r, i) + T - clock; if (v) { if (v.next > k || v.dead) continue; eta = v.next === k && v.wait >= 0 ? 0 : T - r.time(v.s); } else eta += late.get(key) || 0; if (eta < -1) continue; out.push([eta, r, v ? delay(v) : late.get(key) || 0]); n++; } }
    out.sort((a, b) => a[0] - b[0]); return out;
  }
  stops.arrivals = st => arrivals(st);
  const meshes = new Set(scene.children.filter(o => !before.has(o)));     // everything this layer draws, for measuring
  before.clear();     // or the set keeps every tile of the start in memory for good
  // For the other layers: is this spot on the path of a bus or tram? (parked cars, props and bins should stay clear)
  const lane = new Set(), LC = 1.5, lk = (x, z) => Math.floor(x / LC) * 20000 + Math.floor(z / LC); for (const r of R) for (let s = 0; s < r.len; s += LC) { r.point(s, A, A.i); lane.add(lk(A.x, A.z)); } A.i = 0;
  const onRoute = (x, z, r = 2) => { for (let a = -r; a <= r + .01; a += LC) for (let b = -r; b <= r + .01; b += LC) if (a*a + b*b <= r*r + 1 && lane.has(lk(x + a, z + b))) return true; return false; };
  ctx.transit = { alarm, derail, onRoute, meshes, net, list, wires, arrivals, manual, get riding() { return ride?.v || null; }, get driving() { return manual.v; }, get clock() { return clock; }, set clock(t) { clock = t; }, getOn, ask, body: (v, m) => manual.body(v, m), dent: dentTransit };
  function text() {
    if (ride) { const v = ride.v, r = v.r, st = r.stops[v.next], n = net.stops[st.id], stopped = v.wait >= 0, t = stopped ? 0 : r.time(st.s) - r.time(v.s + 2); return setHud(`${chip(r.line)} <b>${r.to}</b><br>${stopped ? 'This stop' : 'Next stop'}: <b>${n.name}</b>${stopped ? '' : ` (${t < 50 ? Math.max(5, Math.round(t / 5) * 5) + ' s' : mins(t)})`}${delay(v) > LATE ? `<br>In ritardo di ${Math.round(delay(v) / 60)} min` : ''}<br>${ride.want ? 'You will get off at the next stop' : stopped ? '<b>E</b> get off' : '<b>E</b> request the stop'} · <b>C</b> ${ride.sit ? 'stand up' : 'sit down'}${v.dead ? '<br><b>Linea aerea interrotta:</b> il mezzo è fermo, scendi' : ''}${r.type.tram ? '<br><small>Real service is due in spring 2027</small>' : ''}`); }
    if (manual.v) { const v = manual.v, r = v.r, kmh = Math.round(Math.abs(manual.speed) * 3.6); return setHud(`${chip(r.line)} <b>${r.to}</b><br>${kmh} km/h${v.dewired ? '<br><b>Aste staccate:</b> vai piano, a batteria. <b>R</b> le rimette sul filo' : ''}<br><b>W</b> vai · <b>S</b> frena · <b>Spazio</b> freno a mano<br><b>V</b> visuale · <b>H</b> clacson${r.type.tram ? '' : ' · <b>R</b> torna sulla linea'} · <b>E</b> scendi`); }
    return setHud('');
  }
  function push() {                          // vehicles are solid for someone on foot
    if (ctx.mode !== 'walk' || ctx.driver || !ctx.walker) return; const W = ctx.player; for (const v of list) { if (v.d > 40) continue; for (const e of v.sec) { const dx = W.x - e.x, dz = W.z - e.z, c = Math.cos(e.yaw), s = Math.sin(e.yaw), lx = dx*c - dz*s, lz = dx*s + dz*c, w = e.m.hw + .3, l = e.m.hl + .3; if (Math.abs(lx) >= w || Math.abs(lz) >= l || W.lift > 2.8) continue;
      const g = ctx.walker.get(); let nx = lx, nz = lz; if (w - Math.abs(lx) < l - Math.abs(lz)) nx = Math.sign(lx || 1) * w; else nz = Math.sign(lz || 1) * l; const x = e.x + c*nx + s*nz, z = e.z - s*nx + c*nz; if (geo.free(x, z, .38)) { ctx.walker.set(x, z, g.yaw, g.pitch); W.x = x; W.z = z; } return; } }
  }

  // a bus going over: everything drawn for it is turned about its own axis on the road (lib/rollover.js)
  function leanOver(v, t) {
    const e = v.sec[0], y = e.yaw;
    leanM.makeTranslation(e.x + t.ox, t.y, e.z + t.oz).multiply(leanT.makeRotationY(y)).multiply(leanI.makeRotationZ(t.a)).multiply(leanT.makeRotationY(-y)).multiply(leanI.makeTranslation(-e.x, 0, -e.z));
    for (const p of all) { if (p === shade || p === beam) continue; for (let i = p.from; i < p.n; i++) leanT.fromArray(p.a, i * 16).premultiply(leanM).toArray(p.a, i * 16); }
  }

  // ---- every frame
  return (dt, now) => {
    clock += dt; const f = ctx.focus, high = ctx.mode === 'fly' && camera.position.y > 420, range = high ? 1100 : 700, night = ctx.uniforms.uNight.value; camH = height(camera.position.x, camera.position.z);
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = queue.length - 1; i >= 0; i--) if ((queue[i][0] -= dt) <= 0) { const q = queue[i][1]; queue[i] = queue[queue.length-1]; queue.pop(); q(); }
    const jump = Math.hypot(f.x - tick.x, f.z - tick.z) > 60 || !tick; if (jump) for (const r of R) scan(r, range, true); else for (let i = 0; i < 2; i++) scan(R[scanAt = (scanAt + 1) % R.length], range); tick = tick || { x: 0, z: 0 }; tick.x = f.x; tick.z = f.z;
    for (let i = list.length - 1; i >= 0; i--) { const v = list[i]; if (Math.hypot(v.sec[0].x - f.x, v.sec[0].z - f.z) > range + 80 && ride?.v !== v && manual.v !== v) remove(v); else { v.wheel = ((v.wheel || 0) + v.v * dt / .48) % 6.28318; if (v.roller) { const r = v.roller, e = v.sec[0], m = v.slid, fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw); r.x = e.x; r.z = e.z; r.yaw = e.yaw; r.vx = m ? fx * m.u - fz * m.w : 0; r.vz = m ? fz * m.u + fx * m.w : 0; tumble(r, dt, ctx); v.roller = r.tip || m ? r : null; } if (v === manual.v || v.abandoned) { if (v.slid && v !== manual.v) manual.coast(v, dt); if (v.abandoned && v.poles) manual.poles(v, dt); if (v !== manual.v) pushed(v, dt); continue; } drive(v, dt); if (v.dead && v.poles) manual.poles(v, dt); } }
    wires.tick(dt); stops.tick(dt);
    push(); for (const p of all) p.begin(); for (const l of linings) l.userData.used = l.visible = false; people.stand.begin(); people.sit.begin(); aboard = 0; for (const v of list) { const r = v.roller?.tip; if (!r) { draw(v); continue; } for (const p of all) p.from = p.n; draw(v); leanOver(v, r); } ctx.riders?.end();
    if (!high) { people.update(dt, camera.position, seen, ctx.quality); for (const p of people.list) if (!p.h && Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < 60) shade.put(p.x, p.y + .016, p.z, 0, .75, 1, .75); }
    for (const p of all) p.end(); people.stand.end(); people.sit.end(); if (sign.n) { signUv.clearUpdateRanges(); signUv.addUpdateRange(0, sign.n * 4); signUv.needsUpdate = true; } shade.m.material.opacity = .62 - night * .3; beam.m.material.opacity = night * .3;
    if ((peopleT += dt) > .3) { peopleT = 0; people.tend(f.x, f.z, camera.position.y < 130, crowd(ctx.time), seen); wires.update(f.x, f.z, camera.position.y > 260); stops.update(f.x, f.z, camera.position.y > 60, night, dt); }
    if (!ride || ride.sit || ctx.mode !== 'walk' || ride.from < 1) SEAT.i = -1; else pickSeat();
    if (cushion.visible = SEAT.i >= 0) { cushion.position.set(SEAT.x, SEAT.y + .03 + bridgeHeight(SEAT.x, SEAT.z), SEAT.z); cushion.rotation.y = SEAT.yaw; }
    if ((hudT += dt) > .4) { hudT = 0; text(); }
  };
}
