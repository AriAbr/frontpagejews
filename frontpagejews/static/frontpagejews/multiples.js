// A country's multiple, how many times its share of the benchmark its share
// of coverage is, as the gaps by year (gaps-dots-chart.js) place it and label it.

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
