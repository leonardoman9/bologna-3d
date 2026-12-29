// Via Alfredo Calzolari (Bolognina, Bologna): the whole street rebuilt from OSM footprints, Street View and published
// photographs, and civico 34 made visitable (entrance, lobby, stairs, lift and three flats on the 3rd, 6th and 7th
// floors) as a quiet easter egg: no map entry, no POI, no map highlight; walk in from Via Calzolari.
import * as THREE from 'three';
import * as P from '../lib/calzolari-plan.js';
import { buildCalzolari } from '../lib/calzolari-model.js';
import { furnish } from '../lib/calzolari-furnish.js';
import { fetchCorridorBuildings, buildStreetBuildings, makeStreetAtlas, inCorridor } from '../lib/calzolari-street.js';
import { addLightRoom } from '../lib/rooms.js';
import { surfacesFromRecords, surfaceFrame } from '../lib/breach-geometry.js';

const EYE = 1.7;
const LIFT_STOPS = [0, 1, 2, 3, 4, 5, 6, 7];

// Register the supported elements (window frames, doors, balconies, parapets) of the custom buildings
// with the real store surface ids and support intervals measured in the surface's own frame. When the
// wall support is destroyed the geometry module emits the complete element as a physical fragment.
export function attachedMeshOf(group) {
  let best = null, bestScore = -1;
  group?.traverse?.(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const score = o.geometry.attributes.position.count + (o.material?.type === 'MeshStandardMaterial' ? 1e9 : 0);
    if (score > bestScore) { bestScore = score; best = o; }
  });
  return best;
}
// After a store split an edge can live on more than one logical segment: pick the segment that carries
// most of the attachment support (never register a support interval outside the surface frame).
function pickSupportSurface(geo, fallback, p0, p1, y0, y1) {
  const store = geo?.store; if (!store?.near || !fallback) return fallback;
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz) || 1, ex = dx / L, ez = dz / L;
  const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2;
  let best = fallback, bestOv = -1;
  for (const S of store.near(mx, mz, L / 2 + 2)) {
    if (!S || S._isSlab || !S.a || !S.b) continue;
    const sx = S.b[0] - S.a[0], sz = S.b[1] - S.a[1], sl = Math.hypot(sx, sz); if (sl < .2) continue;
    const dot = Math.abs((sx / sl) * ex + (sz / sl) * ez); if (dot < .985) continue;
    if (S.y1 < y0 - .25 || S.y0 > y1 + .25) continue;
    const fr = surfaceFrame(S);
    const off = Math.abs((p0[0] - fr.ox) * fr.tz + (p0[1] - fr.oz) * -fr.tx);
    if (off > .7) continue;
    const ua = (p0[0] - fr.ox) * fr.tx + (p0[1] - fr.oz) * fr.tz, ub = (p1[0] - fr.ox) * fr.tx + (p1[1] - fr.oz) * fr.tz;
    const ov = Math.min(Math.max(ua, ub), fr.len) - Math.max(Math.min(ua, ub), 0);
    if (ov > bestOv) { bestOv = ov; best = S; }
  }
  return best;
}
function addSupportAttachment(geo, mesh, id, kind, base, p0, p1, y0, y1, meshRange) {
  const S = pickSupportSurface(geo, base, p0, p1, y0, y1); if (!S) return false;
  const fr = surfaceFrame(S);
  let u0 = (p0[0] - fr.ox) * fr.tx + (p0[1] - fr.oz) * fr.tz, u1 = (p1[0] - fr.ox) * fr.tx + (p1[1] - fr.oz) * fr.tz;
  if (u0 > u1) [u0, u1] = [u1, u0];
  u0 = Math.max(0, u0); u1 = Math.min(fr.len, u1);
  if (!(u1 - u0 > 1e-4)) return false;
  geo.registerAttachment({
    id: id(S), kind, surfaceId: S.id, owners: S.owners || [],
    supports: [{ surfaceId: S.id, u0, u1, y0, y1 }],
    faces: [{ mesh, ...meshRange }],
  });
  return true;
}
export function registerCalzolariAttachments(geo, api, rec, edgeSurfaces) {
  const mesh = attachedMeshOf(api.attGroup); if (!mesh || !api.attItems?.length) return 0;
  let n = 0;
  for (const it of api.attItems) {
    const base = edgeSurfaces.get(it.edge); if (!base) continue;
    const p0 = P.world(it.p0[0], it.p0[1]), p1 = P.world(it.p1[0], it.p1[1]);
    if (addSupportAttachment(geo, mesh, S => `calzolari34:${S.id}:${it.kind}:${it.from}`, it.kind, base, p0, p1, it.y0, it.y1, { first: it.from, count: it.to - it.from })) n++;
  }
  return n;
}
export function registerStreetAttachments(geo, attGroup, items, byRec) {
  const mesh = attachedMeshOf(attGroup); if (!mesh || !items?.length) return 0;
  let n = 0;
  for (const it of items) {
    const base = byRec.get(it.rec)?.get(`0:${it.edge}`); if (!base) continue;
    const ring = it.rec.p?.[0], a = ring?.[it.edge], c = ring?.[(it.edge + 1) % ring.length]; if (!a || !c) continue;
    const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
    const p0 = [a[0] + ux * it.t0, a[1] + uz * it.t0], p1 = [a[0] + ux * it.t1, a[1] + uz * it.t1];
    if (addSupportAttachment(geo, mesh, S => `calzolari-street:${S.id}:${it.kind}:${it.from}`, it.kind, base, p0, p1, it.y0, it.y1, { first: it.from, count: it.to - it.from })) n++;
  }
  return n;
}

