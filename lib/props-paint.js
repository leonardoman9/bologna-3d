// Everything painted flat on the road: lines, crossings, symbols, manholes, repairs. One mesh per tile, one material.
// Shapes are computed in the shader from metres along and across each quad, so edges stay sharp at any distance.
import * as THREE from 'three';
// [half width, colour code] by type; the numbers are those written by tools/build-props.mjs
export const TYPE = { line: 0, dash: 1, double: 2, zebra: 3, stop: 4, give: 5, yellow: 6, arrow: 7, bike: 8, blue: 9, dots: 10, lane: 11, thirty: 12, pit: 13, yellowDash: 14, thin: 15, stopWord: 16, bikeCross: 17, manhole: 18, drain: 19, patch: 20 };
const HALF = [.075, .075, .24, 1.5, .25, .36, .075, .62, .55, .06, .25, .7, 1.05, .68, .075, .055, 1.15, 1.1, .36, .28, 1];
const CELL = { bike: 8, thirty: 9, stopWord: 10, manhole: 11, drain: 0 };       // arrows use their own mask, 1 to 7
function symbols() {
  const c = document.createElement('canvas'), S = 256; c.width = 1024; c.height = 768; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 768);
  const cell = (n, f) => { g.save(); g.translate(n % 4 * S, Math.floor(n / 4) * S); g.beginPath(); g.rect(2, 2, S-4, S-4); g.clip(); g.fillStyle = g.strokeStyle = '#fff'; f(); g.restore(); };
  const tri = (...p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i+1]); g.fill(); };
  for (let m = 1; m < 8; m++) cell(m, () => { // the cell is stretched about 3.5 times along the road, as real arrows are
    g.fillRect(116, m === 2 ? 90 : 118, 24, 132); if (m & 2) { g.fillRect(116, 60, 24, 80); tri(128, 8, 84, 88, 172, 88); }
    for (const s of [m & 1 ? -1 : 0, m & 4 ? 1 : 0]) if (s) { g.lineWidth = 20; g.beginPath(); g.moveTo(128, 180); g.quadraticCurveTo(128, 122, 128 + s*50, 112); g.stroke(); tri(128 + s*46, 78, 128 + s*46, 146, 128 + s*108, 104); } });
  cell(8, () => { g.lineWidth = 13; for (const x of [70, 186]) { g.beginPath(); g.arc(x, 165, 42, 0, 7); g.stroke(); } g.lineWidth = 12; g.lineJoin = 'round'; g.beginPath(); g.moveTo(70, 165); g.lineTo(104, 96); g.lineTo(168, 96); g.lineTo(126, 165); g.closePath(); g.moveTo(186, 165); g.lineTo(162, 74); g.lineTo(190, 70); g.moveTo(126, 165); g.lineTo(98, 78); g.moveTo(80, 78); g.lineTo(116, 78); g.stroke(); });
  cell(9, () => { g.lineWidth = 17; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke(); g.font = 'bold 138px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('30', 128, 136); });
  cell(10, () => { g.font = 'bold 200px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(128, 136); g.scale(.48, 1.2); g.fillText('STOP', 0, 0); g.restore(); });
  cell(11, () => { g.fillStyle = '#777'; g.fillRect(0, 0, S, S); g.strokeStyle = '#333'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke(); g.fillStyle = '#aaa'; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if (Math.hypot(i-4, j-4) < 4) g.fillRect(28 + i*22 + (j%2)*8, 32 + j*22, 13, 9); });
  cell(0, () => { g.fillStyle = '#666'; g.fillRect(0, 0, S, S); g.fillStyle = '#0a0a0a'; for (let i = 0; i < 7; i++) { g.fillRect(24, 24 + i*31, 96, 17); g.fillRect(136, 24 + i*31, 96, 17); } });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
export function paintMaterial() {
  // Custom blending keeps the paint in the opaque queue, right after the ground, where depth is not yet written
  const m = new THREE.MeshLambertMaterial({ depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const tex = { value: symbols() };
  m.onBeforeCompile = s => { s.uniforms.uSym = tex;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP; attribute vec2 aQ; varying vec4 vP; varying vec2 vQ, vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = aP; vQ = aQ; vW = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uSym; varying vec4 vP; varying vec2 vQ, vW;
float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
float box1(float d, float w){ return clamp(d/w+.5,0.,1.); }
float pulse(float x, float on, float per, float w){ float f=mod(x,per); return mix(clamp(min(f,on-f)/w+.5,0.,1.), on/per, clamp(w/per*1.6-.4,0.,1.)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float u=vP.x, v=vP.y, k=floor(vP.z+.5), e=vP.w, L=vQ.x, hw=vQ.y; vec2 w=max(fwidth(vP.xy),vec2(1e-4)); float a=box1(hw-abs(v),w.y)*box1(min(u,L-u),w.x); vec3 c=vec3(.80,.80,.77);
  float worn=smoothstep(.12,.62,nn(vW*2.3)*.6+nn(vW*11.)*.4);
  if(k==1.||k==14.) a*=pulse(u+e*.1,3.,7.5,w.x);
  else if(k==2.) a*=box1(abs(v)-.09,w.y);
  else if(k==3.) a*=pulse(u-mod(L,1.)*.5+.25,.5,1.,w.x);
  else if(k==5.) { float f=abs(mod(u,.7)-.35); a*=box1(.3*(v+hw)/(2.*hw)-f,w.x*1.3); }
  else if(k==10.) a*=pulse(u,.5,1.,w.x);
  else if(k==11.||k==17.) { c=vec3(.30,.10,.07); a*=.72; }
  else if(k==13.) { float d=max(abs(v),abs(u-L*.5)); float rim=smoothstep(hw-.16-w.y,hw-.14,d); c=mix(mix(vec3(.13,.095,.06),vec3(.20,.15,.10),nn(vW*7.)),vec3(.36,.33,.29),rim); worn=1.; }
  else if(k==18.) { float r=length(vec2(u-L*.5,v)); a=box1(hw-r,w.x); c=vec3(texture2D(uSym,vec2((3.+.5+v/hw*.48)/4.,(0.+.5+(u-L*.5)/hw*.48)/3.)).r*.28+.02); worn=1.; }
  else if(k==19.) { c=vec3(texture2D(uSym,vec2((.5+v/hw*.46)/4.,(2.+.5+(u/L-.5)*.92)/3.)).r*.3); worn=1.; }
  else if(k==20.) { float d=min(hw-abs(v),min(u,L-u)); c=mix(vec3(.045),vec3(.085,.084,.083)*(.85+.3*nn(vW*9.)),smoothstep(.03,.07,d)); a*=.9; worn=1.; }
  else if(k==7.||k==8.||k==12.||k==16.) { float n=k==7.?e:k==8.?8.:k==12.?9.:10.; vec2 q=vec2(v/hw*.5+.5,u/L)*.96+.02; a*=smoothstep(.35,.65,texture2D(uSym,(vec2(mod(n,4.),2.-floor(n/4.))+q)/vec2(4.,3.)).r); }
  if(k==6.||k==14.) c=vec3(.80,.50,.05); if(k==9.) c=vec3(.09,.20,.46); if(k==0.||k==1.||k==2.||k==15.) a*=.92;
  diffuseColor=vec4(c,a*mix(.45,1.,worn)); if(diffuseColor.a<.01) discard; }`); };
  return m;
}
export class Paint {
  constructor() { this.pos = []; this.p = []; this.q = []; this.idx = []; }
  add(t, e, ax, az, bx, bz, hw = HALF[t]) {
    const L = Math.hypot(bx-ax, bz-az) || 1e-3, dx = (bx-ax)/L, dz = (bz-az)/L, m = hw + .03, n = this.pos.length / 3;   // a little margin so the edge can be smoothed
    const S = Math.ceil(L / 12); for (let i = 0; i <= S; i++) { const u = L*i/S; for (const v of [-m, m]) { this.pos.push(ax+dx*u-dz*v, 0, az+dz*u+dx*v); this.p.push(u, v, t, e); this.q.push(L, hw); } }   // cut every 12 m to follow slopes
    for (let i = 0; i < S; i++) { const j = n + i*2; this.idx.push(j, j+1, j+2, j+1, j+3, j+2); }
  }
  mesh(m, order) {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3, nor = new Int8Array(n*4); for (let i = 1; i < n*4; i += 4) nor[i] = 127;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(this.p, 4)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(this.q, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(this.idx);
    const o = new THREE.Mesh(g, m); o.renderOrder = order; o.receiveShadow = true; return o;
  }
}
