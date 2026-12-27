// The Messages app of the phone (layers/phone.js): the list of conversations, and one conversation with its replies.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const MESSAGES_CSS = `
.p-ic.messages { background: linear-gradient(160deg, #5ad06a, #1f9e47); color: #fff; }
.p-who { flex: 0 0 auto; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-weight: 700; font-size: 17px; color: #fff; overflow: hidden; }
.p-who img { width: 100%; height: 100%; object-fit: cover; display: block; }
.p-head .p-who { width: 34px; height: 34px; font-size: 15px; }
.p-contact { justify-content: flex-start; gap: 12px; }
.p-unread { flex: 0 0 auto; min-width: 21px; height: 21px; padding: 0 5px; box-sizing: border-box; border-radius: 11px; background: #e5252f; color: #fff; font-size: 12px; font-weight: 700; display: grid; place-items: center; font-style: normal; }
.p-msg-row small.p-last { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.p-thread { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px 16px; }
.p-bubble { max-width: 82%; padding: 8px 11px; border-radius: 16px; background: #fffaf1; box-shadow: 0 1px 4px #2b1d1618; font-size: 14px; line-height: 1.4; white-space: pre-line; overflow-wrap: anywhere; align-self: flex-start; border-bottom-left-radius: 5px; }
.p-bubble.me { align-self: flex-end; background: #cdefc4; border-radius: 16px 16px 5px 16px; } .p-bubble.p-typing { background: transparent; box-shadow: none; color: #7d6654; font-style: italic; font-size: 12.5px; padding: 2px 4px; }
.p-bubble small { display: block; margin-top: 2px; font-size: 10.5px; color: #8a6f5c; text-align: right; }
.p-replies { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; padding-top: 6px; } .p-replies button { max-width: 88%; min-height: 40px; padding: 8px 13px; white-space: normal; text-align: right; border-radius: 16px; background: #1f9e47; color: #fff; font-weight: 600; font-size: 13.5px; } .p-replies button:hover { background: #18803a; }
.p-ideas { padding-top: 12px; } .p-ideas small { font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; color: #8a6f5c; } .p-replies.p-ideas button { background: #fffaf1; color: #18803a; box-shadow: inset 0 0 0 1.5px #1f9e47; } .p-replies.p-ideas button:hover { background: #e6f5df; }`;

// view.who: the open conversation, or null for the list. `bind` wires the back button; `again` draws the app anew
// somebody's picture: their face, or their initial where there is none
const badge = c => `<i class="p-who" style="background:${esc(c.color)}">${c.face ? `<img src="${esc(c.face)}" alt="">` : esc(c.name.charAt(0).toUpperCase())}</i>`;

// The Contatti app: whoever one knows; touching a row opens the conversation
export function renderContacts(app, ctx, bind, write) {
  const book = ctx.messages.book();
  app.innerHTML = '<div class="p-head"><button class="p-back" data-act="home" aria-label="Indietro">‹</button><div><h2>Contatti</h2><small>Rubrica</small></div></div>' + (book.length
    ? `<div class="p-list">${book.map(c => `<button class="p-row p-contact" data-contact="${esc(c.id)}">${badge(c)}<span class="p-col"><b>${esc(c.name)}</b>${c.role ? `<small>${esc(c.role)}</small>` : ''}</span></button>`).join('')}</div>`
    : '<div class="p-empty">Nessun contatto, per ora.</div>');
  bind();
  app.querySelectorAll('[data-contact]').forEach(b => b.onclick = () => write(b.dataset.contact));
}

export function renderMessages(app, ctx, view, bind, again) {
  const M = ctx.messages;
  const head = (back, title, sub, face = '') => `<div class="p-head">${back}${face}<div><h2>${esc(title)}</h2><small>${sub}</small></div></div>`;
  if (view.who && !M.thread(view.who).length && !M.proposals(view.who).length && !M.book().some(c => c.id === view.who)) view.who = null;
  if (!view.who) {
    const list = M.list();
    app.innerHTML = head('<button class="p-back" data-act="home" aria-label="Indietro">‹</button>', 'Messaggi', 'Conversazioni') + (list.length
      ? `<div class="p-list">${list.map(c => `<button class="p-row p-msg-row" data-who="${esc(c.id)}">${badge(c)}<span class="p-col"><b>${esc(c.name)}</b><small class="p-last">${M.writing(c.id) ? 'sta scrivendo…' : c.last ? (c.last.me ? 'Tu: ' : '') + esc(c.last.text) : 'Scrivi qualcosa'}</small></span>${c.unread ? `<i class="p-unread">${c.unread}</i>` : ''}</button>`).join('')}</div>`
      : '<div class="p-empty">Nessun messaggio.</div>');
    bind();
    app.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { view.who = b.dataset.who; again(); app.scrollTop = app.scrollHeight; });
    return;
  }
  const c = M.contact(view.who), thread = M.thread(view.who);
  let waiting = -1; for (let i = thread.length - 1; i >= 0 && waiting < 0; i--) if (M.repliesOf(thread[i])) waiting = i;
  const ideas = waiting < 0 ? M.proposals(view.who) : [];      // answer what was asked before asking
  app.innerHTML = head('<button class="p-back" data-msg-back aria-label="Indietro">‹</button>', c.name, 'Messaggi', badge(c)) +
    `<div class="p-thread">${thread.length || ideas.length ? '' : '<div class="p-empty">Ancora nessun messaggio.</div>'}${thread.map(m => `<div class="p-bubble${m.me ? ' me' : ''}">${esc(m.text)}<small>${esc(m.at)}</small></div>`).join('')}${M.writing(view.who) ? '<div class="p-bubble p-typing">sta scrivendo…</div>' : ''}${waiting < 0 ? '' : `<div class="p-replies">${M.repliesOf(thread[waiting]).map((r, n) => `<button data-reply="${n}">${esc(r.text)}</button>`).join('')}</div>`}${ideas.length ? `<div class="p-replies p-ideas"><small>Proponi</small>${ideas.map(p => `<button data-propose="${esc(p.id)}">${esc(p.text)}</button>`).join('')}</div>` : ''}</div>`;
  bind();
  app.querySelectorAll('[data-propose]').forEach(b => b.onclick = () => { M.propose(view.who, b.dataset.propose); again(); app.scrollTop = app.scrollHeight; });
  app.querySelector('[data-msg-back]').onclick = () => { view.who = null; app.scrollTop = 0; again(); };
  app.querySelectorAll('[data-reply]').forEach(b => b.onclick = () => { M.reply(view.who, waiting, +b.dataset.reply); again(); app.scrollTop = app.scrollHeight; });
  M.read(view.who);
}
