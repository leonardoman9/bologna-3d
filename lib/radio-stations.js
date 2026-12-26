// The radios of Bologna one can tune to, on the phone and in the car: their own live streams, fetched only while they play.
// Nothing of them is copied here. Only stations whose server lets the browser filter the sound (CORS) are listed, or the
// muffled sound of a car radio could not be made. `now`: where the station says what is on, if it
// lets a web page read it, and `read` how to take it out of the answer (San Luchino does not).
export const STATIONS = [
  { name: 'Radio Città Fujiko', about: '103.1 FM', stream: 'https://streaming.radiocittafujiko.it:8000/rcf.mp3', site: 'https://www.radiocittafujiko.it/',
    now: 'https://streaming.radiocittafujiko.it:8000/status-json.xsl', read: j => { const all = [j.icestats?.source].flat(), s = all.find(q => q?.listenurl?.endsWith('.ogg')); return s ? [s.artist, s.title].filter(Boolean).join(' - ') : ''; } },      // (the .ogg mount spells accents and kanji right)
  { name: 'Radio San Luchino', about: 'a Bologna dal 1978', stream: 'https://ssl.audio1.meway.tv/proxy/sanluchino?mp=/stream', site: 'https://www.radiosanluchino.it/' },
  { name: 'Neu Radio', about: 'web radio bolognese', stream: 'https://nr9.newradio.it/proxy/ebaruffa?mp=/stream', site: 'https://neuradio.it/', now: 'https://nr9.newradio.it:2020/json/stream/ebaruffa', read: j => j.nowplaying },
];
// a fresh address every time: the live edge, not what was left in a cache
export const live = s => s.stream + (s.stream.includes('?') ? '&' : '?') + 't=' + Date.now();
// What station i is playing, as last heard ('' if it does not say). Asked again when older than 15 s, only while somebody asks.
const heard = STATIONS.map(() => ({ text: '', at: 0 }));
export function onAir(i) {
  const s = STATIONS[i]; if (!s?.now) return '';
  const h = heard[i], t = Date.now();
  if (t - h.at > 15000) {
    if (t - h.at > 60000) h.text = '';      // left long ago: that song is over
    h.at = t; fetch(s.now, { cache: 'no-store' }).then(r => r.json()).then(j => { h.text = String(s.read(j) || '').replace(/^[-\s]+/, ''); }).catch(() => {});
  }
  return h.text;
}
