// Inside of the Basilica di San Petronio on Piazza Maggiore: a walk-in Gothic nave with brick piers, painted vaults,
// side chapels, the meridian line, pews, organ and altar — plus a soft synthetic choir heard only inside.
import * as THREE from 'three';
import { Kit, BRICK as KBRICK, STONE as KSTONE, MARBLE as KMARBLE, CARVED, PLASTER as KPLASTER, placeMaterial } from '../lib/places-kit.js';
import { material, scaleSurfaceUV, addGround } from '../lib/interior.js';
const PL = [46.6, 62.4], PR = [-15.9, 49.3], W = 63.86, D = 122, M = W / 2;
const CC = [(PR[0] - PL[0]) / W, (PR[1] - PL[1]) / W];            // along the facade, left to right
const INW = [CC[1], -CC[0]];                                       // into the church (world direction)
const YAW = Math.atan2(-CC[1], CC[0]);
const at = (u, d) => [PL[0] + u * CC[0] + d * INW[0], PL[1] + u * CC[1] + d * INW[1]];
const local = (x, z) => { const dx = x - PL[0], dz = z - PL[1]; return [dx * CC[0] + dz * CC[1], dx * INW[0] + dz * INW[1]]; };
function marbleTexture() {
  const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');
  g.fillStyle='#b69259';g.fillRect(0,0,512,512);
  // The actual nave has warm red and ochre paving arranged in broad octagons.
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++) {
    const x=i*512+256,y=j*512+256,r=218,k=135;
    g.fillStyle='#95584b';g.beginPath();for(const [dx,dy] of [[-k,-r],[k,-r],[r,-k],[r,k],[k,r],[-k,r],[-r,k],[-r,-k]])g.lineTo(x+dx,y+dy);g.closePath();g.fill();g.strokeStyle='#c2a073';g.lineWidth=4;g.stroke();
  }
  let seed=381;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  for(let i=0;i<32000;i++){const x=rand()*512,y=rand()*512;g.fillStyle=i%2?'#eecda42b':'#372a1c20';g.fillRect(x,y,1+rand()*2,1+rand()*2);}
  g.strokeStyle='#8c765445';g.lineWidth=1;for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*128,0);g.lineTo(i*128,512);g.moveTo(0,i*128);g.lineTo(512,i*128);g.stroke();}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
