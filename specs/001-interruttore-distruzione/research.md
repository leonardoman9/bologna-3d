# Ricerca: dove entra il danno alla struttura

## Decisione 1: un solo stato, controllo in ogni funzione che rompe

**Decisione**: un modulo `lib/damage-switch.js` tiene la scelta; la leggono le poche funzioni
che cambiano la struttura.

**Perché**: il `TODO.md` chiede un solo controllo dove il danno entra, ma un punto solo non
esiste: muri, solai, crateri, torri, edifici curati e stazione hanno strade separate.

**Scartato**: filtrare in `lib/weapon-bazooka.js`, `layers/fire.js` e nei veicoli (i chiamanti):
più punti, e il prossimo chiamante sfuggirebbe. Fermare solo `store.commit`: lascia passare
crateri, torri, edifici curati e muri senza superficie registrata.

| Cosa si ferma | Funzione | Chi ci arriva |
|---|---|---|
| Muri da urti e ripiego | `hit()` in `layers/breach.js` | evento `crash`, bazooka, onda d'urto |
| Muri e solai registrati | `commitDamage()` in `lib/breach-hit.js` | bazooka, onda d'urto |
| Pavimenti e soffitti dei varchi | `breakVertical` (adattatore in `layers/breach.js`) | bazooka |
| Stanze che si approfondiscono | `deeper` (adattatore in `layers/breach.js`) | bazooka |
| Crateri | `make()` in `lib/craters.js` | bazooka |
| Torri | `hit()` in `layers/towers.js` | bazooka |
| Edifici curati | `carve()` e `breakShut()` in `lib/breach-curated.js` | bazooka, esplosioni |
| Fronti a mano | `breakthrough()` in `lib/shatter.js` | bazooka |
| Muri della stazione | taglio dei muri in `lib/binari-damage.js` | razzi, veicoli, pugni |
| Taglio di ciò che è disegnato | chiamata a `shatter()` in `lib/weapon-bazooka.js` | razzi senza muro |
| Muro dato per aperto | ramo `breach.hit` in `lib/weapon-bazooka.js` | bazooka |
| Balconi | `ctx.balconies.hit` in `layers/buildings.js` | scoppi |
| Segni e mattoni da urto | `scar()` in `layers/destruction.js` | evento `crash` |
| Colonne | `punch` e crollo in `layers/colonne.js` | pugni, urti, scoppi |

Restano accesi: arredi (`lib/indoor.js`, `layers/streetlife.js`), vetri, cartelli, pali, alberi,
tettoie, tende, tubi e insegne appesi, rotaie, danni a veicoli e persone, segni di bruciato.

## Decisione 2: la preferenza

`localStorage` `bologna-distruzione`, `'0'` se spenta; assente vale accesa. Unica per tutte le
modalità, come le altre impostazioni. «Ripristina predefiniti» la rimuove.

## Da verificare scrivendo il codice

- `lib/binari-damage.js` taglia anche cartelli e oggetti: fermare solo il taglio dei muri.
- `lib/breach-fronts.js`: controllare che si apra solo passando dalle funzioni in tabella.
- `deeper` serve anche ad aprire le porte di un varco già fatto: fermare solo le chiamate
  senza `door`.

## Decisione 3: colonne dei portici

Sono struttura: con la distruzione spenta restano intere (scelta consigliata, adottata il
29/12 passando ai task).
