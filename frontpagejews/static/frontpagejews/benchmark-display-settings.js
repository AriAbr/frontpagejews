// How each benchmark is labeled. Its description says in a few words what it
// is, under its label in the benchmark choice. It has to fit on one line of
// the button, which has 192px for it (see dashboard.css). The keys match
// BENCHMARKS in benchmarks.py, and data.json's benchmark_figures, plus
// "composite", which withComposite (chart-data.js) works out in the browser.
import { compact } from "./formats.js";

export const BENCHMARK_DISPLAY_SETTINGS = {
  composite: {
    label: "Composite score",
    // Where there's little room, in the gaps by year's calculation on a phone.
    phoneLabel: "Composite",
    description: "Population + GDP + deaths",
    // Fills in the page's text: "coverage vs composite score".
    noun: "composite score",
    // In its place in the gaps by year's sentence, which has to be plain to someone
    // who hasn't read what the composite score is.
    madeOf: "population, GDP and conflict deaths",
    // In the gaps by year's calculation: "composite score 4.9%". The composite
    // score is already a share, so not "share of composite score".
    shortShare: "composite score",
  },
  population: {
    label: "Population",
    phoneLabel: "Pop.",
    description: "Share of world's people",
    noun: "population",
    shortShare: "share of population",
    // A country's own figure, beside its share in the gaps by year's
    // calculation. The composite score has none.
    formatFigure: compact,
  },
  gdp: {
    label: "GDP",
    phoneLabel: "GDP",
    description: "Share of world economy",
    noun: "GDP",
    shortShare: "share of world GDP",
    formatFigure: dollars => `$${compact(dollars)}`,
  },
  conflict_deaths: {
    label: "Conflict deaths",
    phoneLabel: "Deaths",
    description: "Share of armed conflict deaths",
    noun: "conflict deaths",
    shortShare: "share of conflict deaths",
    formatFigure: compact,
    // Most countries have next to none, unlike people or dollars, and under this
    // many in a year, a country's multiple says nothing: 3 deaths or 30 makes it
    // ten times as big. So the gaps by year put those years in a section of
    // their own, over the chart, without a multiple. It's UCDP's own line for
    // what counts as an armed conflict.
    fewestForAMultiple: 25,
  },
};
