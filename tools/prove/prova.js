// The tag of the test copies (added by tools/prove/nginx.conf, never on the public site): which copy, and whether a newer one is online.
(async () => {
  const ask = async () => (await fetch('/ambiente.json', { cache: 'no-store' })).json();
  let mine; try { mine = await ask(); } catch { return; }
  const tag = document.createElement('div'); tag.style.cssText = 'position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:50;pointer-events:none;border-radius:8px;padding:4px 10px;font:600 12px system-ui;color:#fff;background:rgba(30,80,130,.85)';
  tag.textContent = `${mine.ambiente} · ${mine.ramo} · ${mine.commit} · ${mine.data}`; document.body.append(tag);
  setInterval(async () => { try { const now = await ask(); if (now.commit !== mine.commit) { tag.style.background = '#d9531e'; tag.textContent = `Nuova copia ${now.commit}: ricarica la pagina`; } } catch {} }, 60000);
})();
