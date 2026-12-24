// University district landmarks. All plans are from the mapped OSM footprints,
// the elevations are reconstructed from municipal and institutional photographs.
import { C, BRICK, STONE, MARBLE, PLASTER, VOID, GLASS, DOOR, SHUTTER, CARVED, METAL } from './places-kit.js';
import { arcade, row, posts, fronts, centre, along, carcass } from './places-common.js';

const theatreId = 148753535, donatoId = 148881608;
const churchColour = '#d7b889', theatreColour = '#d8bbaa', porchColour = '#c98267';
const conservatoryColour = '#c98452';
const distance = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
const box = (K, u, y, w, h, d, colour, kind = STONE, z = 0) => K.box(u-w/2,u+w/2,y,y+h,z,z+d,kind,colour,{back:true,bottom:true});
function border(K, p, q, y, kind=PLASTER, color=C.sand) { const L = K.edge(p,q); K.mould(0,L,y-.18,y,.26,color,kind); }
function frameWindow(K, u, y, w, h, color=C.sand, z=0, type='q') { K.ring({ u, y, w, h, t:type }, .16,.07,color,STONE,z,false); }
function simple(K, b, h, colour, skip = []) {
  K.world(); b.p.forEach((r, ri) => r.forEach((a,i) => { if (!ri && skip.includes(i)) return; const c=r[(i+1)%r.length]; K.sideWall(a,c,0,h,b.w[ri]?.[i] === '2' ? 3 : 1,colour,b.r,h); }));
  K.world(); K.hip(b.p[0],h,.25,.25);
}
function* theatre(K,G,B) {
  const b=B.get(theatreId), front = fronts(b)[0];
  const { l, r, L } = front, n=10, bay=L/n, depth=4.4, spring=4.25, top=6.7, h=16.8;
  // Everything behind the terrace: the foyer and main volume, with tall stage tower behind it.
  const outer=b.p[0], f=front.edges[0][1], next=(f+1)%outer.length, previous=(f+outer.length-1)%outer.length;
  K.world(); for (let i=0;i<outer.length;i++) if (i!==f && i!==next && i!==previous) K.sideWall(outer[i],outer[(i+1)%outer.length],0,h,1,theatreColour,b.r,h);
  K.edge(l,r); const rBack=K.toWorld(L,-depth), lBack=K.toWorld(0,-depth);
  // Trim the side walls back to the foyer, leaving the two arcade ends open like the real portico.
  K.sideWall(outer[previous],rBack,0,h,1,theatreColour,b.r,h); K.sideWall(lBack,outer[(next+1)%outer.length],0,h,1,theatreColour,b.r,h);
  const rearPlan=outer.map((p,i)=>i===f?rBack:i===next?lBack:p); K.world(); K.hip(rearPlan,h,.19,.3);
  yield;
  K.edge(l,r);
  // Doric arcade with a stone architrave supporting a deep open terrace facing Piazza Verdi.
  // one wall a bay and the columns drawn here: a bay or a column can be taken out by itself (layers/colonne.js)
  const column={r:.34,base:.43,capH:.43,c:porchColour,cap:'#d9c6ad'};
  for(let i=0;i<n;i++) arcade(K,i*bay,(i+1)*bay,{n:1,ends:false,T:top,sp:spring,hw:.28,col:column,f:[.19,.1,'#e1cdb7',STONE],thick:.6,k:PLASTER,c:porchColour});
  if(!K.far) for(let i=0;i<=n;i++) K.column(Math.min(L-column.r*1.2,Math.max(column.r*1.2,i*bay)),-.3,spring,column.r,column);
  K.mould(-.14,L+.14,top-.24,top,.43,'#c7b7a3',STONE);
  K.mould(-.14,L+.14,top,top+.15,.52,'#b3a99b',STONE);
  K.box(0,L,top-.22,top,-depth,.1,STONE,'#a89884',{bottom:true});
  if (!K.far) {
    for (let i=0;i<=n;i++) { const u=Math.min(L-.15,Math.max(.15,i*bay)); box(K,u,top,.55,1.08,.44,'#c6b59d',STONE,-.3); }
    for (let i=0;i<n;i++) for (let j=1;j<12;j++) { const u=bay*(i+j/12); K.lathe(u,-.075,[[.09,top+.08],[.12,top+.15],[.07,top+.29],[.1,top+.62],[.06,top+.82],[.12,top+.92]],STONE,'#d7c6ad',{n:5}); }
  }
  K.box(0,L,top+.88,top+1.05,-.3,.19,STONE,'#d6c6ad',{bottom:true});
  K.box(0,L,top+.04,top+.2,-.25,.13,STONE,'#c9b8a4');
  const foyer = row(n,0,L,{y:top+1.35,w:bay*.64,h:7,t:'r',fill:GLASS,c:'#6a432f',d:.22,f:[.22,.13,C.sand,STONE],sill:.13});
  K.wall(0,L,top,h,-depth,{c:theatreColour,k:PLASTER,holes:foyer});
  for(let i=0;i<n;i++) { const u=bay*(i+.5); K.ring({u,y:top+1.1,w:bay*.82,h:7.7,t:'r'},.12,.14,'#bd9c86',PLASTER,-depth,false); }
  K.mould(0,L,h-.64,h,.35,'#c1a28e',PLASTER,-depth);
  K.mould(0,L,top+.76,top+1.05,.17,'#b79a83',STONE,-depth);
  const doors = row(n,0,L,{y:1.55,w:bay*.51,h:3.2,t:'q',fill:GLASS,c:'#493e35',d:.32,f:[.18,.08,C.sand,STONE]});
  for(const i of [1,4,5,8]) doors[i]={u:doors[i].u,y:0,w:bay*.60,h:spring+.3,t:'r',fill:DOOR,c:'#5b4034',d:.3,f:[.19,.12,'#ba9b82',STONE]};
  K.wall(0,L,0,top-.2,-depth,{c:porchColour,k:PLASTER,holes:doors});
  if (!K.far) for(let i=0;i<n;i++) if(doors[i].y>0) { const u=doors[i].u; box(K,u,.48,1.25,.67,.06,'#291f1b',PLASTER,-depth+.03); box(K,u,.55,1.12,.51,.025,'#e1d7bc',PLASTER,-depth+.09); }
  yield;
  K.world(); const stage=[[576.8,-307.7],[602.2,-320.9],[612.9,-302.5],[587.4,-289.5]]; K.prism(stage,h-1,24.5,PLASTER,'#b8a08d'); K.hip(stage,24.5,.20,.3);
  // Paving immediately beneath the portico (the square itself is managed by streetlife).
  if (G && b.gf) for (const p of b.gf.f) G.poly(p,4,'#a49584');
}

