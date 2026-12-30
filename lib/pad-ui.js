// The screens of the game as seen from a controller (lib/gamepad.js): which one is in front, moving the focus about it,
// sliders and scrolling. A new panel only has to be listed here, front-most first.
const LEFT_RIGHT = ['ArrowLeft', 'ArrowRight'], ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const CLOSE = '[data-x], [id$="-close"], .lift-close';
// keys: arrows the screen handles by itself. back: the button B presses, when there is one; otherwise B is Escape
const SCREENS = [
  { sel: '#tutorial-modal' },
  { sel: '.p-full', keys: LEFT_RIGHT, back: '.p-x' },
  { sel: '#note' },
  { sel: '#mission-talk', keys: ARROWS },
  { sel: '#journal-sheet' },
  { sel: '#journal' },
  { sel: '#sit-paper', keys: LEFT_RIGHT },
  { sel: '#sit-menu', back: CLOSE },
  { sel: '#calzolari-lift-panel', back: CLOSE },
  { sel: '#verdi-panel', back: CLOSE },
  { sel: '#shop-panel', back: CLOSE },
  { sel: '#tobacco-panel', back: CLOSE },
  { sel: '#dealer-panel', back: CLOSE },
  { sel: '#bar-panel', back: CLOSE },
  { sel: '#rave-bar', back: CLOSE },
  { sel: '#caffe-panel', back: CLOSE },
  { sel: '#gel-panel', back: CLOSE },
  { sel: '#cinema-bar', back: CLOSE },
  { sel: '#station-bar', back: CLOSE },
  { sel: '#sb-bar', back: CLOSE },
  { sel: '#spawner' },
  { sel: '#menu', back: '#menu-leave-no, #menu-reset-no, [id$="-back"]' },
  { sel: '#poi-panel', outside: '#poi-toggle' },
  { sel: '#photo-ui', kind: 'photo' },
  { sel: '#phone', kind: 'phone', keys: ARROWS, back: '.p-back' },
];
const FOCUSABLE = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [tabindex]';

export const visible = el => !!el && (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }) : el.getClientRects().length > 0);

export function topScreen() {
  for (const def of SCREENS) { const el = document.querySelector(def.sel); if (visible(el)) return { el, def }; }
  return null;
}

// buttons and fields, and whatever else shows a pointing hand: rows and cards that are clicked
function items(root) {
  const out = [];
  for (const el of root.querySelectorAll('*')) {
    if (el.disabled || el.closest('[hidden], [inert]')) continue;
    if (!el.matches(FOCUSABLE) && !(getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement).cursor !== 'pointer' && !el.querySelector(FOCUSABLE))) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || !visible(el)) continue;
    out.push(el);
  }
  return out;
}

export function focused(screen) {
  const a = document.activeElement;
  return a && a !== screen.el && screen.el.contains(a) && visible(a) ? a : null;
}

function focus(el) {
  if (!el.matches(FOCUSABLE)) el.tabIndex = -1;
  el.focus({ preventScroll: true, focusVisible: true });
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

export function focusFirst(screen) {
  if (focused(screen)) return;
  const all = items(screen.el), first = all.find(el => !el.matches('[data-x], [id$="-close"], [id$="-x"], .p-x, .mt-x')) || all[0];
  if (first) focus(first);
}

// sliders and drop-down lists change with left and right instead of passing the focus on
function adjust(el, dx) {
  if (el.matches('input[type="range"]')) {
    const min = +el.min || 0, max = el.max === '' ? 100 : +el.max, step = Math.max(+el.step || 1, (max - min) / 20);
    el.value = Math.max(min, Math.min(max, +el.value + dx * step));
  } else if (el.matches('select')) el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + dx));
  else return false;
  for (const n of ['input', 'change']) el.dispatchEvent(new Event(n, { bubbles: true }));
  return true;
}

// the nearest thing that way; with nothing further on, the focus goes round to the other end
export function move(screen, dx, dy) {
  const from = focused(screen);
  if (!from) return focusFirst(screen);
  if (dx && adjust(from, dx)) return;
  const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, score = Infinity, wrap = null, far = Infinity;
  for (const el of items(screen.el)) {
    if (el === from) continue;
    const b = el.getBoundingClientRect(), x = b.left + b.width / 2 - ax, y = b.top + b.height / 2 - ay, along = x * dx + y * dy;
    // sideways distance counts from the edges, so a wide row under a small button is still "straight below"
    const off = dy ? Math.max(0, b.left - a.right, a.left - b.right) : Math.max(0, b.top - a.bottom, a.top - b.bottom);
    const s = along + off * 3 + Math.abs(dy ? x : y) * .3;
    if (along > 4) { if (s < score) { score = s; best = el; } } else if (s < far) { far = s; wrap = el; }
  }
  const to = best || wrap;
  if (to) focus(to);
}

const scrolls = el => el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY);
let box = null, boxOf = null;
export function scroll(screen, dy) {
  if (boxOf !== screen.el || !box?.isConnected || !visible(box)) {
    boxOf = screen.el; box = null;
    for (let el = focused(screen); el && !box && screen.el.contains(el); el = el.parentElement) if (scrolls(el)) box = el;
    if (!box) box = scrolls(screen.el) ? screen.el : [...screen.el.querySelectorAll('*')].find(el => visible(el) && scrolls(el)) || null;
  }
  box?.scrollBy(0, dy);
}
