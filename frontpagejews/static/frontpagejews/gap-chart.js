// Every country's gap between its share of coverage and its share of the
// benchmark, as a bar from the benchmark's line down the middle: right for
// more coverage than the benchmark's share, left for less. The page has two
// views of it, each drawn by drawGapChart, measuring the gap one of
// GAP_MEASURES' ways: how many times its share each country's coverage is,
// or the difference in percentage points.
//
// Each row pairs the two sides: the most over-covered country and the most
// under-covered in the top row, the second most of each in the next, and so
// on. It shows the top ROWS_BEFORE_SHOW_ALL rows, with Israel and the
// comparison country under them, after a blank row, where they're further
// down, until "Show all" shows every row, in a box of their own that scrolls.
//
// The plot takes the whole width, so the bars have room. The countries' gaps
// and names are over its outer parts, gaps outermost, so each list reads
// straight down, and a long bar runs under them: the bars are see-through, so
// the text reads over them and their length still shows.
import { ANIMATION, BAR_AXIS_MIDDLE, BAR_AXIS_SIDES, COLORS, FOREGROUND, SIDE_ARROW_SPACE, SIDE_ARROW_WIDTH, SIDE_NAME_SPACE, hideTooltipOnPressElsewhere, noDataNoteElement, OTHER_COUNTRIES_COLOR } from "./chart-common.js";
import { SMALL_SHARE } from "./chart-data.js";
import { untilNextDrawing } from "./drawing.js";
import { ordinal, percentagePoints } from "./formats.js";
import { arrowIcon } from "./icons.js";

// Where each side's bars are in the chart's datasets: the over-covered side's
// first, then the under-covered side's.
const OVER_COVERED_DATASET_INDEX = 0;
const UNDER_COVERED_DATASET_INDEX = 1;

// Each row, and its bars' thickness within it: as tall as the text, so the
// text crosses into a bar all at once rather than partway up a letter.
const ROW_HEIGHT = 20;
const BAR_THICKNESS = 14;
// Between the gaps' and the names' columns.
const SPACE_BETWEEN_COLUMNS = 8;
// The names' column narrows to reach no closer than this to the line, so the
// two sides' names don't meet in the middle; a longer name is cut short:
// "Democratic Republic o…".
const MIN_SPACE_BESIDE_LINE = 12;
// Between a country's name and its rank, for one shown under the top rows.
const SPACE_BEFORE_RANK = 6;
// The box's height for a period without data, about as tall as when it's full.
const WITHOUT_DATA_HEIGHT = 300;
// The rows shown until "Show all" is pressed: each side's largest gaps. Past
// them, the gaps are a few tenths of a point, down to a long run of 0.0.
const ROWS_BEFORE_SHOW_ALL = 20;

// The bars' opacity, as the two hex digits added to the end of their
// "#rrggbb" color: 4d is 77 of 255, about 30%.
const BAR_FILL_ALPHA = "4d";
// Other countries' bars' color: the gray of their dots, cut to "#rrggbb" to
// drop the dots' own opacity, so the bars' can be added instead.
const OTHER_COUNTRIES_BAR_COLOR = OTHER_COUNTRIES_COLOR.slice(0, 7);
// How much of the page's text color is mixed into a highlighted country's
// color for its name (0 to 1), so the name stands out against its own bar,
// which is a see-through tint of the same color. Other names are in the text
// color itself.
const HIGHLIGHTED_NAME_TEXT_COLOR_MIX = 0.25;
// The lines from each name to its bar: faint, at this much of the grid lines'
// opacity (0 to 1), so they're fainter than the grid, and the hovered bar's
// brighter, at this much of the page's muted text color's.
const NAME_LINES_OPACITY = 0.5;
const HOVERED_NAME_LINE_OPACITY = 0.4;

// In percentage points: the distance between grid lines, 5 points. When a gap
// goes past the benchmark's usual axis end, the end is rounded up to a
// multiple of this.
const AXIS_STEP = 0.05;
// When the axis reaches past this many points (25) either way, only every
// other grid line is labeled, every 10 points, so the labels don't crowd, as
// with conflict deaths' ±40.
const LABEL_EVERY_GRID_LINE_UP_TO = 0.25;

// In multiples: the grid's steps, the smallest that needs no more than
// MAX_MULTIPLE_GRID_LINES lines to reach the longest bar.
const MULTIPLE_GRID_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const MAX_MULTIPLE_GRID_LINES = 6;

// The least room between the dashed line's name and the grid labels beside it,
// which are left out where there's less.
const MIDDLE_LABEL_SPACE = 20;
// The rows of empty corner the note under the chart needs to sit in it.
const NOTE_ROWS = 2;

const roundUp = (number, step) => Math.ceil(number / step) * step;

// Chart.js's interaction mode, choosing which bar the cursor hovers: the one
// in the cursor's row, on the cursor's side of the line down the middle. The
// cursor can be anywhere along that half of the row, so a tiny bar can still
// be hovered.
Chart.Interaction.modes.barOnSideOfRow = (chart, event, options, useFinalPosition) => {
  const barsInRow = Chart.Interaction.modes.index(chart, event, { axis: "y", intersect: false }, useFinalPosition);
  const benchmarkLineX = chart.scales.x.getPixelForValue(0);
  const cursorDatasetIndex = event.x >= benchmarkLineX ? OVER_COVERED_DATASET_INDEX : UNDER_COVERED_DATASET_INDEX;
  // A row past the end of the shorter side has no bar on that side.
  return barsInRow.filter(bar => bar.datasetIndex === cursorDatasetIndex && chart.data.datasets[cursorDatasetIndex].data[bar.index].code);
};

