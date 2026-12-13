// Builds the data.json the tests run against. Not a test file itself.

// A data.json with the given periods, each with any of data.json's fields, e.g.
// { year: "2024", mentions_by_outlet: { bbc: { ISR: 3 } }, benchmark_figures: { population: { ISR: 10 } } }.
// The rest are filled in: the last 12 months (year null), and no mentions or figures.
export function siteData(periods = []) {
  return {
    focus: "ISR",
    default_benchmark: "composite",
    outlets: { nyt: "The New York Times", fox: "Fox News", bbc: "BBC" },
    names: { CHN: "China", ISR: "Israel", RUS: "Russia", UKR: "Ukraine", GBR: "UK" },
    codes_taking_the: ["GBR"],
    periods: periods.map(period => ({
      year: null,
      first_date: "2025-12-01",
      last_date: "2026-11-30",
      mentions_by_outlet: {},
      shared_mentions_by_outlet: {},
      ...period,
      benchmark_figures: { population: {}, gdp: {}, conflict_deaths: {}, ...period.benchmark_figures },
    })),
    last_fetched: null,
  };
}
