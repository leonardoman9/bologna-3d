import { hornHold } from './horn.js';
import { cycleLamps } from './lamps-switch.js';
import { boxes } from './driving.js';
import { damageVehicle } from './vehicle-damage.js';
import { ON } from './vehicles.js';
import { followCam } from './follow-cam.js';
import { rubbleAhead } from './train-impact.js';
import { closest } from './geo.js';
import { riser, BUS_CLIMB } from './treads.js';
import { MODE } from './game-mode.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const MASS={mini:7200,bus:12500,artic:18500,trolley:19000,tram:37000};

// The bellows of an articulated bus are as solid as its two halves: the gap between their boxes is wider than a small car,
// which went straight through it. One more mover, hung between the two ends (v.joint), moved with the sections
export function bellowsBox(v, movers) {
  const j = v.joint; if (!j) return; const a = v.sec[0], b = v.sec[1];
  j.x = (a.x - a.dx * a.m.hl + b.x + b.dx * b.m.hl) / 2; j.z = (a.z - a.dz * a.m.hl + b.z + b.dz * b.m.hl) / 2; j.yaw = a.yaw + wrap(b.yaw - a.yaw) / 2;
  j.vx = (a.m.vx + b.m.vx) / 2; j.vz = (a.m.vz + b.m.vz) / 2; if (movers && j._k !== undefined) movers.update(j);
}

