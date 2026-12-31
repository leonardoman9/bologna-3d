// Food and drink held in front of the player: one hand closed around the thing, and a model for every stage of eating or drinking it.
import * as THREE from 'three';
import { Parts } from './people-body.js';
import { gelatoModel } from './gelato.js';
import { CLOTH, CUFF, skinMaterial, nailMaterial, sleeveMaterial } from './fp-material.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), P2 = (x, y) => new THREE.Vector2(x, y);

export function foodView(camera) {
  const root = new THREE.Group(), hands = new Map(), items = new Map(); camera.add(root); root.visible = false;
  const mat = (color, o = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: .8, ...o }); m.userData.noTerrain = true; return m; };
  const glassM = mat('#e9f2f0', { transparent: true, opacity: .2, roughness: .08, metalness: .1, side: THREE.DoubleSide, depthWrite: false });
  const plasticM = mat('#f4f6f6', { transparent: true, opacity: .3, roughness: .3, side: THREE.DoubleSide, depthWrite: false }), white = mat('#f2efe8', { roughness: .35 });
  const skin = skinMaterial(), nail = nailMaterial(), cloth = sleeveMaterial(CLOTH), cuff = sleeveMaterial(CUFF);
  const mesh = (g, m, order = 1002) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; o.frustumCulled = false; return o; };
  // speckled surfaces: crust, ham, salad
  const tex = (bg, specks, n = 260, size = 5) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 128, 128); let s = 11; const R = () => (s = s*16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { g.globalAlpha = .15 + R()*.4; g.fillStyle = specks[Math.floor(R()*specks.length)]; g.beginPath(); g.ellipse(R()*128, R()*128, 1 + R()*size, 1 + R()*size*.6, R()*3, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const spotted = (bg, sp, n, size, rep = 9) => { const t = tex(bg, sp, n, size); t.repeat.set(rep, rep); return mat('#ffffff', { map: t }); };
  const crust = spotted('#c98f4c', ['#a86a2c', '#e2b878', '#8a5320', '#f0d6a4'], 300, 6), crumb = spotted('#f0dfb6', ['#dcc48e', '#fff5da'], 240, 4), ham = spotted('#e3a197', ['#f7e2da', '#f9ece6', '#c97d73', '#2e2a26'], 120, 5), leaf = spotted('#6fa23e', ['#47762a', '#9cc865'], 160, 9), cheese = mat('#f3e2a0'), flat = spotted('#ecd6a6', ['#9a6a34', '#c89a5c', '#f7e8c4', '#7a4c22'], 130, 9, 6), squac = mat('#fbf7ea'), wood = spotted('#b0834f', ['#8a6034', '#c99f69'], 200, 12, 5), napkin = mat('#f6f2ea', { side: THREE.DoubleSide });

  // A right hand closed around an upright cylinder of radius R: palm on the right, fingers round the far side, thumb round the near one
  function hand(R) {
    const key = R.toFixed(3); if (hands.has(key)) return hands.get(key); const g = new THREE.Group(), A = new Parts(0), meta = () => [0,0,0,0];
    const sweep = (pts, widths, flat = .85) => A.grid(pts.map((p, i) => { const t = pts[Math.min(pts.length-1, i+1)].clone().sub(pts[Math.max(0, i-1)]).normalize(), up = Math.abs(t.y) > .9 ? V(0,0,1) : V(0,1,0), a = up.cross(t).normalize(), b = t.clone().cross(a); return Array.from({ length: 14 }, (_, k) => { const q = k*Math.PI/7; return p.clone().addScaledVector(a, widths[i]*flat*Math.cos(q)).addScaledVector(b, widths[i]*Math.sin(q)).toArray(); }); }), meta, true, true);
    const ring = (deg, r, y) => { const a = deg/180*Math.PI; return V(Math.cos(a)*r, y, Math.sin(a)*r); };      // 0 right, 90 near the eyes, -90 far side
    const reach = Math.min(205, .078/(R+.009)*57.3 + 18);
    [[.030, 1, .0098], [.010, 1.05, .0102], [-.010, 1, .0098], [-.029, .84, .0086]].forEach(([y, k, w], n) => { const pts = [], ws = [], m = 9; for (let i = 0; i <= m; i++) { const t = i/m, bump = [2, 5].includes(i) ? 1.07 : 1; pts.push(ring(12 - reach*k*t, R + w*.86 + (t < .12 ? .004 : 0), y + .004*Math.sin(t*2) - n*.0012*t)); ws.push(w*bump*(t > .93 ? .55 : t > .8 ? .86 : 1 - t*.12)); } sweep(pts, ws);
      const e = mesh(new THREE.SphereGeometry(1, 10, 7), nail), a = (12 - reach*k*.93)/180*Math.PI; e.position.copy(ring(12 - reach*k*.93, R + w*1.62, pts[m-1].y)); e.scale.set(.0024, w*.62, .0068); e.rotation.y = -a; g.add(e); });
    { const pts = [], ws = [], m = 7; for (let i = 0; i <= m; i++) { const t = i/m; pts.push(ring(38 + Math.min(104, .062/(R+.01)*57.3)*t, R + .0105 + .007*(1-t), -.012 + .034*t)); ws.push(.0142 - .004*t - (t > .9 ? .005 : 0)); } sweep(pts, ws); const a = (38 + Math.min(104, .062/(R+.01)*57.3)*.93)/180*Math.PI, e = mesh(new THREE.SphereGeometry(1, 10, 7), nail); e.position.copy(ring(a*57.3, R + .0195, .0195)); e.scale.set(.0026, .0072, .0088); e.rotation.y = -a; g.add(e); }
    // back of the hand, wrist and sleeve, going down to the right and towards the player
    sweep([V(R+.012, .034, -.012), V(R+.02, .022, -.004), V(R+.024, 0, .004), V(R+.026, -.024, .012), V(R+.032, -.046, .026), V(R+.044, -.072, .046), V(R+.062, -.1, .07)], [.012, .026, .033, .034, .029, .025, .025], .52);
    const arm = (a, b, r0, r1, m) => { const d = b.clone().sub(a), o = mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 20), m); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0,1,0), d.normalize()); g.add(o); };
    arm(V(R+.055, -.088, .062), V(R+.066, -.106, .076), .035, .036, cuff); arm(V(R+.064, -.103, .074), V(R+.2, -.32, .25), .036, .05, cloth);
    const c = A.geometry(), geo = new THREE.BufferGeometry(); for (const n of ['position', 'normal']) geo.setAttribute(n, c.getAttribute(n)); geo.setIndex(c.index); g.add(mesh(geo, skin)); hands.set(key, g); return g;
  }
  const lathe = (pts, m, order) => mesh(new THREE.LatheGeometry(pts.map(([r, y]) => P2(Math.max(.0001, r), y)), 28), m, order);
  // liquid inside a vessel: the inner outline cut at the level
  const fill = (g, inner, level, color, foam) => { if (level <= 0) return; const y0 = inner[0][1], y1 = inner.at(-1)[1], y = y0 + (y1-y0)*level, p = [[0, y0]]; let r = inner[0][0]; for (let i = 0; i < inner.length; i++) { if (inner[i][1] <= y) { p.push(inner[i]); r = inner[i][0]; } else { const a = inner[i-1], b = inner[i], t = (y-a[1])/(b[1]-a[1]); r = a[0] + (b[0]-a[0])*t; break; } } p.push([r, y], [0, y]); g.add(lathe(p, mat(color, { transparent: true, opacity: .93, roughness: .2 }), 1003));
    if (foam) g.add(lathe([[0, y], [r, y], [r, y+foam*.7], [r*.8, y+foam], [0, y+foam*1.05]], mat('#fff8e6', { roughness: 1 }), 1003)); return { y, r }; };
  const ice = (g, y, r, n = 3) => { for (let i = 0; i < n; i++) { const o = mesh(new THREE.BoxGeometry(.017, .017, .017), mat('#eef8fb', { transparent: true, opacity: .55, roughness: .1 }), 1004), a = i*2.1; o.position.set(Math.cos(a)*r*.5, y - .003 - (i%2)*.006, Math.sin(a)*r*.5); o.rotation.set(i, i*2, i*.7); g.add(o); } };
  const straw = (g, y0, y1, c = '#222428') => { const o = mesh(new THREE.CylinderGeometry(.0028, .0028, y1-y0, 8), mat(c), 1004); o.position.set(.008, (y0+y1)/2, -.004); o.rotation.z = -.22; g.add(o); };
  const slice = (g, x, y, z, c1, c2) => { const o = mesh(new THREE.CylinderGeometry(.019, .019, .004, 22), mat(c1), 1004); o.position.set(x, y, z); o.rotation.set(1.35, 0, .3); g.add(o); const i = mesh(new THREE.CylinderGeometry(.016, .016, .0046, 22), mat(c2), 1005); i.position.copy(o.position); i.rotation.copy(o.rotation); g.add(i); };
  // the outline of something eaten from the top, with bite marks; k: how much is left
  const bitten = (w, h, k, round = .02) => { const s = new THREE.Shape(), y = -h/2 + h*k; s.moveTo(-w/2 + round, -h/2); s.lineTo(w/2 - round, -h/2); s.quadraticCurveTo(w/2, -h/2, w/2, -h/2 + round); if (k >= .99) { s.lineTo(w/2, h/2 - round); s.quadraticCurveTo(w/2, h/2, w/2 - round, h/2); s.lineTo(-w/2 + round, h/2); s.quadraticCurveTo(-w/2, h/2, -w/2, h/2 - round); } else { s.lineTo(w/2, y + .012); const n = 5; for (let i = 0; i < n; i++) { const x0 = w/2 - w*i/n, x1 = w/2 - w*(i+1)/n; s.quadraticCurveTo((x0+x1)/2, y - .012 - (i%2)*.004 - Math.sin((i+.5)/n*Math.PI)*.012, x1, y + (i === n-1 ? .012 : .002 - Math.sin((i+1)/n*Math.PI)*.012)); } } s.lineTo(-w/2, -h/2 + round); s.quadraticCurveTo(-w/2, -h/2, -w/2 + round, -h/2); return s; };
  const slab = (g, sh, d, z, m, bevel = .002) => { const o = mesh(new THREE.ExtrudeGeometry(sh, { depth: Math.max(.0005, d - bevel*2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 }), m); o.position.z = z + bevel; g.add(o); return o; };
  const wrap = (g, w, d, h, y) => { const o = mesh(new THREE.CylinderGeometry(1, .86, h, 26, 1, true), napkin); o.scale.set(w, 1, d); o.position.y = y; g.add(o); };

  const PINT = [[.027, -.075], [.029, -.03], [.0345, .04], [.0355, .078]], GOBLET = [[.004, -.012], [.026, .004], [.037, .03], [.037, .05], [.031, .078]], CUP = [[.026, -.055], [.036, .065]], ESP = [[.014, -.02], [.026, .0], [.029, .026]];
  const goblet = (g, k, c, o = {}) => { g.add(lathe([[.031, -.09], [.030, -.087], [.006, -.082], [.0042, -.06], [.0045, -.022], [.012, -.016], [.028, .002], [.039, .029], [.039, .05], [.0325, .08]], glassM, 1006)); const l = fill(g, GOBLET, k*.86, c); if (l && o.ice) ice(g, l.y, l.r); if (o.slice && k > .05) slice(g, -.026, .073, .012, '#e8862a', '#f6b45c'); if (o.straw) straw(g, -.005, .115); };
  const MODELS = {
    birra: { R: .034, n: 6, make(g, k) { g.add(lathe([[.0, -.086], [.029, -.086], [.031, -.03], [.0365, .04], [.0375, .083]], glassM, 1006)); fill(g, PINT, k*.86, '#d98a1c', k > .02 ? .012 : 0); } },
    birramedia: { R: .035, n: 6, make(g, k) { g.add(lathe([[0, -.06], [.028, -.06], [.038, .07], [.039, .072], [.038, .0735]], plasticM, 1006)); fill(g, CUP, k*.9, '#dc9624', k > .02 ? .01 : 0); } },
    spritz: { R: .036, grip: .026, n: 6, make(g, k) { goblet(g, k, '#f0641c', { ice: 1, slice: 1, straw: 1 }); } },
    vino: { R: .036, grip: .026, n: 5, make(g, k) { goblet(g, k*.62, '#6d1226'); } },
    gintonic: { R: .035, n: 6, make(g, k) { g.add(lathe([[0, -.06], [.028, -.06], [.038, .07], [.039, .072], [.038, .0735]], plasticM, 1006)); const l = fill(g, CUP, k*.86, '#dcebea'); if (l) ice(g, l.y, l.r, 4); slice(g, -.03, .068, .01, '#6fa23e', '#cfe39a'); straw(g, -.05, .11); } },
    vodkalemon: { R: .035, n: 5, make(g, k) { g.add(lathe([[0, -.06], [.028, -.06], [.038, .07], [.039, .072], [.038, .0735]], plasticM, 1006)); const l = fill(g, CUP, k*.86, '#f2eba4'); if (l) ice(g, l.y, l.r, 4); slice(g, -.03, .068, .01, '#e9cf3a', '#f7ec9c'); straw(g, -.05, .11, '#d8322a'); } },
    caffe: { R: .029, n: 3, make(g, k) { g.add(lathe([[0, -.024], [.013, -.024], [.0165, -.02], [.029, .001], [.032, .028], [.0295, .028], [.0265, .002], [.014, -.018], [0, -.019]], white)); fill(g, ESP, k*.8, '#2a130a', k > .3 ? .0015 : 0); const h = mesh(new THREE.TorusGeometry(.011, .0034, 8, 18), white); h.position.set(-.036, .006, .006); g.add(h); } },
    acqua: { R: .032, n: 6, make(g, k) { const b = [[0, -.1], [.029, -.1], [.031, -.094], [.031, -.03], [.029, -.02], [.031, -.01], [.031, .045], [.022, .075], [.0125, .09], [.0125, .1]]; g.add(lathe(b, plasticM, 1006)); fill(g, [[.028, -.098], [.03, -.03], [.03, .045], [.021, .075], [.012, .088]], k*.94, '#cfe6ee'); g.add(lathe([[.0316, .005], [.0316, .038]], mat('#2f7fb8', { side: THREE.DoubleSide }), 1005)); } },
    panino: { R: .038, grip: .034, n: 6, turn: .5, make(g, k) { const w = .086, h = .15; slab(g, bitten(w, h, k), .022, .013, crust, .008); slab(g, bitten(w-.004, h-.004, k), .004, .010, crumb, 0); slab(g, bitten(w+.012, h+.008, k), .003, .007, leaf, .001); for (let i = 0; i < 4; i++) slab(g, bitten(w+.006-i%2*.006, h+.004, k), .0026, .0045-i*.003, ham, .0006); slab(g, bitten(w+.003, h, k), .003, -.0095, cheese, .0008); slab(g, bitten(w-.004, h-.004, k), .004, -.0135, crumb, 0); slab(g, bitten(w, h, k), .02, -.0335, crust, .008); wrap(g, .053, .042, .062, -.052); } },
    piadina: { R: .034, grip: .03, n: 6, turn: .45, make(g, k) { const w = .115, h = .15; slab(g, bitten(w, h, k, .055), .004, .009, flat, .0012); slab(g, bitten(w-.012, h-.008, k, .05), .005, .004, squac, .0015); slab(g, bitten(w+.004, h, k, .05), .002, .001, leaf, .0006); for (let i = 0; i < 3; i++) slab(g, bitten(w-.002-i*.004, h-.002, k, .05), .0022, -.002-i*.0026, ham, .0006); slab(g, bitten(w, h, k, .055), .004, -.013, flat, .0012); wrap(g, .062, .03, .066, -.052); } },
    tagliere: { R: .017, n: 8, board: 1, make(g, k) { const b = new THREE.Shape(); b.absarc(0, .165, .115, -1.35, Math.PI+1.35, false); b.lineTo(-.018, .02); b.lineTo(-.015, -.06); b.lineTo(.015, -.06); b.lineTo(.018, .02); slab(g, b, .014, -.007, wood, .003); const left = Math.round(k*16); for (let i = 0; i < left; i++) { const a = i*2.4, r = .02 + .074*Math.sqrt((i+.5)/16), x = Math.cos(a)*r, y = .165 + Math.sin(a)*r, t = i % 4; let o; if (t === 0) { o = mesh(new THREE.CylinderGeometry(.02, .02, .003, 20), ham); o.rotation.x = Math.PI/2; } else if (t === 1) o = mesh(new THREE.BoxGeometry(.022, .022, .014), cheese); else if (t === 2) { o = mesh(new THREE.BoxGeometry(.036, .028, .013), crust); } else { o = mesh(new THREE.SphereGeometry(.0085, 12, 10), mat(i % 8 === 3 ? '#4d6b2c' : '#3a2430')); } o.position.set(x, y, .0165 - (t === 0 ? .006 : 0)); o.rotation.z = a; g.add(o); } } },
  };
  MODELS.crescentina = { ...MODELS.piadina, make: MODELS.panino.make };
  MODELS.cioccolata = { R: .029, n: 4, make(g, k) { MODELS.caffe.make(g, 0); fill(g, ESP, k*.92, '#5a2c17', k > .2 ? .004 : 0); } };
  // a cornetto held by one end, shorter at every bite
  MODELS.cornetto = { R: .022, grip: .028, n: 4, turn: .3, make(g, k) { if (k <= 0) return; const N = 14, m = Math.max(2, Math.round(N*k)); for (let i = 0; i < m; i++) { const t = i/(N - 1), a = -.5 + t*2.5, o = mesh(new THREE.SphereGeometry(.012 + .016*Math.sin(Math.PI*(.12 + t*.76)), 14, 10), crust); o.position.set(-.06 + Math.cos(a)*.06, -.02 + Math.sin(a)*.065, 0); o.scale.set(1, .85, .9); g.add(o); } wrap(g, .04, .032, .045, -.055); } };
  MODELS.cappuccino = MODELS.caffe; MODELS.bibita = MODELS.acqua;
  MODELS.negroni = { R: .036, grip: .026, n: 6, make(g, k) { goblet(g, k, '#b3241a', { ice: 1, slice: 1 }); } };
  // a wedge of margherita held by the crust end, eaten from the point
  MODELS.pizza = { R: .03, grip: .03, n: 5, turn: .55, make(g, k) { if (k <= 0) return; const h = .165, y1 = -.05 + h*k, w = y => .045 + .058*Math.max(0, (.115 - y)/.165);
      const wedge = (top, shrink) => { const s = new THREE.Shape(); const half = y => Math.max(.004, .062*(1 - (y + .05)/h) - shrink); s.moveTo(-half(-.05), -.05); s.lineTo(half(-.05), -.05); s.lineTo(half(top), top); if (k < .99) for (let i = 1; i < 4; i++) { const t = i/4; s.quadraticCurveTo(half(top)*(1 - 2*t + .25), top - .012, half(top)*(1 - 2*t), top + (i % 2)*.004); } s.lineTo(-half(top), top); return s; };
      slab(g, wedge(y1, 0), .008, -.004, crust, .002); slab(g, wedge(y1 - .002, .006), .002, .004, mat('#c2321c'), .0005);
      for (let i = 0; i < 6; i++) { const y = -.03 + i*.024; if (y > y1 - .014) break; const o = mesh(new THREE.SphereGeometry(.009, 10, 8), i % 3 ? mat('#f6efd8') : mat('#3f7a2a')); o.position.set((i % 2 ? .012 : -.012)*(1 - i/7), y, .0065); o.scale.set(1, 1, .22); g.add(o); }
      const b = mesh(new THREE.CylinderGeometry(.0085, .0085, .12, 12), crust); b.rotation.z = Math.PI/2; b.position.set(0, -.052, 0); g.add(b); wrap(g, .045, .022, .05, -.06); } };
  // a paper cone of fries, fewer at every mouthful
  MODELS.patatine = { R: .03, grip: .03, n: 6, turn: .25, make(g, k) { const cone = mesh(new THREE.CylinderGeometry(.047, .016, .11, 20, 1, true), napkin); cone.position.y = -.03; g.add(cone); const fry = spotted('#efbe4e', ['#d99a2a', '#f8da84'], 90, 5, 2);
      for (let i = 0, n = Math.round(30*k); i < n; i++) { const a = i*2.4, r = .037*Math.sqrt((i + .5)/30), o = mesh(new THREE.BoxGeometry(.008, .058 + (i % 4)*.006, .008), fry); o.position.set(Math.cos(a)*r, .03 + (i % 5)*.005, Math.sin(a)*r); o.rotation.set(Math.sin(a)*r*5, a, -Math.cos(a)*r*5); g.add(o); } } };
  MODELS.pizzaintera = MODELS.pizza; MODELS.patatone = MODELS.patatine;
  const model = id => MODELS[id] || (MODELS[id] = gelatoModel(id, mat, mesh)) || MODELS.panino;
  let cur = null, act = 0, down = 0, stage = 0, t = 0, lift = 0;
  const drop = o => o.traverse(m => m.geometry?.dispose());
  function build(id, step) { const M = model(id), key = id + step; if (items.has(key)) return items.get(key); if (items.size > 14) { const [k, o] = items.entries().next().value; if (o !== cur?.body) { drop(o); items.delete(k); } } const g = new THREE.Group(); M.make(g, Math.max(0, 1 - step/M.n)); if (M.turn) { g.rotation.y = M.turn; g.position.y = Math.min(1, step/M.n)*.085; } items.set(key, g); return g; }
  const api = {
    steps: id => model(id).n, get id() { return cur?.id; }, get busy() { return act > 0; },
    get lift() { return act > 0 ? lift : 0; }, get step() { return cur?.step ?? 0; }, seen(on) { root.visible = on && !!cur; },      // how far up to the mouth; hidden when seen from outside
    show(id, step = 0) { const M = model(id); root.clear(); cur = { id, M, body: build(id, step), step, eat: !!(M.turn || M.board) }; root.add(cur.body, hand(M.grip ? Math.max(.028, M.grip) : M.R)); root.visible = true; down = 1; act = 0; },
    // one bite or sip; done(step) when it reaches the mouth
    take(done) { if (!cur || act > 0) return false; act = 1; stage = 0; cur.done = done; return true; },
    hide() { root.visible = false; cur = null; act = 0; },
    animate(dt) { if (!cur) return; t += dt; down = Math.max(0, down - dt*2.6); let k = 0; if (act > 0) { act = Math.max(0, act - dt/(cur.eat ? .95 : 1.7)); const u = 1 - act; k = u < .35 ? Math.sin(u/.35*Math.PI/2) : u < .68 ? 1 : Math.cos((u-.68)/.32*Math.PI/2); if (!stage && u > .5) { stage = 1; const d = cur.done; root.remove(cur.body); cur.step++; cur.body = build(cur.id, Math.min(cur.step, cur.M.n)); root.add(cur.body); d?.(cur.step); if (!cur) return; } }
      lift = k; const sp = cur.body.userData.spoon;
      if (sp) { const h = sp.home; sp.obj.position.set(h.x - .05 * k, h.y + .075 * k, h.z + .09 * k); sp.obj.rotation.set(-.9 * k, 0, -.5 + .2 * k); sp.bite.visible = act > .45; k = 0; }      // the cup itself stays put
      const chew = cur.eat && act > .2 && act < .5 ? Math.sin(t*26)*.002 : 0, b = cur.M.board; root.position.set((b ? .1 : .15) - (b ? .03 : .13)*k, (b ? -.25 : -.135) + (b ? .02 : cur.eat ? .055 : .075)*k + .003*Math.sin(t*1.9) - down*.3 + chew, -.46 + (b ? 0 : cur.eat ? .19 : .15)*k); root.rotation.set((b ? -.85 : .12) + (cur.eat ? -.25 : .95)*k*(b ? 0 : 1), -.12, b ? -.1 : -.06 - .02*k); },
  };
  return api;
}
