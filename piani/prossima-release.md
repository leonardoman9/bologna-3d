# Release target: la prossima versione (proposta 0.4.0)

Senza data. Aggiornata il 27/12. Il dettaglio di ciò che è fatto è in `CHANGELOG-next.json`.

## Deve esserci (deciso dall’autore)
- [~] I messaggi di prova in `layers/missions.js` spariscono da soli ora che c’è la storia (provato in automatico).
- [~] La **prima missione** di Pizza Mafia, con il motore delle missioni (da provare; mancano i dialoghi dell’autore).
- [ ] Le correzioni decise qui sotto.
- [ ] **Menu delle missioni** (J) fatto per bene (voce in `TODO.md`).
- [ ] **Salvataggi:** decidere cosa salvare (inventario e il resto, voce in `TODO.md`) e salvarlo.

- [ ] **Menu principale** con Modalità Storia e Gioco Libero, debug a `/play/debug` (voce in `TODO.md`).

## Fatto, già in `develop`
- [x] Motore delle missioni, app Messaggi, esporta e importa salvataggio.
- [x] Spari ed esplosioni: gli automobilisti reagiscono; la gente in panico scappa in modi diversi.
- [x] Niente code infinite; folla a gruppi piccoli. (provato)
- [x] Radio: più auto accese, stesso volume, ognuna resta sulla sua, niente sovrapposizioni. (provato)
- [x] Scaravilli: passaggi, colonne e volte. (provato)
- [x] Persone in braccio su scale e sottopassaggi. (provato)
- [x] Scale viste dai sottopassaggi. (provato)
- [x] Tavolini e sedie non più sospesi. (provato)
- [x] Sotto terra: razzi, rumori, oggetti e persone restano al loro piano.
- [x] Semafori, fermate, lampioni e panchine fuori dalla carreggiata; muri invisibili tolti.
- [x] Sangue più realistico.

## Correzioni ancora da fare (proposte per questa versione)
- [ ] Auto che scappano con la guida vera, non manovre finte.
- [ ] Voci e animazioni del panico.
- [ ] Fori e danni dei proiettili.
- [ ] Piani veri: camminare, veicoli e muri sotto terra.
- [ ] Vetro e sua rottura più realistici.
- [ ] Protezioni raccolte in `lib/protection.js`, sempre attive.
- [ ] Forme scure e fuoco attraverso il soffitto dopo un razzo nel sottopasso.
- [ ] Sottopasso che non si buca (da riprodurre).
- [ ] Treni troppo bui di notte.

## Proposte per dopo
- Marciapiedi rialzati e auto parcheggiate a metà sopra.
- Piani di piazza Verdi e largo Respighi.
- Menu impostazioni fatto bene.
- Dalla missione 2 alla 7, con la polizia (`piani/missioni-pizza-mafia.md`).

## Scaletta (proposta, nessun agente lanciato)

Due agenti alla volta; ogni onda finisce in `develop` e con «cosa provare».

| Onda | Agente A | Agente B |
|---|---|---|
| 1 | Motore delle missioni (con salvataggio) | Auto che scappano; treni di notte |
| 2 | Missione 1, con Marco in pizzeria | `lib/protection.js`, poi voci e animazioni del panico (stessi file) |
| 3 | Fori dei proiettili; razzi nel sottopasso | Piani veri |
| 4 | Vetro | Collaudo di tutta la versione, poi release |

Se si vuole uscire prima: dopo l’onda 2, rimandando piani veri e vetro.

Servono dall’autore: i dialoghi della missione 1 (`lib/story/testi/01-studenti.md`), la scelta delle voci tra i campioni proposti, dove non si buca il sottopasso.
