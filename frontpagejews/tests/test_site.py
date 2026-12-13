import io
import json
from datetime import UTC, date, datetime

import pytest
from django.core.management import call_command

from frontpagejews import benchmarks, gdelt, site_data, views


def cache_day(day, country_sets_by_domain, fetched_at=None):
    """Cache one day's GDELT summary, e.g. {"abcnews.go.com": {"ISR": 3, "ISR,USA": 1}},
    fetched at `fetched_at`, e.g. "2026-09-23T01:35:00+00:00"."""
    domains = {
        domain: {"articles": sum(country_set_counts.values()), "country_sets": country_set_counts}
        for domain, country_set_counts in country_sets_by_domain.items()
    }
    summary = {"date": day, "domains": domains}
    if fetched_at:
        summary["fetched_at"] = fetched_at
    path = gdelt.cache_path(date.fromisoformat(day))
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(summary))


def cache_history(benchmark, history):
    benchmarks.cache_path(benchmark).write_text(json.dumps(history))


def cache_figures(benchmark, **figures):
    """Cache a population or GDP history of one year, with these figures."""
    benchmarks.cache_path(benchmark).write_text(json.dumps({"2025": figures}))


@pytest.fixture(autouse=True)
def _october_2026(mocker):
    """Today, for which years are over: 2026 isn't, so its days are only in the
    last 12 months."""
    mocker.patch.object(site_data, "datetime", wraps=datetime)
    site_data.datetime.now.return_value = datetime(2026, 10, 20, tzinfo=UTC)


def cache_empty_histories(*years):
    """Benchmark histories with no figures for the years, so their periods can be built."""
    cache_history("population", {year: {} for year in years})
    cache_history("gdp", {year: {} for year in years})
    cache_history("conflict_deaths", {"countries": [], "months": {f"{year}-12": {} for year in years}})


def page_data():
    """data.json, as the page gets it."""
    return site_data.site_data(site_data.periods())


def last_12_months_mentions():
    """Each outlet's mentions per country over the last 12 months."""
    return page_data()["periods"][-1]["mentions_by_outlet"]


