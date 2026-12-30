---
description: "Task per l'interruttore della distruzione"
---

# Tasks: Interruttore della distruzione

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/damage-switch.md, quickstart.md

**Agente**: tutti Claude, da solo e senza subagent (piano approvato). I percorsi sono relativi
alla radice del progetto. Regola comune ai controlli: `import { destructionOn } from
'../lib/damage-switch.js'` (o `./` da `lib/`); se è falso la funzione risponde come quando non
c'è niente da rompere.

## Phase 1: Setup

- [ ] T001 Ricreare la copia di stage in `/private/tmp/bologna-work/stage` da `develop`, con
  `specs/`, e servirla con `PORT=8150 python3 tools/serve.py`; annotare l'esito di
  `node test/run.mjs` e `node test/piani.mjs` prima di toccare il codice, e le prestazioni con
  `node tools/perf.mjs prima-interruttore` a Mac fermo (agente: Claude)

## Phase 2: Foundational

- [X] T002 Creare `lib/damage-switch.js` con `destructionOn()` e `setDestruction(on)` come in
  `contracts/damage-switch.md`: chiave `bologna-distruzione`, `'0'` = spenta, assente = accesa,
  valore tenuto in memoria, `localStorage` in `try`, importabile in Node (agente: Claude)

## Phase 3: User Story 1 - Giocare con la città intera (P1) 🎯 MVP

**Prova indipendente**: con la voce spenta, razzi e urti non cambiano la struttura; arredi e
vetri si rompono.

- [ ] T003 [US1] Scrivere `test/damage-switch.mjs` con `open()` di `test/chrome.mjs` sul server
  di stage: spegne la distruzione, spara 30 razzi e fa 10 urti in auto ripartiti tra muro, strada, torre,
  edificio curato, solaio, colonna e muro della stazione, colpisce un balcone, controlla che fori, crateri, danno delle torri e nicchie non
  cambino, che un lampione e un vetro si rompano e che la console sia pulita. Ora deve fallire
  (agente: Claude)
- [X] T004 [US1] In `layers/controls.js`, accanto a «Modalità navigatore», voce «Distruzione» con
  due bottoni «Sì»/«No» (`#menu-destruction`), collegata a `setDestruction` e aggiornata da
  `syncMenu()` (agente: Claude)
- [X] T005 [US1] In `layers/breach.js`: uscire da `hit(e)` se spenta; negli adattatori,
  `breakVerticalAdapter` non fa nulla e `deeperAdapter` risponde falso solo quando `door` manca
  (le porte dei varchi già aperti restano usabili) (agente: Claude)
