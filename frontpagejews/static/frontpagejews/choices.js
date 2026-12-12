// The visitor's choices: which outlets, which benchmark to measure reality by,
// and which countries have a color. Read from and written to the query string.
// Nothing here touches the page.

// The outlets, benchmark and picked countries in the query string, falling back
// to all outlets, the default benchmark, and null for countries, which leaves
// the chart to give its own a color. Picked countries are a comma-separated
// list, "RUS,GBR", empty for none, without the focus, which always has a color.
export function choicesFromUrl(queryString, data) {
  const params = new URLSearchParams(queryString);
  const allOutlets = Object.keys(data.outlets);
  const outletsInUrl = params.getAll("outlet").filter(slug => allOutlets.includes(slug));
  const benchmark = params.get("by");
  const benchmarks = [...Object.keys(data.periods[0]?.benchmark_figures ?? {}), "composite"];
  return {
    selectedOutlets: outletsInUrl.length ? outletsInUrl : allOutlets,
    benchmark: benchmarks.includes(benchmark) ? benchmark : data.default_benchmark,
    pickedCountries: pickedCountriesIn(params.get("countries"), data),
  };
}

// The query string for the given choices: the reverse of `choicesFromUrl`, so
// a view has one URL whichever control led to it. Short, with only what isn't
// the default; just "?" for the defaults, so it still replaces the one before.
export function choicesQuery({ selectedOutlets, benchmark, pickedCountries }, data) {
  const params = [];
  if (benchmark !== data.default_benchmark) params.push(["by", benchmark]);
  const isEveryOutlet = selectedOutlets.length === Object.keys(data.outlets).length;
  if (!isEveryOutlet) params.push(...selectedOutlets.map(slug => ["outlet", slug]));
  if (pickedCountries !== null) params.push(["countries", pickedCountries.join(",")]);
  // Commas as they are, so the list reads as one.
  return `?${new URLSearchParams(params)}`.replaceAll("%2C", ",");
}

// The known countries in a "countries" parameter, each once, in order, or null
// without one.
function pickedCountriesIn(parameter, data) {
  if (parameter === null) return null;
  const pickedCountries = [];
  for (const code of parameter.split(",")) {
    const isKnown = code in data.names && code !== data.focus;
    if (isKnown && !pickedCountries.includes(code)) pickedCountries.push(code);
  }
  return pickedCountries;
}
