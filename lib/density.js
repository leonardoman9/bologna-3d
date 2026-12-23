// How busy the streets are: chosen in the menu (Impostazioni > Densità), read by people and traffic.
// 0 bassa, 1 media, 2 alta, 3 elevata. The tables keep the medium level as busy as the city has always been.
export const DENSITY_NAMES = ['Bassa', 'Media', 'Alta', 'Elevata'];
// pedestrians wanted on screen, by graphics quality (0 phone, 1 slow computer, 2 normal) and density
export const PEOPLE_LIMIT = [
  [30, 60, 86, 112],
  [95, 200, 290, 380],
  [230, 450, 585, 700],
];
export const TRAFFIC_MULT = [.5, 1, 1.3, 1.6];
export const densityLevel = ctx => Math.max(0, Math.min(3, Math.round(ctx.density ?? 1)));
export const peopleLimit = ctx => { const q = Math.max(0, Math.min(2, ctx.quality ?? 2)); return PEOPLE_LIMIT[q][densityLevel(ctx)]; };
export const trafficMult = ctx => TRAFFIC_MULT[densityLevel(ctx)];
