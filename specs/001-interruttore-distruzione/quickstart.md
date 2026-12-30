# Come si prova

1. Stage con `PORT=8150 python3 tools/serve.py` (la copia di stage va ricreata).
2. `node test/damage-switch.mjs` (nuovo): spenta, 30 razzi e 10 urti sui bersagli della
   specifica lasciano invariati fori, crateri, danno alle torri e nicchie; un lampione e un
   vetro si rompono. Riaccesa, lo stesso muro si apre.
3. `node test/run.mjs`, `node test/piani.mjs`, `node test/breach-curated.mjs`: con distruzione
   accesa tutto come prima.
4. A mano, con immagini: muro, strada, portico, torre, edificio curato, interno, stazione;
   voce del menu, ricarica, «Ripristina predefiniti»; console pulita.
