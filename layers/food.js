// Food and drink: whatever is bought anywhere goes into the bag; from there it is taken in hand and eaten or drunk, bite by bite.
import { foodView } from '../lib/food-view.js';
import { gelato } from '../lib/gelato.js';
import { canConsume } from '../lib/held-consumable.js';
export const FOOD = {
  birra: { name: 'Birra artigianale', drink: 1, alc: .16 }, birramedia: { name: 'Birra media', drink: 1, alc: .14 }, spritz: { name: 'Spritz', drink: 1, alc: .18 }, vino: { name: 'Vino della casa', drink: 1, alc: .2 },
  negroni: { name: 'Negroni', drink: 1, alc: .27 }, gintonic: { name: 'Gin tonic', drink: 1, alc: .28 }, vodkalemon: { name: 'Vodka lemon', drink: 1, alc: .3 }, caffe: { name: 'Caffè', drink: 1, coffee: 1 }, acqua: { name: 'Acqua', drink: 1, water: 1 },
  cappuccino: { name: 'Cappuccino', drink: 1, coffee: 1 }, cioccolata: { name: 'Cioccolata calda', drink: 1 }, bibita: { name: 'Bibita alla spina', drink: 1, water: 1 }, cornetto: { name: 'Cornetto' }, hamburger: { name: 'Hamburger' }, doppio: { name: 'Doppio hamburger con formaggio' }, patatine: { name: 'Patatine fritte' }, patatone: { name: 'Cartoccio grande di patatine' }, pizza: { name: 'Trancio di margherita' }, pizzaintera: { name: 'Pizza margherita' },
  panino: { name: 'Panino con mortadella' }, piadina: { name: 'Piadina squacquerone e crudo' }, tagliere: { name: 'Tagliere' },
};
const AFTER = { caffe: 'Un caffè come si deve: ti senti più sveglio.', acqua: 'Acqua fresca: un po’ ti riprendi.', panino: 'Mortadella, ovviamente. Ottimo.', piadina: 'Finita: ne vorresti già un’altra.', tagliere: 'Tagliere spazzolato.', def: 'Finito.' };
export async function add(ctx) {
  const T = ctx.tobacco; if (!T) return; const st = T.state, box = st.food ||= {}, part = st.foodPart ||= {}, view = foodView(ctx.camera); let held = null;
  // a gelato is made to order (lib/gelato.js): its name is worked out from the id, also for one kept from last time
  const known = id => { const g = !FOOD[id] && gelato(id); if (g) FOOD[id] = { name: g.name }; return !!FOOD[id]; };
  Object.keys(box).forEach(known);
  const css = document.createElement('style'); css.textContent = `
#eat-bar { position: fixed; left: 50%; bottom: calc(76px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 5; display: flex; align-items: center; gap: 10px; background: #f6ecddf2; color: #2b1d16; border-radius: 12px; padding: 8px 10px 8px 14px; box-shadow: 0 6px 26px #2b1d1650; font-size: 14px; }
#eat-bar[hidden] { display: none; } body:has(#ui.driving) #eat-bar { bottom: calc(54px + env(safe-area-inset-bottom)); } body:has(#ui.driving:not(.playing)) #eat-bar { bottom: calc(118px + env(safe-area-inset-bottom)); } #eat-bar .eb-n b { display: block; } #eat-bar .eb-p { display: block; width: 96px; height: 4px; border-radius: 3px; background: #e2d3bd; margin-top: 5px; overflow: hidden; } #eat-bar .eb-p i { display: block; height: 100%; background: #a8432a; transition: width .25s; }
#eat-bar button { border: 0; border-radius: 8px; padding: 10px 18px; font: inherit; font-weight: 700; color: #fff8ee; background: #a8432a; cursor: pointer; white-space: nowrap; } #eat-bar button:hover { background: #8f3722; } #eat-bar button[data-away] { background: none; color: #6b5748; font-weight: 500; padding: 10px 8px; } #eat-bar button[data-away] kbd { border-color: #6b574888; } #eat-bar kbd { all: unset; font-size: 11px; opacity: .8; margin-left: 7px; border: 1px solid #fff8ee99; border-radius: 4px; padding: 0 5px; }
@media (max-width: 640px) { #eat-bar .eb-n { display: none; } #eat-bar { bottom: calc(150px + env(safe-area-inset-bottom)); } #eat-bar kbd { display: none; } }`; document.head.append(css);
  const bar = document.createElement('div'); bar.id = 'eat-bar'; bar.hidden = true; document.body.append(bar); bar.addEventListener('pointerdown', e => e.stopPropagation()); bar.addEventListener('mousedown', e => e.preventDefault());      // no focus: Space is the handbrake
  const verb = id => FOOD[id].drink ? 'Bevi' : 'Mangia';
  function draw() { bar.hidden = !held; if (!held) return; const n = view.steps(held), k = 1 - (part[held] || 0)/n; bar.innerHTML = `<span class="eb-n"><b>${FOOD[held].name}</b><span class="eb-p"><i style="width:${k*100}%"></i></span></span><button data-eat>${verb(held)}<kbd>B</kbd></button><button data-away>Metti via<kbd>X</kbd></button>`; bar.querySelector('[data-eat]').onclick = bite; bar.querySelector('[data-away]').onclick = away; }
  function away() { held = null; view.hide(); draw(); }
  function hold(id) { if (ctx.handsBusy || !known(id) || !(box[id] > 0)) return false; T.stopSmoking?.(); held = id; view.show(id, part[id] || 0); draw(); return true; }
  function bite() {
    if (!held) return; const id = held, F = FOOD[id]; view.take(step => { ctx.audio?.sip?.(F.drink); const n = view.steps(id); part[id] = step; if (F.alc) ctx.high?.drink?.(F.alc/n); if (F.water) ctx.high?.drink?.(-.12/n);
      if (step >= n) { box[id]--; delete part[id]; T.say?.(AFTER[id] || AFTER.def); if (F.coffee) ctx.high?.wake?.(); T.save(); T.refreshHud(); setTimeout(() => { if (held === id) away(); }, 700); } else T.save(); draw(); });
  }
  const api = ctx.food = { FOOD, hold, bite, away, get held() { return held; }, get lift() { return view.lift; }, get step() { return view.step; },
    add(id, n = 1) { known(id); box[id] = (box[id] || 0) + n; T.save(); T.refreshHud(); },
    // returns the message for the shop panel
    can(price) { return !(st.money + 1e-6 < price); },
    buy(id, price) { if (Number.isFinite(st.money)) { if (st.money + 1e-6 < price) return 'Non hai abbastanza soldi.'; st.money = Math.round((st.money - price)*100)/100; } api.add(id); return `${FOOD[id].name}: è nello zaino.`; },
    rows() { const have = Object.keys(FOOD).filter(id => box[id] > 0); return `<h2>Cibo e bevande</h2>` + (have.length ? have.map(id => `<div class="tc-row"><span><b>${FOOD[id].name}</b> × ${box[id]}${part[id] ? ' <small>(iniziato)</small>' : ''}</span><button class="tc-btn" data-food="${id}">${verb(id)}</button></div>`).join('') : '<p class="tc-sub">Niente per ora: compra qualcosa in un bar.</p>'); } };
  T.refreshHud();
  addEventListener('keydown', e => { if (e.code === 'KeyX' && held && !e.repeat && e.target.tagName !== 'INPUT') return away();
    if (e.code === 'KeyB' && held && !e.metaKey && !e.ctrlKey && !e.altKey && e.target.tagName !== 'INPUT') { e.preventDefault(); if (!e.repeat) bite(); } });
  // on foot, sitting, driving or riding (lib/held-consumable.js); seen from outside, the figure holds it instead (ctx.outside, layers/firstperson.js)
  return dt => { if (!held) return; if (!canConsume(ctx) || ctx.handsBusy) return away(); view.seen(!ctx.outside); view.animate(Math.min(dt, .05)); };
}
