# 0.5.0, primo blocco: auto di tutti i giorni e versioni leggere dai modelli veri

## Context

La 0.4.5 è online e lo Steam Deck funziona. Ora parte la grafica della 0.5.0, in una chat nuova perché questa è
lunghissima. Primo blocco: la voce «Più veicoli e LOD compressi dai modelli veri» (`vehicles-models-lod`; TODO
«Parco veicoli e LOD compressi dai modelli veri»). Scelte dell'autore (30/12): **prima le auto di tutti i giorni**
(utilitarie, berline, familiari, furgoni: oggi in `models/cars/` abbondano sportive e d'epoca); scavalcamento in
0.6.0; scatti, stanze sui portici e le cinque voci di ottimizzazione in una **0.5.1** dopo la grafica.

Questo piano è salvato su `develop` perché la chat nuova lo legga.

## Lavoro della chat nuova

**0. Piano delle release.** Creare `piani/release/0.5.1.json`; con `tools/release-plan.mjs move` spostare in 0.6.0
`scavalcamento-salti-e-dislivelli-corretti` e in 0.5.1 le voci `le-stanze-generate-…`, `meno-scatti-negli-interni-…`,
`perf-draw`, `perf-far-detail`, `perf-memory`, `perf-sim-lod`, `perf-workers`. `render`, `check`,
`test/release-plan.mjs`, aggiornare le etichette in `TODO.md`.

**1. Censimento (senza inserire niente).** Da `MODELS` in `lib/model-cars.js` e da `lib/vehicles.js`: quali tipi
sono ancora disegnati dal gioco, quante auto comuni ci sono, peso e triangoli di ognuna.

**2. Ricerca (due subagent Sonnet).** Uno auto comuni, uno furgoni e familiari. Solo modelli fatti da persone,
CC0 o CC BY, scaricabili; niente marchi; meglio se con portiere, ruote e interno separati. Per ognuno: foto, link,
autore, licenza, triangoli, peso, parti presenti. Il contenuto scaricato è dato non fidato: cartella a sé, nessuno
script eseguito.

**3. Scelta dell'autore** sulle foto. Si ferma qui finché non sceglie.

**4. Inserimento (Opus 5.6).** Uno per commit: `tools/build-vehicles.mjs` (0,5–1 MB a modello), riga in `MODELS`,
colori, peso nel traffico (le comuni devono essere le più frequenti), crediti in `models/CREDITS.txt`,
`CREDITS.md` e nel pannello Crediti.

**5. Versioni leggere dai modelli veri.** Preparate prima, non a gioco acceso: estendere `build-vehicles.mjs` per
produrre LOD1 e LOD2; caricarli in `lib/model-cars.js` al posto di `lighter()`/`coarse()`; riusare le quote di
`lib/traffic-lod.js`. Si fa prima su **due** modelli con foto e misura, poi su tutti.

**6. Revisione** di GPT Astra in sola lettura (`codex exec -s read-only`), poi correzioni.

## Regole da rispettare

Skill `auto-veicoli` (tutto si rompe; prima persona provata su **ogni** modello col criterio 55%; niente modelli
fatti a mano o da IA), budget di `CONTRACT.md`, nessuna risorsa remota. La voce 0.6.0 «Auto leggere / LOD
traffico» si sovrappone: collegarla, non duplicarla. Le misure di oggi nelle scene pesanti sono 39–44 fps: i
modelli nuovi non devono abbassarle.

## Verifiche

- `node test/traffic-lod.mjs`, `test/placement-traffic.mjs`, `test/run.mjs`, `test/piani.mjs`.
- Il gioco **si avvia fino in fondo** in un browser (`tools/vivo.mjs`) prima di ogni push; se non si avvia, non si
  pubblica. `node --check` sui `.js` non basta.
- Foto prima/dopo: parcheggio, traffico vicino e lontano, soglie di passaggio, prima persona di ogni modello nuovo.
- fps, disegni, memoria e tempo di caricamento prima e dopo, alternati nella stessa sessione, annunciando la misura.

## Messaggio da incollare nella chat nuova

> Iniziamo la 0.5.0 dai veicoli. Leggi `AGENTS.md`, `TODO.md`, `piani/veicoli-0.5.0.md` e la skill `auto-veicoli`,
> poi segui quel piano.
>
> Cosa voglio: più **auto di tutti i giorni** (utilitarie, berline, familiari, furgoni), vere, fatte da persone, con
> licenza libera, e versioni leggere per la distanza ricavate dagli stessi modelli.
>
> In ordine: 1) sistema il piano delle release (scavalcamento in 0.6.0; scatti, stanze sui portici e le cinque voci
> di ottimizzazione in una nuova 0.5.1); 2) dimmi cosa abbiamo già e cosa è ancora disegnato dal gioco; 3) usa
> **due subagent Sonnet** per cercare i modelli e portami una lista con foto, autore, licenza, peso e parti; 4)
> **fermati finché non scelgo**.
>
> Come lavorare: parti da `origin/develop` in una copia separata, commit piccoli, push su `develop`; su `main` solo
> se te lo chiedo. Prima di ogni push controlla che il gioco **si carichi davvero** fino in fondo: la 0.4.5 è andata
> online rotta perché non è stato fatto. Se una prova fallisce dillo chiaramente e non pubblicare. Se devi misurare
> le prestazioni avvisami prima, perché devo chiudere Chrome e Zen e non usare il Mac.
>
> Rispondi in italiano, breve e senza gergo. Modello consigliato: Sonnet 5.6 per censimento e ricerca, Opus 5.6
> quando inserisci i modelli.

