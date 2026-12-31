// The models that have a side file of colours (lib/material-sample.js), by group, the most met first. A list of its own:
// adding a model must not make tools/bake-materials.mjs work out the others again.
export const GROUPS = {
  first: ['retro-city-car', 'everyday-hatchback', 'compact-crossover', 'tiny-two-seater', 'hot-hatchback', 'nineties-estate', 'compact-sedan', 'city-taxi', 'boxy-off-roader', 'forest-shooting-brake', 'sport-motorcycle', 'magnum'],
};
export const SAMPLED = Object.values(GROUPS).flat();
