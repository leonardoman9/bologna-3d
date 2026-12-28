# Misure: comandi e formati

Tutti i comandi si lanciano dalla radice del worktree. Prima di misurare: Mac fermo, alimentatore attaccato, nessun altro agente/test pesante, `node tools/vivo.mjs stop`. Usa etichette nuove (es. `prima-maggiore`, `dopo-maggiore`) per non sovrascrivere `piani/perf/prima.json`, che è un esempio versionato.

## 1. Telemetria (flight recorder) — in arrivo

Prevista dai rami `opt/telemetry-*` (`lib/perf-recorder.js`, `ctx.perf`, `tools/perf-report.mjs`, `piani/telemetria.md`). **In questo branch i file non ci sono ancora**: controlla con `ls lib/perf-recorder.js tools/perf-report.mjs piani/telemetria.md`; se mancano, salta al punto 2 e usa `tools/perf.mjs`. Quando ci saranno, nomi e formato esatti sono nell'intestazione di `lib/perf-recorder.js`, in `piani/telemetria.md` e in `tools/perf-report.mjs`.

API prevista di `ctx.perf`, disponibile in debug (`window.bologna === ctx`, quindi usando `tools/vivo.mjs` è `b.perf`):

| Campo | Uso |
|---|---|
| `active` | se la registrazione è in corso |
| `mark(etichetta)` | segna un momento (inizio prova, ingresso in una zona, esplosione…) |
| `summary()` | riassunto della sessione (frame, fps, costo CPU/GPU, allocazioni, scatti) |
| `spikes` | elenco degli scatti oltre soglia (per capire GC, shader, streaming) |
| `live` | valori in tempo reale |
| `export()` | dati esportabili (oggetto/JSON) |
| `download()` | scarica il file dal browser |

Flusso tipo:

```js
// in modalità debug, con la finestra vera
b.perf.active;
b.perf.mark('prima-guida');
// ... gioca / muoviti nello scenario ...
b.perf.summary();
b.perf.spikes;
b.perf.mark('dopo-guida');
b.perf.download();        // oppure: b.perf.export()
```

```sh
node tools/perf-report.mjs <file-esportato>     # report leggibile (opzioni e formato in piani/telemetria.md)
```

Registra una sessione vera sul problema (non solo fermo in Maggiore) e guarda `summary()`/`spikes`: è il modo per vedere stutter, GC e costi fuori dagli scenari fissi. I numeri della telemetria sono indicativi: la prova che conta resta `tools/perf.mjs` in finestra vera.

## 2. Benchmark in finestra vera: `tools/perf.mjs`

```sh
node tools/perf.mjs <etichetta> [chrome|open:<App>] [scenario,…]
```

- Apre una finestra Chrome propria (`chrome`, default) o apre l'indirizzo in un browser già aperto (`open:Zen`, `open:Safari`, `open:Firefox`: deve restare in primo piano).
- Avvia un server suo, carica `/play/?modo=prova&perf=…` con le impostazioni di un giocatore nuovo («Elevata», densità Elevata), aspetta `farReady`, poi passa agli scenari.
- Scrive il risultato in `piani/perf/<etichetta>.json` e stampa una riga per scenario con fps, 1% low, mediana, p95, p99, CPU, GPU, draw call, triangoli e scatti (`>22/33/50/250 ms`).
- Ambiente: `CHROME=/percorso/Chrome`; `UNCAPPED=1` toglie vsync/limite frame (per vedere il costo, non gli fps reali); `EXTRA='…'` aggiunge parametri all'URL (anche `&density=0..3` per fissare la densità di veicoli e persone).
- **Timer GPU:** `gpu.frame` è il tempo GPU dell'intero frame misurato con UNA sola query `EXT_disjoint_timer_query_webgl2` per frame, aperta al primo `renderer.render` del task e chiusa in microtask dopo l'ultimo passaggio, con `gl.flush()` per isolarla: più query nello stesso frame/command buffer vengono riportate cumulate da Chrome/ANGLE Metal (gonfiando il totale ben oltre il frame). Se il timer manca, la coda supera il limite o arriva `GPU_DISJOINT_EXT`, il valore è `null`/`gpuReliable: false` invece di numeri falsati.
- **Telemetria e `&trace`:** se `ctx.perf` (registratore, attivo in debug o con `&trace`) è in funzione, `tools/perf-page.js` lo ferma durante la misura e lo riavvia dopo: altrimenti il suo `autoReset`/`prof` confligge con il profilo del benchmark e i contatori delle draw call vengono azzerati a ogni frame. Con o senza `&trace` la misura deve dare gli stessi numeri (a meno del rumore).
- **Scatti:** i frame sono tutte le attese rAF dopo la prima, senza clamp né esclusioni; `over22`, `over33`, `over50`, `over250` contano i frame oltre 22,3/33,4/50/250 ms (un blocco di 300 ms compare come un frame da ~300 ms in `max`, `p99`, `over250` e abbassa fps/1% low).