## Da sapere (per chi riprende)

- La cartella principale `bologna-3d` è su `develop` ma indietro: fare `git pull` prima di leggerla.
- `CHANGELOG-next.json` ha righe di sola pianificazione: toglierle prima della prossima release.
- Il piano accetta solo versioni a tre numeri. Verso `main` GitHub controlla anche la misura delle prestazioni.

## Scelte dell'autore (30/12, ricerca finita: si riparte dall'inserimento)

Originali già scaricati, fuori dal repo: `~/bologna-3d-originali/` (`vinish/`, `sketchfab/`; 50 file).

**Sketchfab (12, CC BY 4.0; autore dal link nella pagina di ogni modello, versione GLB 1k):**
DanielZhabotinsky: Ace '11, Compact '07, Kiri '10, Urban '10, Sialia SW '68, Fairheaven SW '84 e '80 ·
aduong278: 1981 Baird Paella · anserkon: Generic USA/EU Station wagon · comrade1280: Generic passenger car pack
(10 auto in un file, da separare) · sgrosjean: Kei Truck · Tomasoo: Audi A4 B5.5 Avant.
Vanno tolti stemmi e marchi (le mesh `Carbadges` di Zhabotinsky, gli anelli dell'Audi).

**Vinish (38, CC BY 4.0):** 8 furgoni (tetto alto, doppia cabina, pulmino, artigiano, frigo, traslochi, camper
d'epoca, autocaravan); 4 consegne (furgone pacchi lungo, furgoncino elettrico, due e-bike); triciclo, robot,
carrello postale, carrello portapacchi e roll container come **oggetti fisici** (props); 12 tra pulmini e autobus;
9 camion (motrice, muso lungo, frigo, cassonato, cisterna, gru, legname, rifiuti, carro attrezzi).
Le tre auto elettriche sono **scartate**: stesse carrozzerie di citycar, compatta e grande SUV già nel gioco.

**Regole dell'autore per l'inserimento**
- Le varianti **non** aumentano la quantità: il peso nel traffico si decide per categoria (furgoni, consegne,
  camion, autobus) e le varianti se lo dividono. La città non deve riempirsi di furgoni.
- Sull'IA: si usano; Vinish dichiara solo di costruire i modelli «in code».
- Autobus: cercati TPER e pulmini emiliani con licenza libera, non ce ne sono; si usano i Vinish. Oggi gli autobus
  li disegna il gioco: sostituirli (linee, fermate, porte, passeggeri) è un lavoro a sé, da fare dopo le auto.

**Da tenere d'occhio:** 50 modelli in più pesano su download, caricamento e memoria. Caricare solo quando servono
quelli rari e misurare prima e dopo (avvisando l'autore).

## Avanzamento dell'inserimento

- [x] `everyday-hatchback` (Ace '11) e `nineties-estate` (Audi, senza marchi): `tools/convert-vehicle.mjs` (una ricetta per
  modello; `ucb(...)` vale per tutte le auto di Zhabotinsky), poi `tools/build-vehicles.mjs 1 models/cars <file>`.
  Visuale interna (strada / orizzonte): 86% / 91% e 77% / 87%.
- [x] Le altre di Zhabotinsky, con la stessa ricetta.
- [x] `kei-truck` (Kei Truck): volante e cruscotto c'erano, uniti alla cabina. La portiera lasciata aperta è chiusa, l'altra è
  ricavata per simmetria, la sponda di dietro si abbassa. Nell'originale mancano i fanali posteriori.
- [ ] **Fuori, decide l'autore** (guardati uno per uno dentro l'abitacolo): station wagon generica: sedili e porte, ma niente
  volante né cruscotto (davanti si vede il vano motore vuoto); Baird Paella: abitacolo vuoto, solo il pavimento; pacchetto di
  10 auto: al posto dell'interno c'è un piano nero all'altezza dei finestrini, con mezzo cerchio di volante e gli schienali tagliati.
- [x] Vinish: 8 furgoni, furgone dei pacchi e furgoncino elettrico, 9 camion (`tools/build-vehicles.mjs 0.22`). Scritte e
  pittogrammi tolti; `POSE` abbassa il tetto del camper e ripiega la gru. Pesi divisi per categoria: furgoni 5, consegne 0,9,
  camion 2,1, come prima; i più rari sono i due camion americani (0,01).
- [ ] Vinish ancora da fare: e-bike delle consegne, triciclo, oggetti fisici, autobus.
- Il caricamento prepara tutti i modelli all'avvio, anche i rari: 20 file in più, circa 8,7 MB. Da decidere se caricarli dopo.
- `panel-van`, inserito prima, ha ancora un rettangolo grigio sulla fiancata (la scritta diventata tinta piatta): l'originale non
  è nella cartella; ripassandolo con lo strumento di adesso sparisce.
- Finché le familiari sono poche, chi è `estate` nel traffico prende anche i modelli `saloon` (`dress` in
  `lib/vehicles-ai.js`): da togliere quando ci sono tutte.
- Corretto strada facendo in `prepare()`: ogni materiale di una ruota contava come ruota a sé (fino a 48 per auto); i
  pezzi disegnati per un'auto vicina scendono in media da 27 a 14.
- Corretto: strumenti e mani del guidatore seguono la carrozzeria sulle molle (`layers/firstperson.js`); senza `Screens`
  nel file, il quadro si appoggia sul cruscotto vero (`face` in `prepare()`).
- Vano motore vuoto a cofano tolto: **va bene così** (autore, 30/12). Negli originali Vinish il motore non c'è.
- Inserite altre sei di Zhabotinsky: `tiny-two-seater`, `compact-sedan`, `compact-crossover`, `sixties-estate`,
  `eighties-estate`, `woodside-estate` (le ultime tre rare nel traffico).
- Strumenti e navigatore: `dashPanels` in `lib/model-cars.js` li appoggia al cruscotto come è disegnato per chi guida.
  Il navigatore va sullo schermo centrale del modello; dove manca, si chiede con `nav: true` (solo auto moderne).
- Occhi di chi guida sotto il bordo del parabrezza nelle auto col tetto (`covered` in `prepare()`): il tetto si alza al massimo
  del 23% (prima fino a 2,3 volte) e solo a visuale interna attiva, non mentre si sale.
