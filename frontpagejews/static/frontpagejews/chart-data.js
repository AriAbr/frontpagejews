// The numbers the charts show, worked out from data.json for the visitor's
// choices (see choices.js). Nothing here touches the page.
//
// data.json (see site_data.py) holds, for each of the days shown, each
// outlet's mentions per set of countries, keyed like {"ISR,USA": 6, "ISR": 3}:
// an article about Israel and the US is one mention of "ISR,USA". Plus each
// benchmark's (population, GDP) figures by country. Coverage is compared with
// one benchmark at a time, the visitor's choice.

const sum = numbers => numbers.reduce((total, n) => total + n, 0);

export const countryName = (data, code) => data.names[code] ?? code;

// data.json without the given countries' mentions, benchmark figures and
// names. page.js leaves the outlets' home country (the US) out this
// way, before anything else sees the data: most of its mentions are home
// news, a different thing from foreign coverage.
export function withoutCountries(data, codes) {
  // A copy of an object keyed by country, without those countries.
  function without(byCountry) {
    const kept = {};
    for (const [code, value] of Object.entries(byCountry)) {
      if (!codes.includes(code)) kept[code] = value;
    }
    return kept;
  }

  const benchmarkFigures = {};
  for (const [benchmark, figures] of Object.entries(data.benchmark_figures)) {
    benchmarkFigures[benchmark] = without(figures);
  }

  // Mentions per country set, with the countries taken out of each set: an
  // article about Israel and the US then counts as one about Israel alone, and
  // one about the US alone no longer counts.
  function dropFromCountrySetMentions(countrySetMentions) {
    const kept = {};
    for (const [countrySetKey, mentionCount] of Object.entries(countrySetMentions)) {
      const keptCountries = countrySetKey.split(",").filter(code => !codes.includes(code));
      if (!keptCountries.length) continue;
      const keptKey = keptCountries.join(",");
      kept[keptKey] = (kept[keptKey] ?? 0) + mentionCount;
    }
    return kept;
  }

  const daysWithoutCountries = [];
  for (const day of data.days) {
    const countrySetMentionsByOutlet = {};
    for (const [slug, outletCountrySetMentions] of Object.entries(day.country_set_mentions_by_outlet)) {
      countrySetMentionsByOutlet[slug] = dropFromCountrySetMentions(outletCountrySetMentions);
    }
    daysWithoutCountries.push({ ...day, country_set_mentions_by_outlet: countrySetMentionsByOutlet });
  }

  return { ...data, names: without(data.names), benchmark_figures: benchmarkFigures, days: daysWithoutCountries };
}

// The code a group of countries goes by once combined: its members' codes,
// sorted and joined by "+", so Russia and Ukraine are "RUS+UKR".
export const groupCode = codes => [...codes].sort().join("+");

// data.json with the given countries combined into one, as if each article
// about any of them were about the group instead: one about Russia and Ukraine
// counts once for "RUS+UKR", as one about Israel and Gaza counts once for
// Israel. The group's benchmark figures are its members' added up, or none if
// any member has none, as North Korea has no GDP.
export function withCountriesCombined(data, codes) {
  const combinedCode = groupCode(codes);

  // Mentions per country set, with the countries in each set replaced by the
  // group: "ISR,RUS,UKR" becomes "ISR,RUS+UKR", and "RUS" becomes "RUS+UKR".
  function combineInCountrySetMentions(countrySetMentions) {
    const combined = {};
    for (const [countrySetKey, mentionCount] of Object.entries(countrySetMentions)) {
      const countries = countrySetKey.split(",");
      const otherCountries = countries.filter(code => !codes.includes(code));
      const mentionsGroup = otherCountries.length < countries.length;
      const combinedKey = mentionsGroup ? [...otherCountries, combinedCode].sort().join(",") : countrySetKey;
      combined[combinedKey] = (combined[combinedKey] ?? 0) + mentionCount;
    }
    return combined;
  }

  const daysCombined = [];
  for (const day of data.days) {
    const countrySetMentionsByOutlet = {};
    for (const [slug, outletCountrySetMentions] of Object.entries(day.country_set_mentions_by_outlet)) {
      countrySetMentionsByOutlet[slug] = combineInCountrySetMentions(outletCountrySetMentions);
    }
    daysCombined.push({ ...day, country_set_mentions_by_outlet: countrySetMentionsByOutlet });
  }

  const benchmarkFigures = {};
  for (const [benchmark, figures] of Object.entries(data.benchmark_figures)) {
    const combinedFigures = { ...figures };
    for (const code of codes) delete combinedFigures[code];
    if (codes.every(code => code in figures)) {
      combinedFigures[combinedCode] = sum(codes.map(code => figures[code]));
    }
    benchmarkFigures[benchmark] = combinedFigures;
  }

  const names = { ...data.names };
  for (const code of codes) delete names[code];
  names[combinedCode] = codes.map(code => countryName(data, code)).join(" + ");

  return { ...data, names, benchmark_figures: benchmarkFigures, days: daysCombined };
}

