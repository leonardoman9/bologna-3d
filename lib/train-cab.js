// What a train driver sees from the seat, the lamps at the two ends of a train being driven, and the line on the track
// that shows the way set at the next switch. The cab is one room for every train: its windscreen, its desk. Its own
// frame: the eye at (0, EYE, 0), forward -z, the floor at y = 0.
import * as THREE from 'three';
import { Shape } from './trains.js';

export const CAB_EYE = 1.62;

// The room is shaded once, when it is built: daylight from the windscreen, a little from the ceiling, dark under the desk
// and in the corners. Faces are cut into small pieces so that the light can change across them.
const C = new THREE.Color(), U = new THREE.Vector3(), V = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Vector3();
function shade(x, y, z) {
  M.set(0, CAB_EYE, -.1).sub(V.set(x, y, z)); if (N.dot(M) < 0) N.negate();
  M.set(0, 2.05, -1.75).sub(V); const d = M.length() || 1, day = Math.max(0, N.dot(M.divideScalar(d))) / (1 + d * d * .12);
  let k = .78 + .65 * day + .18 * Math.max(0, N.y) - .1 * Math.max(0, -N.y);
  if (y < .9) k *= .52 + .48 * Math.max(0, y) / .9;
  const corner = Math.max(0, Math.abs(x) - 1.05) / .3 + Math.max(0, z - .75) / .3 + Math.max(0, y - 2.15) / .27;
  return k * (1 - .14 * Math.min(1.6, corner));
}
function builder() {
  const pos = [], col = [];
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function quad(a, b, c, d, colour, flat = false) {
    const nu = flat ? 1 : Math.max(1, Math.ceil(Math.max(far(a, b), far(d, c)) / .16)), nv = flat ? 1 : Math.max(1, Math.ceil(Math.max(far(a, d), far(b, c)) / .16));
    U.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); V.set(d[0] - b[0], d[1] - b[1], d[2] - b[2]); const nx = U.y * V.z - U.z * V.y, ny = U.z * V.x - U.x * V.z, nz = U.x * V.y - U.y * V.x, l = Math.hypot(nx, ny, nz) || 1;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const at = (u, v) => lerp(lerp(a, b, u), lerp(d, c, u), v), p = at(i / nu, j / nv), q = at((i + 1) / nu, j / nv), r = at((i + 1) / nu, (j + 1) / nv), s = at(i / nu, (j + 1) / nv);
      for (const v of [p, q, r, p, r, s]) { N.set(nx / l, ny / l, nz / l); C.set(colour); if (!flat) C.multiplyScalar(shade(v[0], v[1], v[2])); pos.push(v[0], v[1], v[2]); col.push(C.r, C.g, C.b); }
    }
  }
  const box = (x0, x1, y0, y1, z0, z1, c, flat) => {
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, flat); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, flat);
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], c, flat); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c, flat);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c, flat); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, flat);
  };
  // a round bar or knob from a to b
  const rod = (a, b, r, c, flat, n = 8, r1 = r) => {
    const w = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(w.y) > .9 ? 1 : 0, Math.abs(w.y) > .9 ? 0 : 1, 0).cross(w).normalize(), v = w.clone().cross(u);
    const ring = (o, rr, i) => { const t = i / n * Math.PI * 2, k = Math.cos(t) * rr, h = Math.sin(t) * rr; return [o[0] + u.x * k + v.x * h, o[1] + u.y * k + v.y * h, o[2] + u.z * k + v.z * h]; };
    for (let i = 0; i < n; i++) { quad(ring(a, r, i), ring(a, r, i + 1), ring(b, r1, i + 1), ring(b, r1, i), c, flat); quad(b, b, ring(b, r1, i), ring(b, r1, i + 1), c, flat); }
  };
  const geometry = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
  return { quad, box, rod, geometry };
}

// the desk bends round the driver: how much nearer it comes at x
const bend = x => Math.max(0, Math.abs(x) - .42) * .34;
// a point of the sloping instrument panel: u across, v from its near edge (0) to the far one (1)
const panel = (u, v, lift = 0) => [u, .925 + v * .205 + lift * .76, -.9 - v * .25 + bend(u) + lift * .65];

