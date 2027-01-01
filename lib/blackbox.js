// The black box, on the local server and the test copies: it keeps what has just happened (bus events, holes asked for and what came of
// them, errors) and on U writes a report of it, with what is solid and what is drawn around the player, for the bugs one
// meets while playing (unseen walls, walls one walks through). Sent to tools/serve.py (POST /__report); a server that
// does not take reports gets it as a downloaded file instead. The published game never runs this.
import * as THREE from 'three';
import { spans } from './geo.js';

const KEEP = 200, REACH = 6, DIRS = 36, HEIGHTS = [.35, 1.1, 1.7], AGREE = .35, NONE = 4096;
const round = v => Math.round(v * 100) / 100;

// Our own server, or one of the test copies online (tools/prove/nginx.conf adds that script to their pages; there the
// report is downloaded). Never the published game.
const OURS = ['127.0.0.1', 'localhost'].includes(globalThis.location?.hostname) || !!globalThis.document?.querySelector?.('script[src="/__prova.js"]');

// three.js complains of a shape with numbers that are not numbers, but not whose it is: from the first line of the game the
// complaint also says which attributes it has, the first bad vertices and who asked
if (OURS) {
  const plain = console.error.bind(console); let said = 0;
  console.error = (...a) => {
    const g = said < 12 && a.find(v => v?.isBufferGeometry), P = g?.attributes?.position;
    if (!P) return plain(...a);
    said++; let bad = 0, first = -1; for (let i = 0; i < P.count; i++) if (!Number.isFinite(P.getX(i) + P.getY(i) + P.getZ(i))) { bad++; if (first < 0) first = i; }
    const v = i => i >= 0 && i < P.count ? `(${round(P.getX(i))} ${round(P.getY(i))} ${round(P.getZ(i))})` : '-';
    const stack = (new Error().stack || '').split('\n').slice(2, 11).map(l => l.trim().replace(location.origin, '')).join(' < ');
    plain(...a.filter(q => q !== g), `${bad} of ${P.count} vertices, from ${first}: ${v(first - 1)} ${v(first)} ${v(first + 1)}; ${Object.keys(g.attributes)}; ${Object.keys(g.userData)}; ${stack}`);
  };
}