// Chart.js's tooltip position for a bar: its start, on the line down the
// middle, rather than its end, where the line from its name meets it.
Chart.Tooltip.positioners.barStart = tooltipItems => {
  if (tooltipItems.length === 0) return false;
  const bar = tooltipItems[0].element;
  return { x: bar.base, y: bar.y };
};

// view: which of GAP_MEASURES to draw, into the page's #gap-chart-{view}.
// overCovered, underCovered: each country's measures with its coverageGap,
// furthest from the benchmark first, from coverageGapsBySide in chart-data.js.
// benchmarkDisplaySettings: the benchmark's entry in BENCHMARK_DISPLAY_SETTINGS.
// noDataExplanation: for a period without a single day of data, why. The box
// is drawn empty and shaded, with the "No data ⓘ" note over it.
// everyoneElse: the countries not shown, together, from withSmallCountriesTogether.
export function drawGapChart({ view, overCovered: coverageGapsOver, underCovered: coverageGapsUnder, everyoneElse, benchmarkDisplaySettings, focus, comparison, noDataExplanation }) {
  const measure = GAP_MEASURES[view];
  const viewElement = document.getElementById(`gap-chart-${view}`);
  const { overCovered, underCovered } = measure.sides(coverageGapsOver, coverageGapsUnder);
  if (!noDataExplanation) describeEveryoneElse({ noteElement: viewElement.querySelector(".chart-note"), overCovered, underCovered, everyoneElse, benchmarkDisplaySettings });
  const allCountries = [...overCovered, ...underCovered];
  const axisMax = measure.axisMax(allCountries, benchmarkDisplaySettings);
  const gridLines = measure.gridLines(axisMax);

  // The highlighted countries' color, as in the legend; other countries have none.
  const highlightColorOf = country => {
    if (country.code === focus.code) return COLORS.focus;
    if (country.code === comparison.code) return COLORS.comparison;
    return null;
  };

  const isHighlighted = country => highlightColorOf(country) !== null;
  let isShowingAll = false;
  let rows = rowsShown(overCovered, underCovered, isShowingAll, isHighlighted);

  const wrapper = viewElement.querySelector(".gap-chart-wrap");
  const fitWrapperToRows = () => {
    wrapper.style.height = noDataExplanation ? `${WITHOUT_DATA_HEIGHT}px` : `${rows.overCovered.length * ROW_HEIGHT}px`;
  };
  fitWrapperToRows();

  // The plot is inset from the canvas's edges by half the width of the
  // axis's end labels ("−15", "+15"). Those labels are centered over the
  // plot's ends, so they then end flush with the canvas's edges, lined up
  // with the gap figures. The grid lines at the plot's ends aren't drawn,
  // since they'd run through the gap figures.
  const axisLabelsRow = viewElement.querySelector(".gap-chart-axis");
  const endLabels = gridLines.slice(-2).map(line => line.label);
  const plotInset = Math.ceil(Math.max(...endLabels.map(label => textWidthIn(axisLabelsRow, label))) / 2);
  const isAtPlotEnd = value => Math.abs(Math.abs(value) - axisMax) < axisMax / 1000;

  const gapChart = new Chart(viewElement.querySelector(".gap-chart"), {
    type: "bar",
    data: chartData(rows, measure, axisMax, highlightColorOf),
    options: {
      indexAxis: "y",
      animation: ANIMATION,
      // A hovered bar's color changes at once, in one redraw, rather than over
      // a few: redrawing a canvas this tall again and again is slow on a
      // phone.
      transitions: { active: { animation: { duration: 0 } } },
      maintainAspectRatio: false,
      layout: { padding: { left: plotInset, right: plotInset } },
      interaction: { mode: "barOnSideOfRow" },
      scales: {
        x: {
          min: -axisMax,
          max: axisMax,
          // Labeled above the scrolling box instead, so they stay in view. See axisLabels.
          ticks: { display: false },
          // A grid line at each of the measure's, rather than Chart.js's own.
          afterBuildTicks: scale => {
            scale.ticks = [{ value: 0 }, ...gridLines.map(line => ({ value: line.value }))];
          },
          grid: { drawTicks: false, color: ({ tick }) => (isAtPlotEnd(tick.value) ? "transparent" : Chart.defaults.borderColor) },
          border: { display: false },
        },
        y: { display: false },
      },
      plugins: {
        // None: Israel's and the comparison country's names are in their
        // colors beside their bars.
        legend: { display: false },
        tooltip: {
          position: "barStart",
          withoutAnimation: true,
          awayFromBar: true,
          aboveOrBelowIfNoRoomBeside: true,
          // When the popup opens above or below the bar, as on a phone
          // where there's no room beside it, its arrow points halfway from
          // the line down the middle to the gap figures on the bar's side.
          // Pointing at the bar's start would put both sides' arrows on the
          // same spot.
          aboveOrBelowAt: item => halfwayToGapsColumn(item.chart, item),
          displayColors: false,
          callbacks: { title: items => items[0].raw.name },
          // Under the name, in place of lines of text.
          bodyFor: item => measure.tooltipBody(item.raw, benchmarkDisplaySettings),
        },
      },
    },
    plugins: [
      textColumns(allCountries, measure, benchmarkDisplaySettings),
      axisLabels(axisLabelsRow, gridLines),
      benchmarkLine(),
      barLabels(measure, benchmarkDisplaySettings, highlightColorOf),
      ...(noDataExplanation ? [shadedWithoutData(wrapper, noDataExplanation)] : []),
    ],
  });
  hideTooltipOnPressElsewhere(gapChart);

  const scrollArea = viewElement.querySelector(".gap-chart-scroll");
  fadeEdgesWhileScrolling(scrollArea, gapChart);

  // Only where there are more rows than the top ones to show.
  const showAllButton = viewElement.querySelector(".show-all");
  showAllButton.hidden = Math.max(overCovered.length, underCovered.length) <= ROWS_BEFORE_SHOW_ALL;
  // The box stays as tall as the top rows when every row shows, and the rest
  // scroll, so nothing on the page moves and the button stays put.
  if (!showAllButton.hidden) scrollArea.style.maxHeight = wrapper.style.height;
  const showAllLabel = `Show all ${allCountries.length} countries`;
  showAllButton.textContent = showAllLabel;
  showAllButton.addEventListener("click", () => {
    isShowingAll = !isShowingAll;
    showAllButton.textContent = isShowingAll ? `Show top ${ROWS_BEFORE_SHOW_ALL}` : showAllLabel;
    rows = rowsShown(overCovered, underCovered, isShowingAll, isHighlighted);
    gapChart.setActiveElements([]);
    gapChart.tooltip.setActiveElements([], { x: 0, y: 0 });
    gapChart.data = chartData(rows, measure, axisMax, highlightColorOf);
    fitWrapperToRows();
    // At once, rather than rising from the line again, and at the new height.
    gapChart.resize();
    gapChart.update("none");
    scrollArea.scrollTop = 0;
  });
}

