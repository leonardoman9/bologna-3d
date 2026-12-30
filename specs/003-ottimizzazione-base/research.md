# Piano di ottimizzazione di base — Bologna in 3D 0.4.3

**Verdetto:** partirei dagli scatti di streaming, dalla memoria trattenuta dopo aver attraversato la città e dal costo dei razzi. Ho trovato interventi locali promettenti in tutti e tre gli ambiti. Non considererei invece realistico promettere 45 fps stabili in tutte le scene con i soli interventi di questa notte.

Ho analizzato il codice di **HEAD `21c8d9a` — Version 0.4.3**, la documentazione richiesta, la skill `ottimizza`, i benchmark e i risultati salvati. Ho solamente letto i file. Nessuna modifica, nessun browser o server avviato, nessun benchmark eseguito.

Le stime sotto sono ipotesi di pianificazione, da confermare sul Mac.

---

## 1. Punto di partenza

### Quanto manca al traguardo

| Indicatore | Situazione riferita del 29/12 | Obiettivo |
|---|---:|---:|
| FPS medi | 26 | ≥ 45 |
| Tempo medio per frame | 38,46 ms | ≤ 22,22 ms |
| Scatto di streaming | 200–600 ms | ≤ 50 ms |
| Scatto da razzo | Fino a 700 ms | ≤ 50 ms |
| Memoria | Fino a 4,8 GB | Inferiore, senza crescita continua |

Per passare da 26 a 45 fps bisogna recuperare **16,24 ms per frame, circa il 42% del tempo attuale**. Per riportare uno scatto di 700 ms sotto i 50 ms bisogna eliminarne o distribuire oltre il 92%.

Sono due problemi distinti. Eliminare gli scatti migliorerà molto la giocabilità, ma potrebbe cambiare poco gli fps della piazza a scena ferma.

### Cosa dicono realmente i benchmark salvati

Da `piani/perf/prima.json`:

| Scenario | FPS | 1% low | p95 ms | Max ms | Draw call | Triangoli |
|---|---:|---:|---:|---:|---:|---:|
| Maggiore | 29,1 | 19,9 | 50,0 | 50,3 | 862 | 4,88 M |
| Verdi notte | 29,1 | 19,7 | 50,0 | 51,0 | 714 | 4,03 M |
| Guida | 32,2 | 12,9 | 50,0 | 100,0 | 699 | 3,95 M |
| Traffico | 28,2 | 19,7 | 50,0 | 50,9 | 840 | 4,82 M |
| Pioggia | 16,3 | 5,2 | 83,4 | 216,7 | 783 | 4,78 M |
| Disastro | 23,6 | 15,0 | 50,9 | 66,8 | 782 | 4,12 M |
| Interno | 20,5 | 15,0 | 66,6 | 66,9 | 640 | 3,59 M |
| Giardini | 41,7 | 26,2 | 34,0 | 50,0 | 632 | 4,28 M |

Le prove diagnostiche storiche mostrano inoltre:

| Scenario | `prima` | `prova-nofine` | `prova-res50` |
|---|---:|---:|---:|
| Maggiore | 29,1 | 33,1 | 42,4 |
| Verdi notte | 29,1 | 30,0 | 37,6 |
| Pioggia | 16,3 | 24,7 | 21,7 |

**Questi dati non costituiscono la baseline della 0.4.3.** Ci sono cinque ragioni importanti.

- `prima.json` usa un pixel ratio di 1,6. `prova-res50.json` usa 1.
- `crowd-before.json` arriva a 60 fps a Maggiore, ma con `quality: 1` e `fine: false`. È una configurazione diversa.
- I vecchi risultati GPU sono divisi per passaggio e risentono del problema delle query cumulative ANGLE descritto in `tools/perf-page.js:6-10`.
- Lo scenario storico `interno` riporta `indoor: false`.
- Nel materiale salvato in `piani/perf/` non ci sono gli export completi del 29/12 né una misura della nuova HEAD.

Anche i risultati della PR #143 riportati in `TODO.md:80-83` sono utili per lo storico, ma sono stati ottenuti su `archleo`. Il confronto a popolazione uguale era sostanzialmente in pari, 39,8 contro 39,5 fps, nonostante la riduzione di draw call, allocazioni e GC.

**La prima operazione della notte deve essere misurare HEAD nelle condizioni reali.**

---

## 2. Analisi dei colli di bottiglia nel codice

Uso questa distinzione:

- **Verificato** — comportamento riscontrato direttamente nel codice o nei dati salvati.
- **Da misurare** — importanza effettiva di quel comportamento sulla 0.4.3.

### A. Streaming degli edifici — priorità molto alta

#### A1. Scansione delle altezze anche quando sono già note

**File**

- `lib/breach-geometry.js:1849-1866`
- `lib/breach-geometry.js:1892-1902`
- `layers/buildings.js:65-80`, `110-117`, `159-167`, `192`

**Verificato.** `surfacesFromRecords()` calcola `realY()` prima di verificare se l'altezza sia già disponibile.

```js
const falls = realY();
const y1 = rec.y1 ?? rec.h ?? opts.y1 ?? ed.y1
  ?? Math.max(falls[1], y0 + 4);
```

`realY()` aggiorna la matrice della mesh e campiona migliaia di vertici. Il risultato viene conservato soltanto per la singola chiamata a `surfacesFromRecords()`.

Il chiamante registra normalmente un edificio alla volta, anche quando centinaia di edifici condividono una mesh.

Ho controllato anche i dati statici. Nel tassello `0,0` di `data/t/0_0.json` ci sono **741 edifici su 741 con `h` valorizzata**.

**Da misurare.** Il tempo speso in queste scansioni ridondanti durante la registrazione delle facciate. È il primo intervento che proverei, perché è piccolo e conserva il calcolo originale per i casi che ne hanno bisogno.

#### A2. Lo stesso indice dei triangoli viene ricostruito per i portici

**File**

- `layers/buildings.js:148-168`
- `lib/breach-geometry.js:1695-1726`
- `lib/breach-geometry.js:1825-1834`

**Verificato.** Per un edificio con portico, `fine()` registra la facciata e poi ciascun segmento interno di `gf.i` richiamando `surfacesFromRecords()` sulla stessa mesh e sullo stesso intervallo `first/count`.

Ogni chiamata, salvo passaggio esplicito di `opts.indexCache`, costruisce un nuovo indice locale. Per ogni triangolo vengono calcolati vertici trasformati, normali, area, limiti e celle spaziali, con numerose allocazioni.

Nei quattro tasselli centrali ho contato:

| Tassello | Edifici | Edifici con segmenti interni validi | Segmenti validi |
|---|---:|---:|---:|
| `0,0` | 741 | 76 | 302 |
| `0,-1` | 817 | 54 | 254 |
| `-1,0` | 769 | 53 | 222 |
| `-1,-1` | 718 | 86 | 383 |

Un singolo edificio del tassello `0,0` arriva a 43 segmenti validi. Sono conteggi dei dati, non il numero di registrazioni effettivamente eseguite.

