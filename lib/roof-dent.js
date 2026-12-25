// A falling object leaves a local depression on upper bodywork. Coordinates are in the car's local frame.
import * as THREE from 'three';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function roofDisplacement(x, y, z, dent) {
  if (!dent?.depth) return 0;
  const t = clamp((y-.55)/.5, 0, 1), high = t*t*(3-2*t), dx = (x-dent.x)/.8, dz = (z-dent.z)/1.05;
  return dent.depth * .48 * high * Math.exp(-dx*dx-dz*dz);
}
// Give broad, low-polygon roof triangles enough vertices to bend. Only meshes touched by a top impact are refined;
// other attributes are interpolated as well, so texture coordinates and vertex colours stay intact.
export function refineRoof(base, dent) {
  const source = base.index ? base.toNonIndexed() : base.clone(), attrs = source.attributes;
  if (!attrs.position || Object.values(attrs).some(a => a.isInterleavedBufferAttribute || a.itemSize > 4)) return source;
  const names = Object.keys(attrs), fields = names.map(name => ({ name, attr: attrs[name], out: [] }));
  const vertex = i => fields.map(({attr}) => Array.from({length:attr.itemSize}, (_,k) => attr.array[i*attr.itemSize+k]));
  const mid = (a,b) => a.map((v,i) => v.map((x,k) => (x+b[i][k])*.5));
  const emit = v => { for (let i=0;i<fields.length;i++) fields[i].out.push(...v[i]); };
  const pos = names.indexOf('position');
  function triangle(a,b,c,level) {
    const A=a[pos], B=b[pos], C=c[pos], dx=Math.max(0, Math.min(A[0],B[0],C[0])-dent.x, dent.x-Math.max(A[0],B[0],C[0])), dz=Math.max(0, Math.min(A[2],B[2],C[2])-dent.z, dent.z-Math.max(A[2],B[2],C[2]));
    const near=dx*dx/2.25+dz*dz/4 < 1 && Math.max(A[1],B[1],C[1]) > .55;
    const edge=(u,v)=>Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2]);
    if(level && near && Math.max(edge(A,B),edge(B,C),edge(C,A))>.55) { const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a); triangle(a,ab,ca,level-1); triangle(ab,b,bc,level-1); triangle(ca,bc,c,level-1); triangle(ab,bc,ca,level-1); }
    else { emit(a);emit(b);emit(c); }
  }
  for(let i=0;i<attrs.position.count;i+=3) triangle(vertex(i),vertex(i+1),vertex(i+2),2);
  const g = new THREE.BufferGeometry(); for(const f of fields) g.setAttribute(f.name,new THREE.BufferAttribute(new f.attr.array.constructor(f.out),f.attr.itemSize,f.attr.normalized));
  source.dispose(); return g;
}
