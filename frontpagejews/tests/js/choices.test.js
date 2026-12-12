// Tests for choices.js, the visitor's choices. Run with `npm test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { choicesFromUrl, choicesQuery } from "../../static/frontpagejews/choices.js";
import { siteData } from "../../tests/js/site-data.js";

const data = siteData([{}]);

describe("choicesFromUrl", () => {
  test("uses data.json's default benchmark, and every outlet, by default", () => {
    assert.deepEqual(choicesFromUrl("", data), { selectedOutlets: ["nyt", "fox", "bbc"], benchmark: "composite", pickedCountries: null });
  });

  test("takes the outlets and benchmark given", () => {
    assert.deepEqual(choicesFromUrl("?outlet=bbc&by=gdp&countries=RUS,GBR", data), {
      selectedOutlets: ["bbc"],
      benchmark: "gdp",
      pickedCountries: ["RUS", "GBR"],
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
});

describe("choicesQuery", () => {
  test("gives the choices back to choicesFromUrl unchanged", () => {
    const choices = { selectedOutlets: ["bbc"], benchmark: "gdp", pickedCountries: ["RUS", "GBR"] };

    assert.deepEqual(choicesFromUrl(choicesQuery(choices), data), choices);
  });

  test("writes the countries as a readable list, after the outlets", () => {
    const choices = { selectedOutlets: ["bbc"], benchmark: "gdp", pickedCountries: ["RUS", "GBR"] };

    assert.equal(choicesQuery(choices), "?by=gdp&outlet=bbc&countries=RUS,GBR");
  });

  test("leaves the countries out until some are picked", () => {
    assert.equal(choicesQuery({ selectedOutlets: ["bbc"], benchmark: "gdp", pickedCountries: null }), "?by=gdp&outlet=bbc");
  });
});
