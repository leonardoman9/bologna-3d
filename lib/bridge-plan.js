// The Matteotti bridge over the station tracks, in its own coordinates: u metres along it from the south end (Porta Galliera), w metres to the right (east).
// From OpenStreetMap: ramps on embankments from u = 10 to 53 and 180 to 220, bridge between them, tracks crossing at u = 84 to 148. The heights of the road
// are not in the ground model (bridges are removed from it): they join the measured ends with a gentle hump that leaves about 4.8 m over the rails.
const A = [200.2, -1243], B = [251, -1475], L = Math.hypot(B[0]-A[0], B[1]-A[1]), dx = (B[0]-A[0])/L, dz = (B[1]-A[1])/L;
const U0 = -20, STEP = 20, DECK = [-16.2, -16.05, -15.6, -15.1, -14.7, -14.4, -14.27, -14.36, -14.6, -14.95, -15.45, -16.4, -17.25, -17.6, -17.78];
export const BRIDGE = { A, B, L, W0: -13.4, W1: 10.6, S: 50, N: 168, from: 44, to: 173 };      // edges; faces of the two abutments; ends of the structure
export const at = (u, w = 0) => [A[0] + dx*u - dz*w, A[1] + dz*u + dx*w];
export const local = (x, z) => [(x-A[0])*dx + (z-A[1])*dz, -(x-A[0])*dz + (z-A[1])*dx];
export function deck(u) { const t = Math.max(0, Math.min(DECK.length-1.001, (u-U0)/STEP)), i = Math.floor(t), f = t-i, p = k => DECK[Math.max(0, Math.min(DECK.length-1, k))], a = p(i-1), b = p(i), c = p(i+1), d = p(i+2); return b + .5*f*(c-a + f*(2*a-5*b+4*c-d + f*(3*(b-c)+d-a))); }
// height of the road above the ground below it; 0 off the bridge
export function lift(x, z, H) { const [u, w] = local(x, z); return u < BRIDGE.from || u > BRIDGE.to || w < BRIDGE.W0 - .1 || w > BRIDGE.W1 + .1 ? 0 : Math.max(0, deck(u) - H); }
// The embankments of the two ramps, put back into the ground (grid g of values v). East of the southern one the ground runs level under the houses that front the ramp.
export function ramps(g) {
  const s = t => { t = Math.max(0, Math.min(1, t)); return t*t*(3-2*t); };
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const [u, w] = local(g.x0 + i*g.s, g.z0 + j*g.s); if (u < -22 || u > 246 || w < -24 || w > 46) continue; const k = j*g.w + i, H = g.v[k], south = u < 57, east = south && u < 60 ? 30 : 15;
    if (u > 57 && u < 163) continue; const D = deck(u), a = s((u+22)/14) * (1 - s((u-228)/16)), side = w < -16.8 ? 0 : w <= east ? 1 : 1 - s((w-east)/14); if (side > 0) g.v[k] = H + (D-H)*a*side; }
}
export const glsl = () => { const f = v => v.toFixed(4); return `
float bridgeDeck(vec2 p) { vec2 d = p - vec2(${f(A[0])}, ${f(A[1])}); float u = dot(d, vec2(${f(dx)}, ${f(dz)})), w = dot(d, vec2(${f(-dz)}, ${f(dx)})); if (u < ${f(BRIDGE.from)} || u > ${f(BRIDGE.to)} || w < ${f(BRIDGE.W0-.1)} || w > ${f(BRIDGE.W1+.1)}) return -9999.;
  float D[${DECK.length}] = float[${DECK.length}](${DECK.map(f).join(', ')}); float t = (u - ${f(U0)}) / ${f(STEP)}; int i = int(t); float q = t - float(i), a = D[i-1], b = D[i], c = D[i+1], e = D[i+2]; return b + .5*q*(c-a + q*(2.*a-5.*b+4.*c-e + q*(3.*(b-c)+e-a))); }`; };
