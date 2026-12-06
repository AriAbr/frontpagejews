// How each benchmark is labelled and drawn. Its description says in a few
// words what it is, under its label in the benchmark choice. It has to fit on
// one line of the button, which has 192px for it (see dashboard.css). The keys
// match BENCHMARKS in benchmarks.py, and data.json's benchmark_figures, plus
// "composite", which withComposite (chart-data.js) works out in the browser.
// Its definition, where it has one, is the id of its entry in the
// methodology's definitions, which the charts' descriptions link to.
//
// The scatter's benchmark axis shows the benchmark's own figures (people,
// dollars, deaths, or for the composite score, shares). scatterShareMax is
// as far as it always reaches, as a share of the benchmark's total: just past
// the largest share of any period since 2015, with the US left out. So the
// scatter's scale is the same from one period to the next (see fitAxes in
// scatter.js), unless a period breaks that record.
// Its grid lines are axisStep apart, about 1% of the benchmark's total, as
// the coverage axis's are 1%, which makes the grid's cells near square, since
// both axes are on the same scale for a 45-degree line; both steps grow
// together where the lines would crowd. At most, only the lines at multiples
// of labelStep get a label, where there is one.
//
// The gap chart's axis runs as far each way from the benchmark, gapAxisMax
// percentage points (as a fraction), just past the largest gap either way in
// the same 12 months, rounded up to 5 points. A larger gap (Ethiopia's deaths
// in 2021) runs it further, as on the scatter.
import { compact, compactAxisLabel, percent } from "./formats.js";

export const BENCHMARK_DISPLAY_SETTINGS = {
  composite: {
    label: "Composite score",
    description: "Population + GDP + deaths",
    // Fills in the page's descriptions: "against its composite score".
    noun: "composite score",
    definition: "composite-score",
    share: "composite score — the average of its shares of population, GDP and conflict deaths",
    // The same in a few words, for the gap chart's description: "its share of
    // coverage minus its composite score". The composite score is already a
    // share, so not "share of composite score".
    shortShare: "composite score",
    // A country's share, as the headline puts it after its share of coverage.
    // The composite score is already a share, so "0.9% of the composite score"
    // would read as a share of a share.
    describeShare: share => `${percent(share)} composite score`,
    // A country's share and figure, as the scatter's tooltip puts them, like
    // its mentions: "1.0% of the world's population (84M)". The composite
    // score's figure is its share, so it's given once.
    describeFigure: (score, share) => `${percent(share)} composite score`,
    // Ethiopia, 19.0%, 2021.
    scatterShareMax: 0.2,
    // Iran, +11.3 points, March 2026.
    gapAxisMax: 0.15,
    axisStep: 0.01,
    format: percent,
  },
  population: {
    label: "Population",
    description: "Share of world's people",
    noun: "population",
    share: "share of the world's population",
    shortShare: "share of population",
    describeShare: share => `${percent(share)} of the world's population`,
    // China, 19.4%, 2015.
    scatterShareMax: 0.2,
    // India, −17.6 points, April 2026.
    gapAxisMax: 0.2,
    axisStep: 100e6,
    format: compact,
    describeFigure: (people, share) => `${percent(share)} of the world's population (${compact(people)})`,
  },
  gdp: {
    label: "GDP",
    description: "Share of world economy",
    noun: "GDP",
    share: "share of world GDP",
    shortShare: "share of world GDP",
    describeShare: share => `${percent(share)} of world GDP`,
    // China, 24.5%, 2021.
    scatterShareMax: 0.25,
    // China, −20.2 points, March 2026.
    gapAxisMax: 0.25,
    axisStep: 1e12,
    format: dollars => `$${compact(dollars)}`,
    describeFigure: (dollars, share) => `${percent(share)} of world GDP ($${compact(dollars)})`,
  },
  conflict_deaths: {
    label: "Conflict deaths",
    description: "Share of armed conflict deaths",
    noun: "conflict deaths",
    definition: "conflict-deaths",
    share: "share of the world's conflict deaths",
    shortShare: "share of conflict deaths",
    describeShare: share => `${percent(share)} of the world's conflict deaths`,
    // In place of the multiple, on the gap chart, for a country without any.
    noneLabel: "no deaths",
    // Ethiopia, 55.1%, 2021.
    scatterShareMax: 0.56,
    // Ukraine, −37.3 points, June 2026.
    gapAxisMax: 0.4,
    // 1% of the total is about 2,350.
    axisStep: 2.5e3,
    labelStep: 5e3,
    // Labels every 5K, so past 100K (Ethiopia, 2021) they need a third digit.
    format: compactAxisLabel,
    describeFigure: (deaths, share) => `${percent(share)} of the world's conflict deaths (${compact(deaths)})`,
  },
};
