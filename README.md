# Bologna in 3D

Mappa 3D interattiva e procedurale dell'intera città di Bologna, costruita dai dati reali di OpenStreetMap e dal modello digitale del terreno della Regione Emilia-Romagna. Si cammina a livello stradale o si vola sopra i tetti, si cambia l'ora del giorno (ciclo giorno/notte di 10 minuti ciascuno), si entra nelle chiese e nei negozi, si guidano auto, moto, bici e mezzi pubblici.

Tutto gira nel browser con **Three.js** (incluso in `vendor/`), senza build step, senza bundler e senza asset esterni a runtime: suoni e dati sono nella repo.

---

**Online:** https://grandtheftbolo.archleo.net (GitHub Pages, dal ramo `main`).

Il gioco è su `/play/` (Modalità Storia), `/play/?modo=libero` (Gioco Libero) e `/play/debug/`; la radice è la pagina d’ingresso.
La Storia inizia con 300 € e sblocca le armi attraverso le missioni. In Gioco Libero e debug sono disponibili tutte le armi, munizioni infinite, invincibilità e strumenti di esplorazione; Gioco Libero esclude la storia, mentre debug permette anche di impostarne lo stato. I progressi di ciascuna modalità sono separati.

## Come lanciare

Serve un browser moderno con WebGL 2 (Chrome, Edge, Safari, Firefox) e Python 3.

```sh
# dalla cartella del progetto
python3 tools/serve.py --open
```

Si apre su `http://127.0.0.1:8017/`. Per usare un'altra porta:

```sh
PORT=8150 python3 tools/serve.py
```

**Log e rapporti di bug:** `python3 tools/serve.py -v` scrive una riga per richiesta (stato, byte, durata), errori, richieste lente (oltre 500 ms) e un riepilogo con Ctrl+C; `-vv` aggiunge file, header principali, cambiamenti della copia e statistiche ogni 30 secondi; `-vvv` tutti gli header, le connessioni e le tracce degli errori. I log vanno su stderr (`2> server.log` per salvarli). Con `-v` o più, il tasto **U** nel gioco salva il rapporto in `reports/<data-ora>/` (`report.json` e `shot.jpg`), tramite `POST /__report`. Senza opzioni il server resta muto. Prova: `node test/serve-log.mjs`.

Su macOS si può anche fare doppio clic su `start.command`.

> **Nota:** aprire `index.html` direttamente con `file://` non funziona (i moduli ES e i `fetch` dei dati richiedono un server HTTP).

Il primo caricamento scarica i dati locali (`data/`); non serve alcuna connessione a Internet.

---

## Copie di prova (Archleo, solo dalla VPN)

| Indirizzo | Cosa contiene |
|---|---|
| http://bologna.archleo.net | il ramo `develop` di GitHub, aggiornato da solo ogni tre minuti |
| http://bologna-staging.archleo.net | la versione candidata scelta, anche se non è su GitHub |

In alto al centro si legge copia, ramo, commit e data. I salvataggi sono separati fra le due copie e dal gioco pubblico. Chrome può avvisare che il sito non è sicuro, perché è `http`: si sceglie «Continua».

```sh
node tools/pubblica-prova.mjs staging [ramo]      # manda il ramo su staging (circa due minuti)
node tools/pubblica-prova.mjs indietro staging    # torna alla copia prima (anche develop)
node tools/pubblica-prova.mjs stato
```

Una copia va online solo dopo essersi caricata fino in fondo in un browser, senza errori; altrimenti resta quella di prima. Tutto sta in `tools/prove/`, e su Archleo in `~/bologna-prove`: un contenitore senza porte esposte dietro l'nginx di casa (`~/server/jellyfin/nginx/templates/bologna.conf.template`) e il timer `bologna-develop.timer`. Registro: `journalctl --user -u bologna-develop`.

## Comandi principali

