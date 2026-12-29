# Report completo — problemi della distruttibilità e richieste per GPT Astra

Data: 29/12/2026
Autore del feedback: Leonardo (test in partita reale)
Stato: documento di passaggio per GPT Astra / Claude. La versione pubblicata buona resta
`a4726df` (server locale `http://127.0.0.1:8017/`); la candidata sperimentale è il branch
`feat/distr-quality` (worktree `/private/tmp/bologna-work/quality-all`, servita su
`http://127.0.0.1:8151/`), **non unita a `develop`**. La 8150 è stata chiusa.

Riferimenti tecnici già scritti:
- `/private/tmp/bologna-work/quality-all/piani/distr-quality-report.md` — analisi complete
  dei 6 sottogeneri e correzioni già applicate (commit `057c257`, `30e4ef2`, `8f018f5`, ...).
- `/private/tmp/bologna-work/quality-all/piani/diag-doppia-distruttibilita.md` — diagnosi
  iniziale auto vs razzo.
- `/private/tmp/bologna-work/quality-all/piani/distr-riferimenti.md` — riferimenti online
  (Rainbow Six Siege, Perlin, Marching Squares, Three.js, Rayleigh/Blast, ecc.).
- Confronto visivo (69 PNG, tre versioni): `/private/tmp/bologna-work/reports/distr-visual/index.html`.

## 1. Obiettivo

Recuperare la qualità visiva dell’originale `a4726df` e tenere le funzionalità della nuova
architettura unificata (auto, razzi, interni, edifici adiacenti, porte, detriti, crateri,
streaming/mend) senza percorsi di distruzione incompatibili. La resa delle brecce deve essere
almeno pari all’originale; gli interni devono sembrare interni veri e abitati; gli edifici
devono rompersi anche con auto e bazooka in modo coerente e comprensibile; i portici devono
rompersi come prima ma senza crateri sospesi.

## 2. Test in partita reale — problemi segnalati da Leonardo

### 2.1 Dopo la prima prova sulla candidata (prima delle correzioni `8f018f5`)
Testo sintetico del feedback, da considerare checklist di regressione:

1. **Auto contro un muro: non succede niente.** Si è schiantato con l’auto contro un palazzo e
   non si è aperto/ammaccato nulla.
2. **Bazooka: buco un po’ meglio di prima ma non come l’originale; muro trasparente dentro.**
   Sparando a un muro si crea un contorno/buco, ma dentro rimane la texture/vetrina del palazzo
   e si vede un “muro trasparente”.
3. **Le pareti interne si rompono, sì.** Questo punto funziona.
4. **Prompt «Apri la porta» ma E non apre.** Il prompt compare, premendo E la porta non si apre.
5. **Dopo un po’ gli interni non si rompono più.** Dopo una serie di distruzioni le pareti
   interne smettono di rompersi.
6. **Molti palazzi col bazooka non si rompono; criterio poco chiaro.** Non si capisce quali
   edifici siano distruttibili e quali no.
7. **I detriti dei palazzi colpiti restano sospesi in aria.**
8. **I buchi per terra non si creano più, solo i “contorni”.** Si può entrare nella buca e il
   livello si abbassa (`geo.floor`), ma il pavimento resta disegnato attraverso (si vede la
   strada sopra la buca).
9. **Non si passa attraverso i palazzi colpiti.** Anche se il bazooka apre un buco, il muro
   sembra ancora solido e non si riesce ad attraversarlo (a differenza del terreno, dove la
   collisione si abbassa).
10. Dubbio di Leonardo: “forse è solo roba visuale, cioè che non si aggiornano/rimuovono le
    pareti o qualcosa del genere?” — in realtà sono difetti funzionali e visivi insieme:
    mesh/collisioni/stanze non vengono aggiornate insieme.

### 2.2 Dopo le correzioni applicate (commit `8f018f5` e seguenti)
Leonardo ha riprovato: **«non è male ora»**; la candidata è migliorata nettamente. Restano
però questi problemi aperti, che sono il contenuto principale di questo report.

#### A. Brecce poco realistiche / poco dettagliate, sotto l’originale
- Le brecce attuali sono **meno realistiche e meno dettagliate di quelle della versione
  originale** (`a4726df`): l’originale aveva intonaco e mattoni a strati, bordi frastagliati
  con dettaglio fine, solaio rotto, mattoni e detriti vari, interno scuro e leggibile.
- Nella candidata il bordo del foro appare spesso come una fascia/contorno scuro piatto
  (“cartone”), con pochi dettagli di muratura, pochi detriti e superfici interne piatte.
