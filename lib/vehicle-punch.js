// Fists against vehicles. Where exactly the fist lands is found on the vehicle's own model (lib/vehicles.js), so a window,
// a lamp and a panel are told apart; every blow leaves a mark at that spot, pushes the panel in a little (tapVehicle,
// never enough to set a car alight), cracks and then breaks glass and lamps, and gets an answer: an alarm from an empty
// car, horn and brakes from a driver (who gets out after a few), a motorbike or bicycle falling over.
import * as THREE from 'three';
import { LOST, ON, TYPES } from './vehicles.js';
import { tapVehicle } from './vehicle-damage.js';
import { unhorse } from './rider-punch.js';
import { goreShare } from './gore.js';

const R = Math.random, KINDS = ['dent', 'crack', 'hole', 'blood'], CAP = 40;
const now = () => performance.now() * .001;
const PEOPLE = new Set([9, 10, 13, 20, 21]);                 // parts of the drawn driver: not the vehicle
const M = new THREE.Matrix4(), inv = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), P = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), o = new THREE.Vector3(), d = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), spin = new THREE.Quaternion();
const sq = x => x * x, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the vehicle behind a mover (transit sections have no model in the fleet: their flat sides are the box itself)
export const vehicleOf = (ctx, m) => m.ref === 'player' ? ctx.traffic?.driving?.v : m.ref;

// matrix of the drawn vehicle, as in Fleet.put
function frame(ctx, m, v, out) {
  const two = v?.t?.two, roll = (v?.rollS || 0) + (two || v?.slot ? v?.roll || 0 : 0);
  E.set(v?.t ? v.pitch || 0 : 0, m.yaw, roll);
  return out.compose(P.set(m.x, (v?.y || 0) + (ctx.geo.vfloor?.(v || m, m.x, m.z) || 0), m.z), Q.setFromEuler(E), S);
}

// Ray (flat coordinates) against the model of a traffic or parked vehicle: { t, part, p: [..], n: [..] } in its frame, or null
export function castVehicle(ctx, m, v, eye, dir, far, skipGlass = false) {
  inv.copy(frame(ctx, m, v, M)).invert(); o.copy(eye).applyMatrix4(inv); d.copy(dir).transformDirection(inv);
  const g = TYPES[v.type].g[0], A = g.attributes.position.array, C = g.attributes.aCol.array, I = g.index?.array, n = I ? I.length : A.length / 3, missing = v.missing || 0;
  let best = far, hit = null;
  for (let i = 0; i < n; i += 3) {
    const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, c = I ? I[i + 2] : i + 2, part = Math.round(C[a * 4 + 3]);
    if (skipGlass && (part === 2 || part === 16)) continue;
    if (PEOPLE.has(part) || part === 11 && !v.taxi || part === 12 && !v.box || part === 22 && missing & LOST.BUMPF || part === 23 && missing & LOST.BUMPR) continue;
    const ax = A[a * 3], ay = A[a * 3 + 1], az = A[a * 3 + 2], ux = A[b * 3] - ax, uy = A[b * 3 + 1] - ay, uz = A[b * 3 + 2] - az, vx = A[c * 3] - ax, vy = A[c * 3 + 1] - ay, vz = A[c * 3 + 2] - az;
    const px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx, det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-10) continue;
    const tx = o.x - ax, ty = o.y - ay, tz = o.z - az, s = (tx * px + ty * py + tz * pz) / det; if (s < 0 || s > 1) continue;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, w = (d.x * qx + d.y * qy + d.z * qz) / det; if (w < 0 || s + w > 1) continue;
    const t = (vx * qx + vy * qy + vz * qz) / det; if (t <= 0 || t >= best) continue;
    best = t; N.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize(); if (N.dot(d) > 0) N.negate();
    hit = { t, part, p: [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t], n: N.toArray() };
  }
  return hit;
}

