# ROADMAP — Piano delle release

<!-- File generato da `node tools/release-plan.mjs render`: non modificarlo a mano. -->

Le voci si aggiornano nel piano `piani/release/<versione>.json`; quando una voce slitta si sposta con
`node tools/release-plan.mjs move <id> <versione>` e resta visibile nella release successiva.
Le voci `post-1.0` sono quelle da fare con calma quando ci sarà la community e non bloccano la 1.0.0.

## 0.4.3 — Stabilità, verifica e strumenti `released`

Release in corso su develop: il piano traccia le voci bloccanti ancora aperte, comprese quelle aggiunte in corsa. Le righe già presenti in CHANGELOG-next.json restano lì e `prepare 0.4.3` le unisce.

Rilasciata il 2026-12-30.

- [x] **Spec Kit: skill per i task più difficili** (`dev-speckit-skills`) — strumenti · feature · bloccante · done
  - TODO: Spec Kit: skill per i task più difficili (richiesta del 29/12)
  - Changelog: Aggiunte le skill Spec Kit per pianificare e verificare i task più difficili
- [x] **Verifica dal vivo e chiusura dei fix di distruttibilità** (`verify-destruction-fixes`) — meccaniche · fix · bloccante · done
  - TODO: Distruttibilità unificata — stato completo al 29/12 (prossimo task per Claude/Astra)
  - Changelog: Distruttibilità più stabile: muri condivisi e facciate tagliabili, soffitti e pavimenti forati, propagazione dei fori ai piani superiori.
- [x] **Verifica e decisione folla leggera / LOD pedoni** (`crowd-lod-verify`) — prestazioni · feature · bloccante · done
  - TODO: Folla leggera / LOD pedoni (unito in develop il 29/12, nella 0.4.3 — da verificare)
  - Changelog: Più folla visibile in lontananza senza rallentare il gioco
- [x] **Verifica e decisione densità pedoni/veicoli separate** (`split-density-verify`) — prestazioni · feature · bloccante · done
  - TODO: Densità separate pedoni/veicoli — WIP unito in develop il 29/12 (da verificare/decidere)
  - Changelog: Densità di persone e auto regolabili separatamente
- [x] **Titolo obbligatorio per ogni release** (`release-titles`) — rilascio · feature · bloccante · done
  - TODO: Titolo obbligatorio per ogni release (richiesta del 29/12)
  - Changelog: Ogni release ha un titolo che spiega a cosa serve
- [x] **Fori nei muri: ogni apertura si vede e si attraversa** (`fori-nei-muri-ogni-apertura-si-vede-e-si-attrave`) — meccaniche · fix · bloccante · done
  - TODO: Distruttibilità — esito del collaudo V3 (richiesta del 29/12)
  - Changelog: I fori nei muri si vedono dove il colpo li apre e si attraversano.
- [x] **Meno flickering e texture stabili sparando di sbieco** (`meno-flickering-e-texture-stabili-sparando-di-sb`) — grafica · fix · bloccante · done
  - TODO: Distruttibilità — esito del collaudo V3 (richiesta del 29/12)
  - Changelog: Meno sfarfallio e texture più stabili sui muri colpiti di sbieco.
- [x] **Revisione dei crateri** (`revisione-dei-crateri`) — meccaniche · fix · bloccante · done
  - TODO: Distruttibilità — esito del collaudo V3 (richiesta del 29/12)
  - Changelog: Crateri anche sui pavimenti dentro i palazzi
- [x] **Logging esteso del server locale** (`logging-esteso-del-server-locale`) — strumenti · feature · bloccante · done
  - TODO: Logging esteso del server locale (richiesta del 29/12)
  - Changelog: Log estesi del server locale attivabili con -v, -vv e -vvv
- [x] **PROSSIMA, subito: interruttore della distruzione nelle impostazioni** (`interruttore-della-distruzione-nelle-impostazion`) — interfaccia · feature · bloccante · done
  - TODO: Interruttore della distruzione nelle impostazioni (richiesta del 29/12, per la 0.4.3)
  - Changelog: Nel menu si può spegnere la distruzione
- [x] **Priorità top: scoppio a mezz'aria nel portico dei Servi** (`priorita-top-scoppio-a-mezz-aria-nel-portico-dei`) — grafica · fix · bloccante · done
  - TODO: PRIORITÀ TOP della 0.4.3: cose rimaste dal collaudo della sera del 29/12
  - Changelog: Nel portico dei Servi e sotto altre arcate i razzi non esplodono più a mezz'aria
- [x] **Priorità top: fori nei pavimenti interni** (`priorita-top-fori-nei-pavimenti-interni`) — interni · fix · bloccante · done
  - TODO: PRIORITÀ TOP della 0.4.3: cose rimaste dal collaudo della sera del 29/12
  - Changelog: Anche i pavimenti dentro i palazzi si bucano, come la strada
- [x] **Priorità top: oggetti sospesi dopo lo sfondamento di un muro** (`priorita-top-oggetti-sospesi-dopo-lo-sfondamento`) — interni · fix · bloccante · done
  - TODO: PRIORITÀ TOP della 0.4.3: cose rimaste dal collaudo della sera del 29/12
  - Changelog: Mobili ed elettrodomestici non restano più sospesi in aria quando sotto si apre un buco
- [x] **Priorità top: gradino nei fori dei muri rientrati** (`priorita-top-gradino-nei-fori-dei-muri-rientrati`) — città · fix · bloccante · done
  - TODO: PRIORITÀ TOP della 0.4.3: cose rimaste dal collaudo della sera del 29/12
  - Changelog: I fori nei muri che si attraversano non lasciano più un gradino da saltare
- [x] **Porte e monumenti senza stanze, stanze che non escono dai palazzi** (`porte-senza-stanze`) — meccaniche · fix · bloccante · done
  - TODO: PRIORITÀ TOP della 0.4.3: cose rimaste dal collaudo della sera del 29/12
  - Changelog: Porte, mura e chiese sfondate mostrano muratura invece di stanze arredate, e le stanze non escono più dai palazzi
- [x] **Supporto Steam Deck e controller** (`controller-steam-deck`) — comandi · feature · bloccante · done · spostata da 0.7.0
  - TODO: Prossimo task: supporto Steam Deck e controller (richiesta del 28/12, nella prossima release)
  - Changelog: Si può giocare con un controller e con Steam Deck, con i suggerimenti dei tasti a schermo
  - Nota: Implementato e unito in develop il 30/12: esce con la prossima versione

