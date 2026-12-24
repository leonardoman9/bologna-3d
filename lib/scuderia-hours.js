// La Scuderia through the day (listed hours 8.00 to 2.30): who is there at a given hour.
export const OPEN = h => h >= 8 || h < 2.5;
// [staff, students at the tables, people standing, students outside under the portico]
export function crowdAt(h) {
  if (!OPEN(h)) return [0, 0, 0, 0];
  if (h < 2.5) return [3, 14, 5, 5];      // late night
  if (h < 11.5) return [3, 14, 3, 0];     // breakfast
  if (h < 15) return [4, 44, 9, 2];       // lunch
  if (h < 18.5) return [3, 40, 3, 2];     // the afternoon of studying
  if (h < 22) return [4, 32, 12, 7];      // aperitivo
  return [4, 22, 9, 7];
}
