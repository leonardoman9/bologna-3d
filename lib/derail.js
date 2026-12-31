// Vehicles off their rails (trams, lib/train-wreck.js for the trains): every wagon is a body of its own on the ground,
// sliding and spinning under its weight, coupled to its neighbours, taking with it what it meets. v.off = one
// { x, z, yaw, vx, vz, w } for each wagon; the shape and weight of them come from whoever calls.
import { damageVehicle } from './vehicle-damage.js';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// lengthOf(v, i), widthOf(v), gapOf(v, i) (between wagon i and the next), massOf(v, i), friction(v, i) m/s² of its flank
// on the ground, deep(v) below the street (no posts, cars or house walls there), solid(v, i, o) it would be inside
// something that does not give way, dent(v, x, z, speed, height, i), now() the clock in seconds
export function derailer({ ctx, geo, now, lengthOf, widthOf, gapOf, massOf = () => 14000, friction = () => 3.5, deep = () => false, solid = null, dent = () => {} }) {
  solid ||= (v, i, o) => { const dx = -Math.sin(o.yaw), dz = -Math.cos(o.yaw), h = lengthOf(v, i) / 2 - .2, w = widthOf(v) / 2; return [[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([a, b]) => geo.inBuilding(o.x + dx * h * a - dz * w * b, o.z + dz * h * a + dx * w * b)); };
  // A blow at (x, z) pushing along (nx, nz), worth dv m/s to the wagon it lands on: the nearest point of the nearest one
  function blow(v, x, z, nx, nz, dv) {
    let hit = 0, px = 0, pz = 0, best = 1e9;
    v.off.forEach((o, i) => { const dx = -Math.sin(o.yaw), dz = -Math.cos(o.yaw), h = lengthOf(v, i) / 2, along = clamp((x - o.x) * dx + (z - o.z) * dz, -h, h), X = o.x + dx * along, Z = o.z + dz * along, d = Math.hypot(x - X, z - Z); if (d < best) { best = d; hit = i; px = X; pz = Z; } });
    const o = v.off[hit], L = lengthOf(v, hit), torque = nx * (pz - o.z) - nz * (px - o.x), J = Math.min(11, dv);
    o.vx += nx * J; o.vz += nz * J; o.w += clamp(J * torque * 12 / (L * L), -2.5, 2.5);
    return hit;
  }
  // A wagon off the rails is many tonnes going where it likes: it snaps the poles and trees in its way, throws cars and people,
  // goes into house walls, and every such blow dents it.
  const hitPosts = [], hitCars = [];
  function crash(v, i, o) {
    const speed = Math.hypot(o.vx, o.vz) + Math.abs(o.w) * lengthOf(v, i) / 3; if (speed < 2) return;
    const dx = -Math.sin(o.yaw), dz = -Math.cos(o.yaw), h = lengthOf(v, i) / 2, w = widthOf(v) / 2, mass = massOf(v, i), hurt = (x, z, hard) => { dent(v, x, z, hard, .9 + Math.random() * .8, i); ctx.fx?.sparks?.(x, .7, z, o.vx / speed, o.vz / speed, 8, 4); };
    const inside = (x, z, grow) => Math.abs((x - o.x) * dx + (z - o.z) * dz) < h + grow && Math.abs((x - o.x) * -dz + (z - o.z) * dx) < w + grow;
    hitPosts.length = 0; if (!deep(v)) for (const p of geo.posts.near(o.x, o.z, h + 2)) hitPosts.push(p);
    for (const p of hitPosts) {
      if (p.off || !(p.r > 0) || p.owner || !inside(p.x, p.z, p.r + .15)) continue;
      const ux = o.vx / speed, uz = o.vz / speed;
      if (p.tree || p.col) { if (ctx.breakables?.hit(p, null, Math.max(8, speed), -ux, -uz, p.x, p.z, mass)) { hurt(p.x, p.z, speed); o.vx *= .82; o.vz *= .82; } continue; }
      const need = p.pole ? p.need : p.lamp !== undefined ? 4200 : p.stopHit?.need || p.wireHit?.need || p.signHit?.need || p.snap?.need || 0; if (!need || mass * speed < need) continue;
      ctx.bus.emit('crash', { x: p.x, z: p.z, nx: ux, nz: uz, speed, kind: 'post', wall: null, post: p, vehicle: null, mass, need, taken: false }); p.r = Math.min(p.r, -99); hurt(p.x, p.z, speed * .7);
    }
    // cars, scooters, bikes
    hitCars.length = 0; if (!deep(v)) ctx.movers?.near(o.x, o.z, h + 3, hitCars);
    for (const m of hitCars) {
      if (m.hidden || !m.t || !inside(m.x, m.z, (m.hw || .8) * .8)) continue;
      const mx = m.x - o.x, mz = m.z - o.z, d = Math.hypot(mx, mz) || 1, push = speed * 1.15;
      if (m.wagonAt && now() - m.wagonAt < .6) continue; m.wagonAt = now();
      const X = o.vx * 1.15 + mx / d * push * .5, Z = o.vz * 1.15 + mz / d * push * .5; ctx.traffic?.knock?.(m, X, Z, (Math.random() - .5) * speed * .5); damageVehicle(m, speed * 1.4, m.x - mx / d, m.z - mz / d);
      hurt((o.x + m.x) / 2, (o.z + m.z) / 2, speed); o.vx *= .9; o.vz *= .9; ctx.audio?.play?.('crash', Math.min(1, speed / 9), m);
    }
    // people, chairs, tables, bins at its front and sides
    if ((v.rammed || 0) + .12 < now()) { v.rammed = now(); for (const k of [-1, 0, 1]) ctx.bus.emit('impact', { x: o.x + dx * h * k, z: o.z + dz * h * k, r: w + .6, vx: o.vx * 1.2, vz: o.vz * 1.2, mass, by: 'wagon', deep: deep(v) || undefined }); }
  }
  // walls the wagon runs into, end on or sideways, under a portico too: every one its footprint reaches gives way as to a
  // rocket (a tram is as heavy as they come), and takes some of its way off it. True: one was struck just now
  function intoWall(v, i, o) {
    const speed = Math.hypot(o.vx, o.vz); if (deep(v)) return false; if (speed < 2 || (o.walled || 0) + .25 > now()) return (o.walled || 0) + .25 > now() && speed >= 2;
    const dx = -Math.sin(o.yaw), dz = -Math.cos(o.yaw), h = lengthOf(v, i) / 2 + .5, w = widthOf(v) / 2 + .5, ux = o.vx / speed, uz = o.vz / speed, struck = [];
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
    if (!struck.length) return false; o.walled = now();
    for (const p of struck) {
      ctx.bus.emit('crash', { x: p.x, z: p.z, nx: p.nx, nz: p.nz, speed: Math.max(12, speed * 2.5), mass: massOf(v, i), kind: 'wall', wall: p.q, post: null, vehicle: null, blast: true, taken: false });
      dent(v, p.x, p.z, speed * 1.4, 1.2, i); ctx.fx?.sparks?.(p.x, 1, p.z, p.nx, p.nz, 14, 5);
    }
    o.vx *= .75; o.vz *= .75; ctx.audio?.play?.('rubble', Math.min(1, speed / 8), struck[0]);
    return true;
  }
  function simulate(v, dt) {
    const S = v.off, n = S.length, was = S.map(o => [o.x, o.z, o.yaw]);
    for (const o of S) { o.x += o.vx * dt; o.z += o.vz * dt; o.yaw += o.w * dt; }
    // the couplings: the tail of each wagon stays with the head of the next
    for (let it = 0; it < 6; it++) for (let i = 0; i + 1 < n; i++) {
      const a = S[i], b = S[i+1], ha = lengthOf(v, i) / 2, hb = lengthOf(v, i+1) / 2;
      const ax = Math.sin(a.yaw) * ha, az = Math.cos(a.yaw) * ha, bx = -Math.sin(b.yaw) * hb, bz = -Math.cos(b.yaw) * hb;      // coupling points from each centre
      const gap = gapOf(v, i), cx = a.x + ax - (b.x + bx) - Math.sin(a.yaw) * -gap, cz = a.z + az - (b.z + bz) - Math.cos(a.yaw) * -gap, c = Math.hypot(cx, cz); if (c < .005) continue;
      const wa = a.held ? 0 : 1, wb = b.held ? 0 : 1; if (!wa && !wb) continue;
      const nx = cx / c, nz = cz / c, ta = nx * az - nz * ax, tb = nx * bz - nz * bx, Ia = 3 / (ha * ha) * wa, Ib = 3 / (hb * hb) * wb, l = c / (wa + wb + ta * ta * Ia + tb * tb * Ib);
      a.x -= nx * l * wa; a.z -= nz * l * wa; a.yaw -= l * ta * Ia; b.x += nx * l * wb; b.z += nz * l * wb; b.yaw += l * tb * Ib;
      const bend = wrap(b.yaw - a.yaw); if (Math.abs(bend) > .8) { const over = (Math.abs(bend) - .8) / 2 * Math.sign(bend); a.yaw += over * wa * (2 - wb); b.yaw -= over * wb * (2 - wa); }
    }
    let fastest = 0;
    S.forEach((o, i) => {
      if (o.held) return;
      o.vx = (o.x - was[i][0]) / dt; o.vz = (o.z - was[i][1]) / dt; o.w = wrap(o.yaw - was[i][2]) / dt;
      crash(v, i, o); const struck = intoWall(v, i, o);
      // inside a house: it waits for the wall it has just struck to open; with nothing to give way, it is stopped
      if (solid(v, i, o)) { [o.x, o.z, o.yaw] = was[i]; const k = struck ? .9 : -.2; o.vx *= k; o.vz *= k; o.w *= k; return; }
      // steel on asphalt
      const s = Math.hypot(o.vx, o.vz), k = s > 0 ? Math.max(0, s - friction(v, i) * dt) / s : 0; o.vx *= k; o.vz *= k; o.w = Math.sign(o.w) * Math.max(0, Math.abs(o.w) - 1.6 * dt); fastest = Math.max(fastest, s * k);
    });
    v.v = fastest;
  }
  return { blow, simulate };
}
