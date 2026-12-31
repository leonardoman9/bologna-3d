// Material trial, per pixel: what the few vertices of a model cannot hold. One patch of the Lambert shader of the sampled
// vehicles: road dust with a ragged edge and splashes (different on every car), brake dust on the rims, tread on the tyres,
// grain on bare plastic and saddle, browned engine metal, heat colours on the exhaust, rusty chain, and a gloss (sun spot and
// a painted-in sky) that dirt and matte things do not have. No texture, no discard, no extra pass; the fine grain fades out
// by 25 m. Each vertex says what it is made of and where it sits on the model, in attribute `aFin`:
//
// All that a vertex adds is four bytes, `aFin`: (r, g, b, kind). On the paint r, g, b multiply the car's own colour
// (192 = as it is); on the rest they are the finished colour itself (square root of the linear one). Where the vertex sits
// on the model is read from its position (plus `uFinAt` for parts moved to their pivot; a wheel is about its axle).
import { FINISH_ON, roleOf, NEUTRAL } from './material-sample.js';

export const SEAM_DARK = .42;      // the gap strips wear the car's own paint, this much of it
export const KIND = { none: 0, paint: 1, plastic: 2, tread: 3, sidewall: 4, rim: 5, metal: 6, exhaust: 7, chrome: 8, chain: 9, saddle: 10, inside: 11, rubber: 12, seam: 13 };
export function kindOf(name, wheel, two) {
  const role = roleOf(name, wheel); if (!role || role === 'white') return 0;
  if (wheel) return role === 'tread' ? KIND.tread : role === 'tyre' ? KIND.sidewall : role === 'rubber' ? KIND.rubber : KIND.rim;
  if (role === 'paint') return KIND.paint;
  if (/^Exhaust/.test(name)) return KIND.exhaust;
  if (/^Chain/.test(name)) return KIND.chain;
  if (two && /^(Seat|Saddle)/.test(name)) return KIND.saddle;
  if (role === 'inside') return KIND.inside;
  if (role === 'metal') return KIND.metal;
  if (role === 'chrome') return KIND.chrome;
  return role === 'dark' ? KIND.none : role === 'unknown' ? KIND.paint : KIND.plastic;      // an unnamed part (a box, a coat, lettering): gloss and dust like paint, no grain
}
// writes aFin: `factor` = three bytes a vertex from the side file (or none), `base` = the linear colour they multiply,
// or null for the car's own paint
export function markFin(geometry, kind, factor, base, Attribute) {
  const n = geometry.attributes.position.count, a = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const f = factor ? factor[i * 3 + k] : NEUTRAL;
      a[i * 4 + k] = base ? Math.round(Math.sqrt(Math.min(1, Math.min(Math.max(base[k], .92), base[k] * f / NEUTRAL))) * 255) : f;
    }
    a[i * 4 + 3] = kind;
  }
  geometry.setAttribute('aFin', new Attribute(a, 4));
}

