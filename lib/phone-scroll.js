// «Scroll», the meme feed of the phone (layers/phone.js): the posts of the italypilled page, newest first.
// data/scroll/feed.json and the pictures beside it are written by tools/import-scroll.mjs from an Instagram export;
// nothing is asked of Instagram while the game runs.
const DIR = 'data/scroll/';
const CSS = `.p-scroll { padding: 10px 12px 18px; display: flex; flex-direction: column; gap: 14px; }
.p-post { display: block; width: 100%; padding: 0; min-height: 0; text-align: left; white-space: normal; background: #fffaf1; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 14px #2b1d1622; color: #2b1d16; scroll-margin-top: 66px; }
.p-post header { display: flex; align-items: center; gap: 8px; padding: 9px 11px; font-size: 13px; }
.p-post header i { width: 26px; height: 26px; border-radius: 50%; background: linear-gradient(135deg, #009246 0 33%, #fff 33% 66%, #ce2b37 66%); border: 1px solid #0002; }
.p-post header small { margin-left: auto; color: #8a7462; font-size: 11px; }
.p-post .p-media { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; background: #14100e; }
.p-post .p-media > * { flex: 0 0 100%; width: 100%; max-height: 50vh; object-fit: contain; scroll-snap-align: start; }
.p-post .p-more { display: block; text-align: center; padding: 5px; font-size: 11px; color: #8a7462; }
.p-post p { margin: 0; padding: 8px 11px 11px; font-size: 13px; line-height: 1.4; white-space: pre-line; }`;

export function scrollUI() {
  let posts = null, loading = false;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const media = m => m.type === 'video' ? `<video src="${DIR}${esc(m.src)}" loop playsinline preload="metadata"></video>` : `<img src="${DIR}${esc(m.src)}" loading="lazy" alt="">`;
  const card = (p, account, i) => `<button type="button" class="p-post" data-post="${i}">
    <header><i></i><b>${esc(account)}</b><small>${p.date ? new Date(p.date * 1000).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</small></header>
    <div class="p-media">${p.media.map(media).join('')}</div>
    ${p.media.length > 1 ? `<span class="p-more">1 di ${p.media.length} · tocca per la prossima</span>` : p.media[0]?.type === 'video' ? '<span class="p-more">video · tocca per avviare</span>' : ''}
    ${p.text ? `<p>${esc(p.text)}</p>` : ''}</button>`;
  let account = 'italypilled';
  function wire(app) {
    app.querySelectorAll('.p-post').forEach(el => {
      const p = posts[+el.dataset.post], strip = el.querySelector('.p-media'), label = el.querySelector('.p-more');
      let at = 0;
      el.onclick = () => {
        if (p.media.length > 1) { at = (at + 1) % p.media.length; strip.scrollTo({ left: at * strip.clientWidth, behavior: 'smooth' }); label.textContent = `${at + 1} di ${p.media.length} · tocca per la prossima`; }
        const v = strip.children[at];
        if (v?.tagName === 'VIDEO') { if (v.paused) v.play().catch(() => {}); else v.pause(); }
      };
    });
  }
  return {
    // draws into the phone's app area; redraw() is the phone's own, called once the feed has arrived
    render(app, bind, redraw) {
      if (!posts && !loading) {
        loading = true;
        fetch(DIR + 'feed.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null)
          .then(feed => { posts = (feed?.posts || []).filter(p => p.media?.length); account = feed?.account || account; loading = false; redraw(); });
      }
      const body = !posts ? '<div class="p-empty">Carico i post…</div>' : posts.length ? `<div class="p-scroll">${posts.map((p, i) => card(p, account, i)).join('')}</div>` : '<div class="p-empty">Ancora nessun post.</div>';
      app.innerHTML = `<div class="p-head"><button class="p-back" data-act="home">‹</button><div><h2>Scroll</h2><small>Meme di ${esc(account)}</small></div></div>${body}`;
      bind(); if (posts) wire(app);
    }
  };
}
