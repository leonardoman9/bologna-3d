// Marco's office behind PIZZA MAFIA is also the storeroom: what fills it. The furniture and goods are models from
// Poly Haven (CC0, see models/CREDITS.txt), made light into models/ufficio.glb; the flour print, the tins and the pizza
// boxes are ours. Every model and print is one instanced draw, and each piece or stack is one loose prop (a shelf goes
// over with what stands on it). Coordinates: the room frame of layers/pizzamafia.js; yaw 0 faces the shop.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { paint, loosen, lamped } from './verdi-kit.js';

const QUARTER = Math.PI / 2, TIN = [.052, .14], BOX = [.42, .046, .42];
// heights of the boards of the two shelving units and of the rack
const BOARDS = [.14, .64, 1.14, 1.66], RACK = [.44, .92, 1.42, 1.9];

function prints() {
  const grain = (g, w, h, ink, n) => { g.fillStyle = ink; let k = 7; for (let i = 0; i < n; i++) { k = (k * 75 + 74) % 65537; g.fillRect(k % w, (k * 31) % h, 2, 2); } };
  // paper sack of flour, laid out on the unwrapping of the sack model
  const flour = paint(512, 512, g => {
    g.fillStyle = '#e4d6b4'; g.fillRect(0, 0, 512, 512); grain(g, 512, 512, '#d3c29a', 2600);
    const panel = (x, y, turn) => { g.save(); g.translate(x, y); g.rotate(turn); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#1f4a7a'; g.fillRect(-92, -72, 184, 12); g.fillRect(-92, 56, 184, 12); g.font = '900 44px "Arial Black",Impact,sans-serif'; g.fillText('FARINA', 0, -30); g.fillStyle = '#b3261c'; g.fillText('00', 0, 14); g.fillStyle = '#3a3428'; g.font = '700 17px Georgia,serif'; g.fillText('per pizza · 25 kg', 0, 44); g.restore(); };
    panel(173, 388, QUARTER); panel(148, 173, -QUARTER); panel(385, 390, -QUARTER);
  });
  flour.flipY = false;
  // a tin of peeled tomatoes: the label round the side; its bottom strip is the bare metal of the two ends
  const tin = paint(512, 192, g => {
    g.fillStyle = '#a9aeb2'; g.fillRect(0, 0, 512, 192); g.fillStyle = '#b8271b'; g.fillRect(0, 12, 512, 132);
    for (let x = 0; x < 512; x += 256) { g.fillStyle = '#f2e6c8'; g.fillRect(x + 40, 26, 176, 104); g.textAlign = 'center'; g.fillStyle = '#1f5a2c'; g.font = '900 30px "Arial Black",Impact,sans-serif'; g.fillText('POMODORI', x + 128, 60); g.fillText('PELATI', x + 128, 90); g.fillStyle = '#c42a1c'; g.beginPath(); g.arc(x + 128, 112, 14, 0, 7); g.fill(); }
  });
  // a flat pizza box: the lid on the left, plain cardboard (with the edge of the lid) on the right
  const box = paint(512, 256, g => {
    g.fillStyle = '#e6dcc4'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#c29a66'; g.fillRect(256, 0, 256, 256); grain(g, 512, 256, '#b8935f55', 900);
    g.strokeStyle = '#a5271c'; g.lineWidth = 7; g.strokeRect(14, 14, 228, 228); g.textAlign = 'center'; g.fillStyle = '#1c1a1a'; g.font = '900 40px "Arial Black",Impact,sans-serif'; g.fillText('PIZZA', 128, 66); g.fillStyle = '#a5271c'; g.fillText('MAFIA', 128, 106);
    g.beginPath(); g.arc(128, 170, 44, 0, 7); g.fill(); g.fillStyle = '#e0a84a'; g.beginPath(); g.arc(128, 170, 36, 0, 7); g.fill(); g.fillStyle = '#c2321c'; for (const [x, y] of [[112, 158], [146, 166], [122, 190]]) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
    g.fillStyle = '#8a6a40'; g.fillRect(256, 110, 256, 10);
  });
  return { flour, tin, box };
}

function tinShape() {
  const g = new THREE.CylinderGeometry(TIN[0], TIN[0], TIN[1], 12).translate(0, TIN[1] / 2, 0), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) > .9) uv.setXY(i, .5, .04); else uv.setY(i, .25 + uv.getY(i) * .75);
  return g;
}
function boxShape() {
  const g = new THREE.BoxGeometry(...BOX).translate(0, BOX[1] / 2, 0), uv = g.attributes.uv;      // faces: +x -x +y -y +z -z, four corners each
  for (let i = 0; i < uv.count; i++) { const lid = i >= 8 && i < 12; uv.setXY(i, (lid ? 0 : .5) + uv.getX(i) * .5, uv.getY(i)); }
  return g;
}