| Azione | Tasto / comando |
| --- | --- |
| Camminare | `W` `A` `S` `D` (o stick sinistro su touch) |
| Correre / andare piano | `Shift` (o `Caps Lock` come interruttore) / `Y` (un tocco accende, un altro spegne) |
| Saltare | `Space` |
| Pugno e calcio | `Q` o clic (pulsante Punch su touch). Premuto di seguito fa la combinazione: diretto sinistro, diretto destro, gancio, montante, calcio. Guardando in basso si colpisce chi è a terra. Il suono cambia con ciò che si colpisce; i veicoli si ammaccano, vetri e fari si crepano e poi si rompono, moto e bici cadono, le auto suonano l’allarme o il conducente reagisce |
| Interagire (negozi, portali, mezzi, oggetti) | `E` (o tap sul pulsante azione) |
| Borsa / inventario | `I` |
| Cambiare arma | rotellina o `Tab` (a piedi): mani e armi disponibili. Con un’arma in mano `Q` o clic spara (pulsante Fuoco su touch); la Magnum ne ha sei nel tamburo: tieni premuto il tasto destro per mirare, `R` o il pulsante Ricarica riempie il tamburo. Su touch si cambia arma toccando l’etichetta in basso |
| Ruota delle armi | a piedi: tieni premuto `Tab` (il gioco si ferma), punta col mouse e lascia; al centro le mani. Un tocco di `Tab` passa all’arma dopo |
| Telefono (Moviti, RideBolo, Musica, Parvenza) | `P`; frecce e `Invio` per navigare tra app e controlli |
| Mappa grande (volo) | `M` (o `F`); in volo un clic mostra “Walk here” |
| Menu, impostazioni, comandi, “Vai a” | `Esc` |
| Diario delle missioni | `J` (in Modalità Storia e Debug) |
| Guidare mezzi | `W`/`S` acceleratore e freno, `Space` freno a mano, `A`/`D` sterzo, `V` vista, `R` ripara / rimetti l'asta del filobus, `E` sali / scendi / salta fuori |
| Acrobazie | bici non elettrica e moto: tieni `Q` per impennare (in moto con `W`), `Space`/`S` rimettono giù la ruota; bici: `C` salta (tienuto un attimo, più in alto) |
| Bici: sprint | colpi rapidi di `Shift` o `W` mentre si pedala |
| Chiudere pannelli o menu | `Esc` |

Con il telefono aperto le frecce e `Invio` navigano nel telefono; `W` `A` `S` `D` continuano a muovere il personaggio o il veicolo. L’app **Musica** legge file audio personali e cartelle con sottocartelle direttamente dal dispositivo. Nei browser che supportano il collegamento alle cartelle salva solo il riferimento e può chiedere di nuovo il permesso; negli altri occorre riselezionare i file a ogni visita. I brani importati prima di questa modifica rimangono nel browser finché non vengono rimossi; può riprodurli in ordine casuale anche a telefono chiuso. Finché un brano è selezionato il personaggio indossa auricolari con filo. Dal banner: `4` precedente, `5` pausa/riprendi, `6` successivo, `-`/`+` volume, `0` ferma e chiude. **Parvenza** mostra la festa di Piazza Scaravilli quando è in corso (23:00–05:00) e permette di impostare il navigatore.

Nel menu **Esc** ci sono **Impostazioni**, **Comandi**, Crediti, Changelog, «Vai a» e il salvataggio. **Impostazioni** è diviso in Grafica (qualità Bassa / Media / Alta / Elevata o Personalizzato, tutte le voci grafiche manuali, densità di veicoli e persone Bassa / Media / Alta / Elevata, risoluzione con i pixel veri, Nitida veloce, risoluzione dinamica — spenta di default: se accesa adatta da sola la risoluzione di disegno tra il 55% e il 100% per tenere i 60 fps, ingrandendo con Nitida veloce quando l’occlusione ambientale è attiva —, dimensione interfaccia), Audio (audio generale e volumi separati per effetti/ambiente, veicoli, musica e radio, in percentuale), Comandi (collegamento al menu dei comandi) e Gioco (modalità navigatore, mappa, e in Gioco Libero/Debug ora e meteo). Tutte le scelte sono salvate in `localStorage`; **Ripristina predefiniti** chiede conferma e riporta subito ogni sezione ai valori iniziali. Il changelog nel menu mostra gli ultimi 5 aggiornamenti, con il link alle release GitHub per tutti gli altri.

