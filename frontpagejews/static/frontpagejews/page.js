// Loads data.json, and the year's file if the visitor picked a year, applies
// the visitor's choices from the query string, and fills in the page.
import { BENCHMARK_DISPLAY_SETTINGS } from "./benchmark-display-settings.js";
import { setUpControls } from "./controls.js";
import {
  benchmarkTotal,
  COMPOSITE_WEIGHTS,
  combiningSuggestion,
  countryMeasures,
  countryName,
  coverageGapsBySide,
  groupCode,
  lineChartRows,
  withComposite,
  withCountriesCombined,
  withoutCountries,
  withSmallCountriesTogether,
} from "./chart-data.js";
import { choicesFromUrl, comparisonChoices, GAP_CHART_VIEWS, withView } from "./choices.js";
import { withBenchmarkLinked } from "./definitions.js";
import { describePeriod, timeAgo } from "./formats.js";
import { drawGapChart } from "./gap-chart.js";
import { drawHeadline } from "./headline.js";
import { drawLineChart, explainDayRangeWithoutData } from "./line-chart.js";
import { drawScatter } from "./scatter.js";
import { drawSummaryBar } from "./summary-bar.js";

// The gap chart's bar views, each a way of measuring the gap (GAP_MEASURES in
// gap-chart.js). The scatter is its third view (GAP_CHART_VIEWS).
const BAR_VIEWS = ["multiple", "points"];

const siteData = await fetchJson("data.json");
// The charts are drawn once, onto canvases, so their text is in whatever font
// has loaded by then: wait for Noto Sans.
await document.fonts.ready;
// A picked year's days take the place of the last 12 months.
const { year } = choicesFromUrl(location.search, siteData);
const allData = year ? { ...siteData, ...(await fetchJson(`years/${year}.json`)) } : siteData;
const shownData = withoutCountries(allData, allData.home_countries);
// Read before they're combined, while the data still names each of them.
const { comparisonCountries } = choicesFromUrl(location.search, shownData);
const combinedData = withCountriesCombined(shownData, comparisonCountries);
// After leaving countries out and combining them, so the composite's shares
// are of the countries shown.
const data = withComposite(combinedData, COMPOSITE_WEIGHTS);
// Once the composite's added, so it can be the benchmark.
const { selectedOutlets, benchmark, view } = choicesFromUrl(location.search, data);
// Each country on its own, before they're combined: for the picker to list,
// and for Israel's figures as they'd be without combining.
const dataBeforeCombining = withComposite(shownData, COMPOSITE_WEIGHTS);
const choices = comparisonChoices(dataBeforeCombining, selectedOutlets, benchmark);
const comparisonCode = groupCode(comparisonCountries);
const focus = { code: data.focus, name: countryName(data, data.focus) };
const comparison = {
  code: comparisonCode,
  name: countryName(data, comparisonCode),
  members: comparisonCountries.map(code => ({ code, name: countryName(shownData, code) })),
};
// From the combined data, so a group's suggestion is for the group as a whole.
const suggestedCombination = combiningSuggestion(
  data,
  selectedOutlets,
  comparisonCode,
  choices.map(choice => choice.code).filter(code => !comparisonCountries.includes(code)),
);
const suggestion = suggestedCombination && { ...suggestedCombination, name: countryName(data, suggestedCombination.code) };
const period = describePeriod(year);

document.getElementById("comparison-name").textContent = comparison.name;
fillBenchmarkSpans(".benchmark-noun", BENCHMARK_DISPLAY_SETTINGS[benchmark].noun);
fillBenchmarkSpans(".benchmark-share", BENCHMARK_DISPLAY_SETTINGS[benchmark].share);
fillBenchmarkSpans(".benchmark-short-share", BENCHMARK_DISPLAY_SETTINGS[benchmark].shortShare);
// The page says "last 12 months" until a year is picked.
if (year) {
  for (const span of document.querySelectorAll(".period")) span.textContent = period;
}
if (data.last_fetched) showLastFetched(new Date(data.last_fetched));
const controls = setUpControls({
  choices,
  comparison,
  suggestion,
  selectedOutlets,
  benchmark,
  years: data.years,
  year,
  view,
});
drawSummaryBar({
  focus,
  comparison,
  benchmarkDisplaySettings: BENCHMARK_DISPLAY_SETTINGS[benchmark],
  selectedOutlets,
  outletCount: Object.keys(data.outlets).length,
  period,
});