function cabShell() {
  const S = builder(), G = builder(), { quad, box, rod } = S;
  const WALL = '#a9adaa', TRIM = '#5b6167', DARK = '#3a414a', DESK = '#7b858f', TOP = '#444c56', STEEL = '#c3c8cc', FLOOR = '#3d4043', CLOTH = '#2b4066', RUBBER = '#0e0f11';
  box(-1.36, 1.36, -.05, 0, -1.5, 1.06, FLOOR); for (let z = -1.2; z < 1; z += .16) box(-1.3, 1.3, 0, .006, z, z + .03, '#54585b');
  box(-1.36, 1.36, 2.42, 2.47, -1.5, 1.06, '#c9cac3');
  box(-.34, .34, 2.395, 2.42, -.45, -.1, '#d8d9d2'); G.box(-.28, .28, 2.385, 2.395, -.4, -.15, '#f3efd8', true);      // the ceiling lamp
  for (const x of [-.75, .75]) for (let i = 0; i < 7; i++) box(x - .18, x + .18, 2.405, 2.42, -.55 + i * .05, -.52 + i * .05, DARK);      // vents
  // the back wall and the door to the saloon
  box(-1.36, 1.36, 0, 2.42, 1.06, 1.12, WALL);
  box(-.47, .47, 0, 2.1, 1.04, 1.06, TRIM); box(-.41, .41, .02, 2.04, 1.02, 1.04, '#8b9198'); G.box(-.24, .24, 1.3, 1.82, 1.014, 1.02, '#2c3b47', true); rod([.3, 1, 1.02], [.3, 1, .96], .018, STEEL); rod([.3, 1, .96], [.18, 1, .96], .016, STEEL);
  box(.62, 1.2, .3, 1.9, .92, 1.06, '#878d92'); box(.66, .68, 1, 1.2, .9, .92, DARK);      // the electrics cabinet
  rod([-.95, .65, 1], [-.95, 1.1, 1], .065, '#b3211f'); rod([-.95, 1.1, 1], [-.95, 1.17, 1], .025, DARK);      // extinguisher
  // the nose: the wall under the windscreen, its sill, the header with a rolled blind and the slanting pillars
  box(-1.36, 1.36, 0, 1.06, -1.52, -1.46, DARK); box(-1.36, 1.36, 1.06, 1.085, -1.52, -1.36, RUBBER);
  box(-1.36, 1.36, 2.2, 2.42, -1.48, -1.34, DARK); box(-1.14, 1.14, 2.165, 2.2, -1.42, -1.38, RUBBER);
  for (const [x0, x1, low] of [[-1.02, -.08, 2.08], [.08, 1.02, 2.11]]) { rod([x0, 2.175, -1.36], [x1, 2.175, -1.36], .028, '#6b6d70'); box(x0 + .03, x1 - .03, low, 2.165, -1.362, -1.356, '#43423b'); box(x0 + .03, x1 - .03, low - .012, low, -1.366, -1.35, STEEL); rod([(x0 + x1) / 2, low - .01, -1.355], [(x0 + x1) / 2, low - .07, -1.355], .004, DARK, false, 4); }
  for (const s of [-1, 1]) {
    const P = (x, y, z) => [s * x, y, z];
    quad(P(1.15, 1.06, -1.47), P(1.36, 1.06, -1.47), P(1.36, 2.22, -1.39), P(1.02, 2.22, -1.39), DARK);
    quad(P(1.15, 1.06, -1.47), P(1.02, 2.22, -1.39), P(1.02, 2.22, -1.34), P(1.15, 1.06, -1.4), '#3a4047');
    rod(P(1.155, 1.06, -1.445), P(1.025, 2.2, -1.37), .016, RUBBER);
    // the side wall with its window
    const a = s > 0 ? 1.3 : -1.36, b = s > 0 ? 1.36 : -1.3;
    box(a, b, 0, 1.14, -1.46, 1.06, WALL); box(a, b, 2.04, 2.42, -1.46, 1.06, WALL); box(a, b, 1.14, 2.04, -1.46, -1.2, DARK); box(a, b, 1.14, 2.04, .34, 1.06, WALL);
    for (const [y0, y1, z0, z1] of [[1.11, 1.17, -1.2, .34], [2.01, 2.07, -1.2, .34], [1.14, 2.04, -1.22, -1.15], [1.14, 2.04, .29, .37], [1.14, 2.04, -.45, -.41]]) box(s * 1.285 - .016, s * 1.285 + .016, y0, y1, z0, z1, RUBBER);
    for (const [y, z] of [[1.14, -1.2], [2.04, -1.2], [1.14, .34], [2.04, .34]]) rod(P(1.3, y, z), P(1.27, y, z), .065, RUBBER, false, 10);
    rod(P(1.26, 1.34, -.35), P(1.26, 1.34, -.15), .012, STEEL);
    box(s * 1.29 - .015, s * 1.29 + .015, .06, 1.02, .48, .5, TRIM); rod(P(1.25, .9, .58), P(1.25, 1.5, .58), .016, '#d8a81c');
    // the mirror screen on the pillar
    box(s * 1.19 - .075, s * 1.19 + .075, 1.42, 1.62, -1.33, -1.27, RUBBER); G.box(s * 1.19 - .06, s * 1.19 + .06, 1.435, 1.605, -1.27, -1.266, '#34495a', true);
  }
  // the wiper, parked, with its pivot and the washer nozzles
  rod([.72, 1.075, -1.44], [.72, 1.11, -1.44], .03, RUBBER); rod([.72, 1.11, -1.44], [.42, 1.66, -1.445], .009, RUBBER); rod([.7, 1.11, -1.446], [.4, 1.64, -1.45], .005, STEEL); rod([.53, 1.36, -1.455], [.27, 1.83, -1.455], .013, RUBBER, false, 6);
  for (const x of [-.4, .4]) box(x - .02, x + .02, 1.085, 1.1, -1.43, -1.4, STEEL);
  // the desk: cut in slices across, each a little nearer than the last towards the sides
  const n = 26;
  for (let i = 0; i < n; i++) {
    const x0 = -1.3 + 2.6 * i / n, x1 = -1.3 + 2.6 * (i + 1) / n;
    const strip = (y0, z0, y1, z1, c) => quad([x0, y0, z0 + bend(x0)], [x1, y0, z0 + bend(x1)], [x1, y1, z1 + bend(x1)], [x0, y1, z1 + bend(x0)], c);
    strip(.66, -.9, .84, -.72, DARK); strip(.84, -.72, .875, -.7, RUBBER); strip(.875, -.7, .898, -.715, RUBBER); strip(.898, -.715, .905, -.9, DESK);
    strip(.905, -.9, .925, -.9, TOP); strip(.925, -.9, 1.13, -1.15, TOP); strip(1.13, -1.15, 1.162, -1.155, DESK); strip(1.162, -1.155, 1.152, -1.19, RUBBER); strip(1.152, -1.19, 1.085, -1.46, '#15181b');
  }
  for (const s of [-1, 1]) { const x = s * .78; box(x - .28, x + .28, 0, .84, -1.45, -1.02, '#353b42'); for (let i = 0; i < 5; i++) box(x - .16, x + .16, .3 + i * .05, .32 + i * .05, -1.02, -1.005, RUBBER); }
  box(-.4, .4, .02, .1, -1.3, -1.02, '#63686d'); box(.1, .26, .1, .13, -1.2, -1.04, RUBBER);      // footrest and the dead man's pedal
  // the frames round the screens and the two gauges
  const frame = (x, w, v0, v1) => { for (const [a, b, c, d] of [[-w, w, v0 - .035, v0], [-w, w, v1, v1 + .035], [-w, -w + .014, v0, v1], [w - .014, w, v0, v1]]) quad(panel(x + a, c, .009), panel(x + b, c, .009), panel(x + b, d, .009), panel(x + a, d, .009), '#565d66');
    for (let i = 0; i < 6; i++) { const u = x - w + .025 + i * (2 * w - .05) / 5; rod(panel(u, v0 - .075, 0), panel(u, v0 - .075, .012), .011, '#9aa1a8', false, 6); } };
  for (const [x, w] of SCREENS) frame(x, w + .014, .2, .9);
  for (const [x, v] of GAUGES) for (let i = 0; i < 14; i++) { const p = (t, r) => panel(x + Math.cos(t) * r, v + Math.sin(t) * r / .325, .012), a = i / 14 * Math.PI * 2, b = (i + 1) / 14 * Math.PI * 2; quad(p(a, .048), p(b, .048), p(b, .058), p(a, .058), STEEL); }
  // switches, lit buttons, the emergency mushroom, the key and the reverser
  const button = (x, z, c, lamp, r = .017) => { const q = z + bend(x); rod([x, .9, q], [x, .912, q], r * 1.4, STEEL); (lamp ? G : S).rod([x, .912, q], [x, .93, q], r, c, !!lamp); };
  ['#e8b020', '#2a9a4a', '#e9e7e0', '#2a62b0'].forEach((c, i) => button(-1.02 + i * .085, -.8, c, i < 2));
  ['#e9e7e0', '#20242a', '#2a62b0', '#e9e7e0'].forEach((c, i) => button(.52 + i * .085, -.82, c, i === 2));
  for (let i = 0; i < 5; i++) { const x = .52 + i * .07, z = -.76 + bend(x); rod([x, .9, z], [x, .945, z - .022], .007, STEEL, false, 6); }
  rod([.98, .9, -.62], [.98, .925, -.62], .062, '#e0b410'); rod([.98, .925, -.62], [.98, .96, -.62], .02, '#b9141c'); rod([.98, .96, -.62], [.98, .99, -.62], .048, '#d5121d', false, 12, .03);
  rod([.3, .9, -.8], [.3, .925, -.8], .024, STEEL); box(.292, .308, .925, .962, -.815, -.785, '#d8a81c');
  box(-.56, -.36, .9, .915, -.87, -.7, '#181b1f'); box(-.475, -.445, .915, .918, -.865, -.705, RUBBER);      // the slot of the lever
  box(.36, .5, .9, .916, -.86, -.74, '#181b1f'); rod([.43, .916, -.8], [.43, .985, -.815], .009, STEEL); rod([.43, .975, -.813], [.43, 1.01, -.82], .022, RUBBER);
  // the radio with its handset and curled cord, a timetable on its holder and the microphone
  box(-1.12, -.9, .9, .945, -.95, -.7, '#15181c'); rod([-1.07, .968, -.9], [-1.07, .968, -.75], .022, RUBBER); for (const z of [-.91, -.74]) rod([-1.07, .945, z], [-1.07, .985, z], .03, RUBBER);
  for (let i = 0; i < 40; i++) { const p = k => { const t = k / 40, a = k * 1.7; return [-1.07 + t * .1 + Math.cos(a) * .012, .955 - Math.sin(t * Math.PI) * .08 + Math.sin(a) * .012, -.735 + t * .06]; }; rod(p(i), p(i + 1), .0035, RUBBER, false, 4); }
  for (let i = 0; i < 9; i++) G.box(-1.0 + (i % 3) * .026, -.984 + (i % 3) * .026, .945, .949, -.86 + (i / 3 | 0) * .03, -.844 + (i / 3 | 0) * .03, '#8b949c', true);
  box(.66, .86, .906, .912, -.74, -.62, '#e8e4d4'); for (let i = 0; i < 5; i++) box(.68, .84, .912, .913, -.725 + i * .022, -.72 + i * .022, '#54565c');
  rod([-.3, .9, -.76], [-.27, 1.0, -.8], .007, RUBBER, false, 5); rod([-.27, 1.0, -.8], [-.25, 1.02, -.79], .019, RUBBER);
  // the driver's seat, behind the eye, and the folding one by the door
  rod([0, 0, .42], [0, .06, .42], .26, DARK, false, 12); rod([0, .06, .42], [0, .5, .42], .055, STEEL);
  box(-.25, .25, .5, .6, .16, .62, CLOTH); box(-.23, .23, .6, 1.18, .56, .66, CLOTH); box(-.16, .16, 1.22, 1.42, .58, .66, '#20304d'); for (const x of [-.06, .06]) rod([x, 1.18, .62], [x, 1.23, .62], .01, STEEL);
  for (const x of [-.3, .3]) { box(x - .035, x + .035, .76, .8, .28, .6, DARK); box(x - .015, x + .015, .56, .76, .55, .59, DARK); box(x * .8 - .03, x * .8 + .03, .58, .66, .18, .58, '#1c2b47'); box(x * .77 - .03, x * .77 + .03, .66, 1.14, .52, .58, '#1c2b47'); }
  box(-1.3, -1.02, .5, .56, .55, .95, CLOTH); box(-1.3, -1.24, .56, 1.0, .55, .95, CLOTH);
  return [S.geometry(), G.geometry()];
}

