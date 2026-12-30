// A north-up, offline vector map shared by Moviti and RideBolo.
// Roads, parks, railways and names are taken from the same world data as the city.
import { loadNavigation } from './navigation-data.js';
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const mapData = new WeakMap();
function loadAssets(ctx) {
  if (!mapData.has(ctx)) {
    const request = Promise.all([loadNavigation(ctx), ctx.json('land'), ctx.json('roads'), ctx.json('streetnames')]).then(([network, land, roads, names]) => {
      const parks = land.filter(l => [3, 7, 8, 9, 11, 12].includes(l.k)).map(l => {
        const path = new Path2D(); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const ring of l.p) {
          ring.forEach(([x, z], i) => { i ? path.lineTo(x, z) : path.moveTo(x, z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
          if (!l.w) path.closePath();
        }
        return { ...l, path, x0, z0, x1, z1 };
      });
      const rail = new Path2D();
      for (const [k, w, ...p] of roads) if (k === 10) for (let i = 0; i < p.length; i += 2) i ? rail.lineTo(p[i], p[i + 1]) : rail.moveTo(p[i], p[i + 1]);
      return { network, parks, rail, names };
    }).catch(error => { mapData.delete(ctx); throw error; });
    mapData.set(ctx, request);
  }
  return mapData.get(ctx);
}
const colors = { 3: '#cddfc0', 7: '#e5e6c6', 8: '#b8d3ad', 9: '#b1d5e0', 11: '#e0ded9', 12: '#d8e4c9' };
const inBounds = (p, b) => p.x0 <= b.x1 && p.x1 >= b.x0 && p.z0 <= b.z1 && p.z1 >= b.z0;
function text(g, label, x, y, color, size = 21) {
  g.font = `600 ${size}px Helvetica, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 5; g.strokeStyle = '#fffdf5'; g.strokeText(label, x, y); g.fillStyle = color; g.fillText(label, x, y);
}
function circle(g, x, y, r, color, border = '#fff', width = 3) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill(); g.strokeStyle = border; g.lineWidth = width; g.stroke();
}
export function fitMap(points, width, height, padding = 60) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of points) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, scale: Math.min((width - padding * 2) / Math.max(100, x1 - x0), (height - padding * 2) / Math.max(100, z1 - z0)) };
}
function paintBase(ctx, g, assets, view, W, H) {
  const { x, z, scale: k } = view;
  g.fillStyle = '#eceae1'; g.fillRect(0, 0, W, H);
  const bounds = { x0: x - W / k / 2 - 20, x1: x + W / k / 2 + 20, z0: z - H / k / 2 - 20, z1: z + H / k / 2 + 20 };
  g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.translate(-x, -z);
  for (const land of assets.parks) {
    if (!inBounds(land, bounds)) continue;
    if (land.w) { g.strokeStyle = colors[land.k]; g.lineWidth = Math.max(land.w, 1.6 / k); g.stroke(land.path); }
    else { g.fillStyle = colors[land.k]; g.fill(land.path, 'evenodd'); }
  }
  // Building outlines are useful at street level where the game already has the tile loaded.
  if (k > .5) {
    g.fillStyle = '#d7d0c3';
    for (const [key, tile] of ctx.tiles.subs) {
      const [i, j] = key.split(',').map(Number);
      if (!inBounds({ x0: i * 500, x1: (i + 1) * 500, z0: j * 500, z1: (j + 1) * 500 }, bounds)) continue;
      const p = new Path2D();
      for (const building of tile.b) for (const ring of building.p) { ring.forEach(([x, z], n) => n ? p.lineTo(x, z) : p.moveTo(x, z)); p.closePath(); }
      g.fill(p, 'evenodd');
    }
  }
  const paths = Array.from({ length: 5 }, () => new Path2D());
  for (const e of assets.network.within(bounds.x0, bounds.z0, bounds.x1, bounds.z1)) {
    // Drop side streets and footpaths at city scale to preserve a legible route.
    if (k < .10 && e.cls < 7 || k < .23 && e.cls < 3 || k < .48 && e.cls === 0) continue;
    const p = paths[e.cls === 0 ? 0 : e.cls <= 2 ? 1 : e.cls <= 6 ? 2 : e.cls <= 8 ? 3 : 4];
    for (let i = 0; i < e.p.length; i += 2) i ? p.lineTo(e.p[i], e.p[i + 1]) : p.moveTo(e.p[i], e.p[i + 1]);
  }
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = '#d3cfc3'; g.lineWidth = Math.max(.9 / k, 1.5); g.stroke(paths[0]);
  g.strokeStyle = '#bbb9b0'; g.lineWidth = Math.max(1.7 / k, 4); g.stroke(paths[1]);
  g.strokeStyle = '#f9f8f2'; g.lineWidth = Math.max(1 / k, 2.5); g.stroke(paths[1]);
  const widths = [6, 9, 13];
  for (let i = 2; i < 5; i++) { g.strokeStyle = i === 4 ? '#bcb09d' : '#c9c4b8'; g.lineWidth = Math.max((i - 1) * 1.6 / k, widths[i - 2]) + 1.5 / k; g.stroke(paths[i]); }
  for (let i = 2; i < 5; i++) { g.strokeStyle = i === 4 ? '#fff1c8' : '#fffdf8'; g.lineWidth = Math.max((i - 1) * 1.6 / k, widths[i - 2]); g.stroke(paths[i]); }
  g.strokeStyle = '#96999b'; g.lineWidth = 1.8 / k; g.setLineDash([6 / k, 4 / k]); g.stroke(assets.rail); g.setLineDash([]);
  g.restore();
  // Street labels, using the same real names and world positions as the large map.
  const rank = k > .6 ? 4 : k > .30 ? 3 : k > .15 ? 2 : 1;
  const placed = [], shown = new Set(), screen = (x, z) => [(x - view.x) * k + W / 2, (z - view.z) * k + H / 2];
  const anchors = assets.names.r.filter(a => a[1] <= rank && a[2] > bounds.x0 && a[2] < bounds.x1 && a[3] > bounds.z0 && a[3] < bounds.z1).sort((a, b) => a[1] - b[1]);
  g.font = '500 18px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const a of anchors) {
    if (shown.has(a[0]) || placed.length >= 15) continue;
    const name = assets.names.names[a[0]], [sx, sy] = screen(a[2], a[3]);
    const tw = g.measureText(name).width, radius = Math.max(36, tw * .48 + 8);
    if (sx < radius + 4 || sx > W - radius - 4 || sy < 24 || sy > H - 24 || placed.some(p => Math.hypot(sx - p.x, sy - p.y) < (radius + p.r) * .75)) continue;
    let angle = Math.atan2(a[5], a[4]);
    if (angle > Math.PI / 2) angle -= Math.PI; else if (angle < -Math.PI / 2) angle += Math.PI;
    g.save(); g.translate(sx, sy); g.rotate(angle); g.lineWidth = 4; g.strokeStyle = '#f9f8f0'; g.strokeText(name, 0, 0); g.fillStyle = '#77766e'; g.fillText(name, 0, 0); g.restore();
    shown.add(a[0]); placed.push({ x: sx, y: sy, r: radius });
  }
}
// Returns a handle whose view object survives a rerender of the phone screen.
export function mountPhoneMap(ctx, canvas, view, options) {
  const W = canvas.width, H = canvas.height, g = canvas.getContext('2d');
  const back = document.createElement('canvas'); back.width = W; back.height = H; const bg = back.getContext('2d');
  const frame = canvas.parentElement, controls = frame.querySelectorAll('[data-map-control]');
  const markerHits = [], pointers = new Map();
  let assets, baseKey = '', scheduled = false, moved = false, down = null, error = false;
  const initial = options.initial, limits = [.025, 3.2];
  if (!Number.isFinite(view.scale)) Object.assign(view, initial);
  view.scale = clamp(view.scale, ...limits);
  const screen = (x, z) => [(x - view.x) * view.scale + W / 2, (z - view.z) * view.scale + H / 2];
  const coord = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  const zoom = (factor, px = W / 2, py = H / 2) => {
    const before = view.scale, after = clamp(before * factor, ...limits);
    view.x += (px - W / 2) * (1 / before - 1 / after); view.z += (py - H / 2) * (1 / before - 1 / after); view.scale = after;
    repaint();
  };
  const clampCenter = () => {
    const [x0, z0, x1, z1] = ctx.city.bounds;
    view.x = clamp(view.x, x0 - 200, x1 + 200); view.z = clamp(view.z, z0 - 200, z1 + 200);
  };
  function repaint() {
    if (scheduled) return;
    scheduled = true; requestAnimationFrame(() => { scheduled = false; if (canvas.isConnected) paint(); });
  }
  function paint() {
    clampCenter();
    const cacheKey = `${view.x}:${view.z}:${view.scale}`;
    if (assets && cacheKey !== baseKey) { paintBase(ctx, bg, assets, view, W, H); baseKey = cacheKey; }
    if (assets) g.drawImage(back, 0, 0);
    else { g.fillStyle = '#eceae1'; g.fillRect(0, 0, W, H); }
    const route = options.route;
    if (route) {
      g.beginPath();
      for (let i = 0; i < route.X.length; i++) { const [x, y] = screen(route.X[i], route.Z[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 12; g.stroke(); g.strokeStyle = options.color; g.lineWidth = 8; g.stroke();
    }
    markerHits.length = 0;
    // Merge nearby points at low zoom so their hit areas and counts never overlap.
    const clusters = [], selected = [];
    for (const m of options.markers()) {
      const [x, y] = screen(m.x, m.z);
      if (x < 12 || x > W - 12 || y < 14 || y > H - 14) continue;
      if (m.selected) { selected.push({ x, y, points: [m] }); continue; }
      // Free-floating e-bikes are small dots of their own: they cluster tighter than station bubbles and never with them
      const sep = options.kind !== 'bike' ? 27 : m.free ? 15 : 39;
      const near = clusters.find(c => (!!c.points[0].free === !!m.free) && Math.hypot(c.x - x, c.y - y) < (m.free ? 15 : sep));
      if (near) {
        const n = near.points.length; near.x = (near.x * n + x) / (n + 1); near.y = (near.y * n + y) / (n + 1); near.points.push(m);
      } else clusters.push({ x, y, points: [m] });
    }
    for (const c of [...clusters, ...selected]) {
      const { x, y, points } = c, m = points[0], multi = points.length > 1, bike = options.kind === 'bike', free = !!m.free && points.every(q => q.free);
      const radius = multi ? (free ? 13 : 17) : bike ? (free ? (m.selected ? 10 : 7) : 16) : m.selected ? 11 : 6;
      const fill = multi ? (bike ? (free ? '#a83a4c' : '#8a2940') : options.color) : m.color || options.color;
      circle(g, x, y, radius + (m.selected && (bike || free) ? (free ? 3 : 4) : 0), fill, m.selected ? '#281e15' : '#fffdf8', m.selected ? (free ? 3 : 4) : 3);
      if (multi || (bike && !free)) { g.font = `700 ${free && multi ? 14 : 19}px Helvetica, Arial, sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(multi ? `+${points.length}` : String(m.count), x, y + 1); }
      else if (free) { g.font = '700 11px Helvetica, Arial, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('e', x, y + .5); }
      else if (m.selected) circle(g, x, y, 4, '#fffdf8', '#fffdf8', 1);
      if (!multi && m.selected && m.name) {
        g.font = '600 21px Helvetica, Arial, sans-serif'; const maxWidth = Math.min(g.measureText(m.name).width, W - 62);
        const tx = clamp(x, maxWidth / 2 + 10, W - maxWidth / 2 - 10), ty = y - radius - 19 > 25 ? y - radius - 19 : y + radius + 19;
        text(g, m.name.length > 28 ? `${m.name.slice(0, 26)}…` : m.name, tx, ty, '#312c25');
      }
      markerHits.push({ ...c, radius: Math.max(radius + 8, 15) });
    }
    // Live buses/trams are positioned using the simulation's actual world coordinates.
    if (route) for (const vehicle of ctx.transit?.list || []) {
      if (vehicle.r !== route || !vehicle.sec?.[0]) continue;
      const [x, y] = screen(vehicle.sec[0].x, vehicle.sec[0].z);
      if (x < 10 || x > W - 10 || y < 10 || y > H - 10) continue;
      g.fillStyle = '#fffdf8'; g.strokeStyle = options.color; g.lineWidth = 3; g.fillRect(x - 9, y - 10, 18, 20); g.strokeRect(x - 9, y - 10, 18, 20);
    }
    const P = ctx.player, [px, py] = screen(P.x, P.z);
    if (px >= 0 && px <= W && py >= 0 && py <= H) {
      circle(g, px, py, 11, '#2479cf');
      g.save(); g.translate(px, py); g.rotate(-(P.yaw || 0)); g.beginPath(); g.moveTo(0, -7); g.lineTo(-5, 5); g.lineTo(0, 2); g.lineTo(5, 5); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.restore();
    }
    // Scale bar and north indicator have fixed screen dimensions.
    const metres = [25, 50, 100, 200, 500, 1000, 2000, 5000].find(n => n * view.scale >= 60) || 5000;
    const width = metres * view.scale;
    g.fillStyle = '#fffdf8d9'; g.fillRect(8, H - 43, width + 20, 33); g.strokeStyle = '#544d45'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(15, H - 24); g.lineTo(15, H - 18); g.lineTo(15 + width, H - 18); g.lineTo(15 + width, H - 24); g.stroke();
    text(g, metres >= 1000 ? `${metres / 1000} km` : `${metres} m`, 15 + width / 2, H - 33, '#544d45', 16);
    text(g, '↑ N', 32, 24, '#4d514f', 19);
    if (!assets) text(g, error ? 'Cartografia non disponibile' : 'Caricamento cartografia…', W / 2, H / 2, '#544d45', 23);
  }
  function select(x, y) {
    const hit = [...markerHits].reverse().find(c => Math.hypot(x - c.x, y - c.y) <= c.radius);
    if (!hit) return;
    if (hit.points.length === 1) options.onSelect(hit.points[0]);
    else {
      view.x += (hit.x - W / 2) / view.scale; view.z += (hit.y - H / 2) / view.scale;
      zoom(2);
    }
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = coord(e); pointers.set(e.pointerId, p); canvas.setPointerCapture(e.pointerId);
    if (pointers.size === 1) { down = p; moved = false; }
    else moved = true;
  });
  canvas.addEventListener('pointermove', e => {
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const next = coord(e);
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
      const old = Math.hypot(previous[0] - other[0], previous[1] - other[1]);
      const current = Math.hypot(next[0] - other[0], next[1] - other[1]);
      view.x -= (next[0] - previous[0]) / (2 * view.scale); view.z -= (next[1] - previous[1]) / (2 * view.scale);
      if (old > 4) zoom(current / old, (next[0] + other[0]) / 2, (next[1] + other[1]) / 2);
      moved = true;
    } else {
      if (down && Math.hypot(next[0] - down[0], next[1] - down[1]) > 7) moved = true;
      if (moved) { view.x -= (next[0] - previous[0]) / view.scale; view.z -= (next[1] - previous[1]) / view.scale; }
    }
    pointers.set(e.pointerId, next); repaint();
  });
  function up(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (!pointers.size && !moved && e.type === 'pointerup') select(...coord(e));
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .002), ...coord(e)); }, { passive: false });
  for (const b of controls) b.onclick = () => {
    if (b.dataset.mapControl === 'reset') { Object.assign(view, initial); repaint(); }
    else zoom(b.dataset.mapControl === 'in' ? 1.6 : 1 / 1.6);
  };
  canvas.padPan = (dx, dy) => { view.x += dx / view.scale; view.z += dy / view.scale; repaint(); };      // the controller's stick (lib/gamepad.js)
  loadAssets(ctx).then(data => { assets = data; repaint(); }).catch(err => { error = true; console.warn('phone map:', err.message); repaint(); });
  repaint();
  return { repaint, get busy() { return pointers.size > 0; }, center(x, z) { view.x = x; view.z = z; repaint(); } };
}
