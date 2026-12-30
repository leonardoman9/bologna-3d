# Implementation Plan: Interruttore della distruzione

**Branch**: `develop` | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md)

## Summary

Voce «Distruzione: sì/no» nel menu. Un modulo tiene la scelta; le funzioni che rompono la
struttura la leggono e, se spenta, rispondono come se non ci fosse niente da rompere. Dettagli
in [research.md](research.md).

## Technical Context

**Language/Version**: JavaScript a moduli, senza build

**Primary Dependencies**: Three.js in `vendor/`; nessuna nuova

**Storage**: `localStorage`

**Testing**: Node e Chrome headless (`test/`)

**Target Platform**: browser desktop (e touch)

**Project Type**: gioco web

**Performance Goals**: accesa, costo invariato; spenta, meno lavoro dopo gli scoppi

**Constraints**: un confronto booleano per colpo, nessuna allocazione, nessuno shader nuovo

**Scale/Scope**: 1 modulo nuovo, circa 11 file toccati, 1 prova nuova

## Constitution Check

| Principio | Esito |
|---|---|
| I. Tutto come la strada | Eccezione voluta e scelta dal giocatore; default acceso |
| II. Una sola fonte | Uno stato solo; controllo nelle funzioni comuni, non nei chiamanti |
| III. Prestazioni misurate | `tools/perf.mjs` prima e dopo nella stessa sessione |
| IV. Verificato nel gioco | [quickstart.md](quickstart.md) |
| V. Pezzi piccoli | Tre passi, sotto |
| VI. Scelte dell'autore | Specifica e piano approvati; colonne: restano intere |
| VII, XIV. Autonomo, autori umani | Nessun asset |
| IX. Come lavorare | Claude da solo, senza subagent: punti sparsi e legati alla distruzione |
| X, XII. Salvataggi, niente scelte automatiche | Salvataggi intatti; cambia solo a mano |
| XI, XIII. Qualità, guasti | Nessuna grafica nuova; senza `localStorage` funziona lo stesso |

Ricontrollo dopo il disegno: nessuna violazione ulteriore.

## Project Structure

```text
specs/001-interruttore-distruzione/  spec, plan, research, data-model, contracts, quickstart
lib/damage-switch.js                 nuovo
layers/controls.js                   voce del menu e ripristino
layers/breach.js, towers.js, destruction.js, colonne.js, buildings.js
lib/breach-hit.js, craters.js, breach-curated.js, shatter.js, binari-damage.js, weapon-bazooka.js
test/damage-switch.mjs               nuovo
CONTRACT.md, TODO.md, CHANGELOG-next.json
```

## Passi

1. Stato, voce del menu, ripristino.
2. Controlli nelle funzioni di rottura, un sistema per volta.
3. Prova nuova, prove esistenti, prova nel gioco, documenti.
