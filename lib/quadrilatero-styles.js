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
};
