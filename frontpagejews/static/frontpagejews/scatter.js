// Every country's share of mentions against its figure for the chosen
// benchmark, with a dashed line where its shares of the two are equal.
//
// Linear axes, drawn to scale, the same size for every period and benchmark:
// as wide as the page's column (or MIN_CHART_WIDTH, scrolling sideways on a
// phone) and as tall as the CSS makes it. Both axes are on the same scale, a
// share per pixel, so the dashed line sits at 45 degrees: each runs as far as
// its countries need, or its usual end, and then whichever has room to spare
// runs on further, rather than the chart changing size (see fitAxes). Most
// countries sit near the origin, because a few countries are huge and most are
// small.
import { SMALL_SHARE } from "./chart-data.js";
import { untilNextDrawing } from "./drawing.js";
import { ANIMATION, BACKGROUND, BAR_AXIS_SIDES, COLORS, EXPECTED_LINE_LABEL, FOREGROUND, hideTooltipOnPressElsewhere, noDataNoteElement, OTHER_COUNTRIES_COLOR, TOOLTIP_TRANSITION_MS } from "./chart-common.js";
import { multiple, percent } from "./formats.js";
import { arrowIcon } from "./icons.js";

// Rounded up to this, so the coverage axis ends on a round number.
const COVERAGE_AXIS_STEP = 0.01;
// As far as the coverage axis always reaches: just past the largest share of
// coverage of any period since 2015 (Russia, 12.7%, 2022), so the scale stays
// the same from one period to the next. With each benchmark's
// scatterShareMax, a period without data gets the same axes too.
const COVERAGE_AXIS_USUAL_MAX = 0.13;

// The countries' names beside their dots: in the labels' font, with a ring
// of the page's background around each letter, so a name reads over the grid
// and the dashed line.
const NAME_FONT_SIZE = 11;
const NAME_HALO_WIDTH = 3;
// Between a dot's edge and its name, and room kept around each dot, so a
// name never touches one.
const NAME_GAP = 3;
const DOT_ROOM = 1;
// A crowded dot's name goes out along a line, to its right or its left,
// slanting at one of these angles (degrees above the level, or below where
// negative), never straight up or down, so it always meets the name's near
// end. Each length, in pixels, is tried, and the spot with the best score
// (see bestSpot) wins.
const LEADER_ANGLES = [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75];
const LEADER_LENGTHS = [8, 14, 22, 32, 44, 58, 76, 96, 120, 150];
// Kept between a line and any other name, so it can't seem to lead to it,
// and any other dot, which it can pass closer by: a line running on past a
// dot plainly doesn't end there.
const LINE_CLEARANCE_FROM_NAMES = 4;
const LINE_CLEARANCE_FROM_DOTS = 1;
// Between a line's end and its name.
const NAME_LINE_GAP = 2;
// What a spot costs, past its line's length: for each degree of slant, and
// for being on the dot's left, so a name goes level and to the right when
// it can.
const SLANT_COST = 0.25;
const LEFT_COST = 4;
// Every this many pixels along a line, checked against what it mustn't cross.
const LEADER_CHECK_STEP = 2;
// Between a name's end and the tooltip kept clear of it, room for its caret.
const TOOLTIP_PAST_NAME = 10;

// The size of the dashed line's label and the sides' labels: the axes' labels'
// (Chart.js's default, 12px), so they read with the chart's frame rather than
// its countries, a little larger than the names.
const GUIDE_FONT_SIZE = 12;
// The dashed line's label: tried with its middle this far back from the
// line's far end, then further back each time by the step, just above the
// line.
const LINE_LABEL_FROM_END = 50;
const LINE_LABEL_STEP = 20;
const LINE_LABEL_OFF_LINE = 8;
// Kept between the line's label and any dot or name, more than between two
// names, so it doesn't read as part of one.
const LINE_LABEL_ROOM = 10;
// Below the sides' labels, from their point on the line to its middle.
const LINE_LABEL_BELOW_SIDES = 14;
// Kept around the sides' labels from it, past its own room (LINE_LABEL_ROOM),
// so the three read as a group but not as one label.
const EXPECTED_ROOM = 12;

// The chart's least width, for a phone, where it scrolls sideways.
const MIN_CHART_WIDTH = 600;
// How many times fitAxes lays the chart out, at most, for its plot to settle.
const FIT_ATTEMPTS = 4;
// The grid's lines at least this far apart, its steps growing by one of
// these where they'd be closer; and the benchmark axis's labels on every
// line, or every this many, so they're at least this far apart.
const MIN_GRID_SPACING = 28;
const GRID_GROWTH_CHOICES = [1, 2, 5, 10, 20, 50];
const LABEL_EVERY_CHOICES = [1, 2, 4, 5, 10, 20, 40, 50, 100];
const MIN_LABEL_SPACING = 56;

// The sides' labels: the height of each of their lines, in GUIDE_FONT_SIZE;
// their arrows' size and the space beside them (see icons.js), smaller than
// the bar views' headings', to suit the text; and their least distance from
// any dot or name.
const SIDE_LABEL_LINE_HEIGHT = 14;
const SIDE_ARROW_WIDTH = 9;
const SIDE_ARROW_SPACE = 3;
const SIDE_LABEL_ROOM = 6;
// Where along the dashed line (from the origin, 0, to its far end, 1) the
// sides' labels are tried: from SIDE_LABEL_ALONG_FIRST back toward the
// origin, a step at a time, to SIDE_LABEL_ALONG_LEAST, then up from it to
// SIDE_LABEL_ALONG_MOST; and how far off the line, nearest first, every
// point along it at one distance before the next.
const SIDE_LABEL_ALONG_FIRST = 0.7;
const SIDE_LABEL_ALONG_MOST = 0.9;
const SIDE_LABEL_ALONG_STEP = 0.02;
const SIDE_LABEL_ALONG_LEAST = 0.15;
const SIDE_LABEL_OFF_LINE = [6, 10, 15, 22, 30, 40, 54, 72];

