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
//
// Countries covered as one story are combined, year by year. Two countries are
// combined in a year when most of each one's coverage mentions the other (see
// MOST_OF_EACH). Combined, they count as one country with a code like
// "RUS+UKR": an article mentioning both counts once, and their benchmark
// figures are added together. The visitor can also show countries apart, or
// combine any of them, in every year (see choices.js).

const sum = numbers => numbers.reduce((total, n) => total + n, 0);

// Two countries are combined in a year when at least this much of each one's
// coverage mentions the other. The same as MOST_OF_EACH in site_data.py.
export const MOST_OF_EACH = 0.5;

// No say from the visitor on combining: countries are combined automatically only.
export const NO_COMBINING = { shownApart: [], combinedByVisitor: [], countrySets: null };

// The countries in a code: "RUS+UKR" -> ["RUS", "UKR"], "ISR" -> ["ISR"].
export const membersOf = code => code.split("+");

// The code for combined countries: ["UKR", "RUS"] -> "RUS+UKR". Sorted, so the
// same countries always get the same code.
export function combinedCode(codes) {
  const sorted = [...codes].sort();
  return sorted.join("+");
}

// A country's name: "Russia", or for combined countries, "Russia + Ukraine".
export function countryName(data, code) {
  const names = membersOf(code).map(member => data.names[member] ?? member);
  return names.join(" + ");
}

