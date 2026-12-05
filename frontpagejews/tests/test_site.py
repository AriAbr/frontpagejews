import io
import json
from datetime import UTC, date, datetime

from django.core.management import call_command

from frontpagejews import benchmarks, gdelt, nyt, site_data, views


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


def cache_nyt_day(day, country_set_counts, complete=True):
    """Cache one day's NYT summary, e.g. {"ISR": 3, "ISR,USA": 1}."""
    domains = {
        nyt.DOMAIN: {"articles": sum(country_set_counts.values()), "country_sets": country_set_counts}
    }
    summary = {"date": day, "domains": domains, "source": "search"}
    if not complete:
        summary["complete"] = False
    path = nyt.cache_path(date.fromisoformat(day))
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(summary))


def cache_history(benchmark, history):
    benchmarks.cache_path(benchmark).write_text(json.dumps(history))


def cache_figures(benchmark, **figures):
    """Cache a population or GDP history of one year, with these figures."""
    benchmarks.cache_path(benchmark).write_text(json.dumps({"2025": figures}))


def describe_site_data():
    """Tests for the data.json the page works from"""

    def test_gives_each_outlets_country_set_mentions_per_day():
        """ABC's two domains count as one outlet"""
        cache_day(
            "2026-09-22",
            {
                "abcnews.go.com": {"ISR": 1},
                "abcnews.com": {"ISR": 2, "CHN,ISR": 1},
                "foxnews.com": {"CHN": 1},
            },
        )

        day = site_data.site_data()["days"][0]

        assert day["date"] == "2026-09-22"
        assert day["country_set_mentions_by_outlet"]["abc"] == {"ISR": 3, "CHN,ISR": 1}
        assert day["country_set_mentions_by_outlet"]["fox"] == {"CHN": 1}
        assert day["country_set_mentions_by_outlet"]["npr"] == {}

    def test_gives_the_nyts_mentions_from_its_own_day_files():
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}})
        cache_nyt_day("2026-09-22", {"ISR": 2, "CHN,ISR": 1})

        day = site_data.site_data()["days"][0]

        assert day["country_set_mentions_by_outlet"]["nyt"] == {"ISR": 2, "CHN,ISR": 1}

    def test_leaves_out_the_nyt_on_a_day_it_has_not_fetched():
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}})

        day = site_data.site_data()["days"][0]

        assert "nyt" not in day["country_set_mentions_by_outlet"]

    def test_leaves_out_the_nyt_on_a_day_it_could_not_read_all_of():
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}})
        cache_nyt_day("2026-09-22", {"ISR": 2}, complete=False)

        day = site_data.site_data()["days"][0]

        assert "nyt" not in day["country_set_mentions_by_outlet"]

    def test_names_each_outlets_source():
        outlet_sources = site_data.site_data()["outlet_sources"]

        assert outlet_sources["nyt"] == "nyt"
        assert outlet_sources["abc"] == "gdelt"

    def test_counts_gaza_and_the_west_bank_as_israel():
        """An article about two or all three counts once"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR,XGZ": 1, "XGZ,XWB": 1, "USA,XWB": 1, "ISR": 1}})

        day = site_data.site_data()["days"][0]

        assert day["country_set_mentions_by_outlet"]["abc"] == {"ISR": 3, "ISR,USA": 1}

    def test_adds_palestines_figures_to_israels():
        """The World Bank's Palestine covers Gaza and the West Bank"""
        cache_figures("population", ISR=10, PSE=5, CHN=90)

        assert site_data.site_data()["benchmark_figures"]["population"] == {"ISR": 15, "CHN": 90}

    def test_includes_only_the_most_recent_days(mocker):
        mocker.patch.object(site_data, "DAYS_SHOWN", 1)
        cache_day("2026-09-21", {"abcnews.go.com": {"ISR": 1}})
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}})

        assert [day["date"] for day in site_data.site_data()["days"]] == ["2026-09-22"]

    def test_names_every_country_mentioned_or_with_a_benchmark_figure():
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR,UKR": 1}})
        cache_figures("population", CHN=90)

        assert site_data.site_data()["names"] == {"CHN": "China", "ISR": "Israel", "UKR": "Ukraine"}

    def test_gives_when_a_day_was_last_fetched():
        """The latest fetch of any day, not the latest day's fetch: an older day
        is fetched again with --refresh"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}}, fetched_at="2026-10-01T09:00:00+00:00")
        cache_day("2026-09-23", {"abcnews.go.com": {"ISR": 1}}, fetched_at="2026-09-24T01:35:00+00:00")

        assert site_data.site_data()["last_fetched"] == "2026-10-01T09:00:00+00:00"

    def test_gives_no_fetch_time_for_days_that_do_not_record_one():
        """Days fetched before fetch times were recorded"""
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}})

        assert site_data.site_data()["last_fetched"] is None

    def test_gives_no_fetch_time_with_nothing_cached():
        assert site_data.site_data()["last_fetched"] is None

    def test_lists_the_years_with_cached_days_but_this_one(mocker):
        """This year isn't over; the last 12 months cover it"""
        mocker.patch.object(site_data, "datetime", wraps=datetime)
        site_data.datetime.now.return_value = datetime(2026, 10, 20, tzinfo=UTC)
        cache_day("2024-03-31", {"abcnews.go.com": {"ISR": 1}})
        cache_day("2025-12-31", {"abcnews.go.com": {"ISR": 1}})
        cache_day("2026-01-01", {"abcnews.go.com": {"ISR": 1}})

        assert site_data.site_data()["years"] == ["2024", "2025"]

    def test_includes_each_benchmarks_figures():
        """A benchmark not fetched yet is there but empty"""
        cache_figures("population", ISR=10, CHN=90)

        assert site_data.site_data()["benchmark_figures"] == {
            "population": {"ISR": 10, "CHN": 90},
            "gdp": {},
            "conflict_deaths": {},
        }


