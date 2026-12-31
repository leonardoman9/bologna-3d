// What one sees from the driver's seat: the inside of the car, the handlebars, the cab of a bus or tram, and one's own
// arms and legs on them. Everything is in the vehicle's frame (forward -z, right +x, y from the road); lib/vehicles.js
// hides its own rough wheel and dashboard (ON.COCKPIT) while this is shown.
import * as THREE from 'three';
import { CAB } from './vehicles.js';
import { F, figure, riding } from './riders.js';
import { fleetLining } from './fp-lining.js';
import { V, mat, mesh, box, ball, rod, bake, makeArm, makeLeg, CLOTH, JEANS } from './fp-kit.js';
import { sleeveMaterial } from './fp-material.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const trim = () => mat('#24272c', .85), soft = () => mat('#33363c', .95), alloy = () => mat('#8d9298', .35), leather = () => mat('#141518', .6), rubber = () => mat('#111214', .9);

// a small instrument panel drawn on a canvas; redrawn only when the reading changes
function dial(parent, w, h, x, y, z, rx, max, kind) {
  const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 * h / w); const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); m.userData.noTerrain = true;
  const o = mesh(parent, new THREE.PlaneGeometry(w, h), m, x, y, z); o.rotation.x = rx; let last = '';
  const gauge = (cx, cy, r, f, label, unit) => {
    g.lineWidth = r * .12; g.lineCap = 'round'; g.strokeStyle = '#3a4048'; g.beginPath(); g.arc(cx, cy, r, 2.35, 7.07); g.stroke(); g.strokeStyle = '#e9b872'; g.beginPath(); g.arc(cx, cy, r, 2.35, 2.35 + 4.72 * clamp(f, .001, 1)); g.stroke();
    g.strokeStyle = '#c8ccd2'; g.lineWidth = 1.5; for (let i = 0; i <= 8; i++) { const a = 2.35 + 4.72 * i / 8; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * .72, cy + Math.sin(a) * r * .72); g.lineTo(cx + Math.cos(a) * r * .84, cy + Math.sin(a) * r * .84); g.stroke(); }
    const a = 2.35 + 4.72 * clamp(f, 0, 1); g.strokeStyle = '#ff5a3c'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r * .78, cy + Math.sin(a) * r * .78); g.stroke();
    g.fillStyle = '#fff6e8'; g.textAlign = 'center'; g.font = `600 ${Math.round(r * .48)}px sans-serif`; g.fillText(label, cx, cy + r * .58); g.font = `${Math.round(r * .2)}px sans-serif`; g.fillStyle = '#aab0b8'; g.fillText(unit, cx, cy + r * .86);
  };
  return {
    show(speed, rev, warn) {
      const key = `${speed}|${Math.round(rev * 25)}|${warn}`; if (key === last) return; last = key; const W = c.width, H = c.height;
      g.fillStyle = '#0c0e11'; g.fillRect(0, 0, W, H);
      if (kind === 'car') { gauge(W * .27, H * .54, H * .42, speed / max, String(speed), 'km/h'); gauge(W * .73, H * .54, H * .42, rev, (rev * 7).toFixed(1), 'x1000 giri'); g.fillStyle = warn ? '#ff7a45' : '#3d8f5a'; g.beginPath(); g.arc(W * .5, H * .72, 5, 0, 7); g.fill(); }
      else gauge(W * .5, H * .52, Math.min(W, H) * .42, speed / max, String(speed), 'km/h');
      tex.needsUpdate = true;
    },
  };
}

