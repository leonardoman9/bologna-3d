# Diagnosi — doppia distruttibilità (auto vs razzo)

Base: `88094aa` (`feat/distr-all`). Worktree `quality-F` (`feat/distr-qualityF`).
Metodo: fixture Node con i moduli veri (`damageStore`, `createGeometry`, `createSpaces`,
`traceDamage`, `createBazooka`, `layers/buildings`, `layers/breach`, `layers/mend`), due edifici
adiacenti A (0..5, 0..8) e B (5..10, 0..8) con mesh unica di tile (come fa `layers/buildings.js`).
Browser non eseguito in questa fase (una sola finestra di prova è riservata al collaudo QA); il
comportamento è riprodotto con gli stessi moduli reali in Node.

## 1. Caso segnalato dall'utente (superfici registrate)

Sequenza: auto contro la facciata sud di A a (2, 0), velocità 22 m/s, massa 1800 kg; poi razzo
dall'interno di A contro il muro condiviso A/B (x = 5, z = 3, y = 1.6).

### Impatto 1 — auto contro la facciata di A

| Voce | Valore osservato |
|---|---|
| Edificio / collisore | A, muro geo `a=[0,0] b=[5,0] kind=0 building=A` |
| Superficie registro | `w:-160:facade:0,0:500,0` (owners `[buildingId(A)]`, `legacyBreach=false`) |
| `registeredWallAt(2, 0, 0.85, 0, -1)` | restituisce la superficie `w:-160:facade:0,0:500,0` |
| `new Wall` legacy | **no** (`ctx.breach.list.length === 0`) |
| `legacyBreach` | **no** (nessuna superficie con `legacyBreach=true`) |
| `store.commit` | id `crash-1`, source `wall`, power `39600`, radius `1`, blast `false`, `surfaceId` = id superficie; `applied:true, staged:true` |
| `store.damage(S)` prima → dopo publish | revisione `0 → 1`, `hits 0 → 1`, `total 0 → 39600`, `openings 0 → 1` (through) |
| Stanze generate | `spaceRooms.rooms` 0 → 1 (`<A>:f0:s1`), costruite dal piano C; nessuna stanza legacy |
| Collisioni | muro geo originale di A disattivato; gruppo derivato da `spaces.registerCollision`; `geo.surfaceGroups` cresce per l'id della superficie |

### Impatto 2 — razzo dall'interno di A contro il muro condiviso A/B

Partenza (4.0, 1.6, 3), direzione +x, bersaglio (5.6, 1.6, 3).

| Voce | Valore osservato |
|---|---|
| `weapon.probe` / `traceDamage` | hit `source='store'`, `surface=w:-160:facade:500,0:500,800` (owners `[A,B]`, kind=`house`), `x=4.79, y=1.6, z=3`; `structuralHit` non copia `id` (ma `hit.hit.id` è l'id stabile) |
| Superficie colpita | `w:-160:facade:500,0:500,800` (unica superficie condivisa A/B, owners `[A,B]`) |
| `new Wall` legacy | **no** (`list.length === 0`) |
| `legacyBreach` | **no** |
| `store.commit` | `applied:true, staged:true` su `surfaceId=w:-160:facade:500,0:500,800` |
| `store.damage(S)` prima → dopo publish | revisione `0 → 1`, `hits 0 → 1`, `total 0 → 280800` (156000 × 1.8), `openings 0 → 1` (through, 92 punti) |
| Stanze generate | solo di A: 3 stanze (`<A>:f0:s1`, `<A>:f0:s3`, `<A>:f1:s4`); **nessuna stanza/planimetria di B** (`spaceRooms.syncSurface → spacesForOpening` usa `spaces.buildingFor(surface)` = un solo edificio, `buildingRef` A) |
| Collisioni | `spaces.sync([id])` aggiorna il gruppo derivato: entrambi i muri geo originali (A est e B ovest) vengono sostituiti da intervalli solidi con il varco; `traceDamage(4.2,1.6,3 → 6,1.6,3)` passa (`false`) |
| **Mesh / aspetto** | **il muro resta visibile dall'interno di A**: `S.faces` contiene **1 sola faccia** (solo A est, `first=6,count=6`); la faccia di B ovest è stata scartata da `store.mergeInto → addFacePersistent` perché stessa mesh e stessa `faceKey` (`role|offset|material`). Il journal taglia solo i 2 triangoli di A; un raycast da (3.8,1.6,3) a (5.8,1.6,3) colpisce ancora la mesh a **[5, 1.6, 3] (1 hit)** → il lato B resta intatto e, essendo rivolto verso l'interno di A, si vede come muro integro |
| **Accesso a B** | `geo.move(4.2, 3, dx=1.8, 0, r=.32, y=1.2)` si ferma a **x=4.95** perché `geo.inBuilding(x,z)` vede ancora B (nessuna stanza/predicato `geo.holes` per B: `spaceRooms` ha generato solo stanze di A; B non ha piano/stanze) |

### Primo punto di divergenza auto vs razzo

1. **Scelta del bersaglio nel registro** — `layers/breach.js :: hit()`:
   - auto: `registeredWallAt(e.x, e.z, hy, e.nx, e.nz)` cerca per prossimità (`store.near(x,z,1.6)`) e
     scarta `legacyBreach`, `invalidated`, normali non parallele, altezze; non usa l'id stabile del
     collisore (`e.wall.surfaceId` per i muri derivati non viene letto);
   - razzo: `traceDamage` restituisce direttamente `surfaceId`/`hit.id` della superficie colpita.
   Se `registeredWallAt` restituisce `null` (muro non registrato, superficie legacy, copia offset
   scelta male, altezza/normale fuori filtro), l'auto prosegue nel ramo **legacy** (`new Wall` +
   `Wall.blow()` + `registerWall()` con `legacyBreach=true` + stanza `lib/breach-room.js` + collisioni
   proprie `r.walls`), mentre il razzo usa il registro (o `legacySegment` di `traceDamage`): da qui la
   doppia distruttibilità (vedi §2).
