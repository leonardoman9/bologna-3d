// What the missions put on the screen: the current objective (top centre; the bottom right belongs to notifications) and
// the conversations, typed letter by letter. A conversation frees the mouse without pausing the city, takes keys 1-9, arrows, Enter/E and Esc, and
// works by touch. Esc always closes it and nothing is decided.
import { runDialog } from './mission-dialog.js';
import { typeSound } from './type-sound.js';

const CPS = 42;      // letters a second
const SILENT = /[\s\p{P}]/u;      // spaces and punctuation make no tick
const CSS = `
#mission-hud { position: fixed; left: 50%; top: calc(52px + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 2; box-sizing: border-box; width: max-content; max-width: min(380px, calc(calc(100vw / var(--ui, 1)) - 420px)); padding: 7px 14px 8px; border-radius: 10px; background: #2b1d16cc; color: #fff8ee; text-align: center; pointer-events: none; line-height: 1.3; }
#mission-hud[hidden] { display: none; } #mission-hud small { display: block; font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase; color: #ffd9a0; } #mission-hud b { display: block; font-size: 15px; font-weight: 600; } #mission-hud span { display: block; font-size: 12px; color: #fff8eecc; font-variant-numeric: tabular-nums; } #mission-hud span:empty { display: none; }
body.photo-mode #mission-hud { display: none; }
@media (max-width: 760px) { #mission-hud { left: 8px; transform: none; top: calc(152px + env(safe-area-inset-top)); max-width: calc(calc(100vw / var(--ui, 1)) - 190px); text-align: left; } body.phone-open #mission-hud { display: none; } }
#mission-talk { position: fixed; inset: 0; z-index: 7; display: flex; align-items: flex-end; justify-content: center; padding: 0 16px calc(24px + env(safe-area-inset-bottom)); box-sizing: border-box; }
#mission-talk[hidden] { display: none; }
#mission-talk .mt-box { width: min(920px, 100%); max-height: min(calc(72vh / var(--ui, 1)), 640px); overflow-y: auto; box-sizing: border-box; background: var(--paper, #f6ecdd); color: var(--ink, #2b1d16); border: 3px solid var(--brick, #a8432a); border-radius: 18px; box-shadow: 0 16px 56px #2b1d1699; padding: 12px 24px 14px; cursor: pointer; }
#mission-talk .mt-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; } #mission-talk .mt-who { font-weight: 800; color: var(--brick, #a8432a); font-size: 25px; letter-spacing: .01em; }
#mission-talk .mt-x { min-height: 42px; width: 42px; padding: 0; border-radius: 50%; background: #e8dcc9; font-size: 25px; line-height: 1; flex: 0 0 auto; }
#mission-talk .mt-text { margin: 6px 0 10px; font-size: 25px; line-height: 1.35; white-space: pre-line; min-height: 2.7em; }
#mission-talk .mt-text span { visibility: hidden; } #mission-talk .mt-text span.on { visibility: visible; }
#mission-talk .mt-say { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); margin: 0; }
#mission-talk .mt-choices { display: flex; flex-direction: column; gap: 10px; } #mission-talk .mt-choices button { display: flex; gap: 14px; align-items: center; width: 100%; min-height: 58px; padding: 12px 18px; text-align: left; white-space: normal; background: #fffaf1; border: 2px solid var(--line, #d9c5aa); border-radius: 12px; font-size: 21px; line-height: 1.3; }
#mission-talk .mt-choices button:hover, #mission-talk .mt-choices button:focus-visible { background: #ead9c1; border-color: var(--brick, #a8432a); } #mission-talk .mt-choices kbd { flex: 0 0 auto; min-width: 26px; text-align: center; font-size: 16px; }
#mission-talk .mt-choices.wait { visibility: hidden; }
#mission-talk .mt-choices.one { align-items: flex-end; } #mission-talk .mt-choices.one button { width: auto; min-width: 190px; min-height: 48px; justify-content: center; }
body.talking #quickhelp, body.talking #minimap, body.talking #street-now, body.talking #tobacco-hud, body.talking #mission-hud, body.talking #act, body.talking #poi-menu { visibility: hidden; }
@media (max-width: 760px) { #mission-talk { padding: 0 8px calc(10px + env(safe-area-inset-bottom)); } #mission-talk .mt-box { padding: 12px 16px; max-height: calc(58vh / var(--ui, 1)); } #mission-talk .mt-who { font-size: 21px; } #mission-talk .mt-text { font-size: 21px; margin: 8px 0 14px; } #mission-talk .mt-choices { gap: 8px; } #mission-talk .mt-choices button { min-height: 52px; font-size: 18px; padding: 8px 14px; } }
@media (max-height: 520px) { #mission-talk .mt-box { max-height: calc(70vh / var(--ui, 1)); padding: 10px 16px; } #mission-talk .mt-who { font-size: 18px; } #mission-talk .mt-text { font-size: 18px; margin: 4px 0 8px; min-height: 0; } #mission-talk .mt-choices button { min-height: 40px; font-size: 16px; padding: 5px 12px; } #mission-talk .mt-x { min-height: 32px; width: 32px; font-size: 20px; } }
@media (pointer: coarse) { #mission-talk kbd { display: none; } }`;

