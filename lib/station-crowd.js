// A busy station: travellers who never stop coming and going.
// Above ground they are the city's own people (ctx.people script handles: they dodge, are knocked down and get up as in
// the street). The city's crowd cannot go below the street, so under it this file walks its own, with the same bodies,
// on the floors of lib/binari-plan.js: two-way streams along the underpasses and up and down the stairs, some running.
import * as THREE from 'three';
import { PeopleView, ROW } from './people-view.js';
import { P0, POSE } from './people-pose.js';
import { PART } from './people-body.js';
import { dress } from './people-look.js';
import { densityLevel } from './density.js';
import * as P from './binari-plan.js';
import { PLATFORMS } from './binari-surface.js';

const { at, local, STAIRS, canStand, floorAt, LEVEL } = P;
const UNDER_WANT = [90, 170, 240, 310], SURF_WANT = [40, 75, 100, 130], SHARE = [.35, .65, 1];
const G = 9.81, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// ---- the ways below: points [u, d, height to look for], and how far to either side one may walk
function ways() {
  const { under: U, hall: H, av: A } = LEVEL, list = [];
  const way = (pts, half, weight) => list.push({ pts, half, weight });
  way([[-97, -27, U], [-97, 30, U], [-97, 104, U]], 2.2, 3);
  way([[-12, 16, U], [-12, 60, U], [-12, 104, U]], 2.2, 3);
  way([[-177, -28, U], [-177, 40, U], [-177, 98, U]], 2.2, 1);
  way([[-41.6, -26.5, 0], [-50, -26.5, U], [-93, -26.5, U], [-97, -20, U], [-97, 50, U]], 1.9, 3);
  way([[-55, -26.5, U], [-93, -26.5, U], [-97, -22, U], [-97, -10, U]], 2, 1);
  for (const S of STAIRS) if (S.surf && !S.indoor && !S.street && S.axis === 'u' && !S.esc) {
    const up = Math.sign(S.a1 - S.a0), dm = (S.b0 + S.b1) / 2, cu = S.a0 - up * 3, from = dm > 55 ? dm - 26 : dm + 26;
    way([[cu, from, U], [cu, dm, U], [S.a0, dm, U], [S.a1 + up * .9, dm, S.y1]], .55, .55);      // (platform 1 is lower than the islands)
  }
  for (const d of [122, 126, 136, 141]) way([[-140, d, A], [-90, d, A], [-10, d, A], [70, d, A]], 1, .7);
  for (const d of [126, 133, 146]) way([[-132, d, H], [-70, d, H], [-5, d, H]], 2.4, .7);
  // round and round the escalators: up in the lane that goes up, down in the other one
  for (const S of P.ESCALATORS) {
    const up = Math.sign(S.a1 - S.a0), mid = l => (l[0] + l[1]) / 2, pt = (a, b, y) => S.axis === 'u' ? [a, b, y] : [b, a, y];
    const low = mid(S.esc[0]), high = mid(S.esc[1]), foot = S.a0 - up * 1.2, top = S.a1 + up * .9;
    way([pt(foot, low, S.y0), pt(S.a0, low, S.y0), pt(S.a1, low, S.y1), pt(top, low, S.y1), pt(top, high, S.y1), pt(S.a1, high, S.y1), pt(S.a0, high, S.y0), pt(foot, high, S.y0), pt(foot, low, S.y0)], .12, .55);
    list[list.length - 1].loop = true;
  }
  // keep only the stretches one can really walk
  return list.filter(w => { let y = w.pts[0][2];
    for (let i = 1; i < w.pts.length; i++) { const [a0, b0] = w.pts[i - 1], [a1, b1] = w.pts[i], n = Math.ceil(Math.hypot(a1 - a0, b1 - b0) / .4);
      for (let k = 0; k <= n; k++) { const u = a0 + (a1 - a0) * k / n, d = b0 + (b1 - b0) * k / n, f = floorAt(u, d, y); if (f === null || f === undefined || !canStand(u, d, f, .2)) return false; y = f; } }
    w.len = w.pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - w.pts[i][0], p[1] - w.pts[i][1]), 0);
    return true; });
}

