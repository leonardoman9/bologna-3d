import * as THREE from 'three';
import { windUniform } from '../lib/weather-state.js';
// Trees in three versions that share size and colour: "hero" (branches and leaf cards) around the player, a lumpy crown in
// the detailed tiles (no discard there: it would cost far more than it shows), and a plain eight-sided crown for the rest of the city. Species come from the map where
// it knows them (data/props/species.json, one digit per tree).
// shape: [crown centre height, crown radius, crown half height, trunk radius] in metres at scale 1
const SHAPE = { broad: [6.1, 2.6, 2.75, .2], plane: [6.9, 2.95, 3.3, .24], small: [3.5, 1.65, 1.5, .11], column: [6.6, 1.15, 5.7, .15], cone: [6.6, 2.9, 5.5, .2], umbrella: [8.6, 3.2, 1.5, .21] }, NAMES = Object.keys(SHAPE);
// species digit: [shape, size, hue, saturation, lightness, hue spread]
const KIND = [['broad', 1.05, .262, .52, .205, .035], ['broad', 1.12, .275, .58, .20, .025], ['plane', 1.12, .245, .50, .235, .025], ['broad', 1, .248, .54, .185, .04], ['broad', 1.1, .30, .54, .15, .025], ['small', 1, .20, .40, .25, .12], ['column', 1.2, .235, .42, .22, .03], ['column', .82, .33, .28, .13, .03], ['cone', 1, .37, .18, .19, .04], ['umbrella', .95, .27, .38, .18, .03]];
const h = (x, z, k) => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + k * 37.7) * 43758.5453) % 1;
const GLSL = `float th(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float tn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y); }`;
class Geo3 {                                 // position, normal, colour, part (0 leaf mass, 1 bark, 2 leaf card), uv
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.u = []; this.i = []; }
  v(p, n, c, t, u = 0, w = 0) { this.p.push(...p); this.n.push(...n); this.c.push(...c); this.t.push(t); this.u.push(u, w); return this.t.length - 1; }
  limb(a, b, r0, r1, sides, col) { const d = new THREE.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]).normalize(), x = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), y = d.clone().cross(x), s = this.t.length;
    for (let i = 0; i <= sides; i++) { const A = i/sides*Math.PI*2, q = x.clone().multiplyScalar(Math.cos(A)).addScaledVector(y, Math.sin(A)), n = [q.x, q.y, q.z]; for (const [e, r] of [[a, r0], [b, r1]]) this.v([e[0]+q.x*r, e[1]+q.y*r, e[2]+q.z*r], n, col, 1, i/sides); }
    for (let i = 0; i < sides; i++) { const j = s+i*2; this.i.push(j, j+2, j+1, j+1, j+2, j+3); } }
  // a lumpy ball; mid is the crown centre, used for the light: outer and upper leaves are brighter
  lump([cx, cy, cz], [rx, ry, rz], mid, S, detail, seed, grow = 1) { const g = new THREE.IcosahedronGeometry(1, detail), q = g.attributes.position, m = new Map(), v = new THREE.Vector3(), ids = [];
    for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`; let id = m.get(key); if (id === undefined) { const k = grow * (.86 + .28*h(v.x*3+seed, v.y*5+v.z*7, seed)), x = cx+v.x*rx*k, y = cy+v.y*ry*k, z = cz+v.z*rz*k, up = (y-(mid-S))/(2*S), a = .55 + .5*up + .16*(h(v.y*9, v.x*4+v.z, seed+3)-.5), n = v.clone().multiply(new THREE.Vector3(1, .85, 1)); n.y += .22; n.normalize(); id = this.v([x, y, z], [n.x, n.y, n.z], [a, a, a*.94], 0); m.set(key, id); } ids.push(id); }
    for (let i = 0; i < ids.length; i += 3) this.i.push(ids[i], ids[i+1], ids[i+2]); }
  card(p, n, size, col, spin, tilt) { const N = new THREE.Vector3(...n), T = new THREE.Vector3(h(spin, 1, 1)-.5, h(spin, 2, 1)-.5, h(spin, 3, 1)-.5).cross(N).normalize(), F = N.clone().addScaledVector(T, tilt).normalize(), X = T.clone().cross(F).normalize().multiplyScalar(size), Y = X.clone().cross(F).normalize().multiplyScalar(size), s = this.t.length;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.v([p[0]+X.x*a+Y.x*b, p[1]+X.y*a+Y.y*b, p[2]+X.z*a+Y.z*b], n, col, 2, a*.5+.5, b*.5+.5); this.i.push(s, s+1, s+2, s, s+2, s+3); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.t, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; }
}
const LUMPS = {
  broad: [[0, -.02, 0, .86], [.42, .22, .2, .58], [-.4, -.1, .34, .6], [-.1, .3, -.42, .55], [.3, -.3, -.38, .55]],
  plane: [[0, .05, 0, .82], [.45, .3, .1, .56], [-.42, .05, .36, .58], [-.12, .42, -.4, .54], [.3, -.32, -.42, .54]],
  small: [[0, 0, 0, .85], [.42, .12, .25, .55], [-.4, .1, -.2, .55]],
  column: [[0, -.35, 0, .62], [.08, .12, .05, .62], [0, .56, 0, .46]],
  umbrella: [[0, 0, 0, .9], [.48, .1, .2, .52], [-.45, .05, -.3, .55], [-.1, 0, .5, .5]], cone: [] };
function roots(G, tr, bark) { for (let i = 0; i < 5; i++) { const A = i*1.2566 + h(i, tr, 4)*.7, far = tr*(1.8 + .8*h(i, tr, 5)); G.limb([Math.cos(A)*tr*.55, .4, Math.sin(A)*tr*.55], [Math.cos(A)*far, -.05, Math.sin(A)*far], tr*.72, tr*.22, 6, bark); } }
function tree(name, hero) {
  const [cy, r, ry, tr] = SHAPE[name], G = new Geo3(), bark = name === 'plane' ? [.40, .37, .28] : name === 'umbrella' ? [.30, .17, .10] : name === 'column' ? [.24, .20, .15] : [.17, .125, .085], base = cy - ry;
  if (hero) { const fork = name === 'column' || name === 'cone' ? cy + ry*.3 : base + ry*.35; G.limb([0, 0, 0], [0, .5, 0], tr*1.45, tr*1.02, 8, bark); G.limb([0, .5, 0], [.05, fork, .03], tr*1.02, tr*.72, 8, bark); roots(G, tr, bark);
    if (name !== 'column' && name !== 'cone') for (let i = 0; i < 4; i++) { const A = i*1.57+.5, q = r*(.45+.15*(i%2)); G.limb([.05, fork-.35*(i%2), .03], [Math.cos(A)*q, cy+ry*(.05+.2*(i%2)), Math.sin(A)*q], tr*.5, tr*.16, 5, bark);
      // each bough forks again into two thinner ones
      for (const side of [-1, 1]) { const B = A + side*.6, u = q*1.25; G.limb([Math.cos(A)*q*.55, (fork + cy)/2, Math.sin(A)*q*.55], [Math.cos(B)*u, cy+ry*(.22+.12*side+.1*(i%2)), Math.sin(B)*u], tr*.22, tr*.06, 4, bark); } } }
  else G.limb([0, 0, 0], [0, base + ry*.45, 0], tr*1.15, tr*.75, 5, bark);
  if (name === 'cone') {                      // cedars and firs: stacked skirts of branches
    const n = hero ? 7 : 4; for (let i = 0; i < n; i++) { const f = i/n, y = cy - ry*.78 + 2*ry*.86*f, R = r*(1-f*.86), H = 2*ry/n*1.35, sides = hero ? 11 : 7, s = G.t.length, a0 = i*.7, dark = .52+.5*f; G.v([0, y+H*.8, 0], [0, 1, 0], [dark+.2, dark+.2, dark+.18], 0); for (let j = 0; j <= sides; j++) { const A = a0+(j%sides)/sides*6.2832, k = R*(.8+.34*h(j%sides, i, 3)); G.v([Math.cos(A)*k, y-H*.22*h(j%sides, i, 5), Math.sin(A)*k], [Math.cos(A)*.8, .55, Math.sin(A)*.8], [dark, dark, dark], 0); } for (let j = 0; j < sides; j++) G.i.push(s, s+j+2, s+j+1); for (let j = 0; j < sides-2; j++) G.i.push(s+1, s+j+2, s+j+3); }
  } else for (const [x, y, z, k] of LUMPS[name].slice(0, hero ? 9 : name === 'column' ? 3 : 2)) { const S = hero ? k : LUMPS[name].length > 2 && k > .8 ? k*1.12 : k*1.05; G.lump([x*r, cy+y*ry, z*r], [r*S, ry*S, r*S], cy, ry, hero ? 1 : 1, k*7+x, hero ? .74 : 1); }
  if (hero) { let n = { broad: 118, plane: 128, small: 52, column: 96, cone: 84, umbrella: 96 }[name];
    for (let i = 0; i < n; i++) {              // cards sit on the outside of the lumps, spread evenly by the golden angle
      const a = i*2.39996, u = 1-2*(i+.5)/n, s = Math.sqrt(1-u*u); let p, nrm, size = r*(name === 'column' ? .52 : name === 'cone' ? .30 : .34)*(.8+.4*h(i, 1, 1));
      if (name === 'cone') { const f = (i+.5)/n, R = r*(1-f*.86)*(.72+.35*h(i, 3, 3)); p = [Math.cos(a)*R, cy-ry*.86+2*ry*.9*f, Math.sin(a)*R]; nrm = new THREE.Vector3(Math.cos(a), .5, Math.sin(a)); size *= 1.2-f*.5; }
      else { const L = LUMPS[name], [lx, ly, lz, k] = L[i % L.length], d = [Math.cos(a)*s, u, Math.sin(a)*s]; p = [(lx+d[0]*k*.95)*r, cy+(ly+d[1]*k*.95)*ry, (lz+d[2]*k*.95)*r]; nrm = new THREE.Vector3(p[0]/r, (p[1]-cy)/ry*.85, p[2]/r); if (nrm.length() < .55) continue; }
      nrm.y += .22; nrm.normalize(); const up = (p[1]-base)/(2*ry), b = .62+.5*up+.24*(h(i, 7, 2)-.5); G.card(p, [nrm.x, nrm.y, nrm.z], size, [b, b, b*.92], i, .5+.8*h(i, 5, 5)); } }
  return G.done();
}
// The same tree taken apart, for layers/felling.js. Trunk between two heights (model units), with a splintered end where broken
const BARK = name => name === 'plane' ? [.40, .37, .28] : name === 'umbrella' ? [.30, .17, .10] : name === 'column' ? [.24, .20, .15] : [.17, .125, .085], WOOD = [.66, .48, .27], HEART = [.45, .29, .15];
const forkOf = name => { const [cy, , ry] = SHAPE[name]; return name === 'column' || name === 'cone' ? cy + ry*.3 : cy - ry + ry*.35; };
function stem(name, y0, y1, jag = 0) {       // jag: 1 broken at the top, -1 broken at the bottom, 2 both
  const tr = SHAPE[name][3], fork = forkOf(name), G = new Geo3(), bark = BARK(name), radius = y => y < .5 ? tr*(1.45 - .86*y) : tr*(1.02 - .30*Math.min(1, (y - .5)/(fork - .5)));
  const ys = [y0, ...(y0 < .5 && y1 > .5 ? [.5] : []), y1]; for (let i = 1; i < ys.length; i++) G.limb([0, ys[i-1], 0], [0, ys[i], 0], radius(ys[i-1]), radius(ys[i]), 9, bark);
  if (y0 <= 0) roots(G, tr, bark);
  for (const [y, dir] of [[y1, 1], [y0, -1]]) { const broken = jag === dir || jag === 2; if (!broken && y <= 0) continue; const R = radius(y), N = 9, ring = i => { const a = i/N*Math.PI*2; return [Math.cos(a)*R, y, -Math.sin(a)*R]; };
    for (let i = 0; i < N; i++) { const A = ring(i), B = ring(i+1), up = broken ? (.35 + 1.5*h(i, y*7, 3))*R*dir : 0, M = [(A[0]+B[0])*.36, y + up, (A[2]+B[2])*.36];
      if (broken) { const s = G.t.length; G.v(A, [A[0]/R, .2, A[2]/R], WOOD, 1, i/N); G.v(B, [B[0]/R, .2, B[2]/R], WOOD, 1, (i+1)/N); G.v(M, [M[0]/R, .4*dir, M[2]/R], WOOD, 1, i/N); G.i.push(s, s+1, s+2, s+1, s, s+2); }      // splinters, seen from both sides
      const s = G.t.length; G.v([0, y + (broken ? R*.25*dir : 0), 0], [0, dir, 0], HEART, 1); G.v(A, [0, dir, 0], broken ? WOOD : HEART, 1); G.v(B, [0, dir, 0], broken ? WOOD : HEART, 1); dir > 0 ? G.i.push(s, s+1, s+2) : G.i.push(s, s+2, s+1); } }
  return G.done();
}
// The boughs: each lump of the crown (or tier of a conifer) with its limb and its leaves. {g, x, y, z (middle), rx, ry, from (where it leaves the trunk)}
function boughs(name, fallen) {      // fallen: the leafy mass is crushed smaller and shows more of its leaves
  const [cy, r, ry, tr] = SHAPE[name], out = [], bark = BARK(name), base = cy - ry, fork = forkOf(name), count = { broad: 118, plane: 128, small: 52, column: 96, cone: 84, umbrella: 96 }[name], L = LUMPS[name], n = name === 'cone' ? 6 : L.length;
  for (let k = 0; k < n; k++) {
    const G = new Geo3(); let at, rx, hy, from;
    if (name === 'cone') { const f = k/n, y = cy - ry*.78 + 2*ry*.86*f, R = r*(1 - f*.86), H = 2*ry/n*1.35, sides = 11, s = G.t.length, a0 = k*.7, dark = .52 + .5*f; G.v([0, y+H*.8, 0], [0, 1, 0], [dark+.2, dark+.2, dark+.18], 0);
      for (let j = 0; j <= sides; j++) { const A = a0 + (j%sides)/sides*6.2832, q = R*(.8 + .34*h(j%sides, k, 3)); G.v([Math.cos(A)*q, y - H*.22*h(j%sides, k, 5), Math.sin(A)*q], [Math.cos(A)*.8, .55, Math.sin(A)*.8], [dark, dark, dark], 0); }
      for (let j = 0; j < sides; j++) G.i.push(s, s+j+2, s+j+1); for (let j = 0; j < sides-2; j++) G.i.push(s+1, s+j+2, s+j+3); at = [0, y + H*.2, 0]; rx = R; hy = H/2; from = [0, y, 0]; }
    else { const [x, y, z, q] = L[k]; at = [x*r, cy + y*ry, z*r]; rx = r*q*.74; hy = ry*q*.74; from = [0, Math.min(fork, at[1] - hy*.5), 0];
      G.limb(from, at, tr*(k ? .5 : .7), tr*.14, 5, bark); G.lump(at, [r*q, ry*q, r*q], cy, ry, 1, q*7 + x, fallen ? .5 : .74); }
    const total = fallen ? count*2 : count;
    for (let i = 0; i < total; i++) {
      const a = i*2.39996, u = 1 - 2*(i+.5)/total, s = Math.sqrt(1 - u*u); let p, nrm, size = r*(name === 'column' ? .52 : name === 'cone' ? .30 : .34)*(.8 + .4*h(i, 1, 1));
      if (name === 'cone') { const f = (i+.5)/total; if (Math.min(n-1, Math.floor(f*n)) !== k) continue; const R = r*(1 - f*.86)*(.72 + .35*h(i, 3, 3)); p = [Math.cos(a)*R, cy - ry*.86 + 2*ry*.9*f, Math.sin(a)*R]; nrm = new THREE.Vector3(Math.cos(a), .5, Math.sin(a)); size *= 1.2 - f*.5; }
      else { if (i % L.length !== k) continue; const [lx, ly, lz, q] = L[k], d = [Math.cos(a)*s, u, Math.sin(a)*s]; p = [(lx + d[0]*q*.95)*r, cy + (ly + d[1]*q*.95)*ry, (lz + d[2]*q*.95)*r]; nrm = new THREE.Vector3(p[0]/r, (p[1]-cy)/ry*.85, p[2]/r); if (nrm.length() < .55) continue; }
      nrm.y += .22; nrm.normalize(); const up = (p[1] - base)/(2*ry), b = .62 + .5*up + .24*(h(i, 7, 2) - .5); G.card(p, [nrm.x, nrm.y, nrm.z], size, [b, b, b*.92], i, .5 + .8*h(i, 5, 5)); }
    out.push({ g: G.done(), x: at[0], y: at[1], z: at[2], rx, ry: hy, from });
  }
  return out;
}
function leafTexture() {                      // a spray of small leaves on a clear background
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let s = 5; const rnd = () => (s = s*16807 % 2147483647) / 2147483647;
  g.fillStyle = 'rgba(120,120,120,0.004)'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 230; i++) { const a = rnd()*6.28, d = Math.pow(rnd(), .62)*104, x = 128+Math.cos(a)*d, y = 128+Math.sin(a)*d, l = 150+rnd()*105; g.save(); g.translate(x, y); g.rotate(a+rnd()*2-1); g.fillStyle = `rgb(${l},${l},${l*.9})`; g.beginPath(); g.ellipse(0, 0, 11+rnd()*6, 5.5+rnd()*3, 0, 0, 7); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
export async function add(ctx) {
  const uTime = { value: 0 }, uHero = { value: new THREE.Vector3(0, 0, 0) }, leafTex = { value: leafTexture() }, species = await ctx.json('props/species').catch(() => ({}));
  // hero: draws the leaf cards. The middle version folds itself away inside the hero circle (its shadow stays: it is the hero's shadow too)
  const material = hero => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: hero ? THREE.DoubleSide : THREE.FrontSide }); m.customProgramCacheKey = () => 'tree' + hero;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTime, uHero, uLeaf: leafTex, uWind: windUniform });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; uniform float uTime, uWind; uniform vec3 uHero; varying float vPart; varying vec3 vO; varying vec2 vLf; varying vec3 vEye;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nif(aPart>.5&&aPart<1.5) vColor.rgb=color.rgb; vPart=aPart; vO=position; vLf=uv;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvEye=-mvPosition.xyz;').replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
 { vec2 o=instanceMatrix[3].xz; float w=smoothstep(1.5,9.,position.y)*.10*(aPart>.5&&aPart<1.5?.35:1.); float g=(sin(uTime*.7+o.x*.05+o.y*.04)*.5+.6)*uWind; transformed.xz+=w*max(uWind-1.,0.)*vec2(.72,.69)*.6; transformed.xz+=w*g*vec2(sin(uTime*1.3+o.x*.7+position.y*.25),cos(uTime*1.1+o.y*.7)); if(aPart>1.5) transformed.y+=.035*g*sin(uTime*2.6+position.x*3.+position.z*4.+o.x);
 ${hero ? '' : 'if(distance(o,uHero.xy)<uHero.z) transformed=vec3(0.,-3.,0.);'} }
#endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPart; varying vec3 vO; varying vec2 vLf; varying vec3 vEye; uniform sampler2D uLeaf;\n${GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
 if(vPart>1.5){ vec4 t=texture2D(uLeaf,vLf); if(t.a<.45) discard; diffuseColor.rgb*=t.r*1.28; }
 else if(vPart>.5){ float a=atan(vO.z,vO.x); float s=tn(vec2(a*7.,vO.y*1.6))*.6+tn(vec2(a*19.,vO.y*3.5))*.4; diffuseColor.rgb*=.62+.8*s;
   vec3 w=fwidth(vO); float fine=clamp(1.3-(w.x+w.y+w.z)*14.,0.,1.);
   if(vColor.r>.35&&vColor.r<.45){ float m=tn(vec2(a*4.,vO.y*3.2))*.7+tn(vec2(a*11.,vO.y*8.))*.3; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.58,.40),smoothstep(.56,.6,m)*.8); diffuseColor.rgb*=1.-.3*smoothstep(.36,.3,m); }      // plane trees shed their bark in patches
   else { float fur=tn(vec2(a*13.+tn(vec2(a*3.,vO.y*2.))*2.,vO.y*1.1)); diffuseColor.rgb*=1.-.55*smoothstep(.16,.0,abs(fur-.5))*fine+.18*smoothstep(.62,.8,fur)*fine; }      // furrows and ridges
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.15,.03),smoothstep(.55,.75,tn(vec2(a*5.,vO.y*6.)))*smoothstep(.9,.1,vO.y)*.75);      // moss at the foot
 }
 else { vec3 w3=fwidth(vO); float k=clamp(1.25-(w3.x+w3.y+w3.z)*1.3,0.,1.), f=1.; if(k>0.) f=mix(1.,.42+1.12*((tn(vO.xy*4.1)+tn(vO.yz*4.7+3.)+tn(vO.zx*4.3+7.)-1.5)*.62+.5),k); diffuseColor.rgb*=f${hero ? '*.6' : ''}; } `);
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#if NUM_DIR_LIGHTS > 0
 if(vPart>1.5||vPart<.5){ float back=pow(max(0.,dot(normalize(-vEye),directionalLights[0].direction)),3.); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.1,1.15,.55)*directionalLights[0].color*back*${hero ? '.3' : '.18'}; }      // the sun seen through the leaves
