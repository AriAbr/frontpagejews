// Tests for chart-data.js, the charts' numbers. Run with `npm test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  benchmarkTotal,
  combiningSuggestion,
  countryMeasures,
  coverageGapsBySide,
  lineChartRows,
  lineChartSpans,
  mentionsByCountry,
  withComposite,
  withCountriesCombined,
  withoutCountries,
  withSmallCountriesTogether,
} from "../../static/frontpagejews/chart-data.js";
import { siteData } from "./site-data.js";

// Dates from January 1, 2026, one a day: "2026-01-01", "2026-01-02", ...
function consecutiveDays(count) {
  const dates = [];
  for (let day = 0; day < count; day++) {
    dates.push(new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10));
  }
  return dates;
}

describe("withoutCountries", () => {
  test("drops the countries' mentions, benchmark figures and names", () => {
    const data = siteData({ "2026-09-22": { bbc: { ISR: 1, USA: 2 } } }, { population: { ISR: 10, USA: 300 } });

    const without = withoutCountries(data, ["USA", "GBR"]);

    assert.deepEqual(without.days[0].country_set_mentions_by_outlet.bbc, { ISR: 1 });
    assert.deepEqual(without.benchmark_figures.population, { ISR: 10 });
    assert.deepEqual(without.names, { CHN: "China", ISR: "Israel" });
  });

  test("takes the countries out of each article's set, keeping its other countries", () => {
    const data = siteData({ "2026-09-22": { bbc: { "ISR,USA": 2, ISR: 1, "CHN,GBR,USA": 1, USA: 4 } } });

    const without = withoutCountries(data, ["USA", "GBR"]);

    assert.deepEqual(without.days[0].country_set_mentions_by_outlet.bbc, { ISR: 3, CHN: 1 });
  });
});

describe("withCountriesCombined", () => {
  test("counts an article about any of the countries once for the group", () => {
    const data = siteData({ "2026-09-22": { bbc: { "RUS,UKR": 2, RUS: 1, "ISR,UKR": 1, ISR: 4 } } });

    const combined = withCountriesCombined(data, ["UKR", "RUS"]);

    assert.deepEqual(combined.days[0].country_set_mentions_by_outlet.bbc, { "RUS+UKR": 3, "ISR,RUS+UKR": 1, ISR: 4 });
    assert.deepEqual(mentionsByCountry(combined.days, ["bbc"]), { "RUS+UKR": 4, ISR: 5 });
  });

  test("adds up the countries' benchmark figures", () => {
    const data = siteData({}, { population: { RUS: 140, UKR: 40, ISR: 10 } });

    const combined = withCountriesCombined(data, ["RUS", "UKR"]);

    assert.deepEqual(combined.benchmark_figures.population, { "RUS+UKR": 180, ISR: 10 });
  });

  test("gives the group no figure where any of the countries has none", () => {
    const data = siteData({}, { gdp: { RUS: 2000, ISR: 500 } });

    const combined = withCountriesCombined(data, ["RUS", "UKR"]);

    assert.deepEqual(combined.benchmark_figures.gdp, { ISR: 500 });
  });

  test("names the group after the countries", () => {
    const data = siteData({});

    const combined = withCountriesCombined(data, ["CHN", "USA"]);

    assert.deepEqual(combined.names, { "CHN+USA": "China + United States", ISR: "Israel", GBR: "United Kingdom" });
  });
});

describe("combiningSuggestion", () => {
  test("suggests the country overlapping most with the comparison", () => {
    // Of the 64 articles mentioning Russia or Ukraine, 30 mention both; of
    // the 54 mentioning Russia or Poland, 20 do.
    const data = siteData({ "2026-09-22": { bbc: { "RUS,UKR": 30, "POL,RUS": 20, RUS: 4, UKR: 10 } } });

    const suggestion = combiningSuggestion(data, ["bbc"], "RUS", ["UKR", "POL"]);

    assert.deepEqual(suggestion, { code: "UKR", overlapPercentage: 30 / 64 });
  });

  test("doesn't suggest a country overlapping too little", () => {
    // Every article about Poland mentions Ukraine, but few about Ukraine mention Poland.
    const data = siteData({ "2026-09-22": { bbc: { "POL,UKR": 20, UKR: 100 } } });

    assert.equal(combiningSuggestion(data, ["bbc"], "POL", ["UKR"]), null);
  });

  test("doesn't suggest a country from a handful of articles", () => {
    const data = siteData({ "2026-09-22": { bbc: { "PLW,TGO": 1, TGO: 2 } } });

    assert.equal(combiningSuggestion(data, ["bbc"], "TGO", ["PLW"]), null);
  });

  test("suggests only the candidates", () => {
    const data = siteData({ "2026-09-22": { bbc: { "ISR,LBN": 50 } } });

    assert.equal(combiningSuggestion(data, ["bbc"], "LBN", ["IRN"]), null);
  });
});

