// The visitor's choices: which outlets, which benchmark to measure reality by,
// which countries have a color, and which countries combined automatically the
// visitor's shown apart. Read from and written to the query string.
// Nothing here touches the page.

// The outlets, benchmark and picked countries in the query string, falling back
// to all outlets, the default benchmark, and null for countries, which leaves
// the chart to give its own a color. Picked countries are a comma-separated
// list, "RUS,GBR", empty for none, without the focus, which always has a color.
// Countries shown apart are a list of groups, "RUS+UKR,KOR+PRK".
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
    shownApart: groupsIn(params.get("apart"), data),
  };
}

// The query string for the given choices: the reverse of `choicesFromUrl`, so
// a view has one URL whichever control led to it. Short, with only what isn't
// the default; just "?" for the defaults, so it still replaces the one before.
export function choicesQuery({ selectedOutlets, benchmark, pickedCountries, shownApart = [] }, data) {
  const params = [];
  if (benchmark !== data.default_benchmark) params.push(["by", benchmark]);
  const isEveryOutlet = selectedOutlets.length === Object.keys(data.outlets).length;
  if (!isEveryOutlet) params.push(...selectedOutlets.map(slug => ["outlet", slug]));
  if (pickedCountries !== null) params.push(["countries", pickedCountries.join(",")]);
  if (shownApart.length > 0) {
    const groupTexts = shownApart.map(members => members.join("+"));
    params.push(["apart", groupTexts.join(",")]);
  }
  // Commas and pluses as they are, so the lists read as lists.
  const query = `?${new URLSearchParams(params)}`;
  return query.replaceAll("%2C", ",").replaceAll("%2B", "+");
}

// The countries shown apart, with these ones too: ["RUS", "UKR"] added to
// [["KOR", "PRK"]] gives [["KOR", "PRK"], ["RUS", "UKR"]].
export function withShownApart(shownApart, members) {
  const sortedMembers = [...members].sort();
  const others = shownApart.filter(group => !isSameGroup(group, sortedMembers));
  return [...others, sortedMembers];
}

// The countries shown apart, without these ones, so they're combined again
// wherever they would be.
export function withoutShownApart(shownApart, members) {
  const sortedMembers = [...members].sort();
  return shownApart.filter(group => !isSameGroup(group, sortedMembers));
}

function isSameGroup(group, otherGroup) {
  return group.join("+") === otherGroup.join("+");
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

// The groups of known countries in an "apart" parameter, each sorted and only
// once, and only those of two or more. A "+" in the address can arrive as a
// space, so either one separates countries.
function groupsIn(parameter, data) {
  if (!parameter) return [];
  const groups = [];
  for (const groupText of parameter.split(",")) {
    const members = [];
    for (const code of groupText.split(/[+ ]/)) {
      const isKnown = code in data.names;
      if (isKnown && !members.includes(code)) members.push(code);
    }
    members.sort();
    if (members.length >= 2) groups.push(members);
  }
  return groups;
}
