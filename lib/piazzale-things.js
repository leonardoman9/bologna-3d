// The small things of piazza delle Medaglie d'Oro that the street furniture does not have, at their OpenStreetMap places:
// ticket machines, the defibrillator, the fire hydrant, the camera masts with their notice. One mesh and one picture for
// all of them; each is a loose prop (lib/indoor.js). Names are altered, logos invented.
import * as THREE from 'three';
import { at, ROT } from './station-plan.js';
import { carveProps } from './indoor.js';

// one 512 x 256 picture: four panels and, in the last corner, plain white for everything painted by vertex colour
function picture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#e0682a'; g.fillRect(0, 0, 128, 256); g.fillStyle = '#fff'; g.font = '800 23px Futura, "Trebuchet MS", sans-serif'; g.fillText('Aerobuss', 64, 30); g.font = 'italic 600 12px Georgia, serif'; g.fillText('aeroporto · airport', 64, 54, 120);
  g.fillStyle = '#1b2430'; g.fillRect(16, 72, 96, 66); g.fillStyle = '#9fd8ef'; g.font = '700 14px Helvetica, sans-serif'; g.fillText('BIGLIETTI', 64, 92); g.fillText('TICKETS', 64, 116); g.fillStyle = '#33373d'; for (let i = 0; i < 9; i++) g.fillRect(38 + i % 3 * 19, 152 + Math.floor(i / 3) * 17, 14, 12);
  g.fillStyle = '#fff'; g.fillRect(34, 212, 60, 8); g.font = '600 13px Helvetica, sans-serif'; g.fillText('11,00 €', 64, 236);
  g.fillStyle = '#b8201c'; g.fillRect(128, 0, 128, 256); g.fillStyle = '#f4efe6'; g.font = '800 34px "Gill Sans", Helvetica, sans-serif'; g.fillText('Tperr', 192, 32); g.fillStyle = '#20262e'; g.fillRect(144, 62, 96, 72); g.fillStyle = '#e8f0c8'; g.font = '700 14px "Courier New", monospace'; g.fillText('BIGLIETTI', 192, 88); g.fillText('BUS', 192, 110);
  g.fillStyle = '#cfd2d6'; g.fillRect(152, 150, 80, 44); g.fillStyle = '#33373d'; g.fillRect(162, 166, 60, 7); g.fillStyle = '#f4efe6'; g.font = '600 13px Helvetica, sans-serif'; g.fillText('monete · carte', 192, 218);
  g.fillStyle = '#1f8a4c'; g.fillRect(256, 0, 128, 256); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(320, 122); g.bezierCurveTo(250, 76, 282, 26, 320, 58); g.bezierCurveTo(358, 26, 390, 76, 320, 122); g.fill();
  g.fillStyle = '#1f8a4c'; g.beginPath(); g.moveTo(328, 50); g.lineTo(304, 84); g.lineTo(318, 84); g.lineTo(310, 108); g.lineTo(338, 70); g.lineTo(322, 70); g.fill(); g.fillStyle = '#fff'; g.font = '900 50px Helvetica, sans-serif'; g.fillText('DAE', 320, 160); g.font = '600 15px Helvetica, sans-serif'; g.fillText('defibrillatore', 320, 200); g.fillText('chiama il 112', 320, 224);
  g.fillStyle = '#f2c233'; g.fillRect(384, 0, 128, 128); g.fillStyle = '#1c1c1c'; g.fillRect(410, 32, 56, 28); g.beginPath(); g.moveTo(466, 38); g.lineTo(492, 30); g.lineTo(492, 62); g.lineTo(466, 54); g.fill(); g.font = '800 17px "Arial Narrow", sans-serif'; g.fillText('AREA VIDEO', 448, 86); g.fillText('SORVEGLIATA', 448, 108);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const WHITE = [480, 192];
const PANEL = { aerobus: [0, 0, 128, 256], tper: [128, 0, 128, 256], dae: [256, 0, 128, 256], video: [384, 0, 128, 128] };

