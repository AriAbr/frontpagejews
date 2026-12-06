// The comparison-country picker, the benchmark choice, the outlet checkboxes
// and the period.
//
// Each choice is a new query string: each country is a link, choosing a
// benchmark goes to its own URL, the outlets are a GET form, and picking a
// year goes to its URL. The page follows them without reloading, drawing
// itself again in place (see page.js).
//
// Each choice is counted in Google Analytics on the way, as comparison_change,
// benchmark_change, outlets_change or period_change, with what was chosen.
import { track } from "./analytics.js";
import { BENCHMARK_DISPLAY_SETTINGS } from "./benchmark-display-settings.js";
import { groupCode } from "./chart-data.js";
import { choicesQuery, countryMatches, GAP_CHART_VIEWS, neighboringPeriods, withView } from "./choices.js";
import { describeOutlets, describePeriod } from "./formats.js";
import { drawingSignal } from "./drawing.js";
import { arrowIcon } from "./icons.js";

// years: every past year there's data for, "YYYY", oldest first. year: the
// one shown, or null for the last 12 months.
// view: the gap chart's view shown, carried along by every control.
// choose: called with the outlets form's query string when it changes, as
// the page follows it in place rather than the form being sent.
//
// Returns showViewInLinks, for when the visitor switches the view: every
// control's link, and the outlets form, then carries the new one.
export function setUpControls({ choices, comparison, suggestion, selectedOutlets, benchmark, years, year, view, choose }) {
  // What's shown, for each control to change one part of.
  const chosen = { selectedOutlets, comparisonCountries: comparison.members.map(member => member.code), benchmark, year, view };
  setUpCountryControl({ choices, comparison, suggestion, chosen });
  setUpBenchmarkControl(chosen);
  setUpOutletControl(chosen, choose);
  setUpPeriodControl({ years, chosen });
  return { showViewInLinks };
}

// Changes the gap chart's view in every link to a choice on the page (each
// one's href is a query string: "?vs=CHN&by=gdp"), the country picker's two
// hrefs for each country, and the outlets form.
function showViewInLinks(view) {
  for (const link of document.querySelectorAll('a[href^="?"]')) link.setAttribute("href", withView(link.getAttribute("href"), view));
  for (const link of document.querySelectorAll("a[data-alone-href]")) {
    link.dataset.aloneHref = withView(link.dataset.aloneHref, view);
    link.dataset.combinedHref = withView(link.dataset.combinedHref, view);
  }
  setFormView(document.getElementById("outlet-form"), view);
}

// The outlets form's view field, left out (rather than sent empty) for the
// view shown unless another is chosen.
function setFormView(form, view) {
  form.elements.view.value = view;
  form.elements.view.disabled = view === GAP_CHART_VIEWS[0];
}

