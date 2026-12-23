// Sculptures of the Montagnola, modelled after photographs with smooth tubes and lumps: the marble group of the Pincio fountain (Diego Sarti),
// the lions and sirens round the basin (Diego Sarti, 1888), the turtles, the Popolano (Pasquale Rizzoli). All in the frame of a Kit, metres.
import { col, MARBLE, METAL, STONE, PLASTER, CARVED, C } from './places-kit.js';
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(q => q/l); }, cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
// A smooth limb through the points [x, y, z, radius]; flat < 1 squeezes it along the second axis. Ends are closed and rounded
export function tube(K, pts, kind, c, { n = 8, seg = 3, flat = 1, round = true } = {}) {
  if (K.far) { n = 4; seg = 1; } c = col(c); const P = [], m = pts.length, at = i => pts[Math.max(0, Math.min(m-1, i))];
  for (let i = 0; i < m-1; i++) for (let k = 0; k < seg; k++) { const t = k/seg, [a, b, d, e] = [at(i-1), at(i), at(i+1), at(i+2)]; P.push(b.map((v, j) => .5*(2*v + (d[j]-a[j])*t + (2*a[j]-5*v+4*d[j]-e[j])*t*t + (3*v-a[j]-3*d[j]+e[j])*t*t*t))); } P.push(pts[m-1].slice());
  if (round) { const a = P[0], b = P.at(-1), A = unit(sub(a, P[1])), B = unit(sub(b, P.at(-2))); P.unshift([a[0]+A[0]*a[3]*.75, a[1]+A[1]*a[3]*.75, a[2]+A[2]*a[3]*.75, a[3]*.45], ); P.unshift([a[0]+A[0]*a[3]*.95, a[1]+A[1]*a[3]*.95, a[2]+A[2]*a[3]*.95, .001]); P.push([b[0]+B[0]*b[3]*.75, b[1]+B[1]*b[3]*.75, b[2]+B[2]*b[3]*.75, b[3]*.45], [b[0]+B[0]*b[3]*.95, b[1]+B[1]*b[3]*.95, b[2]+B[2]*b[3]*.95, .001]); }
  let X = null; const base = K.pos.length/3; let run = 0;
  P.forEach((p, i) => { const T = unit(sub(P[Math.min(P.length-1, i+1)], P[Math.max(0, i-1)])); X = X ? unit(sub(X, T.map(q => q*(X[0]*T[0]+X[1]*T[1]+X[2]*T[2])))) : unit(cross(Math.abs(T[1]) > .9 ? [1,0,0] : [0,1,0], T)); const Y = cross(T, X), r = Math.max(.0008, p[3]), nx = P[Math.min(P.length-1, i+1)], pv = P[Math.max(0, i-1)], sl = -(nx[3]-pv[3])/(Math.hypot(...sub(nx, pv).slice(0, 3))||1); if (i) run += Math.hypot(...sub(p, P[i-1]).slice(0, 3));
    for (let j = 0; j <= n; j++) { const a = j/n*Math.PI*2, cs = Math.cos(a), sn = Math.sin(a), N = unit([0,1,2].map(q => X[q]*cs + Y[q]*sn/flat + T[q]*sl)); K.v([p[0]+(X[0]*cs+Y[0]*sn*flat)*r, p[1]+(X[1]*cs+Y[1]*sn*flat)*r, p[2]+(X[2]*cs+Y[2]*sn*flat)*r], N, c, a*r, p[1], [0, kind, .5, 1]); } });
  for (let i = 0; i < P.length-1; i++) for (let j = 0; j < n; j++) { const a = base+i*(n+1)+j, b = a+n+1; K.idx.push(a, b, a+1, a+1, b, b+1); }
}
export function lump(K, x, y, z, rx, ry, rz, kind, c, { n = 9, m = 6, rough = 0, seed = 1 } = {}) {      // an ellipsoid, or a rounded rock when rough > 0
  if (K.far) { n = 5; m = 3; } c = col(c); const base = K.pos.length/3, h = (i, j) => rough ? 1 + rough*((Math.abs(Math.sin((i%n)*12.99+j*78.23+seed*37.7)*43758.5)%1)-.5) : 1;
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i/n*6.28319, b = (j/m-.5)*Math.PI, k = h(i, j) , d = [Math.cos(b)*Math.cos(a), Math.sin(b), Math.cos(b)*Math.sin(a)]; K.v([x+d[0]*rx*k, y+d[1]*ry*k, z+d[2]*rz*k], unit([d[0]/rx, d[1]/ry, d[2]/rz]), c, a*rx, y+d[1]*ry, [0, kind, .5, 1]); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = base+j*(n+1)+i, b = a+n+1; K.idx.push(a, b, a+1, a+1, b, b+1); }
}
// A body from its joints: hip, chest, neck, head and for both sides [shoulder, elbow, hand] and [hip, knee, foot]; s = size of a standing person
export function body(K, J, s, kind, c, { female = false, legs = true } = {}) {
  const o = { n: 9 }, r = q => q*s, [hx, hy, hz] = J.hip, [cx, cy, cz] = J.chest, mid = [(hx+cx)/2, (hy+cy)/2, (hz+cz)/2]; tube(K, [[hx,hy,hz,r(.088)], [...mid, r(female ? .066 : .078)], [cx,cy,cz,r(.098)], [...J.neck.map((v, i) => v*.75+J.chest[i]*.25), r(.062)]], kind, c, { n: 11, flat: .78 });
  tube(K, [[...J.neck.map((v, i) => v*.8+J.chest[i]*.2), r(.042)], [...J.head.map((v, i) => v*.6+J.neck[i]*.4), r(.036)]], kind, c, o); lump(K, ...J.head, r(.058), r(.075), r(.064), kind, c, { n: 10, m: 7 }); if (female) { lump(K, J.head[0]+r(.03), J.head[1]+r(.02), J.head[2]-r(.03), r(.07), r(.075), r(.07), kind, c); const f = unit(cross(sub(J.arms[1][0], J.arms[0][0]), sub(J.neck, J.hip))); for (const q of [0, 1]) { const a = J.arms[q][0]; lump(K, cx+(a[0]-cx)*.45+f[0]*r(.07), cy+(a[1]-cy)*.2+f[1]*r(.07), cz+(a[2]-cz)*.45+f[2]*r(.07), r(.04), r(.04), r(.04), kind, c); } } else lump(K, J.head[0], J.head[1]+r(.025), J.head[2]-r(.008), r(.064), r(.062), r(.068), kind, col(c, .85), { rough: .12 });
  for (const [a, b, d] of J.arms) { tube(K, [[...a, r(.042)], [...b, r(.031)], [...d, r(.022)]], kind, c, { n: 7, seg: 2 }); lump(K, ...d, r(.028), r(.028), r(.028), kind, c, { n: 6, m: 4 }); }
  if (legs) for (const [a, b, d, e] of J.legs) { tube(K, [[...a, r(.07)], [...a.map((v, i) => (v+b[i])/2), r(.062)], [...b, r(.044)], [...b.map((v, i) => v*.6+d[i]*.4), r(.045)], [...d, r(.026)]], kind, c, { n: 8, seg: 2 }); if (e) tube(K, [[...d, r(.03)], [...e, r(.02)]], kind, c, { n: 6, seg: 1 }); }
}
const curl = (x, y, z, r0, r1, turns, rad0, rad1, a0 = 0, flip = 1, lean = 0) => Array.from({ length: Math.ceil(turns*7)+1 }, (_, i, ) => { const t = i/Math.ceil(turns*7), a = a0 + flip*t*turns*6.2832, r = r0+(r1-r0)*t; return [x+Math.cos(a)*r, y+Math.sin(a)*r, z+lean*t, rad0+(rad1-rad0)*t]; });