describe("withComposite", () => {
  test("averages each country's shares of the benchmarks by weight", () => {
    // Israel has 10% of the people and 50% of the dollars.
    const data = siteData({}, { population: { ISR: 10, CHN: 90 }, gdp: { ISR: 5, CHN: 5 } });

    const { composite } = withComposite(data, { population: 0.5, gdp: 0.5 }).benchmark_figures;

    assert.deepEqual(composite, { CHN: 0.7, ISR: 0.3 });
  });

  test("leaves out a country missing any of the figures", () => {
    const data = siteData({}, { population: { ISR: 10, CHN: 90 }, gdp: { ISR: 5 } });

    const { composite } = withComposite(data, { population: 0.5, gdp: 0.5 }).benchmark_figures;

    assert.deepEqual(Object.keys(composite), ["ISR"]);
  });
});

describe("mentionsByCountry", () => {
  test("adds up mentions across outlets and days", () => {
    const data = siteData({
      "2026-09-21": { bbc: { ISR: 1 }, fox: { ISR: 2, USA: 1 } },
      "2026-09-22": { bbc: { USA: 1 } },
    });

    assert.deepEqual(mentionsByCountry(data.days, ["bbc", "fox"]), { ISR: 3, USA: 2 });
  });

  test("counts an article once for each country in its set", () => {
    const data = siteData({ "2026-09-22": { bbc: { "IRN,ISR": 2, ISR: 1 } } });

    assert.deepEqual(mentionsByCountry(data.days, ["bbc"]), { IRN: 2, ISR: 3 });
  });

  test("ignores outlets not selected", () => {
    const data = siteData({ "2026-09-22": { fox: { ISR: 1 } } });

    assert.deepEqual(mentionsByCountry(data.days, ["bbc"], "population"), {});
  });
});

