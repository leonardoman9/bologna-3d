# Controllo di tutti i mezzi (31/12, per la 0.5.0)

Undici foto per ogni mezzo con `node test/veicoli-foto.mjs`: fuori, dietro, portiera aperta, rotto, riparato, posto di guida fermo, sguardo alle gambe, in velocità, da fuori con chi guida, capovolto, forma leggera da lontano. Guardate una per una. Nessun errore in console.

**Corretto nella regola comune, quindi per tutti:** forme leggere piene di schegge scure (saldate prima di alleggerirle); volanti di metallo bianchi; griglie cromate bianche; colore dato alla faccia interna dei pannelli.

**Limiti che restano:** con i colpi medi le ammaccature si notano poco; auto capovolta: appoggia davvero sul tetto (misurato), sembra sollevata perché l’abitacolo è più stretto del resto.

| Mezzo | Modello | Esito |
|---|---|---|
| Citycar rétro | `retro-city-car` | a posto |
| Compatta sportiva | `hot-hatchback` | a posto |
| Utilitaria | `everyday-hatchback` | a posto |
| Due posti | `tiny-two-seater` | a posto |
| Berlina compatta | `compact-sedan` | a posto |
| SUV compatto | `compact-crossover` | a posto |
| Familiare anni ’90 | `nineties-estate` | a posto |
| Familiare anni ’60 | `sixties-estate` | a posto |
| Familiare americana | `eighties-estate` | a posto |
| Familiare col legno | `woodside-estate` | a posto |
| Berlina di lusso | `executive-sedan` | a posto |
| Berlina sportiva | `sport-sedan` | a posto |
| Elettrica | `electric-fastback` | schermo grande: è così nel modello |
| Limousine | `luxury-limousine` | a posto |
| Grande SUV | `luxury-suv` | a posto |
| Fuoristrada | `boxy-off-roader` | non si capovolge con la spinta della prova: normale, è alto e pesante |
| Coupé americana | `muscle-coupe` | a posto |
| Gran turismo | `grand-tourer` | a posto |
| Coupé sportiva | `rear-engine-sports-coupe` | a posto |
| Supercar | `mid-engine-supercar` | a posto |
| Taxi | `city-taxi` | a posto |
| Auto della polizia | `police-pursuit-saloon` | a posto |
| Pick-up | `luxury-crew-cab-pickup` | a posto |
| Pick-up fuoristrada | `desert-performance-pickup` | a posto |
| Camper | `camper-van` | a posto |
| Cabriolet | `modern-luxury-convertible` | a posto |
| Spider | `modern-sports-roadster` | a posto |
| Cabrio anni ’60 | `sixties-gt-convertible` | a posto |
| Roadster anni ’50 | `fifties-sports-roadster` | a posto |
| Cabrio con le pinne | `grand-fin-convertible` | a posto |
| Cabrio anni ’70 | `seventies-luxury-convertible` | a posto |
| Spider elettrica | `electric-grand-roadster` | a posto |
| Coupé fastback | `steel-blue-fastback` | a posto |
| Grande coupé | `champagne-grand-coupe` | corretto il volante bianco |
| Coupé familiare | `forest-shooting-brake` | a posto |
| Coupé ribassata | `teal-street-tuner` | a posto |
| Coupé anni ’80 | `white-folded-coupe` | a posto |
| Coupé elettrica | `silver-electric-coupe` | a posto |
| Coupé a muso lungo | `scarlet-long-nose` | corretto il volante bianco |
| Supercar rétro | `green-modern-classic` | a posto |
| Sportiva da pista | `orange-track-special` | a posto |
| Supercar elettrica | `pearl-electric-supercar` | a posto |
| Supercar spider | `scarlet-v8-spider` | corretta: prendeva il colore solo dentro |
| Gran turismo spider | `azure-v12-grand-spider` | corretta: chiazze di altro colore da ammaccata; resta sempre blu sfumata, com’è il modello |
| Gran cabriolet | `bronze-grand-cabriolet` | corretta come sopra; da molto ammaccata si vede ancora qualche chiazza sulla fascia nera |
| Furgone | `panel-van` | a posto |
| Furgoncino | `city-van` | a posto |
| Furgone elettrico | `electric-van` | a posto |
| Furgone a tetto alto | `high-roof-van` | a posto |
| Camioncino | `kei-truck` | a posto |
| Furgone doppia cabina | `crew-van` | a posto |
| Pulmino | `passenger-van` | a posto |
| Furgone dei traslochi | `luton-van` | a posto |
| Furgone frigo | `refrigerated-van` | a posto |
| Furgone dell’artigiano | `tradesman-van` | a posto |
| Autocaravan | `motorhome` | a posto |
| Camper d’epoca | `retro-camper` | a posto |
| Furgone postale | `postal-van` | a posto |
| Furgoncino delle consegne | `electric-delivery-microvan` | a posto |
| Furgone delle consegne | `step-van` | a posto |
| Furgone dei pacchi | `walk-in-parcel-van` | a posto |
| Camion delle consegne | `box-delivery-truck` | corretto: da lontano perdeva le strisce |
| Camion telonato | `curtainside-truck` | a posto |
| Camion frigo | `refrigerated-truck` | a posto |
| Camion dei rifiuti | `garbage-truck` | a posto |
| Camion ribaltabile | `tipper-dump-truck` | a posto |
| Camion cassonato | `flatbed-truck` | corretto: da lontano spariva il pianale |
| Autocisterna | `tanker-truck` | a posto |
| Carro attrezzi | `recovery-truck` | a posto |
| Camion con gru | `crane-truck` | corretta: da lontano la gru si sformava |
| Motrice | `tractor-unit` | a posto |
| Camion del legname | `logging-truck` | a posto |
| Motrice a muso lungo | `long-nose-truck` | a posto |
| Scooter classico | `scooter` | a posto |
| Scooter da città | `city-scooter` | a posto |
| Motorino a pedali | `moped` | a posto |
| Scooter delle consegne | `food-delivery-scooter` | a posto |
| Motorino del postino | `postal-delivery-moped` | a posto |
| Moto stradale | `street-motorcycle` | a posto |
| Moto sportiva | `sport-motorcycle` | a posto |
| Moto custom | `cruiser-motorcycle` | a posto |
| Café racer | `cafe-racer` | a posto |
| Moto d’epoca | `vintage-motorcycle` | a posto |
| Moto enduro da viaggio | `adventure-motorcycle` | a posto |
| Bici da città | `porteur-front-rack-bike` | a posto |
| Bici olandese | `city-bike` | a posto |
| Mountain bike | `mountain-bike` | a posto |
| Bici da corsa | `road-bike` | a posto |
| Bici vintage | `cruiser-bike` | a posto |
| Bici a scatto fisso | `fixie-bike` | a posto |
| E-bike del corriere | `courier-e-bike` | a posto |
| E-bike delle consegne | `food-delivery-e-bike` | a posto |
| Triciclo delle consegne | `electric-cargo-trike` | a posto |
| Cargo bike | `cargo-bike` | a posto |
| Cargo bike per bambini | `family-box-bike-with-canopy` | a posto |
| Monopattino | `rental-e-scooter` | a posto |
| Monopattino fuoristrada | `off-road-e-scooter` | a posto |

## Autobus e cose dei corrieri

| Mezzo | Esito |
|---|---|
| Autobus urbano, elettrico, snodato, filobus | a posto fuori e dentro; snodato e filobus guidati, ammaccati e lasciati |
| Minibus | corretta l’insegna, che stava sopra il tetto |
| Carrello postale, carrello a mano, gabbia, robot | si urtano e cadono |
| Otto autobus rari | non inseriti |