Scenari (`tools/perf-page.js`):

| Nome | Dove / cosa |
|---|---|
| `maggiore` | Piazza Maggiore, ore 11, fermo |
| `verdinotte` | Piazza Verdi di sera (22), fermo |
| `guida` | guida in auto di giorno (17) |
| `traffico` | fermo accanto a un veicolo nel traffico (17:30) |
| `pioggia` | strada sotto la pioggia (21:30) |
| `disastro` | Verdi con incendi ed esplosioni (19:30) |
| `interno` | interno (gelateria/Bounty) |
| `giardini` | Montagnola/giardini (11) |
| `canale` | canale (16) |
| `nettuno` | fontana di Nettuno (11) |

Esempi:

```sh
# un solo scenario, etichetta nuova
node tools/perf.mjs prima-maggiore maggiore

# più scenari filtrati dall'URL (equivalente al terzo argomento)
EXTRA='&only=maggiore,verdinotte' node tools/perf.mjs prima

# misure più lunghe / senza vsync / per capire CPU o GPU
EXTRA='&secs=12' node tools/perf.mjs lunga maggiore
UNCAPPED=1 node tools/perf.mjs senza-vsync maggiore
EXTRA='&fine=0' node tools/perf.mjs senza-fine maggiore     # spegne il passaggio fine (AO/glow, riflessi, cinematic)
EXTRA='&res=50' node tools/perf.mjs res-50 maggiore         # pixel ratio al 50%: se qui vola, il limite è GPU/fill rate
EXTRA='&gfx=media' node tools/perf.mjs media maggiore       # preset grafico esplicito per questa prova (bassa|media|alta|elevata), non salvato
EXTRA='&dynres=1' node tools/perf.mjs dyn maggiore           # risoluzione dinamica accesa per questa prova (0/1), non salvata

# confronto
node tools/perf-confronta.mjs piani/perf/prima-maggiore.json piani/perf/dopo-maggiore.json
TOP=8 node tools/perf-confronta.mjs piani/perf/prima.json piani/perf/dopo.json
```

Finestra vera sul PC fisso dell'autore (`archleo`): usala solo se richiesta esplicitamente, con il gioco fermo e nessun altro carico; chiudi browser e processi a fine prova. La misura di riferimento per il giudizio resta quella sul Mac di Leonardo con `tools/perf.mjs`.

### Benchmark A/B automatico: `tools/bench-ab.mjs`

Per confrontare due build/cartelle o due configurazioni con ripetizioni alternate (A-B, B-A, A-B…), stessi scenari, stessa finestra e qualità/densità/pixel fissi, senza npm (solo Node + Chrome via CDP e `tools/serve.py`):

```sh
# due worktree/cartelle, 5 ripetizioni, 30 s per scenario, qualità Elevata e densità 3
node tools/bench-ab.mjs --a /percorso/baseline --b /percorso/dopo --scenarios maggiore,guida --reps 5 --secs 30

# due configurazioni della stessa copia: preset media, dynres, senza passaggio fine, pixel al 50%
node tools/bench-ab.mjs --a . --b . --scenarios maggiore --reps 3 --secs 30 --extra '&gfx=media&dynres=1&fine=0&res=50'

# configurazioni diverse per lato (esempio: con e senza un passaggio)
node tools/bench-ab.mjs --a . --b . --a-extra '&fine=0' --b-extra '' --scenarios maggiore,guida

node tools/bench-ab.mjs --help          # tutte le opzioni: --warm, --density, --headless, --out, --label…
node tools/bench-ab.mjs --self-test     # prova la logica di aggregazione/tabella senza browser
```

Ogni esecuzione apre un server e una finestra Chrome fresca (stessa finestra 1470×920 di `tools/perf.mjs`, profilo nuovo) e inietta nel lato A o B il `tools/perf-page.js` di QUESTA copia: così anche una build vecchia viene misurata con lo stesso strumento. La telemetria viene sospesa durante la misura. Stampa lo stato su stderr e alla fine una tabella per scenario con mediana e `[min–max]` di ogni lato, variazione percentuale B rispetto ad A (`Δ B vs A`) e scrive JSON (default `piani/perf/ab-<etichetta>.json`, oppure `--out`) con: fps, 1% low, mediana/p95/p99/max, scatti >22/>33/>50/>250 ms, CPU totale e per layer, GPU frame (se affidabile), memoria/heap/allocazioni/GC, draw call, triangoli, deviazione standard (`sd`), `cvPct`, `spreadPct`, meta (viewport, ratio, preset, densità) e risultati grezzi per ripetizione. Se A e B hanno preset/densità/viewport diversi lo segnala in `warnings`. Per misure vere usare Chrome con finestra (`--headless` solo per prove rapide); su `archleo` lanciarlo con il gioco fermo e nessun altro carico. Durata consigliata: `--secs` 30–60 s per gli scenari pesanti; non lanciare benchmark lunghi sul Mac.

