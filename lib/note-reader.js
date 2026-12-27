// The page a note is read on: a sheet in the middle of the screen. It frees the mouse, takes the keys while it is up,
// closes with Esc, E, Enter or its button, and works by touch. Registered before the journal, so that Esc closes the
// sheet first and the journal under it stays.
const CSS = `
#note { position: fixed; inset: 0; z-index: 8; display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box; background: #1c120c99; }
#note[hidden] { display: none; }
#note .note-box { width: min(440px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; background: #f7f2e6; color: #2b231c; border-radius: 6px; box-shadow: 0 14px 50px #0009; padding: 14px 20px 20px; }
#note .note-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; } #note h2 { margin: 0; font-size: 18px; }
#note button { min-height: 34px; width: 34px; flex: 0 0 auto; padding: 0; border-radius: 50%; background: #e8dcc9; font-size: 19px; line-height: 1; }
#note canvas { display: block; width: 100%; height: auto; margin: 12px 0 4px; border: 8px solid #fff; box-sizing: border-box; box-shadow: 0 2px 8px #0004; }
#note p { margin: 12px 0 0; font: 16px/1.55 Georgia, serif; white-space: pre-line; overflow-wrap: anywhere; }`;

export function noteReader(ctx) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
  const el = document.createElement('div'); el.id = 'note'; el.hidden = true;
  el.innerHTML = `<div class="note-box" role="dialog" aria-modal="true" aria-label="Nota"><div class="note-head"><h2></h2><button type="button" aria-label="Chiudi" title="Chiudi (Esc)">×</button></div><div class="note-body"></div></div>`;
  document.body.append(el);
  const title = el.querySelector('h2'), body = el.querySelector('.note-body'), x = el.querySelector('button');
  let since = 0, freed = false, current = null;
  function draw(n) {
    title.textContent = n.title;
    const parts = [];
    if (n.picture) { const c = document.createElement('canvas'); c.width = 640; c.height = 440; n.picture(c.getContext('2d'), c.width, c.height); parts.push(c); }
    for (const t of n.text) parts.push(Object.assign(document.createElement('p'), { textContent: t }));
    body.replaceChildren(...parts); current = n;
  }
  for (const n of ['pointerdown', 'mousedown', 'click', 'wheel', 'contextmenu']) el.addEventListener(n, e => e.stopPropagation());
  function close() {
    if (el.hidden) return;
    current = null; el.hidden = true; if (el.contains(document.activeElement)) document.activeElement.blur();
    if (freed) ctx.setPhoneLook?.(false);
  }
  x.addEventListener('click', close);
  el.addEventListener('click', e => { if (e.target === el) close(); });
  addEventListener('keydown', e => {
    if (el.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === 'Escape' || !e.repeat && /^(KeyE|Enter|NumpadEnter)$/.test(e.code) && performance.now() - since > 180) close();
  }, true);
  return {
    close,
    get isOpen() { return !el.hidden; },
    // `keep`: the mouse is already free (opened from the journal)
    open(n, keep = false) {
      draw(n);
      ctx.phone?.close?.(); el.hidden = false; since = performance.now(); freed = !keep; if (freed) ctx.setPhoneLook?.(true);
      x.focus({ preventScroll: true });
    },
    // the text file changed while this note is open: redraw the same note with its new title/paragraphs/picture
    refresh(n) {
      if (el.hidden || !current || current.id !== n.id) return false;
      draw(n); return true;
    },
  };
}
