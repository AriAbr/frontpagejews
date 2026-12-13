// Loads data.json, applies the visitor's choices from the query string, and
// fills in the page.
//
// A change of choice doesn't reload the page: the link's or the form's query
// string goes in the address, and the page draws itself again in place. The
// old drawing stays up until the new one's data is in, and is then swapped
// for the new one all at once, so the page never shows half of one, and the
// two are easy to compare. Back and forward go between the choices the same
// way.
import { track } from "./analytics.js";
import { BENCHMARK_DISPLAY_SETTINGS } from "./benchmark-display-settings.js";
import { countryName, measuresByYear } from "./chart-data.js";
import { choicesFromUrl, choicesQuery, withCombinedByVisitor, withoutCombinedByVisitor, withShownApart, withoutShownApart } from "./choices.js";
import { setUpControls } from "./controls.js";
import { startNextDrawing } from "./drawing.js";
import { LAST_MONTHS, timeAgo } from "./formats.js";
import { drawGapsDotsChart, reserveSentenceRoom } from "./gaps-dots-chart.js";
import { drawSummaryBar } from "./summary-bar.js";

// The parts of the page a drawing fills in. Each is copied as the server sent
// it, before the first drawing, and put back from the copy before each next
// one, so every drawing starts from the same empty page. Not the chart's
// canvas, which stays, so the next drawing moves its dots from where they were,
// and the chart stays scrolled where it was on a phone.
const DRAWN_PARTS = [".controls", "#summary", "#gaps-dots-sentence", "#gaps-dots-panel"];
// In the copy too, before the data's fetched.
reserveSentenceRoom();
const blankParts = DRAWN_PARTS.map(selector => document.querySelector(selector).cloneNode(true));

// The query string drawn last (null before the first drawing), and how many
// drawings have been asked for, so a slow one overtaken by a later choice
// isn't shown.
let queryDrawn = null;
let drawingsAsked = 0;
// country-sets.json, fetched the first time the visitor combines countries: it's big,
// and only needed then.
let countrySetsLoading = null;
function loadCountrySets() {
  if (countrySetsLoading === null) {
    // If it fails, the next try fetches it again.
    countrySetsLoading = fetchJson("country-sets.json").catch(error => {
      countrySetsLoading = null;
      throw error;
    });
  }
  return countrySetsLoading;
}

// The page's start: the data, then the choices in the address, then every
// later choice in place.
const siteData = await fetchJson("data.json");
// The chart is drawn onto canvases, so its text is in whatever font has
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

  if (!isFirstDrawing) clearDrawing();
  draw(prepared);
  queryDrawn = queryString;
}

// A choice's query string, as a new entry in the browser's history, drawn in
// place.
function choose(queryString) {
  history.pushState(null, "", location.pathname + queryString);
  // As the address has it: "?", for the defaults, is "".
  drawChoices(location.search);
}

// Follows every link to a choice (its href a query string, "?by=gdp")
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

// Everything a drawing needs, worked out before anything on the page changes:
// the choices, and the data.
async function prepareChoices(queryString) {
  const { selectedOutlets, benchmark, pickedCountries, shownApart, combinedByVisitor } = choicesFromUrl(queryString, siteData);
  const focus = { code: siteData.focus, name: countryName(siteData, siteData.focus) };
  // Only countries the visitor has combined need it: data.json has enough for the rest.
  let countrySets = null;
  if (combinedByVisitor.length > 0) countrySets = await loadCountrySets();
  return { data: siteData, selectedOutlets, benchmark, pickedCountries, shownApart, combinedByVisitor, countrySets, focus };
}

// Puts the drawn parts back as the server sent them, and lets go of what the
// drawing attached elsewhere: its charts, listeners and observers.
function clearDrawing() {
  for (const chart of Object.values(Chart.instances)) chart.destroy();
  startNextDrawing();
  for (const [index, selector] of DRAWN_PARTS.entries()) {
    document.querySelector(selector).replaceWith(blankParts[index].cloneNode(true));
  }
}

// Fills in the page for the prepared choices: its text, the controls and
// summary bar, then the chart, or the note that there's no data.
function draw({ data, selectedOutlets, benchmark, pickedCountries, shownApart, combinedByVisitor, countrySets, focus }) {
  const benchmarkDisplaySettings = BENCHMARK_DISPLAY_SETTINGS[benchmark];
  for (const span of document.querySelectorAll(".benchmark-noun")) span.textContent = benchmarkDisplaySettings.noun;
  const { showPickedCountries } = setUpControls({ data, selectedOutlets, benchmark, pickedCountries, shownApart, combinedByVisitor, choose });
  // The countries picked on the chart, as they change.
  let picked = pickedCountries;
  // Picking countries on the chart changes the address in place, as a change to the view
  // there is rather than a new one to go back from.
  const pickCountries = countries => {
    picked = countries;
    const queryString = choicesQuery({ selectedOutlets, benchmark, pickedCountries: countries, shownApart, combinedByVisitor }, data);
    history.replaceState(null, "", location.pathname + queryString + location.hash);
    queryDrawn = location.search;
    showPickedCountries(countries);
  };
  // Showing countries apart, or combining them again, changes the numbers, so it's a new
  // view, like another choice.
  const chooseCombining = changedCombining => {
    const choices = { selectedOutlets, benchmark, pickedCountries: picked, shownApart, combinedByVisitor, ...changedCombining };
    choose(choicesQuery(choices, data));
  };
  const combining = {
    shownApart,
    showApart(members, isCombinedByVisitor) {
      track("countries_show_apart", { countries: members.join(",") });
      // The visitor's own: no longer combined. Combined automatically: kept apart.
      if (isCombinedByVisitor) {
        chooseCombining({ combinedByVisitor: withoutCombinedByVisitor(combinedByVisitor, members) });
      } else {
        chooseCombining({ shownApart: withShownApart(shownApart, members) });
      }
    },
    combineAgain(members) {
      track("countries_combine_again", { countries: members.join(",") });
      chooseCombining({ shownApart: withoutShownApart(shownApart, members) });
    },
    combine(members) {
      track("countries_combine", { countries: members.join(",") });
      chooseCombining(withCombinedByVisitor({ combinedByVisitor, shownApart }, members));
    },
  };
  drawSummaryBar({ benchmarkDisplaySettings, selectedOutlets, outletCount: Object.keys(data.outlets).length });

  // In case a change of choice before this one failed to load.
  document.getElementById("load-failed").hidden = true;
  const hasData = data.periods.length > 0;
  document.getElementById("charts").hidden = !hasData;
  document.getElementById("no-data").hidden = hasData;
  if (!hasData) return;
  document.getElementById("charts").classList.remove("loading");
  const years = measuresByYear(data, selectedOutlets, benchmark, LAST_MONTHS, { shownApart, combinedByVisitor, countrySets });
  drawGapsDotsChart({ years, names: data.names, benchmarkDisplaySettings, focus, pickedCountries, pickCountries, combining });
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
