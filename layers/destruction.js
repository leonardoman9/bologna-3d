import * as THREE from 'three';
import { VehicleFX } from '../lib/vehicle-fx.js';
import { Pieces } from '../lib/debris-pieces.js';
import { prewarmLater } from '../lib/prewarm.js';
import { destructionOn } from '../lib/damage-switch.js';

// Local damage on solid, streamed facades. The wall collision remains solid;
// masonry sheds solid fragments (rigid bodies; only the finest splinters are particles) rather than deleting the real building footprint.
function scorchTexture() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const c=canvas.getContext('2d');const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};let seed=709;
  c.translate(128,128);
  const edge=[]; for(let i=0;i<36;i++){const a=i/36*Math.PI*2,r=82+random()*24;edge.push([Math.cos(a)*r,Math.sin(a)*r]);}
  c.beginPath();edge.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle='#95694c';c.fill();
  c.save();c.clip();c.fillStyle='#bba08a';c.fillRect(-128,-128,256,256);
  for(let row=-5;row<5;row++) for(let col=-5;col<5;col++){const x=col*42+(row%2)*21,y=row*23;const k=100+Math.floor(random()*55);c.fillStyle=`rgb(${k+32},${k-15},${k-35})`;c.fillRect(x+2,y+2,38,19);}
  const shade=c.createRadialGradient(0,0,8,0,0,105);shade.addColorStop(0,'rgba(40,23,15,.88)');shade.addColorStop(.4,'rgba(62,36,23,.4)');shade.addColorStop(1,'rgba(100,70,43,0)');c.fillStyle=shade;c.fillRect(-128,-128,256,256);c.restore();
  c.lineWidth=2;c.strokeStyle='#594334';for(let i=0;i<12;i++){const a=i/12*Math.PI*2;const r=60+random()*25; c.beginPath();c.moveTo(Math.cos(a)*r,Math.sin(a)*r);for(let j=1;j<=4;j++){const v=r+j*12,t=a+(random()-.5)*.24;c.lineTo(Math.cos(t)*v,Math.sin(t)*v);}c.stroke();}
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function glassTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const c=canvas.getContext('2d');c.translate(128,128);
  const pts=Array.from({length:16},(_,i)=>{const a=i/16*Math.PI*2,r=57+((i*37)%29);return [Math.cos(a)*r,Math.sin(a)*r];});
  c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle='#242627';c.fill();c.strokeStyle='#b8c5c6';c.lineWidth=2;c.stroke();
  for(let i=0;i<pts.length;i++){const a=i/pts.length*Math.PI*2, p=pts[i],q=pts[(i+1)%pts.length],r=105+((i*13)%18);c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(Math.cos(a+.13)*r,Math.sin(a+.13)*r);c.lineTo(q[0],q[1]);c.closePath();c.fillStyle=i%3===0?'rgba(181,204,208,.65)':'rgba(72,90,93,.35)';c.fill();c.stroke();}
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;return t;
}
const rand=Math.random, limit=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export async function add(ctx){
  const {scene,geo,camera}=ctx, o=new THREE.Object3D(), color=new THREE.Color();
  const SCARS=96, FRAGMENTS=180, fx=ctx.fx=new VehicleFX(ctx);
  const scars=Array.from({length:SCARS},()=>({on:false,x:0,y:0,z:0,nx:0,nz:0,w:0,h:0,age:0,glass:false}));
  const chunks=Array.from({length:FRAGMENTS},()=>({on:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,size:0,spin:0,angle:0,age:0,life:0,tint:0}));
  const pool=(geo,mat,n)=>{const mesh=new THREE.InstancedMesh(geo,mat,n);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;scene.add(mesh);return mesh;};
  const marks=pool(new THREE.PlaneGeometry(1,1),new THREE.MeshLambertMaterial({map:scorchTexture(),transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}),SCARS);
  const glass=pool(new THREE.PlaneGeometry(1,1),new THREE.MeshLambertMaterial({map:glassTexture(),transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}),SCARS);
  const masonry=pool(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial(),FRAGMENTS);masonry.receiveShadow=true;
  let stamp=0,fragmentIndex=0,dirty=false,px=Infinity,pz=Infinity,frame=0,clock=0;
  const lumps=new Pieces(ctx,[20,40,64]);
  const stats={crashes:0,marks:0,fragments:0,pieces:0,smoke:0,ms:0};ctx.destruction={stats,pieces:lumps};
  // first crash marks, glass, dust and skid trails: programs and pipelines made ready in the background
  prewarmLater(ctx, () => [marks, glass, masonry, lumps.mesh, fx.p.m, fx.s.m, fx.sd.m, fx.loose[0].m], 3200);
  // Broken plaster and brick as solid lumps. They start clear of the wall, and over the roof of the car that is pressed against it.
  function lump(e,nx,nz,quality){const v=e.vehicle,size=.08+rand()*.13,sy=size*(.45+rand()*.3),off=.1+size*.6+rand()*.15,along=(rand()-.5)*1.2;
    const x=e.x+nx*off-nz*along,z=e.z+nz*off+nx*along;let y=.35+rand()*.8;
    if(v?.hl){const dx=x-v.x,dz=z-v.z,s=Math.sin(v.yaw),c=Math.cos(v.yaw);if(Math.abs(dx*-s+dz*-c)<v.hl+size&&Math.abs(dx*c-dz*s)<v.hw+size){const t=v.t?.kind;y=(t==='bus'?3:v.t?.two?1.1:1.45)+.1+rand()*.4;}}
    if(geo.inBuilding(x,z)||ctx.physics?.crossed(e.x+nx*.09,e.z+nz*.09,x,z,y))return;
    const out=.6+rand()*Math.min(5,e.speed*.3);
    lumps.add(x,y,z,rand()*6.28,size,sy,size*(.7+rand()*.3),size*sy*size*1800,color.setHex(rand()>.5?0x9a6b45:0xc2a58c),nx*out+(rand()-.5)*2,.6+rand()*Math.min(3.5,e.speed*.22),nz*out+(rand()-.5)*2,'stone');
  }
  function puff(x,y,z,vx,vz,tint=0x9b8270,size=.55){fx.smoke(x,y,z,vx,.5,vz,size*.62,1.2+rand()*.65,tint,.55,1.6);}
  function burst(e,masonryHit){const quality=[.4,.65,1][ctx.quality]??1, n=Math.ceil(Math.min(30,5+e.speed*1.1)*quality);const nx=e.nx||0,nz=e.nz||0;
    // wall normal: towards the side the hit came from (a zero normal would throw lumps into the house)
    if(masonryHit&&(nx||nz))for(let i=0,k=Math.ceil(Math.min(14,2+e.speed*.6)*quality);i<k;i++)lump(e,nx,nz,quality);
    for(let i=0;i<n;i++){const p=chunks[fragmentIndex];fragmentIndex=(fragmentIndex+1)%FRAGMENTS;Object.assign(p,{on:true,x:e.x+nx*.08,y:.35+rand()*.6,z:e.z+nz*.08,vx:nx*(1+rand()*e.speed*.5)+(rand()-.5)*3,vz:nz*(1+rand()*e.speed*.5)+(rand()-.5)*3,vy:1+rand()*Math.min(5,e.speed*.3),size:.02+rand()*.045,spin:(rand()-.5)*18,angle:rand()*6.28,age:0,life:2+rand()*3,tint:masonryHit?(rand()>.5?0x9a6b45:0xc2a58c):(rand()>.65?0x92b7b9:0x5c6465)});}
    for(let i=0;i<Math.ceil((masonryHit?5:3)*quality);i++)puff(e.x+nx*.15,.35+rand()*.45,e.z+nz*.15,nx*(.3+rand()),nz*(.3+rand()),masonryHit?0xba9d85:0x827e77,.3+rand()*.45);
  }
  function scar(e){
    const w=e.wall;if(!w||!w.building||(!e.light&&(e.speed<6||e.mass*e.speed<4000))||w.kind===2)return false;
    const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz);if(L<.4)return false;
    const ux=dx/L,uz=dz/L,u=limit((e.x-w.a[0])*ux+(e.z-w.a[1])*uz,0,L),wide=e.light?.5:Math.min(L*.9,.55+e.speed*.065);
    // Keep the entire decal on this solid wall segment instead of projecting over an open arch or across a corner.
    const q=limit(u,wide*.5,L-wide*.5),x=w.a[0]+ux*q,z=w.a[1]+uz*q;
    let isGlass=false;
    if(w.building.k==='house' && w.building.st<3 && w.kind===0 && L>2){const n=Math.max(1,Math.round(L/3.1)),bay=Math.min(n-1,Math.floor(q/(L/n))),bw=L/n,cx=q-(bay+.5)*bw;
      const r=((bay*37+Math.round(w.building.r*1000)*17+(bay*bay%29)*11)%97)/97;isGlass=r>.45&&Math.abs(cx)<Math.min(1.05,bw*.36);
    } else if(w.kind===3 && L>2.3){const segment=w.building.gf?.i.find(a=>a[0]===w.b[0]&&a[1]===w.b[1]&&a[2]===w.a[0]&&a[3]===w.a[1]);if(segment&&segment[4]===0){const n=Math.max(1,Math.round(L/3.65)),bw=L/n,bay=Math.min(n-1,Math.floor(q/bw));const r=Math.abs(Math.round(((w.building.r*97+(bay+1)*.381+w.b[0]*.137+w.b[1]*.211)%1)*1000)/1000);isGlass=bw>=2.3&&r<.5;}}
    if(e.light&&!isGlass)return false;      // something thrown by hand marks nothing but glass
    if(!isGlass&&!destructionOn())return false;      // the wall keeps its face: what flies off is the car's
    if(!isGlass&&ctx.breach?.covers(w))return true;   // ordinary facades are damaged by layers/breach.js instead of a flat mark
    let p=null;for(const a of scars)if(a.on&&Math.hypot(a.x-x,a.z-z)<.55&&a.nx*e.nx+a.nz*e.nz>.8&&a.glass===isGlass){p=a;break;}
    const repeated=!!p; if(!p) p=scars.find(a=>!a.on) || scars.reduce((a,b)=>a.age<b.age?a:b);
    const height=e.light?.45:Math.min(1.05,.42+e.speed*.042,w.building.h*.6);Object.assign(p,{on:true,x:x+e.nx*.024,z:z+e.nz*.024,y:e.light?limit(e.y,height*.5,2.4):Math.max(height*.5,isGlass?1.12:.62),glass:isGlass,nx:e.nx,nz:e.nz,w:Math.min(L*.9,Math.max(repeated?p.w:0,wide)),h:Math.max(repeated?p.h:0,height),age:++stamp});dirty=true;return e.light?true:!isGlass;
  }
  // a thing thrown by hand against a shop window (layers/carry.js): a crack where it struck
  ctx.destruction.glassHit=e=>{const ok=scar({...e,light:true,speed:Math.min(e.speed,6)});if(ok)ctx.audio?.play?.('glass',.5,{x:e.x,z:e.z});return ok;};
  // Driving sends actual contacts; anticipatory bumper 'impact' events still serve props and pedestrians, but never scar a nearby untouched wall.
  let lastX=Infinity,lastZ=Infinity,lastAt=-1;
  ctx.bus.on('crash',e=>{if(e.speed<3.5)return;const d=Math.hypot(e.x-lastX,e.z-lastZ);if(clock-lastAt<.13&&d<.5)return;lastAt=clock;lastX=e.x;lastZ=e.z;stats.crashes++;const hit=scar(e);burst(e,hit);});
  function write(mesh,i,p,kind){o.position.set(p.x,p.y,p.z);if(kind===0){o.rotation.set(0,Math.atan2(p.nx,p.nz),0);o.scale.set(p.w,p.h,1);}else{o.rotation.set(p.angle,p.angle*.6,p.angle*.3);o.scale.set(p.size,p.size*.6,p.size*.85);}o.updateMatrix();mesh.setMatrixAt(i,o.matrix);if(kind){mesh.setColorAt(i,color.setHex(p.tint));}}
  function upload(mesh,n,col=false){mesh.count=n;mesh.visible=n>0;if(n){mesh.instanceMatrix.needsUpdate=true;if(col)mesh.instanceColor.needsUpdate=true;}}
  return dt=>{const start=performance.now();clock+=dt;frame++;const f=ctx.focus;
    if(dirty||Math.hypot(px-f.x,pz-f.z)>20){px=f.x;pz=f.z;dirty=false;let n=0,g=0;for(const p of scars)if(p.on&&Math.hypot(p.x-f.x,p.z-f.z)<240){if(p.glass)write(glass,g++,p,0);else write(marks,n++,p,0);}upload(marks,n);upload(glass,g);stats.marks=n+g;}
    let n=0;for(const p of chunks){if(!p.on)continue;p.age+=dt;if(p.age>=p.life){p.on=false;continue;}if(p.y>.04||Math.abs(p.vy)>.12){const x=p.x,z=p.z;p.vy-=9.81*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.angle+=p.spin*dt;if((frame%3===0)&&geo.inBuilding(p.x,p.z)){p.x=x;p.z=z;p.vx*= -.25;p.vz*= -.25;}if(p.y<p.size*.3){p.y=p.size*.3;p.vy=Math.abs(p.vy)*.21;p.vx*=.43;p.vz*=.43;p.spin*=.3;if(p.vy<.18)p.vy=0;}}if(Math.hypot(p.x-f.x,p.z-f.z)<100)write(masonry,n++,p,1);}
    upload(masonry,n,true);stats.fragments=n;lumps.update(dt);stats.pieces=lumps.live;
    fx.update(dt);stats.smoke=fx.p.n;stats.ms=Math.max(stats.ms*.985,performance.now()-start);
  };
}
