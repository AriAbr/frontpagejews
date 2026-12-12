// The visitor's choices: which outlets, and which benchmark to measure reality
// by. Read from and written to the query string. Nothing here touches the page.

// The outlets and benchmark in the query string, falling back to all outlets
// and the default benchmark.
export function choicesFromUrl(queryString, data) {
  const params = new URLSearchParams(queryString);
  const allOutlets = Object.keys(data.outlets);
  const outletsInUrl = params.getAll("outlet").filter(slug => allOutlets.includes(slug));
  const benchmark = params.get("by");
  const benchmarks = [...Object.keys(data.periods[0]?.benchmark_figures ?? {}), "composite"];
  return {
    selectedOutlets: outletsInUrl.length ? outletsInUrl : allOutlets,
    benchmark: benchmarks.includes(benchmark) ? benchmark : data.default_benchmark,
  };
}

// The query string for the given choices: the reverse of `choicesFromUrl`. In
// the same order as the outlet form submits them, so a view has one URL
// whichever control led to it.
export function choicesQuery({ selectedOutlets, benchmark }) {
  const params = [["by", benchmark], ...selectedOutlets.map(slug => ["outlet", slug])];
  return `?${new URLSearchParams(params)}`;
}
