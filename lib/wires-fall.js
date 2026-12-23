// The overhead wires as a graph held up by its supports. While every support stands they are static thin lines; when a pole
// breaks, the stretch it carried is taken out of the static lines and becomes a "piece": with one support gone it only sags
// between its neighbours, with two or more (or with nothing to hang from) it snaps at the broken supports and falls as a rope.
// Pieces are simulated only until they come to rest, and live here for good (not per tile), so they are still there later.
import * as THREE from 'three';
import { Pool, bar } from './transit-models.js';

const CELL = 40, SEG = 2, STEP = 1/60, REACH = 80, FLOOR = .05, G = 9.8;
const MAXP = 4000, MAXBARS = 9000;           // particles and drawn bars over all pieces
const SIDE = .3;                             // a trolleybus line is two wires this far either side of its axis
const tops = { car: 1.47, moto: 1.1, bike: 1.1, bus: 3.15, tram: 3.3 };

export class WireNet {
  constructor(ctx, mat, heights) {
    this.ctx = ctx; this.H = heights; this.up = (x, z) => ctx.geo.roadFloor?.(x, z) || 0;
    this.nodes = []; this.edges = []; this.grid = new Map(); this.support = new Map(); this.gone = new Set(); this.pieces = [];
    this.pool = new Pool(ctx.scene, bar(), mat, MAXBARS); this.deadCount = 0; this.sagCount = 0; this.used = 0; this.acc = 0; this.dirty = false; this.near = []; this.high = false;
  }
  // ---- building the graph
  node(x, z, tram) { const n = { x, z, tram, edges: [], sup: [] }; this.nodes.push(n); return n; }
  edge(a, b, line, link = false) {
    const L = Math.hypot(b.x - a.x, b.z - a.z) || .01, e = { a, b, line, link, len: L, rx: -(b.z - a.z)/L, rz: (b.x - a.x)/L, state: 0, piece: null, chain: null, seg: null, off: 0, n: 0 };
    this.edges.push(e); a.edges.push(e); b.edges.push(e); this.register(e); return e;
  }
  register(e) { for (const n of [e.a, e.b]) { const k = Math.floor(n.x/CELL)*8192 + Math.floor(n.z/CELL), l = this.grid.get(k); if (!l) this.grid.set(k, [e]); else if (!l.includes(e)) l.push(e); } }
  split(e, u) {                              // cut an edge at u; returns the node there (an end if it is close enough)
    if (u*e.len < 1.5) return e.a; if ((1 - u)*e.len < 1.5) return e.b;
    const b = e.b, m = this.node(e.a.x + (b.x - e.a.x)*u, e.a.z + (b.z - e.a.z)*u, e.a.tram);
    b.edges.splice(b.edges.indexOf(e), 1); e.b = m; m.edges.push(e); e.len *= u; this.register(e); this.edge(m, b, e.line); return m;
  }
  nearestEdge(x, z, tram, r, skip) {
    let best = r, hit = null, at = 0;
    for (let i = Math.floor((x-r)/CELL) - 1; i <= Math.floor((x+r)/CELL) + 1; i++) for (let j = Math.floor((z-r)/CELL) - 1; j <= Math.floor((z+r)/CELL) + 1; j++) {
      const l = this.grid.get(i*8192+j); if (l) for (const e of l) { if (e.a.tram !== tram || e.line === skip || e.link) continue;
        const X = e.b.x - e.a.x, Z = e.b.z - e.a.z, u = Math.max(0, Math.min(1, ((x-e.a.x)*X + (z-e.a.z)*Z) / (X*X + Z*Z || 1))), d = Math.hypot(x - e.a.x - X*u, z - e.a.z - Z*u); if (d < best) { best = d; hit = e; at = u; } } }
    return hit ? { e: hit, u: at } : null;
  }
  // lines = [{ tram, p: [[x, z], ...] }], supports = [{ i, x, z, tram }] (where each support holds its wire)
  build(lines, supports, material) {
    const ends = [];
    lines.forEach(({ tram, p }, line) => { let a = this.node(p[0][0], p[0][1], tram); ends.push([a, line]); for (let k = 1; k < p.length; k++) { const b = this.node(p[k][0], p[k][1], tram); this.edge(a, b, line); a = b; } ends.push([a, line]); });
    for (const s of supports) { const h = this.nearestEdge(s.x, s.z, s.tram, 2.5); if (!h) continue; const n = this.split(h.e, h.u); n.sup.push(s.i); this.support.set(s.i, n); }
    for (const [n, line] of ends) { const h = this.nearestEdge(n.x, n.z, n.tram, 3.2, line); if (!h) continue; const m = this.split(h.e, h.u); if (m !== n) this.edge(n, m, line, true); }   // where one line takes over from another
    const cells = new Map();
    for (const e of this.edges) { if (e.link) continue; const k = `${Math.floor(e.a.x/600)},${Math.floor(e.a.z/600)}`, v = cells.get(k) || cells.set(k, { v: [], edges: [] }).get(k), y = this.H[e.a.tram]; e.off = v.v.length;
      for (const o of e.a.tram ? [0] : [-SIDE, SIDE]) v.v.push(e.a.x + e.rx*o, y, e.a.z + e.rz*o, e.b.x + e.rx*o, y, e.b.z + e.rz*o); e.n = v.v.length - e.off; v.edges.push(e); }
    const list = [];
    for (const [k, v] of cells) { const [i, j] = k.split(',').map(Number), g = new THREE.BufferGeometry(), a = new THREE.Float32BufferAttribute(v.v, 3); g.setAttribute('position', a); const o = new THREE.LineSegments(g, material); o.visible = false; this.ctx.scene.add(o); for (const e of v.edges) e.seg = a; list.push([(i+.5)*600, (j+.5)*600, o]); }
    return list;
  }
  hide(e) { if (!e.seg) return; const a = e.seg.array; for (let k = e.off + 3; k < e.off + e.n; k += 3) { a[k] = a[e.off]; a[k+1] = a[e.off+1]; a[k+2] = a[e.off+2]; } e.seg.needsUpdate = true; e.seg = null; }

