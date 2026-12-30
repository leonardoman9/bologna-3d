import { uiScale } from '../lib/ui-scale.js';
// Circular minimap in the corner: clear streets with names, squares, buildings, the route and buses/trams.
// Heading-up: whatever the camera looks at is up, on foot and in vehicles; the N travels round the rim.
// To turn on every frame at almost no cost, the city is painted once, north up, into a picture larger than the circle; each frame
// only turns and slides that picture, and draws names, route, vehicles and N on top. It is painted again after some 45 m.
// Everything is drawn from the city tiles that are already loaded for collisions, so it costs no extra data.
import { legStyle, beside } from '../lib/navigation-data.js';
import { Sprites, STREET } from '../lib/map-sprites.js';
import { enterable } from '../lib/visitabili.js';
import { createMinimapGate } from '../lib/minimap-key.js';
export async function add(ctx) {
  const css = document.createElement('style');
  css.textContent = `#minimap { position: fixed; left: 16px; bottom: calc(44px + env(safe-area-inset-bottom)); width: 188px; height: 188px; border-radius: 50%; overflow: hidden; z-index: 2; pointer-events: none; box-shadow: 0 3px 16px #2b1d1650, inset 0 0 0 2px #fffaf1cc; background: #e7dcc8; }
  #minimap canvas { width: 100%; height: 100%; display: block; }
  #minimap-info { position: fixed; left: 16px; bottom: calc(240px + env(safe-area-inset-bottom)); z-index: 2; padding: 3px 8px; border-radius: 6px; background: #2b1d16b3; color: #fff8ee; font-size: 12px; line-height: 1.3; pointer-events: none; white-space: nowrap; }
  #minimap-info[hidden] { display: none; }
  @media (max-width: 640px) { #minimap { width: 132px; height: 132px; left: 10px; bottom: calc(158px + env(safe-area-inset-bottom)); } #minimap-info { left: 10px; bottom: calc(296px + env(safe-area-inset-bottom)); } }
  #minimap-info.on-map { bottom: calc(16px + env(safe-area-inset-bottom)); font-size: 15px; padding: 7px 12px; line-height: 1.5; }
  @media (max-height: 560px) and (min-width: 641px) { #minimap { width: 138px; height: 138px; left: 16px; bottom: 40px; } }`;
  document.head.append(css);
  const box = document.createElement('div'); box.id = 'minimap'; box.setAttribute('aria-hidden', 'true');
  const cv = document.createElement('canvas');
  box.append(cv); document.body.append(box);
  const info = document.createElement('div'); info.id = 'minimap-info'; info.hidden = true; document.body.append(info);
  const g = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, baseVer = 0; const S = new Sprites(), bcv = document.createElement('canvas'), b = bcv.getContext('2d'), base = { ok: false, x: 0, z: 0, k: 1, key: '' };
  const resize = () => { const r = box.getBoundingClientRect(); const px = Math.min(2, devicePixelRatio || 1); DPR = px * uiScale(); W = Math.max(1, Math.round(r.width * px)); H = Math.max(1, Math.round(r.height * px)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } baseVer++; };
  addEventListener('resize', () => { resize(); S.reset(DPR); base.ok = false; });

  // Cached vector paths per tile (world coordinates in metres): buildings, squares, streets and street-name anchors.
  const cache = new Map(), TILE = 500;
  const ROAD = { primary: 2, secondary: 2, tertiary: 2, residential: 1, unclassified: 1, living_street: 1, pedestrian: 1, service: 1, busway: 2 };
  const widthFor = k => k === 2 ? 12 : k === 1 ? 7 : 2.4;
  function pathsFor(key, t) {
    let p = cache.get(key); if (p) return p;
    const buildings = new Path2D(), squares = new Path2D(), roads = [new Path2D(), new Path2D(), new Path2D()], labels = [];
    for (const b of t.b) { for (const ring of b.p) { ring.forEach((q, i) => i ? buildings.lineTo(q[0], q[1]) : buildings.moveTo(q[0], q[1])); buildings.closePath(); } }
    for (const a of t.a) for (const ring of a.p) { ring.forEach((q, i) => i ? squares.lineTo(q[0], q[1]) : squares.moveTo(q[0], q[1])); squares.closePath(); }
    for (const s of t.s) { const cls = s.cov ? 2 : /^(footway|path|steps|cycleway|track)$/.test(s.k) ? 2 : (ROAD[s.k] || 1) - 1, path = roads[cls];
      s.p.forEach((q, i) => i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1]));
      if (s.n && s.p.length > 1 && cls < 2) { let bi = 0, bl = 0; for (let i = 1; i < s.p.length; i++) { const L = Math.hypot(s.p[i][0] - s.p[i-1][0], s.p[i][1] - s.p[i-1][1]); if (L > bl) { bl = L; bi = i; } } if (bl > 12) { const a = s.p[bi-1], b = s.p[bi]; labels.push({ n: s.n, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, dx: (b[0] - a[0]) / bl, dz: (b[1] - a[1]) / bl, rank: cls === 0 ? 2 : 1 }); } }
    }
    p = { buildings, squares, roads, labels }; cache.set(key, p); return p;
  }
  const WALK = 155, RIDE = 210, SPARE = 65, EXT = RIDE + SPARE;                       // metres shown on foot and in a vehicle; extra strip painted around
  function around(x, z) { const out = []; for (const [key, t] of ctx.tiles.subs) { const [i, j] = key.split(',').map(Number); if (Math.abs((i + .5) * TILE - x) < EXT + TILE / 2 && Math.abs((j + .5) * TILE - z) < EXT + TILE / 2) out.push([key, t]); } return out; }
  function paint(px, pz, tiles, key) {       // the city, north up
    const k = W / 2 / WALK * 1.15, size = Math.ceil(EXT * 2 * k); if (bcv.width !== size) bcv.width = bcv.height = size; Object.assign(base, { ok: true, x: px, z: pz, k, key }); baseVer++;
    b.setTransform(1, 0, 0, 1, 0, 0); b.fillStyle = '#e7dcc8'; b.fillRect(0, 0, size, size); b.setTransform(k, 0, 0, k, size / 2 - px * k, size / 2 - pz * k); b.lineJoin = b.lineCap = 'round';
    const paths = tiles.map(([key, t]) => pathsFor(key, t));
    // squares, buildings, then roads with a darker casing so the carriageway stands out clearly
    b.fillStyle = '#d9c9ae'; for (const p of paths) b.fill(p.squares);
    b.fillStyle = '#b49f88'; for (const p of paths) b.fill(p.buildings, 'evenodd');
    b.strokeStyle = '#b9a88f'; b.lineWidth = 2.2; b.setLineDash([4, 3.5]); for (const p of paths) b.stroke(p.roads[2]); b.setLineDash([]);
    b.strokeStyle = '#a89680'; for (let cls = 0; cls < 2; cls++) { b.lineWidth = widthFor(cls === 0 ? 1 : 2) + 3; for (const p of paths) b.stroke(p.roads[cls]); }
    b.strokeStyle = '#f7f0e2'; b.lineWidth = widthFor(1); for (const p of paths) b.stroke(p.roads[1]);
    b.strokeStyle = '#fffaf0'; b.lineWidth = widthFor(2); for (const p of paths) b.stroke(p.roads[0]);
  }
  // Street names: chosen four times a second, those already there first. Distances from the centre do not change when the map turns,
  // so turning on the spot never makes a name appear or vanish.
  const STYLE = 'street4', FS = STREET[4]; let names = [], routePath = null, scaleOf = 0, otherOf = null, routeOf = null, wayOf = null, wayPath = null;
  function choose(tiles, px, pz, k, R) {
    const taken = [], room = (l, m) => { const x = (l.x - px) * k, y = (l.z - pz) * k, d = Math.hypot(x, y); if ((Math.abs(x * l.dz - y * l.dx) < 15 * DPR - m && Math.abs(x * l.dx + y * l.dz) < l.r + 8 * DPR - m) || d + l.r > R - 3 * DPR + m || taken.some(q => Math.hypot(q.sx - x, q.sy - y) < (q.r + l.r) * .78 - m)) return false; l.sx = x; l.sy = y; taken.push(l); return true; };
    for (const l of names) l.on = l.on && room(l, 5 * DPR);
    const cand = []; for (const [key, t] of tiles) for (const l of pathsFor(key, t).labels) { const d = Math.hypot(l.x - px, l.z - pz); if (d * k < R && !names.some(q => q.src === l && q.on)) cand.push({ l, d }); }
    cand.sort((a, c) => (c.l.rank - a.l.rank) || (a.d - c.d));
    for (const { l } of cand) { if (taken.length >= 7) break; const old = names.find(q => q.src === l), n = old || { src: l, text: l.n, x: l.x, z: l.z, dx: l.dx, dz: l.dz, r: Math.max(S.width(l.n, STYLE) * .5, FS * 1.2) * DPR + 2, a: 0, flip: null }; if (taken.some(q => q.text === n.text) || !room(n, 0)) continue; n.on = true; if (!old) names.push(n); }
    names = names.filter(n => n.on || n.a > 0);
  }
  let slow = 1, range = WALK, tiles = [], shown = null;
  // Points of interest selected in the menu, with the same little signs as the big map (no names)
  let poiLists = new Map(), poiVersion = 0, poiAt = 0, poiOrder = null, poiCats = null, usedX = [], usedY = [], coneGrad = null, coneR = 0;
  function poisFor(c) { const now = performance.now(); if (now - poiAt > 1000) { poiLists = new Map(); poiAt = now; poiVersion++; } let l = poiLists.get(c.id); if (!l) { try { l = (typeof c.list === 'function' ? c.list() : c.list) || []; } catch { l = []; } poiLists.set(c.id, l); poiVersion++; } return l; }
  const sortedCats = cats => { if (poiOrder && poiCats === cats && poiOrder.length === cats.length) return poiOrder; poiCats = cats; poiOrder = [...cats].sort((a, b) => (a.level ?? -1) - (b.level ?? -1)); return poiOrder; };
  const gate = createMinimapGate(); let spriteMiss = false;
  // For the navigators of the cars (lib/fp-cockpit.js): the streets and the route alone, heading up, on their own canvas.
  // The corners reach as far as the painted city does just before it is painted again.
  ctx.minimap = {
    draw(g, w, h, yaw) {
      if (!base.ok) return false; const f = Math.hypot(w, h) / 2 / (EXT - 46), c = Math.cos(yaw), s = Math.sin(yaw), px = ctx.player.x, pz = ctx.player.z, half = bcv.width / 2 / base.k, nav = ctx.nav, u = Math.min(w, h) / 100;
      g.setTransform(f * c, f * s, -f * s, f * c, w / 2 - f * (c * px - s * pz), h / 2 - f * (s * px + c * pz)); g.drawImage(bcv, base.x - half, base.z - half, half * 2, half * 2);
      g.lineJoin = g.lineCap = 'round'; const line = (path, colour) => { g.strokeStyle = '#fff8ee'; g.lineWidth = 8 * u / f; g.stroke(path); g.strokeStyle = colour; g.lineWidth = 5 * u / f; g.stroke(path); };
      // from the car to where the route begins: solid on its own street, dotted across a square or a yard
      const join = (p, colour) => { const gap = Math.hypot(p[0] - px, p[1] - pz), path = new Path2D(); path.moveTo(px, pz); path.lineTo(p[0], p[1]); if (gap > 14) g.setLineDash([.1, 9 * u / f]); line(path, colour); g.setLineDash([]); };
      if (nav?.goalRoute?.points?.length) join(nav.goalRoute.points[0], '#e8590c'); if (nav?.route?.points?.length && nav.route.legs?.length) join(nav.route.points[0], legStyle(nav.route.legs[0].mode, nav.route.legs.length, false).colour);
      if (nav?.goalRoute?.points?.length && wayPath) line(wayPath, '#e8590c');
      if (nav?.route?.points?.length && routePath) for (const { path, look } of routePath) line(path, look.colour);
      if (nav?.waypoint) { g.beginPath(); g.arc(nav.waypoint.x, nav.waypoint.z, 5 * u / f, 0, 7); g.fillStyle = '#e03a2f'; g.fill(); }
      return true;
    },
  };
  return dt => {
    const walk = ctx.mode === 'walk'; if (walk !== shown) { shown = walk; box.style.display = walk ? '' : 'none'; info.hidden = true; slow = 1; if (walk) { resize(); if (S.ss < DPR * 1.5) S.reset(DPR); } } info.classList.toggle('on-map', !walk);
    slow += dt; const often = slow > .25; if (often) slow = 0;
    if (often) { const nav = ctx.nav, rt = nav?.route; let text = ''; if (nav?.waypoint && nav.status) text = nav.status; else if (rt?.points?.length && nav.waypoint) {
      const line = r => `${r.label} · ${(r.distance / 1000).toFixed(2).replace('.', ',')} km · ~${Math.max(1, Math.round(r.time / 60))} min`, other = nav.transit;
      // two choices: one line each, in the colour of its line on the map, the quicker one said
      text = other ? `🔵 ${line(rt)}${rt.time <= other.time ? ' ✓' : ''}\n🟠 ${line(other)}${other.time < rt.time ? ' ✓' : ''}` : line(rt); }
      if (info.textContent !== text) info.textContent = text; info.style.whiteSpace = 'pre-line'; info.hidden = !text; }
    if (!walk) return;      // the big map shows the times and distances too, not the little one
    if (W < 8 || H < 8) { resize(); if (W < 8 || H < 8) return; }
    const px = ctx.player.x, pz = ctx.player.z, R = W / 2, goal = ctx.driver ? RIDE : WALK; range += (goal - range) * (1 - Math.exp(-dt * 5)); if (Math.abs(goal - range) < .1) range = goal; const k = R / range;
    // Heading of the camera of this very frame: the gaze on foot, the driving or passenger view in a vehicle
    const e = ctx.camera.matrixWorld.elements; ctx.camera.updateMatrixWorld(); const fl = Math.hypot(e[8], e[10]), c = fl > 1e-4 ? e[10] / fl : 1, s = fl > 1e-4 ? e[8] / fl : 0;     // cosine and sine of the yaw
    if (often || !base.ok) tiles = around(px, pz);
    const far = Math.max(Math.abs(px - base.x), Math.abs(pz - base.z)) > 45; if (often || far || !base.ok) { if (far) tiles = around(px, pz); const key = tiles.map(t => t[0]).join('|'); if (far || !base.ok || (key !== base.key && often)) paint(px, pz, tiles, key); }
    if (often) choose(tiles, px, pz, R / goal, R);
    // Exact-state redraw gate: everything the canvas below reads is recorded; while any street name is fading or
    // flipping, or a sprite is still waiting for its drawing budget, draw every frame as before. No marker can stay stale.
    const nav = ctx.nav, way = nav?.goalRoute?.points, pts = nav?.route?.points, other = nav?.transit, wp = nav?.waypoint;
    const ent = enterable(ctx), cats = ctx.poi?.cats ? sortedCats(ctx.poi.cats) : null, marks = ctx.missions?.markers;
    if (cats && ctx.poi?.active?.size) for (let ci = 0; ci < cats.length; ci++) { const cat = cats[ci]; if (!cat.always && !cat.own && ctx.poi.active.has(cat.id)) poisFor(cat); }
    let anim = false;
    for (let ni = 0; ni < names.length; ni++) { const l = names[ni], ux = l.dx * c - l.dz * s; const flip = l.flip === null ? ux < 0 : l.flip, wrong = ux * (flip ? -1 : 1) < -.3; if (l.a !== (l.on && !wrong ? 1 : 0) || wrong && l.a <= 0) { anim = true; break; } }
    gate.begin();
    gate.num(W); gate.num(H); gate.num(DPR); gate.num(baseVer); gate.ref(base.key); gate.num(base.ok ? 1 : 0);
    gate.num(px); gate.num(pz); gate.num(c); gate.num(s); gate.num(range); gate.num(k); gate.num(goal); gate.ref(ctx.driver || null);
    gate.ref(nav?.route || null); gate.ref(nav?.goalRoute || null); gate.ref(way || null); gate.ref(pts || null); gate.ref(other || null); gate.ref(wp || null); if (wp) { gate.num(wp.x); gate.num(wp.z); } gate.ref(ent);
    gate.ref(cats || null); gate.num(cats ? cats.length : 0); gate.num(ctx.poi?.active?.size ?? 0);
    if (cats) for (let ci = 0; ci < cats.length; ci++) { const cat = cats[ci], act = !cat.always && !cat.own && !!ctx.poi?.active?.has(cat.id); gate.ref(cat); gate.ref(cat.icon || ''); gate.ref(cat.color || ''); gate.ref(cat.glyph || ''); gate.num(cat.always ? 1 : 0); gate.num(cat.own ? 1 : 0); gate.num(act ? 1 : 0); gate.ref(cat.id); if (act) { const l = poisFor(cat); gate.ref(l); gate.num(l.length); } }
    gate.num(poiVersion);
    gate.num(marks ? marks.length : 0); if (marks) for (let mi = 0; mi < marks.length; mi++) { const m = marks[mi]; gate.ref(m); gate.num(m.x); gate.num(m.z); gate.ref(m.kind); gate.ref(m.label || ''); }
    gate.num(names.length); for (let ni = 0; ni < names.length; ni++) { const l = names[ni], ux = l.dx * c - l.dz * s; const flip = l.flip === null ? ux < 0 : l.flip, wrong = ux * (flip ? -1 : 1) < -.3; gate.ref(l.src); gate.ref(l.text); gate.num(l.x); gate.num(l.z); gate.num(l.dx); gate.num(l.dz); gate.num(l.on ? 1 : 0); gate.num(l.a); gate.num(l.flip === null ? -1 : l.flip ? 1 : 0); gate.num(wrong ? 1 : 0); }
    const tl = ctx.transit?.list;
    if (tl) for (let vi = 0; vi < tl.length; vi++) { const v = tl[vi], q = v.sec[0]; if (Math.hypot(q.x - px, q.z - pz) > range - 4) continue; gate.ref(v); gate.num(q.x); gate.num(q.z); gate.num(v.r.type.tram ? (v.r.line.ref === 'Verde' ? 1 : 0) : 2); }
    const pending = anim || spriteMiss;
    const changed = gate.changed(); if (!pending && !changed) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#e7dcc8'; g.fillRect(0, 0, W, H);      // the box itself cuts the circle
    spriteMiss = false;
    // World -> screen: slide the player to the centre, turn so that the gaze points up
    const world = () => g.setTransform(k * c, k * s, -k * s, k * c, R - k * (c * px - s * pz), R - k * (s * px + c * pz));
    world(); const half = bcv.width / 2 / base.k; g.drawImage(bcv, base.x - half, base.z - half, half * 2, half * 2);
    if (way?.length) {      // to what is followed
      if (wayOf !== way) { wayOf = way; wayPath = new Path2D(); for (let i = 0; i < way.length; i++) i ? wayPath.lineTo(way[i][0], way[i][1]) : wayPath.moveTo(way[i][0], way[i][1]); }
      g.lineJoin = g.lineCap = 'round'; g.setLineDash([]); g.strokeStyle = '#fff8ee'; g.lineWidth = 9 / k; g.stroke(wayPath); g.strokeStyle = '#e8590c'; g.lineWidth = 5.8 / k; g.stroke(wayPath);
    }
    if (pts?.length) {
      // the sideways shift is in screen pixels, so the paths are made again when the zoom has changed enough
      if (routeOf !== pts || otherOf !== other || other && Math.abs(k / scaleOf - 1) > .05) { routeOf = pts; otherOf = other; scaleOf = k;
        routePath = [[other, 1], [nav.route, other ? -1 : 0]].flatMap(([route, side]) => (route?.legs || []).map(l => { const path = new Path2D(); (side ? beside(l.points, side * 3.4 / k) : l.points).forEach((p, i) => i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])); return { path, look: legStyle(l.mode, route.legs.length, side > 0) }; })); }
      g.lineJoin = g.lineCap = 'round';
      g.setLineDash([]); g.strokeStyle = '#fff8ee'; g.lineWidth = 9 / k; for (const { path } of routePath) g.stroke(path);
      for (const { path, look } of routePath) { g.setLineDash(look.dash.map(v => v * DPR / k)); g.strokeStyle = look.colour; g.lineWidth = 5.8 / k; g.stroke(path); }
      g.setLineDash([]);
    }
    if (wp) { g.beginPath(); g.arc(wp.x, wp.z, 5.5 / k, 0, Math.PI * 2); g.fillStyle = '#e03a2f'; g.fill(); g.lineWidth = 2 / k; g.strokeStyle = '#fff8ee'; g.stroke(); }
    // places one can walk into: the same amber building as on the big map
    g.beginPath(); for (const e of ent) { if (Math.hypot(e.poly[0][0] - px, e.poly[0][1] - pz) > range + 140) continue; e.poly.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); }
    g.fillStyle = 'rgba(255,170,40,.6)'; g.fill(); g.lineWidth = 1.6 * DPR / k; g.strokeStyle = '#e8590c'; g.stroke();
    // buses and trams around the player
    if (tl) for (let vi = 0; vi < tl.length; vi++) { const v = tl[vi], e = v.sec[0]; if (Math.hypot(e.x - px, e.z - pz) > range - 4) continue;
      const tram = v.r.type.tram; g.fillStyle = tram ? (v.r.line.ref === 'Verde' ? '#2f8f46' : '#c8202a') : '#c07a22';
      g.beginPath(); g.arc(e.x, e.z, tram ? 4.2 : 3.2, 0, Math.PI * 2); g.fill(); g.lineWidth = 1; g.strokeStyle = '#fff8ee'; g.stroke(); }
    // street names lie along their street but are never upside down: past the vertical they fade, turn round and come back
    S.frame(2); for (const l of names) {
      const ux = l.dx * c - l.dz * s, uy = l.dx * s + l.dz * c; if (l.flip === null) l.flip = ux < 0; const q = l.flip ? -1 : 1, wrong = ux * q < -.3, spr = S.get(STYLE, l.text); if (!spr) { spriteMiss = true; continue; }
      l.a = l.on && !wrong ? Math.min(1, l.a + dt / .2) : Math.max(0, l.a - dt / .15); if (wrong && l.a <= 0) l.flip = !l.flip; if (l.a <= 0) continue;
      const x = (l.x - px) * k, y = (l.z - pz) * k; g.globalAlpha = l.a; g.setTransform(ux * q * DPR, uy * q * DPR, -uy * q * DPR, ux * q * DPR, R + x * c - y * s, R + x * s + y * c); g.drawImage(spr.c, spr.x, spr.y, spr.w, spr.h);
    }
    // the signs of the places, upright and apart from one another: stops give way to everything else
    if (cats && ctx.poi?.active?.size) { let used = 0; const gap = 12 * DPR;
      for (let ci = 0; ci < cats.length; ci++) { const cat = cats[ci]; if (cat.always || cat.own || !ctx.poi.active.has(cat.id)) continue;
        const spr = S.get(cat.icon || 'sign:' + cat.glyph, '', cat.color || '#a8432a'); if (!spr) { spriteMiss = true; continue; } const f = DPR * (cat.icon && !cat.icon.startsWith('sign:') ? .55 : .5), list = poisFor(cat);
        for (let ei = 0; ei < list.length; ei++) { const e = list[ei], items = cat.split && e.parts ? e.parts : [e]; for (let qi = 0; qi < items.length; qi++) { const q = items[qi], x = (q.x - px) * k, y = (q.z - pz) * k, X = R + x * c - y * s, Y = R + x * s + y * c;
          if (Math.hypot(X - R, Y - R) > R - 8 * DPR) continue;
          let clash = false; for (let ui = 0; ui < used; ui++) if (Math.abs(usedX[ui] - X) < gap && Math.abs(usedY[ui] - Y) < gap) { clash = true; break; } if (clash) continue; usedX[used] = X; usedY[used] = Y; used++;
          g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(spr.c, X + spr.x * f, Y + spr.y * f, spr.w * f, spr.h * f); } } } }
    // the missions: on the rim when farther than the circle shows
    if (marks) for (let i = 0; i < marks.length; i++) { const m = marks[i]; if (m.kind !== 'goal' && ctx.poi?.active?.has('missioni') === false) continue; const x = (m.x - px) * k, y = (m.z - pz) * k; let X = x * c - y * s, Y = x * s + y * c; const d = Math.hypot(X, Y), edge = R - 9 * DPR; if (d > edge) { X *= edge / d; Y *= edge / d; }
      const q = m.kind === 'offer' ? .7 : 1; g.setTransform(q, 0, 0, q, R + X, R + Y); g.globalAlpha = m.kind === 'offer' ? .8 : 1; g.beginPath(); g.moveTo(0, -7 * DPR); g.lineTo(6 * DPR, 0); g.lineTo(0, 7 * DPR); g.lineTo(-6 * DPR, 0); g.closePath(); g.fillStyle = m.kind === 'goal' ? '#e8590c' : '#ffb020'; g.fill(); g.lineWidth = 2 * DPR; g.strokeStyle = '#fff8ee'; g.stroke(); }
    // the player: always in the centre, always pointing up
    g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, R, R);
    if (coneR !== R) { coneR = R; coneGrad = g.createRadialGradient(0, 0, 2, 0, 0, R * .55); coneGrad.addColorStop(0, '#a8432a55'); coneGrad.addColorStop(1, '#a8432a00'); }
    g.fillStyle = coneGrad; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * .55, -Math.PI / 2 - .48, -Math.PI / 2 + .48); g.closePath(); g.fill();
    const size = Math.max(6, R * .095); g.beginPath(); g.moveTo(0, -size * 1.25); g.lineTo(size * .82, size * .9); g.lineTo(0, size * .48); g.lineTo(-size * .82, size * .9); g.closePath(); g.fillStyle = '#a8432a'; g.strokeStyle = '#fff8ee'; g.lineWidth = Math.max(1.2, DPR * 1.1); g.lineJoin = 'miter'; g.fill(); g.stroke();
    // soft inner rim, and north where it really is
    g.strokeStyle = '#2b1d1630'; g.lineWidth = 2 * DPR; g.beginPath(); g.arc(0, 0, R - DPR, 0, Math.PI * 2); g.stroke();
    const nr = R - 11 * DPR; g.beginPath(); g.arc(s * nr, -c * nr, 8 * DPR, 0, Math.PI * 2); g.fillStyle = '#fffaf1ee'; g.fill(); g.lineWidth = DPR; g.strokeStyle = '#a8432a'; g.stroke();
    g.font = `700 ${11 * DPR}px "Helvetica Neue",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#a8432a'; g.fillText('N', s * nr, -c * nr + .5 * DPR);
  };
}