**Da misurare.** Il costo evitabile riutilizzando l'indice già previsto dalla funzione.

**Attenzione fondamentale:** la cache attuale è indicizzata per mesh, mentre l'indice dipende anche da `first/count`. Va condivisa soltanto fra chiamate relative allo stesso edificio e intervallo, e solo finché geometria, indici e trasformazione restano invariati. Condividerla per tutta la mesh produrrebbe associazioni errate fra muri.

#### A3. I budget dello streaming sono cooperativi

**File**

- `layers/stream.js:102-141`, `231`, `257-261`
- `layers/buildings.js:76-85`, `99-122`, `235-242`
- `layers/streets.js:206-210`, `222`
- `lib/places.js:47`
- `lib/terrain.js:80-109`, `131-133`

**Verificato.** Sono già presenti più code con budget indipendenti.

| Lavoro | Budget nominale |
|---|---:|
| Streaming principale a regime | 5 ms |
| Smaltimento geometrie | 2 ms |
| Dettaglio edifici | 2,5 ms |
| Pavimentazioni tardive | 3 ms |
| Luoghi | 2,5 ms |

Possono concorrere nello stesso frame per 15 ms nominali, prima della simulazione e del rendering.

Inoltre il tempo viene controllato fra due `.next()`. Una singola operazione lunga può superare il budget indisturbata.

I candidati principali sono:

- `registerRanges()` eseguito integralmente da `flush()`.
- Registrazione delle facciate lontane di un intero tassello dopo il batching.
- `T.settle(g)` eseguito in una sola chiamata.
- `geometry.applyRevision(g)` prima della pubblicazione del tassello.
- `Terrain.adopt()`, che esaurisce sincronicamente il generatore di `drape()`.
- `lib/tiles.js:8-10` e `lib/geo.js:78-98`, dove i dati di collisione vengono registrati nella continuazione della Promise di caricamento.

**Da misurare.** Quale singola operazione generi i blocchi da 200–600 ms. Abbassare semplicemente `run(5)` a `run(2)` non risolverebbe una `.next()` da 200 ms.

---

### B. Memoria — possibile ritenzione dei tasselli scaricati

#### B1. Il registro `city` conserva riferimenti forti

**File**

- `main.js:172-179`
- `lib/breach-curated.js:55-64`, `70-76`
- `layers/stream.js:88-101`, `144-153`

**Verificato.** Gli oggetti aggiunti da `buildings` e `stream` vengono inseriti in `city`, un normale `Set`.

```js
if (name === 'buildings' || name === 'stream')
  for (const o of objects) city.add(o);
```

Quando un tassello viene scaricato, viene rimosso dalla scena, vengono scollegate le superfici registrate e viene programmato il `dispose()` delle geometrie.

Non ho trovato una rimozione corrispondente da `city`. Anche `curated.remove()` attualmente cancella soltanto da `roots` e `all`.

`meshes(true)` ignora i gruppi senza genitore, ma il `Set` continua a referenziarli.

**Conseguenza verificabile dal codice:** per i gruppi registrati in questo modo esiste un percorso di riferimenti forti che può mantenerli raggiungibili dal garbage collector. Il `dispose()` delle risorse Three.js non elimina automaticamente le strutture JavaScript e i relativi buffer ancora referenziati.

**Da misurare.** Quanti gruppi vengono effettivamente trattenuti e quanti MB rappresentino. È il candidato più importante per spiegare una crescita della memoria durante gli spostamenti.

La correzione deve rispettare anche i casi di rimozione temporanea e reinserimento. Se richiede un nuovo protocollo di ciclo di vita fra moduli, la rimanderei all'autore.

#### B2. Le texture rilasciate rimangono nei registri JavaScript

**File:** `lib/tex-release.js:6-10`, `23-31`.

`known` è una `Map` e `released` un `Set`. Una texture canvas inutilizzata viene disposta sulla GPU, ma resta registrata in entrambe le collezioni.

È corretto conservare il canvas delle texture riutilizzabili. È da verificare se le texture appartenenti a oggetti eliminati definitivamente rimangano vive soltanto per questi registri.

**Possibile intervento:** eliminare da `known` le texture ormai rilasciate e usare riferimenti deboli per ricordare il rilascio, preservando la protezione delle texture condivise e il singolo `dispose()`.

Lo farei soltanto dopo aver esaminato i percorsi di ritenzione nell'heap. Esiste già `test/tex-release.mjs`.

#### B3. Altre fonti di crescita da distinguere

- `lib/tiles.js:3-12` conserva intenzionalmente i dati di collisione già caricati.
- `lib/breach-store.js:448-457`, `1217-1223` crea record di danno vuoti anche in seguito a determinate letture.
- `lib/breach-geometry.js:481-488`, `1372-1383` controlla il danno durante la registrazione delle superfici.
- `lib/breach-curated.js:82-105` costruisce un secondo insieme di dati geometrici per i triangoli interrogati, con una `Float32Array` da **36 byte per triangolo**, oltre alla griglia.

Non eliminerei indiscriminatamente queste strutture. Contengono dati necessari per collisioni, ripristino, danni persistenti e ricaricamento dei tasselli.

---

### C. Razzi e distruzione — priorità molto alta

#### C1. Il lavoro comincia già quando si preme il grilletto

**File**

- `lib/weapon-bazooka.js:18-19`, `217-235`, `263-277`, `444-455`, `464-476`
- `lib/breach-curated.js:107-118`, `133-154`

**Verificato.** Il bazooka calcola subito la traiettoria di mira con `march(eye, dir, RANGE)`.

La portata è 320 m e il passo 0,35 m. Nel caso limite si arriva a circa **915 campionamenti** prima del primo ostacolo.

Ogni segmento può interrogare:

- registro dei danni e collisioni preesistenti;
- torri;
- pedoni e veicoli;
- geometrie dei luoghi fatti a mano tramite `curated.hit()`.

Quest'ultima funzione passa in rassegna la lista delle mesh candidate. `near()` aggiorna la matrice mondiale per ciascuna mesh esaminata. Dopo il lancio parte la simulazione della traiettoria reale.

**Da misurare.** Quanto dello scatto attribuito al razzo avvenga alla partenza, soprattutto sparando lungo una strada aperta.

Una possibile ottimizzazione successiva è restringere conservativamente le mesh candidate una volta per traiettoria, continuando a verificare gli stessi segmenti nello stesso ordine. Richiede particolare attenzione ai cambi di matrice e alle distruzioni intervenute durante il volo.

#### C2. Il nuovo controllo `drawn()`

**File**

- `lib/breach-hit.js:722-742`, `782`
- `lib/breach-curated.js:160-183`, `186-240`

**Verificato.** Il controllo viene eseguito sulle collisioni incerte. Non è una scansione globale permanente durante ogni frame normale.

Tuttavia:

