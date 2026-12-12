// The numbers the chart shows, worked out from data.json for the visitor's
// choices (see choices.js). Nothing here touches the page.
//
// data.json (see site_data.py) holds each period the page shows, every
// finished year and the last 12 months, each with each outlet's mentions by
// country, added up over the days it has data for, and each benchmark's
// (population, GDP, conflict deaths) figures by country. Without the outlets'
// home country (the US): most of its mentions are home news, a different
// thing from foreign coverage. Coverage is compared with one benchmark at a
// time, the visitor's choice.

const sum = numbers => numbers.reduce((total, n) => total + n, 0);

export const countryName = (data, code) => data.names[code] ?? code;

// A country's name as it goes in the middle of a sentence: "the UK".
export function countryNameInSentence(data, code) {
  const name = countryName(data, code);
  return data.codes_taking_the.includes(code) ? `the ${name}` : name;
}

// Each period's measures for every country, for the gaps by year
// (gaps-dots-chart.js), which picks its countries by their largest year,
// so one's there in its small years too:
// [{ year: "2015", measures: [...], compositeParts: {...} }, ...], the last 12
// months as LAST_MONTHS. The measures as countryMeasures gives them, and for
// the composite, compositeParts, each country's figures and percentages for
// the benchmarks it averages:
// { population: { figures: { ISR: 10e6, ... }, percentages: { ISR: 0.001, ... } }, ... },
// or null for another benchmark.
// lastMonthsName: what to call the last 12 months, LAST_MONTHS in formats.js.
export function measuresByYear(data, selectedOutlets, benchmark, lastMonthsName) {
  const years = [];
  for (const period of data.periods) {
    const benchmarkFigures = withComposite(period.benchmark_figures, Object.keys(data.names), COMPOSITE_WEIGHTS);
    const compositeParts = benchmark === "composite" ? compositePartsFrom(benchmarkFigures) : null;
    const measures = countryMeasures(data, period.mentions_by_outlet, benchmarkFigures[benchmark], selectedOutlets);
    years.push({ year: period.year ?? lastMonthsName, measures, compositeParts });
  }
  return years;
}

function compositePartsFrom(benchmarkFigures) {
  const percentagesOf = percentagesByBenchmark(benchmarkFigures, COMPOSITE_WEIGHTS);
  const parts = {};
  for (const benchmark of Object.keys(COMPOSITE_WEIGHTS)) {
    parts[benchmark] = { figures: benchmarkFigures[benchmark], percentages: percentagesOf[benchmark] };
  }
  return parts;
}

// Each mentioned country's measures over a period: its share of coverage
// (see outletAveragedPercentages), beside its figure for the benchmark and that
// figure's share of the total. Countries with no figure are left out: they have
// no multiple.
function countryMeasures(data, mentionsByOutlet, figures, selectedOutlets) {
  const mentionsPercentages = outletAveragedPercentages(mentionsByOutlet, selectedOutlets);
  const benchmarkPercentages = percentagesOfTotal(figures);
  const measures = [];
  for (const code of Object.keys(mentionsPercentages).sort()) {
    if (!(code in benchmarkPercentages)) continue;
    measures.push({
      code,
      name: countryName(data, code),
      nameInSentence: countryNameInSentence(data, code),
      mentionsPercentage: mentionsPercentages[code],
      benchmarkFigure: figures[code],
      benchmarkPercentage: benchmarkPercentages[code],
    });
  }
  return measures;
}

// Each country's percentage of coverage, with every outlet weighted equally:
// each selected outlet's percentages of its own mentions, averaged over the
// outlets. An outlet without data in the period has no mentions in it (see
// site_data.py), and is left out of the average rather than counted as 0% for
// everyone. A country only some outlets mention gets 0% from the rest.
export function outletAveragedPercentages(mentionsByOutlet, selectedOutlets) {
  const percentageTotals = {};
  let outletsAveraged = 0;
  for (const slug of selectedOutlets) {
    const outletMentions = mentionsByOutlet[slug];
    if (!outletMentions) continue;
    for (const [code, percentage] of Object.entries(percentagesOfTotal(outletMentions))) {
      percentageTotals[code] = (percentageTotals[code] ?? 0) + percentage;
    }
    outletsAveraged += 1;
  }

  const percentages = {};
  for (const [code, percentageTotal] of Object.entries(percentageTotals)) {
    percentages[code] = percentageTotal / outletsAveraged;
  }
  return percentages;
}

// Each country's count as a percentage of all the counts: {ISR: 1, CHN: 3} -> {ISR: 0.25, CHN: 0.75}.
export function percentagesOfTotal(countsByCountry) {
  const total = sum(Object.values(countsByCountry));
  if (!total) return {};
  const percentages = {};
  for (const [code, count] of Object.entries(countsByCountry)) {
    percentages[code] = count / total;
  }
  return percentages;
}

// Each benchmark's weight in the composite. Equal, on Kahneman's point that
// simple equally weighted formulas are often very good predictors.
export const COMPOSITE_WEIGHTS = { population: 1 / 3, gdp: 1 / 3, conflict_deaths: 1 / 3 };

// A period's benchmark figures plus a "composite" benchmark: each country's
// shares of the weighted benchmarks' totals, averaged by weight. Shares are of
// the countries in the data, so the composite is worked out after combining.
// codes: the countries to score, data.json's names.
export function withComposite(benchmarkFigures, codes, weights) {
  const benchmarksAsPercentages = percentagesByBenchmark(benchmarkFigures, weights);

  const composite = {};
  for (const code of codes) {
    // A country missing any of the figures (North Korea has no GDP) gets no score.
    const hasEveryFigure = Object.values(benchmarksAsPercentages).every(benchmark => code in benchmark);
    if (!hasEveryFigure) continue;

    let score = 0;
    for (const [benchmark, weight] of Object.entries(weights)) {
      score += weight * benchmarksAsPercentages[benchmark][code];
    }
    composite[code] = score;
  }

  return { ...benchmarkFigures, composite };
}

// Each country's percentage of the total of each weighted benchmark.
function percentagesByBenchmark(benchmarkFigures, weights) {
  const percentages = {};
  for (const benchmark of Object.keys(weights)) percentages[benchmark] = percentagesOfTotal(benchmarkFigures[benchmark]);
  return percentages;
}