export function things(ctx) {
  const pos = [], nor = [], colour = [], uv = [], specs = [], C = new THREE.Color();
  // a shape placed at (u, d) with its front turned by `turn` from facing the square; white texel unless a panel is given
  const put = (g, u, d, turn, x, y, z, hex, panel) => {
    const n = g.index ? g.toNonIndexed() : g, T = n.attributes.uv;
    for (let i = 0; i < T.count; i++) { const p = panel ? PANEL[panel] : null; uv.push(p ? (p[0] + T.getX(i) * p[2]) / 512 : WHITE[0] / 512, p ? 1 - (p[1] + (1 - T.getY(i)) * p[3]) / 256 : 1 - WHITE[1] / 256); }
    const [wx, wz] = at(u, d); n.translate(x, y, z); n.rotateY(ROT + turn); n.translate(wx, 0, wz); C.set(hex);
    for (let i = 0; i < n.attributes.position.count; i++) { pos.push(n.attributes.position.getX(i), n.attributes.position.getY(i), n.attributes.position.getZ(i)); nor.push(n.attributes.normal.getX(i), n.attributes.normal.getY(i), n.attributes.normal.getZ(i)); colour.push(C.r, C.g, C.b); }
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), prop = (u, d, turn, hw, hd, y1, mass) => specs.push({ at: at(u, d), yaw: ROT + turn, y: [-.02, y1], half: [hw, hd], mass, floor: 0 });
  // a ticket machine: cabinet, hood and its painted front
  const machine = (u, d, turn, body, panel) => {
    put(box(.72, 1.75, .42), u, d, turn, 0, .875, 0, body); put(box(.8, .08, .52), u, d, turn, 0, 1.8, .03, '#33373d');
    put(new THREE.PlaneGeometry(.62, 1.24), u, d, turn, 0, 1, .214, '#ffffff', panel); prop(u, d, turn, .42, .32, 1.86, 160);
  };
  machine(56.2, -54, -Math.PI / 2, '#c95c22', 'aerobus');      // by the long shelter on the airport side
  machine(-31.55, -28.8, Math.PI / 2, '#9c1c19', 'tper');       // against the western hall
  // the defibrillator on its post, among the benches
  put(box(.12, 1.1, .12), 34.7, -38.7, 0, 0, .55, 0, '#8b9093'); put(box(.5, .72, .24), 34.7, -38.7, 0, 0, 1.45, 0, '#dfe6df');
  for (const s of [0, Math.PI]) put(new THREE.PlaneGeometry(.44, .66), 34.7, -38.7, s, 0, 1.45, .122, '#ffffff', 'dae');
  prop(34.7, -38.7, 0, .27, .16, 1.83, 45);
  // the pillar hydrant
  put(new THREE.CylinderGeometry(.13, .16, .72, 10), 69.6, -17.1, 0, 0, .36, 0, '#b5241c'); put(new THREE.SphereGeometry(.14, 10, 6, 0, 6.2832, 0, 1.6), 69.6, -17.1, 0, 0, .72, 0, '#b5241c');
  put(new THREE.CylinderGeometry(.06, .06, .42, 8).rotateZ(Math.PI / 2), 69.6, -17.1, 0, 0, .5, 0, '#8e1b15'); prop(69.6, -17.1, 0, .23, .18, .88, 120);
  // two masts with their cameras, the notice on one of them
  for (const [u, d, a] of [[58.5, -55.2, .6], [55.9, -55.3, -.2]]) {
    put(new THREE.CylinderGeometry(.06, .09, 5.6, 8), u, d, 0, 0, 2.8, 0, '#6e7478'); put(box(.16, .18, .42), u, d, a, 0, 5.5, .2, '#e8e8e4'); put(box(.1, .1, .04), u, d, a, 0, 5.5, .43, '#15171a');
    if (a > 0) for (const s of [0, Math.PI]) put(new THREE.PlaneGeometry(.42, .42), u, d, s, 0, 2.5, .095, '#ffffff', 'video');
    prop(u, d, 0, .5, .5, 5.7, 130);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['color', colour, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.computeBoundingSphere();
  const group = new THREE.Group(); group.name = 'piazzale'; ctx.scene.add(group);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: picture(), vertexColors: true, roughness: .6, metalness: .15 })); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; group.add(mesh);
  carveProps(ctx, group, specs);
}
