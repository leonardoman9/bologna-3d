// Sign looks copied from the real fronts of the Quadrilatero, name by name (the game name is bent, the look is real).
// Format: STYLE['name in the game'] = [background, ink, font, [line 1, line 2?], medallion?]
//   font: SERIF, SANS or SCRIPT (italic serif). Two lines: the first big, the second small. medallion: a ring on the left.
// Source for each entry: Google Street View / photos seen by hand on 26/12/2026 (see piani/via-pescherie-vecchie.md, 2c-2f).
const SERIF = 'Palatino,"Book Antiqua",Georgia,serif', SANS = '"Gill Sans",Optima,Helvetica,sans-serif';
export const SCRIPT = SERIF + '#italic';      // marker: drawn in italic (the font string has no room for the style)
export const STYLE = {
  'Salumeria Simeoni': ['#121212', '#f1e8d2', SERIF, ['SIMEONI', 'salumeria · gastronomia']], 'Salumeria Simeoni Laboratorio': ['#121212', '#f1e8d2', SERIF, ['SIMEONI', 'salumeria · laboratorio']],
  'Antica Aguzzeria del Cavalletto': ['#1d4535', '#d9b455', SERIF, ['ANTICA AGUZZERIA', 'DEL CAVALLETTO']], 'Baita dei Formaggi': ['#5a1f18', '#f0e2c0', SCRIPT, ['La Baita', 'ristorante · gastronomia'], true],
  'Zerocinquantotto': ['#6a1f2a', '#f0e6d0', SANS, ['058', 'tigelleria'], false], 'Zerocinquantino': ['#6a1f2a', '#f0e6d0', SANS, ['058', 'tigelleria'], false],
  'Forno Atto': ['#2a1a10', '#e0c070', SERIF, ['PAOLO ATTO & FIGLI', 'PANIFICIO']], 'Pane & Pasta': ['#c4402a', '#f0cf70', SERIF, ['PANE & PASTA']], 'La Frasca al Vicoletto': ['#1c1510', '#e8803a', SCRIPT, ['La Frasca', 'al vicoletto']],
  // seen on 26/12/2026 (Google Maps photos); 'supposto' = only the interior / a thumbnail / the kind of place was seen
  'Drogheria Eliso': ['#3a2214', '#efe6d0', SERIF, ['ELISO', 'drogheria · gastronomia']],
  'Vanchi': ['#14213d', '#f4efe4', SCRIPT, ['Vanchi', 'cioccolato · gelato']],
  'Roccotti': ['#111111', '#d4b060', SERIF, ['ROCCOTTI', 'artigiano del cioccolato']],
  'Eatally Bologna': ['#1c1a18', '#f2eee6', SANS, ['EATALLY', 'alti cibi']],
  'Libreria Nanno': ['#161614', '#f0ead8', SERIF, ['A. NANNO', 'libreria antiquaria']],
  'Librerie Coup': ['#b3261e', '#fbf5e8', SANS, ['COUP', 'librerie · caffè']],
  'Rossopomodorino': ['#a82a1e', '#f6ecd8', SCRIPT, ['Rossopomodorino', 'pizza napoletana']],
  'Signorvini': ['#1b1b1b', '#e8dcc0', SANS, ['SIGNORVINI', 'enoteca']],
  'Macelleria Agnolotto': ['#f2ede0', '#8a1f1f', SERIF, ['AGNOLOTTO & BIGNAMI', 'macelleria']],
  'Pescheria del Padiglione': ['#2c6a73', '#f2efe4', SANS, ['PESCHERIA', 'DEL PADIGLIONE']],
  // second round (26/12/2026): the street fronts are almost all hidden by awnings in the Street View photos, so most of these are 'supposto' (see plan 2g)
  'Birrona': ['#2a1c10', '#e8b84a', SERIF, ['BIRRONA', 'birreria · panini']], 'Caffè del Mercatino': ['#1f3a2e', '#efe4c8', SERIF, ['CAFFÈ DEL MERCATINO', 'bar · tavola calda']],
  'Barettino': ['#7a2a22', '#f2e6cc', SCRIPT, ['Barettino', 'bar']], 'Dante Zanotti': ['#f0ead8', '#2a2a28', SERIF, ['DANTE ZANOTTI', 'salumi · formaggi']],
  'Cecchinelli': ['#1c2a44', '#efe6d2', SERIF, ['CECCHINELLI', 'dal 1920']], 'Kasbah': ['#5a2a52', '#f0c968', SCRIPT, ['Kasbah', 'spezie · artigianato']],
  'Macelleria Gheri': ['#f2ede0', '#7a1d1d', SERIF, ['MACELLERIA GHERI', 'carni scelte']], 'Frutta e Verdura': ['#2f6a35', '#f6f0d8', SANS, ['FRUTTA E VERDURA', 'prodotti freschi']],
  'Bardolli': ['#2f6a35', '#f6f0d8', SERIF, ['BARDOLLI', 'frutta · verdura']], 'Bar Ferro': ['#1f6f6a', '#f4efe2', SANS, ['BAR FERRO', 'caffè · panini']],
  'Assut': ['#a8352a', '#f6ecd8', SANS, ['ASSUT', 'gastronomia']], 'Mercato di Mezzo': ['#26231f', '#e8dcc0', SERIF, ['MERCATO DI MEZZO', 'botteghe · cucina']],
  'Pizza al Taglio': ['#b8452a', '#f8efd8', SANS, ['PIZZA AL TAGLIO', 'forno']], 'Albergo delle Drapperine': ['#1c2a3a', '#e6d9b4', SERIF, ['ALBERGO DELLE DRAPPERINE']],
  'Raviolame vario': ['#f3ecd6', '#6a2a1a', SCRIPT, ['Raviolame vario', 'pasta fresca']], 'Drappelli': ['#6a1f2a', '#f0e6d0', SERIF, ['DRAPPELLI', 'bar · caffè']],
  'Fiori Drapperie': ['#2d5a3a', '#f4ead6', SCRIPT, ['Fiori Drapperie', 'fiori · piante']], 'Regina Sophie': ['#1c1a18', '#dcc27a', SERIF, ['REGINA SOPHIE', 'ristorante']],
  'Bell’Avita': ['#2b1a12', '#e8d8b0', SCRIPT, ['Bell’Avita', 'caffè · cocktail']], 'Brookfield': ['#14213d', '#efe8d6', SERIF, ['BROOKFIELD', 'abbigliamento uomo']],
  'WP Stor': ['#111111', '#f2f2ee', SANS, ['WP STOR', 'abbigliamento']], 'Cinto': ['#e8e2d4', '#1a1a1a', SANS, ['CINTO', 'moda']], 'Momini': ['#2a2a2a', '#e6d9b4', SERIF, ['MOMINI', 'abbigliamento']],
  'Woolrick': ['#1f3a2e', '#efe6d0', SERIF, ['WOOLRICK', 'abbigliamento']], 'Borbonesi': ['#14213d', '#d9b455', SERIF, ['BORBONESI', 'dal 1900']],
  'Luciana Conte': ['#efe8da', '#3a2a2a', SCRIPT, ['Luciana Conte', 'moda donna']], 'Atipiche': ['#111111', '#f0e8e0', SANS, ['ATIPICHE', 'moda']],
  'Melenga': ['#7a1d24', '#f2e6cc', SERIF, ['MELENGA', 'gastronomia']], 'Ottica Paoletto': ['#1a1a1a', '#e8e8e4', SANS, ['OTTICA PAOLETTO']],
  'Tommy Hilfinger': ['#14213d', '#f6f6f2', SANS, ['TOMMY HILFINGER']], 'Polo Ralf Laurent': ['#10243f', '#f0ead8', SERIF, ['POLO RALF LAURENT']],
  'Bottega della Luna': ['#2a2a4a', '#e8d9a0', SCRIPT, ['Bottega della Luna', 'regali · artigianato']], 'Rosarosa bistrot': ['#c46a78', '#fbf2e6', SCRIPT, ['Rosarosa', 'bistrot']],
  'Camprer': ['#e6e0d0', '#7a1d1d', SANS, ['CAMPRER']], 'Trattoria Gianna': ['#5a1f18', '#f0e2c0', SERIF, ['TRATTORIA GIANNA', 'cucina bolognese']],
  'Panificio Armando Priore': ['#2a1a10', '#e0c070', SERIF, ['ARMANDO PRIORE', 'PANIFICIO']], 'Pim Local': ['#1b1b1b', '#e8e0cc', SANS, ['PIM LOCAL']],
  'Nove24': ['#0e0e0e', '#d4b060', SANS, ['NOVE24', 'gioielli']], 'Il calice': ['#3a1a24', '#e8d8b8', SCRIPT, ['Il Calice', 'enoteca · bar']],
  'Stringhetto': ['#3a2214', '#f0dcc0', SERIF, ['STRINGHETTO', 'pasticceria']], 'Carobbi': ['#101a2a', '#d4b060', SERIF, ['CAROBBI', 'gioielleria']],
  'Giustini': ['#f2ede0', '#6a1f1f', SERIF, ['GIUSTINI', 'salumeria']], 'NAV!': ['#d83a2a', '#fff6e6', SANS, ['NAV!']], 'Bruscello': ['#2a1a10', '#e8c070', SERIF, ['BRUSCELLO', 'ristorante']],
  'Fleur du Vino': ['#2a1c30', '#e0cfa0', SCRIPT, ['Fleur du Vino', 'ristorante · vini']], 'Roberto Caffettino': ['#3a2214', '#efe0c0', SERIF, ['CAFFETTINO', 'caffè']],
  'Caffè Tabacchi': ['#1f3a2e', '#efe4c8', SERIF, ['CAFFÈ TABACCHI']], 'Otelo': ['#5a1f18', '#f0e2c0', SERIF, ['OTELO', 'caffè · bar']],
  'Farmacia SS. Annunziata': ['#f4f0e4', '#1f6a3a', SERIF, ['FARMACIA', 'SS. ANNUNZIATA']], 'Osteria del Podestino': ['#2a1a10', '#e8b84a', SCRIPT, ['Osteria del Podestino']],
  'Caffè degli Orafi': ['#1c2a44', '#e6d9b4', SERIF, ['CAFFÈ DEGLI ORAFI']], 'Bottega del caffè': ['#3a2214', '#f0e0c0', SANS, ['BOTTEGA DEL CAFFÈ', 'torrefazione']],
  'Murtadellina': ['#a82a1e', '#f6ecd8', SCRIPT, ['Murtadellina', 'mortadella · panini']], 'Tigelleria Tigellone': ['#5a2a18', '#f2e2c0', SERIF, ['TIGELLERIA', 'TIGELLONE']],
  'Coine': ['#111111', '#f0f0ec', SANS, ['COINE', 'abbigliamento']], 'Piadineria la Piadina': ['#c4402a', '#fff0d0', SANS, ['LA PIADINA', 'piadineria']],
  'Osteria del Sale': ['#241a14', '#e8d8b0', SERIF, ['OSTERIA DEL SALE']],
};
