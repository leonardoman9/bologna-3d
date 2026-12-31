// The models that have a side file of colours (lib/material-sample.js), by group, the most met first. A list of its own:
// adding a model must not make tools/bake-materials.mjs work out the others again.
export const GROUPS = {
  first: ['retro-city-car', 'everyday-hatchback', 'compact-crossover', 'tiny-two-seater', 'hot-hatchback', 'nineties-estate', 'compact-sedan', 'city-taxi', 'boxy-off-roader', 'forest-shooting-brake', 'sport-motorcycle', 'magnum'],
  cars: ['sport-sedan', 'electric-fastback', 'teal-street-tuner', 'executive-sedan', 'rear-engine-sports-coupe', 'sixties-estate', 'steel-blue-fastback', 'silver-electric-coupe', 'luxury-suv', 'white-folded-coupe', 'modern-sports-roadster', 'fifties-sports-roadster', 'scarlet-long-nose', 'champagne-grand-coupe', 'sixties-gt-convertible', 'camper-van', 'grand-tourer', 'modern-luxury-convertible', 'eighties-estate', 'luxury-crew-cab-pickup', 'green-modern-classic', 'muscle-coupe', 'mid-engine-supercar', 'desert-performance-pickup', 'woodside-estate', 'electric-grand-roadster', 'pearl-electric-supercar', 'luxury-limousine', 'azure-v12-grand-spider', 'bronze-grand-cabriolet', 'scarlet-v8-spider', 'grand-fin-convertible', 'seventies-luxury-convertible', 'orange-track-special'],
};
export const SAMPLED = Object.values(GROUPS).flat();