// The two ways of measuring a country's gap, one for each view:
//
// sides: the countries on each side, furthest from the line first, from
//   coverageGapsBySide's.
// plotted: how far from the line the country's bar reaches, given how far
//   the axis does.
// barLabel: the figure beside the bar, given the benchmark's display settings.
// axisMax: how far the axis reaches, the same each way so the line stays in
//   the middle.
// gridLines: the grid lines either side of the line, each with its label and
//   whether that label shows (isLabeled), in pairs out from the line, the
//   last pair at ±axisMax.
// tooltipBody: what the tooltip shows under the country's name.
const GAP_MEASURES = {
  // The difference between the two shares, in percentage points.
  points: {
    sides: (overCovered, underCovered) => ({ overCovered, underCovered }),
    plotted: country => country.coverageGap,
    barLabel: country => percentagePoints(country.coverageGap),
    // The benchmark's usual gapAxisMax, or, if a gap is larger, that gap
    // rounded up to a grid line.
    axisMax: (countries, benchmarkDisplaySettings) => {
      let largestGap = 0;
      for (const country of countries) largestGap = Math.max(largestGap, Math.abs(country.coverageGap));
      return Math.max(benchmarkDisplaySettings.gapAxisMax, roundUp(largestGap, AXIS_STEP));
    },
    // Every AXIS_STEP, signed like the bars' gaps: "−10", "+10".
    gridLines: axisMax => {
      const labelEvery = axisMax > LABEL_EVERY_GRID_LINE_UP_TO ? 2 : 1;
      // In whole steps, so floating-point sums don't drift off the lines.
      const stepCount = Math.round(axisMax / AXIS_STEP);
      const lines = [];
      for (let step = 1; step <= stepCount; step++) {
        const isLabeled = step % labelEvery === 0;
        for (const value of [-step * AXIS_STEP, step * AXIS_STEP]) lines.push({ value, label: pointsAxisLabel(value), isLabeled });
      }
      return lines;
    },
    tooltipBody: pointsTooltipEquation,
  },

  // How many times its share of the benchmark each country's share of
  // coverage is. Both sides are on the same steps, so half its share is as
  // far left of the line as twice its share is right of it, and both are
  // labeled "2×": the side says which.
  //
  // A country with coverage but none of the benchmark (no conflict deaths)
  // is infinitely over-covered, so at the top of its side, the most covered
  // of those first. Its bar runs to the end of the axis, and in place of its
  // multiple is the benchmark's noneLabel: "no deaths". One with neither is
  // on the line, as in the points view.
  multiple: {
    sides: (overCovered, underCovered) => {
      const overSide = [];
      const underSide = [];
      for (const country of [...overCovered, ...underCovered]) {
        let multiple = country.mentionsPercentage / country.benchmarkPercentage;
        if (country.benchmarkPercentage === 0 && country.mentionsPercentage === 0) multiple = 1;
        if (multiple >= 1) overSide.push({ ...country, multiple });
        else underSide.push({ ...country, multiple });
      }
      // Infinity minus Infinity is NaN, so those fall through to coverage.
      overSide.sort((a, b) => b.multiple - a.multiple || b.mentionsPercentage - a.mentionsPercentage);
      underSide.sort((a, b) => a.multiple - b.multiple);
      return { overCovered: overSide, underCovered: underSide };
    },
    plotted: (country, axisMax) => (Number.isFinite(country.multiple) ? distanceFromLine(country.multiple) : axisMax),
    barLabel: (country, benchmarkDisplaySettings) => (Number.isFinite(country.multiple) ? multipleLabel(country.multiple) : benchmarkDisplaySettings.noneLabel),
    // The furthest bar, rounded out to a grid line, and at least to 2×, as
    // where there are no bars, in a period without data. Not counting the
    // infinite ones, which run to the end.
    axisMax: countries => {
      let furthestMultiple = 2;
      for (const country of countries) {
        if (Number.isFinite(country.multiple)) furthestMultiple = Math.max(furthestMultiple, Math.abs(distanceFromLine(country.multiple)) + 1);
      }
      return roundUp(furthestMultiple, multipleGridStep(furthestMultiple)) - 1;
    },
    // At 1/step and step, 1/(2 × step) and 2 × step, and so on, both
    // labeled "step×".
    gridLines: axisMax => {
      const gridStep = multipleGridStep(axisMax + 1);
      const lines = [];
      for (let multiple = gridStep; multiple <= axisMax + 1; multiple += gridStep) {
        if (multiple === 1) continue;
        const label = `${multiple}×`;
        for (const value of [-(multiple - 1), multiple - 1]) lines.push({ value, label, isLabeled: true });
      }
      return lines;
    },
    tooltipBody: multipleTooltipEquation,
  },
};

