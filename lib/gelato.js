// Gelato bought at Giannino (layers/giannino.js): the flavours, and the cone or cup built from the ones chosen.
// Everything needed is in the food id ("gelato-c-4.7.12": cone or cup, then flavour numbers), so a gelato left in the
// bag survives a reload without saving anything else.
import * as THREE from 'three';

// [name, what is in it, ice cream colour, ripple or bits colour]. Names and ingredients as on the shop's own flavour
// cards; the ones carrying the owner's name use the parody one.
export const FLAVOURS = [
  ['Che fatica farlo', 'crema all’uovo e nocciola, bignè alla nutella', '#d9a55c', '#6b3a1e'], ['Le Due Torri', 'nutella, kinder bueno bianco, gianduia', '#a8703f', '#f1e2c4'],
  ['Brontolo', 'pistacchio salato, croccante al pistacchio', '#a9b45e', '#6f7a2c'], ['Bologna ride', 'cremino di nocciola, salsa croccante', '#b9844a', '#4a2812'],
  ['Il mare d’inverno', 'arachide salata, burro di arachidi', '#cf9b55', '#8a5a24'], ['Neve di primavera', 'latte e panna', '#fbf7ee', '#f0e8d8'],
  ['Inferno', 'panna e amarena', '#f6e9e4', '#8d1632'], ['Samurai', 'mascarpone e cacao', '#efe0c2', '#5a3520'],
  ['Kiss', 'gianduia con nocciole', '#7a4828', '#c99252'], ['La Bolognese', 'crema, pan di spagna all’alchermes, cioccolato', '#efd07a', '#b2243c'],
  ['Mangia e dormi', 'crema e fior di latte, babà al rum', '#f3dc9c', '#b9782f'], ['Non è l’ultima di Giannino', 'mandorla, caramello salato, arachidi', '#e8d3a8', '#b06a1c'],
  ['Ora basta tutti a casa', 'gianduia con salsa al pistacchio', '#8c5a36', '#8fa044'], ['Torta tenerina', 'gianduia e torta tenerina', '#6e4024', '#2f1a10'],
  ['Crema come una volta', 'uova, vaniglia, scorza di limone', '#f4cf63', '#fbe9a8'], ['Pistacchio', 'pistacchio siciliano', '#9cae55', '#7d8d3a'],
  ['Nocciola', 'nocciola Piemonte IGP', '#c08f55', '#8d5e30'], ['Cioccolato', 'cacao amaro e fondente', '#4a2716', '#2c150b'],
  ['Stracciatella', 'crema e scaglie di fondente', '#f7efdc', '#38200f'], ['Tiramisù', 'mascarpone, savoiardi, caffè', '#e6cfa4', '#5d3a1c'],
  ['Cheesecake', 'formaggio fresco, biscotto, frutti di bosco', '#f5e6da', '#b8304a'], ['Fragola', 'vegano: fragole, acqua, zucchero', '#e8475a', '#b8233a'],
  ['Limone', 'vegano: limoni italiani', '#f8f2b4', '#e9dd70'], ['Mango', 'vegano: polpa di mango', '#f7a624', '#e07c10'],
];
export const SIZES = [['piccolo', 2, 2.8], ['medio', 3, 3.5], ['grande', 4, 4.5]];      // [name, flavours, euros]: assumed prices

export const gelatoId = (cone, picks) => `gelato-${cone ? 'c' : 'p'}-${picks.join('.')}`;
export function gelato(id) {
  if (!id?.startsWith?.('gelato-')) return null;
  const [, kind, list] = id.split('-'), picks = String(list).split('.').map(Number).filter(i => FLAVOURS[i]);
  if (!picks.length) return null;
  return { cone: kind === 'c', picks, name: `${kind === 'c' ? 'Cono' : 'Coppetta'}: ${picks.map(i => FLAVOURS[i][0]).join(', ')}` };
}

// a ball of gelato as the spatula leaves it: ragged, streaked with the ripple colour
export function scoopGeometry(r, flavour, seed, flat = .86) {
  const g = new THREE.SphereGeometry(r, 22, 16), P = g.attributes.position, col = new Float32Array(P.count * 3), a = new THREE.Color(FLAVOURS[flavour][2]), b = new THREE.Color(FLAVOURS[flavour][3]), c = new THREE.Color(), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).divideScalar(r);
    const n = Math.sin(v.x * 7 + seed) * Math.sin(v.y * 9 + seed * 2) * Math.sin(v.z * 8 + seed * 3), fold = Math.sin(v.y * 11 + Math.atan2(v.z, v.x) * 3 + seed);
    const k = 1 + .09 * n + .035 * fold + (v.y < -.2 && v.y > -.6 ? .1 : 0);      // the little skirt at the base
    P.setXYZ(i, v.x * r * k, v.y * r * k * flat, v.z * r * k);
    c.copy(a).lerp(b, Math.sin(v.x * 5 + v.y * 6 - v.z * 4 + seed * 5) > .72 || Math.sin(i * 12.9898 + seed) > .965 ? .85 : 0); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}

