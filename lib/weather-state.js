// What the weather can be, and the few values other modules read. No three.js here.
// cover: cloud amount added to the sky (-.12 almost none .. .3), over: solid cloud deck, dark: how gloomy, fog: 0..1,
// rain / snow: how hard it falls, wind: 0..1, storm: lightning, far: fog distance in metres.
export const PRESETS = {
  clear:    { label: 'Sereno',     icon: '☀️', cover: -.14, over: 0,   dark: 0,   fog: 0,  rain: 0,   snow: 0,  wind: .12, storm: 0, far: 5000 },
  partly:   { label: 'Poco nuvoloso', icon: '⛅', cover: .08,  over: 0,   dark: .05, fog: 0,  rain: 0,   snow: 0,  wind: .25, storm: 0, far: 5000 },
  overcast: { label: 'Coperto',    icon: '☁️', cover: .3,   over: .92, dark: .25, fog: .08, rain: 0,  snow: 0,  wind: .3,  storm: 0, far: 3600 },
  rain:     { label: 'Pioggia',    icon: '🌦️', cover: .3,   over: 1,   dark: .4,  fog: .15, rain: .42, snow: 0, wind: .35, storm: 0, far: 2200 },
  storm:    { label: 'Temporale',  icon: '⛈️', cover: .3,   over: 1,   dark: .75, fog: .25, rain: 1,  snow: 0,  wind: .95, storm: 1, far: 1100 },
  fog:      { label: 'Nebbia',     icon: '🌫️', cover: 0,    over: .7,  dark: .12, fog: 1,  rain: 0,   snow: 0,  wind: .03, storm: 0, far: 105 },
  snow:     { label: 'Neve',       icon: '❄️', cover: .3,   over: 1,   dark: .12, fog: .4,  rain: 0,  snow: 1,  wind: .2,  storm: 0, far: 750 },
};
// Where the automatic cycle may go next (weights). Snow is left to the menu: the city's sun is a May one.
export const NEXT = {
  clear: { partly: 5, fog: 2 }, partly: { clear: 4, overcast: 3, fog: 1 }, overcast: { partly: 3, rain: 4, fog: 2 },
  rain: { overcast: 4, storm: 2, partly: 1, fog: 1 }, storm: { rain: 1 }, fog: { clear: 2, partly: 2, overcast: 2 }, snow: { overcast: 1 },
};
export const DURATION = { clear: [200, 360], partly: [160, 300], overcast: [100, 200], rain: [110, 220], storm: [70, 130], fog: [150, 270], snow: [150, 260] };
// Fog belongs to the early morning and the evening: how much more (or less) likely it is at this hour
export const fogHour = t => t < 9.5 || t >= 19 ? 1.5 : t < 11 || t >= 17 ? .8 : .25;
// The next weather of the automatic cycle, from `state` at the hour `t`
export function nextWeather(state, t, rnd = Math.random) {
  const to = NEXT[state], weight = k => to[k] * (k === 'fog' ? fogHour(t) : 1);
  let sum = 0, pick = 'clear'; for (const k in to) sum += weight(k);
  let r = rnd() * sum; for (const k in to) if ((r -= weight(k)) < 0) { pick = k; break; }
  return pick;
}
// Shared with the tree shader: strength of the wind that sways the crowns (1 = a calm day, as the city always was)
export const windUniform = { value: 1 };

// what every flag flies by (streetlife keeps it up to date): `phase` runs with the flapping, `blow` is the wind from 0 to 1
export const flagWind = { phase: { value: 0 }, blow: { value: .3 } };
