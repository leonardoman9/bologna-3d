// The pretend traffic far off: pairs of lamps running along the big roads of the whole city (lib/far-data.js), beyond where
// the real traffic lives. No driving, no collisions, no lights of three.js: points of light in the same group as the lamps
// of the real cars (lib/car-lamps.js). Fixed arrays, nothing allocated per frame. Only by night, and not through thick fog;
// in storms and snow no farther than one sees (lib/weather-state.js, far); a blast empties and shuts the roads around it.
//
// From the street only what runs along a street in sight can be seen (buildings hide the rest), so the roads that carry on
// straight from where one stands get their own, denser share. From high up the lamps are drawn over the roofs, more of them
// on the wide roads.
// Distances from the viewer: H = where a real car takes over (130 m past the real radius), FLOOR = H - 90, under which
// a pretend one is never seen; R = how far they are kept, the last fifth fading.
import { UNIT, above } from './far-data.js';
import { hourLevel } from './daily-rhythm.js';

export const CAPS = [120, 350, 700], EVERY = 140, VIEW_EVERY = 35, HIGH_EVERY = 70, ROOF = 16, NEAR_R = 1200, HIGH_R = 2500;
const SLOTS = 764, LAMP = .65, HALF = .65, CHUNK = 40, BLAST = 150, WIDE = 120;      // WIDE: dm      // height and half-width of the lamps; how far one moves before the roads around are read again
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class FarTraffic {
  constructor(D, roadFloor = null, random = Math.random) {
    this.D = D; this.floor = roadFloor; this.random = random;
    const n = D.n; this.len = new Float32Array(n); this.mx = new Float32Array(n); this.mz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let L = 0; const a = D.first[i], m = D.count[i];
      for (let k = a + 1; k < a + m; k++) L += Math.hypot(D.p[2*k] - D.p[2*k-2], D.p[2*k+1] - D.p[2*k-1]) * UNIT;
      this.len[i] = L; const h = a + (m >> 1); this.mx[i] = D.p[2*h] * UNIT; this.mz[i] = D.p[2*h+1] * UNIT;
    }
    // the roads around: all of them up to R (for the first fill), and those of the outer fifth (where new cars come in later)
    this.all = new Int32Array(n); this.allSum = new Float64Array(n); this.rim = new Int32Array(n); this.rimSum = new Float64Array(n); this.nAll = this.nRim = 0; this.metres = 0;
    // the cars. edge < 0: a free place
    const f = () => new Float32Array(SLOTS);
    this.edge = new Int32Array(SLOTS).fill(-1); this.dir = new Int8Array(SLOTS); this.lane = new Int8Array(SLOTS); this.k = new Uint16Array(SLOTS);
    this.u = f(); this.seg = f(); this.x = f(); this.z = f(); this.ox = f(); this.oz = f(); this.hx = f(); this.hz = f(); this.mood = f(); this.vmax = f();
    this.fade = f(); this.rate = f();      // rate > 0 coming in, < 0 going away
    // what it looks like, so that the real car that takes its place is the same one (type 255: not decided yet), and its lamps
    this.type = new Uint8Array(SLOTS); this.seed = new Float64Array(SLOTS); this.model = new Array(SLOTS).fill(null); this.paint = new Array(SLOTS).fill(null); this.col = new Array(SLOTS).fill(null);
    this.taxi = new Uint8Array(SLOTS); this.two = new Uint8Array(SLOTS); this.along = f(); this.half = f();
    this.index = new Map(); for (let i = 0; i < n; i++) this.index.set(D.id[i], i);
    this.adopt = null; this.wait = 0; this.active = false;      // adopt(c): makes car c a real one, true if it did
    this.shut = new Uint8Array(n); this.blown = false; this.blastX = this.blastZ = 0;
    // the roads in line of sight: flags, list, and which edges meet at each end (by place, one-way or not)
    this.view = new Uint8Array(n); this.ahead = new Int32Array(n); this.aheadSum = new Float64Array(n); this.nAhead = 0; this.aheadMetres = 0; this.inView = 0; this.high = false;
    const nodes = new Map(), key = i => D.p[2*i] * 65536 + D.p[2*i+1], ends = e => [D.first[e], D.first[e] + D.count[e] - 1];
    for (let e = 0; e < n; e++) ends(e).forEach((i, end) => { const k = key(i), q = nodes.get(k); q ? q.push(e * 2 + end) : nodes.set(k, [e * 2 + end]); });
    // on[2e + end]: the edge that carries on straightest past that end of e, as 2 * edge + end by which it is entered
    this.on = new Int32Array(n * 2).fill(-1);
    const out = (e, end, o) => { const [a, b] = ends(e), i = end ? b : a, j = i + (end ? -1 : 1), dx = D.p[2*j] - D.p[2*i], dz = D.p[2*j+1] - D.p[2*i+1], l = Math.hypot(dx, dz) || 1; o[0] = dx / l; o[1] = dz / l; return o; }, A = [0, 0], B = [0, 0];
    for (let e = 0; e < n; e++) ends(e).forEach((i, end) => { out(e, end, A); let best = .8; for (const q of nodes.get(key(i))) { if (q >> 1 === e) continue; out(q >> 1, q & 1, B); const dot = -(A[0] * B[0] + A[1] * B[1]); if (dot > best) { best = dot; this.on[e * 2 + end] = q; } } });
    this.count = 0; this.target = 0; this.R = 0; this.H = 420; this.FLOOR = 330; this.fx = 1e9; this.fz = 1e9; this.rAll = 0; this.fill = true; this.mode = ''; this.px = this.pz = 0; this.px0 = this.pz0 = 1e9; this.lift = 0;
  }
  clear() { this.edge.fill(-1); this.count = 0; this.inView = 0; this.fill = true; }
  lanes(e, dir) { return dir > 0 ? this.D.lf[e] : this.D.lb[e]; }
  // a blast: the cars within BLAST go, and the roads passing there take no more until the viewer has left the area
  bang(x, z) {
    const D = this.D; this.blown = true; this.blastX = x; this.blastZ = z;
    for (let e = 0; e < D.n; e++) {
      if (Math.abs(this.mx[e] - x) > this.len[e] + BLAST || Math.abs(this.mz[e] - z) > this.len[e] + BLAST) continue;
      for (let k = D.first[e], end = k + D.count[e] - 1; k < end; k++) {
        const x0 = D.p[2*k] * UNIT, z0 = D.p[2*k+1] * UNIT, dx = D.p[2*k+2] * UNIT - x0, dz = D.p[2*k+3] * UNIT - z0, u = clamp(((x - x0) * dx + (z - z0) * dz) / (dx*dx + dz*dz || 1), 0, 1);
        if ((x - x0 - u*dx)**2 + (z - z0 - u*dz)**2 < BLAST * BLAST) { this.shut[e] = 1; break; }
      }
    }
    for (let c = 0; c < SLOTS; c++) if (this.edge[c] !== -1 && this.rate[c] > 0 && Math.hypot(this.x[c] - x, this.z[c] - z) < BLAST) this.rate[c] = -1 / .4;
  }
  // how far to the right of the middle of the road a lane runs: as in lib/roadgraph.js, Graph.lane
  offset(e, dir, i) {
    const D = this.D, lf = D.lf[e], lb = D.lb[e], room = (D.w[e] - D.pl[e] - D.pr[e]) / 10, lw = Math.min(3.5, room / Math.max(1, lf + lb)), mid = (D.pl[e] - D.pr[e]) / 20 * dir;
    return lb ? mid + (i + .5) * lw + (lf - lb) * dir * -lw / 2 : mid + (i + .5 - (dir > 0 ? lf : lb) / 2) * lw;
  }
  // position and direction of car c from its edge, segment and distance along it, into this.px, this.pz (hx, hz eased apart)
  place(c) {
    const D = this.D, e = this.edge[c], dir = this.dir[c], a = D.first[e], m = D.count[e], k = this.k[c];
    const i = dir > 0 ? a + k : a + m - 1 - k, j = i + dir, x0 = D.p[2*i] * UNIT, z0 = D.p[2*i+1] * UNIT, dx = D.p[2*j] * UNIT - x0, dz = D.p[2*j+1] * UNIT - z0, l = Math.hypot(dx, dz) || 1;
    const ux = dx / l, uz = dz / l, u = this.u[c], off = this.offset(e, dir, this.lane[c]);
    this.seg[c] = l; this.px = x0 + ux * u - uz * off; this.pz = z0 + uz * u + ux * off; return ux;
  }
  dirZ(c) { const D = this.D, e = this.edge[c], dir = this.dir[c], i = dir > 0 ? D.first[e] + this.k[c] : D.first[e] + D.count[e] - 1 - this.k[c], j = i + dir, dx = D.p[2*j] - D.p[2*i], dz = D.p[2*j+1] - D.p[2*i+1]; return dz / (Math.hypot(dx, dz) || 1); }
  // puts a car at `s` metres along an edge, in one direction and lane
  set(c, e, dir, lane, s) {
    this.edge[c] = e; this.dir[c] = dir; this.lane[c] = lane; this.k[c] = 0;
    const m = this.D.count[e]; for (;;) { this.u[c] = s; this.place(c); if (s <= this.seg[c] || this.k[c] >= m - 2) break; s -= this.seg[c]; this.k[c]++; }
    this.x[c] = this.px; this.z[c] = this.pz; this.ox[c] = this.oz[c] = 0; this.hx[c] = this.place(c); this.hz[c] = this.dirZ(c);
  }
  free() { for (let c = 0; c < SLOTS; c++) if (this.edge[c] === -1) return c; return -1; }
  drop(c) { if (this.edge[c] !== -1) { this.edge[c] = -1; this.count--; } }
  // walks outwards along the roads that pass by (x, z), for as long as a ray from there can still follow the roadway
  look(x, z, R) {
    const D = this.D; this.view.fill(0);
    for (let e = 0; e < D.n; e++) {
      if (Math.abs(this.mx[e] - x) > this.len[e] + 60 || Math.abs(this.mz[e] - z) > this.len[e] + 60) continue;
      const a = D.first[e], m = D.count[e];
      for (let k = 0; k < m - 1; k++) {
        const x0 = D.p[2*(a+k)] * UNIT, z0 = D.p[2*(a+k)+1] * UNIT, dx = D.p[2*(a+k+1)] * UNIT - x0, dz = D.p[2*(a+k+1)+1] * UNIT - z0, u = clamp(((x - x0) * dx + (z - z0) * dz) / (dx*dx + dz*dz || 1), 0, 1);
        if (Math.hypot(x - x0 - u*dx, z - z0 - u*dz) > D.w[e] / 20 + 6) continue;
        this.view[e] = 1; this.follow(e, k + 1, 1, x, z, R); this.follow(e, k, -1, x, z, R); break;
      }
    }
  }
  // from point k of edge e, towards end b (step 1) or a (step -1)
  follow(e, k, step, x, z, R) {
    const D = this.D; let lo = -9, hi = 9, base = null;
    for (let hops = 0; hops < 60; hops++) {
      const a = D.first[e], half = D.w[e] / 20 + 3;
      for (; k >= 0 && k < D.count[e]; k += step) {
        const dx = D.p[2*(a+k)] * UNIT - x, dz = D.p[2*(a+k)+1] * UNIT - z, r = Math.hypot(dx, dz); if (r > R) return;
        if (r > 40) {
          if (base === null) base = Math.atan2(dz, dx);
          let t = Math.atan2(dz, dx) - base; t -= Math.round(t / (2 * Math.PI)) * 2 * Math.PI; const w = Math.atan(half / r);
          lo = Math.max(lo, t - w); hi = Math.min(hi, t + w); if (lo > hi) return;
        }
        this.view[e] = 1;
      }
      const q = this.on[e * 2 + (step > 0 ? 1 : 0)]; if (q < 0) return;
      e = q >> 1; step = q & 1 ? -1 : 1; k = step > 0 ? 0 : D.count[e] - 1;
    }
  }
  survey(fx, fz, R) {
    this.fx = fx; this.fz = fz; this.rAll = R; let n = 0, r = 0, sum = 0, rsum = 0, metres = 0; const D = this.D;
    for (let e = 0; e < D.n; e++) {
      const d = Math.hypot(this.mx[e] - fx, this.mz[e] - fz); if (d > R) continue;
      const real = this.len[e] * (D.lf[e] + D.lb[e]), w = this.high && D.w[e] >= WIDE ? real * 3 : real; this.all[n] = e; this.allSum[n++] = sum += w;
      if (d > this.H) metres += real; if (d > R * .8) { this.rim[r] = e; this.rimSum[r++] = rsum += w; }
    }
    this.nAll = n; this.nRim = r; this.metres = metres;
    let v = 0, vsum = 0; if (this.high) this.view.fill(0); else this.look(fx, fz, R);
    for (let e = 0; e < D.n; e++) {      // (a road in sight may be long, with its middle past R)
      if (!this.view[e]) continue; const w = this.len[e] * (D.lf[e] + D.lb[e]); if (Math.hypot(this.mx[e] - fx, this.mz[e] - fz) + this.len[e] / 2 < this.H) continue;
      this.ahead[v] = e; this.aheadSum[v++] = vsum += w;
    }
    this.nAhead = v; this.aheadMetres = vsum;
  }
  // a new car on a road of the list, somewhere between `min` and R from the viewer; outside: not on a road in sight, which
  // has its own count
  spawn(list, sums, n, min, fx, fz, seconds, outside = false) {
    const c = n ? this.free() : -1; if (c < 0) return false;
    for (let tries = 0; tries < 6; tries++) {
      const r = this.random() * sums[n-1]; let a = 0, b = n - 1; while (a < b) { const m = (a + b) >> 1; sums[m] < r ? a = m + 1 : b = m; }
      const e = list[a], D = this.D, both = D.lf[e] + D.lb[e]; if (this.shut[e] || outside && this.view[e]) continue; let q = Math.floor(this.random() * both); const dir = q < D.lf[e] ? 1 : -1, lane = dir > 0 ? q : q - D.lf[e];
      this.set(c, e, dir, lane, this.random() * this.len[e]);
      const d = Math.hypot(this.x[c] - fx, this.z[c] - fz); if (d < min || d > this.R) { this.edge[c] = -1; continue; }
      this.count++; this.fade[c] = 0; this.rate[c] = 1 / seconds; this.mood[c] = .8 + this.random() * .25; this.vmax[c] = 99;
      this.type[c] = 255; this.seed[c] = this.random(); this.model[c] = this.paint[c] = this.col[c] = null; this.taxi[c] = this.two[c] = 0; this.along[c] = 2; this.half[c] = HALF; return true;
    }
    return false;
  }
  // A real car given up for its distance goes on as a pretend one: same place, heading, type and colour. On a road that is
  // not in the data (or a bicycle's) it goes straight on for a moment and fades. v as made by lib/vehicles-ai.js
  take(v, d) {
    if (!this.active || d < this.H || d > this.R || v.mode || v.driver === false || v.t.n === 'kick' || !v.q?.length) return false;
    const c = this.free(); if (c < 0) return false;
    const p = v.q[0].node && v.q.length > 1 ? v.q[1] : v.q[0], e = v.t.kind === 'bike' ? undefined : this.index.get(p.e?.id), x = v.x, z = v.z, fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    if (e !== undefined && this.lanes(e, p.dir)) {
      this.set(c, e, p.dir, Math.min(p.lane || 0, this.lanes(e, p.dir) - 1), this.project(e, p.dir, x, z));
      this.ox[c] = x - this.x[c]; this.oz[c] = z - this.z[c]; this.rate[c] = 1;
    } else { this.edge[c] = -2; this.ox[c] = this.oz[c] = 0; this.rate[c] = -1 / 1.5; }
    this.x[c] = x; this.z[c] = z; this.hx[c] = fx; this.hz[c] = fz; this.fade[c] = 1; this.mood[c] = 1; this.vmax[c] = e === undefined ? Math.abs(v.v || 0) : v.t.kind === 'bike' ? 4 : 99;
    this.type[c] = v.type; this.seed[c] = v.seed; this.model[c] = v.model || null; this.paint[c] = v.paint || null; this.col[c] = v.col || null; this.taxi[c] = v.taxi ? 1 : 0;
    this.two[c] = v.t.two ? 1 : 0; this.along[c] = v.hl || 2; this.half[c] = (v.hw || .9) * .72; this.count++; return true;
  }
  // metres along a driven edge of the point closest to (x, z)
  project(e, dir, x, z) {
    const D = this.D, a = D.first[e], m = D.count[e]; let best = 1e18, at = 0, s = 0;
    for (let k = 0; k < m - 1; k++) {
      const i = dir > 0 ? a + k : a + m - 1 - k, j = i + dir, x0 = D.p[2*i] * UNIT, z0 = D.p[2*i+1] * UNIT, dx = D.p[2*j] * UNIT - x0, dz = D.p[2*j+1] * UNIT - z0, l2 = dx*dx + dz*dz || 1, u = clamp(((x - x0) * dx + (z - z0) * dz) / l2, 0, 1), d = (x - x0 - u*dx)**2 + (z - z0 - u*dz)**2, l = Math.sqrt(l2);
      if (d < best) { best = d; at = s + u * l; } s += l;
    }
    return at;
  }
  // moves car c on; false when the road ends
  advance(c, metres) {
    const D = this.D; let e = this.edge[c]; this.u[c] += metres;
    for (let guard = 0; this.u[c] > this.seg[c] && guard < 8; guard++) {
      const over = this.u[c] - this.seg[c];
      if (this.k[c] < D.count[e] - 2) { this.k[c]++; this.u[c] = over; this.place(c); continue; }
      const next = this.dir[c] > 0 ? D.nextB[e] : D.nextA[e]; if (next < 0 || this.shut[next >> 1]) return false;
      e = next >> 1; const dir = next & 1 ? -1 : 1; this.edge[c] = e; this.dir[c] = dir; this.k[c] = 0; this.u[c] = over; this.lane[c] = Math.min(this.lane[c], this.lanes(e, dir) - 1); this.place(c);
    }
    return true;
  }
  // One frame. s: { x, z (the viewer), cx, cz (the camera), night 0..1, quality, hour, density, radius (of the real
  // traffic), open (seen from high up or the map), mode, beyond (real cars farther than H), fog 0..1, reach (how far the
  // weather lets one see, metres) }. `points` as glowPoints.
  update(dt, s, points) {
    const q3 = clamp(((s.fog || 0) - .3) / .4, 0, 1), through = 1 - q3 * q3 * (3 - 2 * q3);      // what gets through the fog
    this.active = s.night > .22 && through > 0;      // .22: as the lamps of the real cars
    if (!this.active) { if (this.count) this.clear(); this.fill = true; return; }
    this.H = s.radius + 130; this.FLOOR = this.H - 90;
    // a teleport or the map opened or shut: everything is laid out afresh at once, coming in over .4 s
    const fx = s.x, fz = s.z, want = Math.min(s.open ? HIGH_R : NEAR_R, s.reach || HIGH_R);
    if (this.blown && Math.hypot(fx - this.blastX, fz - this.blastZ) > NEAR_R) { this.blown = false; this.shut.fill(0); }
    if (s.mode !== this.mode || Math.hypot(fx - this.px0, fz - this.pz0) > 150) this.clear();
    this.px0 = fx; this.pz0 = fz; this.mode = s.mode;
    this.R = this.fill ? want : this.R + clamp(want - this.R, -dt * 600, dt * 600);      // (never a whole ring of lights out in one frame)
    const R = this.R;
    const high = (s.cy || 0) > 20; if (high !== this.high) { this.high = high; this.rAll = 0; }
    this.lift = ROOF * clamp(((s.cy || 0) - 20) / 60, 0, 1);
    if (this.fill || Math.hypot(fx - this.fx, fz - this.fz) > CHUNK || Math.abs(R - this.rAll) > 60) this.survey(fx, fz, R);
    const q = s.quality < 1 ? 0 : s.quality < 2 ? 1 : 2;
    const busy = Math.max(.25, hourLevel(s.hour) * s.density), view = Math.min(Math.round(CAPS[q] * .35), Math.round(this.aheadMetres / VIEW_EVERY * Math.max(.6, Math.min(1.2, busy))));
    const rest = Math.max(0, Math.min(CAPS[q] - view, Math.round(this.metres / (this.high ? HIGH_EVERY : EVERY) * busy)) - (s.beyond || 0)); this.target = view + rest;
    if (this.fill) {
      for (let tries = view * 4; tries > 0 && this.inView < view; tries--) if (this.spawn(this.ahead, this.aheadSum, this.nAhead, this.H, fx, fz, .4)) this.inView++;
      for (let tries = rest * 2; tries > 0 && this.count < this.target; tries--) this.spawn(this.all, this.allSum, this.nAll, this.H, fx, fz, .4, true);
      this.fill = false;
    } else {
      // (in sight they come in slowly: nothing lights up all at once)
      for (let born = 0; born < 2 && this.inView < view && this.count < this.target + 30; born++) if (this.spawn(this.ahead, this.aheadSum, this.nAhead, this.H, fx, fz, 2.5)) this.inView++;
      for (let born = 0; born < 4 && this.count - this.inView < rest && this.count < this.target + 30; born++) this.spawn(this.rim, this.rimSum, this.nRim, Math.max(this.H, R * .8), fx, fz, 1.5, true);
    }
    const turn = Math.min(1, dt * 2.5), settle = Math.exp(-dt * 3), H = this.H, floor = this.FLOOR, D = this.D;
    let spare = this.count - this.target - 8;      // many more than wanted (the density was turned down): some go
    this.wait -= dt; let inView = 0;
    for (let c = 0; c < SLOTS; c++) {
      const e = this.edge[c]; if (e === -1) continue;
      let x, z;
      if (e === -2) { x = this.x[c] += this.hx[c] * this.vmax[c] * dt; z = this.z[c] += this.hz[c] * this.vmax[c] * dt; }
      else {
      const v = Math.min(D.kmh[e] / 3.6 * this.mood[c], this.vmax[c]), k0 = this.k[c], x0 = this.x[c] - this.ox[c], z0 = this.z[c] - this.oz[c];
      if (!this.advance(c, v * dt) && this.rate[c] > 0) this.rate[c] = -1 / 1.5;      // (at the end of the road it goes straight on while it fades)
      const tx = this.place(c), tz = this.dirZ(c); x = this.px; z = this.pz;
      // at a corner or a junction the lane jumps sideways: the difference is taken up gently
      if (this.k[c] !== k0 || this.edge[c] !== e) { this.ox[c] += x0 + this.hx[c] * v * dt - x; this.oz[c] += z0 + this.hz[c] * v * dt - z; }
      this.hx[c] += (tx - this.hx[c]) * turn; this.hz[c] += (tz - this.hz[c]) * turn;
      this.ox[c] *= settle; this.oz[c] *= settle; x += this.ox[c]; z += this.oz[c]; this.x[c] = x; this.z[c] = z;
      }
      const d = Math.hypot(x - fx, z - fz); if (d > R) { this.drop(c); continue; }
      const sight = this.edge[c] >= 0 && this.view[this.edge[c]] === 1; if (sight && this.rate[c] > 0) inView++;
      // come near enough to be real: at most one every .2 s; the others (or where it cannot be) fade out before FLOOR
      if (d < H && this.rate[c] > 0 && this.edge[c] >= 0) {
        if (this.wait <= 0 && this.adopt) { this.wait = .2; if (this.adopt(c)) { this.drop(c); continue; } }
        if (d < H - 20) this.rate[c] = -1 / 1.5;
      }
      if (spare > 0 && !sight && this.rate[c] > 0 && d > R * .6) { this.rate[c] = -1 / 1.5; spare--; }
      this.fade[c] = Math.min(1, this.fade[c] + this.rate[c] * dt); if (this.fade[c] <= 0 && this.rate[c] < 0) { this.drop(c); continue; }
      const seen = s.night * through * this.fade[c] * clamp((R - d) / (R * .2), 0, 1) * clamp((d - floor) / 30, 0, 1);
      if (seen > .004 && points) this.lamps(c, x, z, s.cx, s.cz, seen, points);
    }
    this.inView = inView;
  }
  // the same points as a real car's at that distance (lib/car-lamps.js): two white coming, red and weaker going, by angle
  lamps(c, x, z, cx, cz, seen, points) {
    const hl = Math.hypot(this.hx[c], this.hz[c]) || 1, ux = this.hx[c] / hl, uz = this.hz[c] / hl, dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz) || 1, toward = (dx * ux + dz * uz) / d;
    const y = LAMP + this.lift + above(d) + (this.floor ? this.floor(x, z) || 0 : 0), two = this.two[c], one = two ? 1 : clamp((d - 550) / 100, 0, 1);      // far enough, the two are one
    const head = toward > -.1 ? seen * Math.min(1, toward * 1.4 + .15) : 0, tail = seen * .6 * clamp((.1 - toward) * 5, 0, 1), gain = two ? 0 : one;
    for (let rear = 0; rear < 2; rear++) {
      const a = rear ? tail : head; if (!(a > .004)) continue;
      const along = rear ? -this.along[c] : this.along[c], px = x + ux * along, pz = z + uz * along, side = this.half[c] * (1 - one), size = two ? (rear ? .28 : .34) : rear ? .36 : .45, g = rear ? .07 : .9, b = rear ? .04 : .7;
      const l = a * (1 + .4 * gain), r = two ? 0 : a * (1 - one);
      points.push(px - uz * side, y, pz + ux * side, size, l, g * l, b * l, 2);
      if (r > .004) points.push(px + uz * side, y, pz - ux * side, size, r, g * r, b * r, 2);
    }
  }
}