// ISO3 -> mentions by the selected outlets, added up over the given days. An
// article mentions each country in its set once, so one about Israel and Iran
// counts once for each.
export function mentionsByCountry(days, selectedOutlets) {
  const mentions = {};
  for (const day of days) {
    for (const slug of selectedOutlets) {
      for (const [countrySetKey, mentionCount] of Object.entries(day.country_set_mentions_by_outlet[slug] ?? {})) {
        for (const code of countrySetKey.split(",")) {
          mentions[code] = (mentions[code] ?? 0) + mentionCount;
        }
      }
    }
  }
  return mentions;
}

// Two countries' overlap: of the articles mentioning either, the percentage
// mentioning both. The same whichever one is the comparison: a country
// mentioned in nearly every article about a smaller one still overlaps
// little with it if few of its own articles mention the smaller one.
//
// A country overlapping with the comparison this much is suggested for
// combining with it.
export const MIN_OVERLAP_PERCENTAGE = 0.25;
// And there must be at least this many articles mentioning both: with a
// handful, chance alone gives big overlaps.
export const MIN_SHARED_MENTIONS = 20;

// The country to suggest combining the comparison with, of the candidates:
// the one overlapping with it most, if enough (see MIN_OVERLAP_PERCENTAGE),
// with its overlap; or null.
export function combiningSuggestion(data, selectedOutlets, comparisonCode, candidates) {
  const mentions = mentionsByCountry(data.days, selectedOutlets);
  const sharedMentions = {};
  for (const day of data.days) {
    for (const slug of selectedOutlets) {
      for (const [countrySetKey, mentionCount] of Object.entries(day.country_set_mentions_by_outlet[slug] ?? {})) {
        const countries = countrySetKey.split(",");
        if (!countries.includes(comparisonCode)) continue;
        for (const code of countries) {
          if (code !== comparisonCode) sharedMentions[code] = (sharedMentions[code] ?? 0) + mentionCount;
        }
      }
    }
  }

  let suggestion = null;
  for (const code of candidates) {
    const shared = sharedMentions[code] ?? 0;
    if (shared < MIN_SHARED_MENTIONS) continue;
    const mentioningEither = mentions[code] + mentions[comparisonCode] - shared;
    const overlapPercentage = shared / mentioningEither;
    if (overlapPercentage < MIN_OVERLAP_PERCENTAGE) continue;
    if (suggestion && overlapPercentage <= suggestion.overlapPercentage) continue;
    suggestion = { code, overlapPercentage };
  }
  return suggestion;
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

// Each country's percentage of coverage, with every outlet weighted equally:
// each outlet's percentages of its own mentions over the given days, averaged
// over the outlets. Only the days an outlet has data for count towards its
// percentages, and an outlet without data on any is left out of the average
// rather than counted as 0% for everyone (see hasData). Returns the
// percentages and how many outlets went into them.
export function outletAveragedPercentages(days, selectedOutlets, outletSources, minMentions) {
  const percentageTotals = {};
  let outletsAveraged = 0;
  for (const slug of selectedOutlets) {
    const outletDays = daysWithData(days, slug, outletSources[slug], minMentions);
    if (!outletDays.length) continue;
    const outletPercentages = percentagesOfTotal(mentionsByCountry(outletDays, [slug]));
    for (const [code, percentage] of Object.entries(outletPercentages)) {
      percentageTotals[code] = (percentageTotals[code] ?? 0) + percentage;
    }
    outletsAveraged += 1;
  }

  const percentages = {};
  for (const [code, percentageTotal] of Object.entries(percentageTotals)) {
    percentages[code] = percentageTotal / outletsAveraged;
  }
  return { percentages, outletsAveraged };
}

// The days an outlet has data for, of the given days (see hasData).
function daysWithData(days, slug, source, minMentions) {
  return days.filter(day => hasData(mentionsByCountry([day], [slug]), source, minMentions));
}

// Whether an outlet's mentions on a day are data to go by. GDELT doesn't say
// when it's missing an outlet's articles, so a GDELT outlet with fewer than
// minMentions is taken to be missing them: GDELT's outages, the NY Post's
// 2020-23 gap. The NYT is left out of the days it has no complete count for
// (see site_data.py), so the mentions it has are all there were, however few.
function hasData(outletMentions, source, minMentions) {
  const mentionCount = sum(Object.values(outletMentions));
  if (source === "gdelt") return mentionCount >= minMentions;
  return mentionCount > 0;
}

// The sources of the selected outlets that have nothing on any of the given
// days: "gdelt" if none of its outlets has data, "nyt" if the NYT has no
// complete count.
function sourcesWithoutData(days, selectedOutlets, outletSources) {
  const sourcesWithData = new Set();
  for (const slug of selectedOutlets) {
    const outletDays = daysWithData(days, slug, outletSources[slug], MIN_MENTIONS_PER_DAY);
    if (outletDays.length) sourcesWithData.add(outletSources[slug]);
  }
  const selectedSources = new Set(selectedOutlets.map(slug => outletSources[slug]));
  return [...selectedSources].filter(source => !sourcesWithData.has(source)).sort();
}

// Each benchmark's weight in the composite. Equal, on Kahneman's point that
// simple equally weighted formulas are often very good predictors.
export const COMPOSITE_WEIGHTS = { population: 1 / 3, gdp: 1 / 3, conflict_deaths: 1 / 3 };

// data.json plus a "composite" benchmark: each country's shares of the
// weighted benchmarks' totals, averaged by weight. Shares are of the countries
// in the data, so page.js adds it after leaving countries out.
export function withComposite(data, weights) {
  const benchmarksAsPercentages = {};
  for (const benchmark of Object.keys(weights)) {
    benchmarksAsPercentages[benchmark] = percentagesOfTotal(data.benchmark_figures[benchmark]);
  }

  const composite = {};
  for (const code of Object.keys(data.names)) {
    // A country missing any of the figures (North Korea has no GDP) gets no score.
    const hasEveryFigure = Object.values(benchmarksAsPercentages).every(benchmark => code in benchmark);
    if (!hasEveryFigure) continue;

    let score = 0;
    for (const [benchmark, weight] of Object.entries(weights)) {
      score += weight * benchmarksAsPercentages[benchmark][code];
    }
    composite[code] = score;
  }

  return { ...data, benchmark_figures: { ...data.benchmark_figures, composite } };
}

// Fewer mentions than this from a GDELT outlet in a day, and the outlet is
// left out of the day's shares as if it had none. A share out of a handful of mentions
// says nothing: in February 2019, GDELT has an article a day from ABC on some
// days and none on the rest. Normal days have far more, even CBS's and NPR's
// quiet ones (20 or more).
export const MIN_MENTIONS_PER_DAY = 10;

const DAYS_PER_WEEK = 7;

// The days each of the line chart's points covers: a week each, counted back
// from the newest day, so that the newest point is a whole week. The days left
// over at the start, fewer than a week, go into the first week rather than a
// point of their own, which would be too few days to go by.
export function lineChartSpans(days) {
  // The days that don't make up a whole week, at the start.
  const leftoverDayCount = days.length % DAYS_PER_WEEK;

  // Whole weeks from there to the newest day.
  const spans = [];
  for (let start = leftoverDayCount; start < days.length; start += DAYS_PER_WEEK) {
    spans.push(days.slice(start, start + DAYS_PER_WEEK));
  }

  // The leftover days join the first week, or with no whole week, are the
  // only point.
  const leftoverDays = days.slice(0, leftoverDayCount);
  if (!leftoverDays.length) return spans;
  if (!spans.length) return [leftoverDays];
  spans[0] = [...leftoverDays, ...spans[0]];
  return spans;
}

// One row per point, a week (see lineChartSpans): both countries' share of
// mentions over its days, and of the world's total for the benchmark.
export function lineChartRows(data, selectedOutlets, comparisonCode, benchmark) {
  const benchmarkPercentages = percentagesOfTotal(data.benchmark_figures[benchmark]);
  return lineChartSpans(data.days).map(spanDays => {
    const { percentages: mentionsPercentages, outletsAveraged } = outletAveragedPercentages(
      spanDays,
      selectedOutlets,
      data.outlet_sources,
      MIN_MENTIONS_PER_DAY,
    );
    // A point without data from any selected outlet has no shares at all,
    // rather than 0% for everyone: GDELT has no data for its days (June 15 to
    // July 1, 2025), or next to none from these outlets, and the NYT has no
    // complete count. Null, so the line breaks there rather than falling to 0.
    const hasMentions = outletsAveraged > 0;
    return {
      // The point's first and last day.
      date: spanDays[0].date,
      lastDate: spanDays.at(-1).date,
      // Whether GDELT has any of the days at all, from any of its outlets,
      // which tells an outage on its side from days the selected outlets were
      // missing.
      gdeltHasDay: spanDays.some(day =>
        Object.entries(day.country_set_mentions_by_outlet).some(
          ([slug, counts]) => data.outlet_sources[slug] === "gdelt" && Object.keys(counts).length > 0,
        ),
      ),
      sourcesWithoutData: sourcesWithoutData(spanDays, selectedOutlets, data.outlet_sources),
      focusMentionsPercentage: hasMentions ? (mentionsPercentages[data.focus] ?? 0) : null,
      focusBenchmarkPercentage: benchmarkPercentages[data.focus] ?? null,
      comparisonMentionsPercentage: hasMentions ? (mentionsPercentages[comparisonCode] ?? 0) : null,
      comparisonBenchmarkPercentage: benchmarkPercentages[comparisonCode] ?? null,
    };
  });
}

// Each mentioned country's measures over the days shown: its mentions and
// their share of all mentions, beside its figure for the benchmark and that
// figure's share of the total. What the headline's multiples and the
// scatter's points are made of. Countries with no figure are left out: they
// have no multiple, and no place on the benchmark's axis.
export function countryMeasures(data, selectedOutlets, benchmark) {
  const mentions = mentionsByCountry(data.days, selectedOutlets);
  const { percentages: mentionsPercentages } = outletAveragedPercentages(
    data.days,
    selectedOutlets,
    data.outlet_sources,
    MIN_MENTIONS_PER_DAY,
  );
  const benchmarkPercentages = percentagesOfTotal(data.benchmark_figures[benchmark]);
  const measures = [];
  for (const code of Object.keys(mentions).sort()) {
    if (!(code in benchmarkPercentages)) continue;
    measures.push({
      code,
      name: countryName(data, code),
      mentions: mentions[code],
      // 0 for a country only an outlet left out of the average mentions.
      mentionsPercentage: mentionsPercentages[code] ?? 0,
      benchmarkFigure: data.benchmark_figures[benchmark][code],
      benchmarkPercentage: benchmarkPercentages[code],
    });
  }
  return measures;
}

// The countries from countryMeasures with how far their share of coverage is
// from their share of the benchmark, as a fraction like the shares: 0.033 is
// 3.3 percentage points more coverage than the benchmark's share. Split into
// the over-covered (a gap of zero counts as over) and the under-covered, each
// furthest from the benchmark first, for the gap chart to pair up row by row.
export function coverageGapsBySide(measures) {
  const overCovered = [];
  const underCovered = [];
  for (const country of measures) {
    const coverageGap = country.mentionsPercentage - country.benchmarkPercentage;
    if (coverageGap >= 0) overCovered.push({ ...country, coverageGap });
    else underCovered.push({ ...country, coverageGap });
  }
  overCovered.sort((a, b) => b.coverageGap - a.coverageGap);
  underCovered.sort((a, b) => a.coverageGap - b.coverageGap);
  return { overCovered, underCovered };
}

// A country under this share on both sides is left off the gap chart, unless
// it's highlighted, so a microstate with a handful of articles can't top
// either side, and the long run of countries a few tenths of a point from
// their share doesn't bury the rest.
export const SMALL_SHARE = 0.01;

// The countries the gap chart shows: each at SMALL_SHARE or more on either
// side, or highlighted (Israel, the comparison country). The rest together as
// everyoneElse: whatever of each side no country shown accounts for, so the
// two add up to 100%.
export function withSmallCountriesTogether(measures, highlightedCodes) {
  const shown = [];
  let benchmarkShown = 0;
  let coverageShown = 0;
  for (const country of measures) {
    const isSmall = country.benchmarkPercentage < SMALL_SHARE && country.mentionsPercentage < SMALL_SHARE;
    if (isSmall && !highlightedCodes.includes(country.code)) continue;
    shown.push(country);
    benchmarkShown += country.benchmarkPercentage;
    coverageShown += country.mentionsPercentage;
  }
  const everyoneElse = {
    benchmarkPercentage: Math.max(0, 1 - benchmarkShown),
    mentionsPercentage: Math.max(0, 1 - coverageShown),
  };
  return { shown, everyoneElse };
}

// The benchmark added up over every country in the data.
export function benchmarkTotal(data, benchmark) {
  return sum(Object.values(data.benchmark_figures[benchmark]));
}
