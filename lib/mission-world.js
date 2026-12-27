// What the missions put in the city: the marker over the place to go, and the boxes being carried, in one's arms on foot
// or on the rack of a two-wheeler (in a car they are inside and not seen).
import * as THREE from 'three';

const GOAL = '#e8590c', OFFER = '#ffb020', MARKS = 4, BOXES = 5;
const SIZE = { pizza: [.36, .046, .36], box: [.4, .24, .32] };

export function missionWorld(ctx) {
  const { scene, camera, geo } = ctx;
  // ---- markers: a ring on the ground, a turning point above it, a thin beam to be seen from down the street
  const ringG = new THREE.RingGeometry(.55, .75, 28).rotateX(-Math.PI / 2), tipG = new THREE.OctahedronGeometry(.28).scale(1, 1.5, 1), beamG = new THREE.CylinderGeometry(.05, .05, 26, 5, 1, true).translate(0, 16, 0);
  const mats = [GOAL, OFFER].map(color => { const solid = new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }), beam = new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false, transparent: true, opacity: .45, depthWrite: false }); return { solid, beam }; });
  const marks = Array.from({ length: MARKS }, () => {
    const root = new THREE.Group(), ring = new THREE.Mesh(ringG, mats[0].solid), tip = new THREE.Mesh(tipG, mats[0].solid), beam = new THREE.Mesh(beamG, mats[0].beam);
    // the terrain lifts them in the shader, far from where culling would think they are
    for (const o of [ring, tip, beam]) o.frustumCulled = false;
    ring.position.y = .06; root.add(ring, tip, beam); root.visible = false; scene.add(root);
    return { root, ring, tip, beam };
  });

  // ---- the boxes: one stack for the arms (a child of the camera), one for the vehicle (in the world)
  const art = () => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#d9c39a'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#a8432a'; g.lineWidth = 8; g.strokeRect(16, 16, 224, 224);
    g.fillStyle = '#c2321c'; g.beginPath(); g.arc(128, 112, 56, 0, 7); g.fill(); g.fillStyle = '#e8b54a'; g.beginPath(); g.arc(128, 112, 44, 0, 7); g.fill();
    g.fillStyle = '#f6efd8'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(128 + Math.cos(i * 1.26) * 24, 112 + Math.sin(i * 1.26) * 24, 8, 0, 7); g.fill(); }
    g.fillStyle = '#2b1d16'; g.font = '900 36px "Arial Black",Impact,sans-serif'; g.textAlign = 'center'; g.fillText('PIZZA', 128, 214);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  };
  const mat = o => { const m = new THREE.MeshStandardMaterial({ roughness: .9, ...o }); m.userData.noTerrain = true; return m; };
  const card = mat({ color: '#cdb183' }), lid = mat({ map: art() }), tape = mat({ color: '#8a6a3c' });
  const geos = Object.fromEntries(Object.entries(SIZE).map(([k, [w, h, d]]) => [k, new THREE.BoxGeometry(w, h, d)]));
  const tapeG = new THREE.BoxGeometry(.07, .006, .325), lidG = new THREE.PlaneGeometry(.358, .358).rotateX(-Math.PI / 2);
  function stack(order) {
    const root = new THREE.Group(), boxes = Array.from({ length: BOXES }, () => {
      const m = new THREE.Mesh(geos.pizza, card), t = new THREE.Mesh(tapeG, tape); t.position.y = SIZE.box[1] / 2; m.add(t);
      if (order) { m.renderOrder = t.renderOrder = order; m.frustumCulled = t.frustumCulled = false; }
      root.add(m); return m;
    });
    // one printed lid, on the top box only (the others are covered): one draw a box instead of six
    const top = new THREE.Mesh(lidG, lid); if (order) { top.renderOrder = order; top.frustumCulled = false; } root.add(top);
    let kind = null, count = -1;
    root.userData.show = (k, n) => {
      if (!SIZE[k]) k = 'box'; n = Math.min(k === 'box' ? 2 : BOXES, n); if (k === kind && n === count) return; kind = k; count = n;
      const h = SIZE[k][1] + .004;
      top.visible = k === 'pizza'; top.position.y = (n - 1) * h + SIZE.pizza[1] / 2 + .001; top.rotation.y = ((n - 1) % 3 - 1) * .05;
      boxes.forEach((b, i) => { b.visible = i < n; b.geometry = geos[k]; b.children[0].visible = k === 'box'; b.position.set(0, i * h, 0); b.rotation.y = k === 'pizza' ? (i % 3 - 1) * .05 : 0; });
    };
    root.visible = false; return root;
  }
  const arms = stack(1001), rack = stack(0); camera.add(arms); scene.add(rack);
  // what a customer has just been handed, held in front of them while they are there
  const given = [stack(0), stack(0), stack(0)]; scene.add(...given); const holders = [null, null, null]; let turn = 0;
  const at = [0, 0, 0]; let time = 0;

  // the free hand of the game is taken: nothing else is held up meanwhile
  const handsFree = () => (!ctx.driver || ctx.driver.kind === 'walk' && !ctx.driver.seated) && ctx.mode === 'walk' && !ctx.falling && !ctx.carry?.holding && !ctx.weapons?.drawn && !ctx.food?.held && !ctx.tobacco?.smoking && !ctx.phone?.isOpen && ctx.photo?.state?.mode !== 'ext';

  return {
    // for prewarm (lib/prewarm.js): everything that will appear later
    parts: () => { const g = new THREE.Group(); g.add(new THREE.Mesh(tipG, mats[0].solid), new THREE.Mesh(beamG, mats[0].beam), new THREE.Mesh(geos.pizza, lid), new THREE.Mesh(geos.box, card)); return g; },
    // list: [{ x, z, kind: 'goal'|'offer' }]
    marks(list) {
      for (let i = 0; i < MARKS; i++) {
        const m = marks[i], to = list[i]; m.root.userData.on = !!to; if (!to) { m.root.visible = false; continue; }
        const set = mats[to.kind === 'goal' ? 0 : 1]; m.ring.material = m.tip.material = set.solid; m.beam.material = set.beam;
        m.root.position.set(to.x, 0, to.z);
      }
    },
    // who: the handle of lib/people (ctx.people.spawn)
    hand(who, kind, n) { const k = turn++ % given.length; holders[k] = who; given[k].userData.show(kind, n); who.setPose?.('carry'); },
    empty() { holders.fill(null); },
    update(dt, items) {
      time += dt;
      for (let k = 0; k < given.length; k++) {
        const who = holders[k], s = given[k]; if (who && (!who.alive || who.person.state === 'fall' || who.person.dead)) holders[k] = null;
        const on = !!holders[k]; if (s.visible !== on) s.visible = on; if (!on) continue;
        const p = who.person, x = p.x - Math.sin(p.yaw) * .36, z = p.z - Math.cos(p.yaw) * .36;
        s.position.set(x, (geo.height?.(x, z) ?? 0) + (p.y || 0) + 1.02 * p.scale, z); s.rotation.y = p.yaw;
      }
      const cam = camera.position, seen = ctx.mode === 'walk';
      for (let i = 0; i < MARKS; i++) {
        const m = marks[i]; if (!m.root.userData.on) continue;
        const x = m.root.position.x, z = m.root.position.z, d = Math.hypot(x - cam.x, z - cam.z), show = seen && d < 700;
        if (m.root.visible !== show) m.root.visible = show; if (!show) continue;
        m.root.position.y = geo.floor?.(x, z) ?? 0;
        m.tip.position.y = 2.6 + Math.sin(time * 2.4) * .14; m.tip.rotation.y = time * 1.6;
        m.tip.scale.setScalar(d < 6 ? .5 : Math.max(1, d / 45));      // small indoors, still a few pixels from far off
        m.beam.visible = d > 14;
      }
      const hold = !!items && handsFree();
      if (arms.visible !== hold) arms.visible = hold;
      if (hold) { arms.userData.show(items.kind, items.n); const bob = Math.sin(time * 7) * Math.min(1, (ctx.player.speed || 0) / 5) * .008; arms.position.set(.02, (items.kind === 'box' ? -.72 : -.52) + bob, -.86); arms.rotation.set(.06, -.06, 0); }
      const drive = ctx.traffic?.driving, v = drive?.v && drive.api === ctx.driver ? drive.v : null;
      const load = !!items && !!v?.t.two && !v.box && v.model !== 'food-delivery-scooter' &&      // (a delivery scooter has them inside its own box)
         !!ctx.riders && ctx.mode === 'walk';
      if (rack.visible !== load) rack.visible = load;
      if (load) {
        rack.userData.show(items.kind, items.n);
        const s = v.t.n === 'kick' ? .1 : .78, q = ctx.riders.local(v, 0, v.t.kind === 'bike' ? 1.02 : .98, s, 1, at);
        rack.position.set(q[0], q[1] + (geo.height ? geo.height(v.x, v.z) : 0) + (geo.vfloor?.(v, v.x, v.z) ?? 0), q[2]); rack.rotation.set(0, v.yaw, (v.roll || 0) + (v.rollS || 0), 'YXZ');
      }
    },
  };
}
