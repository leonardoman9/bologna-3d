## Diagnosi

**Il problema principale dei blocchi è Salaborsa. Il problema dei 30 fps è il costo ordinario del rendering e della simulazione.** Servono interventi distinti.

Ho analizzato tutti i 5.372 frame della partita, durata 223 secondi, qualità Elevata, densità 3, Chrome su M4.

| Metrica | Risultato |
|---|---:|
| FPS medi durante il gioco | 24,1 |
| FPS mediani | 29,9 |
| FPS mediani in guida | 20,0 |
| Frame oltre 50 ms, gioco attivo | 718 |
| Frame oltre 100 ms | 89 |
| Frame oltre 250 ms | 35 |
| Blocco massimo | 1.483 ms |
| Heap massimo | 2,9 GB |

Il report automatico segnala solo 155 spike perché applica una soglia adattiva e 250 ms di intervallo minimo tra segnalazioni.

## 1. Dove si blocca

Tempi dall'inizio della telemetria. I millisecondi nella terza colonna sono quelli effettivamente misurati nel layer.

| Quando | Dove | Layer e costo | Durata frame |
|---|---|---|---:|
| 27,40 s | Via Rizzoli | `_render` 1.397 ms | 1.483 ms |
| 46,05 s | Via Ugo Bassi | `salaborsa` 938 ms | 950 ms |
| 51,04 s | Via Indipendenza | `salaborsa` 959 ms | 983 ms |
| 70,17 s | Via Ugo Bassi | `breach` 277 ms | 333 ms |
| 79,02 s | Via Ugo Bassi | `breach` 405 ms | 467 ms |
| 83,75 s | Vicolo Ghirlanda | `salaborsa` 894 ms | 917 ms |
| 102,69–103,30 s | Vicolo Ghirlanda | `_render` 435 e 427 ms | 517 e 450 ms |
| 113,30 s | Via Ugo Bassi | `salaborsa` 891 ms | 950 ms |
| 148,79 s | Via Indipendenza | `salaborsa` 988 ms | 1.017 ms |
| 151,14 s | Via Indipendenza | `mend` 355 ms + `_render` 104 ms | 467 ms |
| 152,07 s | Via Indipendenza | `salaborsa` 1.003 ms | 1.033 ms |
| 162,20 s | Verso la stazione | `_render` 587 ms | 617 ms |
| 217,15 s | Binari della stazione | Nessun layer oltre 8 ms | 683 ms |

## 2. Cause nel codice

### 🔴 Salaborsa — causa quasi certa

**18 blocchi da 826–1.003 ms, per 16,1 secondi complessivi di CPU.** Rappresentano 18 dei 22 frame sopra mezzo secondo.

Nella versione committata `d2d55ae`, `layers/salaborsa.js:199–224`, `frames()` esegue quattro raycast per finestra contro le mesh dell'intera sala, poi eventualmente scandisce i triangoli dei telai.

Alle righe `436–437` viene richiamata dopo qualsiasi modifica o ripristino dei danni, anche lontanissimo dalla biblioteca.

Questo spiega anche la sequenza a 151,14 s (`mend`) e 152,07 s (`salaborsa`).

**Ho verificato la correzione locale in corso:** generatore, filtro geografico e budget di 3 ms (`layers/salaborsa.js:200–230,442–444`). Direzione corretta. Rimangono due rischi:

- `onRestore` continua a invalidare tutto senza filtro geografico.
- `trimEdges()` in `lib/breach-fronts.js:67–112,142–143` scandisce ancora intere geometrie senza budget dopo i cambiamenti.

### 🔴 `_render` — forte indizio di compilazione shader

`main.js:254–258` misura il tempo CPU della chiamata di rendering, compresa la postproduzione di `lib/fine-pass.js:85–97`.

Ho confrontato i programmi shader prima e durante i blocchi.

| Secondo | `_render` | Programmi shader |
|---|---:|---:|
| 27,40 | 1.397 ms | 500 → 504 |
| 31,40 | 303 ms | 505 → 506 |
| 102,69 | 435 ms | 506 → 509 |
| 103,30 | 427 ms | 509 → 512 |
| 162,20 | 587 ms | 515 → 516 |

**Tutti i cinque picchi sopra 300 ms coincidono con nuovi programmi.**

Ipotesi molto forte di compilazione o creazione tardiva delle pipeline GPU. Da verificare in `lib/prewarm.js:80–108` e `lib/breach-switch.js:112–121`. La telemetria non identifica il materiale responsabile.

### 🔴 `breach` — ricostruzione dopo i razzi

20 frame con il solo layer sopra 50 ms, massimo 405 ms.

- `layers/breach.js:1371,1385–1387,1413` esegue ricostruzioni, lavori differiti e aggiornamento dei muri.
- `lib/breach-geometry.js:1130–1209` attraversa e ritaglia i triangoli.
- `lib/breach-store.js:1981–1992` pubblica la geometria e sincronizza collisioni e interni.