const roundUp = (n, step) => Math.ceil(n / step) * step;
// Axis ticks fall on whole percents: 0.05 → "5%".
const tickPercent = fraction => `${Math.round(fraction * 100)}%`;

// points: {code, name, mentions, mentionsPercentage, benchmarkFigure,
// benchmarkPercentage} per country, the percentages as fractions of the total.
// benchmarkTotal: the benchmark's total, so a figure over it is a share.
// benchmarkDisplaySettings: the benchmark's entry in BENCHMARK_DISPLAY_SETTINGS.
// period: the days the mentions cover, as the page names them: "last 12 months", "2024".
// noDataExplanation: for a period without a single day of data, why. The
// chart is drawn without dots, so it's clear what would be there, and the
// plot is shaded with the line chart's "No data ⓘ" note over it.
export function drawScatter({ points, benchmarkTotal, benchmarkDisplaySettings, period, focus, comparison, noDataExplanation }) {
  // How far each axis must reach, as a share: as far as any period's
  // countries have reached, so the scale stays the same from one period to
  // the next, and further only for a period that breaks the record. fitAxes
  // then runs one of them further, for the dashed line to sit at 45 degrees.
  const coverageNeeded = Math.max(COVERAGE_AXIS_USUAL_MAX, ...points.map(p => p.mentionsPercentage));
  const largestFigure = Math.max(0, ...points.map(p => p.benchmarkFigure));
  const benchmarkNeeded = Math.max(benchmarkDisplaySettings.scatterShareMax, largestFigure / benchmarkTotal);
  // Until fitAxes sets them, once the chart's laid out.
  const coverageAxisMax = roundUp(coverageNeeded, COVERAGE_AXIS_STEP);
  const benchmarkAxisMax = benchmarkNeeded * benchmarkTotal;
  // The grid lines' steps, and how many of the benchmark axis's lines are
  // labeled (every this many), so neither crowds: set by fitAxes, from the
  // axes' scale.
  const grid = { benchmarkStep: benchmarkDisplaySettings.axisStep, coverageStep: COVERAGE_AXIS_STEP, labelEvery: 1 };

  // One group of dots. Each dot keeps its whole point, so the tooltip and
  // clicks can use its name and code; `parsing` says which fields to plot.
  const dots = ({ label, countries, color, radius }) => ({
    label,
    data: points.filter(countries),
    parsing: { xAxisKey: "benchmarkFigure", yAxisKey: "mentionsPercentage" },
    backgroundColor: color,
    borderColor: BACKGROUND,
    borderWidth: 2,
    pointRadius: radius,
    pointHoverRadius: radius + 2,
    pointHitRadius: 6,
  });
  const isHighlighted = p => p.code === focus.code || p.code === comparison.code;
  // A highlighted country's color, as in the legend; other countries have none.
  const colorOf = p => {
    if (p.code === focus.code) return COLORS.focus;
    if (p.code === comparison.code) return COLORS.comparison;
    return null;
  };

  // The dashed line runs from the origin until it leaves the chart, through the
  // top edge or the right one, whichever it reaches first.
  // A figure's share of the total: the line's height above it.
  const slope = 1 / benchmarkTotal;
  const lineEnd = Math.min(benchmarkAxisMax, coverageAxisMax / slope);

  // Names the countries scrolled out of view: after every layout of the chart
  // (including the widening below, which Chart.js applies a moment later),
  // whenever the scrolling area changes size, and on every scroll.
  const scrollArea = document.getElementById("scatter-scroll");
  const showOffscreen = chart => drawOffscreen(chart, scrollArea, points, colorOf);

  // The chart's width: the column's, or on a phone, enough to read it by,
  // scrolling sideways. Set before the chart's drawn, so it's laid out at
  // that size from the start, for fitAxes to measure.
  const columnWidth = document.getElementById("gap-chart-scatter").clientWidth;
  const chartWidth = Math.max(columnWidth, MIN_CHART_WIDTH);
  document.getElementById("scatter-wrap").style.width = `${chartWidth}px`;

  const names = countryNames(colorOf);
  const scatter = new Chart(document.getElementById("scatter"), {
    type: "scatter",
    data: {
      // Chart.js draws the datasets from last to first, so earlier ones land on
      // top: the comparison country first, so the dots crowded near the origin
      // never bury it, and the dashed line last, under every dot.
      datasets: [
        dots({
          label: comparison.name,
          countries: p => p.code === comparison.code,
          color: COLORS.comparison,
          radius: 7,
        }),
        dots({ label: focus.name, countries: p => p.code === focus.code, color: COLORS.focus, radius: 7 }),
        dots({ label: "Other countries", countries: p => !isHighlighted(p), color: OTHER_COUNTRIES_COLOR, radius: 4 }),
        {
          type: "line",
          label: "Proportionate coverage",
          data: [{ x: 0, y: 0 }, { x: lineEnd, y: lineEnd * slope }],
          borderColor: Chart.defaults.color,
          borderDash: [4, 4],
          borderWidth: 1,
          pointRadius: 0,
          pointHitRadius: 0,
        },
      ],
    },
    options: {
      animation: ANIMATION,
      // Each dot appears in its place and grows there, as the bar views' bars
      // grow from their line, rather than flying out from the origin.
      // Only as it's first drawn: on hover (the "active" mode) a dot grows
      // from the size it is.
      animations: {
        x: { duration: 0 },
        y: { duration: 0 },
        radius: { from: context => (context.mode === "active" ? undefined : 0) },
      },
      // A hovered dot grows, and shrinks back, as fast as its tooltip fades in.
      transitions: { active: { animation: { duration: TOOLTIP_TRANSITION_MS } } },
      maintainAspectRatio: false,
      // One country per tooltip, the one under the cursor. The scatter
      // default lists every dot in range under the first one's name.
      interaction: { mode: "nearest", intersect: true },
      scales: {
        x: {
          type: "linear",
          min: 0,
          max: benchmarkAxisMax,
          ticks: {
            stepSize: grid.benchmarkStep,
            // Every step, level and none skipped: fitAxes spaces them out instead.
            // Not at the axis's end, which falls between steps.
            maxTicksLimit: Infinity,
            includeBounds: false,
            maxRotation: 0,
            autoSkip: false,
            callback: value => {
              // No zero: the pinned y-axis covers it, and the y-axis's "0%" marks the origin.
              if (value === 0) return "";
              const stepsIn = Math.round(value / grid.benchmarkStep);
              if (stepsIn % grid.labelEvery !== 0) return "";
              // The step's own figure: Chart.js's can be a hair under it
              // (599,999,999.99), which would read "590M".
              return benchmarkDisplaySettings.format(stepsIn * grid.benchmarkStep);
            },
          },
        },
        y: {
          type: "linear",
          min: 0,
          max: coverageAxisMax,
          title: { display: true, text: `Share of coverage, ${period}` },
          ticks: { stepSize: grid.coverageStep, maxTicksLimit: Infinity, callback: tickPercent },
        },
      },
      plugins: {
        // None: Israel's and the comparison country's names are in their
        // colors beside their dots (see countryNames).
        legend: { display: false },
        tooltip: {
          // Only dots get a tooltip; the line's points have no name.
          filter: item => item.raw.name,
          // One country, whose dot is right there: a color swatch adds nothing.
          displayColors: false,
          // Above or below the dot where there's no room beside it, rather than
          // over it. See drawTooltip in chart-common.js.
          aboveOrBelowIfNoRoomBeside: true,
          // Off the dot's name. See countryNames.
          clearOfAt: item => names.tooltipClearOf(item),
          callbacks: {
            title: items => items[0].raw.name,
            label: ({ raw: { mentions, mentionsPercentage, benchmarkFigure, benchmarkPercentage } }) => {
              // The benchmark, then coverage, as the axes go, so the share
              // of coverage sits next to its multiple of the benchmark.
              const lines = [
                benchmarkDisplaySettings.describeFigure(benchmarkFigure, benchmarkPercentage),
                `${percent(mentionsPercentage)} share of coverage (${mentions.toLocaleString()} mentions)`,
              ];
              // A multiple of nothing means nothing.
              if (benchmarkPercentage) lines.push(`${multiple(mentionsPercentage, benchmarkPercentage)} expected share`);
              return lines;
            },
          },
        },
      },
    },
    plugins: [
      pinnedAxis(document.getElementById("scatter-y-axis")),
      names,
      { id: "offscreen", afterLayout: showOffscreen },
      ...(noDataExplanation ? [shadedWithoutData(scrollArea, noDataExplanation)] : []),
    ],
  });
  hideTooltipOnPressElsewhere(scatter);

  // The x-axis title is in the page too, below the scrolling chart, so it stays
  // centered in view.
  document.getElementById("scatter-x-title").textContent = benchmarkDisplaySettings.label;

  fitAxes(scatter, { coverageNeeded, benchmarkNeeded, benchmarkTotal, benchmarkDisplaySettings, grid });
  // The scrolling area shows the chart without its y-axis, which is beside it.
  document.getElementById("scatter-scroll").style.width = `${chartWidth - axisWidth(scatter)}px`;
  // And the badges above it, over the same span.
  document.getElementById("scatter-offscreen-spacer").style.width = `${axisWidth(scatter)}px`;
  document.getElementById("scatter-offscreen").style.width = `${chartWidth - axisWidth(scatter)}px`;

  // The scrolling area's width settles after the chart's layout (it grows when
  // the y-axis beside it shrinks to size), and changes with the window.
  const resizeObserver = new ResizeObserver(() => showOffscreen(scatter));
  resizeObserver.observe(scrollArea);
  untilNextDrawing(() => resizeObserver.disconnect());
  scrollArea.addEventListener("scroll", () => showOffscreen(scatter), { passive: true });
}