- `refile()` attraversa le radici rilevanti e ricrea i bucket quando sono trascorsi 1.000 ms o il registro è stato invalidato.
- `file()` calcola sfere mancanti e aggiorna le matrici.
- `index()` costruisce la rappresentazione dei triangoli al primo utilizzo.
- `among()` può ricostruire i dati di tutte le istanze interessate.

La parte costosa potrebbe concentrarsi nel primo proiettile verso una zona mai interrogata.

**Da misurare separatamente:** prima interrogazione, interrogazione ripetuta a caldo e interrogazione dopo un secondo.

Non toglierei `drawn()`. Protegge precisamente dal bug delle esplosioni nel vuoto al portico dei Servi.

#### C3. Lo scoppio interroga otto volte le geometrie curate

**File**

- `layers/fire.js:203-215`
- `lib/breach-curated.js:428-436`
- `lib/breach-curated.js:294-310`

**Verificato.** `curated.blast()` lancia otto raggi di 1,8 m in direzioni diverse. Ognuno richiama `hit()` e ripercorre le mesh.

Un'opportunità locale consiste nel preselezionare una volta le mesh che possono intersecare l'intero volume degli otto raggi, mantenendo poi i test esatti, l'ordine e la scelta della faccia.

C'è anche una piccola occasione indipendente con la distruzione disattivata. Il controllo in `carve()` arriva dopo le otto interrogazioni. Si può valutare un'uscita anticipata in `blast()` per evitare il lavoro quando non può produrre danni strutturali.

Quest'ultimo miglioramento non va contabilizzato nel risultato principale, che deve essere ottenuto con distruzione attiva.

#### C4. Stanze, pareti e solai possono produrre ricostruzioni ripetute

**File**

- `lib/breach-store.js:346`, `1895-1964`
- `lib/tower-recut-queue.js:92-106`
- `lib/breach-spaces.js:1270-1301`, `1324-1378`
- `lib/breach-space-rooms.js:292-342`, `423-455`, `551-635`
- `layers/breach.js:55-81`, `1365-1395`

**Verificato.** Il progetto dispone già di una coda di ricostruzione da 2 ms. Lo stesso limite cooperativo dello streaming vale anche qui.

La pubblicazione del danno richiama `spaces.sync()`. Da lì possono partire:

1. aggiornamento delle collisioni della parete e delle superfici adiacenti;
2. creazione di stanze, pavimenti, soffitti e arredi;
3. ricostruzione delle pareti delle stanze confinanti;
4. propagazione dell'urto alle pareti interne;
5. ulteriore `spaces.sync(cut)`;
6. propagazione ai solai;
7. aggiornamento degli appoggi e degli oggetti.

`refreshWalls()` elimina la geometria precedente e costruisce nuovamente la parete. Più eventi nella stessa catena possono provocare ricostruzioni successive.

`syncSurface()` dispone già di una firma delle aperture, ma il controllo `fresh` protegge soprattutto la propagazione dello shock. Il calcolo delle stanze interessate e l'aggiornamento delle pareti precedono quel controllo.

**Da misurare.** Quante volte la stessa stanza viene ricostruita per un colpo e quanto costano le singole fasi.

Questo è il candidato principale per i 700 ms riferiti dall'autore, insieme alle interrogazioni geometriche del bazooka. Non è possibile attribuire tutti i 700 ms a una funzione senza una nuova traccia.

**Non introdurrei stanotte una ricostruzione asincrona delle stanze.** Bisogna garantire che un foro visibile, la collisione corrispondente e il pavimento retrostante siano pubblicati coerentemente.

#### C5. Crateri e oggetti senza appoggio

**File**

- `lib/craters.js:723-734`, `840-891`
- `lib/indoor.js:833-855`, `859-880`, `900-904`
- `lib/craters.js:433-446`

Per ogni cratere interno, `cutFloor()` aggiorna le matrici dell'intera scena e attraversa tutti gli oggetti per trovare il pavimento interessato.

Se una geometria non ha ancora il bounding box, lo calcola.

Successivamente `cratered()` percorre tutti gli arredi registrati. Anche `recheck()` può scorrere tutta la lista degli arredi alla variazione di un appoggio. L'atlante dei crateri viene ricostruito.

Sono operazioni concrete da misurare. Non attribuirei loro un costo permanente durante la normale camminata.

È particolarmente importante conservare il controllo `homeHolds()` che evita di rimettere gli elettrodomestici sopra un foro.

---

### D. FPS continui — CPU, GPU e disegni

| Area | File e righe | Riscontro |
|---|---|---|
| Invio dei disegni | `main.js:245-256` | `_render` include il lato CPU del rendering e le operazioni del terreno. |
| Culling | `lib/far-cull.js:53-70` | I controlli sono distribuiti su 400 oggetti per frame, ma `gather()` attraversa la scena intera a ogni nuovo giro. |
| Texture | `lib/tex-release.js:23-31` | Scansione iniziale della scena ogni ciclo, poi 500 oggetti per frame. |
| Varianti dei materiali | `lib/breach-switch.js:49-66`, `107-127` | Scansione già limitata a 0,3 ms dopo il boot, compilazione differita e cambi di variante a seguito dei danni. |
| Persone | `layers/people.js:1017-1037` | Navigazione, aggiornamento densità locale, indice spaziale e controlli dei veicoli. |
| Traffico | `lib/vehicles-ai.js:413-455` | Popolazione, visibilità, corridoio stradale, veicoli vicini e nuovi spawn. |
| Post-produzione | `lib/fine-pass.js:76-97` | Render target multisample con mipmap, AO a metà risoluzione e composizione finale. |
| Riflessi | `lib/env-light.js:17-22`, `77-79` | Cubemap e PMREM aggiornati quando cambia la firma del cielo, al massimo al controllo periodico. |
| Pioggia | `lib/weather-surface.js:23-50`, `layers/weather.js:148-163` | Elaborazione per pixel delle superfici bagnate, pozzanghere, anelli e riflessi, oltre alle precipitazioni. |

Il limite CPU nelle piazze è documentato dalle misure precedenti. Il costo GPU sotto la pioggia è altrettanto plausibile. **La componente dominante sulla nuova versione rimane da determinare.**

Il controller ha priorità bassa. `lib/gamepad.js:169-176`, `201-205` interrompe il suo ciclo quando non è presente un controller. Quando è collegato usa un proprio `requestAnimationFrame`, quindi il suo costo potrebbe sfuggire alla profilazione dei layer.

---

## 3. Interventi che farei stanotte

Prima una baseline pulita, poi un massimo di cinque esperimenti. L'ordine può cambiare se la misura iniziale smentisce l'ipotesi.

Le stime rappresentano l'ordine di grandezza che userei per decidere se investire nell'esperimento. Non sono risultati ottenuti né guadagni sommabili.

