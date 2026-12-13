// All time's gaps, year by year: a line per country, each year as far from the expected
// line as its coverage is from expected, by multiple. The countries with a color, and the
// hovered one, have a dot in each year. The rest, in gray, are there to show where most
// countries are, which their lines do without the clutter of dots.
//
// Only the countries at MIN_PERCENTAGE or more of the coverage or the benchmark in at
// least one of the years are in it, in every year they have a gap, and Israel: the
// smaller ones' gaps swing from year to year, crowding the chart with a
// noisy story.
//
// For conflict deaths, a country's years with too few to give it a multiple (see
// fewestForAMultiple) are in a section over the chart, a small chart of its own over a
// dotted line across the whole chart, with its title on the axis, "Under 25 deaths", and a
// break mark, "//", by the line. In it, the higher a dot, the more coverage, on its own
// scale, from none to the most. A country's line runs along it like anywhere else, but
// between it and the plot, the scales don't meet, so the line fades out into the break
// from both sides, as it does off the plot's edge. Zoomed out, with nothing off the edge,
// it runs straight across.
//
// Over the chart, a sentence says what one dot means: "In 2026, Israel got 11× its
// expected coverage, based on its population, GDP and conflict deaths." It opens on Israel's latest dot, and
// then stays on the last dot hovered, so there's always an example of how to read the
// chart. That dot always has a small label, with its gap, and is bigger, and its year's
// picked out on the axis.
//
// Under the chart, in the same card, are buttons to zoom and to go to the dots beside this
// one, and one that unfolds how its gap is calculated: a small graph of the country's
// coverage and benchmark over the years, in percentages, with the dot's year marked,
// the division the gap comes from, and what the composite score averages.
//
// The countries with a color are picked over the card, beside the page's other choices:
// a button shows them, and opens a panel with every country's name (see
// drawCountryNames). Hovering a name, or one of the country's dots, grows its dots in
// every year, white if it has no color, and clicking it gives it a color, which clicking
// its name again takes away: up to MAX_PICKED countries besides Israel, which always has
// its own, the first picked making room for one more. It starts with only four, so it's not
// too much to take in at once (see highlightedColors). A country's dots in back-to-back
// years are joined by a line under them, faint for the gray, in its color for the rest;
// a year without a dot leaves a break. Each colored country, and the hovered one, has
// its name at the end of its line.
//
// Moving along a country's line takes it from year to year, as do the panel's buttons and
// the arrow keys, which also go from country to country in the same year. The pointer can
// go to the panel without the lines it crosses taking over, unless it slows down.
//
// On a phone, the years keep a readable distance from each other and the chart
// scrolls sideways, starting at the latest, with the left axis staying in view. A
// tap picks a dot, and the panel's buttons scroll to the next.
//
// The multiples are in the gaps chart's steps, not on a log scale, so one
// country far out (Ethiopia at 85× under in 2022) would squeeze every other
// into a strip by the line. So the chart opens showing 12× either way, on that same
// straight scale: a line going further fades out at the edge, and
// if the country has a color or is hovered, each year's figure is there ("↓ 85×"). A button under the chart zooms out to every gap's true size, and
// back.
import { axisWidth, BACKGROUND, COLORS, drawArrow, fadeScrollEdges, FOREGROUND, pinnedAxis } from "./chart-common.js";
import { BENCHMARK_DISPLAY_SETTINGS } from "./benchmark-display-settings.js";
import { drawingSignal, untilNextDrawing } from "./drawing.js";
import { LAST_MONTHS, capitalize, percent } from "./formats.js";
import { distanceFromLine, multipleEquation, multipleLabel } from "./multiples.js";

// The coverage or benchmark percentage a country needs in any one year to be in the chart.
const MIN_PERCENTAGE = 0.02;
// For the countries other than Israel, in this order: checked with the dataviz palette validator
// against the page's background, so every two, Israel's color too, are easy to tell apart, and
// with color blindness, Israel's and the first three, the most there are to start with. Past
// those, the names at the lines' ends tell them apart.
const OTHER_HIGHLIGHT_COLORS = ["#22b8cf", "#eb6263", "#c9a227", "#c77ddf", "#0aac23"];
// Every color a country can be given, in the order they're handed out.
const PIN_COLORS = [COLORS.focus, ...OTHER_HIGHLIGHT_COLORS];
// How many countries can be picked: one for each color but Israel's.
const MAX_PICKED = PIN_COLORS.length - 1;
// How many countries start with one.
const STARTING_COLORS = 4;
const PINNED_DOT_RADIUS = 4;
const HOVERED_GRAY_DOT_RADIUS = 4.5;
// For a gray country's year with none before or after it, so with no line to show it.
const LONE_DOT_RADIUS = 2;
const LONE_DOT_COLOR = "#6f6963";
// How far apart two dots must be, in pixels, to sit side by side rather
// than one nudged off the other; how far a nudge moves a dot, in years; and the
// furthest it can end up from its year, so it's plain which one it's in.
const DOT_ROOM = 7;
const NUDGE = 0.06;
const MAX_NUDGED = 0.18;
// The chart's plot height, near enough, in pixels (.chart.gaps-dots in
// dashboard.css), to tell how close two dots will be drawn.
const PLOT_HEIGHT = 300;
// The left axis's width, in pixels: enough for "Expected".
const Y_AXIS_WIDTH = 60;
// From the line to the first number either way, so there are only a few.
const MIN_LINE_SPACING = 40;
// The arrows over and under "Expected", and how far they are from its middle, in pixels.
const EXPECTED_ARROW_LENGTH = 9;
const EXPECTED_ARROW_DISTANCE = 17;
// From the left axis to the first year's middle, in pixels: enough for the year when it's
// picked out (see yearBadge).
const FIRST_YEAR_ROOM = 22;
// The least room for a year, in pixels: enough for "Last 12 mos", picked out, beside "2025".
// Where the years don't have it, the chart scrolls sideways.
const MIN_YEAR_WIDTH = 64;
// How much bigger the hovered country's dots grow, and how fast.
const HOVER_GROWTH = 2;
const HOVER_GROWTH_MS = 200;
// How long zooming out takes, and back.
const ZOOM_MS = 500;
// The lines joining a country's dots: faint and thin for a gray country.
const GRAY_LINE_COLOR = "#a8a29e59";
const GRAY_LINE_WIDTH = 0.7;
const COLORED_LINE_WIDTH = 1.5;
// How far from the plot's edge a line running off it starts to fade, in pixels: about as far
// as there's room for over the break, under the section for too few deaths, so it fades
// the same everywhere.
const EDGE_FADE = 24;
// How far around the labels past the edge the lines under them are cut, in pixels.
const LABEL_OUTLINE_WIDTH = 2;
// How far from the line under the section for too few deaths the lines fading toward it are
// gone, over it and under it, in pixels.
const BREAK_CLEARANCE = 6;
// How many steps a fade's eased in (see fadeStops).
const FADE_STEPS = 6;
// The names at the lines' ends: this size, this far from the last dot, at least this far
// apart up and down, with this much room for them from the middle of the last year to the
// chart's edge: enough for "Afghanistan". A longer one wraps.
const END_LABEL_FONT_SIZE = 11;
const END_LABEL_GAP = 6;
const END_LABEL_SPACING = 13;
const END_LABEL_ROOM = 84;
const MAX_END_LABEL_LINES = 3;
// Dotted and faint, so they don't look like more of the gray countries' lines.
const GRID_COLOR = "#a8a29e40";
const GRID_DASH = [1, 5];
// Grid lines at least this far apart, in pixels, so their labels don't run
// into each other.
const MIN_GRID_SPACING = 18;
// The arrows on the edge, for the dots past it: their length, and the room around
// them and their figure, in pixels.
const EDGE_ARROW_LENGTH = 9;
const EDGE_ARROW_GAP = 3;
// Room above and below the furthest dots, in steps (see MULTIPLES).
const AXIS_PADDING = 0.5;
// What the pointer hovers, in pixels. Within the first of these of the hovered
// country's line, it stays hovered, unless the pointer stops right on another's
// dot, within the second. Moving along the line, it can stray as far as the third,
// so the next year's dot is easy to get to. Otherwise, it's the nearest dot within
// reach, or else the nearest line within the last.
const KEEP_HOVERED_DISTANCE = 14;
const ON_DOT_DISTANCE = 6;
const ALONG_LINE_DISTANCE = 28;
const DOT_REACH = 12;
const VISIBLE_DOT_HEAD_START = 3;
const LINE_HIT_DISTANCE = 4;
// A finger's less exact.
const TAP_REACH = 24;
// The pointer only picks another country once it slows to this speed, in pixels
// a millisecond, over the last moment; or stops, sending no more moves, for this
// long. Heading for the panel, even a slow move isn't picking, down to the second
// speed.
const SLOW_SPEED = 0.25;
const SLOW_SPEED_TOWARD_PANEL = 0.06;
const SPEED_WINDOW_MS = 80;
const SETTLE_MS = 100;
// How long a dot stays hovered once the pointer's off it, to get to the panel.
const LET_GO_MS = 150;
// The panel's small graph's height, in pixels, and on a phone, where it's shorter so that it
// and the chart both fit in the window.
const SMALL_GRAPH_HEIGHT = 80;
const PHONE_SMALL_GRAPH_HEIGHT = 72;
// In a window narrower than this, the label at the panel's dot is on two lines.
const NARROW_WINDOW_WIDTH = 700;
// Where the composite score's calculation has short labels, so its parts and the division
// fit side by side (dashboard.css).
const PHONE_WINDOW = "(max-width: 559px)";
// The room left of the small graph for its scale, the room around its lines for the
// marked year's dots and the scale's text, those dots' radius, and its lines' width and
// the benchmark's dashes.
const SMALL_GRAPH_SCALE_WIDTH = 34;
const SMALL_GRAPH_PADDING = 7;
const SMALL_GRAPH_DOT_RADIUS = 3;
const SMALL_GRAPH_LINE_WIDTH = 1.5;
const BENCHMARK_LINE_DASH = [5, 4];
// The line from the composite score to the bracket around its parts: how far they are from
// the text, and how far the bracket's ends reach.
const CONNECTOR_GAP = 8;
const BRACKET_DEPTH = 10;
const CONNECTOR_CORNER_RADIUS = 5;
// The label at the panel's dot: its text's height, the room around its text, and
// how far it is from the dot's edge, in pixels.
const DOT_LABEL_LINE_HEIGHT = 15;
const DOT_LABEL_PADDING = 5;
const DOT_LABEL_GAP = 7;
// How many points along a line, from a year to the next, are checked for being under
// a label.
const POINTS_PER_YEAR = 12;
// The panel's year on the axis: its size, in pixels.
const YEAR_BADGE_PADDING = 6;
const YEAR_BADGE_HEIGHT = 18;
// The section over the chart for the years with too few deaths, in pixels: the height its
// dots go up, by coverage, from none to the most covered, zoomed in and zoomed out, when it
// has more room, with room over and under it, and over the line under it, which is this far
// over the plot.
const TOO_FEW_SECTION_HEIGHT = 48;
const ZOOMED_OUT_TOO_FEW_SECTION_HEIGHT = 80;
const TOO_FEW_SECTION_PADDING = 10;
// Under its dots, more, so the lines from the lowest have room to fade out before the line.
const TOO_FEW_SECTION_BOTTOM_PADDING = 18;
const TOO_FEW_SECTION_GAP = 18;
// The line under it, across the plot, setting it apart as a chart of its own.
const TOO_FEW_SECTION_LINE_COLOR = "#a8a29e80";
// The lines the chart's read against, the expected line and the one under the section for
// too few deaths, are dotted like the grid lines, but with bigger dots, so they aren't taken
// for a country's line, or for just another grid line: dots this wide, this far apart, in
// pixels.
const EXPECTED_LINE_COLOR = "#a8a29e";
const REFERENCE_LINE_DOT_SIZE = 2;
const REFERENCE_LINE_DOT_SPACING = 6;
// Beside that line, with the axis's numbers, two slashes, the way charts mark a break in
// their scale: this far apart, this wide and leaning this far, in pixels.
const SCALE_BREAK_GAP = 6;
const SCALE_BREAK_SLASH_WIDTH = 12;
const SCALE_BREAK_SLASH_LEAN = 6;

// A gap by multiple, in the gaps chart's steps (see distanceFromLine), so it
// reads the same in both: 2× and 1/2 one step from the line, 5× and 1/5 four.
// gap: a country's gap in the year from its measures, or null where there's
// no telling (no benchmark, or no coverage).
// edge: how far the chart opens showing, either way.
// gridValues: where the grid lines may go, nearest the line first, either way.
// figureLabel: a gap as a figure, on the axis, and beside a dot.
const MULTIPLES = {
  gap: country => {
    if (country.benchmarkPercentage === 0 || country.mentionsPercentage === 0) return null;
    return distanceFromLine(country.mentionsPercentage / country.benchmarkPercentage);
  },
  // 12× either way: room for most countries, with the 10× grid line inside,
  // so ones just past 10× needn't become arrows.
  edge: 11,
  gridValues: [2, 5, 10, 20, 50, 100, 200, 500, 1000].map(multiple => multiple - 1),
  figureLabel: steps => multipleLabel(multipleOf(steps)),
};

