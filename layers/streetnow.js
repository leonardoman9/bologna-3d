// Always shows the street (or square) the player, or the map target in Fly mode, is standing on.
export async function add(ctx) {
  const css = document.createElement('style'); css.textContent = `
#street-now { position: fixed; left: 14px; top: calc(12px + env(safe-area-inset-top)); z-index: 2; display: flex; align-items: center; gap: 8px; max-width: min(420px, calc(calc(100vw / var(--ui, 1)) - 28px)); padding: 7px 13px 7px 11px; border-radius: 10px; background: var(--paper); color: var(--ink); box-shadow: 0 2px 14px #2b1d1640; font-size: 15px; font-weight: 600; line-height: 1.25; pointer-events: none; transition: opacity .2s; }
#street-now .pin { flex: 0 0 auto; width: 22px; height: 22px; border-radius: 50%; background: var(--brick); color: #fff8ee; display: grid; place-items: center; font-size: 12px; }
#street-now .txt { display: flex; flex-direction: column; min-width: 0; } #street-now .nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#street-now .sub { font-size: 11.5px; font-weight: 500; color: #8a6f5c; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 640px) { #street-now { left: 8px; top: calc(8px + env(safe-area-inset-top)); font-size: 13.5px; padding: 6px 10px 6px 8px; max-width: calc(calc(100vw / var(--ui, 1)) - 16px); } #street-now .pin { width: 19px; height: 19px; font-size: 10px; } }`;
  document.head.append(css);
  const box = document.createElement('div'); box.id = 'street-now'; box.setAttribute('role', 'status');
  box.innerHTML = `<span class="pin">◎</span><span class="txt"><span class="nm">Bologna</span><span class="sub">centro storico</span></span>`;
  document.body.append(box);
  const nm = box.querySelector('.nm'), sub = box.querySelector('.sub');
  const KINDS = { pedestrian: 'area pedonale', living_street: 'zona residenziale', footway: 'passaggio pedonale', steps: 'scalinata', service: 'via di servizio', cycleway: 'pista ciclabile', path: 'sentiero' };
  const KINDNAME = { motorway: 'autostrada', trunk: 'strada statale', primary: 'via principale', secondary: 'via', tertiary: 'via', residential: 'via', unclassified: 'via', service: 'via di servizio', pedestrian: 'area pedonale', living_street: 'via', footway: 'passaggio', steps: 'scalinata', path: 'sentiero', cycleway: 'pista ciclabile', track: 'strada sterrata' };
  let tick = 0, last = '', lastX = 1e9, lastZ = 1e9, found = { name: '', kind: '', d: 99 };
  // Parsed tile centres and a flat tile list, rebuilt only when a new tile loads (never allocated per lookup).
  let tileList = null, tileCount = -1;
  function tilesNow() {
    const subs = ctx.tiles.subs; if (tileList && tileCount === subs.size) return tileList;
    tileList = []; tileCount = subs.size;
    for (const [key, t] of subs) { const c = key.split(','); tileList.push({ t, x: (+c[0] + .5) * 500, z: (+c[1] + .5) * 500 }); }
    return tileList;
  }
  function locate(x, z) {
    let best = null, bd = 95; const list = tilesNow();
    for (let n = 0; n < list.length; n++) {
      const item = list[n], t = item.t, tx = item.x, tz = item.z;
      if (Math.abs(tx - x) > 760 || Math.abs(tz - z) > 760) continue;
      const roads = t.s;
      for (let si = 0; si < roads.length; si++) {
        const s = roads[si];
        if (!s.n || !s.p || s.p.length < 2) continue;
        const k = s.k || '', penalty = /^(service|footway|steps|path|cycleway|track)$/.test(k) ? 6 : 0; let local = 1e9;
        const p = s.p;
        for (let q = 1; q < p.length; q++) {
          const ax = p[q - 1][0], az = p[q - 1][1], bx = p[q][0], bz = p[q][1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
          let u = ((x - ax) * dx + (z - az) * dz) / L2; u = u < 0 ? 0 : u > 1 ? 1 : u;
          const ex = x - (ax + dx * u), ez = z - (az + dz * u), d = Math.hypot(ex, ez); if (d < local) local = d;
        }
        const score = local + penalty + (s.link ? 5 : 0);
        if (score < bd) { bd = score; best = { name: s.n, kind: k, d: local }; }
      }
    }
    return best || null;
  }
  return dt => {
    tick += dt; if (tick < .2) return; tick = 0;
    const f = ctx.focus, x = f.x, z = f.z;
    if (ctx.keepStreetName?.(x, z)) return;
    if (Math.hypot(x - lastX, z - lastZ) < 1.2 && last) return;
    lastX = x; lastZ = z;
    const hit = locate(x, z); found = hit || { name: '', kind: '', d: 99 };
    const name = hit ? hit.name : 'Bologna', label = name + '|' + (hit ? hit.kind : '');
    if (label === last) return; last = label;
    nm.textContent = name;
    sub.textContent = hit ? (KINDNAME[hit.kind] || KINDS[hit.kind] || 'via') : 'fuori dalle strade';
    box.style.opacity = '0.75'; requestAnimationFrame(() => { box.style.opacity = '1'; });
  };
}
