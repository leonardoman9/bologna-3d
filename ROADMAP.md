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

## 1.0.0 — Traguardo 1.0 `planned`

- [ ] **Verifica e rifinitura finale per la 1.0.0** (`release-1-0-gate`) — rilascio · fix · bloccante · todo
  - TODO: Prossima versione 0.4.3 / verifica finale 1.0.0
  - Changelog: Versione 1.0.0: prestazioni, stabilità e rifiniture finali
- [ ] **Prologo: arrivo alla stazione, casa in via Belmeloro e coinquilini** (`story-prologue`) — storia · feature · bloccante · todo
  - TODO: Prologo: arrivo alla stazione, casa in via Belmeloro e coinquilini (richiesta del 27/12, prima missione)
  - Changelog: Aggiunta la missione Prologo
- [ ] **Prima questline: Pizza Mafia** (`story-pizza-mafia`) — storia · feature · bloccante · todo
  - TODO: Questline Pizza Mafia: cosa manca (richiesta del 27/12)
  - Changelog: Aggiunta la questline Pizza Mafia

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
