// Loads data.json, and the year's file if the visitor picked a year, applies
// the visitor's choices from the query string, and fills in the page.
//
// A change of choice doesn't reload the page: the link's or the form's query
// string goes in the address, and the page draws itself again in place. The
// old drawing stays up until the new one's data is in, and is then swapped
// for the new one all at once, so the page never shows half of one, and the
// two are easy to compare. Back and forward go between the choices the same
// way.
import { BENCHMARK_DISPLAY_SETTINGS } from "./benchmark-display-settings.js";
import { ANIMATION, hideTooltip } from "./chart-common.js";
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
import { startNextDrawing } from "./drawing.js";
import { describePeriod, timeAgo } from "./formats.js";
import { drawGapChart } from "./gap-chart.js";
import { drawHeadline } from "./headline.js";
import { drawLineChart, explainDayRangeWithoutData } from "./line-chart.js";
import { drawScatter } from "./scatter.js";
import { drawSummaryBar } from "./summary-bar.js";

// The gap chart's bar views, each a way of measuring the gap (GAP_MEASURES in
// gap-chart.js). The scatter is its third view (GAP_CHART_VIEWS).
const BAR_VIEWS = ["multiple", "points"];
// The parts of the page a drawing fills in. Each is copied as the server sent
// it, before the first drawing, and put back from the copy before each next
// one, so every drawing starts from the same empty page.
const DRAWN_PARTS = [".controls", "#summary", "#charts"];
const blankParts = DRAWN_PARTS.map(selector => document.querySelector(selector).cloneNode(true));

// The query string drawn last (null before the first drawing), and how many
// drawings have been asked for, so a slow one overtaken by a later choice
// isn't shown.
let queryDrawn = null;
let drawingsAsked = 0;

// The page's start: the data every period shares, then the choices in the
// address, then every later choice in place.
const siteData = await fetchJson("data.json");
// The charts are drawn onto canvases, so their text is in whatever font has
// loaded by then: wait for Noto Sans.
await document.fonts.ready;
if (siteData.last_fetched) showLastFetched(new Date(siteData.last_fetched));
await drawChoices(location.search);
followChoicesInPlace();

// Draws the page for the choices in this query string: once the data for
// them is in, all at once, in place of the drawing before.
async function drawChoices(queryString) {
  const drawingNumber = ++drawingsAsked;
  const isLatestDrawing = () => drawingNumber === drawingsAsked;
  const isFirstDrawing = queryDrawn === null;

  // The first drawing shows it's loading by #charts.loading, and a change of
  // choice by html.drawing (both in dashboard.css).
  if (!isFirstDrawing) document.documentElement.classList.add("drawing");
  let prepared;
  try {
    prepared = await prepareChoices(queryString);
  } finally {
    // Also when the data fails to load (see fetchJson). Left on while a later
    // drawing is still loading.
    if (isLatestDrawing()) document.documentElement.classList.remove("drawing");
  }
  // A later choice came while this one's data loaded: it's drawn instead.
  if (!isLatestDrawing()) return;

  if (!isFirstDrawing) {
    // A change of choice is shown at once, so the two drawings can be told
    // apart: only the page's first drawing animates.
    ANIMATION.duration = 0;
    clearDrawing();
  }
  draw(prepared);
  queryDrawn = queryString;
}

// A choice's query string, as a new entry in the browser's history, drawn in
// place.
function choose(queryString) {
  history.pushState(null, "", location.pathname + queryString);
  drawChoices(queryString);
}

// Follows every link to a choice (its href a query string, "?vs=USA&by=gdp")
// in place, and back and forward between them. A link opened in a new tab
// (with a modifier key or the middle button) opens as usual.
function followChoicesInPlace() {
  document.addEventListener("click", event => {
    const isPlainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
    if (event.defaultPrevented || !isPlainClick) return;
    const link = event.target.closest('a[href^="?"]');
    if (!link) return;
    event.preventDefault();
    choose(link.getAttribute("href"));
  });
  // Also fired by back and forward to a link to a part of the page ("#about"),
  // which changes no choice.
  addEventListener("popstate", () => {
    if (location.search !== queryDrawn) drawChoices(location.search);
  });
}

