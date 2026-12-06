// Tests for choices.js, the visitor's choices. Run with `npm test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { choicesFromUrl, choicesQuery, comparisonChoices, countryMatches, neighboringPeriods, withView } from "../../static/frontpagejews/choices.js";
import { siteData } from "./site-data.js";

describe("choicesFromUrl", () => {
  const data = siteData({}, {}, ["2024"]);

  test("compares Israel with China by population over the last 12 months, with every outlet, by default", () => {
    assert.deepEqual(choicesFromUrl("", data), {
      selectedOutlets: ["nyt", "fox", "bbc"],
      comparisonCountries: ["CHN"],
      benchmark: "population",
      year: null,
      view: "multiple",
    });
  });

  test("takes the outlets, country, benchmark, year and view given", () => {
    assert.deepEqual(choicesFromUrl("?vs=USA&outlet=bbc&by=gdp&year=2024&view=scatter", data), {
      selectedOutlets: ["bbc"],
      comparisonCountries: ["USA"],
      benchmark: "gdp",
      year: "2024",
      view: "scatter",
    });
  });

  test("shows the first view for one it doesn't know", () => {
    assert.equal(choicesFromUrl("?view=pie", data).view, "multiple");
  });

  test("shows the last 12 months when the year given has no data", () => {
    assert.equal(choicesFromUrl("?year=1999", data).year, null);
  });

  test("shows a month's year, from a link from when the page showed months", () => {
    assert.equal(choicesFromUrl("?month=2024-03", data).year, "2024");
  });

  test("takes a group of countries to combine", () => {
    assert.deepEqual(choicesFromUrl("?vs=USA%2BCHN", data).comparisonCountries, ["USA", "CHN"]);
  });

  test("reads a + typed into the address bar, which comes through as a space", () => {
    assert.deepEqual(choicesFromUrl("?vs=USA+CHN", data).comparisonCountries, ["USA", "CHN"]);
  });

  test("drops unknown countries, Israel and repeats from the comparison", () => {
    assert.deepEqual(choicesFromUrl("?vs=USA+XKX+ISR+USA", data).comparisonCountries, ["USA"]);
  });

  test("uses the default comparison when no country given is known", () => {
    assert.deepEqual(choicesFromUrl("?vs=XKX", data).comparisonCountries, ["CHN"]);
  });

  test("uses the default benchmark when the one given is unknown", () => {
    assert.equal(choicesFromUrl("?by=vibes", data).benchmark, "population");
  });

  test("uses every outlet when none valid is given", () => {
    assert.deepEqual(choicesFromUrl("?outlet=not-an-outlet", data).selectedOutlets, ["nyt", "fox", "bbc"]);
  });
});

describe("choicesQuery", () => {
  const data = siteData({}, {}, ["2024"]);

  test("gives the choices back to choicesFromUrl unchanged", () => {
    const choices = { selectedOutlets: ["bbc"], comparisonCountries: ["USA"], benchmark: "gdp", year: "2024", view: "points" };

    assert.deepEqual(choicesFromUrl(choicesQuery(choices), data), choices);
  });

  test("leaves the year out when there is none", () => {
    const query = choicesQuery({ selectedOutlets: ["bbc"], comparisonCountries: ["USA"], benchmark: "gdp", year: null });

    assert.equal(query, "?vs=USA&by=gdp&outlet=bbc");
  });

  test("includes the benchmark even when it is the default", () => {
    const query = choicesQuery({ selectedOutlets: ["bbc"], comparisonCountries: ["USA"], benchmark: "population" });

    assert.equal(query, "?vs=USA&by=population&outlet=bbc");
  });
});

describe("withView", () => {
  test("puts the view before the outlets, as choicesQuery does", () => {
    assert.equal(withView("?vs=USA&by=gdp&outlet=bbc", "scatter"), "?vs=USA&by=gdp&view=scatter&outlet=bbc");
  });

  test("replaces the view there is", () => {
    assert.equal(withView("?vs=USA&by=gdp&view=points&outlet=bbc", "scatter"), "?vs=USA&by=gdp&view=scatter&outlet=bbc");
  });

  test("leaves out the first view, as it's shown unless another is chosen", () => {
    assert.equal(withView("?vs=USA&by=gdp&view=points&outlet=bbc", "multiple"), "?vs=USA&by=gdp&outlet=bbc");
  });
});

describe("comparisonChoices", () => {
  test("offers every mentioned country with a population but Israel, most mentioned first", () => {
    const data = siteData(
      { "2026-09-22": { bbc: { ISR: 5, CHN: 1, USA: 3, XKX: 9 } } },
      { population: { ISR: 10, CHN: 30, USA: 60 } },
    );

    assert.deepEqual(comparisonChoices(data, ["bbc"], "population"), [
      { code: "USA", name: "United States" },
      { code: "CHN", name: "China" },
    ]);
  });
});

describe("countryMatches", () => {
  test("finds the typed text anywhere in the name, whatever its case", () => {
    assert.equal(countryMatches("South Korea", "KOR"), true);
    assert.equal(countryMatches("South Korea", "japan"), false);
  });

  test("ignores accents, in the name or the typing", () => {
    assert.equal(countryMatches("Türkiye", "turk"), true);
    assert.equal(countryMatches("Cote d'Ivoire", "côte"), true);
  });
});

describe("neighboringPeriods", () => {
  // No data for 2023.
  const years = ["2020", "2021", "2022", "2024"];

  test("are the years either side", () => {
    assert.deepEqual(neighboringPeriods(years, "2021"), { earlier: "2020", later: "2022" });
  });

  test("skip years without data", () => {
    assert.equal(neighboringPeriods(years, "2022").later, "2024");
  });

  test("go from the newest year to the last 12 months, null", () => {
    assert.equal(neighboringPeriods(years, "2024").later, null);
  });

  test("go from the last 12 months back to the newest year, and no later", () => {
    assert.deepEqual(neighboringPeriods(years, null), { earlier: "2024", later: undefined });
  });

  test("have none earlier than the oldest year", () => {
    assert.equal(neighboringPeriods(years, "2020").earlier, undefined);
  });
});
