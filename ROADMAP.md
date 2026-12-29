# ROADMAP — Piano delle release

<!-- File generato da `node tools/release-plan.mjs render`: non modificarlo a mano. -->

Le voci si aggiornano nel piano `piani/release/<versione>.json`; quando una voce slitta si sposta con
`node tools/release-plan.mjs move <id> <versione>` e resta visibile nella release successiva.
Le voci `post-1.0` sono quelle da fare con calma quando ci sarà la community e non bloccano la 1.0.0.

## 0.4.3 — Stabilità, verifica e strumenti `planned`

Release in corso su develop: il piano traccia le voci bloccanti ancora aperte, comprese quelle aggiunte in corsa. Le righe già presenti in CHANGELOG-next.json restano lì e `prepare 0.4.3` le unisce.

- [ ] **Spec Kit: skill per i task più difficili** (`dev-speckit-skills`) — strumenti · feature · bloccante · todo
  - TODO: Spec Kit: skill per i task più difficili (richiesta del 29/12)
  - Changelog: Aggiunte le skill Spec Kit per pianificare e verificare i task più difficili
- [ ] **Verifica dal vivo e chiusura dei fix di distruttibilità** (`verify-destruction-fixes`) — meccaniche · fix · bloccante · todo
  - TODO: Distruttibilità unificata — stato completo al 29/12 (prossimo task per Claude/Astra)
  - Changelog: Distruttibilità più stabile: muri condivisi e facciate tagliabili, soffitti e pavimenti forati, propagazione dei fori ai piani superiori.
- [ ] **Verifica e decisione folla leggera / LOD pedoni** (`crowd-lod-verify`) — prestazioni · feature · bloccante · todo
  - TODO: Folla leggera / LOD pedoni (unito in develop il 29/12, nella 0.4.3 — da verificare)
  - Changelog: Folla leggera/LOD dei pedoni: pedoni completi vicino al giocatore e attori leggeri oltre il raggio o fuori vista, colpibili e promossi a pedone completo quando servono.
- [ ] **Verifica e decisione densità pedoni/veicoli separate** (`split-density-verify`) — prestazioni · feature · bloccante · todo
  - TODO: Densità separate pedoni/veicoli — WIP unito in develop il 29/12 (da verificare/decidere)
  - Changelog: Densità di pedoni e veicoli regolabili separatamente nel menu e salvate nelle impostazioni.
- [ ] **Titolo obbligatorio per ogni release** (`release-titles`) — rilascio · feature · bloccante · todo
  - TODO: Titolo obbligatorio per ogni release (richiesta del 29/12)
  - Changelog: Ogni release ha un titolo che spiega a cosa serve

## 0.5.0 — Fondamenta visive `planned`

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
- [ ] **Fori dei proiettili, vetro e rotture** (`impact-glass-damage`) — grafica · feature · bloccante · todo
  - TODO: Fori e danni dei proiettili (richiesta del 27/12) / Vetro e rotture (richiesta del 27/12)
  - Changelog: Fori dei proiettili e vetri rotti più realistici su muri, auto, finestre e arredi
- [ ] **Audio della città: scooter, voci, stazione e ambiente** (`city-audio`) — audio · feature · bloccante · todo
  - TODO: Suono degli scooter / Voci della gente / Annunci dei treni in stazione / Audio ambientali (richieste del 27/12)
  - Changelog: Suoni più vivi: scooter, voci della gente, annunci in stazione e ambiente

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
- [ ] **Supporto Steam Deck e controller** (`controller-steam-deck`) — comandi · feature · bloccante · todo
  - TODO: Prossimo task: supporto Steam Deck e controller (richiesta del 28/12, nella prossima release)
  - Changelog: Supporto a Steam Deck e controller
- [ ] **Licenza, nome del gioco e presentazione** (`license-name-package`) — pubblicazione · feature · bloccante · todo
  - TODO: Licenza e donazioni (richiesta del 27/12) / Nuovo nome del gioco e aggiornamento della presentazione
  - Changelog: Licenza, nome definitivo e presentazione pronti per la pubblicazione
- [ ] **Ambiente develop pubblicato e strumenti di avvio** (`develop-preview-server`) — infrastruttura · feature · bloccante · todo
  - TODO: Infrastruttura / Comando unico per avviare tutto / Server Docker automatico
  - Changelog: Ambiente develop pubblicato, server Docker e avvio con un solo comando

## 0.8.0 — Preparazione storia `planned`

- [ ] **Viale Angelo Masini prima del Prologo** (`story-viale-masini`) — storia · feature · bloccante · todo
  - TODO: Viale Angelo Masini (richiesta del 27/12, prima del prologo)
  - Changelog: Sistemato viale Angelo Masini per l'arrivo della storia
- [ ] **Cartelli del sottopasso della stazione** (`story-station-signs`) — luoghi · fix · bloccante · todo
  - TODO: Cartelli del sottopasso della stazione (richiesta del 27/12, importantissimo, prima del prologo)
  - Changelog: Corretti i cartelli del sottopasso della stazione
- [ ] **Percorsi delle missioni a piedi e con i mezzi pubblici** (`story-mission-transit-routes`) — missioni · feature · bloccante · todo
  - TODO: Percorsi delle missioni: a piedi e con i mezzi pubblici (richiesta del 27/12)
  - Changelog: Le missioni mostrano anche il percorso con i mezzi pubblici