// Everything a drawing needs, worked out before anything on the page changes.
async function prepareChoices(queryString) {
  const { year, comparisonCountries, shownData, data, dataBeforeCombining } = await loadData(queryString);
  // From the data with the composite added, so it can be the benchmark.
  const { selectedOutlets, benchmark, view } = choicesFromUrl(queryString, data);
  // The picker lists each country on its own, before they're combined.
  const choices = comparisonChoices(dataBeforeCombining, selectedOutlets, benchmark);
  const comparisonCode = groupCode(comparisonCountries);
  const focus = { code: data.focus, name: countryName(data, data.focus) };
  const comparison = {
    code: comparisonCode,
    name: countryName(data, comparisonCode),
    members: comparisonCountries.map(code => ({ code, name: countryName(shownData, code) })),
  };
  const suggestion = suggestCombining({ data, selectedOutlets, comparisonCountries, choices });
  return {
    data,
    dataBeforeCombining,
    year,
    period: describePeriod(year),
    comparisonCountries,
    selectedOutlets,
    benchmark,
    view,
    choices,
    focus,
    comparison,
    suggestion,
  };
}

// The data for the choices in the query string, in the steps that make it:
// the period's days, without the outlets' home countries, the comparison
// countries combined into one, and the composite score added. Also the data
// before combining, with each country on its own.
async function loadData(queryString) {
  // A picked year's days take the place of the last 12 months.
  const { year } = choicesFromUrl(queryString, siteData);
  const allData = year ? { ...siteData, ...(await fetchJson(`years/${year}.json`)) } : siteData;
  const shownData = withoutCountries(allData, allData.home_countries);
  // Read before they're combined, while the data still names each of them.
  const { comparisonCountries } = choicesFromUrl(queryString, shownData);
  const combinedData = withCountriesCombined(shownData, comparisonCountries);
  // After leaving countries out and combining them, so the composite's shares
  // are of the countries shown.
  const data = withComposite(combinedData, COMPOSITE_WEIGHTS);
  const dataBeforeCombining = withComposite(shownData, COMPOSITE_WEIGHTS);
  return { year, comparisonCountries, shownData, data, dataBeforeCombining };
}

// A country to suggest combining with the comparison, with its name, or null.
// From the combined data, so a group's suggestion is for the group as a whole,
// and from the countries the picker lists that aren't in it already.
function suggestCombining({ data, selectedOutlets, comparisonCountries, choices }) {
  const candidates = choices.map(choice => choice.code).filter(code => !comparisonCountries.includes(code));
  const suggested = combiningSuggestion(data, selectedOutlets, groupCode(comparisonCountries), candidates);
  if (!suggested) return null;
  return { ...suggested, name: countryName(data, suggested.code) };
}

// Puts the drawn parts back as the server sent them, and lets go of what the
// drawing attached elsewhere: its charts, listeners and observers.
function clearDrawing() {
  hideTooltip();
  for (const chart of Object.values(Chart.instances)) chart.destroy();
  startNextDrawing();
  for (const [index, selector] of DRAWN_PARTS.entries()) {
    document.querySelector(selector).replaceWith(blankParts[index].cloneNode(true));
  }
}

// Fills in the page for the prepared choices: its text, the controls and
// summary bar, then the charts, or the note that there's no data.
function draw(prepared) {
  const { data, year, period, selectedOutlets, benchmark, view, choices, focus, comparison, suggestion } = prepared;
  const benchmarkDisplaySettings = BENCHMARK_DISPLAY_SETTINGS[benchmark];

  document.getElementById("comparison-name").textContent = comparison.name;
  fillBenchmarkSpans(".benchmark-noun", benchmarkDisplaySettings.noun, benchmarkDisplaySettings);
  fillBenchmarkSpans(".benchmark-share", benchmarkDisplaySettings.share, benchmarkDisplaySettings);
  fillBenchmarkSpans(".benchmark-short-share", benchmarkDisplaySettings.shortShare, benchmarkDisplaySettings);
  for (const span of document.querySelectorAll(".period")) span.textContent = period;

  const controls = setUpControls({ choices, comparison, suggestion, selectedOutlets, benchmark, years: data.years, year, view, choose });
  drawSummaryBar({ focus, comparison, benchmarkDisplaySettings, selectedOutlets, outletCount: Object.keys(data.outlets).length, period });

  // In case a change of choice before this one failed to load.
  document.getElementById("load-failed").hidden = true;
  const hasDays = data.days.length > 0;
  document.getElementById("charts").hidden = !hasDays;
  document.getElementById("no-data").hidden = hasDays;
  if (!hasDays) return;
  document.getElementById("charts").classList.remove("loading");
  drawCharts(prepared, benchmarkDisplaySettings);
  addGapChartModes(view, controls);
}

