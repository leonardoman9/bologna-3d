# Seconda sessione DeepSeek — stato della candidata `feat/distr-quality`

Base `88094aa` (`feat/distr-all`). Candidata servita su `http://127.0.0.1:8151/`
(worktree `/private/tmp/bologna-work/quality-all`). La 8150 è stata chiusa su richiesta.
Nessun merge su `develop`, come richiesto.

## Lavoro svolto

I sottogeneri A–E hanno lasciato modifiche parziali non committate quando i sottogeneri si sono
interrotti per credito insufficiente; F aveva committato la diagnosi (`5eb46b7`) e modifiche WIP.
Il coordinatore ha ripreso tutto il lavoro: commit WIP per ramo, merge pulito nell'ordine
F → A → B → C → D → E in `feat/distr-quality`, correzioni d'integrazione, test mancanti e
collaudo browser/offline.

### Diagnosi doppia distruttibilità (`piani/diag-doppia-distruttibilita.md`)

Primo punto di divergenza: la scelta del bersaglio. L'auto usava `registeredWallAt()` per
prossimità e, se falliva, apriva il ramo legacy (`new Wall` + `breach-room.js` + `legacyBreach`),
mentre il razzo usava l'id stabile dello store; inoltre la superficie condivisa A/B perdeva la
seconda faccia nella stessa mesh e la planimetria veniva generata solo per il primo proprietario.
Correzioni: id stabile dal collisore (con cache muro→superficie), registrazione dal vero edificio
proprietario, niente `Wall`/stanze legacy per edifici del modello comune, entrambe le facce della
parete condivisa nel journal, stanze/piani generati per tutti i proprietari, proiezione aperture
attraverso offset reali, filtro del bersaglio diretto separato dagli occlusori secondari,
porte C (E/touch) e appoggi D collegati, mend unico.

### Blocchi

- **A** (`lib/breach-store.js`, `lib/breach-hit.js`, `lib/weapon-bazooka.js`, `lib/breach-wall.js`):
  `dir` normalizzata in `makeDamageEvent` e propagata; campo di danno multiscala deterministico;
  contorni organici poligonali; `frontPolygon`/`backPolygon`; allungamento direzionale ≤2,5×
  (peso corretto a `1/√stretch` perché 60° non rimpicciolisca rispetto a 0°); `store.onChange`;
  rumore deterministico anche in `Wall.blow/punch/crack`.
- **B** (`lib/breach-geometry.js`, facciate/Calzolari/Goito): sanificazione poligoni, triangolazione
  con fori/isole via `THREE.ShapeUtils.triangulateShape` con verifica d'area e rollback, taglio
  delle facce superstiti, nucleo di frattura nel volume del muro, `frontPolygon`/`backPolygon`,
  attachment con supporti normalizzati, registro/superfici stabili, ripristino byte-identico.
- **C** (`lib/breach-spaces.js`, `breach-space-rooms.js`, `breach-room.js`, `geo.js`): planimetria
  deterministica canonicalizzata, grafo stanze/porte, proiezione aperture sui muri partner
  (offset tollerati anche dopo quantizzazione cm, fino a 55 cm), porte visibili telaio/anta/
  maniglia e stato, distruzione persistente, collisioni/gruppi derivati, movimento a ingombro
  completo con `penetrates/pushOut/unstick/reachableBody` e ripristino ultima posizione valida.
- **D** (`lib/debris-pieces.js`, `indoor.js`, `physics.js`, `props-physics.js`, `shatter.js`):
  detriti a tre livelli dalla posizione reale (evento/apertura/fragment), `Debris` condiviso,
  `SupportGraph` con verifica geometria residua, rimozione collisori morti, risveglio corpi,
  caduta al piano inferiore, restore senza duplicati.
- **E** (`lib/craters.js`): campo di profondità locale cumulativo 12,5 cm, fusione di crateri
  sovrapposti, bordo irregolare/terreno espulso, animazione 0,30 s dalla deformazione corrente,
  maschera atlante condivisa fra terreno/segnaletica/depth con un solo punto di `discard`,
  max 24 aree con riuso slot.
- **F** (`layers/breach.js`, `fire.js`, `mend.js`, `driving.js`, `vehicle-hit.js`):
  unificazione impatti auto/razzo, collisore stabile, stanze proprietari condivisi, detriti
  dai contorni, filtri bersaglio diretto/secondari, porte e appoggi, mend atomico.

### Correzioni d'integrazione del coordinatore

