// Shared by the two walk-in places on Piazza Verdi (layers/freud.js, layers/unibostore.js). A room is painted into two
// meshes only (flat colours by vertex, and one sheet of signs), so that furniture can become loose with carveProps at no
// extra draw call; plus the frame of a facade, the city walls a room swallows, the counter panel and the people.
import { surfacePlain, SF } from './surfaces.js';
import { cachedMaterial } from './mat-cache.js';
import * as THREE from 'three';
import { addRoom, updateRooms } from './openings.js';
import { carveProps, indoorProps } from './indoor.js';

export function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Local frame on a facade: origin on the wall line, +x to the right seen from the street, +z out of the wall
export function frameAt(origin, nx, nz) {
  const l = Math.hypot(nx, nz), yaw = Math.atan2(nx / l, nz / l), c = Math.cos(yaw), s = Math.sin(yaw), [ox, oz] = origin;
  return { x: ox, z: oz, yaw, at: (lx, lz) => [ox + lx * c + lz * s, oz - lx * s + lz * c], to: (x, z) => { const dx = x - ox, dz = z - oz; return [dx * c - dz * s, dx * s + dz * c]; } };
}

// Lamps are painted into the material: rooms have no sky light of their own
export function lamped(m, lamp) {
  m.onBeforeCompile = s => { s.uniforms.uLamp = lamp; s.fragmentShader = 'uniform float uLamp;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLamp;'); };
  m.customProgramCacheKey = () => 'verdi-lamp'; return m;
}

// One material per kind, atlas and room lamp, shared by every builder that draws with them: a street with five time-of-day
// passes (layers/quadrilatero.js, layers/moline.js) or a layer with several rooms no longer compiles the same handful of
// materials over and over. Lamped materials stay one per room because their lamp uniform is the room's own.
const noLampAtlas = new WeakMap(), lampAtlas = new WeakMap(), lampPlain = new WeakMap();
function makeFinishMaterial(kind, atlas, lamp) {
  let m;
  if (kind === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true });
  else if (kind === 'screen') m = new THREE.MeshBasicMaterial({ map: atlas.texture, alphaTest: .4, side: THREE.DoubleSide });
  else if (kind === 'glass') m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .16, roughness: .05, depthWrite: false });
  else if (kind === 'print') m = new THREE.MeshStandardMaterial({ map: atlas.texture, roughness: .7, alphaTest: .4, side: THREE.DoubleSide });
  else m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78 });
  if (lamp && kind !== 'glow' && kind !== 'screen' && kind !== 'glass') lamped(m, lamp);
  if (kind === 'wall') surfacePlain(m, SF.PLASTER);
  return m;
}
function finishMaterial(kind, atlas, lamp) {
  const usesAtlas = kind === 'print' || kind === 'screen';
  if (!lamp || kind === 'glow' || kind === 'screen' || kind === 'glass') {
    if (usesAtlas) {
      let map = noLampAtlas.get(atlas); if (!map) noLampAtlas.set(atlas, map = new Map());
      let m = map.get(kind); if (!m) map.set(kind, m = makeFinishMaterial(kind, atlas, null));
      return m;
    }
    return cachedMaterial('verdi:' + kind, () => makeFinishMaterial(kind, atlas, null));
  }
  if (usesAtlas) {
    let am = lampAtlas.get(lamp); if (!am) lampAtlas.set(lamp, am = new WeakMap());
    let map = am.get(atlas); if (!map) am.set(atlas, map = new Map());
    let m = map.get(kind); if (!m) map.set(kind, m = makeFinishMaterial(kind, atlas, lamp));
    return m;
  }
  let map = lampPlain.get(lamp); if (!map) lampPlain.set(lamp, map = new Map());
  let m = map.get(kind); if (!m) map.set(kind, m = makeFinishMaterial(kind, atlas, lamp));
  return m;
}

