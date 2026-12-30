# Task (registro della notte)

- [-] T000 La 0.4.3 così com'era non superava il confronto (guida: blocchi oltre 50 ms da 2 a 14, fino a 265 ms): PR 159 lasciata aperta, decide l'autore
- [x] T001 Rumore A/A: fps ±5%, scatti oltre 22/33 ms ±15%; misure in `piani/perf/notte-30-12-*.json`
- [x] T010 [R1] I pezzi scaricati lasciano la memoria (registri dei fori, facce e insegne dei muri, elenco in `layers/transit.js`): da 42/64 trattenuti a 5-7/62, heap 2,03 → 1,82 GB (`test/stream-memory.mjs`). I rimasti stanno in `live` di `main.js`: non toccato
- [x] T011 [R2] Altezza delle facciate misurata solo se manca: `realY` 588 → 0 ms (profilo CPU, giro della città)
- [x] T012 [R2] Un solo indice per edificio con portico: `buildLocalFaceIndex` 890 → 292 ms
- [x] T015 [R2] Ingombri ricalcolati solo se tornano triangoli (`migrateSurfaces`): `surfacesFromRecords` 6775 → 1490 ms. Era il costo maggiore, trovato col profilo
- [-] T013 Un solo ordinamento in `lib/terrain.js`: scartato, nessun guadagno misurabile
- [-] T014 Scartato: nel profilo dei razzi gli otto raggi non compaiono; il costo è nella ricostruzione di muri e stanze
- [x] T020 Razzi ed esplosioni misurati in finestra vera (`notte-30-12-razzi.json`)
- [x] T016 [R2] Registrazione dei muri a fette di 8 ms finché nulla è stato colpito (`layers/buildings.js`)
- [x] T017 [R2] Niente oggetti temporanei nell'altezza del suolo e nel confronto delle facce: in guida 8,4 → 5,6 GB allocati in 30 s
- [x] T090 Prove finali, due revisioni di GPT Astra (tre problemi trovati e corretti), rapporto

## Proposte (non si fanno stanotte)

- Ricostruzione di stanze e muri dopo uno scoppio spalmata su più fotogrammi (refactor di `lib/breach-store.js`/`lib/breach-spaces.js`).
- Meno lavoro della scheda grafica (ombre, post-produzione, risoluzione): si vede, quindi la sceglie l'autore.
- Posizioni degli oggetti fermi non ricalcolate a ogni disegno: già provato senza guadagno, da ripensare solo con una misura nuova.