// Sets both axes' ends so the dashed line sits at 45 degrees in the plot as
// Chart.js has laid it out: the same share per pixel on both. The coverage
// axis runs to a grid line, as far as `coverageNeeded`, or further where the
// benchmark axis, at that scale, wouldn't reach `benchmarkNeeded` (both
// shares); the benchmark axis then runs as far as the plot is wide.
//
// The grid's steps grow together on both axes (1%, 2%, 5%... of each
// benchmark's total), so its cells stay square, where the scale would put
// the lines closer than MIN_GRID_SPACING. Only every so many of the
// benchmark axis's lines are labeled, so the labels are MIN_LABEL_SPACING
// apart. All three go in `grid`, which the axes' options read.
//
// The axes' labels take room from the plot, and their widths change with
// the ends, so it's laid out again until the plot keeps its size.
function fitAxes(scatter, { coverageNeeded, benchmarkNeeded, benchmarkTotal, benchmarkDisplaySettings, grid }) {
  for (let attempt = 0; attempt < FIT_ATTEMPTS; attempt++) {
    const { left, right, top, bottom } = scatter.chartArea;
    const plotWidth = right - left;
    const plotHeight = bottom - top;
    // The share per pixel the axes need, then the grid's step at that scale.
    const sharePerPixel = Math.max(coverageNeeded / plotHeight, benchmarkNeeded / plotWidth);
    const gridGrowth = GRID_GROWTH_CHOICES.find(growth => (COVERAGE_AXIS_STEP * growth) / sharePerPixel >= MIN_GRID_SPACING) ?? GRID_GROWTH_CHOICES.at(-1);
    grid.coverageStep = COVERAGE_AXIS_STEP * gridGrowth;
    grid.benchmarkStep = benchmarkDisplaySettings.axisStep * gridGrowth;
    const coverageAxisMax = roundUp(sharePerPixel * plotHeight, grid.coverageStep);
    const benchmarkAxisMax = ((coverageAxisMax * plotWidth) / plotHeight) * benchmarkTotal;
    // Every grid line labeled where they're far enough apart, or else every
    // second, fifth, tenth..., and never more often than the benchmark's
    // labelStep allows.
    const stepPixels = (plotWidth * grid.benchmarkStep) / benchmarkAxisMax;
    const leastEvery = Math.max(1, Math.round((benchmarkDisplaySettings.labelStep ?? 0) / grid.benchmarkStep));
    grid.labelEvery = LABEL_EVERY_CHOICES.find(choice => choice % leastEvery === 0 && choice * stepPixels >= MIN_LABEL_SPACING) ?? LABEL_EVERY_CHOICES.at(-1);
    const { x, y } = scatter.options.scales;
    const isFitted = Math.abs(x.max - benchmarkAxisMax) < 1e-9 * benchmarkAxisMax && y.max === coverageAxisMax && x.ticks.stepSize === grid.benchmarkStep;
    if (isFitted) return;
    x.max = benchmarkAxisMax;
    y.max = coverageAxisMax;
    x.ticks.stepSize = grid.benchmarkStep;
    y.ticks.stepSize = grid.coverageStep;
    // The dashed line, from the origin to where it leaves the plot.
    const lineDataset = scatter.data.datasets.find(dataset => dataset.type === "line");
    lineDataset.data[1] = { x: Math.min(benchmarkAxisMax, coverageAxisMax * benchmarkTotal), y: Math.min(coverageAxisMax, benchmarkAxisMax / benchmarkTotal) };
    scatter.update("none");
  }
}

