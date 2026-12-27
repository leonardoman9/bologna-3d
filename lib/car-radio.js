// The N key and the wheel of radios also work on the phone's Radio, on foot and on open vehicles.
// Radios heard from vehicles: one's own (N turns it on and changes station; a parked car starts silent) and those of some
// of the cars going by. From inside it sounds clear; from outside it is muffled by the body of the car, less so with a
// door open or the windows gone, more so the farther off. One speaker: only the radio that matters most is fetched.
// It never sounds together with the phone (Musica or Radio): whichever is started last wins.
import * as THREE from 'three';
import { STATIONS, live, rawVolume } from './radio-stations.js';
import { radioWheel } from './radio-wheel.js';

const REACH = 28, CLOSE = 4, ON = .5;      // metres one is heard from; full voice within a few; the share of passing cars that have theirs on
export function carRadio(ctx) {
  let el = null, plain = null, loudness = 0, filter = null, pan = null, gain = null, playing = -1, mine = null, left = null, phoneWas = false, tick = 0, turn = 0;
  // what one is listening to, said for a moment at the top: on getting in and on every change
  const card = document.createElement('div'); card.id = 'car-radio-card'; card.hidden = true; card.setAttribute('role', 'status');
  card.style.cssText = 'position:fixed;left:50%;top:calc(84px + env(safe-area-inset-top));transform:translateX(-50%);z-index:6;padding:10px 20px;border-radius:14px;background:#141518e8;color:#fff;text-align:center;pointer-events:none;box-shadow:0 10px 34px #0007;white-space:nowrap';
  card.innerHTML = '<b style="display:block;font-size:19px"></b><small style="font-size:12.5px;color:#ffffffaa">N cambia · tieni premuto per la ruota</small>'; document.body.append(card);
  let said = null, sayT = 0;
  let footCard = false; const say = (i, foot = false) => { footCard = foot; card.firstChild.textContent = i == null ? '📻 Radio spenta' : `📻 ${STATIONS[i].name}`; card.hidden = false; sayT = 3.5; };
  const phone = () => ctx.phoneMusic?.audio && !ctx.phoneMusic.audio.paused;
  const closed = v => v && !v.t.two && v.t.kind !== 'bike';
  const speaker = () => {
    if (el) return true; const ac = ctx.audio?.context; if (!ac || !ctx.audio.output) return false;
    el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'none';
    filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.Q.value = .7; el.addEventListener('playing', hush); pan = ac.createStereoPanner(); gain = ac.createGain(); gain.gain.value = 0;
    ac.createMediaElementSource(el).connect(filter).connect(pan).connect(gain).connect(ctx.audio.output);
    // a second speaker beside the mixer, for the stations that cannot go through it (lib/radio-stations.js, `raw`)
    plain = new Audio(); plain.preload = 'none'; plain.volume = 0; plain.addEventListener('playing', hush);
    setInterval(() => { if (playing >= 0 && STATIONS[playing].raw) plain.volume = rawVolume(ctx, loudness); }, 100); return true;
  };
  // Turning the dial: hiss with a whistle sweeping through it, held until the new station is heard (2.5 s at most)
  let hiss = null, hissing = null;
  // a real FM set swept from one end of the dial to the other (sounds/CREDITS.txt): each turn of the knob plays a different stretch of it
  const recording = ac => hiss ||= fetch('sounds/radio-static.mp3').then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).catch(() => { hiss = null; return null; });
  const fuzz = () => {
    const ac = ctx.audio?.context; if (!ac || !ctx.audio.output || !speaker()) return;
    hush();
    const h = hissing = { src: null, g: null, since: ac.currentTime, timer: setTimeout(hush, 2500) };
    recording(ac).then(buffer => {
      if (!buffer || hissing !== h) return;
      const t = ac.currentTime, src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = buffer; src.loop = true; h.src = src; h.g = g; h.since = t;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.55 * (ctx.phoneMusic?.volume ?? .7), t + .03);
      src.connect(g).connect(ctx.audio.output); src.start(t, Math.random() * (buffer.duration - 3));
    });
  };
  const hush = () => {
    const h = hissing; if (!h) return; hissing = null; clearTimeout(h.timer);
    if (!h.src) return;
    const ac = ctx.audio.context, t = Math.max(ac.currentTime, h.since + .4);      // never cut shorter than a turn of the knob
    h.g.gain.setTargetAtTime(0, t, .05); h.src.stop(t + .3);
  };
  const tune = i => {
    if (i === playing || !speaker()) return; playing = i;
    const to = i < 0 ? null : STATIONS[i].raw ? plain : el;
    for (const q of [el, plain]) if (q !== to && q.getAttribute('src')) { q.pause(); q.removeAttribute('src'); q.load(); }      // silent: nothing is downloaded
    if (!to) return; loudness = 0; plain.volume = 0; to.src = live(STATIONS[i]); to.play().catch(() => { playing = -1; });
  };
  const choose = i => { if (!mine) return; const changed = i !== mine.radio; mine.radio = i; if (i != null) { ctx.phoneMusic?.stop(); phoneWas = false; ctx.audio?.start?.(); } say(i); said = i; tick = 1; if (i == null) hush(); else if (changed && closed(mine)) fuzz(); };
  // N tapped: off, one station after another, off again. N held: time stops and the wheel of radios comes up
  // Away from a closed cab the same key works the phone's own radio, heard in the earphones
  const inCab = () => !!(mine && closed(mine)), tuned = () => ctx.phoneMusic?.radio ? ctx.phoneMusic.station : null;
  const choosePhone = i => { const P = ctx.phoneMusic; if (!P) return; if (i == null) { if (P.radio) P.stop(); } else if (i !== tuned()) { ctx.audio?.start?.(); P.playRadio(i); } say(i, true); };
  let onPhone = false; const wheel = radioWheel(ctx, STATIONS, i => (onPhone ? choosePhone : choose)(i)); let held = null;
  const drop = () => { clearTimeout(held); held = null; };
  addEventListener('keydown', e => {
    if (wheel.open && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); drop(); return wheel.close(false); }
    if (e.ctrlKey || e.metaKey || e.altKey || e.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    if (e.code === 'KeyN') { if (ctx.mode !== 'fly' && !ctx.paused && !e.repeat && !held) held = setTimeout(() => { held = null; onPhone = !inCab(); card.hidden = true; wheel.show(onPhone ? tuned() : mine.radio); }, 230); return; }
    if (!inCab()) return;      // the phone's volume keys are its own (lib/phone-music-ui.js)
    const step = { '-': -.1, '+': .1, '=': .1 }[e.key]; if (step && mine.radio != null && !phone()) ctx.phoneMusic?.setVolume(ctx.phoneMusic.volume + step);
  }, true);
  addEventListener('keyup', e => {
    if (e.code !== 'KeyN') return;
    if (wheel.open) return wheel.close(true);
    if (held) { drop(); const cab = inCab(), now = cab ? mine.radio : tuned(), next = now == null ? 0 : now + 1; (cab ? choose : choosePhone)(next < STATIONS.length ? next : null); }
  });
  addEventListener('blur', () => { drop(); wheel.close(false); });
  // Cars near one another are not on the same station: each takes the one least heard around it (three of them, so any
  // three neighbours differ)
  const stationFor = c => {
    const heard = STATIONS.map(() => Math.random() * .5);      // (ties are drawn lots for)
    for (const o of ctx.traffic.cars) if (o !== c && o.radio != null && Math.hypot(o.x - c.x, o.z - c.z) < REACH * 2) heard[o.radio] += 1 / (1 + Math.hypot(o.x - c.x, o.z - c.z) / REACH);
    return heard.indexOf(Math.min(...heard));
  };
  // Where it comes from: outside, one voice (mono) on the side the car is on, a little duller from behind
  const look = new THREE.Vector3(); let mix = { pan: 0, gain: 0, freq: 0, dist: 0 };
  return {
    get mix() { return mix; },
    closeWheel() { drop(); wheel.close(false); },
    get station() { return playing; }, get element() { return STATIONS[playing]?.raw ? plain : el; },
    get own() { return mine && closed(mine) ? mine.radio ?? null : null; },      // the station of one's own car (lib/on-air.js)
    get cab() { return !!(mine && closed(mine)); },
    update(dt) {
      if (sayT > 0 && (sayT -= dt) <= 0) card.hidden = true;
      const drive = ctx.traffic?.driving, v = drive?.v || null;
      if (v !== mine) { if (mine && !v && mine.radio != null) left = mine; if (v) { v.radio ??= null; if (v === left) left = null; } mine = v; tick = 1; }
      if ((tick += dt) < .07) return; tick = 0;      // often enough for the side to follow a turn of the head
      const here = mine && closed(mine) ? mine.radio : null;
      if (!mine) { said = null; if (sayT && !footCard) { card.hidden = true; sayT = 0; } }
      else if (here !== said) { if (here != null || said != null) say(here); said = here; }
      // some of the cars going by have theirs on
      for (const c of ctx.traffic?.cars || []) if (c.radio === undefined && c !== mine && c.t.kind === 'car') c.radio = Math.random() < ON ? stationFor(c) : null;
      // they move: those too far off to be heard are retuned as their neighbours change, one now and then
      const cars = ctx.traffic?.cars || [], o = cars[turn = (turn + 1) % (cars.length || 1)];
      if (o && o !== mine && o.radio != null && Math.hypot(o.x - ctx.camera.position.x, o.z - ctx.camera.position.z) > REACH + 6) o.radio = stationFor(o);
      if (mine && mine.radio != null && phone() && !phoneWas) mine.radio = null;      // the phone was started: the car's gives way
      phoneWas = phone();
      let car = null, near = REACH + (playing >= 0 ? 4 : 0);
      if (mine && closed(mine) && mine.radio != null) car = mine;
      else if (!phone()) { const eye = ctx.camera.position; for (const c of [...ctx.traffic?.cars || [], ...left ? [left] : []]) { if (c.radio == null || c.burnt || c.hid || c === mine) continue; const d = Math.hypot(c.x - eye.x, c.z - eye.z); if (d < near) { near = d; car = c; } } }
      const inside = car && car === mine;
      tune(car ? car.radio : -1); if (!gain || !car) return;
      let side = 0, behind = 0, d = 0;
      if (!inside) {
        const eye = ctx.camera.position, dx = car.x - eye.x, dz = car.z - eye.z; d = Math.hypot(dx, dz); ctx.camera.getWorldDirection(look); const l = Math.hypot(look.x, look.z) || 1;
        if (d > .1) { side = (dz * look.x - dx * look.z) / (l * d); behind = Math.max(0, -(dx * look.x + dz * look.z) / (l * d)); }
        side *= .9 * Math.min(1, d / 2);      // right on top of it, it is all round
      }
      const far = Math.min(1, d / REACH), open = !!car.door || car.missing, hurt = car.panels?.some(p => p > .3);
      const freq = inside ? 18000 : (open ? 3200 : hurt ? 1400 : 500) * (1 - .45 * far) * (1 - .25 * behind) * (Math.abs(car.v || 0) > 5 ? .85 : 1);
      const near1 = inside ? 1 : (1 - far) / (1 + (d / CLOSE) ** 2) * (open ? 1.6 : 1.3) * (1 - .2 * behind);
      const loud = Math.min(1, near1) * (ctx.phoneMusic?.volume ?? .7), t = ctx.audio.context.currentTime;
      filter.channelCountMode = inside ? 'max' : 'explicit'; if (!inside) filter.channelCount = 1;
      mix = { pan: side, gain: loud, freq, dist: d }; loudness = inside ? loud : loud * .6;      // (no muffling for a `raw` station: fainter instead)
      filter.frequency.setTargetAtTime(Math.max(160, freq), t, .08); pan.pan.setTargetAtTime(side, t, .06); gain.gain.setTargetAtTime(loud, t, .08);
    },
  };
}
