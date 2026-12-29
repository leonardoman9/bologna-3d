# Distruttibilità procedurale — riferimenti tecnici per la seconda sessione

Raccolta di fonti consultate il 29/12/2026 per orientare i blocchi A–F e QA.
Nessuna libreria nuova entra nel progetto: si prendono gli algoritmi e le idee, adattati a
Three.js r188 e ai budget di `CONTRACT.md` (niente voxel globali, niente booleane sull'intero
edificio, niente dipendenze esterne).

## 1. Rainbow Six Siege / RealBlast (Ubisoft, GDC 2016)

- **The Art of Destruction in Rainbow Six: Siege**, Julien L'Heureux, GDC 2016 (PDF):
  https://media.gdcvault.com/gdc2016/Presentations/LHeureux_Julien_Art_Of_Destruction.pdf
  (video: https://www.youtube.com/watch?v=SjkQxowsL0I , scheda GDC Vault:
  https://www.gdcvault.com/play/1023003/The-Art-of-Destruction-in)
- **Rendering Rainbow Six: Siege**, Jalal Eddine El Mansouri, GDC 2016:
  https://www.gdcvault.com/play/1022990/Rendering-Rainbow-Six-Siege
  (video: https://www.youtube.com/watch?v=RAy8UoO2blc)
- Intervista a Julien L'Heureux:
  https://news.ubisoft.com/en-us/article/4GHX2yepSaKkflLjLAlpwO/the-art-of-destruction-in-rainbow-six-siege-an-interview-with-julien-lheureux

Punti utili per Bologna 3D (dalla presentazione, sezioni Surface Procedural Destruction,
Polygon Intersection, Triangulation, Texture Cutter, Improving the Visual Look, Debris in R6:S,
Asynchronicity, Time Slicing):

1. **Modello a parti per materiale.** Oggetti separati in parti gerarchiche; grafo a foglie
   basato su connessioni (support graph). La simulazione interagisce con le connessioni,
   i frammenti possono essere marcati "procedurali" e generare figli.
   → In Bologna 3D: una superficie registrata è il nodo; aperture, attacchi e appoggi sono i
   legami; i frammenti generati da A/B sono figli procedurali del danno locale.
2. **Surface Procedural Destruction.**
   - proiezione 3D → 2D nel piano locale della superficie;
   - **cut pattern** deterministico in coordinate locali dell'impatto, combinazione di input
     (posizione, direzione, materiale, energia) e parametri del materiale;
   - **polygon intersection** tra poligoni della superficie e poligoni del cutter
     (Weiler–Atherton; in Three.js si può usare `ShapeUtils.triangulateShape` per l'ear clipping);
   - **triangolazione con fori** (ear clipping robusto, più fori);
   - **estrusione 3D** del contorno 2D lungo lo spessore: ingresso e uscita sono due contorni
     distinti sfalsati da direzione e spessore.
   → In Bologna 3D: `frontPolygon` e `backPolygon` in `makeDamageEvent` / aperture, triangolazione
   con `THREE.ShapeUtils.triangulateShape`, muri come volumi estrusi; il campo di danno resta
   cumulativo e locale.
3. **Cutter.** Perimetri (ellisse casuale, spline), frammenti interni (Voronoi), **Texture Cutter**:
   motivo tileable continuo mappato in UV, trasformato in coordinate 2D della superficie, con
   coordinate vettoriali generate dall'artista. → In Bologna 3D: rumore multiscala + variazioni
   correlate alle fughe dei mattoni (`h2`/hash locale), senza texture esterne.
4. **Decorazioni.** Distinzione netta:
   - *cut decorations*: mesh planari aderenti alla superficie, tagliate insieme alla superficie
     (intonaco, rivestimento, pittura);
   - *feature-bound decorations*: attaccate a spigoli/vertici, non tagliate, spariscono quando la
     feature sparisce, possono sporgere (infissi, serrande, parapetti, balconi).
   → In Bologna 3D: A taglia intonaco/rivestimento; B registra gli elementi sostenuti e li consegna
   a D quando perdono l'appoggio.
5. **Collisioni dopo la distruzione.** Superfici concave: usare una collezione di forme 2D convesse
   da una versione semplificata della superficie (rimuovere fori piccoli, ridurre tassellazione
   dei fori); usare la geometria vera per la collisione hi-res dei proiettili.
   → In Bologna 3D: collisioni derivate dallo stesso registro, aperture per il passaggio del
   personaggio e trace dei proiettili; niente muri invisibili o fori non attraversabili.
6. **Detriti.** Scelta di performance: niente frammenti dinamici tagliati proceduralmente;
   sostituti ben posizionati, istanziati, riciclati aggressivamente; i frammenti dinamici non
   collidono tra loro; vaporizzati nelle esplosioni; primitive semplici (sempre box).
   → In Bologna 3D: pool esistenti (`lib/debris-pieces.js`, `lib/shatter.js`), tre livelli
   (corpi rigidi, pool fisico limitato, particelle/istanze riciclate), nessun corpo duplicato.
7. **Performance e asincronia.** Budget ~6 ms per un muro (2 layer procedurali + pre-frammentato);
   misure prima di ottimizzare; time slicing con funzioni a stati; limitare i casi degeneri;
   evitare allocazioni a runtime; RNG seedato dalla posizione dell'impatto per determinismo;
   eventi (non stati) per la replicazione.
   → In Bologna 3D: la revisione della geometria è già spezzata in step (`rebuild` iteratore +
   work queue in `lib/breach-store.js`); A/B/C/D devono restare dentro 1,5 ms CPU/layer e 60 draw
   call/layer, niente allocazioni per frame.

## 2. Rumore, fratture e geometria

- **Ken Perlin, Implementing Improved Perlin Noise**, GPU Gems cap. 5:
  https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-5-implementing-improved-perlin-noise
  (fade quintica `6t^5-15t^4+10t^3`, gradiente 3D, tabella di permutazione; usare un hash
  deterministico locale equivalente a `h2`/`glsl21` già in `lib/breach-wall.js`).
- **GPU Gems 3 cap. 1, Generating Complex Procedural Terrains**:
  https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-1-generating-complex-procedural-terrains-using-gpu
  (fBm multiscala, domaine warping; utile per crateri e bordi).
- **Müller, Chentanez, Kim, Real Time Dynamic Fracture with Volumetric Approximate Convex
  Decompositions**, SIGGRAPH 2013:
  https://matthias-research.github.io/pages/publications/fractureSG2013.pdf
  (isole dopo distruzione parziale, support structures, frattura solo dove serve).
- **Marching Squares** (contorni su griglia scalare, interpolazione lineare lungo i lati):
  https://en.wikipedia.org/wiki/Marching_squares
  https://urbanspr1nter.github.io/marchingsquares/
  → In Bologna 3D: il campo `dmg` della griglia (passo ~13,5 × 9,5 cm per i muri, ~20 cm per i
  solai) è già un campo scalare; estrarre il contorno a soglia con interpolazione e ammorbidire
  con jitter di bordo, invece del bounding box di celle.
- **Three.js ShapeUtils.triangulateShape(contour, holes)**:
  https://threejs.org/docs/#api/en/extras/ShapeUtils.triangulateShape
  → disponibile in `vendor/three.module.js` r188; usare per contorni con fori; verificare l'area
  triangolata e scartare/annullare la revisione se la triangolazione è incompleta.
- **Clipper2** (riferimento per robustezza numerica di booleane poligonali e integer winding):
  https://www.angusj.com/clipper2/Docs/Overview.htm
  https://www.angusj.com/clipper2/Docs/Robustness.htm
  → non installarlo: prendere le regole (snap a griglia intera, rimozione di segmenti degeneri e
  auto-intersezioni, orientamento coerente, area minima) per il taglio di B.

## 3. Interni, porte, collisioni e movimento

- **Merrell, Schkufza, Koltun, Computer-Generated Residential Building Layouts** (SIGGRAPH Asia
  2010): http://vladlen.info/papers/architecture.pdf
  (programma architettonico, grafo di adiacenza stanza–stanza con tipo di legame open-wall/door,
  ottimizzazione di aree e adiacenze, poi geometria 3D).
- **Lopes et al., A Constrained Growth Method for Procedural Floor Plan Generation** (TU Delft):
  https://publications.graphics.tudelft.nl/rails/active_storage/blobs/redirect/eyJfcmFpbHMiOnsibWVzc2FnZSI6IkJBaHBBbGNPIiwiZXhwIjpudWxsLCJwdXIiOiJibG9iX2lkIn19--cc2327652b4f8ecf389aff080c98c40465574f6f/LTSDB10a.pdf
  (crescita vincolata su griglia entro il footprint, stanze adiacenti e raggiungibili).
  → In Bologna 3D: planimetria deterministica per piano dal footprint reale; ogni porta/vano
  appartiene a entrambe le stanze; la planimetria non deve dipendere da quale impatto l'ha aperta.
- **Rapier — Character Controller / character_controller_offset**:
  https://rapier.rs/docs/user_guides/rust/character_controller/
  https://rapier.rs/docs/user_guides/rust/character_controller_offset
  → margine piccolo attorno alla forma del personaggio e shape-cast lungo tutto lo spostamento
  (nessun tunneling attraverso il muro, nessuna correzione che sposti dentro un muro integro).
  Nel progetto il movimento è in `lib/parkour.js` / `layers/controls.js`: usare lo stesso
  principio con `geo`/`spaces` (non aggiungere Rapier).

## 4. Supporti, detriti e crateri

- **NVIDIA Blast** (documentazione):
  - introduzione e support model: https://docs.omniverse.nvidia.com/kit/docs/blast-sdk/latest/docs/api/introduction.html
  - low level API / support graph e bonds: https://docs.omniverse.nvidia.com/kit/docs/blast-sdk/latest/docs/api/api_ll_users_guide.html
  - stress solver: https://nvidia-omniverse.github.io/PhysX/blast/docs/api/extensions/ext_stress.html
  → Un grafo locale di appoggi (superficie → balcone → parapetto/vaso; solaio → tavolo/sedia/detriti)
  con bond che si rompono; alla rimozione di un nodo si verifica il sostegno residuo, si tolgono i
  collisori morti, si risvegliano i corpi addormentati. Implementazione leggera in `lib/indoor.js`
  / `lib/props-physics.js`, senza Blast.
- **Crause et al., A system for real-time deformable terrain** (riferimento concettuale):
  https://www.semanticscholar.org/paper/A-system-for-real-time-deformable-terrain-Crause-Flower/8a03886d650572c7778a1957d3a3cfb18f46c81e
  → campo di altezza locale modificabile e persistente, aggiornamento solo delle celle toccate.
  In Bologna 3D i crateri sono campi locali cumulativi (griglia ~12,5 cm) fusi quando si
  sovrappongono; la maschera radiale nello shader (`lib/craters.js`) va resa coerente con la
  geometria cumulativa senza aggiungere `discard` (riusare il punto di ritaglio esistente).

## 5. QA visivo

- **Playwright — Visual comparisons** (`toHaveScreenshot`, `threshold` YIQ 0–1, `maxDiffPixels`,
  `maxDiffPixelRatio`, maschere, disabilitare animazioni):
  https://playwright.dev/docs/test-snapshots
  → non installare Playwright: usare CDP/`test/chrome.mjs` e `tools/vivo.mjs`; stessi principi:
  coordinate/orientamento/illuminazione/qualità fissi, scatti a tempi fissi (prima, 100 ms,
  300 ms, 1 s, 5 s), confronto affiancato in pagina HTML, nessun giudizio inventato.