- Dice Leonardo: «le brecce non sono abbastanza realistiche, sono poco dettagliate, queste
  erano ancora meglio nella versione originale».
- Da recuperare: qualità di `Wall.blow()` originale, strati murari, schegge, frattura
  multiscala, dettagli di ingresso/uscita, detriti e polvere, senza perdere il modello unico.

#### B. Interni: contenuto e arredamento
- Gli interni sono forse migliorati come continuità, ma **devono essere decorati come interni
  veri**.
- La prima versione lo faceva bene; ora Leonardo preferirebbe usare **modelli 3D reali
  scaricabili con licenze libere/gratuite** (CC0, CC BY, ecc.) invece di arredi poveri o
  piatti, documentando autore/fonte/licenza/modifiche in `CREDITS.md` e nel pannello Crediti
  del gioco (`layers/controls.js`) e in `models/CREDITS.txt` come da `AGENTS.md`.
- Le stanze dietro le porte devono esistere e essere arredate; oggi alcune stanze oltre la
  porta nascono vuote o non costruite.

#### C. Glitch grafici — screenshot in Scrivania
Leonardo ha salvato due screenshot sul Desktop:
- `/Users/leonardomannini/Desktop/Screenshot 2026-12-29 alle 14.24.57.png`
- `/Users/leonardomannini/Desktop/Screenshot 2026-12-29 alle 14.25.17.png`

Descrizione di ciò che si vede negli screenshot (da allegare a GPT Astra insieme al report):
1. **Primo screenshot (breccia grande dentro un palazzo, “Piazza Malpighi”):**
   - buco enorme con bordo a fascia scura/piatta e frastagliatura “a cartone”; pezzi di
     intonaco/mattone staccati e **sospesi in aria** attorno al foro;
   - interno con pareti bianche e **piastrelle/quadri arancioni a scacchiera** poco credibili
     (texture/pattern di riempimento stanza);
   - sul lato destro il muro/edificio risulta **trasparente/assente**: si vede la strada e
     la facciata oltre il buco come se mancasse una parete o fosse backface-culled;
   - travi/soffitto in legno visibili ma con pezzi che fluttuano; detriti e macchie rosse a
     terra; il bordo del foro non ha spessore murario convincente.
2. **Secondo screenshot (strada con portici, “Via Barberia”/“Via Mario Finzi”):**
   - facciate con buchi/crepe a fascia scura/rossa, **pezzi di facciata e portico staccati e
     sospesi** (a destra pezzi rossi vicino agli archi del portico);
   - **crateri/buche nel portico e sulla strada** poco credibili, con contorni scuri e
     “blob”/lumps sospesi o appoggiati male;
   - pattern/patch di colore piatti sulle facciate (possibile LOD/colori mancanti o facce
     non tagliate bene);
   - un’auto bianca ferma in strada, persone e arredi; i detriti non cadono come dovrebbero.

#### D. Auto contro i palazzi: non distruggono nulla, ma distruggono i portici
- «Le auto che sbattono sui palazzi non distruggono nulla, ma distruggono i portici».
- Deve funzionare: un urto d’auto contro una facciata di palazzo deve produrre almeno danno
  visibile (ammaccatura/crepe/polvere) e, sopra una soglia coerente, apertura reale con
  collisone aggiornata; non deve essere silenzioso. I portici devono continuare a rompersi
  come prima (colonne/archi/volte tramite i loro sistemi) ma senza crateri sospesi.
- Il criterio di distruttibilità deve essere unico e comprensibile per auto, razzi, portici,
  palazzi, edifici custom, muri condivisi e landmark (vedi `CONTRACT.md`/`AGENTS.md`:
  “tutto si rompe”, restano solo gli elementi che reggono altro).

#### E. Portici e crateri sospesi; onda d’urto
Richiesta esplicita di Leonardo:
- **Nei portici non si devono creare crateri sospesi nel vuoto.** I portici si rompono come
  prima (colonne/archi/volte), ma un’esplosione non deve creare un cratere sul pavimento del
  portico o a mezz’aria; il cratere va creato solo sulla strada vera, oppure non va creato.
- **L’esplosione deve creare una “onda d’urto”** che avvia il processo di rottura in tutto
  ciò che colpisce, con forza diversa a seconda della distanza: **auto, colonne, pedoni,
  muri, edifici, portici, arredi, vetri, ecc.**
- Deve essere un sistema unico, non casi separati: distanza + occlusione + tipo di materiale/
  bersaglio; il muro/solaio integro blocca o attenua l’onda, un varco/porta aperta la lascia
  passare, una porta chiusa la blocca; nessun passaggio attraverso piani integri.