| # | Intervento | Guadagno ipotizzato | Rischio | Dimensione |
|---|---|---|---|---|
| **1** | Calcolo pigro di `realY()` | 5–30 ms nelle registrazioni pesanti, meno allocazioni | Basso | XS, 2–8 righe |
| **2** | Eliminare i riferimenti ai tasselli definitivamente scaricati da `city` | Da decine a centinaia di MB nei percorsi lunghi, se confermato | Medio | S, 10–30 righe |
| **3** | Riutilizzare l'indice locale delle facciate dello stesso edificio con portico | 5–50 ms nelle celle più costose, meno GC | Medio | S, 10–30 righe |
| **4** | Preselezione conservativa delle mesh per gli otto raggi di `curated.blast()` | 1–15 ms per scoppio, potenzialmente di più nelle scene dense | Medio | S/M, 20–50 righe |
| **5** | Evitare ordinamenti duplicati in `Terrain.floor()` | 1–10 ms durante l'assestamento di tasselli pesanti | Basso | XS, 3–10 righe |

L'incremento previsto a scena ferma per questi cinque interventi è complessivamente modesto, indicativamente **0–2 fps**. Il loro bersaglio principale sono i blocchi e la memoria.

### 1 — Altezza delle facciate calcolata solo se necessaria

**File:** `lib/breach-geometry.js:1896-1897`.

Spostare `realY()` nell'ultimo ramo della catena `??`, mantenendo esattamente lo stesso fallback.

**Verifica**

- Numero di chiamate a `realY()` e vertici campionati.
- Tempi di `surfacesFromRecords()` e del peggior passo dello streaming.
- `test/breach-geometry-v2.mjs`, `test/breach-fronts.mjs`, `test/breach-lod.mjs`.
- Facciate fatte a mano senza altezza esplicita, palazzi alti e finestre superiori.

**Cosa può rompere:** quote di una facciata priva di `h` o un effetto collaterale dell'aggiornamento della matrice. Conservare il fallback originale.

### 2 — Memoria dei tasselli scaricati

**File principale:** `lib/breach-curated.js:55-76`.

Prima dimostrare la ritenzione tramite heap snapshot. Se confermata, provare una pulizia locale delle sole radici appartenenti a tasselli definitivamente rimossi.

**Verifica**

- Tre giri identici con ritorno al punto iniziale.
- Conteggio delle radici registrate, di quelle scollegate e dei loro buffer.
- `test/stream-life.mjs`, `test/plan-stream-mend.mjs`, `test/breach-session-v3.mjs`, `test/breach-curated.mjs`.
- Rompere un edificio, allontanarsi, tornare, colpirlo ancora e ripristinarlo.

**Cosa può rompere:** ricaricamento delle facciate, edifici protetti da interni autoriali, accesso alle geometrie dopo uno spostamento temporaneo.

Se la correzione locale non basta, fermarsi su questo intervento. Il progetto vieta di improvvisare un nuovo sistema di gestione della memoria.

### 3 — Indici geometrici dei portici

**File:** `layers/buildings.js:159-168`.

Utilizzare la `indexCache` esistente di `surfacesFromRecords()` nell'ambito ristretto di una singola porzione di edificio.

**Verifica**

- Indici costruiti per edificio e triangoli esaminati.
- Peggior tempo di `fine()` nelle celle con portici.
- `test/breach-portico.mjs`, `test/breach-phantom.mjs`, `test/breach-edges.mjs`, `test/breach-lod.mjs`.
- Portico dei Servi, via de' Buttieri, facciate oblique, pareti interne e rientrate.
- Confrontare anche gli identificativi delle superfici e gli intervalli delle facce registrate.

**Cosa può rompere:** attribuzione dei triangoli alla parete sbagliata, fori apparentemente chiusi, colpi che attraversano pareti reali.

### 4 — Otto raggi dello scoppio

**File:** `lib/breach-curated.js:133-154`, `428-436`.

Fare una preselezione comune e conservativa delle mesh per quella singola esplosione. Riutilizzare l'intersezione esatta esistente.

**Verifica**

- Chiamate a `near()`, matrici aggiornate, mesh candidate e triangoli interrogati.
- Stessa faccia finale, stesso punto d'impatto e stessa normale.
- `test/explosion-trace.mjs`, `test/breach-curated.mjs`, `test/breach-phantom.mjs`, `test/breach-shockwave.mjs`.
- Prove da entrambi i lati, vicino a un angolo e sotto un portico.

**Cosa può rompere:** selezione del bersaglio, tie-break fra due facce, distruzione di elementi vicini e comportamento delle torri.

Se servisse un indice spaziale permanente nuovo, fermarsi.

### 5 — Doppio ordinamento nel terreno

**File:** `lib/terrain.js:113-128`.

`Q` è normalmente lo stesso array di `P`. Nonostante questo vengono eseguiti sia `rest(Q)` sia `rest(P)`, che producono e ordinano due volte la stessa sequenza.

Quando `Q === P`, riutilizzare il risultato del primo ordinamento. Quando differiscono, lasciare tutto invariato.

**Verifica**

- Numero e tempo degli ordinamenti evitati.
- Uguaglianza dei valori `gx`, `gz`, `l`, `drop` e degli attributi di terreno.
- `test/piani.mjs`, prova completa, confronto pixel su portici, salite e ingressi.

**Cosa può rompere:** appoggio delle case e quota delle porte. È una modifica piccola, ma il terreno è un modulo delicato. Se il guadagno non supera il rumore, scartarla.

---

## 4. Interventi successivi, subordinati alle misure

| Priorità | Intervento | Beneficio possibile | Rischio / dimensione | Verifica e possibile regressione |
|---|---|---|---|---|
| 6 | Evitare ricostruzioni identiche delle pareti nella stessa sincronizzazione | 10–100+ ms negli scoppi complessi | Alto / M | Contare `stats.rebuilt`, verificare pareti condivise, porte, aperture e ripristino. |
| 7 | Suddividere i passi monolitici della registrazione edifici nei generatori esistenti | Decine o centinaia di ms sul peggior frame | Alto / M | Misurare `.next()` e tempo totale fino a `ready`. Rischio di tasselli incompleti o registrazioni lasciate vive. |
| 8 | Ridurre il lavoro di `cutFloor()` sui crateri interni | 5–50 ms a impatto | Medio-alto / M | Crateri interni ed esterni, mesh condivise, oggetti spostati, più livelli. |
| 9 | Liberare i riferimenti alle texture definitivamente inutilizzate | Decine di MB se confermato | Medio / S | `test/tex-release.mjs`, ritorno nei locali, controllo dei nuovi upload. |
| 10 | Ridurre allocazioni nei percorsi caldi rilevati dal profiler | 0–3 fps e meno GC | Basso-medio / S per sito | Profilo allocazioni, medesima simulazione e popolazione. |
| 11 | Ridurre il costo delle scansioni periodiche di culling | 0–2 fps o p99 migliore | Medio / S | Stesse mesh visibili a ogni distanza, camera alta e svolte rapide. |
| 12 | Condividere materiali realmente identici e senza stato | 0–3 fps, meno memoria | Medio / S per famiglia | Programmi, variazioni di materiale e `_render`. Controllare colori, uniform e shader. |
| 13 | Unire geometrie statiche compatibili per zona | 1–5 fps nelle scene CPU-bound | Alto / M per gruppo | Draw call, triangoli, ombre, riflessi e distruttibilità. |
| 14 | Preparare soltanto le varianti shader risultate mancanti | Riduzione dei blocchi al primo effetto | Medio / S | Primo colpo a freddo, nuovi programmi, primo frame e `bootDone`. |