// Country picker: focus opens the full list, typing filters it (anywhere in
// the name), arrows move, Enter follows the highlighted link, Escape closes.
// Each country in it links to comparing with that country alone.
//
// Pinned above them, a button that turns the list into one for combining
// another country with the comparison, and back. Under the box, the countries
// combined, once there's more than one, and a country to combine with, if one
// overlaps enough with the comparison (see combiningSuggestion).
function setUpCountryControl({ choices, comparison, suggestion, chosen }) {
  const search = document.getElementById("country-search");
  const list = document.getElementById("country-list");
  const noMatchesItem = list.querySelector(".none");
  const { comparisonCountries } = chosen;
  // The list has two modes: picking a country to compare with alone, or one
  // to combine with the comparison. Which it's in, for the links' tracking
  // and `filter` to read; changed only by startCombining and stopCombining.
  let isCombining = false;
  // Pinned at the top of the list: switches it from one mode to the other.
  const combineToggle = document.createElement("button");
  combineToggle.type = "button";
  const combineItem = document.createElement("li");
  combineItem.className = "combine";
  combineItem.append(combineToggle);
  list.insertBefore(combineItem, noMatchesItem);
  for (const { code, name } of choices) {
    const link = document.createElement("a");
    link.className = "country";
    link.textContent = name;
    link.dataset.aloneHref = choicesQuery({ ...chosen, comparisonCountries: [code] });
    link.dataset.combinedHref = choicesQuery({ ...chosen, comparisonCountries: [...comparisonCountries, code] });
    link.addEventListener("click", () => track("comparison_change", { country: isCombining ? `${comparison.name} + ${name}` : name }));
    const item = document.createElement("li");
    if (comparisonCountries.includes(code)) item.className = "current";
    item.append(link);
    list.insertBefore(item, noMatchesItem);
  }
  showCombining({ comparison, suggestion, chosen });
  const items = [...list.querySelectorAll("li:not(.none)")];
  search.value = comparison.name;
  let highlightedIndex = -1;

  const shownRows = () => items.filter(li => !li.hidden);
  const highlight = index => {
    const shown = shownRows();
    items.forEach(li => li.classList.remove("active"));
    highlightedIndex = shown.length ? (index + shown.length) % shown.length : -1;
    if (highlightedIndex >= 0) {
      shown[highlightedIndex].classList.add("active");
      // The button for combining is pinned in view already.
      if (!shown[highlightedIndex].classList.contains("combine")) shown[highlightedIndex].scrollIntoView({ block: "nearest" });
    }
  };
  // The button for switching modes shows only in the full list. Combining,
  // the countries already chosen are left out.
  const filter = () => {
    const typed = search.value.trim();
    const isFiltering = typed !== "";
    for (const li of items) {
      const isCombineButton = li.classList.contains("combine");
      if (isCombineButton) {
        li.hidden = isFiltering;
        continue;
      }
      const isAlreadyCombined = isCombining && li.classList.contains("current");
      const isFilteredOut = isFiltering && !countryMatches(li.textContent, typed);
      li.hidden = isAlreadyCombined || isFilteredOut;
    }
    noMatchesItem.hidden = shownRows().length > 0;
    highlight(typed ? 0 : -1);
  };
  // Switches the list to picking a country to combine with the comparison:
  // the box's placeholder says so, the button at the top offers the way back,
  // and each country links to the two combined.
  const startCombining = () => {
    isCombining = true;
    search.placeholder = "Combine with…";
    combineToggle.replaceChildren(arrowIcon("left"), "Back to all countries");
    for (const link of list.querySelectorAll("a.country")) link.href = link.dataset.combinedHref;
  };
  // Switches it back to picking a country to compare with alone, as it starts
  // out, and as it goes back to on closing.
  const stopCombining = () => {
    isCombining = false;
    search.placeholder = "Filter countries";
    combineToggle.textContent = "+ Combine with another country";
    for (const link of list.querySelectorAll("a.country")) link.href = link.dataset.aloneHref;
  };
  stopCombining();
  const open = () => { list.hidden = false; };
  const close = () => {
    list.hidden = true;
    search.value = comparison.name;
    stopCombining();
  };

  search.addEventListener("focus", () => {
    search.value = "";
    filter();
    open();
    const here = list.querySelector(".current");
    if (here) here.scrollIntoView({ block: "center" });
  });
  search.addEventListener("input", () => { filter(); open(); });
  search.addEventListener("keydown", event => {
    if (event.key === "ArrowDown") { event.preventDefault(); open(); highlight(highlightedIndex + 1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); highlight(highlightedIndex - 1); }
    else if (event.key === "Enter" && highlightedIndex >= 0) { shownRows()[highlightedIndex].querySelector("a, button").click(); }
    else if (event.key === "Escape") { close(); search.blur(); }
  });
  // Close on outside clicks; mousedown on the list keeps focus so a click lands.
  list.addEventListener("mousedown", event => event.preventDefault());
  search.addEventListener("blur", close);
  combineToggle.addEventListener("click", () => {
    if (isCombining) {
      stopCombining();
    } else {
      startCombining();
    }
    search.value = "";
    filter();
    list.scrollTop = 0;
  });
}