## 0.4.4 — Città più fluida `released`

Ottimizzazione, prima della 0.5.0 (deciso dall'autore il 30/12). Traguardo: 60 fps a 1080 sul MacBook Air M4, 1440 solo tentati; se non si raggiunge, decide l'autore se pubblicare con i numeri scritti.

Rilasciata il 2026-12-30.

- [x] **Spezzare i picchi di edifici, cose lontane, traffico e gente** (`perf-spikes`) — prestazioni · fix · bloccante · done
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Meno scatti mentre si cammina e si guida: la città, il traffico e la folla si preparano un po’ alla volta
- [x] **Niente blocchi da shader preparati sul momento** (`perf-shaders`) — prestazioni · fix · bloccante · done
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Meno blocchi la prima volta che succede qualcosa di nuovo
- [x] **Scatti dopo i razzi: muri ricostruiti e città che si ripara** (`perf-destruction`) — prestazioni · fix · bloccante · done
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Meno scatti dopo i razzi e negli incidenti, quando i muri si rompono e si riparano
- [x] **Audio dei motori senza blocchi** (`perf-audio`) — prestazioni · fix · bloccante · done
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Nessun blocco quando parte l’audio di un motore
- [x] **Prova vera guidando e sparando, e misura obbligatoria a ogni release** (`perf-release-bench`) — rilascio · fix · bloccante · done
  - TODO: Misura delle prestazioni a ogni release (richiesta del 30/12, concordata)
  - Changelog: Le prestazioni del gioco vengono misurate e registrate a ogni versione
- [x] **Non disegnare ciò che è nascosto dietro i palazzi (occlusion culling, prima una prova)** (`perf-occlusion`) — prestazioni · fix · bloccante · done
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Molti più fotogrammi al secondo: ciò che sta nascosto dietro i palazzi non viene più disegnato
- [x] **Loghi delle radio nella ruota** (`radio-wheel-logos`) — città · feature · bloccante · done
  - TODO: Loghi nella ruota delle radio (richiesta del 30/12)
  - Changelog: Le radio si riconoscono dal logo: nella ruota, nell’app del telefono e nel riquadro che compare quando cambi stazione
- [x] **Scegliere la voce centrale delle ruote col controller** (`pad-wheel-centre`) — rilascio · fix · bloccante · done
  - TODO: Scelta al centro delle ruote col controller (bug, richiesta del 30/12)
  - Changelog: Col controller si può scegliere la voce al centro delle ruote delle radio e delle armi

## 0.4.5 — Prestazioni a confronto `released`

Ottimizzazione, prima della 0.5.0 (deciso dall'autore il 30/12). Traguardo: 60 fps a 1080 sul MacBook Air M4, 1440 solo tentati; se non si raggiunge, decide l'autore se pubblicare con i numeri scritti.

Rilasciata il 2026-12-30.

- [x] **Confronto delle prestazioni prima e dopo** (`confronto-delle-prestazioni-prima-e-dopo`) — rilascio · fix · bloccante · done
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Pubblicato il confronto delle prestazioni prima e dopo la 0.4.4

## 0.4.6 — Avvio ripristinato `released`

Patch per registrare il fix di avvio pubblicato dopo la 0.4.5.

Rilasciata il 2027-01-01.

- [x] **Ripristino dell’avvio del gioco** (`release-reconcile-046`) — rilascio · fix · bloccante · done
  - TODO: Riallineamento della release pubblicata (richiesta del 01/01)
  - Changelog: Il gioco tornava a non caricarsi dopo la 0.4.5: corretto

## 0.5.0 — Fondamenta visive `planned`

Dal 02/01 lo sviluppo MMORPG su Archleo avanza in milestone private parallele alle release. Le voci MMORPG non bloccano automaticamente il gioco libero; se ancora aperte alla preparazione di una release, si spostano prima alla successiva. Specifica e task in specs/005-mmorpg-archleo/.

- [ ] **Più veicoli e LOD compressi dai modelli veri** (`vehicles-models-lod`) — veicoli · feature · bloccante · todo
  - TODO: Parco veicoli e LOD compressi dai modelli veri (richiesta del 29/12)
  - Changelog: Più veicoli in strada e LOD più semplici ricavati dai modelli veri
- [ ] **Illuminazione dinamica completa** (`gfx-lighting`) — grafica · feature · bloccante · todo
  - TODO: Illuminazione dinamica completa (richiesta del 29/12)
  - Changelog: Illuminazione dinamica completa: fari, lampioni, insegne, incendi e sirene illuminano davvero la città
- [ ] **Riflessi, superfici bagnate e pioggia** (`gfx-reflections-rain`) — grafica · feature · bloccante · todo
  - TODO: Riflessi e superfici bagnate, pioggia (richiesta del 29/12)
  - Changelog: Riflessi e superfici bagnate più credibili, con pioggia più viva su strade, auto, vetri e pozzanghere
- [ ] **Post-produzione cinematografica completa** (`gfx-postproduction`) — grafica · feature · bloccante · todo
  - TODO: Post-produzione cinematografica completa (richiesta del 29/12)
  - Changelog: Post-produzione cinematografica completa: bloom, profondità di campo, motion blur e lens effects opzionali
- [ ] **Estetica dei danni: fori, bordi, segni e crateri** (`estetica-dei-danni-fori-bordi-segni-e-crateri`) — grafica · feature · bloccante · todo
  - TODO: Distruttibilità — esito del collaudo V3 (richiesta del 29/12)
  - Changelog: Danni a muri e terreno più belli e credibili.
- [ ] **Luoghi distrutti più sporchi e realistici** (`luoghi-distrutti-piu-sporchi-e-realistici`) — grafica · feature · bloccante · todo
  - TODO: Distruttibilità — esito del collaudo V3 (richiesta del 29/12)
  - Changelog: I luoghi distrutti sono più sporchi e realistici: fuliggine, polvere, macerie e interni danneggiati
- [ ] **Arti dei personaggi che si staccano e sangue splatter** (`limbs-splatter`) — personaggi · feature · bloccante · todo
  - TODO: Arti dei personaggi che si staccano e sangue splatter (richiesta del 29/12)
  - Changelog: Arti dei personaggi che si staccano e sangue splatter con i colpi più forti
- [x] **Distensione del FOV ad alta velocità in auto** (`gfx-speed-fov`) — grafica · feature · bloccante · done
  - TODO: Distensione del FOV ad alta velocità in auto (richiesta del 30/12)
  - Changelog: Ad alta velocità in auto la visuale si allarga e si curva ai bordi, dentro e fuori dall’abitacolo
- [ ] **Nebbia atmosferica con aloni delle luci e nuove frequenze del meteo** (`gfx-fog-weather`) — grafica · feature · bloccante · todo
  - TODO: Nebbia, frequenze del meteo e neve (richiesta del 30/12)
  - Changelog: Nebbia più fitta e atmosferica, con le luci che si diffondono, e meteo più vario
- [ ] **Rifare l'aspetto della neve** (`snow-fix`) — grafica · fix · bloccante · todo
  - TODO: Nebbia, frequenze del meteo e neve (richiesta del 30/12)
  - Changelog: La neve ha un aspetto nuovo
- [ ] **Con l'auto si passa sopra chi è a terra** (`runover-under-car`) — veicoli · fix · bloccante · todo
  - TODO: Andare sopra le persone con l'auto (bug, richiesta del 30/12)
  - Changelog: Chi viene investito finisce sotto l'auto, che ci passa sopra invece di trascinarlo
- [ ] **Revisione del sistema ragdoll (Claude e Astra)** (`ragdoll-review`) — personaggi · fix · bloccante · todo
  - TODO: Revisione del sistema ragdoll con Claude e Astra (richiesta del 30/12)
  - Changelog: Le persone cadono e reagiscono agli urti in modo più credibile
- [ ] **Chi è a bordo segue l'auto quando si inclina o si cappotta** (`occupants-follow-vehicle`) — veicoli · fix · bloccante · todo
  - TODO: Chi è a bordo segue l'inclinazione del mezzo (bug, richiesta del 30/12)
  - Changelog: Guidatori e passeggeri restano seduti al loro posto anche quando l'auto si inclina o si ribalta
- [ ] **Auto e luci visibili anche in lontananza** (`auto-e-luci-visibili-anche-in-lontananza`) — veicoli · feature · bloccante · todo
  - TODO: Traffico e luci in lontananza (richiesta del 30/12, per la 0.5.0)
  - Changelog: Si vedono auto e luci muoversi anche in lontananza
- [ ] **Prima persona migliore in ogni veicolo, con uno standard comune** (`prima-persona-migliore-in-ogni-veicolo-con-uno-s`) — veicoli · feature · bloccante · todo
  - TODO: Prima persona in ogni veicolo, con uno standard (richiesta del 30/12, nella 0.5.0)
  - Changelog: Visuale in prima persona rivista e uniforme in tutti i veicoli
- [x] **La retromarcia parte anche con una persona dietro** (`la-retromarcia-parte-anche-con-una-persona-dietr`) — veicoli · fix · bloccante · done
  - TODO: La retromarcia non parte con una persona dietro (bug, richiesta del 30/12, nella 0.5.0)
  - Changelog: La retromarcia parte anche con una persona dietro: la si spinge, e se si insiste cade
- [x] **Camminare senza chiudere la finestra** (`camminare-senza-chiudere-la-finestra`) — interfaccia · fix · bloccante · done
  - TODO: Camminare senza chiudere la finestra (richiesta del 30/12, nella 0.5.0)
  - Changelog: Camminare piano non chiude più la finestra: ora si accende e si spegne con il tasto Y, non più tenendo Ctrl o Cmd
- [ ] **Vetri rifatti: aspetto e rotture** (`vetri-rifatti`) — grafica · feature · bloccante · todo
  - TODO: Vetro e rotture (richiesta del 27/12)
  - Changelog: Finestre, vetrine e finestrini che riflettono, si crepano e vanno davvero in pezzi
- [ ] **Ribaltamenti decisi dalla fisica, non da una formula** (`rollover-physics`) — veicoli · fix · bloccante · todo
  - TODO: Cappottamenti con la fisica vera (richieste del 27/12 e del 30/12, per la 0.5.0)
  - Changelog: Le auto si ribaltano solo per effetto dell'urto, del peso e della velocità
- [x] **Develop e staging su Archleo** (`ambienti-archleo`) — infrastruttura · feature · bloccante · done
  - TODO: Develop e staging su Archleo
  - Changelog: Disponibili le copie di prova develop e staging su Archleo, per i collaudi via VPN
- [ ] **Albe e tramonti belli** (`albe-tramonti`) — grafica · feature · bloccante · todo
  - TODO: Albe e tramonti (richiesta del 31/12)
  - Changelog: Albe e tramonti nuovi: colori più ricchi, nuvole accese, ogni giorno diverso, e durano di più
- [ ] **Persona in spalla sulle scale sotto terra** (`carry-stairs-stability`) — meccaniche · fix · bloccante · todo
  - TODO: Persona in spalla sulle scale sotto terra
- [ ] **MMORPG: infrastruttura privata su Archleo** (`mmorpg-infra-archleo`) — infrastruttura · feature · non bloccante · todo
  - TODO: Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)
  - Changelog: Predisposta l’infrastruttura multiplayer privata di prova con database e backup
  - Nota: T001–T018 (fase 0). Gate: Mac/Archleo isolati, CI, backup e ripristino, accesso VPN, rollback e servizi esistenti verificati. Milestone privata non bloccante. Se resta aperta alla preparazione della release, spostarla prima con `move`.

## 0.5.1 — Meno scatti `planned`

- [ ] **Le stanze generate non invadono i portici e non hanno fessure** (`le-stanze-generate-non-invadono-i-portici-e-non-`) — città · fix · bloccante · todo · spostata da 0.5.0
  - TODO: Stanze generate, interni e razzi dopo la prova del 30/12 (nella 0.5.1)
  - Changelog: Sparando nei portici non compaiono più stanze davanti alle colonne
  - Nota: Scelta dell'autore del 30/12: dopo la grafica della 0.5.0
- [ ] **Meno scatti negli interni e con molti razzi insieme** (`meno-scatti-negli-interni-e-con-molti-razzi-insi`) — prestazioni · fix · bloccante · todo · spostata da 0.5.0
  - TODO: Stanze generate, interni e razzi dopo la prova del 30/12 (nella 0.5.1)
  - Changelog: Meno scatti negli interni distrutti e con molte esplosioni insieme
  - Nota: Scelta dell'autore del 30/12: dopo la grafica della 0.5.0
- [ ] **Alleggerire il disegno senza cambiarlo (ombra vicina, città nascosta, gente fuori vista)** (`perf-draw`) — prestazioni · fix · bloccante · todo · spostata da 0.5.0
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: La città si disegna più in fretta
  - Nota: Scelta dell'autore del 30/12: dopo la grafica della 0.5.0
- [ ] **Meno dettaglio in lontananza e distanza visibile più corta di default** (`perf-far-detail`) — grafica · fix · bloccante · todo · spostata da 0.5.0
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Pedoni, veicoli e palazzi lontani più leggeri e distanza visibile più corta, per andare più veloci
  - Nota: Scelta dell'autore del 30/12: dopo la grafica della 0.5.0
- [ ] **Misurare la memoria durante una partita lunga** (`perf-memory`) — prestazioni · fix · bloccante · todo · spostata da 0.5.0
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Controllata la memoria usata nelle partite lunghe
  - Nota: Scelta dell'autore del 30/12: dopo la grafica della 0.5.0
- [ ] **Gente e auto lontane simulate più di rado** (`perf-sim-lod`) — prestazioni · fix · bloccante · todo · spostata da 0.5.0
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Meno lavoro per persone e veicoli lontani
  - Nota: Scelta dell'autore del 30/12: dopo la grafica della 0.5.0
- [ ] **Caricamento della città fuori dal filo principale dove possibile** (`perf-workers`) — prestazioni · fix · bloccante · todo · spostata da 0.5.0
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: Caricamento della città più fluido
  - Nota: Scelta dell'autore del 30/12: dopo la grafica della 0.5.0
- [ ] **MMORPG: primo mondo con due giocatori** (`mmorpg-two-players`) — multiplayer · feature · non bloccante · todo
  - TODO: Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)
  - Changelog: Prima prova multiplayer privata con due giocatori, movimento sincronizzato e chat
  - Nota: T019–T028 (US1). Gate: due dispositivi nella VPN, 15 minuti di movimento e chat, p95 propagazione 250 ms e regressioni. Milestone privata non bloccante. Se resta aperta alla preparazione della release, spostarla prima con `move`.

