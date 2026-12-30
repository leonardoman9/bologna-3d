import { uiScale } from './ui-scale.js';
// The one card about the radio: station and N, and what is playing for the stations that say (lib/radio-stations.js).
// Always in one's own car (also when off), elsewhere while one is listening (the name even without a title). Bottom right; with the speedometer
// up it sits on top of it, inside #drive. Notifications (lib/notify.js) stay above both.
import { STATIONS, onAir } from './radio-stations.js';
import { stationLogo } from './radio-logo.js';

export function onAirCard(ctx) {
  const css = document.createElement('style');
  css.textContent = `#on-air { position: fixed; right: max(16px, env(safe-area-inset-right)); bottom: calc(16px + env(safe-area-inset-bottom)); z-index: 5; box-sizing: border-box; width: max-content; max-width: min(340px, calc(calc(100vw / var(--ui, 1)) - 32px)); padding: 10px 14px; border-radius: 14px; background: #141518e0; color: #fff; font: 14px system-ui, sans-serif; text-shadow: none; box-shadow: 0 8px 26px #0006; pointer-events: none; }
#drive #on-air { position: static; margin: 0 0 8px auto; }
#on-air[hidden], body.photo-mode #on-air { display: none; }
#on-air .who { font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; color: #ffffff99; }
#on-air .song { font-weight: 700; line-height: 1.3; overflow-wrap: anywhere; }
#on-air .song:empty { display: none; }
#on-air { display: flex; align-items: center; gap: 12px; }
#on-air .words { min-width: 0; }
#on-air .logo { width: 46px; height: 32px; flex: none; display: grid; place-items: center; }
#on-air .logo[hidden] { display: none; }
body.phone-open #on-air { right: calc(min(376px, calc(calc(100vw / var(--ui, 1)) - 28px)) + 28px); }
body.phone-open #drive #on-air { right: auto; }`;
  document.head.append(css);
  const card = document.createElement('div'); card.id = 'on-air'; card.hidden = true; card.setAttribute('role', 'status');
  const name = document.createElement('div'), song = document.createElement('div'); name.className = 'who'; song.className = 'song';
  const logo = document.createElement('span'), label = document.createElement('span'); logo.className = 'logo'; name.append(label);
  const words = document.createElement('div'); words.className = 'words'; words.append(name, song); card.append(logo, words); document.body.append(card);
  // how high the bottom right corner is taken, for the notifications
  let taken = 0;
  setInterval(() => {
    const cab = !!ctx.carRadio?.cab, i = cab ? ctx.carRadio.own : ctx.phoneMusic?.radio ? ctx.phoneMusic.station : null;
    const text = i === null ? '' : onAir(i), show = cab || i !== null;
    if (show) { const who = `${i === null ? 'Radio spenta' : STATIONS[i].name} · N`; if (label.__who !== who) label.textContent = label.__who = who; /* compared with what was asked: the controller glyphs rewrite the text shown */ logo.hidden = i === null; stationLogo(logo, STATIONS[i], { w: 46, h: 32 }); if (song.textContent !== text) song.textContent = text; }
    card.hidden = !show;
    const drive = document.getElementById('drive'), up = drive && !drive.hidden, home = up ? drive : document.body;
    if (card.parentNode !== home) home.prepend(card);
    const box = up ? drive : show ? card : null, r = box?.getBoundingClientRect();
    const h = r && r.bottom > innerHeight / 2 ? Math.round((innerHeight - r.top) / uiScale()) + 10 : 0;      // (on a narrow screen #drive is at the top)
    if (h !== taken) { taken = h; document.documentElement.style.setProperty('--corner', `${h}px`); }
  }, 100);
}
