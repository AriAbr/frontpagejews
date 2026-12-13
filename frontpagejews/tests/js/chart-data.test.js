// Tests for chart-data.js, the chart's numbers. Run with `npm test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  countryNameInSentence,
  measuresByYear,
  NO_COMBINING,
  outletAveragedPercentages,
  withComposite,
} from "../../static/frontpagejews/chart-data.js";
import { siteData } from "../../tests/js/site-data.js";

const LAST_MONTHS = "Last 12 mos";

describe("measuresByYear", () => {
  const data = siteData([
    { year: "2024", mentions_by_outlet: { bbc: { ISR: 10 } }, benchmark_figures: { population: { ISR: 10, CHN: 90 } } },
    { year: null, mentions_by_outlet: { bbc: { ISR: 10, CHN: 30 } }, benchmark_figures: { population: { ISR: 20, CHN: 80 } } },
  ]);

  test("gives each period's measures from its own mentions and figures", () => {
    const years = measuresByYear(data, ["bbc"], "population", LAST_MONTHS);

    // 2024: all coverage is Israel's, and Israel has 10 of 100 people.
    const israel2024 = years[0].measures.find(country => country.code === "ISR");
    assert.equal(israel2024.mentionsPercentage, 1);
    assert.equal(israel2024.benchmarkPercentage, 0.1);
    assert.equal(israel2024.benchmarkFigure, 10);
    const israelLastMonths = years[1].measures.find(country => country.code === "ISR");
    assert.equal(israelLastMonths.mentionsPercentage, 0.25);
  });

  test("names the last 12 months as it's given", () => {
    const years = measuresByYear(data, ["bbc"], "population", LAST_MONTHS);

    assert.deepEqual(years.map(year => year.year), ["2024", LAST_MONTHS]);
  });

  test("weights each outlet equally, however many mentions it has", () => {
    // Israel has all of the BBC's 2 mentions and none of Fox's 100.
    const twoOutlets = siteData([{ mentions_by_outlet: { bbc: { ISR: 2 }, fox: { CHN: 100 } }, benchmark_figures: { population: { ISR: 1, CHN: 1 } } }]);

    const [year] = measuresByYear(twoOutlets, ["bbc", "fox"], "population", LAST_MONTHS);

    assert.equal(year.measures.find(country => country.code === "ISR").mentionsPercentage, 0.5);
  });

  test("counts only the selected outlets", () => {
    const twoOutlets = siteData([{ mentions_by_outlet: { bbc: { ISR: 2 }, fox: { CHN: 100 } }, benchmark_figures: { population: { ISR: 1, CHN: 1 } } }]);

    const [year] = measuresByYear(twoOutlets, ["bbc"], "population", LAST_MONTHS);

    assert.deepEqual(year.measures.map(country => country.code), ["ISR"]);
  });

  test("leaves off countries with no figure for the chosen benchmark", () => {
    const withoutGdp = siteData([{ mentions_by_outlet: { bbc: { ISR: 1, PRK: 1 } }, benchmark_figures: { gdp: { ISR: 5 } } }]);

    const [year] = measuresByYear(withoutGdp, ["bbc"], "gdp", LAST_MONTHS);

    assert.deepEqual(year.measures.map(country => country.code), ["ISR"]);
  });

  test("gives what the composite averages, only for the composite", () => {
    const figures = { population: { ISR: 10, CHN: 90 }, gdp: { ISR: 5, CHN: 5 }, conflict_deaths: { ISR: 3, CHN: 7 } };
    const withFigures = siteData([{ mentions_by_outlet: { bbc: { ISR: 1 } }, benchmark_figures: figures }]);

    const [year] = measuresByYear(withFigures, ["bbc"], "composite", LAST_MONTHS);

    assert.deepEqual(year.compositeParts, {
      population: { figures: figures.population, percentages: { ISR: 0.1, CHN: 0.9 } },
      gdp: { figures: figures.gdp, percentages: { ISR: 0.5, CHN: 0.5 } },
      conflict_deaths: { figures: figures.conflict_deaths, percentages: { ISR: 0.3, CHN: 0.7 } },
    });
    // Israel's composite score: the average of 10%, 50% and 30%.
    assert.equal(year.measures[0].benchmarkPercentage, 0.3);
    assert.equal(measuresByYear(withFigures, ["bbc"], "population", LAST_MONTHS)[0].compositeParts, null);
  });

  test("keeps every country, however small its share, for the gaps chart to pick from", () => {
    const smallYear = siteData([{ mentions_by_outlet: { bbc: { RUS: 1, CHN: 999 } }, benchmark_figures: { population: { RUS: 1, CHN: 999 } } }]);

    const [year] = measuresByYear(smallYear, ["bbc"], "population", LAST_MONTHS);

    assert.ok(year.measures.some(country => country.code === "RUS"));
  });
});

describe("outletAveragedPercentages", () => {
  test("leaves an outlet without data in the period out of the average", () => {
    // Fox had no day with data, so it has no mentions at all (see site_data.py).
    const percentages = outletAveragedPercentages({ bbc: { ISR: 1, CHN: 3 } }, ["bbc", "fox"]);

    assert.deepEqual(percentages, { ISR: 0.25, CHN: 0.75 });
  });

  test("gives a country only some outlets mention 0% from the rest", () => {
    const percentages = outletAveragedPercentages({ bbc: { ISR: 1 }, fox: { CHN: 1 } }, ["bbc", "fox"]);

    assert.deepEqual(percentages, { ISR: 0.5, CHN: 0.5 });
  });
});