**Densità di veicoli e persone** (`lib/density.js`, salvata in `localStorage['bologna-density']`): la scala è più leggera di prima e il livello predefinito **Elevata** corrisponde alla vecchia «Bassa»: a qualità normale circa 230 pedoni dinamici più quelli scriptati e 52 auto in strada, 90 persone sotto la stazione e 40 in superficie.

**Grafica — preset** (`lib/gfx-settings.js`, salvati in `localStorage['bologna-gfx']`, con migrazione dai vecchi `bologna-quality` e `bologna-cinematic`):

| Voce | Bassa | Media | Alta | Elevata |
| --- | --- | --- | --- | --- |
| Qualità dei layer (`quality`) | 0 | 1 | 2 | 2 |
| Occlusione ambientale e glow (`ao`, passaggio fine-pass) | Off | Off | On | On |
| Riflessi (`reflections`) | Off | Off | Off | On |
| Bologna Cinematic (`cinematic`) | Off | Off | Off | On |
| Superfici PBR (`pbr`) | Off | Off | On | On |
| Dettagli facciate (`detail`) | Off | Off | On | On |
| Ombre (`shadows`) | Spente | Normali | Normali | Dettagliate |
| Vegetazione ed erba (`vegetation`) | Poca | Media | Piena | Piena |
| Pioggia e neve (`particles`) | Poche | Medie | Medie | Molte |
| Superfici bagnate (`wet`) | Semplici | Normali | Piene | Piene |
| Nuvole (`clouds`) | Leggere | Medie | Dettagliate | Dettagliate |
| Distanza visuale massima (`viewDistance`) | 200 m | 330 m | 450 m | 600 m |
| Nebbia (`fog`) | Normale | Normale | Normale | Normale |

**Alta** è il compromesso equilibrato: passaggio fine-pass con occlusione ambientale e glow, superfici PBR, dettagli facciate e nuvole piene, ma senza riflessi cubemap e senza ACES/graduazione (ombre normali, pioggia e neve medie). **Elevata** aggiunge riflessi, Bologna Cinematic, ombre ravvicinate, pioggia e neve piene e la distanza massima.

**Superfici PBR (KTX2).** Quando la voce `pbr` è accesa, `lib/surfaces.js` carica gli array compressi `textures/pbr/surfaces_a.ktx2` (colore sRGB e altezza) e `surfaces_b.ktx2` (normale, ruvidità e occlusione) con `KTX2Loader` locale e il transcoder Basis Universal in `vendor/ktx2/` (nessun CDN); occupano circa un quarto della memoria delle texture RGBA8 con mipmap. Se il browser non ha WebAssembly, Worker o una texture compresa supportata, oppure se un file o `means.json` manca/è errato, il gioco ripiega senza errori in console sulle WebP originali in `textures/pbr/`. Con `pbr` spenta (Bassa, Media) i file KTX2 non vengono richiesti.

**Voci manuali** (ognuna si applica e si salva subito; se una voce non corrisponde più al preset, la qualità mostra «Personalizzato»): Qualità grafica (Bassa / Media / Alta / Elevata), Occlusione ambientale e glow (On / Off), Riflessi (On / Off), Bologna Cinematic (On / Off; accendendolo si accende anche l’occlusione ambientale se serve), Superfici PBR (On / Off), Dettagli facciate (On / Off), Ombre (Spente / Normali / Dettagliate), Vegetazione ed erba (Poca / Media / Piena), Pioggia e neve (Poche / Medie / Molte), Superfici bagnate (Semplici / Normali / Piene), Nuvole (Leggere / Medie / Dettagliate), Distanza visuale (200 / 330 / 450 / 600 m), Nebbia (Leggera / Normale / Densa).