- [X] T006 [US1] In `lib/weapon-bazooka.js`, se spenta: non entrare nel ramo `ctx.breach.hit` che
  imposta `opened = true` (così restano segno nero, detriti e onda d'urto sul muro) e non
  chiamare `shatter()` nel ramo del colpo che non trova un muro (agente: Claude)
- [X] T007 [P] [US1] In `lib/breach-hit.js`, `commitDamage()` risponde `null` se spenta
  (agente: Claude)
- [X] T008 [P] [US1] In `lib/craters.js`, `make()` risponde `null` se spenta (agente: Claude)
- [X] T009 [P] [US1] In `layers/towers.js`, `hit()` risponde `false` se spenta, prima di contare
  danno o disegnare crepe; un crollo già iniziato continua (agente: Claude)
- [X] T010 [P] [US1] In `lib/breach-curated.js`, `carve()` e `breakShut()` rispondono `false` se
  spenta; verificare che `lib/breach-fronts.js` non apra interni per altre strade (agente: Claude)
- [X] T011 [P] [US1] In `lib/shatter.js`, `breakthrough()` risponde `0` se spenta (agente: Claude)
- [X] T012 [P] [US1] In `lib/binari-damage.js`, `wall()` e `ceiling()` rispondono `false` se
  spenta; rotaie, cartelli e oggetti restano come oggi (agente: Claude)
- [X] T013 [P] [US1] In `layers/destruction.js`, se spenta `scar()` non segna i muri e `burst()`
  non stacca mattoni; il vetro si incrina come oggi (agente: Claude)
- [X] T014 [P] [US1] In `layers/colonne.js`, se spenta `punch`, scheggiatura e crollo non fanno
  nulla, e una colonna colpita da urto o scoppio (`ctx.breakables.hit` in `layers/fire.js`) resta
  solida, senza `r` negativo né `off` (agente: Claude)
- [X] T015 [P] [US1] In `layers/buildings.js`, se spenta `ctx.balconies.hit` salta i pezzi con
  `kind === 'balcony'` (restano attaccati, non entrano in `fallen`); tende, tubi e insegne
  (`awning`, `pipe`, `board`) cadono come oggi (agente: Claude)
- [ ] T016 [US1] Far passare `node test/damage-switch.mjs`; per ogni foro rimasto, trovare la
  funzione che lo apre e aggiungerla alla tabella di `research.md` (agente: Claude)

## Phase 4: User Story 2 - Riaccenderla senza ricaricare (P2)

**Prova indipendente**: spegnere, sparare, riaccendere, sparare nello stesso punto.

- [ ] T017 [US2] Aggiungere a `test/damage-switch.mjs`: riaccesa, lo stesso muro si apre e nasce
  un cratere; spegnendo, un foro già aperto resta attraversabile; a parità di colpo, da spenta e da accesa,
  feriti, spinta, incendi e danni ai veicoli coincidono (agente: Claude)

## Phase 5: User Story 3 - La scelta resta (P3)

**Prova indipendente**: spegnere, ricaricare, ripristinare i predefiniti.

- [X] T018 [US3] In `layers/controls.js`, il ripristino dei predefiniti chiama
  `setDestruction(true)` e rimuove `bologna-distruzione` (agente: Claude)
- [ ] T019 [US3] Aggiungere a `test/damage-switch.mjs`: default acceso, scelta ricordata dopo il
  ricaricamento, ripristino che riaccende (agente: Claude)

## Phase 6: Polish

- [ ] T020 `node test/run.mjs`, `node test/piani.mjs`, `node test/breach-curated.mjs`;
  confrontare con T001; `node tools/perf.mjs dopo-interruttore`, alternando prima e dopo più
  volte nella stessa sessione; dopo 30 razzi a voce spenta nessuno scatto oltre 50 ms dovuto a
  fori o interni (agente: Claude)
- [X] T021 Prova nel gioco come in `quickstart.md`, con immagini, da dentro e da fuori e su ogni
  piano, anche in modalità Storia; console pulita (agente: Claude)
- [X] T022 Regola per il codice futuro in `CONTRACT.md`; `TODO.md` a `[~]` con i file toccati;
  riga con `node tools/changelog.mjs --next --feature "Nel menu si può spegnere la distruzione"`,
  spostata al suo posto in `CHANGELOG-next.json` (agente: Claude)
- [ ] T023 Portare su `develop` e, dopo la verifica, segnare la voce
  `interruttore-della-distruzione-nelle-impostazion` con `tools/release-plan.mjs` (agente: Claude)

## Dipendenze

T001 → T002 → T003 → T004–T015 → T016 → US2 → US3 → T020–T023.
T018 modifica lo stesso file di T004.

**In parallelo** (file diversi): T007–T015. Con un solo agente si fanno in fila.

## Strategia

Prima US1 (T001–T016): è già usabile. Poi US2 e US3, che sono prove e ripristino.

## Stato al 29/12: chiuso

Collaudo nel gioco fatto dal proprietario. Le misure di prestazioni (T001, T020) sono spostate
nel task «Passata di ottimizzazione prima di rilasciare la 0.4.3». La prova automatica (T003,
T016, T017, T019) è abbandonata per scelta del proprietario.