  // ---- breaking. entries = [{ i, rec, h, rigid, px, pz }] for every support that hung from the pole just broken
  release(entries) {
    const starts = [];
    for (const s of entries) { this.gone.add(s.i); const n = this.support.get(s.i); if (n) starts.push([n, s]); }
    for (const [n, s] of starts) {
      const span = s.rigid ? null : s;       // a bracket goes down with its pole; a long span wire comes down on its own
      if (this.pinned(n)) { if (span) this.piece([], [[n, span]], false); continue; }
      this.piece(this.walk(n), span ? [[n, span]] : [], null);
    }
  }
  pinned(n) { for (const i of n.sup) if (!this.gone.has(i)) return true; return false; }
  released(n) { return n.sup.length > 0 && !this.pinned(n); }
  walk(start) {                              // the edges around a released node, up to the supports that still stand
    const dist = new Map([[start, 0]]), queue = [start], edges = new Set();
    while (queue.length) { const n = queue.pop(), d = dist.get(n); if (this.pinned(n) || d > REACH) continue;
      for (const e of n.edges) { edges.add(e); const m = e.a === n ? e.b : e.a, v = this.released(m) ? 0 : d + e.len; if (!(dist.get(m) <= v)) { dist.set(m, v); queue.push(m); } } }
    return [...edges];
  }
  piece(edges, spans, sag) {
    const set = new Set(edges), old = new Set(); for (const e of set) if (e.piece) old.add(e.piece);
    for (const [n] of spans) for (const e of n.edges) if (e.piece) old.add(e.piece);
    for (const p of old) for (const e of p.edges) set.add(e);
    const nodes = new Set(); for (const e of set) { nodes.add(e.a); nodes.add(e.b); }
    let broken = 0, pins = 0, loose = false, wasDown = false;
    for (const n of nodes) { if (this.released(n)) broken++; const open = n.edges.some(e => !set.has(e)); if (this.pinned(n) || open) pins++; else if (n.edges.length === 1) loose = true; }
    for (const p of old) if (p.down) wasDown = true;
    const down = sag === false ? wasDown : wasDown || broken >= 2 || !pins || loose;

    const X = [], Y = [], Z = [], PIN = [], C = [], R = [], follow = [], shared = new Map(), chains = [], recs = [], add = (x, y, z, pin) => { X.push(x); Y.push(y); Z.push(z); PIN.push(pin); return X.length - 1; };
    // where a node is now: in the piece that had it before, else up on the wire
    const was = (e, n) => { const p = e.piece, c = e.chain; if (!p || !c) return null; const k = n === e.a ? c[0] : c[c.length-1]; return [p.x[k], p.y[k], p.z[k]]; };
    const end = (e, n) => {
      const cut = down && this.released(n); if (!cut && shared.has(n)) return shared.get(n);
      const held = this.pinned(n) || n.edges.some(o => !set.has(o)); let q = e && was(e, n);
      if (!q) for (const o of n.edges) if ((q = was(o, n))) break;
      const h = this.H[n.tram] + this.up(n.x, n.z), k = held ? add(n.x, h, n.z, 1) : q ? add(q[0], q[1], q[2], 0) : add(n.x, h, n.z, 0); if (!cut) shared.set(n, k); return k;
    };
    const tight = this.used + [...set].reduce((s, e) => s + e.len/SEG, 0) > MAXP;
    for (const e of set) {
      const K = Math.max(1, Math.ceil(e.len / (tight ? 8 : SEG))), a = end(e, e.a), b = end(e, e.b), c = [a];
      for (let k = 1; k < K; k++) { const u = k/K; let x = X[a] + (X[b]-X[a])*u, y = Y[a] + (Y[b]-Y[a])*u, z = Z[a] + (Z[b]-Z[a])*u;
        if (e.piece && e.chain && e.chain.length === K + 1) { const j = e.chain[k]; x = e.piece.x[j]; y = e.piece.y[j]; z = e.piece.z[j]; } else if (!e.piece) { x = e.a.x + (e.b.x-e.a.x)*u; z = e.a.z + (e.b.z-e.a.z)*u; y = this.H[e.a.tram] + this.up(x, z); }
        c.push(add(x, y, z, 0)); }
      c.push(b); for (let k = 1; k < c.length; k++) { C.push(c[k-1], c[k]); R.push(e.len/K); } chains.push(c);
    }
    // span wires: from the top of the falling pole to the wire it carried
    for (const p of old) for (const s of p.spans) spans = [...spans, [s.node, s.s, s]];
    const lines = [];
    for (const [node, s, prev] of spans) {
      let tip = shared.get(node) ?? null; if (tip === null) for (const e of node.edges) if (set.has(e)) { const c = chains[[...set].indexOf(e)]; tip = e.a === node ? c[0] : c[c.length-1]; break; }
      const h = this.H[node.tram] + this.up(node.x, node.z); if (tip === null) tip = add(node.x, h, node.z, 1);
      const top = [0, 0, 0]; this.poleTop(s, top); const L = Math.hypot(node.x - s.px, node.z - s.pz), K = Math.max(2, Math.ceil(L / SEG)), c = [add(top[0], top[1], top[2], 1)]; follow.push([c[0], s]); recs.push(s.rec);
      for (let k = 1; k < K; k++) { const u = k/K, j = prev && prev.c.length === K + 1 ? prev.c[k] : -1; c.push(j >= 0 ? add(prev.piece.x[j], prev.piece.y[j], prev.piece.z[j], 0) : add(top[0] + (node.x-top[0])*u, top[1] + (h-top[1])*u, top[2] + (node.z-top[2])*u, 0)); }
      c.push(tip); for (let k = 1; k < c.length; k++) { C.push(c[k-1], c[k]); R.push(Math.max(.2, L)/K); } lines.push({ c, node, s });
    }

    const n = X.length, p = { down, edges: [...set], spans: lines, n, x: Float32Array.from(X), y: Float32Array.from(Y), z: Float32Array.from(Z), px: Float32Array.from(X), py: Float32Array.from(Y), pz: Float32Array.from(Z), y0: Float32Array.from(Y), pin: Uint8Array.from(PIN), c: Int32Array.from(C), r: Float32Array.from(R), follow, recs, drop: new Float32Array(n), t: 0, calm: 0, awake: true, held: [], check: 0, cx: 0, cz: 0, rad: 0 };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < n; k++) { x0 = Math.min(x0, X[k]); x1 = Math.max(x1, X[k]); z0 = Math.min(z0, Z[k]); z1 = Math.max(z1, Z[k]); } p.cx = (x0+x1)/2; p.cz = (z0+z1)/2; p.rad = Math.hypot(x1-x0, z1-z0)/2;
    this.order(p);
    if (!down) { this.sagShape(p, chains); if (old.size) p.t = 6; }          // already sagging: do not spring back up first