// A Chart.js plugin shading the plot, as the line chart shades its days
// without data, with the note over it: in the middle of the part in view,
// since the plot can be wider than the window. Placed after every layout, as
// the chart widens itself once it's first drawn.
function shadedWithoutData(scrollArea, explanation) {
  let shade;
  let note;
  return {
    id: "shadedWithoutData",
    afterLayout(scatter) {
      if (!shade) {
        shade = document.createElement("div");
        shade.className = "scatter-without-data";
        scatter.canvas.parentElement.append(shade);
        note = noDataNoteElement(shade, explanation);
        note.dataset.side = "center";
        note.style.top = "50%";
      }
      const { left, top, width, height } = scatter.chartArea;
      shade.style.left = `${left}px`;
      shade.style.top = `${top}px`;
      shade.style.width = `${width}px`;
      shade.style.height = `${height}px`;
      note.style.left = `${Math.min(width, scrollArea.clientWidth) / 2}px`;
    },
  };
}

// Badges over the plot's edges for the countries off the left and right of the
// visible part of the plot: "China, India, and 1 other →".
function drawOffscreen(scatter, scrollArea, points, colorOf) {
  // The visible part of the plot, in the chart's pixels.
  const leftEdge = scrollArea.scrollLeft + scatter.chartArea.left;
  const rightEdge = leftEdge + scrollArea.clientWidth;

  const offLeft = [];
  const offRight = [];
  for (const point of points) {
    const x = scatter.scales.x.getPixelForValue(point.benchmarkFigure);
    if (x < leftEdge) offLeft.push(point);
    if (x > rightEdge) offRight.push(point);
  }

  const left = document.getElementById("scatter-offscreen-left");
  const right = document.getElementById("scatter-offscreen-right");
  fillBadge(left, offLeft, colorOf, "left");
  fillBadge(right, offRight, colorOf, "right");
  // One at a time: narrowing the left one can leave room for the right one.
  narrowIfWrapped(left);
  narrowIfWrapped(right);

  // Fade each edge while there's more of the chart beyond it, so dots and labels
  // cut off there don't end abruptly. Not at the y-axis: that would fade the
  // countries at zero.
  const atStart = scrollArea.scrollLeft <= 0;
  const atEnd = scrollArea.scrollLeft + scrollArea.clientWidth >= scrollArea.scrollWidth - 1;
  scrollArea.classList.toggle("fade-left", !atStart);
  scrollArea.classList.toggle("fade-right", !atEnd);
}

// A badge for the countries off one side. The highlighted countries are named,
// each with its legend dot: "● Sudan ● Israel +3 more →". Others are only
// counted: "174 countries →".
function fillBadge(badge, points, colorOf, side) {
  badge.replaceChildren();
  badge.classList.remove("narrowed");
  if (points.length === 0) return;

  // Where the text wraps, it breaks between the names and "+3 more", which are
  // each kept in one piece (a long name can still wrap, but never away from its
  // dot): "● Sudan / +3 more". With two names, "+3 more" stays with the second,
  // so it takes two lines rather than three: "● Sudan / ● Israel +3 more".
  const content = [];
  const highlighted = points.filter(point => colorOf(point));
  // In the legend's order: the comparison country, then Israel.
  const legendOrder = [COLORS.comparison, COLORS.focus];
  highlighted.sort((a, b) => legendOrder.indexOf(colorOf(a)) - legendOrder.indexOf(colorOf(b)));
  if (highlighted.length > 0) {
    for (const [index, country] of highlighted.entries()) {
      // A wider space than usual, so the names don't run into the next dot.
      if (index > 0) content.push(wideSpace());
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = colorOf(country);
      const [firstWord, ...restOfName] = country.name.split(" ");
      content.push(keptTogether(dot, firstWord));
      if (restOfName.length) content.push(` ${restOfName.join(" ")}`);
    }
    const others = points.length - highlighted.length;
    // A non-breaking space keeps "+3 more" on the last name's line.
    if (others > 0) content.push(highlighted.length > 1 ? " " : " ", keptTogether(`+${others} more`));
  } else {
    content.push(keptTogether(`${points.length} ${points.length === 1 ? "country" : "countries"}`));
  }

  // The arrow and the text are separate, so the arrow stays at the badge's
  // outer edge when the text wraps.
  const arrow = arrowIcon(side);
  const text = document.createElement("span");
  text.className = "text";
  text.append(...content);
  if (side === "left") badge.append(arrow, text);
  else badge.append(text, arrow);
}

