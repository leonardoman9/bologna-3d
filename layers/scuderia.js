// La Scuderia: the student bar in Piazza Verdi 2, INSIDE the building on its real facade: flush shop front on the street,
// open door you walk through, and the bar room (counter, taps, bottles, tables, posters, lamps) within the walls.
import * as THREE from 'three';
import { material, scaleSurfaceUV, addGround } from '../lib/interior.js';
import { addRoom, updateRooms, merge, lampLit } from '../lib/openings.js';
import { shopFront, signTexture as signBoard } from '../lib/shopfront.js';
const F = [635.05, -261.6];                                  // midpoint of the real facade on Piazza Verdi
const NX = -0.467, NZ = -0.884, YAW = Math.atan2(NX, NZ);    // outward normal toward the square; local +z = outward, -z = into the building
const W = 8.6, D = 6.2, H = 3.78, DOORL = -1.35, DOORR = 1.35, DOORH = 2.75;
function signTexture() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 180; const g = cv.getContext('2d');
  g.fillStyle = '#14231b'; g.fillRect(0, 0, 1024, 180); g.strokeStyle = '#c9a45c'; g.lineWidth = 8; g.strokeRect(7, 7, 1010, 166);
  g.fillStyle = '#f1e3bd'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 86px Georgia,"Times New Roman",serif'; g.fillText('LA SCUDERIA', 512, 78);
  g.fillStyle = '#c9a45c'; g.font = '600 25px Georgia,serif'; g.fillText('PIAZZA VERDI 2 · BOLOGNA', 512, 142);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function menuTexture() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 640; const g = cv.getContext('2d');
  g.fillStyle = '#1b2721'; g.fillRect(0, 0, 512, 640); g.strokeStyle = '#7a5a35'; g.lineWidth = 16; g.strokeRect(8, 8, 496, 624);
  g.fillStyle = '#f3ead2'; g.textAlign = 'center'; g.font = '700 46px Georgia,serif'; g.fillText('LA SCUDERIA', 256, 78); g.font = 'italic 600 24px Georgia,serif'; g.fillStyle = '#e8c377'; g.fillText('— MENU —', 256, 116);
  g.textAlign = 'left'; g.font = '600 30px Georgia,serif';
  const rows = [['Birra artigianale', '5,00'], ['Spritz', '6,00'], ['Vino della casa', '4,50'], ['Caffè', '1,20'], ['Panino', '6,00'], ['Piadina', '5,50'], ['Tagliere', '9,00'], ['Acqua', '1,00']];
  rows.forEach(([n, p], i) => { const y = 180 + i * 50; g.fillStyle = '#f3ead2'; g.fillText(n, 44, y); g.textAlign = 'right'; g.fillStyle = '#e8c377'; g.fillText('€ ' + p, 468, y); g.textAlign = 'left'; });
  g.fillStyle = '#9fb8a4'; g.font = 'italic 500 22px Georgia,serif'; g.fillText('Gestita dagli studenti · Aperta tutti i giorni', 46, 602);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function posterTexture(i) {
  const cv = document.createElement('canvas'); cv.width = 300; cv.height = 420; const g = cv.getContext('2d');
  const pal = [['#e0422f', '#f7d47a', '#1d1f24'], ['#1f6feb', '#f5efe2', '#e8b93a'], ['#2f7d4f', '#f6e2b3', '#201a16'], ['#8a3d63', '#f3d9e6', '#f2c14e'], ['#1a1a1c', '#ffcf4a', '#e84a3a'], ['#d9a12c', '#1d1f24', '#f5efe2']][i % 6];
  g.fillStyle = pal[0]; g.fillRect(0, 0, 300, 420); g.fillStyle = pal[1]; g.beginPath(); g.arc(70 + (i % 3) * 60, 150, 80, 0, Math.PI * 2); g.fill(); g.fillStyle = pal[2]; g.beginPath(); g.arc(230, 250, 95, 0, Math.PI * 2); g.fill();
  g.fillStyle = pal[1]; g.textAlign = 'center'; g.font = '800 46px Helvetica,Arial,sans-serif'; const words = [['APERITIVO', 'IN PIAZZA', 'OGNI SERA'], ['LIVE', 'MUSICA', 'DAL VIVO'], ['ASSEMBLEA', 'STUDENTI', 'UNIBO'], ['TORNEO', 'CALCETTO', 'ISCRIVITI'], ['CINEMA', 'IN CORTILE', 'INGRESSO LIBERO'], ['NOTTE', 'BIANCA', 'LA SCUDERIA']][i % 6];
  words.forEach((w, k) => g.fillText(w, 150, Math.min(410, 330 + k * 32), 270));
  g.font = '700 17px Helvetica,Arial,sans-serif'; g.fillStyle = pal[2]; g.fillText('LA SCUDERIA · PIAZZA VERDI 2', 150, 404);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function windowTexture() {                 // warm view inside painted on the closed windows
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 400; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 400); gr.addColorStop(0, '#4a2a1a'); gr.addColorStop(.55, '#8a4a28'); gr.addColorStop(1, '#2a1810'); g.fillStyle = gr; g.fillRect(0, 0, 512, 400);
  for (let r = 0; r < 3; r++) { g.fillStyle = '#3a2314'; g.fillRect(30, 110 + r * 80, 450, 10); for (let k = 0; k < 14; k++) { const cols = ['#2f6b46', '#7a4b1e', '#c9a12c', '#8a2f2a', '#2b4a6b', '#e6dcc8']; g.fillStyle = cols[(r * 3 + k) % cols.length]; g.fillRect(40 + k * 32, 66 + r * 80, 22, 42); } }
  g.fillStyle = '#ffe2a0'; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(58 + k * 66, 34 + (k % 2) * 10, 12, 0, 6.3); g.fill(); }
  g.fillStyle = '#3a2314'; g.fillRect(0, 330, 512, 70); g.fillStyle = '#ffe9c4'; g.font = '700 34px Georgia,serif'; g.textAlign = 'center'; g.fillText('LA SCUDERIA', 256, 376);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export async function add(ctx) {
  const { scene, geo } = ctx;
  const css = document.createElement('style'); css.textContent = `
#bar-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-50%); z-index: 7; background: #f6ecdd; color: #2b1d16; border-radius: 12px; box-shadow: 0 8px 40px #2b1d1670; width: min(390px, calc(100vw - 28px)); max-height: 82vh; overflow: auto; padding: 16px 18px 14px; }
#bar-panel[hidden] { display: none; } #bar-panel h2 { margin: 0 0 2px; font-size: 21px; color: #1c5a3c; } #bar-panel .bsub { margin: 0 0 10px; font-size: 12.5px; color: #6b5748; }
#bar-panel .brow { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; border-top: 1px solid #e2d3bd; font-size: 14px; } #bar-panel .brow small { color: #8a6f5c; margin-left: 6px; }
#bar-panel .bbtn, #bar-close { border: 0; border-radius: 6px; padding: 6px 11px; background: #1c5a3c; color: #fff8ee; cursor: pointer; font: inherit; font-size: 13px; } #bar-panel .bbtn:hover, #bar-close:hover { background: #164a31; }
#bar-panel .bfoot { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; } #bar-panel .bmsg { min-height: 1.2em; margin: 8px 0 0; font-size: 13px; color: #7d3a25; }`;
  document.head.append(css);
  const panel = document.createElement('div'); panel.id = 'bar-panel'; panel.hidden = true; document.body.append(panel);
  const g = new THREE.Group(); g.position.set(F[0], 0, F[1]); g.rotation.y = YAW; scene.add(g);
  const BRICK='#cbc1ad', BRICK2='#a99380', WOOD='#584431', WOOD2='#9a7958', FLOOR='#a59b8c', DARK='#353a38';
  const base=geo.height?.(...F) ?? 0;
  const matsShell = new Map(), matsRoom = new Map(); let target = g;
  const M = c => {if(c?.isMaterial)return c;const cache=target===g?matsShell:matsRoom;let m=cache.get(c);if(!m){const kind=c===FLOOR?'terrazzo':c===BRICK2?'brick':c===WOOD||c===WOOD2||c==='#6f4335'?'wood':'plaster';cache.set(c,m=material(kind,c));m.userData.surface=kind;}return m;};
  const T=m=>addGround(m,base);
  const box = (w, h, d, x, y, z, c, ry = 0, rx = 0) => { const mat=M(c), m=new THREE.Mesh(scaleSurfaceUV(new THREE.BoxGeometry(w,h,d),mat.userData.surface),mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; T(m); target.add(m); return m; };
  const plane = (w, h, x, y, z, mat, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); T(m); target.add(m); return m; };
  const wp = (lx, lz) => { const cs = Math.cos(YAW), sn = Math.sin(YAW); return [F[0] + lx * cs + lz * sn, F[1] - lx * sn + lz * cs]; };
  const local = (x, z) => { const dx = x - F[0], dz = z - F[1], cs = Math.cos(YAW), sn = Math.sin(YAW); return [dx * cs - dz * sn, dx * sn + dz * cs]; };
  const wall = (ax, az, bx, bz) => geo.addWall(wp(ax, az), wp(bx, bz));
  const post = (lx, lz, r) => { const p = wp(lx, lz); geo.addPost(p[0], p[1], r); };

  // ---- flush storefront on the facade (local z = 0 is the wall plane, positive z is the street)
  const WINS = [[-3.85, -1.75, .8, 2.75], [1.75, 3.85, .8, 2.75]];
  shopFront(g, { u0: -W/2, u1: W/2, top: 2.9, door: [DOORL, DOORR, 2.35], wins: WINS, paint: '#2c4a39', dark: '#1a2f24', out: 1, base, signH: .78, sign: signBoard('LA SCUDERIA', 'Caffè · Cucina · Musica   —   Piazza Verdi 2', { bg: '#17281f', w: 2048, h: 200 }) });
  const closedDoor = new THREE.Group(); closedDoor.userData.own = true; g.add(closedDoor); target = closedDoor; { const v = new THREE.MeshBasicMaterial({ map: windowTexture() }); for (const [a, b, y0, y1] of WINS) plane(b - a, y1 - y0, (a + b)/2, (y0 + y1)/2, .012, v); plane(DOORR - DOORL, 2.9, 0, 1.45, .012, new THREE.MeshBasicMaterial({ color: '#4a3422' })); } target = g;

  // ---- the room INSIDE the building (local z from 0 at the facade to -D at the back wall)
  const roomG = new THREE.Group(); roomG.userData.own = true; g.add(roomG); target = roomG;
  { box(W+.12,.045,D+.05,0,.022,-D/2,FLOOR); }
  box(.32, H, D, -W / 2, H / 2, -D / 2, BRICK); box(.32, H, D, W / 2, H / 2, -D / 2, BRICK);
  box(W, H, .3, 0, H / 2, -D + .15, BRICK2);
  box(W + .4, .24, D + .3, 0, H + .1, -D / 2, '#7d4a3a');
  box(W,.08,D,0,H-.02,-D/2,'#d5cdc0');
  // Pitched industrial timber framing and a dark painted wainscot.
  for(const x of [-W/2+.18,W/2-.18])box(.055,1.05,D-.2,x,.525,-D/2,'#52625a');box(W-.3,1.05,.05,0,.525,-D+.33,'#52625a');
  for(const x of [-W/2+.2,W/2-.2]){box(.06,.08,D-.15,x,1.08,-D/2,WOOD);box(.055,.1,D-.15,x,.09,-D/2,'#3f453e');}
  box(W-.25,.07,.07,0,1.08,-D+.32,WOOD);
  for (const z of [-.9, -2.3, -3.7, -5.1]) { box(W, .24, .2, 0, H - .14, z, WOOD); for (const x of [-W / 2 + .3, W / 2 - .3]) box(.3, .38, .26, x, H - .25, z, '#7a4b36'); }
  for (const x of [-1.2, 1.4]) box(.2, .2, D, x, H - .15, -D / 2, WOOD);
  // inside face of the entrance wall (with the doorway) and a doormat
for (const [a, b, y0, y1] of [[-W/2, -3.85, 0, H], [-1.75, DOORL, 0, H], [DOORR, 1.75, 0, H], [3.85, W/2, 0, H], [DOORL, DOORR, 2.9, H], ...WINS.flatMap(q => [[q[0], q[1], 0, q[2]], [q[0], q[1], q[3], H]])]) box(b - a, y1 - y0, .14, (a + b)/2, (y0 + y1)/2, -.08, BRICK);
  box(2.0, .02, .7, 0, .07, -.65, M('#3d2a1a'));

  // bar counter along the left wall, with back shelves, bottles, taps and espresso machine
  const CX = -3.0, CZ0 = -1.2, CZ1 = -5.1, CL = CZ0 - CZ1, CZ = (CZ0 + CZ1) / 2;
  box(.72,1.04,CL,CX,.52,CZ,WOOD);box(.88,.09,CL+.18,CX,1.105,CZ,material('stone','#5b5850',{roughness:.48}));
  for(let k=0;k<8;k++){const z=CZ1+(k+.5)*CL/8;box(.035,.87,CL/8-.035,CX+.371,.53,z,WOOD2);box(.048,.69,CL/8-.12,CX+.4,.53,z,WOOD);}
  box(.06,.09,CL,CX+.43,.11,CZ,'#2d3431');
  box(.05, .05, CL - .1, CX + .42, .22, CZ, '#c9a45c');
  for (const z of [CZ0 - .2, CZ1 + .2]) box(.08, .22, .08, CX + .42, .11, z, '#c9a45c');
  post(CX, CZ0 + .1, .45); post(CX, CZ, .45); post(CX, CZ1 - .1, .45);
  for (let k = 0; k < 4; k++) box(.24, .05, CL - .3, -W / 2 + .28, 1.45 + k * .44, CZ, '#5f4630');
  // Glass bottles have shoulders, necks, caps, paper labels and varied heights.
  { const profiles=[[0,.025],[.04,.025],[.045,.04],[.045,.19],[.035,.225],[.016,.26],[.016,.315],[0,.315]].map(q=>new THREE.Vector2(...q));const ng=46;
    const bodies=new THREE.InstancedMesh(new THREE.LatheGeometry(profiles,12),new THREE.MeshStandardMaterial({color:'#fff',metalness:.1,roughness:.28}),ng),labels=new THREE.InstancedMesh(new THREE.CylinderGeometry(.046,.046,.071,12,1,true),new THREE.MeshStandardMaterial({color:'#e4ddbb',roughness:.85}),ng),caps=new THREE.InstancedMesh(new THREE.CylinderGeometry(.018,.018,.023,10),new THREE.MeshStandardMaterial({color:'#b8a273',roughness:.52,metalness:.5}),ng),dummy=new THREE.Object3D(),col=new THREE.Color();const cols=['#3c6850','#6c4632','#b18a4c','#545c77','#8c6954','#48615d'];
    for(let i=0;i<ng;i++){const k=i%4,j=Math.floor(i/4),z=CZ1+.35+j*.32+(i%3)*.016,baseY=1.48+k*.44,sc=.8+(i%5)*.09;dummy.scale.set(1,sc,1);dummy.position.set(-W/2+.31,baseY,z);dummy.updateMatrix();bodies.setMatrixAt(i,dummy.matrix);col.set(cols[i%cols.length]);bodies.setColorAt(i,col);dummy.position.y=baseY+.13*sc;dummy.updateMatrix();labels.setMatrixAt(i,dummy.matrix);dummy.position.y=baseY+.314*sc;dummy.updateMatrix();caps.setMatrixAt(i,dummy.matrix);}
    for(const m of [bodies,labels,caps]){m.instanceMatrix.needsUpdate=true;T(m);roomG.add(m);}
  }
  for (let k = 0; k < 4; k++) { const z = CZ0 - .55 - k * .42; box(.06, .4, .06, CX - .05, 1.33, z, '#c9a45c'); box(.05, .05, .22, CX - .05, 1.55, z - .08, '#c9a45c'); box(.05, .18, .05, CX - .05, 1.64, z - .18, '#2b1d16'); box(.11, .11, .02, CX + .17, 1.42, z, '#f3ead2'); }
  box(.5, .44, .46, CX - .05, 1.35, CZ1 + .45, '#b9bdc0'); box(.42, .1, .3, CX - .05, 1.6, CZ1 + .45, '#2a2c2e'); box(.3, .06, .12, CX - .05, 1.16, CZ1 + .45, '#3a3d40'); box(.24, .04, .12, CX + .05, 1.15, CZ1 + .45, '#c9a45c'); box(.2,.26,.2,CX+.05,1.25,CZ0-.3,'#e8e2d4');
  const metal=new THREE.MeshStandardMaterial({color:'#b4b8b8',metalness:.75,roughness:.28});
  for(const dz of [-.12,.12]){box(.13,.055,.14,CX+.18,1.29,CZ1+.45+dz,metal);box(.11,.055,.06,CX+.25,1.275,CZ1+.45+dz,'#242925');box(.05,.085,.05,CX+.125,1.23,CZ1+.45+dz,metal);}
  box(.11,.2,.11,CX+.24,1.17,CZ1+.48,'#eee8dc');box(.06,.19,.04,CX+.27,1.17,CZ1+.48,'#eee8dc');
  { const menu = new THREE.Mesh(new THREE.PlaneGeometry(.92, 1.15), new THREE.MeshBasicMaterial({ map: menuTexture() })); menu.position.set(-W / 2 + .14, 2.72, CZ - .6); menu.rotation.y = Math.PI / 2; T(menu); roomG.add(menu); }
  box(.16, .2, .16, CX + .22, 1.2, CZ0 - .9, '#cfe3e6');

  // seating: high round tables with stools, plus a wall bench on the right
  // Seating is kept to the sides; the entrance and a clear aisle to the
  // counter are deliberately free of the circular table collision proxies.
  const tables=[[1.95,-1.7],[.95,-4.65],[2.95,-4.85]];
  for(const [tx,tz] of tables){
    const top=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.045,32),material('wood','#a38562'));top.position.set(tx,.78,tz);T(top);roomG.add(top);post(tx,tz,.43);
    for(const a of [0,Math.PI/2,Math.PI,3*Math.PI/2]){const x=tx+Math.cos(a)*.29,z=tz+Math.sin(a)*.29;box(.045,.76,.045,x,.38,z,'#3b3e39');}
    for(let k=0;k<2;k++){const a=k*Math.PI+.4,sx=tx+Math.cos(a)*.83,sz=tz+Math.sin(a)*.83;if(sx>3.7||sx<.65&&sz>-3.1)continue;
      const chair=new THREE.Group();chair.position.set(sx,0,sz);chair.rotation.y=Math.atan2(tx-sx,tz-sz);roomG.add(chair);
      const chairPart=(w,h,d,x,y,z,c)=>{const a=new THREE.Mesh(scaleSurfaceUV(new THREE.BoxGeometry(w,h,d),'wood'),M(c));a.position.set(x,y,z);T(a);chair.add(a);};
      chairPart(.42,.055,.42,0,.46,0,WOOD2);for(const x of [-.16,.16])for(const z of [-.16,.16])chairPart(.035,.44,.035,x,.225,z,'#343c37');
      for(const x of [-.17,.17])chairPart(.035,.5,.035,x,.68,-.18,'#343c37');chairPart(.39,.2,.045,0,.83,-.18,'#746c55');post(sx,sz,.21);
    }
    box(.11,.18,.11,tx+.09,.89,tz+.07,'#e4d7ba');box(.095,.035,.095,tx+.09,.99,tz+.07,'#c6af82');box(.18,.012,.22,tx-.06,.82,tz-.07,'#e9dcc7');
  }
  box(.56,.14,2.4,W/2-.43,.49,-3.9,'#536256');box(.12,.75,2.4,W/2-.18,.89,-3.9,'#526259');box(.59,.12,2.44,W/2-.43,.38,-3.9,WOOD);
  for(const z of [-2.9,-4.9]){box(.12,.42,.49,W/2-.43,.21,z,WOOD);post(W/2-.43,z,.27);}

  // posters and flyers on the walls
  for (let i = 0; i < 5; i++) plane(.62, .86, -1.2 + i * 1.03, 2.45 + (i % 2) * .08, -D + .32, new THREE.MeshBasicMaterial({ map: posterTexture(i) }), Math.PI);
  for (let i = 0; i < 3; i++) plane(.6, .84, W / 2 - .18, 2.3 + (i % 2) * .1, -5.3 + i * 1.2, new THREE.MeshBasicMaterial({ map: posterTexture(i + 3) }), -Math.PI / 2);
  plane(.62, .84, -W / 2 + .18, 2.55, -.75, new THREE.MeshBasicMaterial({ map: posterTexture(1) }), Math.PI / 2);

  // warm light: string bulbs, pendants and two point lights
  { const nb = 30, bulb = new THREE.InstancedMesh(new THREE.SphereGeometry(.055, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffe0a0' }), nb), d = new THREE.Object3D();
    for (let i = 0; i < nb; i++) { const row = Math.floor(i / 10), k = i % 10, x = -W / 2 + .6 + k * ((W - 1.2) / 9), z = -4.7 + row * 1.75, sag = Math.sin((k / 9) * Math.PI) * .32; d.position.set(x, H - .42 - sag, z); d.updateMatrix(); bulb.setMatrixAt(i, d.matrix); }
    bulb.instanceMatrix.needsUpdate=true;T(bulb);roomG.add(bulb);for(let row=0;row<3;row++){for(let k=0;k<9;k++){const x0=-W/2+.6+k*(W-1.2)/9,x1=x0+(W-1.2)/9,y0=H-.42-Math.sin(k/9*Math.PI)*.32,y1=H-.42-Math.sin((k+1)/9*Math.PI)*.32,z=-4.7+row*1.75;const cable=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,Math.hypot(x1-x0,y1-y0),5),M('#393c37'));cable.position.set((x0+x1)/2,(y0+y1)/2,z);cable.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(x1-x0,y1-y0,0).normalize());T(cable);roomG.add(cable);}} }
  for (const [lx, lz] of [[-1.4, -3.8], [1.6, -2.4], [.2, -1.0]]) { box(.025, 1.0, .025, lx, H - .55, lz, '#222'); const shade = new THREE.Mesh(new THREE.ConeGeometry(.26, .22, 12, 1, true), new THREE.MeshLambertMaterial({ color: '#2f4a3a', side: THREE.DoubleSide })); shade.position.set(lx, 2.74, lz); T(shade); roomG.add(shade); const b = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff0c8' })); b.position.set(lx, 2.68, lz); T(b); roomG.add(b); }
  target = g;

  // ---- collision: room walls with a gap at the doorway, counter, tables; the mapped facade wall is opened at the door
  geo.walkIn.push((x, z) => { const [lx, lz] = local(x, z); return Math.abs(lx) < W / 2 + .1 && lz > -D - .15 && lz < .15; });
  wall(-W / 2, 0, -W / 2, -D); wall(W / 2, 0, W / 2, -D); wall(-W / 2, -D, W / 2, -D);
  wall(-W / 2, -.05, DOORL, -.05); wall(DOORR, -.05, W / 2, -.05); wall(DOORL, -.25, DOORL, .1); wall(DOORR, -.25, DOORR, .1);
  wall(CX - .36, CZ0 + .05, CX + .36, CZ0 + .05); wall(CX + .36, CZ0 + .05, CX + .36, CZ1 - .05);
  { const dw = wp(0, 0); for (const w of [...geo.walls.near(dw[0], dw[1], 5.5)]) { if (!w.building || w.off) continue; const la = local(w.a[0], w.a[1]), lb = local(w.b[0], w.b[1]); if (Math.abs(la[1]) > .9 || Math.abs(lb[1]) > .9) continue;
      const lo = Math.min(la[0], lb[0]), hi = Math.max(la[0], lb[0]); if (hi <= DOORL || lo >= DOORR) continue; const zW = (la[1] + lb[1]) / 2; w.off = true;
      if (lo < DOORL - .02) geo.addWall(wp(lo, zW), wp(DOORL, zW), w.kind, w.building); if (hi > DOORR + .02) geo.addWall(wp(DOORR, zW), wp(hi, zW), w.kind, w.building); } }

  // ---- the wall in front of the room is cut away while someone can look in
  g.updateMatrixWorld(true); lampLit(roomG); merge(roomG); merge(g); roomG.visible = false;
  const room = addRoom({ x: F[0], z: F[1], yaw: YAW, base, out: 1, W, D, w0: -D - .1, w1: .7, far: 75, holes: [[DOORL, DOORR, -.4, 2.9], ...WINS], set(o) { roomG.visible = o; closedDoor.visible = !o; } });

  // ---- ordering at the counter (inside the bar)
  const ITEMS = [['Birra artigianale', 5, 'birra'], ['Spritz', 6, 'spritz'], ['Vino della casa', 4.5, 'vino'], ['Caffè', 1.2, 'caffe'], ['Panino', 6, 'panino'], ['Piadina', 5.5, 'piadina'], ['Tagliere', 9, 'tagliere'], ['Acqua', 1, 'acqua']];
  let msg = ''; const money = () => { const m = ctx.tobacco?.state?.money ?? Infinity; return Number.isFinite(m) ? '€' + m.toFixed(2).replace('.', ',') : '∞'; };
  function drawBar() {
    panel.innerHTML = `<h2>La Scuderia</h2><p class="bsub">Piazza Verdi 2 · bar gestito dagli studenti · portafoglio: <b>${money()}</b></p>
      ${ITEMS.map(([n, p], i) => `<div class="brow"><span>${n}<small>€${p.toFixed(2).replace('.', ',')}</small></span><button class="bbtn" data-o="${i}">Ordina</button></div>`).join('')}
      <p class="bmsg">${msg}</p><div class="bfoot"><span class="bsub">Finisce tutto nello zaino (I).</span><button id="bar-close">Chiudi</button></div>`;
    panel.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const [n, p, id] = ITEMS[+b.dataset.o]; msg = ctx.food?.buy(id, p) || `Ordinato: ${n}`; drawBar(); ctx.audio?.play?.('door', .2, { x: F[0], z: F[1] }); });
    panel.querySelector('#bar-close').onclick = closeBar;
  }
  function openBar() { msg = ''; drawBar(); panel.hidden = false; document.exitPointerLock?.(); }
  function closeBar() { panel.hidden = true; }
  addEventListener('keydown', e => { if (e.code === 'Escape' && !panel.hidden) { e.stopPropagation(); closeBar(); } });
  const act = { label: 'Ordina alla Scuderia', dist: .4, run: openBar };
  ctx.actions.push(() => { if (ctx.driver || ctx.mode !== 'walk') return null; const [lx, lz] = local(ctx.player.x, ctx.player.z); if (lx < -W / 2 || lx > W / 2 || lz > -.3 || lz < -D + .2) return null; const dc = Math.hypot(ctx.player.x - wp(-2.2, -3.0)[0], ctx.player.z - wp(-2.2, -3.0)[1]); if (dc > 2.6) return null; act.dist = dc * .4; return act; });
  ctx.scuderia = { open: openBar, close: closeBar, x: F[0], z: F[1], localOf: local, at: wp, npcs: [], staff: 0 };
  return dt => { const p = ctx.camera.position; g.visible = Math.hypot(p.x - F[0], p.z - F[1]) < 220; if (!ctx.tobacco?.shops.length) updateRooms(p, dt); };
}