def describe_site_data():
    """Tests for the data.json the page works from"""

    def test_adds_up_each_outlets_mentions_per_country_over_its_days():
        """ABC's two domains count as one outlet, and an article counts once for each country in it"""
        cache_day("2026-09-21", {"abcnews.go.com": {"ISR": 10}, "foxnews.com": {"CHN": 10}})
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 2}, "abcnews.com": {"ISR": 7, "CHN,ISR": 1}})

        mentions_by_outlet = last_12_months_mentions()

        assert mentions_by_outlet["abc"] == {"ISR": 20, "CHN": 1}
        assert mentions_by_outlet["fox"] == {"CHN": 10}
        assert "npr" not in mentions_by_outlet

    def test_leaves_out_a_gdelt_outlets_days_with_too_few_mentions():
        """GDELT doesn't say when it's missing an outlet's articles"""
        cache_day("2026-09-21", {"abcnews.go.com": {"ISR": 10}})
        cache_day("2026-09-22", {"abcnews.go.com": {"CHN": 9}})

        assert last_12_months_mentions()["abc"] == {"ISR": 10}

    def test_takes_the_home_countries_out_of_each_article():
        """An article about Israel and the US counts as one about Israel"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR,USA": 10, "USA": 5, "CHN": 1}})

        assert last_12_months_mentions()["abc"] == {"ISR": 10, "CHN": 1}

    def test_counts_a_day_by_its_mentions_of_foreign_countries():
        cache_day("2026-09-22", {"abcnews.go.com": {"USA": 20, "ISR": 3}})

        assert "abc" not in last_12_months_mentions()

    def test_counts_gaza_and_the_west_bank_as_israel():
        """An article about two or all three counts once"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR,XGZ": 3, "XGZ,XWB": 3, "CHN,XWB": 3, "ISR": 3}})

        assert last_12_months_mentions()["abc"] == {"ISR": 12, "CHN": 3}

    def test_adds_palestines_figures_to_israels():
        """The World Bank's Palestine covers Gaza and the West Bank"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 10}})
        cache_figures("population", ISR=10, PSE=5, CHN=90)

        assert page_data()["periods"][-1]["benchmark_figures"]["population"] == {"ISR": 15, "CHN": 90}

    def test_leaves_the_home_countries_out_of_the_figures():
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 10}})
        cache_figures("population", ISR=10, USA=340)

        assert page_data()["periods"][-1]["benchmark_figures"]["population"] == {"ISR": 10}

    def test_includes_each_benchmarks_figures():
        """A benchmark not fetched yet is there but empty"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 10}})
        cache_figures("population", ISR=10, CHN=90)

        assert page_data()["periods"][-1]["benchmark_figures"] == {
            "population": {"ISR": 10, "CHN": 90},
            "gdp": {},
            "conflict_deaths": {},
        }

    def test_gives_the_last_12_months_the_365_days_up_to_the_latest():
        cache_empty_histories("2025")
        cache_day("2025-09-22", {"abcnews.go.com": {"CHN": 10}})
        cache_day("2025-09-23", {"abcnews.go.com": {"ISR": 10}})
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 10}})

        last_12_months = page_data()["periods"][-1]

        assert (last_12_months["first_date"], last_12_months["last_date"]) == (
            "2025-09-23",
            "2026-09-22",
        )
        assert last_12_months["mentions_by_outlet"]["abc"] == {"ISR": 20}

    def test_gives_each_finished_year_then_the_last_12_months():
        """This year isn't over; the last 12 months cover it"""
        cache_empty_histories("2024", "2025")
        cache_day("2024-03-31", {"abcnews.go.com": {"ISR": 10}})
        cache_day("2025-12-31", {"abcnews.go.com": {"CHN": 10}})
        cache_day("2026-01-01", {"abcnews.go.com": {"ISR": 10}})

        periods = page_data()["periods"]

        assert [(period["year"], period["first_date"], period["last_date"]) for period in periods] == [
            ("2024", "2024-03-31", "2024-03-31"),
            ("2025", "2025-12-31", "2025-12-31"),
            (None, "2025-12-31", "2026-01-01"),
        ]
        assert periods[1]["mentions_by_outlet"]["abc"] == {"CHN": 10}

    def test_has_no_periods_with_nothing_cached():
        assert page_data()["periods"] == []

    def test_gives_the_articles_shared_by_countries_mostly_covered_together():
        """Most of Russia's coverage mentions Ukraine, and most of Ukraine's mentions
        Russia, but not China's"""
        cache_day(
            "2026-09-22", {"abcnews.go.com": {"RUS,UKR": 30, "CHN,RUS,UKR": 2, "RUS": 10, "CHN": 50}}
        )

        shared = page_data()["periods"][-1]["shared_mentions_by_outlet"]

        assert shared["abc"] == {"RUS,UKR": 32}

    def test_leaves_out_countries_only_one_of_which_is_mostly_covered_with_the_other():
        """Most of Lebanon's coverage mentions Israel, but not the other way round"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR,LBN": 9, "LBN": 1, "ISR": 90}})

        assert page_data()["periods"][-1]["shared_mentions_by_outlet"]["abc"] == {}

    def test_takes_countries_mostly_covered_together_at_any_one_outlet():
        """Whichever outlets are chosen, the page can combine them"""
        cache_day(
            "2026-09-22",
            {"abcnews.go.com": {"RUS,UKR": 10, "CHN": 10}, "foxnews.com": {"RUS": 10, "UKR": 10}},
        )

        shared = page_data()["periods"][-1]["shared_mentions_by_outlet"]

        assert shared["abc"] == {"RUS,UKR": 10}
        assert shared["fox"] == {}

    def test_names_every_country_mentioned_or_with_a_benchmark_figure_but_the_home_countries():
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR,UKR": 10, "USA": 1}})
        cache_figures("population", CHN=90, USA=340)

        assert page_data()["names"] == {"CHN": "China", "ISR": "Israel", "UKR": "Ukraine"}

    def test_gives_the_named_countries_whose_names_take_the():
        cache_day("2026-09-22", {"abcnews.go.com": {"GBR": 10, "PHL": 5, "UKR": 5}})

        assert page_data()["codes_taking_the"] == ["GBR", "PHL"]

    def test_gives_when_a_day_was_last_fetched():
        """The latest fetch of any day, not the latest day's fetch: an older day
        is fetched again with --refresh"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}}, fetched_at="2026-10-01T09:00:00+00:00")
        cache_day("2026-09-23", {"abcnews.go.com": {"ISR": 1}}, fetched_at="2026-09-24T01:35:00+00:00")

        assert page_data()["last_fetched"] == "2026-10-01T09:00:00+00:00"

    def test_gives_no_fetch_time_for_days_that_do_not_record_one():
        """Days fetched before fetch times were recorded"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}})

        assert page_data()["last_fetched"] is None

    def test_gives_no_fetch_time_with_nothing_cached():
        assert page_data()["last_fetched"] is None


def describe_country_sets_data():
    """Tests for the country-sets.json the page fetches to combine countries"""

    def test_gives_the_articles_shared_by_every_country_on_the_chart():
        cache_day(
            "2026-09-22", {"abcnews.go.com": {"CHN,RUS": 5, "CHN,RUS,UKR": 1, "CHN": 50, "RUS": 44}}
        )

        country_sets = site_data.country_sets_data(site_data.periods())

        assert country_sets["periods"][-1]["shared_mentions_by_outlet"]["abc"] == {"CHN,RUS": 6}

    def test_leaves_out_countries_too_small_for_the_chart():
        """Ukraine has under 2% of coverage, and no benchmark figures"""
        cache_day("2026-09-22", {"abcnews.go.com": {"CHN,UKR": 1, "CHN": 99}})

        country_sets = site_data.country_sets_data(site_data.periods())

        assert country_sets["periods"][-1]["shared_mentions_by_outlet"]["abc"] == {}


def describe_year_benchmark_figures():
    """Tests for the figures of each finished year"""

    def test_sum_the_conflict_deaths_over_the_years_12_months():
        """December 2023 and January 2025 are either side of 2024, so they're left out"""
        months = {month: {} for month in benchmarks.ucdp.months_between("2023-01", "2025-06")}
        months["2023-12"] = {"ISR": 100}
        months["2024-01"] = {"ISR": 7}
        months["2024-12"] = {"ISR": 2}
        months["2025-01"] = {"ISR": 1000}
        cache_history("population", {"2024": {}})
        cache_history("gdp", {"2024": {}})
        cache_history("conflict_deaths", {"countries": ["ISR", "UKR"], "months": months})

        figures = site_data.year_benchmark_figures("2024")

        assert figures["conflict_deaths"] == {"ISR": 9, "UKR": 0}

    def test_sum_ucdps_latest_12_months_for_a_year_it_has_not_reached_the_end_of():
        """Last year, when UCDP has only up to August of it"""
        months = {month: {} for month in benchmarks.ucdp.months_between("2025-01", "2026-08")}
        months["2025-08"] = {"ISR": 100}
        months["2025-09"] = {"ISR": 7}
        months["2026-08"] = {"ISR": 2}
        cache_history("population", {"2026": {}})
        cache_history("gdp", {"2026": {}})
        cache_history("conflict_deaths", {"countries": ["ISR"], "months": months})

        figures = site_data.year_benchmark_figures("2026")

        assert figures["conflict_deaths"] == {"ISR": 9}

    def test_are_the_population_and_gdp_of_the_year():
        cache_history("population", {"2024": {"ISR": 9}, "2025": {"ISR": 10}})
        cache_history("gdp", {"2024": {"ISR": 500}, "2025": {"ISR": 520}})
        cache_history("conflict_deaths", {"countries": [], "months": {"2024-12": {}}})

        figures = site_data.year_benchmark_figures("2024")

        assert figures["population"] == {"ISR": 9}
        assert figures["gdp"] == {"ISR": 500}

    def test_are_the_newest_population_and_gdp_for_a_year_the_world_bank_has_none_for():
        """It publishes a year's figures the summer after"""
        cache_history("population", {"2024": {"ISR": 9}, "2025": {"ISR": 10}})
        cache_history("gdp", {"2024": {"ISR": 500}})
        cache_history("conflict_deaths", {"countries": [], "months": {"2026-03": {}}})

        figures = site_data.year_benchmark_figures("2026")

        assert figures["population"] == {"ISR": 10}
        assert figures["gdp"] == {"ISR": 500}