// How strong the dust is on a car of this colour: a quarter less on the medium and dark paints, where it stood out
const ONE = { value: 1 };
export const dustOn = c => { const t = Math.min(1, Math.max(0, (c.r * .2126 + c.g * .7152 + c.b * .0722 - .14) / .08)); return .75 + .25 * t * t * (3 - 2 * t); };
// For the measure: no noise on what is farther than this many metres (bologna.materialiRumore(10)); as built, all of it.
export const FINISH_NOISE = { value: 1e4 };
const FRAG = `#include <color_fragment>
float finGloss = 0., finMirror = .05;
#ifdef USE_COLOR
vec3 finMade = vFinCol*vFinCol/65025.;      // bodywork: the finished colour
#else
vec3 finMade = diffuseColor.rgb*vFinCol/192.;      // paint: a factor on the car's own
#endif
{ finD = length(vViewPosition); float kind = floor(vFin.x + .5), far = 1. - smoothstep(18., 25., length(vViewPosition));
  bool wheel = (kind > 2.5 && kind < 5.5) || kind == 12.;
  vec3 p = wheel ? vec3(0., vFin.y, vFin.z) : vec3(vFin.w, vFin.y, vFin.z), s = p + vec3(uFin.x, 0., uFin.y), c = finMade;
  float n1 = finV(s*9.), n2 = mix(.5, finV(s*31. + 4.), far), n3 = mix(.5, finV(s*95. + 9.), far), dirt = uFin.z;
  vec3 road = vec3(.21, .18, .135);
  if (kind > 12.5) c = finMade*mix(${SEAM_DARK.toFixed(2)}, 1., smoothstep(4., 10., length(vViewPosition)));      // the gaps fade into the paint
  if (kind == 1.) {                 // paint: panels a shade apart, the plastic of the bumpers duller
    float tall = uFin.w, bumper = step(uFinW.w - .27, abs(p.z))*step(p.y, .6*tall), hood = step(p.z, uFinW.x + .42)*step(.6*tall, p.y), door = step(uFinW.x + .42, p.z)*step(p.z, uFinW.y - .42)*step(p.y, 1.05*tall);
    c *= (1. - .24*bumper)*(1. + .09*door - .08*hood)*(1. + (finV(s*2.6) - .5)*.1 + (n3 - .5)*.05);
    finGloss = 1. - .7*bumper;
  } else if (kind == 2.) { c *= 1. + (.56*n3 - .28 + (n2 - .5)*.3)*(1. - .85*smoothstep(.04, .2, dot(c, vec3(.333)))); finGloss = .06;      // the grain of bare black plastic: on light trim it looked like granite
  } else if (kind == 3.) {          // tread: grooves round the tyre, dust on the ribs
    float turn = atan(p.y, p.z)*uFinW.z*17., groove = mix(.12, smoothstep(.3, .42, abs(fract(turn + .35*sin(uFinW.z*40.)) - .5)), far);
    c *= (1. - .75*groove)*(.75 + .5*n2); c = mix(c, road*.8, .3*dirt*n1);
  } else if (kind == 4.) {          // sidewall: black, one moulded ring and the dried splashes low on it
    float r = length(p.yz)/uFinW.z; c *= 1. + 2.2*(1. - smoothstep(.012, .03, abs(r - .82))); c = mix(c, road*.55, dirt*.55*smoothstep(.55, .8, n1)*smoothstep(.72, .95, r)); finGloss = .08;
  } else if (kind == 12.) {         // a tyre known only as dark rubber: grain and the dried splashes near the edge
    c *= .8 + .4*n3; c = mix(c, road*.55, dirt*.55*smoothstep(.55, .8, n1)*smoothstep(.6, .95, length(p.yz)/uFinW.z)); finGloss = .08;
  } else if (kind == 5.) {          // rim: brake dust in the hollows between hub and edge
    float r = length(p.yz)/uFinW.z, pads = smoothstep(.16, .3, r)*(1. - smoothstep(.56, .66, r)), d = dirt*smoothstep(.2, .75, pads*.75 + (n2 - .5)*.7 + (n1 - .5)*.5);
    c = mix(c, vec3(.075, .048, .03), d*.85); finGloss = .8*(1. - d); finMirror = .12;
  } else if (kind == 6.) {          // engine and frame metal: browned in patches
    float heat = smoothstep(.35, .75, finV(s*6.5) + (n2 - .5)*.3); c = mix(c, c*vec3(1.05, .68, .42) + vec3(.012, .005, 0.), heat)*(.82 + .36*n3); finGloss = .55*(1. - .6*heat);
  } else if (kind == 7.) {          // exhaust: straw, bronze, blue, from the heat
    float t = fract(p.z*1.7 + (n1 - .5)*.5); vec3 tint = t < .33 ? vec3(.2, .125, .045) : t < .66 ? vec3(.13, .06, .035) : vec3(.05, .065, .13);
    c = mix(c, tint, .8)*(.85 + .3*n3); finGloss = .8; finMirror = .1;
  } else if (kind == 8.) { c *= .93 + .14*n2; finGloss = 1.; finMirror = .2;
  } else if (kind == 9.) { c = mix(c*.35, vec3(.11, .045, .018), smoothstep(.55, .85, n2)); finGloss = .25;
  } else if (kind == 10.) { c *= .65 + .7*n3;
  }
  if (!wheel && kind > 0. && kind < 11.) {      // road dust: the sills, the bumpers, and thrown up behind the wheels
    float tall = uFin.w;      // thresholds in proportion to the height of the vehicle (two wheels sit lower)
    float low = smoothstep(.66*tall, .2*tall, p.y), spray = max(1. - smoothstep(.1, .42, abs(p.z - uFinW.x - uFinW.z - .12)), 1. - smoothstep(.1, .5, abs(p.z - uFinW.y - uFinW.z - .15)))*smoothstep(.9*tall, .35*tall, p.y);
    float w = max(low, spray*.85)*(.08 + 1.05*dirt), d = smoothstep(.12, 1.05, w + (n1 - .5)*.35 + (n2 - .5)*.22), spots = far*smoothstep(.74, .9, finV(s*130.))*smoothstep(.1, .6, w);
    d = clamp(d*.74 + spots*.22, 0., 1.)*(kind == 2. ? .65 : 1.)*uFinDust;      // less on bare plastic, which it would turn to stone
    c = mix(c, road*(.88 + .24*n3), d); finGloss *= 1. - d;
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, kind > 0. ? c : finMade, uFinOn); finGloss *= uFinOn; }`;
// the sun's spot and a made-up sky on what is glossy: both ask the light that arrived, so they die in shadow and at night
const SHINE = `#if NUM_DIR_LIGHTS > 0
if (finGloss > .01) {
  vec3 V = normalize(vViewPosition); float albedo = dot(diffuseColor.rgb, vec3(.333)) + .03;
  float sunlit = saturate(dot(reflectedLight.directDiffuse, vec3(.333))/albedo*2.), day = saturate(dot(reflectedLight.indirectDiffuse, vec3(.333))/albedo*.9 + sunlit*.5);
  float nh = saturate(dot(normal, normalize(directionalLights[0].direction + V)));
  outgoingLight += directionalLights[0].color*(pow(nh, 90.)*.24 + pow(nh, 12.)*.025)*finGloss*sunlit;
  vec3 R = transformDirectionByInverseViewMatrix(reflect(-V, normal), viewMatrix);
  vec3 sky = R.y > 0. ? mix(vec3(.72, .76, .8), vec3(.22, .4, .72), sqrt(R.y)) : mix(vec3(.2, .16, .12), vec3(.09, .08, .07), -R.y);
  sky *= 1. - .65*exp(-90.*(R.y - .03)*(R.y - .03));
  float mirror = finMirror*.55 + .24*pow(1. - saturate(dot(normal, V)), 3.);
  outgoingLight = mix(outgoingLight, sky*day, mirror*finGloss);
}
#endif
#include <opaque_fragment>`;

