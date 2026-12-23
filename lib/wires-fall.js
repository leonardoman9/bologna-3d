// The overhead wires as a graph held up by its supports. While every support stands they are static thin lines; when a pole
// breaks, the stretch it carried is taken out of the static lines and becomes a "piece": with one support gone it only sags
// between its neighbours, with two or more (or with nothing to hang from) it snaps at the broken supports and falls as a rope.
// Pieces are simulated only until they come to rest, and live here for good (not per tile), so they are still there later.
import * as THREE from 'three';
import { Pool, bar } from './transit-models.js';
import { inPoly } from './geo.js';

const CELL = 40, SEG = .8, STEP = 1/60, REACH = 80, FLOOR = .05, G = 9.8, SLACK = .1, LINK = 6.5;
const ITER = 10, GRIP = .28;                  // constraint sweeps per step; how much sideways speed the ground takes each step
const MAXP = 6000, BUSY = 1200, BUDGET = 1600, MAXBARS = 12000;           // particles and drawn bars over all pieces
export const SIDE = .3;                             // a trolleybus line is two wires this far either side of its axis
// footprints with their bounds, to be asked without allocating. A footprint is a list of rings (outline, holes).
const box = rings => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of rings[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, x1, z0, z1, rings }; };
function inside(list, x, z) { for (let i = 0; i < list.length; i++) { const h = list[i]; if (x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1 && inPoly(x, z, h.rings)) return true; } return false; }
const tops = { car: 1.47, moto: 1.1, bike: 1.1, bus: 3.15, tram: 3.3 };

