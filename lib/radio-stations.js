// The radios of Bologna one can tune to, on the phone and in the car: their own live streams, fetched only while they play.
// Nothing of them is copied here. Only stations whose server lets the browser filter the sound (CORS) are listed, or the
// muffled sound of a car radio could not be made. `now`: where the station says what is on, if it does.
export const STATIONS = [
  { name: 'Radio Città Fujiko', about: '103.1 FM', stream: 'https://streaming.radiocittafujiko.it:8000/rcf.mp3', site: 'https://www.radiocittafujiko.it/' },
  { name: 'Radio San Luchino', about: 'a Bologna dal 1978', stream: 'https://ssl.audio1.meway.tv/proxy/sanluchino?mp=/stream', site: 'https://www.radiosanluchino.it/' },
  { name: 'Neu Radio', about: 'web radio bolognese', stream: 'https://nr9.newradio.it/proxy/ebaruffa?mp=/stream', site: 'https://neuradio.it/', now: 'https://nr9.newradio.it:2020/json/stream/ebaruffa' },
];
// a fresh address every time: the live edge, not what was left in a cache
export const live = s => s.stream + (s.stream.includes('?') ? '&' : '?') + 't=' + Date.now();
