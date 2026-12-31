import * as THREE from 'three';
import { Parts } from './people-body.js';
import { CLOTH, CUFF, skinMaterial, nailMaterial, sleeveMaterial } from './fp-material.js';

// First-person hand, with all cigarette parts built along the same axis.
export function smokingView(camera) {
  const group = new THREE.Group();
  camera.add(group);
  group.visible = false;
  const material = (color, roughness = .85) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, transparent: true });
    m.userData.noTerrain = true;
    return m;
  };
  const skin = skinMaterial({ over: true }), nail = nailMaterial({ over: true }), cloth = sleeveMaterial(CLOTH, { over: true }), cuff = sleeveMaterial(CUFF, { over: true });
  const paper = material('#eee9da'), filter = material('#b88a55'), ash = material('#68605a');
  const glow = material('#c24b19'); glow.emissive.set('#ef4a15'); glow.emissiveIntensity = .75;
  const add = (geometry, mat, position) => {
    const m = new THREE.Mesh(geometry, mat);
    m.position.copy(position); m.renderOrder = 1002; m.frustumCulled = false;
    group.add(m); return m;
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function link(a, b, radius, mat, round = true, endRadius = radius) {
    const delta = b.clone().sub(a), length = delta.length();
    const geometry = round ? new THREE.CapsuleGeometry(radius, length, 5, 12) : new THREE.CylinderGeometry(endRadius, radius, length, 16);
    const m = add(geometry, mat, a.clone().lerp(b, .5));
    m.quaternion.setFromUnitVectors(V(0, 1, 0), delta.normalize()); return m;
  }
  // The palm uses the same lofted anatomical surfaces as the pedestrian meshes.
  const anatomy = new Parts(0), metadata = () => [0,0,0,0];
  anatomy.tube([
    {y:-.095,x:.084,z:.105,rx:.022,f:.019,b:.019},
    {y:-.065,x:.064,z:.075,rx:.022,f:.019,b:.019},
    {y:-.043,x:.044,z:.057,rx:.027,f:.020,b:.018},
    {y:-.016,x:.032,z:.046,rx:.034,f:.021,b:.017},
    {y:.008,x:.032,z:.041,rx:.035,f:.018,b:.014},
    {y:.022,x:.030,z:.035,rx:.028,f:.014,b:.011},
  ], 16, metadata, true, true,.7);
  link(V(.080, -.085, .097), V(.156, -.185, .19), .037, cloth, false, .045);
  link(V(.149, -.178, .182), V(.34, -.42, .345), .048, cloth, false, .068);      // upper sleeve continues past the edge of the screen
  link(V(.077, -.082, .095), V(.085, -.096, .107), .039, cuff, false);
  // Bent fingers meet at the grip, with the other fingers loosely curled.
  const fingers = [
    [[.008,.012,.039],[-.014,.037,.024],[-.014,.051,.003]],
    [[.025,.018,.036],[.008,.044,.023],[.004,.052,.003]],
    [[.043,.010,.038],[.041,.033,.020],[.026,.027,.009]],
    [[.058,-.003,.045],[.064,.017,.024],[.049,.022,.015]],
    [[.007,-.032,.044],[-.011,-.008,.026],[-.009,.013,.012]],
  ];
  const nails = [];
  for (const [a,b,c] of fingers) {
    const A = V(...a), B = V(...b), C = V(...c);
    const points = [A.clone().lerp(B,-.22), A, A.clone().lerp(B,.75), B, B.clone().lerp(C,.62), C, C.clone().lerp(B,-.14)];
    const widths = [.010,.010,.009,.009,.008,.006,.003];
    const rings = points.map((point,i) => {
      const tangent=points[Math.min(points.length-1,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize();
      const across=V(0,0,1).cross(tangent).normalize(), normal=tangent.clone().cross(across);
      return Array.from({length:12},(_,k)=>{const a=k*Math.PI/6;return point.clone().addScaledVector(across,widths[i]*Math.cos(a)).addScaledVector(normal,widths[i]*.85*Math.sin(a)).toArray();});
    });
    anatomy.grid(rings,metadata,true,true);
    const n = add(new THREE.SphereGeometry(1, 10, 7), nail, C.clone().add(V(0, 0, -.006)));
    n.scale.set(.0057, .009, .002); n.rotation.z = -.3; nails.push(n);
  }
  // Parts builds geometry for the instanced crowd; drawn as a plain mesh that type has no instance count and shows nothing.
  const crowd = anatomy.geometry(), geometry = new THREE.BufferGeometry();
  for (const n of ['position', 'normal']) geometry.setAttribute(n, crowd.getAttribute(n)); geometry.setIndex(crowd.index);
  add(geometry, skin, V(0,0,0));
  const base = V(-.005,.046,.023), axis = V(-.45,.38,-.805).normalize();
  const at = distance => base.clone().addScaledVector(axis, distance);
  // Three different things to smoke, each its own model. A lathe turned round the axis: [distance, radius] pairs.
  const frame = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), axis);
  const turned = (profile, mat, wobble = 0) => {
    const g = new THREE.LatheGeometry(profile.map(([d, r]) => new THREE.Vector2(r, d)), 18), p = g.attributes.position;
    if (wobble) { for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + wobble * (Math.sin(a*3 + y*190) * .6 + Math.sin(a*2 - y*310) * .4); p.setX(i, x*k); p.setZ(i, z*k); } g.computeVertexNormals(); }
    const m = add(g, mat, base); m.quaternion.copy(frame); return m;
  };
  const drawn = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; };
  // rolling paper: fine lines, the glued seam running round, whatever is inside showing through
  const rolled = (bg, line, specks, tip) => { const m = material('#ffffff'); m.map = drawn(128, 256, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = line; for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 1); let s = 7; const R = () => (s = s*16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 150; i++) { g.fillStyle = specks[Math.floor(R()*specks.length)]; g.globalAlpha = .10 + R()*.16; g.fillRect(R()*w, R()*h, 3 + R()*9, 2 + R()*5); } g.globalAlpha = .3; g.strokeStyle = '#8b7c62'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(20, h); g.lineTo(64, 0); g.stroke(); g.globalAlpha = 1;
    const gr = g.createLinearGradient(0, 0, 0, h*.16); gr.addColorStop(0, tip); gr.addColorStop(1, 'rgba(60,45,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h*.16); }); return m; };
  const roach = (bg, ink) => { const m = material('#ffffff'); m.map = drawn(64, 32, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = ink; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 5, h); }); return m; };
  const hot = material('#c24b19', 1); hot.emissive.set('#ff5a1c'); hot.emissiveIntensity = 1.1;
  const grey = material('#8d877e', 1), dark = material('#3a332c', 1), items = {}, take = (kind, f) => { const n = group.children.length; const tip = f(); items[kind] = { parts: group.children.slice(n), ember: tip }; };
  take('cig', () => { link(at(0), at(.026), .0045, filter, false); link(at(.026), at(.079), .0045, paper, false); link(at(.079), at(.084), .0045, ash, false, .004); return link(at(.084), at(.086), .004, glow, false, .0036); });
  // erba: a fat white cone, wider at the lit end, green showing through, striped card filter, twisted crumbly tip
  take('erba', () => { turned([[-.004,.0001],[-.004,.0040],[.018,.0043]], roach('#f3e7c8', '#3f8a4b')); turned([[.012,.0046],[.03,.0056],[.055,.0073],[.080,.0091],[.099,.0100],[.102,.0098]], rolled('#f4f1e6', '#dcd6c4', ['#5d7f33', '#7c9a44', '#49632a'], 'rgba(70,52,30,.85)'), .035);
    const e = turned([[.101,.0096],[.105,.0088],[.108,.0062],[.1095,.0001]], hot, .16); turned([[.1035,.0094],[.107,.0080],[.110,.0050],[.112,.0001]], grey, .30).scale.set(.93, 1, .93); return e; });
  // hashish: long and slim, brown unbleached paper, plain rolled card, darker, with a longer grey ash
  take('hash', () => { turned([[-.004,.0001],[-.004,.0036],[.020,.0037]], roach('#c9ab7b', '#8a6a3f')); turned([[.013,.0041],[.045,.0050],[.085,.0060],[.112,.0065],[.114,.0064]], rolled('#b98f5e', '#a47c4d', ['#3b2716', '#5a3a1f', '#2a1a10'], 'rgba(35,22,12,.92)'), .05);
    turned([[.1125,.0066],[.1145,.0064]], dark); const e = turned([[.114,.0062],[.116,.0058],[.117,.0050]], hot, .1); turned([[.1165,.0057],[.123,.0053],[.129,.0040],[.131,.0001]], grey, .22); return e; });
  // As the phone (lib/fp-kit.js): the first thing drawn of the hand clears the depth, so that no wall cuts through it,
  // and the fingers then hide one another properly instead of being painted in the order they were made
  const wipe = add(new THREE.PlaneGeometry(1e-4, 1e-4), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), V(0, 0, 0));
  wipe.material.userData.noTerrain = true; wipe.renderOrder = 1001; wipe.onBeforeRender = r => r.clearDepth();
  let kind = 'cig'; const show = k => { kind = items[k] ? k : 'cig'; for (const n in items) for (const m of items[n].parts) m.visible = n === kind; }; show('cig');
  group.position.set(.225, -.153, -.56);
  group.rotation.set(.02, -.18, -.12); group.scale.setScalar(.96);
  function animate(seconds) {
    const elapsed = Math.max(0, seconds);
    const inhale = Math.pow(Math.max(0, Math.sin(elapsed * 1.15)), 6);
    group.position.set(.225 - .088 * inhale, -.15 + .08 * inhale + .004 * Math.sin(elapsed * 2.8), -.56 + .10 * inhale);
    group.rotation.set(.02 - .1 * inhale, -.18, -.12 + .22 * inhale);
  }
  return { group, get ember() { return items[kind].ember; }, get kind() { return kind; }, show, animate: s => { animate(s); const pull = Math.pow(Math.max(0, Math.sin(Math.max(0, s) * 1.15)), 6); hot.emissiveIntensity = .7 + pull * 2.2; glow.emissiveIntensity = .75 + pull * 1.2; } };
}