// The smallest of MULTIPLE_GRID_STEPS that reaches the multiple in no more
// than MAX_MULTIPLE_GRID_LINES lines.
function multipleGridStep(multiple) {
  for (const step of MULTIPLE_GRID_STEPS) {
    if (multiple <= step * MAX_MULTIPLE_GRID_LINES) return step;
  }
  return MULTIPLE_GRID_STEPS.at(-1);
}

// How far a multiple is from the line, in the same steps either way: 2× is
// one step right of it and 1/2 one step left, 5× four steps right and 1/5
// four steps left.
function distanceFromLine(multiple) {
  return multiple >= 1 ? multiple - 1 : -(1 / multiple - 1);
}

// A bar's multiple, the same way on both sides, "23×", as the side says
// which: 1/16 of its share is "16×" on the under-covered side.
const twoFigures = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 2 }).format;
function multipleLabel(multiple) {
  return `${twoFigures(multiple >= 1 ? multiple : 1 / multiple)}×`;
}

// The countries in each row, as two lists as long as each other, one for each
// side, with nothing where a side has no country in a row. With isShowingAll,
// every country; otherwise each side's top ROWS_BEFORE_SHOW_ALL, and under
// them, after a blank row, a highlighted country that's further down its
// side, so Israel and the comparison country always show. Both further down
// one side take a row each, in order; one on each side share a row. Each
// keeps its rank on its side, and the blank row above it is marked
// skippedRows on that side, for barLabels to show what's left out.
function rowsShown(overCovered, underCovered, isShowingAll, isHighlighted) {
  const rowCount = Math.max(overCovered.length, underCovered.length);
  if (isShowingAll || rowCount <= ROWS_BEFORE_SHOW_ALL) {
    return { overCovered: withEmptyRows(overCovered, rowCount), underCovered: withEmptyRows(underCovered, rowCount) };
  }
  const topRowCount = Math.min(rowCount, ROWS_BEFORE_SHOW_ALL);
  const shownOver = withEmptyRows(overCovered.slice(0, ROWS_BEFORE_SHOW_ALL), topRowCount);
  const shownUnder = withEmptyRows(underCovered.slice(0, ROWS_BEFORE_SHOW_ALL), topRowCount);
  const furtherDown = countries => {
    const highlighted = [];
    for (const [index, country] of countries.entries()) {
      if (index >= ROWS_BEFORE_SHOW_ALL && isHighlighted(country)) highlighted.push({ ...country, rank: index + 1 });
    }
    return highlighted;
  };
  const overFurtherDown = furtherDown(overCovered);
  const underFurtherDown = furtherDown(underCovered);
  const furtherDownRowCount = Math.max(overFurtherDown.length, underFurtherDown.length);
  if (furtherDownRowCount > 0) {
    const skippedRowsMark = countries => (countries.length > 0 ? { skippedRows: true } : undefined);
    shownOver.push(skippedRowsMark(overFurtherDown), ...withEmptyRows(overFurtherDown, furtherDownRowCount));
    shownUnder.push(skippedRowsMark(underFurtherDown), ...withEmptyRows(underFurtherDown, furtherDownRowCount));
  }
  return { overCovered: shownOver, underCovered: shownUnder };
}

// The countries, followed by nothing for as many rows as it takes to fill
// rowCount.
function withEmptyRows(countries, rowCount) {
  const filled = [...countries];
  while (filled.length < rowCount) filled.push(undefined);
  return filled;
}

