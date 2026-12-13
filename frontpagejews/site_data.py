"""Everything the dashboard needs, as JSON-ready dicts.

The site is static: `manage.py build_site` writes these out, and the page's
scripts do the rest in the browser, since which outlets to show is the
visitor's choice. The page shows each finished year and the last 12 months
(`LAST_12_MOS_DAYS` days), so each is a period here, with each outlet's mentions added
up over the days it has data for (see `has_data`).

`data.json` (`site_data`) has each period's mentions by country. It also has
the articles shared by countries the page might combine automatically (see
`default_combinable_codes`), so the page can count those articles once.
`country-sets.json` (`country_sets_data`) has the articles shared by every country
the chart can show, for the visitor to combine any of them. It's much bigger, so
the page only fetches it then.
"""

from datetime import UTC, datetime, timedelta
from itertools import combinations

from frontpagejews import benchmarks, gdelt
from frontpagejews.countries import CODES_TAKING_THE, country_name
from frontpagejews.news_coverage import (
    HOME_COUNTRIES,
    LAST_12_MOS_DAYS,
    OUTLETS,
    outlet_country_set_mentions,
)

FOCUS = "ISR"
# Israel, Gaza and the West Bank are shown as one, "Israel". GDELT files much of
# the coverage of Gaza and the West Bank under Israel (the words "Palestinian"
# and "Palestine", "Gaza, Israel", Hebron), so the line between them can't be
# drawn from its tags; counted as one unit, the misfilings cancel. The NYT and
# the World Bank have only Palestine, for the two, whose borders needn't match
# GDELT's.
# The sources' data keeps them apart; they're merged here.
# UCDP files deaths in all three under Israel already.
COUNTED_AS_ISRAEL = {"XGZ", "XWB", "PSE"}
# Worked out in the browser from the other benchmarks (withComposite in
# chart-data.js), so it has no figures here.
DEFAULT_BENCHMARK = "composite"
# Fewer from a GDELT outlet in a day, and the day is taken to be missing its
# articles (see `has_data`).
MIN_MENTIONS_PER_DAY = 10
# Two countries are combined in a year when at least this much of each one's
# coverage mentions the other. The same as MOST_OF_EACH in chart-data.js.
MOST_OF_EACH = 0.5
# The percentage of coverage or of a benchmark a country needs in a year to be
# on the chart. The same as MIN_PERCENTAGE in gaps-dots-chart.js.
MIN_PERCENTAGE = 0.02


def with_merged_israel_mentions(country_set_mentions):
    """Mentions per country set, with those of COUNTED_AS_ISRAEL counted as
    Israel: {"ISR,XGZ": 2, "PSE": 1} -> {"ISR": 3}."""
    merged = {}
    for country_set_key, mention_count in country_set_mentions.items():
        countries = set(country_set_key.split(","))
        if countries & COUNTED_AS_ISRAEL:
            countries = (countries - COUNTED_AS_ISRAEL) | {"ISR"}
        merged_key = gdelt.country_set_key(countries)
        merged[merged_key] = merged.get(merged_key, 0) + mention_count
    return merged


def with_merged_israel_figures(figures):
    """A benchmark's figures by ISO3, with those of COUNTED_AS_ISRAEL added
    to Israel's."""
    merged = dict(figures)
    for code in COUNTED_AS_ISRAEL:
        figure = merged.pop(code, None)
        if figure is not None and "ISR" in merged:
            merged["ISR"] += figure
    return merged


def load_country_set_mentions_by_outlet(days):
    """Each day's mentions per country set, per outlet, as the page reads them."""
    loaded_days = []
    for day in days:
        day_summary = gdelt.load_day(day)
        country_set_mentions_by_outlet = {}
        if day_summary is not None:
            for slug in OUTLETS:
                country_set_mentions_by_outlet[slug] = with_merged_israel_mentions(
                    outlet_country_set_mentions(day_summary, slug)
                )
        loaded_days.append(
            {"date": day.isoformat(), "country_set_mentions_by_outlet": country_set_mentions_by_outlet}
        )
    return loaded_days