// The navigator: streets and route drawn by the minimap (layers/minimap.js) for a screen of this shape. Ten pictures a second are enough.
function navigator(parent, p) {
  const c = document.createElement('canvas'), tall = p.h > p.w; c.width = Math.round(tall ? 288 * p.w / p.h : 288); c.height = Math.round(tall ? 288 : 288 * p.h / p.w); const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); m.userData.noTerrain = true; mesh(parent, new THREE.PlaneGeometry(p.w, p.h), m, p.x, p.y, p.z);
  let wait = 0;
  return {
    show(map, yaw, dt) {
      wait -= dt; if (wait > 0) return; wait = .1; const W = c.width, H = c.height, u = Math.min(W, H) * .065; if (!map.draw(g, W, H, yaw)) return;
      g.setTransform(1, 0, 0, 1, W / 2, H / 2);
      g.beginPath(); g.moveTo(0, -u * 1.4); g.lineTo(u, u); g.lineTo(0, u * .5); g.lineTo(-u, u); g.closePath(); g.fillStyle = '#2a6fdb'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
      tex.needsUpdate = true;
    },
  };
}

// a steering wheel in its own tilted plane: `spin` turns about its axis
function wheel(parent, r, x, y, z, rx, spokes) {
  const tilt = new THREE.Group(), spin = new THREE.Group(); tilt.position.set(x, y, z); tilt.rotation.x = rx; parent.add(tilt); tilt.add(spin);
  mesh(spin, new THREE.TorusGeometry(r, .019, 12, 48), leather());
  for (const s of [1, -1]) { rod(spin, V(0, -.005, -.012), V(s * r * .98, -.012, 0), .016, trim(), .013); box(spin, .035, .022, .012, alloy(), s * r * .5, .0, .008); }
  if (spokes > 2) rod(spin, V(0, -.01, -.012), V(0, -r * .98, 0), .019, trim(), .016);
  const hub = mesh(spin, new THREE.CylinderGeometry(.052, .058, .03, 24), trim(), 0, -.004, -.004); hub.rotation.x = Math.PI / 2;
  const cap = mesh(spin, new THREE.CylinderGeometry(.021, .021, .006, 20), alloy(), 0, -.004, .013); cap.rotation.x = Math.PI / 2;
  mesh(spin, new THREE.TorusGeometry(.012, .0022, 6, 20), trim(), 0, -.004, .017);
  return bake(spin);
}