// The chart's rows and its two datasets, from rowsShown.
function chartData(rows, measure, axisMax, highlightColorOf) {
  const rowLabels = [];
  for (let row = 0; row < rows.overCovered.length; row++) rowLabels.push(String(row));
  return {
    labels: rowLabels,
    // In the order of OVER_COVERED_DATASET_INDEX and UNDER_COVERED_DATASET_INDEX.
    datasets: [
      sideDataset(rows.overCovered, rowLabels, measure, axisMax, highlightColorOf),
      sideDataset(rows.underCovered, rowLabels, measure, axisMax, highlightColorOf),
    ],
  };
}

// One side's dataset: a bar in each row, for the side's country in that row.
// Each bar keeps its whole country, so the labels and tooltip can use its name
// and measures; a row with no country on this side has an empty bar.
function sideDataset(countriesByRow, rowLabels, measure, axisMax, highlightColorOf) {
  const barData = [];
  const barColors = [];
  for (const [rowIndex, rowLabel] of rowLabels.entries()) {
    const country = countriesByRow[rowIndex];
    barData.push({ row: rowLabel, plotted: country?.code ? measure.plotted(country, axisMax) : null, ...country });
    barColors.push(country ? `${highlightColorOf(country) ?? OTHER_COUNTRIES_BAR_COLOR}${BAR_FILL_ALPHA}` : null);
  }
  return {
    data: barData,
    parsing: { xAxisKey: "plotted", yAxisKey: "row" },
    backgroundColor: barColors,
    barThickness: BAR_THICKNESS,
    borderRadius: 2,
    // Both sides' bars in the middle of their row, rather than side by side.
    grouped: false,
  };
}

// The points view's tooltip body, under the country's name: the gap worked
// out as a subtraction down the page, then a note on rounding:
//
//      4.3%  share of coverage
//   −
//     13.9%  composite score
//   ───────
//   −  9.6   coverage gap*
//
// All three to one decimal, as the bars' gaps, so a small country's shares
// read 0.0%. Each is rounded on its own, so the result can be off by 0.1.
function pointsTooltipEquation({ mentionsPercentage, benchmarkPercentage, coverageGap }, benchmarkDisplaySettings) {
  const inPoints = fraction => (fraction * 100).toFixed(1);
  const gapPoints = percentagePoints(coverageGap);
  return tooltipEquation({
    top: { number: inPoints(mentionsPercentage), label: "share of coverage" },
    bottom: { number: inPoints(benchmarkPercentage), label: benchmarkDisplaySettings.shortShare },
    operator: "−",
    // Its sign as on its bar ("+", "−", or none for 0.0).
    result: { sign: gapPoints.match(/^[+−]/)?.[0] ?? "", number: gapPoints.replace(/^[+−]/, ""), unit: "", label: "coverage gap*" },
  });
}

// The multiple view's tooltip body: the multiple worked out as a division,
// the larger share over the smaller, so the result is the bar's own figure:
//
//      9.5%  share of coverage            4.3%  composite score
//   ÷                                  ÷
//      4.9%  composite score              1.3%  share of coverage
//   ───────                            ───────
//      1.9×  over-covered*                3.3×  under-covered*
//
// The shares to one decimal, or under 1%, to two figures, so a share like
// 0.0021% of conflict deaths doesn't read as 0.0%. With none of the
// benchmark there's nothing to divide by, so the result is N/A, and the note
// says why:
//
//      5.2%  share of coverage
//   ÷
//        0%  share of conflict deaths
//   ───────
//      N/A*  over-covered
//   * No conflict deaths to divide by.
function multipleTooltipEquation({ mentionsPercentage, benchmarkPercentage, multiple }, benchmarkDisplaySettings) {
  const coverage = { number: shareForDivision(mentionsPercentage), label: "share of coverage" };
  const benchmark = { number: shareForDivision(benchmarkPercentage), label: benchmarkDisplaySettings.shortShare };
  if (!Number.isFinite(multiple)) {
    return tooltipEquation({
      top: coverage,
      bottom: benchmark,
      operator: "÷",
      result: { sign: "", number: "N/A*", unit: null, label: "over-covered" },
      note: `* No ${benchmarkDisplaySettings.noun} to divide by.`,
    });
  }
  const isOver = multiple >= 1;
  return tooltipEquation({
    top: isOver ? coverage : benchmark,
    bottom: isOver ? benchmark : coverage,
    operator: "÷",
    result: { sign: "", number: twoFigures(isOver ? multiple : 1 / multiple), unit: "×", label: `${isOver ? "over" : "under"}-covered*` },
  });
}

// A share as a number of percent for multipleTooltipEquation: 9.5, 0.0021,
// or 0 for none, as a country without conflict deaths has.
function shareForDivision(fraction) {
  const inPercent = fraction * 100;
  if (inPercent === 0) return "0";
  return inPercent >= 1 ? inPercent.toFixed(1) : inPercent.toPrecision(2);
}