function* donato(K,G,B) {
  const b=B.get(donatoId), l=b.p[0][5], r=b.p[0][4], L=K.edge(l,r), roofY=12.4, ridge=15.0;
  // The narrow single-nave church is distinguished by painted Baroque architecture rather than a brick facade.
  const front=4, outer=b.p[0]; K.world();
  outer.forEach((a,i)=>{ if(i!==front) K.sideWall(a,outer[(i+1)%outer.length],0,roofY,3,churchColour,b.r,roofY); });
  K.edge(l,r); const d=distance(outer[0],l);
  K.gable(0,L,-d,.16,roofY,ridge,C.roof,.32);
  const portal={u:L*.5,y:.25,w:L*.26,h:5.15,t:'q',fill:DOOR,c:'#544e33',d:.27,f:[.24,.13,'#c8af85',STONE]};
  const window={u:L*.5,y:6.4,w:L*.22,h:2.86,t:'s',rise:.39,fill:GLASS,c:'#5e6654',d:.18,f:[.17,.09,'#c8af85',STONE]};
  K.wall(0,L,0,roofY,0,{c:churchColour,k:PLASTER,holes:[portal,window],top:[[L,roofY],[L/2,ridge],[0,roofY]]});
  K.mould(0,L,0,.37,.09,'#a18c6b',STONE);
  for(const u of [.25,L-.95]) { K.box(u,u+.7,.4,roofY,-.018,.12,PLASTER,'#b9a17c'); K.mould(u-.11,u+.81,roofY-.42,roofY-.17,.23,'#b19872',STONE); }
  // Painted pilasters, pale scrolls and arched outlines follow the 1751 decoration; the function draws them almost flat.
  if(!K.far) {
    for(const s of [-1,1]) {
      const u=L*(.5+s*.32); for(let j=0;j<4;j++) K.box(u+j*.075-.13,u+j*.075-.1,.95,9.28,.013,.028,PLASTER,'#c6b08a');
      K.mould(u-.5,u+.5,9.22,9.36,.055,'#bda47d',PLASTER);
    }
    for(let i=0;i<20;i++) { const a=i/20*Math.PI,b=(i+1)/20*Math.PI, x0=L/2+Math.cos(a)*L*.43,x1=L/2+Math.cos(b)*L*.43,y0=11.4+Math.sin(a)*1.75,y1=11.4+Math.sin(b)*1.75; K.quad([x1,y1-.16,.045],[x0,y0-.16,.045],[x0,y0,.045],[x1,y1,.045],PLASTER,'#b7a07b'); }
    for(const side of [-1,1]) for(let i=0;i<12;i++) {const a=i/12*Math.PI,b=(i+1)/12*Math.PI,x0=L/2+side*(.8+Math.cos(a)*.95),x1=L/2+side*(.8+Math.cos(b)*.95),y0=5.75+Math.sin(a)*.58,y1=5.75+Math.sin(b)*.58; K.quad([x1,y1-.12,.17],[x0,y0-.12,.17],[x0,y0,.17],[x1,y1,.17],CARVED,'#c3ab80'); }
  }
  K.mould(L*.31,L*.69,5.55,5.83,.34,'#bb9d76',STONE);
  K.slope([0,roofY],[L/2,ridge],.2,.03,STONE,'#8e7960',.7,.18); K.slope([L/2,ridge],[L,roofY],.2,.03,STONE,'#8e7960',.7,.18);
  K.box(L/2-.035,L/2+.035,ridge,ridge+1.2,-.3,-.24,METAL,'#63645c',{back:true}); K.box(L/2-.35,L/2+.35,ridge+.75,ridge+.82,-.3,-.24,METAL,'#63645c',{back:true});
  // Small bell stage on the side by the sacristy, visible behind the yellow adjoining structure.
  K.world(); const t=[[340.4,-170.9],[343.8,-168.1],[341.3,-165.0],[338.1,-167.6]];
  K.prism(t,roofY-1,16.3,PLASTER,'#d7bd86',{top:false}); for(let i=0;i<4;i++){const len=K.edge(t[(i+1)%4],t[i]); K.wall(0,len,16.3,18.3,0,{c:'#cfb37e',k:PLASTER,holes:[{u:len/2,y:16.55,w:len*.38,h:1.3,t:'r',fill:VOID,d:.22}]});} K.world();K.hip(t,18.3,.35,.24);
  yield;
}

