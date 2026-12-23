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
  ctx.detail.push(function* (t, g, e) { const l = []; yield* find(t, l); lists.set(e, l); refresh(); const off = e.off; e.off = () => { off?.(); lists.delete(e); refresh(); }; });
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
  let px = 1e9, pz = 0, py = 0; ctx.signs = signs;
  return () => {
    const p = camera.position;
    for (const m of pool) m.material[4].emissiveIntensity = ctx.uniforms.uNight.value * .35;
    if (Math.hypot(p.x - px, p.y - py, p.z - pz) < 2.5 && !stale) return; stale = false; px = p.x; py = p.y; pz = p.z;
    const near = p.y > 60 ? [] : signs.map(s => [Math.hypot(s.x - p.x, s.z - p.z), s]).filter(q => q[0] < RANGE).sort((a, b) => a[0] - b[0]).slice(0, POOL);
    let k = 0; for (const [, s] of near) if (s.pole) for (const e of [-1, 1]) { const h = texture(s.n).w * .56 / 2 - .06; poles.setMatrixAt(k++, pm.makeTranslation(s.x + Math.cos(s.r)*h*e, 0, s.z - Math.sin(s.r)*h*e)); }
    poles.count = k; poles.instanceMatrix.needsUpdate = true;
    pool.forEach((m, i) => { m.visible = !!near[i]; if (!near[i]) return; const s = near[i][1], { t, w } = texture(s.n);
      m.position.set(s.x, s.y, s.z); m.rotation.y = s.r; m.scale.set(.56 * w, .56, 1); const f = m.material[4]; if (f.map !== t) { const first = !f.map; f.map = f.emissiveMap = t; if (first) f.needsUpdate = true; } });
  };
}
