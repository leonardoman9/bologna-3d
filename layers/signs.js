import * as THREE from 'three';
import { closest } from '../lib/geo.js';
const RANGE = 75, POOL = 36;
const HALF = { primary: 4.8, secondary: 4.5, tertiary: 4.3, residential: 3, unclassified: 3, living_street: 2.8, service: 2, busway: 2.5 };
export async function add(ctx) {
  const { scene, geo, camera, renderer } = ctx;
  // Corners are points shared by two differently named streets (plus named street ends)
  function* find(t, signs) {
  const nodes = new Map(), all = t.s.filter(s => s.n && !s.cov); let count = 0;
  for (const s of all) s.p.forEach((q, i) => { const k = q.join(); (nodes.get(k) || nodes.set(k, []).get(k)).push([s, i]); });
  for (const uses of nodes.values()) {
    if (++count % 20 === 0) yield;
    if (new Set(uses.map(([s]) => s.n)).size < 2) continue;
    for (const [s, i] of uses) for (const dir of [-1, 1]) {
      let walk = 9, a = s.p[i], j = i + dir, P = null, d;          // step about 9 m into the street
      while (s.p[j]) { const b = s.p[j], L = Math.hypot(b[0]-a[0], b[1]-a[1]); d = [(b[0]-a[0])/L, (b[1]-a[1])/L]; if (L >= walk) { P = [a[0]+d[0]*walk, a[1]+d[1]*walk]; break; } walk -= L; a = b; j += dir; }
      if (!P) { if (!d || walk > 5) continue; P = a; }
      let best = null;
      for (const w of geo.fronts.near(P[0], P[1], 14)) {
        if (w.kind === 2 || !w.building || w.building.h < 6) continue;
        const L = Math.hypot(w.b[0]-w.a[0], w.b[1]-w.a[1]); if (L < 2.2) continue;
        const t = [(w.b[0]-w.a[0])/L, (w.b[1]-w.a[1])/L]; if (Math.abs(t[0]*d[0]+t[1]*d[1]) < .8) continue;
        const m = 1.1 / L, A = [w.a[0]+(w.b[0]-w.a[0])*m, w.a[1]+(w.b[1]-w.a[1])*m], B = [w.b[0]-(w.b[0]-w.a[0])*m, w.b[1]-(w.b[1]-w.a[1])*m];
        const c = closest(P[0], P[1], A, B), n = [t[1], -t[0]], D = Math.hypot(P[0]-c[0], P[1]-c[1]);
        if ((P[0]-c[0])*n[0] + (P[1]-c[1])*n[1] < .5 || D > 14 || (best && D >= best.D)) continue;
        if (geo.inBuilding(c[0]+n[0]*.8, c[1]+n[1]*.8)) continue;
        const L0 = Math.hypot(c[0]-w.a[0], c[1]-w.a[1]), ri = w.building.p.findIndex(r => r.includes(w.a)), e = ri < 0 ? -1 : w.building.p[ri].indexOf(w.a); if (w.kind !== 1 && w.building.gf?.o.some(o => o[0] === ri && o[1] === e && L0 > o[2] - .9 && L0 < o[3] + .9)) continue;   // not across the mouth of a passage
        best = { D, n: s.n, x: c[0]+n[0]*.07, z: c[1]+n[1]*.07, y: w.kind === 1 ? Math.min(5, w.building.h - .5) + .22 : 3.58, r: Math.atan2(n[0], n[1]) };
      }
      // No wall close to the street (common outside the old town): put the name on a pole at the roadside.
      // The pole must stand on the outer pavement, not on a traffic island or another carriageway.
      const clear = (x, z) => { for (const r of geo.roads.near(x, z, 18)) { const hw = HALF[r.s.k] || 2.5, d0 = closest(x, z, r.a, r.b), dd = Math.hypot(x - d0[0], z - d0[1]); if (dd < hw + .65) return false; } return true; };
      if (!best && HALF[s.k]) for (const side of [1, -1]) { let ok = false;
        for (const extra of [1.1, 1.8, 2.6, 3.6]) { const n = [-d[1] * side, d[0] * side], w = (s.w ? s.w / 2 : HALF[s.k]) + extra, X = P[0] - n[0]*w, Z = P[1] - n[1]*w;
          if (!geo.free(X, Z, .5) || geo.streetDistance(X, Z, 14) < w - 1) continue;
          if (!clear(X, Z) || !clear(X - n[0]*2.2, Z - n[1]*2.2)) continue;
          best = { D: w, n: s.n, x: X, z: Z, y: 2.55, r: Math.atan2(n[0], n[1]), pole: 1 }; ok = true; break; }
        if (ok) break;
      }
      if (best && !signs.some(q => Math.hypot(q.x-best.x, q.z-best.z) < (q.n === best.n ? 14 : 1.9))) signs.push(best);
    }
  }
  }
  const lists = new Map(); let signs = [], stale = false; const refresh = () => { signs = ctx.signs = [...lists.values()].flat(); stale = true; };
  // Street name signs on poles can be knocked down by a hard crash; what has fallen stays down even when its tile is rebuilt.
  const broken = new Map(), moving = new Set(), UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(), QT = new THREE.Quaternion(), QY = new THREE.Quaternion(), PV = new THREE.Vector3(), A4 = new THREE.Matrix4(), B4 = new THREE.Matrix4(), C4 = new THREE.Matrix4();
  ctx.detail.push(function* (t, g, e) { const l = []; yield* find(t, l);
    for (const s of l) {
      if (!s.pole) continue; const key = Math.round(s.x * 10) + ',' + Math.round(s.z * 10), b = broken.get(key); s.key = key;
      if (b) { s.dead = true; s.state = b; continue; }
      s.need = 2800; s.posts = []; const h = texture(s.n).w * .56 / 2 - .06;
      for (const side of [-1, 1]) { const post = geo.addPost(s.x + Math.cos(s.r) * h * side, s.z - Math.sin(s.r) * h * side, .07); post.signHit = s; s.posts.push(post); }
    }
    lists.set(e, l); refresh(); const off = e.off;
    e.off = () => { off?.(); for (const s of l) if (s.posts) for (const p of s.posts) { p.off = true; p.r = -99; } lists.delete(e); refresh(); };
  });
  const texs = new Map(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  await document.fonts?.ready;
  const FONT = '600 62px "Optima","Palatino Linotype",Palatino,Georgia,serif';
  function texture(name) {
    if (texs.has(name)) { const t = texs.get(name); texs.delete(name); texs.set(name, t); return t; }
    const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = FONT;
    const [first, ...rest] = name.toUpperCase().split(' '), lines = rest.length ? [first, rest.join(' ')] : [first];
    const w = Math.max(250, ...lines.map(l => g.measureText(l).width + 70)); c.width = Math.min(1024, w); c.height = 210;
    g.fillStyle = '#ebe3d0'; g.fillRect(0, 0, c.width, 210); g.strokeStyle = '#8d8471'; g.lineWidth = 5; g.strokeRect(9, 9, c.width-18, 192);
    g.fillStyle = '#25231f'; g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, c.width/2, lines.length === 1 ? 108 : 66 + i * 82, c.width - 44));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; const e = { t, w: c.width / 210 };
    texs.set(name, e); if (texs.size > 90) { const [k, old] = texs.entries().next().value; old.t.dispose(); texs.delete(k); } return e;
  }
  const geom = new THREE.BoxGeometry(1, 1, .06), edge = new THREE.MeshLambertMaterial({ color: '#c9c0ab' });
  const pool = Array.from({ length: POOL }, () => { const f = new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0 }); const m = new THREE.Mesh(geom, [edge, edge, edge, edge, f, f]); m.visible = false; scene.add(m); return m; });
  const poleG = new THREE.CylinderGeometry(.035, .035, 2.85, 6).translate(0, 1.425, 0), poles = new THREE.InstancedMesh(poleG, new THREE.MeshLambertMaterial({ color: '#8b8d8c' }), POOL * 2), pm = new THREE.Matrix4(); poles.count = 0; poles.frustumCulled = false; scene.add(poles);
  function breakSign(s, e) {
    if (s.dead || !s.key) return; const dx = -(e.nx || 0), dz = -(e.nz || 0), l = Math.hypot(dx, dz) || 1;
    const st = { tilt: .03, to: geo.inBuilding(s.x + dx / l * 1.6, s.z + dz / l * 1.6) ? .55 : 1.5, w: 1 + Math.min(3.2, (e.speed || 4) * .15), fx: dx / l, fz: dz / l, down: false, x: s.x, z: s.z };
    s.dead = true; s.state = st; broken.set(s.key, st); moving.add(st);
    if (s.posts) for (const p of s.posts) { p.r = -99; p.off = true; }
    ctx.fx?.sparks?.(s.x, .5, s.z, dx / l, dz / l, 10, 4); ctx.audio?.play?.('snap', .85, { x: s.x, z: s.z }); ctx.bus.emit('propbreak', { x: s.x, z: s.z, type: 'sign', speed: e.speed });
  }
  ctx.bus?.on('crash', e => { const s = e.post?.signHit; if (s && !s.dead) breakSign(s, e); });
  let px = 1e9, pz = 0, py = 0, near = [], drawn = false; ctx.signs = signs;
  const tick = dt => {
    if (!moving.size) return false;
    for (const q of moving) { q.w += 5.2 * Math.sin(Math.max(.12, Math.min(1.55, q.tilt))) * dt; q.tilt = Math.min(q.to, q.tilt + q.w * dt); if (q.tilt >= q.to) { q.tilt = q.to; q.w = 0; moving.delete(q); if (!q.down) { q.down = true; ctx.audio?.play?.('crash', .45, { x: q.x, z: q.z }); } } }
    return true;
  };
  return dt => {
    const p = camera.position, anim = tick(dt || 0), moved = Math.hypot(p.x - px, p.y - py, p.z - pz) >= 2.5 || stale;
    if (!moved && !anim && drawn) return;
    if (moved) { stale = false; px = p.x; py = p.y; pz = p.z; near = p.y > 60 ? [] : signs.map(s => [Math.hypot(s.x - p.x, s.z - p.z), s]).filter(q => q[0] < RANGE).sort((a, b) => a[0] - b[0]).slice(0, POOL); }
    for (const m of pool) m.material[4].emissiveIntensity = ctx.uniforms.uNight.value * .35;
    let k = 0;
    const poleAt = (s, side, h) => { const X = s.x + Math.cos(s.r) * h * side, Z = s.z - Math.sin(s.r) * h * side, q = s.state;
      if (!s.dead || !q) return pm.makeTranslation(X, 0, Z);
      A4.makeTranslation(s.x, 0, s.z).multiply(C4.makeRotationAxis(AX.set(q.fz, 0, -q.fx), q.tilt)).multiply(B4.makeTranslation(-s.x, 0, -s.z)); return pm.copy(A4).multiply(C4.makeTranslation(X, 0, Z)); };
    pool.forEach((m, i) => { m.visible = !!near[i]; if (!near[i]) return; const s = near[i][1], { t, w } = texture(s.n), sc = .56 * w;
      if (s.pole) { const h = w * .56 / 2 - .06; for (const e of [-1, 1]) poles.setMatrixAt(k++, poleAt(s, e, h)); }
      if (!s.dead || !s.state) m.rotation.set(0, s.r, 0);
      else { const q = s.state; QT.setFromAxisAngle(AX.set(q.fz, 0, -q.fx), q.tilt); QY.setFromAxisAngle(UP, s.r); PV.set(0, s.y, 0).applyQuaternion(QT); m.position.set(s.x + PV.x, PV.y, s.z + PV.z); m.quaternion.copy(QT).multiply(QY); }
      if (!s.dead || !s.state) m.position.set(s.x, s.y, s.z);
      m.scale.set(sc, .56, 1); const f = m.material[4]; if (f.map !== t) { const first = !f.map; f.map = f.emissiveMap = t; if (first) f.needsUpdate = true; } });
    poles.count = k; poles.instanceMatrix.needsUpdate = true; drawn = true;
  };
}