Questa seconda lista è una coda di opportunità. Non autorizza a eseguire automaticamente un refactor.

In particolare, condividere due materiali Three.js non riduce necessariamente le draw call. Una fusione di mesh può invece aumentare i triangoli visibili e peggiorare la GPU. Entrambe richiedono un confronto reale.

---

## 5. Protocollo di misura sul MacBook Air M4

### 5.1 Condizioni comuni

- Alimentatore collegato, risparmio energetico disattivato.
- Schermo acceso e sbloccato, Chrome in primo piano.
- Stessa versione Chrome, stesso monitor, stessa risoluzione, stesso ridimensionamento macOS.
- Nessun altro benchmark, compilazione, browser del progetto o carico pesante.
- Un solo agente implementatore. Gli agenti di analisi devono essere fermi durante le misure.
- Nuovo profilo Chrome per ogni esecuzione, come già previsto da `bench-ab.mjs`.
- VSync attivo per il verdetto.
- Nessuna zona ridotta, nessun flag che tolga componenti del gioco.
- Preset esplicito `elevata`, densità pedoni 3, traffico 3, distruzione attiva, risoluzione dinamica disabilitata.

`lib/gfx-settings.js:25-26` assegna `quality: 2` sia ad Alta sia ad Elevata. Per questo bisogna registrare anche `b.gfx.preset` e `b.gfx.values`. Il numero della qualità da solo non identifica il preset.

### 5.2 Scene definitive

| Scenario | Durata di misura | Serve a individuare |
|---|---:|---|
| `maggiore` | 30 s | CPU, invio disegni, persone |
| `verdinotte` | 30 s | Folla e illuminazione notturna |
| `molinesera` | 30 s | Locali, insegne, geometrie fitte |
| `guida` | 40 s | Streaming e attraversamento dei tasselli |
| `traffico` | 30 s | Veicoli, AI e modelli |
| `pioggia` | 30 s | GPU, superfici bagnate, trasparenze |
| `interno` corretto | 30 s | Interni effettivi |
| `razzi` | 30 s | Lancio, volo e impatto |
| `disastro` | 30 s | Esplosioni multiple e incendi |
| `follascoppio` | 30 s | Reazione della folla |
| Percorso lungo dedicato | 3 giri | Memoria e streaming ripetuto |
| Sequenza controllata di 30 razzi | Fino a completamento | Peggior frame e accumulo del danno |

Aggiungerei `mira`, `spari`, `nettuno`, `canale` e `giardini` alla verifica complessiva finale.

### 5.3 Comandi per la baseline

Da eseguire nella futura copia di lavoro, con etichette nuove.

```sh
node tools/vivo.mjs stop
node tools/bench-ab.mjs --self-test
node test/perf-recorder.mjs
node test/prestazioni.mjs
```

```sh
EXTRA='&gfx=elevata&dynres=0&density=3&traffic=3&secs=30&warm=12' \
node tools/perf.mjs base043-piazze chrome maggiore,verdinotte,molinesera
```

```sh
EXTRA='&gfx=elevata&dynres=0&density=3&traffic=3&secs=40&warm=12' \
node tools/perf.mjs base043-movimento chrome guida,traffico
```

```sh
EXTRA='&gfx=elevata&dynres=0&density=3&traffic=3&secs=30&warm=12' \
node tools/perf.mjs base043-pioggia chrome pioggia
```

```sh
EXTRA='&gfx=elevata&dynres=0&density=3&traffic=3&secs=30&warm=12' \
node tools/perf.mjs base043-razzi chrome razzi
```

Separare le prove distruttive dalle altre, ciascuna con una pagina fresca.

C'è un dettaglio operativo importante. `tools/perf.mjs:16` interpreta il secondo argomento come browser e il terzo come filtro. Per misurare soltanto Piazza Maggiore il comando corretto è:

```sh
node tools/perf.mjs base043-maggiore chrome maggiore
```

Alcuni esempi nella documentazione omettono `chrome` e non applicano il filtro desiderato.

### 5.4 Misurare prima il rumore della macchina

Fare un confronto **A/A**, con la stessa HEAD da entrambi i lati.

```sh
node tools/bench-ab.mjs \
  --a . --b . \
  --scenarios maggiore,verdinotte \
  --reps 3 --secs 25 --warm 12 \
  --density 3 \
  --extra '&gfx=elevata&dynres=0&traffic=3' \
  --label base043-rumore
```

Ripetere la calibrazione per il tipo di scena interessata se ha un comportamento molto diverso, per esempio streaming o razzi.

Il rumore degli fps non è necessariamente quello del p99 o degli scatti. Va calcolato separatamente per ciascuna metrica primaria.

### 5.5 Confronto di ogni intervento

`A` è l'ultimo commit accettato, `B` contiene esclusivamente la nuova modifica.

```sh
node tools/bench-ab.mjs \
  --a "$BASE" --b "$CANDIDATA" \
  --scenarios guida \
  --reps 5 --secs 40 --warm 12 \
  --density 3 \
  --extra '&gfx=elevata&dynres=0&traffic=3' \
  --label 01-altezze
```

Per un intervento sulla distruzione:

```sh
node tools/bench-ab.mjs \
  --a "$BASE" --b "$CANDIDATA" \
  --scenarios razzi \
  --reps 5 --secs 30 --warm 12 \
  --density 3 \
  --extra '&gfx=elevata&dynres=0&traffic=3' \
  --label 04-scoppio
```

Il programma alterna già i lati in `tools/bench-ab.mjs:372-374`:

```text
A B | B A | A B | B A | A B
```

Userei tre coppie per una prima selezione e cinque coppie per una decisione definitiva. Arriverei a sette soltanto per un risultato promettente ma ancora incerto.

Alle prove automatizzate aggiungerei il confronto dei JSON prodotti da `perf.mjs`.

```sh
node tools/perf-confronta.mjs \
  piani/perf/prima-intervento.json \
  piani/perf/dopo-intervento.json
```

Quest'ultimo comando confronta il formato di `perf.mjs`. Per i risultati aggregati di `bench-ab.mjs` si usa la sua tabella e il relativo JSON.

### 5.6 Evitare il throttling

Il Mac senza ventola richiede un protocollo conservativo.

1. Un giro preliminare di assestamento, escluso dalle statistiche.
2. Misura A/A.
3. Blocchi consecutivi di due coppie, quindi una pausa di 3–5 minuti.
4. Una breve scena di controllo su A dopo la pausa.
5. Alternare blocchi normali e pesanti. Separare pioggia e distruzione.
6. Evitare di concatenare tutti gli scenari per decine di minuti.