// ---- the marks, painted once
function picture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), rnd = (a, b) => a + R() * (b - a);
  const line = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
  if (kind === 'blood') {
    g.fillStyle = 'rgba(95,4,8,.9)'; g.beginPath(); g.ellipse(64, 64, 22, 17, .2, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 34; i++) { const a = R() * Math.PI * 2, r = rnd(13, 61), size = rnd(1.5, 6); g.beginPath(); g.ellipse(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, size, size * rnd(.4, 1.8), a, 0, Math.PI * 2); g.fill(); }
  } else if (kind === 'dent') {                                       // shadow in the upper half of the hollow, light on its lower lip
    const blob = (y, r, col, a) => { const f = g.createRadialGradient(64, y, 0, 64, y, r); f.addColorStop(0, `rgba(${col},${a})`); f.addColorStop(1, `rgba(${col},0)`); g.fillStyle = f; g.fillRect(0, 0, 128, 128); };
    blob(52, 50, '0,0,0', .72); blob(88, 30, '255,255,255', .5); blob(60, 22, '0,0,0', .45);
    for (let i = 0; i < 7; i++) { const x = rnd(38, 90), y = rnd(40, 88), a = rnd(-.5, .5); line([[x, y], [x + Math.cos(a) * rnd(8, 26), y + Math.sin(a) * rnd(8, 26)]], rnd(.6, 1.4), `rgba(215,215,210,${rnd(.35, .8)})`); }
  } else {
    if (kind === 'hole') { g.fillStyle = 'rgba(8,9,10,.93)'; g.beginPath(); for (let i = 0; i < 13; i++) { const a = i / 13 * 6.2832, r = rnd(20, 40); g[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.closePath(); g.fill(); line([[64, 24], [70, 40]], 2, 'rgba(230,240,242,.7)'); }
    const rays = 13, ends = [];
    for (let i = 0; i < rays; i++) { let a = i / rays * 6.2832 + rnd(-.2, .2), r = kind === 'hole' ? 26 : 2; const pts = []; const R1 = rnd(38, 63); while (r < R1) { pts.push([64 + Math.cos(a) * r, 64 + Math.sin(a) * r]); r += rnd(8, 16); a += rnd(-.12, .12); } line(pts, rnd(.9, 1.9), 'rgba(232,242,245,.92)'); ends.push(pts); }
    for (const k of [1, 2, 3]) for (let i = 0; i < rays; i++) { const p = ends[i][k], q = ends[(i + 1) % rays][k]; if (p && q && R() < .7) line([p, q], 1, 'rgba(232,242,245,.7)'); }
    const f = g.createRadialGradient(64, 64, 0, 64, 64, kind === 'hole' ? 50 : 16); f.addColorStop(0, 'rgba(240,248,250,.55)'); f.addColorStop(1, 'rgba(240,248,250,0)'); if (kind !== 'hole') { g.fillStyle = f; g.fillRect(0, 0, 128, 128); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createVehiclePunch(ctx) {
  const list = [], alarms = new Set(), stats = { punches: 0, dents: 0, cracks: 0, broken: 0, alarms: 0, stops: 0, ejected: 0, felled: 0, last: null };
  const meshes = Object.fromEntries(KINDS.map(k => {
    const mat = new THREE.MeshLambertMaterial({ map: picture(k), transparent: true, depthWrite: false, side: k === 'blood' ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 2, 2), mat, CAP); m.count = 0; m.visible = false; m.frustumCulled = false; m.renderOrder = 3; m.userData.noPunch = true; ctx.scene.add(m); return [k, m];
  }));

  // a mark at a spot of the vehicle's own frame; one mark per window or lamp, which grows worse
  function mark(m, v, rec, kind, at, n, size, key) {
    let k = key ? list.find(q => q.rec === rec && q.key === key) : null;
    if (!k) { k = { rec, key, turn: R() * 6.2832 }; list.push(k); if (list.length > CAP * 2) list.shift(); }
    Object.assign(k, { m, v, kind, at, n, size: size * (.9 + R() * .2) });
  }
  // the bodywork moves in as it is bent (lib/vehicles.js, dentF / dentS): the mark goes with it
  function bent(v, p, out) {
    out.set(p[0], p[1], p[2]); const D = v?.panels, O = v?.dents; if (!D || v.t.two) return out;
    const i = p[2] < 0 ? 0 : 1, j = p[0] < 0 ? 2 : 3, low = sm(.12, .5, p[1]) * (1 - .7 * sm(.95, 1.6, p[1]));
    out.z -= Math.sign(p[2]) * D[i] * (.2 + .8 * Math.exp(-sq((p[0] - O[i]) / (.45 + .55 * D[i])))) * sm(.45, 1.7, Math.abs(p[2])) * .4 * low;
    out.x -= Math.sign(p[0]) * D[j] * Math.exp(-sq((p[2] - O[j]) / (.45 + .85 * D[j]))) * sm(.2, .7, Math.abs(p[0])) * .3 * low;
    return out;
  }

  const beep = (v, m) => ctx.audio?.play?.(v.t?.kind === 'van' ? 'hornCar2' : 'hornCar', .55, { x: m.x, z: m.z }, { by: v });
  function alarm(m, v) { if (v.burnt || v.t?.two) return; if (!(v.alarm > now())) stats.alarms++; v.alarm = now() + 6; alarms.add(v); v.alarmAt ||= 0; v.alarmMover = m; }
  function debris(p, n) { ctx.fx?.shards?.(p.x, p.y, p.z, 0, 0, n); ctx.audio?.play?.('glass', .7, { x: p.x, z: p.z }); stats.broken++; }

  // somebody at the wheel: brakes and horn; after the fourth blow they get out to have it out
  function protest(m, v, rec) {
    const T = ctx.traffic, you = ctx.player;
    if (now() > (rec.horn || 0)) { rec.horn = now() + .8; ctx.bus.emit('horn', { x: m.x, z: m.z, by: v }); }
    if (!T?.cars.includes(v)) return;
    T.knock(v, v.vx * .25, v.vz * .25, 0); stats.stops++;
    if (rec.n < 4) return;
    const side = -(v.hw + .85); v.driver = false; v.flags &= ~ON.DRIVER; v.lost = true; stats.ejected++;
    ctx.bus.emit('eject', { v, x: v.x + Math.cos(v.yaw) * side, z: v.z - Math.sin(v.yaw) * side, yaw: v.yaw + Math.PI / 2, vx: 0, vz: 0, from: [you.x, you.z], angry: true });
  }
  // a two-wheeler goes over, away from the blow
  function fell(v) {
    const T = ctx.traffic, you = ctx.player;
    if (v.driver !== false && v.flags & ON.DRIVER && !v.slot) { unhorse(ctx, v); stats.felled++; return v; }
    if (v.slot) { if (v.gone) return v; v = T.wake(v); }
    if (v.roll2) return v;                                    // already down
    const dx = v.x - you.x, dz = v.z - you.z, l = Math.hypot(dx, dz) || 1, right = dx / l * Math.cos(v.yaw) - dz / l * Math.sin(v.yaw);
    T.knock(v, dx / l * .9, dz / l * .9, (R() - .5) * .8); v.roll2 = right > 0 ? -1 : 1; v.lay = 0; v.down = false; v.free = true; v.lost = true; stats.felled++;
    return v;
  }

  // hit = what lib/punch-hit.js found: { m, v, part, p, n, x, y, z }
  function punch(hit) {
    let { m, v } = hit; if (v.t) v.hw ??= v.t.hw, v.hl ??= v.t.hl;      // a parked place knows only its type
    const two = m.kind === 'moto' || m.kind === 'bike';
    const rec = v.punch ||= { n: 0, hits: {} }; rec.n++; stats.punches++;
    const pane = hit.part === 2 || hit.part === 16, lamp = hit.part === 3 || hit.part === 4 || hit.part === 7 || hit.part === 8;
    const rear = hit.p[2] > 0, side = hit.p[0] < 0 ? 0 : 1, zone = Math.abs(hit.n[2]) > Math.abs(hit.n[0]) ? (rear ? 'rear' : 'front') : (side ? 'right' : 'left') + (pane ? Math.floor(hit.p[2] / 1.1) : '');
    stats.last = { vehicle: v.t?.n || m.kind, part: pane ? 'glass' : lamp ? 'lamp' : 'panel', zone, n: rec.n };
    if (pane || lamp) {
      const key = (pane ? 'w-' : 'l-') + zone, k = rec.hits[key] = (rec.hits[key] || 0) + 1;
      if (pane) { mark(m, v, rec, k > 2 ? 'hole' : 'crack', hit.p, hit.n, [.24, .42, .6][Math.min(2, k - 1)], key); if (k === 3) debris(hit, 34); else stats.cracks++; }
      else {
        mark(m, v, rec, k > 1 ? 'hole' : 'crack', hit.p, hit.n, k > 1 ? .2 : .16, key); stats.cracks++;
        if (k === 2) { debris(hit, 10); if (v.t && !v.t.two) v.missing = (v.missing || 0) | (rear ? side ? 2048 : 1024 : side ? 512 : 256); }     // the lamp goes dark (lib/vehicle-damage.js)
      }
    } else { mark(m, v, rec, 'dent', hit.p, hit.n, (two ? .14 : .24) * (hit.shove ? 1.5 : 1)); stats.dents++; }
    if (v.t) { tapVehicle(v, hit.x, hit.z); if (hit.shove) tapVehicle(v, hit.x, hit.z); }      // a push kick shoves twice as hard
    else { v.dented = (v.dented || 0) + 1; ctx.transit?.dent?.(v, hit.x, hit.z, hit.shove ? 9 : 4.5, hit.y); }      // buses and trams bend too
    const manned = !v.burnt && (v.t ? !v.slot && v.driver !== false && !!(v.flags & ON.DRIVER) : !v.abandoned && !v.dead);
    if (two && v.t) { const w = fell(v); if (w !== v) rekey(v, w); }
    else if (manned && v.t) protest(m, v, rec);
    else if (manned) { if (now() > (rec.horn || 0)) { rec.horn = now() + 1.2; ctx.bus.emit('horn', { x: m.x, z: m.z, by: v }); } }
    else if (v.t) alarm(m, v);
  }
  // A bullet leaves a localized hole without treating it as repeated punches or ejecting the driver.
  function shot(hit) {
    const { m, v } = hit; const rec = v.punch ||= { n: 0, hits: {} };
    const glass = hit.part === 2 || hit.part === 16;
    const key = glass ? `bullet-window-${Math.round(hit.p[0] * 4)}-${Math.round(hit.p[2] * 2)}` : null;
    mark(m, v, rec, glass ? 'hole' : 'dent', hit.p, hit.n, glass ? .22 : .09, key);
    if (glass) debris(hit, 12); else stats.dents++;
  }
  // Stains are in the vehicle's local frame, so they travel with its seats and windows.
  function blood(m, v, hit, passenger) {
    if (!goreShare()) return;
    const rec = v.punch ||= { n: 0, hits: {} }, t = v.t, x = (passenger ? -1 : 1) * (t.drv?.[0] || 0), y = (t.eye?.[1] || 1.4) - .68, z = (t.eye?.[2] || 0) + .03;
    mark(m, v, rec, 'blood', [x, y + .02, z], [0, 1, 0], .48);
    mark(m, v, rec, 'blood', [x + .12, y + .03, z - .19], [0, 1, 0], .32);
    if (hit) mark(m, v, rec, 'blood', [hit.p[0] * .985, hit.p[1], hit.p[2] * .985], hit.n, .47);
  }
  // spatter on the side of a car within two metres of a blow at (x, y, z) going towards (dx, dz)
  const beside = [];
  function splash(x, y, z, dx, dz) {
    if (!goreShare()) return;
    for (const m of ctx.movers.near(x, z, 4.5, beside)) {
      if (m.kind === 'ped' || m.kind === 'bus' || m.kind === 'tram' || (m.x - x) * dx + (m.z - z) * dz <= 0) continue;
      const v = vehicleOf(ctx, m); if (!v?.t || v.t.two) continue;
      const c = Math.cos(m.yaw), s = Math.sin(m.yaw), lx = c * (x - m.x) - s * (z - m.z), lz = s * (x - m.x) + c * (z - m.z);
      if (Math.hypot(Math.max(0, Math.abs(lx) - m.hw), Math.max(0, Math.abs(lz) - m.hl)) > 2) continue;
      const side = Math.abs(lx) - m.hw > Math.abs(lz) - m.hl, at = Math.max(.35, Math.min(1.1, y - (ctx.geo.vfloor?.(v, m.x, m.z) || 0)));
      const p = side ? [Math.sign(lx) * m.hw * .99, at, Math.max(-m.hl * .9, Math.min(m.hl * .9, lz))] : [Math.max(-m.hw * .9, Math.min(m.hw * .9, lx)), at, Math.sign(lz) * m.hl * .99];
      mark(m, v, v.punch ||= { n: 0, hits: {} }, 'blood', p, side ? [Math.sign(lx), 0, 0] : [0, 0, Math.sign(lz)], .4);
      return;
    }
  }
  // a parked vehicle became a moving one (layers/traffic.js): its marks and dents go along
  function rekey(a, b) {
    for (const k of ['panels', 'dents', 'dmg', 'missing', 'punch', 'punctured', 'alarm', 'alarmAt']) if (a[k] !== undefined) b[k] = a[k];
    for (const k of list) if (k.v === a) { k.v = b; k.m = b.m; }
    if (alarms.delete(a)) { b.alarmMover = b.m; alarms.add(b); }
  }

  // called by the traffic layer after it has moved and drawn the fleet
  function update() {
    const t = now();
    if (alarms.size) for (const v of alarms) {
      if (t > v.alarm || v.burnt || v.dead) { alarms.delete(v); v.alarm = 0; v.flags &= ~(ON.LEFT | ON.RIGHT); continue; }
      v.flags = (v.flags & ~(ON.LEFT | ON.RIGHT)) | ((t * 2.2) % 1 < .5 ? ON.LEFT | ON.RIGHT : 0);
      if (t > (v.alarmAt || 0)) { v.alarmAt = t + .55; v.alarmN = (v.alarmN || 0) + 1; beep(v, v.alarmMover); }
    }
    for (let i = 0; i < KINDS.length; i++) meshes[KINDS[i]].count = 0;
    const cam = ctx.camera.position;
    for (let i = list.length - 1; i >= 0; i--) {
      const q = list[i], { m, v } = q;
      if (v.punch !== q.rec || v.dead || v.burnt || q.kind === 'blood' && !goreShare()) { list.splice(i, 1); continue; }      // repaired, gone or burnt out
      if (!ctx.movers.all.has(m) || v.hid || v.gone || Math.hypot(m.x - cam.x, m.z - cam.z) > 70) continue;
      const mesh = meshes[q.kind]; if (mesh.count >= CAP) continue;
      frame(ctx, m, v, M); bent(v, q.at, o); d.fromArray(q.n); o.addScaledVector(d, .012);
      Q.setFromUnitVectors(Z, d); if (q.kind !== 'dent') Q.multiply(spin.setFromAxisAngle(Z, q.turn));
      mesh.setMatrixAt(mesh.count++, M.multiply(inv.compose(o, Q, N.setScalar(q.size))));
    }
    for (let i = 0; i < KINDS.length; i++) { const mesh = meshes[KINDS[i]]; mesh.visible = mesh.count > 0; if (mesh.visible) mesh.instanceMatrix.needsUpdate = true; }
  }
  return ctx.vehiclePunch = { punch, shot, blood, splash, update, rekey, stats, marks: list, alarms };
}