// atlas: { texture, size, regions: { name: [x, y, w, h] } }
export function builder(atlas) {
  const buckets = new Map(), stack = [new THREE.Matrix4()], M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), col = new THREE.Color(), E = new THREE.Euler();
  const bucket = k => { let b = buckets.get(k); if (!b) buckets.set(k, b = { pos: [], nor: [], col: [], uv: [] }); return b; };
  function push(kind, geom, x, y, z, color, rx = 0, ry = 0, rz = 0) {
    const g = geom.index ? geom.toNonIndexed() : geom, P = g.attributes.position, No = g.attributes.normal, U = g.attributes.uv, b = bucket(kind);
    M.compose(v.set(x, y, z), q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)).premultiply(stack.at(-1)); N.getNormalMatrix(M); col.set(color ?? '#fff');
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); b.pos.push(v.x, v.y, v.z); v.fromBufferAttribute(No, i).applyMatrix3(N).normalize(); b.nor.push(v.x, v.y, v.z); b.col.push(col.r, col.g, col.b); b.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); }
    g.dispose(); if (g !== geom) geom.dispose();
  }
  const B = {
    box: (w, h, d, x, y, z, color, ry = 0, rz = 0, rx = 0, kind = 'solid') => push(kind, new THREE.BoxGeometry(w, h, d), x, y, z, color, rx, ry, rz),
    cyl: (r0, r1, h, x, y, z, color, n = 8, rz = 0, rx = 0, kind = 'solid') => push(kind, new THREE.CylinderGeometry(r1, r0, h, n), x, y, z, color, rx, 0, rz),
    ball: (r, x, y, z, color, kind = 'solid') => push(kind, new THREE.SphereGeometry(r, 8, 6), x, y, z, color),
    glow: (w, h, d, x, y, z, color, ry = 0) => push('glow', new THREE.BoxGeometry(w, h, d), x, y, z, color, 0, ry),
    glass: (w, h, d, x, y, z, color = '#bfe0e8', ry = 0) => push('glass', new THREE.BoxGeometry(w, h, d), x, y, z, color, 0, ry),
    shape: (geom, x, y, z, color, ry = 0, kind = 'solid', rx = 0) => push(kind, geom, x, y, z, color, rx, ry, 0),
    // a flat piece showing one region of the sheet, facing +z before ry
    card(name, w, h, x, y, z, ry = 0, rx = 0, kind = 'print') {
      const [px, py, pw, ph] = atlas.regions[name], g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / atlas.size, 1 - (py + (1 - uv.getY(i)) * ph) / atlas.size);
      push(kind, g, x, y, z, '#ffffff', rx, ry, 0);
    },
    // everything drawn by fn is placed at (x, y, z) turned by ry
    at(x, z, ry, fn, y = 0) { stack.push(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).premultiply(stack.at(-1))); fn(); stack.pop(); },
    // meshes into group; level: the ground height they are drawn at; lamp: shared uniform (null: lit like the street)
    finish(group, level, lamp) {
      for (const [kind, b] of buckets) {
        const g = new THREE.BufferGeometry(), a = (n, d, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, s));
        a('position', b.pos, 3); a('normal', b.nor, 3); a('uv', b.uv, 2); if (kind !== 'print' && kind !== 'screen') a('color', b.col, 3); a('aGround', new Float32Array(b.pos.length / 3).fill(4096 + level), 1);
        const m = finishMaterial(kind, atlas, lamp);
        const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = kind !== 'glass'; group.add(mesh);
      }
      buckets.clear();
    },
  };
  return B;
}