// The multiple a number of steps from the line stands for (see
// distanceFromLine): 1 step is 2×, -1 is 1/2.
function multipleOf(steps) {
  return steps >= 0 ? steps + 1 : 1 / (1 - steps);
}

// The picked countries' colors, by code, so each keeps its own when another choice changes
// (see pickedCountryColors).
let pickedColors = new Map();
// Until then, the colors the countries started with last time, so one that starts with a
// color again keeps its own when another choice changes.
let startingColors = new Map();
// The panel's dot's country and year, {code, year}, so it's kept when another choice
// changes. Null until a dot's been hovered.
let keptPanelDot = null;
// Whether the calculation under the chart is unfolded, kept from dot to dot and when a
// choice changes.
let isCalculationOpen = false;
// Whether the chart's zoomed out to every gap's true size, kept when a choice changes.
let isZoomedOutKept = false;
// Where the last drawing left each dot, by country and year, and its axis's range, for the
// next one to move them from (see moveIntoPlace). Null before the first.
let previousPicture = null;
// How long the dots take to move to their places when a choice changes.
const MOVE_MS = 500;

// years: from measuresByYear in chart-data.js, the last of them the last 12 months.
// pickedCountries: the codes of the countries the visitor's given a color, besides the focus,
// or null until they have, to start with the chart's own (see highlightedColors).
// pickCountries: called with them whenever the visitor changes them.
export function drawGapsDotsChart({ years, names, benchmarkDisplaySettings, focus, pickedCountries, pickCountries }) {
  const canvas = document.getElementById("gaps-dots-chart");
  Chart.getChart(canvas)?.destroy();
  let hoveredCode = null;
  // Whether the pointer's last move was really one: the browser also sends them when
  // the page scrolls under a still pointer.
  let hasPointerMoved = false;
  // Whether the sentence's dot was chosen, or the pointer moved in the card since, rather
  // than the page only scrolling under a still pointer. Until Escape, or a click outside
  // the card, the up and down keys are the chart's.
  let isDotChosen = false;
  // Whether Escape let go of the chart, with the pointer still on it. Until that really moves,
  // nothing's hovered and the arrow keys scroll the page.
  let isLetGoByEscape = false;

  // Every country's dots, those in the chart picked out below.
  const { fewestForAMultiple = 0 } = benchmarkDisplaySettings;
  const allDots = [];
  for (const [yearIndex, year] of years.entries()) {
    for (const country of year.measures) {
      const isInTooFewSection = country.benchmarkFigure < fewestForAMultiple && country.mentionsPercentage > 0;
      const gap = isInTooFewSection ? null : MULTIPLES.gap(country);
      if (gap === null && !isInTooFewSection) continue;
      allDots.push({
        x: yearIndex,
        y: gap,
        gap,
        isInTooFewSection,
        yearIndex,
        code: country.code,
        name: names[country.code] ?? country.code,
        nameInSentence: country.nameInSentence,
        year: year.year,
        isLastMonths: year.year === LAST_MONTHS,
        mentionsPercentage: country.mentionsPercentage,
        benchmarkPercentage: country.benchmarkPercentage,
        benchmarkFigure: country.benchmarkFigure,
        compositeParts: year.compositeParts,
      });
    }
  }
  const passesCutoff = country => country.code === focus.code || country.benchmarkPercentage >= MIN_PERCENTAGE || country.mentionsPercentage >= MIN_PERCENTAGE;
  const bigEnoughInAnyYear = new Set(years.flatMap(year => year.measures.filter(passesCutoff)).map(country => country.code));
  const dots = allDots.filter(dot => bigEnoughInAnyYear.has(dot.code));
  const inChart = new Set(dots.map(dot => dot.code));
  let pinned;
  if (pickedCountries === null) {
    pinned = highlightedColors(dots, focus, startingColors);
    startingColors = pinned;
  } else {
    pickedColors = pickedCountryColors(pickedCountries, pickedColors);
    pinned = new Map([...pickedColors].filter(([code]) => inChart.has(code)));
  }
  if (inChart.has(focus.code)) pinned.set(focus.code, COLORS.focus);

  for (const countryDots of Map.groupBy(dots, dot => dot.code).values()) {
    // In order of year, as the dots are.
    countryDots.at(-1).isLast = true;
    const yearIndexes = new Set(countryDots.map(dot => dot.yearIndex));
    for (const dot of countryDots) dot.isAlone = !yearIndexes.has(dot.yearIndex - 1) && !yearIndexes.has(dot.yearIndex + 1);
  }
  const plotDots = dots.filter(dot => !dot.isInTooFewSection);
  // How far the furthest dot is from the line, which zooming out shows.
  const furthestGap = Math.max(0, ...plotDots.map(dot => Math.abs(dot.gap)));
  let isZoomedOut = isZoomedOutKept && furthestGap > MULTIPLES.edge;
  // How far the chart shows either way, on its way from one to the other while zooming.
  let shownEdge = isZoomedOut ? furthestGap : MULTIPLES.edge;
  let zoomFrame = null;
  // How tall the section for too few deaths is, on its way from one size to the other while
  // zooming.
  let sectionHeight = isZoomedOut ? ZOOMED_OUT_TOO_FEW_SECTION_HEIGHT : TOO_FEW_SECTION_HEIGHT;
  const placed = placeDots(dots, shownEdge, pinned, sectionHeight);
  const placedRange = placed.range;
  // The dots start where the last drawing left them, and move to their places once the
  // chart's drawn, each in its own year all the way. A country new to the chart, and on the
  // page's first drawing every one, rises from the line.
  const isMovingIntoPlace = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  // lineGap: where its line goes past the edge, as far as its gap, which moves too.
  const placedPositions = dots.map(dot => ({ x: dot.x, y: dot.y, lineGap: dot.gap }));
  const startPicture = previousPicture ?? { positions: new Map(), range: placedRange };
  previousPicture = null;
  if (isMovingIntoPlace) {
    for (const dot of dots) Object.assign(dot, startPicture.positions.get(pictureKey(dot)) ?? { x: dot.x, y: 0, lineGap: 0 });
  }
  // The axis's range shown, on its way to placedRange too.
  let shownRange = isMovingIntoPlace ? startPicture.range : placedRange;

  // One scale for every country's small graph, so they can be compared from
  // one dot to the next.
  const smallGraphScaleTop = roundScaleTop(Math.max(...dots.flatMap(dot => [dot.mentionsPercentage, dot.benchmarkPercentage])));

  // On the axis, beside the section. On two lines, to fit.
  const tooFewSectionLabel = [`Under ${fewestForAMultiple}`, "deaths"];

  // The dot the panel's for: to start with, the one it was for before the choices changed,
  // or that country's latest, if it has none that year any more, or Israel's latest, or if
  // that isn't in the chart, any country's, and then the last one hovered. Undefined if there
  // are no dots.
  const latestDotOf = code => dots.findLast(dot => dot.code === code);
  const keptDot = keptPanelDot && (dots.find(dot => dot.code === keptPanelDot.code && dot.year === keptPanelDot.year) ?? latestDotOf(keptPanelDot.code));
  let panelDot = keptDot ?? latestDotOf(focus.code) ?? dots.at(-1);
  // That dot while it's hovered, or its line, or the panel, or else null.
  let hoveredDot = null;

  // A country without a color is white while it's hovered, and while the sentence is about it.
  const isHoveredOrInSentence = code => code === hoveredCode || code === panelDot?.code;
  const colorOf = code => pinned.get(code) ?? (isHoveredOrInSentence(code) ? FOREGROUND : null);
  const dotColor = context => colorOf(context.raw.code) ?? LONE_DOT_COLOR;
  const dotRadius = context => {
    const dot = context.raw;
    const isHovered = dot.code === hoveredCode;
    // It has an arrow instead (see pastEdgeLabels).
    if (dot.isPastEdge) return 0;
    if (pinned.has(dot.code)) return PINNED_DOT_RADIUS + (isHovered || dot === panelDot ? HOVER_GROWTH : 0);
    if (dot === panelDot) return PINNED_DOT_RADIUS + HOVER_GROWTH;
    if (isHoveredOrInSentence(dot.code)) return HOVERED_GRAY_DOT_RADIUS;
    return dot.isAlone ? LONE_DOT_RADIUS : 0;
  };

  // What the plugins below draw by, set before the chart's first drawn: without
  // animation, as when a choice changes, that's while it's being made.
  const drawingState = {
    id: "drawingState",
    beforeInit(newChart) {
      newChart.$lineColor = colorOf;
      newChart.$isPinned = code => pinned.has(code);
      newChart.$isInFront = dot => colorOf(dot.code) !== null;
      newChart.$hoveredCode = null;
      newChart.$panelDot = panelDot;
      newChart.$endLabels = [];
      newChart.$tooFewSection = placed.tooFewSection && { ...placed.tooFewSection, label: tooFewSectionLabel };
      // How far the lines across the break fade out: all the way while the plot's cut off,
      // not at all zoomed out, and in between while zooming (see strokeYearByYear).
      newChart.$breakFading = isCutOff(dots) ? 1 : 0;
    },
  };

  const scrollArea = document.getElementById("gaps-dots-scroll");
  const panel = document.getElementById("gaps-dots-panel");
  // Kept as the panel's drawn again around it.
  const zoomButton = document.getElementById("gaps-dots-zoom");
  // Before the chart's drawn, so it's laid out at its width.
  setChartWidth(scrollArea, years.length);

  const chart = new Chart(canvas, {
    type: "scatter",
    plugins: [drawingState, axisLines, yAxisLabels, pinnedAxis(document.getElementById("gaps-dots-y-axis")), linesBetweenYears, pinnedAndHoveredInFront, pastEdgeLabels, endLabels, yearBadge, panelDotLabel],
    data: {
      datasets: [
        {
          data: dots,
          // The last year's are on the plot's edge.
          clip: false,
          backgroundColor: dotColor,
          borderColor: dotColor,
          pointRadius: dotRadius,
        },
      ],
    },
    options: {
      maintainAspectRatio: false,
      layout: { padding: { right: END_LABEL_ROOM } },
      // The dots move by moveIntoPlace instead, which keeps them in their years.
      animation: { duration: 0 },
      // Hovering grows the dots quickly, with nothing else moving.
      transitions: {
        growHovered: { animation: { duration: HOVER_GROWTH_MS } },
      },
      // The pointer's followed below instead.
      events: [],
      scales: {
        x: yearsAxis(years),
        y: {
          ...shownRange,
          border: { display: false },
          afterFit: scale => {
            scale.width = Y_AXIS_WIDTH;
          },
          // Written by yAxisLabels instead, centered.
          ticks: { stepSize: 1, callback: () => "" },
          afterBuildTicks: scale => {
            scale.ticks = spacedGridValues(scale, MULTIPLES.gridValues, highestGridValue(scale)).map(value => ({ value }));
          },
          grid: {
            drawTicks: false,
            // Drawn by axisLines instead, lined up with the expected line.
            display: false,
          },
        },
      },
      plugins: {
        // The names at the lines' ends are its legend.
        legend: { display: false },
      },
    },
  });
  const resizeObserver = new ResizeObserver(() => {
    setChartWidth(scrollArea, years.length);
    fadeScrollEdges(scrollArea);
  });
  resizeObserver.observe(scrollArea);
  // Its small graph is as wide as it has room for.
  let panelWidth = panel.clientWidth;
  const panelResizeObserver = new ResizeObserver(() => {
    if (panel.clientWidth === panelWidth) return;
    panelWidth = panel.clientWidth;
    drawPanel();
  });
  panelResizeObserver.observe(panel);
  untilNextDrawing(() => panelResizeObserver.disconnect());
  untilNextDrawing(() => resizeObserver.disconnect());
  // For the next drawing to move the dots from, wherever they are by then.
  untilNextDrawing(() => {
    const positions = new Map(dots.map(dot => [pictureKey(dot), { x: dot.x, y: dot.y, lineGap: dot.lineGap ?? dot.gap }]));
    previousPicture = { positions, range: { ...shownRange } };
  });
  if (isMovingIntoPlace) moveIntoPlace();
  scrollArea.addEventListener(
    "scroll",
    () => fadeScrollEdges(scrollArea),
    { signal: drawingSignal(), passive: true },
  );

  // The pointer's moves over the last moment, over the chart or the names, what to do
  // once it stops, and letting go of the hovered dot once it's been off it a moment.
  let recentMoves = [];
  let settleTimer = null;
  let letGoTimer = null;
  const nameButtons = drawCountryNames(inChart, names, focus, {
    onClick: (event, code) => {
      // A finger doesn't hover the one it picks first.
      if (event.pointerType === "touch" && !pinned.has(code)) hoverName(code);
      togglePinned(code);
    },
  });
  const namesElement = document.getElementById("gaps-dots-countries");
  namesElement.addEventListener("pointermove", event => {
    if (event.pointerType === "touch") return;
    clearTimeout(settleTimer);
    clearTimeout(letGoTimer);
    hasPointerMoved = event.movementX !== 0 || event.movementY !== 0;
    hoverName(event.target.closest(".country-name")?.dataset.code ?? null);
  });
  namesElement.addEventListener("pointerleave", event => {
    if (event.pointerType !== "touch") letGoSoon();
  });
  // The pointer on the panel hovers its dot.
  panel.addEventListener(
    "pointerenter",
    event => {
      if (event.pointerType === "touch" || isLetGoByEscape) return;
      clearTimeout(settleTimer);
      hasPointerMoved = true;
      hoverDot(panelDot);
    },
    { signal: drawingSignal() },
  );
  panel.addEventListener(
    "pointerleave",
    event => {
      if (event.pointerType !== "touch") letGoSoon();
    },
    { signal: drawingSignal() },
  );
  const card = document.getElementById("gaps-dots-card");
  card.addEventListener(
    "pointermove",
    event => {
      if (event.movementX === 0 && event.movementY === 0) return;
      isDotChosen = true;
      isLetGoByEscape = false;
    },
    { signal: drawingSignal() },
  );
  card.addEventListener(
    "pointerleave",
    event => {
      if (event.pointerType === "touch") return;
      isLetGoByEscape = false;
      letGoSoon();
    },
    { signal: drawingSignal() },
  );
  // A click anywhere else gives the up and down keys back to the page.
  document.addEventListener(
    "pointerdown",
    event => {
      if (!card.contains(event.target)) isDotChosen = false;
    },
    { signal: drawingSignal() },
  );
  // A finger leaves by tapping something else.
  document.addEventListener(
    "pointerdown",
    event => {
      if (event.target !== canvas && !event.target.closest?.(".country-name, #gaps-dots-panel")) setHovered(null);
    },
    { signal: drawingSignal() },
  );
  showPinned();
  showCursor();
  drawSentenceAndPanel();
  showCutoffNote(benchmarkDisplaySettings);
  setUpCountriesDropdown({ onResize: showPickedInToggle });
  showZoomButton();

  // Hovers a country by its name, at its dot nearest the year the panel's on, or with
  // null, nothing.
  function hoverName(code) {
    if (code === null) {
      setHovered(null);
      return;
    }
    const yearsFromPanel = dot => Math.abs(dot.yearIndex - panelDot.yearIndex);
    const countryDots = dots.filter(dot => dot.code === code);
    hoverDot(countryDots.reduce((a, b) => (yearsFromPanel(b) < yearsFromPanel(a) ? b : a)));
  }

  // The zoom button, if any dot's past the edge: zooming out to show
  // them all where they really are, or back.
  function showZoomButton() {
    zoomButton.hidden = furthestGap <= MULTIPLES.edge;
    if (zoomButton.hidden) return;

    const showLabel = () => {
      const label = isZoomedOut ? "Zoom in" : "Zoom out";
      zoomButton.setAttribute("aria-label", label);
      zoomButton.title = label;
      zoomButton.replaceChildren(zoomIcon(isZoomedOut));
    };
    showLabel();
    zoomButton.onclick = () => {
      isZoomedOut = !isZoomedOut;
      isZoomedOutKept = isZoomedOut;
      showLabel();
      zoomTo(isZoomedOut ? furthestGap : MULTIPLES.edge);
    };
  }

  // Zooms the scale itself, a little each frame, so the axis, the dots and the lines running
  // off the chart move together. By the same factor each time, so it's as fast at the
  // start as at the end, however far it goes.
  function zoomTo(edge) {
    cancelAnimationFrame(zoomFrame);
    const startEdge = shownEdge;
    const startXs = dots.map(dot => dot.x);
    const startSectionHeight = sectionHeight;
    const endSectionHeight = edge === MULTIPLES.edge ? TOO_FEW_SECTION_HEIGHT : ZOOMED_OUT_TOO_FEW_SECTION_HEIGHT;
    placeDots(dots, edge, pinned, endSectionHeight);
    const endXs = dots.map(dot => dot.x);
    const startFading = chart.$breakFading;
    const endFading = isCutOff(dots) ? 1 : 0;
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ZOOM_MS;
    const startTime = performance.now();
    const step = now => {
      const time = duration === 0 ? 1 : Math.min(1, Math.max(0, now - startTime) / duration);
      const eased = time * time * (3 - 2 * time);
      shownEdge = time === 1 ? edge : startEdge * (edge / startEdge) ** eased;
      sectionHeight = startSectionHeight + (endSectionHeight - startSectionHeight) * eased;
      const placed = placeDots(dots, shownEdge, pinned, sectionHeight);
      shownRange = placed.range;
      Object.assign(chart.options.scales.y, shownRange);
      if (placed.tooFewSection) Object.assign(chart.$tooFewSection, placed.tooFewSection);
      chart.$breakFading = startFading + (endFading - startFading) * eased;
      // The nudges off each other glide too, rather than changing with each frame's scale.
      if (time < 1) {
        for (const [index, dot] of dots.entries()) dot.x = startXs[index] + (endXs[index] - startXs[index]) * eased;
        zoomFrame = requestAnimationFrame(step);
      }
      // A dot still growing or shrinking would be moved back to where it was.
      chart.stop();
      chart.update("none");
    };
    step(startTime);
  }

  // Moves the dots, and the axis's range, from where the last drawing left them to their
  // places, a little each frame, as zooming does.
  function moveIntoPlace() {
    const startPositions = dots.map(dot => ({ x: dot.x, y: dot.y, lineGap: dot.lineGap ?? dot.gap }));
    const startRange = shownRange;
    const startTime = performance.now();
    const step = now => {
      const time = Math.min(1, Math.max(0, now - startTime) / MOVE_MS);
      const eased = time * time * (3 - 2 * time);
      const between = (from, to) => from + (to - from) * eased;
      for (const [index, dot] of dots.entries()) {
        dot.x = between(startPositions[index].x, placedPositions[index].x);
        dot.y = between(startPositions[index].y, placedPositions[index].y);
        dot.lineGap = between(startPositions[index].lineGap, placedPositions[index].lineGap);
      }
      shownRange = { min: between(startRange.min, placedRange.min), max: between(startRange.max, placedRange.max) };
      Object.assign(chart.options.scales.y, shownRange);
      if (time < 1) zoomFrame = requestAnimationFrame(step);
      chart.stop();
      chart.update("none");
    };
    zoomFrame = requestAnimationFrame(step);
  }

  // The pointer over the chart. Moving fast, it's on its way somewhere, to
  // another dot or to the panel, so the lines and dots it crosses don't count: it
  // only follows the hovered country's line, from year to year, as it does at any
  // speed while it's near that line. Elsewhere, once it slows down or stops, it
  // hovers what's nearest, or nothing.
  // The canvas outlives the drawing, so its listeners have to go with it.
  const listen = (eventName, listener) => canvas.addEventListener(eventName, listener, { signal: drawingSignal(), passive: true });
  listen("pointermove", event => {
    // A finger moving is scrolling.
    if (event.pointerType === "touch") return;
    hasPointerMoved = event.movementX !== 0 || event.movementY !== 0;
    if (isLetGoByEscape && !hasPointerMoved) return;
    if (hasPointerMoved) isDotChosen = true;
    const move = moveOf(event);
    recentMoves = withMove(recentMoves, move);
    clearTimeout(settleTimer);
    clearTimeout(letGoTimer);
    const labeledDot = dotByEndLabel(chart, move);
    if (labeledDot) {
      if (isSlow(recentMoves, hoveredDot && panel)) hoverDot(labeledDot);
      else settleTimer = setTimeout(() => hoverDot(labeledDot), SETTLE_MS);
      return;
    }
    // Between the plot and the panel under it.
    const isPastPlot = move.y > chart.chartArea.bottom + DOT_REACH;
    if (isPastPlot && hoveredDot) return;
    if (isNearHoveredLine(move)) {
      followHoveredLine(move);
      settleTimer = setTimeout(() => settleAt(move), SETTLE_MS);
    } else if (isSlow(recentMoves, hoveredDot && panel)) {
      hoverNearest(move);
    } else {
      followHoveredLine(move);
      settleTimer = setTimeout(() => settleAt(move), SETTLE_MS);
    }
  });
  listen("pointerleave", event => {
    // A finger leaves by lifting, with the country still to be looked at.
    if (event.pointerType === "touch") return;
    clearTimeout(settleTimer);
    recentMoves = [];
    letGoSoon();
  });
  listen("click", event => {
    // A tap is for the panel. On a phone, colors are given by the names.
    if (event.pointerType === "touch") {
      hasPointerMoved = true;
      hoverNearest({ x: event.offsetX, y: event.offsetY }, TAP_REACH);
      if (hoveredDot && isByScrollEdge(hoveredDot)) scrollToDot(hoveredDot);
      return;
    }
    // Gives the hovered country a color. One that has a color keeps it, since clicking a
    // line doesn't look like a way to take it out: unchecking its name does that.
    const position = { x: event.offsetX, y: event.offsetY };
    const isOnHovered = distanceToHovered(position) <= KEEP_HOVERED_DISTANCE;
    if (!isOnHovered) hoverNearest(position);
    if (hoveredDot && !pinned.has(hoveredDot.code)) togglePinned(hoveredDot.code);
  });
  untilNextDrawing(() => {
    cancelAnimationFrame(zoomFrame);
    clearTimeout(settleTimer);
    clearTimeout(letGoTimer);
  });

  // In a moment, in case the pointer's on its way from the chart to the panel, or back.
  function letGoSoon() {
    clearTimeout(letGoTimer);
    letGoTimer = setTimeout(letGo, LET_GO_MS);
  }

  // Of the button that has the focus too.
  function letGoNow() {
    clearTimeout(settleTimer);
    clearTimeout(letGoTimer);
    isLetGoByEscape = true;
    letGo();
    if (card.contains(document.activeElement)) document.activeElement.blur();
  }

  // Nothing's hovered, and the sentence and the panel, if they're about a country without a
  // color, white only while it's looked at, go back to Israel's latest, as on the page's first
  // drawing.
  function letGo() {
    setHovered(null);
    if (!panelDot || pinned.has(panelDot.code)) return;
    const startingDot = latestDotOf(focus.code) ?? dots.at(-1);
    if (startingDot === panelDot) return;
    panelDot = startingDot;
    keptPanelDot = null;
    chart.$panelDot = startingDot;
    drawSentenceAndPanel();
    chart.update("growHovered");
  }

  function distanceToHovered({ x, y }) {
    return hoveredDot ? distanceToCountry(chart, hoveredDot.code, x, y) : Infinity;
  }

  // Whether the pointer's still on the hovered country's line: close to it, or
  // a little further off but moving along it, not away.
  function isNearHoveredLine(move) {
    const distance = distanceToHovered(move);
    if (distance <= KEEP_HOVERED_DISTANCE) return true;
    if (distance > ALONG_LINE_DISTANCE) return false;
    const first = recentMoves[0];
    const traveled = Math.hypot(move.x - first.x, move.y - first.y);
    return traveled > 0 && distance - distanceToHovered(first) < traveled / 2;
  }

  // Off the line, on its way to the panel, say, it stays on its year.
  function followHoveredLine(move) {
    if (hoveredDot && isNearHoveredLine(move)) hoverDot(dotNearestYear(chart, hoveredDot.code, move.x));
  }

  // The pointer's stopped.
  function settleAt(move) {
    const isOnHovered = distanceToHovered(move) <= KEEP_HOVERED_DISTANCE;
    const isOnDot = nearestDot(chart, move.x, move.y, ON_DOT_DISTANCE) !== null;
    if (isOnHovered && !isOnDot) return;
    hoverNearest(move);
  }

  function hoverNearest({ x, y }, dotReach = DOT_REACH) {
    const dot = dotByEndLabel(chart, { x, y }) ?? nearestDot(chart, x, y, dotReach) ?? dotOnNearestLine(x, y);
    if (dot) hoverDot(dot);
    else setHovered(null);
  }

  function dotOnNearestLine(x, y) {
    const code = nearestWithin([...inChart], countryCode => distanceToCountry(chart, countryCode, x, y), LINE_HIT_DISTANCE);
    return code ? dotNearestYear(chart, code, x) : null;
  }

  // Hovers a dot, or the line to it, with what it's made of in the panel.
  function hoverDot(dot) {
    clearTimeout(letGoTimer);
    if (dot === hoveredDot) return;
    isLetGoByEscape = false;
    isDotChosen = hasPointerMoved;
    const isNewInPanel = dot !== panelDot;
    panelDot = dot;
    keptPanelDot = { code: dot.code, year: dot.year };
    hoveredDot = dot;
    chart.$panelDot = dot;
    setHovered(dot.code);
    if (isNewInPanel) drawSentenceAndPanel();
    // For the dot's label, its size and its year.
    chart.update("growHovered");
  }

  function drawPanel() {
    if (!panelDot) {
      panel.replaceChildren();
      return;
    }
    // These are new ones, but the zoom button, so a focused one passes its focus on.
    const focusedIndex = [...panel.querySelectorAll("button")].indexOf(document.activeElement);
    panel.replaceChildren(calculationToggle(), zoomButton, ...stepButtons(panelDot));
    if (isCalculationOpen) addCalculation(panelDot);
    panel.querySelectorAll("button")[focusedIndex]?.focus({ preventScroll: true });
  }

  function calculationToggle() {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "step-button calculation-toggle";
    toggle.setAttribute("aria-expanded", String(isCalculationOpen));
    const label = document.createElement("span");
    label.textContent = "Calculation";
    toggle.append(label);
    toggle.addEventListener("click", () => {
      isCalculationOpen = !isCalculationOpen;
      drawPanel();
    });
    return toggle;
  }

  // Adds where a dot's gap comes from to the panel: under its country and year, what its
  // composite score averages, the division, and then the small graph and its key.
  function addCalculation(dot) {
    const color = pinned.get(dot.code) ?? FOREGROUND;

    const heading = document.createElement("h3");
    const name = document.createElement("strong");
    name.textContent = dot.name;
    name.style.color = color;
    heading.append(name, ` in ${yearInSentence(dot)}`);

    const isPhone = matchMedia(PHONE_WINDOW).matches;
    const hasShortLabels = isPhone && Boolean(dot.compositeParts);
    const graphColumn = document.createElement("div");

    const multiple = dot.mentionsPercentage / dot.benchmarkPercentage;
    const benchmarkFigure = benchmarkDisplaySettings.formatFigure?.(dot.benchmarkFigure) ?? null;
    const shortLabels = hasShortLabels ? { coverageLabel: "Coverage", benchmarkLabel: benchmarkDisplaySettings.phoneLabel } : {};
    const division = document.createElement("div");
    division.className = "division";
    // In the section for too few deaths, a multiple says nothing, so there's none.
    const { noun, fewestForAMultiple } = benchmarkDisplaySettings;
    const noMultipleNote = dot.isInTooFewSection ? `* Fewer than ${fewestForAMultiple} ${noun}` : null;
    division.append(...multipleEquation({ ...dot, multiple }, benchmarkDisplaySettings, { benchmarkFigure, roundingNote: "Calculated before rounding", noMultipleNote, ...shortLabels }));
    // The division's labels are the small graph's key, each share with its line.
    const [topLabel, bottomLabel] = division.querySelectorAll(".label");
    // The larger share's on top.
    const isUnder = multiple < 1;
    // Capitalized here, as dashboard.css can't with a line before the text.
    topLabel.replaceChildren(lineSwatch(color, isUnder ? "dashed" : "solid"), capitalize(topLabel.textContent));
    bottomLabel.replaceChildren(lineSwatch(color, isUnder ? "solid" : "dashed"), capitalize(bottomLabel.textContent));

    const breakdown = document.createElement("div");
    breakdown.className = "breakdown";
    if (dot.compositeParts) breakdown.append(compositePartsList(dot, hasShortLabels));
    breakdown.append(division);

    const calculation = document.createElement("div");
    calculation.className = "calculation";
    // In the order it's worked out: the score's parts, the division, and then every year's.
    calculation.append(heading, breakdown, graphColumn);
    panel.append(calculation);

    // Once it's in the page, to be as wide as its column. At least enough to draw it while
    // the page is hidden, when that has no width.
    const graphWidth = Math.max(80, graphColumn.clientWidth);
    const graphHeight = isPhone ? PHONE_SMALL_GRAPH_HEIGHT : SMALL_GRAPH_HEIGHT;
    const countryDots = dots.filter(other => other.code === dot.code);
    graphColumn.append(smallPercentagesGraph({ years, countryDots, markedDot: dot, color, scaleTop: smallGraphScaleTop, graphWidth, graphHeight }));
    // Last, once everything's where it'll be.
    if (dot.compositeParts) calculation.append(scoreConnector(calculation, dot));
  }

  function drawSentenceAndPanel() {
    showSentence(panelDot, pinned, benchmarkDisplaySettings);
    drawPanel();
  }

  // The panel's buttons: to the country's dots in the years before and after, skipping
  // any without one, and up and down, to the dots next
  // above and below in the same year, the next more and less covered countries.
  function stepButtons(dot) {
    const directions = [
      { className: "previous-dot", label: "Previous year", nextDot: dotYearsAway(dot, -1) },
      { className: "dot-above", label: "Next country up", nextDot: dotCountriesAway(dot, 1) },
      { className: "dot-below", label: "Next country down", nextDot: dotCountriesAway(dot, -1) },
      { className: "next-dot", label: "Next year", nextDot: dotYearsAway(dot, 1) },
    ];
    return directions.map(({ className, label, nextDot }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `step-button ${className}`;
      button.setAttribute("aria-label", label);
      // Its arrow, drawn and turned in dashboard.css.
      const arrow = document.createElement("span");
      arrow.className = "arrow";
      button.append(arrow);
      button.disabled = !nextDot;
      button.addEventListener("click", () => stepTo(nextDot));
      return button;
    });
  }

  function dotYearsAway(dot, step) {
    const countryDots = dots.filter(other => other.code === dot.code);
    return countryDots[countryDots.indexOf(dot) + step] ?? null;
  }

  // By their gaps, so past the chart's edge too, where the dots are level.
  function dotCountriesAway(dot, step) {
    const yearDots = dots.filter(other => other.yearIndex === dot.yearIndex).sort(byHeight);
    return yearDots[yearDots.indexOf(dot) + step] ?? null;
  }

  function stepTo(dot) {
    if (!dot) return;
    clearTimeout(settleTimer);
    const isNewYear = dot.yearIndex !== panelDot.yearIndex;
    hoverDot(dot);
    isDotChosen = true;
    if (isNewYear || isByScrollEdge(dot)) scrollToDot(dot);
  }

  // Whether a dot's so near the edge of what's in view that its label is cut off.
  function isByScrollEdge(dot) {
    const { x } = chart.getDatasetMeta(0).data[dots.indexOf(dot)];
    const fromLeft = x - axisWidth(chart) - scrollArea.scrollLeft;
    return fromLeft < MIN_YEAR_WIDTH / 2 || fromLeft > scrollArea.clientWidth - MIN_YEAR_WIDTH / 2;
  }

  // To the middle of what's in view, where the chart scrolls.
  function scrollToDot(dot) {
    const { x } = chart.getDatasetMeta(0).data[dots.indexOf(dot)];
    const isMotionReduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollArea.scrollTo({ left: x - axisWidth(chart) - scrollArea.clientWidth / 2, behavior: isMotionReduced ? "auto" : "smooth" });
  }

  // The arrow keys do what the panel's buttons do. Left and right, anywhere on the page:
  // nothing else on it scrolls sideways. Up and down also scroll the page, so only once a
  // dot's been chosen, by the pointer, a tap or the buttons, and not past the last
  // country. Escape, or a click outside the card, gives them back to the page.
  document.addEventListener(
    "keydown",
    event => {
      const yearStep = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      const countryStep = { ArrowUp: 1, ArrowDown: -1 }[event.key];
      const isForSomethingElse = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest?.("input, select, textarea");
      if (!panelDot || isForSomethingElse) return;
      if (event.key === "Escape" && isDotChosen) {
        isDotChosen = false;
        letGoNow();
      }
      if (yearStep) {
        event.preventDefault();
        // Going through the years from elsewhere on the page doesn't take up and down too.
        const wasDotChosen = isDotChosen || card.matches(":hover");
        stepTo(dotYearsAway(panelDot, yearStep));
        isDotChosen = wasDotChosen;
      }
      if (countryStep && isDotChosen) {
        const nextDot = dotCountriesAway(panelDot, countryStep);
        if (!nextDot) return;
        event.preventDefault();
        stepTo(nextDot);
      }
    },
    { signal: drawingSignal() },
  );

  function setHovered(code) {
    if (code !== hoveredDot?.code) hoveredDot = null;
    if (code === hoveredCode) return;
    hoveredCode = code;
    chart.$hoveredCode = code;
    for (const [buttonCode, button] of nameButtons) button.classList.toggle("hovered", buttonCode === code);
    showCursor();
    chart.update("growHovered");
  }

  // A hand, over a country that a click gives a color.
  function showCursor() {
    canvas.style.cursor = hoveredCode && !pinned.has(hoveredCode) ? "pointer" : "";
  }

  function togglePinned(code) {
    // Israel always has its color.
    if (code === focus.code) return;
    if (pinned.has(code)) {
      pinned.delete(code);
    } else {
      // Past the most there can be, the one picked first makes room.
      const picked = [...pinned.keys()].filter(pinnedCode => pinnedCode !== focus.code);
      if (picked.length >= MAX_PICKED) pinned.delete(picked[0]);
      const used = new Set([COLORS.focus, ...pinned.values()]);
      pinned.set(code, PIN_COLORS.find(color => !used.has(color)));
    }
    pickedColors = new Map(pinned);
    pickCountries([...pinned.keys()].filter(pinnedCode => pinnedCode !== focus.code));
    placeDots(dots, shownEdge, pinned, sectionHeight);
    showPinned();
    showCursor();
    drawSentenceAndPanel();
    chart.update("growHovered");
  }

  // Each name checked in its country's color, or unchecked without one.
  function showPinned() {
    for (const [code, button] of nameButtons) {
      const color = pinned.get(code);
      button.classList.toggle("colored", Boolean(color));
      button.setAttribute("aria-pressed", String(Boolean(color)));
      if (color) button.style.setProperty("--country-color", color);
      else button.style.removeProperty("--country-color");
    }
    showPickedInToggle();
  }

  // The countries with a color, in the button that opens the names: as many as fit, and
  // how many more there are ("+2").
  function showPickedInToggle() {
    const toggle = document.getElementById("countries-toggle");
    const pickedNames = [...pinned].map(([code, color]) => {
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = color;
      const pickedName = document.createElement("span");
      pickedName.className = "picked-name";
      pickedName.append(dot, names[code] ?? code);
      return pickedName;
    });
    const list = document.createElement("span");
    list.className = "picked-names";
    list.append(...pickedNames);
    toggle.replaceChildren(list);

    const moreCount = document.createElement("span");
    moreCount.className = "more-count";
    let hiddenCount = 0;
    while (list.scrollHeight > list.clientHeight + 1 && hiddenCount < pickedNames.length - 1) {
      hiddenCount += 1;
      pickedNames.at(-hiddenCount).remove();
      moreCount.textContent = `+${hiddenCount}`;
      list.append(moreCount);
    }
  }
}