**Distanza adattiva e nebbia.** La distanza visuale è un massimo: a piedi in città il raggio dei dettagli è circa il 62% del valore scelto (i palazzi coprono) e sale fino al 100% in alto (`ctx.viewHigh`, colline) o in volo. `ctx.gfx.viewDistance()` / `effectiveDetail()` danno il raggio effettivo, usato dai tile di dettaglio (`layers/stream.js`), dalle facciate (`layers/buildings.js`), da alberi ed erba (`layers/trees.js`, `layers/grass.js`), dai lampioni (`layers/effects.js`) e da `lib/far-cull.js`. A livello strada la nebbia arriva piena al bordo dei tile di dettaglio (distanza effettiva più 260 m, regolata da Nebbia), così il passaggio alla città semplificata non si vede; in alto e in volo la foschia resta ampia per la vista aperta. Il meteo (Nebbia, Temporale, Pioggia) può solo stringere la nebbia, mai allargarla oltre quella della distanza visuale. Le impostazioni grafiche non cambiano mai da sole: adattiva è solo la distanza dei dettagli (resa), non il preset né la risoluzione.

**Ora e Meteo**, in Gioco Libero e debug (Esc → Impostazioni): Auto (ciclo lento, default), Sereno, Poco nuvoloso, Coperto, Pioggia, Temporale, Nebbia, Neve (solo da menu). Il meteo attuale si legge anche sul telefono; per le prove si può aprire `?weather=storm`.

In alto a destra c’è una piccola **legenda dei comandi rapidi** (cliccabile): Menu e impostazioni, Inventario, Telefono, Missioni, Mappa. La barra in basso è stata rimossa: tutte le funzioni restano accessibili da tastiera (`Esc`, `I`, `P`, `J`, `M`) o dal menu. Il menu **Comandi** (Esc → Comandi) è diviso per sezioni (Camminare, Lotta, Armi, Veicoli, Mezzi pubblici, Mappa, Telefono, Zaino e oggetti, Altro), con ricerca, tabella delle combinazioni di lotta e voci adattate alla modalità e al touch.

---

## Struttura del progetto

```
index.html, play/, style.css   pagina d’ingresso e gioco, import map per Three.js
main.js                    bootstrap: renderer, scena, ctx, caricamento ordinato dei layer
layers/                    funzionalità della città (un modulo per layer)
lib/                       librerie condivise (geometria, terreno, veicoli, persone, rete, ecc.)
data/                      dati della città, del terreno, del traffico e dei pedoni
sounds/                    campioni audio reali + CREDITS.txt
models/                    modelli 3D locali (pigeon.glb; crediti in CREDITS.md)
vendor/                    Three.js e controlli (MIT), Rapier (Apache 2.0), Basis Universal per KTX2 (Apache 2.0)
CREDITS.md                 crediti di modelli e asset (licenze CC BY 4.0 ecc.)
tools/                     server locale e script di generazione/aggiornamento dei dati
CONTRACT.md                interfacce condivise tra i layer
NOTES.md                   note su coordinate, dati, terreno e preferenze del progetto
```

### Come è fatto

