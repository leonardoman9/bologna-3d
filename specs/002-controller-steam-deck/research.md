# Ricerca

## Come entra il controller nel gioco
- **Scelta**: `lib/gamepad.js` legge la Gamepad API in un suo `requestAnimationFrame` (il ciclo del gioco si ferma
  in pausa, i menu no) e **genera gli stessi tasti e clic che il gioco già ascolta**. Gli assi analogici passano da
  una piccola porta in `layers/controls.js` (`ctx.padInput`).
- **Perché**: oltre 40 file ascoltano tastiera e mouse per conto proprio; nessuno controlla `isTrusted`, quindi i
  tasti generati arrivano ovunque senza toccarli.
- **Scartato**: un sistema di «azioni» al posto dei tasti (riscrittura di mezzo gioco); un profilo Steam Input
  tastiera+mouse (niente analogico, niente suggerimenti, serve il pointer lock).

## Schermate
- Un tasto generato non clicca un pulsante e non sposta il fuoco: `lib/pad-ui.js` trova la schermata in primo
  piano, muove il fuoco nello spazio, clicca, regola cursori e scorre. Vale per qualsiasi pannello in elenco.

## Suggerimenti
- **Scelta**: `lib/pad-glyphs.js` riscrive i nomi dei tasti nel DOM quando si usa il controller e li rimette quando
  si torna a tastiera/mouse (`MutationObserver`). I testi nei layer restano quelli di oggi.

## Nomi dei tasti
- PlayStation riconosciuto dall’identificativo (054c); su Linux (Steam Deck) L1/R1/L2/R2; altrimenti LB/RB/LT/RT.
  Steam Input presenta il Deck come un pad Xbox, quindi il nome non basta.