// The button showing the picked countries opens the panel to pick them in, which stays
// open from one pick to the next. onResize: called when the button's width changes.
function setUpCountriesDropdown({ onResize }) {
  const toggle = document.getElementById("countries-toggle");
  const panel = document.getElementById("gaps-dots-countries");
  const dropdown = panel.parentElement;
  const setOpen = isOpen => {
    panel.hidden = !isOpen;
    toggle.setAttribute("aria-expanded", String(isOpen));
  };
  const closeToToggle = () => {
    setOpen(false);
    toggle.focus({ preventScroll: true });
  };

  const doneButton = document.createElement("button");
  doneButton.type = "button";
  doneButton.className = "done";
  doneButton.textContent = "Done";
  doneButton.addEventListener("click", closeToToggle);
  panel.append(doneButton);

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  dropdown.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) closeToToggle();
  });
  // Closes when a click or focus lands anywhere else.
  document.addEventListener(
    "click",
    event => {
      if (!dropdown.contains(event.target)) setOpen(false);
    },
    { signal: drawingSignal() },
  );
  dropdown.addEventListener("focusout", event => {
    if (event.relatedTarget && !dropdown.contains(event.relatedTarget)) setOpen(false);
  });

  let toggleWidth = toggle.clientWidth;
  const resizeObserver = new ResizeObserver(() => {
    if (toggle.clientWidth === toggleWidth) return;
    toggleWidth = toggle.clientWidth;
    onResize();
  });
  resizeObserver.observe(toggle);
  untilNextDrawing(() => resizeObserver.disconnect());
}

