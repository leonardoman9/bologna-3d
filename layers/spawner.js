// Z opens a list of vehicles; picking one puts it in front of the player, parked and ready to be driven.
import { T, TYPES } from '../lib/vehicles.js';
import { MODELS } from '../lib/model-cars.js';
import { MODE } from '../lib/game-mode.js';

const NAMES = { mini: 'Utilitaria', hatch: 'Compatta', saloon: 'Berlina', estate: 'Familiare', suv: 'SUV', van: 'Furgone', lorry: 'Camion', coach: 'Pullman', ferraresi: 'Sportiva', scooter: 'Scooter', moto: 'Moto', bike: 'Bici', ebike: 'Bici RideBolo', cargo: 'Cargo bike', kick: 'Monopattino' };
const EXTRA = 12;          // how many spawned vehicles are kept: the oldest goes when there is one more

export async function add(ctx) {
  const box = document.createElement('div'); box.id = 'spawner';
  box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;display:none;width:min(440px,calc(92vw / var(--ui, 1)));max-height:calc(82vh / var(--ui, 1));overflow:auto;padding:14px;border-radius:14px;background:#fbf5eaf2;box-shadow:0 10px 40px #0006;font:14px system-ui,sans-serif;color:#2b1d16';
  box.innerHTML = '<div style="display:flex;justify-content:space-between;margin-bottom:10px"><b>Crea un veicolo</b><span style="opacity:.6">Z chiude</span></div><div data-list style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px"></div><div data-note style="margin-top:8px;min-height:1.2em;opacity:.75"></div>';
  document.body.appendChild(box);
  const list = box.querySelector('[data-list]'), note = box.querySelector('[data-note]'), made = [];
  let open = false;
  const toggle = on => { open = on; box.style.display = on ? 'block' : 'none'; note.textContent = ''; ctx.setPhoneLook?.(on); };

  function spawn(type, model) {
    const traffic = ctx.traffic, geo = ctx.geo; if (!traffic || ctx.mode !== 'walk' || ctx.driver?.kind === 'walk') return false;      // not in rooms that walk you on their own floors: the city is not drawn there
    const M = MODELS[model], t = M ? { ...TYPES[type], hl: M.length / 2, hw: M.width / 2 } : TYPES[type], P = ctx.player, yaw = ctx.camera.rotation.y, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    // ahead of the player, side on so that the whole of it is seen; further out if a wall is in the way
    for (const d of [t.hl + 2, t.hl + 4, t.hl + 1, t.hl + 7]) for (const turn of [Math.PI / 2, 0]) {
      const x = P.x + fx * d, z = P.z + fz * d, a = yaw + turn, ax = -Math.sin(a), az = -Math.cos(a);
      if (![-1, 0, 1].every(k => geo.free(x + ax * k * t.hl * .85, z + az * k * t.hl * .85, t.hw))) continue;
      const v = traffic.make(type, x, z, a); v.mode = 3; v.driver = false; v.flags = 0; if (M) { v.model = model; v.hl = v.m.hl = M.length / 2; v.hw = v.m.hw = M.width / 2; } traffic.reg(v, true); traffic.drop(v, true);
      made.push(v); while (made.length > EXTRA) { const old = made.shift(); if (old === traffic.driving?.v) { made.push(old); continue; } const i = traffic.dropped.indexOf(old); if (i >= 0) { traffic.dropped.splice(i, 1); traffic.reg(old, false); } }
      ctx.perf?.mark?.('spawn', { type: t.n });
      return true;
    }
    return false;
  }

  // by family, each under its heading
  const GROUPS = [['Auto', m => !m.two && !/^(van|lorry)$/.test(m.type)], ['Furgoni e camion', m => /^(van|lorry)$/.test(m.type)], ['Scooter e motorini', m => m.type === 'scooter'], ['Moto', m => m.type === 'moto'], ['Bici', m => m.type === 'bike'], ['Cargo bike', m => m.type === 'cargo'], ['Monopattini', m => m.type === 'kick']];
  const entries = GROUPS.flatMap(([title, of]) => [[title], ...Object.entries(MODELS).filter(([, m]) => of(m)).map(([k, m]) => [k, m.label, m.type, k])]);
  const others = TYPES.filter(t => !['mini', 'hatch', 'saloon', 'estate', 'suv', 'ferraresi', 'van', 'lorry', 'scooter', 'moto', 'bike', 'cargo', 'kick'].includes(t.n)).map(t => [t.n, NAMES[t.n] || t.label, t.n]);      // the old bodies are not offered any more
  for (const [key, label, type, model] of [...entries, ['Altri mezzi'], ...others]) {
    if (!label) { const h = document.createElement('b'); h.textContent = key; h.style.cssText = 'grid-column:1/-1;margin-top:6px'; list.appendChild(h); continue; }
    const b = document.createElement('button'); b.textContent = label; b.dataset.type = key;
    b.style.cssText = 'padding:10px 6px;border:1px solid #c9b79a;border-radius:9px;background:#fff;cursor:pointer;font:inherit;color:inherit';
    b.addEventListener('click', e => { e.stopPropagation(); b.blur(); if (spawn(T[type], model)) toggle(false); else note.textContent = 'Qui non c’è spazio: spostati in un punto più largo.'; });
    list.appendChild(b);
  }
  for (const ev of ['pointerdown', 'mousedown', 'click', 'wheel', 'touchstart']) box.addEventListener(ev, e => e.stopPropagation());
  if (!MODE.tools) document.getElementById('help-spawn')?.remove();
  else addEventListener('keydown', e => {
    const t = e.target; if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA') return;
    if (e.code === 'KeyZ' && (open || ctx.mode === 'walk')) { e.preventDefault(); toggle(!open); }
    else if (open && e.code === 'Escape') toggle(false);
  });
  document.getElementById('help-spawn')?.addEventListener('click', e => { e.stopPropagation(); toggle(!open); });
  ctx.spawner = { spawn, toggle, get open() { return open; } };
}
