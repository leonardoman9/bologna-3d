// Sun through the real openings of an interior, worked out analytically: from a point, does the way towards the sun
// leave the room through a window? No shadow map, no light, no texture. No three.js here: the same numbers are tried
// with node (sunlit) and written into the shader (SUN_GLSL). Church coordinates as in lib/sanpetronio-kit.js:
// u across, y above the floor, d into the church; s is the direction to the sun in the same frame.
import { M, D0, BAY, NAVE, LINE, H, arch } from './sanpetronio-kit.js';

// the openings, on either side of the axis (distances from it)
export const CHAPEL_WIN = { out: 29.65, pitch: 9.2, count: 11,
  lancet: { off: 1.62, half: 1.22, y0: 7.8, ys: 14.1, y1: 16.0, rose: [17.1, .72] },      // two lancets and a round one above
  broad: { half: 2.75, y0: 7.6, ys: 13.2, y1: 17.4 } };
export const AISLE_EYE = { out: 19.0, y: 22.4, r: 2.0 }, NAVE_EYE = { out: 9.38, y: 34.4, r: 2.1 };
const MOUTH = 3.7, ARCADE = BAY / 2 - 1.15, EDGE = .12, MIN_SIDE = .12;

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const chapelAt = d => Math.floor((d - D0) / CHAPEL_WIN.pitch);
const chapelMid = k => D0 + CHAPEL_WIN.pitch * k + CHAPEL_WIN.pitch / 2;
const bayMid = d => D0 + BAY * Math.floor((d - D0) / BAY) + BAY / 2;
const circle = (a, y, r) => r - Math.hypot(a, y);

// -> { kind, side (+1 the u-high windows, -1 the u-low ones), cover 0..1, coloured } or null
export function sunlit(p, s) {
  const [u, y, d] = p, [su, sy, sd] = s;
  if (sy <= 0 || Math.abs(su) < MIN_SIDE) return null;
  const side = Math.sign(su), a = Math.abs(u - M);
  const to = out => (M + side * out - u) / su;                       // how far to the plane of an opening
  // what stands between: the mouths of the chapels and the arches of the nave
  const open = (t, k) => {
    for (const q of [LINE, -LINE]) { const tc = (M + q - u) / su; if (tc <= 0 || tc >= t) continue;
      const dm = d + tc * sd, ym = y + tc * sy, x = dm - chapelMid(k !== null && Math.sign(q) === side ? k : chapelAt(dm));
      if (Math.abs(x) >= MOUTH || ym >= H.chapel + arch(x, MOUTH, H.chapelTop - H.chapel)) return false; }
    for (const q of [NAVE, -NAVE]) { const tc = (M + q - u) / su; if (tc <= 0 || tc >= t) continue;
      const dm = d + tc * sd, ym = y + tc * sy, x = dm - bayMid(dm);
      if (Math.abs(x) >= ARCADE || ym >= H.spring + arch(x, ARCADE, H.arcade - H.spring)) return false; }
    return true;
  };
  // a window of a chapel
  let t = to(CHAPEL_WIN.out);
  if (t > 0) {
    const yh = y + t * sy, dh = d + t * sd, k = chapelAt(dh);
    if (k >= 0 && k < CHAPEL_WIN.count) {
      const x = dh - chapelMid(k), type = k + (side > 0 ? 1 : 0);
      let inside;
      if (type % 2) { const L = CHAPEL_WIN.lancet, b = Math.abs(x) - L.off;
        inside = Math.max(Math.min(L.half - Math.abs(b), yh - L.y0, L.ys + arch(b, L.half, L.y1 - L.ys) - yh), circle(x, yh - L.rose[0], L.rose[1])); }
      else { const B = CHAPEL_WIN.broad; inside = Math.min(B.half - Math.abs(x), yh - B.y0, B.ys + arch(x, B.half, B.y1 - B.ys) - yh); }
      const cover = smooth(-EDGE, EDGE, inside);
      // one standing in a chapel only has that chapel's window
      if (cover > 0 && (a <= LINE || Math.sign(u - M) !== side || Math.abs(d - chapelMid(k)) < 4.1) && open(t, k)) return { kind: 'chapel', side, cover, coloured: type % 3 !== 2 };
    }
  }
  // the round window high in each bay of the aisle, and the one of the nave above it
  for (const [kind, E, reach] of [['aisle', AISLE_EYE, LINE + .1], ['nave', NAVE_EYE, NAVE + .1]]) {
    t = to(E.out); if (t <= 0 || a > reach) continue;
    const dh = d + t * sd, b = Math.floor((dh - D0) / BAY); if (b < 0 || b > 5) continue;
    const cover = smooth(-EDGE, EDGE, circle(dh - bayMid(dh), y + t * sy - E.y, E.r));
    if (cover > 0 && open(t, null)) return { kind, side, cover, coloured: false };
  }
  return null;
}

// The direction to the sun in the frame of a building whose u axis points along (cu, cv) in the world (d: (cv, -cu))
export const toFrame = (s, cu, cv) => [s.x * cu + s.z * cv, s.y, s.x * cv - s.z * cu];

