# Seconda sessione distruttibilità — brief operativo comune

Base: `88094aa` (`feat/distr-all`). Candidata: `feat/distr-quality`.
Riferimenti: `piani/distr-riferimenti.md` (leggere prima di implementare), `AGENTS.md`,
`CONTRACT.md`, `TODO.md` (voce «Distruttibilità unificata»).

## Regole comuni

- Un solo browser di prova alla volta. Porta 8150 = confronto (non toccare), 8151 = candidata.
- Non fare merge su `develop`. Non toccare `develop` né la 8150. Lavorare solo nella propria
  worktree/branch; commit piccoli in inglese, uno per blocco logico.
- Niente dipendenze nuove, niente CDN, niente `scene.traverse` per breach, niente scansioni
  globali, niente allocazioni per frame, niente nuovi `discard`, `frustumCulled=false` o luci
  con ombre. Rispettare `CONTRACT.md` a qualità 2 (1,5 ms CPU/layer, 60 draw call/layer,
  250.000 triangoli/layer, nessun picco nuovo > 25 ms).
- `lib/breach-store.js` resta l'unica autorità: mesh, collisioni, stanze, porte, appoggi,
  journal/mend/streaming derivano dallo stesso registro. Un solo commit per impatto e superficie.
- Conservare ×1,8 (una volta), streaming, torri, colonne (`ctx.breakables.hit()`), missioni,
  modalità, salvataggi, portici.
- Test Node offline dentro la propria worktree e aggiornare i test esistenti. Non dichiarare
  fatto ciò che non è stato eseguito. Riportare test passati/falliti e commit hash.

## Modello dati comune (interfacce da rispettare)

1. **Evento di danno** (`makeDamageEvent` in `lib/breach-hit.js`, consumato da `store.commit`):
   - campi attuali: `{ id, source, hit: { id, kind, t, x, y, z, nx, ny, nz, owner }, power, radius, blast }`
   - A aggiunge `dir: { x, y, z }` normalizzato (direzione del proiettile/incidente) e lo propaga
     in `makeDamageEvent`; `store.commit` lo conserva in `damage.events[]` e lo passa a
     `applyDamage`/`applyGridDamage`.
   - `hit` porta sempre l'identificativo stabile della superficie (`surfaceId`/`hit.id` = record id).