describe("lineChartRows", () => {
  test("gives each week's coverage and population shares", () => {
    // Israel has 30 of the 40 mentions and 10 of the 100 people.
    const data = siteData({ "2026-09-22": { bbc: { ISR: 30, CHN: 10 } } }, { population: { ISR: 10, CHN: 90 } });

    assert.deepEqual(lineChartRows(data, ["bbc"], "CHN", "population"), [
      {
        date: "2026-09-22",
        lastDate: "2026-09-22",
        gdeltHasDay: true,
        sourcesWithoutData: [],
        focusMentionsPercentage: 0.75,
        focusBenchmarkPercentage: 0.1,
        comparisonMentionsPercentage: 0.25,
        comparisonBenchmarkPercentage: 0.9,
      },
    ]);
  });

  test("counts only the selected outlets", () => {
    // Fox alone gives Israel 30 of 40 mentions; with the BBC it would be 30 of 80.
    const data = siteData({ "2026-09-22": { fox: { ISR: 30, CHN: 10 }, bbc: { CHN: 40 } } });

    assert.equal(lineChartRows(data, ["fox"], "CHN", "population")[0].focusMentionsPercentage, 0.75);
  });

  test("weights each outlet equally, however many mentions it has", () => {
    // Israel has 100% of Fox's mentions and 0% of the BBC's: 50% on average,
    // where pooling the mentions would give it 10 of 110.
    const data = siteData({ "2026-09-22": { fox: { ISR: 10 }, bbc: { CHN: 100 } } });

    assert.equal(lineChartRows(data, ["fox", "bbc"], "CHN", "population")[0].focusMentionsPercentage, 0.5);
  });

  test("leaves an outlet with too few mentions out of a week's average", () => {
    // Israel has 100% of Fox's mentions; the BBC's 2 would pull it down to 50%
    // if they counted.
    const data = siteData({ "2026-09-22": { fox: { ISR: 10 }, bbc: { CHN: 2 } } });

    assert.equal(lineChartRows(data, ["fox", "bbc"], "CHN", "population")[0].focusMentionsPercentage, 1);
  });

  test("gives no coverage shares for a week without mentions, rather than 0", () => {
    // GDELT has no data for the week, so the line breaks there.
    const data = siteData({ "2026-09-22": { bbc: {} }, "2026-09-23": { bbc: {} } });

    const [weekWithoutData] = lineChartRows(data, ["bbc"], "CHN", "population");

    assert.equal(weekWithoutData.focusMentionsPercentage, null);
    assert.equal(weekWithoutData.comparisonMentionsPercentage, null);
  });

  test("gives no coverage shares for a week with too few mentions to share out", () => {
    // 9 mentions, one under the minimum: China's 0% of them would mean nothing.
    const data = siteData({ "2026-09-22": { bbc: { ISR: 9 } } });

    assert.equal(lineChartRows(data, ["bbc"], "CHN", "population")[0].comparisonMentionsPercentage, null);
  });

  test("tells a week GDELT has nothing for from one the selected outlets missed", () => {
    // In the first week only Fox has articles; in the second, no outlet does.
    const outletsMissingData = siteData({ "2026-09-22": { fox: { ISR: 1 }, bbc: {} } });
    const gdeltMissingData = siteData({ "2026-09-22": { fox: {}, bbc: {} } });

    const [outletsMissing] = lineChartRows(outletsMissingData, ["bbc"], "CHN", "population");
    const [gdeltMissing] = lineChartRows(gdeltMissingData, ["bbc"], "CHN", "population");

    assert.equal(outletsMissing.gdeltHasDay, true);
    assert.equal(gdeltMissing.gdeltHasDay, false);
  });

  test("counts any day the NYT has, however few countries it names", () => {
    // 3 mentions would be too few to go by from a GDELT outlet.
    const data = siteData({ "2026-09-22": { nyt: { ISR: 1, CHN: 2 } } });

    assert.equal(lineChartRows(data, ["nyt"], "CHN", "population")[0].focusMentionsPercentage, 1 / 3);
  });

  test("says which selected sources have nothing for a week", () => {
    // GDELT's outlets have too few mentions in one week; the NYT has no
    // complete count for the other.
    const fewFromGdeltData = siteData({ "2026-09-22": { nyt: { ISR: 1 }, bbc: { ISR: 2 } } });
    const noNytCountData = siteData({ "2026-09-22": { bbc: { ISR: 10 } } });

    const [fewFromGdelt] = lineChartRows(fewFromGdeltData, ["nyt", "bbc"], "CHN", "population");
    const [noNytCount] = lineChartRows(noNytCountData, ["nyt", "bbc"], "CHN", "population");

    assert.deepEqual(fewFromGdelt.sourcesWithoutData, ["gdelt"]);
    assert.deepEqual(noNytCount.sourcesWithoutData, ["nyt"]);
  });

  test("tells a GDELT outage by its outlets alone, whatever the NYT has", () => {
    const data = siteData({ "2026-09-22": { nyt: { ISR: 5 }, bbc: {} } });

    assert.equal(lineChartRows(data, ["bbc"], "CHN", "population")[0].gdeltHasDay, false);
  });

  test("gives a point a week, dated by its first and last day", () => {
    // Two weeks: January 1 to 14.
    const mentionsByDate = {};
    for (const date of consecutiveDays(14)) mentionsByDate[date] = { bbc: { ISR: 10 } };
    const data = siteData(mentionsByDate);

    const rows = lineChartRows(data, ["bbc"], "CHN", "population");

    assert.deepEqual(rows.map(row => [row.date, row.lastDate]), [
      ["2026-01-01", "2026-01-07"],
      ["2026-01-08", "2026-01-14"],
    ]);
  });

  test("leaves a week's days with too few mentions out of its point", () => {
    // Israel has all of the BBC's 10 mentions on each of six days. The BBC's 2
    // mentions of China on the seventh are too few to count: if they did,
    // Israel would have less than 100% of the week's.
    const mentionsByDate = {};
    for (const date of consecutiveDays(6)) mentionsByDate[date] = { bbc: { ISR: 10 } };
    mentionsByDate["2026-01-07"] = { bbc: { CHN: 2 } };
    const data = siteData(mentionsByDate);

    const [week] = lineChartRows(data, ["bbc"], "CHN", "population");

    assert.equal(week.focusMentionsPercentage, 1);
  });

  test("measures reality by the chosen benchmark", () => {
    // Israel has 10 of the 100 people but 1 of the 4 dollars.
    const data = siteData(
      { "2026-09-22": { bbc: { ISR: 1 } } },
      { population: { ISR: 10, CHN: 90 }, gdp: { ISR: 1, CHN: 3 } },
    );

    assert.equal(lineChartRows(data, ["bbc"], "CHN", "gdp")[0].focusBenchmarkPercentage, 0.25);
  });
});

describe("lineChartSpans", () => {
  test("gives a point a week, the newest a whole week", () => {
    const spans = lineChartSpans(consecutiveDays(365));

    assert.equal(spans.length, 52);
    assert.deepEqual(spans.at(-1), consecutiveDays(365).slice(-7));
  });

  test("puts the days left over, fewer than a week, into the first week", () => {
    // 365 days are 52 weeks and a day.
    assert.equal(lineChartSpans(consecutiveDays(365))[0].length, 8);
  });
});

