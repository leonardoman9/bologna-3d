# Prova sul Steam Deck (la fa l’autore)

1. In modalità desktop:
   `git clone -b feat/controller-steamdeck https://github.com/leonardoman9/bologna-3d && cd bologna-3d`
   (o `git fetch && git switch feat/controller-steamdeck` in una copia che c’è già), poi `python3 tools/serve.py`.
2. Aprire `http://127.0.0.1:8017/play/` con Chrome/Chromium. Se il browser è un Flatpak e non vede il controller:
   `flatpak override --user --filesystem=/run/udev:ro com.google.Chrome`, poi riavviarlo.
3. Aggiungere il browser a Steam e usare il profilo controller «Gamepad» (non «Desktop/mouse»).
4. Premere un tasto per far riconoscere il controller; toccare una volta lo schermo se l’audio non parte.

## Cosa provare
- A piedi: camminare, guardare, correre (L3), saltare, accovacciarsi, interagire, prendere e lanciare.
- Guida: auto, bici, tram/bus, treno; salire e scendere.
- Armi: pugni/calci anche caricati, ruota (L1), mira (L2) e fuoco, ricarica.
- Schermate: menu e tutte le sue pagine, telefono e ogni app, diario, mappa, zaino, un negozio, un bar, un
  dialogo, un tavolino (ordine e giornale), foto. Ognuna si deve chiudere con B.
- Suggerimenti: passare a mouse (trackpad) e tornare; leggibilità a 1280×800.