`bench-ab.mjs` attualmente non introduce pause termiche fra ripetizioni. Si possono organizzare blocchi separati con etichette distinte, oppure aggiungere un'opzione di pausa esclusivamente allo strumento.

**Soglie operative che propongo:**

- CV degli fps ≤ 3% significa misura utilizzabile.
- Fra 3% e 5% richiede maggiore prudenza e ripetizioni aggiuntive.
- Oltre 5% sospendere il blocco.
- Se la scena di controllo A perde più del 5% rispetto al riferimento iniziale, invalidare il blocco interessato e lasciare raffreddare.
- Dopo due tentativi di raffreddamento senza recupero, terminare le misure della notte.

Queste sono soglie proposte per il protocollo. Andranno adattate al rumore effettivamente osservato nell'A/A.

---

## 6. Cosa manca agli strumenti esistenti

Gli strumenti sono già una buona base. Eviterei di costruire un nuovo profiler.

### 6.1 Streaming e caricamento

`tools/perf-page.js:132-144` aspetta `farReady`, `bootDone`, altri quattro secondi e il warm-up dello scenario. È corretto per misurare il gioco a regime. Lascia fuori una parte significativa degli scatti di caricamento.

Lo scenario `guida`, alle righe `110` e `118`, usa `placePlayer()` a 17 m/s lungo una linea. Dopo circa 42,5 secondi torna all'inizio. È utile come percorso sintetico di streaming. Serve anche una prova separata su un vero veicolo.

**Aggiunte minime di diagnosi:**

- Registrare `firstFrame`, `farReady`, `bootDone` e il peggior intervallo rAF dopo che il gioco diventa utilizzabile.
- Cronometrare le singole `.next()` dei generatori.
- Registrare i tempi di `geo.add`, `registerRanges`, `buildLocalFaceIndex`, `settle`, `adopt`, `applyRevision` e smaltimento.
- Annotare il tassello e i contatori di `b.tileLife.counters()`.
- Registrare separatamente il tempo totale fino a `ready` e il tempo CPU effettivamente consumato.

I marker `tile-build-start` e `tile-build-end` esistono già in `layers/stream.js:104`, `141`. La loro differenza comprende anche le attese fra frame e non misura da sola il lavoro bloccante.

### 6.2 Scatti dei razzi

Lo scenario `razzi` in `tools/perf-page.js:117` tenta un colpo ogni 1,5 s senza controllarne l'esito. In 30 secondi non copre 30 impatti.

`disastro` e `follascoppio` chiamano direttamente `fire.blast()`. Saltano lancio e traiettoria.

Preparerei una prova dedicata, con bersagli e posizioni riproducibili:

| Gruppo | Colpi | Caso |
|---|---:|---|
| A | 5 | Sparo lungo e primo impatto in zona nuova |
| B | 5 | Facciate intatte |
| C | 5 | Stessa facciata, colpi ripetuti |
| D | 5 | Portici ed edifici curati |
| E | 5 | Pavimenti interni e perdita di appoggio |
| F | 5 | Pareti condivise, soffitti e solai |

Userei anche le posizioni già disponibili in `piani/collaudo/muri-colpi.js` e `muri-altri-palazzi.js`.

Per ogni razzo registrare:

- richiesta di fuoco, successo e identificativo;
- durata del lancio e di `march()`;
- tempo e posizione dell'impatto;
- `drawnAt`, `refile`, costruzione degli indici;
- `burst`, `fire.blast`, `craters.make`;
- ricostruzione, pubblicazione e sincronizzazione;
- stanze create, pareti ricostruite e oggetti coinvolti;
- peggior frame, scatti oltre 50 ms e tempo di esaurimento delle code.

Si può riutilizzare la profilazione già pronta:

```js
bologna.damageStore.profile = {};
bologna.breach.queues();
bologna.breach.spaceRooms.stats;
bologna.fire.stats;
```

`lib/breach-store.js:369-374` e `1913-1960` registrano già tempi e massimi di `rebuild`, `publish` e `sync` quando il profilo è attivo.

La finestra di osservazione deve continuare dopo l'impatto. `layers/fire.js:383-394` differisce parte dei danni strutturali di 100–350 ms. Il test deve attendere anche il completamento delle code e riportare eventuali ritardi accumulati.

Ripetere la sequenza con distruzione disattivata come controllo diagnostico, come richiesto in `TODO.md:1465`. Sempre ripartendo da una pagina pulita.

### 6.3 Telemetria e benchmark vanno eseguiti separatamente

Per le tracce di diagnosi:

```text
/play/?modo=prova&trace&gfx=elevata&dynres=0
```

```js
bologna.perf.clear();
bologna.perf.start();
bologna.perf.mark('inizio-percorso');
```

Alla fine:

```js
bologna.perf.mark('fine-percorso');
bologna.perf.download();
```

```sh
node tools/perf-report.mjs registrazione.json --top 15 --slow 30
```

`tools/perf-page.js:66-93` sospende intenzionalmente il registratore durante la misura. Aggiungere `&trace` al benchmark non produce contemporaneamente la traccia dettagliata degli stessi frame.

Inoltre `main.js:246-250` misura `_cull`, `_texRelease` e `_breach` soltanto con il registratore attivo. La loro assenza dal riepilogo CPU del benchmark può nascondere parte del lavoro.

Per i casi dubbi userei una breve traccia Chrome Performance con i marker `game:*`. Serve a distinguere lavoro JavaScript, GC, compilazione shader, upload e attese GPU.

### 6.4 Memoria

`tools/perf-page.js:73-106` riporta il valore finale dell'heap JavaScript e una stima delle allocazioni e delle collection.

Non basta per spiegare un processo da 4,8 GB.

Misurerei separatamente:

| Metrica | Metodo |
|---|---|
| Heap JavaScript iniziale, massimo e finale | `performance.memory`, campionato durante il percorso |
| Heap trattenuto | Snapshot CDP dopo ritorno e assestamento |
| Memoria dei processi Chrome | Campioni dei processi renderer, browser e GPU della sessione isolata |
| Geometrie, texture e programmi | `renderer.info.memory`, `renderer.info.programs` |
| Memoria stimata dei buffer | Somma dei `byteLength`, senza contare due volte gli stessi buffer |
| Gruppi scollegati | Percorsi di ritenzione nello heap snapshot |
| Crescita progressiva | Differenza fra giro 1, 2 e 3 |

Le misure di memoria residente dei processi e quelle dell'heap non vanno sommate fra loro. Sul Mac con memoria unificata bisogna anche evitare di interpretare la somma degli RSS come memoria fisica esclusiva.

L'eventuale GC forzato va usato soltanto in una prova diagnostica separata, mai durante la misurazione degli fps.

### 6.5 Riproducibilità e confronto pixel

`bologna.frozen = true` è necessario, ma non sufficiente per ottenere la stessa scena fra due caricamenti indipendenti.

