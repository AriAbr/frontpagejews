// The benchmark choice and the outlet checkboxes.
//
// Each choice is a new query string, carrying the others along: choosing a
// benchmark goes to its own URL, and closing the outlets goes to theirs. The page
// follows them without reloading, drawing itself again in place (see page.js).
//
// Each choice is counted in Google Analytics on the way, as benchmark_change
// or outlets_change, with what was chosen.
import { track } from "./analytics.js";
import { BENCHMARK_DISPLAY_SETTINGS } from "./benchmark-display-settings.js";
import { choicesQuery } from "./choices.js";
import { capitalize, describeOutlets } from "./formats.js";
import { drawingSignal } from "./drawing.js";

// choose: called with the outlets' query string when they change. Returns
// showPickedCountries, for the countries picked on the chart since, so the
// other choices carry them along.
export function setUpControls({ data, selectedOutlets, benchmark, pickedCountries, shownApart, combinedByVisitor, choose }) {
  // What's shown, for each control to change one part of.
  const chosen = { selectedOutlets, benchmark, pickedCountries, shownApart, combinedByVisitor };
  const benchmarkLinks = setUpBenchmarkControl(chosen, data);
  setUpOutletControl(chosen, data, choose);
  return {
    showPickedCountries(countries) {
      chosen.pickedCountries = countries;
      for (const [benchmarkOption, link] of benchmarkLinks) link.href = choicesQuery({ ...chosen, benchmark: benchmarkOption }, data);
    },
  };
}

// Benchmark choice: a button that opens a link per benchmark, each with its
// label and, under it, what it is. The button shows the chosen one the same
// way. Arrow keys move between the links, Escape closes the list. Returns the
// links, by benchmark.
function setUpBenchmarkControl(chosen, data) {
  const { benchmark } = chosen;
  const toggle = document.getElementById("benchmark-toggle");
  const list = document.getElementById("benchmark-list");
  const dropdown = list.parentElement;
  const benchmarkLinks = new Map();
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
    link.href = choicesQuery({ ...chosen, benchmark: benchmarkOption }, data);
    benchmarkLinks.set(benchmarkOption, link);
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
  return benchmarkLinks;
}

// Outlets: a button that opens the checkboxes. Ticking doesn't reload the
// page, which would close the list after every click; closing it does, if the
// outlets ticked have changed. It starts with the chosen outlets ticked.
function setUpOutletControl(chosen, data, choose) {
  const { selectedOutlets } = chosen;
  const form = document.getElementById("outlet-form");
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
    choose(choicesQuery({ ...chosen, selectedOutlets: ticked }, data));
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