- **Nessun build step**: moduli ES nativi caricati dal browser; Three.js è mappato con una `importmap` su `vendor/three.module.js`.
- **`ctx`** è l'oggetto condiviso creato in `main.js` (scena, camera, renderer, `geo`, `tiles`, `movers`, `bus`, `people`, `traffic`, `transit`, `audio`, ...). I layer vengono caricati in ordine: i successivi possono usare ciò che i precedenti registrano su `ctx`.
- **Layer opzionali**: ogni file in `layers/` esporta `async add(ctx)` e può restituire una funzione `update(dt, now)`. Se un layer “vivo” fallisce, la mappa continua a funzionare.
- **Tile e streaming**: `layers/stream.js` costruisce i dettagli dei tile da 500 m attorno a `ctx.focus` in piccoli _time slice_ e mostra la versione semplificata altrove (`data/t/` per il dettaglio, `data/far.json` per la città lontana).
- **Terreno**: tutti i layer lavorano in coordinate piatte (`y` = altezza dal suolo locale); `lib/terrain.js` alza vertex shader e camera tramite gli shader chunk di Three.js. I materiali che non devono muoversi (celle, camera, particelle) impostano `material.userData.noTerrain = true`.
- **Coordinate**: metri da Piazza Maggiore (44.4938, 11.3430); `x` = est, `z` = sud, `y` = su. `yaw 0` guarda a nord (`-z`). Dettagli in `NOTES.md`.
- **Suoni**: registrazioni reali in `sounds/` (CC0 / pubblico dominio; vedi `sounds/CREDITS.txt`), riprodotte con Web Audio. Allo scoccare di ogni ora di gioco le campane si sentono entro 300 metri dalle chiese, con volume e direzione legati alla posizione.
- **Ritmi della città**: traffico più intenso alle 8–10 e 16–18, più furgoni e serrande dei negozi che si aprono al mattino; fra le 9 e le 14 bambini e accompagnatori nei pressi delle scuole; giovani intorno ai locali dalle 20 alle 4. Le posizioni provengono dai dati OSM e dalla categoria «Bar e locali» della mappa; i luoghi OSM si aggiornano con `tools/build-daily-places.mjs`.
- **Dati**: OpenStreetMap (ODbL) per edifici, strade, portici, alberi, fermate e rete; DTM 5×5 LiDAR della Regione Emilia-Romagna (CC BY 4.0) per le altezze. I crediti (`© OpenStreetMap contributors` e DTM) stanno nel menu, alla voce Crediti, e vanno mantenuti.

---

## Come sviluppare

### 1. Aggiungere o modificare un layer

Leggi prima `CONTRACT.md`: descrive `ctx`, gli eventi (`ctx.bus`), i budget di prestazioni e lo stile (grafica procedurale, niente loghi o librerie esterne, commenti in inglese).

Un layer minimo:

```js
// layers/esempio.js
export async function add(ctx) {
  // costruisce geometria/scene usando ctx.scene, ctx.geo, ctx.uniforms, ...
  return (dt, now) => { /* aggiornamento per frame (opzionale) */ };
}
```

Poi aggiungilo all'array `LAYERS` in `main.js` (l'ordine conta):

```js
['esempio', 'Loading example', 1],
```

Il terzo valore `1` indica un layer “vivo” opzionale: se fallisce viene saltato con un avviso in console.

### 2. Provare in locale senza toccare la copia pubblicata

Tieni una copia di lavoro separata e servila su una porta diversa:

```sh
rsync -a ~/bologna-3d/ /tmp/bologna-stage/
cd /tmp/bologna-stage && PORT=8150 python3 tools/serve.py
```

Apri `http://127.0.0.1:8150/`, verifica la console (nessun errore) e poi allinea la copia pubblicata:

```sh
rsync -a /tmp/bologna-stage/ ~/bologna-3d/
```

### 3. Prove automatiche

```sh
node test/run.mjs
```

La suite offline (`node tools/test-offline.mjs`) controlla la sintassi dei moduli del gioco e i test deterministici del motore, inclusa la parte senza browser di `test/missioni.mjs`. GitHub Actions la esegue con Node 24 su ogni pull request e push verso `develop` e `main`. Il check `game-tests` è obbligatorio per unire le PR; il proprietario conserva il bypass amministratore. Il collaudo nel browser e le misure GPU di rilascio restano prove separate.

Serve Node 22 o più recente, Python 3 e Google Chrome (altro percorso: variabile `CHROME`); niente pacchetti da installare. Avvia un server suo su una porta libera, carica il gioco in Chrome senza finestra e controlla: caricamento, layer presenti, console senza errori né avvisi e le funzioni principali (camminare, calci, mezzi, mappa, armi). Stampa `ok` / `NO` per ogni voce ed esce con 1 se qualcosa non va. Con `URL=http://127.0.0.1:8017/ node test/run.mjs` usa un server già acceso. `test/chrome.mjs` è il piccolo pilota di Chrome, riusabile per prove mirate (`open`, `evaluate`, `until`).

