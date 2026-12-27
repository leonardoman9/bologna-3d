// A single shared offline network for the map and multimodal route finder.
export const MODES = { car: 1, bike: 2, walk: 4 };
const CELL = 300;
// With two choices on the map each runs a little to its own side all the way (blue left, orange right), so that where they
// take the same street both show, with no joins to get wrong.
// a line of points moved `by` to the right of the way it runs, on a canvas
export function beside(points, by) {
  return points.map(([x, y], i) => { const a = points[i - 1] || points[i], b = points[i + 1] || points[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [x - dy / l * by, y + dx / l * by]; });
}
// how each leg is drawn: your own way (walk, car, bike) in blue, the choice by bus or tram all in orange; walking dotted when
// it is only a part of the way
export const legStyle = (mode, legs, transit) => ({ colour: transit ? '#e8760c' : '#1f7dff', dash: mode === 'walk' && legs > 1 ? [2, 8] : [] });
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const key = (x, z) => `${x},${z}`;
const cache = new WeakMap();
export function loadNavigation(ctx) {
  if (!cache.has(ctx)) {
    const request = ctx.json('navigation').then(data => new Network(data)).catch(error => { cache.delete(ctx); throw error; });
    cache.set(ctx, request);
  }
  return cache.get(ctx);
}
const WALK = 1.4;                              // an ordinary person on foot, 5 km/h (the player in the game is much quicker)
// How a cyclist feels a metre of each class of road (path, cycleway, pedestrian, service, living street, residential,
// unclassified, tertiary, secondary, primary, trunk, motorway): cycle paths well below one, busy roads well above
const BIKE = [1.15, .6, 1, 1.05, .95, 1, 1.15, 1.3, 1.5, 1.7, 2, 2];
function speed(edge, mode) {
  if (mode === 'walk') return edge.flags & 1 ? .85 : WALK;
  if (mode === 'bike') return Math.min(5.5, edge.speed / 3.6);
  return Math.max(8, edge.speed / 3.6);      // as one drives in the game, a good deal faster than one walks
}
// Penalty for restricted local streets used only for reaching a destination.
function cost(edge, distance, mode, fast = false) {
  if (fast) return distance / speed(edge, mode);
  return distance / speed(edge, mode) * (mode === 'car' && (edge.flags & 2) ? 2 : mode === 'bike' ? BIKE[edge.cls] ?? 1 : 1);
}
// «Fretta» (the quickest way from A to B): an edge may be taken both ways when the mode could use it at all, ignoring
// one-way streets, restricted-traffic penalties and the preferences of each way of going. A car keeps to the streets
// (not footpaths, steps or cycle paths); a bike may use streets and pedestrian areas; a walker every walkable way.
function fastEdge(edge, mode) {
  const any = edge.f | edge.r;
  return mode === 'walk' ? (any & MODES.walk) !== 0 : mode === 'bike' ? (any & MODES.bike) !== 0 || edge.cls >= 2 : (any & MODES.car) !== 0 || edge.cls >= 3;
}
function at(edge, distance) {
  const { p, s } = edge;
  let a = 0, b = s.length - 1;
  while (b - a > 1) { const i = (a + b) >>> 1; if (s[i] <= distance) a = i; else b = i; }
  const u = clamp((distance - s[a]) / (s[b] - s[a] || 1), 0, 1);
  return [p[a * 2] + u * (p[b * 2] - p[a * 2]), p[a * 2 + 1] + u * (p[b * 2 + 1] - p[a * 2 + 1])];
}
function slice(edge, from, to) {
  const lo = Math.min(from, to), hi = Math.max(from, to), points = [at(edge, lo)];
  for (let i = 1; i < edge.s.length - 1; i++) if (edge.s[i] > lo && edge.s[i] < hi) points.push([edge.p[2 * i], edge.p[2 * i + 1]]);
  points.push(at(edge, hi));
  if (from > to) points.reverse();
  return points;
}
function project(edge, x, z) {
  const { p, s } = edge;
  let best = Infinity, result;
  for (let i = 1; i < s.length; i++) {
    const ax = p[2 * i - 2], az = p[2 * i - 1], dx = p[2 * i] - ax, dz = p[2 * i + 1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const qx = ax + dx * t, qz = az + dz * t, d = (qx - x) ** 2 + (qz - z) ** 2;
    if (d < best) { best = d; result = { edge, x: qx, z: qz, s: s[i - 1] + (s[i] - s[i - 1]) * t, d: Math.sqrt(d) }; }
  }
  return result;
}
class Heap {
  items = [];
  push(item) {
    let i = this.items.length; this.items.push(item);
    while (i > 0) {
      const p = (i - 1) >>> 1;
      if (this.items[p][0] <= item[0]) break;
      this.items[i] = this.items[p]; i = p;
    }
    this.items[i] = item;
  }
  pop() {
    const q = this.items, top = q[0], last = q.pop();
    if (q.length) {
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= q.length) break;
        if (child + 1 < q.length && q[child + 1][0] < q[child][0]) child++;
        if (q[child][0] >= last[0]) break;
        q[i] = q[child]; i = child;
      }
      q[i] = last;
    }
    return top;
  }
}
class Network {
  constructor(data) {
    this.nodes = Float32Array.from(data.nodes, n => n / 10);
    this.adj = Array.from({ length: this.nodes.length / 2 }, () => []);
    this.un = Array.from({ length: this.nodes.length / 2 }, () => []);      // both ways along every edge (mode «fretta»)
    this.grid = new Map();
    this.edges = data.edges.map(([a, b, f, r, cls, speed, flags, points], id) => {
      const p = Float32Array.from(points, n => n / 10), s = new Float32Array(p.length / 2);
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < s.length; i++) {
        const x = p[2 * i], z = p[2 * i + 1];
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        if (i) s[i] = s[i - 1] + Math.hypot(x - p[2 * i - 2], z - p[2 * i - 1]);
      }
      const edge = { id, a, b, f, r, cls, speed, flags, p, s, length: s.at(-1), x0, z0, x1, z1 };
      if (f) this.adj[a].push({ edge, to: b, mask: f, forward: true });
      if (r) this.adj[b].push({ edge, to: a, mask: r, forward: false });
      if (f || r) { this.un[a].push({ edge, to: b, forward: true }); this.un[b].push({ edge, to: a, forward: false }); }
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = key(i, j);
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(edge);
      }
      return edge;
    });
  }
  // Bounding rectangle query used by both the renderer and endpoint snapping.
  within(x0, z0, x1, z1) {
    const result = new Set();
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      for (const edge of this.grid.get(key(i, j)) || []) if (edge.x0 <= x1 && edge.x1 >= x0 && edge.z0 <= z1 && edge.z1 >= z0) result.add(edge);
    }
    return result;
  }
  near(x, z, mode) {
    const max = mode === 'car' ? 100 : 130, mask = MODES[mode];
    const candidates = [];
    for (const edge of this.within(x - max, z - max, x + max, z + max)) {
      if (!((edge.f | edge.r) & mask) || edge.length < .1) continue;
      const p = project(edge, x, z);
      if (p && p.d <= max) candidates.push(p);
    }
    candidates.sort((a, b) => a.d - b.d);
    // Allow a few nearby connections when a destination is between disconnected
    // sidewalks, but don't jump to a different block simply to save time.
    const threshold = (candidates[0]?.d ?? 0) + (mode === 'car' ? 7 : 18);
    return candidates.filter(p => p.d <= threshold).slice(0, 8);
  }
  // The walk-network points by each public transport stop: node -> [{ stop, metres }], worked out once
  stopLinks(net) {
    if (this.links?.net === net) return this.links;
    const to = new Map(), from = [];
    for (const st of net.stops) {
      const p = this.near(st.x, st.z, 'walk')[0]; from[st.id] = [];
      if (!p || p.d > 40) continue;
      for (const [node, metres] of [[p.edge.a, p.s + p.d], [p.edge.b, p.edge.length - p.s + p.d]]) {
        if (!to.has(node)) to.set(node, []);
        to.get(node).push({ node, stop: st.id, metres, p }); from[st.id].push({ node, stop: st.id, metres, p });
      }
    }
    return this.links = { net, to, from };
  }
  // The quickest way from (sx, sz) to (tx, tz) for somebody now walking, cycling or driving. One search over all the ways
  // of going at once: on foot one may take buses and trams (transit: ctx.transit); a car or bike that cannot get there is
  // left where that saves most, and the rest is walked. Returns { points, distance, time, mode, legs: [...] }.
  // With `transit` (on foot only) it is the other choice: the best way that does ride a bus or a tram, walking as little as
  // makes sense; without it, the plain walk (or drive, or ride). `fast`: the quickest way along the streets, both directions
  // and without the other rules («fretta»); without it, the safe way («sicura»), the only one there used to be.
  route(sx, sz, tx, tz, mode, transit, fast = false) {
    const N = this.adj.length, S = 2 * N, G = S + 1, STOP = G + 1;
    const walking = mode === 'walk', ride = walking && transit?.net, links = ride ? this.stopLinks(transit.net) : null;
    const nStops = ride ? transit.net.stops.length : 0, ONBOARD = STOP + nStops, offsets = [];
    const LAND = ONBOARD; let board = LAND + nStops; const FIRST = board; if (ride) for (const r of transit.net.routes) { offsets[r.id] = board; board += r.stops.length; }
    const start = this.near(sx, sz, mode), goalOwn = this.near(tx, tz, mode), goalWalk = walking ? goalOwn : this.near(tx, tz, 'walk');
    if (!start.length || !goalWalk.length && !goalOwn.length) return null;
    // a vehicle that gets to the spot itself goes all the way; only otherwise is it left behind
    const reaches = !walking && goalOwn.some(p => p.d <= 25);
    // nodes 0..N-1: in the starting way of going; N..2N-1: on foot after leaving the vehicle
    const layerOf = u => u < N ? mode : 'walk';
    const extra = new Map(), put = (from, path) => { if (!extra.has(from)) extra.set(from, []); extra.get(from).push(path); };
    const along = (from, to, p, a, b, m, access = 0) => put(from, { to, edge: p.edge, a, b, mode: m, access, weight: cost(p.edge, Math.abs(b - a), m, fast && m === mode) + access / WALK });
    for (const p of start) {
      const e = p.edge, mask = MODES[mode], fOk = fast ? fastEdge(e, mode) : !!(e.f & mask), rOk = fast ? fOk : !!(e.r & mask);
      if (fOk) along(S, e.b, p, p.s, e.length, mode, p.d);
      if (rOk) along(S, e.a, p, p.s, 0, mode, p.d);
      if (!fast) { if (p.s < .1) along(S, e.a, p, 0, 0, mode, p.d); if (e.length - p.s < .1) along(S, e.b, p, e.length, e.length, mode, p.d); }
    }
    const goals = (list, base, m) => {
      const mask = MODES[m], rush = fast && m === mode;
      for (const p of list) {
        const e = p.edge, fOk = rush ? fastEdge(e, m) : !!(e.f & mask), rOk = rush ? fOk : !!(e.r & mask);
        if (fOk) along(base + e.a, G, p, 0, p.s, m, p.d);
        if (rOk) along(base + e.b, G, p, e.length, p.s, m, p.d);
        if (!rush) { if (p.s < .1) along(base + e.a, G, p, 0, 0, m, p.d); if (e.length - p.s < .1) along(base + e.b, G, p, e.length, e.length, m, p.d); }
      }
    };
    if (walking) goals(goalWalk, ride ? N : 0, 'walk'); else { if (reaches) goals(goalOwn, 0, mode); goals(goalWalk, N, 'walk'); }
    // start and goal on the same stretch
    if (walking && !ride || reaches) for (const a of start) for (const b of goalOwn) if (a.edge === b.edge && (fast ? fastEdge(a.edge, mode) : ((b.s >= a.s ? a.edge.f : a.edge.r) & MODES[mode]))) along(S, G, a, a.s, b.s, mode, a.d + b.d);
    const dist = new Float64Array(board).fill(Infinity), clock = new Float64Array(board), visited = new Uint8Array(board), prev = new Map(), queue = new Heap(); dist[S] = 0;
    const top = ride ? Infinity : walking ? WALK : 37;
    const where = u => u < 2 * N ? [this.nodes[(u % N) * 2], this.nodes[(u % N) * 2 + 1]] : null;
    const heuristic = u => { const q = u === G ? null : where(u); return q ? Math.hypot(q[0] - tx, q[1] - tz) / top : 0; };
    const relax = (u, path) => {
      const next = dist[u] + path.weight; if (next >= dist[path.to]) return;      // weight: seconds
      dist[path.to] = next; clock[path.to] = clock[u] + path.weight; prev.set(path.to, { ...path, from: u }); queue.push([next + heuristic(path.to), path.to]);
    };
    const waits = new Map(), arrivals = id => { let a = waits.get(id); if (!a) waits.set(id, a = transit.arrivals(transit.net.stops[id])); return a; };
    queue.push([0, S]);
    while (queue.items.length) {
      const [, u] = queue.pop();
      if (visited[u]) continue;
      if (u === G) break;
      visited[u] = 1;
      for (const path of extra.get(u) || []) relax(u, path);      // from the start, and to the goal
      if (u < 2 * N) {
        const m = layerOf(u), n = u % N, mask = MODES[m], base = u - n, rush = fast && u < N;
        if (rush) {      // «fretta»: both ways along every street the mode may use
          for (const { edge, to, forward } of this.un[n]) {
            if (!fastEdge(edge, mode)) continue;
            relax(u, { to, edge, a: forward ? 0 : edge.length, b: forward ? edge.length : 0, mode: m, access: 0, weight: cost(edge, edge.length, m, true) });
          }
        } else for (const { edge, to, mask: allowed, forward } of this.adj[n]) {
          if (!(allowed & mask)) continue;
          relax(u, { to: base + to, edge, a: forward ? 0 : edge.length, b: forward ? edge.length : 0, mode: m, access: 0, weight: cost(edge, edge.length, m) });
        }
        // park and get out: where the vehicle cannot get there, or (dearly) when no way through for it is found at all
        if (!walking && u < N) relax(u, { to: N + n, weight: reaches ? 3600 : 30, access: 0 });
        if (ride) for (const l of links.to.get(n) || []) relax(u, { to: (u < N ? STOP : LAND) + l.stop, mode: 'walk', link: l, into: true, weight: l.metres / WALK, access: l.metres });
      } else if (ride && u >= STOP && u < FIRST) {
        const landed = u >= LAND, id = u - (landed ? LAND : STOP);
        for (const l of links.from[id]) relax(u, { to: l.node + (landed ? N : 0), mode: 'walk', link: l, weight: l.metres / WALK, access: l.metres });
        for (const [eta, r] of arrivals(id)) {      // the first one that comes after one gets there; none listed: not running
          const k = r.stops.findIndex(q => q.id === id); if (k < 0 || k >= r.stops.length - 1) continue;
          const t = clock[u], wait = eta >= t ? eta - t : (r.head - (t - eta) % r.head) % r.head;
          relax(u, { to: offsets[r.id] + k, weight: wait + 30, access: 0, wait });
        }
      } else if (ride && u >= FIRST) {
        const r = transit.net.routes.find(q => u >= offsets[q.id] && u < offsets[q.id] + q.stops.length), k = u - offsets[r.id], here = r.stops[k];
        if (prev.get(u).from >= FIRST) relax(u, { to: LAND + here.id, weight: 5, access: 0 });      // got somewhere: may get off
        if (k + 1 < r.stops.length) relax(u, { to: u + 1, weight: r.time(r.stops[k + 1].s) - r.time(here.s), access: 0, ride: r, s0: here.s, s1: r.stops[k + 1].s });
      }
    }
    if (!prev.has(G)) return null;
    const steps = [];
    for (let n = G; n !== S;) { const p = prev.get(n); steps.push(p); n = p.from; }
    steps.reverse();
    const legs = [], o = {};
    const leg = (kind, line) => { let l = legs.at(-1); if (!l || l.mode !== kind || l.line !== line) legs.push(l = { mode: kind, line, points: [], distance: 0, time: 0 }); return l; };
    const addPoint = (l, p) => { const last = l.points.at(-1); if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > .05) l.points.push(p); };
    let access = 0, waiting = 0;
    for (const p of steps) {
      if (p.wait !== undefined) waiting = p.wait + 30;
      if (p.ride) {
        const l = leg(p.ride.type.tram ? 'tram' : 'bus', p.ride.line.ref);
        l.time += p.weight + waiting; waiting = 0; l.distance += p.s1 - p.s0;
        for (let d = p.s0; d < p.s1 + 12; d += 12) { p.ride.point(Math.min(d, p.s1), o); addPoint(l, [o.x, o.z]); }
      } else if (p.edge) {
        const l = leg(p.mode, undefined), length = Math.abs(p.b - p.a);
        l.distance += length + p.access; l.time += length / speed(p.edge, p.mode) + p.access / WALK; access += p.access;
        slice(p.edge, p.a, p.b).forEach(q => addPoint(l, q));
      } else if (p.access) {      // to and from a stop: along the way it stands by, then across to the pole
        const l = leg('walk', undefined), { edge, s: along } = p.link.p, st = transit.net.stops[p.link.stop];
        const way = slice(edge, p.link.node === edge.a ? 0 : edge.length, along); way.push([st.x, st.z]); if (!p.into) way.reverse();
        way.forEach(q => addPoint(l, q)); l.distance += p.access; l.time += p.weight;
      }
    }
    const shown = legs.filter(l => l.points.length > 1);
    shown.forEach((l, i) => { const end = shown[i - 1]?.points.at(-1); if (end && Math.hypot(end[0] - l.points[0][0], end[1] - l.points[0][1]) > .05) l.points.unshift(end); });      // one unbroken line
    const points = shown.flatMap(l => l.points);
    if (points.length < 2) return null;
    const total = key => legs.reduce((sum, l) => sum + l[key], 0);
    const NAMES = { walk: 'a piedi', bike: 'bici', car: 'auto', bus: 'bus', tram: 'tram' };
    let label = shown.filter((l, i) => !(l.mode === 'walk' && l.distance < 60 && shown.length > 1)).map(l => NAMES[l.mode] + (l.line ? ' ' + l.line : '')).join(' + ') || NAMES[mode];
    return { points, legs: shown, distance: total('distance'), time: total('time'), access, mode, fast: !!fast, label: label[0].toUpperCase() + label.slice(1) };
  }
}