// A magnifying glass with a plus in it, to zoom in, or a minus, to zoom out.
function zoomIcon(isZoomingIn) {
  const icon = svgElement("svg", { width: 16, height: 16, viewBox: "0 0 16 16", "aria-hidden": "true" });
  icon.append(svgElement("circle", { cx: 7, cy: 7, r: 5.25 }), svgElement("path", { d: "M11 11l4 4M4.75 7h4.5" }));
  if (isZoomingIn) icon.append(svgElement("path", { d: "M7 4.75v4.5" }));
  return icon;
}

// Whether the chart was wider than its box when last sized.
let wasScrollable = false;

// Sizes the chart to its box, or to the room its years need, scrolling sideways. It
// starts at the latest year, and then stays where it's scrolled to when a choice
// changes.
function setChartWidth(scrollArea, yearCount) {
  scrollArea.style.setProperty("--axis-width", `${Y_AXIS_WIDTH + 1}px`);
  // The axis's copy beside it at that width too, before it's drawn, rather than a canvas's
  // default 300px, which would leave the chart too little room to start with.
  scrollArea.previousElementSibling.style.width = `${Y_AXIS_WIDTH + 1}px`;
  scrollArea.style.setProperty("--min-width", `${Y_AXIS_WIDTH + FIRST_YEAR_ROOM + (yearCount - 1) * MIN_YEAR_WIDTH + END_LABEL_ROOM}px`);
  // The chart's own left margin, which hides its axis, is only there once it's
  // drawn (see pinnedAxis).
  scrollArea.firstElementChild.style.marginLeft = `-${Y_AXIS_WIDTH + 1}px`;
  const isScrollable = scrollArea.scrollWidth > scrollArea.clientWidth + 1;
  if (isScrollable && !wasScrollable) scrollArea.scrollLeft = scrollArea.scrollWidth;
  wasScrollable = isScrollable;
}

