# Telemetria leggera (flight recorder)

Come registrare una sessione vera di gioco in debug, esportarla e leggerla con `tools/perf-report.mjs`, per capire dove vanno i millisecondi e cosa causa gli scatti. Strumento di misura, non un test.

## Cos'è

- **Registratore:** `lib/perf-recorder.js`, esposto come `ctx.perf` (in console `window.bologna.perf`; con `tools/vivo.mjs` è `b.perf`).
- **Dove è attivo:** solo in debug. Parte da solo in `/play/debug/` e con `?trace` nell'indirizzo. Nel gioco normale non registra nulla e non aggiunge lavoro al frame.
- **Cosa misura, a ogni frame:** tempo del frame (`dt`), fps, `renderer.info` (draw call, triangoli, geometrie, texture, programmi), heap JS (se il browser lo espone), posizione e direzione, ora, qualità/fine/densità, modalità, veicolo, indoor, meteo, conteggi di persone/veicoli/incendi e il tempo CPU di ogni layer di `ctx.prof`.
- **Buffer circolare:** 16.384 frame (almeno due minuti anche a 120 fps); quando è pieno i frame più vecchi vengono sovrascritti. Gli aggregati per secondo rimangono disponibili per tutta la sessione. Ogni layer ha una colonna permanente: un tempo assente indica una misura mancante, uno zero indica una misura nulla.

### API di `ctx.perf`

| Campo | Uso |
|---|---|
| `active` | `true` se la registrazione è in corso |
| `mark(etichetta, …dati)` | segna un momento (inizio/fine prova, ingresso in una zona, esplosione, spawn…); finisce negli eventi del JSON e come marker `game:*` per Chrome DevTools |
| `summary()` | riassunto della sessione in memoria (frame, fps, costo CPU, allocazioni, scatti) |
| `live` | valori correnti (utili mentre si gioca) |
| `spikes` | elenco degli scatti oltre soglia registrati finora, con contesto ed eventi vicini |
| `export()` | restituisce l'oggetto esportabile (schema sotto) |
| `download()` | scarica il JSON come file dal browser |

```js
// in console (modalità debug, finestra vera)
bologna.perf.active;                 // true
bologna.perf.mark('inizio-guida', { zona: 'centro' });
// ... gioca lo scenario che va lento ...
bologna.perf.mark('fine-guida');
bologna.perf.summary();              // occhiata veloce
bologna.perf.spikes;                 // scatti con layer ed eventi
bologna.perf.download();             // scarica il file JSON
// oppure senza download:
const dati = bologna.perf.export();
copy(JSON.stringify(dati));          // negli appunti di DevTools
```

Con `tools/vivo.mjs`, senza toccare il browser a mano: `b.perf.mark('prima')`, `b.perf.summary()`, `b.perf.download()`.

## Esportare

1. **Pannello Debug** (modalità debug): sezione prestazioni/telemetria, pulsante di esportazione → scarica il JSON (equivale a `download()`); stessi comandi per `mark` e `summary()`.
2. **Console:** `bologna.perf.download()` scarica il file; `bologna.perf.export()` restituisce l'oggetto (da copiare con `copy(JSON.stringify(...))` o salvare a mano).
3. **`bologna.perf.summary()` / `bologna.perf.spikes`:** per una lettura al volo prima di esportare.

Il file scaricato è locale: nessun dato lascia il computer.

## Schema del JSON esportato

```jsonc
{
  "meta": { "version": 2, "recordedAt": "ISO", "url": "…", "userAgent": "…", "mode": "debug",
            "viewport": [1440, 900], "dpr": 2, "quality": "alta", "fine": true, "density": "media",
            "durationMs": 120000, "frames": 7200, "capacity": 16384,
            "timestampUnit": "ms", "dtAlignment": "following-interval",
            "totalFrames": 7200, "droppedFrames": 0, "firstFrameMs": 10, "lastFrameMs": 119990 },
  "columns": ["t", "dt", "fps", "…"],        // nomi delle colonne dei frame
  "layers": ["people", "traffic", "…"],       // layer tracciati
  "frames": [ {                               // un oggetto per frame
      "t": 1234.5,                            // ms dall'inizio della registrazione
      "dt": 16.7, "fps": 59.9,                // intervallo fino al frame seguente; null finché sconosciuto
      "calls": 720, "tris": 1850000, "geoms": 900, "tex": 420, "progs": 210,
      "heap": 330,                            // MB (oppure byte: il report li converte)
      "x": 12.4, "z": -45.2, "yaw": 0.3, "camY": 1.7, "lift": 0, "speed": 1.2,
      "hour": 21.5, "quality": "alta", "fine": true, "density": "media", "mode": "debug",
      "driver": null, "indoor": false, "dyn": false,
      "rain": false, "snow": false, "wet": false,
      "people": 180, "movers": 42, "cars": 18, "fires": 0, "paused": 0, "hidden": 0,
      "layers": { "people": 2.4, "traffic": 1.8, "…": 0.3 }   // ms CPU per layer in questo frame
  } ],
  "seconds": [ { "second": 1, "frames": 60, "framesActive": 60, "dtMs": 1000, "activeDtMs": 1000,
                 "maxDtMs": 20, "over50": 0, "layers": { "people": 145 } } ],
  "events": [ { "t": 2005, "type": "mark", "label": "inizio-guida" },
              { "t": 2005, "type": "spawn", "count": 14 } ],
  "spikes": [ {                               // scatti: dt oltre soglia, con il contesto del momento
      "t": 2005, "dt": 58.0, "fps": 17.2, "base": 16.6,
      "calls": 760, "tris": 1900000, "heap": 380,
      "x": 12.4, "z": -45.2, "street": "via Indipendenza",
      "mode": "debug", "driver": null, "indoor": false, "hour": 21.5,
      "top": [["people", 14.9], ["traffic", 1.8], ["streetlife", 1.2]],
      "seconds": [ { "second": 1, "frames": 60, "framesActive": 60, "dtMs": 1000, "activeDtMs": 1000,
                 "maxDtMs": 20, "over50": 0, "layers": { "people": 145 } } ],
  "events": [ { "t": 2005, "type": "spawn", "count": 14 } ]   // entro ±1 s
  } ]
}
```

