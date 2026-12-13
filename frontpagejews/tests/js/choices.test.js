// Tests for choices.js, the visitor's choices. Run with `npm test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { choicesFromUrl, choicesQuery, withCombinedByVisitor, withoutCombinedByVisitor, withShownApart, withoutShownApart } from "../../static/frontpagejews/choices.js";
import { siteData } from "../../tests/js/site-data.js";

const data = siteData([{}]);

describe("choicesFromUrl", () => {
  test("uses data.json's default benchmark, and every outlet, by default", () => {
    assert.deepEqual(choicesFromUrl("", data), { selectedOutlets: ["nyt", "fox", "bbc"], benchmark: "composite", pickedCountries: null, shownApart: [], combinedByVisitor: [] });
  });

  test("takes the outlets and benchmark given", () => {
    assert.deepEqual(choicesFromUrl("?outlet=bbc&by=gdp&countries=RUS,GBR", data), {
      selectedOutlets: ["bbc"],
      benchmark: "gdp",
      pickedCountries: ["RUS", "GBR"],
      shownApart: [],
      combinedByVisitor: [],
    });
  });

  test("takes the composite score, which data.json has no figures for", () => {
    const byPopulation = { ...data, default_benchmark: "population" };

    assert.equal(choicesFromUrl("?by=composite", byPopulation).benchmark, "composite");
  });

  test("uses the default benchmark when the one given is unknown", () => {
    assert.equal(choicesFromUrl("?by=vibes", data).benchmark, "composite");
  });

  test("uses every outlet when none valid is given", () => {
    assert.deepEqual(choicesFromUrl("?outlet=not-an-outlet", data).selectedOutlets, ["nyt", "fox", "bbc"]);
  });

  test("takes an empty list of countries as none picked", () => {
    assert.deepEqual(choicesFromUrl("?countries=", data).pickedCountries, []);
  });

  test("leaves out unknown countries, the focus, and repeats", () => {
    assert.deepEqual(choicesFromUrl("?countries=RUS,XYZ,ISR,RUS,CHN", data).pickedCountries, ["RUS", "CHN"]);
  });

  test("takes the countries shown apart, in groups of two or more known ones", () => {
    const { shownApart } = choicesFromUrl("?apart=UKR+RUS,XYZ+ISR", data);

    assert.deepEqual(shownApart, [["RUS", "UKR"]]);
  });

  test("takes the countries the visitor has combined, the same way", () => {
    const { combinedByVisitor } = choicesFromUrl("?combined=RUS+CHN", data);

    assert.deepEqual(combinedByVisitor, [["CHN", "RUS"]]);
  });

  test("leaves out groups with Israel, which is never combined", () => {
    assert.deepEqual(choicesFromUrl("?combined=ISR+CHN", data).combinedByVisitor, []);
  });
});

describe("choicesQuery", () => {
  test("gives the choices back to choicesFromUrl unchanged", () => {
    const choices = { selectedOutlets: ["bbc"], benchmark: "gdp", pickedCountries: ["RUS", "GBR"], shownApart: [["RUS", "UKR"]], combinedByVisitor: [["CHN", "GBR"]] };

    assert.deepEqual(choicesFromUrl(choicesQuery(choices, data), data), choices);
  });

  test("writes the countries as a readable list, after the outlets", () => {
    const choices = { selectedOutlets: ["bbc"], benchmark: "gdp", pickedCountries: ["RUS", "GBR"] };

    assert.equal(choicesQuery(choices, data), "?by=gdp&outlet=bbc&countries=RUS,GBR");
  });

  test("writes the countries shown apart as a readable list", () => {
    const choices = { selectedOutlets: ["bbc"], benchmark: "gdp", pickedCountries: null, shownApart: [["RUS", "UKR"], ["CHN", "GBR"]] };

    assert.equal(choicesQuery(choices, data), "?by=gdp&outlet=bbc&apart=RUS+UKR,CHN+GBR");
  });

  test("leaves the countries out until some are picked", () => {
    assert.equal(choicesQuery({ selectedOutlets: ["bbc"], benchmark: "gdp", pickedCountries: null }, data), "?by=gdp&outlet=bbc");
  });

  test("leaves out the default benchmark and every outlet, so the defaults are just ?", () => {
    const allOutlets = Object.keys(data.outlets);

    assert.equal(choicesQuery({ selectedOutlets: allOutlets, benchmark: "composite", pickedCountries: null }, data), "?");
    assert.equal(choicesQuery({ selectedOutlets: allOutlets, benchmark: "composite", pickedCountries: ["RUS"] }, data), "?countries=RUS");
  });
});

describe("withShownApart", () => {
  test("adds the countries, once", () => {
    assert.deepEqual(withShownApart([["CHN", "GBR"]], ["UKR", "RUS"]), [["CHN", "GBR"], ["RUS", "UKR"]]);
    assert.deepEqual(withShownApart([["RUS", "UKR"]], ["UKR", "RUS"]), [["RUS", "UKR"]]);
  });
});

describe("withCombinedByVisitor", () => {
  test("combines the countries, with any the visitor combined with them before", () => {
    const combining = { combinedByVisitor: [["CHN", "RUS"], ["ARM", "AZE"]], shownApart: [] };

    assert.deepEqual(withCombinedByVisitor(combining, ["UKR", "RUS"]), { combinedByVisitor: [["ARM", "AZE"], ["CHN", "RUS", "UKR"]], shownApart: [] });
  });

  test("no longer shows them apart", () => {
    const combining = { combinedByVisitor: [], shownApart: [["RUS", "UKR"], ["KOR", "PRK"]] };

    assert.deepEqual(withCombinedByVisitor(combining, ["UKR", "RUS"]), { combinedByVisitor: [["RUS", "UKR"]], shownApart: [["KOR", "PRK"]] });
  });
});

describe("withoutCombinedByVisitor", () => {
  test("takes the countries out", () => {
    assert.deepEqual(withoutCombinedByVisitor([["CHN", "GBR"], ["RUS", "UKR"]], ["UKR", "RUS"]), [["CHN", "GBR"]]);
  });
});

describe("withoutShownApart", () => {
  test("takes the countries out", () => {
    assert.deepEqual(withoutShownApart([["CHN", "GBR"], ["RUS", "UKR"]], ["UKR", "RUS"]), [["CHN", "GBR"]]);
  });
});
