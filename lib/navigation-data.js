// A single shared offline network for the map and multimodal route finder.
export const MODES = { car: 1, bike: 2, walk: 4 };
const CELL = 300;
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
function speed(edge, mode) {
  if (mode === 'walk') return edge.flags & 1 ? .85 : 1.4;
  if (mode === 'bike') return Math.min(5.5, edge.speed / 3.6);
  return edge.speed / 3.6 * (edge.cls < 5 ? .83 : .72);
}
// Penalty for restricted local streets used only for reaching a destination.
function cost(edge, distance, mode) {
  return distance / speed(edge, mode) * (mode === 'car' && (edge.flags & 2) ? 2 : 1);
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
  route(sx, sz, tx, tz, mode) {
    const mask = MODES[mode], start = this.near(sx, sz, mode), goal = this.near(tx, tz, mode);
    if (!start.length || !goal.length) return null;
    const S = this.adj.length, T = S + 1, extra = new Map(), add = (from, to, edge, a, b, access = 0, snap = null) => {
      if (!extra.has(from)) extra.set(from, []);
      const distance = Math.abs(b - a);
      // Access is estimated at walking speed, discouraging distant snaps.
      extra.get(from).push({ to, edge, fromDistance: a, toDistance: b, weight: cost(edge, distance, mode) + access / 1.4, access, snap });
    };
    for (const p of start) {
      const e = p.edge;
      if (e.f & mask) add(S, e.b, e, p.s, e.length, p.d, p);
      if (e.r & mask) add(S, e.a, e, p.s, 0, p.d, p);
      // A point exactly on a junction may enter other outgoing edges.
      if (p.s < .1) add(S, e.a, e, 0, 0, p.d, p);
      if (e.length - p.s < .1) add(S, e.b, e, e.length, e.length, p.d, p);
    }
    for (const p of goal) {
      const e = p.edge;
      if (e.f & mask) add(e.a, T, e, 0, p.s, p.d, p);
      if (e.r & mask) add(e.b, T, e, e.length, p.s, p.d, p);
      if (p.s < .1) add(e.a, T, e, 0, 0, p.d, p);
      if (e.length - p.s < .1) add(e.b, T, e, e.length, e.length, p.d, p);
    }
    // Same edge is legal only in an allowed travel direction.
    for (const a of start) for (const b of goal) if (a.edge === b.edge && ((b.s >= a.s ? a.edge.f : a.edge.r) & mask)) add(S, T, a.edge, a.s, b.s, a.d + b.d, a);
    const dist = new Float64Array(T + 1); dist.fill(Infinity); dist[S] = 0;
    const visited = new Uint8Array(T + 1), prev = new Map(), queue = new Heap();
    queue.push([0, S]);
    const upperSpeed = mode === 'car' ? 37 : mode === 'bike' ? 5.5 : 1.4;
    const heuristic = n => n === T ? 0 : Math.hypot(this.nodes[n * 2] - tx, this.nodes[n * 2 + 1] - tz) / upperSpeed;
    function relax(u, path, g) {
      const next = g + path.weight;
      if (next >= dist[path.to]) return;
      dist[path.to] = next; prev.set(path.to, { ...path, from: u });
      queue.push([next + heuristic(path.to), path.to]);
    }
    while (queue.items.length) {
      const [, u] = queue.pop();
      if (visited[u]) continue;
      if (u === T) break;
      visited[u] = 1;
      if (u !== S) for (const { edge, to, mask: allowed, forward } of this.adj[u]) {
        if (!(allowed & mask)) continue;
        relax(u, { to, edge, fromDistance: forward ? 0 : edge.length, toDistance: forward ? edge.length : 0, weight: cost(edge, edge.length, mode), access: 0 }, dist[u]);
      }
      for (const path of extra.get(u) || []) relax(u, path, dist[u]);
    }
    if (!prev.has(T)) return null;
    const steps = [];
    for (let n = T; n !== S;) { const p = prev.get(n); steps.push(p); n = p.from; }
    steps.reverse();
    const points = [], addPoint = p => { const last = points.at(-1); if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > .05) points.push(p); };
    let distance = 0, time = 0, access = 0;
    for (const p of steps) {
      const length = Math.abs(p.toDistance - p.fromDistance);
      distance += length; time += length / speed(p.edge, mode); access += p.access;
      slice(p.edge, p.fromDistance, p.toDistance).forEach(addPoint);
    }
    if (points.length < 2) return null;
    return { points, distance: distance + access, time: time + access / 1.4, access, mode, steps: steps.map(s => ({ id: s.edge.id, from: s.fromDistance, to: s.toDistance })) };
  }
}
