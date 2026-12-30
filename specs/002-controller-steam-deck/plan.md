# Implementation Plan: Controller e Steam Deck

**Branch**: `feat/controller-steamdeck` | **Date**: 2026-12-30 | **Spec**: [spec.md](spec.md)

## Summary
Il controller genera i tasti e i clic che il gioco già capisce; assi analogici da una porta in `controls.js`; un
navigatore comune per le schermate; i nomi dei tasti riscritti a schermo. Vedi [research.md](research.md) e
[contracts/mappatura.md](contracts/mappatura.md).

## Technical Context
**Language**: JavaScript ES module, nessuna dipendenza. **Target**: Chrome/Chromium su Steam Deck (1280×800) e
desktop. **Storage**: nessuno. **Testing**: solo manuale dell’autore ([quickstart.md](quickstart.md)).
**Costo**: nessun lavoro senza controller collegato; con controller, una lettura per frame, ricerca della schermata
ogni 100 ms.

## Constitution Check
- I, II, VII, XI, XIV: non toccati. III: nessun disegno nuovo. XII: nessuna impostazione cambia da sola.
- XIII: caricato con `import()` protetto; un errore non ferma il gioco.
- **IV (verificato nel gioco): deroga** richiesta dall’autore, che prova lui. VI: approvazione delegata dall’autore.

## Project Structure
- `lib/gamepad.js` (nuovo): lettura, mappatura, contesti, dispositivo attivo.
- `lib/pad-ui.js` (nuovo): schermata in primo piano, fuoco, clic, cursori, scorrimento.
- `lib/pad-glyphs.js` (nuovo): nomi dei tasti a schermo.
- `layers/controls.js`: porta `ctx.padInput`, niente cattura del mouse col controller.
- `lib/radio-wheel.js`, `lib/phone-map.js`: scelta della ruota e spostamento della mappa senza mouse.
- `lib/commands-menu.js`: scheda dei comandi del controller.
- `main.js`: avvio.
