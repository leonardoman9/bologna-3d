// On the local server only (tools/serve.py): a tag saying which copy is running, and whether the files have changed since
// this page was loaded, so that one knows when to reload. The published game never asks.
export function devTag() {
  if (!['127.0.0.1', 'localhost'].includes(location.hostname)) return;
  const tag = document.createElement('button'); tag.type = 'button'; tag.id = 'dev-tag'; tag.hidden = true;
  tag.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:50;border:0;border-radius:8px;padding:5px 12px;font:600 12px system-ui;color:#fff;cursor:pointer';
  tag.addEventListener('pointerdown', e => e.stopPropagation()); tag.addEventListener('click', () => location.reload());
  document.body.append(tag);
  let loaded = null;
  const look = async () => {
    try {
      const r = await fetch('/__dev', { cache: 'no-store' }); if (!r.ok) return;      // another kind of server: no tag, no more asking
      const now = await r.json(), at = new Date(now.stamp * 1000).toLocaleTimeString('it-IT'); loaded ||= now;
      const stale = now.stamp !== loaded.stamp || now.branch !== loaded.branch;
      tag.hidden = false; tag.style.background = stale ? '#d9531e' : 'rgba(30,110,60,.85)';
      tag.textContent = stale ? `Ci sono modifiche (${at}): ricarica — clicca qui o Cmd+R` : `Locale aggiornato · ${now.branch} · ${at}`;
    } catch { tag.hidden = false; tag.style.background = '#777'; tag.textContent = 'Server locale spento'; }
    setTimeout(look, 4000);
  };
  look();
}