// A country's name as it goes in the middle of a sentence: "the UK", or for
// combined countries, "Russia and Ukraine".
export function countryNameInSentence(data, code) {
  const names = [];
  for (const member of membersOf(code)) {
    const name = data.names[member] ?? member;
    if (data.codes_taking_the.includes(member)) names.push(`the ${name}`);
    else names.push(name);
  }
  if (names.length === 1) return names[0];
  // "Russia and Ukraine", or "Russia, Ukraine and Belarus".
  const allButLast = names.slice(0, -1).join(", ");
  return `${allButLast} and ${names.at(-1)}`;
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
// combining: the visitor's say on combining countries (see choices.js), the groups
// they've shown apart and the groups they've combined, and for those,
// country-sets.json, as data.json only has what combining automatically needs.
// Combined countries' measures also have their members, each member's name as it
// goes in a sentence, so the page can color each name, whether the visitor
// combined them, and the pairs that split up (see combinedGroups).
export function measuresByYear(data, selectedOutlets, benchmark, lastMonthsName, combining = NO_COMBINING) {
  const { shownApart, combinedByVisitor, countrySets } = combining;
  const years = [];
  for (const [periodIndex, period] of data.periods.entries()) {
    // country-sets.json's periods are in the same order as data.json's.
    const countrySetsPeriod = countrySets?.periods[periodIndex] ?? period;
    const sharedMentionsByOutlet = countrySetsPeriod.shared_mentions_by_outlet;
    // Combine the countries the visitor has combined, and those covered as one story this year.
    const groups = combinedGroups(period, sharedMentionsByOutlet, selectedOutlets, { shownApart, combinedByVisitor });
    const mentionsByOutlet = withCombinedMentions(period.mentions_by_outlet, sharedMentionsByOutlet, groups);
    const figures = withCombinedFigures(period.benchmark_figures, groups);

    const groupCodes = groups.map(group => combinedCode(group.members));
    const allCodes = [...Object.keys(data.names), ...groupCodes];
    const benchmarkFigures = withComposite(figures, allCodes, COMPOSITE_WEIGHTS);
    const compositeParts = benchmark === "composite" ? compositePartsFrom(benchmarkFigures) : null;
    const measures = countryMeasures(data, mentionsByOutlet, benchmarkFigures[benchmark], selectedOutlets);

    for (const measure of measures) {
      const members = membersOf(measure.code);
      if (members.length === 1) continue;
      const group = groups.find(someGroup => combinedCode(someGroup.members) === measure.code);
      measure.members = members;
      measure.memberNamesInSentence = members.map(code => countryNameInSentence(data, code));
      measure.sharedPercentageByCountry = group.sharedPercentageByCountry;
      measure.isCombinedByVisitor = group.isCombinedByVisitor;
      measure.automaticPairsSplit = group.automaticPairsSplit;
    }
    years.push({ year: period.year ?? lastMonthsName, measures, compositeParts });
  }
  return years;
}

// The countries to combine in a period, each group with how much of each member's
// coverage mentions another member, and whether the visitor combined them:
// [{ members: ["RUS", "UKR"], sharedPercentageByCountry: { RUS: 0.77, UKR: 0.88 }, isCombinedByVisitor: false }].
// First, the groups the visitor has combined, of their countries mentioned this year.
// Then, automatically, two countries are combined when, over the selected outlets
// together, most of each one's coverage mentions the other. If Russia goes with
// Ukraine and Ukraine with Belarus, all three are one group. That leaves out the
// countries the visitor has combined, and groups the visitor has shown apart:
// shownApart, [["RUS", "UKR"]], none of whose countries are combined with each other.
// Each group the visitor combined also has the pairs it split up, which would have
// been combined automatically: combining China with Russia splits Russia from Ukraine,
// automaticPairsSplit: [["RUS", "UKR"]]. Other groups have none.
function combinedGroups(period, sharedMentionsByOutlet, selectedOutlets, { shownApart, combinedByVisitor }) {
  const outletsWithData = selectedOutlets.filter(slug => period.mentions_by_outlet[slug]);
  const mentionsByCountry = addedUpOverOutlets(period.mentions_by_outlet, outletsWithData);
  const sharedMentionsByCountrySet = addedUpOverOutlets(sharedMentionsByOutlet, outletsWithData);
  const sharedMentionsByPair = mentionsByCountryPair(sharedMentionsByCountrySet);

  const visitorGroups = [];
  const visitorGroupByCountry = {};
  for (const members of combinedByVisitor) {
    const mentionedMembers = members.filter(code => mentionsByCountry[code] > 0);
    if (mentionedMembers.length < 2) continue;
    const visitorGroup = { members: mentionedMembers, automaticPairsSplit: [] };
    visitorGroups.push(visitorGroup);
    for (const code of mentionedMembers) visitorGroupByCountry[code] = visitorGroup;
  }

  const groups = [];
  for (const [pairKey, sharedCount] of Object.entries(sharedMentionsByPair)) {
    const [country, otherCountry] = pairKey.split(",");
    const isMostOfCountryCoverage = sharedCount >= MOST_OF_EACH * mentionsByCountry[country];
    const isMostOfOtherCountryCoverage = sharedCount >= MOST_OF_EACH * mentionsByCountry[otherCountry];
    const isShownApart = shownApart.some(members => members.includes(country) && members.includes(otherCountry));
    const isCombinable = isMostOfCountryCoverage && isMostOfOtherCountryCoverage && !isShownApart;
    if (!isCombinable) continue;

    const visitorGroupOfCountry = visitorGroupByCountry[country];
    const visitorGroupOfOtherCountry = visitorGroupByCountry[otherCountry];
    if (!visitorGroupOfCountry && !visitorGroupOfOtherCountry) {
      addPair(groups, country, otherCountry);
      continue;
    }
    // Both in one group the visitor combined, so together anyway.
    if (visitorGroupOfCountry === visitorGroupOfOtherCountry) continue;
    // Split up by the visitor combining one of them with other countries, for the page
    // to say so.
    for (const visitorGroup of [visitorGroupOfCountry, visitorGroupOfOtherCountry]) {
      visitorGroup?.automaticPairsSplit.push([country, otherCountry]);
    }
  }

  const groupsWithPercentages = [];
  for (const { members, automaticPairsSplit } of visitorGroups) {
    const sharedPercentageByCountry = sharedPercentagesOf(members, mentionsByCountry, sharedMentionsByCountrySet);
    groupsWithPercentages.push({ members, sharedPercentageByCountry, isCombinedByVisitor: true, automaticPairsSplit });
  }
  for (const groupCodes of groups) {
    groupCodes.sort();
    const sharedPercentageByCountry = sharedPercentagesOf(groupCodes, mentionsByCountry, sharedMentionsByCountrySet);
    groupsWithPercentages.push({ members: groupCodes, sharedPercentageByCountry, isCombinedByVisitor: false, automaticPairsSplit: [] });
  }
  return groupsWithPercentages;
}

// How much of each member's coverage mentions another member, for the panel:
// { RUS: 0.77, UKR: 0.88 }.
function sharedPercentagesOf(members, mentionsByCountry, sharedMentionsByCountrySet) {
  const percentageByCountry = {};
  for (const country of members) {
    let mentionsWithAnotherMember = 0;
    for (const [countrySetKey, sharedCount] of Object.entries(sharedMentionsByCountrySet)) {
      const countryCodes = countrySetKey.split(",");
      const otherMembers = countryCodes.filter(code => code !== country && members.includes(code));
      const isWithAnotherMember = countryCodes.includes(country) && otherMembers.length > 0;
      if (isWithAnotherMember) mentionsWithAnotherMember += sharedCount;
    }
    percentageByCountry[country] = mentionsWithAnotherMember / mentionsByCountry[country];
  }
  return percentageByCountry;
}

// Each outlet's counts added up over some outlets:
// { bbc: { RUS: 3 }, cnn: { RUS: 2 } } -> { RUS: 5 }.
function addedUpOverOutlets(countsByOutlet, outlets) {
  const totals = {};
  for (const slug of outlets) {
    const outletCounts = countsByOutlet[slug] ?? {};
    for (const [countryOrSet, count] of Object.entries(outletCounts)) {
      totals[countryOrSet] = (totals[countryOrSet] ?? 0) + count;
    }
  }
  return totals;
}

// Shared articles by each pair of countries they mention, for testing pairs against
// MOST_OF_EACH. An article mentioning three countries counts for each of its three pairs:
// { "BLR,RUS,UKR": 2 } -> { "BLR,RUS": 2, "BLR,UKR": 2, "RUS,UKR": 2 }.
function mentionsByCountryPair(sharedMentionsByCountrySet) {
  const pairMentions = {};
  for (const [countrySetKey, sharedCount] of Object.entries(sharedMentionsByCountrySet)) {
    const countryCodes = countrySetKey.split(",");
    for (const [index, country] of countryCodes.entries()) {
      for (const otherCountry of countryCodes.slice(index + 1)) {
        const pairKey = `${country},${otherCountry}`;
        pairMentions[pairKey] = (pairMentions[pairKey] ?? 0) + sharedCount;
      }
    }
  }
  return pairMentions;
}

// Puts two countries in the same group: a new one if neither has a group yet,
// or the group of whichever has one. If both are already in different groups,
// those two groups become one.
function addPair(groups, country, otherCountry) {
  const groupOfCountry = groups.find(groupCodes => groupCodes.includes(country));
  const groupOfOtherCountry = groups.find(groupCodes => groupCodes.includes(otherCountry));
  if (!groupOfCountry && !groupOfOtherCountry) {
    groups.push([country, otherCountry]);
  } else if (!groupOfOtherCountry) {
    groupOfCountry.push(otherCountry);
  } else if (!groupOfCountry) {
    groupOfOtherCountry.push(country);
  } else if (groupOfCountry !== groupOfOtherCountry) {
    groupOfCountry.push(...groupOfOtherCountry);
    groups.splice(groups.indexOf(groupOfOtherCountry), 1);
  }
}

// Each outlet's mentions by country, with each group counted as one country.
// An article mentioning several countries in a group counts once for the group.
export function withCombinedMentions(mentionsByOutlet, sharedMentionsByOutlet, groups) {
  const combined = {};
  for (const [slug, outletMentions] of Object.entries(mentionsByOutlet)) {
    const mentionsByCountry = { ...outletMentions };
    const sharedMentionsByCountrySet = sharedMentionsByOutlet[slug] ?? {};
    for (const { members } of groups) {
      const groupCount = groupMentionCount(members, mentionsByCountry, sharedMentionsByCountrySet);
      for (const code of members) delete mentionsByCountry[code];
      if (groupCount > 0) mentionsByCountry[combinedCode(members)] = groupCount;
    }
    combined[slug] = mentionsByCountry;
  }
  return combined;
}

// How many articles mention any of a group's countries. Adding up each one's
// mentions counts an article mentioning two of them twice, so the extra counts
// are taken off: once for an article mentioning two, twice for three.
function groupMentionCount(members, mentionsByCountry, sharedMentionsByCountrySet) {
  let articleCount = 0;
  for (const code of members) articleCount += mentionsByCountry[code] ?? 0;
  for (const [countrySetKey, sharedCount] of Object.entries(sharedMentionsByCountrySet)) {
    const membersMentioned = countrySetKey.split(",").filter(code => members.includes(code));
    if (membersMentioned.length < 2) continue;
    const extraTimesCounted = membersMentioned.length - 1;
    articleCount -= extraTimesCounted * sharedCount;
  }
  return articleCount;
}

// Each benchmark's figures, with each group's countries added together as one
// country: Russia's population plus Ukraine's, say.
function withCombinedFigures(benchmarkFigures, groups) {
  const combined = {};
  for (const [benchmark, figures] of Object.entries(benchmarkFigures)) {
    const withGroups = { ...figures };
    for (const { members } of groups) {
      const membersWithFigures = members.filter(code => code in figures);
      for (const code of members) delete withGroups[code];
      if (membersWithFigures.length === 0) continue;
      withGroups[combinedCode(members)] = sum(membersWithFigures.map(code => figures[code]));
    }
    combined[benchmark] = withGroups;
  }
  return combined;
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