describe("countryMeasures", () => {
  test("gives each country's share of mentions beside its share of the population", () => {
    // Israel has 30 of the 40 mentions and 10 of the 100 people.
    const data = siteData({ "2026-09-22": { bbc: { ISR: 30, CHN: 10 } } }, { population: { ISR: 10, CHN: 90 } });

    assert.deepEqual(countryMeasures(data, ["bbc"], "population"), [
      { code: "CHN", name: "China", mentions: 10, mentionsPercentage: 0.25, benchmarkFigure: 90, benchmarkPercentage: 0.9 },
      { code: "ISR", name: "Israel", mentions: 30, mentionsPercentage: 0.75, benchmarkFigure: 10, benchmarkPercentage: 0.1 },
    ]);
  });

  test("gives 0% to a country only an outlet with too few mentions names", () => {
    // Fox's 2 mentions of Iran are too few to count toward the average.
    const data = siteData(
      { "2026-09-22": { bbc: { ISR: 30, CHN: 10 }, fox: { IRN: 2 } } },
      { population: { ISR: 10, CHN: 90, IRN: 90 } },
    );

    const iran = countryMeasures(data, ["bbc", "fox"], "population").find(measures => measures.code === "IRN");

    assert.equal(iran.mentionsPercentage, 0);
  });

  test("leaves an outlet's days with too few mentions out of its share", () => {
    // The BBC's 5 mentions of China on the 23rd are a gap in GDELT's data,
    // not news: counted, they'd take Israel down to 10 of 15.
    const data = siteData(
      { "2026-09-22": { bbc: { ISR: 10 } }, "2026-09-23": { bbc: { CHN: 5 } } },
      { population: { ISR: 10, CHN: 90 } },
    );

    const israel = countryMeasures(data, ["bbc"], "population").find(measures => measures.code === "ISR");

    assert.equal(israel.mentionsPercentage, 1);
  });

  test("leaves off countries with no figure for the chosen benchmark", () => {
    const data = siteData(
      { "2026-09-22": { bbc: { ISR: 1, PRK: 1 } } },
      { population: { ISR: 10, PRK: 30 }, gdp: { ISR: 5 } },
    );

    assert.deepEqual(countryMeasures(data, ["bbc"], "gdp").map(measures => measures.code), ["ISR"]);
  });
});

describe("coverageGapsBySide", () => {
  test("gives each country's share of coverage minus its share of the benchmark", () => {
    // China has 10 of the 40 mentions and 90 of the 100 people, Israel 30 and 10.
    const data = siteData({ "2026-09-22": { bbc: { ISR: 30, CHN: 10 } } }, { population: { ISR: 10, CHN: 90 } });

    const { overCovered, underCovered } = coverageGapsBySide(countryMeasures(data, ["bbc"], "population"));

    assert.equal(overCovered[0].coverageGap.toFixed(2), "0.65");
    assert.equal(underCovered[0].coverageGap.toFixed(2), "-0.65");
  });

  test("puts each side's furthest from the benchmark first", () => {
    // Shares of mentions 40/30/20/10%, of people 10/25/30/35%: gaps of +30,
    // +5, -10 and -25 points.
    const data = siteData(
      { "2026-09-22": { bbc: { ISR: 4, IRN: 3, CHN: 2, IND: 1 } } },
      { population: { ISR: 10, IRN: 25, CHN: 30, IND: 35 } },
    );

    const { overCovered, underCovered } = coverageGapsBySide(countryMeasures(data, ["bbc"], "population"));

    assert.deepEqual(overCovered.map(country => country.code), ["ISR", "IRN"]);
    assert.deepEqual(underCovered.map(country => country.code), ["IND", "CHN"]);
  });
});

describe("withSmallCountriesTogether", () => {
  const country = (code, mentionsPercentage, benchmarkPercentage) => ({ code, mentionsPercentage, benchmarkPercentage });

  test("leaves out countries under 1% on both sides, and adds them up together", () => {
    const measures = [
      country("ISR", 0.04, 0.006),
      country("CHN", 0.08, 0.135),
      country("TUV", 0.003, 0.0001),
      country("FJI", 0.004, 0.002),
      country("PRT", 0.005, 0.012),
    ];

    const { shown, everyoneElse } = withSmallCountriesTogether(measures, []);

    assert.deepEqual(shown.map(each => each.code), ["ISR", "CHN", "PRT"]);
    // Whatever of each side the countries shown don't account for.
    assert.equal(everyoneElse.mentionsPercentage.toFixed(3), "0.875");
    assert.equal(everyoneElse.benchmarkPercentage.toFixed(3), "0.847");
  });

  test("always shows the highlighted countries, however small", () => {
    const measures = [country("ISR", 0.004, 0.006), country("PRI", 0.0007, 0.0004)];

    const { shown } = withSmallCountriesTogether(measures, ["ISR", "PRI"]);

    assert.deepEqual(shown.map(each => each.code), ["ISR", "PRI"]);
  });
});

describe("benchmarkTotal", () => {
  test("adds up every country's figure", () => {
    const data = siteData({}, { population: { ISR: 10, CHN: 90 } });

    assert.equal(benchmarkTotal(data, "population"), 100);
  });
});