// A wrapped badge stays as wide as the room it was squeezed into, leaving empty
// space beside its lines. Once its text has wrapped (it's taller than one
// line), narrow it to its wrapped text instead.
function narrowIfWrapped(badge) {
  const text = badge.querySelector(".text");
  if (!text) return;
  const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
  if (text.offsetHeight > lineHeight * 1.5) badge.classList.add("narrowed");
}

// A space wider than usual. Where the line breaks there, it disappears like any
// space, so the dot after it still lines up with the line above.
function wideSpace() {
  const span = document.createElement("span");
  span.className = "wide-space";
  span.textContent = " ";
  return span;
}

// Text that never breaks across lines.
function keptTogether(...parts) {
  const span = document.createElement("span");
  span.className = "kept-together";
  span.append(...parts);
  return span;
}

// The y-axis's width: everything left of the plot area, through the axis line.
const axisWidth = chart => Math.ceil(chart.chartArea.left) + 1;

// A Chart.js plugin keeping the y-axis in view when the chart scrolls sideways.
// On every draw it copies the y-axis (its title, tick labels and line) onto
// `axisCanvas`, which sits beside the scrolling area, and shifts the chart left
// by as much so its own copy is cut off. It copies after the axes are drawn but
// before the dots, so the edges of dots at zero don't come along.
function pinnedAxis(axisCanvas) {
  return {
    id: "pinnedAxis",
    beforeDatasetsDraw(chart) {
      const ratio = chart.currentDevicePixelRatio;
      const width = axisWidth(chart);
      const height = chart.height;
      // Only down far enough to keep the "0%" label whole. Below that is the
      // x-axis labels' row, which is left blank: a copy of it would stay put
      // while the labels it shows scroll away.
      const copiedHeight = Math.ceil(chart.chartArea.bottom) + 8;

      axisCanvas.width = width * ratio;
      axisCanvas.height = height * ratio;
      axisCanvas.style.width = `${width}px`;
      axisCanvas.style.height = `${height}px`;
      chart.canvas.parentElement.style.marginLeft = `-${width}px`;

      const copiedWidthPx = width * ratio;
      const copiedHeightPx = copiedHeight * ratio;
      const ctx = axisCanvas.getContext("2d");
      ctx.drawImage(chart.canvas, 0, 0, copiedWidthPx, copiedHeightPx, 0, 0, copiedWidthPx, copiedHeightPx);
    },
  };
}