## 0.6.0 — Città più ricca `planned`

- [ ] **Asset autoriali e procedurali per la città** (`gfx-assets-procedural`) — grafica · feature · bloccante · todo
  - TODO: Asset autoriali e procedurali (richiesta del 29/12)
  - Changelog: Facciate, negozi, arredi e dettagli più vari, tra asset online e generazione procedurale
- [ ] **Densità e varietà urbana** (`urban-density-variety`) — città · feature · bloccante · todo
  - TODO: Densità e varietà urbana (richiesta del 29/12)
  - Changelog: Città più viva e varia: arredi, dettagli di strada, negozi e quartieri meno ripetitivi
- [ ] **Auto leggere / LOD traffico** (`traffic-lod-actors`) — prestazioni · feature · bloccante · todo
  - TODO: Prossimo task: auto leggere / LOD traffico (richiesta del 28/12, nella prossima release)
  - Changelog: Più traffico in strada con auto leggere che diventano veicoli veri quando servono
- [ ] **Marciapiedi rialzati e auto parcheggiate** (`streets-sidewalks-parking`) — città · feature · bloccante · todo
  - TODO: Strada e marciapiedi (richiesta del 27/12) / Auto parcheggiate
  - Changelog: Marciapiedi rialzati e auto parcheggiate meglio, senza invadere strada o portici