2. **Registrazione delle facce condivise** — quando A e B sono nella stessa mesh (caso reale: batch
   per quadrante di `layers/buildings.js`), la seconda registrazione della stessa linea (B ovest =
   A est) finisce in `mergeInto → addFacePersistent` che riconosce `faceKey` uguale sulla stessa
   mesh e **non aggiunge il secondo intervallo di triangoli**. La superficie condivisa ha una sola
   faccia (A); il lato B non viene mai tagliato → dall'interno di A il muro condiviso resta integro
   anche se il registro ha l'apertura e le collisioni sono aperte.
3. **Edifici proprietari delle aperture condivise** — `spaceRooms.syncSurface` /
   `spacesForOpening` risolvono un solo edificio (`spaces.buildingFor(surface)`); un'apertura sul
   muro condiviso A/B genera stanze/predicato `geo.holes` solo per A. Senza piano/stanza di B,
   `geo.inBuilding` ferma il passaggio in B (muro invalicabile dall'interno).
4. **Evento auto vs razzo** — l'auto chiama `store.commit` senza `dir` (arriverà da A) e con
   `radius=1`, `blast=false`; il razzo con `dir` e `radius=2.4`, `blast=true` (boost ×1.8 gestito da
   A). Non è una divergenza di archivio (stesso store e stesso id), ma di forma del danno e di
   selezione del bersaglio.

## 2. Riproduzione del ramo legacy (muro non registrato di edificio reale)

Stessa fixture, con la superficie sud di A non più disponibile nel registro (caso di un muro non
registrato / gestito da un layer custom) e `nearTiles` presente:

| Voce | Valore osservato |
|---|---|
| Auto su A sud | `registeredWallAt` → `null`; `e.kind='wall'`, `p=39600` → ramo legacy |
| `new Wall` legacy | **sì** (`ctx.breach.list.length === 1`, `r.storeId='w:-152:wall:0,0:500,0'`) |
| Superficie registro | nuova `w:-152:wall:0,0:500,0` con `legacyBreach=true`, `grid` del Wall, `applyDamage=applyWallDamage` |
| `store.commit` (via `applyWallDamage`) | dopo publish: `hits=1`, `openings=2` sulla superficie legacy |
| Stanze | **stanza legacy** `r.room` da `lib/breach-room.js` (`D=3.4, H=3.15`); `spaceRooms.rooms.size === 0` |
| Collisioni | `r.walls` (`mine`, `building=null`) + `split()` dei muri coperti; `spaces.registerCollision` salta `legacyBreach` |
| Superfici totali | 6 (dopo invalidazione) → 7: convivono la superficie legacy e la superficie condivisa A/B del registro |
| Razzo successivo sul muro condiviso | colpisce la superficie store `w:-160:facade:500,0:500,800` (`hits=1, openings=1`), mentre la superficie legacy resta un secondo archivio danni indipendente sulla stessa facciata di A |

Qui la divergenza è netta: auto → `Wall` legacy + `breach-room.js` + `legacyBreach`; razzo → store
+ piano C + geometria B. Esistono due archivi, due stanze, due collisioni per lo stesso edificio.

## 3. Cause radice da correggere

Nei file di F (`layers/breach.js`, `layers/fire.js`, `layers/mend.js`, `lib/driving.js`,
`lib/vehicle-hit.js`, `lib/breakable.js`):

- `layers/breach.js`: sostituire la ricerca per prossimità con l'id stabile del collisore
  (`wall.surfaceId` / associazione deterministica muro→superficie cached e validata); per muri
  distruttibili non registrati registrare la superficie dal vero edificio proprietario prima del
  danno; non creare `Wall`/stanze legacy per edifici gestiti dal modello comune; non inventare
  footprint rettangolari (`geo.solid.add`) quando esiste l'edificio reale; collegare porte C
  (`spaces.doorAt/openDoor/onDoorChange`), notifiche appoggi D (`ctx.indoorProps.support.rebind`)
  e `store.onChange` quando disponibile; usare i contorni di A (`polygon`, `frontPolygon`,
  `backPolygon`) per detriti/polvere come faceva `Wall.blow()`.
- `layers/fire.js`: separare il bersaglio diretto del bazooka (`targetId`) dai bersagli secondari
  soggetti a occlusione (ignorare l'occlusore diretto nel trace dei secondari, non solo saltarlo
  nella lista; niente doppio danno sul diretto).
- `layers/mend.js`: un solo giro di restore (`store.mend` + listener `onRestore`/`onChange`),
  senza doppio conteggio; notificare D (supporti) e C (porte) dopo restore.
- `lib/driving.js`, `lib/vehicle-hit.js`: propagare il collisore (`wall.surfaceId` se noto, altrimenti
  il riferimento stabile del muro) nell'evento `crash`; il muro distruttibile non deve perdere
  l'identità.
- `lib/breakable.js`: conservare `ctx.breakables.hit()` per alberi/colonne (resta prioritario nei
  veicoli e nelle esplosioni).

## 4. Richieste ad altri agenti (non modificabili in `quality-F`)

- **A (`lib/breach-store.js`)**: in `mergeInto`/`addFacePersistent` non fondere due facce con
  stesso `faceKey` se hanno `first/count` diversi (o stessa mesh ma intervalli diversi): vanno
  tenute entrambe (o unite in due descriptor) così il lato B del muro condiviso viene tagliato.
  Inoltre `makeDamageEvent` dovrebbe copiare `hit.id`/`surfaceId` stabilmente e propagare `dir`.
- **B (`lib/breach-geometry.js`)**: `surfacesFromRecords` dovrebbe registrare una faccia per ogni
  intervallo di triangoli che cade sulla stessa linea condivisa (A est e B ovest nello stesso
  `MeshBuilder`), non una sola.
- **C (`lib/breach-spaces.js`, `lib/breach-space-rooms.js`)**: per un'apertura su una superficie
  con più owners (muro condiviso A/B), `spacesForOpening`/`syncSurface` devono costruire piano,
  stanze e predicato `geo.holes` per **tutti** gli edifici proprietari (A e B), così `geo.move`
  attraversa il varco dal lato A a B. `matchLegacyWalls` deve associare anche i muri originali con
  `w.surfaceId`/derivati e restituire l'id stabile al collisore (`w.surfaceId`) per auto e
  veicoli.

## 5. Cosa verrà verificato dai test bloccanti

`test/breach-cross-source.mjs` (nuovo) e `test/destr-e2e.mjs` (esteso): matrice Auto→A poi
Razzo interno→B (accesso a B), Razzo→A poi Razzo→B, Auto→A poi Razzo sullo stesso varco, Razzo→A
poi Auto sullo stesso varco, Auto→A poi porta interna C, Auto→A poi razzo al soffitto, Auto→A poi
streaming/ritorno, Auto+Razzo poi mend completo; muri condivisi kind 0/2 e offset 0/25/55 cm;
nessuna stanza duplicata, nessuna superficie legacy concorrente, nessun muro indistruttibile
dall'interno.
