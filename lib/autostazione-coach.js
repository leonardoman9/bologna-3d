// Long-distance coaches: one shape, instanced, with a livery colour each (invented; no operator's marks).
// Built along +x (front), y up, z across; 12.4 m long. Also the paths that the two working coaches drive.
import * as THREE from 'three';
import { Kit, col, PLASTER, METAL } from './places-kit.js';
import { LOOP, bay, along, AXIS } from './autostazione-plan.js';

const L = 6.2, H = 1.27;                                    // half length, half width
export const COACH = { hl: L, hw: H + .05 };
export function coachGeometry() {
  const body = new Kit(false), trim = new Kit(false), glass = new Kit(false), lamps = new Kit(false);
  // side profile (x, y): a raked windscreen and rounded roof ends
  const prof = [[-L, .42], [L - .25, .42], [L, .8], [L, 1.35], [L - .55, 3.05], [L - 1.1, 3.45], [-L + .35, 3.45], [-L, 3.0]];
  const shell = (K, pts, z, c) => { K.poly(pts.map(([x, y]) => [x, y, z]), METAL, c); K.poly(pts.slice().reverse().map(([x, y]) => [x, y, -z]), METAL, c); };
  shell(body, prof, H, '#ffffff');
  prof.forEach((a, i) => { const b = prof[(i + 1) % prof.length]; body.quad([a[0], a[1], -H], [b[0], b[1], -H], [b[0], b[1], H], [a[0], a[1], H], METAL, '#ffffff'); });
  // windows: one dark band along each side with pillars, the windscreen, the rear window, the door
  for (const s of [-1, 1]) {
    const z = s*(H + .012);
    glass.poly([[-L + .7, 1.72, z], [L - .42, 1.72, z], [L - .82, 2.95, z], [-L + .7, 2.95, z]], PLASTER, '#1c2a33');
    for (let x = -L + 2.1; x < L - 1.6; x += 1.45) body.box(x - .04, x + .04, 1.72, 2.95, z - .014, z + .014, METAL, '#33383c', { back: true });
    for (const x of [-3.9, -2.75, 3.95]) { for (let i = 0; i < 10; i++) { const a = i/10*Math.PI*2, b = (i + 1)/10*Math.PI*2; trim.poly([[x, .5, s*(H + .02)], [x + Math.cos(a)*.52, .5 + Math.sin(a)*.52, s*(H + .02)], [x + Math.cos(b)*.52, .5 + Math.sin(b)*.52, s*(H + .02)]], PLASTER, '#1b1c1e'); trim.quad([x + Math.cos(a)*.52, .5 + Math.sin(a)*.52, s*(H - .34)], [x + Math.cos(b)*.52, .5 + Math.sin(b)*.52, s*(H - .34)], [x + Math.cos(b)*.52, .5 + Math.sin(b)*.52, s*(H + .02)], [x + Math.cos(a)*.52, .5 + Math.sin(a)*.52, s*(H + .02)], PLASTER, '#1b1c1e'); }
      trim.poly([[x - .22, .5, s*(H + .03)], [x, .28, s*(H + .03)], [x + .22, .5, s*(H + .03)], [x, .72, s*(H + .03)]], METAL, '#b9bcc0'); }
    // lower skirt and luggage lockers
    trim.box(-L + .1, L - .3, .38, .5, s*H - .03, s*H + .025, METAL, '#44484c', { back: true });
    for (let x = -1.8; x < 2.6; x += 1.2) trim.box(x, x + .03, .55, 1.4, s*H - .01, s*H + .015, METAL, '#7b7f83', { back: true });
    trim.box(L - .62, L - .55, 2.5, 2.56, s*H, s*(H + .42), METAL, '#222427', { back: true, bottom: true });            // mirror arm
    trim.box(L - .66, L - .5, 2.05, 2.55, s*(H + .36) - .08, s*(H + .36) + .08, METAL, '#222427', { back: true, bottom: true });
  }
  glass.poly([[L + .012, .95, H - .1], [L + .012, .95, -H + .1], [L + .012, 1.4, -H + .1], [L + .012, 1.4, H - .1]], PLASTER, '#1c2a33');
  glass.quad([L + .016, 1.4, H - .1], [L + .016, 1.4, -H + .1], [L - .53, 3.02, -H + .1], [L - .53, 3.02, H - .1], PLASTER, '#24343f');
  glass.quad([-L - .012, 1.9, -H + .2], [-L - .012, 1.9, H - .2], [-L - .012, 2.85, H - .2], [-L - .012, 2.85, -H + .2], PLASTER, '#1c2a33');
  glass.quad([3.7, .55, -H - .016], [4.6, .55, -H - .016], [4.6, 1.72, -H - .016], [3.7, 1.72, -H - .016], PLASTER, '#1c2a33');  // passenger door
  trim.box(-L + .9, -L + 3.3, 3.45, 3.62, -.8, .8, METAL, '#d8d9d6', { back: true, bottom: true });                  // air conditioning
  trim.box(-L - .06, -L + .06, .45, .75, -H + .1, H - .1, METAL, '#34373a', { back: true });
  trim.box(L - .2, L + .06, .45, .75, -H + .1, H - .1, METAL, '#34373a', { back: true });
  trim.box(-L - .07, -L - .05, .85, 1.0, -.27, .27, PLASTER, '#e8e8e4', { back: true });                              // blank plate
  for (const s of [-1, 1]) { lamps.box(L - .03, L + .03, .8, 1.0, s*.95 - .16, s*.95 + .16, PLASTER, '#fff2cc', { back: true }); lamps.box(-L - .03, -L + .02, 1.1, 1.55, s*1.08 - .1, s*1.08 + .1, PLASTER, '#d8352a', { back: true }); }
  lamps.box(L - .62, L - .56, 2.98, 3.14, -.7, .7, PLASTER, '#ffb52e', { back: true });                              // destination sign
  const geo = K => { const g = K.geometry(); g.deleteAttribute('aAnchor'); g.deleteAttribute('aInfo'); g.deleteAttribute('aUv'); return g; };
  return { body: geo(body), trim: geo(trim), glass: geo(glass), lamps: geo(lamps) };
}