// Under the country picker: the countries combined into the comparison, if
// there's more than one, each a link to the comparison without it; then the
// suggestion, if there is one, "+ Combine with Ukraine (52% overlap)", drawn
// like them but dashed, as one that could be. Nothing, most of the time.
function showCombining({ comparison, suggestion, chosen }) {
  const combining = document.getElementById("combining");
  const members = comparison.members.length > 1 ? comparison.members : [];
  for (const member of members) {
    // Only the cross is a link: the name is a label, not a choice.
    const removeLink = document.createElement("a");
    removeLink.className = "remove";
    removeLink.href = choicesQuery({
      ...chosen,
      comparisonCountries: chosen.comparisonCountries.filter(code => code !== member.code),
    });
    removeLink.textContent = "×";
    removeLink.setAttribute("aria-label", `Take ${member.name} out`);
    removeLink.addEventListener("click", () => track("comparison_change", { country: `${comparison.name} - ${member.name}` }));
    const chip = document.createElement("span");
    chip.className = "comparison-member";
    chip.append(member.name, removeLink);
    combining.append(chip);
  }
  if (suggestion) {
    const link = document.createElement("a");
    link.className = "combining-suggestion";
    link.href = choicesQuery({ ...chosen, comparisonCountries: [...chosen.comparisonCountries, suggestion.code] });
    // In two parts, so a narrow screen wraps it between them.
    const action = document.createElement("span");
    action.textContent = `+ Combine with ${suggestion.name}`;
    const overlap = document.createElement("span");
    overlap.textContent = `(${Math.round(suggestion.overlapPercentage * 100)}% overlap)`;
    link.append(action, " ", overlap);
    link.addEventListener("click", () => track("comparison_change", { country: `${comparison.name} + ${suggestion.name}` }));
    combining.append(link);
  }
  combining.hidden = !combining.children.length;
}

// Benchmark choice: a button that opens a link per benchmark, each with its
// label and, under it, what it is. The button shows the chosen one the same
// way. Arrow keys move between the links, Escape closes the list.
function setUpBenchmarkControl(chosen) {
  const { benchmark } = chosen;
  const toggle = document.getElementById("benchmark-toggle");
  const list = document.getElementById("benchmark-list");
  const dropdown = list.parentElement;
  const describeBenchmark = (element, displaySettings) => {
    const label = document.createElement("span");
    label.className = "label";
    label.textContent = displaySettings.label;
    const description = document.createElement("span");
    description.className = "description";
    description.textContent = displaySettings.description;
    element.append(label, description);
  };
  for (const [benchmarkOption, displaySettings] of Object.entries(BENCHMARK_DISPLAY_SETTINGS)) {
    const link = document.createElement("a");
    link.href = choicesQuery({ ...chosen, benchmark: benchmarkOption });
    describeBenchmark(link, displaySettings);
    link.addEventListener("click", () => track("benchmark_change", { benchmark: benchmarkOption }));
    const item = document.createElement("li");
    if (benchmarkOption === benchmark) {
      item.className = "current";
      link.setAttribute("aria-current", "true");
    }
    item.append(link);
    list.append(item);
  }
  describeBenchmark(toggle, BENCHMARK_DISPLAY_SETTINGS[benchmark]);
  const links = [...list.querySelectorAll("a")];

  const open = () => {
    list.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
  };
  const close = () => {
    list.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  };
  toggle.addEventListener("click", () => {
    if (list.hidden) open();
    else close();
  });
  dropdown.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      close();
      toggle.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      open();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const current = links.indexOf(document.activeElement);
      // From the button, down goes to the first link and up to the last.
      const next = current === -1 ? (step === 1 ? 0 : links.length - 1) : current + step;
      links[(next + links.length) % links.length].focus();
    }
  });
  // Closes when a click or focus lands anywhere else.
  document.addEventListener("click", event => {
    if (!dropdown.contains(event.target)) close();
  }, { signal: drawingSignal() });
  dropdown.addEventListener("focusout", event => {
    if (!dropdown.contains(event.relatedTarget)) close();
  });
}

