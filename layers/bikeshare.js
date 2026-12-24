// RideBolo bike sharing: stations around the city, reachable bikes, rental from the dock and return at any station.
import * as THREE from 'three';
import { T } from '../lib/vehicles.js';
import { GEO, propMaterial } from '../lib/props-geo.js';
import { atlas } from '../lib/props-art.js';
import { getTracks } from '../lib/tracks.js';
const BRAND = '#d81f3a';
const ANCHORS = [
  ['Piazza Maggiore', 24, 20, 9], ['Due Torri', 268, -16, 8], ['Piazza Re Enzo', 52, -72, 7], ['Piazza Verdi', 590, -285, 8],
  ['Via Zamboni', 565, -470, 7], ['Teatro Comunale', 642, -330, 7], ['Stazione Centrale', 22, -1300, 10], ['Autostazione', 250, -1108, 9],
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
#rb-toast { position: fixed; left: 50%; bottom: calc(84px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 4; background: #2b1d16e6; color: #fff8ee; padding: 8px 16px; border-radius: 9px; font-size: 14px; pointer-events: none; max-width: 92vw; text-align: center; box-shadow: 0 2px 12px #2b1d1640; }
#rb-toast[hidden] { display: none; }
#rb-status { position: fixed; right: 14px; top: calc(140px + env(safe-area-inset-top)); z-index: 2; background: #f6ecdd; color: #2b1d16; padding: 9px 13px; border-radius: 9px; font-size: 13px; line-height: 1.4; box-shadow: 0 2px 14px #2b1d1640; pointer-events: none; max-width: 250px; }
#rb-status[hidden] { display: none; } #rb-status b { color: #d81f3a; }
@media (max-width: 640px) { #rb-toast { bottom: calc(140px + env(safe-area-inset-bottom)); } #rb-status { top: calc(70px + env(safe-area-inset-top)); right: 8px; } }`;
  document.head.append(css);
  const toast = document.createElement('div'); toast.id = 'rb-toast'; toast.hidden = true; document.body.append(toast);
  const status = document.createElement('div'); status.id = 'rb-status'; status.hidden = true; document.body.append(status);
  let toastT = 0; const say = msg => { toast.innerHTML = msg; toast.hidden = false; toastT = 4.2; };

  const stations = [];
  const isSharedBike = v => v?.type === T.ebike;
  let rented = null, ready = false;
  const matPost = new THREE.MeshLambertMaterial({ color: '#5b6066' }), matBase = new THREE.MeshLambertMaterial({ color: '#a8a196' }), matTotem = new THREE.MeshLambertMaterial({ color: BRAND });
  const bikeGeo = GEO.bike(), bikeMat = propMaterial(ctx.uniforms.uNight, atlas());
  const tint = new THREE.Color(BRAND), colors = new Float32Array(Math.max(...ANCHORS.map(a => a[3])) * 4);
  for (let i=0;i<colors.length;i+=4) colors.set([tint.r,tint.g,tint.b,0],i);
  bikeGeo.setAttribute('iV',new THREE.InstancedBufferAttribute(colors,4));
  const loc = (st, lx, lz) => { const c = Math.cos(st.yaw), s = Math.sin(st.yaw); return [st.x + lx * c + lz * s, st.z - lx * s + lz * c]; };
  function build(st) {
    const L = (st.cap - 1) * .72, g = new THREE.Group(); g.position.set(st.x, 0, st.z); g.rotation.y = st.yaw; scene.add(g); st.group = g;
    const base = new THREE.Mesh(new THREE.BoxGeometry(L + 1.0, .05, 1.15), matBase); base.position.y = .025; base.receiveShadow = true; g.add(base);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.09, .58, .14), matPost, st.cap), d = new THREE.Object3D();
    for (let k = 0; k < st.cap; k++) { d.position.set((k - (st.cap - 1) / 2) * .72, .31, -.58); d.updateMatrix(); posts.setMatrixAt(k, d.matrix); const [px, pz] = loc(st, (k - (st.cap - 1) / 2) * .72, -.58); geo.addPost(px, pz, .15); }
    posts.instanceMatrix.needsUpdate = true; posts.frustumCulled = false; g.add(posts);
    // totem with the station name and the RideBolo sign
    const tx = -L / 2 - .62, tz = -.42, totem = new THREE.Mesh(new THREE.BoxGeometry(.56, 2.1, .14), matTotem); totem.position.set(tx, 1.05, tz); g.add(totem);
    const tex = totemTexture(st.name), sm = new THREE.MeshBasicMaterial({ map: tex }), pl = new THREE.PlaneGeometry(.5, .88);
    const s1 = new THREE.Mesh(pl, sm); s1.position.set(tx, 1.34, tz + .075); g.add(s1);
    const s2 = new THREE.Mesh(pl, sm); s2.position.set(tx, 1.34, tz - .075); s2.rotation.y = Math.PI; g.add(s2);
    const [px, pz] = loc(st, tx, tz); geo.addPost(px, pz, .32);
    // Use the city's existing detailed bicycle model for the docked fleet.
    st.models = new THREE.InstancedMesh(bikeGeo, bikeMat, st.cap);
    st.models.frustumCulled = false; st.models.receiveShadow = true; g.add(st.models);
    st.models.count = 0; st.shown = -1;
    g.visible = false;
  }
  function syncStation(st) {
    const n = Math.max(0, Math.min(st.cap, st.bikes)); if (n === st.shown) return; st.shown = n;
    const d = new THREE.Object3D(), L = (st.cap - 1) * .72;
    for (let k=0;k<n;k++) { d.position.set(-L/2+k*.72,0,0);d.updateMatrix();st.models.setMatrixAt(k,d.matrix); }
    st.models.count=n; st.models.instanceMatrix.needsUpdate=true;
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
  async function init() {
    await Promise.all(ANCHORS.map(([, x, z]) => ctx.tiles.ensure(x, z, 60).catch(() => {})));
    const taken = [];
    for (let i = 0; i < ANCHORS.length; i++) {
      const [name, ax, az, cap] = ANCHORS[i], spot = findSpot(ax, az, cap, taken); if (!spot) continue;
      const h = hash(ax, az), bikes = Math.max(0, Math.min(cap, Math.round(cap * (.2 + h * .65))));
      const st = { id: stations.length, name, x: spot.x, z: spot.z, yaw: spot.yaw, cap, bikes, anchorX: ax, anchorZ: az };
      stations.push(st); taken.push(st); build(st); syncStation(st);
    }
    ready = true; ctx.poi?.refresh?.();
  }
  setTimeout(() => init().catch(e => console.warn('ridebolo:', e.message)), 1500);


  function nearest(x, z) { let best = null, bd = 1e9; for (const st of stations) { const d = Math.hypot(st.x - x, st.z - z); if (d < bd) { bd = d; best = st; } } return best ? { st: best, d: bd } : null; }
  function rent(st) {
    const driving = ctx.traffic?.driving; if (!driving || st.bikes < 1 || ctx.driver) return;
    const slot = st.bikes - 1, lx = -(st.cap - 1) / 2 * .72 + slot * .72;
    let [x, z] = loc(st, lx, 1.05); if (!geo.free(x, z, .45)) [x, z] = geo.nearestFree(x, z, .45);
    if (!geo.free(x, z, .3) || Math.hypot(x-st.x, z-st.z) > 8) { say("Non c’è spazio per prendere la bici in sicurezza."); return; }
    const bike = ctx.traffic.make(T.ebike, x, z, st.yaw + Math.PI, 0); bike.col = new THREE.Color(BRAND); bike.battery = 100; bike.look = 8; bike.mode = 3; bike.driver = false; bike.flags = 0; bike.rb = st.id;
    bike.keepParkedBike = true; st.bikes--; syncStation(st); ctx.poi?.refresh?.();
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
      n.st.bikes = Math.min(n.st.cap, n.st.bikes + 1); syncStation(n.st); ctx.poi?.refresh?.();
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
  ctx.bikeshare = { stations, get ready() { return ready; }, nearest, rent, get rented() { return rented; }, BRAND };

  return dt => {
    if (!ready) return;
    if ((toastT -= dt) <= 0 && !toast.hidden) toast.hidden = true;
    const dv = current();
    if (rented && rented !== dv) { settle(); flatSaid = null; }
    if (isSharedBike(dv)) { rented = dv; dv.keepParkedBike = true; }
    // status chip while cycling a RideBolo e-bike (docked or left around town)
    let show = false; if (rented && current() === rented) { const n = nearest(rented.x, rented.z), near = n && n.d <= 5 && n.st.bikes < n.st.cap; const dead = (rented.battery ?? 100) < .5; status.innerHTML = `<b>RideBolo</b> · ${dead ? '🪫 batteria scarica 0%<br><b>Motore spento:</b> pedali solo tu, la bici è pesante' : `e-bike ⚡ ${Math.round(rented.battery ?? 100)}%`}<br>${near ? `<b>E</b> lascia qui: torna in stazione (${n.st.name})` : dead ? `<b>W</b> pedala · <b>Shift</b> a colpetti: scatto · <b>E</b> lascia` : `Pedalata assistita · <b>W</b> accelera · <b>E</b> lascia (resta qui)`}`; show = true; if (dead && flatSaid !== rented) { flatSaid = rented; say('<b>RideBolo</b> · batteria scarica: l’assistenza si è spenta. Ora va solo a pedali.'); } }
    if (status.hidden === show) status.hidden = !show;
    if (rented && current() === rented) { const v = rented; const used = Math.hypot(v.vx, v.vz) * dt * .02; v.battery = Math.max(0, (v.battery ?? 100) - used); }   // battery lasts a long ride, then pedal assist fades
    // station models only near the camera
    const cam = ctx.camera.position; for (const st of stations) { const near = Math.hypot(st.x - cam.x, st.z - cam.z) < 190; if (st.group.visible !== near) st.group.visible = near; }

  };
}
