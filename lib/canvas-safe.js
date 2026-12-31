// Signs, posters, paintings and every other picture the game draws for itself are canvases, a few hundred of them. A
// browser keeps such canvases on the graphics card, and when the card is short of memory it drops what is in them without
// a word: no error, no "context lost", only blank or black signs and paintings (153 of 429 after three minutes on a card
// of 4 GB). A canvas asked for with `willReadFrequently` stays in ordinary memory and is never emptied. Those already in the
// page (map, compass, phone) are redrawn all the time and are left as the browser wants them. To be imported first.
const P = typeof HTMLCanvasElement === 'undefined' ? null : HTMLCanvasElement.prototype;
if (P && !P.getContext.safe) {
  const own = P.getContext;
  P.getContext = function (kind, options) { return own.call(this, kind, kind === '2d' && !this.isConnected ? { willReadFrequently: true, ...options } : options); };
  P.getContext.safe = true;
}