if (data.days.length) {
  document.getElementById("charts").classList.remove("loading");
  const rows = lineChartRows(data, selectedOutlets, comparison.code, benchmark);
  drawLineChart({ rows, benchmarkDisplaySettings: BENCHMARK_DISPLAY_SETTINGS[benchmark], focus, comparison });
  // A period without a single day of data, like the NY Post alone in 2021,
  // has no shares to plot: the scatter and the gap chart are drawn empty,
  // saying why, as the line chart does over its days.
  const periodHasData = rows.some(row => row.focusMentionsPercentage !== null);
  const measures = periodHasData ? countryMeasures(data, selectedOutlets, benchmark) : [];
  // With countries combined, Israel's share shifts a little: the headline
  // shows it as it'd be with them separate too.
  const isCombined = comparisonCountries.length > 1;
  const focusMeasuresBeforeCombining = isCombined && periodHasData
    ? countryMeasures(dataBeforeCombining, selectedOutlets, benchmark).find(country => country.code === data.focus)
    : null;
  const noDataExplanation = periodHasData ? null : explainDayRangeWithoutData(rows, { firstDay: 0, lastDay: rows.length - 1 });
  drawHeadline({ measures, benchmarkDisplaySettings: BENCHMARK_DISPLAY_SETTINGS[benchmark], focus, comparison, focusMeasuresBeforeCombining });
  // The gap chart's three views are all drawn now. A hidden one keeps its
  // size (see .gap-chart-view in dashboard.css), so it lays itself out as
  // it'll be shown, and switching between them draws nothing again.
  drawScatter({
    points: measures,
    benchmarkTotal: benchmarkTotal(data, benchmark),
    benchmarkDisplaySettings: BENCHMARK_DISPLAY_SETTINGS[benchmark],
    period,
    focus,
    comparison,
    noDataExplanation,
  });
  // The bar views show only the countries big enough on either side to
  // read; the scatter shows every one.
  const { shown, everyoneElse } = withSmallCountriesTogether(measures, [focus.code, comparison.code]);
  const gapsBySide = coverageGapsBySide(shown);
  for (const view of BAR_VIEWS) {
    drawGapChart({
      view,
      ...gapsBySide,
      everyoneElse,
      benchmarkDisplaySettings: BENCHMARK_DISPLAY_SETTINGS[benchmark],
      focus,
      comparison,
      noDataExplanation,
    });
  }
  addGapChartModes(controls);
} else {
  document.getElementById("charts").hidden = true;
  document.getElementById("no-data").hidden = false;
}

// The gap chart's three views of the same shares, one shown at a time: how
// many times its share each country's coverage is, the difference in
// percentage points, or every country on a scatter plot. All drawn with the
// page, so switching only shows one and hides the others. The view shown goes
// in the URL, in place of the one there, and in every control's link, so it
// stays as the visitor changes the other choices or reloads. The one in the URL
// is shown by a script in dashboard.html, before the page is first drawn.
function addGapChartModes(controls) {
  const chooseView = view => {
    showGapChartView(view);
    history.replaceState(null, "", location.pathname + withView(location.search, view) + location.hash);
    controls.showViewInLinks(view);
  };
  for (const view of GAP_CHART_VIEWS) {
    document.getElementById(`gap-chart-mode-${view}`).addEventListener("click", () => chooseView(view));
  }
}

function showGapChartView(shownView) {
  for (const view of GAP_CHART_VIEWS) {
    const isShown = view === shownView;
    document.getElementById(`gap-chart-mode-${view}`).setAttribute("aria-pressed", String(isShown));
    document.getElementById(`gap-chart-${view}`).hidden = !isShown;
  }
}

// A dropped connection, as on a phone switching networks, gets a couple more
// tries. If they fail too, the page says so in place of the charts, and the
// error goes on to Sentry.
async function fetchJson(url) {
  const attempts = 3;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt === attempts) {
        document.getElementById("charts").hidden = true;
        document.getElementById("load-failed").hidden = false;
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }
}

// "Data updated 2 hours ago" in the byline, with the exact time on hover.
function showLastFetched(lastFetched) {
  const time = document.getElementById("last-fetched-time");
  time.dateTime = lastFetched.toISOString();
  time.title = lastFetched.toLocaleString();
  time.textContent = timeAgo(lastFetched, new Date());
  document.getElementById("last-fetched").hidden = false;
}

// Fills each span of the class with the benchmark's text. In the charts'
// descriptions (marked benchmark-definition), the benchmark's noun links to
// its definition, where it has one; in the headings it's plain text.
function fillBenchmarkSpans(selector, text) {
  for (const span of document.querySelectorAll(selector)) {
    if (span.classList.contains("benchmark-definition")) span.replaceChildren(...withBenchmarkLinked(text, BENCHMARK_DISPLAY_SETTINGS[benchmark]));
    else span.textContent = text;
  }
}