// The city's own walls where a room is: the facade keeps its doorways (local x intervals on the line z = zf), and whatever
// runs through the room goes. Returns true once the buildings are there to be opened.
export function openWalls(geo, F, { zf, gaps, inRoom, centre }) {
  const [cx, cz] = F.at(...centre), list = [...geo.walls.near(cx, cz, 16)].filter(w => w.building && !w.off);
  if (!list.length) return false;
  let facade = false;
  for (const w of list) {
    let a = F.to(...w.a), b = F.to(...w.b);
    if (Math.abs(a[1] - zf) < .25 && Math.abs(b[1] - zf) < .25) {
      const lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]), cut = gaps.filter(([u0, u1]) => u1 > lo && u0 < hi).sort((p, q) => p[0] - q[0]);
      facade = true; if (!cut.length) continue;
      w.off = true; let u = lo;
      for (const [u0, u1] of cut) { if (u0 > u + .02) geo.addWall(F.at(u, zf), F.at(u0, zf), w.kind, w.building); u = u1; }
      if (hi > u + .02) geo.addWall(F.at(u, zf), F.at(hi, zf), w.kind, w.building);
      continue;
    }
    for (let k = 0; k <= 60; k++) if (inRoom(a[0] + (b[0] - a[0]) * k / 60, a[1] + (b[1] - a[1]) * k / 60)) { w.off = true; break; }
  }
  return facade;
}

// ---------------------------------------------------------------- the counter panel
let panel = null;
export function counterPanel(ctx) {
  if (panel) return panel;
  const css = document.createElement('style'); css.textContent = `
#verdi-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #f6ecdd; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(390px, calc(calc(100vw / var(--ui, 1)) - 28px)); max-height: calc(82vh / var(--ui, 1)); overflow: auto; padding: 16px 18px 14px; }
#verdi-panel[hidden] { display: none; } #verdi-panel h2 { margin: 0 0 2px; font-size: 21px; color: #8a2a1e; } #verdi-panel .vsub { margin: 0 0 10px; font-size: 12.5px; color: #6b5748; }
#verdi-panel .vrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; border-top: 1px solid #e2d3bd; font-size: 14px; } #verdi-panel .vrow small { color: #8a6f5c; margin-left: 6px; }
#verdi-panel button { border: 0; border-radius: 6px; padding: 6px 11px; background: #8a2a1e; color: #fff8ee; cursor: pointer; font: inherit; font-size: 13px; } #verdi-panel button:hover { background: #6d2017; }
#verdi-panel .vfoot { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; gap: 8px; } #verdi-panel .vmsg { min-height: 1.2em; margin: 8px 0 0; font-size: 13px; color: #7d3a25; }`;
  document.head.append(css);
  const el = document.createElement('div'); el.id = 'verdi-panel'; el.hidden = true; document.body.append(el);
  let now = null, msg = '';
  const money = () => { const m = ctx.tobacco?.state?.money ?? Infinity; return Number.isFinite(m) ? '€' + m.toFixed(2).replace('.', ',') : '∞'; };
  function draw() {
    const { title, sub, items, verb, buy, note } = now;
    el.innerHTML = `<h2>${title}</h2><p class="vsub">${sub} · portafoglio: <b>${money()}</b></p>${items.map(([n, p], i) => `<div class="vrow"><span>${n}<small>€${p.toFixed(2).replace('.', ',')}</small></span><button data-i="${i}">${verb}</button></div>`).join('')}
      <p class="vmsg">${msg}</p><div class="vfoot"><span class="vsub">${note}</span><button data-close>Chiudi</button></div>`;
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { msg = buy(items[+b.dataset.i]); draw(); });
    el.querySelector('[data-close]').onclick = close;
  }
  const close = () => { el.hidden = true; now = null; };
  addEventListener('keydown', e => { if (e.code === 'Escape' && !el.hidden) { e.stopPropagation(); close(); } });
  return panel = { open(o) { now = o; msg = ''; draw(); el.hidden = false; document.exitPointerLock?.(); }, close, get title() { return now?.title; } };
}