// The countries starting with a color, by code, with their colors: Israel, which the
// sentence and the panel open on, and then the most
// covered over the years, up to STARTING_COLORS of them: countries people know from the
// news, picked without regard to their gaps. One that had a color before keeps it, and the
// rest get the ones left, so a country's color doesn't change with the outlets.
function highlightedColors(dots, focus, colorsBefore) {
  const inChart = new Set(dots.map(dot => dot.code));
  const colors = new Map();
  if (inChart.has(focus.code)) colors.set(focus.code, COLORS.focus);
  const totalCoverage = new Map();
  for (const dot of dots) {
    if (!colors.has(dot.code)) totalCoverage.set(dot.code, (totalCoverage.get(dot.code) ?? 0) + dot.mentionsPercentage);
  }
  const mostCoveredFirst = [...totalCoverage.keys()].sort((a, b) => totalCoverage.get(b) - totalCoverage.get(a));
  const mostCovered = mostCoveredFirst.slice(0, STARTING_COLORS - colors.size);
  const keptColors = new Set(mostCovered.map(code => colorsBefore.get(code)));
  const freeColors = OTHER_HIGHLIGHT_COLORS.filter(color => !keptColors.has(color));
  for (const code of mostCovered) colors.set(code, colorsBefore.get(code) ?? freeColors.shift());
  return colors;
}

// The picked countries' colors, by code, in the order they were picked: the last MAX_PICKED,
// as picking one more lets the first go. Each keeps the color it had before, if any, and the
// rest get the first ones free.
function pickedCountryColors(pickedCountries, colorsBefore) {
  const picked = pickedCountries.slice(-MAX_PICKED);
  const keptColors = new Map(picked.filter(code => colorsBefore.has(code)).map(code => [code, colorsBefore.get(code)]));
  const freeColors = OTHER_HIGHLIGHT_COLORS.filter(color => ![...keptColors.values()].includes(color));
  const colors = new Map();
  for (const code of picked) colors.set(code, keptColors.get(code) ?? freeColors.shift());
  return colors;
}

// What a dot means, in words, over the chart. Unseen behind it is as long a sentence as
// it can be (in dashboard.html), so the chart under it doesn't move as it changes.
function showSentence(dot, pinned, benchmarkDisplaySettings) {
  const element = document.getElementById("gaps-dots-sentence");
  const room = element.querySelector(".room");
  if (!dot) {
    element.replaceChildren(room);
    return;
  }
  element.style.setProperty("--country-color", pinned.get(dot.code) ?? FOREGROUND);
  element.replaceChildren(room, sentenceAbout(dot, benchmarkDisplaySettings));
}

// Unseen in the sentence's place, before the data's there, a sentence as long as the chart's
// get, so the card's the same height whichever dot it's about and whichever choices are made:
// a name and a multiple as long as most in the chart, in the longer way a gap's put.
export function reserveSentenceRoom() {
  const standIn = { nameInSentence: "the Philippines", gap: distanceFromLine(1 / 100), isLastMonths: true };
  const room = sentenceAbout(standIn, BENCHMARK_DISPLAY_SETTINGS.composite);
  room.className = "room";
  room.setAttribute("aria-hidden", "true");
  document.getElementById("gaps-dots-sentence").replaceChildren(room);
}

// "In 2026, Israel got 11× its expected coverage, based on its GDP." Or, in the section
// for too few deaths: "In 2026, the UK got 4.1% of the coverage, with fewer than 25
// conflict deaths."
function sentenceAbout(dot, { noun, madeOf = noun, fewestForAMultiple }) {
  if (dot.isInTooFewSection) return tooFewSentenceAbout(dot, noun, fewestForAMultiple);
  const figure = MULTIPLES.figureLabel(dot.gap);
  let amount = `${figure} its expected coverage`;
  if (figure === "1×") amount = "about its expected coverage";
  else if (dot.gap < 0) amount = `${figure} less coverage than expected`;
  const name = document.createElement("strong");
  name.className = "name";
  name.textContent = dot.nameInSentence;
  const amountElement = document.createElement("strong");
  amountElement.textContent = amount;
  const sentence = document.createElement("p");
  sentence.append(`In ${yearInSentence(dot)}, `, name, " got ", amountElement, `, based on its ${madeOf}.`);
  return sentence;
}

function tooFewSentenceAbout(dot, noun, fewestForAMultiple) {
  const name = document.createElement("strong");
  name.className = "name";
  name.textContent = dot.nameInSentence;
  const coverage = document.createElement("strong");
  coverage.textContent = `${percent(dot.mentionsPercentage)} of the coverage`;
  const figure = document.createElement("strong");
  figure.textContent = `fewer than ${fewestForAMultiple} ${noun}`;
  const sentence = document.createElement("p");
  sentence.append(`In ${yearInSentence(dot)}, `, name, " got ", coverage, ", with ", figure, ".");
  return sentence;
}

function yearInSentence(dot) {
  return dot.isLastMonths ? "the last 12 months" : dot.year;
}

// The names of the countries to compare Israel against, in the panel over the chart, in
// alphabetical order, each a button. Israel, always in color, isn't one to pick. Returns
// each button, by code.
function drawCountryNames(codes, names, focus, { onClick }) {
  const heading = document.createElement("h3");
  const focusName = document.createElement("strong");
  focusName.textContent = focus.name;
  focusName.style.color = COLORS.focus;
  heading.append(`Select up to ${MAX_PICKED} countries to compare against `, focusName);
  const list = document.createElement("ul");
  const buttons = new Map();
  const nameOf = code => names[code] ?? code;
  const otherCodes = [...codes].filter(code => code !== focus.code);
  for (const code of otherCodes.sort((a, b) => nameOf(a).localeCompare(nameOf(b)))) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "country-name";
    const label = document.createElement("span");
    label.className = "label";
    label.textContent = nameOf(code);
    // A long one's cut off.
    button.title = nameOf(code);
    button.append(label);
    button.dataset.code = code;
    button.addEventListener("click", event => onClick(event, code));
    const item = document.createElement("li");
    item.append(button);
    list.append(item);
    buttons.set(code, button);
  }
  document.getElementById("gaps-dots-countries").replaceChildren(heading, list);
  return buttons;
}

// A dot's country and year, to find it again in the next drawing.
function pictureKey(dot) {
  return `${dot.code} ${dot.yearIndex}`;
}

// For sorting a year's dots from the bottom up: those on the plot by gap, then those in
// the section for too few deaths, over it, by coverage.
function byHeight(a, b) {
  if (a.isInTooFewSection !== b.isInTooFewSection) return a.isInTooFewSection ? 1 : -1;
  return a.isInTooFewSection ? a.mentionsPercentage - b.mentionsPercentage : a.gap - b.gap;
}

// Whether any dot's past the chart's edge, so the plot's cut off.
function isCutOff(dots) {
  return dots.some(dot => dot.isPastEdge);
}

// Places the dots for a chart showing as far as the edge either way: one past
// it sits on it, as an arrow. pinned: the countries with a color, by code, whose dots are
// kept off each other. The dots in the section for too few deaths go over the rest, over a
// line, higher the more coverage they have: from none, at the bottom, to the most any of
// them has, at the top, in a straight line, sectionHeight pixels apart. Returns the axis's
// range for them all, {min, max}, and where the section is, {y, bottom}, its middle and
// its line, or null with no dots in it.
function placeDots(dots, edge, pinned, sectionHeight) {
  const plotDots = dots.filter(dot => !dot.isInTooFewSection);
  const sectionDots = dots.filter(dot => dot.isInTooFewSection);
  for (const dot of plotDots) {
    dot.isPastEdge = Math.abs(dot.gap) > edge;
    dot.y = dot.isPastEdge ? Math.sign(dot.gap) * edge : dot.gap;
    // Before it's nudged.
    dot.x = dot.yearIndex;
  }
  const heights = plotDots.map(dot => dot.y);
  const min = Math.min(0, ...heights);
  const max = Math.max(0, ...heights);
  // In proportion, so zoomed out, the furthest dots aren't cut off at the edge.
  const padding = AXIS_PADDING * Math.max(1, (max - min) / (2 * MULTIPLES.edge));
  const range = { min: min - padding, max: max + padding };
  let tooFewSection = null;
  if (sectionDots.length > 0) {
    const sectionPixels = TOO_FEW_SECTION_GAP + TOO_FEW_SECTION_BOTTOM_PADDING + sectionHeight + TOO_FEW_SECTION_PADDING;
    const unitsPerPixel = (range.max - range.min) / (PLOT_HEIGHT - sectionPixels);
    const plotTop = range.max;
    const bottom = plotTop + unitsPerPixel * TOO_FEW_SECTION_GAP;
    range.max = plotTop + unitsPerPixel * sectionPixels;
    const mostCoverage = Math.max(...sectionDots.map(dot => dot.mentionsPercentage));
    const noCoverageY = bottom + unitsPerPixel * TOO_FEW_SECTION_BOTTOM_PADDING;
    const coverageY = coverage => noCoverageY + (unitsPerPixel * sectionHeight * coverage) / mostCoverage;
    tooFewSection = { y: (bottom + range.max) / 2, bottom };
    for (const dot of sectionDots) {
      dot.isPastEdge = false;
      dot.y = coverageY(dot.mentionsPercentage);
      dot.x = dot.yearIndex;
    }
  }
  const minGapApart = ((range.max - range.min) * DOT_ROOM) / PLOT_HEIGHT;
  for (const yearDots of Map.groupBy(dots, dot => dot.yearIndex).values()) {
    const pinnedDots = yearDots.filter(dot => pinned.has(dot.code));
    spreadSideways(pinnedDots.filter(dot => !dot.isInTooFewSection), minGapApart);
    spreadSideways(pinnedDots.filter(dot => dot.isInTooFewSection), minGapApart);
  }
  return { range, tooFewSection };
}

// The highest grid line can go: the top of the axis, or with a section for too few
// deaths, MIN_GRID_SPACING under it.
function highestGridValue(scale) {
  const section = scale.chart.$tooFewSection;
  if (!section) return scale.max;
  const pixelsPerUnit = scale.height / (scale.max - scale.min);
  return section.bottom - MIN_GRID_SPACING / pixelsPerUnit;
}

// Which countries there are to pick from, under their names.
function showCutoffNote({ noun }) {
  const note = document.createElement("p");
  note.className = "note";
  note.textContent = `Includes countries with at least ${MIN_PERCENTAGE * 100}% of coverage or ${noun} in any year.`;
  document.getElementById("gaps-dots-countries").append(note);
}

// A Chart.js plugin writing the left axis's labels, all centered across it: a number
// at each grid line, and "Expected" at the line, with an arrow up from it and another
// down, to more than expected and less, unless it would run past the plot, and the section's
// for too few deaths, "Under 25 deaths". Before the dots, for pinnedAxis to copy
// with the axis.
const yAxisLabels = {
  id: "yAxisLabels",
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea, scales } = chart;
    const middle = chartArea.left / 2;
    ctx.save();
    ctx.font = `${Chart.defaults.font.size}px ${Chart.defaults.font.family}`;
    ctx.fillStyle = Chart.defaults.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const { value } of scales.y.ticks) {
      const label = value === 0 ? "Expected" : MULTIPLES.figureLabel(value);
      ctx.fillText(label, middle, scales.y.getPixelForValue(value));
    }
    for (const direction of [-1, 1]) {
      const arrowY = scales.y.getPixelForValue(0) + direction * EXPECTED_ARROW_DISTANCE;
      const isBesidePlot = arrowY - EXPECTED_ARROW_LENGTH / 2 >= chartArea.top && arrowY + EXPECTED_ARROW_LENGTH / 2 <= chartArea.bottom;
      if (isBesidePlot) drawArrow(ctx, middle, arrowY, (direction * Math.PI) / 2, Chart.defaults.color, EXPECTED_ARROW_LENGTH);
    }
    const section = chart.$tooFewSection;
    if (section) {
      // Beside the line under it, with the numbers, marking the break in the scale.
      ctx.strokeStyle = Chart.defaults.color;
      ctx.lineWidth = 1;
      ctx.lineCap = "round";
      ctx.beginPath();
      drawAxisBreak(ctx, middle, Math.round(scales.y.getPixelForValue(section.bottom)) + 0.5);
      ctx.stroke();
      const titleY = scales.y.getPixelForValue(section.y);
      for (const [index, line] of section.label.entries()) {
        ctx.fillText(line, middle, titleY + (index - (section.label.length - 1) / 2) * END_LABEL_SPACING);
      }
    }
    ctx.restore();
  },
};

