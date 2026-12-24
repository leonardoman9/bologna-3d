// The Stalingrado bridge over the railway, in its own coordinates: u metres from the south abutment northwards, w metres to the right (east).
// From OpenStreetMap: a humpback structure 193 m long and 16 m wide, footways 6.7 m from the axis, tracks crossing at u = 76..92 and 120,
// via Emilio Zago passing underneath at u = 128, two stairs on the east side. The ground model has no bridges, so the road has its own
// height above the (almost flat) ground; the approaches, tagged as inclines, carry part of the climb.
const S = [819.7, -1059.98], N = [883.85, -1242.21], L = Math.hypot(N[0] - S[0], N[1] - S[1]), dx = (N[0] - S[0]) / L, dz = (N[1] - S[1]) / L;
const U0 = -60, STEP = 20, RISE = [0, .3, 1.15, 2.25, 3.4, 4.55, 5.5, 6.1, 6.35, 6.15, 5.45, 4.35, 3.05, 1.8, .8, .2, 0];   // every STEP metres from U0
export const BRIDGE = { L, HALF: 8.15, from: -50, to: 245, open: [58, 137], piers: [70, 98, 112] };      // open: the part one can pass under
export const at = (u, w = 0) => [S[0] + dx * u - dz * w, S[1] + dz * u + dx * w];
export const local = (x, z) => [(x - S[0]) * dx + (z - S[1]) * dz, -(x - S[0]) * dz + (z - S[1]) * dx];
export function rise(u) {
  const t = (u - U0) / STEP, i = Math.floor(t), f = t - i, p = k => RISE[Math.max(0, Math.min(RISE.length - 1, k))];
  if (i < 0 || i >= RISE.length - 1) return 0;
  const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
  return Math.max(0, b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))));
}
// height of the deck above the ground at (x, z); 0 off the bridge
export function lift(x, z) { const [u, w] = local(x, z); return Math.abs(w) > BRIDGE.HALF ? 0 : rise(u); }

// The stairs from the ground to the deck: [u at the foot, w at the foot, u at the top, w at the top, half width]
export const STAIRS = [[54.5, 17, 54.5, 8.1, 1.1], [121.5, 9.3, 103, 9.3, 1.15]];
export function stair(x, z) {
  const [u, w] = local(x, z); if (w <= BRIDGE.HALF || w > 17.2 || u < 50 || u > 123) return 0;
  for (const [u0, w0, u1, w1, hw] of STAIRS) {
    const a = u1 - u0, b = w1 - w0, l = Math.hypot(a, b), s = ((u - u0) * a + (w - w0) * b) / l, t = Math.abs((u - u0) * b - (w - w0) * a) / l;
    if (t <= hw && s >= 0 && s <= l + .2) return rise(u1) * Math.min(1, s / (l - .8));      // a short landing at the top
  }
  return 0;
}

// ---- two levels on one plan. Whoever comes onto the plan of the deck from the side, at ground level, passes under it; whoever arrives
// along the road or from a stair is on it. Each body keeps its own answer in o[key].
const crossing = yaw => Math.abs(-Math.sin(yaw) * dx - Math.cos(yaw) * dz) < .7;      // heading across the bridge
export function level(o, x, z, yaw, ground = null) {
  const [u, w] = local(x, z), f = Math.abs(w) > BRIDGE.HALF ? 0 : rise(u), s = o.lv || (o.lv = { low: false, inside: false, h: 0, x, z, fresh: true });
  if (!s.fresh && (x - s.x) * (x - s.x) + (z - s.z) * (z - s.z) > 64) s.fresh = true;      // jumped somewhere else
  if (f < 1.7) { s.inside = false; s.low = false; s.h = ground ?? f; }
  else if (!s.inside || s.fresh) { s.low = s.fresh ? !o.walker && u > BRIDGE.open[0] && u < BRIDGE.open[1] && crossing(yaw) : s.h < f - 1.4; s.inside = true; }
  s.x = x; s.z = z; s.fresh = false; return s.low;
}
// the same answer without remembering anything, for a spot the body has not reached yet
export function lowAt(o, x, z) { const s = o.lv; if (!s || s.fresh) return false; const [u, w] = local(x, z), f = Math.abs(w) > BRIDGE.HALF ? 0 : rise(u); return f >= 1.7 && (s.inside ? s.low : s.h < f - 1.4); }

export const glsl = () => { const f = v => v.toFixed(4); return `
float stalingradoRise(vec2 p) { vec2 d = p - vec2(${f(S[0])}, ${f(S[1])}); float u = dot(d, vec2(${f(dx)}, ${f(dz)})), w = dot(d, vec2(${f(-dz)}, ${f(dx)}));
  float t = (u - ${f(U0)}) / ${f(STEP)}; if (abs(w) > ${f(BRIDGE.HALF)} || t < 0. || t >= ${f(RISE.length - 1)}) return 0.;
  float R[${RISE.length}] = float[${RISE.length}](${RISE.map(f).join(', ')}); int i = int(t), n = ${RISE.length - 1}; float q = t - float(i), a = R[max(i-1, 0)], b = R[i], c = R[i+1], e = R[min(i+2, n)]; return max(0., b + .5*q*(c-a + q*(2.*a-5.*b+4.*c-e + q*(3.*(b-c)+e-a)))); }`; };