`node test/prestazioni.mjs` è il controllo delle prestazioni in Chrome senza finestra: carica il gioco in prova, ferma il giocatore in Piazza Maggiore alle 11, lascia assestare la scena e misura per circa 7 secondi draw call e triangoli per frame, heap JS, allocazioni e GC, fps e console. Stampa `ok` / `NO` con limiti larghi anti-regressione (non obiettivi) ed esce con 1 se qualcosa non va; accetta `URL=` come `run.mjs` e `SECS=` / `WARM=` per i secondi di misura e di assestamento.

`node tools/perf.mjs <etichetta> [chrome|open:<App>] [scenario,…]` misura in una finestra Chrome vera (o in un altro browser con `open:`) fps, 1% low, mediana, p95/p99, scatti oltre 22/33/50/250 ms, CPU per layer, GPU per frame (una query `EXT_disjoint_timer_query_webgl2` isolata per frame, oppure `null` se il timer non è affidabile), draw call, triangoli e memoria; `EXTRA='&secs=12&gfx=media&dynres=1&fine=0&res=50'` aggiunge parametri all'URL. La telemetria `ctx.perf` (`&trace` o debug), se attiva, viene sospesa durante ogni misura e riaccesa dopo, così non altera i numeri. `node tools/bench-ab.mjs --a <cartellaA> --b <cartellaB> --scenarios maggiore,guida --reps 5 --secs 30` esegue lo stesso confronto A/B alternato (mediane, min–max, variazioni percentuali, JSON in `piani/perf/`); `node tools/bench-ab.mjs --help` per le opzioni (`--extra`, `--a-extra`, `--b-extra`, `--warm`, `--density`, `--headless`).

`node tools/perf-confronta.mjs piani/perf/prima.json piani/perf/dopo.json` confronta due file di `tools/perf.mjs` e stampa per ogni scenario le differenze di fps, p95, CPU totale e layer principali, draw call, triangoli, heap, allocazioni e GC; scenari o valori mancanti compaiono come tali. È uno strumento di lettura, non un test.

Per i lavori sulle prestazioni c'è la skill `.claude/skills/ottimizza/SKILL.md` (`/ottimizza <testo>`): regole, strumenti di misura e procedura PRIMA/DOPO.

### I testi delle missioni (dialoghi, messaggi, obiettivi)

Sono in `lib/story/testi/`, un file Markdown per missione (`01-studenti.md`). Si modificano a mano: ogni testo è una riga
`- chiave = testo`; si scrive dopo il segno `=`, tutto sulla stessa riga, senza toccare la chiave. Titoli e riquadri sono
note per chi scrive (cosa deve esprimere la battuta) e il gioco non li legge. Si salva: sul server locale (`tools/serve.py`) il gioco rilegge il file da solo e aggiorna dialoghi, nomi e note senza
ricaricare la pagina (anche il dialogo già aperto: la battuta in corso e la successiva seguono il file); altrove basta ricaricare. Una riga
vuota, mancante o scritta male non rompe nulla: nel gioco compare `[DA SCRIVERE: chiave]`. Per aggiungere una battuta fra
due, basta una riga nuova con lo stesso inizio e una lettera in più (`offerta.1b` fra `offerta.1` e `offerta.2`): i
dialoghi di `lib/story-text.js` (`dialogue`) la inseriscono da soli. Un messaggio già arrivato nel
telefono conserva il testo di quando è arrivato. Nello stesso file ci sono le note da trovare: ogni riga `nota.<nome>.1`, `.2`, …
(fino a `.6`) è un paragrafo del foglio.

La sintassi completa dei dialoghi a copione (`## Dialogo: offerta`, battute `marco: ...`, scelte, rami, `[fine]`/`[stop]`, `[se ...]`/`[set ...]`, `tu: ...`) è in **`DIALOGHI.md`**.

