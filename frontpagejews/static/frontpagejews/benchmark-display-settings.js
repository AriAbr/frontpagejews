// How each benchmark is labeled. Its description says in a few words what it
// is, under its label in the benchmark choice. It has to fit on one line of
// the button, which has 192px for it (see dashboard.css). The keys match
// BENCHMARKS in benchmarks.py, and data.json's benchmark_figures, plus
// "composite", which withComposite (chart-data.js) works out in the browser.
export const BENCHMARK_DISPLAY_SETTINGS = {
  composite: {
    label: "Composite score",
    description: "Population + GDP + deaths",
    // Fills in the page's text: "coverage vs composite score".
    noun: "composite score",
    // In its place in the gaps by year's sentence, which has to be plain to someone
    // who hasn't read what the composite score is.
    madeOf: "population, GDP and conflict deaths",
  },
  population: {
    label: "Population",
    description: "Share of world's people",
    noun: "population",
  },
  gdp: {
    label: "GDP",
    description: "Share of world economy",
    noun: "GDP",
  },
  conflict_deaths: {
    label: "Conflict deaths",
    description: "Share of armed conflict deaths",
    noun: "conflict deaths",
  },
};