// a cheap unevenness in [about 0, 1], no texture
const NOISE = `float finN(vec3 q){ return .5 + .62*sin(q.x + 1.9*sin(q.z*.63 + 1.))*sin(q.y*1.13 + 1.7*sin(q.x*.71))*sin(q.z*.97 + 1.6*sin(q.y*.83 + 2.)) + .12*sin(q.x*2.3 - q.y*1.7 + q.z*2.9); }`;
// `car` = { uFin: (seed x, seed z, how dirty 0..1, height/1.45), uFinAt: pivot of the part, uFinW: (front axle z, rear axle z, wheel radius, half length) }
export function finishShader(m, car) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r);
    s.uniforms.uFin = car.uFin; s.uniforms.uFinW = car.uFinW; s.uniforms.uFinAt = car.uFinAt; s.uniforms.uFinOn = FINISH_ON; s.uniforms.uFinFar = FINISH_NOISE; s.uniforms.uFinDust = car.uFinDust || ONE;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFin; varying vec4 vFin; varying vec3 vFinCol; uniform float uFinOn; uniform vec3 uFinAt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ bool turns = (aFin.w > 2.5 && aFin.w < 5.5) || aFin.w == 12.; vec3 q = turns ? position : position + uFinAt; vFin = vec4(aFin.w, q.y, q.z, q.x); vFinCol = aFin.rgb; }
if (aFin.w > 12.5) transformed *= uFinOn;`);      // the seam strips fold away with the switch off
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vFin; varying vec3 vFinCol; uniform vec4 uFin, uFinW; uniform float uFinOn, uFinFar, uFinDust;
${NOISE}
float finD = 0.;
float finV(vec3 q){ if (finD > uFinFar) return .5; return finN(q); }`)
      .replace('#include <color_fragment>', FRAG).replace('#include <opaque_fragment>', SHINE);
  };
  m.customProgramCacheKey = () => 'finish';
  return m;
}

