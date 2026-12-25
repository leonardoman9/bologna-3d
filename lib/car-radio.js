// Radios heard from vehicles: one's own (N turns it on and changes station; a parked car starts silent) and those of some
// of the cars going by. From inside it sounds clear; from outside it is muffled by the body of the car, less so with a
// door open or the windows gone, more so the farther off. One speaker: only the radio that matters most is fetched.
// It never sounds together with the phone (Musica or Radio): whichever is started last wins.
import { STATIONS, live } from './radio-stations.js';
import { radioWheel } from './radio-wheel.js';

const REACH = 40, ON = .5;      // metres one is heard from; the share of passing cars that have theirs on
export function carRadio(ctx) {
  let el = null, filter = null, gain = null, playing = -1, mine = null, left = null, phoneWas = false, tick = 0;
  const label = document.createElement('em'); label.style.cssText = 'display:block;font-style:normal;font-size:13px;margin:0 0 6px';
  // what one is listening to, said for a moment at the top: on getting in and on every change
  const card = document.createElement('div'); card.id = 'car-radio-card'; card.hidden = true; card.setAttribute('role', 'status');
  card.style.cssText = 'position:fixed;left:50%;top:calc(84px + env(safe-area-inset-top));transform:translateX(-50%);z-index:6;padding:10px 20px;border-radius:14px;background:#141518e8;color:#fff;text-align:center;pointer-events:none;box-shadow:0 10px 34px #0007;white-space:nowrap';
  card.innerHTML = '<b style="display:block;font-size:19px"></b><small style="font-size:12.5px;color:#ffffffaa">N cambia · tieni premuto per la ruota</small>'; document.body.append(card);
  let said = null, sayT = 0;
  const say = i => { card.firstChild.textContent = i == null ? '📻 Radio spenta' : `📻 ${STATIONS[i].name}`; card.hidden = false; sayT = 3.5; };
  const phone = () => ctx.phoneMusic?.audio && !ctx.phoneMusic.audio.paused;
  const closed = v => v && !v.t.two && v.t.kind !== 'bike';
  const speaker = () => {
    if (el) return true; const ac = ctx.audio?.context; if (!ac || !ctx.audio.output) return false;
    el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'none';
    filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.Q.value = .7; gain = ac.createGain(); gain.gain.value = 0;
    ac.createMediaElementSource(el).connect(filter).connect(gain).connect(ctx.audio.output); return true;
  };
  const tune = i => {
    if (i === playing || !speaker()) return; playing = i;
    if (i < 0) { el.pause(); el.removeAttribute('src'); el.load(); return; }      // silent: nothing is downloaded
    el.src = live(STATIONS[i]); el.play().catch(() => { playing = -1; });
  };
  const choose = i => { if (!mine) return; mine.radio = i; if (i != null) { ctx.phoneMusic?.stop(); phoneWas = false; ctx.audio?.start?.(); } say(i); said = i; tick = 1; };
  // N tapped: off, one station after another, off again. N held: time stops and the wheel of radios comes up
  const wheel = radioWheel(ctx, STATIONS, choose); let held = null;
  const drop = () => { clearTimeout(held); held = null; };
  addEventListener('keydown', e => {
    if (wheel.open && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); drop(); return wheel.close(false); }
    if (!mine || !closed(mine) || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    if (e.code === 'KeyN') { if (!e.repeat && !held) held = setTimeout(() => { held = null; if (mine) { card.hidden = true; wheel.show(mine.radio); } }, 230); return; }
    const step = { '-': -.1, '+': .1, '=': .1 }[e.key]; if (step && mine.radio != null && !phone()) ctx.phoneMusic?.setVolume(ctx.phoneMusic.audio.volume + step);
  }, true);
  addEventListener('keyup', e => {
    if (e.code !== 'KeyN') return;
    if (wheel.open) return wheel.close(true);
    if (held) { drop(); const next = mine?.radio == null ? 0 : mine.radio + 1; choose(next < STATIONS.length ? next : null); }
  });
  addEventListener('blur', () => { drop(); wheel.close(false); });
  return {
    closeWheel() { drop(); wheel.close(false); },
    get station() { return playing; }, get element() { return el; },
    update(dt) {
      if (sayT > 0 && (sayT -= dt) <= 0) card.hidden = true;
      const drive = ctx.traffic?.driving, v = drive?.v || null;
      if (v !== mine) { if (mine && !v && mine.radio != null) left = mine; if (v) { v.radio ??= null; if (v === left) left = null; } mine = v; tick = 1; }
      if ((tick += dt) < .15) return; tick = 0;
      const here = mine && closed(mine) ? mine.radio : null;
      if (!mine) { said = null; if (sayT) { card.hidden = true; sayT = 0; } }
      else if (here !== said) { if (here != null || said != null) say(here); said = here; }
      // some of the cars going by have theirs on
      for (const c of ctx.traffic?.cars || []) if (c.radio === undefined && c !== mine && c.t.kind === 'car') c.radio = Math.random() < ON ? Math.random() * STATIONS.length | 0 : null;
      if (mine && mine.radio != null && phone() && !phoneWas) mine.radio = null;      // the phone was started: the car's gives way
      phoneWas = phone();
      let car = null, near = REACH + (playing >= 0 ? 4 : 0);
      if (mine && closed(mine) && mine.radio != null) car = mine;
      else if (!phone()) { const eye = ctx.camera.position; for (const c of [...ctx.traffic?.cars || [], ...left ? [left] : []]) { if (c.radio == null || c.burnt || c.hid || c === mine) continue; const d = Math.hypot(c.x - eye.x, c.z - eye.z); if (d < near) { near = d; car = c; } } }
      const inside = car && car === mine;
      if (mine && closed(mine) && drive.el) { if (label.parentNode !== drive.el) drive.el.insertBefore(label, drive.num); const text = mine.radio == null ? '📻 spenta · N' : `📻 ${STATIONS[mine.radio].name} · N`; if (label.textContent !== text) label.textContent = text; label.hidden = false; }
      else label.hidden = true;
      tune(car ? car.radio : -1); if (!gain || !car) return;
      const far = inside ? 0 : Math.min(1, near / REACH), open = !!car.door || car.missing, hurt = car.panels?.some(p => p > .3);
      const freq = inside ? 18000 : (open ? 3200 : hurt ? 1400 : 450) * (1 - .45 * far) * (Math.abs(car.v || 0) > 5 ? .85 : 1);
      const loud = (inside ? 1 : (1 - far) ** 2 * (open ? 1 : .8)) * (ctx.phoneMusic?.audio.volume ?? .7), t = ctx.audio.context.currentTime;
      filter.frequency.setTargetAtTime(Math.max(160, freq), t, .12); gain.gain.setTargetAtTime(loud, t, .12);
    },
  };
}