- [ ] **Fori dei proiettili** (`impact-glass-damage`) — grafica · feature · bloccante · todo
  - TODO: Fori e danni dei proiettili (richiesta del 27/12)
  - Changelog: Fori dei proiettili più realistici su muri, auto e arredi
- [ ] **Audio della città: scooter, voci, stazione e ambiente** (`city-audio`) — audio · feature · bloccante · todo
  - TODO: Suono degli scooter / Voci della gente / Annunci dei treni in stazione / Audio ambientali (richieste del 27/12)
  - Changelog: Suoni più vivi: scooter, voci della gente, annunci in stazione e ambiente
- [ ] **Benzinai e carburante: viali e via Riva Reno** (`gas-stations-fuel`) — città · feature · bloccante · todo
  - TODO: Benzinai e carburante (richiesta del 27/12)
  - Changelog: Benzinai lungo i viali e in via Riva Reno con carburante, rifornimento e riparazioni
  - Nota: Ambito scelto dall'autore il 29/12: distributori lungo i viali e quello in via Riva Reno.
- [ ] **Musicisti di strada ed eventi casuali (selezione)** (`street-musicians-events`) — città · feature · bloccante · todo
  - TODO: Musicisti di strada / Eventi casuali nelle piazze e nei luoghi principali (richieste del 27/12)
  - Changelog: Qualche musicista di strada e alcuni eventi casuali in città
  - Nota: Solo alcuni musicisti e alcuni eventi, non tutti: scelta dell'autore del 29/12.
- [ ] **Vegetazione, alberi e vento più curati** (`vegetation-polish`) — grafica · feature · bloccante · todo
  - TODO: Alberi e vento (richiesta del 27/12): Vegetazione ed erba, miglioramenti grafici; Sistemare il render degli alberi; Vento
  - Changelog: Alberi, erba e vento più curati e naturali
- [ ] **Passata di ottimizzazione prima del rilascio** (`passata-di-ottimizzazione-prima-del-rilascio`) — prestazioni · fix · bloccante · todo · spostata da 0.4.3
  - TODO: Passata di ottimizzazione dopo le fondamenta visive (richiesta del 29/12)
  - Changelog: Meno scatti e meno memoria, soprattutto durante la distruzione
  - Nota: Dopo le fondamenta visive (0.5.0): ottimizzare una sola volta con i nuovi effetti grafici
- [ ] **Comportamento degli NPC: vita quotidiana, paura, fuga e ripari** (`npc-behaviour`) — personaggi · feature · bloccante · todo
  - TODO: Comportamento degli NPC: vita quotidiana e paura (richiesta del 30/12)
  - Changelog: I passanti fanno più cose e, quando hanno paura, reagiscono, scappano e si riparano
- [ ] **Traffico di tutti i giorni senza blocchi né code infinite** (`traffico-di-tutti-i-giorni-senza-blocchi-ne-code`) — veicoli · fix · bloccante · todo
  - TODO: Traffico di tutti i giorni: quanto passa e dove si inceppa (richiesta del 30/12, nella 0.6.0)
  - Changelog: Il traffico scorre meglio, con meno veicoli bloccati e meno code