export async function add(ctx) {
  const { geo, scene, camera } = ctx;
  const H0 = geo.height?.(...P.CENTRE) ?? 0;

  // ---- 1. the corridor houses replace the generic OSM blocks
  const raw = await fetchCorridorBuildings();
  const previous = ctx.sift;
  ctx.sift = (name, data) => {
    if (previous) data = previous(name, data);
    if (name.startsWith('t/')) for (const tile of Object.values(data)) if (tile?.b) tile.b = tile.b.filter(b => {
      const ring = b.p?.[0]; if (!ring?.length) return true;
      let x = 0, z = 0; for (const q of ring) { x += q[0]; z += q[1]; }
      return !inCorridor(x / ring.length, z / ring.length);
    });
    return data;
  };
  const streetAtlas = makeStreetAtlas();
  const { group: streetGroup, records, attGroup: streetAttGroup, attItems: streetAttItems } = buildStreetBuildings(ctx, raw, streetAtlas, H0);
  scene.add(streetGroup);
  const breachGeometry = ctx.breachGeometry || ctx.breach?.store?.geometry || null;
  if (breachGeometry) {
    const attSet = new Set(); streetAttGroup?.traverse(o => { if (o.isMesh) attSet.add(o); });
    const meshes = []; streetGroup.traverse(o => { if (o.isMesh && !attSet.has(o)) meshes.push(o); });
    const byRec = new Map();
    surfacesFromRecords(breachGeometry, records, meshes, { role: 'facade', skipMesh: m => attSet.has(m),
      onSurface: (rec, ri, i, S) => { let m = byRec.get(rec); if (!m) byRec.set(rec, m = new Map()); m.set(`${ri}:${i}`, S); } });
    registerStreetAttachments(breachGeometry, streetAttGroup, streetAttItems, byRec);
  }

  // ---- 2. collisions of the street houses, of building A and of building B (with the entrance opening)
  const Aring = P.A_WORLD;
  const Arec = { p: [Aring], h: 22.6, k: 'house', st: 2, w: ['0'.repeat(Aring.length)] };
  geo.add?.(records.concat([Arec]), [], []);
  const Bworld = P.B_OUTLINE.map(([u, v]) => P.world(u, v));
  const Bxs = Bworld.map(q => q[0]), Bzs = Bworld.map(q => q[1]);
  const Brec = { p: [Bworld], h: P.ROOF_Y + 1.4, k: 'house', st: 2, w: ['0'.repeat(Bworld.length)] };
  geo.solid.add(Math.min(...Bxs), Math.min(...Bzs), Math.max(...Bxs), Math.max(...Bzs), Brec);
  for (let i = 0; i < P.B_OUTLINE.length; i++) {
    const a = P.B_OUTLINE[i], b = P.B_OUTLINE[(i + 1) % P.B_OUTLINE.length];
    if (i === 0) {
      // street facade with the pedestrian entrance open
      geo.addWall(P.world(a[0], a[1]), P.world(P.ENTRY.u0, a[1]), 0, Brec);
      geo.addWall(P.world(P.ENTRY.u1, a[1]), P.world(b[0], b[1]), 0, Brec);
    } else geo.addWall(P.world(a[0], a[1]), P.world(b[0], b[1]), 0, Brec);
  }
  // climbable floors for carried people / loose queries
  geo.addStorey?.({
    name: 'calzolari-34',
    has(x, z) { const [u, v] = P.local(x, z); return u > -9.7 && u < 9.7 && v > -8.7 && v < 5.0; },
    floor(x, z, y) { const [u, v] = P.local(x, z); const f = P.floorAt(u, v, Math.max(0, y), .55); return f === null ? null : f; },
  });

  // ---- 3. the detailed model of civico 34 (front B) and the rear building A
  const api = buildCalzolari(ctx, H0);
  const { root, ext, int, lift, loose } = api;
  lift.position.y = 0;
  ctx.shadowsDirty = true;
  if (breachGeometry) {
    // only the exterior of civico 34 is registered as destructible masonry; entrance, stairs, lift and
    // interiors keep their own meshes and behaviour. Balconies, terrace parapets and window/door frames
    // live in their own attached mesh and are registered with their wall support intervals.
    root.updateMatrixWorld(true);
    const attSet = new Set(); if (api.attGroup) api.attGroup.traverse(o => { if (o.isMesh) attSet.add(o); });
    const meshes = []; ext.traverse(o => { if (o.isMesh && !attSet.has(o)) meshes.push(o); });
    const edgeSurfaces = new Map();
    surfacesFromRecords(breachGeometry, [Brec], meshes, { role: 'facade', skipMesh: m => attSet.has(m), onSurface: (rec, ri, i, S) => edgeSurfaces.set(i, S) });
    registerCalzolariAttachments(breachGeometry, api, Brec, edgeSurfaces);
  }

  // interior light boxes (lib/rooms.js): terraces stay in daylight
  const toW = (u, v) => P.world(u, v);
  for (let n = 0; n <= P.TOP_FLOOR; n++) {
    const y0 = P.floorY(n) - .25, y1 = P.floorY(n) + P.FLOOR_H - .06;
    addLightRoom(toW, P.LANDING[0], P.LANDING[1], P.LANDING[2], P.LANDING[3], y0, y1, 'hall', { window: [0, -1], back: .2, floor: P.floorY(n), lampH: 2.35, gap: 6, lamp: [.85, 1.25], depth: 4.4 });
    addLightRoom(toW, P.CORE[0], P.CORE[1], P.CORE[2], P.CORE[3], y0, y1 + 3, 'under', { floor: P.floorY(n), lampH: 2.9, gap: 5, lamp: [1.1, 1.6] });
  }
  addLightRoom(toW, P.LOBBY[0], P.LOBBY[1], P.LOBBY[2], P.LOBBY[3], -.2, P.FLOOR_H - .06, 'hall', { window: [0, -1], back: .35, floor: 0, lampH: 2.45, gap: 5.2 });
  for (const n of P.APARTMENT_FLOORS) for (const L of P.APTS[n].lights) {
    const [, u0, u1, v0, v1, kind, window] = L;
    addLightRoom(toW, u0, u1, v0, v1, P.floorY(n) - .25, P.floorY(n) + P.FLOOR_H - .06, kind, { window, back: .25, floor: P.floorY(n), lampH: 2.35, gap: 4.2 });
  }

  // ---- 4. furniture (CC0 models + simple built-ins), loaded after first frame
  let placed = [];
  furnish(ctx, api, H0).then(list => { placed = list; }).catch(e => console.warn('calzolari furniture:', e.message));

  // ---- 4b. sliding lift doors on every landing (closed until the cabin stops there)
  const doorMat = new THREE.MeshStandardMaterial({ color: '#b9bdc0', metalness: .5, roughness: .35 });
  const doorsGroup = new THREE.Group(); doorsGroup.name = 'calzolari-lift-doors'; root.add(doorsGroup);
  const floorDoors = [];
  for (let n = 0; n <= P.TOP_FLOOR; n++) {
    const fy = P.floorY(n), leaves = [];
    for (const side of [-1, 1]) {
      const geo = new THREE.BoxGeometry(.52, 2.2, .045);
      geo.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(4096 + H0), 1));
      const m = new THREE.Mesh(geo, doorMat), baseU = side < 0 ? .83 : 1.37;
      m.position.set(baseU, fy + 1.1, -.285); m.receiveShadow = true;
      doorsGroup.add(m); leaves.push({ mesh: m, side, baseU });
    }
    floorDoors.push({ y: fy, leaves, open: 0 });
  }

  // ---- 5. walking in, stairs, lift and way out
  let u = -5.9, v = -6.75, y = 0, active = false;
  let cabinY = 0, targetY = null, bob = 0;
  const keyOfFloor = y => Math.round(y / P.FLOOR_H);
  const hint = document.createElement('div');
  hint.id = 'calzolari-lift-hint'; hint.hidden = true;
  hint.style.cssText = 'position:fixed;left:50%;bottom:112px;transform:translateX(-50%);padding:9px 15px;border-radius:12px;background:#2f2a24e6;color:#fff7ea;font:600 15px system-ui,sans-serif;pointer-events:none;z-index:4;white-space:nowrap;box-shadow:0 2px 14px #0006';
  document.body.append(hint);

  // lift floor-choice panel (shown inside the cabin)
  const css = document.createElement('style');
  css.textContent = `#calzolari-lift-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 12; width: min(330px, calc(100vw - 28px)); background: #ece9e2; color: #2b2925; border-radius: 14px; padding: 16px 16px 12px; box-shadow: 0 10px 44px #000a; font-family: system-ui, sans-serif; }
#calzolari-lift-panel[hidden] { display: none; } #calzolari-lift-panel h3 { margin: 0 0 4px; font-size: 18px; } #calzolari-lift-panel p { margin: 0 0 10px; font-size: 12px; color: #6a655d; }
#calzolari-lift-panel .lift-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; } #calzolari-lift-panel button { border: 0; border-radius: 8px; padding: 11px 4px; background: #4a4d50; color: #f6f4ef; font: 700 15px system-ui, sans-serif; cursor: pointer; }
#calzolari-lift-panel button:hover { background: #2f3235; } #calzolari-lift-panel button.here { background: #9a7b59; } #calzolari-lift-panel .lift-close { margin-top: 10px; width: 100%; background: #c7c1b6; color: #2b2925; } #calzolari-lift-panel .lift-close:hover { background: #b5ae9f; }`;
  document.head.append(css);
  const liftPanel = document.createElement('div'); liftPanel.id = 'calzolari-lift-panel'; liftPanel.hidden = true;
  const floorName = n => n === 0 ? 'Terra' : `${n}°`;
  liftPanel.innerHTML = `<h3>Ascensore</h3><p>Scegli il piano (o premi 0–7). Esc per chiudere.</p>
    <div class="lift-grid">${LIFT_STOPS.map(n => `<button type="button" data-floor="${n}">${floorName(n)}</button>`).join('')}</div>
    <button type="button" class="lift-close">Chiudi</button>`;
  document.body.append(liftPanel);
  liftPanel.addEventListener('pointerdown', e => e.stopPropagation());
  liftPanel.addEventListener('click', e => e.stopPropagation());
  let panelOpen = false;
  const openPanel = () => {
    if (!active || !inCabin() || targetY !== null) return;
    panelOpen = true; liftPanel.hidden = false; document.exitPointerLock?.();
    const cur = keyOfFloor(cabinY);
    for (const b of liftPanel.querySelectorAll('[data-floor]')) b.classList.toggle('here', +b.dataset.floor === cur);
  };
  const closePanel = () => { if (!panelOpen) return; panelOpen = false; liftPanel.hidden = true; };
  const chooseFloor = n => {
    if (targetY !== null) { closePanel(); return; }
    closePanel();
    const want = P.floorY(n);
    if (Math.abs(cabinY - want) > .02) { targetY = want; ctx.audio?.play?.('door', .15); }
  };
  liftPanel.querySelectorAll('[data-floor]').forEach(b => b.addEventListener('click', () => chooseFloor(+b.dataset.floor)));
  liftPanel.querySelector('.lift-close').addEventListener('click', closePanel);
  addEventListener('keydown', e => {
    if (!panelOpen) return;
    if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); closePanel(); return; }
    const m = /^Digit([0-7])$/.exec(e.code);
    if (m) { e.preventDefault(); e.stopImmediatePropagation(); chooseFloor(+m[1]); }
  }, true);

  const inCabin = () => u > P.LIFT_CABIN[0] && u < P.LIFT_CABIN[1] && v > -0.14 && v < P.LIFT_CABIN[3];
  const nearLiftDoor = () => {
    const n = keyOfFloor(y);
    return Math.abs(y - P.floorY(n)) < .35 && Math.abs(u - 1.1) < .95 && v > -1.45 && v < 0.0;
  };
  const clue = () => {
    if (!active) return '';
    if (inCabin()) {
      if (targetY !== null) return 'Ascensore in movimento…';
      return panelOpen ? '' : 'E · Scegli il piano';
    }
    if (nearLiftDoor()) {
      if (targetY !== null) return 'Ascensore in movimento…';
      const here = Math.abs(cabinY - P.floorY(keyOfFloor(y))) < .05;
      return here ? 'Porta aperta: entra nell’ascensore' : 'E · Chiama l’ascensore';
    }
    return '';
  };
  const driveLift = dt => {
    if (targetY === null) return;
    const dy = targetY - cabinY, step = dt * 2.1;
    if (Math.abs(dy) <= step) { cabinY = targetY; targetY = null; } else cabinY += Math.sign(dy) * step;
    lift.position.y = cabinY;
    if (inCabin()) y = cabinY;
  };
  const liftAction = () => {
    if (!active) return;
    if (inCabin()) {
      if (targetY !== null) return;
      if (panelOpen) closePanel(); else openPanel();
    } else if (nearLiftDoor() && targetY === null) {
      const want = P.floorY(keyOfFloor(y));
      if (Math.abs(cabinY - want) > .05) { targetY = want; ctx.audio?.play?.('door', .15); }
    }
  };
  const leave = () => {
    if (!active) return;
    active = false; ctx.viewHigh = 0; targetY = null; hint.hidden = true; closePanel();
    if (ctx.driver === driver) ctx.driver = null;
    const [x, z] = P.world(Math.max(P.ENTRY.u0 + .1, Math.min(P.ENTRY.u1 - .1, u)), -7.9);
    ctx.placePlayer?.(x, z, P.yawOf(0, -1));
  };
  const floors = {
    deep: false,
    floor(x, z, who) {
      const [a, b] = P.local(x, z);
      const fy = who?.fl ?? y;
      const f = P.floorAt(a, b, fy, .55, targetY === null ? cabinY : null);
      return f === null ? y : f;
    },
  };
  const driver = {
    kind: 'walk', near: .15, ceil: 2.25, floors, leave,
    key(code) { if (code === 'KeyE') liftAction(); },
    update(dt, input) {
      driveLift(dt);
      if (panelOpen && (!inCabin() || targetY !== null)) closePanel();
      const inC = inCabin(), moving = targetY !== null;
      const c = Math.cos(input.yaw), s = Math.sin(input.yaw), l = Math.max(1, Math.hypot(input.x, input.y));
      const speed = input.speed ?? (input.run ? 9.5 : 5.2), dist = (dt ? dt : 0) * speed / l;
      const dx = (input.x * c - input.y * s) * dist, dz = (-input.y * c - input.x * s) * dist;
      const du = dx * P.AXIS[0] + dz * P.AXIS[1], dv = dx * P.NORMAL[0] + dz * P.NORMAL[1];
      const oldU = u, oldV = v;
      if (moving) {
        if (inC) {
          u = Math.max(P.LIFT_CABIN[0] + .24, Math.min(P.LIFT_CABIN[1] - .24, u + du));
          v = Math.max(P.LIFT_CABIN[2] + .24, Math.min(P.LIFT_CABIN[3] - .24, v + dv));
          y = cabinY;
        } else {
          const r = P.move(u, v, y, du, dv, null);
          u = r.u; v = r.v; y = r.y;
        }
      } else {
        const cabinHere = Math.abs(cabinY - y) < .65 || inC;
        const cabinArg = cabinHere ? cabinY : null;
        const r = P.move(u, v, y, du, dv, cabinArg);
        u = r.u; v = r.v; y = r.y;
        if (inCabin() && Math.abs(y - cabinY) < .05) y = cabinY;
      }
      // way out to the street at ground level
      if (y < .45 && u > P.ENTRY.u0 - .25 && u < P.ENTRY.u1 + .25 && v < -7.02) { leave(); return; }
      bob += Math.hypot(u - oldU, v - oldV) * 2.1;
      const [x, z] = P.world(u, v), Q = ctx.player;
      Q.x = x; Q.z = z; Q.yaw = input.yaw; Q.speed = dt ? Math.hypot(u - oldU, v - oldV) / dt : 0;
      Q.floor = y; Q.lift = 0;
      camera.position.set(x, y + EYE + (Math.hypot(u - oldU, v - oldV) ? Math.sin(bob) * .02 : 0), z);
      camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      ctx.viewHigh = y > 12 ? y : 0;
      this.ceil = Math.min(2.35, Math.max(.9, (P.FLOOR_H - .25) - (y - P.floorY(Math.round(y / P.FLOOR_H)))) );
    },
  };
  const enter = (lu, lv) => {
    if (active || ctx.mode !== 'walk' || ctx.driver) return;
    u = Math.max(P.ENTRY.u0 + .2, Math.min(P.ENTRY.u1 - .2, lu));
    v = Math.max(lv, -6.8); y = 0; active = true;
    ctx.driver = driver; ctx.player.floor = 0; ctx.player.lift = 0;
    ctx.audio?.play?.('door', .15);
  };

  // ---- 6. per-frame: magic doorway, sliding lift doors, visibility, hints
  const tmp = new THREE.Vector3();
  return dt => {
    const Q = ctx.player;
    if (active && ctx.driver !== driver && ctx.driver?.kind !== 'seat') { active = false; ctx.viewHigh = 0; targetY = null; hint.hidden = true; closePanel(); }
    if (!active && ctx.mode === 'walk' && !ctx.driver && (Q.lift ?? 0) < .6) {
      const [lu, lv] = P.local(Q.x, Q.z);
      if (lu > P.ENTRY.u0 - .12 && lu < P.ENTRY.u1 + .12 && lv > -7.62 && lv < -6.9) {
        const fx = -Math.sin(Q.yaw), fz = -Math.cos(Q.yaw);
        if (fx * P.NORMAL[0] + fz * P.NORMAL[1] > .15 || lv > -7.35) enter(lu, lv);
      }
    }
    const d2 = Math.hypot(Q.x - P.CENTRE[0], Q.z - P.CENTRE[1]);
    const farAway = d2 > 650;
    root.visible = !farAway || active; streetGroup.visible = !farAway;
    if (farAway && !active) return;
    const showShell = active || d2 < 65;
    int.visible = showShell; lift.visible = showShell; doorsGroup.visible = showShell;
    loose.visible = active;
    // lift doors: open only on the floor where the cabin is actually stopped
    const k = dt ? Math.min(1, dt * 9) : 1;
    for (const d of floorDoors) {
      const want = targetY === null && Math.abs(cabinY - d.y) < .035 ? 1 : 0;
      d.open += (want - d.open) * k; if (Math.abs(want - d.open) < .005) d.open = want;
      for (const leaf of d.leaves) leaf.mesh.position.x = leaf.baseU + (leaf.side < 0 ? -d.open : d.open) * .56;
    }
    if (active) {
      for (const e of placed) {
        const mesh = e.prop?.parts?.[0]?.mesh;
        if (mesh) mesh.visible = Math.abs(P.floorY(e.floor) - y) < 4.2;
      }
    }
    const text = clue();
    if (hint.textContent !== text) hint.textContent = text;
    if (hint.hidden !== !text) hint.hidden = !text;
  };
}
