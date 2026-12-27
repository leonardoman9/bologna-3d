// What the missions put on the screen: the current objective (top centre; the bottom right belongs to notifications) and
// the conversations. A conversation frees the mouse without pausing the city, takes keys 1-9, arrows, Enter/E and Esc, and
// works by touch. Esc always closes it and nothing is decided.
import { runDialog } from './mission-dialog.js';

const CSS = `
#mission-hud { position: fixed; left: 50%; top: calc(52px + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 2; box-sizing: border-box; width: max-content; max-width: min(380px, calc(100vw - 420px)); padding: 7px 14px 8px; border-radius: 10px; background: #2b1d16cc; color: #fff8ee; text-align: center; pointer-events: none; line-height: 1.3; }
#mission-hud[hidden] { display: none; } #mission-hud small { display: block; font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; color: #ffd9a0; } #mission-hud b { display: block; font-size: 15px; font-weight: 600; } #mission-hud span { display: block; font-size: 12px; color: #fff8eecc; font-variant-numeric: tabular-nums; } #mission-hud span:empty { display: none; }
body.photo-mode #mission-hud { display: none; }
@media (max-width: 760px) { #mission-hud { left: 8px; transform: none; top: calc(152px + env(safe-area-inset-top)); max-width: calc(100vw - 190px); text-align: left; } body.phone-open #mission-hud { display: none; } }
#mission-talk { position: fixed; inset: 0; z-index: 7; display: flex; align-items: flex-end; justify-content: center; padding: 0 12px calc(20px + env(safe-area-inset-bottom)); box-sizing: border-box; }
#mission-talk[hidden] { display: none; }
#mission-talk .mt-box { width: min(560px, 100%); max-height: min(78vh, 560px); overflow-y: auto; background: var(--paper, #f6ecdd); color: var(--ink, #2b1d16); border-radius: 14px; box-shadow: 0 12px 48px #2b1d1690; padding: 14px 16px 12px; }
#mission-talk .mt-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; } #mission-talk .mt-who { font-weight: 700; color: var(--brick, #a8432a); font-size: 15px; }
#mission-talk .mt-x { min-height: 32px; width: 32px; padding: 0; border-radius: 50%; background: #e8dcc9; font-size: 19px; line-height: 1; flex: 0 0 auto; }
#mission-talk .mt-text { margin: 6px 0 12px; font-size: 16px; line-height: 1.45; white-space: pre-line; }
#mission-talk .mt-choices { display: flex; flex-direction: column; gap: 6px; } #mission-talk .mt-choices button { display: flex; gap: 10px; align-items: center; width: 100%; min-height: 44px; padding: 8px 12px; text-align: left; white-space: normal; background: #fffaf1; border: 1px solid var(--line, #d9c5aa); border-radius: 9px; font-size: 15px; line-height: 1.3; }
#mission-talk .mt-choices button:hover, #mission-talk .mt-choices button:focus-visible { background: #ead9c1; } #mission-talk .mt-choices kbd { flex: 0 0 auto; min-width: 22px; text-align: center; }
@media (pointer: coarse) { #mission-talk kbd { display: none; } }`;

export function missionUI(ctx) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
  const hud = document.createElement('div'); hud.id = 'mission-hud'; hud.hidden = true; hud.setAttribute('role', 'status');
  const title = document.createElement('small'), goal = document.createElement('b'), more = document.createElement('span'); hud.append(title, goal, more); document.body.append(hud);
  const talk = document.createElement('div'); talk.id = 'mission-talk'; talk.hidden = true;
  talk.innerHTML = `<div class="mt-box" role="dialog" aria-modal="true" aria-label="Dialogo"><div class="mt-head"><span class="mt-who"></span><button type="button" class="mt-x" aria-label="Chiudi" title="Chiudi (Esc)">×</button></div><p class="mt-text" aria-live="polite"></p><div class="mt-choices"></div></div>`;
  document.body.append(talk);
  const who = talk.querySelector('.mt-who'), text = talk.querySelector('.mt-text'), list = talk.querySelector('.mt-choices');
  let run = null, ended = null, name = s => s, since = 0;
  // the canvas below must not be reached: neither the look, nor the punches, nor the thumbstick
  for (const n of ['pointerdown', 'mousedown', 'click', 'wheel', 'contextmenu']) talk.addEventListener(n, e => e.stopPropagation());
  talk.querySelector('.mt-x').addEventListener('click', () => close(false));

  function draw() {
    const node = run.node; who.textContent = name(node.who || ''); text.textContent = node.text || '';
    const items = run.choices.length ? run.choices.map(c => c.text) : ['Continua'];
    list.replaceChildren(...items.map((label, i) => {
      const b = document.createElement('button'), k = document.createElement('kbd'), s = document.createElement('span');
      b.type = 'button'; k.textContent = run.choices.length ? i + 1 : 'E'; s.textContent = label; b.append(k, s);
      b.addEventListener('click', () => pick(i));
      return b;
    }));
    since = performance.now(); list.firstChild.focus({ preventScroll: true });
  }
  function pick(i) {
    if (!run) return;
    if (performance.now() - since < 180) return;      // the key or tap that brought this line up must not answer it
    if (run.choices.length) run.choose(i); else run.advance();
    if (run.result) close(run.result === 'done'); else draw();
  }
  function close(done) {
    if (!run) return;
    const r = run, f = ended; run = ended = null; talk.hidden = true;
    if (talk.contains(document.activeElement)) document.activeElement.blur();
    ctx.setPhoneLook?.(false);
    f?.(done && r.result === 'done', r.pending);
  }
  function open(nodes, { test, names, end } = {}) {
    if (run) return false;
    const r = runDialog(nodes, test || (() => true));
    if (r.result) { end?.(true, r.pending); return true; }
    ctx.phone?.close?.();
    run = r; ended = end; name = names || (s => s); talk.hidden = false;
    ctx.setPhoneLook?.(true);      // frees the mouse and gives it back, the city going on meanwhile
    draw();
    return true;
  }
  // registered before the layers that come later, and in the capture phase: while talking, the game gets no keys
  addEventListener('keydown', e => {
    if (!run || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code === 'Escape') return close(false);
    const buttons = [...list.children], at = Math.max(0, buttons.indexOf(document.activeElement));
    if (/^(ArrowUp|ArrowLeft|KeyW|KeyA)$/.test(e.code) || e.code === 'Tab' && e.shiftKey) return buttons[(at + buttons.length - 1) % buttons.length].focus();
    if (/^(ArrowDown|ArrowRight|KeyS|KeyD|Tab)$/.test(e.code)) return buttons[(at + 1) % buttons.length].focus();
    if (e.repeat) return;
    const digit = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit && run.choices.length) return pick(+digit[2] - 1);
    if (/^(Enter|NumpadEnter|Space|KeyE)$/.test(e.code)) pick(at);
  }, true);

  return {
    open, close,
    get talking() { return !!run; },
    // the three lines of the objective; null hides it
    hud(t, g, m) {
      const hidden = !g; if (hud.hidden !== hidden) hud.hidden = hidden; if (hidden) return;
      if (title.textContent !== t) title.textContent = t; if (goal.textContent !== g) goal.textContent = g; if (more.textContent !== m) more.textContent = m;
    },
  };
}
