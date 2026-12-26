// What the radio one is listening to (the phone's or one's own car's) is playing: a card bottom right, for the stations
// that say (lib/radio-stations.js). Notifications (lib/notify.js) move up to make room for it.
import { STATIONS, onAir } from './radio-stations.js';

export function onAirCard(ctx) {
  const css = document.createElement('style');
  css.textContent = `#on-air { position: fixed; right: max(16px, env(safe-area-inset-right)); bottom: calc(16px + env(safe-area-inset-bottom)); z-index: 5; box-sizing: border-box; max-width: min(340px, calc(100vw - 32px)); padding: 10px 14px; border-radius: 14px; background: #141518e0; color: #fff; font: 14px system-ui, sans-serif; box-shadow: 0 8px 26px #0006; pointer-events: none; }
#on-air[hidden], body.photo-mode #on-air { display: none; }
#on-air small { display: block; font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; color: #ffffff99; }
#on-air b { display: block; line-height: 1.3; overflow-wrap: anywhere; }
body.phone-open #on-air { right: calc(min(376px, calc(100vw - 28px)) + 28px); }
body.on-air #notices { bottom: calc(84px + env(safe-area-inset-bottom)); }`;
  document.head.append(css);
  const card = document.createElement('div'); card.id = 'on-air'; card.hidden = true; card.setAttribute('role', 'status');
  const name = document.createElement('small'), song = document.createElement('b'); card.append(name, song); document.body.append(card);
  setInterval(() => {
    const i = ctx.phoneMusic?.radio ? ctx.phoneMusic.station : ctx.carRadio?.own ?? null, text = i === null ? '' : onAir(i);
    if (text) { const who = `📻 ${STATIONS[i].name}`; if (name.textContent !== who) name.textContent = who; if (song.textContent !== text) song.textContent = text; }
    card.hidden = !text; document.body.classList.toggle('on-air', !!text);
  }, 500);
}