- [ ] **Salvare la canzone che passa in radio** (`salvare-la-canzone-che-passa-in-radio`) — interfaccia · feature · bloccante · todo
  - TODO: Tracce salvate dalla radio (richiesta del 30/12, nella 0.6.0)
  - Changelog: Dal telefono si salva la canzone che passa in radio e la si ritrova tra le tracce salvate
- [ ] **Parkour: salire in alto dove c’è appiglio** (`parkour-salire-in-alto-dove-c-e-appiglio`) — meccaniche · feature · bloccante · todo
  - TODO: Parkour, salti e dislivelli (richiesta del 30/12)
  - Changelog: Parkour: ci si arrampica più in alto, di appiglio in appiglio
- [ ] **Scavalcamento, salti e dislivelli corretti** (`scavalcamento-salti-e-dislivelli-corretti`) — meccaniche · fix · bloccante · todo · spostata da 0.5.0
  - TODO: Parkour, salti e dislivelli (richiesta del 30/12)
  - Changelog: Scavalcare, saltare e passare fra piani diversi funziona meglio
  - Nota: Scelta dell'autore del 30/12: prima la grafica
- [ ] **MMORPG: account e progressi persistenti** (`mmorpg-persistence`) — multiplayer · feature · non bloccante · todo
  - TODO: Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)
  - Changelog: Account, personaggi, inventario e progressi persistenti nell’ambiente multiplayer di prova
  - Nota: T029–T035 (US2). Gate: tre riconnessioni, riavvio e restore conservano tutti i progressi confermati; nessuna duplicazione. Milestone privata non bloccante. Se resta aperta alla preparazione della release, spostarla prima con `move`.

## 0.7.0 — Esperienza condivisibile `planned`

- [ ] **Salvataggi completi e test automatici dei salvataggi** (`saves-complete-tests`) — salvataggi · feature · bloccante · todo
  - TODO: Salvataggi rimasti (richiesta del 27/12) / Test automatici dei salvataggi nelle pull request (richiesta del 27/12)
  - Changelog: Salvataggi completi per posizione, ora, meteo e scelte, con test automatici
- [ ] **Schermata di caricamento e identità visiva dell'interfaccia** (`ui-loading-identity`) — interfaccia · feature · bloccante · todo
  - TODO: Schermata di caricamento (richiesta del 27/12) / Identità visiva dell'interfaccia (richiesta del 27/12)
  - Changelog: Nuova schermata di caricamento e identità visiva dell'interfaccia
- [ ] **Compatibilità browser e smartphone/tablet** (`browser-touch-compat`) — infrastruttura · feature · bloccante · todo
  - TODO: Launcher Electron e compatibilità browser — prima release pubblica / Versione per smartphone, sempre da browser
  - Changelog: Compatibilità con Firefox e altri browser e gioco completo da smartphone e tablet
- [ ] **Licenza e presentazione** (`license-name-package`) — pubblicazione · feature · bloccante · todo
  - TODO: Licenza e donazioni (richiesta del 27/12) / Nuovo nome del gioco e aggiornamento della presentazione
  - Changelog: Licenza, nome definitivo e presentazione pronti per la pubblicazione
  - Nota: Il nome del gioco si decide alla fine, con la 1.0.0 (autore, 30/12): voce a parte.
- [ ] **Ambiente develop pubblicato e strumenti di avvio** (`develop-preview-server`) — infrastruttura · feature · bloccante · todo
  - TODO: Infrastruttura / Comando unico per avviare tutto / Server Docker automatico
  - Changelog: Ambiente develop pubblicato, server Docker e avvio con un solo comando
- [ ] **Mani, fumo e modello del protagonista in prima persona** (`protagonist-firstperson-polish`) — personaggi · feature · bloccante · todo
  - TODO: Mani quando fuma e modelli del personaggio principale (richiesta del 27/12)
  - Changelog: Mani e modello del protagonista più curati in prima e terza persona
- [ ] **Onboarding e primo avvio** (`onboarding`) — interfaccia · feature · bloccante · todo
  - TODO: Schermata di caricamento / Identità visiva dell’interfaccia / Avviso all’avvio del Gioco Libero
  - Changelog: Primo avvio e tutorial più chiari per chi gioca la prima volta
  - Nota: Tutorial specifico della modalità Storia rinviato a post-1.0.
- [ ] **Revisione completa di grafica e interfaccia secondo DESIGN.md** (`ui-review`) — grafica · fix · bloccante · todo
  - TODO: Identità visiva dell’interfaccia (richiesta del 27/12)
  - Changelog: Interfaccia rivista e resa più coerente in tutto il gioco
  - Nota: Decisioni dell’autore rimandate a questo lavoro (30/12): titolo del gioco a schermo, schermata di caricamento, stile delle icone, legenda dei comandi.
- [ ] **Nuova app Fotocamera sul telefono** (`nuova-app-fotocamera-sul-telefono`) — interfaccia · feature · bloccante · todo
  - TODO: Rifare l’app Fotocamera del telefono (richiesta del 30/12, nella 0.7.0)
  - Changelog: La fotocamera del telefono è un’app vera, con mirino, zoom, filtri e selfie
- [ ] **Richiesta di vie dalla home del sito** (`richiesta-di-vie-dalla-home-del-sito`) — rilascio · feature · bloccante · todo
  - TODO: Richiesta di vie dalla home del sito (richiesta del 30/12, nella 0.7.0)
  - Changelog: Dal sito si può chiedere quale via vedere rifatta
  - Nota: Si fa insieme alla landing page, con «Licenza e presentazione» (autore, 30/12).
- [ ] **Scheda del luogo e Vai sulla mappa** (`scheda-del-luogo-e-vai-sulla-mappa`) — interfaccia · feature · bloccante · todo
  - TODO: Scheda del luogo e «Vai» sulla mappa (richiesta del 30/12, nella 0.7.0)
  - Changelog: Sulla mappa, fermandosi su un luogo si legge cos’è e con «Vai» parte il navigatore