// The two shares worked out down the page, large, each number with what it
// is beside it, then the result under a rule, then a note that the numbers
// are rounded on their own, so the result may not follow from them exactly.
// top, bottom: {number, label}, each a share, in percent.
// result: {sign, number, unit, label}, unit null for a result in words.
// note: in place of the one on rounding, where the result needs another.
function tooltipEquation({ top, bottom, operator, result, note = "* Displayed numbers are rounded, so the math may be slightly off." }) {
  const equation = document.createElement("div");
  equation.className = "gap-equation";
  // The "%" in a column of its own after the number, so the numbers' last
  // digits, and so their decimal points, line up. A result with no unit
  // (null) is text, like "N/A*", which spans both columns instead, ending
  // where the shares' "%" do. The result's row is marked, so it alone is in
  // the full text color.
  const addRow = (number, unit, label, isResult = false) => {
    const cells = unit === null ? [["number spans-unit", number], ["label", label]] : [["number", number], ["unit", unit], ["label", label]];
    for (const [className, text] of cells) {
      const element = document.createElement("span");
      element.className = className;
      if (isResult) element.classList.add("result");
      element.textContent = text;
      equation.append(element);
    }
  };
  addRow(top.number, "%", top.label);
  addRow(bottom.number, "%", bottom.label);
  // Between the two shares rather than beside the second, so it doesn't read
  // as that share's sign.
  const operatorElement = document.createElement("span");
  operatorElement.className = "operator";
  operatorElement.textContent = operator;
  equation.append(operatorElement);
  const rule = document.createElement("span");
  rule.className = "rule";
  equation.append(rule);
  // In the operator's column, so all three numbers' digits line up.
  const resultSign = document.createElement("span");
  resultSign.className = "sign result";
  resultSign.textContent = result.sign;
  equation.append(resultSign);
  addRow(result.number, result.unit, result.label, true);

  const noteElement = document.createElement("div");
  noteElement.className = "rounding-note";
  noteElement.textContent = note;
  return [equation, noteElement];
}

// Fades the box's top and bottom edges while there are more rows beyond them,
// so it reads as a list that scrolls. A tooltip left open would stay put while
// its row scrolls away, so scrolling hides it. The fades are updated too when
// the canvas changes height, as "Show all" does, a moment after the click.
function fadeEdgesWhileScrolling(scrollArea, chart) {
  const onScroll = () => {
    const atTop = scrollArea.scrollTop <= 0;
    const atBottom = scrollArea.scrollTop + scrollArea.clientHeight >= scrollArea.scrollHeight - 1;
    scrollArea.classList.toggle("fade-top", !atTop);
    scrollArea.classList.toggle("fade-bottom", !atBottom);
    if (chart.getActiveElements().length > 0) {
      chart.setActiveElements([]);
      chart.tooltip.setActiveElements([], { x: 0, y: 0 });
      chart.update();
    }
  };
  onScroll();
  scrollArea.addEventListener("scroll", onScroll, { passive: true });
  const resizeObserver = new ResizeObserver(onScroll);
  resizeObserver.observe(chart.canvas);
  untilNextDrawing(() => resizeObserver.disconnect());
}

// A Chart.js plugin sizing the columns of gaps and names, before each layout
// of the chart: the gaps' as wide as the widest, and the names' as wide as
// the longest, but narrower where it'd come closer to the line than
// MIN_SPACE_BESIDE_LINE. The sizes are kept on the chart, as
// chart.textColumns, for barLabels.
function textColumns(countries, measure, benchmarkDisplaySettings) {
  return {
    id: "textColumns",
    beforeLayout(chart) {
      const { ctx } = chart;
      ctx.save();
      ctx.font = labelFont(true);
      let longestNameWidth = 0;
      for (const country of countries) longestNameWidth = Math.max(longestNameWidth, ctx.measureText(country.name).width);
      ctx.font = labelFont(false);
      let widestGapWidth = 0;
      for (const country of countries) widestGapWidth = Math.max(widestGapWidth, ctx.measureText(measure.barLabel(country, benchmarkDisplaySettings)).width);
      ctx.restore();

      const gapsColumnWidth = Math.ceil(widestGapWidth);
      const namesColumnWidth = Math.min(Math.ceil(longestNameWidth), Math.floor(chart.width / 2 - MIN_SPACE_BESIDE_LINE - gapsColumnWidth - SPACE_BETWEEN_COLUMNS));
      chart.textColumns = { namesColumnWidth, gapsColumnWidth };
    },
  };
}

// A Chart.js plugin labeling the grid lines in `labelsRow`, an element above the
// scrolling box, after each layout: "−15 −10 ← Under  Expected coverage
// Over → +10 +15", each grid label over its line, and the dashed line and its
// sides named over the middle. The grid labels those would run into are left
// out.
function axisLabels(labelsRow, gridLines) {
  return {
    id: "axisLabels",
    afterLayout(chart) {
      // The canvas sits inside the scrolling box, past its scrollbar's room.
      const canvasOffset = chart.canvas.getBoundingClientRect().left - labelsRow.getBoundingClientRect().left;
      const labelElements = [];
      const lineX = chart.scales.x.getPixelForValue(0);
      // "← Under  Expected coverage  Over →" over the line, the sides' words
      // reaching out from the middle's.
      const middleHalf = textWidthIn(labelsRow, BAR_AXIS_MIDDLE) / 2;
      const sideWidth = side => SIDE_ARROW_WIDTH + SIDE_ARROW_SPACE + textWidthIn(labelsRow, BAR_AXIS_SIDES[side]);
      const middleReach = middleHalf + SIDE_NAME_SPACE + Math.max(sideWidth("under"), sideWidth("over")) + MIDDLE_LABEL_SPACE;
      const middleElement = document.createElement("span");
      middleElement.className = "middle";
      middleElement.textContent = BAR_AXIS_MIDDLE;
      middleElement.style.left = `${canvasOffset + lineX}px`;
      labelElements.push(middleElement);
      for (const side of ["under", "over"]) {
        const sideElement = document.createElement("span");
        sideElement.className = `side ${side}`;
        const arrow = arrowIcon(side === "under" ? "left" : "right");
        if (side === "under") sideElement.append(arrow, BAR_AXIS_SIDES[side]);
        else sideElement.append(BAR_AXIS_SIDES[side], arrow);
        const edge = side === "under" ? lineX - middleHalf - SIDE_NAME_SPACE : lineX + middleHalf + SIDE_NAME_SPACE;
        sideElement.style.left = `${canvasOffset + edge}px`;
        labelElements.push(sideElement);
      }
      for (const { value, label, isLabeled } of gridLines) {
        if (!isLabeled) continue;
        const x = chart.scales.x.getPixelForValue(value);
        // Left out where the words over the line would run into it.
        if (Math.abs(x - lineX) - textWidthIn(labelsRow, label) / 2 < middleReach) continue;
        const labelElement = document.createElement("span");
        labelElement.textContent = label;
        labelElement.style.left = `${canvasOffset + x}px`;
        labelElements.push(labelElement);
      }
      labelsRow.replaceChildren(...labelElements);
    },
  };
}