## 3. Proposta tecnica per l’onda d’urto e i crateri (da attuare)

### 3.1 Crateri solo su strada vera
Prima di `craters.make(x, z, r)` (o in una funzione condivisa `craters.canMake(x, z)`):
- richiedere che il piano sotto sia il piano stradale reale: `geo.roadFloor(x,z)` e
  `geo.floor(x,z,0)` coincidenti (tolleranza), niente solaio/portico/passaggio/
  marciapiede rialzato/ponti/sotterranei/piani alti/interno edificio;
- escludere esplicitamente i pavimenti dei portici (`b.gf.f`), i passage, `geo.storeys`,
  `geo.inBuilding`, i luoghi con pavimento proprio;
- se lo scoppio avviene in un portico o su un piano, proiettare a terra `(x,z)` e creare il
  cratere solo se quel punto è strada libera; altrimenti nessun cratere (solo detriti/polvere
  locali e rottura dei componenti del portico).

### 3.2 Onda d’urto unica
Funzione consigliata `shockwave({ x, y, z, power, radius, id, dir, deep })` in
`layers/fire.js` o nuovo `lib/shockwave.js`:
1. Candidati solo dagli indici spaziali esistenti (`store.nearBBox`/`queryDamage`,
   `geo.walls/posts.near`, `movers.near`, `people.list`, `loose.near`, `indoorProps.live`,
   `traffic`); niente scansioni globali né allocazioni per frame.
2. Profilo di caduta: `k(r) = clamp(1 - (r-r0)/(R-r0), 0, 1)`, `forza = power * k^2` (o
   esponenziale), `R≈9 m`, moltiplicato per accoppiamento per bersaglio:
   muri `0.45–0.6`, solai `0.3`, vetro `1.5`, legno `0.9`, colonne/archi `0.8`,
   veicoli `0.5`, pedoni `0.6`, arredi `0.7`, pali/cartelli `0.8`.
3. Occlusione: raggio breve con `traceDamage`/`spaces.blocked` ignorando il bersaglio stesso
   (come `blockedBefore`/`ignoreDirect` già presenti), porte chiuse bloccanti, varchi aperti
   passanti, `otherLevel`/quota per non attraversare solai.
4. Consegna ai sistemi esistenti, un solo commit per bersaglio/superficie:
   - muri/solai/partizioni: `store.commit({ id:'blast:'+id+':'+surfaceId, source:'blast',
     power: forzaStrutturale, radius: raggioLocale, blast:false, dir, surfaceId })` (il ×1,8
     resta solo per il colpo diretto); sotto soglia crepe/ammaccature/polvere, sopra buco;
   - portici/colonne: `ctx.breakables.hit()`/`layers/colonne.js` con quantità di moto
     proporzionale alla forza; nessun `Wall`/cratere generico lì;
   - auto: `ctx.traffic.knock` + `damageVehicle` con impulso `forza/massa`;
   - pedoni: `ctx.people.knock/hurt/panic`; arredi/pali/segnali/alberi/vetri:
     `props.knock`, `breakables.hit`, `panes`, `loose`.
5. Evento unico per scoppio, seed deterministico da id/posizione, tetto ai bersagli, lavori
   pesanti (taglio mesh) nella coda esistente.

## 4. Cause tecniche già individuate (dalle analisi del 29/12)

Per non far ripetere la diagnosi a GPT Astra, sintesi (dettagli in `distr-quality-report.md`):
- **Superfici con `faces: []`** (`ensureWallSurface`): il commit apre solo collisione/core,
  non taglia la facciata visibile → contorno + texture residua. Risolto in parte registrando
  `gf.i` dei portici (`layers/buildings.js`), unificando `far`→`facade` e con guardia
  `clipped > 0` in `breach-geometry.js`; restano da registrare i fronti artigianali di
  Quadrilatero/Moline/locali e i vetri trasparenti.
- **Auto**: altezza con terreno aggiunto (corretta in `hy=up` locale), soglie sotto `GONE`
  senza resa visiva (servono ammaccature/crepe/polvere), `covers` incoerente tra ramo store
  e legacy, ritorni silenziosi. I portici si rompono con i loro sistemi ma i palazzi no →
  allineare il percorso auto ai muri/edifici reali e dare feedback sempre.
- **Collisioni**: `solidIntervals` creava sliver a `y≈0` che bloccavano il passaggio;
  corretto con estensione a terra delle aperture e scarto sliver; `World.wall` usa y reali;
  `geo.move` del giocatore ora passa `lift+.4`; `wakeAt`/appoggi restano da collegare.