- [ ] **MMORPG: veicoli, oggetti e distruttibilità condivisi** (`mmorpg-world-physics`) — multiplayer · feature · non bloccante · todo
  - TODO: Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)
  - Changelog: Veicoli, collisioni, oggetti e distruzione sincronizzati nell’ambiente multiplayer di prova
  - Nota: T036–T044 (prima parte US3). Completare l’integrazione tecnica di guida, oggetti, danni, zone e parità delle collisioni. Il collaudo complessivo US3 segue in 0.8.0. Milestone privata non bloccante. Se resta aperta alla preparazione della release, spostarla prima con `move`.

## 0.8.0 — Meccaniche e personaggi `planned`

Modalità Storia rinviata oltre la 1.0.0 (autore, 02/01). Meccaniche riutilizzabili e completamento del PvP privato.

- [ ] **Varie droghe: ketamina, cocaina e LSD** (`varie-droghe-ketamina-cocaina-e-lsd`) — meccaniche · feature · bloccante · todo
  - TODO: Varie droghe e collasso (richiesta del 30/12, nella 0.8.0)
  - Changelog: Nuove sostanze, ognuna con i suoi effetti e le sue conseguenze
- [ ] **Collasso se si esagera** (`collasso-se-si-esagera`) — meccaniche · feature · bloccante · todo
  - TODO: Varie droghe e collasso (richiesta del 30/12, nella 0.8.0)
  - Changelog: Chi esagera crolla e si risveglia più povero
- [ ] **Prova: cambiare i vestiti del personaggio** (`prova-cambiare-i-vestiti-del-protagonista`) — personaggi · feature · bloccante · todo
  - TODO: Casa tua: stanze, letto e guardaroba (richiesta del 30/12, nella 0.8.0)
  - Changelog: Il personaggio può cambiare vestiti
  - Nota: Meccanica generica riutilizzabile per il MMORPG. L’abitazione narrativa in via Belmeloro resta post-1.0.
- [ ] **Guardaroba con i vestiti comprati** (`guardaroba-con-i-vestiti-comprati`) — meccaniche · feature · bloccante · todo
  - TODO: Casa tua: stanze, letto e guardaroba (richiesta del 30/12, nella 0.8.0)
  - Changelog: Nel guardaroba si possono indossare i vestiti comprati
  - Nota: Guardaroba generico indipendente dalla casa di via Belmeloro e dai coinquilini. Per le abitazioni online servirà una specifica dedicata.
- [ ] **MMORPG: combattimento tra giocatori e respawn** (`mmorpg-pvp`) — multiplayer · feature · non bloccante · todo
  - TODO: Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)
  - Changelog: Combattimento tra giocatori, salute, morte e respawn sincronizzati nell’ambiente multiplayer di prova
  - Nota: T045–T050 (fine US3). Gate: PvP sempre attivo, colpi e morte autorevoli, respawn sicuro senza perdita di beni, menu senza immunità; collaudo fisico condiviso. Milestone privata non bloccante. Se resta aperta alla preparazione della release, spostarla prima con `move`.

## 0.9.0 — Release candidate `planned`

- [ ] **Feature freeze e stabilizzazione per la 1.0** (`release-candidate-freeze`) — rilascio · fix · bloccante · todo
  - TODO: Prossima versione 0.4.3 / verifica finale 1.0.0
  - Changelog: Versione 0.9.0: stabilizzazione in vista della 1.0
- [ ] **Beta pubblica per raccogliere segnalazioni** (`public-beta-playtest`) — rilascio · feature · bloccante · todo
  - TODO: Prossima versione 0.4.3 / verifica finale 1.0.0
  - Changelog: Aperta la beta pubblica per provare il gioco e raccogliere segnalazioni
  - Nota: La beta pubblica è quella del gioco libero già distribuibile. Per aprire il multiplayer a Internet occorre una decisione separata dell’autore.
- [ ] **Test completi e CI prima della release** (`tests-ci-release`) — infrastruttura · fix · bloccante · todo
  - TODO: Test automatici / Test automatici dei salvataggi nelle pull request (richiesta del 27/12)
  - Changelog: Test automatici completi in CI prima di ogni release
- [ ] **Licenza, crediti e sito HTTPS verificati** (`legal-credits-site-https`) — pubblicazione · fix · bloccante · todo
  - TODO: Licenza e donazioni / Crediti e documentazione / Pubblicazione online
  - Changelog: Licenza, crediti e sito HTTPS verificati per la pubblicazione
- [ ] **Rifinitura e glitch da chiudere prima della 1.0** (`release-polish-glitches`) — rilascio · fix · bloccante · todo
  - TODO: Autobus che partono a razzo / Bus che trapassano / Muri invisibili e colonne sospese in tutta la città / Kiss&Ride: uscita sbagliata / Radio del telefono / Stazione: passata finale
  - Changelog: Chiusi i glitch visibili prima della 1.0: bus, muri, stazione e comandi
- [ ] **Audit finale di prestazioni e memoria** (`perf-final-audit`) — prestazioni · fix · bloccante · todo
  - TODO: Prestazioni: 45–60 fps / Circa 6.400 materiali in scena / Caricamento
  - Changelog: Audit finale di fps, memoria, materiali condivisi e caricamento
- [ ] **MMORPG: misure di capacità per 2, 8 e 16 giocatori** (`mmorpg-load-16`) — prestazioni · feature · non bloccante · todo
  - TODO: Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)
  - Changelog: Misurata la capacità del multiplayer di prova con sessioni di carico da 2, 8 e 16 giocatori
  - Nota: T051–T055 (US4). Gate: prove comparative 2/8/16, capacità effettiva e limiti misurati; decisione di scala, senza garantire 16 se l’host non ha risorse sufficienti. Milestone privata non bloccante. Se resta aperta alla preparazione della release, spostarla prima con `move`.
- [ ] **MMORPG: collaudo del prototipo privato** (`mmorpg-private-validation`) — multiplayer · feature · non bloccante · todo
  - TODO: Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)
  - Changelog: Collaudato il prototipo multiplayer privato e le regressioni del gioco libero
  - Nota: T059–T061. Gate: documentazione eseguibile, test completi client/server, restore e regressioni. Proposte successive per città originale e sistemi MMORPG. Milestone privata non bloccante. Se resta aperta alla preparazione della release, spostarla prima con `move`.

## 1.0.0 — Traguardo 1.0 `planned`

Storia rinviata a post-1.0, da ripensare prima di riprendere i lavori narrativi. Obiettivi privati condizionati di portabilità e scalabilità fino a 100 contemporanei, subordinati alle misure e alle autorizzazioni per eventuali host esterni. Apertura pubblica del MMORPG ancora da decidere.