// ---- the same, per pixel. Returns the colour of the light and how much of it (a)
const f = v => Number(v).toFixed(4);
const { lancet: L, broad: B } = CHAPEL_WIN;
export const SUN_GLSL = `
float sunArch(float x, float half_, float rise) { float r = (half_*half_ + rise*rise)/(2.*half_), a = abs(x) + r - half_; return abs(x) >= half_ ? 0. : sqrt(max(0., r*r - a*a)); }
float sunChapel(float d) { return floor((d - ${f(D0)})/${f(CHAPEL_WIN.pitch)}); }
float sunMid(float k) { return ${f(D0 + CHAPEL_WIN.pitch / 2)} + ${f(CHAPEL_WIN.pitch)}*k; }
float sunBay(float d) { return ${f(D0 + BAY / 2)} + ${f(BAY)}*floor((d - ${f(D0)})/${f(BAY)}); }
bool sunOpen(vec3 p, vec3 s, float t, float side, float k) {
  for (int i = 0; i < 2; i++) { float q = i == 0 ? ${f(LINE)} : ${f(-LINE)}, tc = (${f(M)} + q - p.x)/s.x; if (tc <= 0. || tc >= t) continue;
    vec2 h = p.yz + tc*s.yz; float x = h.y - sunMid(k >= 0. && sign(q) == side ? k : sunChapel(h.y));
    if (abs(x) >= ${f(MOUTH)} || h.x >= ${f(H.chapel)} + sunArch(x, ${f(MOUTH)}, ${f(H.chapelTop - H.chapel)})) return false; }
  for (int i = 0; i < 2; i++) { float q = i == 0 ? ${f(NAVE)} : ${f(-NAVE)}, tc = (${f(M)} + q - p.x)/s.x; if (tc <= 0. || tc >= t) continue;
    vec2 h = p.yz + tc*s.yz; float x = h.y - sunBay(h.y);
    if (abs(x) >= ${f(ARCADE)} || h.x >= ${f(H.spring)} + sunArch(x, ${f(ARCADE)}, ${f(H.arcade - H.spring)})) return false; }
  return true;
}
// stained glass: panes of four colours between their leads
vec3 sunGlass(float x, float y) {
  vec2 c = vec2((x + 10.)/.68, y/1.25); float n = mod(floor(c.x) + 3.*floor(c.y), 4.);
  vec3 tint = n < .5 ? vec3(1., .30, .16) : n < 1.5 ? vec3(.24, .46, 1.) : n < 2.5 ? vec3(1., .72, .18) : vec3(.24, .90, .42);
  vec2 g = abs(fract(c) - .5); return mix(tint, vec3(1., .80, .55), .22)*(1. - .55*smoothstep(.40, .48, max(g.x, g.y)));
}
vec4 sunThrough(vec3 p, vec3 s) {
  if (abs(s.x) < ${f(MIN_SIDE)}) return vec4(0.);
  float side = sign(s.x), a = abs(p.x - ${f(M)});
  vec3 warm = vec3(1., .86, .60);
  float t = (${f(M)} + side*${f(CHAPEL_WIN.out)} - p.x)/s.x;
  if (t > 0.) {
    vec2 h = p.yz + t*s.yz; float k = sunChapel(h.y);
    if (k >= 0. && k < ${f(CHAPEL_WIN.count)}) {
      float x = h.y - sunMid(k), type = k + (side > 0. ? 1. : 0.), inside;
      if (mod(type, 2.) > .5) { float b = abs(x) - ${f(L.off)};
        inside = max(min(min(${f(L.half)} - abs(b), h.x - ${f(L.y0)}), ${f(L.ys)} + sunArch(b, ${f(L.half)}, ${f(L.y1 - L.ys)}) - h.x), ${f(L.rose[1])} - length(vec2(x, h.x - ${f(L.rose[0])}))); }
      else inside = min(min(${f(B.half)} - abs(x), h.x - ${f(B.y0)}), ${f(B.ys)} + sunArch(x, ${f(B.half)}, ${f(B.y1 - B.ys)}) - h.x);
      float cover = smoothstep(${f(-EDGE)}, ${f(EDGE)}, inside);
      if (cover > 0. && (a <= ${f(LINE)} || sign(p.x - ${f(M)}) != side || abs(p.z - sunMid(k)) < 4.1) && sunOpen(p, s, t, side, k))
        return vec4(mod(type, 3.) < 1.5 ? sunGlass(x, h.x) : warm, cover);
    }
  }
  for (int i = 0; i < 2; i++) {
    vec4 e = i == 0 ? vec4(${f(AISLE_EYE.out)}, ${f(AISLE_EYE.y)}, ${f(AISLE_EYE.r)}, ${f(LINE + .1)}) : vec4(${f(NAVE_EYE.out)}, ${f(NAVE_EYE.y)}, ${f(NAVE_EYE.r)}, ${f(NAVE + .1)});
    t = (${f(M)} + side*e.x - p.x)/s.x; if (t <= 0. || a > e.w) continue;
    vec2 h = p.yz + t*s.yz; float b = floor((h.y - ${f(D0)})/${f(BAY)}); if (b < 0. || b > 5.) continue;
    float cover = smoothstep(${f(-EDGE)}, ${f(EDGE)}, e.z - length(vec2(h.y - sunBay(h.y), h.x - e.y)));
    if (cover > 0. && sunOpen(p, s, t, side, -1.)) return vec4(warm, cover);
  }
  return vec4(0.);
}
`;