// ---------------------------------------------------------------- cars, vans, lorries and the coach
function car(t) {
  const o = CAB[t.n], root = new THREE.Group(), body = new THREE.Group(), in_ = new THREE.Group(); root.add(body); body.add(in_); body.position.y = .3; in_.position.y = -.3;
  const d = t.drv, dx = d[0], wy = d[1], wz = d[2], zs = d[3], [ua, ub, uc] = o.cab, hw = o.hw, belt = o.belt, roof = o.roof, wb = hw * .93, wt = hw * (o.wt ?? .74);
  const sill = o.sill ?? belt - .75, rear = wz - .12, front = -ua, big = t.n === 'coach', paint = mat(t.n === 'ferraresi' ? '#1d1512' : '#2b2e33', .7);
  // dashboard: a sloping top to the foot of the windscreen, a face towards the driver, a soft lip
  const depth = Math.max(.12, rear - front), dw = wb * 1.9;
  box(in_, dw, .035, depth, soft(), 0, belt - .005, (rear + front) / 2, .03);
  box(in_, dw, .16, .05, trim(), 0, belt - .10, rear - .015);
  rod(in_, V(-dw / 2, belt + .006, rear), V(dw / 2, belt + .006, rear), .018, trim());
  for (const x of [-wb * .82, -.12, .12, wb * .82]) { box(in_, .13, .05, .008, rubber(), x, belt - .045, rear + .012); for (let i = -1; i <= 1; i++) box(in_, .12, .004, .006, alloy(), x, belt - .045 + i * .014, rear + .017); }
  box(in_, wb * .72, .004, .006, alloy(), wb * .5, belt - .085, rear + .013);                        // glovebox line
  // instrument binnacle behind the wheel
  mesh(in_, new THREE.CylinderGeometry(.19, .19, .10, 24, 1, true, Math.PI * .5, Math.PI), trim(), dx, belt - .012, rear - .02).rotation.set(Math.PI / 2, 0, 0);
  const clock = dial(in_, .29, .115, dx, belt + .072, rear - .004, -.2, Math.max(120, Math.round(t.max * 3.6 / 20) * 20), 'car');
  // middle: screen, knobs, tunnel with the gear lever and the handbrake
  const screen = mat('#0e1620', .2); box(in_, .24, .13, .02, trim(), 0, belt - .02, rear + .02, -.15); box(in_, .215, .105, .004, screen, 0, belt - .02, rear + .032, -.15);
  for (let i = 0; i < 3; i++) box(in_, .05 + i * .02, .006, .002, mat(['#e9b872', '#6fa9c9', '#aab0b8'][i], .5), -.07 + i * .01, belt + .01 - i * .027, rear + .037, -.15);
  for (const x of [-.07, 0, .07]) mesh(in_, new THREE.CylinderGeometry(.018, .018, .02, 14), alloy(), x, belt - .125, rear + .02).rotation.x = Math.PI / 2;
  const low = Math.max(sill + .2, belt - .42);
  box(in_, .24, belt - .16 - low, .08, trim(), 0, (belt - .16 + low) / 2, rear + .01);
  box(in_, .24, .1, .62, trim(), 0, low - .03, rear + .34); rod(in_, V(.02, low + .02, rear + .28), V(.02, low + .17, rear + .30), .011, alloy()); ball(in_, .03, leather(), .02, low + .19, rear + .30, 1, 1.15, 1);
  rod(in_, V(-.06, low + .02, rear + .5), V(-.06, low + .08, rear + .36), .016, leather());
  // wheel and column, the two stalks behind it
  const spin = wheel(in_, d[4] * 1.02, dx, wy, wz, -.45, 3);
  rod(in_, V(dx, wy - .04, wz - .08), V(dx, belt - .12, rear - .01), .035, trim());
  for (const s of [1, -1]) rod(in_, V(dx + s * .05, wy - .035, wz - .06), V(dx + s * .17, wy - .02, wz - .045), .009, rubber(), .012);
  // doors inside: panel, armrest, handle, sill
  const za = rear - .1, zb = zs + .42;
  for (const s of [1, -1]) {
    box(in_, .03, belt - sill - .1, zb - za, trim(), s * hw * .92, (belt + sill + .08) / 2, (za + zb) / 2);
    box(in_, .075, .045, (zb - za) * .62, leather(), s * (hw * .92 - .045), belt - .22, (za + zb) / 2 + .06);
    rod(in_, V(s * (hw * .92 - .025), belt - .12, za + .28), V(s * (hw * .92 - .025), belt - .12, za + .42), .012, alloy());
    rod(in_, V(s * wb * .985, belt - .012, front + .05), V(s * wb * .985, belt - .012, zb), .022, soft());
    if (big) continue;
    // windscreen pillar lining, and the stalk and glass of the outside mirror
    rod(in_, V(s * (wb - .022), belt - .03, -ua + .015), V(s * (lerp(wb, wt, .97) - .03), lerp(belt, roof - .05, .97), -lerp(ua, ub, .97) + .02), .034, paint, .03);
    rod(in_, V(s * wb * .97, belt - .02, -(ua - .2)), V(s * (hw + .03), belt + .05, -(ua - .22)), .028, trim());
    box(in_, .14, .095, .006, mat('#8fa9bd', .08), s * (hw + .075), belt + .072, -(ua - .22) + .05);
    rod(in_, V(s * (wt - .03), roof - .085, -ub + .02), V(s * (wt - .03), roof - .085, -uc), .026, mat('#4a4844', .95));
  }
  if (!big) {                                   // headlining, visors and the mirror at the top of the windscreen
    const sky = mat('#6a665f', .97);
    box(in_, wt * 2 - .03, .014, .045, sky, 0, roof - .035, -ub - .02);
    box(in_, wt * 1.96, .012, Math.max(.1, ub - uc - .16), sky, 0, roof - .022, -(ub + uc) / 2 + .08);
    rod(in_, V(0, roof - .05, -ub - .02), V(0, roof - .085, -ub - .01), .007, rubber());
    box(in_, .15, .044, .022, rubber(), 0, roof - .1, -ub - .01, 0, -.3); box(in_, .138, .034, .002, mat('#52636f', .06), -.004, roof - .1, -ub + .002, 0, -.3);
  }
  // seats and floor; pedals where the feet are
  box(in_, .46, .1, .46, soft(), dx, sill + .22, zs - .04); box(in_, .46, .1, .46, soft(), -dx, sill + .22, zs - .04);
  box(in_, wb * 1.84, .02, zb - front - .1, rubber(), 0, sill + .07, (zb + front) / 2);
  // closed all round: the shell of the car itself seen from inside
  // (the geometry is the fleet's own: the lining is added after bake(), which would merge and dispose it)
  const lining = fleetLining(t.g[0], { x: hw, z0: -o.doors.at(-1), z1: -o.doors.at(-2), top: roof - .065 }, belt);
  const f = figure(), pedals = new THREE.Group(); in_.add(pedals);
  return { root, body, spin, clock, pedals, f, lining, in: in_ };
}