export function blackbox(ctx) {
  if (!OURS) return;
  const events = [], errors = [], t0 = performance.now(), last = new Map();
  const now = () => round((performance.now() - t0) / 1000);
  // a short copy of whatever an event carries: numbers, words and where it was; never the objects of the game
  const brief = d => {
    if (!d || typeof d !== 'object') return d;
    const out = {};
    for (const k in d) { const v = d[k]; if (typeof v === 'number') out[k] = round(v); else if (typeof v === 'string' || typeof v === 'boolean') out[k] = v; }
    return out;
  };
  const note = (kind, data) => { events.push({ t: now(), kind, ...brief(data) }); if (events.length > KEEP) events.shift(); };
  const fail = text => { errors.push({ t: now(), text: String(text).slice(0, 600) }); if (errors.length > 40) errors.shift(); };

  const emit = ctx.bus.emit.bind(ctx.bus);
  ctx.bus.emit = (name, data) => {
    const t = performance.now();      // running vehicles raise the same event many times a second
    if (t - (last.get(name) || 0) > 100) { last.set(name, t); note(name, data); }
    emit(name, data);
  };
  for (const level of ['error', 'warn']) { const plain = console[level].bind(console); console[level] = (...a) => { fail(a.map(v => v?.stack || v).join(' ')); plain(...a); }; }
  addEventListener('error', e => fail(e.error?.stack || e.message));
  addEventListener('unhandledrejection', e => fail(e.reason?.stack || e.reason));

  // The layers that break things arrive late: watched as soon as they are there.
  const wrap = (owner, name, record) => {
    const f = owner?.[name]; if (typeof f !== 'function' || f.watched) return;
    owner[name] = function (...a) { const r = f.apply(this, a); try { record(a, r); } catch { /* the recorder never breaks the game */ } return r; };
    owner[name].watched = true;
  };
  const hook = () => {
    wrap(ctx.curated, 'carve', ([h], r) => note('foro-luogo', { x: h?.x, y: h?.y, z: h?.z, riuscito: !!r }));
    wrap(ctx.curated, 'breakShut', (a, r) => note('sfondamento-luogo', { riuscito: !!r }));
    wrap(ctx.breach?.store, 'commit', ([e], r) => note('danno-muro', { x: e?.hit?.x, y: e?.hit?.y, z: e?.hit?.z, superficie: e?.surfaceId, fonte: e?.source, applicato: r?.applied, motivo: r?.reason || r?.results?.find(q => q.reason)?.reason }));
  };
  hook(); setInterval(hook, 2000);

  // Triangles of what is drawn within reach, in the flat coordinates the collision works in (see lib/terrain.js)
  function drawn(px, py, pz) {
    const tris = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Matrix4(), sphere = new THREE.Sphere();
    const centre = new THREE.Vector3(px, py + 1, pz);
    const visit = o => {
      if (!o.visible) return;
      for (const child of o.children) visit(child);
      const g = o.geometry, mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!o.isMesh || o.isSkinnedMesh || !g?.attributes.position || !mat || mat.visible === false || mat.isShaderMaterial || mat.userData?.noTerrain) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const P = g.attributes.position, G = g.attributes.aGround, I = g.index;
      for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) {
        if (o.isInstancedMesh) { o.getMatrixAt(n, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
        sphere.copy(g.boundingSphere).applyMatrix4(m);
        // a fixed level (aGround) moves a vertex by more than the sphere knows: those are looked at vertex by vertex
        if (!G && Math.hypot(sphere.center.x - px, sphere.center.z - pz) > sphere.radius + REACH) continue;
        const count = I ? I.count : P.count;
        const load = (v, i) => { v.fromBufferAttribute(P, i).applyMatrix4(m); if (G && G.getX(i) > 0) v.y += G.getX(i) - NONE - ctx.geo.height(v.x, v.z); return v; };
        for (let i = 0; i < count; i += 3) {
          const i0 = I ? I.getX(i) : i, i1 = I ? I.getX(i + 1) : i + 1, i2 = I ? I.getX(i + 2) : i + 2;
          a.fromBufferAttribute(P, i0).applyMatrix4(m);
          if (Math.abs(a.x - px) > 40 || Math.abs(a.z - pz) > 40) continue;      // (no wall face is that long)
          const t = new THREE.Triangle(load(new THREE.Vector3(), i0), load(b, i1).clone(), load(c, i2).clone());
          if (t.closestPointToPoint(centre, a).distanceTo(centre) <= REACH + 1) tris.push({ t, name: o.name || o.parent?.name || mat.name || mat.type });
        }
      }
    };
    visit(ctx.scene);
    return tris;
  }

  function around() {
    const P = ctx.player, px = P.x, pz = P.z, py = (P.floor || 0) + (P.lift || 0);
    const walls = [...ctx.geo.walls.near(px, pz, REACH + 1)].filter(w => !w.off);
    const posts = [...ctx.geo.posts.near(px, pz, REACH + 1)].filter(p => !p.off);
    const tris = drawn(px, py, pz);
    const ray = new THREE.Ray(), hit = new THREE.Vector3(), rays = [];
    for (const h of HEIGHTS) for (let k = 0; k < DIRS; k++) {
      const angle = k / DIRS * Math.PI * 2, dx = Math.sin(angle), dz = -Math.cos(angle), y = py + h;
      let solid = REACH, by = null, seen = REACH, what = null;
      for (const w of walls) {
        if (!spans(w, y)) continue;
        const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
        const ax = w.a[0] - px, az = w.a[1] - pz, t = (ax * ez - az * ex) / den, u = (ax * dz - az * dx) / den;
        if (t > 0 && t < solid && u >= 0 && u <= 1) { solid = t; by = w; }
      }
      for (const p of posts) {
        if (!spans(p, y)) continue;
        const ax = p.x - px, az = p.z - pz, along = ax * dx + az * dz, side = Math.abs(ax * dz - az * dx);
        if (along > 0 && side < p.r && along - Math.sqrt(p.r * p.r - side * side) < solid) { solid = along - Math.sqrt(p.r * p.r - side * side); by = p; }
      }
      ray.origin.set(px, y, pz); ray.direction.set(dx, 0, dz);
      for (const q of tris) if (ray.intersectTriangle(q.t.a, q.t.b, q.t.c, false, hit)) { const d = hit.distanceTo(ray.origin); if (d < seen) { seen = d; what = q.name; } }
      const kind = seen - solid > AGREE ? 'solido ma non disegnato' : solid - seen > AGREE ? 'disegnato ma attraversabile' : null;
      if (!kind) continue;
      rays.push({ tipo: kind, direzione: Math.round(angle * 180 / Math.PI), altezza: h, solidoA: by ? round(solid) : null, disegnatoA: what === null ? null : round(seen), disegnato: what,
        solido: by && (by.a ? { a: by.a.map(round), b: by.b.map(round), da: by.y0, a_: by.y1, superficie: by.surfaceId, tipo: by.kind, casa: by.building?.id ?? by.building?.k } : { palo: [round(by.x), round(by.z)], raggio: by.r, albero: !!by.tree }) });
    }
    return { nota: 'direzione in gradi: 0 nord, 90 est. Il disegnato non tiene conto dei pixel scartati dagli shader.', raggio: REACH, muri: walls.length, pali: posts.length, triangoli: tris.length, discordanze: rays };
  }

  function shot() {
    try {
      ctx.terrain?.before(ctx);
      try { ctx.render ? ctx.render() : ctx.drawScene ? ctx.drawScene() : ctx.renderer.render(ctx.scene, ctx.camera); } finally { ctx.terrain?.after(ctx); }
      const from = ctx.renderer.domElement, to = document.createElement('canvas'), k = Math.min(1, 1280 / from.width);
      to.width = Math.round(from.width * k); to.height = Math.round(from.height * k);
      to.getContext('2d').drawImage(from, 0, 0, to.width, to.height);
      return to.toDataURL('image/jpeg', .8);
    } catch (e) { fail(e.stack || e); return undefined; }
  }

  const toast = document.createElement('div'); toast.hidden = true;
  toast.style.cssText = 'position:fixed;left:50%;top:44px;transform:translateX(-50%);z-index:60;border-radius:8px;padding:7px 14px;font:600 13px system-ui;color:#fff;background:#222d';
  document.body.append(toast);
  let hide = 0;
  const say = text => { toast.textContent = text; toast.hidden = false; clearTimeout(hide); hide = setTimeout(() => { toast.hidden = true; }, 5000); };

  async function report() {
    const screenshot = shot(), P = ctx.player;
    let dev = null, solids;
    try { solids = around(); } catch (e) { solids = { errore: String(e.stack || e) }; }
    try { dev = await (await fetch('/__dev', { cache: 'no-store' })).json(); } catch { try { const a = await (await fetch('/ambiente.json', { cache: 'no-store' })).json(); dev = { branch: `${a.ramo} ${a.commit}` }; } catch { /* another kind of server */ } }
    const data = {
      quando: new Date().toISOString(), indirizzo: location.pathname + location.search, ramo: dev?.branch,
      giocatore: { x: round(P.x), z: round(P.z), pavimento: round(P.floor || 0), salto: round(P.lift || 0), direzione: Math.round(-P.yaw * 180 / Math.PI), inclinazione: round(P.pitch || 0) },
      modo: ctx.mode, guida: ctx.driver?.kind ?? !!ctx.driver, sotto: !!ctx.deep, interno: !!ctx.indoor,
      attorno: solids, fori: ctx.breach?.stats, registro: ctx.breach?.store?.stats, eventi: events, errori: errors, screenshot,
    };
    const body = JSON.stringify(data);
    const n = solids.discordanze?.length;
    try {
      const r = await fetch('/__report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (!r.ok) throw new Error(r.status);
      say(`Rapporto salvato in ${(await r.json()).saved} · ${n ?? '?'} discordanze`);
    } catch {
      const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([body], { type: 'application/json' })); link.download = `bug-bologna-${Date.now()}.json`; link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      say(`Rapporto scaricato (${link.download}) · ${n ?? '?'} discordanze`);
    }
    return data;
  }

  addEventListener('keydown', e => {
    if (e.code !== 'KeyU' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target?.matches?.('input, textarea, select')) return;
    say('Sto scrivendo il rapporto…'); setTimeout(report, 50);
  });
  ctx.blackbox = { report, events, errors, around };
}
