// Long-distance coaches as vehicles of the traffic system (lib/vehicles.js, type 'coach'): dented, burnt, lit and driven
// like every other one. Below, its model and the paths that the two working coaches drive round the yard.
// The model is in the vehicle frame: forward = -z, right = +x, wheels on y = 0. u = -z runs from tail to nose.
import * as THREE from 'three';
import { LOOP, bay, along, AXIS } from './autostazione-plan.js';

const HL = 6.2, HW = 1.27, WR = .52, AXLES = [3.7, -2.7, -3.95];
export const LIVERY = ['#f4f4f0', '#2f68b0', '#e9b62c', '#d9dde2', '#b73a35', '#2f7a62', '#f4f4f0'].map(h => new THREE.Color(h));
const c = h => new THREE.Color(h), WHITE = c('#ffffff'), BLACK = c('#0d0f10'), DARK = c('#2b2e31'), GLASS = c('#1b2a33'), LAMP = c('#fff2cc'), RED = c('#c22d22'), AMBER = c('#e08a1c'), LINING = c('#8b8e90'), FLOOR = c('#3a3d40'), SEAT = c('#2c4a78'), SILVER = c('#b9bcc0');
// how much the flanks come in towards nose and tail
const wide = u => HW*(1 - .07*Math.min(1, Math.max(0, (Math.abs(u) - 5.5)/.7))**2);

