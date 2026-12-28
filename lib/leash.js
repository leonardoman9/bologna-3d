// A pooled, fixed-step Verlet rope, simulated in world coordinates so origin shifts do not jerk it.
import * as THREE from 'three';
const N = 16, SIDES = 6, H = 1 / 120, MAX = 40;
const tubeMaterial = new THREE.MeshStandardMaterial({ color: 0x39251c, roughness: .85 });
function slot(group) {
  const geometry = new THREE.BufferGeometry(), positions = new Float32Array(N * SIDES * 3), normals = new Float32Array(positions.length), indices = [];
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < SIDES; k++) { const a = i * SIDES + k, b = i * SIDES + (k + 1) % SIDES; indices.push(a, b, a+SIDES, b, b+SIDES, a+SIDES); }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage)); geometry.setIndex(indices);
  const material = tubeMaterial.clone(); material.transparent = true;
  const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.visible = false; group.add(mesh);
  return { mesh, positions, normals, x: new Float64Array(N * 3), old: new Float64Array(N * 3), owner: null, used: false, acc: 0, floors: new Float64Array(N) };
}
export class Leashes {
  constructor(ctx, group) { this.ctx = ctx; this.group = group; this.slots = []; this.calls = 0; }
  begin() { this.calls = 0; for (const s of this.slots) s.used = false; }
  put(g, ax, ay, az, bx, by, bz, length, dt, ox, oz, fade) {
    let s = null;
    for (let i = 0; i < this.slots.length; i++) if (this.slots[i].owner === g) { s = this.slots[i]; break; }
    if (!s) { for (let i = 0; i < this.slots.length; i++) if (!this.slots[i].owner) { s = this.slots[i]; break; } if (!s && this.slots.length < MAX) { s = slot(this.group); this.slots.push(s); } if (!s) return; }
    const x = s.x, old = s.old, end = (N-1)*3, rest = length/(N-1), geo = this.ctx.geo;
    const height = geo.height, first = g.free ? 0 : 3;
    ay += height?.(ax, az) || 0; by += height?.(bx, bz) || 0;
    if (s.owner !== g || (!g.free && Math.hypot(x[0]-ax,x[1]-ay,x[2]-az) > 3) || Math.hypot(x[end]-bx,x[end+1]-by,x[end+2]-bz) > 3) {
      for (let i = 0; i < N; i++) { const t = i/(N-1), j = i*3; x[j]=ax+(bx-ax)*t; x[j+1]=ay+(by-ay)*t-.1*Math.sin(t*Math.PI); x[j+2]=az+(bz-az)*t; } old.set(x); s.acc = 0; s.owner = g;
    }
    s.used = true; s.mesh.visible = true; s.mesh.material.opacity = fade; this.calls++;
    if (!g.free) { x[0]=old[0]=ax; x[1]=old[1]=ay; x[2]=old[2]=az; } x[end]=bx; x[end+1]=by; x[end+2]=bz;
    s.acc = Math.min(s.acc+dt,.05);
    while (s.acc >= H) {
      s.acc -= H;
      for (let j=first;j<end;j+=3) for (let k=0;k<3;k++) { const i=j+k, v=x[i]; x[i] += (v-old[i])*.985 - (k===1 ? 9.81*H*H : 0); old[i]=v; }
      for (let j=first;j<end;j+=3) s.floors[j/3]=(height?.(x[j],x[j+2])||0)+(geo.floor?.(x[j],x[j+2])||0)+.009;
      for (let iter=0;iter<10;iter++) {
        for (let j=0;j<end;j+=3) { const k=j+3, dx=x[k]-x[j],dy=x[k+1]-x[j+1],dz=x[k+2]-x[j+2],d=Math.hypot(dx,dy,dz); if(d<1e-8)continue; const f=(d-rest)/d, a=j===0&&!g.free?0:k===end?1:.5,b=1-a; x[j]+=dx*f*a;x[j+1]+=dy*f*a;x[j+2]+=dz*f*a; x[k]-=dx*f*b;x[k+1]-=dy*f*b;x[k+2]-=dz*f*b; }
        for(let j=first;j<end;j+=3) { const floor=s.floors[j/3]; if(x[j+1]<floor)x[j+1]=floor; }
      }
    }
    for(let i=0;i<N;i++) {
      const j=i*3, a=Math.max(0,j-3),b=Math.min(end,j+3), dx=x[b]-x[a],dy=x[b+1]-x[a+1],dz=x[b+2]-x[a+2],d=Math.hypot(dx,dy,dz)||1;
      const tx=dx/d,ty=dy/d,tz=dz/d, h=Math.hypot(tx,tz); const ux=h>.001?tz/h:1,uz=h>.001?-tx/h:0, vx=ty*uz,vy=tz*ux-tx*uz,vz=-ty*ux;
      const y=x[j+1]-(height?.(x[j],x[j+2])||0);
      for(let k=0;k<SIDES;k++) { const t=k*2*Math.PI/SIDES,c=Math.cos(t),v=Math.sin(t), n=(i*SIDES+k)*3, nx=ux*c+vx*v,ny=vy*v,nz=uz*c+vz*v; s.normals[n]=nx;s.normals[n+1]=ny;s.normals[n+2]=nz;s.positions[n]=x[j]-ox+.009*nx;s.positions[n+1]=y+.009*ny;s.positions[n+2]=x[j+2]-oz+.009*nz; }
    }
    s.mesh.geometry.attributes.position.needsUpdate = s.mesh.geometry.attributes.normal.needsUpdate = true;
  }
  end() { for(const s of this.slots) if(!s.used){s.owner=null;s.mesh.visible=false;} }
}