export function missionUI(ctx) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
  const hud = document.createElement('div'); hud.id = 'mission-hud'; hud.hidden = true; hud.setAttribute('role', 'status');
  const title = document.createElement('small'), goal = document.createElement('b'), more = document.createElement('span'); hud.append(title, goal, more); document.body.append(hud);
  const talk = document.createElement('div'); talk.id = 'mission-talk'; talk.hidden = true;
  talk.innerHTML = `<div class="mt-box" role="dialog" aria-modal="true" aria-label="Dialogo"><div class="mt-head"><span class="mt-who"></span><button type="button" class="mt-x" aria-label="Chiudi" title="Chiudi (Esc)">×</button></div><p class="mt-text" aria-hidden="true"></p><p class="mt-say" aria-live="polite"></p><div class="mt-choices"></div></div>`;
  document.body.append(talk);
  const box = talk.querySelector('.mt-box'), who = talk.querySelector('.mt-who'), text = talk.querySelector('.mt-text'), say = talk.querySelector('.mt-say'), list = talk.querySelector('.mt-choices');
  let run = null, ended = null, name = s => s, since = 0;
  // ---- the line typed letter by letter: all of it is laid out at once (nothing moves), then shown one span at a time
  const sound = typeSound(ctx); let letters = 0, due = 1;      // a tick every two or three letters
  let spans = [], codes = [], shown = 0, wait = 0, last = 0, ticking = 0, lines = 0, top = .6;
  const typing = () => !!run && shown < spans.length;
  function finished() { list.classList.remove('wait'); if (run.choices.length) list.firstChild.focus({ preventScroll: true }); }
  function complete() {
    sound.stop();
    while (shown < spans.length) spans[shown++].className = 'on';
    since = performance.now(); finished();      // the press that completes must not also answer
  }
  function tick(now) {
    ticking = 0; if (!typing()) return;
    wait -= Math.min(.1, (now - last) / 1000); last = now;
    let heard = false;      // once a frame at most
    while (wait <= 0 && shown < spans.length) {
      const c = codes[shown]; if (!SILENT.test(spans[shown].textContent) && ++letters >= due) { heard = true; letters = 0; due = due === 2 ? 3 : 2; } spans[shown++].className = 'on';
      wait += c === 46 || c === 33 || c === 63 || c === 8230 ? .24 : c === 44 || c === 59 || c === 58 ? .11 : 1 / CPS;      // a breath at . ! ? … and , ; :
    }
    if (heard) sound.tick();
    if (shown < spans.length) ticking = requestAnimationFrame(tick); else finished();
  }
  // the canvas below must not be reached: neither the look, nor the punches, nor the thumbstick
  for (const n of ['pointerdown', 'mousedown', 'click', 'wheel', 'contextmenu']) talk.addEventListener(n, e => e.stopPropagation());
  // a tap anywhere completes the line, then goes on; choices are taken on their own button
  talk.addEventListener('click', e => {
    if (e.target.closest('.mt-x')) return close(false);
    const b = e.target.closest('.mt-choices button');
    if (b) return pick([...list.children].indexOf(b));
    if (run && (typing() || !run.choices.length)) pick(0);
  });

  function draw() {
    const node = run.node, line = node.text || '';
    who.textContent = name(node.who || ''); say.textContent = line;
    const chars = Array.from(line);
    codes = chars.map(c => c.codePointAt(0));
    spans = chars.map(c => Object.assign(document.createElement('span'), { textContent: c }));
    text.replaceChildren(...spans); shown = 0; wait = .12; lines++; letters = 0; due = 1;
    sound.stop(); sound.voice(node.who || '', ctx.shot?.speaker?.woman);
    const items = run.choices.length ? run.choices.map(c => c.text) : ['Continua'];
    list.replaceChildren(...items.map((label, i) => {
      const b = document.createElement('button'), k = document.createElement('kbd'), s = document.createElement('span');
      b.type = 'button'; k.textContent = run.choices.length ? i + 1 : 'E'; s.textContent = label; b.append(k, s);
      return b;
    }));
    list.classList.toggle('wait', !!run.choices.length); list.classList.toggle('one', !run.choices.length);
    top = box.getBoundingClientRect().top / innerHeight;
    since = performance.now(); if (!run.choices.length) list.firstChild.focus({ preventScroll: true });
    if (!spans.length) finished(); else { last = performance.now(); ticking ||= requestAnimationFrame(tick); }
  }
  function pick(i) {
    if (!run) return;
    if (performance.now() - since < 180) return;      // the key or tap that brought this line up must not answer it
    if (typing()) return complete();
    if (run.choices.length) run.choose(i); else run.advance();
    if (run.result) close(run.result === 'done'); else draw();
  }
  function close(done) {
    if (!run) return;
    const r = run, f = ended; run = ended = null; talk.hidden = true; document.body.classList.remove('talking');
    if (ticking) cancelAnimationFrame(ticking); ticking = 0; spans = []; sound.stop();
    if (talk.contains(document.activeElement)) document.activeElement.blur();
    ctx.setPhoneLook?.(false);
    f?.(done && r.result === 'done', r.pending);
  }
  function open(nodes, { test, names, end } = {}) {
    if (run) return false;
    const r = runDialog(nodes, test || (() => true));
    if (r.result) { end?.(true, r.pending); return true; }
    ctx.phone?.close?.();
    run = r; ended = end; name = names || (s => s); talk.hidden = false; document.body.classList.add('talking');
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

  function reloadNodes(nodes) {
    if (!run) return false;
    const changed = run.replace(nodes);
    if (run.result) { close(run.result === 'done'); return true; }
    if (changed) draw();      // the line on screen changed (its words, speaker or choices); a following line alone needs no redraw
    return true;
  }
  return {
    open, close, reloadNodes,
    get talking() { return !!run; },
    // for the close-up (lib/talk.js): whose line it is, its number, whether it is still being typed, the last letter shown,
    // and how far down the screen the box begins
    get speaker() { return run?.node?.who || ''; },
    get line() { return lines; },
    get typing() { return typing(); },
    get char() { return shown ? codes[shown - 1] : 32; },
    get boxTop() { return top; },
    // the three lines of the objective; null hides it
    hud(t, g, m) {
      const hidden = !g; if (hud.hidden !== hidden) hud.hidden = hidden; if (hidden) return;
      if (title.textContent !== t) title.textContent = t; if (goal.textContent !== g) goal.textContent = g; if (more.textContent !== m) more.textContent = m;
    },
  };
}