`node test/missioni.mjs` prova il motore delle missioni: le regole da sole e poi un giro intero in gioco con la missione finta di `test/missione-demo.js` (i giocatori non la vedono). Con `SHOTS=/una/cartella` salva anche le schermate. Il formato delle missioni è in `CONTRACT.md`, «Missions».

`node tools/smoke-quadrilatero.mjs` (pagina `test/smoke-quadrilatero.html`) è una prova veloce dei layer del Quadrilatero (`layers/quadrilatero*.js`) senza caricare la città né usare la GPU: costruisce un `ctx` finto con il vero THREE, i veri moduli `lib/` e i veri perimetri degli edifici, esegue `add()` e `update()` di giorno e di notte, e stampa `ok` / `NO` per errori lanciati, `console.error`/`warn`, import falliti e il messaggio «layer switched off», con conteggi di mesh, triangoli e draw call per layer (i layer non ancora scritti risultano «missing», senza far fallire). Porta fissa con `SMOKE_PORT`.

### 4. Rigenerare i dati (solo se servono nuovi dati OSM o del terreno)

I dati già pronti sono in `data/`. Per ricostruirli servono i file grezzi:

- Overpass: `tools/queries/q1..q7.txt` → salvare le risposte come `r1.json` … `r7.json` in una cartella `<osm>`.
- DTM regionale: cartella `<dem>` con `f1..f4.tif`, `coarse.tif` e `r2.json` (vedi commenti in `tools/build-terrain.mjs`).

Poi, dalla radice del progetto:

```sh
node --max-old-space-size=6000 tools/build-city.mjs <osm> data
node --max-old-space-size=8000 tools/build-props.mjs <osm> data
node --max-old-space-size=6000 tools/build-transit.mjs <osm> data
node --max-old-space-size=6000 tools/build-roadgraph.mjs <osm> data
node tools/build-rail.mjs <overpass-rail.json> data/rail.json   # binari attorno a Bologna Centrale (query in testa al file)
node --max-old-space-size=4000 tools/build-crowd.mjs <osm> data
node tools/build-daily-places.mjs <osm>/r6.json data
node tools/build-terrain.mjs <dem> data
node tools/build-navigation.mjs data
node tools/build-terrain-detail.mjs <dem> data
node tools/build-bikering.mjs data
node tools/build-lamps.mjs <osm>/r6.json data
```

Alcuni dati richiedono patch idempotenti dopo la ricostruzione (servono a togliere edifici generici dove ci sono monumenti fatti a mano):

```sh
node tools/patch-montagnola.mjs data
node tools/patch-galliera.mjs data
node tools/patch-scaravilli.mjs
node tools/patch-cuore.mjs
node tools/patch-scuderia.mjs   # portico reale delle Scuderie Bentivoglio (La Scuderia)
node tools/patch-freud.mjs      # il suo tratto davanti al Bar Freud e il dehors
node tools/patch-portaeuropa.mjs data   # Porta Europa: via Stalingrado sotto l’edificio-ponte
node tools/patch-portici.mjs          # portici delle quattro vie dalla mappa del Comune (prima di patch-vie)
node tools/patch-portici.mjs "Via delle Moline"   # il portico di via delle Moline
node tools/patch-moline.mjs           # colori, portico e arredi di via delle Moline (dopo patch-portici)
node tools/patch-vie.mjs data          # Zamboni, Pratello, San Vitale, Petroni: traffico e carreggiate libere (dopo build-props e build-roadgraph)
node tools/build-far-traffic.mjs data # per ultimo, senza rete: le strade grandi del traffico lontano (data/traffic-far.bin), da data/graph
```

Dopo ogni ricostruzione di `build-city`, ripetere `build-props`, `build-transit`, `build-roadgraph`, le patch e infine `build-far-traffic`. Dettagli in `NOTES.md`.

Le texture PBR compresse (`textures/pbr/surfaces_a.ktx2`, `surfaces_b.ktx2` e `means.json`) si rigenerano dalle WebP con `node tools/build-textures-ktx2.mjs` (servono `ffmpeg` e `basisu` di Basis Universal; non servono al gioco).

### 5. Convenzioni

