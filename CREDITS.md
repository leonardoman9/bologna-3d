# Crediti e licenze / Credits

## Modelli 3D

- **Braccia animate della Magnum** — «FPS pistol animations» di [Cransh](https://sketchfab.com/3d-models/fps-pistol-animations-0d7a343dcb6f401197a73c91aee93f6d), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); materiali sostituiti (colori di pelle e manica del giocatore, ombra fissa nelle pieghe), spalle tagliate, arma originale nascosta, dita ripiegate a mano attorno al manico della Magnum e braccio sinistro mosso con una cinematica inversa a due ossa. Copia sorgente da [ZERO_FRAME](https://github.com/xssl9/ZERO_FRAME/tree/main/assets/weapons/pistol).

- **Piccioni** — `models/pigeon.glb`:
  **"Pigeon" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0**
  - Sorgente: https://vinish.dev/free-3d-models/birds#pigeon
  - Licenza: Creative Commons Attribuzione 4.0 Internazionale (CC BY 4.0) — https://creativecommons.org/licenses/by/4.0/
  - Modifiche: modello caricato in locale e ridotto/riscalato per il gioco (istanze con LOD: modello riggato originale per i piccioni vicini, sagome semplificate istanziate per quelli lontani); il file `models/pigeon.glb` non è stato alterato.
  - Usato da `layers/pigeons.js`.

- **Bazooka** — `models/weapons/bazooka.glb`: “Bazooka” di CreativeTrio, **CC0 1.0** (pubblico dominio), da https://poly.pizza/m/eJNzLpBsEt. File invariato; nel gioco è riscalato, ruotato e la testata è separata per farne il razzo. Usato da `lib/weapon-bazooka.js`. Lancio del razzo (`sounds/rocket-1.mp3`, `rocket-2.mp3`): registrazioni CC0 di Jarusca e gracenew da freesound.org (vedi `sounds/CREDITS.txt`).

- **Molotov** — `models/weapons/molotov.glb`: “Molotov” di CreativeTrio, **CC0 1.0** (pubblico dominio), da https://poly.pizza/m/jsmWZYqVlM. File invariato; nel gioco è ricentrato, riscalato e con i materiali dell'arma in mano. Usato da `lib/weapon-molotov.js`. Animazione del lancio: “A Person Throws Molotov Cocktail Aggressively”, asset 5859 di https://anim.gameasset.net/a/a-person-throws-molotov-cocktail-aggressively, rilasciata in pubblico dominio (CC0 1.0); i percorsi dei polsi sono stati estratti con `tools/bake-molotov-throw.mjs` in `lib/molotov-throw-data.js` e adattati alle braccia in prima persona. Suoni: vetro, accendino e fuoco dalle registrazioni CC0 già in `sounds/` (vedi `sounds/CREDITS.txt`).

- **Ufficio di Marco** — models/ufficio.glb (ufficio e magazzino di PIZZA MAFIA, `lib/ufficio-arredo.js`): modelli di Poly Haven, CC0 (https://polyhaven.com/license): “metal_office_desk” di Ulan Cabanilla (https://polyhaven.com/a/metal_office_desk); “GreenChair_01” di Kirill Sannikov (https://polyhaven.com/a/GreenChair_01); “steel_frame_shelves_01” di James Ray Cock (https://polyhaven.com/a/steel_frame_shelves_01); “steel_frame_shelves_02” di James Ray Cock (https://polyhaven.com/a/steel_frame_shelves_02); “worn_metal_rack” di Luca B (https://polyhaven.com/a/worn_metal_rack); “drawer_cabinet” di Ulan Cabanilla (https://polyhaven.com/a/drawer_cabinet); “cardboard_box_01” di Rahul Chaudhary (https://polyhaven.com/a/cardboard_box_01); “cement_bag” di PierreB3D (https://polyhaven.com/a/cement_bag); “plastic_crate_02” di Fabi_G (https://polyhaven.com/a/plastic_crate_02); “plastic_crate_03” di Pacific Penguin (https://polyhaven.com/a/plastic_crate_03); “wine_bottles_01” di Rico Cilliers, Jurita Burger (https://polyhaven.com/a/wine_bottles_01); “desk_lamp_arm_01” di Yann Kervran, Kuutti Siitonen (https://polyhaven.com/a/desk_lamp_arm_01); “barrel_03” di Serhii Khromov (https://polyhaven.com/a/barrel_03); “industrial_pastic_container” di Galo Benivegna (https://polyhaven.com/a/industrial_pastic_container); “pot_enamel_01” di Kuutti Siitonen (https://polyhaven.com/a/pot_enamel_01); “brass_pot_01” di Rico Cilliers (https://polyhaven.com/a/brass_pot_01); “wooden_bucket_02” di James Ray Cock (https://polyhaven.com/a/wooden_bucket_02); “plastic_broom” di L (https://polyhaven.com/a/plastic_broom); “trashbag” di Benny Weimer (https://polyhaven.com/a/trashbag). Modifiche: uniti in un file, poligoni ridotti, solo la mappa del colore a 256-512 px in WebP, origine alla base; bottiglie con il colore nei vertici; il sacco di cemento ha una stampa nostra da farina. Barattoli, cartoni della pizza, cassaforte, pale e mensole sono fatti in casa.

## Dati, terreno, librerie, suoni

- **Dati della città**: © collaboratori di OpenStreetMap, licenza ODbL — https://www.openstreetmap.org/copyright
- **Portici di Via Zamboni, San Vitale, Petroni e Pratello** (`tools/queries/portici-comune.json`): Comune di Bologna, Open Data, dataset “Origini di Bologna - portici”, CC BY 4.0 — https://opendata.comune.bologna.it/explore/dataset/origini-di-bologna-portici/ (ridotto alle quattro vie e convertito in metri di gioco). Dallo stesso dataset il portico di Via delle Moline.
- **Terreno**: DTM 5×5 LiDAR della Regione Emilia-Romagna, CC BY 4.0.
- **Three.js** e esempi (`vendor/GLTFLoader.js`, `vendor/BufferGeometryUtils.js`, `vendor/SkeletonUtils.js`, `vendor/three.module.js`, e in `vendor/ktx2/` `KTX2Loader.js`, `WorkerPool.js`, `ColorSpaces.js`, `ktx-parse.module.js`, `zstddec.module.js`): MIT (`vendor/three-LICENSE`).
- **Basis Universal** (`vendor/ktx2/libs/basis/basis_transcoder.js` e `.wasm`, transcoder KTX2/Basis del loader Three.js; usato anche dallo script `tools/build-textures-ktx2.mjs`): Apache 2.0, © 2016–2026 Binomial LLC (`vendor/basis-LICENSE`, `vendor/basis-NOTICE`).
- **AMD FidelityFX Super Resolution 1** (FSR 1, [sorgente](https://github.com/GPUOpen-Effects/FidelityFX-FSR)), © 2021 Advanced Micro Devices, Inc.: MIT (`vendor/fsr1-LICENSE`). Modifiche: EASU e RCAS riscritti in GLSL per WebGL2 (`lib/upscale.js`), con `texelFetch` al posto di `textureGather`.
- **Rapier 3D**: Apache 2.0, © Dimforge.
- **Suoni e musica**: tutte registrazioni vere (CC0 o CC BY), elenco completo in `sounds/CREDITS.txt`.
- **Campane delle chiese** (`sounds/church-bells-1.mp3`, `sounds/church-bells-2.mp3`): registrazioni CC0 1.0 di AGC66 ([mourezebellsHPF1.wav](https://freesound.org/s/394657/)) e JarredGibb ([Church Clock Strikes 12.wav](https://freesound.org/s/219044/)); anteprime HQ tagliate a 14 secondi, convertite in mono, livellate e sfumate in uscita.
- **Fruscio di sintonia dell’autoradio** (`sounds/radio-static.mp3`): “FM Radio Tuning Sweep” di davidbain, CC0 1.0, https://freesound.org/s/259706/ ; anteprima HQ, mono, volume livellato.
- **Ticchettio dei dialoghi** (`sounds/type-tick.wav`): “typewriter.wav” di BMacZero, CC0 1.0, https://freesound.org/s/160678/ ; anteprima HQ, tagliata a 55 ms, mono, filtrata, sfumata e livellata. Usato da `lib/type-sound.js`.
- **Pugni** (`sounds/hit-*.mp3`: aria, corpo, mattoni/intonaco, pietra, legno, metallo, carrozzeria, vetro, plastica, albero, terra): registrazioni CC0 da freesound.org, tagliate e portate allo stesso volume; autori e link in `sounds/CREDITS.txt`.
- **Lotta** (`sounds/hit-heavy-*`, `hit-kick-*`, `effort-m-*`, `breath-m-*`, `fall-*`): registrazioni CC0 da freesound.org; autori e link in `sounds/CREDITS.txt`.
- **Scivolata** (`lib/slide-data.js`): clip `Slide_Start`, `Slide_Loop`, `Slide_Exit` della [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html) [Standard] di Quaternius, CC0 1.0. Ridotte ai tredici punti del corpo del gioco, con le sue lunghezze delle ossa, girate e campionate a 30 fotogrammi al secondo con `tools/bake-slide.mjs`; il file originale non è nel repo.
- **Scendere dai veicoli** (`lib/alight-data.js`): animazioni `{m,f}_sit_stand_up_chair_{left,right}` della [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) (`Assets/Animations/all_animations_max_motextr_xyz`), MIT, © 2020 Microsoft. Ridotte ai tredici punti del corpo del gioco, ritagliate, girate di mezzo giro e campionate a 15 fotogrammi al secondo con `tools/bake-alight.mjs`; nel gioco il percorso dal sedile a terra è quello del veicolo, e sulle due ruote la gamba che scavalca la sella è aggiunta dal codice (`lib/alight.js`). I file originali non sono nel repo.
- **Passi all’indietro per scansare i veicoli** (`lib/wall-step-data.js`): CMU Graphics Lab Motion Capture Database, soggetto 09, prova 12 (navigation), conversione BVH di B. Hahne, [sorgente](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/009/09_12.bvh); uso libero anche commerciale; finanziamento NSF EIA-0196217. Ritaglio 12,8–13,6 s, ridotto ad angoli delle gambe, altezza del bacino e spostamento e campionato a 30 fps (`tools/bake-wall-step.mjs`). Il file originale non è nel repo.
- **Calcio volante** (`lib/dropkick-data.js`): CMU Graphics Lab Motion Capture Database, soggetto 90, prova 07 (calcio in salto), conversione BVH di B. Hahne; uso libero; finanziamento NSF EIA-0196217. Ridotto ai tredici punti del corpo, a 30 fotogrammi al secondo; per farne un dropkick l'altra gamba si unisce a quella che calcia, entrambe in avanti, col busto all'indietro (`tools/bake-dropkick.mjs`).
- **Movimenti di pugni e calcio** (`lib/fight-data.js`): CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), soggetti 14 (boxe) e 135 (calcio frontale), conversione BVH di B. Hahne; uso libero; finanziamento NSF EIA-0196217. Ritagliati, resi relativi a collo/anca e ridotti a spalla, gomito, polso (anca, ginocchio, caviglia) con `tools/bake-fight.mjs`.
- **Braccia e gamba in prima persona** nei colpi: tagliate dal personaggio Microsoft Rocketbox `Male_Adult_04` (MIT); i pugni sono chiusi con le ossa delle dita dell’avatar originale (`tools/bake-people.py --fists` → `models/people/Male_Adult_04-fists.glb`).
- **Bici elettrica** (`sounds/ebike-motor.mp3`): “Cargo bike drive turn clean-constant” di Eelke, CC BY 4.0, https://freesound.org/s/523605/ (tagliata e amplificata). **Piccioni** (`sounds/pigeon-*.mp3`): CC0, freesound.org, autori in `sounds/CREDITS.txt`.
- **Suoni CC BY** (da freesound.org; tagliati, portati in mono e livellati):
  - `sounds/busk-accordion-4.mp3`: “spring accordion_180312.wav” di miastodzwiekow, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://freesound.org/s/149254/
  - `sounds/busk-accordion-5.mp3`: “accordion street musician 01 121205_00.wav” di klankbeeld, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://freesound.org/s/172314/
  - `sounds/ebike-motor-2.mp3`: “Urban Arrow Ebike drive” di Eelke, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://freesound.org/s/523601/
  - `sounds/ebike-motor-3.mp3`: “Electric bicycle in forest 0108 PM 250304_1053” di klankbeeld, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://freesound.org/s/791973/
  - `sounds/ebike-motor-4.mp3`: “Electric bicycle in forest 0109 PM 250304_1053” di klankbeeld, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://freesound.org/s/791978/
  - `sounds/moto-ride-5.mp3`: “Motorcycle riding on Plymouth st.” di j.choi03, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://freesound.org/s/868514/
  - `sounds/busk-violin-2.mp3`: “street violinist Rade Jovanovic Vrcinac.wav” di Tomlija, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), https://freesound.org/s/98263/
  - `sounds/busk-violin-4.mp3`: “26.07.19- Street Ambiance - Street Violinist, Traffic, Birdsongs, and Pedestrians” di Valerie-Vivegnis, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://freesound.org/s/864399/

## Car models (models/cars/)

Thirty-seven cars by [Vinish.Dev](https://vinish.dev/free-3d-models/realistic-cars) (collections «realistic-cars» and «premium-*»), CC BY 4.0. Files and changes listed in models/CREDITS.txt.

Everyday cars from Sketchfab, CC BY 4.0: “Ace '11”, “Compact '07”, “Kiri '10”, “Urban '10”, “Sialia SW '68”, “Fairheaven SW '84”, “Fairheaven SW '80” by [Daniel Zhabotinsky](https://sketchfab.com/DanielZhabotinsky), “Audi A4 B5.5 Avant” by Tomasoo, “[Kei Truck](https://sketchfab.com/3d-models/kei-truck-13dc5e2aad2e4d00af57e8d99d7095e9)” by grs ([sgrosjean](https://sketchfab.com/sgrosjean)). Files, sources and changes listed in models/CREDITS.txt.

Twenty-four small vehicles (scooters, mopeds, motorcycles, bicycles, cargo bikes, a cargo trike, kick scooters), three delivery carts, a delivery robot and four buses by [Vinish.Dev](https://vinish.dev/free-3d-models), CC BY 4.0. Files and changes listed in models/CREDITS.txt.

## People (models/people/)

[Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), MIT License, © 2020 Microsoft (models/people/LICENSE.txt). 32 avatars, converted by tools/bake-people.py, plus two story characters (`Business_Male_04`, `Female_Adult_13`) loaded only near their place; their contact pictures in `models/people/faces/` are renders of the same models (tools/bake-portraits.mjs). Details in models/CREDITS.txt.

**Gestures and mouths in conversations**: talking and listening animations of the Microsoft Rocketbox Avatar Library (`Assets/Animations`: `m_`/`f_gestic_talk_relaxed_01`, `_relaxed_02`, `_neutral_01`, `gestic_listen_neutral_01`) and the jaw weights of its avatars' facial skeleton, MIT License, © 2020 Microsoft, https://github.com/microsoft/Microsoft-Rocketbox (licence text in `models/people/LICENSE.txt`). Changed: the liveliest ten seconds of each talking clip solved for the game's pose angles at 15 frames a second (`tools/bake-talk.py` → `lib/talk-data.js`); of the faces, only how much each vertex follows the jaw (`tools/bake-people.py --mouth` → `models/people/mouth.json`).

Fifteen vans and twelve trucks by [Vinish.Dev](https://vinish.dev/free-3d-models/vans), CC BY 4.0. Files and changes listed in models/CREDITS.txt.

## Trains

The driver's cab interior (`lib/train-cab.js`) was made for this game: no third-party model or image.

"Simple Italian Train 3D model" (ALn 663) by [pasticcia](https://sketchfab.com/pasticciona), [Sketchfab](https://sketchfab.com/3d-models/simple-italian-train-3d-model-2ce6f009744b4807a25ef5f7b4e36b8b), CC BY 4.0, textures reduced.

High-Speed Train, Passenger Coach, Commuter Train and Electric Locomotive by [Vinish.Dev](https://vinish.dev/free-3d-models/trains), CC BY 4.0. Files and changes listed in models/CREDITS.txt.

## meshoptimizer (vendor/meshopt_simplifier.js)

[meshoptimizer](https://github.com/zeux/meshoptimizer) 0.22.0, MIT (vendor/meshoptimizer-LICENSE): simplifies the car models seen from afar.

## cannon-es (vendor/cannon-es.js)

[cannon-es](https://github.com/pmndrs/cannon-es) 0.20.0, MIT (vendor/cannon-es.LICENSE): rigid-body physics for the vehicles. Unmodified.


Cani animati / Animated dogs (scala originale in metri, orientamento adattato, LOD a runtime):
Fonte: https://vinish.dev/free-3d-models/dogs — https://creativecommons.org/licenses/by/4.0/

- "Labrador Retriever" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 — https://vinish-models.pages.dev/dogs/labrador-retriever.glb
- "Golden Retriever" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 — https://vinish-models.pages.dev/dogs/golden-retriever.glb
- "German Shepherd" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 — https://vinish-models.pages.dev/dogs/german-shepherd.glb
- "Border Collie" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 — https://vinish-models.pages.dev/dogs/border-collie.glb
- "Beagle" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 — https://vinish-models.pages.dev/dogs/beagle.glb
- "Dachshund" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 — https://vinish-models.pages.dev/dogs/dachshund.glb
- "Corgi" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 — https://vinish-models.pages.dev/dogs/corgi.glb
- "French Bulldog" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0 — https://vinish-models.pages.dev/dogs/french-bulldog.glb

## Radio (telefono e veicoli)

Stream ufficiali ascoltati in diretta dai server delle emittenti; nessun audio è copiato nel repository. Alle emittenti non è stato chiesto il permesso (scelta del proprietario): se una lo chiede, si toglie da `lib/radio-stations.js`.

- [Radio Città Fujiko](https://www.radiocittafujiko.it/)
- [Radio San Luchino](https://www.radiosanluchino.it/)
- [Neu Radio](https://neuradio.it/)

Di altre città, aggiunte il 26/12/2026: il proprietario dichiara di aver verificato le licenze.

- [Radio Onda Rossa](https://www.ondarossa.info/) (Roma), `https://s.streampunk.cc/ondarossa.mp3`
- [Radio Onda d’Urto](https://www.radiondadurto.org/) (Brescia), `https://hochimin.urtostream.org:8443/radiondadurto.mp3`
- [Radio Sherwood](https://www.sherwood.it/) (Padova), `https://radiosherwood.ice.infomaniak.ch/radiosherwood-96.mp3`

**Loghi nella ruota delle radio:** appartengono alle rispettive radio. Non sono copiati nel repository: si caricano quando si apre la ruota (indirizzi in `lib/radio-stations.js`), dal sito di ciascuna. Quello di Radio Città Fujiko viene da Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Radiocittafujiko.png, CC BY-SA 3.0); il gioco, quando lo mostra, ne rende trasparente lo sfondo e ne ritaglia la scritta in basso.

## Graffiti (textures/graffiti.webp)

Ritagli da foto di Wikimedia Commons, scaricate il 25/12/2026. Modifiche: ritagliata la sola vernice (muro reso trasparente), luminosità e saturazione, usura, ridimensionati e riuniti in un'unica immagine.

- [Bombs.jpg](https://commons.wikimedia.org/wiki/File:Bombs.jpg), Vitoria F Silva, CC0.
- [Garage door graffiti-vandalism.jpg](https://commons.wikimedia.org/wiki/File:Garage_door_graffiti-vandalism.jpg), Francki, pubblico dominio.
- [Graffiti BZ NORD.jpg](https://commons.wikimedia.org/wiki/File:Graffiti_BZ_NORD.jpg), Bartleby08, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Superfici (textures/pbr/) — qualità «Elevata»

Texture fotografiche di [ambientCG](https://ambientcg.com) (Lennart Demes), licenza [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), scaricate il 26/12/2026 (versione 1K-JPG). Modifiche: convertite in WebP; colore e normale a 1024 px; occlusione, ruvidità e rilievo riuniti in una sola immagine da 512 px (R, G, B). Nel gioco il colore di muri e strade resta quello di Bologna: la texture ne dà solo la grana.

Le stesse texture sono riunite in due array KTX2 compressi, generati dalle WebP con `tools/build-textures-ktx2.mjs` e Basis Universal (UASTC 4x4 + Zstandard, catena completa di mipmap): `surfaces_a.ktx2` (colore sRGB, altezza in alpha) e `surfaces_b.ktx2` (normale xy, ruvidità, occlusione). `means.json` contiene le medie per layer usate dallo shader. In `lib/surfaces.js` sono caricati con `KTX2Loader` locale (`vendor/ktx2/`); se non disponibili o non supportati il gioco usa automaticamente le WebP.

| file | originale |
|---|---|
| plaster | [Plaster003](https://ambientcg.com/view?id=Plaster003) |
| brick | [Bricks097](https://ambientcg.com/view?id=Bricks097) |
| roof | [RoofingTiles014B](https://ambientcg.com/view?id=RoofingTiles014B) |
| setts | [PavingStones070](https://ambientcg.com/view?id=PavingStones070) |
| pebbles | [Rocks023](https://ambientcg.com/view?id=Rocks023) |
| stone | [Concrete034](https://ambientcg.com/view?id=Concrete034) |
| asphalt | [Asphalt031](https://ambientcg.com/view?id=Asphalt031) |
| grass | [Grass004](https://ambientcg.com/view?id=Grass004) |
| gravel | [Ground054](https://ambientcg.com/view?id=Ground054) |
| patches | [PaintedPlaster006](https://ambientcg.com/view?id=PaintedPlaster006) |
| wood | [Wood051](https://ambientcg.com/view?id=Wood051) |

- Revolver cocking: [egomassive](https://freesound.org/people/egomassive/sounds/536805/), CC0 1.0, based on Dredile's CC0 recording; MP3 preview.

- Magnum shots: [Jon285](https://freesound.org/people/Jon285/sounds/49512/), CC0 1.0; six individual shots cut from the MP3 preview with short fades.

- Magnum: “GameReady: Colt Python Revolver” by [HYQQM](https://sketchfab.com/3d-models/gameready-colt-python-revolver-3def6e3980e64dfa832f298004ce1b94), CC BY 4.0; adapted by [SuperactiveGames](https://superactivegames.com/legal/lisanslar), materials replaced at runtime.


## Treni e stazione (sounds/train-*.mp3)

Registrazioni da freesound.org; modifiche: tagliate, in mono, livellate, con dissolvenze.

- `train-horn.mp3`: «Train Horn 70 (Clean).mp3» di FunWithSound, CC0 1.0, https://freesound.org/s/591874/ (un fischio, allungato unendone dei pezzi)
- `train-doors.mp3`: «Opening and closing the train door.flac» di jrosin, CC0 1.0, https://freesound.org/s/209969/
- `train-brake.mp3`: «Braking Train.WAV» di jonsept, CC0 1.0, https://freesound.org/s/449912/
- `train-roll.mp3`: «Fast Freight Train Clickety-Clack over Track Joint» di WeenyBeany, CC BY 4.0, https://freesound.org/s/769890/
- `train-motor.mp3`: «Skytrain Acceleration FS.wav» di Sailor55, CC BY 4.0, https://freesound.org/s/87317/
- `train-chime.mp3`: «Elevator Ding» di collierhs_colinlib, CC0 1.0, https://freesound.org/s/588718/
- `train-escalator.mp3`: «Escalator sounds_running escalator 2.wav» di sleppane, CC0 1.0, https://freesound.org/s/499519/
- `train-under.mp3`: «Underground Train Station Ambience» di florianreichelt, CC0 1.0, https://freesound.org/s/451720/
- `train-hall.mp3`: «Porta Nuova Railway Station Atrium - Turin» di lucavitt, CC BY 3.0, https://freesound.org/s/403322/
- `train-bump.mp3`: «A freight train violently shunting cars» di serøutōnin--deprivəd, CC0 1.0, https://freesound.org/s/723528/

## Suono «obiettivo fatto» (sounds/objective-done.wav)

«confirmation_001» dal pacchetto «Interface Sounds» di Kenney, https://kenney.nl/assets/interface-sounds, CC0 1.0. Modificato: riverbero e sfumatura in calando.

## Arredi residenziali (lavoro in stage — usati negli appartamenti di Via Alfredo Calzolari 34)

Usati in `models/calzolari/` da `lib/calzolari-furnish.js`; le fotografie degli annunci immobiliari sono servite solo da riferimento visivo e non sono incluse né usate come texture.

- Modern Coffee Table 01 — Amin, https://polyhaven.com/a/modern_coffee_table_01, CC0 1.0; formato glTF con texture 1K, senza modifiche alla geometria.
- Modern Arm Chair 01 — Vibrant Nordic, https://polyhaven.com/a/modern_arm_chair_01, CC0 1.0; formato glTF con texture 1K, senza modifiche alla geometria.
- Dining Chair 02 — James Ray Cock, https://polyhaven.com/a/dining_chair_02, CC0 1.0; formato glTF con texture 1K, senza modifiche alla geometria.

- Arredi 3DAssets.dev (Muse Spark via T3 Code), CC0 1.0; GLB originali, senza modifiche alla geometria:
  - letto matrimoniale: https://3dassets.dev/assets/bedroom-and-living-room-furniture-double-bed-upholster-4c7d1e0e
  - letto singolo: https://3dassets.dev/assets/bedroom-and-living-room-furniture-single-bed-timber-bf8bfbfb
  - divano: https://3dassets.dev/assets/bedroom-and-living-room-furniture-sofa-two-seat-904fa140
  - tavolo da pranzo: https://3dassets.dev/assets/bedroom-and-living-room-furniture-dining-table-6seat-02f48ab1
  - comodino: https://3dassets.dev/assets/bedroom-and-living-room-furniture-side-table-square-dr-0e5df392
  - armadio: https://3dassets.dev/assets/bedroom-and-living-room-furniture-wardrobe-2-door-de288b64

- Arredi cucina e bagno 3DAssets.dev (Claude Fable 5.1), CC0 1.0; GLB originali, senza modifiche alla geometria:
  - kitchen_sink: https://3dassets.dev/assets/fitted-kitchen-and-bathroom-builder-base-600-sink-a65b92b5
  - kitchen_drawers: https://3dassets.dev/assets/fitted-kitchen-and-bathroom-builder-base-600-four-draw-241736e7
  - toilet_ready: https://3dassets.dev/assets/fitted-kitchen-and-bathroom-builder-wc-close-coupled-13e88a96
  - bath_vanity: https://3dassets.dev/assets/fitted-kitchen-and-bathroom-builder-vanity-600-a8f98629
  - shower_tray: https://3dassets.dev/assets/fitted-kitchen-and-bathroom-builder-shower-tray-square-f1ac59e0

## Spec Kit (.specify/, skill e comandi speckit)

- GitHub Spec Kit 1.2.2, © GitHub, Inc. — https://github.com/github/spec-kit — licenza MIT (`.specify/LICENSE`). Template e script di sviluppo, installati con `specify init` senza modifiche; non fanno parte del gioco.
