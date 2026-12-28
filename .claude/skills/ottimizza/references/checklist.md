# Checklist di ottimizzazione (Bologna in 3D)

Sintesi operativa delle skill globali (`threejs-performance`, `optimize-threejs-games`, `threejs-debug-profiler`), di `threejs-open-world-streaming` e delle regole del progetto (`AGENTS.md`, `CONTRACT.md`).

## 0. Prima di misurare

- [ ] `AGENTS.md`, `CONTRACT.md`, `TODO.md` letti; richiesta classificata (CPU / GPU / GC / streaming / shader / caricamento).
- [ ] Mac fermo, alimentatore attaccato, nessun altro agente o test pesante in corso; `node tools/vivo.mjs stop` se serve.
- [ ] Condizioni fissate: stessa scena, ora, meteo, preset («Elevata» di default), densità, viewport, pixel ratio.
- [ ] Baseline salvata: `tools/perf.mjs` (finestra vera) + `test/prestazioni.mjs` (headless) + telemetria se disponibile.
- [ ] Un solo cambiamento per commit, con messaggio in inglese e misura collegata.
- [ ] Budget `CONTRACT.md` a mente: ≤ 1,5 ms CPU/layer, ≤ 60 draw call, ≤ 250k triangoli, zero allocazioni per frame, niente ridisegno ombre dell'intera città; scatti > 25 ms = bug.

## 1. Misura e rumore

- [ ] Leggi `renderer.info` **dopo** `render()`: con `autoReset = true` i contatori si azzerano a ogni `render()`; per un frame con più passaggi metti `autoReset = false` e chiama `reset()` una volta per frame.
- [ ] Le ombre contano: il passaggio shadow ridisegna i caster e finisce in `calls`/`triangles`.
- [ ] `info.memory.geometries` / `textures` contano upload, non byte; i byte li stimi tu (RGBA8 = 4 byte/pixel, con mip ≈ ×1,33).
- [ ] Ripeti e alterna PRIMA/DOPO nella stessa sessione (`prima`, `dopo`, `prima2`, `dopo2`); confronta mediane, non una singola ripresa.
- [ ] `UNCAPPED=1` per il costo senza vsync; `EXTRA='&fine=0'` e `EXTRA='&res=50'` per separare CPU e GPU; `EXTRA='&secs=12'` per misure più stabili.
- [ ] Anche `test/prestazioni.mjs` ha variabilità: annota sempre i numeri, non solo «ok».

## 2. CPU / loop

- [ ] **Zero allocazioni per frame:** niente `new`, `[]`, `{}`, `.map/.filter/.slice`, destrutturazioni o closure create dentro `update()`/`render()`; riusa vettori, matrici e buffer di risultato (esempi: `lib/traffic.js`, `lib/people.js`, `layers/pigeons.js`, `layers/transit.js`).
- [ ] **`matrixAutoUpdate = false`** sugli oggetti fermi (dopo aver chiamato `updateMatrix()`); ricorda che qui un ricalcolo di massa è già stato provato e scartato (`piani/perf/matrici-ferme.js`).
- [ ] Oggetti fermi in pool, non ricreati; effetti e detriti riusati.
- [ ] Aggiorna meno spesso ciò che è lontano o fuori vista (persone, traffico, piccioni, minimappa, HUD); non ogni frame.
- [ ] Niente `scene.traverse` completo per frame: distribuiscilo (vedi `lib/tex-release.js`, `PER_FRAME`) o usa strutture proprie.
- [ ] Raycast su liste esplicite/layer dedicati, non su tutta la scena.
- [ ] DOM/UI solo quando cambia qualcosa; niente layout forzato nel loop.
- [ ] **Worker:** misurali (costruzione, messaggi, trasferimento dati); un worker in più non è gratis.
- [ ] `ctx.prof` attivo solo in debug: somma i tempi per layer e `_render` (invio dei disegni), non lasciarlo acceso in produzione.

## 3. Draw call (CPU submission)