def cached_past_years():
    """The years with cached days, as "YYYY", oldest first. Not this year, which
    isn't over: the last 12 months show it, and its benchmarks, last year's
    population and GDP and the latest conflict deaths, wouldn't match its days."""
    this_year = f"{datetime.now(UTC):%Y}"
    all_cached_years = {f"{day:%Y}" for day in gdelt.cached_days()}
    return sorted(year for year in all_cached_years if year < this_year)


def periods():
    """Each period the page shows: every finished year, "YYYY", then the last 12
    months, as `None`. Each with its first and last day, its benchmarks' figures,
    and each outlet's mentions per country set, added up over the days it has
    data for, without the outlets' home countries (see `period_country_set_mentions`).
    None with nothing cached."""
    cached_days = gdelt.cached_days()
    if not cached_days:
        return []
    shown_periods = []
    for year in cached_past_years():
        year_days = [day for day in cached_days if f"{day:%Y}" == year]
        shown_periods.append(period(year, year_days, year_benchmark_figures(year)))
    latest_figures = {
        benchmark: with_merged_israel_figures(benchmarks.load_figures(benchmark))
        for benchmark in benchmarks.BENCHMARKS
    }
    shown_periods.append(period(None, last_12_months_days(cached_days), latest_figures))
    return shown_periods


def last_12_months_days(cached_days):
    """The cached days within `LAST_12_MOS_DAYS` of the latest one."""
    first_day = cached_days[-1] - timedelta(days=LAST_12_MOS_DAYS - 1)
    return [day for day in cached_days if day >= first_day]


def period(year, days, benchmark_figures):
    return {
        "year": year,
        "first_date": days[0].isoformat(),
        "last_date": days[-1].isoformat(),
        # Read from every day again, so only for the last 12 months, which the
        # page dates its data by.
        "last_fetched": gdelt.last_fetched(days) if year is None else None,
        "benchmark_figures": {
            benchmark: {code: figure for code, figure in figures.items() if code not in HOME_COUNTRIES}
            for benchmark, figures in benchmark_figures.items()
        },
        "country_set_mentions_by_outlet": period_country_set_mentions(
            load_country_set_mentions_by_outlet(days)
        ),
    }


def year_benchmark_figures(year):
    """The benchmarks' figures for a year, "YYYY": population and GDP for the
    year, and the conflict deaths over its 12 months (or UCDP's latest 12, for a
    year it doesn't have to the end yet)."""
    population_history = benchmarks.load_history("population")
    population_year = benchmarks.world_bank_year_for(population_history, year)
    gdp_history = benchmarks.load_history("gdp")
    gdp_year = benchmarks.world_bank_year_for(gdp_history, year)
    deaths_history = benchmarks.load_history("conflict_deaths")
    deaths_months = benchmarks.conflict_deaths_months_for(deaths_history, f"{year}-12")
    return {
        "population": with_merged_israel_figures(population_history[population_year]),
        "gdp": with_merged_israel_figures(gdp_history[gdp_year]),
        "conflict_deaths": with_merged_israel_figures(
            benchmarks.conflict_deaths_over(deaths_history, deaths_months)
        ),
    }


def period_country_set_mentions(days):
    """Each outlet's mentions per country set, added up over the days it has
    data for (see `has_data`), with the outlets' home countries taken out of
    each set: an article about Israel and the US then counts as one about
    Israel alone, and one about the US alone no longer counts. Most of the
    home countries' mentions are home news, a different thing from foreign
    coverage. An outlet without data on any day is left out."""
    country_set_mentions_by_outlet = {}
    for day in days:
        for slug, country_set_mentions in day["country_set_mentions_by_outlet"].items():
            foreign_mentions = without_home_countries(country_set_mentions)
            if not has_data(foreign_mentions):
                continue
            period_mentions = country_set_mentions_by_outlet.setdefault(slug, {})
            for country_set_key, mention_count in foreign_mentions.items():
                period_mentions[country_set_key] = (
                    period_mentions.get(country_set_key, 0) + mention_count
                )
    return country_set_mentions_by_outlet