// ---- the instruments: one canvas, redrawn only when something on it changes
const SCREENS = [[-.3, .15], [.06, .165], [.43, .15]], GAUGES = [[-.64, .62], [-.64, .2]];
const W = 1024, H = 384, AREAS = [[0, 0, 320, 256], [320, 0, 352, 256], [672, 0, 320, 256], [0, 256, 128, 128], [128, 256, 128, 128]];
function instruments() {
  const g = new THREE.BufferGeometry(), pos = [], uv = [];
  const add = (i, corners) => { const [x, y, w, h] = AREAS[i], t = [[x / W, 1 - (y + h) / H], [(x + w) / W, 1 - (y + h) / H], [(x + w) / W, 1 - y / H], [x / W, 1 - y / H]]; for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...corners[k]); uv.push(...t[k]); } };
  SCREENS.forEach(([x, w], i) => add(i, [panel(x - w, .2, .008), panel(x + w, .2, .008), panel(x + w, .9, .008), panel(x - w, .9, .008)]));
  GAUGES.forEach(([x, v], i) => { const h = .05 / .325; add(3 + i, [panel(x - .05, v - h, .008), panel(x + .05, v - h, .008), panel(x + .05, v + h, .008), panel(x - .05, v + h, .008)]); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const text = (s, x, y, px, colour = '#dbe7f0', align = 'center') => { c.font = `600 ${px}px system-ui, sans-serif`; c.fillStyle = colour; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y); };
  const lamp = (x, y, on, colour, label) => { c.fillStyle = on ? colour : '#27323d'; c.fillRect(x, y, 92, 34); text(label, x + 46, y + 18, 17, on ? '#0b1116' : '#71808d'); };
  const hand = (x, y, r, a, colour, w) => { c.strokeStyle = colour; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - Math.cos(a) * r * .18, y - Math.sin(a) * r * .18); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); };
  const dial = (x, y, r, top, step, value, colour) => {
    for (let v = 0; v <= top; v += step / 2) { const a = Math.PI * (.75 + 1.5 * v / top), big = v % step === 0; c.strokeStyle = '#c4d2de'; c.lineWidth = big ? 3 : 1.5; c.beginPath(); c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.lineTo(x + Math.cos(a) * r * (big ? .86 : .93), y + Math.sin(a) * r * (big ? .86 : .93)); c.stroke(); if (big) text(v, x + Math.cos(a) * r * .68, y + Math.sin(a) * r * .68, r * .16); }
    hand(x, y, r * .86, Math.PI * (.75 + 1.5 * Math.min(top, value) / top), colour, r * .06); c.fillStyle = colour; c.beginPath(); c.arc(x, y, r * .09, 0, 7); c.fill();
  };
  function draw(kmh, power, brake, doors, lights, back, metres, end) {
    c.fillStyle = '#0a121a'; c.fillRect(0, 0, W, H);
    // left: the state of the train
    text('TRENO', 160, 22, 22, '#8fb4d0'); lamp(14, 46, !doors, '#46d17f', 'PORTE'); lamp(114, 46, doors, '#f0a63a', 'APERTE'); lamp(214, 46, lights, '#8fc8ff', 'FARI');
    lamp(14, 90, brake >= 120, '#ff5146', 'RAPIDA'); lamp(114, 90, brake > 2, '#f0d23a', 'FRENO'); lamp(214, 90, back, '#f0a63a', 'RETRO');
    for (const [y, name, v, colour] of [[156, 'TRAZIONE', power, '#46d17f'], [206, 'FRENATURA', Math.min(100, brake), '#f0a63a']]) { text(name, 14, y, 18, '#8fb4d0', 'left'); text(v + '%', 306, y, 20, '#dbe7f0', 'right'); c.fillStyle = '#1d2a36'; c.fillRect(14, y + 14, 292, 14); c.fillStyle = colour; c.fillRect(14, y + 14, 2.92 * v, 14); }
    // middle: the speed
    dial(496, 134, 116, 200, 40, kmh, '#ffcf3d'); c.fillStyle = '#132432'; c.fillRect(456, 186, 80, 46); text(kmh, 496, 210, 36, '#ffffff'); text('km/h', 496, 244, 17, '#8fb4d0');
    // right: the line ahead
    text('LINEA', 832, 22, 22, '#8fb4d0');
    c.strokeStyle = '#5d7890'; c.lineWidth = 6; c.beginPath(); c.moveTo(800, 232); c.lineTo(800, 52); c.moveTo(864, 232); c.lineTo(864, 52); c.stroke(); c.lineWidth = 3; for (let y = 60; y < 232; y += 22) { c.beginPath(); c.moveTo(792, y); c.lineTo(872, y); c.stroke(); }
    if (metres >= 0) { c.fillStyle = '#123524'; c.fillRect(694, 100, 276, 64); text(`SCAMBIO ${metres} m`, 832, 133, 30, '#5ff0a0'); }
    if (end >= 0) { c.fillStyle = '#3a1716'; c.fillRect(694, 172, 276, 54); text(`FINE BINARIO ${end} m`, 832, 200, 25, '#ff8a7a'); }
    // the two air gauges: brake pipe and main reservoir, and the cylinders
    for (const [x, top, step, value, name] of [[64, 10, 2, 5 - 1.6 * Math.min(1.4, brake / 100), 'CONDOTTA'], [192, 6, 2, 3.8 * Math.min(1.2, brake / 100), 'CILINDRI']]) { c.fillStyle = '#e9e6da'; c.beginPath(); c.arc(x, 320, 64, 0, 7); c.fill(); c.fillStyle = '#0f151b'; c.beginPath(); c.arc(x, 320, 59, 0, 7); c.fill(); dial(x, 320, 55, top, step, value, '#ff5a4a'); text(name, x, 350, 12); text('bar', x, 366, 12, '#8fb4d0'); }
    texture.needsUpdate = true;
  }
  return { geometry: g, texture, draw };
}

