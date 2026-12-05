// The visitor's choices: which outlets, which country to compare with, which
// benchmark to measure reality by, and which year to show. Read from and
// written to the query string. Nothing here touches the page.
import { countryName, groupCode, mentionsByCountry } from "./chart-data.js";

// The outlets, comparison countries, benchmark and year in the query string,
// falling back to all outlets, the defaults, and no year: the last 12 months.
// A country the data doesn't name, like one left out of it, is dropped, as is
// Israel, and a year with no data falls back too. A link from when the page
// showed months, "month=2024-03", shows the month's year. The comparison is one
// country, or a group to combine into one, as in "vs=RUS+UKR".
export function choicesFromUrl(queryString, data) {
  const params = new URLSearchParams(queryString);
  const allOutlets = Object.keys(data.outlets);
  const outletsInUrl = params.getAll("outlet").filter(slug => allOutlets.includes(slug));
  // A "+" typed into the address bar reads as a space.
  const comparisonInUrl = new Set((params.get("vs") ?? "").split(/[+ ]/));
  const comparisonCountriesInUrl = [...comparisonInUrl].filter(code => code in data.names && code !== data.focus);
  const benchmark = params.get("by");
  const year = params.get("year") ?? params.get("month")?.slice(0, 4);
  return {
    selectedOutlets: outletsInUrl.length ? outletsInUrl : allOutlets,
    comparisonCountries: comparisonCountriesInUrl.length ? comparisonCountriesInUrl : [data.default_comparison],
    benchmark: benchmark in data.benchmark_figures ? benchmark : data.default_benchmark,
    year: data.years.includes(year) ? year : null,
  };
}

// The query string for the given choices: the reverse of `choicesFromUrl`. In
// the same order as the outlet form submits them, so a view has one URL
// whichever control led to it.
export function choicesQuery({ selectedOutlets, comparisonCountries, benchmark, year }) {
  const params = [["vs", groupCode(comparisonCountries)], ["by", benchmark]];
  if (year) params.push(["year", year]);
  params.push(...selectedOutlets.map(slug => ["outlet", slug]));
  return `?${new URLSearchParams(params)}`;
}

// The periods either side of the year shown, in the order the visitor steps
// through them: each year there's data for, oldest first, then the last 12
// months. Each is a year, null for the last 12 months, or undefined at either end.
export function neighboringPeriods(years, year) {
  const periods = [...years, null];
  const index = periods.indexOf(year);
  return { earlier: periods[index - 1], later: periods[index + 1] };
}

// Countries to compare with: mentioned and with a figure for the benchmark,
// most mentioned first, Israel aside.
export function comparisonChoices(data, selectedOutlets, benchmark) {
  const mentions = mentionsByCountry(data.days, selectedOutlets);
  return Object.keys(mentions)
    .sort((a, b) => mentions[b] - mentions[a])
    .filter(code => code in data.benchmark_figures[benchmark] && code !== data.focus)
    .map(code => ({ code, name: countryName(data, code) }));
}

// Whether a country's name contains what the visitor typed, anywhere in it,
// ignoring case and accents, so "turk" finds Türkiye.
export function countryMatches(countryName, typed) {
  return withoutAccents(countryName).includes(withoutAccents(typed));
}

// "Türkiye" → "turkiye": each accented letter split into the letter and its
// accent, and the accent dropped.
function withoutAccents(text) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}