export function coachModel(K, lod, P) {
  // a panel of one flank between u0 and u1, from y0 (may follow a wheel arch) to y1; q = side, d = how far it stands out
  const side = (q, u0, u1, a0, a1, y1, col, part = 0, d = 0, piv = null) => {
    const x0 = q*(wide(u0) + d), x1 = q*(wide(u1) + d), A = [x0, a0, -u0], B = [x1, a1, -u1], C = [x1, y1, -u1], D = [x0, y1, -u0];
    q > 0 ? K.quad(A, B, C, D, col, part, piv) : K.quad(B, A, D, C, col, part, piv);
  };
  const cuts = (a, b, step) => { const n = Math.max(1, Math.ceil((b - a)/step)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a)*i/n); };
  const arch = u => { let y = .42; for (const a of AXLES) { const d = Math.abs(u - a), r = WR + .09; if (d < r) y = Math.max(y, WR + Math.sqrt(r*r - d*d)); } return y; };
  // across the front or back at u, between y0 and y1 (seen from the outside; f = 1 front, -1 back)
  const across = (f, u0, u1, y0, y1, w, col, part = 0, piv = null) => {
    for (const [a, b] of lod ? [[-w, w]] : [[-w, -w/3], [-w/3, w/3], [w/3, w]]) K.quad([f*b, y0, -u0], [f*a, y0, -u0], [f*a, y1, -u1], [f*b, y1, -u1], col, part, piv);
  };
  const skirt = [5.9, -5.9, .75];                          // where the bumpers sit, for the shader
  const nose = wide(HL), flank = cuts(-HL, HL, lod ? 1.55 : .31);
  for (const q of [-1, 1]) {
    for (let i = 1; i < flank.length; i++) { const u0 = flank[i-1], u1 = flank[i];
      side(q, u0, u1, arch(u0), arch(u1), 1.1, WHITE, P.PAINT, 0, skirt); side(q, u0, u1, 1.1, 1.1, 1.72, WHITE, P.PAINT);
      side(q, u0, u1, 1.72, 1.72, 1.8, DARK); }
    // windows with pillars, then the band under the roof
    for (let u = -5.6, k = 0; u < 5.5; u += 1.42, k++) { const b = Math.min(5.55, u + 1.42);
      side(q, u + .05, b - .05, 1.8, 1.8, 3.0, GLASS, P.GLASS, 0, lod ? [1, 0, 0] : null); side(q, u - .05, u + .05, 1.8, 1.8, 3.0, BLACK); side(q, b - .05, b, 1.8, 1.8, 3.0, BLACK); }
    for (let i = 1, l = cuts(-HL, 5.8, lod ? 3 : .75); i < l.length; i++) side(q, l[i-1], l[i], 2.975, 2.975, 3.32, WHITE, P.PAINT);      // laps over the glass: no slit where the flank curves in
    side(q, -HL, -5.65, 1.8, 1.8, 3.0, WHITE, P.PAINT);
    // the front quarter window under the raked windscreen
    q > 0 ? K.quad([wide(5.55), 1.8, -5.55], [nose, 1.6, -HL], [wide(5.8), 3.0, -5.8], [wide(5.55), 3.0, -5.55], GLASS, P.GLASS)
      : K.quad([-nose, 1.6, -HL], [-wide(5.55), 1.8, -5.55], [-wide(5.55), 3.0, -5.55], [-wide(5.8), 3.0, -5.8], GLASS, P.GLASS);
    q > 0 ? K.tri([wide(5.55), 1.72, -5.55], [nose, 1.6, -HL], [wide(5.55), 1.8, -5.55], WHITE, P.PAINT) : K.tri([-nose, 1.6, -HL], [-wide(5.55), 1.72, -5.55], [-wide(5.55), 1.8, -5.55], WHITE, P.PAINT);
    // roof shoulder
    for (let i = 1, l = cuts(-5.95, 5.35, lod ? 3 : .75); i < l.length; i++) { const u0 = l[i-1], u1 = l[i], A = [q*wide(u0), 3.32, -u0], B = [q*wide(u1), 3.32, -u1], C = [q*(wide(u1) - .18), 3.46, -u1], D = [q*(wide(u0) - .18), 3.46, -u0]; q > 0 ? K.quad(A, B, C, D, WHITE, P.PAINT) : K.quad(B, A, D, C, WHITE, P.PAINT); }
    for (const a of AXLES) K.wheel(q*1.08, WR, -a, .34, a === AXLES[0] ? P.WHEELF : P.WHEELR, lod, q);
  }
  // roof, nose and tail
  for (let i = 1, l = cuts(-5.95, 5.35, lod ? 3 : .7); i < l.length; i++) { const a = l[i-1], b = l[i], w0 = wide(a) - .18, w1 = wide(b) - .18; K.quad([-w0, 3.46, -a], [w0, 3.46, -a], [w1, 3.46, -b], [-w1, 3.46, -b], WHITE, P.PAINT); }
  across(1, HL, HL, .42, .9, nose, WHITE, P.PAINT, skirt); across(1, HL, HL, .9, 1.6, nose, WHITE, P.PAINT);
  across(1, HL, 5.8, 1.6, 3.15, nose - .05, GLASS, P.GLASS, lod ? [1, 0, 0] : null); across(1, 5.8, 5.35, 3.15, 3.46, nose - .08, WHITE, P.PAINT);
  across(-1, -HL, -HL, .42, 1.1, nose, WHITE, P.PAINT, skirt); across(-1, -HL, -HL, 1.1, 2.0, nose, WHITE, P.PAINT);
  across(-1, -HL, -HL, 2.0, 2.95, nose, GLASS, P.GLASS, lod ? [1, 0, 0] : null); across(-1, -HL, -HL, 2.95, 3.15, nose, WHITE, P.PAINT); across(-1, -HL, -5.95, 3.15, 3.46, nose - .02, WHITE, P.PAINT);
  across(1, HL + .006, 5.97, 2.93, 3.1, .75, BLACK); across(1, HL + .012, 5.99, 2.96, 3.07, .66, AMBER);      // destination sign
  // corner posts of the windscreen and the front corners of the roof: without them one saw through from the driver's seat
  for (const q of [-1, 1]) {
    const face = (A, B, C, D, col, part) => q > 0 ? K.quad(A, B, C, D, col, part) : K.quad(B, A, D, C, col, part);
    const x = q*(nose - .05), r = q*(nose - .08), w = q*wide(5.8), v = q*wide(5.35);
    face([q*nose, 1.6, -HL], [x, 1.6, -HL], [x, 3.15, -5.8], [w, 3.15, -5.8], BLACK);
    face([q*nose, 1.6, -HL], [w, 3.15, -5.8], [w, 3.0, -5.8], [w, 3.0, -5.8], BLACK);
    face([w, 3.15, -5.8], [r, 3.15, -5.8], [r, 3.46, -5.35], [v - q*.18, 3.46, -5.35], WHITE, P.PAINT);
    face([v, 3.32, -5.35], [w, 3.15, -5.8], [v - q*.18, 3.46, -5.35], [v - q*.18, 3.46, -5.35], WHITE, P.PAINT);
    face([w, 3.15, -5.8], [w, 3.32, -5.8], [v, 3.32, -5.35], [v, 3.32, -5.35], WHITE, P.PAINT);
  }
  // lamps
  for (const q of [-1, 1]) {
    K.box(q*.92, .98, -HL - .01, .36, .17, .05, LAMP, P.HEAD); K.box(q*1.04, 1.3, HL + .01, .2, .42, .05, RED, P.TAIL);
    K.box(q*1.14, .8, -HL - .01, .12, .09, .05, AMBER, q > 0 ? P.IND_R : P.IND_L); K.box(q*1.04, .9, HL + .01, .2, .12, .05, AMBER, q > 0 ? P.IND_R : P.IND_L);
  }
  K.box(0, .62, -HL - .05, nose*2 + .06, .34, .16, WHITE, P.BUMPF); K.box(0, .62, HL + .05, nose*2 + .06, .34, .16, WHITE, P.BUMPR);
  if (lod) return K.build();
  K.box(0, .92, -HL - .012, 1.1, .2, .02, BLACK); K.box(0, .62, -HL - .14, .5, .12, .02, WHITE); K.box(0, .92, HL + .014, .54, .14, .02, c('#e8e8e4'));
  K.box(0, 1.55, HL + .015, 1.7, .5, .02, DARK); for (let i = 0; i < 5; i++) K.box(0, 1.37 + i*.09, HL + .032, 1.5, .03, .014, BLACK);      // engine grille
  K.box(0, 3.57, 2.0, 1.7, .2, 2.6, c('#d8d9d6'), 0, null, .9); K.box(0, 3.5, -2.6, 1.0, .1, 1.1, c('#c9cbc8'));       // air conditioning, roof hatch
  for (const q of [-1, 1]) {
    // lockers, wheel hubs, mirrors on their horns
    for (let u = -1.6; u <= 2.4; u += 1.0) side(q, u, u + .025, .5, .5, 1.45, DARK, 0, .006);
    side(q, -1.6, 2.4, 1.45, 1.45, 1.475, DARK, 0, .006); side(q, -1.6, 2.4, .5, .5, .525, DARK, 0, .006);
    K.beam([q*1.2, 2.95, -5.8], [q*1.55, 2.85, -6.45], .03, .025, DARK); K.beam([q*1.55, 2.85, -6.45], [q*1.55, 2.3, -6.5], .025, .025, DARK); K.box(q*1.55, 2.36, -6.5, .09, .36, .16, DARK); K.box(q*1.55, 2.08, -6.5, .08, .14, .13, DARK);
    K.beam([q*.15, 1.62, -6.22], [q*.95, 1.9, -6.16], .012, .012, BLACK);                        // wipers
  }
  // the passenger door on the kerb side, with the steps behind its glass
  side(1, 4.55, 5.5, .5, .5, 2.95, BLACK, 0, .008); side(1, 4.62, 4.99, .58, .58, 2.88, GLASS, P.GLASS, .014); side(1, 5.06, 5.43, .58, .58, 2.88, GLASS, P.GLASS, .014);
  // inside: linings, floor, ceiling, dashboard, seats
  for (const q of [-1, 1]) for (let i = 1, l = cuts(-6.05, 4.3, 1.5); i < l.length; i++) { const x = q*(HW - .09), a = l[i-1], b = l[i], A = [x, 1.28, -a], B = [x, 1.28, -b], C = [x, 1.78, -b], D = [x, 1.78, -a]; q > 0 ? K.quad(B, A, D, C, LINING) : K.quad(A, B, C, D, LINING); }
  for (let i = 1, l = cuts(-6.1, 6.05, 1.5); i < l.length; i++) { const a = l[i-1], b = l[i], w = HW - .09;
    K.quad([-w, 1.28, -a], [w, 1.28, -a], [w, 1.28, -b], [-w, 1.28, -b], FLOOR); if (b < 5.5) K.quad([-w, 3.3, -b], [w, 3.3, -b], [w, 3.3, -a], [-w, 3.3, -a], LINING); }
  K.quad([-HW + .09, 1.28, 6.1], [-HW + .09, 3.3, 6.1], [HW - .09, 3.3, 6.1], [HW - .09, 1.28, 6.1], LINING);
  K.box(0, 1.55, -5.95, 2.2, .5, .36, DARK); K.box(-.53, 1.83, -5.82, .5, .08, .14, BLACK);
  const seat = (x, u, w, col) => { K.box(x, 1.55, -u, .16, .46, .3, DARK); K.box(x, 1.8, -u, w, .14, .46, col); K.box(x, 2.18, -u + .25, w, .72, .12, col, 0, null, .86); };
  seat(-.53, 4.98, .52, DARK);
  K.box(-.53, 1.72, -5.38, .06, .36, .06, BLACK); { const at = [-.53, 1.93, -5.4], put = g => K.geo(g.rotateX(-.45).translate(...at), BLACK, P.SWHEEL, at); put(new THREE.TorusGeometry(.23, .024, 5, 18)); put(new THREE.BoxGeometry(.44, .04, .02)); put(new THREE.BoxGeometry(.04, .22, .02).translate(0, -.11, 0)); }
  for (let u = 3.5; u > -5.2; u -= .98) for (const x of [-.91, -.46, .46, .91]) seat(x, u, .41, SEAT);
  for (const q of [-1, 1]) K.box(q*.92, 2.98, .4, .42, .05, 8.6, SILVER);       // luggage racks
  // the driver's door, a skin of its own (the body behind it is clipped away while it stands open)
  const hinge = [-HW, 0, -5.5], x = -wide(5.0) - .022, panel = (y0, y1, col, part, dx) => { const l = [[x + dx, y0, -5.5], [x + dx, y0, -4.45], [x + dx, y1, -4.45], [x + dx, y1, -5.5]]; K.quad(...l, col, part, hinge); K.quad(...l.map(p => [p[0] + .035, p[1], p[2]]).reverse(), col === WHITE ? LINING : col, part === P.DOOR_GLASS ? part : P.DOOR, hinge); };
  panel(.6, 1.8, WHITE, P.DOOR, 0); panel(1.86, 2.94, GLASS, P.DOOR_GLASS, 0); panel(1.8, 1.86, BLACK, P.DOOR, -.002); panel(2.94, 3.0, BLACK, P.DOOR, -.002);
  return K.build();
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
