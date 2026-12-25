import { notify } from './notify.js';
// «Scroll», the meme feed of the phone (layers/phone.js): the posts of the italypilled page, shuffled.
// A hundred of them are dealt at every start of the game. The posts live in a repository of their own (github.com/leonardoman9/italypilled-memes);
// feed.json and the media/ beside it are written by tools/import-scroll.mjs from an Instagram export;
// nothing is asked of Instagram while the game runs.
const HOME = 'https://www.leonardomannini.com/italypilled-memes/', HAND = 100, SEEN = 'bologna-scroll-seen', LIKED = 'bologna-scroll-likes', SAVED = 'bologna-scroll-saved';
const stored = key => { try { return new Set(JSON.parse(localStorage.getItem(key)) || []); } catch { return new Set(); } };
const store = (key, set) => { try { localStorage.setItem(key, JSON.stringify([...set])); } catch {} };
// each time the game starts, another hundred: the ones never dealt first; when all have been, round again
export function deal(all, seen, n = HAND, rnd = Math.random) {
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fresh = mix(all.filter(p => !seen.has(p.id))), hand = fresh.slice(0, n);
  if (hand.length < n) { seen.clear(); hand.push(...mix(all.filter(p => !hand.includes(p))).slice(0, n - hand.length)); }
  for (const p of hand) seen.add(p.id);
  return hand;
}
function dealt(all) {
  const seen = stored(SEEN), hand = deal(all, seen);
  store(SEEN, seen);
  return hand;
}
const CSS = `.p-scroll { padding: 10px 12px 18px; display: flex; flex-direction: column; gap: 14px; }
.p-post { display: block; flex: none; background: #fffaf1; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 14px #2b1d1622; color: #2b1d16; }
.p-post .p-view { display: block; width: 100%; padding: 0; min-height: 0; border: 0; border-radius: 0; background: #14100e; scroll-margin-top: 110px; }
.p-post header { display: flex; align-items: center; gap: 8px; padding: 9px 11px; font-size: 13px; }
.p-post header i { width: 26px; height: 26px; border-radius: 50%; background: linear-gradient(135deg, #009246 0 33%, #fff 33% 66%, #ce2b37 66%); border: 1px solid #0002; }
.p-post header small { margin-left: auto; color: #8a7462; font-size: 11px; }
.p-post .p-media { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; background: #14100e; }
.p-post .p-media > * { flex: 0 0 100%; width: 100%; max-height: 50vh; object-fit: contain; scroll-snap-align: start; }
.p-post .p-more { display: block; text-align: center; padding: 5px; font-size: 11px; color: #8a7462; }
.p-post footer { display: flex; gap: 4px; padding: 6px 8px 0; }
.p-post footer button { display: flex; align-items: center; justify-content: center; width: 40px; height: 36px; min-height: 0; padding: 0; border: 0; background: none; color: #2b1d16; scroll-margin: 110px 0 40px; }
.p-post footer svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.p-post footer button[aria-pressed="true"] { color: #e0245e; }
.p-post footer button[aria-pressed="true"] svg { fill: currentColor; }
.p-post footer .p-save { margin-left: auto; width: auto; gap: 5px; padding: 0 6px; font-size: 12px; font-weight: 700; }
.p-head .p-saved { margin-left: auto; display: flex; align-items: center; gap: 4px; min-height: 36px; padding: 0 11px; border-radius: 18px; background: #e8dcc9; color: #2b1d16; font-size: 12px; font-weight: 700; }
.p-saved svg { width: 17px; height: 17px; fill: currentColor; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
.p-post p { margin: 0; padding: 8px 11px 11px; font-size: 13px; line-height: 1.4; white-space: pre-line; }`;

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15 3.5 9a4.5 4.5 0 018.5-2 4.5 4.5 0 018.5 2c0 6-8.5 11.5-8.5 11.5z"/></svg>';
const PLANE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/></svg>';
const MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4.5-6 4.5z"/></svg>';

