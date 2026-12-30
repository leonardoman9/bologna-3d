# Task (registro della notte)

- [ ] T000 Confronto 0.4.2 → 0.4.3, poi unione della PR 159
- [ ] T001 Base 0.4.3 e rumore A/A
- [x] T010 [R1] I pezzi scaricati lasciano la memoria (registri dei fori, facce e insegne dei muri, elenco in `layers/transit.js`): da 42/64 trattenuti a 5-7/62, heap 2,03 → 1,82 GB (`test/stream-memory.mjs`). I rimasti stanno in `live` di `main.js`: non toccato
- [ ] T011 [R2] Altezza delle facciate misurata solo se manca (`lib/breach-geometry.js`)
- [ ] T012 [R2] Un solo indice dei triangoli per edificio con portico (`layers/buildings.js`)
- [ ] T013 [R2] Un solo ordinamento in `lib/terrain.js` quando le liste coincidono
- [ ] T014 Preselezione delle mesh per gli otto raggi dello scoppio (solo se il profilo lo giustifica)
- [ ] T020 Misura dello scatto del razzo, fase per fase
- [ ] T090 Prove finali, revisione di Astra, rapporto

## Proposte (non si fanno stanotte)
