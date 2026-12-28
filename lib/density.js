// How busy the streets are: chosen in the menu (Impostazioni > Densità), read by people and traffic.
// 0 bassa, 1 media, 2 alta, 3 elevata. The scale is lighter than it used to be: its top level matches the old "Bassa".
export const DENSITY_NAMES = ['Bassa', 'Media', 'Alta', 'Elevata'];
// pedestrians wanted on screen, by graphics quality (0 phone, 1 slow computer, 2 normal) and density
export const PEOPLE_LIMIT = [
  [10, 16, 22, 30],
  [20, 40, 65, 95],
  [50, 100, 160, 230],
];
export const TRAFFIC_MULT = [.35, .45, .55, .7];
export const densityLevel = ctx => {
  const d = Math.round(Number(ctx?.density ?? 1));
  return Number.isNaN(d) ? 1 : Math.max(0, Math.min(3, d));
};
export const peopleLimit = ctx => { const q = Math.max(0, Math.min(2, ctx.quality ?? 2)); return Math.round(PEOPLE_LIMIT[q][densityLevel(ctx)] * (ctx.weatherCrowd ?? 1)); };   // fewer go out in bad weather
export const trafficMult = ctx => TRAFFIC_MULT[densityLevel(ctx)];

// Never an empty street: minimum walkers and motor vehicles wanted around the player, whatever the hour or quarter
export const PEOPLE_MIN = [
  [2, 3, 4, 4],
  [3, 4, 5, 7],
  [4, 6, 8, 10],
];
export const CARS_MIN = [
  [2, 3, 4, 5],
  [3, 4, 5, 7],
  [4, 6, 8, 10],
];
export const LOCAL_CARS = [
  [1, 1, 1, 2],
  [1, 1, 2, 2],
  [1, 2, 3, 4],
];
export const peopleMin = ctx => PEOPLE_MIN[Math.max(0, Math.min(2, ctx.quality ?? 2))][densityLevel(ctx)];
export const carsMin = ctx => CARS_MIN[Math.max(0, Math.min(2, ctx.quality ?? 2))][densityLevel(ctx)];
export const localCars = ctx => LOCAL_CARS[Math.max(0, Math.min(2, ctx.quality ?? 2))][densityLevel(ctx)];
// While travelling fast, the road ahead deserves a little more than the standing minimum, so that new quarters
// are already alive when they enter the view. It scales with the same quality/density tables and fades to the
// ordinary minimum at walking pace.
export const movingPeopleMin = (ctx, speed) => { const m = peopleMin(ctx); return speed > 2 ? m + Math.round(m * .5 * Math.min(1, speed / 5)) : m; };

// The station has its own crowd: travellers below the street and on the platforms and squares above it.
// Same density levels and graphics quality as the street tables.
export const STATION_UNDER_WANT = [20, 40, 65, 90];
export const STATION_SURF_WANT = [10, 18, 28, 40];
export const STATION_SHARE = [.35, .65, 1];
