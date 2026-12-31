# Illuminazione dinamica (0.5.0)

## Misura finale (31/12, quattro ripetizioni alternate, MacBook Air M4, «Elevata»)

Stessi mezzi nelle due copie; cambiano luci, bagnato e pavimento di Piazza Maggiore. Numeri: `piani/perf/luci-0.5.0.json`.

| Scena | fps prima | fps dopo | p95 | scheda grafica |
|---|---|---|---|---|
| Piazza Maggiore, giorno | 46,1 | 45,0 (−2,5%) | +1,3% | +2,9% |
| Guida di notte | 40,9 | 44,9 (+9,8%) | −1,4% | +5,5% |
| Guida con pioggia | 41,6 | 42,3 (+1,6%) | −0,3% | −0,8% |
| Scoppi di notte | 40,4 | 39,1 (−3,2%) | +0,9% | +18,3% |

Il Mac scalda e rallenta durante la misura: le differenze di pochi punti (anche il +9,8%) sono dentro l'oscillazione. In Piazza Maggiore però la copia nuova è stata più lenta in tutte e quattro le coppie: il giorno non è del tutto invariato. Il costo degli scoppi per la scheda grafica è quello da guardare se si vuole alleggerire.
