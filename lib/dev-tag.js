// On the local server only (tools/serve.py): a tag saying which copy is running, and whether the files have changed since
// this page was loaded, so that one knows when to reload. The published game never asks. In debug mode it also shows
// the live frame rate (ctx.fps, measured by main.js every half second).
import { MODE } from './game-mode.js';
export function devTag(ctx) {
  if (!['127.0.0.1', 'localhost'].includes(location.hostname)) return;
  const tag = document.createElement('button'); tag.type = 'button'; tag.id = 'dev-tag'; tag.hidden = true;
  tag.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:50;border:0;border-radius:8px;padding:5px 12px;font:600 12px system-ui;color:#fff;cursor:pointer';
  tag.addEventListener('pointerdown', e => e.stopPropagation()); tag.addEventListener('click', () => location.reload());
  document.body.append(tag);
  let info = null;
  const paint = () => {
    if (!info) return;
    let extra = '';
    if (MODE.name === 'debug') {
      if (ctx?.fps > 0) extra += ` · ${Math.round(ctx.fps)} fps`;
      const live = ctx?.perf?.active ? ctx.perf.live : null;
      if (live) extra += ` · ${live.ms.toFixed(1)} ms · ${Math.max(0, Math.round(live.calls))} call · REC ${live.frames}`;
    }
    const text = info.text + extra; if (tag.textContent !== text) tag.textContent = text;
  };
  setInterval(paint, 500);
  let loaded = null;
  const look = async () => {
    try {
      const r = await fetch('/__dev', { cache: 'no-store' }); if (!r.ok) return;      // another kind of server: no tag, no more asking
      const now = await r.json(), at = new Date(now.stamp * 1000).toLocaleTimeString('it-IT'); loaded ||= now;
      const stale = now.stamp !== loaded.stamp || now.branch !== loaded.branch;
      tag.hidden = false; tag.style.background = stale ? '#d9531e' : 'rgba(30,110,60,.85)';
      info = { text: stale ? `Ci sono modifiche (${at}): ricarica — clicca qui o Cmd+R` : `Locale aggiornato · ${now.branch} · ${at}` };
      paint();
    } catch { tag.hidden = false; tag.style.background = '#777'; info = { text: 'Server locale spento' }; paint(); }
    setTimeout(look, 4000);
  };
  look();
}