def describe_dashboard():
    """Tests for the page as Django serves it locally"""

    def test_renders_the_outlet_checkboxes(client):
        response = client.get("/")

        assert response.status_code == 200
        assert b'value="fox"' in response.content
        assert b"Fox News" in response.content

    def test_shows_the_claude_prompt_to_copy(client):
        content = client.get("/").content.decode()

        assert f'id="claude-prompt">{views.CLAUDE_PROMPT}</p>' in content.replace("&#x27;", "'")

    def test_includes_google_analytics_when_configured(client, settings):
        settings.GA_MEASUREMENT_ID = "G-TEST123"

        assert b"googletagmanager.com/gtag/js?id=G-TEST123" in client.get("/").content

    def test_leaves_out_google_analytics_by_default(client, settings):
        settings.GA_MEASUREMENT_ID = ""

        assert b"googletagmanager" not in client.get("/").content

    def test_serves_the_data(client):
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 10}})

        response = client.get("/data.json")

        assert response.json()["periods"][0]["mentions_by_outlet"]["abc"] == {"ISR": 10}

    def test_serves_the_country_sets(client):
        cache_day("2026-09-22", {"abcnews.go.com": {"CHN,ISR": 10}})

        response = client.get("/country-sets.json")

        assert response.json()["periods"][0]["shared_mentions_by_outlet"]["abc"] == {"CHN,ISR": 10}