Il progetto ha popolazione dinamica, casualità, tempo, animazioni, meteo progressivo e caricamenti asincroni.

Aggiungerei al solo banco di prova:

1. Seme casuale controllato prima dell'avvio, ove necessario.
2. Stessa posizione, orientamento, inclinazione, ora e stato della simulazione.
3. Meteo impostato istantaneamente tramite `weather.set(nome, true)`, previsto in `layers/weather.js:31-35`.
4. Attesa del completamento dei caricamenti e delle code rilevanti.
5. Congelamento sullo stesso stato logico.
6. Acquisizione RGBA senza perdita o PNG.
7. Confronto esatto di tutti i pixel e produzione dell'immagine delle differenze.

`tools/bench-graphics.mjs:35-36` salva JPEG a qualità 85. Non è utilizzabile come prova dell'identità pixel per pixel.

**Prima si deve ottenere zero differenze fra A e A.** Se il banco non riesce a riprodurre la propria scena, il confronto A/B non è valido.

Per ogni modifica controllerei almeno:

- Maggiore di giorno.
- Verdi di notte.
- Moline sotto la pioggia.
- Un portico visto da entrambi i lati.
- Un interno.
- Un muro danneggiato.
- Un cratere interno con arredi.
- La stessa zona dopo scaricamento e ricaricamento.

Un singolo pixel diverso, a parità di stato dimostrata, comporta lo scarto della modifica.

### 6.6 Piccole correzioni al banco A/B

In `tools/bench-ab.mjs:380-405` i controlli sui metadati non comprendono tutte le impostazioni importanti.

Registrerei, per ciascuna ripetizione:

- preset e valori grafici completi;
- densità del traffico, oltre a quella dei pedoni;
- dimensioni effettive del drawing buffer;
- pixel ratio, scala di rendering e risoluzione dinamica;
- popolazione effettiva, inclusi gli attori leggeri;
- meteo effettivo e stato degli interni;
- distruzione attiva o disattivata;
- commit dei due lati.

Ogni discordanza deve invalidare la coppia. Lo strumento già inietta lo stesso `perf-page.js` nei due lati, quindi queste estensioni possono restare circoscritte alla copia di misura.

---

## 7. Criteri di accettazione

### Prestazioni

Propongo di scegliere la metrica primaria **prima** di implementare l'intervento.

| Tipo | Soglia minima proposta |
|---|---|
| FPS continui | +5% e superiore al rumore A/A |
| Tempo CPU del frame | −5% e almeno 0,5 ms recuperati, con beneficio osservabile sul frame |
| Streaming | −20% del p95 dei passi pesanti e riduzione degli scatti |
| Razzi | −20% del p95 dei peggiori frame per impatto |
| Scatti | −25% degli eventi >50 ms a parità di percorso o impatti |
| Memoria | −5% oppure almeno 100 MB trattenuti in meno, oltre il rumore |
| Allocazioni | −15%, con riduzione misurabile di GC o scatti |

Per ciascuna metrica userei come soglia effettiva il maggiore fra il valore della tabella e **due volte la variazione mediana assoluta delle coppie A/A**.

Richiederei inoltre:

- miglioramento in almeno quattro delle cinque coppie;
- nessuna regressione superiore al 3% degli fps o al 5% del p95 in uno scenario di controllo, oltre il rumore;
- nessun nuovo blocco riproducibile oltre 50 ms;
- nessun aumento persistente significativo della memoria;
- nessuna regressione del tempo di completamento dei tasselli o delle code di danno;
- stessa quantità di lavoro funzionale, stessi colpi accettati e stessi oggetti presenti.

Per gli scatti rari, quando il conteggio iniziale è basso, servono più eventi osservati. Un confronto fra un singolo scatto e zero non è sufficiente.

### Qualità e funzionalità

Restano validi i budget di `CONTRACT.md:27`:

- 1,5 ms CPU per layer;
- 60 draw call per layer;
- 250.000 triangoli per layer;
- zero nuove allocazioni per frame;
- nessun ridisegno globale delle ombre per frame;
- scatti sopra 25 ms da trattare come difetti.

Il limite di 50 ms chiesto per questo lavoro è un criterio aggiuntivo di consegna.

Per ogni candidato:

```sh
node --check file-modificato.js
node test/prestazioni.mjs
node test/perf-recorder.mjs
```

Per streaming e terreno:

```sh
node test/stream-life.mjs
node test/plan-stream-mend.mjs
node test/breach-lod.mjs
node test/piani.mjs
```

Per distruzione:

```sh
node test/explosion-trace.mjs
node test/breach-phantom.mjs
node test/breach-curated.mjs
node test/breach-float.mjs
node test/breach-support.mjs
node test/breach-shock.mjs
node test/breach-shockwave.mjs
node test/breach-session-v3.mjs
node test/craters.mjs
```

Prima di qualsiasi consegna pubblicabile:

```sh
node test/run.mjs
```

Verificare la baseline dei test prima dei cambiamenti. `TODO.md` segnala verifiche ancora aperte, fra cui `breach-portanova` e una prova intermittente dei treni. Un errore preesistente deve essere riprodotto e documentato separatamente. Una nuova regressione blocca il candidato.

---

## 8. Regole di arresto per il lavoro notturno

### Organizzazione

- **Claude:** unico implementatore, responsabile anche di benchmark e controllo dei commit.
- **Subagent 1 facoltativo:** analisi statica di streaming e memoria.
- **Subagent 2 facoltativo:** analisi statica del percorso razzi e distruzione.

I subagent non modificano file e non eseguono benchmark concorrenti.

Gli interventi locali già compresi nell'incarico seguono il flusso diretto. Qualunque intervento che diventi un refactor, un sistema nuovo o una modifica coordinata di più moduli passa al flusso Spec Kit e si ferma in attesa dell'autore.

### Sequenza di lavoro

| Fase | Impegno indicativo | Risultato |
|---|---:|---|
| Baseline, A/A e verifica riproducibilità | 45–75 min | Numeri affidabili della 0.4.3 |
| Diagnosi streaming, memoria e razzi | 30–60 min | Classifica dei costi effettivi |
| Esperimenti singoli | 30–60 min ciascuno | Commit accettato oppure esperimento scartato |
| Verifica cumulativa | 60–90 min | Confronto HEAD iniziale contro risultato finale |
| Chiusura | 15 min | Tabella, prove, problemi residui |

I tempi sono indicativi e dipendono soprattutto dal boot e dalle pause termiche.

### Fermarsi sul singolo intervento quando

- Il costo ipotizzato non compare nella traccia.
- Il guadagno resta dentro il rumore dopo sette coppie.
- La modifica altera un pixel riproducibile.
- Cambiano collisioni, bersagli, aperture, appoggi, popolazione o comportamento del gioco.
- Servirebbe cambiare l'architettura per ottenere un risultato.
- Dopo un tentativo di correzione la regressione funzionale persiste.
- Trascorrono 60 minuti di implementazione senza un candidato locale verificabile.

### Fermarsi per l'intera notte quando