### Alternare PRIMA e DOPO nella stessa sessione

Le misure del Mac oscillano (MacBook Air senza ventola). Non fidarti di una ripresa sola: fai due giri completi alternando le due versioni, poi confronta le mediane. In alternativa usa `tools/bench-ab.mjs` qui sopra, che alterna e aggrega da solo.

```sh
# versione A (PRIMA)
node tools/perf.mjs prima1 maggiore,verdinotte
# passa alla versione B (DOPO), stessa finestra/scena/preset
node tools/perf.mjs dopo1 maggiore,verdinotte
# torna ad A
node tools/perf.mjs prima2 maggiore,verdinotte
# torna a B
node tools/perf.mjs dopo2 maggiore,verdinotte

node tools/perf-confronta.mjs piani/perf/prima1.json piani/perf/dopo1.json
node tools/perf-confronta.mjs piani/perf/prima2.json piani/perf/dopo2.json
```

Tieni il Mac fermo e non lanciare altro durante le prove: un'altra compilazione, un altro agente o un `run.mjs` in parallelo rovinano il confronto.

### Formato di `piani/perf/<etichetta>.json`

```jsonc
{
  "label": "prima-maggiore",
  "agent": "…user agent…",
  "size": [1470, 833],       // viewport CSS
  "dpr": 2, "ratio": 1.6,    // pixel ratio effettivo del renderer
  "fine": true, "quality": 2, "density": 3,   // preset/densità al momento della prova
  "gpuTimer": true,          // EXT_disjoint_timer_query_webgl2 disponibile
  "scenarios": {
    "maggiore": {
      "frames": 234, "seconds": 8.04,
      "fps": 29.1, "low1": 19.9,           // 1% low (peggiori frame)
      "median": 33.3, "p95": 50, "p99": 66.7, "max": 83.3,
      "over22": 225, "over33": 140, "over50": 60, "over250": 0,  // frame oltre 22,3/33,4/50/250 ms (nessun clamp/esclusione)
      "cpu": { "_render": 7.335, "people": 1.933, "traffic": 1.081, "…": 0.2 },  // ms per frame, solo voci ≥ 0.02
      "gpu": { "frame": 14.2 },             // UNA query isolata per frame, ms; null se timer assente/disjoint
      "gpuSamples": 232, "gpuDropped": 0, "gpuReliable": true,
      "calls": 862, "tris": 4878562,
      "geometries": 1333, "textures": 229, "programs": 219,
      "heapMB": 1573, "allocKBs": 100859, "collections": 32,
      "indoor": false, "dyn": 1
    }
  }
}
```

`tools/perf-confronta.mjs` stampa per ogni scenario: fps, p95, draw call, triangoli, heap, alloc KB/s, GC, CPU totale e i layer più pesanti (con `%` di variazione); scenari mancanti da un lato sono segnalati come `(n/d)`.

## 3. Guardrail headless: `test/prestazioni.mjs`

```sh
node test/prestazioni.mjs
URL=http://127.0.0.1:8017/ node test/prestazioni.mjs
SECS=20 WARM=10 node test/prestazioni.mjs
```

Carica il gioco in `?modo=prova`, ferma il giocatore in Piazza Maggiore alle 11 con cielo sereno, assesta e misura per ~7 s: draw call e triangoli medi per frame (`renderer.info` con `autoReset = false`), heap JS, allocazioni KB/s, cali di heap > 2 MB (GC), fps, console. Esce con 1 se un controllo fallisce. Limiti attuali (larghi, anti-regressione, non obiettivi):

| Controllo | Limite | Valore tipico di riferimento |
|---|---|---|
| draw call medie/frame | ≤ 1400 | ~690–725 |
| triangoli medi/frame | ≤ 10.000.000 | ~5,2–5,6 M |
| picco heap JS | ≤ 3500 MB | ~1,8–2,2 GB |
| allocazioni | ≤ 350000 KB/s | ~165000–175000 KB/s |
| GC (cali di heap) | ≤ 100 | ~48 |
| console | nessun errore/avviso | pulita |

Usalo come rete di sicurezza prima e dopo ogni modifica: se draw call/triangoli/allocazioni saltano, qualcosa si è rotto (materiale non condiviso, merge perso, allocazione nuova). Non è un test di fps: gli fps headless non sono quelli della finestra vera.

## 4. Test e strumenti di supporto

