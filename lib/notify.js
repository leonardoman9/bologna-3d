// Notifications from the phone, bottom right of the screen: events now, messages and the rest later.
// notify({ app, icon, image, color, title, text, onClick, key, stay }) queues a card; they show one above the other and leave by themselves.
const MAX = 3, STAY = 7000;
let box = null;
const queue = [];

function setup() {
  const css = document.createElement('style');
  css.textContent = `#notices { position: fixed; right: max(16px, env(safe-area-inset-right)); bottom: max(var(--corner, 0px), calc(16px + env(safe-area-inset-bottom))); z-index: 6; display: flex; flex-direction: column; gap: 10px; width: min(340px, calc(calc(100vw / var(--ui, 1)) - 32px)); pointer-events: none; }
body.phone-open #notices { right: calc(min(376px, calc(calc(100vw / var(--ui, 1)) - 28px)) + 28px); }
body.photo-mode #notices { display: none; }
body.train-keys #notices { bottom: calc(124px + env(safe-area-inset-bottom)); }
.notice { display: flex; gap: 12px; align-items: center; padding: 12px 14px; border: 0; border-radius: 16px; background: #141518e8; color: #fff; text-align: left; font: inherit; box-shadow: 0 10px 34px #0007; pointer-events: auto; cursor: pointer; animation: notice-in .42s cubic-bezier(.2,1.25,.4,1) both; }
.notice.out { animation: notice-out .3s ease-in forwards; }
.notice i { flex: 0 0 auto; width: 46px; height: 46px; border-radius: 12px; display: grid; place-items: center; font-style: normal; font-size: 24px; line-height: 1; }
.notice i img { width: 100%; height: 100%; border-radius: inherit; object-fit: cover; display: block; }
.notice span { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.notice small { font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; color: #ffffff99; }
.notice b { font-size: 15px; line-height: 1.2; }
.notice em { font-style: normal; font-size: 12.5px; line-height: 1.3; color: #ffffffcc; }
@keyframes notice-in { from { opacity: 0; transform: translateX(110%); } to { opacity: 1; transform: none; } }
@keyframes notice-out { to { opacity: 0; transform: translateX(110%); } }
@media (prefers-reduced-motion: reduce) { .notice, .notice.out { animation-duration: .01s; } }`;
  document.head.append(css);
  box = document.createElement('div'); box.id = 'notices'; box.setAttribute('role', 'status'); document.body.append(box);
}
function show() {
  while (queue.length && box.children.length < MAX) {
    const n = queue.shift(), card = document.createElement('button'), icon = document.createElement('i'), words = document.createElement('span');
    card.type = 'button'; card.className = 'notice'; icon.textContent = n.icon || '●'; icon.style.background = n.color || '#444';
    if (n.image) icon.replaceChildren(Object.assign(document.createElement('img'), { src: n.image, alt: '' }));
    for (const [tag, text] of [['small', n.app], ['b', n.title], ['em', n.text]]) if (text) { const e = document.createElement(tag); e.textContent = text; words.append(e); }
    card.append(icon, words);
    let gone = false; const leave = () => { if (gone) return; gone = true; card.classList.add('out'); setTimeout(() => { card.remove(); show(); }, 320); };
    card._leave = leave;
    card.addEventListener('click', () => { card.blur(); leave(); n.onClick?.(); });
    card.dataset.key = n.key || '';
    box.append(card); setTimeout(leave, n.stay || STAY);
  }
  // a message never waits behind full cards: the oldest leaves at once (if one is already leaving, it will call show again)
  if (queue.length && box.children.length >= MAX && queue[0].urgent) {
    const old = box.firstElementChild; if (old && !old.classList.contains('out')) old._leave?.();
  }
}
export function notify(n) {
  if (!box) setup();
  // `key`: the newest card of a kind takes the place of the one before it, shown or still waiting
  if (n.key) { for (let i = queue.length - 1; i >= 0; i--) if (queue[i].key === n.key) queue.splice(i, 1); for (const c of [...box.children]) if (c.dataset.key === n.key) c.remove(); }
  if (n.app === 'Messaggi') { n.urgent = true; queue.unshift(n); } else queue.push(n);
  show();
}
