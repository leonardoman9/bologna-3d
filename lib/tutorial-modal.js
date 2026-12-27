// Tutorial prompts are acknowledged explicitly. Ordinary phone notifications still use notify.js.
import { saveKey } from './game-mode.js';

export function tutorialModal({ pause, resume }) {
  const box = document.createElement('dialog');
  box.id = 'tutorial-modal';
  box.setAttribute('aria-labelledby', 'tutorial-title');
  box.setAttribute('aria-describedby', 'tutorial-text');
  box.innerHTML = '<div class="tutorial-panel"><h2 id="tutorial-title"></h2><p id="tutorial-text"></p><button type="button" autofocus>OK</button></div>';
  const title = box.querySelector('h2'), text = box.querySelector('p'), ok = box.querySelector('button');
  document.body.append(box);
  const css = document.createElement('style');
  css.textContent = `
#tutorial-modal { padding: 0; border: 0; border-radius: 16px; max-width: calc(100vw - 24px); max-height: calc(100dvh - 24px); background: transparent; overflow: auto; }
#tutorial-modal::backdrop { background: #211710b8; }
#tutorial-modal .tutorial-panel { background: var(--paper); color: var(--ink); width: min(460px, calc(100vw / var(--ui, 1) - 30px)); padding: 24px; box-shadow: 0 12px 48px #2b1d1680; }
#tutorial-modal h2 { margin: 0 0 8px; color: var(--brick); font-size: 24px; }
#tutorial-modal p { margin: 0 0 20px; font-size: 17px; line-height: 1.5; white-space: pre-line; }
#tutorial-modal button { display: block; width: 100%; min-height: 48px; background: var(--brick); color: #fff8ee; font-weight: 700; font-size: 18px; }
#tutorial-modal button:hover { background: #8f3722; }
`;
  document.head.append(css);

  const queue = [], seen = new Set();
  let active = null, pressed = null;
  const acknowledged = key => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  };
  function present() {
    active = queue.shift();
    title.textContent = active.title;
    text.textContent = active.text;
    pressed = null;
    ok.focus({ preventScroll: true });
  }
  function acknowledge() {
    if (!active) return;
    if (active.key) {
      seen.add(active.key);
      try { localStorage.setItem(active.key, '1'); } catch {}
    }
    if (queue.length) return present();
    active = null;
    pressed = null;
    box.close();
    resume();
  }

  // Escape cannot dismiss a tutorial. The game receives neither the OK keystroke nor any other input behind the modal.
  box.addEventListener('cancel', e => e.preventDefault());
  ok.addEventListener('click', acknowledge);
  for (const n of ['keydown', 'keyup', 'keypress']) {
    addEventListener(n, e => {
      if (!active) return;
      e.stopImmediatePropagation();
      if (e.key === 'Tab') return; // the dialog's native focus trap
      e.preventDefault();
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.type === 'keydown' && !e.repeat && document.activeElement === ok) pressed = e.key;
      if (e.type === 'keyup' && e.key === pressed) acknowledge();
    }, true);
  }
  // Native modal inertness also prevents clicks through the backdrop. Swallow pointer input at window level
  // if an already captured pointer (for example a touch joystick) is still directed at the canvas.
  for (const n of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'wheel', 'touchstart', 'touchmove', 'touchend', 'contextmenu']) {
    addEventListener(n, e => {
      if (!active || box.contains(e.target)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, { capture: true, passive: false });
    box.addEventListener(n, e => e.stopPropagation());
  }
  return {
    get open() { return !!active; },
    show({ id, title, text }) {
      const key = id ? saveKey(`bologna-prompt-${id}`) : null;
      if (key && (seen.has(key) || active?.key === key || queue.some(item => item.key === key) || acknowledged(key))) return false;
      queue.push({ key, title, text });
      if (!active) {
        pause();
        box.showModal();
        present();
      }
      return true;
    },
  };
}