// A Chart.js plugin marking the years a country with a color, or the hovered one, is past
// the chart's edge: an arrow off it, and the gap, "↓ 85×", in the country's color. Two in
// the same year are one over the other, going in from the edge. Where the figure's written
// elsewhere, at the end of a line by endLabels, and at the panel's dot by panelDotLabel,
// and for a gray country's year without a line, it's only the arrow.
const pastEdgeLabels = {
  id: "pastEdgeLabels",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const elements = chart.getDatasetMeta(0).data;
    const labelYs = edgeLabelYs(chart);
    ctx.save();
    ctx.font = `${END_LABEL_FONT_SIZE}px ${Chart.defaults.font.family}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (const [index, dot] of chart.data.datasets[0].data.entries()) {
      const color = chart.$lineColor(dot.code) ?? (dot.isAlone ? LONE_DOT_COLOR : null);
      if (!dot.isPastEdge || !color) continue;
      const { x, y } = elements[index];
      const angle = dot.gap < 0 ? Math.PI / 2 : -Math.PI / 2;
      if (!labelYs.has(dot) || dot === chart.$panelDot) {
        drawArrow(ctx, x, labelYs.get(dot) ?? y, angle, color, EDGE_ARROW_LENGTH);
        continue;
      }
      // In the middle of its year, rather than where its dot's nudged to.
      const middle = chart.scales.x.getPixelForValue(dot.yearIndex);
      const text = MULTIPLES.figureLabel(dot.gap);
      drawEdgeLabel(ctx, { text, middle, y: labelYs.get(dot), angle, color });
    }
    ctx.restore();
  },
};

// Where pastEdgeLabels puts the label of each dot past the edge that gets one, by dot: in its
// year, at the top or the bottom, a row further in for each one there already. The same
// whichever dot's in the panel, so nothing moves when it changes: that one's label is just
// its arrow, beside the panel's. The last year's, and those of the countries without a
// color, just get an arrow, on the dot.
function edgeLabelYs(chart) {
  const elements = chart.getDatasetMeta(0).data;
  // How many are in each year already, at the top and the bottom.
  const rowsTaken = new Map();
  const rowKey = dot => `${dot.yearIndex} ${overOrUnder(dot)}`;
  const labelYs = new Map();
  for (const [index, dot] of chart.data.datasets[0].data.entries()) {
    if (!dot.isPastEdge || !chart.$lineColor(dot.code) || dot.isLast) continue;
    const row = rowsTaken.get(rowKey(dot)) ?? 0;
    rowsTaken.set(rowKey(dot), row + 1);
    labelYs.set(dot, elements[index].y + (dot.gap < 0 ? -row : row) * END_LABEL_SPACING);
  }
  return labelYs;
}

// An arrow off the chart, and text beside it, over the lines, so it's readable: outlined in
// the background's color, so the lines under it are cut only right around it.
function drawEdgeLabel(ctx, { text, middle, y, angle, color }) {
  const width = EDGE_ARROW_LENGTH + EDGE_ARROW_GAP + ctx.measureText(text).width;
  const left = middle - width / 2;
  const arrowX = left + EDGE_ARROW_LENGTH / 2;
  const textX = left + EDGE_ARROW_LENGTH + EDGE_ARROW_GAP;
  // The arrow's lines are in its own units, 12 to its length (see drawArrow).
  const arrowUnitsPerPixel = 12 / EDGE_ARROW_LENGTH;
  drawArrow(ctx, arrowX, y, angle, BACKGROUND, EDGE_ARROW_LENGTH, 1.6 + 2 * LABEL_OUTLINE_WIDTH * arrowUnitsPerPixel);
  ctx.save();
  ctx.strokeStyle = BACKGROUND;
  ctx.lineWidth = 2 * LABEL_OUTLINE_WIDTH;
  ctx.lineJoin = "round";
  ctx.strokeText(text, textX, y);
  ctx.restore();
  drawArrow(ctx, arrowX, y, angle, color, EDGE_ARROW_LENGTH);
  ctx.fillStyle = color;
  ctx.fillText(text, textX, y);
}

// The line, then each of the grid values either way that's on the
// axis, up to highest, and at least MIN_GRID_SPACING from the last one kept that way,
// the first MIN_LINE_SPACING from the line.
function spacedGridValues(scale, gridValues, highest) {
  const pixelsPerUnit = scale.height / (scale.max - scale.min);
  const kept = [0];
  for (const side of [1, -1]) {
    let last = 0;
    for (const value of gridValues) {
      const sideValue = side * value;
      if (sideValue > highest || sideValue < scale.min) break;
      const minSpacing = last === 0 ? MIN_LINE_SPACING : MIN_GRID_SPACING;
      if ((value - last) * pixelsPerUnit < minSpacing) continue;
      kept.push(sideValue);
      last = value;
    }
  }
  return kept;
}

// A Chart.js plugin writing each colored country's name, and the hovered
// one's, beside its last dot, lined up with each other, on as many lines as it needs to fit in the room kept
// for it, up to MAX_END_LABEL_LINES, or else as its code ("RUS+UKR+BLR"), in its line's color,
// after its figure if it's an arrow ("32× Israel");
// names that would run into each other are moved apart, up and down. The hovered one's
// is bold. Where they are is kept, for hovering them (see dotByEndLabel).
const endLabels = {
  id: "endLabels",
  afterDatasetsDraw(chart) {
    const elements = chart.getDatasetMeta(0).data;
    const lastByCountry = new Map();
    for (const [index, dot] of chart.data.datasets[0].data.entries()) {
      if (!chart.$lineColor(dot.code)) continue;
      const last = lastByCountry.get(dot.code);
      if (!last || dot.yearIndex > last.dot.yearIndex) lastByCountry.set(dot.code, { dot, element: elements[index] });
    }
    const { ctx } = chart;
    ctx.save();
    ctx.font = `${END_LABEL_FONT_SIZE}px ${Chart.defaults.font.family}`;
    const labels = [];
    const lastDots = [...lastByCountry.values()];
    const lastYearIndex = Math.max(...lastDots.map(({ dot }) => dot.yearIndex));
    const rightmostX = Math.max(...lastDots.map(({ element }) => element.x));
    for (const { dot, element } of lastDots) {
      // Lined up past the last year's dots, however they're nudged and whichever's grown. A
      // line that ends before that has its name by its own dot.
      const dotX = dot.yearIndex === lastYearIndex ? rightmostX : element.x;
      const x = dotX + PINNED_DOT_RADIUS + HOVER_GROWTH + END_LABEL_GAP;
      const room = chart.width - x;
      const figure = dot.isPastEdge ? `${MULTIPLES.figureLabel(dot.gap)} ` : "";
      const nameLines = wrappedLines(ctx, figure + dot.name, room);
      const lines = nameLines.length <= MAX_END_LABEL_LINES ? nameLines : [figure + dot.code];
      labels.push({ dot, lines, x, y: element.y, room });
    }
    // Top to bottom, each clear of the one above, with END_LABEL_SPACING for each line.
    labels.sort((a, b) => a.y - b.y);
    for (const [index, label] of labels.entries()) {
      if (index === 0) continue;
      const above = labels[index - 1];
      label.y = Math.max(label.y, above.y + (END_LABEL_SPACING * (above.lines.length + label.lines.length)) / 2);
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (const label of labels) {
      ctx.font = `${label.dot.code === chart.$hoveredCode ? "600 " : ""}${END_LABEL_FONT_SIZE}px ${Chart.defaults.font.family}`;
      ctx.fillStyle = chart.$lineColor(label.dot.code) ?? FOREGROUND;
      // Narrowed to fit, for the code of many countries together.
      for (const [index, line] of label.lines.entries()) {
        const lineY = label.y + (index - (label.lines.length - 1) / 2) * END_LABEL_SPACING;
        ctx.fillText(line, label.x, lineY, label.room);
      }
    }
    ctx.restore();
    chart.$endLabels = labels;
  },
};

// Text broken between words into lines no wider than the room, in the canvas's font, but
// for a word that's wider by itself.
function wrappedLines(ctx, text, room) {
  const lines = [];
  for (const word of text.split(" ")) {
    const withWord = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
    if (lines.length > 0 && ctx.measureText(withWord).width <= room) lines[lines.length - 1] = withWord;
    else lines.push(word);
  }
  return lines;
}

// A Chart.js plugin picking out the panel's dot's year on the axis, in its country's
// color.
const yearBadge = {
  id: "yearBadge",
  afterDraw(chart) {
    const dot = chart.$panelDot;
    if (!dot) return;
    const { ctx, scales } = chart;
    const { tickLength } = scales.x.options.grid;
    const { padding } = scales.x.options.ticks;
    const { size, family, lineHeight } = Chart.defaults.font;
    const x = scales.x.getPixelForValue(dot.yearIndex);
    const middle = scales.x.top + tickLength + padding + (size * lineHeight) / 2;
    const text = String(dot.year);
    const color = chart.$lineColor(dot.code) ?? FOREGROUND;
    ctx.save();
    ctx.font = `600 ${size}px ${family}`;
    const width = ctx.measureText(text).width + 2 * YEAR_BADGE_PADDING;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x - width / 2, middle - YEAR_BADGE_HEIGHT / 2, width, YEAR_BADGE_HEIGHT, 4);
    ctx.fill();
    ctx.fillStyle = BACKGROUND;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, middle);
    ctx.restore();
  },
};

function overOrUnder(dot) {
  return dot.gap >= 0 ? "over" : "under";
}

// A Chart.js plugin labeling the panel's dot with its gap, "6.9× over", or in the section for
// too few deaths, its coverage, "7.5% of coverage", over the dot or under it, whichever covers less of the chart (see labelTop). The country's name is at the line's end and in
// the panel. On a phone, it's on two lines, to cover less of the chart.
const panelDotLabel = {
  id: "panelDotLabel",
  afterDraw(chart) {
    const dot = chart.$panelDot;
    if (!dot) return;
    const element = panelDotElement(chart);
    const words = dot.isInTooFewSection ? [percent(dot.mentionsPercentage), "of coverage"] : [MULTIPLES.figureLabel(dot.gap), overOrUnder(dot)];
    const lines = isNarrowWindow() ? words : [words.join(" ")];
    const color = chart.$lineColor(dot.code) ?? FOREGROUND;
    const { ctx } = chart;
    ctx.save();
    ctx.font = `600 13px ${Chart.defaults.font.family}`;
    const width = Math.max(...lines.map(line => ctx.measureText(line).width)) + 2 * DOT_LABEL_PADDING;
    const height = lines.length * DOT_LABEL_LINE_HEIGHT + 2 * DOT_LABEL_PADDING;
    // Not over the axis, where the chart's cut off (see pinnedAxis).
    const leftmost = axisWidth(chart) + 1;
    // Nor over the names at the lines' ends, to the right of the last year's dots.
    const namesLeft = Math.max(...chart.$endLabels.map(label => label.x));
    const rightmost = Number.isFinite(namesLeft) ? namesLeft - END_LABEL_GAP : chart.width - 1;
    const left = Math.min(Math.max(leftmost, element.x - width / 2), rightmost - width);
    // From the dot's full size, even while it's still growing, so the label doesn't move, or
    // change sides, as it does.
    const radius = dot.isPastEdge ? EDGE_ARROW_LENGTH / 2 : PINNED_DOT_RADIUS + HOVER_GROWTH;
    const distance = radius + DOT_LABEL_GAP;
    const y = edgeLabelYs(chart).get(dot) ?? element.y;
    const top = labelTop(chart, dot.code, { left, width, height, over: y - distance - height, under: y + distance });
    ctx.fillStyle = BACKGROUND;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(left, top, width, height, 4);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = FOREGROUND;
    for (const [index, line] of lines.entries()) {
      ctx.fillText(line, left + width / 2, top + DOT_LABEL_PADDING + (index + 0.5) * DOT_LABEL_LINE_HEIGHT);
    }
    ctx.restore();
  },
};

function panelDotElement(chart) {
  return chart.getDatasetMeta(0).data[chart.data.datasets[0].data.indexOf(chart.$panelDot)];
}

// Which of two places, over or under the dot, its label goes: where there's room
// and it covers less of the colored countries' lines, their names and the expected line, or
// else over it. The country's own line counts double, since the pointer's likely to follow
// it next.
function labelTop(chart, code, { left, width, height, over, under }) {
  if (over < 0) return under;
  if (under + height > chart.chartArea.bottom) return over;
  const coloredCodes = new Set(chart.data.datasets[0].data.map(dot => dot.code).filter(chart.$lineColor));
  const expectedY = chart.scales.y.getPixelForValue(0);
  const covered = top => {
    const box = { left, width, height, top };
    let total = lineCovered(chart, code, box);
    for (const coloredCode of coloredCodes) total += lineCovered(chart, coloredCode, box);
    const isOverExpectedLine = expectedY >= top && expectedY <= top + height;
    // Hiding another country's name is as bad as hiding a year of its line.
    for (const label of chart.$endLabels ?? []) {
      if (label.dot === chart.$panelDot) continue;
      const labelHeight = label.lines.length * END_LABEL_SPACING;
      const isOverLabel = left + width > label.x && top < label.y + labelHeight / 2 && top + height > label.y - labelHeight / 2;
      if (isOverLabel) total += POINTS_PER_YEAR;
    }
    return total + (isOverExpectedLine ? POINTS_PER_YEAR : 0);
  };
  return covered(under) < covered(over) ? under : over;
}

// How much of a country's line a box covers, near enough: how many of the points
// along it, a few from each year to the next, are in the box.
function lineCovered(chart, code, { left, top, width, height }) {
  const points = countryPoints(chart, code);
  let covered = 0;
  for (const [index, point] of points.slice(1).entries()) {
    const previous = points[index];
    if (!isJoined(previous, point)) continue;
    const [previousY, pointY] = lineYs(previous, point);
    for (let step = 0; step <= POINTS_PER_YEAR; step++) {
      const x = previous.x + ((point.x - previous.x) * step) / POINTS_PER_YEAR;
      const y = previousY + ((pointY - previousY) * step) / POINTS_PER_YEAR;
      if (x >= left && x <= left + width && y >= top && y <= top + height) covered += 1;
    }
  }
  return covered;
}

// A Chart.js plugin drawing the expected line, the grid lines, and the line under the
// section for too few deaths, across the plot.
const axisLines = {
  id: "axisLines",
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea, scales } = chart;
    const section = chart.$tooFewSection;
    // In the middle of a pixel, so they're sharp.
    const breakY = section ? Math.round(scales.y.getPixelForValue(section.bottom)) + 0.5 : null;
    ctx.save();
    // From the first year, as the countries' lines are, to the last.
    const referenceLinesLeft = scales.x.getPixelForValue(0);
    if (breakY !== null) drawReferenceLine(ctx, referenceLinesLeft, chartArea.right, breakY, TOO_FEW_SECTION_LINE_COLOR);
    const expectedY = Math.round(scales.y.getPixelForValue(0)) + 0.5;
    drawReferenceLine(ctx, referenceLinesLeft, chartArea.right, expectedY, EXPECTED_LINE_COLOR);
    // The grid lines, from the same place.
    ctx.strokeStyle = GRID_COLOR;
    ctx.lineWidth = 1;
    ctx.lineCap = "butt";
    ctx.setLineDash(GRID_DASH);
    ctx.beginPath();
    for (const { value } of scales.y.ticks) {
      if (value === 0) continue;
      const gridY = Math.round(scales.y.getPixelForValue(value)) + 0.5;
      ctx.moveTo(referenceLinesLeft, gridY);
      ctx.lineTo(chartArea.right, gridY);
    }
    ctx.stroke();
    ctx.restore();
  },
};

// A line across, from left to right, in big round dots (see REFERENCE_LINE_DOT_SIZE).
function drawReferenceLine(ctx, left, right, y, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = REFERENCE_LINE_DOT_SIZE;
  ctx.lineCap = "round";
  // Zero-length dashes, with round ends, are dots.
  ctx.setLineDash([0, REFERENCE_LINE_DOT_SPACING]);
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();
  ctx.restore();
}

// Adds to the path two slashes around x and y, "=" leaning: the way charts mark a break in
// their scale.
function drawAxisBreak(ctx, x, y) {
  for (const slashY of [y - SCALE_BREAK_GAP / 2, y + SCALE_BREAK_GAP / 2]) {
    ctx.moveTo(x - SCALE_BREAK_SLASH_WIDTH / 2, slashY + SCALE_BREAK_SLASH_LEAN / 2);
    ctx.lineTo(x + SCALE_BREAK_SLASH_WIDTH / 2, slashY - SCALE_BREAK_SLASH_LEAN / 2);
  }
}

// A Chart.js plugin joining each country's dots in back-to-back years,
// under the dots: the gray countries' lines first, then those with a color. The
// hovered country's goes over the dots (see pinnedAndHoveredInFront).
const linesBetweenYears = {
  id: "linesBetweenYears",
  beforeDatasetsDraw(chart) {
    const codes = new Set(chart.data.datasets[0].data.map(dot => dot.code));
    const gray = [];
    const colored = [];
    for (const code of codes) {
      if (code === chart.$hoveredCode) continue;
      const points = countryPoints(chart, code);
      const color = chart.$lineColor(code);
      if (color) colored.push({ points, color, width: COLORED_LINE_WIDTH });
      else gray.push({ points, color: GRAY_LINE_COLOR, width: GRAY_LINE_WIDTH });
    }
    const { ctx } = chart;
    ctx.save();
    ctx.lineJoin = "round";
    for (const line of [...gray, ...colored]) {
      ctx.lineWidth = line.width;
      strokeYearByYear(chart, line.points, line.color);
    }
    ctx.restore();
  },
};

// A Chart.js plugin drawing the dots of the countries with a color again,
// over the gray ones, then the hovered country's line, thicker, and its dots, over
// everything.
const pinnedAndHoveredInFront = {
  id: "pinnedAndHoveredInFront",
  afterDatasetsDraw(chart) {
    const { ctx, chartArea } = chart;
    const elements = chart.getDatasetMeta(0).data;
    for (const [index, dot] of chart.data.datasets[0].data.entries()) {
      if (chart.$isInFront(dot) && dot.code !== chart.$hoveredCode) elements[index].draw(ctx, chartArea);
    }
    if (!chart.$hoveredCode) return;

    const hoveredPoints = countryPoints(chart, chart.$hoveredCode);
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineWidth = COLORED_LINE_WIDTH + 0.5;
    strokeYearByYear(chart, hoveredPoints, chart.$lineColor(chart.$hoveredCode));
    ctx.restore();
    for (const point of hoveredPoints) point.element.draw(ctx, chartArea);
  },
};

// What a dot's composite score is made of, a line each, with the country's
// share and its own figure:
//
//   population          1.6%   120M
//   GDP                0.15%  $110B
//   conflict deaths    55.1%   130K
function compositePartsList(dot, hasShortLabels) {
  const list = document.createElement("div");
  list.className = "composite-parts";
  const addCell = (className, text) => {
    const cell = document.createElement("span");
    cell.className = className;
    cell.textContent = text;
    list.append(cell);
  };
  for (const [benchmark, { figures, percentages }] of Object.entries(dot.compositeParts)) {
    const { noun, phoneLabel, formatFigure } = BENCHMARK_DISPLAY_SETTINGS[benchmark];
    addCell("part", hasShortLabels ? phoneLabel : noun);
    // The figure, then its share of the world's, which is what's averaged, beside the
    // bracket to the score.
    addCell("figure", formatFigure(figures[dot.code]));
    addCell("percentage", percent(percentages[dot.code]));
  }
  return list;
}

// A bracket on the right of what the composite score's made of, and a line from it to the
// score, in the division. calculation: what they're both in, in the page already, to measure
// where they are.
function scoreConnector(calculation, dot) {
  const box = calculation.getBoundingClientRect();
  // Under its border, where the lines' SVG starts.
  const boxTop = box.top + calculation.clientTop;
  // In the middle of a pixel, so the lines are sharp.
  const xOf = windowX => Math.round(windowX - box.left) + 0.5;
  const middleOf = element => {
    const { top, bottom } = element.getBoundingClientRect();
    return Math.round((top + bottom) / 2 - boxTop) - 0.5;
  };
  // The division's larger share is on top, the coverage if it's over-covered.
  const scoreRow = dot.gap >= 0 ? 1 : 0;
  const score = calculation.querySelectorAll(".gap-equation .unit")[scoreRow];
  const scoreLabel = calculation.querySelectorAll(".gap-equation .label")[scoreRow];
  const list = calculation.querySelector(".composite-parts");
  const scoreLeft = scoreLabel.getBoundingClientRect().left;
  const scoreRight = score.getBoundingClientRect().right;
  const listRight = list.getBoundingClientRect().right;
  // The parts are on the score's left, or over it where there's no room, and then the line
  // goes around on the right.
  const isBeside = listRight < scoreLeft;
  const startX = isBeside ? xOf(scoreLeft - CONNECTOR_GAP) : xOf(scoreRight + CONNECTOR_GAP);
  // Level with the score's line in the key, the label's swatch.
  const startY = middleOf(scoreLabel.querySelector(".swatch") ?? score);
  const bracketTop = middleOf(list.firstElementChild);
  const bracketBottom = middleOf(list.lastElementChild);
  const bracketMiddle = Math.floor((bracketTop + bracketBottom) / 2) + 0.5;

  const bracketEnds = xOf(listRight + CONNECTOR_GAP);
  const bracketX = bracketEnds + BRACKET_DEPTH;
  // Where the line turns to go up or down to the bracket's middle.
  const turnX = isBeside ? Math.round((startX + bracketX) / 2) + 0.5 : bracketX + BRACKET_DEPTH;
  const line = [[startX, startY], [turnX, startY], [turnX, bracketMiddle], [bracketX, bracketMiddle]];
  // Level with the bracket's middle, it has no turns, and meets the bracket where it's level
  // with the score's line, off its middle by under a pixel.
  const isLevel = Math.abs(startY - bracketMiddle) <= 1;
  const straightLine = [[startX, startY], [bracketX, startY]];
  const bracket = [[bracketEnds, bracketTop], [bracketX, bracketTop], [bracketX, bracketBottom], [bracketEnds, bracketBottom]];
  const connector = svgElement("svg", { class: "score-connector", "aria-hidden": "true" });
  connector.append(svgElement("path", { d: roundedPath(isLevel ? straightLine : line) + roundedPath(bracket) }));
  return connector;
}

// An SVG path through points, [x, y], each straight across or down from the last, with its
// corners rounded.
function roundedPath(points) {
  let path = `M${points[0].join(" ")}`;
  for (let index = 1; index < points.length - 1; index++) {
    const corner = points[index];
    const before = pointToward(corner, points[index - 1], CONNECTOR_CORNER_RADIUS);
    const after = pointToward(corner, points[index + 1], CONNECTOR_CORNER_RADIUS);
    path += `L${before.join(" ")}Q${corner.join(" ")} ${after.join(" ")}`;
  }
  return `${path}L${points.at(-1).join(" ")}`;
}

// The point a distance from one point toward another.
function pointToward([x, y], [towardX, towardY], distance) {
  return [x + Math.sign(towardX - x) * distance, y + Math.sign(towardY - y) * distance];
}

// The panel's small graph: a country's coverage (solid) and benchmark (dashed)
// over the years, in percentages, with the marked dot's year picked out
// by a line between the two, the gap. scaleTop: the percentage at its top.
function smallPercentagesGraph({ years, countryDots, markedDot, color, scaleTop, graphWidth, graphHeight }) {
  const plotLeft = SMALL_GRAPH_SCALE_WIDTH + SMALL_GRAPH_PADDING;
  const plotWidth = graphWidth - SMALL_GRAPH_PADDING - plotLeft;
  const plotHeight = graphHeight - 2 * SMALL_GRAPH_PADDING;
  const xOf = yearIndex => plotLeft + (plotWidth * yearIndex) / Math.max(1, years.length - 1);
  const yOf = percentage => SMALL_GRAPH_PADDING + plotHeight * (1 - percentage / scaleTop);

  const svg = svgElement("svg", { width: graphWidth, height: graphHeight });
  for (const percentage of [0, scaleTop]) {
    const y = yOf(percentage);
    svg.append(svgElement("line", { class: "grid-line", x1: SMALL_GRAPH_SCALE_WIDTH, x2: graphWidth, y1: y, y2: y }));
    const label = svgElement("text", { x: SMALL_GRAPH_SCALE_WIDTH - 6, y, "text-anchor": "end", "dominant-baseline": "central" });
    // Rounded to drop floating point's leftovers: 0.5, 3, 10.
    label.textContent = `${Number((100 * percentage).toPrecision(3))}%`;
    svg.append(label);
  }
  const markedX = xOf(markedDot.yearIndex);
  const coverageY = yOf(markedDot.mentionsPercentage);
  const benchmarkY = yOf(markedDot.benchmarkPercentage);
  svg.append(svgElement("line", { class: "marked-gap", x1: markedX, x2: markedX, y1: coverageY, y2: benchmarkY }));

  const lines = [
    { percentageOf: dot => dot.mentionsPercentage, dash: [] },
    { percentageOf: dot => dot.benchmarkPercentage, dash: BENCHMARK_LINE_DASH },
  ];
  for (const { percentageOf, dash } of lines) {
    const points = countryDots.map(dot => ({ yearIndex: dot.yearIndex, x: xOf(dot.yearIndex), y: yOf(percentageOf(dot)) }));
    svg.append(svgElement("path", { d: yearByYearPath(points), fill: "none", stroke: color, "stroke-width": SMALL_GRAPH_LINE_WIDTH, "stroke-dasharray": dash.join(" ") }));
  }
  for (const y of [coverageY, benchmarkY]) svg.append(svgElement("circle", { cx: markedX, cy: y, r: SMALL_GRAPH_DOT_RADIUS, fill: FOREGROUND }));

  const graph = document.createElement("div");
  graph.className = "small-graph";
  graph.style.width = `${graphWidth}px`;
  graph.append(svg);

  // The first and last years, at the graph's ends.
  const yearLabels = document.createElement("div");
  yearLabels.className = "years";
  yearLabels.style.paddingLeft = `${SMALL_GRAPH_SCALE_WIDTH}px`;
  for (const { year } of [years[0], years.at(-1)]) {
    const label = document.createElement("span");
    label.textContent = year;
    yearLabels.append(label);
  }
  graph.append(yearLabels);
  return graph;
}

// A short sample of a line in the small graph, "solid" or "dashed", for the division's labels.
function lineSwatch(color, style) {
  const swatch = document.createElement("span");
  swatch.className = `swatch ${style}`;
  swatch.style.color = color;
  swatch.style.borderTopColor = color;
  swatch.style.borderTopStyle = style;
  return swatch;
}

// The top of the small graph's scale: the first number at or over the highest
// percentage that's round: 20%, 30%, 60%.
function roundScaleTop(highestPercentage) {
  const powerOfTen = 10 ** Math.floor(Math.log10(highestPercentage));
  return powerOfTen * [1, 2, 3, 4, 5, 6, 8, 10].find(digit => digit * powerOfTen >= highestPercentage);
}

function svgElement(tagName, attributes) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tagName);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

// An SVG path through points, joined as strokeYearByYear's are.
function yearByYearPath(points) {
  const sorted = [...points].sort((a, b) => a.yearIndex - b.yearIndex);
  let path = "";
  for (const [index, point] of sorted.entries()) {
    const isAfterTheYearBefore = index > 0 && sorted[index - 1].yearIndex === point.yearIndex - 1;
    path += `${isAfterTheYearBefore ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
  }
  return path;
}

