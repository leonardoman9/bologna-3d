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

## Analisi dei difetti segnalati da Leonardo in partita reale (29/12, seconda tornata)

Sintesi delle analisi dei sottogeneri (solo lettura) sui difetti riscontrati giocando la
candidata. La versione pubblicata `a4726df` su 8017 resta il riferimento buono.

### 1. Crateri: solo contorni, pavimento ancora disegnato — CORRETTO
`lib/craters.js` scriveva `1` nella maschera `DataTexture` `RedFormat`/`UnsignedByteType`
(`c.mask[k] = 1`, `g.mask[k] = 1`): in GPU il byte `1` viene letto come `1/255 < 0.5`, quindi
`texelFetch(tCrater, at, 0).r > .5` non faceva mai `discard`. Il piano stradale restava
disegnato sopra la ciotola; `geo.floor/vfloor/floorFor` funzionavano (per questo si scendeva
nella buca). Corretto in `057c257` (byte `0/255`), test `craters.mjs` aggiornato per verificare
byte 0/255 e lettura normalizzata.

### 2. Auto che non rompe e molti edifici intatti col bazooka
Cause concorrenti:
- **Superfici con `faces: []`** create da `ensureWallSurface` (`layers/breach.js`): il commit
  produce solo nucleo/contorno e apre la collisione, ma nessuna faccia viene tagliata; la
  facciata originale resta disegnata. Succede quando una faccia non è stata registrata (tile
  non pronto/solo box far, muri `gf.i`, custom, celle fine droppate) o quando il record `far`
  aveva id diverso da `facade` (`surfaceId` include il ruolo). `lib/weapon-bazooka.js` imposta
  `opened = true` anche quando `breach.hit()` non ha tagliato nulla, saltando
  `breakthrough()/shatter()`.
- **Altezza con terreno aggiunto**: `layers/breach.js:hit()` usava
  `hy = height(x,z) + up`; le superfici/store sono in metri locali piatti: su strade in quota
  `resolveColliderSurface` fallisce (fuori `y0..y1`) e `applyGridDamage` salta le celle.
- **Nessun feedback sotto soglia**: urti 15–35 km/h (`p = massa*velocità` sotto `GONE≈26000`)
  producono solo celle HALF/dmg senza alcuna resa visiva (niente ammaccatura, crepe, polvere,
  suono) perché `rebuild` taglia solo aperture `gone===2`; il ramo store non emette dust/audio.
- **`covers` incoerente**: il ramo store non lo applica, il ramo legacy lo applica (auto solo
  `house/plain`, non landmark/portici/palazzi/kind 2); molti casi finiscono in `return`
  silenzioso (`breach.js:961`).
- **Blast radiale**: `layers/fire.js` testava `spaceBlocked(spaces, …)` fino al punto sul muro
  candidato, quindi il muro stesso bloccava il proprio danno radiale; i muri secondari nel
  raggio non si aprivano. Corretto in `layers/fire.js` con `blockedBefore()` (segmento
  accorciato prima del volume del candidato) e test `explosion-trace` E8 aggiornato.
- **Correzioni parziali già applicate (non ancora collaudate in partita)**: `role:'far'` →
  `role:'facade'` nella registrazione del far paint (`layers/buildings.js`) così shell/fine/
  far condividono lo stesso record di superficie; `hy = up` locale nel ramo store di
  `layers/breach.js:hit()`; `blockedBefore` in `layers/fire.js`.

### 3. Buco con texture residua e “muro trasparente”
Il bordo/nucleo viene creato da `buildCore` anche se non ci sono facce da tagliare; la
facciata originale (mesh shell/fine/far) resta visibile dentro il foro (esattamente il caso
“contorno + texture che resta”). Inoltre `ctx.facade` è `FrontSide`; il lato interno esiste
solo se c’è la mesh stanza di C, quindi fuori da stanze/piani generati si vede il retro
trasparente. `surfacesFromRecords` include tra le facce del muro anche triangoli complanari di
infissi/davanzali/persiane che sono anche attachment: possono restare residui. (Analisi
dettagliata del sottogenergente texture in arrivo.)

### 4. Porta E e interni che dopo un po’ non si rompono
Da completare con l’analisi dedicata; cause probabili già emerse: il test CS5 invoca
`ctx.actions` direttamente senza passare da `layers/controls.js`/`carry.key`/`findAction`;
nessun test simula streaming/ricarica celle, code `workQueue(2ms)`, commit falliti silenziosi
(`store.stats.failed`) o `mendFar` reale.