describe("withComposite", () => {
  test("averages each country's shares of the benchmarks by weight", () => {
    // Israel has 10% of the people and 50% of the dollars.
    const figures = { population: { ISR: 10, CHN: 90 }, gdp: { ISR: 5, CHN: 5 } };

    const { composite } = withComposite(figures, ["CHN", "ISR"], { population: 0.5, gdp: 0.5 });

    assert.deepEqual(composite, { CHN: 0.7, ISR: 0.3 });
  });

  test("leaves out a country missing any of the figures", () => {
    const figures = { population: { ISR: 10, CHN: 90 }, gdp: { ISR: 5 } };

    const { composite } = withComposite(figures, ["CHN", "ISR"], { population: 0.5, gdp: 0.5 });

    assert.deepEqual(Object.keys(composite), ["ISR"]);
  });
});

describe("countryNameInSentence", () => {
  test("puts \"the\" before the names that take it", () => {
    assert.equal(countryNameInSentence(siteData(), "GBR"), "the UK");
  });

  test("leaves the others as they are", () => {
    assert.equal(countryNameInSentence(siteData(), "ISR"), "Israel");
  });
});

describe("measuresByYear, combining countries", () => {
  // Russia's 40 articles and Ukraine's 30 share 25, most of each's. China's share none.
  const together = { bbc: { RUS: 40, UKR: 30, CHN: 30 } };
  const shared = { bbc: { "RUS,UKR": 25 } };
  const figures = { population: { RUS: 140, UKR: 40, CHN: 1400 } };
  const data = siteData([{ mentions_by_outlet: together, shared_mentions_by_outlet: shared, benchmark_figures: figures }]);

  test("combines countries most of each one's coverage mentions the other, counting shared articles once", () => {
    const [year] = measuresByYear(data, ["bbc"], "population", LAST_MONTHS);

    const combined = year.measures.find(country => country.code === "RUS+UKR");
    // 40 + 30 - 25 = 45 articles, of 75 mentions in all.
    assert.equal(combined.mentionsPercentage, 45 / 75);
    assert.equal(combined.benchmarkFigure, 180);
    assert.deepEqual(combined.members, ["RUS", "UKR"]);
    assert.equal(combined.name, "Russia + Ukraine");
    assert.equal(combined.nameInSentence, "Russia and Ukraine");
    assert.deepEqual(year.measures.map(country => country.code).sort(), ["CHN", "RUS+UKR"]);
  });

  test("says how much of each one's coverage mentions the other", () => {
    const [year] = measuresByYear(data, ["bbc"], "population", LAST_MONTHS);

    const combined = year.measures.find(country => country.code === "RUS+UKR");
    // 25 of Russia's 40 articles, and 25 of Ukraine's 30.
    assert.deepEqual(combined.sharedPercentageByCountry, { RUS: 25 / 40, UKR: 25 / 30 });
  });

  test("leaves countries apart that the visitor has shown apart", () => {
    const combining = { ...NO_COMBINING, shownApart: [["RUS", "UKR"]] };

    const [year] = measuresByYear(data, ["bbc"], "population", LAST_MONTHS, combining);

    assert.deepEqual(year.measures.map(country => country.code).sort(), ["CHN", "RUS", "UKR"]);
  });

  test("combines the countries the visitor has combined, with country-sets.json's shared articles", () => {
    // China shares 10 articles with Russia: far from most of either's.
    const countrySets = { periods: [{ shared_mentions_by_outlet: { bbc: { "CHN,RUS": 10, "RUS,UKR": 25 } } }] };
    const combining = { ...NO_COMBINING, combinedByVisitor: [["CHN", "RUS"]], countrySets };

    const [year] = measuresByYear(data, ["bbc"], "population", LAST_MONTHS, combining);

    const combined = year.measures.find(country => country.code === "CHN+RUS");
    // 30 + 40 - 10 = 60 articles, of 90 mentions in all.
    assert.equal(combined.mentionsPercentage, 60 / 90);
    assert.equal(combined.isCombinedByVisitor, true);
    // Russia is no longer combined with Ukraine automatically, and China and Russia say so.
    assert.deepEqual(year.measures.map(country => country.code).sort(), ["CHN+RUS", "UKR"]);
    assert.deepEqual(combined.automaticPairsSplit, [["RUS", "UKR"]]);
  });

  test("splits no pair when the visitor combines both of its countries", () => {
    const countrySets = { periods: [{ shared_mentions_by_outlet: { bbc: { "CHN,RUS,UKR": 10, "RUS,UKR": 15 } } }] };
    const combining = { ...NO_COMBINING, combinedByVisitor: [["CHN", "RUS", "UKR"]], countrySets };

    const [year] = measuresByYear(data, ["bbc"], "population", LAST_MONTHS, combining);

    const combined = year.measures.find(country => country.code === "CHN+RUS+UKR");
    assert.deepEqual(combined.automaticPairsSplit, []);
  });

  test("leaves countries apart when only one's coverage mostly mentions the other", () => {
    // 25 of Russia's 60 articles mention Ukraine: under half.
    const lopsided = siteData([{ mentions_by_outlet: { bbc: { RUS: 60, UKR: 30 } }, shared_mentions_by_outlet: shared, benchmark_figures: figures }]);

    const [year] = measuresByYear(lopsided, ["bbc"], "population", LAST_MONTHS);

    assert.deepEqual(year.measures.map(country => country.code).sort(), ["RUS", "UKR"]);
  });
});