// the combined traction and brake lever, pivot at its origin
function lever() {
  const S = builder();
  S.rod([0, -.02, 0], [0, .12, 0], .011, '#c3c8cc', true); S.rod([0, .11, 0], [0, .17, 0], .02, '#1a1c1f', true); S.rod([-.045, .175, 0], [.045, .175, 0], .022, '#24262a', true); S.rod([.045, .175, 0], [.062, .175, 0], .016, '#c8102e', true);
  return S.geometry();
}

// av: underground everything stands at a fixed level, is unlit like the rest and seen by the layer of down below
export function trainCab(base, av) {
  const group = new THREE.Group(), mat = opts => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...opts });
  const lit = mat({ vertexColors: true }), glow = mat({ vertexColors: true }), screens = instruments(), [shell, lamps] = cabShell();
  const mesh = (g, material, to = group) => { if (av) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + base), 1)); const m = new THREE.Mesh(g, material); m.frustumCulled = false; if (av) { m.layers.set(2); m.renderOrder = 816; } to.add(m); return m; };
  mesh(shell, lit); mesh(lamps, glow); mesh(screens.geometry, mat({ map: screens.texture }));
  const stick = mesh(lever(), lit); stick.position.set(-.46, .915, -.785);
  group.visible = false;
  let kmh = -1, power = -1, brake = -1, flags = -1, metres = -2, end = -2, last = 0;
  function set(st, ahead) {
    stick.rotation.x = (st.brake > .02 ? Math.min(1, st.brake) : -st.power) * .5;
    const now = performance.now(); if (now - last < 110) return;
    const r = st.r, a = Math.round(Math.abs(r.v) * 3.6), b = Math.round(Math.min(1, st.power) * 100), c = Math.round(st.brake * 20) * 5, doors = r.open > .01, back = r.v * st.end < -.05, f = (doors ? 1 : 0) + (st.lights ? 2 : 0) + (back ? 4 : 0),
      d = ahead.fork >= 0 && ahead.fork < 350 ? Math.round(ahead.fork / 10) * 10 : -1, e = ahead.end >= 0 && ahead.end < 250 ? Math.round(ahead.end / 5) * 5 : -1;
    if (a === kmh && b === power && c === brake && f === flags && d === metres && e === end) return;
    last = now; kmh = a; power = b; brake = c; flags = f; metres = d; end = e; screens.draw(a, b, c, doors, st.lights, back, d, e);
  }
  return { group, lit, set };
}