// The years: a tick per year, from FIRST_YEAR_ROOM past the left axis to the plot's right
// edge, so the grid lines stop short of the countries' names.
function yearsAxis(years) {
  return {
    type: "linear",
    min: 0,
    max: years.length - 1,
    grid: { display: false },
    border: { display: false },
    afterBuildTicks: scale => {
      scale.ticks = years.map((_year, yearIndex) => ({ value: yearIndex }));
      const yearWidth = (scale.maxWidth - FIRST_YEAR_ROOM) / (years.length - 1);
      scale.min = -FIRST_YEAR_ROOM / yearWidth;
    },
    ticks: { maxRotation: 0, autoSkip: false, callback: value => years[value]?.year ?? "" },
  };
}

function isNarrowWindow() {
  return document.documentElement.clientWidth < NARROW_WINDOW_WIDTH;
}

// A country's dots, with where they're drawn, from its first year to its last. One past the
// chart's edge is on it, at y, and the line to it goes where it would really be, at lineY.
function countryPoints(chart, code) {
  const elements = chart.getDatasetMeta(0).data;
  const points = [];
  for (const [index, dot] of chart.data.datasets[0].data.entries()) {
    if (dot.code !== code) continue;
    const { x, y } = elements[index];
    // Where it's moving into place, as far as it's got (see moveIntoPlace).
    const lineY = dot.isPastEdge ? chart.scales.y.getPixelForValue(dot.lineGap ?? dot.gap) : y;
    points.push({ dot, element: elements[index], yearIndex: dot.yearIndex, x, y, lineY });
  }
  return points.sort((a, b) => a.yearIndex - b.yearIndex);
}