// what stands where. Returns the props: [{ mass, items: [[model, x, y, z, yaw, scale]] }]
function plan() {
  const props = [], prop = mass => { const p = { mass, items: [] }; props.push(p); return (m, x, y, z, yaw = 0, s = 1) => p.items.push([m, x, y, z, yaw, s]); };
  let seed = 11; const rnd = () => (seed = (seed * 137 + 29) % 1009) / 1009, jit = a => (rnd() - .5) * a;
  // a unit of shelving (x, z, facing yaw) and what is on each of its boards, given in its own frame
  const shelving = (model, x, z, yaw, boards, rows, top) => {
    const put = prop(90), c = Math.cos(yaw), s = Math.sin(yaw);
    const on = (m, lx, y, lz, turn = 0, k = 1) => put(m, x + lx * c + lz * s, y, z - lx * s + lz * c, yaw + turn, k);
    put(model, x, 0, z, yaw);
    rows.forEach((row, i) => row?.(on, boards[i]));
    top?.(on, 2.15);
  };
  const tins = (w, high = 1) => (on, y) => { for (let lx = -w / 2; lx <= w / 2 + .001; lx += .112) for (const lz of [-.1, .02, .14]) for (let k = 0; k < high; k++) on('tin', lx, y + k * TIN[1], lz, jit(1.2)); };
  const boxes = (xs, k = 1) => (on, y) => { for (const lx of xs) on('cardboard_box_01', lx, y, jit(.04), jit(.2), k * (.9 + rnd() * .14)); };
  const bottles = xs => (on, y) => { for (const lx of xs) for (const lz of [-.1, .06]) on('wine_bottles_01', lx, y, lz, jit(.1), .72); };
  const pots = (on, y) => { on('brass_pot_01', -.3, y, 0, jit(2)); on('pot_enamel_01', .06, y, .03, jit(2)); on('pot_enamel_01', .06, y + .178, .03, jit(2)); on('brass_pot_01', .34, y, -.02, jit(2), .85); };
  const tubs = xs => (on, y) => { for (const lx of xs) on('industrial_pastic_container', lx, y, 0, jit(.15), .74); };
  // back left corner, the big unit; a narrow one before the old photograph
  shelving('steel_frame_shelves_01', -2.93, -9.32, 0, BOARDS, [tubs([-.27, .25]), tins(.9, 2), bottles([-.25, .24]), pots, boxes([-.24, .24])], boxes([-.22, .26]));
  shelving('steel_frame_shelves_02', -3.32, -6.98, QUARTER, BOARDS, [boxes([0]), tins(.34, 2), bottles([0]), tins(.34), boxes([0], .85)], boxes([0]));
  // the right wall: two units
  shelving('steel_frame_shelves_01', 3.31, -6.78, -QUARTER, BOARDS, [boxes([-.26, .24]), tins(.9), tins(.9, 2), bottles([-.24, .25]), tubs([-.25, .25])], boxes([-.25, .2], 1.1));
  shelving('steel_frame_shelves_01', 3.31, -7.94, -QUARTER, BOARDS, [tubs([-.27, .25]), bottles([-.25, .24]), boxes([-.24, .23]), pots, boxes([-.2, .25])], tins(.8, 2));
  // the back wall, right of the desk
  shelving('worn_metal_rack', 2.14, -9.28, 0, RACK, [boxes([-.2, .2]), tins(.66, 2), bottles([0]), boxes([-.19, .2], .9)], boxes([0], 1.15));
  { const put = prop(90); put('drawer_cabinet', 1.04, 0, -9.34); put('cardboard_box_01', .82, 1.88, -9.34, 1.5); put('cardboard_box_01', 1.3, 1.88, -9.34, 1.66, .9); put('cardboard_box_01', .86, 2.22, -9.34, 1.62, .8); }
  // flour: a pile against the partition and a lower one by the corner unit
  { const put = prop(70); for (let k = 0; k < 6; k++) put('cement_bag', .66 + jit(.05), k * .165, -6.5 + jit(.03), jit(.14)); }
  { const put = prop(20); put('cement_bag', 1.21, 0, -6.5, .06); put('cement_bag', 1.2, .165, -6.52, -.1); }
  { const put = prop(40); for (let k = 0; k < 3; k++) put('cement_bag', -2.78 + jit(.04), k * .165, -8.66, QUARTER + jit(.16)); }
  // crates of drinks
  for (const [x, n, crate, h] of [[-.68, 4, 'plastic_crate_02', .245], [-.14, 3, 'plastic_crate_02', .245]]) { const put = prop(14); for (let k = 0; k < n; k++) put(crate, x, k * h, -6.4, jit(.08)); for (const dz of [-.09, .08]) put('wine_bottles_01', x, (n - 1) * h + .03, -6.4 + dz, 0, .68); }
  { const put = prop(10); for (let k = 0; k < 3; k++) put('plastic_crate_03', .235 + jit(.02), k * .26, -9.33, jit(.1)); }
  // pizza boxes waiting to be folded
  for (const [x, z, n] of [[-1.72, -6.39, 27], [-1.28, -6.4, 19], [3.25, -8.72, 14]]) { const put = prop(3); for (let k = 0; k < n; k++) put('pizzabox', x + jit(.025), k * BOX[1], z + jit(.025), jit(.09)); }
  // boxes on the floor, the barrel of oil, pots, the mop bucket and the broom, the rubbish
  { const put = prop(8); put('cardboard_box_01', -3.2, 0, -6.42, QUARTER, 1.25); put('cardboard_box_01', -3.21, .42, -6.42, 1.7, 1.1); put('cardboard_box_01', -3.19, .8, -6.43, 1.45, .95); }
  { const put = prop(6); put('cardboard_box_01', -.22, 0, -9.3, 1.62, 1.1); put('cardboard_box_01', -.2, .37, -9.3, 1.45, .9); }
  { const put = prop(35); put('barrel_03', -2.48, 0, -6.5, 1); put('brass_pot_01', -2.48, .93, -6.5, .4); }
  { const put = prop(9); for (let k = 0; k < 2; k++) put('industrial_pastic_container', -1.6, k * .42, -9.28, k * .08, .98); }
  prop(2)('trashbag', -2.1, 0, -9.24, .7);
  prop(3)('wooden_bucket_02', 1.7, 0, -6.95, .3, .62);
  prop(1.5)('plastic_broom', 1.68, 0, -6.34, 2.6);
  // under the old photograph (lower than it, and shallow: one stands in front to look)
  { const put = prop(9); for (let k = 0; k < 3; k++) put('plastic_crate_03', -3.43, k * .262, -7.5, QUARTER + jit(.07)); put('pot_enamel_01', -3.43, .79, -7.5, 1.2); }
  { const put = prop(8); put('cardboard_box_01', -3.36, 0, -7.98, QUARTER, 1.05); put('cardboard_box_01', -3.37, .36, -7.98, 1.66, .9); put('cardboard_box_01', -3.36, .66, -7.97, 1.5, .75); }
  // right of the desk and before the safe
  { const put = prop(11); for (let k = 0; k < 2; k++) put('plastic_crate_02', .42, k * .245, -8.62, QUARTER + jit(.1)); for (const dz of [-.1, .02, .14]) for (const dx of [-.11, .01, .13]) put('tin', .42 + dx, .27, -8.62 + dz, jit(2)); }
  { const put = prop(8); put('cardboard_box_01', 2.78, 0, -8.62, .25, 1.2); put('cardboard_box_01', 2.77, .41, -8.63, -.1, 1.05); put('cardboard_box_01', 2.79, .77, -8.6, .2, .8); }
  { const put = prop(5); for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) put('tin', 1.66 + i * .108, k * TIN[1], -8.82 + (i % 2) * .02, jit(2)); }
  // the high boards along the walls, up where nothing else fits
  for (const [x, z] of [[-3.42, -7.35], [-3.42, -7.9], [-3.42, -8.45]]) { const put = prop(3); put('cardboard_box_01', x, 2.34, z, QUARTER + jit(.2), .92 + rnd() * .15); }
  for (const x of [-2.0, -1.45]) { const put = prop(3); put('cardboard_box_01', x, 2.42, -9.4, jit(.2), .8); }
  { const put = prop(3); for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) put('tin', -1.02 + i * .112, 2.42 + k * TIN[1], -9.44, jit(2)); }
  { const put = prop(3); for (let i = 0; i < 3; i++) put('wine_bottles_01', .17, 2.42, -9.52 + i * .1, 0, .7); }
  // the owner's chair
  prop(7)('GreenChair_01', -.95, 0, -9.24, 0, .95);
  return props;
}

