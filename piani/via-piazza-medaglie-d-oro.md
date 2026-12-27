# Piazza delle Medaglie d'Oro (piazzale e facciata) — piano del blocco 6

Coordinate di stazione `u, d` (`lib/station-plan.js`, `at(u,d)`): `u` verso est, `d` positivo verso i binari, il piazzale è `d < 0`.

**Fonti** (rilevate il 26/12/2026): OpenStreetMap (Overpass); foto Wikimedia Commons (2005, 2007, 2023, 2026); poche viste a mano di Street View (ago 2026 da via Pietramellara, mar 2017 e mag 2016 nel piazzale); schermate del gioco da :8150. Le foto sono solo riferimento, fuori dal repo. **V** = verificato, **S** = supposto.

## 1. Scheda

| | Dato | |
|---|---|---|
| Sagoma | u -32 … 70, d 0 (portico a -5,2) … -70; oltre c'è via Pietramellara (d -66 … -84, senso unico, 3 corsie) | V OSM |
| Carreggiate | anello di corsie a senso unico: davanti al portico d ≈ -10 e -18,6; lato est u ≈ 49,5 e 60,8; lato ovest u ≈ -10 e -23; traverso d ≈ -31 | V OSM 149899452, 106233449, 1122768745, 454018413, 455320423 |
| Taxi | fila a ovest, u -26,5 … -21, d -52 … -30, scritta gialla TAXI a terra | V OSM 447736853, SV 2016 |
| Giardino | al centro: aiuola tonda rialzata (ex fontana dei caduti della Direttissima) u 10,2 … 28,4, d -53,7 … -41,2; quattro aiuole d'angolo (u 2 … 8 e 31 … 36,5; d -46 … -38 e -59 … -51) con un albero ciascuna | V OSM 149899463/8/9/70/74 |
| Pavimento | cubetti di porfido a ventagli; scivoli/gradoni di marmo bianco attorno all'aiuola; strisce chiare su cubetti davanti alla porta centrale; asfalto sulle corsie; marciapiedi con cordolo | V SV, Commons |
| Fermate | A (49,5,-43,8) linea 3; B (38,8,-27,8) 5; C (6,4,-18,6) 1; D (0,6,-27,8) 7; E (-10,2,-43,3) 9; sul viale J, K, H, M, F, L | V OSM |
| Carattere | piazzale di arrivo affollato, bus rossi, taxi bianchi, pensiline bordeaux, dieci pennoni | V |

## 2. Schema (nord = binari, in alto)

```
 u:   -32        -23  -17 -10      2    10        28   36     45  50    58  61    70
 d=0   ala ovest  |                [ portico 8 colonne u 0..38,5 ]          ala est
 -10   ...........|======================= corsia davanti al portico ===============|
 -13              |               pens.(3,6..11,6)      pens.(29,3..37,4)          |
 -18              |        ====== corsia interna (C) ==========                    |
 -25              |          pens. d'angolo            pens. d'angolo             |
 -31              |        ====== traverso, strisce al centro u 19 ======         |
 -35     T        P          panche u 8..30                                  P    |
 -45     A        E   aiuole   ( pennoni + ruota )   aiuole      A(3)        E    |
 -55     X        N   alberi   ( aiuola centrale )   alberi  pens.(15..23)   N    |
 -66   =================================== via Pietramellara =====================
```
Pensiline lunghe: ovest u -17,6 … -16, d -52 … -35; est u 57,5 … 59,2, d -52 … -35 (V OSM).

## 3. Cosa c'è nel gioco e cosa non torna

| Nel gioco (schermate) | Realtà |
|---|---|
| Il piazzale fra le corsie è **prato verde** | tutto selciato; verde solo nelle cinque aiuole |
| Al centro un **busto** su piedistallo | grande **ruota di bronzo** «La vita che continua» / «La ruota spezzata» (A. Piazzesi, 1986), dentro l'aiuola rialzata, con i **dieci pennoni** |
| Nessun pennone | 10 pennoni verde acqua, bandiere europee e italiane alternate, in due archi: u 12,8 … 16,3 e 22,2 … 25,6, d -48 … -52 (V OSM) |
| Pensiline generiche in vetro | pensiline **bordeaux** col tetto curvo, fondo a pannelli pubblicitari, panca |
| Bici RideBolo dentro il prato davanti all'aiuola | stallo su asfalto u 22 … 43, d -46 … -26 (V OSM 322432629) |
| Scritta grande «BOLOGNA CENTRALE» sul cornicione del portico | **non c'è** (V foto 2023, SV 2026): c'è solo il riquadro dell'orologio digitale con lo stemma sopra |
| Nessun paletto | file di paletti grigi col pomello ai due capi delle strisce e lungo i marciapiedi |
| Insegna e luogo «Burger King» | «Burger Kong» |