### 5. Detriti sospesi e impossibilità di attraversare i varchi
- **Detriti**: `Pieces.add` crea i corpi sul piano del muro (spesso dentro il collisore
  Rapier spesso 0.12 m): appena rallentano, `World.sleep/rest` li fissa a mezz’aria.
  `Pool.step` inoltre dorme i corpi oltre `life=14s` anche in volo; nessun `wakeAt` quando si
  apre un varco/solaio sotto detriti già fissi.
- **Collisioni**: `solidIntervals` genera 300–500 box per apertura, molti sliver attorno a
  `y≈0` (`y0=-0.01..y1=0.004`); il giocatore chiama `geo.move` senza `y` (quota 0) e `spans`
  tratta ogni sliver come muro pieno → il varco risulta bloccato a denti alternati. In più
  `World.wall` di Rapier ignora `q.y0/q.y1` costruendo tutti i muri da 0 a `building.h`, e
  `geo.inBuilding` può bloccare se la stanza non viene generata.
- Correzioni proposte: `solidIntervals` a bande/campioni con merge e scarto sliver <0.08 m,
  fondo agganciato a `surface.y0` se l’apertura tocca terra; `World.wall` con y reali;
  `Pieces.add` spostato fuori dal volume muro + sleep solo se calmo; `wakeAt` su danno;
  solai C/store anche per `Pieces`; passare `y` reale a `geo.move/free` del giocatore;
  hole predicate che copra anche lo spessore del muro.

### 6. Perché i test erano verdi
Fixture sintetiche (1–2 case, `geo.height=()=>0`, mesh quad, facce già registrate, nessuno
streaming/LOD far/fine/detail, nessun `controls.js`/Rapier reale, `fire.blast` stub,
`spaces.blocked: () => false`, test shader solo su stringhe). Servono test su tile reali
(`data/t`), fisica/streaming reali e test browser con pixel/raycast/eventi tastiera veri.

### 7. Analisi dedicata texture residua / muro trasparente (completata)
- `lib/breach-geometry.js` crea sempre `stagedCore` (bordo scuro) se c'è un'apertura `through`,
  anche quando `clipped === 0` (nessuna faccia tagliata): da qui il contorno sopra la facciata
  intatta. Manca una guardia: niente core/commit se non si è tagliata almeno una faccia.
- Non vengono mai registrati: muri interni dei portici `gf.i` (collisori `kind 3` in
  `lib/geo.js`, mesh in `fine`/portico, `measureFaceGroups` scarta offset >1.25 m); fronti
  artigianali del Quadrilatero/Moline e locali walk-in (`quadrilatero.js`,
  `moline.js`, `quadrilatero-locali*`, `luoghi-kit.js`) con materiali propri e vetri
  trasparenti; le loro skin frontali a +0.035…+0.115 m vengono filtrate da
  `surfacesFromRecords`. I loro `strip()` rimuovono cerchi interi e non coprono i locali.
- Le mesh stanza di C (`breach-space-rooms.js` `wallsMesh`) vengono tagliate con `edgeHoles`
  solo se trovano una superficie parallela entro 0.28 m; con linee store sfalsate (0.34 m)
  restano piene e, essendo `insideMaterial` DoubleSide, si vedono dentro il foro.
- I vetri trasparenti dei fronti/locali non sono registrati né tagliati; `ctx.facade` è
  FrontSide quindi senza stanza/retro si vede il muro trasparente.
- `panes.js` usa decal trasparenti che restano se il vetro non è registrato.

Correzioni proposte: guardia `clipped===0` in `rebuild`; registrare `gf.i` e fronti
artigianali/vetri (nuovo `registerFront` o `surfacesFromRecords` con skin fino a ~0.15 m e
facce transparent); registrare/tagliare `room.wallsMesh` sullo stesso record; allineare
`edgeHoles` con tolleranza spessore e proiezione linea; popolare `grid.glass` dai dati
`aInfo`; test su tile reale + raycast/pixel browser.

### 8. Analisi dedicata porta E e interni che smettono di rompersi (completata)
- Porta E: `spaces.doorAt` accetta porte di stanze non costruite/non visibili (controlla solo
  distanza 2D e y generico); `openPlanDoor` ignora il booleano di `spaces.openDoor`; lo spazio
  oltre una porta non viene mai costruito da `spaceRooms` (le stanze nascono solo dalle
  aperture da danno), quindi `geo.inBuilding`/hole predicate fermano il passaggio sulla soglia;
  la quota usa `P.floor+P.lift` mentre le porte sono in y locale. Inoltre `breach-hit.js`
  ignora `doorPassable` (i razzi attraversano porte chiuse), `controls.js` chiama `carry.key`
  prima di `acts` (E mangiato con oggetto in mano) e `restore` non ricrea le porte distrutte.