- Nessuna dipendenza esterna oltre a Three.js e Rapier in `vendor/`; nessuna risorsa remota a runtime.
- Nomi e commenti del codice in inglese; stile leggero, orientato al frame rate (instancing, geometrie unite, niente allocazioni per frame).
- Non usare il pointer lock su browser Firefox-based (Zen incluso): il mouse può bloccarsi a livello di sistema. `Esc` deve sempre liberare il mouse.
- Le modifiche ai dati OSM devono restare compatibili con i test di caricamento: nessun errore in console, layer opzionali che degradano senza bloccare la mappa.

---

## Crediti e licenze

- **Dati della città**: © collaboratori di OpenStreetMap, licenza [ODbL](https://www.openstreetmap.org/copyright).
- **Portici di Zamboni, San Vitale, Petroni e Pratello**: Comune di Bologna, Open Data, “Origini di Bologna - portici” (CC BY 4.0).
- **Terreno**: DTM 5×5 LiDAR della Regione Emilia-Romagna, CC BY 4.0.
- **Three.js** e controlli: MIT (vedi `vendor/three-LICENSE`).
- **Rapier 3D** (`vendor/rapier.mjs`, pacchetto compat 0.21.0, WASM incluso): Apache 2.0, © Dimforge (vedi `vendor/rapier-LICENSE`).
- **Animazioni per rialzarsi, per caricarsi in spalla e per scansare i veicoli**: ricavate dal CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), conversione BVH di B. Hahne. I dati sono stati ottenuti da mocap.cs.cmu.edu; il database è stato creato con il finanziamento NSF EIA-0196217.
- **Modello 3D dei piccioni** (`models/pigeon.glb`, usato da `layers/pigeons.js`): **"Pigeon" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0**; sorgente https://vinish.dev/free-3d-models/birds#pigeon, licenza https://creativecommons.org/licenses/by/4.0/. Modificato: ridotto/riscalato per il gioco (LOD riggato + sagome semplificate). Dettagli in `CREDITS.md`.
- **Suoni e musica**: registrazioni e brani con licenza libera, elencati in `sounds/CREDITS.txt`.
- **Suoni**: campioni da freesound.org (CC0; quelli dei pugni, `sounds/hit-*.mp3`, con autori e link in `sounds/CREDITS.txt`) musica techno/hard techno CC BY da netlabel (Internet Archive) per il set di Scaravilli e le casse in strada e canto gregoriano di pubblico dominio da Internet Archive; elenco completo in `sounds/CREDITS.txt`.
- Il codice del progetto è dell'autore; le licenze dei dati e degli asset sopra restano valide.

**Bar di Piazza Maggiore** (`lib/caffe-data.js`): nomi e indirizzi da OpenStreetMap (© contributori OpenStreetMap, ODbL; nodi 3247425712, 2353728893, 3247425709, 4265181386), confrontati con [tripaligner: Vittorio Emanuele](https://tripaligner.com/countries/italy-15/destinations/bologna-3072/places/bar-vittorio-emanuele-dal-1882-4132286), [zero.eu](https://zero.eu/de/luoghi/219744-caffe-vittorio-emanuele,bologna/), [wanderlog: La Torinese](https://app.wanderlog.com/place/details/1700649), [italianliving](https://italianliving.com/restaurants/chinese/lov/la-torinese-1888), [tripaligner: Bidibo](https://tripaligner.com/countries/italy-15/destinations/bologna-3072/places/bidibo-cafe-bistro-2102591), [wanderlog: Bidibo](https://wanderlog.com/place/details/3391005/bidibo), [cylex: Bar Romano](https://www.cylex-italia.it/bologna/bar-romano-s-n-c--7459691.html). Interni, colori, listini e insegne sono di fantasia; nessun logo è copiato. La musica dei musicisti di strada è registrata (autori in `sounds/CREDITS.txt`).

Prima e dopo dell’ottimizzazione della 0.4.4: [`piani/perf/0.4.4-risultati.md`](piani/perf/0.4.4-risultati.md).