- **Detriti**: nascevano dentro il collisore del muro e Rapier li congelava; ora offset
  unilaterale e niente sleep in volo per età; restano da agganciare meglio solai/supporti e
  `Pieces` ai solai C/store.
- **Crateri**: maschera R8 con byte `1` invece di `255` (corretto in `057c257`): il
  pavimento non veniva mai scartato.
- **Porte E**: `doorAt` accetta porte di stanze non costruite; stanze oltre la porta non
  create; `openPlanDoor` ignorava l’esito; `breach-hit` non rispettava `doorPassable`;
  corretto in `8f018f5` (porte visibili, stanza adiacente creata all’apertura, trace
  bloccato da porta chiusa), da verificare a fondo con input reali.
- **Interni che smettono di rompersi**: `fire.js` si auto-occludeva nel blast radiale
  (corretto con `blockedBefore`), commit staged che falliscono silenziosamente su mesh reali,
  cambio id con `splitCluster`, `spaces.ensure` che saltava `activatePlanCollision` su colpi
  a solaio (corretto), `MAX_ROOMS` non applicato, code FIFO che possono affamare i rebuild.
- **Test**: quasi tutti Node con fixture sintetiche (case piatte, mesh quad, `geo.height=0`,
  `fire.blast` stub, niente streaming/LOD/input/fisica reali); servono test su tile reali
  `data/t`, `gf`/portici, Quadrilatero, auto con `driving.js`, keydown reali, pixel/raycast
  nel foro, stream/mend ciclico.

## 5. Stato attuale della candidata

- Branch `feat/distr-quality` in `/private/tmp/bologna-work/quality-all`; commit recenti:
  `057c257` (crateri), `30e4ef2` (analisi, far/facade, altezza crash), `8f018f5` (portici,
  collisioni, porte, detriti, `World.wall`, blast), `7386653` (report).
- Test offline elencati in `distr-quality-report.md` tutti verdi dopo `8f018f5`;
  `node test/run.mjs` era verde prima degli ultimi fix e va rieseguito; la prova reale di
  Leonardo dopo `8f018f5` dice «non è male ora», ma restano i problemi di sezione 2.2.
- Server: originale `a4726df` su `http://127.0.0.1:8017/`; candidata su
  `http://127.0.0.1:8151/`. Nessun merge su `develop` senza approvazione di Leonardo.

## 6. Priorità consigliate per GPT Astra / Claude

1. **Glitch grafici bloccanti** degli screenshot: facce/muri trasparenti o mancanti attorno ai
   fori, pezzi e detriti sospesi, bordo-cartone scuro, pattern/piastrelle innaturali, crateri
   nel portico/sopra il vuoto, patch di colore sulle facciate.
2. **Qualità delle brecce** almeno pari all’originale `a4726df` (muratura a strati, bordi
   frastagliati, spessore reale, detriti vari, niente texture residue).
3. **Auto sui palazzi**: danno visibile e apertura coerente; portici come prima.
4. **Onda d’urto unica** + crateri solo su strada vera (sezione 3).
5. **Interni veri**: stanze oltre le porte costruite e arredate; modelli 3D reali con licenze
   libere/gratuite e crediti obbligatori (`CREDITS.md`, `models/CREDITS.txt`, pannello
   Crediti), evitando pattern finti a scacchiera.
6. **Affidabilità**: porte E reali, interni che continuano a rompersi dopo molte distruzioni,
   detriti appoggiati, streaming/mend, criteri di distruttibilità chiari e documentati.
7. **Test reali**: tile `data/t`, palazzi normali/porticati/custom/condivisi, auto guidata
   vera, bazooka, porte con input, crateri con pixel/raycast, 100 impatti consecutivi,
   Firefox/Zen e touch, `tools/perf.mjs` entro i budget di `CONTRACT.md`.

## 7. Vincoli da rispettare (da `AGENTS.md` / `CONTRACT.md`)

- Tutto distruttibile con la stessa fisica, “tutto come la strada”; nessuna zona protetta
  tranne ciò che regge altro; niente muri invisibili o pezzi sospesi.
- Nessuna dipendenza nuova a runtime, niente CDN; solo asset con licenza ridistribuibile e
  crediti obbligatori nello stesso commit (modelli 3D inclusi).
- Rispettare budget prestazioni: 1,5 ms CPU/layer, 60 draw call/layer, 250k triangoli/layer,
  nessun nuovo `discard`, `frustumCulled=false`, luci con ombre, nessuna allocazione per
  frame, nessuna scansione globale.
- Non pubblicare/mergiare su `develop` prima della prova diretta e dell’approvazione di
  Leonardo; mantenere `a4726df` su `8017` come riferimento buono.