// The revolver: one picture for the whole of it, and a light one, so steel and wood are given here. The geometry comes back
// with one vertex per corner and: aFin = (grip 0/1, 0, y, z); aEdge / aPit = metres to the triangle's sharp edges that stick
// out / go in (the usual barycentric trick: exact thin lines, whatever the size of the triangle). `matrix` to model space.
export function markGun(source, matrix, Attribute) {
  const geometry = source.index ? source.toNonIndexed() : source, p = geometry.attributes.position, n = p.count, e = matrix.elements;
  const pos = Array.from({ length: n }, (_, i) => { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; });
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const keys = pos.map(q => q.map(v => Math.round(v * 4000)).join()), edges = new Map(), faces = [];
  for (let t = 0; t < n; t += 3) {
    const c = cross(sub(pos[t + 1], pos[t]), sub(pos[t + 2], pos[t])), l = Math.hypot(...c) || 1e-12; faces.push({ n: c.map(v => v / l), area: l });
    for (let j = 0; j < 3; j++) { const k = [keys[t + (j + 1) % 3], keys[t + (j + 2) % 3]].sort().join('|'); (edges.get(k) || edges.set(k, []).get(k)).push([t, j]); }
  }
  const out = new Float32Array(n * 3).fill(1), pit = new Float32Array(n * 3).fill(1), fin = new Float32Array(n * 4);
  for (const uses of edges.values()) {
    if (uses.length !== 2) continue;
    const [[t, j], [u, k]] = uses; if (dot(faces[t / 3].n, faces[u / 3].n) > .78) continue;      // under ~39 degrees it is a curve, not an edge
    const into = dot(sub(pos[u + k], pos[t + (j + 1) % 3]), faces[t / 3].n) > 0, to = into ? pit : out;
    for (const [v, o] of uses) {
      const a = pos[v + (o + 1) % 3], h = faces[v / 3].area / (Math.hypot(...sub(pos[v + (o + 2) % 3], a)) || 1e-12);
      for (let c = 0; c < 3; c++) to[(v + c) * 3 + o] = c === o ? h : 0;
    }
  }
  for (let i = 0; i < n; i++) { const [, y, z] = pos[i]; fin.set([y < -.012 - Math.max(0, .02 - z) * .8 && z > -.012 ? 1 : 0, 0, y, z], i * 4); }
  geometry.setAttribute('aFin', new Attribute(fin, 4)); geometry.setAttribute('aEdge', new Attribute(out, 3)); geometry.setAttribute('aPit', new Attribute(pit, 3));
  return geometry;
}
const GUN = `#include <color_fragment>
float finGloss = 0., finMirror = .1;
{ float grip = smoothstep(.4, .6, vFin.x), edge = 1. - smoothstep(.0005, .0019, min(vEdge.x, min(vEdge.y, vEdge.z))), groove = 1. - smoothstep(.0006, .0022, min(vPit.x, min(vPit.y, vPit.z))), lum = dot(diffuseColor.rgb, vec3(.333)); vec2 p = vFin.zw;
  vec3 s = vec3(p.x, p.y, p.x*.7 + p.y*.4);
  vec3 steel = mix(vec3(.012, .015, .022), vec3(.07, .072, .082), smoothstep(.05, .75, lum))*(1. - .65*groove);
  steel *= .8 + .4*finN(s*230.);                                           // the uneven bluing
  float worn = edge*smoothstep(.3, .8, finN(s*120. + 3.));
  steel = mix(steel, vec3(.42, .4, .37), worn*.85);
  float line = sin(p.x*780. + p.y*210. + 4.*sin(p.y*130. + p.x*45.) + 5.*finN(s*38.));
  vec3 wood = mix(vec3(.045, .016, .006), vec3(.22, .095, .03), .55 + .28*line)*(.75 + .5*finN(s*75.))*clamp(lum*2.4, .55, 1.2)*(1. - .5*groove) + edge*vec3(.06, .03, .012);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(steel, wood, grip), uFinOn);
  totalEmissiveRadiance += vec3(.026, .024, .022)*edge*(1. - .7*grip)*uFinOn;      // a thread of light on the edges, so that it shows at night
  finGloss = mix(.9 + .3*worn, .3, grip)*uFinOn; finMirror = mix(.14, .05, grip); }`;
