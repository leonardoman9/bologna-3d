// Pavement boards, by kind of place: [style, title, lines, foot]. A line is text or [text, price]. The variant of a prop is its number here.
export const MENUS = [
  [0, 'Primi di oggi', [['Tagliatelle al ragù', '12'], ['Tortellini in brodo', '14'], ['Gramigna salsiccia', '11'], ['Lasagne verdi', '12']], 'pasta tirata a mano'],
  [1, 'Pranzo 14 €', ['primo del giorno', 'secondo e contorno', 'acqua e caffè inclusi'], 'dalle 12 alle 14.30'],
  [2, 'Dalla cucina', [['Passatelli in brodo', '12'], ['Cotoletta petroniana', '17'], ['Friggione', '6'], ['Zuppa inglese', '6']], ''],
  [0, 'Crescentine', ['e tigelle calde', 'salumi, squacquerone', 'e sottaceti di casa'], '13 € a persona'],
  [3, 'Stasera', [['Bollito misto', '18'], ['Polpette e piselli', '13'], ['Tortelloni burro oro', '13']], 'è gradita la prenotazione'],
  [1, 'Colazione', [['Cappuccino', '1,70'], ['Brioche', '1,40'], ['Spremuta', '4,00']], 'aperto dalle 7'],
  [2, 'Aperitivo', ['dalle 18 alle 21', ['Spritz e taglierino', '8'], ['Pignoletto', '4,5'], ['Americano', '7']], ''],
  [0, 'Panini', [['Mortadella', '5'], ['Prosciutto e stracchino', '6'], ['Porchetta', '6']], 'anche da portare via'],
  [3, 'Che freddo!', ['cioccolata calda', 'con panna montata', '4,50 €'], 'vin brulé 4 €'],
  [1, 'Vini al calice', [['Pignoletto', '4'], ['Sangiovese', '4,5'], ['Lambrusco', '4'], ['Barbera', '4,5']], 'chiedi all’oste'],
  [2, 'Birre alla spina', [['Chiara media', '5'], ['Rossa media', '5,5'], ['IPA', '6']], 'giovedì: 1 € in meno'],
  [0, 'Live stasera', ['trio jazz', 'ore 21.30', 'ingresso libero'], 'prima bevuta 7 €'],
  [3, 'Quiz night', ['ogni mercoledì', 'squadre da 5', 'si vince da bere!'], 'iscriviti al banco'],
  [4, 'Gusti di oggi', ['crema antica', 'pistacchio', 'zabaione', 'fondente', 'ricotta e fichi'], ''],
  [4, 'Gelato', [['Cono piccolo', '2,80'], ['Cono medio', '3,50'], ['Vaschetta ½ kg', '12']], 'fatto qui ogni mattina'],
  [1, 'Forno a legna', [['Margherita', '7'], ['Marinara', '6'], ['Mortadella e pistacchio', '11']], 'lievitazione 48 ore'],
  [3, 'Al taglio', [['Trancio rossa', '2,50'], ['Trancio farcita', '3,50'], ['Crescenta', '2']], 'calda di forno'],
  [0, 'Piadine', [['Crudo e squacquerone', '7'], ['Cotto e fontina', '6'], ['Verdure grigliate', '6']], ''],
  [4, 'Kebab', [['Panino', '5'], ['Piatto con riso', '8'], ['Falafel', '4,5']], 'aperto fino a tardi'],
  [3, 'Sushi', [['Pranzo a volontà', '14,90'], ['Cena a volontà', '24,90']], 'bevande escluse'],
  [2, 'Curry del giorno', [['Thali vegetariano', '11'], ['Pollo tikka masala', '12'], ['Naan', '2,50']], ''],
  [1, 'Ravioli al vapore', [['di carne (6)', '6'], ['di verdure (6)', '5'], ['Spaghetti saltati', '7']], ''],
];
// Which board belongs in front of a place, from its map tags; h is a number 0..1 that belongs to the place
export function menuFor(t, h) {
  const c = `${t.cuisine || ''} ${t.name || ''}`.toLowerCase(), of = (...l) => l[Math.floor(h*l.length) % l.length];
  if (t.amenity === 'ice_cream' || /gelat|ice_cream/.test(c)) return of(13, 14);
  if (/sushi|japan|ramen|poke/.test(c)) return 19; if (/indian|pakistan|bangla|curry/.test(c)) return 20; if (/chinese|asian|ravioli|thai|vietnam/.test(c)) return 21;
  if (/kebab|falafel|turkish|arab/.test(c)) return 18; if (/piadin/.test(c)) return 17; if (/pizz/.test(c)) return t.amenity === 'fast_food' ? 16 : 15;
  if (/enotec|wine|vin[oi]|osteria/.test(c) && t.amenity !== 'cafe') return of(9, 3, 9, 0);
  if (t.amenity === 'pub') return of(10, 11, 12); if (t.amenity === 'cafe') return of(5, 7, 8, 5, 6); if (t.amenity === 'bar') return of(6, 5, 7, 11, 9, 6, 8); if (t.amenity === 'fast_food') return of(17, 7, 16);
  return of(0, 1, 2, 3, 4);
}
