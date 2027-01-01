import * as THREE from 'three';
import { PRESETS, DURATION, nextWeather, windUniform } from '../lib/weather-state.js';
import { surf, patchWeather, Roofs } from '../lib/weather-surface.js';
import { makeFall } from '../lib/weather-fall.js';
import { makeWeatherAudio } from '../lib/weather-audio.js';
import { makeUmbrellas } from '../lib/weather-umbrellas.js';
import { MODE, saveKey } from '../lib/game-mode.js';
// The weather: the chosen state (or a slow automatic cycle) is approached gradually; everything else follows from
// a handful of numbers. Other layers read ctx.weather (rain, wet, grip, covered) and ctx.weatherCrowd.
const KEYS = ['cover', 'over', 'dark', 'fog', 'rain', 'snow', 'wind', 'storm', 'far'];
const { clamp, smoothstep } = THREE.MathUtils;
const KEY = saveKey('bologna-weather');

export async function add(ctx) {
  patchWeather();                                       // sky.js has done it already; harmless twice
  const { scene, camera, movers } = ctx, sky = ctx.skyU;
  const roofs = new Roofs(ctx), fall = makeFall(ctx), audio = makeWeatherAudio(ctx), brollies = makeUmbrellas(ctx);
  const cur = { ...PRESETS.clear };
  let mode = 'auto', state = 'clear', hold = 150 + Math.random() * 100, quick = false, markedWeather = state;
  const markWeather = name => { if (PRESETS[name] && name !== markedWeather) { markedWeather = name; ctx.perf?.mark?.('weather', { name }); } };
  let wet = 0, puddle = 0, snowCover = 0, flash = 0, nextStrike = 6, strikeT = -1, time = 0, slow = 0, covered = false, lit = '';
  const near = [], grey = new THREE.Color(), DAY = new THREE.Color('#aeb6c0'), DAYZ = new THREE.Color('#77838f'), NIGHT = new THREE.Color('#2c2a31'), NIGHTZ = new THREE.Color('#14161f'),
    STORM = new THREE.Color('#4c5561'), WHITE = new THREE.Color('#cfd4da'), tmp = new THREE.Color(),
    FOG_DAY = new THREE.Color('#bdbbb6'), FOG_NIGHT = new THREE.Color('#121419'), mist = new THREE.Color();
  const DAMP = .42;      // how wet a thick fog leaves the stones: darker than the milky sky, no puddles
  let inside = 0;      // 0..1: in a room, a hall, a shop or under ground, where the weather's fog does not reach
  const zen = new THREE.Color(), hor = new THREE.Color();

  const api = ctx.weather = {
    presets: PRESETS, get mode() { return mode; }, get state() { return state; }, get rain() { return cur.rain * smoothstep(cur.over, .4, .9); }, get snow() { return cur.snow * smoothstep(cur.over, .4, .9); },
    get wet() { return wet; }, get snowCover() { return snowCover; }, get inside() { return inside; }, grip: 1, now: cur, roofs, fall, audio, brollies,
    covered: (x, z) => roofs.at(x, z) > 1.5,
    // name: a preset or 'auto'. instant: jump there, wet ground and lying snow included (tests, saved choice)
    set(name, instant = false) {
      if (name === 'auto') { mode = 'auto'; hold = instant ? 180 : 20; } else if (PRESETS[name]) { mode = state = name; quick = true; markWeather(name); } else return;
      try { localStorage.setItem(KEY, mode); } catch {}
      if (instant) { Object.assign(cur, PRESETS[state]); wet = puddle = cur.rain ? 1 : cur.snow ? .3 : 0; if (cur.fog > .5 && !cur.rain) wet = DAMP; snowCover = cur.snow; }
      paintUi();
    },
  };

  // ---- sky and light: called by sky.js at the end of every setTime
  ctx.weatherLight = (sun, hemi) => {
    const dim = Math.max(cur.over * .93, cur.fog * .85, Math.max(0, cur.cover) * .5);
    sun.intensity *= 1 - dim;
    const night = ctx.uniforms.uNight.value;
    hemi.color.lerp(tmp.copy(WHITE).multiplyScalar(1 - .5 * night), cur.over * .6);
    hemi.intensity *= (1 + .22 * cur.over * (1 - night)) * (1 - .42 * cur.dark);
    hemi.intensity += 1.1 * snowCover * night + flash * 5.5;
    if (flash > .01) hemi.color.lerp(tmp.set('#dfe6ff'), Math.min(1, flash));
  };

  // ---- menu and phone
  const menu = MODE.tools ? document.getElementById('menu-settings') : null, slot = menu?.querySelector('#settings-weather-slot'), before = menu?.querySelector('#menu-go-section');
  let field = null, chip = null;
  if (menu) {
    const st = document.createElement('style');
    st.textContent = '#menu-weather{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}#menu-weather button{background:#ead9c1;min-height:34px;padding:0 10px}#menu-weather button:hover{background:#dfc9aa}#menu-weather button[aria-pressed=true]{background:var(--brick);color:#fff8ee}#menu-weather button[data-now]{outline:2px solid var(--brick);outline-offset:-2px}';
    document.head.append(st);
    field = document.createElement('div'); field.className = 'menu-field';
    field.innerHTML = `<span>Meteo</span><div id="menu-weather" role="group" aria-label="Meteo"><button data-w="auto">Auto</button>${Object.entries(PRESETS).map(([k, p]) => `<button data-w="${k}" title="${p.label}">${p.icon} ${p.label}</button>`).join('')}</div>`;
    if (slot) slot.append(field); else menu?.append(field);
    field.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) { e.stopPropagation(); api.set(b.dataset.w); } });
  }
  function paintUi() {
    field?.querySelectorAll('[data-w]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.w === mode)); b.toggleAttribute('data-now', mode === 'auto' && b.dataset.w === state); });
    chip ||= (() => { const c = document.getElementById('phone-clock'); if (!c) return null; const s = document.createElement('span'); s.id = 'phone-weather'; s.style.marginRight = 'auto'; c.after(s); return s; })();
    if (chip) chip.textContent = `${PRESETS[state].icon} ${PRESETS[state].label}`;
  }
  { let saved = null, url = null; try { if (MODE.tools) { saved = localStorage.getItem(KEY); url = new URLSearchParams(location.search).get('weather'); } } catch {}
    if (url) api.set(url, true); else if (saved && saved !== 'auto') api.set(saved, true); else paintUi(); }

  function cycle(dt) {
    if (mode !== 'auto' || (hold -= dt) > 0) return;
    const pick = nextWeather(state, ctx.time);
    state = pick; quick = false; const [a, b] = DURATION[pick]; hold = a + Math.random() * (b - a); markWeather(pick); paintUi();
  }
  // every number moves towards the target at a steady pace; a choice from the menu arrives sooner than the cycle
  function approach(dt) {
    const T = PRESETS[state], span = quick ? 9 : 55; let moving = false;
    for (const k of KEYS) {
      const step = (k === 'far' ? 0 : dt / span), d = T[k] - cur[k]; if (!d) continue; moving = true;
      if (k === 'far') cur.far *= Math.exp(clamp(Math.log(T.far / cur.far), -dt * 3.3 / span, dt * 3.3 / span)); else cur[k] += clamp(d, -step, step);
      if (Math.abs(T[k] - cur[k]) < 1e-4) cur[k] = T[k];
    }
    return moving;
  }
  // rain under a car roof, a bus roof: keep the drops out of the vehicle that carries the player
  function vehicle() {
    const s = fall.shared.uVehS.value; s.z = 0; if (!ctx.driver) return null;
    const P = camera.position; let best = null;
    for (const m of movers.near(P.x, P.z, 9, near)) { if (m.kind !== 'car' && m.kind !== 'bus' && m.kind !== 'tram') continue;
      const dx = P.x - m.x, dz = P.z - m.z, c = Math.cos(m.yaw), n = Math.sin(m.yaw); if (Math.abs(dx * c - dz * n) < m.hw + .2 && Math.abs(dx * n + dz * c) < m.hl + .3) { best = m; break; } }
    if (!best) return null;
    fall.shared.uVeh.value.set(best.x, best.z, Math.cos(best.yaw), Math.sin(best.yaw)); s.set(best.hw + .1, best.hl + .1, best.kind === 'car' ? 2.1 : 3.4, 0); return best;
  }

  // inside a bus or a tram (aboard, or at its wheel seen from the seat) its floor, seats and people stay dry
  let boxed = false;
  function saloon() {
    const T = ctx.transit, v = T?.riding || (T?.driving?.first ? T.driving : null);
    if (!v && !boxed) return; surf.boxL.fill(0); boxed = !!v; if (!v) return;
    for (let i = 0; i < v.sec.length && i < 6; i++) { const e = v.sec[i];      // a metre longer: the bellows between two sections
      surf.box[i * 4] = e.x; surf.box[i * 4 + 1] = e.z; surf.box[i * 4 + 2] = Math.cos(e.yaw); surf.box[i * 4 + 3] = Math.sin(e.yaw); surf.boxL[i * 2] = e.m.hw + .05; surf.boxL[i * 2 + 1] = e.m.hl + 1; }
  }

  const off = new THREE.Vector3(), soff = new THREE.Vector3(), fwd = new THREE.Vector3(), Wx = .72, Wz = .69;   // the wind blows towards the south-east
  return (dt, now) => {
    time += dt; cycle(dt); const moving = approach(dt);
    const P = camera.position, walk = ctx.mode === 'walk', high = walk ? Math.max(0, ctx.player.lift || 0) : P.y;
    const indoor = !!ctx.indoor, rain = indoor ? 0 : api.rain, snow = indoor ? 0 : api.snow;      // inside a hall nothing falls or lies
    // ---- the ground gets wet quickly and dries slowly; snow lies and melts
    const damp = cur.fog > .5 && wet < DAMP && (ctx.gfx?.values.wet ?? 2) > 0;      // a thick fog leaves the stones damp, no puddles
    wet = clamp(wet + (rain > .02 ? dt * (.012 + rain * .05) : damp ? dt * .006 : -dt / 170 * (1 - cur.over * .5)), 0, 1);
    puddle = clamp(puddle + (rain > .02 ? dt * rain * .022 : -dt / 300), 0, 1);
    snowCover = clamp(snowCover + (snow > .05 ? dt * snow / 70 : -dt / 90 * (1 + rain * 3)), 0, 1);
    if (snow <= .05 && snowCover > .05) wet = Math.max(wet, Math.min(.8, snowCover * 1.5));      // meltwater
    api.grip = 1 - .14 * wet - .16 * snowCover;
    ctx.weatherCrowd = 1 - .32 * rain - .22 * snow - .1 * cur.fog;

    // ---- lightning, and its thunder
    flash = Math.max(0, flash - dt * 4.5);
    if (cur.storm > .5 && rain > .4) {
      if ((nextStrike -= dt) <= 0) {
        nextStrike = 5 + Math.random() * 13; const dist = 250 + Math.random() ** 2 * 2600; camera.getWorldDirection(fwd);
        const a = Math.atan2(fwd.z, fwd.x) + (Math.random() - .5) * 2.6, x = P.x + Math.cos(a) * dist, z = P.z + Math.sin(a) * dist;
        fall.strike(x, z, P.x, P.z); strikeT = 0; api.strikes = (api.strikes || 0) + 1; audio.thunder(dist, covered);
      }
    }
    if (strikeT >= 0) {
      strikeT += dt; const on = strikeT < .09 || (strikeT > .15 && strikeT < .26); if (on) flash = Math.max(flash, strikeT < .09 ? 1 : .65);
      fall.bolt.visible = on; if (strikeT > .3) { strikeT = -1; fall.bolt.visible = false; }
    }

    // ---- sky, fog, light
    const night = ctx.uniforms.uNight.value, gloom = cur.over;
    if (sky) {
      sky.wxCover.value = cur.cover; sky.wxOver.value = gloom; sky.wxFog.value = cur.fog; sky.wxFlash.value = flash;
      grey.copy(DAY).lerp(STORM, cur.dark).lerp(WHITE, snow * .5); sky.wxHor.value.copy(grey).lerp(NIGHT, night);
      sky.wxZen.value.copy(DAYZ).lerp(STORM, cur.dark).multiplyScalar(1 - .25 * cur.dark).lerp(NIGHTZ, night);
      const shut = smoothstep(cur.fog, .45, .95) * night; sky.wxHor.value.lerp(FOG_NIGHT, shut); sky.wxZen.value.lerp(FOG_NIGHT, shut);
      if (scene.fog) {
        const k = Math.max(gloom * .9, cur.fog);
        // a thick fog has its own colour: a light warm grey by day, taking some of the sunrise or sunset,
        // and a dark cold blue at night, when the only warmth is round the lamps (lib/mist-halos.js)
        tmp.copy(sky.wxHor.value); if (cur.fog > .45) tmp.lerp(mist.copy(FOG_DAY).lerp(sky.hor.value, .35 * (sky.low.value || 0)).lerp(FOG_NIGHT, night), smoothstep(cur.fog, .45, .95));
        scene.fog.color.lerp(tmp, k); scene.fog.color.r += flash * .25; scene.fog.color.g += flash * .27; scene.fog.color.b += flash * .34; sky.haze.value.copy(scene.fog.color);
        // the haze of a clear day is left as sky.js made it (view distance fog); weather only closes in when it is thicker
        inside = clamp(inside + (indoor || ctx.deep || walk && ctx.geo.indoors(P.x, P.z) ? dt : -dt) * 2.5, 0, 1);
        if (cur.far < 4990) { const w = clamp((5000 - cur.far) / 1400, 0, 1) * (1 - inside), up = walk ? 0 : P.y, far = cur.far + up * 6;
          if (far < scene.fog.far) { let nearW = (cur.far < 400 ? cur.far * (.02 + .01 * smoothstep(cur.far, 105, 400)) : cur.far < 800 ? cur.far * .03 : cur.far * .05) + up * .8;
            nearW += (-18 - nearW) * smoothstep(cur.fog, .45, .95) * night;      // at night the veil starts at one's feet: the far paving goes into the dark
            if (surf.boxL[0] > 0) nearW = Math.max(nearW, 14);      // aboard a bus or a tram: no haze between one's own seats
            scene.fog.far += (far - scene.fog.far) * w; scene.fog.near += (Math.min(nearW, scene.fog.far * .8) - scene.fog.near) * w; } }
      }
    }
    // reflections in the puddles: the sky as it looks now
    if (sky) { hor.copy(sky.hor.value).lerp(sky.wxHor.value, gloom); zen.copy(sky.zen.value).lerp(sky.wxZen.value, gloom); hor.toArray(surf.hor); zen.toArray(surf.zen); }
    const s = ctx.sunDir; if (s) { surf.sun[0] = s.x; surf.sun[1] = s.y; surf.sun[2] = s.z; surf.sun[3] = Math.max(0, 1 - gloom * 1.2) * (1 - night); }
    surf.a[3] = time % 1000; surf.b[0] = indoor || ctx.deep ? 0 : cur.fog > .5 && wet <= DAMP ? wet * (1 - .4 * night) : wet;      // at night a damp sheen would light the stones up again: less of it
    surf.b[1] = puddle; surf.b[2] = indoor || ctx.deep ? 0 : snowCover; surf.b[3] = rain; surf.c[3] = ctx.gfx?.values.wet ?? 2; saloon();
    // with the clock stopped nobody else refreshes the lights
    const key = moving || flash > 0 || lit !== 'done';
    if ((ctx.clock && (!ctx.clock.playing || ctx.clock.held)) && key) ctx.setTime(ctx.time);
    lit = moving || flash > 0 ? 'busy' : 'done';

    // ---- roofs around the viewer (only needed when something falls or lies)
    const needs = rain > 0 || snow > 0 || wet > 0 || snowCover > 0 || PRESETS[state].rain > 0 || PRESETS[state].snow > 0;
    if (needs) roofs.update(walk ? P.x : ctx.focus.x, walk ? P.z : ctx.focus.z, dt);

    // ---- what falls
    const q = ctx.quality ?? 2, wind = cur.wind, ground = walk ? Math.max(0, high) : 0;
    const car = vehicle();
    camera.getWorldDirection(fwd); const l = Math.hypot(fwd.x, fwd.z) || 1;
    // the volume sits a little ahead of the eye, where it is seen
    fall.shared.uC.value.set(P.x + fwd.x / l * 9, walk ? Math.max(9, P.y + 6) : Math.max(9, P.y - 4), P.z + fwd.z / l * 9);
    const light = fall.shared.uLight.value; light.copy(scene.fog.color).lerp(WHITE, .35 * (1 - night)).multiplyScalar(1.05); light.r += flash * .5; light.g += flash * .5; light.b += flash * .6;
    const alt = 1 - smoothstep(P.y, 90, 220);
    const pd = ctx.gfx?.particleScale?.() ?? 1;
    const show = (m, cap, amount) => { const n = Math.floor(cap[q] * amount * alt * pd); m.visible = n > 0; m.geometry.instanceCount = n; return m.material.uniforms; };
    off.x = (off.x + Wx * wind * 7 * dt) % 36; off.y = (off.y - 9.5 * dt) % 22; off.z = (off.z + Wz * wind * 7 * dt) % 36;
    let u = show(fall.rain, fall.CAP.rain, rain ? .25 + .75 * rain : 0); u.uOff.value.copy(off); u.uWind.value.set(Wx * wind * 7, 0, Wz * wind * 7); u.uA.value = (.42 + .22 * rain) * smoothstep(rain, 0, .12) * (1 - .35 * night);
    soff.x += Wx * wind * 2.4 * dt; soff.y -= 1.15 * dt; soff.z += Wz * wind * 2.4 * dt;
    u = show(fall.snow, fall.CAP.snow, snow); u.uOff.value.copy(soff); u.uT.value = time; u.uA.value = .8;
    u = show(fall.splash, fall.CAP.splash, high < 25 ? rain : 0); u.uT.value = time % 600; u.uA.value = .38;

    // ---- the windscreen, from the driver's seat
    const first = car && (ctx.traffic?.driving?.first || ctx.transit?.driving?.first);
    const g = fall.glassU; fall.glass.visible = !!first && (rain > .05 || snow > .2);
    if (fall.glass.visible) { g.uT.value = time % 900; g.uA.value = Math.max(rain, snow * .6); g.uAsp.value = camera.aspect; }

    brollies.update(dt, rain, roofs);
    windUniform.value = .75 + wind * 3.6 + .4 * cur.storm * Math.sin(time * .9) * Math.sin(time * .37);

    if ((slow += dt) > .15) {
      slow = 0; covered = indoor || walk && ctx.geo.ceiling(P.x, P.z) < Infinity || walk && !!ctx.geo.inBuilding(P.x, P.z);
      audio.set(rain, wind, snow > .1, covered, !!car, ground + (walk ? 0 : P.y), time);
      if (!chip) paintUi();
    }
  };
}