#endif`);
      if (hero) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);');   // cards are lit like the crown they belong to, not like flat sheets
    }; return m; };
  const mid = {}, best = {}, midM = material(false), heroM = material(true), farM = new THREE.MeshLambertMaterial(), low = new THREE.OctahedronGeometry(1.1, 0);
  for (const n of NAMES) mid[n] = tree(n, false); 
  { const p = low.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const a = .66+.36*(p.getY(i)+1.1)/2.2; c.push(a, a, a*.94); } low.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); farM.vertexColors = true; }
  // a trunk under each distant crown: without it, seen from the street, they are green shapes hanging in the air.
  // It is long enough to reach the ground under the umbrella pines too; under the other shapes its end is buried
  const farTree = (() => { const t = new THREE.CylinderGeometry(.09, .13, 4.9, 3, 1, true).translate(0, -3.35, 0).toNonIndexed(), crown = low.index ? low.toNonIndexed() : low, g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) { const extra = k === 'color' ? Array.from({ length: t.attributes.position.count }, () => [.34, .2, .16]).flat() : t.attributes[k].array; g.setAttribute(k, new THREE.Float32BufferAttribute([...crown.attributes[k].array, ...extra], 3)); } return g; })();
  const o = new THREE.Object3D(), col = new THREE.Color();
  let lifted = 0;                             // attribute aGround of the tree set up last (see lib/terrain.js)
  // Size and colour depend only on whole decimetres of the position, so every version of a tree agrees
  // ctx.treeTune(x, z), if a layer sets it: { y, h } or null. y: level of a terrace the tree stands on, instead of the ground; h: surveyed height in metres
  const tune = (a, b) => ctx.treeTune?.(a/10, b/10), raised = (g, l) => { if (!l.some(v => v)) return g; const q = g.clone(); q.setAttribute('aGround', new THREE.InstancedBufferAttribute(new Float32Array(l), 1)); return q; };
  function setup(sp, a, b) { const K = KIND[sp] || KIND[0], T = tune(a, b), S = SHAPE[K[0]], k = T?.h ? T.h/(S[0]+S[2])*(.88+h(a, b, 1)*.24) : (.8+h(a, b, 1)*.42)*K[1]; lifted = T?.y ? 4096+T.y : 0; o.rotation.set(0, h(a, b, 2)*6.28, 0); o.scale.set(k, k*(.94+h(a, b, 3)*.2), k); col.setHSL(K[2]+(h(a, b, 4)-.5)*K[5]*2, K[3]*(.88+h(a, b, 5)*.24), K[4]*(.85+h(a, b, 6)*.32)); return K[0]; }
  const id = (a, b) => (a+500000)*1000000 + (b+500000), dead = new Set(), midAt = new Map(), none = new THREE.Matrix4().makeScale(0, 0, 0);      // trees that were broken: layers/felling.js draws them
  const speciesAt = (s, i, a, b) => s ? s.charCodeAt(i) - 48 : Math.floor(h(a, b, 9)*4);
  const cells = new Map();                    // 40 m cells of trees in the detailed tiles, for the hero version
  function* near(t, g, e) {
    const n = t.t.length/2; if (!n) return; const mids = []; let key; for (const [k, v] of ctx.tiles.subs) if (v === t) key = k; const S = species[key], by = {}, mine = new Map();
    for (let i = 0; i < n; i++) { const x = t.t[2*i], z = t.t[2*i+1], a = Math.round(x*10), b = Math.round(z*10), sp = speciesAt(S, i, a, b), c = Math.floor(x/40)*4096+Math.floor(z/40); (by[KIND[sp]?.[0] || 'broad'] ||= []).push(x, z, sp); mine.get(c)?.push(x, z, sp) || mine.set(c, [x, z, sp]); if (i % 400 === 399) yield; }
    for (const [c, l] of mine) (cells.get(c) || cells.set(c, []).get(c)).push(l); const off = e.off; e.off = () => { off?.(); for (const [q, M] of mids) if (midAt.get(q)?.[0] === M) midAt.delete(q); for (const [c, l] of mine) { const q = cells.get(c); q.splice(q.indexOf(l), 1); if (!q.length) cells.delete(c); } }; stale = true;
    for (const name in by) { const l = by[name], up = []; for (let i = 0; i < l.length; i += 3) { const T = tune(Math.round(l[i]*10), Math.round(l[i+1]*10)); up.push(T?.y ? 4096+T.y : 0); } const M = new THREE.InstancedMesh(raised(mid[name], up), midM, l.length/3); for (let i = 0; i < l.length; i += 3) { setup(l[i+2], Math.round(l[i]*10), Math.round(l[i+1]*10)); o.position.set(l[i], 0, l[i+1]); o.updateMatrix(); const q = id(Math.round(l[i]*10), Math.round(l[i+1]*10)); M.setMatrixAt(i/3, dead.has(q) ? none : o.matrix); M.setColorAt(i/3, col); midAt.set(q, [M, i/3]); mids.push([q, M]); if (i % 450 === 447) yield; } M.castShadow = M.receiveShadow = true; M.computeBoundingSphere(); g.add(M); yield; }
  }
  function* far(t, g) {
    const n = t.t.length/2; if (!n) return; const S = species[g.userData.k], X = g.position.x, Z = g.position.z, up = Array.from({ length: n }, (_, i) => { const T = tune(Math.round((t.t[2*i]*.1+X)*10), Math.round((t.t[2*i+1]*.1+Z)*10)); return T?.y ? 4096+T.y : 0; }), M = new THREE.InstancedMesh(raised(farTree, up), farM, n);
    for (let i = 0; i < n; i++) { const x = t.t[2*i]*.1, z = t.t[2*i+1]*.1, a = Math.round((x+X)*10), b = Math.round((z+Z)*10), q = SHAPE[setup(speciesAt(S, i, a, b), a, b)]; o.position.set(x, q[0]*o.scale.y, z); o.scale.set(o.scale.x*q[1], o.scale.y*q[2], o.scale.z*q[1]); o.updateMatrix(); M.setMatrixAt(i, dead.has(id(a, b)) ? none : o.matrix); M.setColorAt(i, col); if (i % 300 === 299) yield; }
    M.computeBoundingSphere(); g.add(M); M.userData.tree = true; M.userData.src = { t: t.t, X, Z }; (ctx.farTrees ||= []).push(M); yield;
  }
  ctx.detail.push(near); ctx.far.push(far);
  // ---- hero trees: the nearest ones, refilled when the player has moved a little
  const CAP = 280, pool = {}; let stale = true, hx = 1e9, hz = 1e9, lastR = -1, lastCap = -1; const found = [];      // leaf cards: radius and count from «Vegetazione ed erba» and the adaptive distance
  for (const n of NAMES) { const M = pool[n] = new THREE.InstancedMesh(best[n] = tree(n, true), heroM, CAP); best[n].setAttribute('aGround', new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1)); M.count = 0; M.setColorAt(0, col); M.instanceColor.setUsage(THREE.DynamicDrawUsage); M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); M.frustumCulled = false; M.receiveShadow = true; M.castShadow = false; ctx.scene.add(M); }
  function refill(x, z, R, cap) {
    let n = 0; for (let i = Math.floor((x-R)/40); i <= Math.floor((x+R)/40); i++) for (let j = Math.floor((z-R)/40); j <= Math.floor((z+R)/40); j++) for (const l of cells.get(i*4096+j) || []) for (let q = 0; q < l.length; q += 3) { const d = Math.hypot(l[q]-x, l[q+1]-z); if (d < R && !(dead.size && dead.has(id(Math.round(l[q]*10), Math.round(l[q+1]*10))))) { const f = found[n] ||= { x: 0, z: 0, s: 0, d: 0 }; f.x = l[q]; f.z = l[q+1]; f.s = l[q+2]; f.d = d; n++; } }
    for (let i = n; i < found.length; i++) found[i].d = 1e9; found.sort((a, b) => a.d-b.d); if (n > cap) { R = found[cap].d; n = cap; } for (const k of NAMES) pool[k].count = 0;
    for (let i = 0; i < n; i++) { const f = found[i], M = pool[setup(f.s, Math.round(f.x*10), Math.round(f.z*10))]; M.geometry.attributes.aGround.array[M.count] = lifted; o.position.set(f.x, 0, f.z); o.updateMatrix(); M.setMatrixAt(M.count, o.matrix); M.setColorAt(M.count++, col); }
    for (const k of NAMES) { const M = pool[k]; M.visible = M.count > 0; M.instanceMatrix.needsUpdate = M.instanceColor.needsUpdate = M.geometry.attributes.aGround.needsUpdate = true; } uHero.value.set(x, z, R);
  }
  // ---- for layers/felling.js: what stands at (x, z), taking it out of the three versions, and its parts to build it again
  const made = {};
  ctx.trees = {
    material: heroM,
    at(x, z) {
      for (const l of cells.get(Math.floor(x/40)*4096 + Math.floor(z/40)) || []) for (let q = 0; q < l.length; q += 3) if (Math.abs(l[q]-x) < .06 && Math.abs(l[q+1]-z) < .06) {
        const a = Math.round(x*10), b = Math.round(z*10), name = setup(l[q+2], a, b), S = SHAPE[name];
        return { x: l[q], z: l[q+1], name, k: o.scale.x, ky: o.scale.y, yaw: o.rotation.y, color: col.clone(), lift: lifted, cy: S[0], r: S[1], ry: S[2], tr: S[3] };
      }
      return null;
    },
    hide(x, z) {
      const q = id(Math.round(x*10), Math.round(z*10)); if (dead.has(q)) return; dead.add(q); stale = true;
      const m = midAt.get(q); if (m) { m[0].setMatrixAt(m[1], none); m[0].instanceMatrix.needsUpdate = true; }
      for (const M of ctx.farTrees || []) { const s = M.userData.src; if (!s || !M.parent || x < s.X - 1 || x > s.X + 501 || z < s.Z - 1 || z > s.Z + 501) continue;
        for (let i = 0; i < s.t.length/2; i++) if (id(Math.round((s.t[2*i]*.1+s.X)*10), Math.round((s.t[2*i+1]*.1+s.Z)*10)) === q) { M.setMatrixAt(i, none); M.instanceMatrix.needsUpdate = true; } }
    },
    stem: (name, y0, y1, jag) => stem(name, y0, y1, jag), boughs: (name, fallen) => (made[name + !!fallen] ||= boughs(name, fallen)).map(p => ({ ...p, g: p.g.clone() })),      // built once per shape
    species: NAMES,
  };
  let k = 0; return (dt, now) => {
    uTime.value = now % 3600; const p = ctx.camera.position;
    if ((k += dt) < .2) return; k = 0; const g = ctx.gfx, maxV = g ? g.maxViewDistance() : 600;
    const R = ctx.touch ? Math.min(1400, Math.max(700, maxV * 3.5)) : Math.min(3200, Math.max(1200, maxV * 5.4));       // distant trees follow the view distance
    for (const m of ctx.farTrees || []) { const q = m.parent.position; m.visible = Math.hypot(q.x + 250 - p.x, p.y, q.z + 250 - p.z) < R; }
    const q = ctx.quality;
    const r = p.y > 70 ? 0 : g ? Math.round(g.vegRadius() / 2) * 2 : ctx.fine ? 130 : q === 2 ? 70 : q === 1 ? 45 : 24;
    const cap = g ? Math.round(g.vegCap() / 10) * 10 : ctx.fine ? CAP : q === 2 ? 150 : q === 1 ? 70 : 30;
    if (r !== lastR || cap !== lastCap) { lastR = r; lastCap = cap; stale = true; }
    if (r === 0) { if (uHero.value.z) refill(p.x, p.z, 0, 0); hx = 1e9; return; }
    if (stale || Math.hypot(p.x-hx, p.z-hz) > 9) { stale = false; hx = p.x; hz = p.z; refill(p.x, p.z, r, Math.min(CAP, cap)); }
  };
}