// ---- a path: a polyline measured along its length
export class Path {
  constructor(pts, closed = false) {
    this.p = closed ? [...pts, pts[0]] : pts; this.closed = closed; this.s = [0];
    for (let i = 1; i < this.p.length; i++) this.s.push(this.s[i-1] + Math.hypot(this.p[i][0] - this.p[i-1][0], this.p[i][1] - this.p[i-1][1]));
    this.len = this.s[this.s.length - 1];
  }
  at(s, out) {
    if (this.closed) s = ((s % this.len) + this.len) % this.len;
    let i = 1; while (i < this.s.length - 1 && s > this.s[i]) i++;
    const a = this.p[i-1], b = this.p[i], t = (s - this.s[i-1])/((this.s[i] - this.s[i-1]) || 1);
    out[0] = a[0] + (b[0] - a[0])*t; out[1] = a[1] + (b[1] - a[1])*t; return out;
  }
}
export const loopPath = () => new Path(LOOP, true);
// Where the lane passes a bay: the curve that leaves the loop, turns in and ends with the coach standing at the platform
export const REST = n => along(bay(n), -4.6, 2.5);
export function bayCurve(loop, n) {
  const R = REST(n), P = [0, 0];
  let best = 1e9, sx = 0; const east = LOOP.slice(0, 6);           // only the eastbound lane along the bays
  const lane = new Path(east);
  for (let s = 0; s < lane.len; s += .25) { lane.at(s, P); const d = Math.abs((P[0] - R[0])*AXIS[1] - (P[1] - R[1])*AXIS[0]); if (d < best && P[1] < R[1]) { best = d; sx = s; } }
  const X = lane.at(sx, [0, 0]), A = lane.at(Math.max(0, sx - 11), [0, 0]), pts = [];
  for (let i = 0; i <= 24; i++) { const t = i/24, u = 1 - t; pts.push([u*u*A[0] + 2*u*t*X[0] + t*t*R[0], u*u*A[1] + 2*u*t*X[1] + t*t*R[1]]); }
  return { path: new Path(pts), from: Math.max(0, sx - 11) };     // `from`: distance round the loop where the curve starts
}