Già giusti: facciata (8 finestre bifore, 8 colonne, balcone con fioriere, tre bandiere, due orologi laterali, orologio digitale), ali con pensiline di ferro, fila taxi viva, alberi delle aiuole, panche.

## 4. Edifici e accessibilità

- **Facciata**: togliere la scritta; aggiungere lo stemma sopra il riquadro digitale (forma di fantasia, mai il logo FS ricalcato); lanterne a muro fra le porte (V foto 2023). Il colore nella foto di ago 2026 è più chiaro (crema) che nel 2023: **S** (può essere la luce): si lascia il giallo attuale salvo tua indicazione.
- **Porte, atrio, bar, padiglioni**: già percorribili; nessun interno nuovo in questo blocco.
- **Fronte sud** (hotel rossi e gialli, albergo bianco a ovest): sono edifici generici; rifarli è fuori da questo blocco (solo insegne alterate sul tetto, priorità «dopo»).

## 5. Arredi (tutti fisici)

| Oggetto | Dove | Esiste? | |
|---|---|---|---|
| Ruota di bronzo | (22,2, -47,8) | nuovo, memoriale | V posizione OSM, forma da SV |
| Seconda scultura in bronzo «A ricordo vittime…» | (16,5, -47,8) | nuovo, memoriale | S: forse è lo stesso monumento mappato due volte |
| 10 pennoni con bandiere che sventolano | vedi sopra | nuovo | V; altezza 12 m S |
| Aiuola rialzata con cordolo tondo e gradoni bianchi | u 10 … 28, d -54 … -41 | nuovo | V; altezze S (0,45 m) |
| Pensiline bordeaux | 7 posizioni OSM (vedi §2 e 447736945-51) | modello nuovo | V |
| Paletti | capi delle strisce (19, -31 e -13) e bordo marciapiedi | modello da riusare se c'è | V foto; passo S (1,6 m) |
| Panche | d -34,7: u 12,2, 15, 25,3, 28; (30,5,-36), (30,6,-40), (8,4,-40), (9,7,-36) | esistono | V OSM |
| Cestini | (9,6,-51,5), (29,5,-51), (70,-34), (-31,-37) | esistono | V OSM |
| Lampioni alti a disco | 4: angoli del giardino e isola centrale | nuovo | V forma; posizioni S |
| Cartello P + bici, sensi vietati, frecce | capi delle corsie | art nuova | V tipo; posizioni S |
| Totem arancione bike sharing, totem biglietti «Aerobuss» | stallo bici; pensilina est | nuovo | S posizioni |
| Defibrillatore | (34,7, -38,7) | nuovo, piccolo | V OSM |
| Scritta TAXI e linee gialle | corsia ovest | art a terra | V SV |

## 6. Nomi storpiati

| Vero | Nel gioco |
|---|---|
| Burger King | Burger Kong |
| Aerobus | Aerobuss |
| TPER | Tperr (già in uso) |
| VYTA | VYTTA (già in uso) |
| RideMovi | RideBolo (già in uso) |
| Despar | Desparr |
| Sixt | Sixxt |
| KFC | KFG |
| Mercure Hotel | Mercur Hotel |
| Starhotels Excelsior | Starhotel Excelsiur |
| OVS (teli sul portico) | non si mettono (pubblicità temporanea) |

Restano veri: nomi di piazza e vie, numeri delle linee, la dedica del memoriale.

## 7. Materiali

Porfido a ventagli (canvas 512, ripetuto), marmo bianco venato per i gradoni, asfalto già della città, cordoli in pietra grigia, bordeaux opaco delle pensiline, vernice verde acqua dei pennoni, bronzo scuro della ruota.

## 8. Vita

- Persone nel piazzale (S): 7–9 e 17–19 circa 60, giorno 35, sera 15, notte 4; molti con trolley, code alle pensiline, gente seduta sul bordo dell'aiuola (V SV).
- Bus alle fermate A–E (già dalle linee); taxi: la fila viva esistente.
- Di notte: lampioni, lanterne del portico, orologio digitale, pensiline illuminate. Nel fine settimana come il giorno, senza punta del mattino (S).
- Suoni: quelli di città; niente campioni nuovi.

## 9. Distruttibilità