export function gunShader(m) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r); s.uniforms.uFinOn = FINISH_ON;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFin; attribute vec3 aEdge, aPit; varying vec4 vFin; varying vec3 vEdge, vPit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin = aFin; vEdge = aEdge; vPit = aPit;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vFin; varying vec3 vEdge, vPit; uniform float uFinOn;\n${NOISE}`).replace('#include <color_fragment>', GUN).replace('#include <opaque_fragment>', SHINE);
  };
  m.customProgramCacheKey = () => 'finish-gun';
  return m;
}

// Panel gaps: a thin strip along the painted edges that really are a gap, that is facing out of the car and with a second
// lip running alongside within 2 cm; runs shorter than 30 cm are dropped. Better to miss a true gap than to draw a false one.
// Returns a plain description { position, normal } or null. `geometries` are the painted ones, in the car's axes.
export function seamStrips(geometries, width = .003, lift = .002, roof = 0, shortest = .3) {
  if (!roof) { let top = 0; for (const g of geometries) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i)); } roof = top * .9; }
  const key = (p, i) => Math.round(p.getX(i) * 700) + ',' + Math.round(p.getY(i) * 700) + ',' + Math.round(p.getZ(i) * 700), edges = new Map();
  for (const g of geometries) {
    const p = g.attributes.position, I = g.index.array;
    for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = I[t + k], b = I[t + (k + 1) % 3], ka = key(p, a), kb = key(p, b); if (ka === kb) continue;
      const id = ka < kb ? ka + '|' + kb : kb + '|' + ka, e = edges.get(id);
      if (e) e.n++; else edges.set(id, { n: 1, p, nor: g.attributes.normal, a, b, c: I[t + (k + 2) % 3], ends: [ka, kb] });
    }
  }
  const at = (p, i) => [p.getX(i), p.getY(i), p.getZ(i)], free = [];
  for (const e of edges.values()) {
    if (e.n !== 1) continue;
    const A = at(e.p, e.a), B = at(e.p, e.b), N = [0, 1, 2].map(k => e.nor.getComponent(e.a, k) + e.nor.getComponent(e.b, k)), l = Math.hypot(...N) || 1; N.forEach((v, k) => N[k] = v / l);
    const d = B.map((v, k) => v - A[k]), len = Math.hypot(...d); if (len < 1e-4) continue;
    free.push({ A, B, C: at(e.p, e.c), N, len, dir: d.map(v => v / len), mid: A.map((v, k) => (v + B[k]) / 2), ends: e.ends });
  }
  const far = .02, cell = v => Math.floor(v / .1), grid = new Map();
  for (const e of free) for (let x = cell(Math.min(e.A[0], e.B[0]) - far); x <= cell(Math.max(e.A[0], e.B[0]) + far); x++) for (let y = cell(Math.min(e.A[1], e.B[1]) - far); y <= cell(Math.max(e.A[1], e.B[1]) + far); y++) for (let z = cell(Math.min(e.A[2], e.B[2]) - far); z <= cell(Math.max(e.A[2], e.B[2]) + far); z++) { const k = x + ',' + y + ',' + z; (grid.get(k) || grid.set(k, []).get(k)).push(e); }
  const lip = e => (grid.get(e.mid.map(cell).join()) || []).some(o => {
    if (o === e || o.ends.some(k => e.ends.includes(k)) || Math.abs(o.dir[0] * e.dir[0] + o.dir[1] * e.dir[1] + o.dir[2] * e.dir[2]) < .85) return false;
    const t = Math.max(0, Math.min(o.len, o.dir[0] * (e.mid[0] - o.A[0]) + o.dir[1] * (e.mid[1] - o.A[1]) + o.dir[2] * (e.mid[2] - o.A[2])));
    const gap = e.mid.map((v, k) => v - o.A[k] - o.dir[k] * t), along = gap[0] * e.dir[0] + gap[1] * e.dir[1] + gap[2] * e.dir[2], off = Math.hypot(...gap);
    return off > .0012 && off < far && Math.abs(along) < off * .6;
  });
  // facing out: away from the car's own middle line (its ends look along z, its flanks along x)
  const kept = free.filter(e => e.mid[1] < roof && e.N[0] * e.mid[0] + e.N[1] * (e.mid[1] - roof * .58) + e.N[2] * e.mid[2] * .35 > .08 && lip(e));
  // only runs long enough to be a gap
  const run = new Map(), find = x => { while (run.get(x) !== x) { run.set(x, run.get(run.get(x))); x = run.get(x); } return x; }, long = new Map();
  for (const e of kept) for (const k of e.ends) if (!run.has(k)) run.set(k, k);
  for (const e of kept) run.set(find(e.ends[0]), find(e.ends[1]));
  for (const e of kept) long.set(find(e.ends[0]), (long.get(find(e.ends[0])) || 0) + e.len);
  const position = [], normal = [];
  for (const { A, B, C, N, ends } of kept) {
    if (long.get(find(ends[0])) < shortest) continue;
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    let side = [N[1] * d[2] - N[2] * d[1], N[2] * d[0] - N[0] * d[2], N[0] * d[1] - N[1] * d[0]];
    const sl = Math.hypot(...side) || 1, into = side.reduce((s, v, k) => s + v * (C[k] - A[k]), 0) < 0 ? -1 : 1; side = side.map(v => v / sl * into * width);
    const q = [A, B, B.map((v, k) => v + side[k]), A.map((v, k) => v + side[k])].map(v => v.map((x, k) => x + N[k] * lift));
    // wound to face outwards, whichever way the strip went in
    const order = into > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of order) { position.push(...q[i]); normal.push(...N); }
  }
  return position.length ? { position, normal } : null;
}