// A Chart.js plugin naming the countries the bar views show (each at
// SMALL_SHARE or more on either side, and Israel and the comparison country),
// beside their dots. The rest are left to the tooltip, as they crowd the
// corner by the origin.
//
// Each name takes the first spot right beside its dot, to its right or its
// left, that's inside the plot and clear of every dot and every name
// already placed: the highlighted countries' first, then by size, so the big
// ones get the room. Anywhere else, even just above, it could pass for a
// neighbor's name, so a crowded dot's name goes out in any direction, as
// near as there's room, with a faint line back to it that crosses no other
// name or dot. Where there's no room even there, it's left off rather than
// drawn over another.
//
// Hovering a name, or tapping it, highlights its dot and brings up the dot's
// tooltip, as hovering the dot does. The tooltip keeps off the name.
function countryNames(colorOf) {
  // Each name drawn, as its box, and its dot's place in the chart's data and
  // on the canvas; and the names as last laid out, for a layout of the chart.
  let namesDrawn = [];
  let namesLaidOut = null;
  return {
    id: "countryNames",
    // Where the tooltip for this dot goes so it doesn't cover the dot's name
    // (see clearOfAt in chart-common.js): on the side away from a name beside
    // the dot, or for a name above or below it, on the side the name reaches
    // less far, past the name's end.
    tooltipClearOf(item) {
      const name = namesDrawn.find(drawn => drawn.datasetIndex === item.datasetIndex && drawn.index === item.dataIndex);
      if (!name) return null;
      const dotX = item.element.x;
      if (name.box.left >= dotX) return { side: "right" };
      if (name.box.right <= dotX) return { side: "left" };
      const reachRight = name.box.right - dotX;
      const reachLeft = dotX - name.box.left;
      return reachRight <= reachLeft ? { side: "left", gap: reachRight + TOOLTIP_PAST_NAME } : { side: "right", gap: reachLeft + TOOLTIP_PAST_NAME };
    },
    // Over a name, Chart.js is told the cursor is on the name's dot, so it
    // hovers the dot just as it would with the cursor there: growing it, as
    // fast as the tooltip fades in, and keeping it so as the cursor moves
    // along the name.
    beforeEvent(chart, args) {
      const { event } = args;
      if (event.type === "mouseout") return;
      const name = namesDrawn.find(({ box }) => event.x >= box.left && event.x <= box.right && event.y >= box.top && event.y <= box.bottom);
      if (!name) return;
      // A dot under the cursor wins.
      if (chart.getElementsAtEventForMode(event, "nearest", { intersect: true }, false).length > 0) return;
      event.x = name.dotX;
      event.y = name.dotY;
    },
    // Laid out once for each layout of the chart (its size and axes), onto a
    // canvas of its own, and copied onto the chart's after that: working out
    // the spots takes far longer than drawing the chart, which is drawn
    // again on every hover.
    afterDatasetsDraw(chart) {
      const layout = [chart.width, chart.height, chart.scales.x.max, chart.scales.y.max].join("|");
      if (layout !== namesLaidOut?.layout) namesLaidOut = { layout, image: namesImage(chart) };
      chart.ctx.drawImage(namesLaidOut.image, 0, 0, chart.width, chart.height);
    },
  };

  // The names, and the line's and the sides' labels, on a canvas the chart's
  // size, as laid out for the chart now.
  function namesImage(chart) {
    const ratio = chart.currentDevicePixelRatio;
    const image = document.createElement("canvas");
    image.width = Math.round(chart.width * ratio);
    image.height = Math.round(chart.height * ratio);
    const ctx = image.getContext("2d");
    ctx.scale(ratio, ratio);
    const area = chart.chartArea;
    // Every dot, where it ends up (not where an animation has it now), as
    // something no name may cover.
    const dots = [];
    for (const [datasetIndex, dataset] of chart.data.datasets.entries()) {
      if (dataset.type === "line") continue;
      for (const [index, element] of chart.getDatasetMeta(datasetIndex).data.entries()) {
        const { x, y } = element.getProps(["x", "y"], true);
        dots.push({ x, y, radius: dataset.pointRadius, country: element.$context.raw, datasetIndex, index });
      }
    }
    const isNamed = ({ country }) =>
      colorOf(country) !== null || country.mentionsPercentage >= SMALL_SHARE || country.benchmarkPercentage >= SMALL_SHARE;
    const size = ({ country }) => Math.max(country.mentionsPercentage, country.benchmarkPercentage);
    const named = dots.filter(isNamed).sort((a, b) => {
      const highlightedFirst = Number(colorOf(b.country) !== null) - Number(colorOf(a.country) !== null);
      return highlightedFirst || size(b) - size(a);
    });

    // Each box no name may cover, with the dot it's for, or whose name it is.
    const taken = dots.map(dot => {
      const reach = dot.radius + DOT_ROOM;
      return { left: dot.x - reach, right: dot.x + reach, top: dot.y - reach, bottom: dot.y + reach, owner: dot };
    });
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const fits = box =>
      box.left >= area.left && box.right <= area.right && box.top >= area.top && box.bottom <= area.bottom &&
      !taken.some(other => overlaps(box, other));

    namesDrawn = [];
    ctx.save();
    ctx.font = `${NAME_FONT_SIZE}px ${Chart.defaults.font.family}`;
    const height = NAME_FONT_SIZE + 2;
    for (const dot of named) {
      const color = colorOf(dot.country);
      ctx.font = `${color ? "600 " : ""}${NAME_FONT_SIZE}px ${Chart.defaults.font.family}`;
      const width = ctx.measureText(dot.country.name).width;
      // Israel and the comparison country are always named: where no line
      // out keeps clear of the dots, theirs may cross them.
      const isHighlighted = color !== null;
      const spot = bestSpot(dot, width, height, fits, taken, false) ?? (isHighlighted ? bestSpot(dot, width, height, fits, taken, true) : null);
      if (!spot) continue;
      taken.push({ ...spot.box, owner: dot, isName: true });
      namesDrawn.push({ box: spot.box, datasetIndex: dot.datasetIndex, index: dot.index, dotX: dot.x, dotY: dot.y });
      if (spot.line) {
        ctx.strokeStyle = Chart.defaults.color;
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(spot.line.startX, spot.line.startY);
        ctx.lineTo(spot.line.endX, spot.line.endY);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.lineJoin = "round";
      ctx.lineWidth = NAME_HALO_WIDTH;
      ctx.strokeStyle = BACKGROUND;
      const baselineY = textBaselineFor(ctx, (spot.box.top + spot.box.bottom) / 2);
      ctx.strokeText(dot.country.name, spot.box.left, baselineY);
      ctx.fillStyle = color ?? FOREGROUND;
      ctx.fillText(dot.country.name, spot.box.left, baselineY);
    }
    ctx.restore();
    // The sides' labels first, partway up the line, then "Expected coverage"
    // just below them, back along the line toward the origin.
    const claim = box => taken.push({ ...box, owner: null, isName: true });
    const sidesAt = placeSideLabels(chart, ctx, fits, claim);
    placeLineLabel(chart, ctx, fits, sidesAt);
    return image;
  }
}

// The best spot for a name of this size: right beside its dot, to its right
// or left, where `fits` allows, or else out along a line, at whichever of
// the angles and lengths allowed costs least: the line's length, plus its
// slant and side (SLANT_COST, LEFT_COST). A line is allowed only where it
// keeps clear of every other dot and name in `taken` (lineIsClear), or with
// mayCrossDots, of every other name.
function bestSpot(dot, width, height, fits, taken, mayCrossDots) {
  // The name's box with its near end at x, its middle at y, to the right
  // of x (side 1) or the left (side -1).
  const boxBeside = (x, y, side) => {
    const left = side === 1 ? x : x - width;
    return { left, right: left + width, top: y - height / 2, bottom: y + height / 2 };
  };
  for (const side of [1, -1]) {
    const box = boxBeside(dot.x + side * (dot.radius + NAME_GAP), dot.y, side);
    if (fits(box)) return { box, line: null };
  }
  let best = null;
  for (const side of [1, -1]) {
    for (const angle of LEADER_ANGLES) {
      const radians = (angle * Math.PI) / 180;
      const alongX = side * Math.cos(radians);
      // Up the page is toward smaller y.
      const alongY = -Math.sin(radians);
      for (const length of LEADER_LENGTHS) {
        const cost = length + Math.abs(angle) * SLANT_COST + (side === -1 ? LEFT_COST : 0);
        if (best && cost >= best.cost) break;
        const startDistance = dot.radius + 1;
        const line = {
          startX: dot.x + alongX * startDistance,
          startY: dot.y + alongY * startDistance,
          endX: dot.x + alongX * (startDistance + length),
          endY: dot.y + alongY * (startDistance + length),
        };
        const box = boxBeside(line.endX + side * NAME_LINE_GAP, line.endY, side);
        if (!fits(box) || !lineIsClear(line, dot, taken, mayCrossDots)) continue;
        best = { box, line, cost };
      }
    }
  }
  return best;
}

// Whether a line from a dot keeps its clearance from everything in `taken`
// (the other names and dots, or with mayCrossDots only the names), checked every LEADER_CHECK_STEP pixels. Its
// own dot, at its start, doesn't count.
function lineIsClear(line, dot, taken, mayCrossDots) {
  const length = Math.hypot(line.endX - line.startX, line.endY - line.startY);
  const steps = Math.max(1, Math.ceil(length / LEADER_CHECK_STEP));
  for (let step = 0; step <= steps; step++) {
    const x = line.startX + ((line.endX - line.startX) * step) / steps;
    const y = line.startY + ((line.endY - line.startY) * step) / steps;
    for (const box of taken) {
      if (box.owner === dot || (mayCrossDots && !box.isName)) continue;
      const clearance = box.isName ? LINE_CLEARANCE_FROM_NAMES : LINE_CLEARANCE_FROM_DOTS;
      const isNear = x > box.left - clearance && x < box.right + clearance && y > box.top - clearance && y < box.bottom + clearance;
      if (isNear) return false;
    }
  }
  return true;
}

// Writes the dashed line's label along it, after the names, as it matters
// least: at the first spot from near the line's far end back toward the
// origin, on its upper side, where the label, as slanted,
// keeps LINE_LABEL_ROOM from every dot and name (`fits`). Left off where there's no such spot.
// Below the sides' labels (at `sidesAt` along the line, from the origin, 0,
// to its far end, 1), or near the line's end where they're left off.
function placeLineLabel(chart, ctx, fits, sidesAt) {
  const { lineStart, length, alongX, alongY } = dashedLine(chart);
  const angle = Math.atan2(alongY, alongX);
  ctx.save();
  ctx.font = `${GUIDE_FONT_SIZE}px ${Chart.defaults.font.family}`;
  const width = ctx.measureText(EXPECTED_LINE_LABEL).width;
  ctx.restore();
  const piecesAt = (x, y) => slantedPieces(x, y, alongX, alongY, width, GUIDE_FONT_SIZE / 2 + LINE_LABEL_ROOM);
  // Below the sides' labels, where they're placed, or else near the end.
  const firstBack = sidesAt === null ? LINE_LABEL_FROM_END : length * (1 - sidesAt) + width / 2 + LINE_LABEL_BELOW_SIDES;
  for (let back = firstBack; back <= length - width / 2; back += LINE_LABEL_STEP) {
    const along = length - back;
    // Just off the line, square to it, toward the plot's top left.
    const x = lineStart.x + alongX * along + alongY * LINE_LABEL_OFF_LINE;
    const y = lineStart.y + alongY * along - alongX * LINE_LABEL_OFF_LINE;
    if (!piecesAt(x, y).every(fits)) continue;
    drawLineLabel(ctx, x, y, angle);
    return;
  }
}

// Names the two sides of the dashed line, as the bar views' axis row does
// ("Over", "Under"), in its "Expected"'s small white type, level, each with
// its arrow pointing up for more coverage than expected or down for less:
// "Over ↑" just above the line, ending toward it, and "↓ Under" just below,
// starting from it. A mirrored pair: both at the same point along the line,
// the first point tried where both fit (clear of every dot and name), as
// near the line as they can be; or, where no point fits both, each where it
// fits. Left off where nothing fits. Each is claimed (`claim`), for "Expected
// coverage" below to keep clear of; returns where along the line they went,
// from the origin, 0, to the far end, 1, or null.
function placeSideLabels(chart, ctx, fits, claim) {
  const line = dashedLine(chart);
  ctx.save();
  ctx.font = `${GUIDE_FONT_SIZE}px ${Chart.defaults.font.family}`;
  const labels = [
    { lines: [BAR_AXIS_SIDES.over], isOver: true },
    { lines: [BAR_AXIS_SIDES.under], isOver: false },
  ].map(label => {
    // The arrow before the first line.
    const lineWidths = label.lines.map((text, index) => ctx.measureText(text).width + (index === 0 ? SIDE_ARROW_WIDTH + SIDE_ARROW_SPACE : 0));
    return { ...label, lineWidths, width: Math.max(...lineWidths), height: label.lines.length * SIDE_LABEL_LINE_HEIGHT };
  });
  // Each label's box, its corner nearest the line `away` from a point along
  // it (the bottom right above the line, the top left below), if it fits.
  const spotFor = (label, fraction, away) => {
    const side = label.isOver ? 1 : -1;
    // Square to the line: toward the plot's top left above it, its bottom
    // right below.
    const cornerX = line.lineStart.x + line.alongX * line.length * fraction + line.alongY * side * away;
    const cornerY = line.lineStart.y + line.alongY * line.length * fraction - line.alongX * side * away;
    const left = label.isOver ? cornerX - label.width : cornerX;
    const top = label.isOver ? cornerY - label.height : cornerY;
    const box = { left: left - SIDE_LABEL_ROOM, right: left + label.width + SIDE_LABEL_ROOM, top: top - SIDE_LABEL_ROOM, bottom: top + label.height + SIDE_LABEL_ROOM };
    return fits(box) ? { left, top, fraction } : null;
  };
  // Partway up the line first, then down it toward the origin, then up it.
  const fractions = alongFrom(SIDE_LABEL_ALONG_FIRST);
  const spots = pairedSpots(labels, spotFor, fractions) ?? labels.map(label => firstSpot(label, spotFor, fractions));
  for (const [index, label] of labels.entries()) {
    const spot = spots[index];
    if (!spot) continue;
    drawSideLabel(ctx, label, spot);
    // Claimed with room around it, so "Expected coverage" keeps apart.
    claim({ left: spot.left - EXPECTED_ROOM, right: spot.left + label.width + EXPECTED_ROOM, top: spot.top - EXPECTED_ROOM, bottom: spot.top + label.height + EXPECTED_ROOM });
  }
  ctx.restore();
  // Where along the line they went, the lower of the two.
  const placed = spots.filter(Boolean).map(spot => spot.fraction);
  return placed.length ? Math.min(...placed) : null;
}

// Both labels' spots at the same point along the line and the same distance
// off it, or null where no such pair fits.
function pairedSpots(labels, spotFor, fractions) {
  for (const away of SIDE_LABEL_OFF_LINE) {
    for (const fraction of fractions) {
      const spots = labels.map(label => spotFor(label, fraction, away));
      if (spots.every(Boolean)) return spots;
    }
  }
  return null;
}

// One label's spot on its own, or null: as near the line as fits anywhere
// along it, moving along it before moving off it.
function firstSpot(label, spotFor, fractions) {
  for (const away of SIDE_LABEL_OFF_LINE) {
    for (const fraction of fractions) {
      const spot = spotFor(label, fraction, away);
      if (spot) return spot;
    }
  }
  return null;
}

// A side's label in its box: each line flush with the box's side nearest the
// dashed line, the right above it and the left below, with its arrow.
function drawSideLabel(ctx, label, spot) {
  ctx.save();
  ctx.fillStyle = FOREGROUND;
  for (const [index, text] of label.lines.entries()) {
    const middleY = spot.top + (index + 0.5) * SIDE_LABEL_LINE_HEIGHT;
    const lineLeft = label.isOver ? spot.left + label.width - label.lineWidths[index] : spot.left;
    // The arrow on the first line's outer end, as in the bar views' "← Under
    // Expected  Over →": after "Over", before "Under".
    const hasArrow = index === 0;
    const arrowAfter = label.isOver;
    const textLeft = hasArrow && !arrowAfter ? lineLeft + SIDE_ARROW_WIDTH + SIDE_ARROW_SPACE : lineLeft;
    ctx.fillText(text, textLeft, textBaselineFor(ctx, middleY));
    if (hasArrow) {
      const arrowLeft = arrowAfter ? lineLeft + label.lineWidths[index] - SIDE_ARROW_WIDTH : lineLeft;
      drawArrow(ctx, arrowLeft + SIDE_ARROW_WIDTH / 2, middleY, label.isOver ? -Math.PI / 2 : Math.PI / 2, FOREGROUND);
    }
  }
  ctx.restore();
}

// The baseline that centers text in the context's font on middleY, by its
// capitals' middle, so it's level with a dot or arrow there: a "middle"
// baseline centers the font's whole height, room below the line included,
// and sets the text a little high or low.
function textBaselineFor(ctx, middleY) {
  ctx.textBaseline = "alphabetic";
  return middleY + ctx.measureText("H").actualBoundingBoxAscent / 2;
}

// Points along the line, as fractions of it: from `start` back toward the
// origin, a small step at a time, then up past `start` toward the far end.
function alongFrom(start) {
  const fractions = [];
  for (let fraction = start; fraction >= SIDE_LABEL_ALONG_LEAST; fraction -= SIDE_LABEL_ALONG_STEP) fractions.push(fraction);
  for (let fraction = start + SIDE_LABEL_ALONG_STEP; fraction <= SIDE_LABEL_ALONG_MOST; fraction += SIDE_LABEL_ALONG_STEP) fractions.push(fraction);
  return fractions;
}

// The dashed line as laid out: where it starts (the origin), how long it is,
// and which way it runs, as a unit step.
function dashedLine(chart) {
  const lineIndex = chart.data.datasets.findIndex(dataset => dataset.type === "line");
  const [lineStart, lineEnd] = chart.getDatasetMeta(lineIndex).data.map(point => point.getProps(["x", "y"], true));
  const length = Math.hypot(lineEnd.x - lineStart.x, lineEnd.y - lineStart.y);
  return { lineStart, length, alongX: (lineEnd.x - lineStart.x) / length, alongY: (lineEnd.y - lineStart.y) / length };
}

// A label slanted along the line, as a row of squares down its length, each
// `half` across from its middle, for checking what it covers: level boxes
// fit it closely where one round it wouldn't.
function slantedPieces(centerX, centerY, alongX, alongY, length, half) {
  const count = Math.max(1, Math.ceil(length / (2 * half)));
  const pieces = [];
  for (let piece = 0; piece < count; piece++) {
    const offset = (piece + 0.5) * (length / count) - length / 2;
    const x = centerX + alongX * offset;
    const y = centerY + alongY * offset;
    pieces.push({ left: x - half, right: x + half, top: y - half, bottom: y + half });
  }
  return pieces;
}

// EXPECTED_LINE_LABEL, centered at x, y, turned to the angle (radians, as
// Math.atan2 gives).
function drawLineLabel(ctx, x, y, angle) {
  ctx.save();
  ctx.font = `${GUIDE_FONT_SIZE}px ${Chart.defaults.font.family}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = FOREGROUND;
  ctx.fillText(EXPECTED_LINE_LABEL, 0, 0);
  ctx.restore();
}

// The page's arrow (arrowIcon in icons.js), drawn on a canvas in the color,
// centered at x, y and pointing at `angle` (radians, 0 pointing right).
function drawArrow(ctx, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // The icon's 12-by-10 box, scaled to SIDE_ARROW_WIDTH, centered.
  const scale = SIDE_ARROW_WIDTH / 12;
  ctx.scale(scale, scale);
  ctx.translate(-6, -5);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D("M1 5h10M7 1l4 4-4 4"));
  ctx.restore();
}