**Problema verificato nel codice:** il budget di 2 ms viene controllato tra due avanzamenti del generatore. Un singolo avanzamento può durare molto di più. Inoltre diversi `continue` saltano il controllo `yield` del ritaglio.

Quale fase produca esattamente i 405 ms richiede una misura interna.

### 🟠 `mend` — ripristino della città distrutta

`layers/mend.js:16–26` ogni due secondi ripristina i danni lontani, oltre 500–800 metri.

`lib/breach-store.js:2147–2218` esegue ripristino, geometrie, sincronizzazione e notifiche nello stesso aggiornamento.

Il rapporto della scatola nera conferma **44 commit di danno e 82 superfici ripristinate**, zero fallimenti. Il picco da 355 ms è coerente con questo lavoro.

### 🟠 Audio — altro blocco indipendente

14 frame con audio sopra 50 ms, massimo 117 ms.

Il sospetto principale è `lib/engine-two.js:42–72`, `bed()`, che genera sincronicamente i loop dei motori di scooter e moto con una ricerca WSOLA costosa. Viene chiamata da `layers/audio.js:303–308,381,542`. I picchi a coppie sono coerenti con la preparazione dei due loop.

## 3. Perché la mediana è 30 fps

Per 45 fps servono **22,2 ms per frame**.

Ho ricalcolato i costi CPU evitando di sommare due volte i sottocontatori della telemetria.

| Mediana | A piedi, dopo l'avvio | In guida |
|---|---:|---:|
| `_render` | 7,1 ms | 15,1 ms |
| `people` | 2,5 ms | 6,2 ms |
| `traffic` | 1,6 ms | 3,3 ms |
| CPU complessiva misurata | 20,5 ms | **39,2 ms** |
| Durata frame | 33,3 ms | 49,9 ms |

La distribuzione dei frame mostra chiaramente la cadenza da 60 Hz, con intervalli concentrati a 16,7, 33,3 e 50 ms. Quando si perde un aggiornamento dello schermo si scende a 30 fps, perdendone due a 20.

In guida il 93,5% dei frame supera già i 22,2 ms di sola CPU misurata.

- **`people`** — `layers/people.js:1017–1092`. Navigazione, schivate, collisioni, simulazione, creazione e rimozione dei pedoni, animazioni. Durante la guida effettua anche scansioni ripetute per liberare i pedoni rimasti indietro.
- **`traffic`** — `layers/traffic.js:279–304`. Grafo stradale, parcheggi, simulazione e selezione dei modelli. `lib/vehicles-ai.js:395–448` aggiorna la popolazione ogni 120 ms. Ricostruendo questa cadenza, il costo mediano nei frame interessati è **10,4 ms contro 2,7 ms** negli altri. Forte indizio contro `populate()` e `spawn()`.

La GPU potrebbe contribuire ulteriormente, considerando i 4,58 milioni di triangoli medi. Questa registrazione non misura direttamente il tempo GPU.

**Togliendo dal campione i 18 blocchi di Salaborsa, la media sale a 26 fps e la mediana resta identica.**

## 4. Interventi in ordine di priorità

| Priorità | Intervento | Guadagno atteso |
|---|---|---|
| 1 | Completare il fix Salaborsa, compresi ripristini e `trimEdges` | Eliminare gran parte dei 16,1 s di blocchi |
| 2 | Individuare e preriscaldare le varianti shader mancanti con disegni reali fuori schermo | Evitare blocchi da 300–1.400 ms |
| 3 | Ridurre il costo ordinario di `_render` con culling, unioni per zona e riuso dei materiali | Principale guadagno sugli fps |
| 4 | Distribuire `traffic.populate()` e ottimizzare le scansioni di `people` | Principale guadagno in guida |
| 5 | Rendere realmente incrementali `breach` e `mend`, mantenendo atomica la pubblicazione | Evitare blocchi da 100–405 ms |
| 6 | Preparare i loop audio in worker o durante il caricamento | Evitare blocchi da 50–117 ms |
| 7 | Suddividere ulteriormente `layers/buildings.js:262–269` | Ridurre gli scatti durante lo streaming |

Il blocco finale di 683 ms alla stazione coincide temporalmente e spazialmente con il rapporto U. Probabilmente è la cattura sincrona dello screenshot e l'analisi dei 26.713 triangoli (`lib/blackbox.js:109–132`). Lo escluderei dal giudizio sul gameplay.

**Conclusione:** per raggiungere 45 fps in guida servono circa 17 ms in meno rispetto alla CPU mediana attuale. Affronterei subito Salaborsa e shader, poi rendering, pedoni e traffico, mantenendo identici risoluzione, densità, ombre e dettagli. Verifica finale con benchmark A/B sullo stesso M4 e confronto pixel per pixel.

Nessun file modificato.