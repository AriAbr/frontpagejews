// The bar that takes the masthead's place once it scrolls away: the masthead
// is too tall to keep in view, so this says in a line what's being compared,
// beside every chart and in screenshots of it.
import { untilNextDrawing } from "./drawing.js";
import { describeOutlets } from "./formats.js";

// benchmarkDisplaySettings: the benchmark's entry in BENCHMARK_DISPLAY_SETTINGS.
// outletCount: how many outlets there are to choose from.
export function drawSummaryBar({ benchmarkDisplaySettings, selectedOutlets, outletCount }) {
  const outlets = describeOutlets(selectedOutlets.length, outletCount);
  const measures = element("span", `Coverage in ${outlets} vs ${benchmarkDisplaySettings.noun}`);
  const parts = document.createElement("div");
  parts.append(measures);
  document.getElementById("summary").append(parts);

  // Shown once the masthead has gone up behind where the bar sits, so what's
  // below the masthead, the chart, shows just below the bar rather
  // than behind it. Not before, since until then they say the same.
  const bar = document.getElementById("summary-bar");
  // For the CSS, so a jump to a heading stops below the bar, not behind it.
  document.documentElement.style.setProperty("--summary-bar-height", `${bar.offsetHeight}px`);
  const replaced = document.querySelector(".masthead");
  const replacedObserver = new IntersectionObserver(([entry]) => {
    bar.classList.toggle("shown", !entry.isIntersecting);
  }, { rootMargin: `-${bar.offsetHeight}px 0px 0px 0px` });
  replacedObserver.observe(replaced);
  untilNextDrawing(() => replacedObserver.disconnect());
}

function element(tag, text) {
  const created = document.createElement(tag);
  created.textContent = text;
  return created;
}
