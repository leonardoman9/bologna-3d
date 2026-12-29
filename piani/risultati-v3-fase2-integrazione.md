# Distruttibilità V3, fase 2: integrazione (29/12, chiusa alle 18:00)

Base `7c111e40a78ad55ac0e46c703bcd62f2ec8e1173`. Ramo `fix/distr-v3-final`, copia `/private/tmp/bologna-work/quality-v3-final`, HEAD `d6c97b5`. Nessun push, PR o merge remoto. Stage, 8150 e copie donatrici non toccati. Server 8151 = integrazione (fermato quello della fase 1, PID 46418).

## Commit
- b5308dd incarico 3 (da 5ad3ac0), aac8b6c incarico 4 (da 0b1df86)
- 73c5465 patch v3-5-hook; 4fb917d incarico 5; 757c2f6 crateri
- 7fd1340 patch v3-3-hook e v3-crateri-bazooka
- a2bf318 segni leggeri ripubblicati dopo ricarica cella e LOD
- 907cea2 TODO e CHANGELOG-next
- d6c97b5 quattro correzioni trovate in Chrome (sotto)

Nessun conflitto. `git diff --check` segnala solo lo spazio in coda dentro il file `piani/v3-5-hook.patch`. File toccati: `git diff --stat 7c111e4 HEAD`.

## Difetti trovati in integrazione e corretti
1. Danno sotto soglia perso a ricarica cella/LOD (`lib/breach-geometry.js`).
2. `fx.smoke` chiamato senza oggetto: ogni razzo su muro lanciava TypeError (`layers/breach.js`, 2 punti; già in fase 1).
3. `wakeAbove` rientrante: TypeError in `lib/lying.js` e corpi senza rigid body; ora accodato al frame dopo.
4. `Loose.wake` su un corpo in volo (da `wakeAt`, già in V2): slot fisico corrotto, layer `fire` spento dopo 6 errori.

## Test
- Serie offline completa (55 suite) verde sul commit 7fd1340, prima delle correzioni 1-4. Peggiori: piani 6,9 s, session-v3 6,6 s, debris-layer-100 6,6 s, shared 6,5 s.
- Dopo le correzioni 2-4 rilanciate e verdi: debris-v3 (12/12), debris-v2, debris-layer-100, breach-debris, support, walk, jump, session-v3, destr-e2e, drive-v3 (9/9), piani.
- Chrome headless: 4 scenari razzo, tre giri di stress in 6 zone senza errori in console (l'ultimo stato del codice).
- Falliti, non confrontati con la base: `tavoli` (18 persone sedute fuori posto), `traffico` (un'inversione non completata). `test/run.mjs` NON eseguito.

## Problemi aperti
- **Blocco intermittente**: in due prove Chrome il renderer è rimasto oltre 100% di CPU senza rispondere (una a metà stress, zona -975,-355; una prima della fine della prima zona, forse al caricamento). Causa non trovata, non confrontato con la base. 5 avvii successivi ok (38-56 s, macchina carica).
- **Crateri**: in Chrome `craters.list` resta vuoto in tutti gli scenari, anche quello su strada. I test Node passano. Da controllare a mano.
- Estetica, flickering, colori e fps non verificati. Nello scenario "muro" le aperture risultano nello store ma negli scatti non si vede un foro.
- La 8150 non è più la V2 639c902: lo stage è sul ramo `test/distr-v3-phase1` (7c111e4) dalle 16:20.