def describe_year_data():
    """Tests for the data of a year the visitor picks"""

    def test_gives_each_day_of_the_year_and_no_others():
        cache_day("2023-12-31", {"abcnews.go.com": {"ISR": 1}})
        cache_day("2024-01-01", {"abcnews.go.com": {"ISR": 2}})
        cache_day("2024-12-31", {"abcnews.go.com": {"ISR": 3}})
        cache_day("2025-01-01", {"abcnews.go.com": {"ISR": 4}})
        cache_history("population", {"2024": {}})
        cache_history("gdp", {"2024": {}})
        cache_history("conflict_deaths", {"countries": [], "months": {"2024-12": {}}})

        days = site_data.year_site_data("2024")["days"]

        assert [day["date"] for day in days] == ["2024-01-01", "2024-12-31"]
        assert days[0]["country_set_mentions_by_outlet"]["abc"] == {"ISR": 2}

    def test_sums_the_conflict_deaths_over_the_years_12_months():
        """December 2023 and January 2025 are either side of 2024, so they're left out"""
        months = {month: {} for month in benchmarks.ucdp.months_between("2023-01", "2025-06")}
        months["2023-12"] = {"ISR": 100}
        months["2024-01"] = {"ISR": 7}
        months["2024-12"] = {"ISR": 2}
        months["2025-01"] = {"ISR": 1000}
        cache_history("population", {"2024": {}})
        cache_history("gdp", {"2024": {}})
        cache_history("conflict_deaths", {"countries": ["ISR", "UKR"], "months": months})

        year_data = site_data.year_site_data("2024")

        assert year_data["benchmark_figures"]["conflict_deaths"] == {"ISR": 9, "UKR": 0}

    def test_sums_ucdps_latest_12_months_for_a_year_it_has_not_reached_the_end_of():
        """Last year, when UCDP has only up to August of it"""
        months = {month: {} for month in benchmarks.ucdp.months_between("2025-01", "2026-08")}
        months["2025-08"] = {"ISR": 100}
        months["2025-09"] = {"ISR": 7}
        months["2026-08"] = {"ISR": 2}
        cache_history("population", {"2026": {}})
        cache_history("gdp", {"2026": {}})
        cache_history("conflict_deaths", {"countries": ["ISR"], "months": months})

        year_data = site_data.year_site_data("2026")

        assert year_data["benchmark_figures"]["conflict_deaths"] == {"ISR": 9}

    def test_gives_the_population_and_gdp_of_the_year():
        cache_history("population", {"2024": {"ISR": 9}, "2025": {"ISR": 10}})
        cache_history("gdp", {"2024": {"ISR": 500}, "2025": {"ISR": 520}})
        cache_history("conflict_deaths", {"countries": [], "months": {"2024-12": {}}})

        year_data = site_data.year_site_data("2024")

        assert year_data["benchmark_figures"]["population"] == {"ISR": 9}
        assert year_data["benchmark_figures"]["gdp"] == {"ISR": 500}

    def test_gives_the_newest_population_and_gdp_for_a_year_the_world_bank_has_none_for():
        """It publishes a year's figures the summer after"""
        cache_history("population", {"2024": {"ISR": 9}, "2025": {"ISR": 10}})
        cache_history("gdp", {"2024": {"ISR": 500}})
        cache_history("conflict_deaths", {"countries": [], "months": {"2026-03": {}}})

        year_data = site_data.year_site_data("2026")

        assert year_data["benchmark_figures"]["population"] == {"ISR": 10}
        assert year_data["benchmark_figures"]["gdp"] == {"ISR": 500}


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
        cache_day("2026-09-22", {"abcnews.go.com": {"ISR": 1}})

        response = client.get("/data.json")

        assert response.json()["days"][0]["country_set_mentions_by_outlet"]["abc"] == {"ISR": 1}

    def test_serves_a_years_data(client):
        cache_day("2024-03-05", {"abcnews.go.com": {"ISR": 1}})
        cache_history("population", {"2024": {}})
        cache_history("gdp", {"2024": {}})
        cache_history("conflict_deaths", {"countries": [], "months": {"2024-03": {}}})

        response = client.get("/years/2024.json")

        assert response.json()["days"][0]["date"] == "2024-03-05"


def describe_build_site():
    """Tests for writing the site out as static files"""

    def test_writes_the_page_the_data_and_the_scripts(tmp_path):
        cache_day("2025-09-22", {"abcnews.go.com": {"ISR": 1}})
        cache_history("population", {"2025": {}})
        cache_history("gdp", {"2025": {}})
        cache_history("conflict_deaths", {"countries": [], "months": {"2025-09": {}}})
        out = tmp_path / "build"

        call_command("build_site", out=out, stdout=io.StringIO())

        assert "<canvas" in (out / "index.html").read_text()
        assert json.loads((out / "data.json").read_text())["days"][0]["date"] == "2025-09-22"
        assert json.loads((out / "years" / "2025.json").read_text())["days"][0]["date"] == "2025-09-22"
        assert (out / "static" / "frontpagejews" / "page.js").exists()
        assert not (out / "static" / "admin").exists()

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