def without_home_countries(country_set_mentions):
    """Mentions per country set, with the outlets' home countries taken out of
    each set: {"ISR,USA": 2, "USA": 1} -> {"ISR": 2}."""
    kept = {}
    for country_set_key, mention_count in country_set_mentions.items():
        kept_countries = set(country_set_key.split(",")) - HOME_COUNTRIES
        if not kept_countries:
            continue
        kept_key = gdelt.country_set_key(kept_countries)
        kept[kept_key] = kept.get(kept_key, 0) + mention_count
    return kept


def mentions_by_country(country_set_mentions):
    """Mentions per country set as mentions per country: an article mentions
    each country in its set once. {"ISR,IRN": 2, "ISR": 1} -> {"IRN": 2, "ISR": 3}."""
    mentions = {}
    for country_set_key, mention_count in country_set_mentions.items():
        for code in country_set_key.split(","):
            mentions[code] = mentions.get(code, 0) + mention_count
    return mentions


def site_data(shown_periods):
    """The page's data.json: the outlets, the countries' names and which of them
    take "the", and each period (see `periods`) with each outlet's mentions per
    country. Without the outlets' home countries, in the names and figures too."""
    figures_by_benchmark = [
        figures
        for shown_period in shown_periods
        for figures in shown_period["benchmark_figures"].values()
    ]
    mentioned_country_codes = set()
    page_periods = []
    chartable_country_codes = chartable_codes(shown_periods)
    for shown_period in shown_periods:
        mentions_by_outlet = {
            slug: mentions_by_country(country_set_mentions)
            for slug, country_set_mentions in shown_period["country_set_mentions_by_outlet"].items()
        }
        for mentions in mentions_by_outlet.values():
            mentioned_country_codes.update(mentions)
        country_set_mentions_by_outlet = shown_period["country_set_mentions_by_outlet"]
        # Only the countries the chart might show and might combine automatically.
        combinable_codes = (
            default_combinable_codes(country_set_mentions_by_outlet) & chartable_country_codes
        )
        page_periods.append(
            {
                "year": shown_period["year"],
                "first_date": shown_period["first_date"],
                "last_date": shown_period["last_date"],
                "benchmark_figures": shown_period["benchmark_figures"],
                "mentions_by_outlet": mentions_by_outlet,
                "shared_mentions_by_outlet": shared_country_set_mentions_by_outlet(
                    country_set_mentions_by_outlet, combinable_codes
                ),
            }
        )
    benchmarked_country_codes = {code for figures in figures_by_benchmark for code in figures}
    last_fetched = shown_periods[-1]["last_fetched"] if shown_periods else None
    named_codes = sorted((mentioned_country_codes | benchmarked_country_codes) - HOME_COUNTRIES)
    return {
        "focus": FOCUS,
        "default_benchmark": DEFAULT_BENCHMARK,
        "outlets": {slug: outlet.name for slug, outlet in OUTLETS.items()},
        "names": {code: country_name(code) for code in named_codes},
        "codes_taking_the": [code for code in named_codes if code in CODES_TAKING_THE],
        "periods": page_periods,
        # For "Data updated 2 hours ago", worked out in the browser.
        "last_fetched": last_fetched.isoformat(timespec="seconds") if last_fetched else None,
    }


def country_sets_data(shown_periods):
    """The page's country-sets.json: for each period, in data.json's order, the
    articles shared by the countries the chart can show (see `chartable_codes`),
    so the page can count those articles once when the visitor combines any of them.
    """
    chartable_country_codes = chartable_codes(shown_periods)
    page_periods = []
    for shown_period in shown_periods:
        country_set_mentions_by_outlet = shown_period["country_set_mentions_by_outlet"]
        shared_mentions = shared_country_set_mentions_by_outlet(
            country_set_mentions_by_outlet, chartable_country_codes
        )
        page_periods.append({"year": shown_period["year"], "shared_mentions_by_outlet": shared_mentions})
    return {"periods": page_periods}


