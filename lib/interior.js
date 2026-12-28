import * as THREE from 'three';
import { cachedMaterial, colorKey, optionsKey } from './mat-cache.js';

// Local materials shared by walk-in rooms. The UVs are expressed in metres so
// seams and grain stay the same size when the room or furniture is resized.
const maps = new Map();
const random = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
function canvas(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size, random(2917));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function grain(g, n, rnd, amount) {
  const img = g.getImageData(0, 0, n, n), a = img.data;
  for (let i = 0; i < a.length; i += 4) {
    const v = (rnd() - .5) * amount;
    for (let j = 0; j < 3; j++) a[i + j] = Math.max(0, Math.min(255, a[i + j] + v));
  }
  g.putImageData(img, 0, 0);
}
export function surfaceTexture(kind) {
  if (maps.has(kind)) return maps.get(kind);
  const t = canvas(512, (g, n, rnd) => {
    g.fillStyle = '#e7e1d7'; g.fillRect(0, 0, n, n);
    if (kind === 'brick') {
      g.fillStyle = '#9b8974'; g.fillRect(0, 0, n, n);
      const palette = ['#9b795d', '#a88568', '#aa8064', '#b08b70', '#9c7658', '#b4957b'];
      for (let row = 0; row < 12; row++) for (let col = -1; col <= 4; col++) {
        const x = col * 128 + (row % 2) * 64, y = row * n / 12;
        g.fillStyle = palette[Math.floor(rnd() * palette.length)]; g.fillRect(x+2, y+1, 124, n/12-3);
        g.fillStyle = '#ecd6ac30'; g.fillRect(x+2, y+1, 124, 1);
        g.fillStyle = '#291a1525'; g.fillRect(x+2, y+n/12-4, 124, 2);
      }
    } else if (kind === 'wood') {
      g.fillStyle = '#a48c73'; g.fillRect(0, 0, n, n);
      for (let k=0;k<900;k++) { const y=rnd()*n; g.strokeStyle = rnd()<.5?'#5c453519':'#ead9b81f'; g.lineWidth=.4+rnd()*2.2; g.beginPath(); g.moveTo(0,y); g.bezierCurveTo(n*.3,y+Math.sin(k)*3,n*.7,y-Math.sin(k*.7)*3,n,y); g.stroke(); }
    } else if (kind === 'terrazzo' || kind === 'stone' || kind === 'marble') {
      const marble = kind === 'marble';
      g.fillStyle = marble ? '#ded8cc' : kind==='terrazzo'?'#b9ab99':'#d0c8b7'; g.fillRect(0,0,n,n);
      if (marble) {
        for (let i = 0; i < 80; i++) { const x=rnd()*n,y=rnd()*n;g.strokeStyle = ['#88847c20','#99847425','#b69d8720'][i%3];g.lineWidth=.2+rnd()*2;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+66,y-140,x+95,y+100,x+180,y+64);g.stroke(); }
      } else for(let i=0;i<6500;i++){const x=rnd()*n,y=rnd()*n,s=kind==='terrazzo'?1+rnd()*4:.5+rnd()*1.8;g.fillStyle=['#7b695a38','#ece3d653','#442e1d18','#9e897c58'][i%4];g.fillRect(x,y,s,s*(.5+rnd()));}
      if (kind==='terrazzo') { g.strokeStyle='#7d716360';g.lineWidth=1.5; for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*128,0);g.lineTo(i*128,n);g.moveTo(0,i*128);g.lineTo(n,i*128);g.stroke();} }
    } else {
      for(let i=0;i<160;i++){const x=rnd()*n,y=rnd()*n,r=8+rnd()*90;const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,i%2?'#7665550b':'#ffffff21');gr.addColorStop(1,'#ffffff00');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);}
    }
    grain(g, n, rnd, kind==='wood'?17:kind==='brick'?25:10);
  });
  maps.set(kind,t);return t;
}
export function material(kind, color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, map: surfaceTexture(kind), roughness: kind==='wood'?.72:.92, metalness: 0, side: THREE.DoubleSide, ...options });
}
// Cached immutable variant for pieces that are never lamp-lit or recoloured (shop fronts). Rooms keep using
// material() above, because lampLit() mutates the emissive fields of the materials it finds in a room.
export function sharedMaterial(kind, color, options = {}) {
  const key = `interior:${kind}:${colorKey(color)}:${optionsKey(options)}`;
  return cachedMaterial(key, () => material(kind, color, options));
}
export function scaleSurfaceUV(geometry, kind) {
  const p=geometry.attributes.position, n=geometry.attributes.normal, uv=geometry.attributes.uv;
  if (!p || !n || !uv) return geometry;
  // Brick texture spans 1.2 x 1.1 metres; the other surfaces repeat near a metre.
  const sx=kind==='brick'?1.2:kind==='wood'?1.3:1.2, sy=kind==='brick'?1.08:kind==='wood'?1.1:1.2;
  for(let i=0;i<p.count;i++) {
    const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));
    const u=ax>ay&&ax>az?p.getZ(i):p.getX(i),v=ay>ax&&ay>az?p.getZ(i):p.getY(i);
    uv.setXY(i,u/sx,v/sy);
  }
  return geometry;
}
// Compose a family of original tobacco product labels in one atlas. Each cell
// is independently addressable, avoiding one material for every package.
let labels;
export function packageAtlas() {
  if(labels) return labels;
  labels=canvas(1024,(g,n,rnd)=>{
    const colors=['#994442','#315267','#bb985e','#68786b','#d5d0c0','#6c5a73','#516375','#c3ae77'];
    const names=['ORIGINE','VALLE','VIRGINIA','CLASSICO','AROMA','RISERVA','LIEVE','BRUNO'];
    for(let i=0;i<16;i++) {
      const x=(i%4)*256,y=Math.floor(i/4)*256,c=colors[i%8];
      g.fillStyle='#e7e0d0';g.fillRect(x,y,256,256);g.fillStyle=c;g.fillRect(x+8,y+8,240,148);
      g.strokeStyle='#e3c28a';g.lineWidth=3;g.strokeRect(x+17,y+17,222,130);
      g.fillStyle='#f3e8d6';g.font='600 25px Georgia,serif';g.textAlign='center';g.fillText(names[i%8],x+128,y+64);
      g.font='16px Georgia,serif';g.fillText(i<8?'TABACCO':'CARTINE',x+128,y+102);g.fillStyle='#d2b37d';g.beginPath();g.arc(x+128,y+127,8,0,Math.PI*2);g.fill();
      g.fillStyle='#38342f';g.fillRect(x+15,y+174,226,65);g.fillStyle='#e9e4dc';g.font='600 17px sans-serif';g.fillText('PRODOTTO',x+128,y+201);g.font='14px sans-serif';g.fillText('ETICHETTA · 20',x+128,y+221);
    }
  });labels.wrapS=labels.wrapT=THREE.ClampToEdgeWrapping;return labels;
}
export function packageGeometry(w,h,d,index) {
  const geo=new THREE.BoxGeometry(w,h,d),uv=geo.attributes.uv;
  const u=(index%4)/4,v=(3-Math.floor(index/4))/4;
  for(let i=0;i<uv.count;i++)uv.setXY(i,u+.003+uv.getX(i)*.244,v+.003+uv.getY(i)*.244);
  return geo;
}
export function addGround(mesh, height) {
  if (!mesh.geometry?.attributes.position) return mesh;
  const a=new Float32Array(mesh.geometry.attributes.position.count);a.fill(4096+height);
  mesh.geometry.setAttribute('aGround',new THREE.BufferAttribute(a,1));return mesh;
}

// A doorway carves a screen-space opening into the existing map facade.
// First the visible aperture writes stencil, then its depth is cleared so the
// real room renders with normal depth testing. Far furniture cannot cover a
// near counter and objects in front of the portal retain their depth.
export function portalDepthReset(parent) {
  const mat=new THREE.ShaderMaterial({
    vertexShader:'void main(){ gl_Position=vec4(position.xy,1.0,1.0); }',
    fragmentShader:'void main(){ gl_FragColor=vec4(0.0); }',
    depthTest:true,depthWrite:true,depthFunc:THREE.AlwaysDepth,colorWrite:false,
    stencilWrite:true,stencilRef:1,stencilFunc:THREE.EqualStencilFunc,
    stencilFail:THREE.KeepStencilOp,stencilZFail:THREE.KeepStencilOp,stencilZPass:THREE.KeepStencilOp,
  });
  mat.userData.noTerrain=true;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);m.renderOrder=811;m.frustumCulled=false;m.visible=false;m.matrixAutoUpdate=false;m.updateMatrix();parent.add(m);return m;
}