export function carCockpit(t) {
  const c = car(t), d = t.drv, arms = [makeArm(c.in, -1, 'bar'), makeArm(c.in, 1, 'bar')], legs = [makeLeg(c.in, -1), makeLeg(c.in, 1)];
  ball(c.in, .17, sleeveMaterial(CLOTH), d[0], t.view[1] - .5, d[3] + .16, 1.05, 1.15, .6); ball(c.in, .14, sleeveMaterial(JEANS), d[0], t.view[1] - .68, d[3] + .08, 1.25, .7, 1);
  bake(c.in); c.in.add(c.lining);
  const sh = V(), hand = V(), axis = V(), back = V(0, .5, 1), hip = V(), foot = V();
  let built = false;
  return Object.assign(c, {
    update(v, s, busy) {
      riding(v, c.f, 1); c.lining.userData.missing.value = v.missing || 0;
      const f = c.f, turn = clamp((v.steer || 0) * 3.4, -.75, .75);
      c.spin.rotation.z = (v.steer || 0) * 3.4;
      for (const k of [-1, 1]) {
        const i = k < 0 ? 0 : 1, a = (k > 0 ? .30 : Math.PI - .30) + turn, F0 = k < 0 ? F.fL : F.fR;
        arms[i].group.visible = !(busy === k);
        hand.set(f[k < 0 ? F.hL : F.hR], f[k < 0 ? F.hL + 1 : F.hR + 1], f[k < 0 ? F.hL + 2 : F.hR + 2] - .03);
        axis.set(-Math.sin(a), Math.cos(a) * .9, -Math.cos(a) * .435);
        sh.set(d[0] + k * .2, t.view[1] - .38, t.view[2] + .1);
        arms[i].hold(sh, hand, axis, back);
        hip.set(f[F.x] + k * .095, f[F.y] - .06, f[F.z]); foot.set(f[F0], f[F0 + 1], f[F0 + 2]); legs[i].to(hip, foot, .35);
        if (!built) { box(c.pedals, .07, .11, .016, alloy(), foot.x, foot.y - .06, foot.z - .13, -.5); }
      }
      built = true;
    },
  });
}