def shared_country_set_mentions_by_outlet(country_set_mentions_by_outlet, combinable_codes):
    """For each outlet, articles mentioning two or more combinable countries, by
    the whole set of them they mention (other countries dropped). With {"RUS", "UKR"}:

        {"DEU,RUS,UKR": 2, "RUS,UKR": 1, "RUS": 4} -> {"RUS,UKR": 3}

    Whole sets, so the page can count an article once even when it mentions three
    combined countries (see withCombinedMentions in chart-data.js).
    """
    shared_by_outlet = {}
    for slug, country_set_mentions in country_set_mentions_by_outlet.items():
        outlet_shared_mentions = {}
        for country_set_key, mention_count in country_set_mentions.items():
            combinable_mentioned = set(country_set_key.split(",")) & combinable_codes
            if len(combinable_mentioned) < 2:
                continue
            shared_key = gdelt.country_set_key(combinable_mentioned)
            outlet_shared_mentions[shared_key] = (
                outlet_shared_mentions.get(shared_key, 0) + mention_count
            )
        shared_by_outlet[slug] = outlet_shared_mentions
    return shared_by_outlet


def default_combinable_codes(country_set_mentions_by_outlet):
    """The countries the page might combine automatically, whichever outlets
    the visitor picks, so data.json only needs their shared articles. A pair
    is kept if each one passes MOST_OF_EACH at some outlet: a mix of outlets
    can't beat the best single one. Countries the visitor combines come from
    country-sets.json instead.
    """
    # (country, other_country) pairs where, at some outlet, most of the country's
    # coverage mentions the other country.
    mostly_covered_with = set()
    for country_set_mentions in country_set_mentions_by_outlet.values():
        mentions = mentions_by_country(country_set_mentions)
        shared_mentions_by_pair = mentions_by_country_pair(country_set_mentions)
        for (country, other_country), shared_count in shared_mentions_by_pair.items():
            if shared_count >= MOST_OF_EACH * mentions[country]:
                mostly_covered_with.add((country, other_country))
            if shared_count >= MOST_OF_EACH * mentions[other_country]:
                mostly_covered_with.add((other_country, country))

    combinable_codes = set()
    for country, other_country in mostly_covered_with:
        if (other_country, country) in mostly_covered_with:
            combinable_codes.add(country)
            combinable_codes.add(other_country)
    return combinable_codes


def mentions_by_country_pair(country_set_mentions):
    """Articles by each pair of countries they mention, for testing pairs against
    MOST_OF_EACH. An article mentioning three countries counts for each of its
    three pairs:

        {"BLR,RUS,UKR": 2} -> {("BLR", "RUS"): 2, ("BLR", "UKR"): 2, ("RUS", "UKR"): 2}
    """
    pair_mentions = {}
    for country_set_key, mention_count in country_set_mentions.items():
        country_codes = sorted(country_set_key.split(","))
        for pair in combinations(country_codes, 2):
            pair_mentions[pair] = pair_mentions.get(pair, 0) + mention_count
    return pair_mentions


def chartable_codes(shown_periods):
    """Every country the chart might show, whichever outlets and benchmark the
    visitor picks: those with at least MIN_PERCENTAGE of some outlet's coverage,
    or of some benchmark, in some period.

    That's enough because the chart averages outlets, and the composite averages
    benchmarks, and an average is never more than its largest part.
    """
    chartable = {FOCUS}
    for shown_period in shown_periods:
        for country_set_mentions in shown_period["country_set_mentions_by_outlet"].values():
            mentions = mentions_by_country(country_set_mentions)
            chartable.update(codes_with_min_percentage(mentions))
        for figures in shown_period["benchmark_figures"].values():
            chartable.update(codes_with_min_percentage(figures))
    return chartable


def codes_with_min_percentage(counts_by_country):
    """The countries with at least MIN_PERCENTAGE of the total."""
    total = sum(counts_by_country.values())
    if total == 0:
        return set()
    return {code for code, count in counts_by_country.items() if count / total >= MIN_PERCENTAGE}


def has_data(country_set_mentions):
    """Whether an outlet's mentions on a day are data to go by. GDELT doesn't say
    when it's missing an outlet's articles, so an outlet with fewer than
    MIN_MENTIONS_PER_DAY mentions of countries is taken to be missing them:
    GDELT's outages, the NY Post's 2020-23 gap."""
    mention_count = sum(
        mention_count * len(country_set_key.split(","))
        for country_set_key, mention_count in country_set_mentions.items()
    )
    return mention_count >= MIN_MENTIONS_PER_DAY