// the lamps of one end (white ahead, red behind) with their glow, and ahead the light they throw on the track
export function endLamps(base, av, front) {
  const S = new Shape(), colour = front ? '#fff4cf' : '#ff2a20', dim = front ? '#6a6248' : '#5a1410';
  for (const x of [-.72, .72]) { S.box(x - .09, x + .09, -.07, .07, -.05, .03, colour);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, b = (i + 1) / 10 * Math.PI * 2, r = .34; S.a[1].push(x, 0, -.07, x + Math.cos(a) * r, Math.sin(a) * r, -.07, x + Math.cos(b) * r, Math.sin(b) * r, -.07); const c = new THREE.Color(dim); S.c[1].push(c.r, c.g, c.b, 0, 0, 0, 0, 0, 0); } }
  // the beam: brightest close by, dying away (added light: black adds nothing). Its own mesh: seen from the cab too,
  // where the lamps themselves are under one's feet
  const T = new Shape();
  if (front) { const c = new THREE.Color('#4a4430'); for (let i = 0; i < 8; i++) { const z0 = -1 - i * 5, z1 = z0 - 5, w0 = 1.1 + i * .3, w1 = w0 + .3, k0 = 1 - i / 8, k1 = 1 - (i + 1) / 8, y = -.83;
    T.a[1].push(-w0, y, z0, w0, y, z0, w1, y, z1, -w0, y, z0, w1, y, z1, -w1, y, z1);
    for (const k of [k0, k0, k1, k0, k1, k1]) T.c[1].push(c.r * k, c.g * k, c.b * k); } }
  const group = new THREE.Group(), solid = new THREE.MeshBasicMaterial({ vertexColors: true }), halo = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (const [shape, lot, material] of [[S, 0, solid], [S, 1, halo], ...(front ? [[T, 1, halo]] : [])]) {
    const g = shape.geometry(lot); if (av) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + base), 1));
    const m = new THREE.Mesh(g, material); m.frustumCulled = false; if (av) { m.layers.set(2); m.renderOrder = 816; } group.add(m);
  }
  group.visible = false;
  return { group, halo };
}