// ---------------------------------------------------------------- a walk-in place
// Puts the pieces together. F: frame; base: floor height; street: ground height at the doors; doors: [u0, u1, top];
// wallZ: the facade; z0: inner face of the front wall; w, far: width and depth of what is cut away behind it.
export function place(ctx, F, { base, street, doors, wallZ, x0, x1, z0, depth, top }) {
  const root = new THREE.Group(); root.position.set(F.x, 0, F.z); root.rotation.y = F.yaw; ctx.scene.add(root);
  const room = new THREE.Group(), out = new THREE.Group(), shut = new THREE.Group(); root.add(room, out, shut); room.visible = false;
  const cx = (x0 + x1) / 2, at = F.at(cx, wallZ), frame = { x: at[0], z: at[1], yaw: F.yaw, out: 1, W: x1 - x0, D: -z0 + depth, far: 70 };
  let shown = false, seen = false, open = true, onShow = () => {};
  const apply = () => { shown = seen && open; room.visible = shown; shut.visible = !shown; onShow(shown); };
  // the doorways through the facade, and the volume of the room behind it
  const holes = doors.map(([u0, u1, y]) => [u0 - cx, u1 - cx, -.4, y]);
  const door = addRoom({ ...frame, base: street, w0: z0 - wallZ - .1, w1: .65, holes, set(o) { seen = o; apply(); } });
  addRoom({ ...frame, base, w0: -depth - (wallZ - z0) - .1, w1: z0 - wallZ - .02, holes: [[x0 - cx, x1 - cx, -.2, top]], set() {} });
  return {
    root, room, out, shut, get shown() { return shown; }, get open() { return open; }, set onShow(f) { onShow = f; },
    // shut: false leaves the wall whole, so that whatever is painted on it shows as before
    setOpen(o, cut = true) { if (o === open) return; open = o; door.holes = o || cut ? holes : []; door.open = null; apply(); },
    update(dt) { if (!ctx.tobacco?.shops.length) updateRooms(ctx.camera.position, dt); },
  };
}

// Pieces of a painted group that are loose: specs in the group's coordinates (see lib/indoor.js)
export const loosen = (ctx, group, specs) => carveProps(ctx, group, specs);
export const solid = (ctx, F, lx, y, lz, hx, hy, hz, level) => indoorProps(ctx).solid(...(([x, z]) => [x, level + y, z])(F.at(lx, lz)), hx, hy, hz, F.yaw);

// People who belong to the place: spots { x, z, a (local heading), sit, role, lift }, spawned while somebody is near
export function crowd(ctx, F, base) {
  const people = new Map(), turn = a => F.yaw + a + Math.PI;           // people look along -z at yaw 0
  const height = (x, z) => base - (ctx.geo.height?.(x, z) ?? 0);
  return {
    people, turn,
    fill(wanted, maySpawn) {
      const set = new Set(wanted); let made = 0;
      for (const [s, h] of people) if (!set.has(s) || !h.alive) { if (h.alive) h.remove(); people.delete(s); }
      for (const s of set) {
        if (people.has(s) || !s.char && ((maySpawn && !maySpawn(s)) || made >= 4)) continue; const [x, z] = F.at(s.x, s.z), lift = s.out ? 0 : height(x, z) + .05;
        const h = ctx.people?.spawn?.({ x, z, yaw: turn(s.a), seed: .37 + Math.abs(s.x * 2.9 + s.z * 1.7) % 9, age: 1, character: s.char });
        if (!h) { if (s.char) continue; break; } made++;
        h.set(x, z, turn(s.a), lift); h.setPose(s.sit ? 'sit' : 'stand'); people.set(s, h);
      }
    },
    move(s, lx, lz, a, walking) {
      const h = people.get(s); if (!h?.alive || h.person.home || h.person.state !== 'script') return;
      const [x, z] = F.at(lx, lz); h.set(x, z, turn(a), height(x, z) + .05);
      if (walking !== s.walking) { s.walking = walking; h.setPose(walking ? 'walk' : 'stand'); } h.person.sp = walking ? .9 : 0;
    },
    count: role => [...people].filter(([s, h]) => s.role === role && h.alive).length,
  };
}