```sh
node --check lib/file.js                # sintassi di ogni file toccato
node test/gfx.mjs                       # preset, voci manuali, migrazione, distanza adattiva, nebbia
node test/dynres.mjs                    # regola della risoluzione dinamica (senza browser; include target, probing e caso CPU-bound)
node test/piani.mjs                     # piani e quote (se tocchi livelli/streaming/terreno)
node test/run.mjs                       # gioco intero: pesante, prima di pubblicare
node tools/bench-graphics.mjs /tmp/out elevata   # ms/frame con readPixels, draw call e screenshot per vista (giorno/notte)
```

`tools/vivo.mjs` (browser sempre aperto, si ricarica da solo se cambia il codice):

```sh
node tools/vivo.mjs --zona stazione 'return bologna.player'
node tools/vivo.mjs 'return { fps: b.fps, calls: b.renderer.info.render.calls, tris: b.renderer.info.render.triangles, textures: b.renderer.info.memory.textures, programs: b.renderer.info.programs?.length, load: b.loadTimes }'
node tools/vivo.mjs --shot foto.jpg
node tools/vivo.mjs stop
```

In `tools/vivo.mjs` `b` è `window.bologna` (cioè `ctx`): `b.perf` è la telemetria, `b.prof` il profilo per layer, `b.renderer.info` i contatori Three.js. Il corpo può essere un file `.js` (`node tools/vivo.mjs script.js`).

## 5. Confronto pixel per pixel (modifiche invisibili)

La modifica non deve cambiare l'immagine: confronta due schermate identiche per inquadratura, ora, meteo, preset, densità e viewport, con la scena congelata.

```sh
# nella copia PRIMA (worktree A)
node tools/vivo.mjs 'b.weather?.set?.("clear"); b.setTime(11); b.placePlayer(10, 40, 0); await sleep(2000); b.frozen = true; await sleep(1500); return [b.renderer.info.render.calls, b.renderer.info.render.triangles]'
node tools/vivo.mjs --shot /tmp/prima.jpg

# nella copia DOPO (worktree B), stessi comandi e stessa finestra
node tools/vivo.mjs 'b.weather?.set?.("clear"); b.setTime(11); b.placePlayer(10, 40, 0); await sleep(2000); b.frozen = true; await sleep(1500); return [b.renderer.info.render.calls, b.renderer.info.render.triangles]'
node tools/vivo.mjs --shot /tmp/dopo.jpg

# differenza: se identiche, PSNR = inf (nessun pixel diverso)
ffmpeg -i /tmp/prima.jpg -i /tmp/dopo.jpg -lavfi psnr -f null -
# per una vista che deve cambiare: differenza visiva
ffmpeg -i /tmp/prima.jpg -i /tmp/dopo.jpg -lavfi "blend=all_mode=difference" -frames:v 1 /tmp/diff.png
```

Ogni copia del progetto ha il proprio `tools/vivo.mjs` (profilo e server separati): lanciane uno per worktree. Se non basta il JPEG, cattura PNG con `test/chrome.mjs` (`Page.captureScreenshot { format: 'png' }`). Le differenze attese (es. niente) vanno guardate, non solo misurate; per le modifiche visibili guarda comunque gli screenshot prima e dopo.

## 6. Lettura dei risultati

- **Se `res=50` migliora molto:** il limite è GPU/fill rate (pixel, trasparenti, ombre, post pass).
- **Se `fine=0` migliora molto:** costa il passaggio fine (AO/glow/riflessi/cinematic) o il PBR/dettaglio.
- **Se `cpu._render` domina (15–21 ms a Maggiore/Verdi):** CPU di invio disegni (draw call, materiali, oggetti in scena), non risoluzione.
- **Se `allocKBs` alto / `collections` frequenti / scatti periodici:** allocazioni per frame e GC; cerca `new`, array temporanei, closure nel loop.
- **Se i triangoli salgono senza fps che scendono:** controlla merge/instancing/LOD e che il frustum culling funzioni (bounding sphere aggiornata).
- **Se lo scatto compare al primo uso di un effetto:** shader/pipeline non precompilati (`prewarm`) o texture caricata tardi.
- **Se il guadagno è dentro il rumore tra due giri:** non è un guadagno; ripeti, allarga la finestra (`&secs=12`) o scarta. Con `tools/bench-ab.mjs` guarda `cvPct`/`spreadPct` e gli intervalli `[min–max]` nel JSON: variazioni piccole rispetto alla varianza non contano.
- **Risoluzione dinamica (`&dynres=1`, `lib/dynamic-res.js`):** il target è 60 fps (`target` in fps, soglie derivate: slow ~18,3 ms, fast ~17,2 ms); dopo un passo di discesa misura due finestre e, se il frame time non è migliorato almeno del 4%, riporta la scala precedente e sospende l'adattamento per 12 finestre (collo di bottiglia CPU: non resta al 55% senza guadagno). Con `dynres=1` la risoluzione può cambiare durante lo scenario: per un confronto a pixel fissi usa `&dynres=0` o `&res=50`.