- [ ] **Verifica e rifinitura finale per la 1.0.0** (`release-1-0-gate`) — rilascio · fix · bloccante · todo
  - TODO: Prossima versione 0.4.3 / verifica finale 1.0.0
  - Changelog: Versione 1.0.0: prestazioni, stabilità e rifiniture finali
- [ ] **Nome del gioco e identità definitiva** (`nome-del-gioco-e-identita-definitiva`) — rilascio · feature · bloccante · todo
  - TODO: Nuovo nome del gioco e aggiornamento della presentazione
  - Changelog: Il gioco ha il suo nome definitivo
- [ ] **MMORPG: portabilità e prova di migrazione** (`mmorpg-portable-deploy`) — infrastruttura · feature · non bloccante · todo
  - TODO: Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)
  - Changelog: Predisposta e verificata la portabilità del server multiplayer di prova su un altro ambiente
  - Nota: T057–T058, con T057 anticipabile dopo T018. Verifica prima in ambiente isolato; prova di migrazione su host esterno solo se autorizzato dall’autore. Milestone privata non bloccante. Se resta aperta alla preparazione della release, spostarla prima con `move`.
- [ ] **MMORPG: prove di carico verso 100 giocatori** (`mmorpg-load-100`) — prestazioni · feature · non bloccante · todo
  - TODO: Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)
  - Changelog: Eseguite prove di scalabilità del multiplayer con capacità misurata e documentata
  - Nota: T056. Prove 32/64/100 distribuite e concentrate, condizionate a T055 e T058 se occorre un host esterno autorizzato. Cento contemporanei sono il target di capacità da convalidare, non una promessa o un gate della 1.0.0. Milestone privata non bloccante. Se resta aperta alla preparazione della release, spostarla prima con `move`.

## post-1.0 — Dopo la 1.0: con la community `planned`

Da fare con calma, quando ci sarà la community: non bloccano le release precedenti.

Decisione 02/01: le voci narrative, inclusi Prologo, questline, dialoghi e luoghi o tutorial specifici della Storia, sono congelate fino alla nuova approvazione dell’autore dopo la 1.0.0.

- [ ] **Personaggi e animazioni da asset online + procedurali** (`community-characters-animations`) — personaggi · feature · non bloccante · todo
  - TODO: Personaggi e animazioni da asset online + procedurali (richiesta del 29/12)
  - Changelog: Personaggi e animazioni più ricchi, anche con il contributo della comunità
- [ ] **Interni: qualità e varietà con asset online + procedurali** (`community-interiors`) — interni · feature · non bloccante · todo
  - TODO: Interni: qualità e varietà con asset online + procedurali (richiesta del 29/12)
  - Changelog: Più interni visitabili e rifiniti, anche con il contributo della comunità
- [ ] **Contributi della comunità open source** (`community-contributions`) — comunità · feature · non bloccante · todo
  - TODO: Contributi della comunità open source (richiesta del 29/12)
  - Changelog: Aperti i contributi della comunità per asset, animazioni e interni
- [ ] **Ripensare la modalità Storia** (`post-story-review`) — storia · feature · non bloccante · todo
  - TODO: Ripensare la modalità Storia dopo la 1.0.0 (richiesta del 02/01)
  - Changelog: Definito il nuovo percorso della modalità Storia
  - Nota: Revisione da approvare dopo la 1.0.0 e prima di riattivare qualsiasi sviluppo narrativo, comprese missioni, questline, tutorial dedicati e lavori esclusivi della Storia.
- [ ] **Polizia, questura, missione 7 (La polizia ringrazia) e finale di Pizza Mafia** (`post-police-questura`) — storia · feature · non bloccante · todo
  - TODO: Polizia (richiesta del 27/12)
  - Changelog: Polizia, questura e missione 7 di Pizza Mafia
  - Nota: Missione 7 e finale esclusi dalla 1.0.0 per scelta dell'autore: restano in post-1.0.
- [ ] **Altre questline secondarie** (`post-other-questlines`) — storia · feature · non bloccante · todo
  - TODO: La fidanzata / Elezioni comunali / Coinquilini: messaggi per la spesa / Subquest dei goliardi
  - Changelog: Altre questline secondarie
- [ ] **Launcher desktop Electron** (`post-electron-launcher`) — pubblicazione · feature · non bloccante · todo
  - TODO: Launcher Electron e compatibilità browser — prima release pubblica
  - Changelog: Launcher desktop Electron
- [ ] **Missione secondaria RideBolo** (`post-ridebolo-side-mission`) — storia · feature · non bloccante · todo
  - TODO: Missione secondaria RideBolo (richiesta del 27/12)
  - Changelog: Missione secondaria RideBolo
- [ ] **Giornali e racconto del mondo** (`post-newspapers-lore`) — storia · feature · non bloccante · todo
  - TODO: Giornali e racconto del mondo (richiesta del 27/12)
  - Changelog: Giornali che raccontano la città e la storia
- [ ] **Rosa completa delle armi** (`post-weapons-wheel`) — meccaniche · feature · non bloccante · todo
  - TODO: Rosa completa delle armi
  - Changelog: Rosa completa delle armi nella ruota
- [ ] **Extra e veicoli speciali (treno ghepardo, trivella, copisterie)** (`post-fun-extras`) — gameplay · feature · non bloccante · todo
  - TODO: Evento speciale: treno ghepardo / Copisterie-armeria / Veicolo trivella
  - Changelog: Extra e veicoli speciali
- [ ] **Altri luoghi e quartieri** (`post-extra-places`) — luoghi · feature · non bloccante · todo
  - TODO: Supermercati e negozi / Piazza Verdi e largo Respighi / Facoltà di Ingegneria / Porte delle mura / San Luca / Sale studio e biblioteche / Navigli di Bologna / Cassero / Labas / Dumbo
  - Changelog: Altri luoghi e quartieri di Bologna
- [ ] **Refactoring del motore (solo su richiesta)** (`post-engine-refactor`) — motore · fix · non bloccante · todo
  - TODO: Refactoring del motore (scritto il 24/12 — NON iniziare finché non lo chiede Leonardo)
  - Changelog: Refactoring interno del motore
  - Nota: Nel TODO è segnato: non iniziare finché non lo chiede l'autore.
