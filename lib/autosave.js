// Automatic saving in the browser (localStorage): after every completed mission the progress is written again and a
// small banner at the top says so. The first time a blocking prompt, the same used for the radio, explains how saves work.
export function createAutosave(ctx, write) {
  const banner = document.createElement('div');
  banner.id = 'autosave-banner'; banner.hidden = true; banner.setAttribute('role', 'status'); banner.setAttribute('aria-live', 'polite');
  document.body.append(banner);
  const st = document.createElement('style');
  st.textContent = `#autosave-banner { position: fixed; left: 50%; top: max(14px, env(safe-area-inset-top)); transform: translateX(-50%); z-index: 8; max-width: calc(calc(100vw / var(--ui, 1)) - 24px); padding: 10px 18px; border-radius: 999px; background: #1c1714e6; color: #fff8ee; box-shadow: 0 8px 28px #0007; font: 600 14px/1.25 system-ui, sans-serif; text-align: center; pointer-events: none; }
#autosave-banner[hidden], body.photo-mode #autosave-banner { display: none; }
#autosave-banner[data-state=saved] { background: #1f6b3ae6; }
#autosave-banner[data-state=error] { background: #8f3722e6; }`;
  document.head.append(st);
  let token = 0, hideT = 0, explainT = 0;
  function show(text, state) { clearTimeout(hideT); banner.textContent = text; banner.dataset.state = state; banner.hidden = false; }
  function hide() { banner.hidden = true; }
  function explain() {
    return ctx.tutorial?.show({
      id: 'salvataggio',
      title: 'Salvataggio automatico',
      text: 'I progressi si salvano da soli nel browser: dopo ogni missione completata compare in alto «Salvataggio automatico: in corso...» e poi «Salvataggio automatico: completato».\n\nPer tenere una copia su file, apri il menu con Esc e usa «Esporta salvataggio»; per rimetterla usa «Importa salvataggio». I salvataggi sono separati tra Modalità Storia, Gioco Libero e Debug.',
    });
  }
  async function run({ label = 'Salvataggio automatico', explain: withTutorial = true } = {}) {
    const id = ++token;
    clearTimeout(explainT);
    show(`${label}: in corso...`, 'saving');
    await new Promise(r => setTimeout(r, 320));
    if (id !== token) return;
    let ok = true;
    try { write(); } catch (e) { ok = false; console.warn('salvataggio', e); }
    if (id !== token) return;
    if (!ok) { show(`${label}: non riuscito`, 'error'); hideT = setTimeout(hide, 3000); return; }
    show(`${label}: completato`, 'saved');
    hideT = setTimeout(hide, 2400);
    if (withTutorial) explainT = setTimeout(() => { if (id === token) explain(); }, 900);
  }
  return { run, explain, get busy() { return !banner.hidden && banner.dataset.state === 'saving'; } };
}