// A bus can leave its timetable and steer on ordinary roads. A tram keeps its
// physical route and obeys manual traction/brake input. Both keep the transit
// model, passengers and movers registered while the player occupies them.
export class ManualTransit {
  constructor(ctx, pose, release) {
    this.ctx=ctx;this.poseRoute=pose;this.release=release;this.v=null;this.near=[];this.overlap={d:0,nx:0,nz:0,x:0,z:0};this.hit={};this.prefs={brake:false};this.elapsed=0;this.nextCrash=0;this.lastImpact=0;
    this.api={kind:'bus',vehicle:null,controlledByPlayer:true,update:(dt,input)=>this.update(dt,input),leave:()=>this.leave(),key:key=>{if(key==='KeyE')this.leave();}};
    this.horn=hornHold(ctx,()=>this.v&&ctx.driver===this.api?this.v.sec[0]:null);
    // V, H and R are ours only while driving; controls.js forwards E, Shift and Space
    addEventListener('keydown', e => { const t = e.target; if (!this.v || ctx.driver !== this.api || e.metaKey || e.ctrlKey || e.altKey || e.repeat || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable))) return; if (e.code === 'KeyV') { this.toggleView(); } else if (e.code === 'KeyL') { cycleLamps(this.v, this.ctx.uniforms.uNight.value > .05); } else if (e.code === 'KeyH') { this.horn.press('key'); } else if (e.code === 'KeyR') { this.reset(); } else return; e.preventDefault(); });
  }
  enter(v,wasPassenger=false){
    const ctx=this.ctx,T=v.r.type,e=v.sec[0],wasEmpty=!!v.abandoned;this.v=v;this.api.kind=T.tram?'tram':'bus';this.api.vehicle=v;this.first=false;
    v.manual=true;v.abandoned=v.pushed=false;v.slid=v.blend=null;v.roller=null;this.mo={u:0,w:0,r:0};v.wait=-1;v.force=0;v.exchanged=true;v.open=1;
    v.manualPose ||= {x:e.x,z:e.z,yaw:e.yaw,rearYaw:v.sec[1]?.yaw??e.yaw,steer:0};
    this.speed=Math.max(0,Math.min(1.5,v.v));this.follow=null;this.transition=.65;this.from=ctx.camera.position.clone();this.fromYaw=ctx.camera.rotation.y;this.yaw=this.fromYaw;this.lookOffset=0;this.pitchOffset=0;this.lastLook=null;this.prefs.brake=false;this.elapsed=0;this.prefetch=0;
    ctx.driver=this.api;ctx.look(e.yaw,-.08);
    if(!wasEmpty){const side=-(T.w/2+.9),x=e.x+Math.cos(e.yaw)*side+e.dx*(e.m.hl*.3),z=e.z-Math.sin(e.yaw)*side+e.dz*(e.m.hl*.3),free=ctx.geo.nearestFree(x,z,.35);ctx.bus.emit('eject',{step:[e.x+Math.cos(e.yaw)*side*.4+e.dx*(e.m.hl*.3),e.z-Math.sin(e.yaw)*side*.4+e.dz*(e.m.hl*.3),.36],x:free[0],z:free[1],yaw:e.yaw+Math.PI/2,vx:0,vz:0,look:ctx.riders?.look(v.key)||undefined,from:[e.x,e.z],angry:true});}      // the driver who sat there, not a stranger
    v.occupied=true;ctx.audio?.play?.('door',.6,{x:e.x,z:e.z});document.getElementById('ui')?.classList.add('driving');
  }
  // ---- trolley poles. While somebody steers, the shoes follow whatever trolleybus wire is in reach; beyond that they jump off.
  poles(v,dt){
    const T=v.r.type;if(!T.trolley)return;const ctx=this.ctx,e=v.sec[1],c=12.4-T.sec[1].p,p=v.poles||={on:true,x:0,z:0,rods:[{yaw:0,wy:0,el:.42,we:0,len:6.4},{yaw:0,wy:0,el:.42,we:0,len:6.4}],broken:[]};p.bx=e.ax-e.dx*c;p.bz=e.az-e.dz*c;
    if(p.on){const q=ctx.transit?.wires?.closest(p.bx,p.bz,9,e.dx,e.dz,this.wire||={x:0,z:0,dx:0,dz:0,d:0});
      if(!q||q.d>4.5||this.snapped)this.dewire(v,this.snapped);
      else{const back=Math.sqrt(Math.max(0,5.8*5.8-q.d*q.d)),x=q.x-q.dx*back,z=q.z-q.dz*back,r=ctx.transit.wires.closest(x,z,3,q.dx,q.dz,this.wire2||={x:0,z:0,dx:0,dz:0,d:0});if(!r)this.dewire(v);else{p.x=r.x;p.z=r.z;p.nx=-r.dz;p.nz=r.dx;
        for(let k=0;k<2;k++){const s=k?.3:-.3,R=p.rods[k];R.yaw=wrap(Math.atan2(p.x+p.nx*s-p.bx,p.z+p.nz*s-p.bz)-e.yaw);R.el=.42;}}}
    }
    this.snapped=0;if(p.on)return;const h=Math.min(dt,.04);
    for(const R of p.rods){R.we+=(-26*(R.el-.03)-3.4*R.we)*h;R.el+=R.we*h;if(R.el<.02){R.el=.02;R.we*=-.3;}R.wy+=(-7*R.yaw-2.2*R.wy)*h;R.yaw+=R.wy*h;}      // the spring throws them up, the retriever pulls them down on the roof
    for(const b of p.broken){if(b.rest)continue;b.vy-=9.8*h;b.x+=b.vx*h;b.y+=b.vy*h;b.z+=b.vz*h;b.a+=b.wa*h;b.tilt+=(0-b.tilt)*Math.min(1,h*2.2);if(b.y<.05){b.y=.05;if(b.vy<-1){b.vy*=-.3;b.vx*=.5;b.vz*=.5;b.wa*=.4;}else{b.rest=true;b.tilt=0;}}}
  }
  dewire(v,hard=0){const p=v.poles,ctx=this.ctx,e=v.sec[1];if(!p?.on)return;p.on=false;v.dewired=true;const fx=ctx.fx,y=5.8;
    for(let k=0;k<2;k++){const R=p.rods[k];R.we=2.4+Math.random();R.wy=(Math.random()-.5)*3+(k?.4:-.4);const L=6.0,x=p.bx+Math.sin(e.yaw+R.yaw)*L,z=p.bz+Math.cos(e.yaw+R.yaw)*L;fx?.sparks(x,y,z,Math.random()-.5,Math.random()-.5,14,4.5);
      if(hard>8&&(k===0||hard>12)){R.len=.9;p.broken.push({x:(x+p.bx)/2,y:4.6,z:(z+p.bz)/2,a:e.yaw+R.yaw,tilt:.4,wa:(Math.random()-.5)*5,vx:e.dx*this.speed*.5+(Math.random()-.5)*3,vy:1.5,vz:e.dz*this.speed*.5+(Math.random()-.5)*3,rest:false});}}
    ctx.audio?.play?.('snap',1,{x:p.bx,z:p.bz});
  }
  rewire(v){v.poles=null;v.dewired=false;}
  toggleView(){this.first=!this.first;this.lookOffset=this.pitchOffset=0;}
  // Project the front of a freely driven bus onto its own line. Heading is
  // part of the score so a parallel street or the opposite lane isn't chosen.
  routePosition(v){const e=v.sec[0],T=v.r.type,r=v.r,front=T.sec[0].b/2,x=e.x+e.dx*front,z=e.z+e.dz*front;let score=Infinity,best=null;
    for(let i=1;i<r.S.length;i++){const dx=r.X[i]-r.X[i-1],dz=r.Z[i]-r.Z[i-1],L=r.S[i]-r.S[i-1];if(L<.01)continue;const u=clamp(((x-r.X[i-1])*dx+(z-r.Z[i-1])*dz)/(L*L),0,1),X=r.X[i-1]+dx*u,Z=r.Z[i-1]+dz*u,d=Math.hypot(X-x,Z-z),angle=Math.abs(wrap(e.yaw-Math.atan2(-dx,-dz))),s=r.S[i-1]+L*u,k=d+angle*7;if(k<score&&s>=r.start-3&&s<=r.end+3){score=k;best={s:clamp(s,r.start,r.end),d,angle};}}
    return best;
  }
  reset(){if(!MODE.tools)return;const v=this.v;if(!v||v.r.type.tram)return;const q=this.routePosition(v);if(!q||q.d>180)return;v.s=q.s;this.speed=0;this.poseRoute(v);this.rewire(v);const e=v.sec[0],a=v.manualPose;a.x=e.x;a.z=e.z;a.yaw=e.yaw;a.rearYaw=v.sec[1]?.yaw??e.yaw;a.steer=0;}
  leave(){const v=this.v;if(!v)return;this.horn.stop();const ctx=this.ctx,T=v.r.type,e=v.sec[0],q=T.tram?{s:v.s,d:0,angle:0}:this.routePosition(v),resume=!!q&&q.d<1.8&&q.angle<.24;
    this.v=null;this.api.vehicle=null;ctx.driver=null;v.manual=false;v.v=0;v.open=0;v.occupied=false;document.getElementById('ui')?.classList.remove('driving');
    // Never rejoin by teleporting across the city. A bus left off-route is a parked vehicle until it streams out or is driven again.
    if(resume){this.rewire(v);v.s=q.s;v.manualPose=null;v.abandoned=false;this.poseRoute(v);this.release(v);}else {v.abandoned=true;this.sync(v,0);}
    let x=e.x,z=e.z,found=false;for(const side of [1,-1]){for(const along of [e.m.hl*.45,0,-e.m.hl*.4]){for(const offset of [e.m.hw+.85,e.m.hw+1.6,e.m.hw+2.6]){x=e.x+Math.cos(e.yaw)*offset*side+e.dx*along;z=e.z-Math.sin(e.yaw)*offset*side+e.dz*along;if(ctx.geo.free(x,z,.4)){found=true;break;}}if(found)break;}if(found)break;}
    if(!found)[x,z]=ctx.geo.nearestFree(x,z,.4);ctx.placePlayer(x,z,e.yaw);ctx.look(e.yaw,0);ctx.player.x=x;ctx.player.z=z;ctx.player.speed=0;ctx.player.lift=0;ctx.audio?.play?.('door',.55,{x,z});
  }
  // Rebuild local section poses and hinges. Only the leading section is steered.
  poseBus(v,a,dt){const T=v.r.type;let hx=0,hz=0;
    for(let i=0;i<T.sec.length;i++){const q=T.sec[i],e=v.sec[i];if(i===0){e.x=a.x;e.z=a.z;e.yaw=a.yaw;e.dx=-Math.sin(a.yaw);e.dz=-Math.cos(a.yaw);const c=(q.a+q.b)/2-q.p;e.ax=e.x+e.dx*c;e.az=e.z+e.dz*c;}
      else{const oldX=e.ax-e.dx*(q.q-q.p),oldZ=e.az-e.dz*(q.q-q.p),target=Math.atan2(oldX-hx,oldZ-hz);if(dt>0){const towards=wrap(target-a.rearYaw);a.rearYaw+=clamp(towards,-dt*1.6,dt*1.6);a.rearYaw=a.yaw+clamp(wrap(a.rearYaw-a.yaw),-.8,.8);}e.yaw=a.rearYaw;e.dx=-Math.sin(e.yaw);e.dz=-Math.cos(e.yaw);e.ax=hx;e.az=hz;const c=(q.a+q.b)/2-q.p;e.x=hx-e.dx*c;e.z=hz-e.dz*c;}
      if(T.joints&&T.joints[i]!==undefined){const j=T.joints[i]-q.p;hx=e.ax-e.dx*j;hz=e.az-e.dz*j;}
      const m=e.m;m.x=e.x;m.z=e.z;m.yaw=e.yaw;
    }
    bellowsBox(v);
  }
  sync(v,speed,side=0){v.v=speed;for(const e of v.sec){const m=e.m;m.x=e.x;m.z=e.z;m.yaw=e.yaw;m.vx=e.dx*speed-e.dz*side;m.vz=e.dz*speed+e.dx*side;this.ctx.movers.update(m);}bellowsBox(v,this.ctx.movers);}
  // Capsules approximate the rigid sections against static walls/posts. A small
  // tolerance allows a bus already slightly touching a kerb to move away.
  staticCollision(v,apply=false){let score=0,hit=null;const G=this.ctx.geo, mass=MASS[v.r.type.name]||12000;
    for(const e of v.sec){const radius=e.m.hw*.91,L=e.m.hl-radius,n=Math.max(2,Math.ceil(L/.85));for(let i=0;i<=n;i++){const k=(i/n*2-1)*L,x=e.x+e.dx*k,z=e.z+e.dz*k;
      if(G.solidAt(x,z))score+=radius;
      for(const w of G.walls.near(x,z,radius)){const p=closest(x,z,w.a,w.b),dx=x-p[0],dz=z-p[1],d=Math.hypot(dx,dz),depth=radius-d;if(depth<=.015)continue;score+=depth;if(!hit||depth>hit.depth)hit={depth,x:p[0],z:p[1],nx:dx/(d||1),nz:dz/(d||1),wall:w};}
      for(const post of G.posts.near(x,z,radius+1)){if(post.r<=0||post.off||post.owner&&post.owner.state!==0)continue;const dx=x-post.x,dz=z-post.z,d=Math.hypot(dx,dz),depth=radius+post.r-d;if(depth<=.015)continue;
        if(apply&&post.owner&&this.ctx.props?.hit?.(post.owner,e.dx*this.speed,e.dz*this.speed,mass*Math.max(0,Math.abs(this.speed))))continue;
        // street lamps and traffic lights snap under a bus that is moving
        const need=post.pole?post.need:post.lamp!==undefined?4200:post.snap?post.snap.need:0,sp=Math.abs(this.speed);if(apply&&need&&sp>.8&&mass*sp>need){this.ctx.bus.emit('crash',{x:post.x,z:post.z,nx:dx/(d||1),nz:dz/(d||1),speed:sp,mass,kind:'post',post,vehicle:v});this.speed*=1-Math.min(.5,need/(mass*sp));v.damage=clamp((v.damage||0)+.03,0,.8);if(post.r<=0||post.off)continue;}
        if(apply&&(post.tree||post.col)&&this.ctx.breakables?.hit(post,null,sp,dx/(d||1),dz/(d||1),post.x,post.z,mass)){this.speed*=.7;v.damage=clamp((v.damage||0)+.06,0,.8);continue;}
        score+=depth;if(!hit||depth>hit.depth)hit={depth,x:post.x,z:post.z,nx:dx/(d||1),nz:dz/(d||1),post};
      }
    }}return {score,hit};
  }
  crash(v,hit,speed){if(!hit||speed<2.8||this.elapsed<this.nextCrash)return;this.nextCrash=this.elapsed+.28;if(speed>8)this.snapped=speed;const ctx=this.ctx,mass=MASS[v.r.type.name]||12000;
    const other=hit.other;if(other&&other.ref&&other.ref!=='player'&&ctx.traffic){let o=other.ref;if(o.slot)o=ctx.traffic.wake(o);if(o.t){damageVehicle(o,speed*.85,hit.x,hit.z);ctx.traffic.knock(o,(other.vx||0)-hit.nx*speed*.65,(other.vz||0)-hit.nz*speed*.65,0);}}
    ctx.bus.emit('crash',{x:hit.x,z:hit.z,nx:hit.nx,nz:hit.nz,speed,mass,kind:hit.wall?'wall':hit.post?'post':'vehicle',wall:hit.wall,post:hit.post,vehicle:v});v.damage=clamp((v.damage||0)+(speed-2.5)*.032,0,.8);
  }
  stair(v,prev){const T=v.r.type,a=v.manualPose,yaw=a.yaw,e=v.sec[0],c=(T.sec[0].a+T.sec[0].b)/2-T.sec[0].p;
    const box=this.box||={x:0,z:0,yaw:0,hw:0,hl:0};box.x=e.x;box.z=e.z;box.yaw=yaw;box.hw=e.m.hw;box.hl=e.m.hl;
    return riser(this.ctx.geo,box,prev.x-Math.sin(prev.yaw)*c,prev.z-Math.cos(prev.yaw)*c,prev.yaw,BUS_CLIMB,v);
  }
  // ---- buses move and collide exactly like the coaches: the very code of lib/driving.js (gather, collide, wall), run on
  // each rigid section; forward speed u, sideways speed w taken up by the tyres, and a yaw rate r that a blow can change
  physics(){
    if(this.sim)return this.sim;const ctx=this.ctx,self=this,sim=Object.create(ctx.traffic.driving);
    return this.sim=Object.assign(sim,{walls:[],posts:[],mov:[],bump:0,scrape:0,
      hurt(b,s,x,z){b.bus.damage=clamp((b.bus.damage||0)+Math.max(0,s-2.5)*.02,0,.8);ctx.transit.dent(b.bus,x,z,s);},
      crash(b,speed,x,z,nx,nz,kind,wall,post){if(speed<3.5||self.elapsed<self.nextCrash)return;self.nextCrash=self.elapsed+.25;if(speed>8)self.snapped=speed;ctx.bus.emit('crash',{x,z,nx,nz,speed,kind,wall,post,vehicle:b.bus,mass:b.t.mass});}});
  }
  step(v,a,mo,h,steer){
    const T=v.r.type,wb=Math.max(3,T.sec[0].q-T.sec[0].p),grip=6*1.12*(this.ctx.weather?.grip??1),sim=this.physics(),mass=MASS[T.name]||12000;
    const prev=this.prevPose||={x:0,z:0,yaw:0,rearYaw:0,steer:0};prev.x=a.x;prev.z=a.z;prev.yaw=a.yaw;prev.rearYaw=a.rearYaw;prev.steer=a.steer;
    mo.r+=(mo.u*Math.tan(steer)/wb-mo.r)*Math.min(1,h*13);mo.w+=clamp(-mo.w,-grip*h,grip*h);a.yaw+=mo.r*h;
    let fx=-Math.sin(a.yaw),fz=-Math.cos(a.yaw),vx=fx*mo.u-fz*mo.w,vz=fz*mo.u+fx*mo.w;a.x+=vx*h;a.z+=vz*h;this.poseBus(v,a,h);
    for(let k=0;k<v.sec.length;k++){const e=v.sec[k];
      // behind the joint a blow turns the trailer (mo.rr), not the whole bus
      const body={bus:v,t:{mass,two:false},x:e.x,z:e.z,yaw:e.yaw,hw:e.m.hw,hl:e.m.hl,vx,vz,r:k?mo.rr||0:mo.r,m:e.m,air:0};
      sim.v=body;sim.gather();const mov=sim.mov;let w=0;for(let i=0;i<mov.length;i++){const m=mov[i];if(m.ref!==v)mov[w++]=m;}mov.length=w;sim.collide(body,h);
      const dx=body.x-e.x,dz=body.z-e.z;vx=body.vx;vz=body.vz;if(k)mo.rr=body.r;else mo.r=body.r;if(dx||dz){a.x+=dx;a.z+=dz;this.poseBus(v,a,0);}
    }
    if(mo.rr&&v.sec[1]){a.rearYaw=a.yaw+clamp(wrap(a.rearYaw+mo.rr*h-a.yaw),-.8,.8);mo.rr-=Math.sign(mo.rr)*Math.min(Math.abs(mo.rr),2.5*h);this.poseBus(v,a,0);}
    fx=-Math.sin(a.yaw);fz=-Math.cos(a.yaw);mo.u=vx*fx+vz*fz;mo.w=-vx*fz+vz*fx;
     // a step taller than a kerb stops it like a wall (lib/treads.js)
     const q=this.stair(v,prev);if(q){this.crash(v,{x:q.x,z:q.z,nx:q.nx,nz:q.nz},Math.abs(mo.u));Object.assign(a,prev);this.poseBus(v,a,0);mo.u*=-.1;mo.w=0;mo.r=0;}
  }
  busStep(v,h,input){const T=v.r.type,a=v.manualPose;
    const lim=(T.len>14?.34:.46)/(1+Math.abs(this.speed)*.035);a.steer+=clamp(-input.x*lim-a.steer,-h*1.5,h*1.5);
    const mo=this.mo;mo.u=this.speed;this.step(v,a,mo,h,a.steer);this.speed=mo.u;this.sync(v,this.speed);
  }
  // a bus somebody has run into: it slides and spins like a knocked coach until friction stops it, and stays there
  coast(v,dt){const mo=v.slid,a=v.manualPose;let left=Math.min(dt,.1);
    while(left>1e-4){const h=Math.min(left,1/60);left-=h;mo.u-=Math.sign(mo.u)*Math.min(Math.abs(mo.u),5*h);this.step(v,a,mo,h,a.steer||0);}
    this.sync(v,mo.u,mo.w);if(Math.hypot(mo.u,mo.w)<.1&&Math.abs(mo.r)<.03&&!(Math.abs(mo.rr)>.03)){v.slid=null;this.sync(v,0);}
  }
  // the bus as the other vehicles' physics sees it: something with a mass that can be pushed
  // One for each section, so a blow on the trailer turns the trailer. Its tyres hold it: a car leaning on it moves nothing, only a
  // real blow makes it slide, by as much as its tonnes allow (see `lane` in lib/driving.js meets()).
  body(v,m){
    if(!v?.r?.type||v.r.type.tram||v===this.v||v.off)return null;const T0=v.r.type,at=Math.max(0,v.sec.findIndex(q=>q.m===m)),e=v.sec[at],long=T0.len/2/e.m.hl;
    // the pose is always that of the leading section, whichever piece was struck
    const pose=()=>{const F=v.sec[0];return v.manualPose||={x:F.x,z:F.z,yaw:F.yaw,rearYaw:v.sec[1]?.yaw??F.yaw,steer:0};};
    v.proxy||=[];return v.proxy[at]||={bus:v,t:{mass:MASS[T0.name]||12000,two:false},m:e.m,hl:e.m.hl*long,hw:e.m.hw,
      get x(){return e.x;},set x(n){pose().x+=n-e.x;e.x=n;},get z(){return e.z;},set z(n){pose().z+=n-e.z;e.z=n;},
      get yaw(){return e.yaw;},get mode(){return v.slid?1:0;},get w(){return (at?v.slid?.rr:v.slid?.r)||0;},
      knock:(vx,vz,spin,hard=0)=>{const dv=Math.hypot(vx-e.dx*v.v,vz-e.dz*v.v);if(hard>=5||dv>=.35)this.ctx.transit?.alarm?.(v,e.x,e.z);if(!v.slid&&dv<.35)return;pose();const hw=e.m.hw,T=v.r.type;v.roller||={bus:v,t:{two:false,h:T.h||3,mass:MASS[T.name]||12000,wr:.5,wb:e.m.hl*1.3},hw,hl:e.m.hl,x:e.x,z:e.z,yaw:e.yaw,vx:0,vz:0,seen:{vx:0,vz:0}};v.roller.vx=vx;v.roller.vz=vz;const fx=-Math.sin(e.yaw),fz=-Math.cos(e.yaw);v.manual=false;v.abandoned=true;v.occupied=false;v.v=0;v.wait=-1;v.open=0;const F=v.sec[0],gx=-Math.sin(F.yaw),gz=-Math.cos(F.yaw);const was=v.slid;v.slid={u:vx*gx+vz*gz,w:-vx*gz+vz*gx,r:at?was?.r||0:spin,rr:at?spin:was?.rr||0};v.pushed=true;v.rest=0;v.blend=null;}};
  }
  // A tram is 37 tonnes on rails: what is light gives way by its mass (pushed off the track, a post snapped) and the tram
  // loses only the speed that mass takes (a car: about 3%). Only another tram or a bus standing there stops it.
  tramStep(v,h){const s=v.s;v.s=clamp(s+this.speed*h,v.r.start,v.r.end);this.poseRoute(v);
    if(this.tramShove(v,h)||this.tramRubble(v)){v.s=s;this.poseRoute(v);this.speed=0;}else this.tramPosts(v);
    if(v.s===v.r.start&&this.speed<0||v.s===v.r.end&&this.speed>0)this.speed=0;this.sync(v,this.speed);}
  // the heap of a fallen building across the rails, at the end that leads: it goes no further into it
  tramRubble(v){const way=Math.sign(this.speed)||1,e=way>0?v.sec[0]:v.sec[v.sec.length-1],x=e.x+e.dx*e.m.hl*way,z=e.z+e.dz*e.m.hl*way;
    if(rubbleAhead(this.ctx,()=>({x,z}),0)===Infinity)return false;
    if(Math.abs(this.speed)>2.5){this.ctx.audio?.play?.('crash',1,{x,z});v.damage=clamp((v.damage||0)+(Math.abs(this.speed)-2.5)*.032,0,.8);}return true;}
  // true: stopped by something as heavy as itself
  tramShove(v,h){const ctx=this.ctx,M=MASS.tram,way=Math.sign(this.speed)||1;
    for(const e of v.sec){const m=e.m,ux=e.dx*way,uz=e.dz*way;for(const o of ctx.movers.near(e.x,e.z,m.hl+8,this.near)){
      if(o.ref===v||o===m||o.hidden||ctx.geo.apart?.(m,o)||!boxes(m,o,this.overlap))continue;const q=this.overlap;      // (q.n points from what is met to the tram)
      if(o.kind==='ped'){ctx.people?.hitByVehicle?.(o,e.dx*this.speed,e.dz*this.speed);continue;}
      if(o.kind==='tram'||o.kind==='bus'){if(ux*q.nx+uz*q.nz<-.3){this.crash(v,{x:q.x,z:q.z,nx:q.nx,nz:q.nz,other:o},Math.abs(this.speed));return true;}continue;}
      let c=o.ref;if(!c||c==='player'||!ctx.traffic)continue;if(c.slot)c=ctx.traffic.wake(c);if(!c?.t)continue;
      const side=Math.sign((c.x-e.x)*-uz+(c.z-e.z)*ux)||1,px=-uz*side,pz=ux*side,rel=Math.abs(this.speed)-((c.vx||0)*ux+(c.vz||0)*uz),out=q.d+.02;
      // out of the way at once, nothing stays inside: along the line of least overlap, and a little towards its own side
      c.x+=-q.nx*out+px*h*2;c.z+=-q.nz*out+pz*h*2;c.m.x=c.x;c.m.z=c.z;ctx.movers.update(c.m);
      if(rel<=-.2)continue;
      // the momentum it takes, once for each blow
      if(!(this.elapsed-c.tramAt<.4)){c.tramAt=this.elapsed;const loss=Math.max(0,rel)*c.t.mass/(M+c.t.mass);this.speed-=way*Math.min(loss,Math.abs(this.speed));
        if(rel>2){damageVehicle(c,rel*.8,q.x,q.z);this.ctx.bus.emit('crash',{x:q.x,z:q.z,nx:q.nx,nz:q.nz,speed:rel,mass:M,kind:'vehicle',vehicle:v});}
        if(rel>4&&c.t.two&&c.flags&ON.DRIVER&&c.driver!==false){c.driver=false;ctx.bus.emit('eject',{x:c.x,z:c.z,yaw:c.yaw,vx:ux*rel,vz:uz*rel,ux:c.vx||0,uz:c.vz||0});}}
      const f=Math.max(1,Math.abs(this.speed))*1.2;ctx.traffic.knock(c,ux*f+px*2.5,uz*f+pz*2.5,side*Math.min(1.5,Math.abs(rel)*.15));
    }}return false;
  }
  // poles, lamps, trees and street furniture in the outline of a wagon
  tramPosts(v){const ctx=this.ctx,sp=Math.abs(this.speed),way=Math.sign(this.speed)||1,M=MASS.tram;if(sp<.05)return;
    for(const e of v.sec){const ux=e.dx*way,uz=e.dz*way;for(const p of ctx.geo.posts.near(e.x,e.z,e.m.hl+1)){
      if(!(p.r>0)||p.off||p.owner&&p.owner.state!==0)continue;const dx=p.x-e.x,dz=p.z-e.z;if(Math.abs(dx*e.dx+dz*e.dz)>e.m.hl+p.r||Math.abs(dz*e.dx-dx*e.dz)>e.m.hw+p.r)continue;
      if(p.owner&&ctx.props?.hit?.(p.owner,ux*sp,uz*sp,M*sp))continue;
      if((p.tree||p.col)&&ctx.breakables?.hit(p,null,sp,-ux,-uz,p.x,p.z,M)){this.speed*=.95;continue;}
      const need=p.pole?p.need:p.lamp!==undefined?4200:p.stopHit?.need||p.wireHit?.need||p.signHit?.need||p.snap?.need||0;if(!need||M*sp<need)continue;
      ctx.bus.emit('crash',{x:p.x,z:p.z,nx:ux,nz:uz,speed:Math.max(sp,3.6),mass:M,kind:'post',post:p,need,vehicle:v});p.r=Math.min(p.r,-99);this.speed*=1-Math.min(.06,need/(M*sp)*.5);
    }}
  }
  // another tram, bus or train between the camera and the wagon
  hiding(x,y,z){const v=this.v;if(y>3.9)return false;for(const o of this.ctx.movers.near(x,z,9,this.sight||=[])){if(o.ref===v||o===v.joint||o.kind!=='tram'&&o.kind!=='bus'&&o.kind!=='train')continue;const s=Math.sin(o.yaw),c=Math.cos(o.yaw),dx=x-o.x,dz=z-o.z;if(Math.abs(dx*c-dz*s)<o.hw+.2&&Math.abs(dx*s+dz*c)<o.hl+.2)return true;}return false;}
  update(dt,input){const v=this.v,ctx=this.ctx;if(!v)return;if(ctx.mode!=='walk'){this.lastLook=null;return;}this.elapsed+=dt;const T=v.r.type,e=v.sec[0];
    if(this.lastLook!==null){this.lookOffset=wrap(this.lookOffset+wrap(input.yaw-this.lastLook));this.pitchOffset=clamp(this.pitchOffset+input.pitch-this.lastPitch,-.5,.7);}this.lastLook=input.yaw;this.lastPitch=input.pitch;
    if((this.prefetch-=dt)<0){ctx.tiles.ensure(e.x+e.dx*Math.max(6,Math.abs(this.speed)*3),e.z+e.dz*Math.max(6,Math.abs(this.speed)*3));this.prefetch=.5;}
    if(this.transition>0){this.transition=Math.max(0,this.transition-dt);v.open=this.transition/.65;if(!this.transition)ctx.audio?.play?.('door',.55,{x:e.x,z:e.z});}
    else{const f=input.y,brake=input.brake||this.prefs.brake,off=v.dewired?.5:1,max=(T.tram?15:T.len>14?13:17)*(1-(v.damage||0)*.6)*(v.dewired?.48:1);let acc=0;      // off the wire a trolleybus creeps home on its battery
      if(brake)acc=-Math.sign(this.speed)*5;else if(f>.05)acc=this.speed<-.1?3.5:Math.max(0,(1-Math.max(0,this.speed)/Math.max(max,1)))*2.1*f*off;else if(f<-.05)acc=this.speed>.1?-3.8:T.tram?-1.5:1.35*f;else acc=-Math.sign(this.speed)*.45;
      const next=this.speed+acc*dt;if((brake||!f)&&Math.sign(next)!==Math.sign(this.speed))this.speed=0;else this.speed=clamp(next,T.tram?-3:-5,max);
      if(!ctx.tiles.ready(e.x+e.dx*this.speed*1.6,e.z+e.dz*this.speed*1.6))this.speed=clamp(this.speed,-1,1);
      let left=Math.min(dt,.1);while(left>1e-4){const h=Math.min(left,1/60);left-=h;T.tram?this.tramStep(v,h):this.busStep(v,h,input);}
      if(Math.abs(this.speed)>1&&(this.elapsed-this.lastImpact)>.13){this.lastImpact=this.elapsed;ctx.bus.emit('impact',{x:e.x+e.dx*(e.m.hl+.05)*Math.sign(this.speed),z:e.z+e.dz*(e.m.hl+.05)*Math.sign(this.speed),r:e.m.hw+.2,vx:e.dx*this.speed,vz:e.dz*this.speed,mass:MASS[T.name]||12000,by:'player'});}
    }
    this.poles(v,dt);if((v.damage||0)>.35&&ctx.fx&&(v.puff=(v.puff||0)-dt)<0){v.puff=.16-v.damage*.1;const q=v.sec[v.sec.length-1];ctx.fx.smoke(q.x-q.dx*q.m.hl*.9,1.7,q.z-q.dz*q.m.hl*.9,0,1,0,.35,2.4,v.damage>.65?0x3a3735:0x8a8783,.3+v.damage*.3,2.6);}
    this.api.near=this.first?.08:undefined;const P=ctx.player,front=v.sec[0],cam=ctx.camera,yaw=front.yaw;P.x=front.x;P.z=front.z;P.speed=Math.abs(this.speed);P.yaw=yaw;P.lift=0;
    const c=Math.cos(yaw),s=Math.sin(yaw),f=this.transition>0?1-this.transition/.65:1,k=f*f*(3-2*f);let tx,tz,ty,cy,cp;
    const D=this.first&&this.driverOf?.(v);
    if(D){tx=front.x+c*D.x+s*(D.z-.02);tz=front.z-s*D.x+c*(D.z-.02);ty=D.y+.7;cy=yaw+this.lookOffset;cp=this.pitchOffset-(T.tram?.29:.17);}      // the driver's own eyes
    else if(this.first){tx=front.ax+front.dx*.8-c*.45;tz=front.az+front.dz*.8+s*.45;ty=T.tram?2.45:2.1;cy=yaw+this.lookOffset;cp=this.pitchOffset-.06;}
    else{      // behind the wagon one sits in, one wagon away (not the whole train of them), never inside anything (lib/follow-cam.js)
      cy=yaw+this.lookOffset;cp=-.2+this.pitchOffset;const F=this.follow||=( {} ),o=this.aim||=({});o.x=front.x;o.z=front.z;o.y0=2.2;o.y1=4.9;o.yaw=cy;o.dist=front.m.hl+6;o.dt=Math.min(dt,.1);
      o.blocked||=(x,y,z)=>this.hiding(x,y,z);followCam(ctx.geo,F,o);tx=F.x;tz=F.z;ty=F.y;cp-=Math.atan2(F.lift*.8,Math.max(4,F.d));}
    ty+=(D?0:(ctx.geo.height?.(front.x,front.z)||0)-(ctx.geo.height?.(tx,tz)||0))+(ctx.geo.roadFloor?.(front.x,front.z)||0);
    cam.position.set(this.from.x+(tx-this.from.x)*k,this.from.y+(ty-this.from.y)*k,this.from.z+(tz-this.from.z)*k);cam.rotation.set(cp,this.fromYaw+wrap(cy-this.fromYaw)*k,0,'YXZ');
  }
}