// v: the venue (lib/luoghi-kit.js), already done(); desk: { x, z, lamp: [x, y, z] }
export async function furnish(ctx, v, desk) {
  const gltf = await new GLTFLoader().loadAsync(new URL('../models/ufficio.glb', import.meta.url).href);
  const level = v.base, lamp = v.lamp, made = prints(), sources = new Map();
  const ready = m => { m.side = THREE.FrontSide; return lamped(m, lamp); };
  for (const node of gltf.scene.children) { const parts = []; node.traverse(o => { if (o.isMesh) parts.push([o.geometry, ready(o.material)]); }); sources.set(node.name, parts); }
  for (const [, m] of sources.get('cement_bag')) { m.map = made.flour; m.color.set('#ffffff'); }
  const own = map => ready(new THREE.MeshStandardMaterial({ map, roughness: .7 }));
  sources.set('tin', [[tinShape(), own(made.tin)]]);
  sources.set('pizzabox', [[boxShape(), own(made.box)]]);

  const props = plan(), count = new Map();
  props.push({ mass: 0, items: [['metal_office_desk', desk.x, 0, desk.z, 0, 1, [1.12, 1, .85]], ['desk_lamp_arm_01', ...desk.lamp, 2.5, .62]] });      // built in
  for (const p of props) for (const [m] of p.items) count.set(m, (count.get(m) || 0) + 1);
  const meshes = new Map();
  for (const [name, n] of count) meshes.set(name, sources.get(name).map(([geometry, material]) => {
    const g = geometry.clone(); g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + level), 1));
    const mesh = new THREE.InstancedMesh(g, material, n); mesh.receiveShadow = true; mesh.count = 0; mesh.matrixAutoUpdate = false; v.room.add(mesh); return mesh;
  }));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), specs = [];
  for (const p of props) {
    const instances = [];
    for (const [m, x, y, z, yaw, s, stretch] of p.items) {
      M.compose(at.set(x, y, z), q.setFromAxisAngle(up, yaw), stretch ? size.fromArray(stretch) : size.setScalar(s));
      for (const mesh of meshes.get(m)) { mesh.setMatrixAt(mesh.count, M); instances.push([mesh, mesh.count++]); }
    }
    if (p.mass) specs.push({ instances, mass: p.mass, yaw: p.items[0][4] });
  }
  for (const list of meshes.values()) for (const mesh of list) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); }
  v.room.updateWorldMatrix(true, true);
  loosen(ctx, v.room, specs);
}