export function scrollUI() {
  // all: the whole page, so that what was saved is found again whatever hundred has been dealt
  let posts = null, all = [], loading = false, shelf = false, feedTop = 0;
  const likes = stored(LIKED), saved = stored(SAVED);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const media = m => m.type === 'video' ? `<video src="${HOME}${esc(m.src)}" loop playsinline preload="none"></video>` : `<img src="${HOME}${esc(m.src)}" loading="lazy" alt="">`;
  const card = (p, account, i) => `<article class="p-post" data-post="${esc(p.id)}">
    <header><i></i><b>${esc(account)}</b><small>${p.date ? new Date(p.date * 1000).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</small></header>
    <button type="button" class="p-view" aria-label="Meme ${i + 1}"><span class="p-media">${p.media.map(media).join('')}</span></button>
    ${p.media.length > 1 ? `<span class="p-more">1 di ${p.media.length} · tocca per la prossima</span>` : ''}
    <footer><button type="button" class="p-like" aria-pressed="${likes.has(p.id)}" aria-label="Mi piace">${HEART}</button><button type="button" class="p-send" aria-label="Manda">${PLANE}</button><button type="button" class="p-save" aria-pressed="${saved.has(p.id)}">${MARK}<span>${saved.has(p.id) ? 'Salvato' : 'Salva'}</span></button></footer>
    ${p.text ? `<p>${esc(p.text)}</p>` : ''}</article>`;
  let account = 'italypilled';
  // a video plays by itself while it is on the phone's screen, one at a time, and stops when it leaves it
  // (scrolled away, another slide, another app, phone put away)
  const playing = new IntersectionObserver(es => {
    for (const { target: v, intersectionRatio } of es) {
      if (intersectionRatio < .6) { v.pause(); v.held = false; continue; }
      if (v.held || !v.isConnected) continue;
      document.querySelectorAll('.p-post video').forEach(o => { if (o !== v) o.pause(); });
      // a browser that will not start it with sound may start it without
      v.play().catch(e => { if (e.name === 'NotAllowedError') { v.muted = true; v.play().catch(() => {}); } });
    }
  }, { threshold: [0, .6] });
  function wire(app, shown) {
    // a video fetches its first picture only when it comes near
    const near = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.preload = 'metadata'; near.unobserve(e.target); } }, { root: app, rootMargin: '600px' });
    app.querySelectorAll('video').forEach(v => { near.observe(v); playing.observe(v); });
    app.querySelectorAll('.p-post').forEach(el => {
      const p = shown.find(q => q.id === el.dataset.post), strip = el.querySelector('.p-media'), label = el.querySelector('.p-more');
      let at = 0;
      const heart = el.querySelector('.p-like');
      heart.onclick = () => { if (!likes.delete(p.id)) likes.add(p.id); heart.setAttribute('aria-pressed', likes.has(p.id)); store(LIKED, likes); };
      const keep = el.querySelector('.p-save');
      keep.onclick = () => { if (!saved.delete(p.id)) saved.add(p.id); keep.setAttribute('aria-pressed', saved.has(p.id)); keep.querySelector('span').textContent = saved.has(p.id) ? 'Salvato' : 'Salva'; store(SAVED, saved); const n = app.querySelector('.p-saved span'); if (n) n.textContent = saved.size || ''; };
      // sending waits for multiplayer: there is nobody to send to yet
      el.querySelector('.p-send').onclick = () => notify({ app: 'Scroll', icon: '✈️', color: '#1b1b22', title: 'Presto si potrà', text: 'Manderai i meme agli amici con il multiplayer.' });
      el.querySelector('.p-view').onclick = () => {
        if (p.media.length > 1) { at = (at + 1) % p.media.length; strip.scrollTo({ left: at * strip.clientWidth, behavior: 'smooth' }); label.textContent = `${at + 1} di ${p.media.length} · tocca per la prossima`; return; }
        const v = strip.children[0];
        if (v?.tagName !== 'VIDEO') return;
        if (v.muted) { v.muted = false; return; }
        v.held = !v.paused; if (v.paused) v.play().catch(() => {}); else v.pause();
      };
    });
  }
  return {
    // draws into the phone's app area; redraw() is the phone's own, called once the feed has arrived
    render(app, bind, redraw) {
      if (!posts && !loading) {
        loading = true;
        fetch(HOME + 'feed.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(feed => { all = (feed?.posts || []).filter(p => p.media?.length); posts = dealt(all); account = feed?.account || account; loading = false; redraw(); });
      }
      // the saved ones, the last saved first
      const shown = !posts ? [] : shelf ? [...saved].reverse().map(id => all.find(p => p.id === id)).filter(Boolean) : posts;
      const empty = !posts ? 'Carico i post…' : shelf ? 'Nessun post salvato. Tocca <b>Salva</b> sotto un post.' : 'Ancora nessun post.';
      const body = shown.length ? `<div class="p-scroll">${shown.map((p, i) => card(p, account, i)).join('')}</div>` : `<div class="p-empty">${empty}</div>`;
      const head = shelf ? '<button class="p-back" data-shelf="0">‹</button><div><h2>Salvati</h2></div>'
        : `<button class="p-back" data-act="home">‹</button><div><h2>Scroll</h2></div><button type="button" class="p-saved" data-shelf="1" aria-label="Meme salvati">${MARK}<span>${saved.size || ''}</span></button>`;
      app.innerHTML = `<div class="p-head">${head}</div>${body}`;
      bind(); wire(app, shown);
      app.querySelectorAll('[data-shelf]').forEach(btn => btn.onclick = () => {
        shelf = btn.dataset.shelf === '1'; if (shelf) feedTop = app.scrollTop;
        redraw(); app.scrollTop = shelf ? 0 : feedTop;
      });
    }
  };
}
