// Torre degli Asinelli, climbable: from the door under the rocchetta portico up the spiral stair, past the rocchetta
// terrace, up the 42 wooden flights to the summit. Plan and walking model in lib/asinelli-plan.js, meshes in
// lib/asinelli-model.js. The Garisenda next to it (lib/places-ravegnana.js) is not open to visitors and stays closed.
import * as THREE from 'three';
import * as P from '../lib/asinelli-plan.js';
import { K } from '../lib/people-pose.js';
import { buildTower, buildLamps } from '../lib/asinelli-model.js';
import { addLightRoom } from '../lib/rooms.js';
import { registerVisitable } from '../lib/visitabili.js';
import { registerProp, indoorProps } from '../lib/indoor.js';
import { shellOf } from '../lib/tri-shell.js';

const EYE = 1.7, DROP = K.drop;

export async function add(ctx) {
  const { geo, camera, scene } = ctx, H0 = geo.height?.(...P.CENTRE) ?? 0;
  const { outside, inside, plugs } = buildTower(ctx, H0), bulbs = buildLamps(H0);
  scene.add(outside, inside, plugs, bulbs); ctx.shadowsDirty = true;

  // ---- what is thrown, dropped or falls here meets exactly what is drawn, down to the real ground
  // (limit: how high one can still climb, once it has been brought down)
  let unbuild = null, ruined = false, limit = Infinity;
  const inZone = (x, z, grow = 0) => { const a = P.local(x, z); return Math.abs(a[0]) < P.RH + .6 + grow && Math.abs(a[1]) < P.RH + 2 + grow; };
  // the map's own outline walls of the two buildings would be walls in the air
  const outline = [];
  for (const l of geo.walls.m.values()) for (const w of l) if ([w.a, w.b].every(q => { const a = P.local(q[0], q[1]); return Math.abs(a[0]) < P.RH + .4 && Math.abs(a[1]) < P.RH + .4; })) outline.push(w);
  // the shell of whatever is drawn now: the whole tower, or the stump of it
  function build() {
    const shell = shellOf([outside, inside]); shell.has = (x, z) => inZone(x, z);
    (ctx.shells ||= []).push(shell);
    const up = shell.vertices.slice(); for (let i = 1; i < up.length; i += 3) up[i] += H0;      // rooms' things live at absolute heights
    const indoor = { has: inZone, vertices: up, indices: shell.indices };
    indoorProps(ctx).shell(indoor);
    const solid = ctx.physics?.mesh(shell.vertices, shell.indices);
    for (const w of outline) w.meshed = true;
    unbuild = () => { unbuild = null; indoorProps(ctx).unshell(indoor); if (solid) ctx.physics.world.removeCollider(solid, false); ctx.shells = ctx.shells.filter(s => s !== shell); for (const w of outline) w.meshed = false; };
  }
  build();

  // ---- light: the shaft is lit by its own lamps, floor after floor
  const lightRooms = [];
  const room = (u0, u1, v0, v1, y0, y1, floor, more = {}) => {
    const R = addLightRoom((u, v) => P.world(u, v, (y0 + y1) / 2), u0, u1, v0, v1, y0, y1, 'under', { floor, day: [1.55, 1.38, 1.18], night: [.95, .79, .61], lamp: [1.8, 2.4], gap: 12, lampH: 3.6, glow: .3, street: .1, ...more });
    lightRooms.push(R);
    R.when = ({ position: c }) => !(ruined && y1 > Math.max(6, limit + 6)) && Math.abs(c.y + (geo.height?.(c.x, c.z) ?? 0) - H0 - (y0 + y1) / 2) < 22;
  };
  const h = P.WS[4] + .3;
  room(-h, h, -h, h, -.3, P.ROC - .1, 0, { lampH: 3.2 });
  room(P.CORR[0], P.CORR[1], 1.8, P.CORR[2], -.3, 3, 0, { lampH: 2.5 });
  for (let y = P.ROC - .1; y < P.TOP - 1; y += 5.3) room(-h, h, -h, h, y, Math.min(y + 5.3, P.TOP - .3), y);
  room(P.WS[0], P.outer(P.ROC) - .05, -P.EAST_IN, P.EAST_IN, P.ROC - .1, P.ROC + 2.3, P.ROC, { lampH: 2.1 });

  // ---- an extinguisher on every floor, as in the real tower: loose like everything else
  const red = new THREE.MeshLambertMaterial({ color: '#b3261e' }), black = new THREE.MeshLambertMaterial({ color: '#1d1c1b' }), loose = new THREE.Group(); scene.add(loose);
  const spots = [[2.2, -.7, 0], [-1.5, -1.5, P.ROC], [1.6, 1.6, 35], [-1.6, -1.6, 54.5], [-1.7, 1.7, 69], [-1.75, 1.75, 83]];
  const grounded = g => { g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + H0), 1)); return g; };
  const bodyG = grounded(new THREE.CylinderGeometry(.085, .085, .48, 10).translate(0, .24, 0)), headG = grounded(new THREE.BoxGeometry(.09, .1, .06).translate(.02, .52, 0));
  for (let [u, v, y] of spots) {
    // moved along the floor until it stands on it, clear of walls and stairs
    for (const [a, b] of [[u, v], [-u, v], [u, -v], [-u, -v], [0, 1.6], [1.6, 0], [-1.6, 0], [0, -1.6]]) if (P.step(a, b, y) !== null) { u = a; v = b; break; }
    if (P.step(u, v, y) === null) continue;
    const [x, z] = P.world(u, v, y), o = new THREE.Group(); o.add(new THREE.Mesh(bodyG, red), new THREE.Mesh(headG, black)); o.position.set(x, y + .005, z); loose.add(o);
    registerProp(ctx, o, { mass: 9, walls: false, room: (a, b, floor) => { const [i, j] = P.local(a, b, floor - H0); return P.floorAt(i, j, floor - H0) !== null && !P.blocked(i, j, floor - H0); } });
  }

  // ---- the map
  const door = P.world(P.DOOR_U, 8.4);
  { const h = P.RH; registerVisitable(ctx, { name: 'Torre degli Asinelli', x: door[0], z: door[1], yaw: Math.atan2(P.EZ[0], P.EZ[1]), sub: 'Piazza di Porta Ravegnana, 498 gradini', poly: [[-h, h], [h, h], [h, -h], [-h, -h]].map(q => P.world(...q)), h: 9 }); }

  // ---- the climb
  const hud = document.createElement('div'); hud.id = 'tower-steps'; hud.hidden = true;
  hud.style.cssText = 'position:fixed;left:50%;bottom:54px;transform:translateX(-50%);padding:5px 12px;border-radius:14px;background:rgba(248,238,224,.88);color:#3b2a20;font:600 13px Optima,system-ui,sans-serif;pointer-events:none;z-index:4;white-space:nowrap';
  document.body.append(hud);
  let u = 0, v = 0, y = 0, inTower = false, tired = 0, climbing = 0, bob = 0, shown = '', nextText = 0;
  const leave = () => {
    if (!inTower) return; inTower = false; if (ctx.driver === driver) ctx.driver = null;
    // wherever one was, one is back in the street
    const [a, b] = y < 1 && v > 7.9 ? P.world(u, v) : door; y = 0; ctx.viewHigh = 0; ctx.placePlayer?.(a, b, ctx.player.yaw); hud.hidden = true;
  };
  const place = () => { const [x, z] = P.world(u, v, y); ctx.player.x = x; ctx.player.z = z; return [x, z]; };
  // ---- off the take-off: a fall to the real ground, roofs shed you into the street, then the tumble of any hard knock
  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:-12%;pointer-events:none;z-index:3;display:none;opacity:0;background:radial-gradient(ellipse at center,transparent 34%,rgba(225,238,255,.34) 78%,rgba(225,238,255,.6) 100%),repeating-conic-gradient(from 0deg at 50% 50%,transparent 0 3.1deg,rgba(255,255,255,.5) 3.1deg 3.35deg,transparent 3.35deg 7.3deg);-webkit-mask:radial-gradient(ellipse at center,transparent 30%,#000 75%);mask:radial-gradient(ellipse at center,transparent 30%,#000 75%)';
  document.body.append(veil);
  let fall = null, fov = 0, after = 0;
  const ground = (x, z) => (geo.height?.(x, z) ?? 0) - H0 + (geo.floor?.(x, z) || 0);
  const calm = () => { if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); fov = 0; } veil.style.display = 'none'; ctx.falling = 0; };
  function land() {
    const F = fall; if (!F) return; fall = null; calm(); after = 3;
    const [x, z] = geo.nearestFree(F.x, F.z, .4), l = Math.hypot(F.vx, F.vz) || 1;
    if (ctx.driver === flight) ctx.driver = null;
    ctx.placePlayer(x, z, ctx.player.yaw); ctx.audio?.play?.('thud', 1); ctx.hurt?.hit(.3, F.vx / l, F.vz / l, .9);
  }
  const flight = {
    kind: 'walk', ceil: 0, near: .2, key() {}, leave: () => land(),
    update(dt, input) {
      const F = fall, Q = ctx.player; if (!F) return;
      const c = Math.cos(input.yaw), s = Math.sin(input.yaw), n = Math.max(1, Math.ceil(dt / .016)), h = dt / n;
      // a little say over where one goes
      const ax = (input.x * c - input.y * s) * 3.5, az = (-input.y * c - input.x * s) * 3.5;
      for (let i = 0; i < n && fall; i++) {
        F.vx += ax * h; F.vz += az * h; F.vy -= 9.81 * h; const drag = 1 - .0042 * Math.hypot(F.vx, F.vy, F.vz) * h; F.vx *= drag; F.vy *= drag; F.vz *= drag;
        let x = F.x + F.vx * h, z = F.z + F.vz * h, y = F.y + F.vy * h;
        // the tower and its rocchetta as they are drawn
        const hit = ctx.shells?.[0]?.segment(F.x, F.y, F.z, x - F.x, y - F.y, z - F.z);
        if (hit) { const vn = F.vx * hit.nx + F.vy * hit.ny + F.vz * hit.nz; F.vx -= 1.3 * vn * hit.nx; F.vy -= 1.3 * vn * hit.ny; F.vz -= 1.3 * vn * hit.nz; x = F.x + hit.nx * .02; y = F.y + hit.ny * .02; z = F.z + hit.nz * .02;
          if (hit.ny > .6) { const d = Math.hypot(x - P.CENTRE[0], z - P.CENTRE[1]) || 1; F.vx = (x - P.CENTRE[0]) / d * 6; F.vz = (z - P.CENTRE[1]) / d * 6; F.vy = 1; } }      // a ledge or a terrace: over the edge
        const local = P.local(x, z), own = Math.abs(local[0]) < P.RH + .3 && Math.abs(local[1]) < P.RH + .3;
        const b = !own && geo.inBuilding(x, z), g = ground(x, z), top = b ? g + (b.h || 8) : g;
        if (b && y < top + .3) {
          if (!geo.inBuilding(F.x, F.z) && F.y < top - .4) { F.vx *= -.25; F.vz *= -.25; x = F.x; z = F.z; }      // against a facade
          else { const [a, k] = geo.nearestFree(x, z, .8), d = Math.hypot(a - x, k - z) || 1; F.vx = (a - x) / d * 7; F.vz = (k - z) / d * 7; y = Math.max(y, top + .3); F.vy = 0; }      // down the roof and off the eaves
        }
        F.x = x; F.y = y; F.z = z; F.t += h;
        if (y <= g + .05 && !b || F.t > 20) { F.y = g; land(); }
      }
      if (!fall) return;
      const v = Math.hypot(F.vx, F.vy, F.vz), k = Math.min(1, Math.max(0, (v - 6) / 32)), shake = k * .05;
      camera.position.set(F.x + (Math.random() - .5) * shake, F.y + H0 - (geo.height?.(F.x, F.z) ?? 0) + EYE * .6 + (Math.random() - .5) * shake, F.z + (Math.random() - .5) * shake);
      camera.rotation.set(input.pitch, input.yaw, Math.sin(F.t * 2.3) * .035 * k, 'YXZ');
      camera.fov = fov + 22 * k; camera.updateProjectionMatrix();
      veil.style.display = 'block'; veil.style.opacity = k.toFixed(2); veil.style.transform = `rotate(${(Math.random() * 4 - 2).toFixed(2)}deg)`;
      Q.x = F.x; Q.z = F.z; Q.yaw = input.yaw; Q.speed = Math.min(12, v); Q.lift = 0; Q.floor = F.y - ground(F.x, F.z); ctx.falling = v;
      ctx.viewHigh = Math.max(13, F.y);
    },
  };
  function launch(du, dv, jump) {
    const l = Math.hypot(du, dv) || 1, run = Math.min(9.5, Math.max(4.5, ctx.player.speed || 0)), [x, z] = P.world(u, v, y);
    const wu = du / l * run, wv = dv / l * run;
    // (feet just clear of the planks and their cleats: starting flush with them the flight catches on them)
    fall = { x, z, y: y + Math.max(.3, jump), vx: wu * P.EX[0] + wv * P.EZ[0], vz: wu * P.EX[1] + wv * P.EZ[1], vy: run * .28 + (jump > .05 ? 2 : 0), t: 0 };
    fov = camera.fov; inTower = false; hud.hidden = true; ctx.driver = flight; ctx.audio?.play?.('swing', .8);
  }
  const driver = {
    kind: 'walk', leave, key() {}, steps: true, ceil: 9, near: .14,
    update(dt, input) {
      const Q = ctx.player, c = Math.cos(input.yaw), s = Math.sin(input.yaw), l = Math.max(1, Math.hypot(input.x, input.y));
      const jumped = Q.lift || 0;      // how high the last jump had lifted the walker
      // stairs are slower going up, more so as the legs tire; standing still or going down gives the breath back
      const speed = input.speed ?? (input.run ? 9.5 : 5.2), pace = climbing > 0 ? (speed > 6 ? .72 - .3 * tired : .8 - .22 * tired) : climbing < 0 ? .85 : 1;
      const run = speed * pace * dt / l, mx = (input.x * c - input.y * s) * run, mz = (-input.y * c - input.x * s) * run;
      const du = mx * P.EX[0] + mz * P.EX[1], dv = mx * P.EZ[0] + mz * P.EZ[1], n = Math.max(1, Math.ceil(Math.hypot(du, dv) / .08)), y0 = y;
      let moved = 0;
      for (let i = 0; i < n; i++) for (const [a, b] of [[du / n, dv / n], [du / n, 0], [0, dv / n]]) { if (!a && !b) continue; const h = P.step(u + a, v + b, y); if (h !== null && h <= Math.max(limit, y)) { u += a; v += b; y = h; moved += Math.hypot(a, b); break; } }
      const rise = dt ? (y - y0) / dt : 0;
      climbing = rise > .25 ? 1 : rise < -.25 ? -1 : 0;
      tired = climbing > 0 ? Math.min(1, tired + dt / (speed > 6 ? 22 : 55)) : Math.max(0, tired - dt / (!moved ? 8 : climbing ? 40 : 110));
      bob += moved * (climbing ? 3.6 : 2.1);
      const [x, z] = place(); Q.speed = dt ? moved / dt : 0; Q.yaw = input.yaw; Q.floor = y + H0 - (geo.height?.(x, z) ?? 0); Q.lift = 0;
      const sway = moved ? Math.sin(bob) * (.025 + (climbing > 0 ? .02 + .03 * tired : 0)) : Math.sin(performance.now() / 260) * .022 * tired;
      camera.position.set(x, H0 - (geo.height?.(x, z) ?? 0) + y + EYE + sway, z); camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      this.ceil = P.headroom(u, v, y);
      this.near = .14;
      if (y < 1 && (v > 8.45 || (v > 7.9 && Math.abs(u) > 7.1))) leave();
      else if (y > P.TOP + 2 && v < P.RAMP.v2 + .16 && P.onRamp(u, v) && dv < 0) launch(du, dv, jumped);
    },
  };
  function ruin() {
    if (ruined) return; ruined = true; limit = -1; calm(); fall = null;
    if (inTower) leave(); if (ctx.driver === flight) ctx.driver = null;
    unbuild?.(); ctx.shells ||= []; bulbs.visible = false; hud.hidden = true; ctx.viewHigh = 0;
    for (const o of loose.children) if (o.position.y > 6) o.visible = false;
  }
  // standing again (layers/towers.js, far behind one's back)
  function mend() { if (!ruined) return; if (inTower) leave(); ruined = false; limit = Infinity; unbuild?.(); build(); bulbs.visible = true; for (const o of loose.children) o.visible = true; }
  // the dust has settled: one gets in again, and climbs as far as what is left goes (up to the rubble that fills its top)
  function stand(top) { if (!ruined) return; unbuild?.(); build(); limit = Math.max(.5, top - 3.8); }
  function enter(a, b) { if (limit < 0) return; u = a; v = b; y = 0; tired = 0; climbing = 0; inTower = true; ctx.driver = driver; }
  ctx.asinelli = { plan: P, door, leave, ruin, stand, mend, get ruined() { return ruined; }, props: loose.children, meshes: [outside, inside], get state() { return { inside: inTower, u, v, y, tired, fall: fall && { ...fall } }; }, set: (a, b, c) => { if (!inTower) enter(a, b); u = a; v = b; y = c; place(); } };

  let tick = 0, high = 0;
  return dt => {
    const Q = ctx.player, walking = ctx.mode === 'walk', cam = camera.position;
    if (!inTower && walking && !ctx.driver && Q.lift < .6) {
      // walking into one of the arches of the south front
      const [a, b] = P.local(Q.x, Q.z);
      if (b > 7.7 && b < 8.4 && P.ARCHES.some(m => Math.abs(a - m) < 1.15)) { const [i, j] = P.local(Q.x - Math.sin(Q.yaw), Q.z - Math.cos(Q.yaw)); if (j - b < -.4) enter(a, b); }
    }
    if (inTower && ctx.driver !== driver && ctx.driver?.kind !== 'seat') { inTower = false; hud.hidden = true; ctx.viewHigh = 0; }
    // high up, the other layers look further: detail, shadows, haze
    if (fall && ctx.driver !== flight) { fall = null; calm(); }      // gone elsewhere in mid-air
    if (!fall) ctx.viewHigh = inTower && walking && y > 12 ? y : (after = Math.max(0, after - dt)) ? 13 : 0;
    const d = Math.hypot(cam.x - P.CENTRE[0], cam.z - P.CENTRE[1]), near = inTower || d < 140;
    inside.visible = near; bulbs.visible = near && !ruined; plugs.visible = !near;
    // someone let go of up there stays where they came to rest, instead of standing up in the air
    for (const q of ctx.people?.list || []) if (q.up && (.95 - q.pose[DROP]) * q.scale > 1.2 && ctx.shells?.[0]?.has(q.x, q.z)) ctx.people.stay(q);
    bulbs.material.color.copy(tint).multiplyScalar(.8 + .2 * ctx.uniforms.uNight.value);
    if ((tick += dt) < .2 || !inTower) return; tick = 0;
    const count = y >= P.TOP - .05 ? 'Terrazza sommitale, 89 m: 498 gradini' : y > .15 ? `Gradino ${P.stepAt(y)} di 498, ${Math.round(y)} m` : '';
    hud.hidden = !count || !walking; if (count !== shown) hud.textContent = shown = count;
  };
}
const tint = new THREE.Color('#ffd9a0');