- [ ] `renderer.info.render.calls` e `triangles` per scenario; a Maggiore/Verdi oggi 700–800 draw call e ~6.400 materiali: è il collo di bottiglia principale.
- [ ] **Materiali condivisi:** usa `lib/mat-cache.js` (`cachedMaterial`, `lambert`, `basic`, `standard`) solo per materiali senza stato per mesh (niente `onBeforeCompile`/uniform per oggetto, niente colore/opacità/needsUpdate per mesh).
- [ ] **Unione per zona**, non per tutta la città (un'unica bounding sphere perde il frustum culling): vedi i blocchi di 9 riquadri in `layers/stream.js`, le strisce del memoriale, i pezzi fermi fuori da Salaborsa.
- [ ] **Instancing** (`InstancedMesh`) per elementi ripetuti; dopo aver spostato le istanze aggiorna `instanceMatrix.needsUpdate` e chiama `computeBoundingSphere()`; per mesh grandi con parti diverse valuta `BatchedMesh`.
- [ ] **LOD:** riduce triangoli, non il numero di chiamate (una mesh per livello); usalo per dettagli lontani, non per moltiplicare i materiali.
- [ ] `renderOrder` / ordinamento opaco dal vicino al lontano per non dipingere più volte gli stessi pixel (`main.js`).
- [ ] Mesh trasparenti con `DoubleSide` si disegnano due volte: `forceSinglePass: true` se basta; attenzione a `transmission` (disegna due volte tutta la scena opaca).
- [ ] Gruppi nascosti in un colpo solo con `zoneCull` (`lib/far-cull.js`) invece di tante singole mesh; `lib/far-cull.js` culla anche le mesh piccole lontane (layer 31, `userData.farOff`).
- [ ] Nuovi oggetti grandi/stanza: `zoneCull(ctx, group, { x, y, z, r, near, far, frustum, keep })` con isteresi (`far > near`), `x/y/z/r` espliciti per gli instanced; non cullare mentre `ctx.paused`/`ctx.frozen` (il file lo gestisce); in volo o in alto mostra tutto.
- [ ] Evita di creare nuove luci: ognuna costa su ogni pixel; nessuna luce con ombra nuova.

## 4. GPU / fill rate / ombre

- [ ] Pixel ratio limitato: `Math.min(devicePixelRatio, touch ? 1.5 : 2)` in `main.js`; il costo dei frammenti cresce col quadrato del pixel ratio.
- [ ] Overdraw: pochi trasparenti grandi, niente passaggi a schermo intero nuovi; l'overdraw non si vede in `renderer.info`, si vede nel tempo frame (e in `res=50`).
- [ ] Ombre già congelate (`layers/sky.js`: `renderer.shadowMap.autoUpdate = false`, `sun.shadow.autoUpdate = false`); ciò che si muove usa blob shadows; non riaccendere l'aggiornamento globale.
- [ ] **Niente nuovi `discard`** nei materiali che coprono schermo: su GPU Apple impediscono di saltare i pixel nascosti. I test di muri sfondati e crateri si compilano solo quando servono (`lib/breach-switch.js`): non aggiungere altri test permanenti.
- [ ] **Niente `frustumCulled = false`** se non indispensabile (geometrie spostate dallo shader): rompe lo scarto fuori vista.
- [ ] Post pass, AO, glow, upscale: costosi per pixel; non aggiungerne, non renderli obbligatori per i preset bassi.
- [ ] Particellari: tetto ai conteggi, scala con `particleScale(quality)`/densità, riuso dei buffer.

## 5. Shader e compile stalls

- [ ] Un materiale nuovo o una nuova condizione compilata al primo disegno blocca un frame: prepara tutto durante il caricamento o in basso fuori vista con `prewarm(ctx, object)` (`lib/prewarm.js`).
- [ ] `renderer.compileAsync()` da solo non crea le pipeline GPU né il passaggio shadow: `prewarm` disegna stand-in per due frame e poi li smaltisce (`dispose`).
- [ ] Non accendere/spegnere `defines`, `side`, `transparent`, `flatShading`, `vertexColors`, mappe a runtime: ogni variante è uno shader nuovo (già oltre 200 programmi). Condividi i materiali e usa `customProgramCacheKey` per quelli modificati.
- [ ] `renderer.debug.checkShaderErrors` è acceso solo con `?debug` (in produzione costa).
- [ ] Non cambiare `ctx.fine`/preset a runtime aspettandoti che sia gratis: le varianti vanno precompilate o accettate come scelta esplicita del giocatore.

## 6. Memoria GPU, texture, heap

- [ ] Quasi tutta la memoria texture (≈750 MB al massimo) viene da canvas disegnati dal gioco: **512 di norma, 2048 solo se serve davvero da vicino**; scritte e insegne piccole in un atlante comune.
- [ ] `lib/tex-release.js` toglie dalla GPU le texture inutilizzate (dopo un giro 575 → 273 MB): non svuotare né rimpicciolire il canvas dopo il caricamento, altrimenti il ricaricamento automatico si rompe.
- [ ] Per un locale nuovo, disegna le texture quando il giocatore si avvicina, non all'avvio (richiesta «Caricamento» in `TODO.md`).
- [ ] `dispose()` di geometrie, materiali e texture di ciò che viene rimosso (per un sottoalbero bisogna attraversarlo: `object.dispose()` non visita i figli); non disporre ciò che è ancora disegnato.
- [ ] KTX2/Basis (e Meshopt) solo se la misura mostra che serve: riduce VRAM e trasferimento ma richiede decoder locali, fallback e crediti; Dracula/Draco opzionale.
- [ ] Heap JS: `test/prestazioni.mjs` guarda picco, crescita netta, alloc KB/s e cali > 2 MB; il limite del renderer Chrome è ~4,2 GB.
- [ ] Audio: buffer decodificati in LRU (`lib/sound-bank.js`, `chooseEvictions`: max 420 buffer, 120 s inattivi); non tenere buffer fuori dal banco.
- [ ] Fetch/dati: niente dati o asset remoti (niente CDN); cache locale dei file una volta sola.

## 7. Streaming, chunk, LOD, worker

- [ ] `layers/stream.js`: tile da 500 m attorno a `ctx.focus`, costruzione a fette per frame (time slice), prima il vicino; i muri lontani di 9 riquadri sono una mesh sola con triangoli collassati per il tile dettagliato.
- [ ] Raggio di dettaglio da `ctx.gfx.effectiveDetail()` / `viewDistance()` (adattivo ~62% a piedi, 100% in alto/volo) e nebbia coerente (`fogRangeFor`): non introdurre raggi fissi nuovi.
- [ ] Pop invisibile: ciò che entra/entra tardi deve essere già pronto (`prewarm`) e senza buchi bianchi/neri.
- [ ] Scatter/varianti deterministici con seme (stesse posizioni a ogni avvio, confronti pixel possibili).
- [ ] Controlli di culling/scatter delle cose lontane ogni ~0,25 s, non ogni frame (`lib/far-cull.js` è già distribuito su più frame).
- [ ] Livelli/zone (`?zona=stazione` in `main.js` → `ZONES`): utile per lavorare e caricare in ~10 s invece di ~24; non è il gioco completo per i test finali.
- [ ] Worker (geometria, decodifica, pathfinding, navigazione): misurali con telemetria; trasferisci buffer (transferable) e misura il costo di costruzione sul thread principale.

## 8. Pooling di oggetti e materiali

- [ ] Materiali: `lib/mat-cache.js` per quelli senza stato (Lambert/Basic/Standard per colore + opzioni); i materiali con uniform propri restano condivisi per gruppo, non per mesh.
- [ ] Geometrie: riusa quelle comuni (esporta le geometrie da un modulo invece di ricrearle); attenzione a modifiche per mesh (`clone()` costa).
- [ ] Oggetti dinamici (proiettili, detriti, particelle, suoni, marcatori): pool con riuso, niente `new` a ogni evento.
- [ ] Prewarm di ciò che compare a evento (fuoco, detriti, macerie, sangue, crateri): `prewarm` dopo il caricamento; non creare materiali nuovi al primo evento.
- [ ] Suoni: decodifica pigra + LRU (`lib/sound-bank.js`); l'ordine di caricamento urgente va in testa (`urgent`).

## 9. Risoluzione, preset, distanza

- [ ] `lib/gfx-settings.js`: preset Bassa/Media/Alta/Elevata + voci manuali; salvataggio e migrazione testati da `node test/gfx.mjs`. Non cambiare la matrice dei preset per un'ottimizzazione puntuale: semmai aggiungi/aggiusta un layer o una voce esplicita.
- [ ] Distanza adattiva e nebbia sono parte del preset: `adaptiveFactor`, `fogRangeFor`, `effectiveDetail()`; il meteo può solo stringere la nebbia.
- [ ] Risoluzione dinamica (`lib/dynamic-res.js`): solo scelta esplicita nel menu (spenta di default), scala 0,55–1,00, target 60 fps, finestre di 1 s, isteresi, probe del guadagno dopo ogni discesa e ripristino/sospensione se il frame time non migliora (CPU-bound); test `node test/dynres.mjs`. Non attivarla d'ufficio né farla decidere al codice.
- [ ] Qualità 0/1 devono scalare conteggi e distanze (non solo nascondere gli stessi oggetti).
- [ ] «Nitida veloce» (`lib/upscale.js`) e i passaggi fine pass restano scelte del giocatore.

## 10. Caricamento

- [ ] `ctx.loadTimes` per layer (in `main.js`): oggi ~10,7 s headless, `terrain` ~2,2 s, geometrie 568 MB, Chrome ~3,5 GB residenti.
- [ ] Layer lenti: costruzione a fette, carichi in background per ciò che non serve subito (esempio: modello dettagliato dei piccioni), preload dei modelli del traffico.
- [ ] Non aggiungere attese bloccanti al caricamento: `farReady` deve arrivare presto e la mappa deve restare usabile.
- [ ] Controlla che il caricamento non rompa il test `test/piani.mjs` se tocchi quote/livelli.

## 11. Cosa non fare (avvertenze)

- [ ] Niente modifiche a `quest/`, dialoghi, testi delle missioni (sono dell'autore).
- [ ] Niente strumentazione temporanea su `:8017` né cambiamenti fuori dal worktree; niente `rsync --delete`.
- [ ] Niente CDN, font o librerie esterne; solo asset locali con licenza libera e crediti (`CREDITS.md`, `sounds/CREDITS.txt`, `models/CREDITS.txt`, `vendor/`).
- [ ] Non «ottimizzare» togliendo fisica, distruttibilità o interattività: tutto come la strada, tutto si rompe con i sistemi comuni.
- [ ] Non abbassare qualità/densità per default per far tornare un numero: i preset sono scelte del giocatore.
- [ ] Non fidarti di una sola ripresa né di un solo scenario (Maggiore non rappresenta guida, pioggia, interno, notte).
- [ ] Non attribuire a un layer un +7% di draw call senza misurarlo (caso aperto del primo blocco grafico).
- [ ] Non dichiarare miglioramento senza `node test/prestazioni.mjs`, confronto `perf-confronta` e console pulita; per pubblicare serve `node test/run.mjs`.

## 12. Chiusura

- [ ] Codice: `node --check` su ogni file toccato.
- [ ] Test mirati: `test/gfx.mjs`, `test/dynres.mjs`, `test/prestazioni.mjs`, `test/piani.mjs` se pertinente; `tools/vivo.mjs` per il comportamento; screenshot per il visibile; pixel compare per l'invisibile; `node test/run.mjs` se richiesto o prima di pubblicare.
- [ ] DOPO misurato nelle stesse condizioni, alternato; `perf-confronta` allegato; eventuali regressioni spiegate.
- [ ] `TODO.md` aggiornato (voce giusta, file toccati, numeri), changelog separato `--feature`/`--fix` e ordinato, crediti se serve.
- [ ] PR verso `develop` (non `main`), con causa misurata, tabella PRIMA/DOPO, comandi, prove e rischi.
