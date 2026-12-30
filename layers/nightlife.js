// Night life: when it gets dark, groups of young people gather in the youth quarters, some smoke, some bring speakers.
import * as THREE from 'three';
import { getTracks } from '../lib/tracks.js';
import { merge } from '../lib/merge.js';
import { lambert } from '../lib/mat-cache.js';
const HOTSPOTS = [
  ['Piazza Verdi', 575, -270, 8, 1], ['Via Zamboni', 565, -420, 6, 0], ['Via del Pratello', -730, -200, 7, 1],
  ['Mercato delle Erbe', -400, -80, 6, 1], ['Piazza Santo Stefano', 420, 180, 6, 0], ['Montagnola', 235, -890, 7, 1],
  ['Piazza Maggiore', 20, 20, 5, 0], ['Via Indipendenza', 0, -500, 5, 0], ['Bolognina', -300, -1150, 6, 1],
  ['Saragozza', -700, 330, 5, 0], ['Piazza Aldrovandi', 660, 95, 5, 1], ['Università', 560, -340, 6, 0],
];
export async function add(ctx) {
  const { scene, geo } = ctx, tracks = await getTracks(ctx);
  const speakers = [], groups = [], members = [];
  ctx.nightlife = { speakers, get active() { return active; }, get people() { return members.length; } };
  // pooled smoke puffs
  const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(235,235,235,.7)'); gr.addColorStop(.55, 'rgba(215,215,215,.3)'); gr.addColorStop(1, 'rgba(210,210,210,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const puffs = Array.from({ length: 36 }, () => { const m = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }); const s = new THREE.Sprite(m); s.visible = false; scene.add(s); return { s, life: 0, vy: .3, vx: 0, vz: 0, size: .06 }; });
  let puffI = 0, active = false, cooldown = 0, emitT = 0, timeout = null;
  // Speakers out at night are three instanced draws in all (cabinet, cones and LEDs), not four meshes per speaker.
  const MAXSP = HOTSPOTS.length * 8, spBody = new THREE.BoxGeometry(.6, .34, .24).translate(0, .18, 0);
  const spCone = merge([
    new THREE.CylinderGeometry(.09, .09, .03, 12).rotateX(Math.PI / 2).translate(-.16, .18, .13).toNonIndexed(),
    new THREE.CylinderGeometry(.09, .09, .03, 12).rotateX(Math.PI / 2).translate(.16, .18, .13).toNonIndexed()]);
  const spLed = new THREE.BoxGeometry(.09, .05, .03).translate(0, .32, .13);
  const bodyMat = lambert('#25272b'), coneMat = lambert('#9aa0a6'), ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const spBodies = new THREE.InstancedMesh(spBody, bodyMat, MAXSP), spCones = new THREE.InstancedMesh(spCone, coneMat, MAXSP), spLeds = new THREE.InstancedMesh(spLed, ledMat, MAXSP);
  for (const m of [spBodies, spCones, spLeds]) { m.count = 0; m.visible = false; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
  spLeds.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXSP * 3), 3); spLeds.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const spDummy = new THREE.Object3D(), spCol = new THREE.Color();
  function build() {
    active = true; groups.length = 0; members.length = 0; speakers.length = 0;
    spBodies.count = spCones.count = spLeds.count = 0; spBodies.visible = spCones.visible = spLeds.visible = false;
    const Q = ctx.quality > 1 ? 1 : ctx.quality ? .65 : .35;
    for (const [name, ax, az, count, boom] of HOTSPOTS) {
      // the same number as a few small circles well apart, never one crush around the hotspot
      const wanted = Math.max(2, Math.round(count * Q)), circles = Math.ceil(wanted / 4); let made = 0, done = 0; const grp = { name, x: ax, z: az, members: [] };
      for (let k = 0; k < 40 && done < circles; k++) {
        const a = k * 2.399 + ax * .07 + az * .03, far = k ? 3 + k * .55 : 0, cx = ax + Math.cos(a) * far, cz = az + Math.sin(a) * far, size = Math.ceil((wanted - made) / (circles - done)), r = .5 + size * .08;
        if (!geo.free(cx, cz, .6) || tracks.blocked(cx, cz, 1) || ctx.people?.around?.(cx, cz, r + 2.6)) continue;
        let n = 0;
        for (let i = 0; i < size; i++) {
          const q = a + i * 6.283 / size, x = cx + Math.cos(q) * r, z = cz + Math.sin(q) * r; if (!geo.free(x, z, .32) || tracks.blocked(x, z, .6)) continue;
          const h = ctx.people?.spawn?.({ x, z, yaw: Math.atan2(x - cx, z - cz), seed: (made + i) * .31 + ax * .02, why: 2, age: 1, student: true, reactive: true }); if (!h) continue;
          const m = { h, x, z, spot: name, smoke: (made + n) % 3 === 1 || (made + n) % 7 === 0, phase: Math.random() * 6 }; members.push(m); grp.members.push(m); n++;
        }
        if (n) { made += n; done++; }
      }
      if (made) groups.push(grp);
      if (boom && Q > .5 && grp.members.length >= 2) for (let t = 0; t < 8; t++) { const a = ax * .11 + t * 1.31, r = 1.3 + (t % 3) * .5, x = ax + Math.cos(a) * r, z = az + Math.sin(a) * r; if (geo.free(x, z, .3) && !tracks.blocked(x, z, .5)) {
        const post = geo.addPost(x, z, .35) || [...geo.posts.near(x, z, .35)].find(p => p.x === x && p.z === z && p.r === .35); speakers.push({ x, z, a, post, period: .44 }); ctx.shadowsDirty = true; break; } }
    }
  }
  function teardown() { active = false; for (const m of members) { try { m.h.remove?.(); } catch {} } members.length = 0; for (const sp of speakers) if (sp.post) { sp.post.off = true; sp.post.r = -99; } speakers.length = 0; groups.length = 0; spBodies.count = spCones.count = spLeds.count = 0; spBodies.visible = spCones.visible = spLeds.visible = false; for (const p of puffs) { p.s.visible = false; p.life = 0; } }
  return dt => {
    const night = ctx.uniforms.uNight.value; cooldown -= dt;
    if (night > .52 && !active && cooldown <= 0) { build(); cooldown = 4; }
    else if (night < .22 && active) { teardown(); cooldown = 4; }
    if (active) {
      const t = performance.now() / 1000; emitT -= dt;
      const ns = speakers.length;
      if (ns) {
        for (let i = 0; i < ns; i++) {
          const sp = speakers[i], k = .5 + .5 * Math.sin(t * (Math.PI * 2 / sp.period) + sp.x);
          spDummy.position.set(sp.x, 0, sp.z); spDummy.rotation.set(0, sp.a, 0); spDummy.scale.set(1 + .03 * k, 1 + .02 * k, 1); spDummy.updateMatrix();
          spBodies.setMatrixAt(i, spDummy.matrix); spCones.setMatrixAt(i, spDummy.matrix); spLeds.setMatrixAt(i, spDummy.matrix);
          spCol.setHSL((t * .15 + sp.z * .01) % 1, .9, .55 + .2 * k); spLeds.setColorAt(i, spCol);
        }
        spBodies.count = spCones.count = spLeds.count = ns;
        spBodies.instanceMatrix.needsUpdate = spCones.instanceMatrix.needsUpdate = spLeds.instanceMatrix.needsUpdate = true;
        spBodies.visible = spCones.visible = spLeds.visible = true; spLeds.instanceColor.needsUpdate = true;
      }
      if (emitT <= 0) { emitT = .28; const sm = members.filter(m => m.smoke); if (sm.length) { const m = sm[Math.floor(Math.random() * sm.length)], p = puffs[puffI++ % puffs.length]; p.s.position.set(m.x + (Math.random() - .5) * .1, 1.42, m.z + (Math.random() - .5) * .1); p.s.visible = true; p.life = 1.8 + Math.random() * 1.2; p.size = .05; p.vx = (Math.random() - .5) * .14; p.vy = .28 + Math.random() * .2; p.vz = (Math.random() - .5) * .14; p.s.material.opacity = .45; } }

      for (const p of puffs) { if (!p.s.visible) continue; p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; } p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt; p.size += dt * .11; p.s.scale.setScalar(p.size); p.s.material.opacity = Math.max(0, Math.min(.45, p.life * .2)); }
    } else for (const p of puffs) if (p.s.visible) { p.life -= dt; if (p.life <= 0) p.s.visible = false; else { p.s.position.y += p.vy * dt; p.size += dt * .11; p.s.scale.setScalar(p.size); p.s.material.opacity = Math.max(0, p.life * .2); } }
  };
}