2. **Aperture** (`damage.openings[]`, in coordinate locali del muro `(u, y)` o mondo `(x, z)`
   per i solai):
   - mantenere `polygon` (compatibilità);
   - aggiungere `frontPolygon` e `backPolygon` per aperture con spessore (contorni di ingresso e
     uscita, sfalsati secondo `dir`, inclinazione e `thickness`); per i solai `frontPolygon` =
     `backPolygon` = `polygon`;
   - campi invariati: `id`, `surfaceId`, `through`; opzionali `door`, `projectedFrom`, `slabId`.
   - A produce i contorni (marching squares sul campo `dmg` + rumore deterministico); B li usa
     per triangolazione/estrusione; C li usa per il passaggio; il trace di `lib/breach-hit.js`
     usa `polygon` (o l'unione front/back) per far passare i raggi.
3. **Superfici e collisioni**:
   - ogni collisore di automobili/muri deve risolversi in un record `store` con id stabile
     (`surfaceId`), mai per prossimità quando esiste il record.
   - Un muro non registrato di un edificio proprietario viene registrato dal vero edificio prima
     del danno; per edifici gestiti dal modello comune non si crea una `Wall` legacy né stanze
     legacy concorrenti.
   - `store.register`, `store.commit`, `store.restore`, `store.mend`, `store.invalidate`,
     `store.near`, `store.get`, `store.damage`, `store.flush`, `store.update` restano l'API.
   - A può aggiungere `store.onChange(fn)` (lista di listener) invocato dopo publish di un commit
     e dopo `restore`, con `{ type: 'commit'|'restore', ids, results }`; C/D/F lo usano per
     porte e appoggi. Non cambiare le firme esistenti.
4. **Spazi** (`lib/breach-spaces.js`, C): `ensure(surface, hit)`, `sync(ids)`, `openingsFor(id)`,
   `blocked(x0,y0,z0,x1,y1,z1)`, `onSurfaceChange(fn)`, `onSlabChange(fn)`.
   Planimetria deterministica dal footprint reale, indipendente dall'ordine degli impatti;
   muri condivisi A/B con offset 0/25/55 cm e kind 0/2; solaio condiviso soffitto/pavimento.
5. **Geometria** (`lib/breach-geometry.js`, B): `rebuild(surface, damage)` (iteratore o risultato
   con `commit`/`discard`), `restore(surface)`, `register(...)`, `surfaces`, `attachments`.
   Le facce superstiti e il core di frattura stanno nel volume originale del muro; gli elementi
   sostenuti (balconi, parapetti, infissi, serrande) hanno un riferimento all'appoggio e vengono
   consegnati a D quando l'appoggio sparisce.
6. **Appoggi** (`lib/indoor.js`, `lib/props-physics.js`, D): grafo locale
   superficie/solaio → oggetto; dopo ogni commit/restore nell'area interessata ricalcolare il
   sostegno, togliere i collisori morti, trasformare i fissi in dinamici e risvegliare i corpi;
   nessun corpo duplicato dopo mend/streaming.
7. **Crateri** (`lib/craters.js`, E): campo di profondità locale cumulativo, fusione aree
   sovrapposte, bordi irregolari, espulsione materiale, animazione 0,30 s dalla deformazione
   corrente, max 24 aree, nessun effetto su solai/ponti/sotterranei.
8. **Collegamenti runtime** (F): `layers/breach.js`, `layers/fire.js`, `layers/mend.js`,
   `lib/driving.js`, `lib/vehicle-hit.js`, `lib/breakable.js`; porte di C (`E`/touch), appoggi D,
   esplosioni con bersaglio diretto separato dai secondari occlusi, `ctx.breakables.hit()`.

## Worktree e proprietari

| Agente | Worktree | Branch | File di proprietà |
|---|---|---|---|
| F | `/private/tmp/bologna-work/quality-F` | `feat/distr-qualityF` | `layers/breach.js`, `layers/fire.js`, `layers/mend.js`, `lib/breakable.js`, `lib/driving.js`, `lib/vehicle-hit.js`, `test/destr-e2e.mjs`, `test/breach-integration.mjs`, nuovo `test/breach-cross-source.mjs` |
| A | `/private/tmp/bologna-work/quality-A` | `feat/distr-qualityA` | `lib/breach-store.js`, `lib/breach-hit.js`, `lib/weapon-bazooka.js`, `lib/breach-wall.js`, `test/breach-cut.mjs`, `test/explosion-trace.mjs`, nuovo `test/breach-shape.mjs` |
| B | `/private/tmp/bologna-work/quality-B` | `feat/distr-qualityB` | `lib/breach-geometry.js`, `layers/buildings.js`, `lib/facade.js`, `lib/panes.js`, `lib/openings.js`, `layers/calzolari.js`, `lib/calzolari-model.js`, `lib/calzolari-street.js`, `test/plan-registry.mjs`, `test/plan-panels.mjs`, `test/portici-ciechi.mjs`, nuovo `test/breach-render.mjs` |
| C | `/private/tmp/bologna-work/quality-C` | `feat/distr-qualityC` | `lib/breach-spaces.js`, `lib/breach-space-rooms.js`, `lib/breach-room.js`, `lib/geo.js`, `lib/parkour.js`, `layers/controls.js`, `test/breach-vertical.mjs`, `test/breach-shared.mjs`, `test/breach-jump.mjs`, `test/plan-slabs.mjs`, nuovo `test/breach-walk.mjs` |
| D | `/private/tmp/bologna-work/quality-D` | `feat/distr-qualityD` | `lib/debris-pieces.js`, `lib/indoor.js`, `lib/physics.js`, `lib/props-physics.js`, `layers/physics.js`, `lib/shatter.js`, `test/shatter-index.mjs`, nuovi `test/breach-support.mjs`, `test/breach-debris.mjs` |
| E | `/private/tmp/bologna-work/quality-E` | `feat/distr-qualityE` | `lib/craters.js`, `layers/weapons.js`, `lib/terrain.js`, `test/craters.mjs` |
| QA | `/private/tmp/bologna-work/quality-QA` | `feat/distr-qualityQA` | `test/destr-visual.mjs`, `test/destr-scenarios.js` (nuovi; non modifica il codice di gioco) |
| integrazione | `/private/tmp/bologna-work/quality-all` | `feat/distr-quality` | merge/cherry-pick dei blocchi, `piani/`, documentazione |

Se serve toccare un file di un altro proprietario, fermarsi e chiederlo al coordinatore
(non modificarlo nella propria worktree). I test esistenti sono la specifica minima: non
indebolirli; aggiungere casi, non toglierli.

## Ordine

1. F: diagnosi doppia distruttibilità + interfacce + `test/breach-cross-source.mjs`; QA: base visiva.
2. A–E in parallelo sulle proprie worktree.
3. F integra A → B → C → D → E, collegamenti finali; ogni blocco con commit separati.
4. QA collaudo finale e confronto con `a4726df`, `88094aa`, `feat/distr-quality`.
5. Candidata su 8151; nessun merge su develop prima della prova di Leonardo.