- Interni che smettono: `splitCluster` cambia id delle superfici lasciando `spaces`/
  `spaceRooms` su id vecchi; `spaces.ensure` salta `activatePlanCollision` quando il primo
  colpo è su un solaio (`state.released`); `fire.js` auto-blocco del candidato (corretto con
  `blockedBefore`, da verificare dal vivo); commit staged che falliscono silenziosamente in
  `geometry.rebuild` (area/triangolazione su mesh reali) e vengono scartati senza pubblicare né
  feedback; `MAX_ROOMS` non applicato (contatore mai incrementato) con crescita di piani/
  stanze/predicate e coda `workQueue` FIFO che può affamare i rebuild; invalidazione colonne
  senza reactivate può spegnere record dell'edificio nel raggio.

### Sintesi finale per il passaggio a GPT/Claude
Ordine consigliato di correzione (dopo aver mantenuto 8017 come versione buona):
1. Registrazione facce: unificare `far/facade` (già fatto in `30e4ef2`), registrare `gf.i` e
   fronti artigianali/vetri; guardia `clipped===0` in `breach-geometry.js`; allineare
   `edgeHoles`/stanze; includere facce `transparent` tagliabili.
2. Collisioni: `solidIntervals` senza sliver (bande, merge, scarto <0.08 m, fondo a `y0` se
   tocca terra), `World.wall` con y reali, `geo.move/free` del giocatore con y reale, hole
   predicate attraverso lo spessore.
3. Danno/feedback: commit staged non silenziosi (fallback/rollback osservabile), `covers`
   coerente, altezza locale (fatto in `30e4ef2`), effetti per danno parziale (auto a bassa
   velocità), `fire.js` `blockedBefore` verificato dal vivo.
4. Porte/stanze: costruire anche le stanze adiacenti alle porte, `doorAt` solo su stanze/mesh
   visibili e occlusione, propagare openDoor, `doorPassable` nel trace, reset porte a restore.
5. Detriti: spawn fuori dal volume muro, niente sleep in volo, `wakeAt` su danno, solai
   C/store anche per `Pieces`, world walls con y reali.
6. Limiti/code: applicare `MAX_ROOMS`, gestire cambio id `splitCluster`, ruotare code rebuild,
   riattivazione collisioni dopo mend anche quando il primo colpo è su solaio.
7. Test: tile reali `data/t`, multi-faccia, `gf`/Quadrilatero, crash con `geo.height!=0`,
   `fire.blast` reale con `spaces`, porte con input/keydown e attraversamento, stream/mend
   ciclico, fisica Rapier con muri, pixel/raycast browser nel foro.

### 9. Correzioni applicate dopo le analisi (commit `8f018f5`)
- Registrazione delle pareti interne dei portici (`gf.i`) nel mesh `fine` come superfici del vero
  edificio (`layers/buildings.js`, `surfacesFromRecords` con `buildingRef`/`ownerOf` espliciti).
- `breach-geometry.js`: il core/contorno non viene più creato se non è stata tagliata almeno una
  faccia (`clipped > 0`).
- `solidIntervals`: aperture che toccano terra estese fino alla base, scarto degli sliver <0.08 m;
  niente più denti a `y≈0` che bloccano il passaggio.
- Movimento giocatore: `geo.move`/`walkStep`/`free` alla quota del corpo (`lift+.4`) in
  `layers/controls.js`, `lib/treads.js`, `layers/fire.js`.
- `lib/physics.js`: `World.wall` usa `y0/y1` reali e salta i collisori troppo sottili; nessun
  `sleep` forzato in volo per età.
- Detriti delle aperture generati fuori dal volume del muro (`layers/breach.js`).
- Porte: `planDoorAt` considera solo porte di stanze costruite/visibili; nasconde il prompt con
  oggetti in mano; `openPlanDoor` propaga l'esito e `ensureDoorRooms` costruisce la stanza oltre
  la soglia; `breach-hit` tratta le porte chiuse come solide.
- `spaces.ensure` riattiva le collisioni del piano anche quando il primo colpo è su un solaio.
- Blast radiale senza auto-occlusione (`blockedBefore` in `layers/fire.js`).
Resta per il passaggio a Claude: contenuto/arredamento delle stanze oltre le porte, fronti
artigianali del Quadrilatero/Moline/locali e vetri trasparenti, glitch grafici residui, e la
suite di test su tile reali/browser descritta sopra. Tutti i test offline sono verdi dopo
`8f018f5`; la candidata è su 8151, l'originale `a4726df` resta intatto su 8017.
