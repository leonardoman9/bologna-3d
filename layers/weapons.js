// Weapons. Slot zero is one's bare hands (punches, layers/controls.js); the others are the weapons in the bag, cycled with the
// mouse wheel. To add one, write lib/weapon-x.js exporting { id, name, ammo?, owned(ctx), create(ctx) -> { fire(),
// update(dt, up) } } and put it in ARMOURY: the wheel, the bag, the label and firing follow by themselves.
import { bazooka } from '../lib/weapon-bazooka.js';
import { magnum } from '../lib/weapon-magnum.js';
import { molotov } from '../lib/weapon-molotov.js';
import { createCraters } from '../lib/craters.js';
import { radioWheel } from '../lib/radio-wheel.js';
import { MODE } from '../lib/game-mode.js';

const ARMOURY = [bazooka, magnum, molotov];
const HANDS = { id: 'hands', name: 'Mani', owned: () => true };

export async function add(ctx) {
  ctx.craters = createCraters(ctx);
  const made = new Map(ARMOURY.map(w => [w.id, w.create(ctx)]));
  const built = ARMOURY.map(w => ({ id: w.id, w: made.get(w.id) }));
  let current = 'hands', aiming = false;
  const list = () => [HANDS, ...ARMOURY.filter(w => MODE.arsenal || ctx.missions?.owns?.(w.id))];      // in the story, only what a mission has given
  const def = () => list().find(w => w.id === current) || HANDS;

  // on foot, indoors too; not driving, sitting, carrying or looking at the map
  const onFoot = () => ctx.mode === 'walk' && !ctx.falling && (!ctx.driver || ctx.driver.kind === 'walk' && !ctx.driver.seated) && !ctx.carry?.holding && !ctx.handsBusy;
  // the phone, food and a cigarette take a hand: the weapon goes down meanwhile
  const free = () => onFoot() && !ctx.phone?.isOpen && !ctx.food?.held && !ctx.tobacco?.smoking && ctx.photo?.state?.mode !== 'ext';

  // ---- which one is in hand, shown at the bottom of the screen; on a touch screen it is also the button that changes it
  const chip = document.createElement('button'); chip.type = 'button'; chip.id = 'weapon-chip'; chip.hidden = true;
  const css = document.createElement('style'); css.textContent = `#weapon-chip { position: fixed; left: 50%; bottom: calc(14px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 3; border: 0; border-radius: 8px; padding: 6px 13px; background: #2b1d16b3; color: #fff8ee; font: 600 13px system-ui, sans-serif; white-space: nowrap; cursor: pointer; }
#weapon-chip[hidden] { display: none; } #weapon-chip small { opacity: .7; font-weight: 500; margin-left: 6px; } body.photo-mode #weapon-chip, body.map-open #weapon-chip { display: none !important; }`;
  document.head.append(css); document.body.append(chip);
  let shown = 0;
  function label() {
    const w = def(), ammo = made.get(current)?.ammoLabel || w.ammo; chip.innerHTML = w === HANDS ? 'Mani' : `${w.name}${ammo ? `<small>${ammo}</small>` : ''}`; shown = 1.6;
  }
  function select(id) { if (!list().some(w => w.id === id) || id === current) return false; made.get(current)?.cancel?.(); aiming = false; current = id; label(); ctx.audio?.play?.('door', .15); return true; }
  function cycle(step) { const l = list(), i = l.findIndex(w => w.id === current); return select(l[((i < 0 ? 0 : i) + step + l.length) % l.length].id); }
  const reloadButton = document.createElement('button'); reloadButton.type = 'button'; reloadButton.textContent = 'Ricarica'; reloadButton.id = 'weapon-reload'; reloadButton.hidden = true; reloadButton.style.cssText = 'position:fixed;right:16px;bottom:130px;z-index:4;padding:10px;border:0;border-radius:8px;background:#2b1d16cc;color:white;font:600 14px system-ui'; document.body.append(reloadButton);
  const reload = () => { if (!ctx.paused && !ctx.frozen && free() && made.get(current)?.reload?.()) { label(); return true; } return false; };
  reloadButton.addEventListener('pointerdown', e => e.stopPropagation()); reloadButton.addEventListener('click', reload);
  chip.addEventListener('pointerdown', e => e.stopPropagation()); chip.addEventListener('click', () => { cycle(1); chip.blur(); });

  const aimButton = document.createElement('button'); aimButton.type = 'button'; aimButton.textContent = 'Mira'; aimButton.hidden = true; aimButton.style.cssText = 'position:fixed;right:16px;bottom:185px;z-index:4;padding:10px;border:0;border-radius:8px;background:#2b1d16cc;color:white;font:600 14px system-ui;touch-action:none'; document.body.append(aimButton);
  aimButton.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (current === 'magnum' && free()) { aiming = true; aimButton.setPointerCapture(e.pointerId); } });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) aimButton.addEventListener(type, () => { aiming = false; });
  addEventListener('mousedown', e => {
    if (e.target !== ctx.renderer.domElement || current !== 'magnum' || !free() || ctx.paused || ctx.frozen) return;
    if (e.button === 0 && aiming && (e.buttons & 2)) { e.preventDefault(); e.stopImmediatePropagation(); ctx.weapons?.fire(); return; }
    if (e.button === 2) { aiming = true; e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  addEventListener('mouseup', e => { if (e.button === 2) aiming = false; }, true);
  addEventListener('blur', () => { aiming = false; });

  // one notch of the wheel, one weapon; a trackpad's stream of small steps counts as one until it stops
  let sum = 0, last = 0, stepped = 0;
  ctx.renderer.domElement.addEventListener('wheel', e => {
    if (ctx.mode !== 'walk' || ctx.photo?.state || !onFoot()) return;      // the map and photo mode keep their own wheel
    e.preventDefault();
    const now = performance.now(); if (now - last > 220) sum = 0; last = now;
    sum += e.deltaY * (e.deltaMode === 1 ? 33 : 1);
    if (Math.abs(sum) >= 30 && now - stepped > 260) { stepped = now; cycle(Math.sign(sum)); sum = 0; }
  }, { passive: false });

  // Tab tapped: the next weapon. Tab held: time stops and the wheel of weapons comes up, bare hands in the middle
  const others = () => list().slice(1);
  const wheel = radioWheel(ctx, others(), i => { select(i == null ? 'hands' : others()[i].id); shown = 1.6; }, { id: 'weapon-wheel', title: 'Ruota delle armi', off: 'Mani' });
  let held = null; const drop = () => { clearTimeout(held); held = null; };
  const usable = e => ctx.mode === 'walk' && !ctx.paused && !ctx.photo?.state && onFoot() && !ctx.phone?.isOpen && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
  addEventListener('keydown', e => {
    if (e.code === 'KeyR' && !e.repeat && usable(e) && reload()) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (wheel.open && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); drop(); return wheel.close(false); }
    if (e.code !== 'Tab' || !usable(e)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat && !held) held = setTimeout(() => { held = null; if (!onFoot()) return; wheel.set(others()); const i = others().findIndex(w => w.id === current); wheel.show(i < 0 ? null : i); }, 230);
  }, true);
  addEventListener('keyup', e => {
    if (e.code !== 'Tab') return;
    if (wheel.open) return wheel.close(true);
    if (held) { drop(); cycle(1); }
  }, true);
  addEventListener('blur', () => { drop(); wheel.close(false); });

  ctx.weapons = {
    wheel,
    get current() { return current; },
    get list() { return list(); },
    get armed() { return current !== 'hands' && onFoot(); },      // a punch then fires instead
    get drawn() { return current !== 'hands' && free(); },
    get aiming() { return aiming && current === 'magnum' && free() && !ctx.paused && !ctx.frozen; },        // the arms are on the weapon
    fire(power) { if (ctx.paused || ctx.frozen || !free()) return false; const fired = made.get(current)?.fire(power); if (fired) label(); return fired; },
    reload,
    get: id => made.get(id),
    select, cycle,
    // the weapons section of the bag (layers/tobacco.js)
    rows() {
      return `<h2 style="margin-top:6px">Armi</h2>` + list().map(w => `<div class="tc-row"><span><b>${w.name}</b>${w.ammo ? ` · munizioni ${made.get(w.id)?.ammoLabel || w.ammo}` : ''}</span><button class="tc-btn" data-weapon="${w.id}" ${w.id === current ? 'disabled' : ''}>${w.id === current ? 'In mano' : 'Impugna'}</button></div>`).join('');
    },
  };

  return dt => {
    ctx.craters?.update?.(dt);      // only the crater slots still forming
    const up = free(); if (!up || ctx.paused || ctx.frozen) aiming = false;
    const zoom = 1 + (aiming && current === 'magnum' ? .25 : 0);
    if (Math.abs(ctx.camera.zoom - zoom) > .001) { ctx.camera.zoom += (zoom - ctx.camera.zoom) * (1 - Math.exp(-dt * 10)); ctx.camera.updateProjectionMatrix(); }
    for (let i = 0; i < built.length; i++) { const b = built[i]; b.w.update(dt, up && b.id === current); }
    const ammo = made.get(current)?.ammoLabel; if (ammo && chip.dataset.ammo !== ammo) { chip.dataset.ammo = ammo; label(); }
    aimButton.hidden = !ctx.touch || current !== 'magnum' || !free();
    reloadButton.hidden = !ctx.touch || current !== 'magnum' || !free();
    shown = Math.max(0, shown - dt);
    const hide = !onFoot() || current === 'hands' && shown <= 0 && !ctx.touch;
    if (chip.hidden !== hide) chip.hidden = hide;
  };
}
