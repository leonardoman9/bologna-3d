import { SPOTS } from './sanvitale-data.js';
// Venues of Via del Pratello, Via San Vitale, Via Petroni and Via Zamboni, where OpenStreetMap has them, under made-up
// parodies of their names. Each row: name, line under it, x, z of the shop front, outward normal x, z, board width, height
// of its middle, colour scheme. The front positions were measured once in the running game (first wall behind the portico).
export const VENUES = [
  ["Quanto Ne Basta", "trattoria", -1112.24, -187.51, -0.022, 1, 2.7, 2.88, 0],   // pratello
  ["Mestolo d’Oro", "pub", -1052, -173.72, -0.017, -1, 2.7, 2.88, 3],   // pratello
  ["Osteria del Montesìn", "dal mezzodì a tarda notte", -974.97, -176.69, -0.087, -0.996, 2.7, 2.88, 1],   // pratello
  ["Pasta Fresca Nardi", "sfoglia al mattarello", -962.98, -190.14, 0.019, 1, 2.7, 3.02, 2],   // pratello
  ["Barazzetto", "caffè · aperitivi", -942.99, -179.79, -0.046, -0.999, 2.7, 2.88, 4],   // pratello
  ["Monasteriolo", "cucina", -932.94, -180.25, -0.046, -0.999, 2.7, 2.88, 0],   // pratello
  ["Alle Tre Porte", "trattoria", -916.95, -181.24, -0.077, -0.997, 2.7, 2.88, 1],   // pratello
  ["Capre e Cavoletti", "vino e cucina", -905, -181.91, -0.004, -1, 2.7, 2.88, 0],   // pratello
  ["Osteria il Cantinino", "vini sfusi", -884.29, -181.99, -0.004, -1, 2.7, 2.88, 3],   // pratello
  ["Mutegnè", "birreria", -844, -183.16, -0.021, -1, 2.7, 2.88, 3],   // pratello
  ["Trattoria Baraldo", "cucina bolognese", -831, -182.83, 0.033, -0.999, 2.7, 2.88, 1],   // pratello
  ["Les Reines du Monde", "bistrot", -782.88, -196.98, 0.033, 0.999, 2.7, 2.88, 4],   // pratello
  ["Bar Pirata", "spritz e tramezzini", -769.01, -197.43, 0.033, 0.999, 2.7, 2.88, 5],   // pratello
  ["Birraria del Pratello", "birre alla spina", -691.06, -186.46, -0.002, -1, 2.7, 2.88, 3],   // pratello
  ["Trattoria Fantolini", "dal 1975 circa", -595.01, -199.55, 0.05, 0.999, 2.7, 2.88, 2],   // pratello
  ["Beer 4 Bunnies e mezzo", "birre", -572.6, -192.95, -0.066, -0.998, 2.7, 2.88, 5],   // pratello
  ["Triplo Malto", "birreria con cucina", -496.8, -209.07, -0.05, 0.999, 2.7, 3.02, 1],   // pratello
  ["Gelateria Giannino", "coni e coppette", 311.48, -85.39, -0.898, -0.44, 2.7, 3.02, 2],   // zamboni
  ["Caffè Zambone", "colazioni", 325.23, -119.72, 0.753, 0.658, 2.7, 3.02, 4],   // zamboni
  ["Planando", "ristorante", 334.52, -118.53, -0.588, -0.809, 2.7, 3.02, 0],   // zamboni
  ["Il Banchetto del Pane", "forno", 346.82, -140.33, 0.657, 0.753, 2.7, 3.02, 2],   // zamboni
  ["The Claricane", "Irish pub", 426.68, -183.59, 0.491, 0.871, 2.7, 2.88, 0],   // zamboni
  ["Bello Guarnito", "cucina", 448.18, -195.66, 0.48, 0.877, 2.7, 2.88, 5],   // zamboni
  ["English Umpire", "public house", 536.77, -242.44, 0.466, 0.885, 2.7, 2.88, 3],   // zamboni
  ["Trieste Pizzetta", "al taglio", 551.4, -250.14, 0.466, 0.885, 2.7, 2.88, 1],   // zamboni
  ["Spillo", "birre e panini", 570.03, -259.95, 0.466, 0.885, 2.7, 2.88, 3],   // zamboni
  ["Nishikino", "sushi", 789.6, -378.86, 0.455, 0.89, 2.7, 3.02, 5],   // zamboni
  ["Caffè Floreale", "caffetteria", 861.29, -422.93, -0.119, 0.993, 2.7, 3.02, 4],   // zamboni
  ["Café Universale", "colazioni", 938.33, -452.63, 0.396, 0.918, 2.7, 3.02, 4],   // zamboni
  ["Ariosbar", "caffetteria", 339.02, -79.55, 0.042, 0.999, 2.7, 2.88, 4],   // sanvitale
  ["Mo’ Mortazza Lab", "panini", 360.03, -80.42, 0.042, 0.999, 2.7, 2.88, 1],   // sanvitale
  ["Taverna di Robertone", "ristorante", 443.23, -72.5, 0.047, -0.999, 2.7, 3.02, 0],   // sanvitale
  ["Botequim", "cocktail bar", 519.95, -61.83, 0.143, -0.99, 2.7, 3.02, 5],   // sanvitale
  ["Mulino Rosso", "bar", 673.06, -41.04, 0.029, -1, 2.7, 3.02, 1],   // sanvitale
  ["In Bocca al Luppolo", "birre e cucina", 681.97, -40.78, 0.029, -1, 2.7, 3.02, 3],   // sanvitale
  ["Stefinò Bio", "gelati e caffè", 746.12, -30.99, 0.112, -0.994, 2.7, 3.02, 2],   // sanvitale
  ["Il Gambetto", "pub", 749.86, -45.32, -0.128, 0.992, 2.7, 3.02, 0],   // sanvitale
  ["La Rusticana", "trattoria", 767.67, -41.12, -0.053, 0.999, 2.7, 3.02, 1],   // sanvitale
  ["Il Gelatoro", "gelato artigianale", 929.97, -34.68, 0.008, 1, 2.7, 3.02, 4],   // sanvitale
  ["Pane e Panella", "friggitoria", 976.98, -19.81, 0.004, -1, 2.7, 3.02, 2],   // sanvitale
  ["Bar Londrina", "caffè", 1029.95, -34.99, -0.014, 1, 2.7, 3.02, 3],   // sanvitale
  ["Bar Bambù", "tabacchi", 1066.8, -32.86, -0.187, 0.982, 2.7, 3.02, 0],   // sanvitale
  ["La Braciola", "panini alla piastra", 606.52, -235.93, 0.776, -0.631, 2.7, 3.02, 1],   // petroni
  ["Gimmi Kebab", "aperto fino a tardi", 616.19, -222.95, 0.818, -0.575, 2.7, 3.02, 5],   // petroni
  ["Gli Scugnizzetti", "pizzeria", 631.76, -215.11, -0.795, 0.606, 2.7, 2.88, 2],   // petroni
  ["Caffè Petronio", "bar", 637.36, -207.77, -0.795, 0.606, 2.7, 2.88, 4],   // petroni
  ["Café Parigi", "bar", 648.24, -193.68, -0.795, 0.607, 2.7, 2.88, 3],   // petroni
  ["Inuìt", "libreria", 686.05, -144.25, -0.804, 0.595, 2.7, 2.88, 0],   // petroni
  ["Tagliatella & Mortazza", "cucina", 698.76, -128, -0.789, 0.614, 2.7, 2.88, 1],   // petroni
  ["Barbarè", "pizza a lunga lievitazione", 704.32, -120.84, -0.789, 0.614, 2.7, 2.88, 5],   // petroni
  ["Drogheria Calzoleri", "vini e specialità", 708.44, -115.55, -0.789, 0.614, 2.7, 2.88, 2],   // petroni
  ["Luppolus", "birroteca", 717.25, -103.49, -0.95, 0.312, 2.7, 3.02, 0],   // petroni
  ["Alchimìa 31", "bar", 722.56, -79.62, -0.987, 0.158, 2.7, 3.02, 3],   // petroni
  ["Coibò", "pub", 720.83, -89.85, -0.977, 0.215, 2.7, 3.02, 1],   // petroni
];
// is there a named board here? the generic painted boards of the map step aside
export const named = (x, z) => SPOTS.some(v => Math.hypot(v.x - x, v.z - z) < 4.5) || VENUES.some(v => Math.hypot(v[2] - x, v[3] - z) < 3);
