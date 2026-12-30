// The N key and the wheel of radios also work on the phone's Radio, on foot and on open vehicles.
// Radios heard from vehicles: one's own (N turns it on and changes station; a parked car starts silent) and those of many
// of the cars going by, the nearest one or two at once. From inside it sounds clear; from outside it is muffled by the body
// of the car, less so with a door open or the windows gone, more so the farther off.
// Who gives way to whom (phone, venues, videos, menu) is decided in lib/audio-mix.js.
import { stationLogo } from './radio-logo.js';
import * as THREE from 'three';
import { STATIONS, live, rawVolume } from './radio-stations.js';
import { radioWheel } from './radio-wheel.js';
import { onBoard, streetVoices, SHARE_ON } from './audio-mix.js';
import { radioLevels, meter } from './radio-level.js';
import { volume as busVolume } from './audio-settings.js';
import { MODE } from './game-mode.js';

const REACH = 34, CLOSE = 6;      // metres one is heard from; full voice within a few
const NEARER = 8, RETRY = 20000;      // a voice leaves its car only for one this much nearer; a station that did not answer is left alone this long
const anyPanel = v => { const p = v.panels; if (!p) return false; for (let i = 0; i < p.length; i++) if (p[i] > .3) return true; return false; };
export function carRadio(ctx) {
  let mine = null, phoneWas = false, tick = 0, turn = 0;
  const kept = [];      // the cars the player left with the radio on: each goes on with its own, whatever happens in other cars
  // the voices: the first is also one's own car's
  const voices = [], failed = STATIONS.map(() => -RETRY);
  // what one is listening to, said for a moment at the top: on getting in and on every change
  const card = document.createElement('div'); card.id = 'car-radio-card'; card.hidden = true; card.setAttribute('role', 'status');
  card.style.cssText = 'position:fixed;left:50%;top:calc(84px + env(safe-area-inset-top));transform:translateX(-50%);z-index:6;padding:10px 20px;border-radius:14px;background:#141518e8;color:#fff;text-align:center;pointer-events:none;box-shadow:0 10px 34px #0007;white-space:nowrap';
  card.innerHTML = '<span style="display:flex;justify-content:center;align-items:center;height:48px;margin-bottom:4px;font-size:26px"></span><b style="display:block;font-size:19px"></b><small style="font-size:12.5px;color:#ffffffaa">N cambia · tieni premuto per la ruota</small>'; document.body.append(card);
  let said = null, sayT = 0;
  let footCard = false; const say = (i, foot = false) => { footCard = foot; const logo = card.firstChild; logo.hidden = i == null; logo.style.display = i == null ? 'none' : 'flex';
    card.querySelector('b').textContent = i == null ? '📻 Radio spenta' : STATIONS[i].name; if (i != null) stationLogo(logo, STATIONS[i], { w: 110, h: 48 }); card.hidden = false; sayT = 3.5; };
  const phone = () => ctx.phoneMusic?.audio && !ctx.phoneMusic.audio.paused;
  const closed = v => v && !v.t.two && v.t.kind !== 'bike';
  const voice = ac => {
    const el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'none';
    const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.Q.value = .7;
    const pan = ac.createStereoPanner(), gain = ac.createGain(); gain.gain.value = 0;
    const source = ac.createMediaElementSource(el), even = ac.createGain();      // (`even`: every station as loud as the others)
    source.connect(even).connect(filter).connect(pan).connect(gain).connect(ctx.audio.bus?.('radio') || ctx.audio.output);
    // a second speaker beside the mixer, for the stations that cannot go through it (lib/radio-stations.js, `raw`)
    const plain = new Audio(); plain.preload = 'none'; plain.volume = 0;
    for (const q of [el, plain]) q.addEventListener('playing', hush);
    return { el, plain, filter, pan, gain, even, meter: meter(ac, source), playing: -1, car: null, loudness: 0, mix: { pan: 0, gain: 0, freq: 0, dist: 0 } };
  };
  const speaker = () => {
    if (voices.length) return true; const ac = ctx.audio?.context; if (!ac || !ctx.audio.output) return false;
    voices.push(voice(ac), voice(ac));
    setInterval(() => {
      for (const v of voices) {
        const i = v.playing; if (i < 0) continue;
        if (STATIONS[i].raw) v.plain.volume = rawVolume(ctx, v.loudness * radioLevels.gain(i) * busVolume('radio'));
        else if (!v.el.paused) { radioLevels.feed(i, v.meter.read(), .1); v.even.gain.setTargetAtTime(radioLevels.gain(i), ac.currentTime, 1.5); }
      }
    }, 100); return true;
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
      src.connect(g).connect(ctx.audio.bus?.('radio') || ctx.audio.output); src.start(t, Math.random() * (buffer.duration - 3));
    });
  };
  const hush = () => {
    const h = hissing; if (!h) return; hissing = null; clearTimeout(h.timer);
    if (!h.src) return;
    const ac = ctx.audio.context, t = Math.max(ac.currentTime, h.since + .4);      // never cut shorter than a turn of the knob
    h.g.gain.setTargetAtTime(0, t, .05); h.src.stop(t + .3);
  };
  const tune = (v, i) => {
    if (i >= 0 && performance.now() - failed[i] < RETRY) i = -1;
    if (i === v.playing) return; v.playing = i;
    const to = i < 0 ? null : STATIONS[i].raw ? v.plain : v.el;
    for (const q of [v.el, v.plain]) if (q !== to && q.getAttribute('src')) { q.pause(); q.removeAttribute('src'); q.load(); }      // silent: nothing is downloaded
    if (!to) return; v.loudness = 0; v.plain.volume = 0; const t = ctx.audio.context.currentTime; v.even.gain.cancelScheduledValues(t); v.even.gain.setValueAtTime(radioLevels.gain(i), t); to.src = live(STATIONS[i]);
    to.play().catch(e => { if (e.name !== 'AbortError' && v.playing === i) { failed[i] = performance.now(); v.playing = -1; } });
  };
  // the station that was last selected, to come back to: a car's own (`mine.lastRadio`), else the player's. After the dial
  // has gone round past the last one, it starts again from the first.
  let lastPicked = null, rewound = false;
  const selected = cab => rewound ? 0 : (cab ? mine?.lastRadio ?? lastPicked : null) ?? ctx.phoneMusic?.station ?? 0;
  const picked = i => { if (i == null) return; lastPicked = i; rewound = false; };
  const choose = i => { if (!mine) return; if (i != null) { failed[i] = -RETRY; mine.lastRadio = i; picked(i); } const changed = i !== mine.radio; mine.radio = i; if (i != null) { ctx.phoneMusic?.stop(); phoneWas = false; ctx.audio?.start?.(); } say(i); said = i; tick = 1; if (i == null) hush(); else if (changed && closed(mine)) fuzz(); };
  // N tapped: off, one station after another, off again. N held: time stops and the wheel of radios comes up
  // Away from a closed cab the same key works the phone's own radio, heard in the earphones
  const inCab = () => !!(mine && closed(mine)), tuned = () => ctx.phoneMusic?.radio ? ctx.phoneMusic.station : null;
  const choosePhone = i => { const P = ctx.phoneMusic; if (!P) return; if (i == null) { if (P.radio) P.stop(); return say(i, true); } picked(i); if (i !== tuned()) { ctx.audio?.start?.(); P.playRadio(i); } say(i, true); };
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
    if (held) { drop(); const cab = inCab(), now = cab ? mine.radio : tuned(), next = now == null ? selected(cab) : now + 1, on = next < STATIONS.length;      // off: on again where it was
      (cab ? choose : choosePhone)(on ? next : null); if (!on) rewound = true; }
  });
  addEventListener('blur', () => { drop(); wheel.close(false); });
  // Cars near one another are not on the same station: each takes the one least heard around it (three of them, so any
  // three neighbours differ)
  const heard = STATIONS.map(() => 0);
  const stationFor = c => {
    for (let i = 0; i < heard.length; i++) heard[i] = Math.random() * .5;      // (ties are drawn lots for)
    const cars = ctx.traffic.cars;
    for (let i = 0; i < cars.length; i++) { const o = cars[i]; if (o === c || o.radio == null) continue; const d = Math.hypot(o.x - c.x, o.z - c.z); if (d < REACH * 2) heard[o.radio] += 1 / (1 + d / REACH); }
    let best = 0; for (let i = 1; i < heard.length; i++) if (heard[i] < heard[best]) best = i; return best;
  };
  // A car one can hear: its radio on, whole, and near enough
  const distance = (c, eye) => c.radio == null || c.burnt || c.hid || c === mine ? Infinity : Math.hypot(c.x - eye.x, c.z - eye.z);
  const taken = (c, v) => { for (let i = 0; i < voices.length; i++) { const o = voices[i]; if (o !== v && o.car && (o.car === c || !kept.includes(c) && o.car.radio === c.radio)) return true; } return false; };      // (one station twice would only echo)
  // the lower, the sooner it gets a voice: by distance, one's own cars before the passing ones
  const rank = (c, eye) => { const d = distance(c, eye); return d > REACH + 4 ? Infinity : kept.includes(c) ? d - 100 : d; };
  // Which car each voice is on: it stays there while that one can be heard, unless another is much nearer
  const assign = (v, eye, onlyKept) => {
    let held = v.car ? rank(v.car, eye) : Infinity; if (held === Infinity || taken(v.car, v) || onlyKept && !kept.includes(v.car)) { v.car = null; held = Infinity; }
    let best = null, near = v.car ? held - NEARER : REACH;
    if (!onlyKept) {
      const cars = ctx.traffic?.cars, dropped = ctx.traffic?.dropped;
      if (cars) for (let i = 0; i < cars.length; i++) { const c = cars[i], d = rank(c, eye); if (d < near && !taken(c, v)) { near = d; best = c; } }
      if (dropped) for (let i = 0; i < dropped.length; i++) { const c = dropped[i], d = rank(c, eye); if (d < near && !taken(c, v)) { near = d; best = c; } }
    }
    for (let i = 0; i < kept.length; i++) { const c = kept[i], d = rank(c, eye); if (d < near && distance(c, eye) < REACH && !taken(c, v)) { near = d; best = c; } }
    if (best) v.car = best;
  };
  // Where it comes from: outside, one voice (mono) on the side the car is on, a little duller from behind
  const look = new THREE.Vector3(), silent = { pan: 0, gain: 0, freq: 0, dist: 0 };
  const sound = (v, inside, share) => {
    const car = v.car; tune(v, car ? car.radio : -1); if (!car) return;
    let side = 0, behind = 0, d = 0;
    if (!inside) {
      const eye = ctx.camera.position, dx = car.x - eye.x, dz = car.z - eye.z; d = Math.hypot(dx, dz); ctx.camera.getWorldDirection(look); const l = Math.hypot(look.x, look.z) || 1;
      if (d > .1) { side = (dz * look.x - dx * look.z) / (l * d); behind = Math.max(0, -(dx * look.x + dz * look.z) / (l * d)); }
      side *= .9 * Math.min(1, d / 2);      // right on top of it, it is all round
    }
    const far = Math.min(1, d / REACH), open = !!car.door || car.missing, hurt = anyPanel(car);
    const freq = inside ? 18000 : (open ? 3600 : hurt ? 1800 : 750) * (1 - .45 * far) * (1 - .25 * behind) * (Math.abs(car.v || 0) > 5 ? .85 : 1);
    const near = inside ? 1 : (1 - far) / (1 + (d / CLOSE) ** 2) * (open ? 2.2 : 1.8) * (1 - .2 * behind);
    const loud = Math.min(1, near) * share * (ctx.phoneMusic?.volume ?? .7), t = ctx.audio.context.currentTime;
    v.filter.channelCountMode = inside ? 'max' : 'explicit'; if (!inside) v.filter.channelCount = 1;
    v.mix.pan = side; v.mix.gain = loud; v.mix.freq = freq; v.mix.dist = d; v.loudness = inside ? loud : loud * .6;      // (no muffling for a `raw` station: fainter instead)
    v.filter.frequency.setTargetAtTime(Math.max(160, freq), t, .08); v.pan.pan.setTargetAtTime(side, t, .06); v.gain.gain.setTargetAtTime(loud, t, .08);
  };
  // getting into a car with its radio on: the phone's gives way
  const board = () => {
    const P = ctx.phoneMusic, playing = phone() ? (P.radio ? 'radio' : 'music') : null, then = onBoard(playing, closed(mine) && mine.radio != null);
    if (then === 'stop') P.stop(); else if (then === 'pause') P.toggle();
    phoneWas = phone();
  };
  function explain() {
    const touch = matchMedia('(pointer: coarse)').matches;
    return ctx.tutorial?.show({
      id: 'radio',
      title: 'Radio',
      text: touch ? 'Apri l’app Radio del telefono per scegliere la stazione o regolare il volume.' : 'Premi N per accendere la radio o cambiare stazione. Tieni premuto N per aprire la ruota delle radio. Puoi regolare il volume con + e −.',
    });
  }
  return {
    get mix() { return voices[0]?.mix ?? silent; },
    closeWheel() { drop(); wheel.close(false); },
    explain,
    // music, if there is none: the cab's own radio in a closed car, the phone's in the earphones on anything open
    play() {
      const v = ctx.traffic?.driving?.v; if (phone() || v && closed(v) && v.radio != null) return;
      if (v && closed(v)) { mine = v; choose(selected(true)); } else choosePhone(selected(false));
    },
    get station() { return voices[0]?.playing ?? -1; }, get element() { const v = voices[0]; return !v ? null : STATIONS[v.playing]?.raw ? v.plain : v.el; },
    get voices() { return voices; },
    get own() { return mine && closed(mine) ? mine.radio ?? null : null; },      // the station of one's own car (lib/on-air.js)
    get cab() { return !!(mine && closed(mine)); },
    update(dt) {
      if (sayT > 0 && (sayT -= dt) <= 0) card.hidden = true;
      const drive = ctx.traffic?.driving, v = drive?.v || null;
      if (v !== mine) { if (mine && mine.radio != null && !mine.t.two && !kept.includes(mine)) { kept.push(mine); mine.keptRadio = true; } if (v) { v.radio ??= null; const k = kept.indexOf(v); if (k >= 0) kept.splice(k, 1); v.keptRadio = false; } mine = v; tick = 1; if (v) board(); if (v?.t?.n === 'scooter' && ctx.driver === drive.api) {
        const guide = MODE.name === 'storia' && ctx.tutorial?.show({
          id: 'guida-scooter', title: 'Guidare lo scooter',
          text: ctx.touch ? 'Usa il joystick per accelerare, frenare e sterzare. Tocca Freno per frenare, Visuale per cambiare visuale e Scendi per lasciare lo scooter.' : 'Premi W per accelerare, S per frenare e fare retromarcia, A e D per sterzare. Spazio aziona il freno posteriore, V cambia visuale, H suona il clacson ed E ti fa scendere.',
        });
        const radio = explain();
        if (guide || radio) return;
      } }
      if ((tick += dt) < .07) return; tick = 0;      // often enough for the side to follow a turn of the head
      const here = mine && closed(mine) ? mine.radio : null;
      if (!mine) { said = null; if (sayT && !footCard) { card.hidden = true; sayT = 0; } }
      else if (here !== said) { if (here != null || said != null) say(here); said = here; }
      // many of the cars going by have theirs on
      const cars = ctx.traffic?.cars; if (cars) for (let i = 0; i < cars.length; i++) { const c = cars[i]; if (c.radio === undefined && c !== mine && c.t.kind === 'car') c.radio = Math.random() < SHARE_ON ? stationFor(c) : null; }
      // they move: those too far off to be heard are retuned as their neighbours change, one now and then
      turn = (turn + 1) % ((cars ? cars.length : 0) || 1); const o = cars ? cars[turn] : undefined;
      if (o && o !== mine && !o.keptRadio && o.radio != null && Math.hypot(o.x - ctx.camera.position.x, o.z - ctx.camera.position.z) > REACH + 6) o.radio = stationFor(o);
      if (mine && mine.radio != null && phone() && !phoneWas) mine.radio = null;      // the phone was started: the car's gives way
      phoneWas = phone();
      if (!speaker()) return;
      const M = ctx.audioMix?.now(), own = !!(mine && closed(mine) && mine.radio != null);
      const eye = ctx.camera.position;
      for (let i = kept.length - 1; i >= 0; i--) if (kept[i].burnt || kept[i].radio == null) kept.splice(i, 1);
      if (own) {      // one's own, and beside it a car left playing, if one is near
        voices[0].car = mine; sound(voices[0], true, M?.cab ?? 1);
        const q = voices[1]; if (q.car === mine) q.car = null; assign(q, eye, true); sound(q, false, M?.kept ?? 1); return;
      }
      const share = M?.street ?? 1, theirs = M?.kept ?? 1, n = share > 0 || theirs > 0 && kept.length ? streetVoices(ctx.quality ?? 2) : 0;
      for (let i = 0; i < voices.length; i++) { const q = voices[i]; if (i >= n || q.car === mine) q.car = null; if (i < n) assign(q, eye); }
      // the nearer of the two stands in front of the other
      const a = voices[0], b = voices[1], first = !b.car || a.car && distance(a.car, eye) <= distance(b.car, eye);
      sound(a, false, (kept.includes(a.car) ? theirs : share) * (first ? 1 : .6)); sound(b, false, (kept.includes(b.car) ? theirs : share) * (first ? .6 : 1));
    },
  };
}
