// The page's setup for Chart.js, and canvas helpers that don't depend on the
// chart: the page's colors, as the CSS sets them, a y-axis that stays in view
// while the chart scrolls, the page's arrow, and faded edges for scrolling.
// Importing this also sets Chart.js's default font, text and grid colors.

const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name);
export const BACKGROUND = cssVar("--bg");
export const FOREGROUND = cssVar("--fg").trim();

// Israel's color, --focus in dashboard.css.
export const COLORS = { focus: cssVar("--focus").trim() };

// A short rise from the axis: shows the chart being built without the full
// second of the default.
export const ANIMATION = { duration: 500, easing: "easeOutCubic" };

// The page's font rather than Chart.js's Helvetica, so the ticks and labels on
// the canvas match the page's own text around them.
Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
Chart.defaults.color = cssVar("--muted");
// Grid lines and axes in the page's border color at half strength (hex alpha
// 80): seen but not noticed. Chart.js's default is a faint black, which all but
// disappears in dark mode.
Chart.defaults.borderColor = `${cssVar("--border").trim()}80`;

// The y-axis's width: everything left of the plot area, through the axis line.
export const axisWidth = chart => Math.ceil(chart.chartArea.left) + 1;

// A Chart.js plugin keeping the y-axis in view when the chart scrolls sideways.
// On every draw it copies the y-axis (its title, tick labels and line) onto
// `axisCanvas`, which sits beside the scrolling area, and shifts the chart left
// by as much so its own copy is cut off. It copies after the axes are drawn but
// before the dots, so the edges of dots at zero don't come along.
export function pinnedAxis(axisCanvas) {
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

// The page's arrow, drawn on a canvas in the color,
// centered at x, y and pointing at `angle` (radians, 0 pointing right).
export function drawArrow(ctx, x, y, angle, color, width) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // The icon's 12-by-10 box, scaled to width, centered.
  const scale = width / 12;
  ctx.scale(scale, scale);
  ctx.translate(-6, -5);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D("M1 5h10M7 1l4 4-4 4"));
  ctx.restore();
}

// Fades each edge of a chart that scrolls sideways while there's more of it beyond
// that edge, so dots and labels cut off there don't end abruptly.
export function fadeScrollEdges(scrollArea) {
  const atStart = scrollArea.scrollLeft <= 0;
  const atEnd = scrollArea.scrollLeft + scrollArea.clientWidth >= scrollArea.scrollWidth - 1;
  scrollArea.classList.toggle("fade-left", !atStart);
  scrollArea.classList.toggle("fade-right", !atEnd);
}
