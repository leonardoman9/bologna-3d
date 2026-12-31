// Lines, routes and timetable. Everything here is plain arithmetic: where a vehicle is follows from the clock,
// so the whole city can be "running" while only the few vehicles near the viewer cost anything.
export const DS = 2;                         // metres between speed samples
export const TYPES = [                       // a, b: where each rigid section starts and ends, in metres behind the front
  { name: 'mini', len: 6.9, w: 2.0, sec: [{ m: 'mini', a: 0, b: 6.9, p: 1.05, q: 5.15 }], wheels: [[0, 1.05], [0, 5.15]], stopAt: 2.4, cap: 14 },
  { name: 'bus', len: 12, w: 2.55, sec: [{ m: 'bus', a: 0, b: 12, p: 2.75, q: 8.65 }], wheels: [[0, 2.75], [0, 8.65]], stopAt: 3, cap: 34 },
  { name: 'artic', len: 17.7, w: 2.55, sec: [{ m: 'artF', a: 0, b: 9.6, p: 2.75, q: 7.85 }, { m: 'artR', a: 11.1, b: 17.7, p: 10.35, q: 14.6, hitch: 1 }], joints: [10.35], wheels: [[0, 2.75], [0, 7.85], [1, 14.6]], stopAt: 4, cap: 50 },
  null,
  { name: 'tram', len: 35, w: 2.4, tram: 1, sec: [{ m: 'cab', a: 0, b: 8.9 }, { m: 'mid', a: 9.5, b: 15.1 }, { m: 'pan', a: 15.7, b: 19.3 }, { m: 'mid', a: 19.9, b: 25.5 }, { m: 'cabR', a: 26.1, b: 35, flip: 1 }].map(s => ({ ...s, p: s.a - .3, q: s.b + .3 })), joints: [9.2, 15.4, 19.6, 25.8], wheels: [], stopAt: 17.5, cap: 90 },
];
TYPES[3] = { ...TYPES[2], name: 'trolley', trolley: 1 };
const RATE = [.9, .95, .85, .85, 1.0];        // comfortable acceleration, m/s2
export const BRAKE = 1.05;
const path = a => { const n = a.length / 2, X = new Float32Array(n), Z = new Float32Array(n), S = new Float32Array(n); let x = 0, z = 0; for (let i = 0; i < n; i++) { x += a[i*2]; z += a[i*2+1]; X[i] = x / 20; Z[i] = z / 20; if (i) S[i] = S[i-1] + Math.hypot(X[i]-X[i-1], Z[i]-Z[i-1]); } return { X, Z, S }; };
export { path as decode };