// ---------------------------------------------------------------- downloaded models: they have their own interior
// Only the driver's arms and legs and a live instrument panel are added, placed from the model's own wheel and screens.
export function modelCockpit(t, cab) {
  const root = new THREE.Group(), [ex, ey, ez] = cab.eye, W = cab.wheel;
  const { dials: d, nav: n } = cab.panels, housing = p => box(root, p.w + .016, p.h + .016, p.deep, trim(), p.x, p.y, p.z - p.deep / 2 - .002);
  housing(d); if (n) housing(n);
  const nav = n && navigator(root, n), clock = dial(root, d.w, d.h, d.x, d.y, d.z, 0, Math.max(120, Math.round(t.max * 3.6 / 20) * 20), 'car');
  const arms = [makeArm(root, -1, 'bar'), makeArm(root, 1, 'bar')], legs = [makeLeg(root, -1), makeLeg(root, 1)];
  const up = V(0, W.axis.z, -W.axis.y), sh = V(), hand = V(), axis = V(), back = V(0, .5, 1), hip = V(), foot = V();
  return {
    root, clock, nav,
    update(v, s, busy) {
      // hands a little below the spokes, going round with the wheel as far as arms can, so that the road stays clear
      const turn = clamp((v.steer || 0) * 3.4, -.6, .6);
      for (const k of [-1, 1]) {
        const i = k < 0 ? 0 : 1, a = (k > 0 ? -.12 : Math.PI + .12) + turn, c = Math.cos(a), n = Math.sin(a);
        arms[i].group.visible = !(busy === k);
        hand.set(W.at.x + W.r * c, W.at.y + W.r * n * up.y, W.at.z + W.r * n * up.z + .015);
        axis.set(-n, c * up.y, c * up.z);
        sh.set(ex + k * .2, ey - .4, ez + .1);
        arms[i].hold(sh, hand, axis, back);
        hip.set(ex + k * .095, (cab.seat ?? ey - .74) + .09, ez - .1); { const y = (cab.floor ?? .2) + .07, far = Math.sqrt(Math.max(.2, .66 - (hip.y - y) ** 2)); foot.set(ex + k * .12, y, Math.max(Math.min(W.at.z - .3, hip.z - far), (cab.nose ?? -9) + .2)); }      // far enough not to have the knees in front of the wheel
        legs[i].to(hip, foot, .35);
      }
    },
  };
}

