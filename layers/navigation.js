// Waypoint routing on the offline road network. The large map and minimap display
// the same directed path, with travel times for the player's current mode.
import { loadNavigation } from '../lib/navigation-data.js';
import { MapView } from '../lib/map-view.js';
import { legStyle, beside } from '../lib/navigation-data.js';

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
  // the way to what is followed (a mission), beside the player's own waypoint: the same roads, worked out rarely
  let goal = null, goalPoints = [], goalFrom = null, goalAt = -Infinity, goalBusy = false, goalRun = 0;
  const closely = (points, out = []) => {
    for (const p of points) {
      const a = out.at(-1);
      if (a) { const count = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 12); for (let i = 1; i < count; i++) out.push([a[0] + (p[0] - a[0]) * i / count, a[1] + (p[1] - a[1]) * i / count]); }
      out.push(p);
    }
    return out;
  };
  async function toGoal() {
    const run = ++goalRun, to = goal, from = { x: ctx.player.x, z: ctx.player.z, mode: mode(), fast: rush() };
    goalFrom = from; goalAt = now; goalBusy = true;
    try {
      const route = (await loadNavigation(ctx)).route(from.x, from.z, to.x, to.z, from.mode, null, from.fast);
      if (run !== goalRun) return;
      nav.goalRoute = route; goalPoints = route ? closely(route.points) : [];
    } catch (e) { if (run === goalRun) { console.warn('navigation:', e.message); nav.goalRoute = null; goalPoints = []; } }
    finally { if (run === goalRun) goalBusy = false; }
  }
  const nav = ctx.nav = {
    goalRoute: null,
    follow(to) {
      if (to && goal && Math.hypot(to.x - goal.x, to.z - goal.z) < 2) return;
      if (!to && !goal) return;
      goalRun++; goalBusy = false; goal = to ? { x: to.x, z: to.z } : null; nav.goalRoute = null; goalPoints = []; goalAt = -Infinity;
      if (goal) toGoal();
    },
    waypoint: null, route: null, transit: null, status: '',      // transit: the other choice, by bus or tram
    setWaypoint(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      nav.waypoint = { x, z }; nav.route = nav.transit = null; projectedPoints = [];
      return compute();
    },
    clear() { version++; nav.waypoint = nav.route = nav.transit = last = null; nav.status = ''; projectedPoints = []; routing = false; },
    recalc() { if (nav.waypoint) return compute(); },
  };
  const rush = () => ctx.navMode === 'fast';
  async function compute() {
    const target = nav.waypoint, from = { x: ctx.player.x, z: ctx.player.z, mode: mode(), fast: rush() }, run = ++version;
    last = from; lastRecalc = now; routing = true; nav.status = 'Calcolo del percorso…';
    try {
      const network = await loadNavigation(ctx);
      if (run !== version) return;
      nav.route = network.route(from.x, from.z, target.x, target.z, from.mode, null, from.fast);
      // on foot, the same trip by bus or tram as well, when there is a ride worth the name in it
      const other = from.mode === 'walk' && ctx.transit ? network.route(from.x, from.z, target.x, target.z, 'walk', ctx.transit) : null;
      nav.transit = other?.legs.some(l => l.line && l.distance > 400) ? other : null;
      nav.status = nav.route ? '' : 'Percorso non disponibile';
      // one list of closely spaced points per leg, each with its way of going; the ride first, so that the walk lies on top
      projectedPoints = [[nav.transit, true], [nav.route, false]].flatMap(([route, ride]) => (route?.legs || []).map(leg => {
        const out = [];
        for (const p of leg.points) {
          const a = out.at(-1);
          if (a) { const count = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 12); for (let i = 1; i < count; i++) out.push([a[0] + (p[0] - a[0]) * i / count, a[1] + (p[1] - a[1]) * i / count]); }
          out.push(p);
        }
        out.look = legStyle(leg.mode, route.legs.length, ride); out.side = nav.transit ? ride ? 1 : -1 : 0; return out;
      }));
    } catch (error) {
      if (run !== version) return;
      console.warn('navigation:', error.message); nav.route = null; nav.status = 'Mappa stradale non disponibile'; projectedPoints = [];
    } finally { if (run === version) routing = false; }
    return nav.route;
  }
  // Right-click without dragging sets a waypoint in the large map; with one already there it takes it away.
  const canvas = ctx.renderer.domElement; canvas.addEventListener('contextmenu', e => e.preventDefault());
  let down = null;
  canvas.addEventListener('pointerdown', e => { if (e.button === 2) down = [e.clientX, e.clientY]; }, true);
  canvas.addEventListener('pointerup', e => {
    if (e.button !== 2 || !down) return;
    const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null;
    if (moved > 6 || ctx.mode !== 'fly' || !ctx.screenToGround) return;
    if (nav.waypoint) return nav.clear();
    const p = ctx.screenToGround(e.clientX, e.clientY);
    if (p) nav.setWaypoint(p[0], p[1]);
  }, true);
  // The line is projected on every frame with the camera of that frame (lib/map-view.js), so it stays on the road while the map moves.
  // Heights along it are looked up only when the route changes, and refreshed now and then because floors can load late.
  const V = new MapView(ctx); let tick = 0, shown = null, high = [], of = null, age = 0;
  const level = (x, z) => (ctx.geo.height?.(x, z) ?? 0) + ((nav.route || nav.goalRoute)?.mode === 'car' ? (ctx.geo.roadFloor?.(x, z) ?? 0) : (ctx.geo.floor?.(x, z) ?? 0)) + 1.5;
  let goalHigh = [], goalOf = null, goalAge = 0;
  function drawGoal(dt) {
    if (goalOf !== goalPoints || (goalAge += dt) > 1.5) { goalOf = goalPoints; goalAge = 0; goalHigh = goalOf.map(q => level(q[0], q[1])); }
    if (goalOf.length < 2) return;
    g.setLineDash([]); g.beginPath(); let pen = false;
    for (let i = 0; i < goalOf.length; i++) { if (!V.at(goalOf[i][0], goalHigh[i], goalOf[i][1])) { pen = false; continue; } if (pen) g.lineTo(V.x, V.y); else g.moveTo(V.x, V.y); pen = true; }
    g.strokeStyle = '#fff8ee'; g.lineWidth = 7.4; g.stroke(); g.strokeStyle = '#e8590c'; g.lineWidth = 4.2; g.stroke();
  }
  return dt => {
    tick += dt; now += dt; age += dt;
    // Re-route on movement or a change between walking, cycling and driving.
    if (tick >= .05) { tick = 0; if (nav.waypoint && !routing && !ctx.transit?.riding && now - lastRecalc > .6 && (!last || last.mode !== mode() || last.fast !== rush() || Math.hypot(ctx.player.x - last.x, ctx.player.z - last.z) > 10)) compute(); }
    if (goal && !goalBusy && now - goalAt > 2 && (!goalFrom || goalFrom.mode !== mode() || goalFrom.fast !== rush() || Math.hypot(ctx.player.x - goalFrom.x, ctx.player.z - goalFrom.z) > 20)) toGoal();
    const on = ctx.mode === 'fly' && !!(nav.waypoint || goal); if (on !== shown) { shown = on; overlay.style.display = on ? '' : 'none'; }
    if (!on) return;
    if (overlay.width !== Math.round(innerWidth * Math.min(2, devicePixelRatio || 1)) || overlay.height !== Math.round(innerHeight * Math.min(2, devicePixelRatio || 1))) resize();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
    if (of !== projectedPoints || age > 1.5) { of = projectedPoints; age = 0; high = of.map(pts => pts.map(q => level(q[0], q[1]))); }
    V.update(); g.lineJoin = g.lineCap = 'round';
    drawGoal(dt);
    // on the screen, in pieces where it goes out of sight; all the white edges first, then the colours
    const drawn = of.map((pts, n) => { const runs = []; let run = null;
      for (let i = 0; i < pts.length; i++) { if (!V.at(pts[i][0], high[n][i], pts[i][1])) { run = null; continue; } if (!run) runs.push(run = []); run.push([V.x, V.y]); }
      return { runs: pts.side ? runs.map(r => beside(r, pts.side * 2.7)) : runs, look: pts.look }; });
    const draw = runs => { g.beginPath(); for (const r of runs) r.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
    g.setLineDash([]); g.strokeStyle = '#fff8ee'; g.lineWidth = 7.4; for (const s of drawn) draw(s.runs);
    for (const s of drawn) { g.setLineDash(s.look.dash); g.strokeStyle = s.look.colour; g.lineWidth = 4.2; draw(s.runs); }
    g.setLineDash([]);
    const w = nav.waypoint; if (w && V.at(w.x, level(w.x, w.z), w.z)) { g.beginPath(); g.arc(V.x, V.y, 6, 0, Math.PI * 2); g.fillStyle = '#e03a2f'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff8ee'; g.stroke(); }
  };
}