// The line chart, the headline over the gap chart, and the gap chart's three
// views.
function drawCharts(prepared, benchmarkDisplaySettings) {
  const { data, dataBeforeCombining, period, comparisonCountries, selectedOutlets, benchmark, focus, comparison } = prepared;

  const rows = lineChartRows(data, selectedOutlets, comparison.code, benchmark);
  drawLineChart({ rows, benchmarkDisplaySettings, focus, comparison });

  // A period without a single day of data, like the NY Post alone in 2021,
  // has no shares to plot: the scatter and the gap chart are drawn empty,
  // saying why, as the line chart does over its days.
  const periodHasData = rows.some(row => row.focusMentionsPercentage !== null);
  const measures = periodHasData ? countryMeasures(data, selectedOutlets, benchmark) : [];
  const noDataExplanation = periodHasData ? null : explainDayRangeWithoutData(rows, { firstDay: 0, lastDay: rows.length - 1 });

  // With countries combined, Israel's share shifts a little: the headline
  // shows it as it'd be with them separate too.
  const isCombined = comparisonCountries.length > 1;
  let focusMeasuresBeforeCombining = null;
  if (isCombined && periodHasData) {
    const measuresBeforeCombining = countryMeasures(dataBeforeCombining, selectedOutlets, benchmark);
    focusMeasuresBeforeCombining = measuresBeforeCombining.find(country => country.code === data.focus);
  }
  drawHeadline({ measures, benchmarkDisplaySettings, focus, comparison, focusMeasuresBeforeCombining });

  // The gap chart's three views are all drawn now. A hidden one keeps its
  // size (see .gap-chart-view in dashboard.css), so it lays itself out as
  // it'll be shown, and switching between them draws nothing again.
  drawScatter({
    points: measures,
    benchmarkTotal: benchmarkTotal(data, benchmark),
    benchmarkDisplaySettings,
    period,
    focus,
    comparison,
    noDataExplanation,
  });
  // The bar views show only the countries big enough on either side to
  // read; the scatter shows every one.
  const { shown, everyoneElse } = withSmallCountriesTogether(measures, [focus.code, comparison.code]);
  const gapsBySide = coverageGapsBySide(shown);
  for (const barView of BAR_VIEWS) {
    drawGapChart({ view: barView, ...gapsBySide, everyoneElse, benchmarkDisplaySettings, focus, comparison, noDataExplanation });
  }
}

// The gap chart's three views of the same shares, one shown at a time: how
// many times its share each country's coverage is, the difference in
// percentage points, or every country on a scatter plot. All drawn with the
// page, so switching only shows one and hides the others. The view shown goes
// in the URL, in place of the one there, and in every control's link, so it
// stays as the visitor changes the other choices or reloads. On the page's
// first load, a script in dashboard.html has shown it already, before the
// page was first drawn.
function addGapChartModes(firstView, controls) {
  const chooseView = view => {
    showGapChartView(view);
    const queryString = withView(location.search, view);
    history.replaceState(null, "", location.pathname + queryString + location.hash);
    // Only the view changed, which is drawn already: back or forward to this
    // entry has nothing to draw.
    queryDrawn = queryString;
    controls.showViewInLinks(view);
  };
  showGapChartView(firstView);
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
function fillBenchmarkSpans(selector, text, benchmarkDisplaySettings) {
  for (const span of document.querySelectorAll(selector)) {
    if (span.classList.contains("benchmark-definition")) span.replaceChildren(...withBenchmarkLinked(text, benchmarkDisplaySettings));
    else span.textContent = text;
  }
}
