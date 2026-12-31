// Controller and Steam Deck (specs/002-controller-steam-deck, the mapping is in contracts/mappatura.md). The buttons
// become the very keys and clicks the game already listens to, so a new command needs one line here and nothing else;
// sticks and triggers go through ctx.padInput (layers/controls.js). It reads the pad on a frame loop of its own,
// because menus must answer while the game is paused.
import { topScreen, focused, focusFirst, move, scroll, visible } from './pad-ui.js';
import { initPadGlyphs } from './pad-glyphs.js';

const A = 0, B = 1, X = 2, Y = 3, L1 = 4, R1 = 5, L2 = 6, R2 = 7, VIEW = 8, MENU = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, COUNT = 16;
const DEAD = .18, HOLD = 450;
const KEY = { Space: ' ', ShiftLeft: 'Shift' };
const keyOf = code => KEY[code] || (code.startsWith('Key') ? code.slice(3).toLowerCase() : code);

export function initPad(ctx) {
  if (!navigator.getGamepads) return;
  const canvas = ctx.renderer.domElement, glyphs = initPadGlyphs();
  const down = new Array(COUNT).fill(false), release = new Array(COUNT).fill(null), value = new Float32Array(COUNT);
  const stick = { lx: 0, ly: 0, rx: 0, ry: 0 };
  let active = false, running = false, last = 0, screen = null, looked = 0, shown = null, repeatAt = 0, navDir = 0, current = -1;

  const css = document.createElement('style');
  css.textContent = `body.pad { cursor: none; } body.pad :focus { outline: 3px solid #ffb02e !important; outline-offset: 2px; }
body.pad.map-open::after { content: '+'; position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3; pointer-events: none; font: 600 34px system-ui, sans-serif; color: #fff; text-shadow: 0 0 4px #000; }`;
  document.head.append(css);

  // ---- what the game hears
  const target = () => (screen && document.activeElement) || document.body;
  const send = (type, code, el = target()) => el.dispatchEvent(new KeyboardEvent(type, { code, key: keyOf(code), bubbles: true, cancelable: true }));
  const key = code => { send('keydown', code); return () => send('keyup', code); };
  const tap = code => { key(code)(); };
  const mouse = (button, buttons) => {
    canvas.dispatchEvent(new MouseEvent('mousedown', { button, buttons, bubbles: true, cancelable: true }));
    return () => canvas.dispatchEvent(new MouseEvent('mouseup', { button, bubbles: true, cancelable: true }));
  };
  // one thing on a press, another when held
  const tapOrHold = (short, long) => {
    let held = null, timer = setTimeout(() => { timer = 0; held = long() || null; }, HOLD);
    return cancelled => { if (timer) { clearTimeout(timer); if (!cancelled) short(); } else held?.(); };
  };
  const contextClick = () => {
    const at = { button: 2, clientX: innerWidth / 2, clientY: innerHeight / 2, pointerId: 1, pointerType: 'mouse', bubbles: true };
    canvas.dispatchEvent(new PointerEvent('pointerdown', at)); canvas.dispatchEvent(new PointerEvent('pointerup', at));
  };

  // ---- where the player is, which decides what a button means
  const shownId = id => visible(document.getElementById(id));
  function context() {
    if (ctx.wheels?.some(w => w.open)) return 'wheel';
    if (screen) return screen.def.kind || 'ui';
    if (ctx.mode === 'fly') return 'map';
    if (shownId('traindrive') || shownId('trainkeys')) return 'train';
    if (shownId('sit-bar')) return 'foot';
    return ctx.driver && ctx.driver.kind !== 'walk' ? 'drive' : 'foot';
  }

  // ---- A on a screen: what a finger would do (some buttons want to be held), then what Enter would
  function choose() {
    const el = focused(screen);
    if (!el) { focusFirst(screen); return null; }
    const pointer = type => el.dispatchEvent(new PointerEvent(type, { button: 0, pointerId: 1, pointerType: 'mouse', bubbles: true, cancelable: true }));
    pointer('pointerdown');
    const free = send('keydown', 'Enter', el);
    return cancelled => { pointer('pointerup'); send('keyup', 'Enter', el); if (free && !cancelled && el.isConnected) el.click(); };
  }
  function back() {
    const { el, def } = screen;
    if (def.outside) { document.querySelector(def.outside)?.click(); return null; }
    const b = def.back && [...el.querySelectorAll(def.back)].find(visible);
    if (b) { b.click(); return null; }
    return key('Escape');
  }
  const arrow = (dx, dy) => {
    const code = dx < 0 ? 'ArrowLeft' : dx > 0 ? 'ArrowRight' : dy < 0 ? 'ArrowUp' : 'ArrowDown', el = focused(screen);
    // the screen's own arrows where it has them; a slider is ours either way, because a made-up key does not move it
    if (screen.def.keys?.includes(code) && !el?.matches('input[type="range"], select')) tap(code); else move(screen, dx, dy);
  };

  // ---- a button goes down: returns what to do when it comes up
  function press(i) {
    const where = context();
    if (i === MENU) return key('Escape');      // never on a hold: a long Menu press is the Deck's own switch to mouse mode
    if (where === 'wheel') return i === B ? key('Escape') : null;
    if (where === 'ui' || where === 'phone') {      // the D-pad repeats: see navigate()
      if (i === A) return choose();
      if (i === B) return back();
      if (i === VIEW && where === 'phone') return tapOrHold(() => tap('KeyM'), () => key('KeyJ'));
      return null;
    }
    if (where === 'photo') return i === A ? choose() : i === B ? key('KeyK') : null;
    if (i === VIEW) return tapOrHold(() => tap('KeyM'), () => key('KeyJ'));
    if (where === 'map') {
      if (i === A) ctx.padInput?.pick?.();
      else if (i === B) return key('KeyM');
      else if (i === X) contextClick();
      else if (i === Y) document.querySelector('#poi-toggle')?.click();
      return null;
    }
    if (i === UP) return tapOrHold(() => tap('KeyP'), () => key('KeyU'));
    if (i === DOWN) return key('KeyN');
    if (i === A) return key('Space');
    if (i === X) return key('KeyE');
    if (where === 'train') return i === L1 ? key('KeyA') : i === R1 ? key('KeyD') : i === Y ? key('KeyV') : i === L3 ? key('KeyH') : i === LEFT ? key('KeyO') : i === RIGHT ? key('KeyL') : null;
    if (where === 'drive') return i === B ? key('KeyC') : i === Y ? tapOrHold(() => tap('KeyV'), () => key('KeyL')) : i === L1 ? key('KeyQ') : i === R1 ? key('ShiftLeft') : i === L3 ? key('KeyH') : i === R3 ? tapOrHold(() => tap('KeyI'), () => key('KeyR')) : i === LEFT ? key(shownId('eat-bar') ? 'KeyX' : 'KeyT') : i === RIGHT ? key('KeyB') : null;
    if (i === B) return key('KeyC');
    if (i === Y) return key('KeyG');
    if (i === L1) return key('Tab');
    if (i === R1) return key('KeyR');
    if (i === R2) return ctx.weapons?.aiming ? mouse(0, 2) : key('KeyQ');
    if (i === L2) return mouse(2, 2);
    if (i === L3) { if (ctx.padInput) ctx.padInput.run = !ctx.padInput.run; tap('ShiftLeft'); return null; }
    if (i === R3) return tapOrHold(() => tap('KeyI'), () => key('KeyZ'));
    if (i === LEFT) return key(shownId('sit-bar') ? 'KeyO' : shownId('eat-bar') ? 'KeyX' : 'KeyT');
    if (i === RIGHT) return key('KeyB');
    return null;
  }

  // ---- D-pad (and the left stick where it does not walk) over a screen, repeating while held
  function navigate(where, now) {
    if (where !== 'ui' && where !== 'phone' && where !== 'photo') { navDir = 0; return; }
    let dir = down[UP] ? UP : down[DOWN] ? DOWN : down[LEFT] ? LEFT : down[RIGHT] ? RIGHT : 0;
    if (!dir && where === 'ui' && Math.max(Math.abs(stick.lx), Math.abs(stick.ly)) > .6)
      dir = Math.abs(stick.ly) > Math.abs(stick.lx) ? (stick.ly < 0 ? UP : DOWN) : (stick.lx < 0 ? LEFT : RIGHT);
    if (!dir) { navDir = 0; return; }
    if (dir === navDir && now < repeatAt) return;
    repeatAt = now + (dir === navDir ? 120 : 380); navDir = dir;
    arrow(dir === LEFT ? -1 : dir === RIGHT ? 1 : 0, dir === UP ? -1 : dir === DOWN ? 1 : 0);
  }

  // ---- sticks and triggers
  const curve = v => v * Math.abs(v);
  function analogue(where, dt) {
    const P = ctx.padInput; if (!P) return;
    const { lx, ly, rx, ry } = stick, lt = value[L2], rt = value[R2];
    P.x = P.y = 0;
    if (where === 'foot' || where === 'phone' || where === 'map') { P.x = lx; P.y = ly; }
    else if (where === 'drive' || where === 'train') { P.x = lx; P.y = lt - rt; }
    if (where === 'foot' || where === 'drive' || where === 'train') { if (rx || ry) P.look?.(curve(rx) * 3.2 * dt, curve(ry) * 2.2 * dt); }
    else if (where === 'map') P.map?.(curve(rx) * innerHeight * .5 * dt, curve(ry) * innerHeight * .4 * dt, Math.exp((lt - rt) * 1.6 * dt));
    else if (where === 'photo') P.photo?.(rx, ry, lx, ly, lt - rt, dt);
    else if (where === 'wheel') { const left = Math.hypot(lx, ly) > Math.hypot(rx, ry); for (const w of ctx.wheels) if (w.open) w.aim(left ? lx : rx, left ? ly : ry); }
    else if (screen) {
      const map = screen.el.querySelector('.p-canvas');
      if (map?.padPan && visible(map)) {
        if (rx || ry) map.padPan(rx * 420 * dt, ry * 420 * dt);
        if (lt || rt) { const r = map.getBoundingClientRect(); map.dispatchEvent(new WheelEvent('wheel', { deltaY: (lt - rt) * 700 * dt, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, cancelable: true })); }
      } else if (ry) scroll(screen, ry * 700 * dt);
    }
  }

  // ---- which device is in use
  function letGo() {
    for (let i = 0; i < COUNT; i++) { const r = release[i]; release[i] = null; r?.(true); }
    const P = ctx.padInput; if (P) P.x = P.y = 0;
  }
  function use(on, pad) {
    if (on === active) return;
    active = on;
    if (!on) letGo();
    const P = ctx.padInput; if (P) { P.active = on; if (on) P.takeOver?.(); else P.run = false; }
    const style = !pad ? 'xbox' : /054c|dualsense|dualshock/i.test(pad.id) ? 'ps' : /28de/i.test(pad.id) || /Linux/.test(navigator.userAgent) ? 'deck' : 'xbox';
    document.body.classList.toggle('pad', on); document.body.classList.toggle('pad-ps', on && style === 'ps');
    glyphs.set(on, style);
    if (!on) shown = null;
  }
  const real = e => { if (active && e.isTrusted && (e.type !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 2)) use(false); };
  for (const n of ['keydown', 'pointerdown', 'pointermove', 'wheel']) addEventListener(n, real, { capture: true, passive: true });

  // ---- the loop, only while a controller is plugged in
  const zone = (x, y, set) => { const m = Math.hypot(x, y), k = m > DEAD ? Math.min(1, (m - DEAD) / (1 - DEAD)) / m : 0; stick[set + 'x'] = x * k; stick[set + 'y'] = y * k; };
  function frame(now) {
    const pads = navigator.getGamepads();
    // of several controllers, the one last touched leads
    for (let i = 0; i < pads.length; i++) if (pads[i] && i !== current && pads[i].buttons.some(b => b.pressed)) { letGo(); current = i; }
    let pad = pads[current];
    if (!pad) { current = -1; for (let i = 0; i < pads.length; i++) if (pads[i]) { current = i; pad = pads[i]; break; } }
    if (!pad) { running = false; down.fill(false); use(false); return; }
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    zone(pad.axes[0] || 0, pad.axes[1] || 0, 'l'); zone(pad.axes[2] || 0, pad.axes[3] || 0, 'r');
    let touched = Math.hypot(stick.lx, stick.ly) > .25 || Math.hypot(stick.rx, stick.ry) > .25, pressed = 0, lifted = 0;
    for (let i = 0; i < COUNT; i++) {
      const b = pad.buttons[i], v = b ? b.value : 0, is = !!b && (b.pressed || v > .3);
      value[i] = v > .06 ? v : 0;
      if (is && !down[i]) { pressed |= 1 << i; touched = true; } else if (!is && down[i]) lifted |= 1 << i;
      down[i] = is;
    }
    if (touched) use(true, pad);
    if (!active) return;
    if (pressed || now - looked > 100) {
      looked = now; screen = topScreen();
      // a screen that has just come up gets a selection, so that A has something to act on
      if ((screen?.el || null) !== shown) { shown = screen?.el || null; if (screen) focusFirst(screen); else document.activeElement?.blur?.(); }
    }
    for (let i = 0; i < COUNT; i++) {
      if (lifted & (1 << i)) { const r = release[i]; release[i] = null; r?.(); }
      if (pressed & (1 << i)) { release[i] = press(i); screen = topScreen(); }
    }
    const where = context();
    navigate(where, now);
    analogue(where, dt);
  }
  const start = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
  addEventListener('gamepadconnected', start);
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
  if ([...navigator.getGamepads()].some(Boolean)) start();
}