function waffle() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#cf8b3c'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#8f561d'; g.lineWidth = 3;
  for (let i = -128; i <= 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i, 0); g.lineTo(i - 128, 128); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.4); return t;
}

// The thing in the hand (lib/food-view.js). mat/mesh are the view's own, so it draws over the world like the rest.
let shared = null;
export function gelatoModel(id, mat, mesh) {
  const G = gelato(id); if (!G) return null;
  shared ||= { ice: mat('#ffffff', { vertexColors: true, roughness: .55 }), wafer: mat('#ffffff', { map: waffle(), roughness: .85, side: THREE.DoubleSide }), paper: mat('#f6f1e6', { side: THREE.DoubleSide }), band: mat('#e2641c', { side: THREE.DoubleSide }), spoon: mat('#2f7d4a', { roughness: .35 }) };
  const M = shared, lathe = (pts, m) => mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(.0001, r), y)), 26), m);
  const scoop = (g, f, x, y, z, r, i) => { const o = mesh(scoopGeometry(r, f, i * 2.3 + f), M.ice); o.position.set(x, y, z); o.rotation.set(.15 * i, i * 2.1, .1); g.add(o); };
  const n = G.picks.length;
  const places = top => n === 1 ? [[0, top + .02, 0]] : n === 2 ? [[-.014, top + .012, 0], [.012, top + .038, -.002]] : n === 3 ? [[-.019, top + .01, .004], [.019, top + .012, -.006], [0, top + .044, 0]] : [[-.02, top + .008, .008], [.02, top + .01, .006], [0, top + .012, -.018], [0, top + .046, 0]];
  if (G.cone) return { R: .024, grip: .028, n: 7, turn: .01, make(g, k) {
    if (k <= 0) return;
    const ice = Math.max(0, (k - .4) / .6), H = .05 - (k < .4 ? (.4 - k) / .4 * .07 : 0);      // first the scoops, then the wafer from the top
    g.add(lathe([[.002, -.088], [.002 + .033 * (H + .088) / .138, H]], M.wafer));
    g.add(lathe([[.0035 + .033 * .058 / .138, -.03], [.0035 + .033 * .112 / .138, .024]], M.paper));
    if (ice > 0) places(H - .002).forEach(([x, y, z], i) => { const s = Math.max(0, Math.min(1, ice * n - i)); if (s > .04) scoop(g, G.picks[i], x * (.6 + .4 * s), H - .002 + (y - H + .002) * (.45 + .55 * s), z, .027 * (.45 + .55 * s), i); });
  } };
  return { R: .036, grip: .036, n: 6, turn: .01, spoon: true, make(g, k) {
    g.add(lathe([[0, -.05], [.028, -.05], [.043, .026], [.046, .03], [.042, .031]], M.paper)); g.add(lathe([[.0325, -.027], [.0395, .009]], M.band));
    places(.012).forEach(([x, y, z], i) => { const s = Math.max(0, Math.min(1, k * n - i)); if (s > .04) scoop(g, G.picks[i], x * .95, .014 + (y - .018) * s, z, .027 * (.55 + .45 * s), i); });
    const sp = new THREE.Group(), stem = mesh(new THREE.BoxGeometry(.006, .075, .0022), M.spoon), tip = mesh(new THREE.SphereGeometry(.008, 10, 8), M.spoon); stem.position.y = .037; tip.scale.set(1, 1.35, .35); sp.add(stem, tip);
    // at rest it stands in the gelato; the view lifts it to the mouth at every spoonful
    const left = G.picks[Math.max(0, Math.min(n - 1, Math.ceil(k * n) - 1))], bite = mesh(scoopGeometry(.0085, left, 1), M.ice); bite.position.set(0, -.004, .002); bite.visible = false; sp.add(bite);
    sp.position.set(.024, .022, .006); sp.rotation.z = -.5; g.add(sp); g.userData.spoon = { obj: sp, bite, home: sp.position.clone() };
  } };
}
