// A country's multiple, how many times its share of the benchmark its share
// of coverage is, as the gaps by year (gaps-dots-chart.js) place it, label it,
// and work it out in the panel under the chart.

// How far a multiple is from the line, in the same steps either way: 2× is
// one step right of it and 1/2 one step left, 5× four steps right and 1/5
// four steps left.
export function distanceFromLine(multiple) {
  return multiple >= 1 ? multiple - 1 : -(1 / multiple - 1);
}

// A multiple, the same way either side of the line, "23×", as the side says
// which: 1/16 of its share is "16×" on the under-covered side.
const twoFigures = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 2 }).format;
export function multipleLabel(multiple) {
  return `${twoFigures(multiple >= 1 ? multiple : 1 / multiple)}×`;
}

// The panel's division: a country's multiple worked out from its two shares,
// the larger share over the smaller, so the result is the multiple the chart
// shows:
//
//   share of coverage    9.5%          composite score      4.3%
//                      ÷                                  ÷
//   composite score      4.9%          share of coverage    1.3%
//                      ──────                             ──────
//   over-covered*        1.9×          under-covered*       3.3×
//
// The shares to one decimal, or under 1%, to two figures, so a share like
// 0.0021% of conflict deaths doesn't read as 0.0%. With too little of the
// benchmark for a multiple to say anything, the result is N/A, and the note
// says why:
//
//   share of coverage           5.2%
//                             ÷
//   share of conflict deaths  0.0021%
//                             ──────
//   over-covered*               N/A
//   * Fewer than 25 conflict deaths
//
// benchmarkFigure: the country's own figure, as text, put after the
// benchmark's label: "share of population (9.4M)".
// roundingNote: the note under the result, in place of the usual one.
// noMultipleNote: in place of the result, why there's none, or null if there is one.
export function multipleEquation(
  { mentionsPercentage, benchmarkPercentage, multiple },
  benchmarkDisplaySettings,
  { benchmarkFigure = null, coverageLabel = "share of coverage", benchmarkLabel = benchmarkDisplaySettings.shortShare, roundingNote, noMultipleNote = null } = {},
) {
  if (benchmarkFigure !== null) benchmarkLabel += ` (${benchmarkFigure})`;
  const coverage = { number: shareForDivision(mentionsPercentage), label: coverageLabel };
  const benchmark = { number: shareForDivision(benchmarkPercentage), label: benchmarkLabel };
  if (noMultipleNote !== null) {
    return equationElements({
      top: coverage,
      bottom: benchmark,
      operator: "÷",
      result: { sign: "", number: "N/A", unit: null, label: "over-covered" },
      note: noMultipleNote,
    });
  }
  const isOver = multiple >= 1;
  return equationElements({
    top: isOver ? coverage : benchmark,
    bottom: isOver ? benchmark : coverage,
    operator: "÷",
    result: { sign: "", number: `${twoFigures(isOver ? multiple : 1 / multiple)}×`, unit: null, label: `${isOver ? "over" : "under"}-covered` },
    note: roundingNote,
  });
}

// A share as a number of percent for multipleEquation: 9.5, 0.0021,
// or 0 for none, as a country without conflict deaths has.
function shareForDivision(fraction) {
  const inPercent = fraction * 100;
  if (inPercent === 0) return "0";
  return inPercent >= 1 ? inPercent.toFixed(1) : inPercent.toPrecision(2);
}

// The two shares worked out down the page, large, each with what it is on its
// left, then the result under a rule, then a note that the numbers
// are rounded on their own, so the result may not follow from them exactly.
// top, bottom: {number, label}, each a share, in percent.
// result: {sign, number, unit, label}, the unit null for a result that isn't in
// percent, "10×" or "N/A". Its label gets the note's asterisk, if that has one.
// note: in place of the one on rounding, where the result needs another.
function equationElements({ top, bottom, operator, result, note = "* Calculated before rounding" }) {
  const equation = document.createElement("div");
  equation.className = "gap-equation";
  const addCell = (className, text) => {
    const cell = document.createElement("span");
    cell.className = className;
    cell.textContent = text;
    equation.append(cell);
    return cell;
  };
  for (const { number, label } of [top, bottom]) {
    addCell("label", label);
    // The "%" in a column of its own after the number, so the numbers' last
    // digits, and so their decimal points, line up.
    addCell("number", number);
    addCell("unit", "%");
  }
  // Between the two shares rather than beside the second, so it doesn't read
  // as that share's sign.
  addCell("operator", operator);
  addCell("rule", "");
  // The result's row is marked, so it alone is in the full text color. Its
  // sign is in the operator's column, so all three numbers' digits line up.
  addCell("label", note.startsWith("*") ? `${result.label}*` : result.label);
  addCell("sign result", result.sign);
  if (result.unit === null) {
    // Across both columns, ending where the shares' "%" do.
    addCell("number spans-unit result", result.number);
  } else {
    addCell("number result", result.number);
    addCell("unit result", result.unit);
  }

  const noteElement = document.createElement("div");
  noteElement.className = "rounding-note";
  noteElement.textContent = note;
  return [equation, noteElement];
}
