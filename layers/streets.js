import { surfaced, SF } from '../lib/surfaces.js';
import * as THREE from 'three';
import { local } from '../lib/bridge-plan.js';
import { local as span, BRIDGE as SPAN } from '../lib/stalingrado-plan.js';
import { propData } from '../lib/props-data.js';
import { Paint, paintMaterial, TYPE } from '../lib/props-paint.js';
import { SUB } from '../lib/tiles.js';
import { inside } from '../lib/geo.js';
const WIDTH = { motorway: 13, trunk: 11, primary: 9.5, secondary: 9, tertiary: 8.5, unclassified: 6, residential: 6, living_street: 5.5, pedestrian: 7, busway: 5, service: 4, track: 2.6, footway: 2.2, steps: 2.4, cycleway: 2, path: 1.5 };
const ORDER = Object.keys(WIDTH).reverse(), FOOT = new Set(['footway', 'path', 'steps', 'cycleway', 'track', 'bridleway']);
// aKind: 0 old-town paving, 1 asphalt, 2 stone slabs, 3 grass, 4 square, 5 footpath, 6 residential ground, 7 fields, 8 woods, 9 water, 10 railway, 11 bare ground, 12 sports court,
// 13 cycle path, 14 pavement, 15 river pebbles, 16 kerb stone, 17 playground, 18 old-town pavement, 19 asphalt path, 20 the Crescentone
const hash = (x, z, k = 0) => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + k * 37.7) * 43758.5453) % 1;
// Long straight pieces are cut every 12 m so that they can follow the ground once the terrain layer lifts it
const STEP = 12, NEAR_CUT = () => 14, LAND_CUT = z => z > 300 ? 130 : 900;
const cut = (line, step = STEP) => { const q = [line[0]]; for (let i = 1; i < line.length; i++) { const a = line[i-1], b = line[i], n = Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1]) / step); for (let j = 1; j < n; j++) q.push([a[0]+(b[0]-a[0])*j/n, a[1]+(b[1]-a[1])*j/n]); q.push(b); } return q; };
// What lies on the Matteotti bridge is not painted on the tracks below it
const onBridge = ([x, z]) => { const [u, w] = local(x, z); return u > 52 && u < 166 && Math.abs(w) < 14; };
function offDeck(p) { if (!p.some((q, i) => i && (onBridge(q) || onBridge(p[i-1]) || onBridge([(q[0]+p[i-1][0])/2, (q[1]+p[i-1][1])/2])))) return [p]; const out = []; let run = []; for (const q of cut(p, 3)) { if (onBridge(q)) { if (run.length > 1) out.push(run); run = []; } else run.push(q); } if (run.length > 1) out.push(run); return out; }
// Nor is the road of the Stalingrado bridge painted under its open span; what crosses it there stays
const onSpan = (a, b) => { const [u, w] = span((a[0]+b[0])/2, (a[1]+b[1])/2), [u0, w0] = span(...a), [u1, w1] = span(...b); return u > SPAN.open[0] - 1 && u < SPAN.open[1] + 1 && Math.abs(w) < 9 && Math.abs(u1-u0) > 2*Math.abs(w1-w0); };
function offBridge(p) { return offDeck(p).flatMap(l => { const c = cut(l, 3); if (!c.some((q, i) => i && onSpan(c[i-1], q))) return [l]; const out = []; let run = [c[0]]; for (let i = 1; i < c.length; i++) { if (onSpan(c[i-1], c[i])) { if (run.length > 1) out.push(run); run = [c[i]]; } else run.push(c[i]); } if (run.length > 1) out.push(run); return out; }); }
export class Flat {                                 // collects flat shapes at y = 0; uv = metres along, across, half width (0: use the map's own axes)
  constructor() { this.pos = []; this.kind = []; this.uv = []; this.idx = []; }
  v(x, z, k, a = 0, b = 0, w = 0) { this.pos.push(x, 0, z); this.kind.push(k); this.uv.push(a, b, w); return this.kind.length - 1; }
  tri(a, b, c) { const p = this.pos, s = (p[b*3]-p[a*3])*(p[c*3+2]-p[a*3+2]) - (p[c*3]-p[a*3])*(p[b*3+2]-p[a*3+2]); if (Math.abs(s) > 1e-7) s < 0 ? this.idx.push(a, b, c) : this.idx.push(a, c, b); }   // always facing up
  poly(rings, k, frame, max = NEAR_CUT) {
    const t = THREE.ShapeUtils.triangulateShape(rings[0].map(p => new THREE.Vector2(...p)), rings.slice(1).map(h => h.map(p => new THREE.Vector2(...p))));
    const put = (x, z) => frame ? this.v(x, z, k, ...frame([x, z])) : this.v(x, z, k), ids = rings.flat().map(p => put(p[0], p[1])), P = this.pos;
    // Edges longer than max(z) are halved until short enough, so large areas can follow the hills. The rule looks only at the edge
    // itself: two triangles sharing an edge always agree, and no cracks can open.
    const mid = new Map(), half = (a, b) => { const x0 = P[a*3], z0 = P[a*3+2], x1 = P[b*3], z1 = P[b*3+2], z = (z0+z1)/2; if (Math.hypot(x1-x0, z1-z0) <= max(z)) return -1; const q = a < b ? a*4194304+b : b*4194304+a; let m = mid.get(q); if (m === undefined) mid.set(q, m = put((x0+x1)/2, z)); return m; };
    const todo = t.map(([a, b, c]) => [ids[a], ids[c], ids[b]]); while (todo.length) { let [a, b, c] = todo.pop(); let ab = half(a, b), bc = half(b, c), ca = half(c, a);
      if (ab < 0 && bc < 0 && ca < 0) { this.idx.push(a, b, c); continue; } if (ab >= 0 && bc >= 0 && ca >= 0) { todo.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); continue; }
      while (ab < 0 || (ca >= 0 && bc < 0)) [a, b, c, ab, bc, ca] = [b, c, a, bc, ca, ab];       // turn the triangle so that ab is cut, and bc too if two edges are
      if (bc >= 0) todo.push([ab, b, bc], [a, ab, bc], [a, bc, c]); else todo.push([a, ab, c], [ab, b, c]); }
  }
  // A band along a line, l and r metres to each side, with filled bends and rounded ends so that pieces meet without gaps
  ribbon(line0, l, r, k, cap = 5, bend = 3, step = STEP) {
    const line = cut(line0, step);
    const n = line.length, w = Math.max(l, r); let d = 0, pe = null, first = null, last = null;
    for (let i = 1; i < n; i++) {
      const a = line[i-1], b = line[i], L = Math.hypot(b[0]-a[0], b[1]-a[1]); if (L < 1e-3) continue; const ux = (b[0]-a[0])/L, uz = (b[1]-a[1])/L;
      const j = this.v(a[0]+uz*l, a[1]-ux*l, k, d, -l, w); this.v(a[0]-uz*r, a[1]+ux*r, k, d, r, w); this.v(b[0]-uz*r, b[1]+ux*r, k, d+L, r, w); this.v(b[0]+uz*l, b[1]-ux*l, k, d+L, -l, w); this.tri(j, j+2, j+1); this.tri(j, j+3, j+2);
      if (pe && bend) { const t = pe.ux*uz - pe.uz*ux, dot = pe.ux*ux + pe.uz*uz; if (Math.abs(t) > .03 || dot < 0) { const s = t > 0 ? -1 : 1, h = s < 0 ? l : r, c = this.v(a[0], a[1], k, d, 0, w), A0 = Math.atan2(pe.ux*s, -pe.uz*s); let da = Math.atan2(t, dot), q = s < 0 ? pe.j+3 : pe.j+2; for (let e = 1; e <= bend; e++) { const A = A0 + da*e/bend, o = this.v(a[0]+Math.cos(A)*h, a[1]+Math.sin(A)*h, k, d, s*h, w); this.tri(c, q, o); q = o; } } }
      pe = { j, ux, uz }; if (!first) first = { p: a, ux: -ux, uz: -uz, d, l: r, r: l }; last = { p: b, ux, uz, d: d+L, l, r }; d += L;
    }
    if (cap && first) for (const e of [first, last]) { const f = Math.min(e.l, e.r) || w*.5, c = this.v(e.p[0], e.p[1], k, e.d, 0, w); let q = -1; for (let i = 0; i <= cap; i++) { const A = i/cap*Math.PI, x = Math.cos(A), y = Math.sin(A)*f, h = x > 0 ? x*e.r : x*e.l, o = this.v(e.p[0]-e.uz*h+e.ux*y, e.p[1]+e.ux*h+e.uz*y, k, e === first ? e.d-y : e.d+y, h, w); if (q >= 0) this.tri(c, q, o); q = o; } }
  }
  mesh(m, order) {
    const g = new THREE.BufferGeometry(), n = this.kind.length, nor = new Int8Array(n * 4); for (let i = 1; i < n * 4; i += 4) nor[i] = 127;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('aKind', new THREE.BufferAttribute(new Uint8Array(this.kind), 1)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.uv, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(this.idx);
    const o = new THREE.Mesh(g, m); o.renderOrder = order; o.receiveShadow = true; return o;
  }
}
// The edge of ponds and canals: a wet line with a stone coping in the streets, bare damp earth where the water lies in a park.
// The band runs along the outline with the water always on its positive side.
function banks(land, list) {
  const area = r => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0);
  const within = (x, z, r) => { let odd = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };
  const green = list.filter(l => !l.w && (l.k === 3 || l.k === 8));
  for (const l of list) if (!l.w && l.k === 9) { const r = l.p[0], x = r.reduce((s, p) => s + p[0], 0) / r.length, z = r.reduce((s, p) => s + p[1], 0) / r.length, park = green.some(g => within(x, z, g.p[0]));
    l.p.forEach((ring, i) => { const q = (area(ring) > 0) === (i === 0) ? [...ring] : [...ring].reverse(); q.push(q[0]); land.ribbon(q, park ? .6 : .42, .2, park ? 28 : 27, 0, 2, 12); }); }
}
const wade = { value: new THREE.Vector4(0, 0, 0, 0) };      // who is moving through water: x, z, how much
function groundMaterial() {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = s => {
    s.uniforms.uWade = wade;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind; attribute vec3 aUv; varying float vK; varying vec2 vP; varying vec3 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aKind; vP = position.xz; vU = aUv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vK; varying vec2 vP; varying vec3 vU;
float h2(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
vec3 slabs(vec3 c, vec2 p, vec2 sz, float amt){ float row=floor(p.y/sz.y); vec2 q=vec2(p.x/sz.x+.5*mod(row,2.),p.y/sz.y), f=abs(fract(q)-.5), w=fwidth(p)/sz;
  float fade=clamp(1.3-max(w.x,w.y)*2.2,0.,1.); vec2 j=smoothstep(.5-.018/sz-w,vec2(.5),f); float t=h2(floor(q));
  sfBump=fade*((vec2(t,fract(t*7.31))-.5).x*(q.x-floor(q.x)-.5)*.006 + (fract(t*7.31)-.5)*(fract(q.y)-.5)*.006 - .005*max(j.x,j.y));      // each slab sits a little askew, the joints are sunk
  return c*(1.+fade*((t-.5)*amt + (t>.93?-.16:0.) - max(j.x,j.y)*.34)); }
vec3 pebbles(vec3 c, vec2 p, float sz){ vec2 q=p/sz, i=floor(q), f=fract(q); if(max(fwidth(q.x),fwidth(q.y))>.78) return c*.86; float d=9., id=0.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(float(x),float(y)); float h=h2(i+g); vec2 o=g+.5+(vec2(h,fract(h*57.))-.5)*.55-f; float e=dot(o,o); if(e<d){ d=e; id=fract(h*91.); } }
  float w=max(fwidth(q.x),fwidth(q.y)), fade=clamp(1.4-w*1.8,0.,1.); sfBump=fade*sz*.16*smoothstep(.52,.08,d); return c*mix(.86,(.62+.5*smoothstep(.42,.05,d))*(.78+.44*id),fade); }
float crack(vec2 p){ vec2 q=p*.55+vec2(n2(p*1.3)+n2(p*6.)*.25,n2(p*1.3+7.)+n2(p*6.+3.)*.25)*.8; float w=fwidth(p.x)+fwidth(p.y), v=n2(q)-.5, d=abs(v)/max(fwidth(v),1e-5)*w; return smoothstep(.016+w*.7,.004,d)*smoothstep(.55,.75,n2(p*.09+31.))*clamp(1.2-w*9.,0.,1.); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float k=floor(vK+.5); vec2 r=mat2(.978,-.206,.206,.978)*vP; bool own=vU.z>.01; vec2 q=own?vU.xy:r; float big=n2(vP*.13), px=fwidth(vP.x)+fwidth(vP.y), sm=px<1.5?n2(vP*1.7):.5; vec3 c; float cob=0.;      // cob: how much of this pixel is Pratello river cobbles   // px: metres of ground under one pixel; detail finer than that is not worth computing

  if(k<.5) c=slabs(vec3(.30,.265,.225),r,vec2(.22,.14),.35);
  else if(k<1.5) { float g=px<.017?(h2(floor(r*70.))*.5+h2(floor(r*31.))*.5)*clamp(1.2-px*70.,0.,1.):0.; c=vec3(.128,.126,.125)*(.84+.18*sm+.22*g); c*=.9+.25*n2(vP*.35+9.);
    if(own){ float e=vU.z-abs(vU.y); c=mix(c,vec3(.205,.19,.165),smoothstep(.75,.0,e)*(.35+.45*sm)); float t=abs(abs(vU.y)-vU.z*.5); c*=1.-.10*smoothstep(.55,.15,abs(t-.75)); if(px<.13) c*=1.-.38*crack(vP); } }
  else if(k<2.5) { c=slabs(vec3(.33,.30,.265),q,vec2(.62,.32),.3); if(own) c*=.86+.14*smoothstep(0.,1.1,vU.z-abs(vU.y)); }
  else if(k<3.5) { float g=px<.037?n2(r*18.)*clamp(1.2-px*32.,0.,1.):0.; c=mix(vec3(.085,.15,.035),vec3(.17,.225,.07),sm*.5+big*.35+g*.18); if(px<.016) c*=1.+.38*(n2(r*vec2(46.,31.))-.5)*clamp(1.2-px*75.,0.,1.); c=mix(c,vec3(.24,.20,.11),smoothstep(.62,1.05,n2(vP*.31+4.)*.8+g*.2+sm*.15)*.7); }
  else if(k<4.5) c=slabs(vec3(.44,.37,.315),r,vec2(.95,.48),.22);
  else if(k<5.5) c=slabs(vec3(.36,.32,.27),q,vec2(.4,.4),.2);
  else if(k<6.5) c=mix(vec3(.30,.285,.25),vec3(.20,.235,.12),smoothstep(.35,.7,n2(vP*.045)))*(.9+.2*sm);
  else if(k<7.5) { float f=h2(floor(vP/vec2(170.,110.))); c=mix(vec3(.30,.29,.14),vec3(.17,.24,.08),f)*(.9+.2*sm); }
  else if(k<8.5) c=mix(vec3(.06,.11,.03),vec3(.11,.16,.05),sm);
  else if(k<9.5) c=mix(vec3(.045,.085,.065),vec3(.085,.125,.085),n2(vP*.23)*.7+n2(vP*1.1)*.3);      // canal water: what one sees into it, the surface is added at the end
  else if(k<10.5) c=vec3(.24,.21,.185)*(.75+.5*n2(vP*3.));
  else if(k<11.5) c=vec3(.36,.325,.265)*(.80+.2*sm+.25*n2(r*13.)*clamp(1.2-(fwidth(vP.x)+fwidth(vP.y))*24.,0.,1.));
  else if(k<12.5) c=vec3(.36,.17,.11);
  else if(k<13.5) c=vec3(.27,.105,.075)*(.85+.25*sm);
  else if(k<14.5) c=slabs(vec3(.30,.29,.27),q,vec2(.5,.5),.12)*(.92+.14*sm);
  else if(k<15.5) c=pebbles(vec3(.345,.32,.285),r,.125);
  else if(k<16.5) { c=vec3(.47,.45,.415)*(.88+.2*sm); if(own){ float e=vU.z-abs(vU.y), j=abs(fract(vU.x)-.5), w=fwidth(vU.x); c*=1.-.35*smoothstep(.485-w,.5,j)*clamp(1.-w*3.,0.,1.); c*=mix(.42,1.,smoothstep(.20,.13,e)); } }   // the inner strip is the shaded face of the stone
  else if(k<17.5) c=mix(vec3(.42,.13,.08),vec3(.10,.22,.33),step(.5,fract(floor(r.x/3.+n2(r*.2)*2.)*.5)))*(.9+.2*sm);
  else if(k<18.5) c=slabs(vec3(.39,.36,.32),q,vec2(.8,.4),.2);
  else if(k<19.5) c=vec3(.20,.195,.185)*(.85+.25*sm+.12*n2(vP*17.));
  else if(k>27.5) { float y=vU.y; c=mix(mix(vec3(.19,.15,.095),vec3(.13,.16,.06),smoothstep(.45,.75,n2(vP*2.3))),vec3(.055,.06,.035),smoothstep(-.22,.05,y))*(.85+.3*sm); }      // park bank: earth and weeds, dark where it is wet
  else if(k>26.5) { float y=vU.y, w=fwidth(vU.y)+.004, j=abs(fract(vU.x/.95)-.5); c=vec3(.43,.40,.355)*(.86+.28*h2(vec2(floor(vU.x/.95),3.)))*(1.-.35*smoothstep(.485-fwidth(vU.x),.5,j));      // canal coping: lengths of stone
    c*=1.-.45*smoothstep(-.07-w,-.07,y)*smoothstep(-.02+w,-.02,y); c=mix(c,vec3(.07,.075,.05)*(.8+.5*sm),smoothstep(-.03-w,-.03+w,y)); }
  else if(k>25.5) { float y=-vU.y, w=fwidth(vU.y)+.004; vec3 red=slabs(vec3(.33,.16,.115),q,vec2(.55,.34),.3); c=slabs(vec3(.285,.27,.25),q,vec2(.8,.42),.22);      // Via delle Moline, past Capo di Lucca: grey slabs, a gutter, red porphyry with the bike dashes
    if(own){ float side=smoothstep(.35-w,.35+w,y); c=mix(c,red,side); float g=smoothstep(.07+w,.07,abs(y-.35)); c=mix(c,vec3(.075,.07,.065)*(.7+.6*step(.5,fract(vU.x*9.))),g); float dash=smoothstep(.06+w,.06,abs(y-1.15))*step(fract(vU.x/1.6),.45); c=mix(c,vec3(.62,.6,.55),dash*.85); } }
  else if(k>24.5) { float e=own?vU.z-abs(vU.y):9., w=fwidth(vU.y)+.004; c=slabs(vec3(.155,.145,.14),q,vec2(.13,.11),.6);      // and its first stretch: dark setts between bands of red porphyry
    if(own) c=mix(c,slabs(vec3(.34,.17,.12),q,vec2(.34,.22),.35),smoothstep(1.0+w,1.0-w,e)); }
  else if(k>23.5) { c=slabs(vec3(.285,.262,.245),q,vec2(.14,.115),.55); }
  else if(k>22.5) { float x=abs(vU.y), w=fwidth(vU.y), edge=own?vU.z-x:9.;      // Via del Pratello: river cobbles with two granite wheel strips and stone sides
    if(sfOn>.5) c=vec3(.335,.300,.262)*.86; else c=pebbles(vec3(.335,.300,.262),r,.14); float strip=smoothstep(.30+w,.30-w,abs(x-.78)), side=smoothstep(.85+w,.85-w,edge);
    float pb=sfBump, mk=own?max(strip,side):0.; c=mix(c,slabs(vec3(.40,.375,.345),q,vec2(.95,.6),.18),mk); sfBump=mix(pb,sfBump,mk); cob=1.-mk; c*=1.-.25*smoothstep(.03+w,.0,abs(abs(x-.78)-.30))*(own?1.:0.); }
  else if(k>21.5) c=vec3(.62,.60,.56);
  else if(k>20.5) { float x=abs(vU.y), wx=fwidth(vU.y), wy=fwidth(vU.x); float st=px<.05?h2(floor(vP*19.)):.5, near=clamp(1.3-wy*2.2,0.,1.); c=vec3(.235,.21,.19)*(.62+.55*st*clamp(1.3-px*18.,0.,1.)+.27*(1.-clamp(1.3-px*18.,0.,1.))+.25*sm); c=mix(c,c*vec3(.92,.72,.58),smoothstep(1.1,.6,x)*.6);      // ballast, brown with rust along the rails
    float t=abs(fract(vU.x/.6)-.5)*.6, tie=smoothstep(.13+wy,.13-wy,t)*step(x,1.25)*near; c=mix(c,vec3(.40,.385,.355)*(.8+.3*h2(floor(vec2(vU.x/.6,3.)))),tie); float fast=smoothstep(.16+wx,.16-wx,abs(x-.7525))*tie; c=mix(c,vec3(.12,.10,.09),fast*.8);
    float r2=smoothstep(.075+wx,.075-wx,abs(x-.7525)), r1=smoothstep(.034+wx,.034-wx,abs(x-.7525)); c=mix(c,vec3(.16,.095,.06),r2*min(1.,.15/wx)); c=mix(c,vec3(.60,.61,.63),r1*min(1.,.07/wx+.12));  }
  else { vec2 a=abs(vU.xy)-vec2(30.,21.); float e=-max(a.x,a.y); vec2 g=abs(mod(vU.xy+vec2(5.,5.25),vec2(10.,10.5))-vec2(5.,5.25)); float band=step(min(g.x,g.y),.55); c=slabs(mix(vec3(.46,.31,.265),vec3(.44,.425,.40),max(band,step(e,1.7))),vU.xy,vec2(1.05,.55),.2);
    float w=fwidth(e); c=mix(c,vec3(.52,.49,.45),smoothstep(.42+w,.42,e)); c*=mix(.35,1.,smoothstep(.05,.07+w,e)); }
  if(sfOn>.5) {      // the grain of the real material under the colour and the laying drawn above
    float layer=${SF.STONE}., m=1.7, amount=.6, relief=.55;
    if(k>.5&&k<1.5){ layer=${SF.ASPHALT}.; m=2.4; amount=.8; relief=.9; }
    else if((k>2.5&&k<3.5)||(k>5.5&&k<8.5)){ layer=${SF.GRASS}.; m=1.8; amount=.85; relief=1.; }
    else if(k>9.5&&k<11.5){ layer=${SF.GRAVEL}.; m=1.6; amount=.8; relief=1.; }
    else if(k>8.5&&k<9.5) layer=-1.;
    vec2 gx=dFdx(vP), gy=dFdy(vP);
    if(cob>.5){ layer=${SF.PEBBLES}.; m=1.7; amount=.65; relief=.85; }      // the photographed cobbles, read once like any other stone
    if(cob>0.&&cob<1.) relief*=abs(cob*2.-1.);      // no hard step of the relief where cobbles meet granite
    if(layer>=0.) c*=sfPut(layer,vP/m,gx/m,gy/m,amount,relief,0.);
  }
  // lying snow on the carriageway: two tracks per lane where the wheels have pressed it to slush (lib/weather-surface.js)
  if(wxB.z>.004&&own&&k>.5&&k<1.5){ float a=vU.z>2.4?abs(abs(vU.y)-vU.z*.5):abs(vU.y); wxKeep=1.-.55*smoothstep(.36,.12,abs(a-.75+(n2(vP*.6)-.5)*.2)); }
  diffuseColor.rgb=c*(.85+.3*big); }`);
    surfaced(s);
    // the surface of the canals: two sets of ripples carried north by the current, the sky and the house fronts mirrored
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec4 uWade;\nvoid main() {').replace('#include <opaque_fragment>', `if (vK > 8.5 && vK < 9.5) {
  float t = wxA.w, px = fwidth(vP.x) + fwidth(vP.y), e = .09; vec2 a = vP * 1.6 + vec2(-.28, .42) * t, b = vP * 4.3 + vec2(.1, .75) * t;
  float h0 = n2(a) + n2(b) * .45; vec2 g = vec2(n2(a + vec2(e, 0.)) + n2(b + vec2(e, 0.)) * .45 - h0, n2(a + vec2(0., e)) + n2(b + vec2(0., e)) * .45 - h0) * (.9 * clamp(1.3 - px * 2.5, .12, 1.));
  // rain: rings opening where the drops hit
  if (wxB.w > .02 && px < .09) for (int i = 0; i < 3; i++) { vec2 q = vP * (2.1 + float(i) * .8) + float(i) * 17.3, id = floor(q); float k = h2(id), age = fract(t * (1.2 + k * .6) + k * 9.);
    vec2 d = fract(q) - .5 - (vec2(h2(id + 3.), h2(id + 9.)) - .5) * .4; float r = length(d), w = (1. - smoothstep(0., .07, abs(r - age * .45))) * (1. - age) * step(1. - wxB.w, fract(k * 7.3) * .999 + .001); g += d / (r + .02) * w * .55; }
  // waves and froth round whoever wades through
  float froth = 0.;
  if (uWade.z > .02) { vec2 d = vP - uWade.xy; float r = length(d) + 1e-3; g += d / r * sin(r * 11. - t * 9.) * exp(-r * .9) * uWade.z * .55;
    froth = .55 * uWade.z * smoothstep(.95, .2, r) * smoothstep(.5, .85, n2(vP * 17. + t * vec2(1.3, -1.7)) * .6 + n2(vP * 41. - t * vec2(2.1, .9)) * .4); }
  vec3 N = normalize(vec3(-g.x, 1., -g.y)), E = normalize(vViewPosition * mat3(viewMatrix)), R = reflect(-E, N); R.y = abs(R.y);
  float F = .025 + .975 * pow(1. - clamp(dot(N, E), 0., 1.), 4.);
  vec3 sky = mix(wxHor, wxZen, pow(clamp(R.y, 0., 1.), .5)), fronts = wxHor * vec3(.55, .34, .22) * (.55 + .9 * n2(vec2(atan(R.z, R.x) * 9., 1.)));
  vec3 refl = mix(fronts, sky, smoothstep(.1, .5, R.y + (n2(vP * .7) - .5) * .12));
  float sunSeen = clamp(dot(reflectedLight.directDiffuse, vec3(.333)) / max(.02, dot(diffuseColor.rgb, vec3(.333))), 0., 1.);
  if (lampA.w > 0.) { vec2 q = vP + R.xz * min(3. / max(R.y, .08), 18.), l = (q - lampA.xy) * lampA.z; if (max(abs(l.x), abs(l.y)) < .5) refl += textureLod(lampNear, l + .5, 0.).rgb * lampA.w * .3; }
  outgoingLight = outgoingLight * (1. - F) + refl * F * 1.25 + refl * .05 + vec3(1., .92, .75) * pow(max(dot(R, wxSun.xyz), 0.), 260.) * wxSun.w * sunSeen * 3.;
  outgoingLight = mix(outgoingLight, wxHor * .9 + .08, clamp(froth, 0., .8));
}
#include <opaque_fragment>`);
  };
  return m;
}
export async function add(ctx) {
  const { scene, data } = ctx, m = groundMaterial(), pm = ctx.paintMaterial = paintMaterial(), pd = propData(ctx), late = [];
  // Everything lies at y = 0 and is painted in renderOrder without writing depth, so overlaps can never flicker:
  // base plane -14, land cover -12, footpaths -10, city-wide roads -8, squares, pavements and kerbs -7.8, detailed roads -7, special paving -6, road paint -5.
  m.depthWrite = false; ctx.groundMaterial = m; ctx.deckMaterial = groundMaterial(); ctx.deckMaterial.depthWrite = false; ctx.deckMaterial.defines = { ON_DECK: 1 };
  const base = new Flat(), grid = [-30000]; for (let i = -12000; i <= 12000; i += 200) grid.push(i); grid.push(30000);
  { const n = grid.length; for (const z of grid) for (const x of grid) base.v(x, z, 7); for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) { const a = (j-1)*n+i-1; base.idx.push(a, a+n, a+n+1, a, a+n+1, a+1); } }
  const land = new Flat(); for (const l of data.land) l.w ? land.ribbon(l.p[0], l.w/2, l.w/2, l.k, 5, 2, 40) : land.poly(l.p, l.k, null, LAND_CUT);
  banks(land, data.land); const wet = data.land.filter(l => !l.w && l.k === 9).map(l => l.p);
  const track = new Flat(); for (const [k, w, ...c] of data.roads) if (k === 10) { const p = []; for (let i = 0; i < c.length; i += 2) p.push([c[i], c[i+1]]); track.ribbon(p, 1.75, 1.75, 21, 0, 1, 12); }      // sleepers and rails on the ballast
  const roads = new Flat(); for (const [k, w, ...c] of data.roads) { const p = []; for (let i = 0; i < c.length; i += 2) p.push([c[i], c[i+1]]); for (const q of k === 10 ? [p] : offBridge(p)) roads.ribbon(q, w/2, w/2, k, w > 5 ? 3 : 0, w > 5 ? 2 : 1, p[0][1] > 300 ? 40 : 400); }
  for (const f of [land, roads]) f.uv.fill(0);         // far shapes use the map's axes
  for (const [f, o] of [[base, -14], [land, -12], [roads, -8], [track, -7.95]]) { const q = f.mesh(m, o); q.frustumCulled = false; scene.add(q); }
  data.land = data.roads = null;
  const OWN = { 'Via del Pratello': 23, 'Via Giuseppe Petroni': 24, 'Via delle Moline': 25 };      // streets whose paving is drawn from photographs
  const stone = s => s.k === 'pedestrian' || /sett|paving|cobble|stone/.test(s.s || ''), loose = /gravel|ground|dirt|compacted|unpaved|grass|earth|sand/;
  const wd = s => Math.min(s.w || (s.link ? 6 : WIDTH[s.k]) || 4, 16), foot = s => s.k === 'cycleway' ? 13 : s.k === 'path' || s.k === 'track' || loose.test(s.s || '') ? 11 : s.s === 'asphalt' ? 19 : 5;
  const rel = (a, ox, oz) => { const p = []; for (let i = 1; i < a.length; i += 2) p.push([ox + a[i]/10, oz + a[i+1]/10]); return p; };
  // Pavements, roads and paint of one tile. P is its extra data, or null when there is none
  function* pave(k, t, g, P) {
    const [ti, tj] = k.split(',').map(Number), ox = ti*SUB, oz = tj*SUB, ok = P && P.n === t.s.length, side = new Flat(), top = new Flat(), over = new Flat(), paint = new Paint(), ring = ctx.city.ring;
    const squares = t.a.filter(a => a.k === 'square' || a.k === 'pedestrian'); for (const a of squares) side.poly(a.p, 4); yield;
    const cars = t.s.flatMap((s, i) => { const e = ok && P.r[i] || null, q = offBridge(s.p); return q.length === 1 && q[0] === s.p ? [{ s, i, e }] : q.map(p => ({ s: { ...s, p }, i, e })); }).filter(q => !q.s.cov && !q.s.br && !FOOT.has(q.s.k)).sort((a, b) => ORDER.indexOf(a.s.k) - ORDER.indexOf(b.s.k));
    for (const q of cars) q.w = (q.e ? q.e[0]/10 : wd(q.s))/2;
    let n = 0; for (const { s, e, w } of cars) if (e && (e[1] || e[2])) { side.ribbon(s.p, w + (e[1] ? e[1]/10 : .05), w + (e[2] ? e[2]/10 : .05), inside(...s.p[0], ring) ? 18 : 14, 5, 3); if (++n % 40 === 0) yield; }
    for (const { s, e, w } of cars) if (e && (e[1] || e[2])) { side.ribbon(s.p, w + (e[1] ? .3 : .05), w + (e[2] ? .3 : .05), 16, 5, 3); if (++n % 40 === 0) yield; } yield;
    if (P) for (const a of P.g) { const p = rel(a, ox, oz); if (a[0] === 20) { const [A, B, , D] = p, cx = (A[0]+p[2][0])/2, cz = (A[1]+p[2][1])/2, L = Math.hypot(B[0]-A[0], B[1]-A[1]), M = Math.hypot(D[0]-A[0], D[1]-A[1]), u = [(B[0]-A[0])/L, (B[1]-A[1])/L], v = [(D[0]-A[0])/M, (D[1]-A[1])/M]; over.poly([p], 20, q => [(q[0]-cx)*u[0]+(q[1]-cz)*u[1], (q[0]-cx)*v[0]+(q[1]-cz)*v[1], 1]); } else (a[0] === 15 || a[0] === 18 ? over : side).poly([p], a[0]); }
    yield;
    for (const { s, w } of cars) {
      if (s.k === 'pedestrian' && squares.length && !OWN[s.n]) {      // a walking street that crosses a square is already paved
        let run = []; const flush = () => { if (run.length > 1) top.ribbon(run, w, w, OWN[s.n] || 2); run = []; };
        const q = cut(s.p, 3); for (let i = 1; i < q.length; i++) { const x = (q[i][0]+q[i-1][0])/2, z = (q[i][1]+q[i-1][1])/2; if (squares.some(a => inside(x, z, a.p[0]))) { flush(); continue; } if (!run.length) run.push(q[i-1]); run.push(q[i]); } flush();
      } else top.ribbon(s.p, w, w, (s.n === 'Via delle Moline' && s.k === 'pedestrian' ? 26 : OWN[s.n]) || (stone(s) ? 2 : loose.test(s.s || '') ? 11 : 1));
      if (++n % 40 === 0) yield;
    }
    yield; for (const { s, w } of cars) wear(s, w, paint); yield;
    if (P) for (let i = 0; i < P.m.length; i += 6) { if (!onBridge([ox + P.m[i+2]/100, oz + P.m[i+3]/100])) paint.add(P.m[i], P.m[i+1], ox + P.m[i+2]/100, oz + P.m[i+3]/100, ox + P.m[i+4]/100, oz + P.m[i+5]/100, P.m[i] === TYPE.zebra ? P.m[i+1]/20 : undefined); if (i % 6000 === 5994) yield; }
    yield; const add = (f, mt, o) => { if (f.idx.length) g.add(f.mesh(mt, o)); }; add(side, m, -7.8); yield; add(top, m, -7); add(over, m, -6); yield; add(paint, pm, -5); g.updateMatrixWorld(); yield;
  }
  // Manholes, gutter drains and repairs: placed by a fixed rule from the position, so they are always the same
  function wear(s, w, paint) {
    if (w < 2.4 || s.k === 'motorway') return; const soft = !stone(s);
    for (let i = 1; i < s.p.length; i++) { const a = s.p[i-1], b = s.p[i], L = Math.hypot(b[0]-a[0], b[1]-a[1]); if (L < 6) continue; const ux = (b[0]-a[0])/L, uz = (b[1]-a[1])/L;
      const at = (d, v, len, f) => f(a[0]+ux*(d-len/2)-uz*v, a[1]+uz*(d-len/2)+ux*v, a[0]+ux*(d+len/2)-uz*v, a[1]+uz*(d+len/2)+ux*v);
      for (let d = 3 + hash(a[0], a[1])*12; d < L-2; d += 21) { const h = hash(a[0]+d, a[1]);
        if (h < .7) at(d, (hash(d, a[1])-.5)*w, .72, (...q) => paint.add(TYPE.manhole, 0, ...q));
        if (s.k !== 'pedestrian') for (const v of [-1, 1]) if (hash(a[0]+d, a[1], v) < .6) at(d+5, v*(w-.32), .5, (...q) => paint.add(TYPE.drain, 0, ...q));
        if (soft && h > .5) { const l = 1.2 + hash(a[0], d, 2)*5; if (d+8+l < L) at(d+8, (hash(a[1], d, 3)-.5)*w, l, (...q) => paint.add(TYPE.patch, 0, ...q, .4 + hash(d, a[0], 4)*.7)); } } }
  }
  ctx.detail.push(function* (t, g, e) {
    const low = new Flat(), k = keyOf(t); for (const s of t.s) if (!s.cov && !s.br && FOOT.has(s.k)) { const w = wd(s)/2; for (const p of offBridge(s.p)) low.ribbon(p, w, w, foot(s), 3, 2); }
    yield; for (const a of t.a) if (a.k !== 'square' && a.k !== 'pedestrian') low.poly(a.p, 5); yield; if (low.idx.length) g.add(low.mesh(m, -10)); yield;
    const P = pd.get(k); if (P !== undefined) yield* pave(k, t, g, P);
    else pd.load(pd.fileOf(k)).then(() => { if (ctx.nearTiles && (!ctx.nearTiles.has(k) || ctx.nearTiles.get(k) === e)) late.push({ k, e, it: pave(k, t, g, pd.get(k)) }); });
  });
  const keyOf = t => { for (const [k, v] of ctx.tiles.subs) if (v === t) return k; };
  pd.load('0_0'); pd.load('-1_0'); pd.load('-1_-1'); pd.load('0_-1');
  // the ponds and canals, to tell whether the walker is in one
  const pools = wet.map(r => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of r[0]) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } return { r, a, b, c, d }; });
  const inWater = (x, z) => { for (let n = 0; n < pools.length; n++) { const q = pools[n]; if (x < q.a || x > q.c || z < q.b || z > q.d) continue; let odd = false; for (const ring of q.r) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > z) !== (ring[j][1] > z) && x < (ring[j][0] - ring[i][0]) * (z - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) odd = !odd; if (odd) return true; } return false; };
  const queue = { left: 0, waited: 0 }; let tick = 0, wx = 0, wz = 0; return dt => {
    { const P = ctx.player, W = wade.value; if (P) { const moved = Math.hypot(P.x - wx, P.z - wz); wx = P.x; wz = P.z;
      const on = moved > .004 && moved < 8 && (ctx.viewHigh || 0) < 3 && inWater(P.x, P.z) ? Math.min(1, moved / Math.max(dt, .001) / 3) : 0;
      W.z += (on - W.z) * Math.min(1, dt * (on > W.z ? 9 : 1.2)); if (on) { W.x = P.x; W.y = P.z; } } }
    if ((tick += dt) > .3) { tick = 0; pd.ahead(ctx.focus.x, ctx.focus.z, 620); }
    const budget = ctx.streamBudget; if (!late.length || (budget && !budget.open(queue, 3))) return;
    const t0 = performance.now(), ms = budget ? queue.left : 3; do { const j = late[0]; if (ctx.nearTiles.get(j.k) !== j.e || j.it.next().done) late.shift(); } while (late.length && performance.now() - t0 < ms);
    budget?.used(performance.now() - t0);
  };
}