function paintingTexture(i) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 360; const g = c.getContext('2d');
  const pal = [['#3a2f22', '#c99a3a', '#8c2f24', '#e6d6b0'], ['#2b3d5c', '#d0a552', '#a8442f', '#f0dfbd'], ['#3b2a3f', '#c7a24a', '#5d7a4a', '#e8d7b4'], ['#42341f', '#d9b25a', '#7a3a2a', '#efe2c0']][i % 4];
  const gr = g.createLinearGradient(0, 0, 0, 360); gr.addColorStop(0, pal[0]); gr.addColorStop(1, '#1d1712'); g.fillStyle = gr; g.fillRect(0, 0, 256, 360);
  g.fillStyle = pal[1]; g.beginPath(); g.arc(128, 105, 62, 0, 6.3); g.fill(); g.fillStyle = pal[3]; g.beginPath(); g.arc(128, 100, 44, 0, 6.3); g.fill(); g.fillStyle = '#c9946f'; g.beginPath(); g.arc(128, 96, 20, 0, 6.3); g.fill();
  g.fillStyle = pal[2]; g.beginPath(); g.moveTo(128, 118); g.lineTo(198, 330); g.lineTo(58, 330); g.closePath(); g.fill(); g.fillStyle = pal[1]; g.fillRect(118, 132, 20, 130);
  g.strokeStyle = pal[1]; g.lineWidth = 14; g.strokeRect(7, 7, 242, 346);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glassTexture(i) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 320; const g = c.getContext('2d');
  const cols = ['#2b4f9a', '#9a2f2f', '#d9a12c', '#2f6b4a', '#6a3b8a', '#1f6f8a'];
  g.fillStyle = '#1c1a18'; g.fillRect(0, 0, 128, 320);
  for (let r = 0; r < 12; r++) for (let k = 0; k < 4; k++) { g.fillStyle = cols[(r * 3 + k * 2 + i) % cols.length]; g.globalAlpha = .85; g.fillRect(10 + k * 28, 8 + r * 26, 24, 22); }
  g.globalAlpha = 1; g.strokeStyle = '#2a2622'; g.lineWidth = 6; g.strokeRect(3, 3, 122, 314); g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 320); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function pointedHole(cx, half, spring, apex, base = 0) {
  const p = new THREE.Path(); p.moveTo(cx - half, base); p.lineTo(cx - half, spring); p.quadraticCurveTo(cx - half, apex - (apex - spring) * .25, cx, apex); p.quadraticCurveTo(cx + half, apex - (apex - spring) * .25, cx + half, spring); p.lineTo(cx + half, base); p.closePath(); return p;
}
export async function add(ctx) {
  const { scene, geo } = ctx;
  const g = new THREE.Group(), BASE=geo.height?.(...at(M, 0)) ?? 0; g.position.set(PL[0], 1.2, PL[1]); g.rotation.y = YAW; scene.add(g);
  const BRICK='#925842', STONE='#d3c7b1', GOLD='#ac925a', WOOD='#4b392b', PLASTER='#e3dbca', DARK='#39332c';
  const mats = new Map(), M_ = c => {
    let m=mats.get(c); if(!m) { const kind = c===WOOD?'wood':c===BRICK?'brick':c===STONE?'stone':'plaster'; mats.set(c,m=material(kind,c)); m.userData.surface=kind; }return m;
  };
  const box = (w,h,dp,u,y,d,c,mat) => {const a=mat||M_(c),m=new THREE.Mesh(scaleSurfaceUV(new THREE.BoxGeometry(w,h,dp),a.userData.surface),a);m.position.set(u,y,-d);g.add(m);return m;};
  const plane = (w,h,u,y,d,mat,ry=0,rx=0) => {const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.position.set(u,y,-d);m.rotation.set(rx,ry,0);g.add(m);return m;};
  const kit = new Kit(false), uL=21.9,uR=41.9,bays=8,D0=8,bayL=12,spring=13.0,apex=24.0,arcTop=28;
  const floor = marbleTexture();floor.repeat.set(W/1.65,D/1.65);
  const fl=new THREE.Mesh(new THREE.PlaneGeometry(W-1,D-2),new THREE.MeshStandardMaterial({map:floor,roughness:.65,side:THREE.DoubleSide}));fl.rotation.x=-Math.PI/2;fl.position.set(M,.025,-D/2);g.add(fl);
  // Compound brick pillars, carved pale capitals, and terracotta ribs. The
  // cream plaster sails deliberately have no invented painted ornament.
  const sculpt=(u,d,h)=>{
    const w=-d;kit.lathe(u,w,[[1.25,0],[1.25,.25],[1.07,.42],[1.07,.65],[1.13,.77],[.96,1.02]],KSTONE,STONE,{n:12});
    kit.lathe(u,w,[[.8,1.0],[.8,h-.9]],KBRICK,BRICK,{n:12});
    for(let i=0;i<8;i++){const a=i*Math.PI/4,x=u+Math.cos(a)*.75,z=w+Math.sin(a)*.75;kit.lathe(x,z,[[.31,.8],[.31,1.05],[.265,1.2],[.265,h-.9]],KBRICK,'#a6654e',{n:9});}
    kit.lathe(u,w,[[1.04,h-.95],[1.13,h-.84],[1.13,h-.7],[1.16,h-.55],[1.24,h-.27],[1.31,h-.08],[1.35,h]],CARVED,STONE,{n:12});
    for(let i=0;i<12;i++){const a=i*Math.PI/6,px=u+Math.cos(a)*1.06,pz=w+Math.sin(a)*1.06;kit.ball(px,h-.48,pz,.19,CARVED,STONE,7);}
  };
  function pointed(x, half, rise){return rise*Math.pow(Math.max(0,1-Math.pow(Math.abs(x)/half,1.55)),.82)}
  function rib(points,r=.13,c='#925440'){for(let i=1;i<points.length;i++)kit.rod(points[i-1],points[i],r,r,KBRICK,c,7);}
  function vault(a,b,d0,d1,y0,rise){
    const pos=[],uv=[],idx=[],N=18;const h=(u,d)=>y0+Math.max(pointed(u-(a+b)/2,(b-a)/2,rise),pointed(d-(d0+d1)/2,(d1-d0)/2,rise));
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const u=a+(b-a)*i/N,d=d0+(d1-d0)*j/N;pos.push(u,h(u,d),-d);uv.push(u/1.7,d/1.7);}
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*(N+1)+i;idx.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1);}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();g.add(new THREE.Mesh(geo,M_(PLASTER)));
    for(const dir of [-1,1]){const p=[];for(let i=0;i<=24;i++){const u=a+(b-a)*i/24,d=dir>0?d0+(d1-d0)*i/24:d1-(d1-d0)*i/24;p.push([u,h(u,d)-.12,-d]);}rib(p,.17);}
    const p=[];for(let i=0;i<=26;i++){const u=a+(b-a)*i/26;p.push([u,h(u,d0)-.16,-d0]);}rib(p,.22);kit.ball((a+b)/2,y0+rise-.3,-(d0+d1)/2,.23,KMARBLE,STONE);
  }
  // Outer walls (plaster above a dark stone plinth) and lancet tracery.
  for(const side of [0,1]) {const u=side?W-1.0:1.0,dir=side?-1:1;
    box(.65,25,D-2,u,12.5,D/2,PLASTER);box(.78,1.2,D-2,u,.6,D/2,STONE);
    for(let k=0;k<bays;k++){const d=D0+(k+.5)*bayL;
      kit.sub(u+dir*.38,0,-d,dir>0?Math.PI/2:-Math.PI/2,()=>{
        const hole={u:0,y:8,w:3.2,h:10,t:'p',rise:3.1};kit.ring(hole,.32,.18,'#ae765d',KBRICK,0);kit.ring(hole,.1,.25,STONE,KMARBLE,0,true,.39);
      });
      const shape=pointedHole(0,1.57,6.9,10); const shapeGeo=new THREE.ShapeGeometry(new THREE.Shape(shape.getPoints(20)));const gl=new THREE.Mesh(shapeGeo,new THREE.MeshBasicMaterial({map:glassTexture(k+side*2),side:THREE.DoubleSide,toneMapped:false}));
      const uv=shapeGeo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)+1.57)/3.14,uv.getY(i)/10);gl.position.set(u+dir*.35,8,-d);gl.rotation.y=dir*Math.PI/2;g.add(gl);
    }
  }
  // The rectangular central portal is open and matches the original exterior
  // model. Broad pointed arcades stand between the nave and both side aisles.
  const dL=M-2.125,dR=M+2.125,PH=9;
  box(19.4,38.6,.7,M,19.3,D-.45,PLASTER); for(const q of [-1,1]){box(10,25,.7,M+q*14.7,12.5,D-.45,PLASTER);box(12,18.6,.7,M+q*25.4,9.3,D-.45,PLASTER);}
  // chancel: closed on both sides, and the aisles end at its first pillar
  for(const q of [-1,1]){box(.5,38,17.6,M+q*10,19,112.6,PLASTER);box(.62,1.1,17.6,M+q*10,.55,112.6,STONE);box(21.4,25,.5,M+q*20.6,12.5,104.6,PLASTER);geo.addWall(at(M+q*9.7,104.3),at(M+q*9.7,D-1));geo.addWall(at(M+q*9.7,104.3),at(M+q*31,104.3));}
  // walls above the arcades, up to the vaults
  for(const q of [-1,1]){box(.3,10.6,D-1.2,M+q*9.8,32.9,D/2,PLASTER);box(.3,10.6,D-1.2,M+q*20.03,18,D/2,PLASTER);}
  for(const q of [-1,1]){box(7.7,38,.75,M+q*(2.125+3.85),19,.45,PLASTER);box(10,24,.75,M+q*14.8,12,.45,PLASTER);box(11.6,18.6,.75,M+q*25.4,9.3,.45,PLASTER);}box(dR-dL,38-PH,.75,M,PH+(38-PH)/2,.45,PLASTER);
  for(const u of [uL,uR]) {
    for(let k=0;k<=bays;k++){const d=D0+k*bayL;sculpt(u,d,spring);geo.addPost(...at(u,d),1.25);}
    kit.sub(u,0,-D0,Math.PI/2,()=>{
      const holes=Array.from({length:bays},(_,k)=>({u:(k+.5)*bayL,y:0,w:bayL-2.2,h:apex,t:'p',rise:apex-spring,open:true,f:[.5,.18,'#a9654d',KBRICK]}));
      kit.wall(0,bayL*bays,0,arcTop,.52,{k:KPLASTER,c:PLASTER,holes,thick:1.04,back:[KPLASTER,PLASTER],inner:[KBRICK,BRICK]});
      for(const h of holes){kit.ring(h,.22,.24,'#98543e',KBRICK,-.53);kit.ring(h,.17,.3,'#b36d54',KBRICK,-.56,true,.24);}
    });
    for(let k=0;k<bays;k++){const d=D0+(k+.5)*bayL; const circle=kit;
      for(const sign of [-1,1]){circle.sub(u+sign*.57,0,-d,sign*Math.PI/2,()=>{const h={u:0,y:26,w:2.7,h:2.7,t:'o'};circle.ring(h,.24,.14,BRICK,KBRICK,0,'all');circle.ring(h,.12,.19,STONE,KMARBLE,0,'all',.3);});}
      const disc=new THREE.Mesh(new THREE.CircleGeometry(1.31,32),new THREE.MeshBasicMaterial({color:'#e4ddc1',side:THREE.DoubleSide}));disc.position.set(u,27.35,-d);disc.rotation.y=Math.PI/2;g.add(disc);
    }
  }
  // Three aisles with individual ribbed groin vaults. Stone shafts and ribs
  // rise from each compound pillar to its own bay, as in the basilica.
  for(let k=0;k<bays;k++){const d=D0+k*bayL;vault(uL,uR,d,d+bayL,27.7,10);vault(11.9,uL,d,d+bayL,13.7,9);vault(uR,W-11.9,d,d+bayL,13.7,9);vault(1.35,11.9,d,d+bayL,12,6);vault(W-11.9,W-1.35,d,d+bayL,12,6);}
  for(const u of [11.9,W-11.9]) for(let k=0;k<=bays;k++){sculpt(u,D0+k*bayL,12.8);geo.addPost(...at(u,D0+k*bayL),1.25);}
  for(const [a,b] of [[1.35,11.9],[11.9,uL],[uL,uR],[uR,W-11.9],[W-11.9,W-1.35]]) {vault(a,b,1,D0,b-a>15?27.7:13.7,b-a>15?10:7);vault(a,b,D0+bays*bayL,D-1,b-a>15?27.7:13.7,b-a>15?10:7);}
  // A pale, tall pointed window at the altar end with real frame and tracery.
  const endWindow={u:M,y:18,w:6.4,h:14,t:'p',rise:5.2};kit.ring(endWindow,.55,.3,'#a36b53',KBRICK,-D+.85);kit.ring(endWindow,.2,.4,STONE,KMARBLE,-D+.8,true,.55);const eg=new THREE.ShapeGeometry(new THREE.Shape(pointedHole(M,3.2,27,32,18).getPoints(28)));const endLight=new THREE.Mesh(eg,new THREE.MeshBasicMaterial({color:'#e6e3d0',toneMapped:false,side:THREE.DoubleSide}));endLight.position.z=-D+.9;g.add(endLight);
  kit.box(M-.12,M+.12,18,27,-D+.87,-D+.52,KMARBLE,STONE);
  // side chapels: altars, framed paintings, candles, while the aisle walls separate them
  for (const side of [0, 1]) { const uWall = side ? W - 1.2 : 1.2, dir = side ? -1 : 1;
    for (let k = 0; k < bays; k++) { const d = D0 + k * bayL + bayL / 2;
      // partition wall between chapels
      const edge=side?W-11.9:11.9; box(10.2,12,.45,side?W-6.25:6.25,6,D0+k*bayL,PLASTER);geo.addWall(at(uWall,D0+k*bayL),at(edge,D0+k*bayL));
      // altar table, frontal and painting
      const ua = uWall + dir * 1.5; box(2.9, 1.05, 1.0, ua, .55, d, STONE); box(2.9, .95, .14, ua - dir * .52, .55, d, side ? '#7a3a2a' : '#3a4f7a');
      plane(2.5, 3.6, uWall + dir * .16, 5.2, d, new THREE.MeshBasicMaterial({ map: paintingTexture(k + side * 2) }), side ? -Math.PI / 2 : Math.PI / 2);
      const frameU=uWall+dir*.26; for(const t of [-1,1])box(.25,4.0,.22,frameU,5.2,d+t*1.35,WOOD);for(const t of [-1,1])box(.26,.26,2.9,frameU,5.2+t*1.9,d,GOLD);geo.addPost(...at(ua,d),1.25);
      for (const o of [-.85, .85]) { box(.12, .5, .12, ua, 1.33, d + o, GOLD); const fl = new THREE.Mesh(new THREE.SphereGeometry(.06, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffe2a0' })); fl.position.set(ua, 1.63, -(d + o)); g.add(fl); }
    } }
  // main altar and apse platform
  box(12, .35, 6, M, .18, D - 5, '#e6dccb'); box(9, .35, 4, M, .5, D - 4.2, '#d8c7ad'); box(4.6, 1.15, 1.5, M, 1.32, D - 5.4, '#e8dfd0'); box(4.9, .12, 1.8, M, 1.95, D - 5.4, GOLD);
  box(.28, 4.6, .28, M, 4.2, D - 6.1, GOLD); box(2.2, .26, .28, M, 4.9, D - 6.1, GOLD);
  plane(5.4,6.2,M,7.6,D-1.05,new THREE.MeshStandardMaterial({ map: paintingTexture(1),roughness:.83 }));
  for(const sign of [-1,1]){const x=M+sign*3.1;kit.lathe(x,-D+1.6,[[.53,1.2],[.53,1.55],[.38,1.7],[.38,10.5],[.55,10.8],[.6,11.1]],KMARBLE,STONE,{n:14});}kit.box(M-3.8,M+3.8,10.8,11.3,-D+.8,-D+2,KMARBLE,STONE,{bottom:true,back:true});kit.poly([[M-3.8,11.3,-D+1.8],[M+3.8,11.3,-D+1.8],[M,14.4,-D+1.8]],CARVED,STONE);kit.figure(M,-D+1.9,11.35,1.4,STONE,KMARBLE);
  box(5.8,.22,.3,M,10.85,D-1.2,WOOD);box(5.8,.22,.3,M,4.35,D-1.2,WOOD);
  for (const u of [M - 2.6, M - 1.3, M + 1.3, M + 2.6]) { box(.14, 1.5, .14, u, 2.9, D - 7.2, GOLD); const fl = new THREE.Mesh(new THREE.SphereGeometry(.08, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffe2a0' })); fl.position.set(u, 3.72, -(D - 7.2)); g.add(fl); }
  // chancel balustrade across the nave (with a central opening)
  for (const u of [M - 8.5, M - 7.4, M - 6.3, M + 6.3, M + 7.4, M + 8.5]) { box(.3, 1.2, .3, u, .6, 96, '#e6dccb'); box(.45, .14, .45, u, 1.25, 96, GOLD); geo.addPost(...at(u, 96), .35); }
  for (const [a, b] of [[M - 8.8, M - 5.7], [M + 5.7, M + 8.8]]) { box(b - a, .16, .34, (a + b) / 2, 1.15, 96, '#e6dccb'); geo.addWall(at(a, 96), at(b, 96)); }

  // pews: two blocks of dark wooden benches down the nave, leaving the central aisle free
  { const rows = 15, d0 = 34, step = 3.1, seatG = new THREE.BoxGeometry(6.3, .12, .55), backG = new THREE.BoxGeometry(6.3, .62, .1), legG = new THREE.BoxGeometry(.12, .55, .5), mat = M_(WOOD);
    const seats = new THREE.InstancedMesh(seatG, mat, rows * 2), backs = new THREE.InstancedMesh(backG, mat, rows * 2), legs = new THREE.InstancedMesh(legG, mat, rows * 8), o = new THREE.Object3D(); let si = 0, bi = 0, li = 0;
    for (let r = 0; r < rows; r++) for (const block of [-1, 1]) { const u = M + block * 7.4, d = d0 + r * step;
      o.position.set(u, .58, -d); o.rotation.set(0, 0, 0); o.updateMatrix(); seats.setMatrixAt(si++, o.matrix);
      o.position.set(u,.87,-(d-.36));o.updateMatrix(); backs.setMatrixAt(bi++,o.matrix);
      geo.addWall(at(u-3.12,d-.38),at(u+3.12,d-.38));for(const sd of [-1,1]){geo.addWall(at(u+sd*3.1,d-.38),at(u+sd*3.1,d+.32));kit.box(u+sd*3.04-.08,u+sd*3.04+.08,0,1.14,-d-.34,-d+.43,KPLASTER,WOOD,{back:true});kit.box(u+sd*3.04-.12,u+sd*3.04+.12,1.08,1.16,-d-.38,-d+.47,KPLASTER,WOOD,{back:true});}
      kit.box(u-3.15,u+3.15,1.09,1.17,-d+.26,-d+.4,KPLASTER,WOOD,{back:true});
      for (const s of [-1, 1]) for (const o2 of [-1, 1]) { o.position.set(u + s * 2.7, .3, -(d + o2 * .18)); o.updateMatrix(); legs.setMatrixAt(li++, o.matrix); } }
    for (const m of [seats, backs, legs]) { m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; g.add(m); } }

  // the meridian line of Cassini: a brass strip on the floor of the left aisle with zodiac markers and a small gilded sun
  { const um = 17.5, dA = 26, dB = 88; box(.16, .03, dB - dA, um, .06, (dA + dB) / 2, GOLD); for (let k = 0; k <= 12; k++) { const d = dA + (dB - dA) * k / 12; box(.9, .03, .12, um, .06, d, GOLD); const disc = new THREE.Mesh(new THREE.CircleGeometry(.28, 16), new THREE.MeshBasicMaterial({ color: k % 3 ? '#c9a45c' : '#e6c35c', side: THREE.DoubleSide })); disc.rotation.x = -Math.PI / 2; disc.position.set(um + .75, .065, -d); g.add(disc); } const sun = new THREE.Mesh(new THREE.CircleGeometry(.45, 20), new THREE.MeshBasicMaterial({ color: '#f1d27a', side: THREE.DoubleSide })); sun.rotation.x = -Math.PI / 2; sun.position.set(um, .07, -(dB - 1.5)); g.add(sun); }

  // organ on a wooden loft along the right aisle, with gleaming pipes
  { const u0 = 47.2, dO = 13; box(7.5, .35, 9, u0 + 1.5, 7.6, dO, WOOD); box(.25, 1.1, 9, u0 - 2.1, 8.3, dO, WOOD); for (let k = 0; k < 6; k++) box(.12, 1.1, .12, u0 - 2.1 + k * .16, 8.3, dO - 4.2 + k * 1.7, GOLD);
    for (let k = 0; k < 25; k++) { const d = dO - 3.8 + k * .32, h = 2.2 + 3.8 * Math.abs(Math.sin(k * .55)) + (k > 9 && k < 15 ? 1.4 : 0), r = .11 + .03 * Math.sin(k * 1.1); const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), M_(k % 3 ? '#b9b3a4' : '#c9a45c')); p.position.set(u0 + 2.6 + (k % 2) * .45, 7.8 + h / 2, -d); g.add(p); }
    box(8.4, 5.6, .5, u0 + 1.6, 10.4, dO - 4.5, WOOD); box(.5, 5.6, 9.4, u0 + 5.7, 10.4, dO, WOOD); }

  // statues, holy-water stoups and a few interior lamps
  for (const [u,d] of [[19.2,20],[44.6,20],[19.2,44],[44.6,44],[19.2,68],[44.6,68]]) {
    kit.lathe(u,-d,[[.78,0],[.78,.2],[.62,.35],[.62,1.5],[.72,1.58],[.72,1.73]],KMARBLE,STONE,{n:8,sq:.3});kit.figure(u,-d,1.73,2.1,STONE,KMARBLE,{arm:.4,ry:u<M?Math.PI/2:-Math.PI/2});geo.addPost(...at(u,d),.8);
  }
  for(const sign of [-1,1]){const u=M+sign*5.2,d=6.5;kit.lathe(u,-d,[[.44,0],[.45,.17],[.24,.35],[.26,.9],[.46,1.06],[.49,1.22],[.38,1.22],[.33,1.06]],KMARBLE,STONE,{n:16});geo.addPost(...at(u,d),.48);}
  // Wooden leaves are swung into the doorway with inset panelling, exposing
  // the real three-dimensional nave from Piazza Maggiore.
  for(const sign of [-1,1]){const leaf=new THREE.Group();leaf.position.set(M+sign*2.08,0,-.8);leaf.rotation.y=sign*-Math.PI*.48;const wd=material('wood','#6e5239');
    const panel=(w,h,dep,x,y,z,m)=>{const a=new THREE.Mesh(scaleSurfaceUV(new THREE.BoxGeometry(w,h,dep),'wood'),m);a.position.set(x,y,z);leaf.add(a);};panel(2.04,8.35,.17,sign*-1.02,4.18,0,wd);const edge=material('wood','#3d2c20');for(let i=0;i<6;i++)panel(1.8,1.09,.2,sign*-1.02,.75+i*1.28,0,edge);g.add(leaf);}
  const architecture=new THREE.Mesh(kit.geometry(),placeMaterial(ctx.uniforms));g.add(architecture);
  // The same anchor height is used by all interior objects, so the floor of a
  // large building remains level instead of undulating across terrain cells.
  g.traverse(o=>{if(o.isMesh){addGround(o,BASE);o.receiveShadow=true;}});
  const lights=[[M,12,17,260,36],[M,37,23,240,54],[M,62,23,300,58],[M,88,23,280,52],[M,109,14,230,38]].map(([u,d,y,intensity,distance])=>{const light=new THREE.PointLight('#f0e2c6',intensity,distance,1.7);light.position.set(u,y,-d);g.add(light);return light;});
  geo.addFloor?.(PL,PR,1,W-1,-D+1,0,()=>1.2);
  // collision: clear the mapped church's own internal walls (our colliders replace them) and open the portal
  { const c = at(M, 55); for (const w of [...geo.walls.near(c[0], c[1], 80)]) { if (w.off) continue; const la = local(w.a[0], w.a[1]), lb = local(w.b[0], w.b[1]); const md = (la[1] + lb[1]) / 2, lo = Math.min(la[0], lb[0]), hi = Math.max(la[0], lb[0]);
      if (w.building && lo > .8 && hi < W - .8 && md > 1.4 && md < D - 1.0) { w.off = true; continue; }
      if (w.building && Math.abs(la[1] - lb[1]) < 1.5 && md > -6 && md < 6 && hi > dL - 1 && lo < dR + 1) { w.off = true; const zD = md;
        {  if (lo < dL - .02) geo.addWall(at(lo, zD), at(dL, zD), w.kind, w.building); if (hi > dR + .02) geo.addWall(at(dR, zD), at(hi, zD), w.kind, w.building); } } } }
  // collision: outer walls, nave piers/arcades, chancel, altar; the central portal of the front wall is open
  const wall = (a, b) => geo.addWall(at(a[0], a[1]), at(b[0], b[1]));
  wall([1.2, 2], [1.2, D - 1]); wall([W - 1.2, 2], [W - 1.2, D - 1]); wall([1.2, D - 1], [W - 1.2, D - 1]);
  wall([1.2, 1.2], [dL, 1.2]); wall([dR, 1.2], [W - 1.2, 1.2]);
  wall([dL, 0], [dL, 1.8]); wall([dR, 0], [dR, 1.8]);
  wall([M - 3, D - 4.2], [M + 3, D - 4.2]); wall([M - 3, D - 4.2], [M - 3, D - 2]); wall([M + 3, D - 4.2], [M + 3, D - 2]);
  // people on foot may walk inside the church (and on its sagrato), where the ground is normally blocked by the building outline
  geo.walkIn.push((x, z) => { const [u, d] = local(x, z); return u > 1 && u < W - 1 && d > -.3 && d < D - 1; });

  // ---- ambient choir: a real Gregorian chant recording (public domain, see sounds/CREDITS.txt) heard inside the church
  let ac = null, master = null, choirOn = false, vol = 0, choirBuf = null, choirSrc = null;
  function playChoir() {
    if (!choirBuf || !ac || choirSrc) return;
    try { choirSrc = ac.createBufferSource(); choirSrc.buffer = choirBuf; choirSrc.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; const warm = ac.createGain(); warm.gain.value = .85; choirSrc.connect(lp); lp.connect(warm); warm.connect(master);
      // light church reverb over the recording
      const len = Math.floor(ac.sampleRate * 2.6), imp = ac.createBuffer(2, len, ac.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = imp.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4); }
      const conv = ac.createConvolver(); conv.buffer = imp; const wet = ac.createGain(); wet.gain.value = .32; warm.connect(conv); conv.connect(wet); wet.connect(master);
      choirSrc.start(); } catch {}
  }
  function startChoir() {
    if (ac) { ac.resume?.().catch(() => {}); if (ac.state === 'running') playChoir(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch { ac = null; return; }
    master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination); ac.resume?.().catch(() => {});
    fetch('sounds/choir.ogg').then(r => r.ok ? r.arrayBuffer() : null).then(ab => ab ? ac.decodeAudioData(ab) : null).then(buf => { if (buf && ac) { choirBuf = buf; if (ac.state === 'running') playChoir(); } }).catch(() => {});
  }
  const unlock = () => { startChoir(); };
  addEventListener('pointerdown', unlock, { passive: true }); addEventListener('keydown', unlock, { passive: true });
  ctx.sanpetronio = { at, local, get audio() { return { started: !!ac, state: ac?.state || 'off', sample: !!choirBuf, playing: !!choirSrc, volume: +vol.toFixed(3), inside: choirOn }; }, get lights() { return lights.length; } };

  const cx = at(M, 60)[0], cz = at(M, 60)[1];
  return dt => {
    const p = ctx.camera.position; const dcam = Math.hypot(p.x - cx, p.z - cz); g.visible = dcam < 175; for(const light of lights) light.visible = dcam < 85;
    // choir level follows how far inside the church the listener is
    const [u, d] = local(ctx.player.x, ctx.player.z), inNow = ctx.mode === 'walk' && !ctx.driver && u > 2 && u < W - 2 && d > 2 && d < D - 2 && ctx.audio?.enabled !== false;
    choirOn = inNow; const target = inNow ? .34 : 0;
    if (Math.abs(target - vol) > .002) { vol += (target - vol) * Math.min(1, dt * 1.2); if (ac && ac.state === 'running') { playChoir(); master.gain.setTargetAtTime(vol, ac.currentTime, .3); } }
    else if (!ac) vol = target;
  };
}