export function stationCrowd(ctx, base) {
  const H = ctx.geo.height ? (x, z) => ctx.geo.height(x, z) : () => 0;
  let seed = 8117; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const WAYS = ways(), MAX = UNDER_WANT[3];
  const view = new PeopleView(ctx, MAX), data = view.data, stride = view.stride;
  view.group.traverse(o => { o.layers.enable(2); if (o.isMesh) o.renderOrder = 815; }); view.group.visible = false;

  // suitcases pulled along below (above ground the city draws its own)
  const caseGeo = (() => { const parts = [new THREE.BoxGeometry(.36, .54, .22).translate(0, .33, 0), new THREE.BoxGeometry(.025, .42, .025).translate(-.09, .8, 0), new THREE.BoxGeometry(.025, .42, .025).translate(.09, .8, 0),
      new THREE.BoxGeometry(.22, .03, .03).translate(0, 1.01, 0), new THREE.BoxGeometry(.06, .06, .2).translate(-.14, .03, 0), new THREE.BoxGeometry(.06, .06, .2).translate(.14, .03, 0)];
    const pos = [], nor = []; for (const g of parts) { const n = g.toNonIndexed(); pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(4096 + base), 1)); return out; })();
  const cases = new THREE.InstancedMesh(caseGeo, new THREE.MeshLambertMaterial(), MAX); cases.frustumCulled = false; cases.renderOrder = 815; cases.layers.enable(2); cases.visible = false; ctx.scene.add(cases);
  const CASE = [0x23262b, 0x3a5a78, 0x8a2f3a, 0x5a6b52, 0x9a9ea6, 0xb5542f].map(c => new THREE.Color(c)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

  // ---- the people below: all made at the start and never taken away, so nobody appears out of nowhere
  const total = WAYS.reduce((s, w) => s + w.weight * Math.sqrt(w.len), 0);
  const pick = r => { let k = r * total; for (const w of WAYS) if ((k -= w.weight * Math.sqrt(w.len)) <= 0) return w; return WAYS[WAYS.length - 1]; };
  const point = (w, s) => { for (let i = 1; i < w.pts.length; i++) { const a = w.pts[i - 1], b = w.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= l || i === w.pts.length - 1) { const t = Math.min(1, s / l); return { i, u: a[0] + (b[0] - a[0]) * t, d: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t }; } s -= l; } };
  const A = [];
  for (let id = 0; id < MAX; id++) {
    const p = { id, stride, row: data.subarray(id * stride, id * stride + stride) };
    dress(p, data, R, 3, 12, { plain: 1 });
    const bag = R(); if (bag < .45 && p.age !== 2) p.flags |= 1 << (PART.backpack - 1); else if (bag < .6) p.flags |= 1 << (PART.shopping - 1);
    p.row[ROW.flags] = p.flags;
    p.case = bag >= .6 && p.age === 1 ? Math.floor(R() * CASE.length) : -1;
    const run = p.age === 1 && R() < .34; p.v0 = run ? 3.1 + R() * 1.2 : p.age === 2 ? .9 + R() * .3 : 1.45 + R() * .55;
    p.pose = new Float32Array(30); p.pose.set(p.case >= 0 ? POSE.pull : POSE.stand); data.set(p.pose, id * stride + P0);
    const w = pick(R()), s = R() * w.len, q = point(w, s);
    p.way = w; p.dir = w.loop || R() < .5 ? 1 : -1; p.i = p.dir > 0 ? q.i : q.i - 1; p.off = Math.min(w.half, .3 + R() * Math.max(0, w.half - .3));
    p.u = q.u; p.d = q.d; p.y = floorAt(q.u, q.d, q.y) ?? q.y;
    { const a = w.pts[q.i - 1], b = w.pts[q.i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nu = (b[1] - a[1]) / l * p.dir, nd = -(b[0] - a[0]) / l * p.dir;       // keep right
      if (canStand(p.u + nu * p.off, p.d + nd * p.off, p.y, .2)) { p.u += nu * p.off; p.d += nd * p.off; } }
    p.phase = R(); p.walkA = 1; p.yaw = 0; p.sp = 0; p.wait = 0; p.fall = 0; p.vu = p.vd = 0; p.lie = .5 + R(); p.stuck = 0; p.seed = R();
    A.push(p);
  }

  // ---- knocked over below: down, a moment on the floor, up again
  function knock(p, vu, vd) { if (p.fall > 0) return; p.fall = 1e-3; p.vu = vu; p.vd = vd; const [x, z] = at(p.u, p.d), [x1, z1] = at(p.u + vu, p.d + vd), yaw = yawTo(x1 - x, z1 - z);
    p.back = Math.cos(yaw - p.yaw) < 0; p.fallYaw = p.back ? yaw + Math.PI : yaw; ctx.bus?.emit('pedhit', { x, z, vx: x1 - x, vz: z1 - z, woman: p.woman, age: p.age }); }
  // blasts, rockets and whatever else strikes hard down here (only while one is below: heights are the hall's)
  ctx.bus?.on('impact', e => { if (!walker || Math.hypot(e.vx || 0, e.vz || 0) < 2) return; const [u, d] = local(e.x, e.z), [u1, d1] = local(e.x + (e.vx || 0), e.z + (e.vz || 0)), r = (e.r || 1) + .4;
    for (const p of A) { const du = p.u - u, dd = p.d - d, l = Math.hypot(du, dd) || 1; if (p.fall || Math.abs(p.y - walker.y) > 1.5 || l > r) continue; knock(p, (u1 - u) * .4 + du / l * 2, (d1 - d) * .4 + dd / l * 2); }
    scare(u, d, walker.y); });
  function scare(u, d, y) { for (const p of A) if (!p.fall && Math.abs(p.y - y) < 2 && Math.hypot(p.u - u, p.d - d) < 9) p.hurry = 4 + p.seed * 3; }
  let walker = null;          // { u, d, y } of the player while below
  const city = ctx.people?.punch;
  if (city) ctx.people.punch = (yaw, pitch, move) => {
    if (ctx.driver?.kind !== 'walk' || !walker) return city(yaw, pitch, move);
    const [x, z] = at(walker.u, walker.d), [fu, fd] = (() => { const [a, b] = local(x - Math.sin(yaw), z - Math.cos(yaw)); return [a - walker.u, b - walker.d]; })();
    let best = 1.75, who = null; for (let i = 0; i < n; i++) { const p = A[i], du = p.u - walker.u, dd = p.d - walker.d, l = Math.hypot(du, dd); if (!p.fall && Math.abs(p.y - walker.y) < 1 && l < best && l > .05 && (du * fu + dd * fd) / l > .65) { best = l; who = p; } }
    if (!who) return false; knock(who, fu * 3.6, fd * 3.6); who.lie = 1.2; scare(walker.u, walker.d, walker.y); return true;
  };

  // somebody who has gone (into a car) comes back into the crowd far from the player
  function elsewhere(p) {
    for (let k = 0; k < 20; k++) { const w = pick(R()), s = R() * w.len, q = point(w, s); if (walker && Math.hypot(q.u - walker.u, q.d - walker.d) < 70 && k < 19) continue;
      p.way = w; p.dir = 1; p.i = q.i; p.u = q.u; p.d = q.d; p.y = floorAt(q.u, q.d, q.y) ?? q.y; return; }
  }
  // the traveller nearest to a point, on a level, not otherwise busy
  const nearest = (u, d, y, r) => { let best = r, who = null; for (let i = 0; i < n; i++) { const p = A[i], l = Math.hypot(p.u - u, p.d - d); if (l < best && !p.fall && !p.fare && Math.abs(p.y - y) < 1) { best = l; who = p; } } return who; };
  // one of them comes down from an underpass and walks to the taxi door at (u, d)
  function fare(u, d) {
    const S = P.DOWN.reduce((a, b) => Math.abs((a.b0 + a.b1) / 2 - u) < Math.abs((b.b0 + b.b1) / 2 - u) ? a : b), c = (S.b0 + S.b1) / 2;
    const p = nearest(c, S.a1 - 3, LEVEL.under, 30); if (!p) return null;
    const f = { done: false, gone: false, pts: [[c, S.a1 - .6], [c, S.a0 + .8], [u, 118], [u, d]], drop() { if (p.fare === f) { p.fare = null; if (p.y < LEVEL.under - .3) elsewhere(p); } } };
    p.fare = f; return f;
  }
  // a driver put out of a taxi below: somebody from far away takes the fall
  function throwOut(u, d) {
    if (!walker) return; let p = null, far = 40; for (let i = 0; i < n; i++) { const l = Math.hypot(A[i].u - walker.u, A[i].d - walker.d); if (l > far && !A[i].fare) { far = l; p = A[i]; } }
    if (!p) return; p.u = u; p.d = d; p.y = LEVEL.kiss; p.fall = 0; knock(p, (u - walker.u) * .8, (d - walker.d) * .8 || -2); p.lie = .2; p.hurry = 8;
  }
  // a walker on the surface is taken over by someone else (the taxi rank)
  function borrow(x, z) {
    let best = -1, bd = 45; for (let i = 0; i < live.length; i++) { const q = live[i], l = q.h.alive ? Math.hypot(q.h.x - x, q.h.z - z) : 1e9; if (l < bd && q.h.person.state === 'script') { bd = l; best = i; } }
    return best < 0 ? null : live.splice(best, 1)[0].h;
  }

  let n = 0, pu = 0, pd = 0;
  const tgt = new Float32Array(30), grid = new Map();
  function step(p, dt) {
    let want = null;
    if (p.fare && !p.fall) {                  // on the way to a taxi: straight from point to point
      const q = p.fare.pts[0], du = q[0] - p.u, dd = q[1] - p.d, l = Math.hypot(du, dd), m = Math.min(l, p.v0 * dt), [x, z] = at(p.u, p.d);
      if (l > 1e-3) { p.u += du / l * m; p.d += dd / l * m; }
      p.y = floorAt(p.u, p.d, p.y) ?? p.y; const [x1, z1] = at(p.u, p.d); if (m > 1e-4) p.yaw += wrap(yawTo(x1 - x, z1 - z) - p.yaw) * Math.min(1, dt * 8);
      p.sp = p.v0; const s = p.sp / p.scale, run = smooth(1.9, 2.6, s); p.run = run; p.C = (.52 + .55 * Math.min(s, 2.2)) * (1 - run) + (1.15 + .38 * s) * run; p.phase = (p.phase + dt * s / p.C) % 1; p.walkA = Math.min(1, p.walkA + dt * 8);
      if (l - m < .1) { p.fare.pts.shift(); if (!p.fare.pts.length) { p.fare.done = true; p.fare = null; elsewhere(p); } }
      want = p.case >= 0 ? POSE.pull : POSE.stand;
    } else if (p.fall > 0) {
      const t = p.fall += dt, s = Math.hypot(p.vu, p.vd), k = s > 0 ? Math.max(0, s - 1.3 * G * dt * .6) / s : 0; p.vu *= k; p.vd *= k;
      if (canStand(p.u + p.vu * dt, p.d + p.vd * dt, p.y, .2)) { p.u += p.vu * dt; p.d += p.vd * dt; p.y = floorAt(p.u, p.d, p.y) ?? p.y; }
      want = t < .2 ? POSE.flail : t < .9 + p.lie ? (p.back ? POSE.back : POSE.front) : t < 1.9 + p.lie ? POSE.ground : t < 2.7 + p.lie ? POSE.crouch : POSE.stand;
      p.yaw += wrap(p.fallYaw - p.yaw) * Math.min(1, dt * 7); p.walkA = Math.max(0, p.walkA - dt * 4); p.sp = 0;
      if (t > 3.6 + p.lie) p.fall = 0;
    } else {
      const ou = p.u, od = p.d, pts = p.way.pts;
      // an escalator carries them; half of them just stand on it
      const carried = P.belt(p.u, p.d, p.y), rides = !!carried && p.seed < .5;
      if (p.wait > 0) p.wait -= dt; else {
        const k = p.i, T = pts[k], F = pts[k - p.dir];
        const lu = T[0] - F[0], ld = T[1] - F[1], l = Math.hypot(lu, ld) || 1, hu = lu / l, hd = ld / l, along = (p.u - F[0]) * hu + (p.d - F[1]) * hd;
        const half = Math.min(p.off, p.way.half), look = Math.min(l, along + 1.8), gu = F[0] + hu * look + hd * half, gd = F[1] + hd * look - hu * half;
        if (along > l - (p.way.loop ? .25 : .9)) { if (pts[k + p.dir]) p.i += p.dir; else if (p.way.loop) p.i = 1; else { p.dir = -p.dir; p.i = k + p.dir; p.wait = p.seed < .35 ? 1 + R() * 9 : 0; } }
        let du = gu - p.u, dd = gd - p.d; const g = Math.hypot(du, dd) || 1; du /= g; dd /= g;
        // lean away from whoever is just ahead
        const cell = grid.get(Math.floor(p.u / 2) * 4096 + Math.floor(p.d / 2));
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of grid.get((Math.floor(p.u / 2) + a) * 4096 + Math.floor(p.d / 2) + b) || []) {
          if (q === p || Math.abs(q.y - p.y) > 1.2) continue; const ru = q.u - p.u, rd = q.d - p.d, r = Math.hypot(ru, rd); if (r > 2 || r < 1e-3) continue;
          if ((ru * du + rd * dd) / r > .6) { const side = ru * dd - rd * du > 0 ? -1 : 1, f = (2 - r) * .55; du += dd * side * f; dd -= du * side * f * .5; } }
        if (walker && Math.abs(walker.y - p.y) < 1.2) { const ru = walker.u - p.u, rd = walker.d - p.d, r = Math.hypot(ru, rd); if (r < 2.2 && r > 1e-3 && (ru * du + rd * dd) / r > .4) { const side = ru * dd - rd * du > 0 ? -1 : 1, f = (2.2 - r) * .7; du += dd * side * f; dd -= du * side * f * .4; } }
        const m = Math.hypot(du, dd) || 1, v = rides ? 0 : (p.hurry > 0 ? (p.hurry -= dt, Math.max(p.v0, 3.4)) : p.v0) * (cell?.length > 5 ? .8 : 1), e = Math.min(1, dt * 6);
        p.vu += (du / m * v - p.vu) * e; p.vd += (dd / m * v - p.vd) * e;
        const su = (p.vu + (carried ? carried[0] : 0)) * dt, sd = (p.vd + (carried ? carried[1] : 0)) * dt;
        if (canStand(p.u + su, p.d + sd, p.y, .22)) { p.u += su; p.d += sd; }
        else if (canStand(p.u + su, p.d, p.y, .22) && Math.abs(su) > Math.abs(sd) * .3) p.u += su;
        else if (canStand(p.u, p.d + sd, p.y, .22) && Math.abs(sd) > Math.abs(su) * .3) p.d += sd;
        else { const cu = F[0] + hu * along - p.u, cd = F[1] + hd * along - p.d, c = Math.hypot(cu, cd) || 1; p.off = .1; p.vu *= .5; p.vd *= .5;       // back to the middle of the way
          if (canStand(p.u + cu / c * v * dt, p.d + cd / c * v * dt, p.y, .15)) { p.u += cu / c * v * dt; p.d += cd / c * v * dt; } }
        p.y = floorAt(p.u, p.d, p.y) ?? p.y;
      }
      // nobody inside anybody, and nobody inside the player
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of grid.get((Math.floor(p.u / 2) + a) * 4096 + Math.floor(p.d / 2) + b) || []) {
        if (q === p || Math.abs(q.y - p.y) > 1.2) continue; const ru = p.u - q.u, rd = p.d - q.d, r = Math.hypot(ru, rd); if (r >= .5 || r < 1e-4) continue;
        const push = (.5 - r) * (q.fall ? 1 : .5) / r; if (canStand(p.u + ru * push, p.d + rd * push, p.y, .18)) { p.u += ru * push; p.d += rd * push; } }
      if (walker && Math.abs(walker.y - p.y) < 1.2) { const ru = p.u - walker.u, rd = p.d - walker.d, r = Math.hypot(ru, rd);
        if (r < .62 && r > 1e-4) { const fast = Math.hypot(pu, pd), close = (pu * ru + pd * rd) / r;
          if (fast > 4 && close > 3) { knock(p, pu * .55, pd * .55); } else if (canStand(p.u + ru / r * (.62 - r), p.d + rd / r * (.62 - r), p.y, .18)) { p.u += ru / r * (.62 - r); p.d += rd / r * (.62 - r); } } }
      const moved = Math.hypot(p.u - ou, p.d - od), sp = dt > 0 && !rides ? moved / dt : 0; p.sp += (sp - p.sp) * Math.min(1, dt * 10);
      if (p.wait <= 0 && !rides && !p.way.loop && sp < p.v0 * .15) { if ((p.stuck += dt) > 2.5) { p.stuck = 0; const k = p.i - p.dir; if (pts[k]) { p.dir = -p.dir; p.i = k; p.off = .3 + R() * (p.way.half - .3); } } } else p.stuck = 0;
      if ((p.sp > .25 || rides) && moved > 1e-4) { const [x, z] = at(ou, od), [x1, z1] = at(p.u, p.d); p.yaw += wrap(yawTo(x1 - x, z1 - z) - p.yaw) * Math.min(1, dt * 7); }
      const s = p.sp / p.scale, run = smooth(1.9, 2.6, s), C = (.52 + .55 * Math.min(s, 2.2)) * (1 - run) + (1.15 + .38 * s) * run;
      p.phase = (p.phase + dt * s / C) % 1; p.walkA += ((p.sp > .1 ? 1 : 0) - p.walkA) * Math.min(1, dt * 8); p.C = C; p.run = run;
      want = p.case >= 0 ? POSE.pull : POSE.stand;
    }
    const k = Math.min(1, dt * (p.fall ? 7 : 4)); for (let j = 0; j < 30; j++) p.pose[j] += (want[j] - p.pose[j]) * k;
  }

  // ---- above ground: platforms, halls and squares, by the city's people
  const surf = [];
  { const way = (pts, weight = 1) => surf.push({ pts, weight });
    for (const p of PLATFORMS) { const len = p.u1 - p.u0, k = Math.max(1, Math.round(len / 55));
      for (let i = 0; i < k; i++) for (const s of [-1, 1]) { const d = p.c + s * Math.max(.5, p.w / 2 - 1.5); way([[p.u0 + len * i / k + 3, d], [p.u0 + len * (i + 1) / k - 3, d]], .6); } }
    for (const d of [-33.5, -31, -22.5, -20]) way([[-34, d], [-62, d]], 2);
    way([[-24, -30.7], [-36, -30.7], [-48, -33]], 2); way([[-24, -23.1], [-36, -21], [-60, -20.5]], 2);
    for (const d of [-24, -30, -38, -46]) way([[-26, d], [-4, d - 2], [30, d], [58, d]], 1.6);
    way([[-20, -62], [-24, -26.9], [-46, -20.5]], 2);
    // via de' Carracci: in and out of the doors of the AV entrance, to the stair and the lift, along the pavement
    way([[-70, 160.6], [-70, 157.6], [-56, 157.4], [-52.5, 149.6]], 1.6); way([[-70, 160.6], [-70, 157.6], [-46, 157.4], [-40, 156.2]], 2);
    way([[-45, 160.6], [-45, 157], [-40, 156.2]], 2); way([[-14, 160.6], [-14, 157], [-34, 157.2], [-40, 156.2]], 2);
    way([[-90, 152], [-66, 152], [-52, 157]], 1); way([[-30, 157], [-30, 145], [-12, 145]], 1); way([[-112, 160.7], [-60, 160.7], [-6, 160.7]], 1.4);
    // Piazzale Est: in from via Barozzi, through the hall, out to the platforms
    way([[279.5, -30], [279.5, -19], [279.5, -7], [279.5, 2], [292, 6]], 2); way([[266, -9], [266, 2], [276, 7], [290, 8]], 2); way([[258, -18], [274, -17], [279.5, -12]], 1); }
  const clear = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.ceil(l / .8); for (let i = 0; i <= k; i++) { const [x, z] = at(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k); if (!ctx.geo.free(x, z, .3)) return false; } return true; };
  const live = [];
  function send(q) {
    const w = q.way; let k = q.i + q.dir; if (!w.pts[k]) { q.dir = -q.dir; k = q.i + q.dir; }
    q.i = k; const [x, z] = at(w.pts[k][0] + (R() - .5) * .8, w.pts[k][1] + (R() - .5) * .8); q.walking = true;
    q.h.walkTo(x, z).then(() => { q.walking = false; q.pause = R() < .25 ? 1 + R() * 8 : 0; });
  }
  function surface(dt, cx, cz, on) {
    const want = on && ctx.people ? Math.round(SURF_WANT[densityLevel(ctx)] * SHARE[ctx.quality ?? 2] * (ctx.weatherCrowd ?? 1)) : 0, [cu, cd] = local(cx, cz);
    for (let i = live.length - 1; i >= 0; i--) { const q = live[i];
      const far = !q.h.alive || Math.hypot(q.h.x - cx, q.h.z - cz) > 150; if (far || want === 0 && Math.hypot(q.h.x - cx, q.h.z - cz) > 60) { if (q.h.alive) q.h.remove(); live.splice(i, 1); continue; }
      if (!q.walking && (q.pause -= dt) <= 0 && q.h.person.state === 'script') send(q); }
    if (live.length >= want) return;
    const near = surf.filter(w => w.pts.some(([u, d]) => Math.hypot(u - cu, d - cd) < 110) || w.pts[0][0] < cu && w.pts[w.pts.length - 1][0] > cu && Math.abs(w.pts[0][1] - cd) < 80); if (!near.length) return;
    const sum = near.reduce((s, w) => s + w.weight, 0);
    for (let tries = 0, made = 0; tries < 40 && made < 4 && live.length < want; tries++) {
      let k = R() * sum, w = near[0]; for (const o of near) if ((k -= o.weight) <= 0) { w = o; break; }
      const i = 1 + Math.floor(R() * (w.pts.length - 1)), a = w.pts[i - 1], b = w.pts[i]; if (!clear(a, b)) continue;
      const t = R(), [x, z] = at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), [bx, bz] = at(b[0], b[1]);
      // nobody appears under the eyes: close by only behind the walker, further off they fade in
      const d = Math.hypot(x - cx, z - cz); if (d > 130 || live.length > want * .5 && d < 35 && (x - cx) * -Math.sin(ctx.player.yaw) + (z - cz) * -Math.cos(ctx.player.yaw) > 0) continue;
      const h = ctx.people.spawn({ x, z, yaw: yawTo(bx - x, bz - z) }); if (!h) break;
      const p = h.person, r = R(); p.lockPose = false; p.idle = POSE.stand;
      if (p.age === 1 && R() < .3) p.v0 = 2.9 + R() * 1.1; else p.v0 = Math.max(p.v0, 1.35);
      if (r < .42 && p.age !== 2) ctx.people.flag(p, PART.backpack, 1); else if (r < .7 && p.age === 1) p.prop = 'trolley';
      const q = { h, way: w, i: i - 1, dir: 1, pause: 0, walking: false }; if (R() < .5) { q.i = i; q.dir = -1; }
      live.push(q); send(q); made++;
    }
  }

  let t = 0;
  return {
    get state() { return { below: n, above: live.length, ways: WAYS.length }; }, people: A, fare, throwOut, borrow,
    // who: the walker below, or null; seen: the levels below are on screen (from below, or down a stairwell)
    update(dt, who, seen) {
      const c = ctx.camera.position, [cu, cd] = local(c.x, c.z), here = cu > -520 && cu < 520 && cd > -160 && cd < 260;
      surface(dt, c.x, c.z, here && !who && c.y < 60);
      if (walker && who && dt > 0) { pu = (who.u - walker.u) / dt; pd = (who.d - walker.d) / dt; if (pu * pu + pd * pd > 200) pu = pd = 0; } else pu = pd = 0;
      walker = who ? { u: who.u, d: who.d, y: who.y } : null;
      view.group.visible = cases.visible = seen && here; if (!here) return;
      n = Math.min(MAX, Math.round(UNDER_WANT[densityLevel(ctx)] * SHARE[ctx.quality ?? 2] * (ctx.weatherCrowd ?? 1)));
      grid.clear(); for (let i = 0; i < n; i++) { const p = A[i], k = Math.floor(p.u / 2) * 4096 + Math.floor(p.d / 2); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
      // those far from the walker and unseen move less often
      t++; const lvl = who ? who.y : 0;
      for (let i = 0; i < n; i++) { const p = A[i], far = !who || Math.abs(p.y - lvl) > 5 || Math.abs(p.u - who.u) + Math.abs(p.d - who.d) > 70; if (far && !seen) { if (((t + i) & 7) === 0) step(p, Math.min(.2, dt * 8)); } else if (far) { if (((t + i) & 3) === 0) step(p, Math.min(.12, dt * 4)); } else step(p, dt); }
      if (!seen) return;
      view.begin(0, 0); let near = 0, mid = 0, m = 0;
      for (let i = 0; i < n; i++) {
        const p = A[i]; if (who ? Math.abs(p.y - who.y) > 5.5 : p.y < -7) continue;
        const [x, z] = at(p.u, p.d), d = Math.hypot(x - c.x, z - c.z); if (d > 85) continue;
        const r = p.row, h = base + p.y; r[0] = x; r[1] = h - H(x, z); r[2] = z; r[3] = p.yaw; r[4] = p.phase; r[5] = p.walkA; r[6] = p.C || .6; r[10] = p.run || 0; r[11] = smooth(86, 70, d); r[ROW.ground] = h; data.set(p.pose, p.id * stride + P0);
        view.draw(p.id, p.outfit, d < 9 && near < 12 ? (near++, 0) : d < 28 && mid < 40 ? (mid++, 1) : 2, false);
        if (p.case >= 0 && !p.fall && d < 60) { const bx = Math.sin(p.yaw), bz = Math.cos(p.yaw); Q.setFromAxisAngle(UP, p.yaw); V.set(x + bx * .5 + bz * .24, p.y, z + bz * .5 - bx * .24); M.compose(V, Q, ONE); cases.setMatrixAt(m, M); cases.setColorAt(m, CASE[p.case]); m++; }
      }
      view.end(true); cases.count = m; cases.instanceMatrix.needsUpdate = true; if (cases.instanceColor) cases.instanceColor.needsUpdate = true;
    },
  };
}