// the way ahead through the next switch, a green strip between the rails
const STEPS = 90;
export function wayRibbon() {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(STEPS * 18); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#35e07a', transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2;
  let n = 0;
  return { mesh,
    begin() { n = 0; },
    // one stretch from (x0, z0) to (x1, z1)
    add(x0, z0, x1, z1) {
      if (n >= STEPS) return; const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / l * .28, nz = (x1 - x0) / l * .28, y = .23, o = n++ * 18;
      pos[o] = x0 + nx; pos[o + 1] = y; pos[o + 2] = z0 + nz; pos[o + 3] = x0 - nx; pos[o + 4] = y; pos[o + 5] = z0 - nz; pos[o + 6] = x1 - nx; pos[o + 7] = y; pos[o + 8] = z1 - nz;
      pos[o + 9] = x0 + nx; pos[o + 10] = y; pos[o + 11] = z0 + nz; pos[o + 12] = x1 - nx; pos[o + 13] = y; pos[o + 14] = z1 - nz; pos[o + 15] = x1 + nx; pos[o + 16] = y; pos[o + 17] = z1 + nz;
    },
    end() { g.setDrawRange(0, n * 6); g.attributes.position.needsUpdate = true; mesh.visible = n > 0; },
    hide() { mesh.visible = false; },
  };
}