// ---------------------------------------------------------------- two wheels
// hands: half width, height, z; z of the steering axis (the numbers of lib/riders.js)
const BARS = { bike: [.28, 1.05, -.31, -.45, 1.03, -.33], cargo: [.28, 1.05, -.31, -.45, 1.03, -.33], ebike: [.28, 1.05, -.31, -.45, 1.03, -.33], scooter: [.30, 1.06, -.36, -.52, 1.04, -.4], moto: [.32, 1.04, -.38, -.55, 1.02, -.42], kick: [.22, 1.17, -.31, -.44, 1.15, -.325] };
// `eyes`: for a downloaded model, which has its own handlebar: only the rider's arms and legs are drawn
export function twoCockpit(t, eyes) {
  const q = BARS[t.n], root = new THREE.Group(), steer = new THREE.Group(), turned = new THREE.Group(); root.add(steer); steer.position.z = q[3]; steer.add(turned); turned.position.z = -q[3];
  const [hx, , , , by, bz] = q, motor = t.n === 'scooter' || t.n === 'moto', pedal = t.kind === 'bike' && t.n !== 'kick';
  let clock = null;
  if (!eyes) {
  rod(turned, V(-hx - .045, by, bz), V(hx + .045, by, bz), .0125, alloy());
  for (const s of [-1, 1]) {
    rod(turned, V(s * (hx - .058), by, bz), V(s * (hx + .052), by, bz), .0205, rubber());
    ball(turned, .0225, alloy(), s * (hx + .058), by, bz, .5, 1, 1);
    box(turned, .035, .034, .042, trim(), s * (hx - .085), by, bz);
    rod(turned, V(s * (hx - .085), by - .008, bz - .025), V(s * (hx - .045), by - .022, bz - .072), .0065, alloy()); rod(turned, V(s * (hx - .045), by - .022, bz - .072), V(s * (hx + .035), by - .03, bz - .072), .0065, alloy(), .005);
    rod(turned, V(s * (hx - .085), by - .012, bz - .02), V(s * .02, by - .14, bz - .09), .0035, rubber());      // cables
  }
  box(turned, .07, .038, .05, trim(), 0, by, bz);
  if (motor) {
    box(turned, .15, .09, .04, trim(), 0, by + .012, bz - .09, -.75);
    clock = dial(turned, .128, .084, 0, by + .029, bz - .072, -.75, t.n === 'moto' ? 180 : 100, 'two');
    for (const s of [-1, 1]) box(turned, .02, .012, .02, mat(s < 0 ? '#c8a040' : '#b04a3a', .5), s * (hx - .085), by + .022, bz);
  } else if (t.n === 'ebike' || t.n === 'kick') {
    box(turned, .08, .018, .055, trim(), 0, by + .03, bz, -.25);
    clock = dial(turned, .066, .045, 0, by + .041, bz + .002, -1.35, t.n === 'kick' ? 30 : 50, 'two');
  } else { ball(turned, .028, mat('#c9ccd0', .25), -hx * .5, by + .028, bz, 1, .7, 1); }
  }
  const arms = [makeArm(root, -1, 'bar'), makeArm(root, 1, 'bar')], legs = [makeLeg(root, -1), makeLeg(root, 1)];
  const chest = ball(root, .16, sleeveMaterial(CLOTH), 0, 0, 0, 1.05, 1.15, .62), seat = ball(root, .13, sleeveMaterial(JEANS), 0, 0, 0, 1.15, .8, 1.1);
  bake(turned);
  const f = figure(), eye = V(...(eyes || t.view));
  const sh = V(), hand = V(), axis = V(), back = V(0, 1, .35), hip = V(), foot = V(), head = V().copy(eye), undo = new THREE.Quaternion();
  return {
    root, clock, f,
    // cam: where the eyes are, in the same space as root.position. In a wheelie or a jump the body follows them, not the frame.
    update(v, s, busy, cam) {
      const st = v.steer || 0; steer.rotation.y = st; riding(v, f, 1);
      if (cam && (v.wheelie || v.hop)) head.copy(cam).sub(root.position).applyQuaternion(undo.copy(root.quaternion).invert()); else head.copy(eye);
      for (const k of [-1, 1]) {
        const i = k < 0 ? 0 : 1, H = k < 0 ? F.hL : F.hR, F0 = k < 0 ? F.fL : F.fR;
        arms[i].group.visible = !(busy === k);
        hand.set(f[H], f[H + 1] - (eyes ? .02 : .02 + q[1] - .02 - by), f[H + 2]); axis.set(Math.cos(st), 0, -Math.sin(st));
        sh.set(head.x + k * .19, head.y - .27, head.z + .07);
        arms[i].hold(sh, hand, axis, back);
        hip.set(f[F.x] + k * .095, f[F.y] - .06, f[F.z]); foot.set(f[F0], f[F0 + 1], f[F0 + 2]); legs[i].to(hip, foot, pedal ? f[k < 0 ? F.aL : F.aR] : 0);
      }
      chest.position.set(f[F.x], Math.min(head.y - .5, f[F.y] + .3), head.z + .14); seat.position.set(f[F.x], f[F.y] - .03, f[F.z] + .03);
    },
  };
}

