import io
from datetime import date

import pytest
import requests
from django.core.management import call_command
from django.core.management.base import CommandError

from frontpagejews import nyt
from frontpagejews.gazetteer import Gazetteer


def describe_fetch_nyt_command():
    """Tests for `manage.py fetch_nyt`"""

    def test_needs_an_api_key(settings):
        settings.NYT_API_KEY = ""

        with pytest.raises(CommandError, match="NYT_API_KEY"):
            call_command("fetch_nyt", stdout=io.StringIO())

    def test_needs_a_geonames_username(settings):
        settings.NYT_API_KEY = "key"
        settings.GEONAMES_USERNAME = ""

        with pytest.raises(CommandError, match="GEONAMES_USERNAME"):
            call_command("fetch_nyt", stdout=io.StringIO())

    def test_fetches_only_days_not_cached(mocker, settings):
        settings.NYT_API_KEY = "key"
        settings.GEONAMES_USERNAME = "user"
        mocker.patch.object(nyt, "load_day", side_effect=lambda day: {} if day.day < 3 else None)
        fetch_days = mocker.patch.object(nyt, "fetch_days", return_value=[])

        out = io.StringIO()
        call_command("fetch_nyt", "--start", "2026-10-01", "--end", "2026-10-04", stdout=out)

        assert fetch_days.call_args.args[0] == [date(2026, 10, 3), date(2026, 10, 4)]
        assert "2 days already cached" in out.getvalue()

    def test_stops_at_the_nyts_last_day(mocker, settings):
        settings.NYT_API_KEY = "key"
        settings.GEONAMES_USERNAME = "user"
        mocker.patch.object(nyt, "LAST_DAY", date(2026, 10, 2))
        mocker.patch.object(nyt, "load_day", return_value=None)
        fetch_days = mocker.patch.object(nyt, "fetch_days", return_value=[])

        call_command("fetch_nyt", "--start", "2026-10-01", "--end", "2026-10-04", stdout=io.StringIO())

        assert fetch_days.call_args.args[0] == [date(2026, 10, 1), date(2026, 10, 2)]

    def test_tries_an_incomplete_day_again(mocker, settings):
        settings.NYT_API_KEY = "key"
        settings.GEONAMES_USERNAME = "user"
        nyt.save_day(date(2026, 10, 1), [], "search", Gazetteer(), complete=False)
        fetch_days = mocker.patch.object(nyt, "fetch_days", return_value=[])

        out = io.StringIO()
        call_command("fetch_nyt", "--start", "2026-10-01", "--end", "2026-10-01", stdout=out)

        assert fetch_days.call_args.args[0] == [date(2026, 10, 1)]
        assert "waiting for the archive: 2026-10-01" in out.getvalue()

    def test_reads_one_day_in_full(mocker, settings):
        settings.NYT_API_KEY = "key"
        settings.GEONAMES_USERNAME = "user"
        summary = {"domains": {nyt.DOMAIN: {"articles": 3364, "country_sets": {"USA": 3217}}}}
        full_search_day = mocker.patch(
            "frontpagejews.management.commands.fetch_nyt.full_search_day", return_value=summary
        )

        out = io.StringIO()
        call_command("fetch_nyt", "--full", "2023-03-22", stdout=out)

        assert full_search_day.call_args.args[0] == date(2023, 3, 22)
        assert "2023-03-22: 3364 articles, 3217 naming a country" in out.getvalue()

    def test_stops_a_full_search_at_the_daily_limit_with_its_progress_kept(mocker, settings):
        settings.NYT_API_KEY = "key"
        settings.GEONAMES_USERNAME = "user"
        mocker.patch(
            "frontpagejews.management.commands.fetch_nyt.full_search_day",
            side_effect=requests.HTTPError(response=mocker.Mock(status_code=429)),
        )

        with pytest.raises(CommandError, match="daily limit"):
            call_command("fetch_nyt", "--full", "2023-03-22", stdout=io.StringIO())