// Outlets: a button that opens the checkboxes. Ticking doesn't reload the
// page, which would close the list after every click; closing it does, if the
// outlets ticked have changed. The form carries the comparison, benchmark,
// year and the gap chart's view along, and starts with the chosen outlets
// ticked.
function setUpOutletControl({ selectedOutlets, comparisonCountries, benchmark, year, view }, choose) {
  const form = document.getElementById("outlet-form");
  form.elements.vs.value = groupCode(comparisonCountries);
  form.elements.by.value = benchmark;
  // With no year, the field is left out, rather than sent empty.
  form.elements.year.value = year ?? "";
  form.elements.year.disabled = !year;
  setFormView(form, view);
  const boxes = [...form.querySelectorAll("input[name=outlet]")];
  for (const box of boxes) box.checked = selectedOutlets.includes(box.value);
  const toggle = document.getElementById("outlets-toggle");
  const list = document.getElementById("outlet-list");
  const dropdown = list.parentElement;

  const tickedOutlets = () => boxes.filter(box => box.checked).map(box => box.value);
  const describeTicked = () => {
    const description = describeOutlets(tickedOutlets().length, boxes.length);
    toggle.textContent = capitalize(description);
  };
  const open = () => {
    list.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
  };
  const close = () => {
    if (list.hidden) return;
    list.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    const ticked = tickedOutlets();
    const changed = ticked.length !== selectedOutlets.length || ticked.some(outlet => !selectedOutlets.includes(outlet));
    if (!changed) return;
    track("outlets_change", { outlets: ticked.join(",") });
    // The fields left out (disabled) aren't in the form's data.
    choose(`?${new URLSearchParams(new FormData(form))}`);
  };

  describeTicked();
  toggle.addEventListener("click", () => { if (list.hidden) open(); else close(); });
  list.querySelector(".done").addEventListener("click", () => { close(); toggle.focus(); });
  dropdown.addEventListener("keydown", event => {
    if (event.key === "Escape") { close(); toggle.focus(); }
  });
  document.addEventListener("click", event => { if (!dropdown.contains(event.target)) close(); }, { signal: drawingSignal() });
  // Unticking every outlet would mean "all", so keep at least one.
  form.addEventListener("change", event => {
    if (!tickedOutlets().length) event.target.checked = true;
    describeTicked();
  });
}

// Period: a button that opens a link to the last 12 months and, under it, a
// link to each year there's data for, newest first, so the list runs back in
// time from the last 12 months. Either side of the button, a link a year
// earlier and later; a year later than the newest is the last 12 months.
function setUpPeriodControl({ years, chosen }) {
  const toggle = document.getElementById("period-toggle");
  const panel = document.getElementById("period-panel");
  const dropdown = panel.parentElement;
  toggle.textContent = capitalize(describePeriod(chosen.year));

  const lastMonths = document.getElementById("period-last-months");
  lastMonths.href = choicesQuery({ ...chosen, year: null });
  lastMonths.addEventListener("click", () => trackPeriod(null));
  lastMonths.textContent = capitalize(describePeriod(null));
  if (!chosen.year) markCurrent(lastMonths);

  const { earlier, later } = neighboringPeriods(years, chosen.year);
  setUpStep({ link: document.getElementById("period-earlier"), period: earlier, chosen });
  setUpStep({ link: document.getElementById("period-later"), period: later, chosen });

  const yearGrid = document.getElementById("period-years");
  for (const year of [...years].reverse()) {
    const cell = document.createElement("a");
    cell.textContent = year;
    cell.href = choicesQuery({ ...chosen, year });
    cell.addEventListener("click", () => trackPeriod(year));
    if (year === chosen.year) markCurrent(cell);
    yearGrid.append(cell);
  }

  const open = () => {
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
  };
  const close = () => {
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  };
  toggle.addEventListener("click", () => {
    if (panel.hidden) open();
    else close();
  });
  dropdown.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      close();
      toggle.focus();
    }
  });
  // Closes when a click or focus lands anywhere else.
  document.addEventListener("click", event => {
    if (!dropdown.contains(event.target)) close();
  }, { signal: drawingSignal() });
  dropdown.addEventListener("focusout", event => {
    if (event.relatedTarget && !dropdown.contains(event.relatedTarget)) close();
  });
}

// A year earlier or later: a link to it, or with none, the arrow grayed out.
function setUpStep({ link, period, chosen }) {
  if (period === undefined) {
    link.setAttribute("aria-disabled", "true");
    return;
  }
  link.href = choicesQuery({ ...chosen, year: period });
  link.title = capitalize(describePeriod(period));
  link.addEventListener("click", () => trackPeriod(period));
}

// The period picked, in bold.
function markCurrent(link) {
  link.className = "current";
  link.setAttribute("aria-current", "true");
}

// A year as "YYYY", or the last 12 months as "last 12 months".
function trackPeriod(year) {
  track("period_change", { period: year ?? describePeriod(null) });
}

// "last 12 months" → "Last 12 months".
function capitalize(text) {
  return text[0].toUpperCase() + text.slice(1);
}
