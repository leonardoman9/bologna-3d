// «Dimensione interfaccia»: one factor for everything drawn over the city, kept on this device. It is CSS zoom, so text and
// boxes are laid out again (sharp, and clicks fall where one sees them); every piece stays anchored to its corner.
// Not scaled: the crosshair and the pin, which belong to a point of the view.
// A new piece of HUD is added to ROOTS; its `vw`/`vh` limits are written `calc(…vw / var(--ui, 1))`, and a length measured
// on screen (getBoundingClientRect, clientX) is divided by uiScale() before going back into a style.
export const STEPS = [75, 90, 100, 115, 130, 150];
const ROOTS = ['#quickhelp', '#minimap', '#minimap-info', '#street-now', '#poi-menu', '#tobacco-hud', '#autosave-banner', '#drive', '#drivekeys', '#drivepad',
  '#traindrive', '#trainkeys', '#trainpad', '#transit-hud', '#car-radio-card', '#mission-hud', '#notices', '#on-air', '#music-banner',
  '#rb-toast', '#rb-status', '#eat-bar', '#high-note', '#cinema-act', '#sb-act', '#sit-look', '#sit-bar', '#sit-say', '#tower-steps',
  '#weapon-chip', '#weapon-reload', '#punch', '#act', '#hint', '#stick', '.reward', '#tobacco-panel', '#shop-panel', '#spawner',
  '#caffe-panel', '#gel-panel', '#cinema-bar', '#rave-bar', '#sb-bar', '#bar-panel', '#sit-menu', '#sit-paper', '#dealer-panel',
  '#station-bar', '#verdi-panel', '#phone', '#journal > *', '#note > *', '#mission-talk > *', '#menu > *', '#photo-ui', '#tutorial-modal > *'];

let chosen = 100; try { chosen = +localStorage.getItem('bologna-ui') || 100; } catch {}
let applied = 1;
export const uiScale = () => applied;
export const uiChosen = () => chosen;
function apply() {
  // a small screen cannot take the large sizes: nothing may leave it
  const k = Math.min(chosen / 100, Math.max(1, Math.min(innerWidth / 340, innerHeight / 440)));
  if (k === applied) return false;
  applied = k; document.documentElement.style.setProperty('--ui', k); return true;
}
export function setUiScale(percent) {
  chosen = Math.max(75, Math.min(150, +percent || 100)); try { localStorage.setItem('bologna-ui', String(chosen)); } catch {}
  if (apply()) dispatchEvent(new Event('resize'));      // canvases (the minimap) are measured again
}
const css = document.createElement('style'); css.textContent = `${ROOTS.join(', ')} { zoom: var(--ui, 1); }
:is(${ROOTS.join(', ')}) :is(${ROOTS.join(', ')}) { zoom: 1; }`;      // (one inside another is scaled once) document.head.append(css);
addEventListener('resize', apply);
apply();