- [ ] **Personaggi, uffici e oggetti della storia** (`story-cast-props`) — storia · feature · bloccante · todo
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12)
  - Changelog: Aggiunti personaggi, ambienti e oggetti per la prima storia
- [ ] **Dialoghi e testi delle missioni (autore)** (`story-dialogues-author`) — storia · feature · bloccante · todo
  - TODO: Dialoghi della missione 1 / Prologo / Questline Pizza Mafia
  - Changelog: Dialoghi e testi della storia scritti dall'autore

## 0.9.0 — Release candidate `planned`

- [ ] **Feature freeze e stabilizzazione per la 1.0** (`release-candidate-freeze`) — rilascio · fix · bloccante · todo
  - TODO: Prossima versione 0.4.3 / verifica finale 1.0.0
  - Changelog: Versione 0.9.0: stabilizzazione in vista della 1.0
- [ ] **Beta pubblica per raccogliere segnalazioni** (`public-beta-playtest`) — rilascio · feature · bloccante · todo
  - TODO: Prossima versione 0.4.3 / verifica finale 1.0.0
  - Changelog: Aperta la beta pubblica per provare il gioco e raccogliere segnalazioni
- [ ] **Controllo automatico changelog senza spoiler** (`changelog-spoiler-check`) — rilascio · fix · bloccante · todo
  - TODO: Changelog senza spoiler delle missioni (richiesta del 27/12)
  - Changelog: Controllo automatico per evitare spoiler delle missioni nel changelog
- [ ] **Test completi e CI prima della release** (`tests-ci-release`) — infrastruttura · fix · bloccante · todo
  - TODO: Test automatici / Test automatici dei salvataggi nelle pull request (richiesta del 27/12)
  - Changelog: Test automatici completi in CI prima di ogni release
- [ ] **Licenza, crediti e sito HTTPS verificati** (`legal-credits-site-https`) — pubblicazione · fix · bloccante · todo
  - TODO: Licenza e donazioni / Crediti e documentazione / Pubblicazione online
  - Changelog: Licenza, crediti e sito HTTPS verificati per la pubblicazione

## 1.0.0 — Traguardo 1.0 `planned`

La questline Pizza Mafia in 1.0.0 esclude la missione 7 (polizia/questura): resta in post-1.0 per scelta dell'autore.

- [ ] **Verifica e rifinitura finale per la 1.0.0** (`release-1-0-gate`) — rilascio · fix · bloccante · todo
  - TODO: Prossima versione 0.4.3 / verifica finale 1.0.0
  - Changelog: Versione 1.0.0: prestazioni, stabilità e rifiniture finali
- [ ] **Prologo: arrivo alla stazione, casa in via Belmeloro e coinquilini** (`story-prologue`) — storia · feature · bloccante · todo
  - TODO: Prologo: arrivo alla stazione, casa in via Belmeloro e coinquilini (richiesta del 27/12, prima missione)
  - Changelog: Aggiunta la missione Prologo
- [ ] **Prima questline: Pizza Mafia** (`story-pizza-mafia`) — storia · feature · bloccante · todo
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12)
  - Changelog: Aggiunta la questline Pizza Mafia
  - Nota: Missione 7 (polizia/questura) esclusa dalla 1.0.0 per scelta dell'autore; resta in post-1.0.
- [ ] **Seconda missione: prima lezione in università** (`post-second-mission`) — storia · feature · bloccante · todo · spostata da post-1.0
  - TODO: Seconda missione: prima lezione in università (richiesta del 27/12, da scrivere)
  - Changelog: Seconda missione: prima lezione in università
  - Nota: Serve tra Prologo e Pizza Mafia per l'ordine della storia

## post-1.0 — Dopo la 1.0: con la community `planned`

Da fare con calma, quando ci sarà la community: non bloccano le release precedenti.

- [ ] **Personaggi e animazioni da asset online + procedurali** (`community-characters-animations`) — personaggi · feature · non bloccante · todo
  - TODO: Personaggi e animazioni da asset online + procedurali (richiesta del 29/12)
  - Changelog: Personaggi e animazioni più ricchi, anche con il contributo della comunità
- [ ] **Interni: qualità e varietà con asset online + procedurali** (`community-interiors`) — interni · feature · non bloccante · todo
  - TODO: Interni: qualità e varietà con asset online + procedurali (richiesta del 29/12)
  - Changelog: Più interni visitabili e rifiniti, anche con il contributo della comunità
- [ ] **Contributi della comunità open source** (`community-contributions`) — comunità · feature · non bloccante · todo
  - TODO: Contributi della comunità open source (richiesta del 29/12)
  - Changelog: Aperti i contributi della comunità per asset, animazioni e interni
- [ ] **Polizia, questura e missione 7 di Pizza Mafia** (`post-police-questura`) — storia · feature · non bloccante · todo
  - TODO: Polizia (richiesta del 27/12)
  - Changelog: Polizia, questura e missione 7 di Pizza Mafia
  - Nota: Esclusa dalla 1.0.0 per scelta dell'autore (la 1.0.0 è la prima beta senza missione 7).
- [ ] **Altre questline secondarie** (`post-other-questlines`) — storia · feature · non bloccante · todo
  - TODO: La fidanzata / Elezioni comunali / Coinquilini: messaggi per la spesa / Subquest dei goliardi
  - Changelog: Altre questline secondarie
- [ ] **Launcher desktop Electron** (`post-electron-launcher`) — pubblicazione · feature · non bloccante · todo
  - TODO: Launcher Electron e compatibilità browser — prima release pubblica
  - Changelog: Launcher desktop Electron