export class WireNet {
  constructor(ctx, mat, heights) {
    this.ctx = ctx; this.H = heights; this.up = (x, z) => ctx.geo.roadFloor?.(x, z) || 0;
    this.nodes = []; this.edges = []; this.grid = new Map(); this.support = new Map(); this.gone = new Set(); this.pieces = [];
    this.pool = new Pool(ctx.scene, bar(), mat, MAXBARS); this.deadCount = 0; this.sagCount = 0; this.used = 0; this.acc = 0; this.turn = 0; this.dirty = false; this.near = []; this.high = false;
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
    for (const [n, line] of ends) { const h = this.nearestEdge(n.x, n.z, n.tram, LINK, line); if (!h) continue; const m = this.split(h.e, h.u); if (m !== n) this.edge(n, m, line, true); }   // where one line takes over from another
    this.normals();
    const cells = new Map();
    for (const e of this.edges) { const k = `${Math.floor(e.a.x/600)},${Math.floor(e.a.z/600)}`, v = cells.get(k) || cells.set(k, { v: [], edges: [] }).get(k), y = this.H[e.a.tram] + this.up(e.a.x, e.a.z), y1 = this.H[e.b.tram] + this.up(e.b.x, e.b.z); e.off = v.v.length;
      for (const o of e.a.tram ? [0] : [-1, 1]) v.v.push(e.a.x + e.na[0]*o, y, e.a.z + e.na[1]*o, e.b.x + e.nb[0]*o, y1, e.b.z + e.nb[1]*o); e.n = v.v.length - e.off; v.edges.push(e); }
    const list = [];
    for (const [k, v] of cells) { const [i, j] = k.split(',').map(Number), g = new THREE.BufferGeometry(), a = new THREE.Float32BufferAttribute(v.v, 3); g.setAttribute('position', a); const o = new THREE.LineSegments(g, material); o.visible = false; this.ctx.scene.add(o); for (const e of v.edges) e.seg = a; list.push([(i+.5)*600, (j+.5)*600, o]); }
    return list;
  }
  // one sideways direction per node, shared by the lines that meet there, so that the two wires have no steps or gaps
  normals() {
    for (const n of this.nodes) { const main = n.edges.filter(e => !e.link), l = main.length ? main : n.edges; let x = l[0].rx, z = l[0].rz;
      if (l.length === 2) { const s = x*l[1].rx + z*l[1].rz < 0 ? -1 : 1, X = x + l[1].rx*s, Z = z + l[1].rz*s, L = Math.hypot(X, Z) || 1, k = Math.min(1.3, 2/L) / L; x = X*k; z = Z*k; }
      n.nx = x; n.nz = z; }
    for (const e of this.edges) { const s = e.a.nx*e.rx + e.a.nz*e.rz < 0 ? -SIDE : SIDE, na = [e.a.nx*s, e.a.nz*s], t = e.b.nx*na[0] + e.b.nz*na[1] < 0 ? -SIDE : SIDE; e.na = e.a.tram ? [0, 0] : na; e.nb = e.a.tram ? [0, 0] : [e.b.nx*t, e.b.nz*t]; }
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

    const X = [], Y = [], Z = [], PIN = [], C = [], R = [], follow = [], shared = new Map(), chains = [], recs = [], folds = [], add = (x, y, z, pin) => { X.push(x); Y.push(y); Z.push(z); PIN.push(pin); return X.length - 1; };
    // which side of a node a strand of an edge is on: the two wires carry on from one edge to the next
    const side = (e, n, s) => { const o = n === e.a ? e.na : e.nb; return (o[0]*n.nx + o[1]*n.nz < 0 ? -s : s); };
    const offset = (e, n, s) => { const o = n === e.a ? e.na : e.nb; return [n.x + o[0]*s, n.z + o[1]*s]; };
    // where a strand is now at a node: in the piece that had it before, else up on the wire
    const was = (e, n, key) => { const p = e.piece, c = e.chain; if (!p || !c) return null; for (let j = 0; j < c.length; j++) { const s = e.a.tram ? 0 : j*2 - 1; if (s && side(e, n, s) !== key) continue; const k = n === e.a ? c[j][0] : c[j][c[j].length-1]; return [p.x[k], p.y[k], p.z[k]]; } return null; };
    const end = (e, n, s) => {
      const key = s ? side(e, n, s) : 0, id = shared.get(n) || shared.set(n, []).get(n), cut = down && this.released(n); if (!cut && id[key+1] !== undefined) return id[key+1];
      const held = this.pinned(n) || n.edges.some(o => !set.has(o)); let q = was(e, n, key);
      if (!q) for (const o of n.edges) if ((q = was(o, n, key))) break;
      const h = this.H[n.tram] + this.up(n.x, n.z), [x, z] = offset(e, n, s), k = held ? add(x, h, z, 1) : q ? add(q[0], q[1], q[2], 0) : add(x, h, z, 0); if (!cut) id[key+1] = k; return k;
    };
    let busy = 0; for (const p of this.pieces) if (p.awake) busy += p.n;
    const length = [...set].reduce((s, e) => s + e.len, 0), seg = this.used + length*2/SEG > MAXP ? 6 : busy + length*2/SEG > BUSY ? 2.4 : SEG;   // coarser when much is moving at once
    for (const e of set) {
      const K = Math.max(1, Math.ceil(e.len / seg)), pair = [];
      for (const s of e.a.tram ? [0] : [-1, 1]) {
        const a = end(e, e.a, s), b = end(e, e.b, s), c = [a], old_ = e.piece && e.chain?.[s > 0 ? 1 : 0];
        for (let k = 1; k < K; k++) { const u = k/K; let x = X[a] + (X[b]-X[a])*u, y = Y[a] + (Y[b]-Y[a])*u, z = Z[a] + (Z[b]-Z[a])*u;
          if (old_ && old_.length === K + 1) { const j = old_[k]; x = e.piece.x[j]; y = e.piece.y[j]; z = e.piece.z[j]; } else if (!e.piece) { const A = offset(e, e.a, s), B = offset(e, e.b, s); x = A[0] + (B[0]-A[0])*u; z = A[1] + (B[1]-A[1])*u; y = this.H[e.a.tram] + this.up(x, z); }
          c.push(add(x, y, z, 0)); }
        c.push(b); const rest = e.len/K; for (let k = 1; k < c.length; k++) { C.push(c[k-1], c[k]); R.push(rest); if (k > 1) folds.push(c[k-2], c[k], rest*1.35); } pair.push(c);
      }
      chains.push(pair);
    }
    // span wires: from the top of the falling pole to the wire it carried
    for (const p of old) for (const s of p.spans) spans = [...spans, [s.node, s.s, s]];
    const lines = [];
    for (const [node, s, prev] of spans) {
      const ids = shared.get(node); let tip = ids ? ids.find(k => k !== undefined) ?? null : null; if (tip === null) for (const e of node.edges) if (set.has(e)) { const c = chains[[...set].indexOf(e)][0]; tip = e.a === node ? c[0] : c[c.length-1]; break; }
      const h = this.H[node.tram] + this.up(node.x, node.z); if (tip === null) tip = add(node.x, h, node.z, 1);
      const top = [0, 0, 0]; this.poleTop(s, top); const L = Math.hypot(node.x - s.px, node.z - s.pz), K = Math.max(2, Math.ceil(L / seg)), c = [add(top[0], top[1], top[2], 1)]; follow.push([c[0], s]); recs.push(s.rec);
      for (let k = 1; k < K; k++) { const u = k/K, j = prev && prev.c.length === K + 1 ? prev.c[k] : -1; c.push(j >= 0 ? add(prev.piece.x[j], prev.piece.y[j], prev.piece.z[j], 0) : add(top[0] + (node.x-top[0])*u, top[1] + (h-top[1])*u, top[2] + (node.z-top[2])*u, 0)); }
      const rest = Math.max(.2, L)/K; c.push(tip); for (let k = 1; k < c.length; k++) { C.push(c[k-1], c[k]); R.push(rest); if (k > 1) folds.push(c[k-2], c[k], rest*1.35); } lines.push({ c, node, s });
    }

    const n = X.length, p = { down, edges: [...set], spans: lines, n, x: Float32Array.from(X), y: Float32Array.from(Y), z: Float32Array.from(Z), px: Float32Array.from(X), py: Float32Array.from(Y), pz: Float32Array.from(Z), x0: Float32Array.from(X), y0: Float32Array.from(Y), z0: Float32Array.from(Z), pin: Uint8Array.from(PIN), c: Int32Array.from(C), r: Float32Array.from(R), folds: Float32Array.from(folds), follow, recs, drop: new Float32Array(n), sway: new Float32Array(n*2), t: 0, calm: 0, awake: true, held: [], check: 0, cx: 0, cz: 0, rad: 0 };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < n; k++) { x0 = Math.min(x0, X[k]); x1 = Math.max(x1, X[k]); z0 = Math.min(z0, Z[k]); z1 = Math.max(z1, Z[k]); } p.cx = (x0+x1)/2; p.cz = (z0+z1)/2; p.rad = Math.hypot(x1-x0, z1-z0)/2;
    this.order(p);
    // the buildings around, once: asking geo.inBuilding() for every particle would make garbage every step
    p.houses = []; for (const b of this.ctx.geo.solid?.near(p.cx, p.cz, p.rad + 8) || []) for (const q of b.gf ? b.gf.g : [b.p]) p.houses.push(box(q));
    const strands = chains.flat();
    if (down) this.whip(p); else { this.sagShape(p, strands); if (old.size) p.t = 7; }          // already sagging: do not spring back up first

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
  // the tension let go: every rope recoils towards what still holds it, thrashes sideways in uneven waves and throws a
  // curl now and then; on the ground that is what leaves it in loops and bends instead of a ruled line
  whip(p) {
    const d = new Float32Array(p.n).fill(-1), from = new Int32Array(p.n).fill(-1), rope = new Array(p.n), o = p.o;
    const fresh = held => ({ held, phase: Math.random()*6.28, wave: 6 + Math.random()*7, kick: 2 + Math.random()*1.8, turn: Math.random() < .5 ? -1 : 1, off: Math.random()*14 });
    for (let j = 0; j < o.length; j += 3) { const a = o[j], b = o[j+1]; if (d[a] < 0) { d[a] = 0; rope[a] = fresh(p.pin[a] > 0); } if (d[b] < 0) { d[b] = d[a] + p.r[o[j+2]]; from[b] = a; rope[b] = rope[a]; } }
    for (let k = 0; k < p.n; k++) {
      const a = from[k], R = rope[k]; if (a < 0 || p.pin[k]) continue;
      const dx = p.x[k] - p.x[a], dz = p.z[k] - p.z[a], L = Math.hypot(dx, dz) || 1, ux = dx/L, uz = dz/L, s = d[k], free = R.held ? Math.min(1, s/18) : .5;
      let side = R.kick*(.4 + free)*(Math.sin(s/R.wave*6.28 + R.phase) + .45*Math.sin(s/(R.wave*.4)*6.28 + R.phase*3)) + (Math.random() - .5)*.5, along = R.held ? -2.2*free : 0;
      const m = (s + R.off) % 16; if (m < 5.5) { const t = m/5.5*6.28; side += R.turn*5*Math.sin(t)*(.4 + free); along += 3.2*(Math.cos(t) - 1)*(.4 + free); }
      p.px[k] = p.x[k] - (-uz*side + ux*along)*STEP; p.pz[k] = p.z[k] - (ux*side + uz*along)*STEP; p.py[k] = p.y[k] - (Math.random() - .3)*1.5*STEP;
    }
  }
  // still held at both ends: the wire hangs lower between the supports that are left, swinging for a while; no rope needed
  sagShape(p, strands) {
    const d = new Float64Array(p.n).fill(1e9); for (let k = 0; k < p.n; k++) if (p.pin[k] === 1) d[k] = 0;
    for (const c of p.spans) d[c.c[0]] = 1e9;   // the pole end is not a support any more
    for (let pass = 0, more = true; more && pass < 400; pass++) { more = false; for (const c of strands) for (let k = 1; k < c.length; k++) { const a = c[k-1], b = c[k], L = Math.hypot(p.x[a]-p.x[b], p.z[a]-p.z[b]) || .5; if (d[a] + L < d[b] - 1e-3) { d[b] = d[a] + L; more = true; } if (d[b] + L < d[a] - 1e-3) { d[a] = d[b] + L; more = true; } } }
    let far = 0; for (let k = 0; k < p.n; k++) if (d[k] < 1e8) far = Math.max(far, d[k]); const depth = Math.min(1.8, .4 + far*.045);
    strands.forEach((c, j) => { const push = (j & 1 ? .8 : 1) * .45; for (let k = 0; k < c.length; k++) { const i = c[k]; if (p.pin[i] === 1 || !(d[i] < 1e8)) continue; const u = d[i]/(far || 1), a = c[Math.max(0, k-1)], b = c[Math.min(c.length-1, k+1)], L = Math.hypot(p.x[b]-p.x[a], p.z[b]-p.z[a]) || 1;
      p.pin[i] = 2; p.drop[i] = depth * u*(2 - u); p.y0[i] = this.H[p.edges[0]?.a.tram ?? 0] + this.up(p.x[i], p.z[i]); p.sway[i*2] = -(p.z[b]-p.z[a])/L*push*u; p.sway[i*2+1] = (p.x[b]-p.x[a])/L*push*u; } });
  }
  poleTop(s, out) { const m = s.rec.m, y = s.h + .45; out[0] = m[4]*y + m[12]; out[2] = m[6]*y + m[14]; out[1] = this.onPole(m, out[0], m[5]*y + m[13], out[2]); }
  // The height a wire needs to meet a point of a pole with matrix m: a leaning pole is drawn lifted in one piece by the
  // ground under its foot (lib/terrain.js), wires by the ground under each point.
  onPole(m, x, y, z) {
    const h = this.ctx.geo.height, t = m[4]*m[4] + m[6]*m[6], s = t + m[5]*m[5]; return h && t > 1e-5*s && t < .5*s ? y + h(m[12], m[14]) - h(x, z) : y;
  }

