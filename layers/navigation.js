// Waypoint routing on the offline road network. The large map and minimap display
// the same directed path, with travel times for the player's current mode.
import { loadNavigation } from '../lib/navigation-data.js';
import { MapView } from '../lib/map-view.js';

export async function add(ctx) {
  const style = document.createElement('style'); style.textContent = '#nav-map { position: fixed; inset: 0; z-index: 1; pointer-events: none; }';
  document.head.append(style);
  const overlay = document.createElement('canvas'); overlay.id = 'nav-map'; document.body.append(overlay);
  const g = overlay.getContext('2d');
  let dpr = 1;
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    overlay.width = Math.round(innerWidth * dpr); overlay.height = Math.round(innerHeight * dpr);
    overlay.style.width = `${innerWidth}px`; overlay.style.height = `${innerHeight}px`;
  }
  addEventListener('resize', resize); resize();
  function mode() {
    const driving = ctx.traffic?.driving;
    if (driving?.v && driving.api === ctx.driver) return driving.v.t.kind === 'bike' ? 'bike' : 'car';
    if (ctx.driver?.controlledByPlayer && ctx.driver.kind === 'bus') return 'car';
    return 'walk';
  }
  let version = 0, last = null, routing = false, now = 0, lastRecalc = -Infinity, projectedPoints = [];
  const nav = ctx.nav = {
    waypoint: null, route: null, status: '',
    setWaypoint(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      nav.waypoint = { x, z }; nav.route = null; projectedPoints = [];
      return compute();
    },
    clear() { version++; nav.waypoint = nav.route = last = null; nav.status = ''; projectedPoints = []; routing = false; },
    recalc() { if (nav.waypoint) return compute(); },
  };
  async function compute() {
    const target = nav.waypoint, from = { x: ctx.player.x, z: ctx.player.z, mode: mode() }, run = ++version;
    last = from; lastRecalc = now; routing = true; nav.status = 'Calcolo del percorso…';
    try {
      const network = await loadNavigation(ctx);
      if (run !== version) return;
      nav.route = network.route(from.x, from.z, target.x, target.z, from.mode);
      nav.status = nav.route ? '' : 'Percorso non disponibile';
      projectedPoints = [];
      for (const p of nav.route?.points || []) {
        const a = projectedPoints.at(-1);
        if (a) {
          const count = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 12);
          for (let i = 1; i < count; i++) projectedPoints.push([a[0] + (p[0] - a[0]) * i / count, a[1] + (p[1] - a[1]) * i / count]);
        }
        projectedPoints.push(p);
      }
    } catch (error) {
      if (run !== version) return;
      console.warn('navigation:', error.message); nav.route = null; nav.status = 'Mappa stradale non disponibile'; projectedPoints = [];
    } finally { if (run === version) routing = false; }
    return nav.route;
  }
  // Right-click without dragging sets a waypoint in the large map.
  const canvas = ctx.renderer.domElement; canvas.addEventListener('contextmenu', e => e.preventDefault());
  let down = null;
  canvas.addEventListener('pointerdown', e => { if (e.button === 2) down = [e.clientX, e.clientY]; }, true);
  canvas.addEventListener('pointerup', e => {
    if (e.button !== 2 || !down) return;
    const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null;
    if (moved > 6 || ctx.mode !== 'fly' || !ctx.screenToGround) return;
    const p = ctx.screenToGround(e.clientX, e.clientY);
    if (p) nav.setWaypoint(p[0], p[1]);
  }, true);
  // The line is projected on every frame with the camera of that frame (lib/map-view.js), so it stays on the road while the map moves.
  // Heights along it are looked up only when the route changes, and refreshed now and then because floors can load late.
  const V = new MapView(ctx); let tick = 0, shown = null, high = new Float32Array(0), of = null, age = 0;
  const level = (x, z) => (ctx.geo.height?.(x, z) ?? 0) + (nav.route?.mode === 'car' ? (ctx.geo.roadFloor?.(x, z) ?? 0) : (ctx.geo.floor?.(x, z) ?? 0)) + 1.5;
  return dt => {
    tick += dt; now += dt; age += dt;
    // Re-route on movement or a change between walking, cycling and driving.
    if (tick >= .05) { tick = 0; if (nav.waypoint && !routing && now - lastRecalc > .6 && (!last || last.mode !== mode() || Math.hypot(ctx.player.x - last.x, ctx.player.z - last.z) > 10)) compute(); }
    const on = ctx.mode === 'fly' && !!nav.waypoint; if (on !== shown) { shown = on; overlay.style.display = on ? '' : 'none'; }
    if (!on) return;
    if (overlay.width !== Math.round(innerWidth * Math.min(2, devicePixelRatio || 1)) || overlay.height !== Math.round(innerHeight * Math.min(2, devicePixelRatio || 1))) resize();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
    const pts = projectedPoints; if (of !== pts || age > 1.5 || high.length < pts.length) { of = pts; age = 0; if (high.length < pts.length) high = new Float32Array(pts.length); for (let i = 0; i < pts.length; i++) high[i] = level(pts[i][0], pts[i][1]); }
    V.update(); g.beginPath(); let pen = false;
    for (let i = 0; i < pts.length; i++) {
      if (!V.at(pts[i][0], high[i], pts[i][1])) { pen = false; continue; }
      if (pen) g.lineTo(V.x, V.y); else g.moveTo(V.x, V.y);
      pen = true;
    }
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#fff8ee'; g.lineWidth = 7; g.stroke();
    g.strokeStyle = '#1f7dff'; g.lineWidth = 3.6; g.stroke();
    const w = nav.waypoint; if (V.at(w.x, level(w.x, w.z), w.z)) { g.beginPath(); g.arc(V.x, V.y, 6, 0, Math.PI * 2); g.fillStyle = '#e03a2f'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff8ee'; g.stroke(); }
  };
}