function* conservatorio(K,G,B) {
  const b=B.get(148889211), back=B.get(148889610), court=B.get(2007796), h=12.0, l=b.p[0][0], r=b.p[0].at(-1);
  // The long ochre street elevation has the large stone portal and a blind pointed Gothic portal beside it.
  simple(K,b,h,conservatoryColour,[8,9,10]);
  let L=K.edge(l,r);
  const door={u:2.1,y:.14,w:2.38,h:4.7,t:'r',fill:DOOR,c:'#614834',d:.22,f:[.28,.16,'#b7a58d',STONE]};
  const blind={u:8.25,y:1.0,w:2.35,h:4.43,t:'p',fill:VOID,c:'#6e6254',d:.16,f:[.27,.1,'#9b795e',BRICK]};
  const square=row(Math.max(1,Math.floor((L-12)/3.2)),11,L,{y:2.1,w:1.18,h:2.4,t:'q',fill:VOID,d:.18,f:[.1,.07,'#b99877',STONE]});
  const top=row(Math.max(5,Math.round(L/4.0)),0,L,{y:7.1,w:1.25,h:2.65,t:'q',fill:GLASS,d:.24,sill:.14,f:[.13,.07,'#a98060',STONE]});
  K.wall(0,L,0,h,.035,{c:conservatoryColour,k:PLASTER,holes:[door,blind,{u:5.2,y:.75,w:1.75,h:2.9,t:'s',rise:.42,fill:PLASTER,c:conservatoryColour,d:.06,f:[.12,.01,'#a07e61',BRICK]},{u:5.2,y:4.05,w:1.03,h:1.03,t:'o',fill:VOID,c:'#4e4339',d:.13},...square,...top]});
  K.mould(.45,3.8,door.h+.45,door.h+.73,.24,'#ae9b7f',STONE); K.poly([[6.65,5.8,.14],[9.85,5.8,.14],[8.25,6.65,.14]],STONE,'#b3a086');
  K.mould(6.6,9.9,.45,.82,.16,'#cec0a3',MARBLE);
  for (const w of top) if(!K.far) { for(const s of [-1,1]) box(K,w.u+s*.88,w.y,.46,w.h,.045,'#6d665c',SHUTTER,.06); }
  K.mould(0,L,h-.55,h-.30,.15,'#af805d',PLASTER);
  // The memorial plaques and notice above the entry are modelled as carved stone.
  box(K,2.1,5.8,1.7,.76,.045,'#e3dccf',STONE,.12); box(K,5.2,5.3,.8,.69,.045,'#d2c5ad',STONE,.09);
  if(!K.far) for(let i=0;i<4;i++) box(K,2.1,5.93+i*.115,1.22,.024,.004,'#7e7569',PLASTER,.168);
  // Remaining conservatory facade segments follow the actual map bend.
  for(const i of [8,9]) { const a=b.p[0][i],q=b.p[0][i+1],len=K.edge(q,a); if(len<.5) continue; const windows=row(Math.max(1,Math.round(len/3.3)),0,len,{y:7.1,w:Math.min(1.05,len*.65),h:2.45,t:'q',fill:SHUTTER,d:.16,f:[.11,.05,'#b18c68',STONE]}); K.wall(0,len,0,h,.01,{c:conservatoryColour,k:PLASTER,holes:windows}); }
  yield;
  for(const s of [back,B.get(148889429),B.get(148889392)]) { simple(K,s,12.0,conservatoryColour); yield; }
  // The former Augustinian cloister at the heart of the school is a low two-storey orange rectangle.
  K.world(); const o=court.p[0], inner=court.p[1], H=10.4;
  o.forEach((a,i)=>K.sideWall(a,o[(i+1)%o.length],0,H,3,conservatoryColour,court.r));
  for(let i=0;i<inner.length;i++) {const a=inner[i],q=inner[(i+1)%inner.length],len=K.edge(q,a),n=Math.max(3,Math.round(len/3.4)),span=len/n;
    arcade(K,0,len,{n,T:4.75,sp:2.7,hw:.22,col:{r:.23,c:'#a89477',cap:'#c8b49b',capH:.32,base:.25},f:[.14,.08,'#bc8d66',PLASTER],thick:.5,c:'#c48055',k:PLASTER});
    const windows=row(n,0,len,{y:6.1,w:span*.49,h:2.2,t:'q',fill:SHUTTER,d:.2,f:[.11,.06,'#b79c7e',STONE],sill:.1});
    K.wall(0,len,4.75,H,0,{c:'#c87853',k:PLASTER,holes:windows}); K.mould(0,len,H-.34,H,.18,'#b5906e',PLASTER); K.mould(0,len,4.75,4.95,.15,'#c3a78a',STONE);
  }
  K.world(); K.lid(o,H,0,C.roof,1,[inner]);
  if(G) {G.poly(inner,6,'#616d45'); const [cx,cz]=centre(inner);K.lathe(cx,cz,[[.85,0],[.85,.19],[.62,.45],[.64,1.0],[.75,1.1],[.5,1.1],[.5,.82]],STONE,'#8c8375',{n:12});}
}
// The arcade of the Teatro Comunale as layers/colonne.js needs it
export function theatreArcade(B) {
  const f = fronts(B.get(theatreId) || {})[0]; return f && { l: f.l, r: f.r, L: f.L, n: 10, spring: 4.25, top: 6.7, thick: .6, rad: .34, colour: porchColour };
}
export default [
 {name:'Teatro Comunale',x:599,z:-299,r:37,build:theatre,solid(geo,B){const f=fronts(B.get(theatreId))[0];if(f) posts(geo,f.l,f.r,10,.39,.3);}},
 {name:'Chiesa di San Donato',x:346,z:-163,r:18,build:donato},
 {name:'Conservatorio G.B. Martini',x:510,z:-157,r:62,build:conservatorio,solid(geo,B){for(const f of fronts(B.get(2007796))) posts(geo,f.l,f.r,Math.max(3,Math.round(f.L/3.4)),.26,.3);}},
];