export class Route {
  constructor(r, id, line) {
    Object.assign(this, path(r.p)); this.id = id; this.line = line; this.to = r.to; this.type = TYPES[line.veh]; this.rate = RATE[line.veh]; this.wire = r.w;
    this.len = this.S[this.S.length-1]; const n = this.n = Math.floor(this.len / DS) + 1;
    // stops: where the front of the vehicle halts, and for how long
    this.stops = []; for (let i = 0; i < r.st.length; i += 2) { const last = i >= r.st.length - 2, id = r.st[i]; this.stops.push({ id, s: Math.min(Math.round((r.st[i+1] + this.type.stopAt) / DS), n - 1) * DS, wait: i === 0 ? 30 : last ? 45 : (this.type.tram ? 15 : 10) + (id * 7 + this.id * 3) % 8, k: i / 2 }); }
    const free = this.free = new Float32Array(n), v = new Float32Array(n), a2 = 2 * this.rate * DS, b2 = 2 * BRAKE * DS;
    for (let i = 0; i < n; i++) free[i] = (r.v.charCodeAt(Math.min(r.v.length - 1, Math.floor(i * DS / 8))) - 48) / 3;
    for (let i = n - 2; i >= 0; i--) free[i] = Math.min(free[i], Math.sqrt(free[i+1]**2 + b2));      // slow down before a bend, not in it
    v.set(free); for (const s of this.stops) v[Math.round(s.s / DS)] = 0;
    for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i-1]**2 + a2)); for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i+1]**2 + b2));
    this.v = v; const T = this.T = new Float32Array(n); const i0 = Math.round(this.stops[0].s / DS); T.fill(0, 0, i0 + 1); let k = 0;   // T: arrival time at each sample, seconds after the start of service
    for (let i = i0 + 1; i < n; i++) { const w = k < this.stops.length && Math.round(this.stops[k].s / DS) === i - 1 ? this.stops[k++].wait : 0; T[i] = T[i-1] + w + 2 * DS / Math.max(.4, v[i] + v[i-1]); }
    this.start = this.stops[0].s; this.end = this.stops[this.stops.length-1].s; this.dur = T[Math.round(this.end / DS)] + 45;
    this.head = line.head * 60; this.phase = (id * 97) % this.head; const n1 = line.routes.indexOf(id); if (n1 > 1) this.phase = (line.routes[n1 - 2] * 97 + this.head / 2) % this.head;   // branches alternate on the shared part
  }
  point(s, o, hint = 0) {                    // position on the path; before the start and past the end it runs on straight
    const S = this.S, n = S.length; let lo;
    if (S[hint] <= s && hint < n - 1 && S[hint+1] >= s) lo = hint; else { lo = 0; let hi = n - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; S[m] <= s ? lo = m : hi = m - 1; } }
    const u = (s - S[lo]) / (S[lo+1] - S[lo] || 1); o.x = this.X[lo] + (this.X[lo+1] - this.X[lo]) * u; o.z = this.Z[lo] + (this.Z[lo+1] - this.Z[lo]) * u; o.i = lo; return o;
  }
  yaw(s) { const a = this.point(s - 1, P), x = a.x, z = a.z, b = this.point(s + 1, P); return Math.atan2(x - b.x, z - b.z); }
  limit(s) { const f = Math.max(0, Math.min(this.n - 1.001, s / DS)), i = f | 0; return this.free[i] + (this.free[i+1] - this.free[i]) * (f - i); }
  time(s) { const f = Math.max(0, Math.min(this.n - 1.001, s / DS)), i = f | 0; return this.T[i] + (this.T[i+1] - this.T[i]) * (f - i); }
  place(t, o) {                              // where the vehicle is t seconds after departure: s, stop index if waiting, remaining wait
    const T = this.T; let lo = 0, hi = this.n - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; T[m] <= t ? lo = m : hi = m - 1; }
    o.s = lo * DS; o.v = this.v[lo]; o.wait = 0; o.next = 0; while (o.next < this.stops.length - 1 && this.stops[o.next].s < o.s) o.next++;
    if (t <= 0) { o.s = this.start; o.next = 0; o.wait = this.stops[0].wait - t; o.at = 1; return o; }
    const st = this.stops[o.next]; let left = t - T[lo]; o.at = 0;
    if (Math.abs(st.s - o.s) < .1) { if (left < st.wait || o.next === this.stops.length - 1) { o.at = 1; o.wait = st.wait - left; o.v = 0; return o; } left -= st.wait; }
    const span = T[lo+1] - T[lo] - (Math.abs(st.s - o.s) < .1 ? st.wait : 0), f = Math.max(0, Math.min(1, left / Math.max(span, .01))); o.s += DS * f; o.v += (this.v[lo+1] - this.v[lo]) * f; if (st.s < o.s) o.next++; return o;
  }
}
const P = { x: 0, z: 0, i: 0 };
// Service gets thinner early and late: whole trips are left out, so the others keep their times when the clock is moved
export const runs = (k, hour, id) => { const m = ((k % 12) + 12) % 12; if (hour < 6 || hour >= 22.3) return m % 3 === id % 3; if (hour < 6.8 || hour >= 20.2) return m % 2 === id % 2; const peak = (hour >= 7 && hour < 9.7) || (hour >= 12 && hour < 14.5) || (hour >= 16.5 && hour < 19.6); return peak || m % 4 !== 3; };
export const crowd = h => h < 6.3 ? .15 : h < 7 ? .4 : h < 9.5 ? .95 : h < 12 ? .5 : h < 14.5 ? .75 : h < 16.5 ? .5 : h < 19.5 ? .9 : h < 21 ? .45 : .22;
export class Net {
  constructor(d) {
    this.d = d; this.lines = d.lines; this.routes = d.routes.map((r, i) => new Route(r, i, d.lines[r.l])); this.stops = [];
    for (let i = 0; i < d.stops.length; i += 6) { const [x, z, y, n, f, w] = d.stops.slice(i, i + 6); this.stops.push({ id: i / 6, x: x/10, z: z/10, yaw: y/100, name: d.names[n], tram: f & 1, shelter: f >> 1 & 1, side: f & 4 ? -1 : 1, room: f >> 3 & 1, w: w/10, calls: [] }); }
    for (const r of this.routes) for (const s of r.stops) this.stops[s.id].calls.push({ r, k: s.k, s: s.s });
  }
}
