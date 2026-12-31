// RideBolo bike sharing: stations around the city, reachable bikes, rental from the dock and return at any station.
// Besides the docks, a stable set of e-bikes is parked around the neighbourhoods with a partly flat battery.
import * as THREE from 'three';
import { T, TYPES } from '../lib/vehicles.js';
import { RIDEBIKE, propMaterial } from '../lib/props-geo.js';
import { atlas } from '../lib/props-art.js';
import { getTracks } from '../lib/tracks.js';
import { clear as clearBox } from '../lib/unstick.js';
import { propData } from '../lib/props-data.js';
import { merge } from '../lib/merge.js';
import { deferBoot } from '../lib/prewarm.js';
import { Fallers, part } from '../lib/fallers.js';
const BRAND = '#d81f3a', FACING = 0;      // FACING: the way the drawn bicycle points, from the station's own
// Scattered e-bikes away from the docks: neighbourhood name, centre x/z, how many and the radius searched.
const ZONES = [
  ['Piazza Maggiore', 110, -40, 3, 95], ['Via Indipendenza', -10, -360, 2, 90], ['Via Ugo Bassi', -170, -180, 2, 75],
  ['Mercato delle Erbe', -420, -120, 2, 70], ['Via del Pratello', -720, -200, 3, 85], ['Piazza San Francesco', -600, -60, 2, 70],
  ['Piazza Malpighi', -700, 20, 2, 75], ['Saragozza', -800, 330, 2, 85], ['Porta Saragozza', -1040, 380, 2, 85],
  ['Via Sant\'Isaia', -300, 450, 2, 100], ['Università', 570, -400, 3, 85], ['Piazza Verdi', 630, -290, 2, 65],
  ['Porta San Donato', 1020, -520, 2, 85], ['Via Filippo Re', 700, -580, 2, 95], ['Piazza Aldrovandi', 690, 110, 2, 75],
  ['Piazza Santo Stefano', 450, 200, 2, 75], ['Porta San Vitale', 1120, 40, 2, 90], ['Giardini Margherita', 700, 1000, 2, 100],
  ['Porta Santo Stefano', 1010, 990, 2, 95], ['Stazione Centrale', 20, -1230, 2, 105], ['Via Matteotti', -130, -1240, 2, 100],
  ['Bolognina', -330, -1080, 3, 105], ['Lame', -640, -1040, 2, 100], ['Montagnola', 240, -980, 2, 85],
  ['Sant\'Orsola sud', 1050, 420, 2, 100], ['Mazzini', 1050, 650, 2, 110],
];
const ANCHORS = [
  ['Piazza Maggiore', 24, 20, 9], ['Due Torri', 268, -16, 8], ['Piazza Re Enzo', 52, -72, 7], ['Piazza Verdi', 590, -285, 8],
  ['Via Zamboni', 565, -470, 7], ['Teatro Comunale', 642, -330, 7], ['Stazione Centrale', 31, -1295, 8], ['Autostazione', 250, -1108, 9],
  ['Montagnola', 198, -905, 8], ['Porta Galliera', 165, -1080, 7], ['Mercato delle Erbe', -400, -70, 7], ['Via del Pratello', -720, -180, 8],
  ['Saragozza', -760, 330, 7], ['Porta Saragozza', -1050, 380, 7], ['Giardini Margherita', 820, 1220, 9], ['Porta Santo Stefano', 1010, 1000, 7],
  ['Piazza Aldrovandi', 665, 85, 7], ['Piazza Santo Stefano', 440, 190, 8], ['Porta San Vitale', 1120, -30, 7], ['Porta San Donato', 1040, -520, 7],
  ['Via Filippo Re', 655, -560, 7], ['Via Indipendenza', 0, -650, 8], ['Porta Mascarella', 790, -900, 7], ['Bolognina', -300, -1150, 8],
  ['Via Ugo Bassi', -150, -80, 7], ['Piazza Malpighi', -690, -65, 7], ['Piazza San Domenico', 130, 500, 7], ['Piazza San Francesco', -560, -85, 7],
  ['Università', 560, -340, 8], ['Sant\'Orsola', 1090, 1640, 8],
];
const hash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
function totemTexture(name) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 448; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 448); gr.addColorStop(0, '#e42a43'); gr.addColorStop(1, '#a5122a'); g.fillStyle = gr; g.fillRect(0, 0, 256, 448);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 46px Helvetica,Arial,sans-serif'; g.fillText('ride', 100, 70); g.fillStyle = '#ffd7dd'; g.fillText('bolo', 182, 70); g.fillStyle = '#fff';
  g.beginPath(); g.arc(52, 70, 17, 0, Math.PI * 2); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke();
  g.font = '600 16px Helvetica,Arial,sans-serif'; g.fillText('BIKE SHARING · BOLOGNA', 128, 112);
  g.fillRect(28, 132, 200, 2);
  g.font = '700 23px Helvetica,Arial,sans-serif'; const words = name.split(' '), rows = ['']; for (const w of words) { if (g.measureText(rows[rows.length - 1] + w).width > 200) rows.push(''); rows[rows.length - 1] += w + ' '; }
  rows.slice(0, 4).forEach((r, i) => g.fillText(r.trim(), 128, 174 + i * 30));
  g.font = '600 17px Helvetica,Arial,sans-serif'; g.fillStyle = '#ffd7dd'; g.fillText('Prendi una bici qui', 128, 356);
  g.font = '600 13px Helvetica,Arial,sans-serif'; g.fillText('W pedala · E scendi e restituisci', 128, 384);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export async function add(ctx) {
  const { scene, geo } = ctx, tracks = await getTracks(ctx);
  const css = document.createElement('style'); css.textContent = `
#rb-toast { position: fixed; left: 50%; bottom: calc(84px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 4; background: #2b1d16e6; color: #fff8ee; padding: 8px 16px; border-radius: 9px; font-size: 14px; pointer-events: none; max-width: calc(92vw / var(--ui, 1)); text-align: center; box-shadow: 0 2px 12px #2b1d1640; }
#rb-toast[hidden] { display: none; }
#rb-status { position: fixed; right: 14px; top: calc(140px + env(safe-area-inset-top)); z-index: 2; background: #f6ecdd; color: #2b1d16; padding: 9px 13px; border-radius: 9px; font-size: 13px; line-height: 1.4; box-shadow: 0 2px 14px #2b1d1640; pointer-events: none; max-width: 250px; }
#rb-status[hidden] { display: none; } #rb-status b { color: #d81f3a; }
@media (max-width: 640px) { #rb-toast { bottom: calc(140px + env(safe-area-inset-bottom)); } #rb-status { top: calc(70px + env(safe-area-inset-top)); right: 8px; } }`;
  document.head.append(css);
  const toast = document.createElement('div'); toast.id = 'rb-toast'; toast.hidden = true; document.body.append(toast);
  const status = document.createElement('div'); status.id = 'rb-status'; status.hidden = true; document.body.append(status);
  let toastT = 0; const say = msg => { toast.innerHTML = msg; toast.hidden = false; toastT = 4.2; };

  const stations = [];
  const sparse = [];                    // the e-bikes set out away from the docks: { zone, v }
  const isSharedBike = v => v?.type === T.ebike;
  const isParkedBike = v => !!v && !v.dead && !v.burnt && ctx.traffic.dropped.includes(v);
  let rented = null, ready = false;
  const matPost = new THREE.MeshLambertMaterial({ color: '#5b6066' }), matBase = new THREE.MeshLambertMaterial({ color: '#a8a196' }), matTotem = new THREE.MeshLambertMaterial({ color: BRAND });
  const bikeGeo = RIDEBIKE(), bikeMat = propMaterial(ctx.uniforms.uNight, atlas());
  const totemPlane = merge([new THREE.PlaneGeometry(.5, .88).translate(0, 1.34, .075).toNonIndexed(), new THREE.PlaneGeometry(.5, .88).rotateY(Math.PI).translate(0, 1.34, -.075).toNonIndexed()]);
  const frame = new THREE.Color('#b9bec2'), colors = new Float32Array(Math.max(...ANCHORS.map(a => a[3])) * 4);
  for (let i=0;i<colors.length;i+=4) colors.set([1,1,1,0],i);
  bikeGeo.setAttribute('iV',new THREE.InstancedBufferAttribute(colors,4));
  const loc = (st, lx, lz) => { const c = Math.cos(st.yaw), s = Math.sin(st.yaw); return [st.x + lx * c + lz * s, st.z - lx * s + lz * c]; };
  // the docks and the totem snap off like every other pole of the street (lib/fallers.js)
  const fallers = new Fallers(ctx, 12), docks = new Map(), M4 = new THREE.Matrix4(), inv = new THREE.Matrix4();
  function dock(st, post, mesh, k, parts, mass, need) { post.snap = { need }; docks.set(post, { st, mesh, k, parts, mass }); }
  ctx.bus?.on('crash', e => {
    const q = docks.get(e.post); if (!q) return; docks.delete(e.post); e.post.off = true; const { st, mesh, k } = q, many = Array.isArray(mesh); st.group.updateMatrixWorld(true); inv.copy(st.group.matrixWorld).invert();
    const home = inv.clone(), at = new THREE.Matrix4(); if (many) at.copy(mesh[0].matrixWorld); else { mesh.getMatrixAt(k, at); at.premultiply(st.group.matrixWorld); }
    const half = many ? 1.05 : .29, up = new THREE.Matrix4().makeTranslation(0, half, 0); at.multiply(new THREE.Matrix4().makeTranslation(0, -half, 0));
    if (many) for (const o of mesh) o.matrixAutoUpdate = false;
    fallers.drop({ matrix: at }, q.parts, q.mass, e, rec => { M4.fromArray(rec.m).premultiply(home);
      if (!many) { mesh.setMatrixAt(k, M4.multiply(up)); mesh.instanceMatrix.needsUpdate = true; } else { mesh[1].matrix.copy(M4); mesh[0].matrix.copy(M4).multiply(up); for (const o of mesh) o.matrixWorldNeedsUpdate = true; } }, () => ctx.audio?.play?.('crash', .3, { x: e.x, z: e.z }));
    ctx.audio?.play?.('snap', .6, { x: e.x, z: e.z }); ctx.bus.emit('propbreak', { x: e.x, z: e.z, type: 'pole', speed: e.speed });
  });
  function build(st) {
    st.posts = []; st.docked = Array.from({ length: st.cap }, (_, k) => k < st.bikes ? docked(st, k) : null); st.away = [];
    const L = (st.cap - 1) * .72, g = new THREE.Group(); g.position.set(st.x, 0, st.z); g.rotation.y = st.yaw; scene.add(g); st.group = g;
    const base = new THREE.Mesh(new THREE.BoxGeometry(L + 1.0, .05, 1.15), matBase); base.position.y = .025; base.receiveShadow = true; g.add(base);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.09, .58, .14), matPost, st.cap), d = new THREE.Object3D();
    for (let k = 0; k < st.cap; k++) { d.position.set((k - (st.cap - 1) / 2) * .72, .31, -.58); d.updateMatrix(); posts.setMatrixAt(k, d.matrix); const [px, pz] = loc(st, (k - (st.cap - 1) / 2) * .72, -.58); dock(st, st.posts[k] = geo.addPost(px, pz, .15), posts, k, [part(-.045, 0, -.07, .045, .58, .07)], 26, 3200); }
    posts.instanceMatrix.needsUpdate = true; posts.frustumCulled = false; g.add(posts);
    // totem with the station name and the RideBolo sign
    const tx = -L / 2 - .62, tz = -.42, totem = new THREE.Mesh(new THREE.BoxGeometry(.56, 2.1, .14), matTotem); totem.position.set(tx, 1.05, tz); g.add(totem);
    const tex = totemTexture(st.name), sm = new THREE.MeshBasicMaterial({ map: tex });
    const sign = new THREE.Mesh(totemPlane, sm); sign.position.set(tx, 0, tz); g.add(sign);
    const [px, pz] = loc(st, tx, tz); dock(st, geo.addPost(px, pz, .32), [totem, sign], 0, [part(-.28, 0, -.07, .28, 2.1, .07)], 70, 4200);
    // Docked fleet: the same RideMovi-style e-bike model used by the bikes out on the street.
    st.models = new THREE.InstancedMesh(bikeGeo, bikeMat, st.cap);
    st.models.frustumCulled = false; st.models.receiveShadow = true; g.add(st.models);
    st.models.count = 0;
    g.visible = false;
  }
  // A docked bicycle is a parked vehicle like any other (layers/traffic.js, `slot`): solid for whoever walks or drives near
  // it, and at the first blow it leaves the drawing of the station and becomes a real one, with its physics.
  function docked(st, k) {
    const [x, z] = loc(st, (k - (st.cap - 1) / 2) * .72, 0), t = TYPES[T.ebike], p = { slot: true, type: T.ebike, t, x, z, yaw: st.yaw + FACING, hw: t.hw, hl: t.hl, col: frame, look: 8, steer: 0, roll: 0, driver: false, gone: false, active: true, on: false };
    p.m = { x, z, yaw: p.yaw, hw: t.hw, hl: t.hl, vx: 0, vz: 0, kind: t.kind, ref: p };
    p.woken = v => { v.battery = 100; v.rb = st.id; v.keepParkedBike = true; lift(st, k); st.away.push({ k, v }); syncStation(st); ctx.poi?.refresh?.(); };
    return p;
  }
  // dock k is empty; put one back into the first empty dock
  function lift(st, k) { const p = st.docked[k]; if (!p) return; p.gone = true; if (p.on) { p.on = false; ctx.movers.remove(p.m); } st.docked[k] = null; st.bikes--; }
  function putBack(st) { const k = st.docked.indexOf(null); if (k < 0) return; st.docked[k] = docked(st, k); st.bikes++; }
  // near the player the docked ones take part in collisions. The post of a dock is inside the wheel of its bicycle: it is
  // solid only while the dock is empty and what stood there has gone.
  function solidNear(st, on) {
    for (let k = 0; k < st.cap; k++) {
      const p = st.docked[k], post = st.posts[k]; if (p && p.on !== on) { p.on = on; on ? ctx.movers.add(p.m) : ctx.movers.remove(p.m); }
      if (!docks.has(post)) continue; let busy = !!p; for (let i = st.away.length - 1; i >= 0; i--) { const a = st.away[i]; if (a.k !== k) continue; if (a.v.dead || Math.hypot(a.v.x - post.x, a.v.z - post.z) > 1.3) st.away.splice(i, 1); else busy = true; }
      post.off = busy;
    }
  }
  function syncStation(st) {
    const d = new THREE.Object3D(), L = (st.cap - 1) * .72; let n = 0;
    for (let k = 0; k < st.cap; k++) if (st.docked[k]) { d.position.set(-L/2 + k*.72, 0, 0); d.updateMatrix(); st.models.setMatrixAt(n++, d.matrix); }
    st.models.count = n; st.models.instanceMatrix.needsUpdate = true;
  }
  // Distance from a point to the edge of the nearest carriageway (negative = in the middle of the road)
  const CARW = { motorway: 13, trunk: 11, primary: 9.5, secondary: 9, tertiary: 8.5, unclassified: 6, residential: 6, busway: 5 };
  function carClear(x, z) {
    let best = 1e9;
    for (const { a, b, s } of geo.roads.near(x, z, 22)) {
      const k = s.k || ''; if (!CARW[k]) continue;                 // squares, footways and living streets are not carriageways
      const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let u = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const d = Math.hypot(x - (a[0] + dx * u), z - (a[1] + dz * u)), half = (s.w || CARW[k]) / 2; if (d - half < best) best = d - half;
    }
    return best;
  }
  // Put the station along a wall, on the pavement side: nearest wall gives the row direction and the side away from it
  function wallFrame(x, z) {
    let best = null, bd = 11;
    for (const w of geo.walls.near(x, z, 11)) {
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L2 = dx * dx + dz * dz || 1; let u = ((x - w.a[0]) * dx + (z - w.a[1]) * dz) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const px = w.a[0] + dx * u, pz = w.a[1] + dz * u, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; best = { px, pz, tx: dx / Math.sqrt(L2), tz: dz / Math.sqrt(L2) }; }
    }
    if (!best) return null;
    let tx = best.tx, tz = best.tz, nx = -tz, nz = tx;               // normal to the left of the tangent
    if ((x - best.px) * nx + (z - best.pz) * nz < 0) { tx = -tx; tz = -tz; nx = -nx; nz = -nz; }   // make the normal point away from the wall
    return { yaw: Math.atan2(nx, nz), nx, nz, tx, tz, wallD: bd, wx: best.px, wz: best.pz };
  }
  const cross2 = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  function lineClear(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2;
    for (const w of geo.walls.near(mx, mz, L / 2 + 1.5)) {
      const a = w.a, b = w.b, d1 = cross2(ax, az, bx, bz, a[0], a[1]), d2 = cross2(ax, az, bx, bz, b[0], b[1]), d3 = cross2(a[0], a[1], b[0], b[1], ax, az), d4 = cross2(a[0], a[1], b[0], b[1], bx, bz);
      if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return false;
    }
    return true;
  }
  // A place is reachable if some street point within 16 m is connected to it without crossing a wall (not a walled courtyard)
  function reachable(x, z) {
    for (const { a, b, s } of geo.roads.near(x, z, 22)) {
      if (s.cov && !s.pass) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let u = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const qx = a[0] + dx * u, qz = a[1] + dz * u; if (Math.hypot(x - qx, z - qz) > 16) continue;
      if (lineClear(x, z, qx, qz)) return true;
    }
    return false;
  }
  function findSpot(ax, az, cap, taken) {
    const L = (cap - 1) * .72;
    let fallback = null;
    for (let r = 0; r <= 60; r += 2) for (let a = 0; a < 16; a++) {
      const ang = a * Math.PI / 8 + r * .13, x = ax + Math.cos(ang) * r, z = az + Math.sin(ang) * r;
      if (!geo.free(x, z, 1.05) || ctx.transit?.onRoute?.(x, z, 1.6) || tracks.blocked(x, z, 1.6)) continue;
      if (taken.some(o => Math.hypot(o.x - x, o.z - z) < 36)) continue;
      if (!reachable(x, z)) continue;
      const fr = wallFrame(x, z); if (!fr || fr.wallD < 1.7 || fr.wallD > 8.5) continue;
      // the whole dock row and the space in front of it must be free, off the carriageway and close to the wall
      const ok = (yaw, nx, nz) => {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        for (let k = 0; k <= 4; k++) for (const lz of [-.85, -.25, .45, 1.15, 1.7]) {
          const lx = -L / 2 + (k / 4) * L, px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
          if (!geo.free(px, pz, .3) || geo.inBuilding(px, pz) || tracks.blocked(px, pz, .8) || ctx.transit?.onRoute?.(px, pz, 1.2)) return false;
          if (carClear(px, pz) < .45) return false;
        }
        // the centre line also has to keep a safe distance from the carriageway, and the open side of the dock must be reachable from the street
        if (carClear(x, z) <= .8) return false;
        return reachable(x + s * 1.7, z + c * 1.7);
      };
      if (ok(fr.yaw, fr.nx, fr.nz)) return { x, z, yaw: fr.yaw };
      // fallback: any wall-parallel orientation that keeps the row out of the roadway, preferring the side away from the wall
      for (const yaw of [fr.yaw, fr.yaw + Math.PI / 2, fr.yaw - Math.PI / 2, 0, .45, -.45, .9, -.9, Math.PI / 2]) if (ok(yaw)) { fallback ||= { x, z, yaw }; break; }
    }
    return fallback;
  }
  // Parked e-bikes around the neighbourhoods. The choice of place is stable: a fixed pseudo-random sequence, checked
  // against pavements by a wall, far from carriageways, rails, water, docks, props and each other.
  async function initSparse() {
    const [land, roads] = await Promise.all([ctx.json('land').catch(() => []), ctx.json('roads').catch(() => [])]);
    const water = [], waterLines = [], railLand = [];
    const bounds = p => { const box = { p, x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9 }; for (const [qx, qz] of p) { if (qx < box.x0) box.x0 = qx; if (qx > box.x1) box.x1 = qx; if (qz < box.z0) box.z0 = qz; if (qz > box.z1) box.z1 = qz; } return box; };
    for (const l of land) {
      if (l.k !== 9 && l.k !== 11) continue;                    // 9: water bodies and streams, 11: railway land
      const p = l.p?.[0]; if (!p || p.length < (l.w ? 2 : 4)) continue;
      if (l.k === 9 && l.w) waterLines.push({ ...bounds(p), hw: l.w / 2 });
      else (l.k === 9 ? water : railLand).push(bounds(p));
    }
    const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const polyAt = (list, x, z, pad = 0) => {
      for (const q of list) {
        if (x < q.x0 - pad || x > q.x1 + pad || z < q.z0 - pad || z > q.z1 + pad) continue;
        if (inPoly(x, z, q.p)) return true;
        if (pad > 0) for (const [dx, dz] of [[pad, 0], [-pad, 0], [0, pad], [0, -pad]]) if (inPoly(x + dx, z + dz, q.p)) return true;
      }
      return false;
    };
    const streamAt = (x, z, pad = 0) => {
      for (const q of waterLines) {
        const r = q.hw + pad;
        if (x < q.x0 - r || x > q.x1 + r || z < q.z0 - r || z > q.z1 + r) continue;
        for (let i = 1; i < q.p.length; i++) {
          const a = q.p[i - 1], b = q.p[i], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let u = ((x - a[0]) * dx + (z - a[1]) * dz) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
          if ((x - a[0] - u * dx) ** 2 + (z - a[1] - u * dz) ** 2 < r * r) return true;
        }
      }
      return false;
    };
    // Heavy railway tracks (roads data, class 10), looked up in a coarse grid
    const RC = 64, rgrid = new Map(), rsegs = [];
    for (const [k, , ...c] of roads) if (k === 10) for (let i = 2; i < c.length; i += 2) {
      const id = rsegs.length / 4, x1 = c[i - 2], z1 = c[i - 1], x2 = c[i], z2 = c[i + 1]; rsegs.push(x1, z1, x2, z2);
      for (let a = Math.floor((Math.min(x1, x2) - 8) / RC); a <= Math.floor((Math.max(x1, x2) + 8) / RC); a++) for (let b = Math.floor((Math.min(z1, z2) - 8) / RC); b <= Math.floor((Math.max(z1, z2) + 8) / RC); b++) {
        const key = a * 100000 + b; let l = rgrid.get(key); if (!l) rgrid.set(key, l = []); l.push(id);
      }
    }
    const railHit = (x, z, pad = 0) => {
      const r = 2.2 + pad, r2 = r * r;
      for (let a = Math.floor((x - r) / RC); a <= Math.floor((x + r) / RC); a++) for (let b = Math.floor((z - r) / RC); b <= Math.floor((z + r) / RC); b++) {
        const l = rgrid.get(a * 100000 + b); if (!l) continue;
        for (const id of l) { const o = id * 4, ax = rsegs[o], az = rsegs[o + 1], dx = rsegs[o + 2] - ax, dz = rsegs[o + 3] - az, L2 = dx * dx + dz * dz || 1; let u = ((x - ax) * dx + (z - az) * dz) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u; if ((x - ax - u * dx) ** 2 + (z - az - u * dz) ** 2 < r2) return true; }
      }
      return false;
    };
    const blockedLand = (x, z, pad = 0) => polyAt(water, x, z, pad) || streamAt(x, z, pad) || polyAt(railLand, x, z, pad) || railHit(x, z, pad);
    // Tile geometry and prop records for the zones must be ready before checking spots
    await Promise.all(ZONES.map(([, x, z, , r]) => ctx.tiles.ensure(x, z, r + 30).catch(() => {})));
    const pd = propData(ctx), propCache = new Map(), propFiles = new Set();
    for (const [, x, z, , r] of ZONES) for (const dx of [-r - 30, 0, r + 30]) for (const dz of [-r - 30, 0, r + 30]) propFiles.add(`${Math.floor((x + dx) / 1000)}_${Math.floor((z + dz) / 1000)}`);
    await Promise.all([...propFiles].map(f => pd.load(f).catch(() => {})));
    const propTile = k => {
      let a = propCache.get(k); if (a) return a;
      a = []; const P = pd.subs.get(k);
      if (P) { const [ti, tj] = k.split(',').map(Number), ox = ti * 500, oz = tj * 500; for (const type in P.p) { const b = P.p[type]; for (let i = 0; i < b.length; i += 4) a.push(ox + b[i] / 100, oz + b[i + 1] / 100); } }
      propCache.set(k, a); return a;
    };
    const propNear = (x, z, r) => {
      const r2 = r * r;
      for (let i = Math.floor((x - r) / 500); i <= Math.floor((x + r) / 500); i++) for (let j = Math.floor((z - r) / 500); j <= Math.floor((z + r) / 500); j++) {
        const a = propTile(`${i},${j}`); for (let k = 0; k < a.length; k += 2) if ((a[k] - x) ** 2 + (a[k + 1] - z) ** 2 < r2) return true;
      }
      return false;
    };
    const t = TYPES[T.ebike], shape = { hw: t.hw - .02, hl: t.hl - .04, off: 0 };
    let seed = 0x51ed270b;                    // stable LCG: same spots every session
    const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const placed = [], near = [], props = [];
    const parkedOk = (x, z) => {
      const map = ctx.traffic?.graph?.parked; if (!map) return true;
      const ci = Math.floor(x / 100), cj = Math.floor(z / 100);
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const q of map.get(i * 8192 + j) || []) if (Math.hypot(q.x - x, q.z - z) < 3.2) return false;
      for (const p of ctx.traffic?.parkedNear || []) if (!p.gone && Math.hypot(p.x - x, p.z - z) < 3.6) return false;
      for (const p of ctx.traffic?.dropped || []) if (!p.dead && Math.hypot(p.x - x, p.z - z) < 3.6) return false;
      return true;
    };
    const spotOk = (x, z, yaw) => {
      if (blockedLand(x, z, 1.2) || tracks.blocked(x, z, 1.2)) return false;
      if (!geo.free(x, z, .55) || geo.inBuilding(x, z) || carClear(x, z) < .65) return false;
      if (!clearBox(geo, x, z, yaw, shape)) return false;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      for (const k of [-.55, .55]) {
        const px = x + fx * k, pz = z + fz * k;
        if (blockedLand(px, pz, .8) || tracks.blocked(px, pz, .8) || geo.inBuilding(px, pz) || !geo.free(px, pz, .22) || carClear(px, pz) < .35) return false;
      }
      for (const st of stations) if (Math.hypot(st.x - x, st.z - z) < 16) return false;
      for (const q of placed) if (Math.hypot(q.x - x, q.z - z) < 10.5) return false;
      if (propNear(x, z, 1.7)) return false;
      if (ctx.props?.solidNear?.(x, z, 1.2, props).length || ctx.props?.bikesNear?.(x, z, 1.5, props).length) return false;
      for (const m of ctx.movers.near(x, z, 4.2, near)) if ((m.ref?.slot || m.ref?.mode === 3) && Math.hypot(m.x - x, m.z - z) < 3.6) return false;
      if (!parkedOk(x, z) || !reachable(x, z) || geo.streetDistance(x, z, 18) > 18) return false;
      return true;
    };
    for (let zi = 0; zi < ZONES.length; zi++) {
      const [zone, zx, zz, want, rad] = ZONES[zi]; let got = 0;
      for (let attempt = 0; attempt < 900 && got < want; attempt++) {
        const ang = rand() * Math.PI * 2, rr = rad * (.2 + .8 * Math.sqrt(rand())), x = zx + Math.cos(ang) * rr, z = zz + Math.sin(ang) * rr;
        if (!ctx.tiles.ready(x, z)) continue;
        const fr = wallFrame(x, z); if (!fr || fr.wallD < .85 || fr.wallD > 3.6) continue;
        const yaw = Math.atan2(-fr.tx, -fr.tz) + (rand() - .5) * .3;
        if (!spotOk(x, z, yaw)) continue;
        const battery = 10 + Math.floor(rand() * 36), look = Math.floor(rand() * 90);      // 10..45% left
        const v = ctx.traffic.make(T.ebike, x, z, yaw, 0);
        v.col = frame; v.battery = battery; v.look = look; v.mode = 3; v.driver = false; v.flags = 0; v.roll = .12; v.steer = 0;
        v.keepParkedBike = true; v.sparse = true; v.zone = zone;
        ctx.traffic.drop(v, true); ctx.traffic.reg(v, true); ctx.traffic.sync(v);
        v.stood = [v.x, v.z, v.yaw, v.roll];
        sparse.push({ zone, v }); placed.push({ x, z }); got++;
      }
      if ((zi % 4) === 3) await new Promise(r => setTimeout(r, 0));
    }
  }
  async function init() {
    await Promise.all(ANCHORS.map(([, x, z]) => ctx.tiles.ensure(x, z, 60).catch(() => {})));
    const taken = [];
    for (let i = 0; i < ANCHORS.length; i++) {
      const [name, ax, az, cap] = ANCHORS[i], spot = findSpot(ax, az, cap, taken); if (!spot) continue;
      const h = hash(ax, az), bikes = Math.max(0, Math.min(cap, Math.round(cap * (.2 + h * .65))));
      const st = { id: stations.length, name, x: spot.x, z: spot.z, yaw: spot.yaw, cap, bikes, anchorX: ax, anchorZ: az };
      stations.push(st); taken.push(st); build(st); syncStation(st);
    }
    await initSparse().catch(e => console.warn('ridebolo sparse:', e.message));
    ready = true; ctx.poi?.refresh?.();
  }
  deferBoot(ctx, 1500, () => init().catch(e => console.warn('ridebolo:', e.message)));


  function nearest(x, z) { let best = null, bd = 1e9; for (const st of stations) { const d = Math.hypot(st.x - x, st.z - z); if (d < bd) { bd = d; best = st; } } return best ? { st: best, d: bd } : null; }
  function rent(st) {
    const driving = ctx.traffic?.driving; if (!driving || st.bikes < 1 || ctx.driver) return;
    const P = ctx.player; let slot = -1, far = 1e9; for (let k = 0; k < st.cap; k++) { const p = st.docked[k], d = p ? Math.hypot(p.x - P.x, p.z - P.z) : 1e9; if (d < far) { far = d; slot = k; } }      // the one in front of the player
    const lx = -(st.cap - 1) / 2 * .72 + slot * .72;
    let [x, z] = loc(st, lx, 1.05); if (!geo.free(x, z, .45)) [x, z] = geo.nearestFree(x, z, .45);
    if (!geo.free(x, z, .3) || Math.hypot(x-st.x, z-st.z) > 8) { say("Non c’è spazio per prendere la bici in sicurezza."); return; }
    const bike = ctx.traffic.make(T.ebike, x, z, st.yaw + Math.PI, 0); bike.col = frame; bike.battery = 100; bike.look = 8; bike.mode = 3; bike.driver = false; bike.flags = 0; bike.rb = st.id;
    bike.keepParkedBike = true; lift(st, slot); syncStation(st); ctx.poi?.refresh?.();
    driving.enter(bike);
    ctx.audio?.play?.('door', .5, { x, z }); say(`<b>RideBolo</b> · e-bike presa a ${st.name}. Pedalata assistita: più veloce delle bici normali! <b>W</b> accelera, <b>S</b> frena · <b>E</b> per lasciarla.`);
  }
  let flatSaid = null;      // the flat e-bike already announced
  // Getting back on foot: if a station is close the bike is docked, otherwise it waits where it was left
  const current = () => ctx.traffic?.driving?.v;      // the vehicle the driving layer is controlling right now
  function settle() {
    if (!rented) return; const v = rented, dv = current();
    if (dv === v) return;
    rented = null; if (!isSharedBike(v)) return;
    const n = nearest(v.x, v.z);
    if (n && n.d <= 5 && n.st.bikes < n.st.cap) {                     // left right by a dock: it goes back into the station and recharges there
      try { ctx.traffic.drop(v, false); ctx.traffic.kill(v); } catch {}
      putBack(n.st); syncStation(n.st); ctx.poi?.refresh?.();
      say(`<b>RideBolo</b> · e-bike restituita a <b>${n.st.name}</b>: si ricarica in stazione.`);
    } else {                                  // left anywhere else: it stays exactly there, with the charge it has left
      say(`<b>RideBolo</b> · e-bike lasciata qui${n ? ` (${Math.round(n.d)} m dalla stazione più vicina)` : ''} · carica ${Math.round(v.battery ?? 100)}%. Resta dove l'hai lasciata.`);
    }
  }
  // E near a station takes a bike
  const act = { label: '', dist: 0, run: () => { const st = act.st; if (st) rent(st); }, st: null };
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk') { act.st = null; return null; }
    const P = ctx.player; let best = null, bd = 3.4;
    for (const st of stations) { const d = Math.hypot(st.x - P.x, st.z - P.z) - 1.0; if (d < bd && st.bikes > 0) { bd = d; best = st; } }
    if (!best) { act.st = null; return null; }
    act.st = best; act.dist = bd * .5; act.label = `Prendi una bici RideBolo · ${best.name} (${best.bikes})`; return act;
  });
  // Every RideBolo e-bike standing around town, docked ones excluded: scattered bikes and station bikes left elsewhere.
  function free() {
    const dv = ctx.traffic?.driving?.v, out = [];
    for (const v of ctx.traffic?.dropped || []) {
      if (v.type !== T.ebike || v.dead || v.burnt || v === dv) continue;
      out.push({ id: v.id, x: v.x, z: v.z, battery: Math.max(0, Math.round(v.battery ?? 100)), zone: v.zone || 'in giro',
        name: v.sparse ? `E-bike RideBolo · ${v.zone || 'in giro'}` : 'E-bike RideBolo lasciata in giro', v });
    }
    return out;
  }
  ctx.bikeshare = {
    stations, get ready() { return ready; }, nearest, rent, get rented() { return rented; }, BRAND, free,
    get sparse() { return sparse.filter(s => isParkedBike(s.v)).map(s => ({ zone: s.zone, x: s.v.x, z: s.v.z, yaw: s.v.yaw, battery: s.v.battery, v: s.v })); },
  };

  return dt => {
    if (!ready) return;
    if ((toastT -= dt) <= 0 && !toast.hidden) toast.hidden = true;
    const dv = current();
    if (rented && rented !== dv) { settle(); flatSaid = null; }
    if (isSharedBike(dv)) {
      if (dv !== rented && dv.sparse) {        // picked up from the street: say how much charge is left
        const b = Math.round(dv.battery ?? 100);
        say(`<b>RideBolo</b> · e-bike in giro · carica ${b}%${b < .5 ? ': batteria scarica' : b <= 15 ? ', batteria bassa: assistenza ridotta' : ''}. <b>W</b> pedala · <b>E</b> per lasciarla.`);
      }
      rented = dv; dv.keepParkedBike = true;
    }
    // status chip while cycling a RideBolo e-bike (docked or left around town)
    let show = false; if (rented && current() === rented) { const n = nearest(rented.x, rented.z), near = n && n.d <= 5 && n.st.bikes < n.st.cap; const bat = rented.battery ?? 100, dead = bat < .5, low = !dead && bat < 15; status.innerHTML = `<b>RideBolo</b> · ${dead ? '🪫 batteria scarica 0%<br><b>Motore spento:</b> pedali solo tu, la bici è pesante' : `e-bike ⚡ ${Math.round(bat)}%${low ? ' · assistenza ridotta' : ''}`}<br>${near ? `<b>E</b> lascia qui: torna in stazione (${n.st.name})` : dead ? `<b>W</b> pedala · <b>Shift</b> a colpetti: scatto · <b>E</b> lascia` : `${low ? 'Assistenza ridotta' : 'Pedalata assistita'} · <b>W</b> accelera · <b>E</b> lascia (resta qui)`}`; show = true; if (dead && flatSaid !== rented) { flatSaid = rented; say('<b>RideBolo</b> · batteria scarica: l’assistenza si è spenta. Ora va solo a pedali.'); } }
    // the delivery riders' e-bikes have a motor and a battery too (lib/driving.js): the same chip, with the charge as it goes down
    if (!show && dv?.t?.electric && dv.battery !== undefined) { const bat = dv.battery, k = bat < .5 ? 0 : Math.max(1, Math.round(bat)); if (status.charge !== k) { status.charge = k; status.innerHTML = `<b>E-bike delle consegne</b> · ${k ? `⚡ ${k}%${bat < 15 ? ' · assistenza ridotta' : ''}` : '🪫 batteria scarica 0%<br><b>Motore spento:</b> pedali solo tu'}`; } show = true; } else status.charge = undefined;
    if (status.hidden === show) status.hidden = !show;
    if (rented && current() === rented) { const v = rented; const used = Math.hypot(v.vx, v.vz) * dt * .02; v.battery = Math.max(0, (v.battery ?? 100) - used); }   // battery lasts a long ride, then pedal assist fades
    // station models only near the camera
    const cam = ctx.camera.position; for (const st of stations) { const near = Math.hypot(st.x - cam.x, st.z - cam.z) < 190; if (st.group.visible !== near) st.group.visible = near; const close = ctx.mode === 'walk' && near && Math.hypot(st.x - cam.x, st.z - cam.z) < 75; if (close || st.close) { st.close = close; solidNear(st, close); } }
    fallers.step(Math.min(dt, .05));

  };
}
