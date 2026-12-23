// La Scuderia through the day (listed hours 8.00 to 2.30): who is there at a given hour.
export const OPEN = h => h >= 8 || h < 2.5;
// [staff, people at tables, people standing at the counters, students outside under the portico]
export function crowdAt(h) {
  if (!OPEN(h)) return [0, 0, 0, 0];
  if (h < 2.5) return [2, 8, 4, 5];       // late night
  if (h < 11.5) return [2, 4, 3, 0];      // breakfast
  if (h < 15) return [3, 14, 4, 2];       // lunch
  if (h < 18) return [2, 7, 2, 1];        // study and coffee
  if (h < 22) return [3, 16, 7, 7];       // aperitivo
  return [3, 12, 6, 7];
}
