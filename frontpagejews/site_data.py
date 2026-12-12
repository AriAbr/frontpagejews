"""Everything the dashboard needs, as JSON-ready dicts.

The site is static: `manage.py build_site` writes these out, and the page's
scripts do the rest in the browser, since which outlets to show is the
visitor's choice. The page shows each finished year and the last 12 months
(`LAST_12_MOS_DAYS` days), so each is a period here, with each outlet's mentions added
up over the days it has data for (see `has_data`).

`data.json` (`site_data`) has each period's mentions by country.
"""

from datetime import UTC, datetime, timedelta

from frontpagejews import benchmarks, gdelt, nyt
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
# drawn from its tags; counted as one unit, the misfilings cancel. The World Bank
# has one figure for the two, Palestine's, whose borders needn't match GDELT's.
# The sources' data keeps them apart; they're merged here.
# UCDP files deaths in all three under Israel already.
MERGED_INTO_FOCUS_MENTIONS = {"XGZ", "XWB"}
MERGED_INTO_FOCUS_FIGURES = {"PSE"}
# Worked out in the browser from the other benchmarks (withComposite in
# chart-data.js), so it has no figures here.
DEFAULT_BENCHMARK = "composite"
# Fewer from a GDELT outlet in a day, and the day is taken to be missing its
# articles (see `has_data`).
MIN_MENTIONS_PER_DAY = 10


def with_mentions_merged_into_focus(country_set_mentions):
    """Mentions per country set, with Gaza and the West Bank counted as the
    focus, Israel: {"ISR,XGZ": 2, "XGZ": 1} -> {"ISR": 3}."""
    merged = {}
    for country_set_key, mention_count in country_set_mentions.items():
        countries = set(country_set_key.split(","))
        if countries & MERGED_INTO_FOCUS_MENTIONS:
            countries = (countries - MERGED_INTO_FOCUS_MENTIONS) | {FOCUS}
        merged_key = gdelt.country_set_key(countries)
        merged[merged_key] = merged.get(merged_key, 0) + mention_count
    return merged


def with_figures_merged_into_focus(figures):
    """A benchmark's figures by ISO3, with Palestine's added to Israel's."""
    merged = dict(figures)
    for code in MERGED_INTO_FOCUS_FIGURES:
        figure = merged.pop(code, None)
        if figure is not None and FOCUS in merged:
            merged[FOCUS] += figure
    return merged


def load_country_set_mentions_by_outlet(days):
    """Each day's mentions per country set, per outlet, as the page reads them.

    The NYT is left out of a day it has no complete count for (not fetched
    yet, or more articles than Search could read), so the page knows it has
    no data that day, rather than none of its articles naming a country.
    """
    loaded_days = []
    for day in days:
        day_summaries_by_source = {"gdelt": gdelt.load_day(day), "nyt": load_complete_nyt_day(day)}
        country_set_mentions_by_outlet = {}
        for slug, outlet in OUTLETS.items():
            day_summary = day_summaries_by_source[outlet.source]
            if day_summary is None:
                continue
            country_set_mentions_by_outlet[slug] = with_mentions_merged_into_focus(
                outlet_country_set_mentions(day_summary, slug)
            )
        loaded_days.append(
            {"date": day.isoformat(), "country_set_mentions_by_outlet": country_set_mentions_by_outlet}
        )
    return loaded_days


def load_complete_nyt_day(day):
    """The NYT's cached summary for a day, or None if it has none or it's incomplete."""
    day_summary = nyt.load_day(day)
    if day_summary is None or nyt.is_incomplete(day_summary):
        return None
    return day_summary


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
        benchmark: with_figures_merged_into_focus(benchmarks.load_figures(benchmark))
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
        "population": with_figures_merged_into_focus(population_history[population_year]),
        "gdp": with_figures_merged_into_focus(gdp_history[gdp_year]),
        "conflict_deaths": with_figures_merged_into_focus(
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
            if not has_data(foreign_mentions, OUTLETS[slug].source):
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
    for shown_period in shown_periods:
        mentions_by_outlet = {
            slug: mentions_by_country(country_set_mentions)
            for slug, country_set_mentions in shown_period["country_set_mentions_by_outlet"].items()
        }
        for mentions in mentions_by_outlet.values():
            mentioned_country_codes.update(mentions)
        page_periods.append(
            {
                "year": shown_period["year"],
                "first_date": shown_period["first_date"],
                "last_date": shown_period["last_date"],
                "benchmark_figures": shown_period["benchmark_figures"],
                "mentions_by_outlet": mentions_by_outlet,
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


def has_data(country_set_mentions, source):
    """Whether an outlet's mentions on a day are data to go by. GDELT doesn't say
    when it's missing an outlet's articles, so a GDELT outlet with fewer than
    MIN_MENTIONS_PER_DAY mentions of countries is taken to be missing them:
    GDELT's outages, the NY Post's 2020-23 gap. The NYT's days are complete or
    left out (see `load_country_set_mentions_by_outlet`), so the mentions it has
    are all there were, however few."""
    mention_count = sum(
        mention_count * len(country_set_key.split(","))
        for country_set_key, mention_count in country_set_mentions.items()
    )
    if source == "gdelt":
        return mention_count >= MIN_MENTIONS_PER_DAY
    return mention_count > 0