Il tempo `t` identifica l'inizio del lavoro del frame. L'intervallo osservato alla callback successiva viene attribuito a quel lavoro; l'ultimo frame e i frame prima di una sospensione della registrazione hanno `dt` e `fps` nulli. Gli export v1 sono riallineati dal report usando il frame precedente disponibile; se la vecchia colonna di un layer è stata eliminata il dato non si può recuperare. I tempi degli aggregati per secondo derivano dai frame completati in quel secondo di registrazione e distinguono gioco attivo da pausa/scheda nascosta.

Campi mancanti (per esempio `street` o `spikes` in esportazioni vecchie) non bloccano il report: lo strumento li segnala negli avvisi.

## `tools/perf-report.mjs`

```sh
node tools/perf-report.mjs <file.json>              # rapporto leggibile
node tools/perf-report.mjs <file.json> --top 12     # quanti layer in classifica (default 8)
node tools/perf-report.mjs <file.json> --slow 5     # quanti frame lenti elencare (default 10)
node tools/perf-report.mjs <file.json> --json       # JSON strutturato, per altri script
node tools/perf-report.mjs --help
```

Nessuna dipendenza (Node 22+). Exit code `1` con messaggio chiaro se manca il file, il JSON non è valido, manca `frames`, le opzioni sono sbagliate; `0` altrimenti (anche con frame/spike vuoti, segnalati negli avvisi).

### Come leggere il rapporto

- **Riepilogo sessione:** data, modalità, viewport/DPR, qualità/fine/densità, durata, frame; fps medio (`1000 × frame / Σdt`), mediana, p95, p99, max e **1% low** (fps medio dei frame più lenti, dal 1% dei `dt` più alti); `dt` mediano/p95/p99/max; frame **> 22 ms** (sotto ~45 fps) e **> 33 ms** (sotto ~30 fps); heap min/medio/picco in MB; draw call e triangoli medi e massimi; numero di eventi e spike.
- **Top layer:** per ogni layer costo CPU **totale** (somma sui frame con `layers`), **medio** (per frame in cui il layer compare), **massimo**, **% del totale** dei layer e numero di frame. La media per frame con layers è la somma dei costi in un frame tipico: il collo di bottiglia CPU.
- **Spike:** classificati per **fattore associato** con conteggi, dt medio e massimo. Ordine di priorità: layer più pesante del frame (`top[0]`) → tipo dell’evento vicino non-`mark` entro ±1 s → meteo attivo (pioggia/neve/bagnato) → veicolo (`driver`) → `indoor` → strada → `nessun dato`. Tabelle separate per **layer più pesante**, **strada**, **contesto** (luogo/veicolo/meteo).
- **Frame più lenti:** i primi N per `dt` con `t`, `dt`, `fps`, strada, `x`/`z`, indoor/veicolo/meteo, i 2–3 layer più costosi e gli eventi entro ±1 s.
- **Senza `spikes`:** gli scatti vengono ricavati dai frame con `dt > max(25 ms, 1.8 × mediana)` usando `frames[].layers`; l'avviso lo dice e la soglia è indicata. Se il file ha già `spikes`, quelli hanno la precedenza.
- **Eventi:** per ogni tipo, quante occorrenze, **quanti spike** hanno un evento di quel tipo entro ±1 s, % degli spike, dt medio/max di quegli spike. In fondo i **3 fattori più associati agli spike** (tipo di evento non-`mark`, layer più pesante, meteo, veicolo, indoor, strada; ordinati per numero di spike, poi dt medio).

`--json` stampa:

```jsonc
{
  "summary": { "recordedAt", "mode", "viewport", "quality", "fine", "density", "durationMs", "frames",
               "fps": { "avg", "median", "p95", "p99", "max", "low1" },
               "dt": { "median", "p95", "p99", "max" },
               "framesOver22", "framesOver33",
               "heapMB": { "min", "avg", "max" }, "calls": { "avg", "max" }, "tris": { "avg", "max" },
               "events", "spikes", "spikesDerived", "spikesThresholdMs", "layerFrameAvgMs" /* … */ },
  "topLayers": [ { "name", "totalMs", "avgMs", "maxMs", "sharePct", "samples" } ],
  "spikes": { "count", "derived", "thresholdMs",
              "byCause": [ { "kind", "cause", "count", "avgDt", "maxDt" } ],
              "byStreet": [ { "street", "count", "avgDt", "maxDt" } ],
              "byLayer": [ { "layer", "count", "avgDt", "maxDt", "avgTopMs" } ],
              "byContext": [ { "kind", "value", "count", "avgDt", "maxDt" } ],
              "slow": [ { "t", "dt", "fps", "cause", "street", "x", "z", "top", "events", "derived" /* … */ } ] },
  "events": { "byType": [ { "type", "events", "spikes", "avgDt", "maxDt", "sharePct" } ],
              "topFactors": [ { "kind", "factor", "count", "avgDt", "maxDt", "sharePct" } ] },
  "warnings": ["…"]
}
```

## Correlazione con Chrome DevTools Performance

Registra una traccia Chrome (pannello **Performance**) nello stesso momento della telemetria.

- I `mark` del registratore emettono marker `game:*` con `performance.mark()` e `console.timeStamp()`: compaiono nella traccia come **User timing / Timings** e nel console timeline. `ctx.perf.mark('inizio-guida')` diventa un marker `game:inizio-guida` nello stesso istante in cui finisce l'evento nel JSON.
- I tempi `t` del JSON sono gli stessi millisecondi della traccia Chrome: prendi un frame lento dall'elenco del report (o uno spike) e cerca lo stesso istante in Performance per vedere se il buco è **long task JS**, **GC**, **compilazione shader**, **layout/paint** o attesa GPU.
- I marker `game:*` aiutano anche a ritagliare la traccia sullo stesso scenario dei `mark` di inizio/fine prova.

## Limiti

- **Solo debug:** in gioco normale il registratore non è attivo; il suo piccolo costo esiste solo in `/play/debug/` o `?trace` e va tenuto conto quando si confronta con `tools/perf.mjs`.
- **Buffer dettagliato:** le sessioni lunghe perdono i frame iniziali; la finestra effettiva compare nel report. Gli aggregati al secondo conservano i tempi e conteggi dell’intera sessione.
- **Niente di automatico:** nessun invio in rete, nessun caricamento su server; il file esiste solo se lo scarichi tu.
- **Indicativo, non prova:** la telemetria dice *dove* e *quando* pesa qualcosa; la prova finale resta `tools/perf.mjs` in finestra vera (Mac fermo) e `tools/perf-confronta.mjs`. Heap disponibile solo su Chromium (`performance.memory`); GPU, GC e shader non hanno un contatore dedicato nel JSON (si vedono in DevTools Performance).
- **Scatti ricavati:** senza `spikes` nel file la soglia `max(25 ms, 1.8 × mediana)` è un'euristica e i contesti mancanti (strada, eventi) si recuperano da frame ed eventi di primo livello.
- **Tempi:** `t` in ms dall'inizio della registrazione; se un export li riporta in secondi il report li converte (avviso).

## Flusso consigliato

1. **Gioca lo scenario vero** in `/play/debug/` (o `?trace`): aspetta il caricamento, `bologna.perf.mark('prima')`, fai il giro che va lento (guida, piazza, interno, pioggia), `bologna.perf.mark('dopo')`.
2. **Esporta:** `bologna.perf.download()` o pulsante del pannello Debug.
3. **Analizza:** `node tools/perf-report.mjs <file.json>` (e `--json` se serve altrove). Guarda prima p95/1% low e frame >33 ms, poi la classifica layer, poi cause e fattori degli spike.
4. **Scegli 1–3 ottimizzazioni** dal collo di bottiglia misurato, seguendo `.claude/skills/ottimizza/SKILL.md` (e `references/checklist.md`, `references/benchmark.md`). Non cambiare preset/qualità per far tornare i conti.
5. **Misura PRIMA/DOPO** nelle stesse condizioni: stessa scena, ora, meteo, preset, densità, viewport, Mac fermo. Telemetria con gli stessi `mark`, `node tools/perf-report.mjs` sui due file e, per il verdetto, `node tools/perf.mjs prima` / `dopo` alternati e `node tools/perf-confronta.mjs piani/perf/prima.json piani/perf/dopo.json`. Se la modifica non deve vedersi, confronto pixel per pixel con `bologna.frozen = true`.

## File utili

- `lib/perf-recorder.js` — flight recorder (`ctx.perf`).
- `tools/perf-report.mjs` — questo rapporto (testo e `--json`).
- `tools/perf.mjs`, `tools/perf-confronta.mjs` — benchmark in finestra vera e confronto.
- `test/prestazioni.mjs` — guardrail headless (draw call, triangoli, heap, GC).
- `.claude/skills/ottimizza/SKILL.md` — come scegliere, misurare e chiudere un intervento.
- `CONTRACT.md`, `AGENTS.md` — budget e regole di prestazione.
