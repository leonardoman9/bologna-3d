// How busy the streets are: chosen in the menu (Impostazioni > Densità), read by people and traffic.
// 0 bassa, 1 media, 2 alta, 3 elevata. The tables keep the medium level as busy as the city has always been.
export const DENSITY_NAMES = ['Bassa', 'Media', 'Alta', 'Elevata'];
// pedestrians wanted on screen, by graphics quality (0 phone, 1 slow computer, 2 normal) and density
export const PEOPLE_LIMIT = [
  [30, 60, 86, 112],
  [95, 200, 290, 380],
  [230, 450, 585, 700],
];
export const TRAFFIC_MULT = [.7, 1.45, 2, 2.6];
export const densityLevel = ctx => Math.max(0, Math.min(3, Math.round(ctx.density ?? 1)));
export const peopleLimit = ctx => { const q = Math.max(0, Math.min(2, ctx.quality ?? 2)); return Math.round(PEOPLE_LIMIT[q][densityLevel(ctx)] * (ctx.weatherCrowd ?? 1)); };   // fewer go out in bad weather
export const trafficMult = ctx => TRAFFIC_MULT[densityLevel(ctx)];

// Never an empty street: minimum walkers and motor vehicles wanted around the player, whatever the hour or quarter
export const PEOPLE_MIN = [
  [4, 7, 11, 15],
  [7, 12, 18, 26],
  [10, 16, 24, 34],
];
export const CARS_MIN = [
  [5, 8, 11, 16],
  [7, 12, 19, 28],
  [10, 17, 28, 40],
];
export const LOCAL_CARS = [
  [2, 3, 4, 6],
  [2, 4, 6, 9],
  [4, 6, 10, 13],
];
export const peopleMin = ctx => PEOPLE_MIN[Math.max(0, Math.min(2, ctx.quality ?? 2))][densityLevel(ctx)];
export const carsMin = ctx => CARS_MIN[Math.max(0, Math.min(2, ctx.quality ?? 2))][densityLevel(ctx)];
export const localCars = ctx => LOCAL_CARS[Math.max(0, Math.min(2, ctx.quality ?? 2))][densityLevel(ctx)];
// While travelling fast, the road ahead deserves a little more than the standing minimum, so that new quarters
// are already alive when they enter the view. It scales with the same quality/density tables and fades to the
// ordinary minimum at walking pace.
export const movingPeopleMin = (ctx, speed) => { const m = peopleMin(ctx); return speed > 2 ? m + Math.round(m * .5 * Math.min(1, speed / 5)) : m; };