- `addFacePersistent` conserva intervalli distinti sulla stessa mesh (parete A/B) ma coalesce
  le ri-registrazioni senza range.
- `updateFaceRange` aggiorna solo la faccia proprietaria del triangolo.
- `ensureSharedOwnerRooms`: stanze solo per i proprietari non primari e per il piano corretto
  dell'apertura (eliminata la stanza extra a piano 0 di E10).
- `ensureDoor` usa il record vivo `spaces.doorState` (prima `plan.doors` non aveva `a/b/y0/y1`
  e nessuna porta visibile veniva creata); root `breach-doors` rimossa quando vuota (E13).
- `isPartner`: tolleranza +3 cm per la quantizzazione cm degli id/estremità a offset 55 cm.
- `damageShape` obliquo: peso `1/√stretch`.
- `resetSettings` rimuove le chiavi density/traffic ai valori predefiniti.
- `test/run.mjs`: lo scenario crateri cerca un punto davvero piano (`geo.floor`), lo scenario
  livelli separati tiene il giocatore a 12 m dallo scoppio (prima veniva atterrato e lasciava
  `ctx.driver` attivo nello scenario successivo).
- `layers/fire.js`: il loop delle persone nello scoppio ora rispetta `p.deep` (una persona
  portata sotto terra non viene più colpita da uno scoppio in strada, anche se `p.fl` non è
  ancora valorizzato perché `carriedTo` salta l'update normale).

## Test offline (candidata `feat/distr-quality`)

Tutti verdi (eseguiti su `feat/distr-quality` alla fine dell'integrazione):
`breach-cut`, `breach-shape`, `breach-shared`, `breach-vertical`, `breach-jump`, `breach-defer`,
`breach-integration`, `breach-support`, `breach-debris`, `breach-render`, `breach-walk`,
`breach-cross-source`, `plan-registry`, `plan-panels`, `plan-slabs`, `plan-integration`,
`plan-runtime`, `plan-store-runtime`, `plan-stream-mend`, `craters`, `explosion-trace`,
`portici-ciechi`, `destr-e2e`, `shatter-index`, `piani`, `tower-recut`.

Nuovi test bloccanti: `test/breach-cross-source.mjs` (matrice auto/razzo, stesso varco, porta,
soffitto, streaming/mend, muri condivisi kind 0/2 a offset 0/25/55 cm), `test/breach-shape.mjs`,
`test/breach-render.mjs`, `test/breach-walk.mjs`.

## Browser

- `node test/run.mjs` sulla candidata: **tutto a posto** (tutte le prove browser verdi, inclusi
  i controlli aggiunti in 88094aa per crateri, livelli separati, salto dopo i razzi, impostazioni).
- Collaudo visivo: `test/destr-visual.mjs` + `test/destr-scenarios.js`; acquisizioni e pagina
  HTML in `/private/tmp/bologna-work/reports/distr-visual/index.html` (69 PNG 1440×900, tre
  versioni: originale `a4726df` su 8017, prima integrazione `88094aa` su server temporaneo,
  candidata `feat/distr-quality` su 8151; scenari `muro-0`, `muro-60`, `muro-cumulativo`,
  `crateri` con scatti prima / 100 ms / 300 ms / 1 s / 5 s e vista laterale). Le immagini non
  sono versionate (110 MB); il manifest registra coordinate, bersaglio e condizioni identiche.
  Le valutazioni 0–5 non sono inventate: restano a Codex e Leonardo.
- Non verificati / limiti dichiarati: Firefox/Zen e touch non disponibili in questa sessione;
  `tools/perf.mjs` non misurato; scenari QA completi (Via Brenta 3, Via Calzolari, Via Goito,
  portici, interni, solai, piani alti, 20 razzi, 100 impatti consecutivi) non tutti automatizzati
  in browser; coperti dalla suite Node dove possibile.

## Difetti residui noti

- I frammenti grossi del mondo stradale (`Pieces`) non conoscono i solai interni di C/store;
  i props indoor e `SmallDebris` sì.
- Il grafo appoggi aggancia un attachment di B registrato dopo l'ultimo danno al danno successivo.
- Alcuni blocchi `solid()` esistenti non passano il tag di supporto e restano fissi.
- Prestazioni browser dei detriti non misurate; verificare budget `CONTRACT.md` a qualità 2 con
  `tools/perf.mjs`.
- Il cambio di peso direzionale rende i fori obliqui più larghi del frontale (rapporto 30°/60°
  verificato in `breach-shape`), da confermare visivamente con Leonardo.