  // ---- simulation
  floorAt(p, k, near) {                      // the ground, or the roof of whatever the wire came down on
    const x = p.x[k], z = p.z[k]; let f = this.up(x, z) + FLOOR; p.on = null;
    for (let i = 0; i < near.length; i++) { const m = near[i], top = tops[m.kind]; if (!top || m.hidden) continue; const dx = x - m.x, dz = z - m.z, c = Math.cos(m.yaw), s = Math.sin(m.yaw); if (Math.abs(dx*c - dz*s) > m.hw || Math.abs(dx*s + dz*c) > m.hl) continue;
      const t = top + this.up(m.x, m.z); if (t > f && p.py[k] >= t - .12) { f = t; p.on = m; } }
    return f;
  }
  step(p, h) {
    const { x, y, z, px, py, pz, pin, o, r, folds } = p; let fast = 0; p.t += h;
    for (let i = 0; i < p.follow.length; i++) { const f = p.follow[i], k = f[0], m = f[1].rec.m, Y = f[1].h + .45; x[k] = m[4]*Y + m[12]; z[k] = m[6]*Y + m[14]; y[k] = this.onPole(m, x[k], m[5]*Y + m[13], z[k]); }
    // a slow damped bounce from the taut line to the sag, and a swing from side to side
    const sag = p.t > 7 ? 1 : 1 - Math.exp(-1.6*p.t) * Math.cos(4.2*p.t), swing = p.t > 7 ? 0 : Math.exp(-.7*p.t) * Math.sin(3.1*p.t);
    // the extra length of a broken wire shows as soon as the tension is gone
    const slack = 1 + SLACK*Math.min(1, p.t/.7);
    let near = this.near; if (this.ctx.movers) this.ctx.movers.near(p.cx, p.cz, p.rad + 8, near); else near.length = 0;
    p.held.length = 0;
    for (let k = 0; k < p.n; k++) {
      if (pin[k] === 2) { y[k] = p.y0[k] - p.drop[k]*sag; x[k] = p.x0[k] + p.sway[k*2]*swing; z[k] = p.z0[k] + p.sway[k*2+1]*swing; continue; } if (pin[k]) continue;
      // capped speed and little way back up, or the free ends crack like whips
      let vx = (x[k]-px[k])*.985, vy = y[k]-py[k], vz = (z[k]-pz[k])*.985; vy *= vy > 0 ? .7 : .99; const s = Math.abs(vx) + Math.abs(vy) + Math.abs(vz); if (s > .2) { const f = .2/s; vx *= f; vy *= f; vz *= f; } px[k] = x[k]; py[k] = y[k]; pz[k] = z[k]; x[k] += vx; y[k] += vy - G*h*h; z[k] += vz;
    }
    // links keep their length and bend freely: no stiffness, only a guard against folding back flat on itself
    // sweeps out from the held ends and back again, sharing each correction, so that nothing is towed along behind a pin
    for (let pass = 0; pass < ITER; pass++) for (let n = 0, j = pass & 1 ? o.length - 3 : 0, dj = pass & 1 ? -3 : 3; n < o.length; n += 3, j += dj) {
      const a = o[j], b = o[j+1], dx = x[b]-x[a], dy = y[b]-y[a], dz = z[b]-z[a], d = Math.sqrt(dx*dx + dy*dy + dz*dz) || 1e-4, rest = r[o[j+2]]*slack;
      const wa = pin[a] ? 0 : pin[b] ? 1 : .5, wb = pin[b] ? 0 : pin[a] ? 1 : .5, k = (d - rest)/d * (d < rest ? .35 : 1);
      x[a] += dx*k*wa; y[a] += dy*k*wa; z[a] += dz*k*wa; x[b] -= dx*k*wb; y[b] -= dy*k*wb; z[b] -= dz*k*wb;
    }
    for (let j = 0; j < folds.length; j += 3) {
      const a = folds[j], b = folds[j+1], dx = x[b]-x[a], dy = y[b]-y[a], dz = z[b]-z[a], d2 = dx*dx + dy*dy + dz*dz, min = folds[j+2]; if (d2 >= min*min || d2 < 1e-8) continue;
      const d = Math.sqrt(d2), k = (min - d)/d*.12; if (!pin[a]) { x[a] -= dx*k; y[a] -= dy*k; z[a] -= dz*k; } if (!pin[b]) { x[b] += dx*k; y[b] += dy*k; z[b] += dz*k; }
    }
    for (let k = 0; k < p.n; k++) {
      if (pin[k]) continue;
      if ((x[k] !== px[k] || z[k] !== pz[k]) && inside(p.houses, x[k], z[k]) && !inside(p.houses, px[k], pz[k])) { x[k] = px[k]; z[k] = pz[k]; }
      const f = this.floorAt(p, k, near); if (y[k] <= f) { y[k] = f; py[k] = f; px[k] += (x[k]-px[k])*GRIP; pz[k] += (z[k]-pz[k])*GRIP; if (p.on) p.held.push(k); }
      const v = Math.abs(x[k]-px[k]) + Math.abs(y[k]-py[k]) + Math.abs(z[k]-pz[k]); if (v > fast) fast = v;
    }
    p.calm = fast < .004 ? p.calm + h : 0;
    let poles = false; for (let i = 0; i < p.recs.length; i++) if (p.recs[i].body) poles = true;
    if (!poles && p.t > (p.down ? 2 : 7) && (p.calm > .4 || p.t > 11)) { p.awake = false; for (let k = 0; k < p.n; k++) { px[k] = x[k]; py[k] = y[k]; pz[k] = z[k]; } }
  }
  tick(dt) {
    if (!this.pieces.length) return;
    this.acc = Math.min(this.acc + dt, STEP*3);
    while (this.acc >= STEP) { this.acc -= STEP; const N = this.pieces.length;     // past the budget the rest take their turn at the next step
      for (let i = 0, done = 0; i < N && done < BUDGET; i++) { const j = (this.turn + i) % N, p = this.pieces[j]; if (!p.awake) continue; this.step(p, STEP); this.dirty = true; if ((done += p.n) >= BUDGET) this.turn = j + 1; } }
    // a wire left lying on a vehicle falls off when the vehicle goes
    for (let i = 0; i < this.pieces.length; i++) { const p = this.pieces[i]; if (p.awake || !p.held.length || (p.check -= dt) > 0) continue; p.check = .5; this.ctx.movers?.near(p.cx, p.cz, p.rad + 8, this.near);
      for (let j = 0; j < p.held.length; j++) { const k = p.held[j]; if (this.floorAt(p, k, this.near) < p.y[k] - .1) { p.awake = true; p.t = 1.5; p.calm = 0; break; } } }
    if (this.dirty) this.draw();
  }
  draw() {
    this.dirty = false; const P = this.pool; P.begin();
    if (!this.high) for (let i = 0; i < this.pieces.length; i++) { const p = this.pieces[i];
      for (let j = 0; j < p.edges.length; j++) { const pair = p.edges[j].chain, t = p.down ? .034 : .018; for (let s = 0; s < pair.length; s++) { const c = pair[s]; for (let k = 1; k < c.length; k++) this.bar(p, c[k-1], c[k], t); } }
      for (let j = 0; j < p.spans.length; j++) { const c = p.spans[j].c; for (let k = 1; k < c.length; k++) this.bar(p, c[k-1], c[k], .028); } }
    P.end();
  }
  bar(p, a, b, t) {
    const dz = p.z[b] - p.z[a], flat = Math.abs(p.x[b] - p.x[a]) + Math.abs(dz) < .002;
    this.pool.span(p.x[a], p.y[a], p.z[a], p.x[b], p.y[b], p.z[b] + (flat ? .003 : 0), t);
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