// A percentage-point grid line's label: "−10", "0", "+10".
function pointsAxisLabel(value) {
  const points = Math.round(Math.abs(value) * 100);
  if (points === 0) return "0";
  return value < 0 ? `−${points}` : `+${points}`;
}

// How wide the text is in the element's font. Measured on a canvas, from the
// element's style, so it works while the chart is hidden (see page.js), when
// the element itself has no size.
function textWidthIn(element, text) {
  const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(element);
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
  return ctx.measureText(text).width;
}

// A Chart.js plugin drawing the benchmark's line down the middle, where the
// gaps are zero: dashed, as the scatter's. Under the bars, which start on it.
function benchmarkLine() {
  return {
    id: "benchmarkLine",
    beforeDatasetsDraw(chart) {
      const lineX = Math.round(chart.scales.x.getPixelForValue(0)) + 0.5;
      const { ctx, chartArea } = chart;
      ctx.save();
      ctx.strokeStyle = Chart.defaults.color;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(lineX, chartArea.top);
      ctx.lineTo(lineX, chartArea.bottom);
      ctx.stroke();
      ctx.restore();
    },
  };
}

// A Chart.js plugin writing each bar's gap and country, level with the bar:
// "−9.8  China" on the left, mirrored on the right as "Israel  +5.2". The
// gaps are flush with the edges, and the names line up just inside them, so
// each row's text reaches in only as far as its name, and a short name leaves
// its bar more room. A name can be far from its bar, so each gets a faint
// line from its name to its end, brighter for the hovered bar. A country
// shown under the top rows has its rank on its side beside its name, "(87th)",
// and a "⋮" in the blank row above it, for the rows left out.
function barLabels(measure, benchmarkDisplaySettings, highlightColorOf) {
  return {
    id: "barLabels",
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      const { namesColumnWidth, gapsColumnWidth } = chart.textColumns;
      // How far in from the outer edge the names start.
      const namesStart = gapsColumnWidth + SPACE_BETWEEN_COLUMNS;

      ctx.save();
      // Level with the bars by the capitals' and figures' middle: a
      // "middle" baseline centers the font's whole height, room below the
      // line included, and sets the text a little high.
      ctx.textBaseline = "alphabetic";
      ctx.font = labelFont(false);
      const halfCapHeight = ctx.measureText("H").actualBoundingBoxAscent / 2;

      for (const datasetIndex of [OVER_COVERED_DATASET_INDEX, UNDER_COVERED_DATASET_INDEX]) {
        const isLeft = datasetIndex === UNDER_COVERED_DATASET_INDEX;
        // Turns a distance in from this side's outer edge into an x across
        // the chart, so both sides can be laid out with the same distances.
        const fromOuterEdge = distance => (isLeft ? distance : chart.width - distance);
        ctx.textAlign = isLeft ? "left" : "right";
        const bars = chart.getDatasetMeta(datasetIndex).data;
        const countries = chart.data.datasets[datasetIndex].data;
        for (const [rowIndex, bar] of bars.entries()) {
          const country = countries[rowIndex];
          const textY = bar.y + halfCapHeight;
          if (country.skippedRows) {
            ctx.font = labelFont(false);
            ctx.fillStyle = Chart.defaults.color;
            ctx.fillText("⋮", fromOuterEdge(namesStart), textY);
            continue;
          }
          // A row past the end of the shorter side has no country on this side.
          if (!country.code) continue;

          ctx.font = labelFont(false);
          ctx.fillStyle = Chart.defaults.color;
          ctx.fillText(measure.barLabel(country, benchmarkDisplaySettings), fromOuterEdge(0), textY);

          const highlightColor = highlightColorOf(country);
          ctx.font = labelFont(Boolean(highlightColor));
          ctx.fillStyle = highlightColor ? mixed(highlightColor, FOREGROUND, HIGHLIGHTED_NAME_TEXT_COLOR_MIX) : FOREGROUND;
          const rankText = country.rank ? `(${ordinal(country.rank)})` : "";
          const rankWidth = rankText ? textWidthInFont(ctx, labelFont(false), rankText) + SPACE_BEFORE_RANK : 0;
          const shownName = cutShort(ctx, country.name, namesColumnWidth - rankWidth);
          ctx.fillText(shownName, fromOuterEdge(namesStart), textY);
          const nameWidth = ctx.measureText(shownName).width;
          if (rankText) {
            ctx.font = labelFont(false);
            ctx.fillStyle = Chart.defaults.color;
            ctx.fillText(rankText, fromOuterEdge(namesStart + nameWidth + SPACE_BEFORE_RANK), textY);
          }

          // From just past the name's inner end, and its rank's, to the bar's
          // end, where the bar doesn't already reach the name.
          const lineStart = fromOuterEdge(namesStart + nameWidth + rankWidth + SPACE_BETWEEN_COLUMNS);
          const reachesName = isLeft ? bar.x <= lineStart : bar.x >= lineStart;
          if (reachesName) continue;
          const isHovered = chart.getActiveElements().some(activeBar => activeBar.datasetIndex === datasetIndex && activeBar.index === rowIndex);
          const lineY = Math.round(bar.y) + 0.5;
          ctx.strokeStyle = isHovered ? Chart.defaults.color : Chart.defaults.borderColor;
          ctx.globalAlpha = isHovered ? HOVERED_NAME_LINE_OPACITY : NAME_LINES_OPACITY;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(lineStart, lineY);
          ctx.lineTo(bar.x, lineY);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    },
  };
}

// How wide the text is in the font, leaving the context's own font as it was.
function textWidthInFont(ctx, font, text) {
  const fontBefore = ctx.font;
  ctx.font = font;
  const { width } = ctx.measureText(text);
  ctx.font = fontBefore;
  return width;
}

// The labels' font: the two highlighted countries' names in bold.
function labelFont(isBold) {
  const font = Chart.defaults.font;
  return `${isBold ? "600 " : ""}${font.size}px ${font.family}`;
}

// The name as it is if it fits in `maxWidth` in the context's font, or cut
// short with an ellipsis where it doesn't.
function cutShort(ctx, fullName, maxWidth) {
  if (ctx.measureText(fullName).width <= maxWidth) return fullName;
  let shortened = fullName;
  while (shortened.length > 1 && ctx.measureText(`${shortened}…`).width > maxWidth) {
    shortened = shortened.slice(0, -1);
  }
  return `${shortened.trimEnd()}…`;
}

// Two "#rrggbb" colors mixed, with `mixInAmount` (0 to 1) of the second.
function mixed(baseColor, mixInColor, mixInAmount) {
  // A color's red, green and blue parts, each 0 to 255.
  const redGreenBlueOf = hexColor => [1, 3, 5].map(start => parseInt(hexColor.slice(start, start + 2), 16));
  const mixInParts = redGreenBlueOf(mixInColor);
  const mixedParts = redGreenBlueOf(baseColor).map((colorPart, partIndex) => Math.round(colorPart + (mixInParts[partIndex] - colorPart) * mixInAmount));
  return `rgb(${mixedParts.join(", ")})`;
}

// The x halfway from the line down the middle to the inner edge of the gap
// figures' column, on the item's side.
function halfwayToGapsColumn(chart, item) {
  const { gapsColumnWidth } = chart.textColumns;
  const gapsColumnInnerEdge = item.datasetIndex === UNDER_COVERED_DATASET_INDEX ? gapsColumnWidth : chart.width - gapsColumnWidth;
  return (item.element.base + gapsColumnInnerEdge) / 2;
}

// A Chart.js plugin shading the empty box, as the scatter shades its plot,
// with the note in the middle of it.
function shadedWithoutData(wrapper, explanation) {
  let shadeElement;
  return {
    id: "shadedWithoutData",
    afterLayout(chart) {
      if (!shadeElement) {
        shadeElement = document.createElement("div");
        shadeElement.className = "gap-chart-without-data";
        wrapper.append(shadeElement);
        const noteElement = noDataNoteElement(shadeElement, explanation);
        noteElement.dataset.side = "center";
        noteElement.style.top = "50%";
        noteElement.style.left = "50%";
      }
      const { left, top, width, height } = chart.chartArea;
      shadeElement.style.left = `${left}px`;
      shadeElement.style.top = `${top}px`;
      shadeElement.style.width = `${width}px`;
      shadeElement.style.height = `${height}px`;
    },
  };
}

// The note under the chart: that the small countries aren't shown. It goes
// in the empty corner under the side with fewer rows, where it has at least
// NOTE_ROWS rows of room; or else under the chart.
function describeEveryoneElse({ noteElement, overCovered, underCovered, everyoneElse, benchmarkDisplaySettings }) {
  if (everyoneElse.benchmarkPercentage <= 0 && everyoneElse.mentionsPercentage <= 0) return;
  noteElement.textContent = `Excludes countries with under ${SMALL_SHARE * 100}% of both coverage and ${benchmarkDisplaySettings.noun}.`;
  const spareRows = Math.abs(overCovered.length - underCovered.length);
  if (spareRows < NOTE_ROWS) return;
  noteElement.dataset.corner = underCovered.length < overCovered.length ? "left" : "right";
}