| Oggetto | Cosa lo rompe | Come | Resta solido / torna |
|---|---|---|---|
| Paletti, cartelli, cestini, totem | auto, razzi, calci | si piegano o volano | tornano come gli altri arredi |
| Pensiline | auto, razzi | vetri in schegge, montanti e tetto volano | tornano |
| Pennoni | auto, razzi | il palo cade con la bandiera | la base resta; tornano |
| Lampioni alti | come i lampioni della città | cadono | tornano |
| Panche | urto | si spostano | — |
| Cordolo e gradoni dell'aiuola | niente | solidi (si sale e si salta) | — |
| **Ruota, scultura, lapidi, orologio fermo** | **mai** (`lib/protected.js`) | — | — |

## 10. File, prestazioni, rischi

- **Nuovi**: `lib/piazzale-plan.js` (poligoni e posizioni), `layers/piazzale.js` (pavimento, aiuola, pennoni, ruota, pensiline, paletti, cartelli), registrato in `main.js`.
- **Da toccare**: `layers/stazione.js` (via la scritta, stemma, lastricato del portico, «Burger Kong»); `lib/station-plan.js`, `lib/station-furnish.js`, `layers/poimenu.js` («Burger Kong»); `lib/station-model.js` (lanterne); `lib/transit-fixed.js` (niente pensilina generica per le fermate del piazzale); `layers/bikeshare.js` (stallo al posto giusto); `tools/build-props.mjs` + patch idempotente per togliere il busto da `data/`; `lib/protected.js`; `TODO.md`, `CHANGELOG-next.json`.
- **Prestazioni**: pavimento in una sola mesh, pensiline/paletti/pennoni uniti o istanziati, bandiere mosse dallo shader; obiettivo ≤ 15 disegni in più.
- **Rischi**: il pavimento deve stare sotto corsie e strisce della città (`renderOrder`) e non coprire le aiuole; verificare il dislivello del terreno su 70 m; i nuovi cordoli non devono bloccare la fila taxi e i bus (controllare le traiettorie di `lib/taxi-rank.js` e delle linee 1, 3, 5, 7, 9); l'erba del layer `grass.js` va tolta dove si lastrica; il busto va tolto senza rigenerare tutti i dati.

## 11. Blocchi

1. **Suolo** (porfido, marciapiedi, aiuole, gradoni, strisce, scritta TAXI) — 30–40 min.
2. **Monumento e pennoni** (via il busto, ruota, pennoni) — 25 min.
3. **Pensiline, paletti, lampioni, cartelli, stallo bici** — 40 min.
4. **Facciata e nomi** (scritta, stemma, lanterne, Burger Kong) — 15 min.

Domande per te: (a) la facciata va schiarita come nella vista di ago 2026? (b) va bene togliere la scritta «BOLOGNA CENTRALE» dal cornicione, che nella realtà non c'è?

## Stato (26/12/2026)
Fatto: selciato e isola centrale, aiuola rialzata con i gradoni, ruota di bronzo (indistruttibile), 10 pennoni e paletti (si
abbattono), pensiline bordeaux (le fermate e le due file lunghe, si rompono), scritta TAXI, stallo bici spostato, busto
tolto, facciata (scritta tolta, stemma inventato, lanterne), «Burger Kong».
Aggiunti in un secondo giro: quattro lampioni alti a disco (cadono come quelli della città), cartelli (parcheggio, dare
precedenza, attraversamenti), biglietterie automatiche («Aerobuss», «Tperr»), defibrillatore, idrante, due pali con
telecamere e cartello, paletti e biciclette sul cordolo sud dell'isola (`lib/piazzale-things.js`). Le strisce pedonali
c'erano già (dai dati). Posizioni di lampioni, cartelli, bici e totem: supposte.
Non fatto: rastrelliere (nessuna in OSM né nelle foto), facciata non schiarita.

## Passaggio verso piazza XX Settembre (senza nome nel gioco)
Fonti: OpenStreetMap (ways 1171562891, 148828923), una foto di cronaca del 2024 (solo riferimento, fuori dal repo,
cancellata). **V**: pavimento in mattoni a fasce curve colorate, struttura d'acciaio scuro con ballatoio a doghe al primo
piano, scale, tende rossicce sui negozi, fioriere, dehors. **S**: quante scale e dove, i due lati lunghi, il colore dei muri.
Il ballatoio non è percorribile oltre il pianerottolo (alloggi privati, cancello): il pavimento del gioco ha una sola quota
per punto e sotto il ballatoio si cammina (`layers/stazione-passaggio.js`).