    for (const q of old) { this.pieces.splice(this.pieces.indexOf(q), 1); this.used -= q.n; }
    p.edges.forEach((e, k) => { if (e.state !== 2 && down) this.deadCount++; else if (!e.state && !down) this.sagCount++; if (e.state === 1 && down) this.sagCount--; e.state = down ? 2 : 1; e.piece = p; e.chain = chains[k]; this.hide(e); });
    for (const s of lines) s.piece = p;
    this.pieces.push(p); this.used += n; this.dirty = true;
    if (down && !wasDown && p.edges.length) { let done = 0; for (const e of p.edges) for (const q of [e.a, e.b]) if (this.released(q) && done < 2) { done++; this.ctx.fx?.sparks?.(q.x, this.H[q.tram], q.z, 0, 0, 14, 4); this.ctx.audio?.play?.('snap', 1, { x: q.x, z: q.z }); } }
  }
  // constraints ordered outwards from what is held, so that one sweep carries the pull along the whole rope
  order(p) {
    const m = p.r.length, at = Array.from({ length: p.n }, () => []), seen = new Uint8Array(p.n), used = new Uint8Array(m), o = [], queue = [];
    for (let i = 0; i < m; i++) { at[p.c[i*2]].push(i); at[p.c[i*2+1]].push(i); }
    for (let k = 0; k < p.n; k++) if (p.pin[k]) { seen[k] = 1; queue.push(k); }
    for (let start = 0; start <= p.n; start++) {
      for (let h = 0; h < queue.length; h++) { const a = queue[h]; for (const i of at[a]) { if (used[i]) continue; used[i] = 1; const b = p.c[i*2] === a ? p.c[i*2+1] : p.c[i*2]; o.push(a, b, i); if (!seen[b]) { seen[b] = 1; queue.push(b); } } }
      queue.length = 0; while (start < p.n && seen[start]) start++; if (start < p.n) { seen[start] = 1; queue.push(start); }
    }
    p.o = Int32Array.from(o);
  }
  // still held at both ends: the wire settles a little lower between the supports that are left, no rope needed
  sagShape(p, chains) {
    const d = new Float64Array(p.n).fill(1e9); for (let k = 0; k < p.n; k++) if (p.pin[k] === 1) d[k] = 0;
    for (const c of p.spans) d[c.c[0]] = 1e9;   // the pole end is not a support any more
    for (let pass = 0, more = true; more && pass < 200; pass++) { more = false; for (const c of chains) for (let k = 1; k < c.length; k++) { const a = c[k-1], b = c[k], L = Math.hypot(p.x[a]-p.x[b], p.z[a]-p.z[b]) || .5; if (d[a] + L < d[b] - 1e-3) { d[b] = d[a] + L; more = true; } if (d[b] + L < d[a] - 1e-3) { d[a] = d[b] + L; more = true; } } }
    let far = 0; for (let k = 0; k < p.n; k++) if (d[k] < 1e8) far = Math.max(far, d[k]); const depth = Math.min(1.4, .25 + far*.03);
    for (const c of chains) for (const k of c) if (p.pin[k] !== 1 && d[k] < 1e8) { p.pin[k] = 2; p.drop[k] = depth * Math.sin(Math.PI/2 * d[k]/(far || 1)); p.y0[k] = this.H[p.edges[0]?.a.tram ?? 0] + this.up(p.x[k], p.z[k]); }
  }
  poleTop(s, out) { const m = s.rec.m, y = s.h + 1; out[0] = m[4]*y + m[12]; out[1] = m[5]*y + m[13]; out[2] = m[6]*y + m[14]; }

  // ---- simulation
  floorAt(p, k, near) {                      // the ground, or the roof of whatever the wire came down on
    const x = p.x[k], z = p.z[k]; let f = this.up(x, z) + FLOOR; p.on = null;
    for (let i = 0; i < near.length; i++) { const m = near[i], top = tops[m.kind]; if (!top || m.hidden) continue; const dx = x - m.x, dz = z - m.z, c = Math.cos(m.yaw), s = Math.sin(m.yaw); if (Math.abs(dx*c - dz*s) > m.hw || Math.abs(dx*s + dz*c) > m.hl) continue;
      const t = top + this.up(m.x, m.z); if (t > f && p.py[k] >= t - .12) { f = t; p.on = m; } }
    return f;
  }
  step(p, h) {
    const { x, y, z, px, py, pz, pin, o, r } = p, geo = this.ctx.geo; let fast = 0; p.t += h;
    for (let i = 0; i < p.follow.length; i++) { const f = p.follow[i], k = f[0], m = f[1].rec.m, Y = f[1].h + 1; x[k] = m[4]*Y + m[12]; y[k] = m[5]*Y + m[13]; z[k] = m[6]*Y + m[14]; }
    // a slow damped bounce from the taut line to the sag
    const sag = p.t > 6 ? 1 : 1 - Math.exp(-2.2*p.t) * Math.cos(5*p.t);
    let near = this.near; if (this.ctx.movers) this.ctx.movers.near(p.cx, p.cz, p.rad + 8, near); else near.length = 0;
    p.held.length = 0;
    for (let k = 0; k < p.n; k++) {
      if (pin[k] === 2) { y[k] = p.y0[k] - p.drop[k]*sag; continue; } if (pin[k]) continue;
      // a wire has weight and no spring: capped speed and hardly any way back up, or the free ends crack like whips
      let vx = (x[k]-px[k])*.965, vy = y[k]-py[k], vz = (z[k]-pz[k])*.965; vy *= vy > 0 ? .5 : .99; const s = Math.abs(vx) + Math.abs(vy) + Math.abs(vz); if (s > .16) { const f = .16/s; vx *= f; vy *= f; vz *= f; } px[k] = x[k]; py[k] = y[k]; pz[k] = z[k]; x[k] += vx; y[k] += vy - G*h*h; z[k] += vz;
    }
    for (let pass = 0; pass < 3; pass++) for (let j = 0; j < o.length; j += 3) {
      const a = o[j], b = o[j+1], dx = x[b]-x[a], dy = y[b]-y[a], dz = z[b]-z[a], d = Math.sqrt(dx*dx + dy*dy + dz*dz), rest = r[o[j+2]]; if (d <= rest) continue;   // a rope pulls, it never pushes
      let wa = pin[a] ? 0 : pass ? .5 : 0, wb = pin[b] ? 0 : pass && !pin[a] ? .5 : 1; if (!pin[a] && pin[b]) wa = 1; const k = (d - rest)/d;
      x[a] += dx*k*wa; y[a] += dy*k*wa; z[a] += dz*k*wa; x[b] -= dx*k*wb; y[b] -= dy*k*wb; z[b] -= dz*k*wb;
    }
    for (let k = 0; k < p.n; k++) {
      if (pin[k]) continue;
      if ((x[k] !== px[k] || z[k] !== pz[k]) && geo.inBuilding(x[k], z[k]) && !geo.inBuilding(px[k], pz[k])) { x[k] = px[k]; z[k] = pz[k]; }
      const f = this.floorAt(p, k, near); if (y[k] <= f) { y[k] = f; py[k] = f; px[k] += (x[k]-px[k])*.35; pz[k] += (z[k]-pz[k])*.35; if (p.on) p.held.push(k); }
      const v = Math.abs(x[k]-px[k]) + Math.abs(y[k]-py[k]) + Math.abs(z[k]-pz[k]); if (v > fast) fast = v;
    }
    p.calm = fast < .0025 ? p.calm + h : 0;
    let poles = false; for (let i = 0; i < p.recs.length; i++) if (p.recs[i].body) poles = true;
    if (!poles && p.t > (p.down ? 1.5 : 5) && (p.calm > .5 || p.t > 14)) { p.awake = false; for (let k = 0; k < p.n; k++) { px[k] = x[k]; py[k] = y[k]; pz[k] = z[k]; } }
  }
  tick(dt) {
    if (!this.pieces.length) return;
    this.acc = Math.min(this.acc + dt, STEP*3);
    while (this.acc >= STEP) { this.acc -= STEP; for (let i = 0; i < this.pieces.length; i++) if (this.pieces[i].awake) { this.step(this.pieces[i], STEP); this.dirty = true; } }
    // a wire left lying on a vehicle falls off when the vehicle goes
    for (let i = 0; i < this.pieces.length; i++) { const p = this.pieces[i]; if (p.awake || !p.held.length || (p.check -= dt) > 0) continue; p.check = .5; this.ctx.movers?.near(p.cx, p.cz, p.rad + 8, this.near);
      for (let j = 0; j < p.held.length; j++) { const k = p.held[j]; if (this.floorAt(p, k, this.near) < p.y[k] - .1) { p.awake = true; p.t = 1.5; p.calm = 0; break; } } }
    if (this.dirty) this.draw();
  }
  draw() {
    this.dirty = false; const P = this.pool; P.begin();
    if (!this.high) for (let i = 0; i < this.pieces.length; i++) { const p = this.pieces[i];
      for (let j = 0; j < p.edges.length; j++) { const e = p.edges[j], c = e.chain, t = p.down ? .032 : .018; for (let k = 1; k < c.length; k++) { if (e.a.tram) this.bar(p, c[k-1], c[k], 0, 0, t); else { this.bar(p, c[k-1], c[k], e.rx*SIDE, e.rz*SIDE, t); this.bar(p, c[k-1], c[k], -e.rx*SIDE, -e.rz*SIDE, t); } } }
      for (let j = 0; j < p.spans.length; j++) { const c = p.spans[j].c; for (let k = 1; k < c.length; k++) this.bar(p, c[k-1], c[k], 0, 0, .028); } }
    P.end();
  }
  bar(p, a, b, ox, oz, t) {                  // at a held end the two wires still meet the static ones exactly
    const dz = p.z[b] - p.z[a], flat = Math.abs(p.x[b] - p.x[a]) + Math.abs(dz) < .002;
    this.pool.span(p.x[a] + ox, p.y[a], p.z[a] + oz, p.x[b] + ox, p.y[b], p.z[b] + oz + (flat ? .003 : 0), t);
  }
  show(high) { if (high !== this.high) { this.high = high; this.dirty = true; if (this.pieces.length) this.draw(); } }

  // ---- questions from the vehicles
  // Is the line overhead at this spot, running roughly along (dx, dz), lying in the street? (no live wire as close)
  dead(x, z, dx, dz) {
    if (!this.deadCount) return false; let dead = 2.5, live = 1e9;
    for (let i = Math.floor((x-12)/CELL); i <= Math.floor((x+12)/CELL); i++) for (let j = Math.floor((z-12)/CELL); j <= Math.floor((z+12)/CELL); j++) { const l = this.grid.get(i*8192+j); if (l) for (let k = 0; k < l.length; k++) { const e = l[k], a = e.a, X = e.b.x - a.x, Z = e.b.z - a.z, L = Math.hypot(X, Z) || 1; if (e.link || Math.abs((X*dx + Z*dz)/L) < .6) continue; let u = ((x-a.x)*X + (z-a.z)*Z)/(L*L); u = u < 0 ? 0 : u > 1 ? 1 : u; const d = Math.hypot(x - a.x - X*u, z - a.z - Z*u); if (e.state === 2) { if (d < dead) dead = d; } else if (d < live) live = d; } }
    return dead < 2.5 && live > dead + 1;
  }
  // how far the wire above this spot has come down (sagging stretches only)
  dip(x, z) {
    if (!this.sagCount) return 0;
    for (let i = 0; i < this.pieces.length; i++) { const p = this.pieces[i]; if (p.down || Math.abs(x - p.cx) > p.rad + 2 || Math.abs(z - p.cz) > p.rad + 2) continue; for (let k = 0; k < p.n; k++) if (p.pin[k] === 2 && Math.abs(p.x[k] - x) < 1.2 && Math.abs(p.z[k] - z) < 1.2) return p.y0[k] - p.y[k]; }
    return 0;
  }
}