- Il Mac non è più libero, la sessione è bloccata o il browser non rimane in primo piano.
- La baseline A/A rimane instabile dopo due raffreddamenti.
- Il confronto pixel A/A non è riproducibile e non è possibile correggere localmente il banco di prova.
- Due interventi consecutivi falliscono per ragioni che richiedono una decisione architetturale.
- Rimangono meno di 90 minuti prima della fine della finestra disponibile per le verifiche finali.
- Tutti gli interventi autorizzati e misurabili sono stati esauriti.

**Ogni intervento accettato deve corrispondere a un commit indipendente.** La versione accettata diventa la A successiva. Le modifiche respinte non confluiscono nei commit finali.

Alla fine va confrontata anche la nuova versione completa contro `21c8d9a`, per evitare che più piccoli miglioramenti abbiano introdotto una regressione cumulativa.

Nessuna pubblicazione automatica su `main` durante questa notte. L'eventuale lavoro successivo va su branch dedicato con PR verso `develop`, secondo le regole del progetto.

---

## 9. Cosa non toccare e tentativi da non ripetere

### Esperimenti già eseguiti

| Tentativo | Risultato noto | Decisione |
|---|---|---|
| Confrontare le matrici degli oggetti fermi prima di ricalcolarle | CPU delle matrici ridotta, tempo totale invariato su circa 9.400 oggetti | Scartato |
| Blocchi lontani di quattro tasselli invece di nove | Nessun miglioramento utile | Non ripetere |
| Ottimizzazione individuale del disegno delle insegne al boot | Circa 0,38 s su 12 s | Priorità trascurabile |
| Eliminare piccoli arredi visibili dagli esterni | Circa 100 disegni, beneficio non misurabile nella prova storica | Non ripetere alla cieca |
| Ottimizzare ringhiere e binari tramite le precedenti prove shader | Nessun costo misurabile | Non ripetere |
| Rifare la scala delle densità | Già modificata nella PR #143 | Congelata |
| Ridurre ancora la frequenza degli aggiornamenti lontani | Già applicato a persone, traffico e piccioni | Solo in presenza di un nuovo profilo |
| Riscrivere il rilascio GPU delle texture | Già ottenuti 575 → 273 MB nel test storico | Conservare il meccanismo |
| Ripristinare gli shader di varchi e crateri sempre attivi | Costo storico elevato, fino al 14–27% del frame per i crateri | Conservare le varianti esistenti |

Riferimenti principali in `TODO.md:1477-1506` e `piani/perf/matrici-ferme.js`.

### Vincoli assoluti della notte

- Nessun `discard` aggiuntivo.
- Nessun nuovo `frustumCulled = false`.
- Nessuna nuova luce con ombra.
- Nessuna riduzione della distanza, della densità o della qualità.
- Nessuna risoluzione adattiva.
- Nessuna riduzione della precisione delle collisioni.
- Nessuna eliminazione della distruzione per migliorare i risultati.
- Nessuna modifica dei tempi di simulazione per nascondere gli scatti.
- Nessuna cancellazione dei canvas dopo l'upload.
- Nessuna modifica di Three.js in `vendor/`.
- Nessuna dipendenza aggiuntiva.
- Nessun lavoro su missioni, dialoghi, salvataggi o asset.

In particolare, non modificherei per tentativi `lib/breach-switch.js`, gli shader delle persone o l'ordine opaco vicino-lontano di `main.js:50`. Sono punti già interessati da ottimizzazioni importanti.

---

## 10. Sono raggiungibili 45 fps stabili?

### La mia valutazione

| Obiettivo | Valutazione |
|---|---|
| Ridurre sensibilmente i blocchi di streaming | Probabile |
| Ridurre la crescita della memoria durante percorsi lunghi | Probabile, se confermata la ritenzione |
| Ridurre gli scatti del bazooka | Probabile |
| Eliminare tutti gli scatti oltre 50 ms | Difficile con soli interventi locali |
| Ottenere 45 fps nelle scene più leggere | Plausibile |
| Ottenere 45 fps a Maggiore e Verdi | Possibile, da verificare sulla HEAD |
| Ottenere 45 fps stabili sotto la pioggia e durante distruzioni complesse | Improbabile con i vincoli attuali |

Una previsione prudente della prima passata, se la nuova baseline confermasse i 26 fps, sarebbe un miglioramento soprattutto della fluidità percepita e del peggior frame. Considererei già un buon risultato arrivare nella fascia **30–35 fps con scatti molto più brevi e memoria stabilizzata**. Non è una previsione basata su nuove misure.

Per dichiarare davvero raggiunti i 45 fps chiederei, in ogni scenario principale:

- almeno 45 fps medi;
- p95 vicino o inferiore a 22,22 ms;
- 1% low almeno 35 fps;
- zero frame oltre 50 ms nelle prove di accettazione;
- nessuna crescita continua della memoria nei percorsi ripetuti.

Su uno schermo a 60 Hz il requisito del p95 è particolarmente severo per via della sincronizzazione verticale. Va quindi riportata anche la distribuzione degli intervalli a 16,7 e 33,3 ms.

### Proposte separate da sottoporre all'autore

Se gli interventi locali non bastano, proporrei nell'ordine:

1. **Preparazione incrementale della distruzione.** Calcolare geometrie, stanze e solai in più passi e pubblicare insieme disegno e collisioni di ogni revisione coerente.
2. **Budget coordinato dello streaming.** Evitare che le code indipendenti possano consumare contemporaneamente quasi tutto il frame.
3. **Indice spaziale delle geometrie interrogabili dai proiettili.** Aggiornato attraverso il ciclo di vita dei tasselli, con invalidazione per danni e movimento.
4. **Registrazione e preparazione delle facciate fuori dal percorso critico.** Valutare precalcolo offline e riutilizzo dei worker esistenti.
5. **Riduzione strutturale delle draw call.** Batching per zona e per famiglia di materiale, preservando la distruttibilità individuale.
6. **Profilazione GPU approfondita della pioggia e della post-produzione.** Verificare quali operazioni siano equivalenti a livello di pixel e possano essere eliminate senza cambiare l'immagine.
7. **Eventuale prototipo WebGPU isolato**, soltanto se la profilazione dimostra che l'overhead di invio delle draw call è il limite dominante anche dopo le ottimizzazioni precedenti.

Sono lavori da specificare e approvare separatamente. Nessuno richiede di iniziare subito una migrazione del renderer.

---

**Raccomandazione finale:** userei questa notte per ottenere una baseline attendibile della 0.4.3 e provare i cinque interventi locali indicati, cominciando da `realY()` e dalla ritenzione dei tasselli. Darei precedenza alla riduzione degli scatti e alla memoria anche se il contatore degli fps medi si muovesse poco.

La passata complessiva rimane coerentemente prevista in `ROADMAP.md:123-126` dopo le fondamenta visive della 0.5.0. Conviene arrivarci con uno streaming più regolare, una distruzione misurabile e un banco di prova affidabile.