# Contratto: `lib/damage-switch.js`

- `destructionOn()` → booleano; letto in memoria, senza allocazioni né accessi al browser.
- `setDestruction(on)` → cambia lo stato e lo salva; senza `localStorage` vale per la sessione.
- Si importa anche in Node (senza `localStorage`): vale acceso.

Regola per il codice futuro (da copiare in `CONTRACT.md`): una funzione che toglie o segna
struttura (muri, pavimenti, solai, strada, torri) controlla `destructionOn()` e, se spenta,
risponde come quando non c'è niente da rompere.
