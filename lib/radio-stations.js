// The radios one can tune to (of Bologna, and three from elsewhere in Italy), on the phone and in the car: their own live streams, fetched only while they play.
// Nothing of them is copied here: not the logos either (`badge.url`, asked by lib/radio-wheel.js of the station's site, or of
// Wikimedia Commons for Fujiko, whose site refuses to serve its images to other pages). The muffled sound of a car radio needs a server that lets the browser filter the sound
// (CORS); where it does not (`raw`) the station is played as it comes, only louder or fainter. `now`: where the station says what is on, if it
// lets a web page read it, and `read` how to take it out of the answer (San Luchino does not). `lufs`: how loud the station
// is as it comes, measured over 100 s of its stream (ffmpeg ebur128, nothing saved), for lib/radio-level.js.
export const STATIONS = [
  { name: 'Radio Città Fujiko', badge: { color: '#7a3b8f', cut: 'ground', keep: .77, glow: 'light', url: 'https://upload.wikimedia.org/wikipedia/commons/4/49/Radiocittafujiko.png' }, about: '103.1 FM', stream: 'https://streaming.radiocittafujiko.it:8000/rcf.mp3', lufs: -13, site: 'https://www.radiocittafujiko.it/',
    now: 'https://streaming.radiocittafujiko.it:8000/status-json.xsl', read: j => { const all = [j.icestats?.source].flat(), s = all.find(q => q?.listenurl?.endsWith('.ogg')); return s ? [s.artist, s.title].filter(Boolean).join(' - ') : ''; } },      // (the .ogg mount spells accents and kanji right)
  { name: 'Radio San Luchino', badge: { color: '#1b2a48', url: 'https://www.radiosanluchino.it/wp-content/uploads/2026/05/logo_radiosanluchino-300x72.png' }, about: 'a Bologna dal 1978', stream: 'https://ssl.audio1.meway.tv/proxy/sanluchino?mp=/stream', lufs: -9.5, site: 'https://www.radiosanluchino.it/' },
  { name: 'Neu Radio', badge: { color: '#2f6f62', glow: 'light', url: 'https://neuradio.it/wp-content/uploads/2024/04/cropped-favicon_black-270x270.png' }, about: 'web radio bolognese', stream: 'https://nr9.newradio.it/proxy/ebaruffa?mp=/stream', lufs: -12, site: 'https://neuradio.it/', now: 'https://nr9.newradio.it:2020/json/stream/ebaruffa', read: j => j.nowplaying },
  { name: 'Radio Onda Rossa', badge: { color: '#b3161b', glow: 'light', url: 'https://www.ondarossa.info/themes/custom/ror2010/img/logo.png' }, about: 'da Roma', stream: 'https://s.streampunk.cc/ondarossa.mp3', lufs: -21, site: 'https://www.ondarossa.info/', raw: true },
  { name: 'Radio Onda d’Urto', badge: { color: '#3b3b40', glow: 'light', url: 'https://www.radiondadurto.org/wp-content/uploads/2019/04/cropped-LOGO_RADIO_GATTO-NERO-270x270.png' }, about: 'da Brescia', stream: 'https://hochimin.urtostream.org:8443/radiondadurto.mp3', lufs: -24.6, site: 'https://www.radiondadurto.org/' },
  { name: 'Radio Sherwood', badge: { color: '#8a6a12', cut: 'circle', url: 'https://www.sherwood.it/img/logo_fb_share.jpg' }, about: 'da Padova', stream: 'https://radiosherwood.ice.infomaniak.ch/radiosherwood-96.mp3', lufs: -9.6, site: 'https://www.sherwood.it/' },
];
// a fresh address every time: the live edge, not what was left in a cache
export const live = s => /^(blob|data):/.test(s.stream) ? s.stream : s.stream + (s.stream.includes('?') ? '&' : '?') + 't=' + Date.now();
// the volume of a `raw` station, which does not go through the game's mixer: silent with it (sound off, pause, hidden tab).
// The mixer's limiter also lifts what passes through it by about 3 dB at radio levels (measured): the same is given here.
export const LIFT = 1.4;
export const rawVolume = (ctx, v) => Math.min(1, v * LIFT * (ctx.audio?.level ?? 0));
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