// ---------------------------------------------------------------- the cab of a bus or tram. D: M[section].driver
export function transitCockpit(D) {
  const root = new THREE.Group(), x = D.x, tram = D.tram, wz = D.wz, wy = D.wy;
  const eye = V(x, D.y + .70, D.z - .02), panel = wz - .2;
  // the desk: top, face, side console with buttons, the instruments
  box(root, 1.02, .04, .34, mat('#52565e', .9), x + .06, wy - .13, panel - .1, .18);
  box(root, 1.02, .2, .05, mat('#3c4047', .85), x + .06, wy - .25, panel + .05);
  rod(root, V(x - .45, wy - .12, panel + .065), V(x + .57, wy - .12, panel + .065), .022, trim());
  box(root, .24, .09, .08, trim(), x, wy - .075, panel - .05, -.5);
  const clock = dial(root, .22, .09, x, wy - .058, panel - .006, -.5, 90, 'car');
  box(root, .26, .05, .5, trim(), x - .46, wy - .2, D.z - .28);
  for (let i = 0; i < 9; i++) box(root, .032, .012, .032, mat(['#c0392b', '#d8a72c', '#3d8f5a', '#3b6ea5', '#d9d6ce'][i % 5], .5), x - .52 + (i % 3) * .055, wy - .17, D.z - .44 + Math.floor(i / 3) * .065);
  for (let i = 0; i < 4; i++) box(root, .05, .012, .022, mat(i ? '#d9d6ce' : '#c0392b', .5), x + .2 + i * .065, wy - .1, panel - .04, .18);
  box(root, .17, .11, .012, mat('#10202a', .25), x + .5, wy - .05, panel - .08, -.3, -.3);                // route display
  box(root, .13, .006, .002, mat('#e9b872', .5), x + .498, wy - .03, panel - .065, -.3, -.3);
  let spin = null, lever = null;
  if (tram) {
    lever = new THREE.Group(); lever.position.set(x + .24, wy, wz - .02); root.add(lever);
    rod(lever, V(0, 0, 0), V(0, .09, .02), .014, alloy()); rod(lever, V(-.035, .1, .022), V(.035, .1, .022), .02, leather());
    box(root, .09, .12, .2, mat('#3c4047', .85), x + .24, wy - .05, wz - .02);
    rod(root, V(x - .29, wy + .08, wz), V(x - .19, wy + .08, wz), .022, leather()); box(root, .13, .12, .1, mat('#3c4047', .85), x - .24, wy + .0, wz - .01);
  } else {
    spin = wheel(root, D.r * 1.03, x, wy + .012, wz, -1.07, 3);
    rod(root, V(x, wy - .03, wz), V(x, wy - .26, wz - .16), .045, trim());
  }
  if (lever) bake(lever);
  const arms = [makeArm(root, -1, 'bar'), makeArm(root, 1, 'bar')], legs = [makeLeg(root, -1), makeLeg(root, 1)];
  ball(root, .17, sleeveMaterial(CLOTH), x, eye.y - .5, D.z + .15, 1.05, 1.15, .6); ball(root, .14, sleeveMaterial(JEANS), x, D.y - .02, D.z + .06, 1.2, .7, 1);
  bake(root);
  const sh = V(), hand = V(), axis = V(), back = V(0, 1, .5), hip = V(), foot = V();
  return {
    root, clock, eye,
    update(steer, busy, throttle) {
      const turn = clamp(steer * 2.6, -.8, .8);
      if (spin) spin.rotation.z = steer * 2.6;
      if (lever) lever.rotation.x = -throttle * .28;
      for (const k of [-1, 1]) {
        const i = k < 0 ? 0 : 1, a = (k > 0 ? .25 : Math.PI - .25) + turn;
        arms[i].group.visible = !(busy === k);
        if (tram) { if (k < 0) hand.set(x - .24, wy + .08, wz); else hand.set(x + .24, wy + .1, wz - throttle * .028); axis.set(1, 0, 0); }
        else { hand.set(x + Math.cos(a) * D.r, wy + Math.sin(a) * D.r * .48 + .012, wz - Math.sin(a) * D.r * .88); axis.set(-Math.sin(a), Math.cos(a) * .48, -Math.cos(a) * .88); }
        sh.set(x + k * .2, eye.y - .3, D.z + .12); arms[i].hold(sh, hand, axis, back);
        hip.set(x + k * .1, D.y - .02, D.z); foot.set(x + k * .13, D.y - .46, D.z - .46); legs[i].to(hip, foot, .25);
      }
    },
  };
}