- [ ] **Bar con burraco contro NPC e tornei** (`bar-burraco-tornei`) — gameplay · feature · non bloccante · todo
  - TODO: Bar con burraco contro NPC e tornei (richiesta del 29/12)
  - Changelog: Un bar dove giocare a burraco contro gli NPC e partecipare ai tornei
- [ ] **Isolati lontani fusi e semplificati (HLOD)** (`perf-hlod`) — prestazioni · fix · bloccante · todo · spostata da 0.4.4
  - TODO: 60 fps sul MacBook Air M4 (richiesta del 30/12)
  - Changelog: La città lontana è disegnata in modo più leggero
  - Nota: Scartata dalla 0.4.4: il disegno nascosto è già tolto, gli isolati fusi non servono ora (autore, 30/12)
- [ ] **Refactoring dei moduli di distruttibilità** (`post-destruction-refactor`) — motore · fix · non bloccante · todo
  - TODO: Refactoring dei moduli di distruttibilità (richiesta del 01/01)
  - Changelog: Semplificata l’architettura interna della distruttibilità
- [ ] **Viale Angelo Masini prima del Prologo** (`story-viale-masini`) — storia · feature · non bloccante · todo · spostata da 0.8.0
  - TODO: Viale Angelo Masini (richiesta del 27/12, prima del prologo)
  - Changelog: Sistemato viale Angelo Masini per l'arrivo della storia
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Cartelli del sottopasso della stazione** (`story-station-signs`) — luoghi · fix · non bloccante · todo · spostata da 0.8.0
  - TODO: Cartelli del sottopasso della stazione (richiesta del 27/12, importantissimo, prima del prologo)
  - Changelog: Corretti i cartelli del sottopasso della stazione
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Percorsi delle missioni a piedi e con i mezzi pubblici** (`story-mission-transit-routes`) — missioni · feature · non bloccante · todo · spostata da 0.8.0
  - TODO: Percorsi delle missioni: a piedi e con i mezzi pubblici (richiesta del 27/12)
  - Changelog: Le missioni mostrano anche il percorso con i mezzi pubblici
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Personaggi, uffici e oggetti della storia** (`story-cast-props`) — storia · feature · non bloccante · todo · spostata da 0.8.0
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12)
  - Changelog: Aggiunti personaggi, ambienti e oggetti per la prima storia
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Dialoghi e testi delle missioni (autore)** (`story-dialogues-author`) — storia · feature · non bloccante · todo · spostata da 0.8.0
  - TODO: Dialoghi della missione 1 / Prologo / Questline Pizza Mafia
  - Changelog: Dialoghi e testi della storia scritti dall'autore
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Dormire a casa in via Belmeloro** (`story-home-sleep`) — storia · feature · non bloccante · todo · spostata da 0.8.0
  - TODO: Dormire a casa (richiesta del 27/12)
  - Changelog: Si può dormire a casa per far passare il tempo
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Casa tua in via Belmeloro** (`casa-tua-in-via-belmeloro`) — storia · feature · non bloccante · todo · spostata da 0.8.0
  - TODO: Casa tua: stanze, letto e guardaroba (richiesta del 30/12, nella 0.8.0)
  - Changelog: La casa del protagonista, con la sua stanza, la zona comune e le stanze dei coinquilini
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Prologo: arrivo alla stazione, casa in via Belmeloro e coinquilini** (`story-prologue`) — storia · feature · non bloccante · todo · spostata da 1.0.0
  - TODO: Prologo: arrivo alla stazione, casa in via Belmeloro e coinquilini (richiesta del 27/12, prima missione)
  - Changelog: Aggiunta la missione Prologo
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Pizza Mafia 1 — Il posto** (`story-pizza-mafia`) — storia · feature · non bloccante · todo · spostata da 1.0.0
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12) / quest/pizza-mafia/01-gli-studenti
  - Changelog: Aggiunta missione Il posto
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Seconda missione: prima lezione in università** (`post-second-mission`) — storia · feature · non bloccante · todo · spostata da 1.0.0
  - TODO: Seconda missione: prima lezione in università (richiesta del 27/12, da scrivere)
  - Changelog: Seconda missione: prima lezione in università
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Pizza Mafia 2 — Il capitale umano** (`story-pizza-mafia-2`) — storia · feature · non bloccante · todo · spostata da 1.0.0
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12) / quest/pizza-mafia/02-la-famiglia-di-san-felice
  - Changelog: Aggiunta missione Il capitale umano
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Pizza Mafia 3 — Per qualche euro in più** (`story-pizza-mafia-3`) — storia · feature · non bloccante · todo · spostata da 1.0.0
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12) / quest/pizza-mafia/03-il-resto
  - Changelog: Aggiunta missione Per qualche euro in più
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Pizza Mafia 4 — I soliti ignoti** (`story-pizza-mafia-4`) — storia · feature · non bloccante · todo · spostata da 1.0.0
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12) / quest/pizza-mafia/04-attrezzature-del-fornitore
  - Changelog: Aggiunta missione I soliti ignoti
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Pizza Mafia 5 — Il portaborse** (`story-pizza-mafia-5`) — storia · feature · non bloccante · todo · spostata da 1.0.0
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12) / quest/pizza-mafia/05-volantini-e-buoni
  - Changelog: Aggiunta missione Il portaborse
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Pizza Mafia 6 — Concorrenza sleale** (`story-pizza-mafia-6`) — storia · feature · non bloccante · todo · spostata da 1.0.0
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12) / quest/pizza-mafia/06-di-notte
  - Changelog: Aggiunta missione Concorrenza sleale
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Pizza Mafia — secondaria: Tutta la vita davanti** (`story-pizza-mafia-silvia`) — storia · feature · non bloccante · todo · spostata da 1.0.0
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12) / quest/pizza-mafia/secondaria-silvia-cerca-lavoro
  - Changelog: Aggiunta missione Tutta la vita davanti
  - Nota: Decisione autore 02/01: modalità Storia rinviata oltre 1.0.0, da ripensare dopo il MMORPG.
- [ ] **Controllo automatico changelog senza spoiler** (`changelog-spoiler-check`) — rilascio · fix · non bloccante · todo · spostata da 0.9.0
  - TODO: Changelog senza spoiler delle missioni (richiesta del 27/12)
  - Changelog: Controllo automatico per evitare spoiler delle missioni nel changelog
  - Nota: Decisione autore 02/01: automazione specifica degli spoiler rinviata con la Storia. La regola attuale del changelog continua a valere.