// Sea horse, fainted nymph and octopus: 3.8 m wide, 3.5 m tall, u to the right, w towards the viewer
export function nymphGroup(K) {
  const c = '#e9e7e0', k = MARBLE, T = (p, o) => tube(K, p, k, c, o), L = (x, y, z, a, b, d, o) => lump(K, x, y, z, a, b, d, k, c, o);
  for (const [x, y, z, a, b, d, s] of [[-1.35,.25,.1,.62,.42,.5,1],[-.6,.3,.45,.7,.45,.5,2],[.25,.3,.5,.75,.45,.5,3],[1.1,.28,.3,.72,.42,.52,4],[1.6,.2,0,.4,.4,.4,5],[0,.45,-.1,1.4,.6,.5,6],[-1.7,.15,.2,.35,.3,.35,7]]) L(x, y, z, a, b, d, { rough: .3, seed: s, n: 11 });
  // the horse rears out of the waves, its neck arched, forelegs beating to the left
  T([[.75,.55,-.1,.42],[.35,1.05,.0,.5],[-.05,1.55,.12,.49],[-.42,2.0,.22,.4],[-.5,2.45,.2,.29],[-.32,2.85,.2,.21],[-.12,3.05,.25,.17]], { n: 12 });
  T([[-.1,3.1,.26,.17],[-.2,2.98,.46,.14],[-.31,2.78,.62,.095],[-.35,2.68,.67,.085]], { n: 9 }); for (const s of [-1, 1]) { T([[-.07+s*.07,3.18,.2,.045],[-.06+s*.1,3.38,.18,.012]], { n: 5, seg: 1 }); }
  for (let i = 0; i < 8; i++) { const t = i/7; T([[-.08-.18*t,3.2-.95*t,.05,.06],[.1-.1*t,3.12-.98*t,-.02,.05],[.24-.1*t,2.86-.95*t,.08,.015]], { n: 5, seg: 2 }); }
  T([[-.45,1.95,.38,.19],[-.95,2.12,.5,.13],[-1.28,2.2,.55,.095],[-1.38,1.92,.6,.065],[-1.24,1.66,.62,.055],[-1.2,1.58,.68,.08]]); T([[-.35,1.6,.5,.18],[-.85,1.55,.72,.12],[-1.12,1.55,.78,.09],[-1.12,1.22,.78,.06],[-1.0,1.02,.74,.055],[-1.0,.95,.8,.08]]);
  // the nymph hangs along its flank, one arm over the neck, the head fallen back
  body(K, { hip: [.55,1.28,.62], chest: [.38,1.92,.58], neck: [.42,2.22,.5], head: [.58,2.4,.46], arms: [[[.18,2.1,.62],[-.08,2.5,.6],[-.3,2.72,.4]], [[.6,2.08,.58],[.92,1.95,.72],[1.05,1.62,.8]]], legs: [[[.42,1.2,.66],[.05,.92,.98],[-.18,.5,.95],[-.32,.42,1.0]], [[.66,1.18,.68],[.52,.78,1.06],[.32,.36,1.08],[.2,.28,1.12]]] }, 2.15, k, c, { female: true });
  T([[.72,1.25,.5,.1],[1.1,1.5,.45,.12],[1.4,2.0,.3,.1],[1.55,2.2,.2,.04]], { flat: .4 }); T([[.8,1.7,.4,.1],[1.25,2.0,.3,.13],[1.65,2.05,.2,.05]], { flat: .4 });
  // the octopus wraps them from below right
  L(1.15,.95,.55,.42,.5,.4); L(1.02,1.02,.92,.09,.09,.06); L(1.28,1.02,.9,.09,.09,.06);
  T([[1.35,.85,.6,.17],[1.65,1.2,.5,.14],[1.75,1.6,.42,.11],[1.58,1.82,.45,.085],[1.4,1.66,.5,.07],[1.48,1.5,.52,.05],[1.58,1.56,.52,.03]]); T([[.95,.7,.75,.17],[.5,.62,1.15,.15],[.05,.72,1.2,.12],[-.28,.98,1.12,.09],[-.12,1.18,1.0,.07],[.05,1.08,1.05,.045]]);
  T([[1.2,.6,.8,.17],[1.0,.35,1.15,.14],[.6,.25,1.3,.11],[.3,.4,1.35,.08],[.42,.58,1.32,.05]]); T([[1.45,.7,.65,.15],[1.75,.5,.7,.12],[1.9,.7,.65,.09],[1.78,.88,.65,.06],[1.68,.78,.66,.035]]); T([[.9,1.1,.6,.13],[.62,1.45,.86,.1],[.3,1.5,.9,.08],[.12,1.35,.88,.04]]); T([[-.6,.6,.75,.12],[-1.0,.72,.9,.13],[-1.35,.55,.85,.1],[-1.5,.75,.75,.07],[-1.35,.88,.75,.035]]);
}
// Beasts of the basin. pose 'prey': a lion over a dead horse; 'snake': a lion fighting a great snake
export function lion(K, pose, c = '#b7ab93') {
  const k = PLASTER, T = (p, o) => tube(K, p, k, c, o), L = (x, y, z, a, b, d, o) => lump(K, x, y, z, a, b, d, k, c, o), up = pose === 'prey';
  if (up) { T([[-1.15,.72,0,.3],[-.7,.85,0,.33],[-.1,1.0,0,.34],[.4,1.25,0,.38],[.62,1.55,0,.3]], { n: 12 }); L(.55,1.62,0,.42,.5,.44, { rough: .22, n: 12 }); L(.8,1.88,0,.24,.25,.22); L(1.0,1.8,0,.15,.12,.14); for (const s of [-1, 1]) { L(.72,2.1,s*.17,.06,.07,.05); T([[.5,1.15,s*.24,.17],[.72,.75,s*.3,.12],[.85,.42,s*.3,.1],[1.0,.36,s*.3,.11]]); T([[-1.1,.7,s*.2,.24],[-.78,.42,s*.36,.17],[-1.1,.2,s*.38,.1],[-.8,.1,s*.4,.09]]); }
    T([[-1.35,.8,0,.09],[-1.75,1.0,.05,.06],[-2.0,1.35,.1,.05],[-2.12,1.6,.1,.08]], { n: 6 });
    T([[-1.1,.18,.35,.2],[-.4,.28,.4,.3],[.4,.28,.4,.32],[.95,.25,.35,.24],[1.45,.2,.45,.17],[1.75,.12,.6,.12]], { n: 10 }); for (const [x, a] of [[-.7,.6],[-.2,.8],[.7,.7]]) T([[x,.25,.6,.1],[x+.2,.18,.85+a*.2,.07],[x+.5,.08,.9+a*.2,.05]], { n: 6 }); }
  else { T([[-1.35,.45,.05,.3],[-.8,.62,0,.34],[-.1,.88,-.05,.36],[.4,1.15,0,.38],[.68,1.32,.12,.32]], { n: 12 }); L(.68,1.32,.1,.42,.42,.42, { rough: .25, n: 12 }); L(.98,1.22,.24,.23,.21,.21); L(1.16,1.1,.3,.13,.09,.12); L(1.12,.93,.29,.12,.05,.1); for (const s of [-1, 1]) { L(.85,1.45,.2+s*.17,.06,.07,.05); T([[.5,.95,s*.28,.17],[.9,.62,s*.38,.12],[1.2,.35,s*.3,.1],[1.42,.34,s*.24,.11]]); T([[-1.2,.45,s*.2,.25],[-.75,.3,s*.42,.17],[-1.2,.16,s*.5,.1],[-1.5,.1,s*.5,.1]]); }
    T([[-1.6,.45,0,.09],[-2.0,.62,.05,.06],[-2.25,.95,.1,.05],[-2.3,1.15,.1,.08]], { n: 6 }); T([[-.9,.12,.6,.09],[-.3,.14,.72,.12],[.3,.2,.6,.13],[.7,.45,.55,.13],[.95,.8,.45,.13],[.75,1.05,.5,.12],[.45,.85,.6,.12],[.55,.4,.75,.12],[1.0,.18,.7,.11],[1.5,.16,.55,.1],[1.8,.35,.4,.09],[1.7,.6,.3,.08],[1.5,.72,.28,.1]], { n: 8 }); L(1.42,.76,.28,.15,.08,.1); }
}
// Siren or triton with two fish tails, on a rock; man: a merman with a fish on his shoulder
export function siren(K, man, c = '#b3a990') {
  const k = PLASTER, T = (p, o) => tube(K, p, k, c, o); lump(K, 0, .55, 0, .95, .9, .8, PLASTER, '#a39c86', { rough: .22, n: 11, seed: man ? 3 : 8 }); lump(K, .1, .15, .1, 1.2, .5, 1.0, PLASTER, '#968f7b', { rough: .25, n: 11, seed: 5 });
  body(K, { hip: [0,1.42,.05], chest: [.02,1.98,.02], neck: [.02,2.28,.02], head: [.05,2.46,.05], arms: man ? [[[-.26,2.14,.02],[-.5,2.42,.05],[-.32,2.78,.02]], [[.3,2.14,.02],[.52,1.8,.16],[.4,1.5,.3]]] : [[[-.24,2.12,.02],[-.55,1.95,.05],[-.72,1.62,.1]], [[.28,2.12,.02],[.5,2.45,.02],[.42,2.85,.02]]], legs: [] }, 1.95, k, c, { female: !man, legs: false });
  for (const s of [-1, 1]) { T([[s*.12,1.4,.08,.2],[s*.45,1.22,.4,.19],[s*.85,.95,.42,.16],[s*1.15,1.1,.25,.12],[s*1.2,1.45,.12,.085],[s*1.02,1.62,.1,.06]]); for (const q of [-1, 1]) T([[s*1.03,1.6,.1,.05],[s*(1.0+q*.16),1.8,.1+q*.05,.07],[s*(1.0+q*.26),1.95,.1+q*.08,.015]], { n: 5, flat: .4 }); }
  if (man) T([[-.34,2.6,.0,.05],[-.34,2.86,.0,.13],[-.3,3.15,-.02,.1],[-.24,3.4,-.05,.03]]); else { T([[.42,2.78,.02,.05],[.44,3.0,.02,.09],[.5,3.2,.0,.13]]); lump(K, .5, 3.24, 0, .15, .05, .12, k, c); }
}
export function turtle(K, s = 1, c = '#b9ac93') {
  const q = v => v*s; lump(K, 0, q(.24), 0, q(.62), q(.36), q(.5), CARVED, c, { n: 12, m: 7 }); lump(K, 0, q(.16), 0, q(.68), q(.09), q(.55), PLASTER, c, { n: 12, m: 4 });
  tube(K, [[q(.55),q(.22),0,q(.11)],[q(.8),q(.32),0,q(.1)],[q(.98),q(.36),0,q(.09)]], PLASTER, c, { n: 7 }); tube(K, [[q(-.6),q(.14),0,q(.05)],[q(-.8),q(.06),0,q(.02)]], PLASTER, c, { n: 5, seg: 1 }); for (const a of [-1, 1]) for (const b of [-1, 1]) tube(K, [[q(a*.36),q(.16),q(b*.38),q(.11)],[q(a*.6),q(.1),q(b*.62),q(.1)],[q(a*.72),q(.04),q(b*.66),q(.09)]], PLASTER, c, { n: 6, seg: 2 });
}
// The Popolano: bare-chested, the captured flag raised in his right hand, over the fallen soldier and the broken gun; y = 0 is the top of the pedestal
export function popolano(K) {
  const c = '#5d7566', k = METAL, s = 2.7, T = (p, o) => tube(K, p, k, c, o), L = (x, y, z, a, b, d, o) => lump(K, x, y, z, a, b, d, k, c, o);
  for (const [x, z, r, q] of [[-.8,.1,.75,1],[.1,.25,.8,2],[.9,0,.72,3],[0,-.4,.9,4]]) L(x, .2, z, r, .38, .6, { rough: .3, seed: q });
  body(K, { hip: [0,1.95,0], chest: [-.05,2.68,.06], neck: [-.06,3.08,.04], head: [-.12,3.33,.1], arms: [[[.3,2.95,.04],[.74,3.28,.1],[.98,3.86,.1]], [[-.36,2.9,.06],[-.56,2.46,.26],[.02,2.6,.44]]], legs: [[[-.14,1.88,.02],[-.42,1.25,.22],[-.5,.6,.12],[-.52,.5,.38]], [[.16,1.88,0],[.34,1.2,.05],[.5,.55,-.12],[.54,.46,.1]]] }, s, k, c);
  T([[-.24,1.98,.05,.24],[0,1.86,.04,.27],[.24,1.98,.02,.23]], { flat: .8 }); T([[.1,1.95,.2,.12],[.26,1.6,.24,.13],[.2,1.3,.2,.05]], { flat: .5 });
  for (const [a, b, d] of [[[-.14,1.95,.02],[-.42,1.25,.22],[-.5,.62,.12]], [[.16,1.95,0],[.34,1.2,.05],[.5,.57,-.12]]]) T([[...a,.24],[...a.map((v, i) => (v+b[i])/2),.225],[...b,.18],[...b.map((v, i) => v*.5+d[i]*.5),.19],[...d,.15]], { n: 10 });
  T([[-.3,2.1,.12,.07],[0,1.98,.3,.09],[.3,2.08,.16,.08]], { n: 6 }); T([[.24,2.02,.2,.1],[.36,1.6,.24,.13],[.3,1.2,.2,.1],[.34,1.0,.18,.03]], { flat: .4 });
  // the furled flag with its pole, held over his head
  T([[2.0,3.55,.1,.025],[1.0,4.0,.1,.035],[.3,4.55,.08,.03],[-.05,4.85,.06,.02]], { n: 6 }); for (const [o, h, r, w] of [[0,0,.17,0],[.1,-.2,.15,.12],[-.06,-.34,.13,-.1]]) T([[1.72+o,3.7+h,.1+w,.06],[1.36+o,3.9+h*1.1,.14+w,r],[1.0+o,4.08+h*1.5,.06+w,r*1.2],[.66+o*.6,4.4+h,.1+w,r],[.34,4.62+h*.5,.06,.1]], { flat: .6, n: 7 });
  T([[1.2,3.8,.2,.1],[1.28,3.45,.24,.15],[1.12,3.12,.2,.04]], { flat: .5 }); T([[.95,4.0,-.05,.12],[.86,3.62,-.08,.15],[.98,3.3,-.05,.04]], { flat: .5 });
  // the fallen soldier, his cape and shako
  body(K, { hip: [-.75,.72,.45], chest: [-1.2,.78,.35], neck: [-1.42,.72,.35], head: [-1.6,.6,.42], arms: [[[-1.25,.9,.55],[-1.05,.55,.85],[-1.2,.25,.95]], [[-1.28,.8,.1],[-1.6,.5,-.05],[-1.85,.3,.05]]], legs: [[[-.65,.72,.55],[-.1,.85,.75],[.2,.45,.85],[.36,.4,.95]], [[-.68,.7,.35],[-.05,.62,.5],[.35,.35,.6],[.5,.35,.7]]] }, 1.75, k, c);
  // gun carriage: broken wheel and barrel
  for (const [x, z, q] of [[1.05,.35,.4],[1.0,-.45,.2]]) { const R = .62, w = Array.from({ length: 17 }, (_, i) => { const a = i/16*6.2832; return [x+Math.cos(a)*R*Math.cos(q), .72+Math.sin(a)*R, z+Math.cos(a)*R*Math.sin(q), .06]; }); tube(K, w, k, c, { n: 6, seg: 1, round: false }); for (let i = 0; i < 8; i++) K.rod([x,.72,z], w[i*2].slice(0, 3), .045, .035, k, c, 5); L(x, .72, z, .12, .12, .12); } K.rod([.15,.8,-.1], [1.85,1.05,-.05], .17, .12, k, c, 10); K.rod([1.05,.72,.35], [1.0,.72,-.45], .06, .06, k, c, 6);
  for (const [x, y, z, r, q] of [[1.3,.55,.3,.42,5],[1.15,.75,-.35,.4,6],[-1.25,.35,-.3,.46,7],[-1.35,.25,.75,.34,8]]) L(x, y, z, r, r*.85, r, { rough: .45, seed: q, n: 11, m: 8 }); T([[.75,.4,.75,.06],[1.2,.8,.7,.08],[1.5,1.25,.5,.05]], { n: 6 }); T([[.7,.5,-.7,.07],[1.15,1.05,-.5,.08],[1.35,1.6,-.4,.05]], { n: 6 });
}