// Whether a country's line joins one of its points (see countryPoints) to the next: only
// in back-to-back years.
function isJoined(before, point) {
  return before !== undefined && before.yearIndex === point.yearIndex - 1;
}

function isToOrInSection(before, point) {
  return before.dot.isInTooFewSection || point.dot.isInTooFewSection;
}

// How high a country's line is, in pixels, at one of its points and at the next: where a
// dot past the edge would really be, off the plot, except to and from the section for too few
// deaths, which it goes to straight from the dot, as drawn.
function lineYs(before, point) {
  return isToOrInSection(before, point) ? [before.y, point.y] : [before.lineY, point.lineY];
}

// Strokes a line through a country's points (see countryPoints), joining only those in
// back-to-back years. To one past the plot's edge, it runs off the plot, fading out, so it
// looks like it goes on rather than stops. Between the section for too few deaths and the
// plot, while the plot's cut off, it fades out the same way, and as fast, on both sides of the
// break, down into the line under the section and up off the plot; zoomed out, with nothing
// cut off, it's as it is anywhere else, as it is along the section, and while zooming, in
// between (see $breakFading).
function strokeYearByYear(chart, points, color) {
  const { ctx } = chart;
  const plotArea = multiplesArea(chart);
  const inPlot = new Path2D();
  const offPlot = new Path2D();
  const unclipped = new Path2D();
  const acrossBreak = [];
  for (const [index, point] of points.entries()) {
    const before = points[index - 1];
    if (!isJoined(before, point)) {
      inPlot.moveTo(point.x, point.lineY);
    } else if (isToOrInSection(before, point)) {
      const isAlongSection = before.dot.isInTooFewSection && point.dot.isInTooFewSection;
      if (isAlongSection || chart.$breakFading === 0) {
        unclipped.moveTo(before.x, before.y);
        unclipped.lineTo(point.x, point.y);
      } else {
        acrossBreak.push(before.dot.isInTooFewSection ? [before, point] : [point, before]);
      }
      inPlot.moveTo(point.x, point.lineY);
    } else if (before.dot.isPastEdge || point.dot.isPastEdge) {
      offPlot.moveTo(before.x, before.lineY);
      offPlot.lineTo(point.x, point.lineY);
      inPlot.moveTo(point.x, point.lineY);
    } else {
      inPlot.lineTo(point.x, point.lineY);
    }
  }
  ctx.save();
  clipTo(ctx, chart, plotArea.top, plotArea.bottom);
  ctx.strokeStyle = color;
  ctx.stroke(inPlot);
  ctx.strokeStyle = fadingAtEdges(ctx, plotArea, color);
  ctx.stroke(offPlot);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = color;
  ctx.stroke(unclipped);
  ctx.restore();
  if (acrossBreak.length === 0) return;
  const breakY = chart.scales.y.getPixelForValue(chart.$tooFewSection.bottom);
  // How much is left of it at the break: none zoomed in, all of it zoomed out.
  const leftAtBreak = 1 - chart.$breakFading;
  const goneY = breakY - BREAK_CLEARANCE;
  for (const [inSection, other] of acrossBreak) {
    // Over as far as the section's dot is from where it's gone, so it's whole at the dot.
    const fade = Math.min(EDGE_FADE, goneY - inSection.y);
    const stops = [
      ...fadeStops(goneY - fade, goneY, 1, leftAtBreak),
      // One past the edge is in the break itself, so there's no plot side to it.
      ...(other.dot.isPastEdge ? [] : fadeStops(plotArea.top, plotArea.top + fade, leftAtBreak, 1)),
    ];
    ctx.save();
    ctx.strokeStyle = verticalGradient(ctx, inSection.y, other.y, color, stops);
    ctx.beginPath();
    ctx.moveTo(inSection.x, inSection.y);
    ctx.lineTo(other.x, other.y);
    ctx.stroke();
    ctx.restore();
  }
}

// A color, "#rrggbb" or "#rrggbbaa", at a fraction of its opacity.
function withOpacity(color, fraction) {
  const hex = color.trim();
  const opacity = hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1;
  const alpha = Math.round(opacity * fraction * 255).toString(16).padStart(2, "0");
  return `${hex.slice(0, 7)}${alpha}`;
}

function clipTo(ctx, chart, top, bottom) {
  ctx.beginPath();
  ctx.rect(0, top, chart.width, bottom - top);
  ctx.clip();
}

// Where the multiples are drawn, {top, bottom}, in pixels: the plot, up to just under the line
// under the section for too few deaths, if it has one (see BREAK_CLEARANCE).
function multiplesArea({ chartArea, scales, $tooFewSection }) {
  const top = $tooFewSection ? scales.y.getPixelForValue($tooFewSection.bottom) + BREAK_CLEARANCE : chartArea.top;
  return { top, bottom: chartArea.bottom };
}

// A color, "#rrggbb" or "#rrggbbaa", fading out toward the plot's top and bottom.
function fadingAtEdges(ctx, { top, bottom }, color) {
  return verticalGradient(ctx, top, bottom, color, [...fadeStops(top, top + EDGE_FADE, 0, 1), ...fadeStops(bottom - EDGE_FADE, bottom, 1, 0)]);
}

// A gradient from top to bottom through stops, [y, opacity], in order, of a color.
function verticalGradient(ctx, top, bottom, color, stops) {
  // Flat, as a line across the break is while the dots rise from the line, it has nothing
  // to fade along.
  if (bottom === top) return color;
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  for (const [stopY, opacity] of stops) {
    const offset = (stopY - top) / (bottom - top);
    gradient.addColorStop(Math.min(1, Math.max(0, offset)), withOpacity(color, opacity));
  }
  return gradient;
}

// The stops, [y, opacity], for a fade from one opacity at fromY to another at toY: eased in
// and out, so it doesn't start or end with a visible edge.
function fadeStops(fromY, toY, fromOpacity, toOpacity) {
  const stops = [];
  for (let step = 0; step <= FADE_STEPS; step++) {
    const part = step / FADE_STEPS;
    const eased = part * part * (3 - 2 * part);
    stops.push([fromY + (toY - fromY) * part, fromOpacity + (toOpacity - fromOpacity) * eased]);
  }
  return stops;
}

// A move of the pointer: where it is in the element it's over, and in the window.
function moveOf(event) {
  return { x: event.offsetX, y: event.offsetY, windowX: event.clientX, windowY: event.clientY, time: event.timeStamp };
}

// The moves over the last moment, oldest first, up to this one.
function withMove(recentMoves, move) {
  return [...recentMoves.filter(recent => move.time - recent.time <= SPEED_WINDOW_MS), move];
}

// Whether the pointer's moving slowly, from its moves over the last moment, oldest
// first. Not with only one, which says nothing of its speed. panel: the panel, if
// it could be heading there.
function isSlow(moves, panel) {
  const first = moves[0];
  const last = moves.at(-1);
  const elapsed = last.time - first.time;
  if (elapsed === 0) return false;
  const traveled = Math.hypot(last.windowX - first.windowX, last.windowY - first.windowY);
  // At least a fifth of the way it's gone is toward the panel, as when it comes in at a
  // slant, from the far end of the chart to the buttons on the right.
  const isTowardPanel = panel && distanceToElement(panel, first) - distanceToElement(panel, last) > traveled / 5;
  return traveled / elapsed < (isTowardPanel ? SLOW_SPEED_TOWARD_PANEL : SLOW_SPEED);
}

function distanceToElement(element, { windowX, windowY }) {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  return Math.hypot(Math.max(left - windowX, 0, windowX - right), Math.max(top - windowY, 0, windowY - bottom));
}

// The dot nearest a point on the chart, within reach, or null. One that's drawn counts as
// VISIBLE_DOT_HEAD_START closer, so pointing at it doesn't pick a gray line running by it.
function nearestDot(chart, x, y, reach) {
  const elements = chart.getDatasetMeta(0).data;
  let nearest = { dot: null, distance: Infinity };
  for (const [index, dot] of chart.data.datasets[0].data.entries()) {
    const distance = Math.hypot(x - elements[index].x, y - elements[index].y);
    if (distance > reach) continue;
    const comparedDistance = chart.$isPinned(dot.code) ? distance - VISIBLE_DOT_HEAD_START : distance;
    if (comparedDistance < nearest.distance) nearest = { dot, distance: comparedDistance };
  }
  return nearest.dot;
}

// The last dot of the country whose name, at the end of its line, is at a point on the
// chart, or null.
function dotByEndLabel(chart, { x, y }) {
  const label = chart.$endLabels.find(({ lines, x: left, y: middle }) => {
    const height = lines.length * END_LABEL_SPACING;
    return x >= left && Math.abs(y - middle) <= height / 2;
  });
  return label?.dot ?? null;
}

// A country's dot in the year nearest a point across the chart.
function dotNearestYear(chart, code, x) {
  const points = countryPoints(chart, code);
  return points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).dot;
}

// Of the given countries, the one nearest (by distanceTo, from its code), if
// within maxDistance, or null.
function nearestWithin(codes, distanceTo, maxDistance) {
  let nearest = { code: null, distance: maxDistance };
  for (const code of codes) {
    const distance = distanceTo(code);
    if (distance <= nearest.distance) nearest = { code, distance };
  }
  return nearest.code;
}

// How far a point on the chart is from a country's nearest dot or line.
function distanceToCountry(chart, code, x, y) {
  const points = countryPoints(chart, code);
  let nearest = Infinity;
  for (const [index, point] of points.entries()) {
    nearest = Math.min(nearest, Math.hypot(x - point.x, y - point.y));
    const before = points[index - 1];
    if (!isJoined(before, point)) continue;
    // From one year past the edge to another, along the edge, so the pointer can follow it.
    const isAlongEdge = before.dot.isPastEdge && point.dot.isPastEdge && before.y === point.y;
    const [beforeY, pointY] = isAlongEdge ? [before.y, point.y] : lineYs(before, point);
    const start = { x: before.x, y: beforeY };
    const end = { x: point.x, y: pointY };
    nearest = Math.min(nearest, distanceToSegment(x, y, start, end));
  }
  return nearest;
}

function distanceToSegment(x, y, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((x - start.x) * dx + (y - start.y) * dy) / lengthSquared));
  return Math.hypot(x - (start.x + along * dx), y - (start.y + along * dy));
}

// Nudges each dot sideways, as little as it can, off the dots already placed
// that it'd be drawn on top of: from the middle out, the first spot clear,
// alternating sides. With none clear near enough, it stays in the middle, over
// the others.
function spreadSideways(dots, minGapApart) {
  const placed = [];
  const sortedByGap = [...dots].sort((a, b) => a.y - b.y);
  for (const dot of sortedByGap) {
    const centerX = dot.x;
    for (let step = 1; ; step++) {
      const offset = step % 2 === 0 ? (step / 2) * NUDGE : -((step - 1) / 2) * NUDGE;
      if (Math.abs(offset) > MAX_NUDGED + NUDGE / 2) break;
      const isClear = placed.every(other => Math.abs(other.y - dot.y) >= minGapApart || Math.abs(other.x - (centerX + offset)) >= NUDGE * 0.99);
      if (isClear) {
        dot.x = centerX + offset;
        break;
      }
    }
    placed.push(dot);
  }
}