def describe_build_site():
    """Tests for writing the site out as static files"""

    def test_writes_the_page_the_data_and_the_scripts(tmp_path):
        cache_empty_histories("2025")
        cache_day("2025-09-22", {"abcnews.go.com": {"ISR": 10}})
        out = tmp_path / "build"

        call_command("build_site", out=out, stdout=io.StringIO())

        assert "<canvas" in (out / "index.html").read_text()
        data_periods = json.loads((out / "data.json").read_text())["periods"]
        assert [period["year"] for period in data_periods] == ["2025", None]
        country_sets_periods = json.loads((out / "country-sets.json").read_text())["periods"]
        assert [period["year"] for period in country_sets_periods] == ["2025", None]
        assert (out / "static" / "frontpagejews" / "page.js").exists()
        assert not (out / "static" / "admin").exists()

    def test_links_to_the_scripts_by_hashed_names(tmp_path):
        cache_empty_histories("2025")
        cache_day("2025-09-22", {"abcnews.go.com": {"ISR": 10}})
        out = tmp_path / "build"

        call_command("build_site", out=out, stdout=io.StringIO())

        page = (out / "index.html").read_text()
        hashed_page_scripts = list((out / "static" / "frontpagejews").glob("page.*.js"))
        assert len(hashed_page_scripts) == 1
        hashed_page_script = hashed_page_scripts[0]
        assert f'src="/static/frontpagejews/{hashed_page_script.name}"' in page
        assert 'src="/static/frontpagejews/page.js"' not in page
        # Its imports point at the other scripts' hashed names too.
        assert 'from "./formats.js"' not in hashed_page_script.read_text()

    def test_writes_the_files_crawlers_look_for_at_the_root(tmp_path):
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}})
        cache_history("population", {"2026": {}})
        cache_history("gdp", {"2026": {}})
        cache_history("conflict_deaths", {"countries": [], "months": {"2026-09": {}}})
        out = tmp_path / "build"

        call_command("build_site", out=out, stdout=io.StringIO())

        assert (out / "favicon.ico").exists()
        assert "Sitemap: https://frontpagejews.com/sitemap.xml" in (out / "robots.txt").read_text()
        sitemap = (out / "sitemap.xml").read_text()
        assert "<loc>https://frontpagejews.com/</loc>" in sitemap
        assert "<lastmod>2026-09-22</lastmod>" in sitemap
