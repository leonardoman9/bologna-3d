// Labels on the M map: street names change with the zoom (all streets close up, only the main roads far out), neighbourhoods and
// districts appear as you zoom away, points of interest come from the menu layer (ctx.poi).
// Two separate jobs. draw(): on every frame, everything already on the map is projected again with the camera of that same frame, so
// it sticks to the ground. choose(): five times a second, which labels are on the map. Those already there stay while they still
// fit; the others fade in and out. The choice also covers a band outside the window, so names slide in from the edges.
import { MapView } from '../lib/map-view.js';
import { Sprites, STREET } from '../lib/map-sprites.js';
import { enterable } from '../lib/visitabili.js';
const ZONES = [
  // [name, x, z, kind, minHeight], most important first. Quartieri and zones sit at the centre of their official boundaries
  // (Comune di Bologna open data: quartieri-di-bologna, zone-del-comune-di-bologna, CC BY 4.0)
  ['Centro Storico', 0, 0, 'quartiere', 320], ['Porto-Saragozza', -2520, 1390, 'quartiere', 380], ['Santo Stefano', -1000, 3890, 'quartiere', 380],
  ['San Donato-San Vitale', 4080, -1690, 'quartiere', 400], ['Savena', 2760, 2820, 'quartiere', 430], ['Navile', 200, -4100, 'quartiere', 430], ['Borgo Panigale-Reno', -5770, -2740, 'quartiere', 470],
  ['Università', 610, -510, 'zone', 260], ['Fiera', 1650, -2100, 'zone', 300], ['Bolognina', 290, -2590, 'zone', 260],
  ['Colli', -1460, 4560, 'zone', 420], ['Corticella', 1960, -4900, 'zone', 520], ['Barca', -4010, -240, 'zone', 420], ['Mazzini', 3770, 1900, 'zone', 380],
  ['Santa Viola', -3320, -1650, 'zone', 420], ['Saffi', -1790, -1140, 'zone', 380], ['Lame', -1420, -4060, 'zone', 520], ['Murri', 1720, 1510, 'zone', 380],
  ['San Donato', 3990, -2700, 'zone', 520], ['San Vitale', 4220, -230, 'zone', 520], ['San Ruffillo', 1740, 3750, 'zone', 520], ['Costa Saragozza', -3060, 2310, 'zone', 520], ['Borgo Panigale', -6180, -3130, 'zone', 520],
];
const EVERY = .2, FADE = .2, BAND = 170, RANK_H = [1e9, 1250, 700, 400, 230];
// Oriented boxes already taken on the screen; hit() is a separating-axis test with a quick first check
class Boxes {
  constructor() { this.n = 0; this.a = new Float64Array(8 * 256); }
  clear() { this.n = 0; }
  add(x, y, hw, hh, c = 1, s = 0) { if ((this.n + 1) * 8 > this.a.length) { const b = new Float64Array(this.a.length * 2); b.set(this.a); this.a = b; } const a = this.a, i = this.n++ * 8; a[i] = x; a[i+1] = y; a[i+2] = hw; a[i+3] = hh; a[i+4] = c; a[i+5] = s; a[i+6] = Math.abs(c)*hw + Math.abs(s)*hh; a[i+7] = Math.abs(s)*hw + Math.abs(c)*hh; }
  hit(x, y, hw, hh, c = 1, s = 0) {
    const a = this.a, ex = Math.abs(c)*hw + Math.abs(s)*hh, ey = Math.abs(s)*hw + Math.abs(c)*hh;
    for (let i = 0, e = this.n * 8; i < e; i += 8) {
      const dx = a[i] - x, dy = a[i+1] - y; if (Math.abs(dx) >= a[i+6] + ex || Math.abs(dy) >= a[i+7] + ey) continue;
      const C = a[i+4], S = a[i+5], cc = Math.abs(c*C + s*S), cs = Math.abs(c*S - s*C), W = a[i+2], H = a[i+3];
      if (Math.abs(dx*c + dy*s) < hw + W*cc + H*cs && Math.abs(dy*c - dx*s) < hh + W*cs + H*cc && Math.abs(dx*C + dy*S) < W + hw*cc + hh*cs && Math.abs(dy*C - dx*S) < H + hw*cs + hh*cc) return true;
    }
    return false;
  }
}
export async function add(ctx) {
  const css = document.createElement('style'); css.textContent = '#street-map { position: fixed; inset: 0; z-index: 1; pointer-events: none; }'; document.head.append(css);
  const cv = document.createElement('canvas'); cv.id = 'street-map'; cv.setAttribute('aria-hidden', 'true'); cv.style.display = 'none'; document.body.append(cv);      // after #nav-map: the route runs under the names and the player
  const g = cv.getContext('2d'), V = new MapView(ctx), S = new Sprites(), B = new Boxes(), ground = (x, z) => (ctx.geo.height?.(x, z) ?? 0) + .25;
  const zones = ZONES.map(([text, x, z, kind, minH]) => ({ text, x, y: ground(x, z), z, kind, minH, a: 0, on: false, color: kind === 'zone' ? '#5b2d1c' : '#7a2a1c' }));
  // street names: compact anchors from data/streetnames.json ([name, rank, x, z, dx, dz]), indexed on a 250 m grid
  let names = [], anchors = [], high = new Float32Array(0); const grid = new Map(), CELL = 250, gkey = (i, j) => i * 100000 + j;
  try { const data = await ctx.json('streetnames'); names = data.names || []; anchors = data.r || []; high = new Float32Array(anchors.length).fill(NaN); anchors.forEach((a, i) => { const k = gkey(Math.floor(a[2] / CELL), Math.floor(a[3] / CELL)), l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); }); } catch (e) { console.warn('street names:', e.message); }
  // Places one can walk into (lib/visitabili.js): their buildings are tinted on the big map
  let enter = [];
  let dpr = 1, W = 1, H = 1;
  const resize = () => { const d = Math.min(2, devicePixelRatio || 1); if (d !== dpr || !S.map.size) S.reset(d); dpr = d; W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px'; wait = 0; };
  let wait = 0, frame = 0, active = -1; addEventListener('resize', resize); resize();

  // ---- choosing
  const streets = new Map(), pois = new Map(), used = new Map(), cand = [], lists = new Map();
  const inside = m => V.x > -m && V.x < W + m && V.y > -m && V.y < H + m;
  const zoneScale = (z, h) => z.kind === 'quartiere' ? Math.min(1.35, .78 + h / 1600) : Math.min(1.2, .85 + h / 2200), iconScale = h => Math.max(.82, Math.min(1.1, 1.22 - h / 3400));
  const listOf = c => { let q = lists.get(c.id); const now = performance.now(); if (!q || now - q.t > 1000) { let l; try { l = (typeof c.list === 'function' ? c.list() : c.list) || []; } catch { l = []; } if (!q) lists.set(c.id, q = {}); q.t = now; q.l = l; } return q.l; };
  function choosePoi(h) {
    const cats = ctx.poi ? ctx.poi.cats : [], on = ctx.poi?.active, seen = ++frame, k = iconScale(h);
    for (const p of pois.values()) p.was = p.on;
    for (let level = 0; level < 3; level++) {                 // pills and stations first, then trams, then buses
      const fresh = cand; fresh.length = 0;
      for (const c of cats) {
        if (c.always || c.own || !on.has(c.id) || (c.level || 0) !== level) continue;
        const split = c.split && h < c.split * (c.isSplit ? 1.12 : 1); c.isSplit = split; let shown = 0;
        for (const e of listOf(c)) for (const q of split && e.parts ? e.parts : [e]) {
          const key = c.id + '|' + e.name + '|' + Math.round(q.x) + '|' + Math.round(q.z); let p = pois.get(key);
          if (!V.at(q.x, p ? p.y : ground(q.x, q.z), q.z) || !inside(p ? BAND + 60 : BAND)) continue;
          if (!p) { p = { key, c, text: e.name, x: q.x, y: ground(q.x, q.z), z: q.z, a: 0, na: 0, on: false, was: false, name: false, icon: c.icon, hw: c.icon ? S.iconR(c.icon) : S.width(e.name, 'pill') / 2 + 18, hh: c.icon ? S.iconR(c.icon) : 13 }; pois.set(key, p); }
          p.seen = seen; p.sx = V.x; p.sy = V.y; p.on = false;
          if (p.was && !B.hit(p.sx, c.icon ? p.sy : p.sy - 11, p.hw * (c.icon ? k : 1) - 3, p.hh * (c.icon ? k : 1) - 3)) { p.on = true; shown++; put(p, k); } else if (!p.was) { p.k = Math.hypot(V.x - W/2, V.y - H/2); fresh.push(p); }
        }
        c.room = (c.max ?? (c.icon ? 260 : 40)) - shown;
      }
      fresh.sort((a, b) => a.k - b.k);
      for (const p of fresh) { const f = p.icon ? k : 1; if (p.c.room <= 0 || B.hit(p.sx, p.icon ? p.sy : p.sy - 11, p.hw * f + 3, p.hh * f + 3)) continue; p.on = true; p.c.room--; put(p, k); }
      // names of the icons, where there is room: a missing name never hides an icon
      for (let pass = 0; pass < 2; pass++) for (const p of pois.values()) {
        if (!p.icon || (p.c.level || 0) !== level || (pass === 0) !== p.name) continue; const want = p.on && p.seen === seen && h < p.c.names * (p.name ? 1.1 : 1), w = S.width(p.text, 'name') / 2, x = p.sx + p.hw * k + 5 + w, m = p.name ? -2 : 3;
        if (want && !B.hit(x, p.sy, w + m, 7 + m)) { p.name = true; B.add(x, p.sy, w + 1, 8); } else p.name = false;
      }
    }
    for (const p of pois.values()) if (p.seen !== seen) { p.on = false; if (p.a <= 0) pois.delete(p.key); }
  }
  const put = (p, k) => p.icon ? B.add(p.sx, p.sy, p.hw * k, p.hh * k) : B.add(p.sx, p.sy - 11, p.hw, p.hh);
  // Position and direction of a street name on the screen; false when it is too far or too flat to read
  function place(l, min) {
    if (!V.at(l.x + l.dx * 7, l.y, l.z + l.dz * 7)) return false; const ax = V.x, ay = V.y; if (!V.at(l.x - l.dx * 7, l.y, l.z - l.dz * 7)) return false; const bx = V.x - ax, by = V.y - ay, n = Math.hypot(bx, by); if (n < min) return false;
    if (!V.at(l.x, l.y, l.z)) return false; l.sx = V.x; l.sy = V.y; l.c = bx / n; l.s = by / n; return true;
  }
  const reads = l => l.c > 0 || (l.c === 0 && l.s > 0);        // left to right as it is
  const near = (l, m) => { const q = used.get(l.text); if (!q) return false; for (let i = 0; i < q.length; i += 2) if (Math.hypot(q[i] - l.sx, q[i+1] - l.sy) < m) return true; return false; };
  const take = l => { l.on = true; B.add(l.sx, l.sy, l.hw, l.hh, l.c, l.s); const q = used.get(l.text); if (q) q.push(l.sx, l.sy); else used.set(l.text, [l.sx, l.sy]); };
  function chooseStreets(h) {
    const cam = ctx.camera.position, R = Math.min(9000, h * 3.4 + 320); used.clear(); let count = 0; const max = h < 230 ? 210 : h < 400 ? 170 : h < 700 ? 130 : 100;
    for (const l of streets.values()) {
      const ok = h < RANK_H[l.rank] * 1.12 && Math.abs(l.x - cam.x) < R * 1.15 && Math.abs(l.z - cam.z) < R * 1.15 && place(l, 2.4) && inside(BAND + 60) && !near(l, Math.max(100, l.hw * 2.4)) && !B.hit(l.sx, l.sy, l.hw - 3, l.hh - 3, l.c, l.s);
      if (ok && l.on) { take(l); count++; } else l.on = false;
    }
    cand.length = 0; const cx = W / 2, cy = H / 2;
    for (let i = Math.floor((cam.x - R) / CELL), i1 = Math.floor((cam.x + R) / CELL); i <= i1; i++) for (let j = Math.floor((cam.z - R) / CELL), j1 = Math.floor((cam.z + R) / CELL); j <= j1; j++) {
      const q = grid.get(gkey(i, j)); if (!q) continue;
      for (const id of q) {
        const a = anchors[id]; if (h >= RANK_H[a[1]]) continue; let old = streets.get(id); if (old?.on) continue; if (high[id] !== high[id]) high[id] = ground(a[2], a[3]);
        if (!V.at(a[2], high[id], a[3]) || !inside(BAND) || 14 * ctx.camera.projectionMatrix.elements[5] * H / 2 / V.d < 3) continue;
        cand.push({ id, rank: a[1], d: Math.hypot((V.x - cx) / W, (V.y - cy) / H) });
      }
    }
    cand.sort((a, b) => a.rank - b.rank || a.d - b.d);
    for (const q of cand) {
      if (count >= max) break; const a = anchors[q.id]; let l = streets.get(q.id);
      if (!l) { const text = names[a[0]], w = S.width(text, 'street' + a[1]); l = { id: q.id, text, rank: a[1], x: a[2], y: high[q.id], z: a[3], dx: a[4], dz: a[5], hw: w / 2 + 6, hh: STREET[a[1]] * .72 + 3, a: 0, on: false, flip: false }; }
      if (!place(l, 3) || near(l, Math.max(150, (l.hw - 6) * 3.8)) || B.hit(l.sx, l.sy, l.hw + 4, l.hh + 3, l.c, l.s)) continue;
      if (l.a <= 0) l.flip = !reads(l); streets.set(q.id, l); take(l); count++;
    }
    for (const l of streets.values()) if (!l.on && l.a <= 0) streets.delete(l.id);
  }
  function choose(h) {
    B.clear(); enter = ctx.enterable = enterable(ctx); { const P = ctx.player; if (V.at(P.x, ground(P.x, P.z), P.z) && inside(0)) { B.add(V.x, V.y - 27, S.width('Tu sei qui', 'tag') / 2 + 9, 11); B.add(V.x, V.y, 10, 10); } }
    for (const z of zones) {
      if (h < z.minH * (z.on ? .94 : 1) || !V.at(z.x, z.y, z.z) || !inside(260)) { z.on = false; continue; } const k = zoneScale(z, h), hw = S.width(z.text.toUpperCase(), z.kind) / 2 * k + 5, hh = (z.kind === 'zone' ? 15 : 19) * k, m = z.on ? -5 : 5;
      z.on = !B.hit(V.x, V.y - hh, hw + m, hh + m); if (z.on) B.add(V.x, V.y - hh, hw, hh);
    }
    choosePoi(h); chooseStreets(h);
  }

  // ---- drawing
  const stamp = (s, x, y, c, sn, k, alpha) => { g.globalAlpha = alpha; g.setTransform(dpr * c * k, dpr * sn * k, -dpr * sn * k, dpr * c * k, x * dpr, y * dpr); g.drawImage(s.c, s.x, s.y, s.w, s.h); };
  const step = (a, on, dt) => on ? Math.min(1, a + dt / FADE) : Math.max(0, a - dt / FADE), smooth = a => a * a * (3 - 2 * a);
  function drawEnterable() {                 // amber tint and orange outline on the real footprints, visible at every zoom
    if (!enter.length) return; g.globalAlpha = 1; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.beginPath();
    next: for (const e of enter) { const p = e.poly; for (const [i, q] of p.entries()) if (!V.at(q[0], e.y[i], q[1])) continue next; if (!inside(200)) continue; for (let i = 0; i < p.length; i++) { V.at(p[i][0], e.y[i], p[i][1]); i ? g.lineTo(V.x, V.y) : g.moveTo(V.x, V.y); } g.closePath(); }
    g.fillStyle = 'rgba(255,170,40,.5)'; g.fill(); g.lineWidth = 2.4; g.strokeStyle = '#e8590c'; g.stroke();
  }
  function drawStreets(dt) {
    for (const l of streets.values()) {
      const fine = place(l, .5); if (!fine) { l.a = 0; continue; }
      // The name turns round only when it is clearly upside down (17 degrees past the vertical), and does so while invisible
      const c = l.flip ? -l.c : l.c, s = l.flip ? -l.s : l.s, wrong = c < -.3;
      const spr = S.get('street' + l.rank, l.text); if (!spr) continue; l.a = step(l.a, l.on && !wrong, dt); if (wrong && l.a <= 0) l.flip = !l.flip;
      if (l.a > 0 && inside(l.hw)) stamp(spr, l.sx, l.sy, c, s, 1, smooth(l.a));
    }
  }
  function drawPois(dt, h) {
    const k = iconScale(h);
    for (const p of pois.values()) {
      if (!V.at(p.x, p.y, p.z)) { p.a = p.na = 0; continue; } const spr = S.get(p.icon || 'pill', p.icon ? '' : p.text, p.c.glyph ? p.c.color + '|' + p.c.glyph : p.c.color); if (!spr) continue; p.a = step(p.a, p.on, dt); p.na = step(p.na, p.on && p.name, dt);
      if (p.a <= 0 || !inside(p.hw + 160)) continue; const x = V.x, y = V.y;
      if (p.na > 0) { const n = S.get('name', p.text, p.c.ink || p.c.color); if (n) stamp(n, x + p.hw * k + 5, y, 1, 0, 1, smooth(Math.min(p.a, p.na))); }
      stamp(spr, x, y, 1, 0, p.icon ? k : 1, smooth(p.a));
    }
  }
  function drawZones(dt, h) {
    for (const z of zones) { z.a = step(z.a, z.on, dt); if (z.a <= 0 || !V.at(z.x, z.y, z.z) || !inside(300)) continue; stamp(S.get(z.kind, z.text, z.color, true), V.x, V.y, 1, 0, zoneScale(z, h), smooth(z.a) * Math.max(.4, Math.min(1, (h - z.minH) / 80 + .6))); }
  }
  // Where the missions are, on the rim of the window when out of sight
  function drawMissions() {
    const marks = ctx.missions?.markers; if (!marks) return;
    const all = ctx.poi?.active?.has('missioni') !== false;      // unticked: only the followed one stays
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i]; if (!all && m.kind !== 'goal' || !V.at(m.x, ground(m.x, m.z), m.z)) continue;
      const X = Math.max(26, Math.min(W - 26, V.x)), Y = Math.max(96, Math.min(H - 40, V.y));
      const q = m.kind === 'offer' ? dpr * .7 : dpr; g.globalAlpha = m.kind === 'offer' ? .8 : 1; g.setTransform(q, 0, 0, q, X * dpr, Y * dpr); g.beginPath(); g.moveTo(0, 0); g.lineTo(-10, -16); g.lineTo(0, -32); g.lineTo(10, -16); g.closePath(); g.fillStyle = m.kind === 'goal' ? '#e8590c' : '#ffb020'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.stroke();
      const tag = S.get('tag', m.label, '', true); if (tag) stamp(tag, Math.max(90, Math.min(W - 90, X)), Y - 44, 1, 0, 1, 1);
    }
  }
  // Where the player is: always on top, with the direction of the gaze; an arrow at the edge when off the screen
  function drawPlayer() {
    const P = ctx.player, y = ground(P.x, P.z), pulse = (performance.now() / 1500) % 1, ahead = V.at(P.x, y, P.z); let X = V.x, Y = V.y;
    if (!ahead) { const m = ctx.camera.matrixWorldInverse.elements, vx = m[0]*P.x + m[4]*(y - (ctx.terrain?.lift ?? 0)) + m[8]*P.z + m[12]; X = W/2 + Math.sign(vx || 1) * Math.min(W, Math.abs(vx) * 4); Y = H * 2; }      // behind the camera: point down, to its side
    const mx = 44, y0 = 84, y1 = H - 122, off = !ahead || X < mx || X > W - mx || Y < y0 || Y > y1, tag = (t, x, y) => { const w = S.width(t, 'tag') / 2 + 17; stamp(S.get('tag', t, '', true), Math.max(w, Math.min(W - w, x)), y, 1, 0, 1, 1); };
    if (off) {
      const cx = W/2, cy = (y0 + y1)/2, dx = X - cx, dy = Y - cy, k = Math.min((W/2 - mx)/Math.max(1e-3, Math.abs(dx)), (y1 - y0)/2/Math.max(1e-3, Math.abs(dy))), ex = cx + dx*k, ey = cy + dy*k, n = Math.hypot(dx, dy) || 1, c = dx/n, s = dy/n, dist = Math.hypot(P.x - ctx.focus.x, P.z - ctx.focus.z);
      g.globalAlpha = 1; g.setTransform(dpr*c, dpr*s, -dpr*s, dpr*c, ex*dpr, ey*dpr); g.beginPath(); g.moveTo(18, 0); g.lineTo(-10, -13); g.lineTo(-4, 0); g.lineTo(-10, 13); g.closePath(); g.fillStyle = '#1769e0'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.stroke();
      tag('Tu' + (dist > 60 ? ' · ' + (dist < 950 ? Math.round(dist/10)*10 + ' m' : (dist/1000).toFixed(1).replace('.', ',') + ' km') : ''), ex - c*18, ey - s*26);
    } else {
      const a = V.at(P.x - Math.sin(P.yaw)*6, y, P.z - Math.cos(P.yaw)*6) ? Math.atan2(V.y - Y, V.x - X) : 0;
      g.globalAlpha = 1; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.beginPath(); g.arc(X, Y, 13 + pulse*26, 0, 7); g.globalAlpha = .34*(1 - pulse); g.fillStyle = '#1769e0'; g.fill();
      stamp(S.get('gaze', '', '', true), X, Y, Math.cos(a), Math.sin(a), 1, 1); stamp(S.get('dot', '', '', true), X, Y, 1, 0, 1, 1); tag('Tu sei qui', X, Y - 27);
    }
  }
  let open = false; ctx.mapLabels = { streets, pois, zones, sprites: S, get chooseMs() { return chooseMs; }, view: V }; let chooseMs = 0;
  return dt => {
    const fly = ctx.mode === 'fly';
    if (fly !== open) { open = fly; cv.style.display = fly ? '' : 'none'; wait = 0; if (!fly) { streets.clear(); pois.clear(); lists.clear(); for (const z of zones) { z.a = 0; z.on = false; } } }
    if (!fly) return;
    if (W !== innerWidth || H !== innerHeight || dpr !== Math.min(2, devicePixelRatio || 1)) resize();
    V.update(); const h = ctx.camera.position.y, on = ctx.poi?.active; let key = 0; if (on) { let i = 0; for (const c of ctx.poi.cats) key += on.has(c.id) ? 1 << i++ : (i++, 0); } if (key !== active) { active = key; wait = 0; lists.clear(); }
    if ((wait -= dt) <= 0) { wait = EVERY; const t = performance.now(); choose(h); chooseMs = performance.now() - t; }
    S.frame(2.5); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, cv.width, cv.height);
    drawEnterable(); drawStreets(dt); drawPois(dt, h); drawZones(dt, h); drawMissions(); drawPlayer();
  };
}
