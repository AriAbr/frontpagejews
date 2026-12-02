import re
from datetime import date

import pytest

from frontpagejews import nyt, nyt_full_search
from frontpagejews.nyt_full_search import FullSearchError, full_search_day

DAY = date(2023, 3, 22)


def item(number, first_published, headline="", item_type="article"):
    """An item as Search returns it, with a hex ID like the NYT's."""
    return {
        "uri": f"nyt://{item_type}/{number:032x}",
        "pub_date": first_published,
        "headline": {"main": headline},
        "keywords": [],
    }


def fake_search(mocker, items, hidden_from_paging=()):
    """Search over a day of these items, filtering and paging as the NYT's does.

    Items in hidden_from_paging count toward the hits, but a page only shows
    them to a query narrowed by ID, as when same-second items shift between pages."""

    def call_api(url, params):
        query = params.get("fq", "")
        matching = [each for each in items if matches(each, query)]
        matching.sort(key=lambda each: (each["pub_date"], each["uri"]))
        if params["sort"] == "newest":
            matching.reverse()
        if "uri:" not in query:
            pageable = [each for each in matching if each["uri"] not in hidden_from_paging]
        else:
            pageable = matching
        start = params["page"] * nyt.SEARCH_PAGE_SIZE
        docs = pageable[start : start + nyt.SEARCH_PAGE_SIZE]
        return {"response": {"docs": docs, "metadata": {"hits": len(matching)}}}

    return mocker.patch.object(nyt, "call_api", side_effect=call_api)


def matches(each, query):
    window = re.search(r"firstPublished:\[(\S+) TO (\S+)\}", query)
    if window and not window[1] <= each["pub_date"] < window[2]:
        return False
    state = re.search(r'headline\.default:\("([^"]+)"\)', query)
    if state and state[1] not in each["headline"]["main"]:
        return False
    uri_prefix = re.search(r"uri:(\S+)\*", query)
    return not uri_prefix or each["uri"].startswith(uri_prefix[1].replace("\\", ""))


@pytest.fixture
def _small_most_results(monkeypatch):
    """Search reads 30 results a query instead of 1,010, so a test day can be small."""
    monkeypatch.setattr(nyt_full_search, "MOST_RESULTS", 30)
    monkeypatch.setattr(nyt, "LAST_SEARCH_PAGE", 2)


def describe_full_search_day():
    """Tests for reading every item Search has for one day"""

    def test_reads_and_saves_a_day_search_can_read_at_once(mocker):
        fake_search(mocker, [item(n, "2023-03-22T09:00:00Z") for n in range(15)])

        summary = full_search_day(DAY, report=lambda line: None)

        assert summary["domains"][nyt.DOMAIN]["articles"] == 15
        assert nyt.load_day(DAY)["source"] == "search"

    @pytest.mark.usefixtures("_small_most_results")
    def test_splits_the_day_by_time_until_each_part_fits(mocker):
        morning = [item(n, "2023-03-22T09:00:00Z") for n in range(20)]
        evening = [item(100 + n, "2023-03-22T21:00:00Z") for n in range(20)]
        fake_search(mocker, morning + evening)

        summary = full_search_day(DAY, report=lambda line: None)

        assert summary["domains"][nyt.DOMAIN]["articles"] == 40

    @pytest.mark.usefixtures("_small_most_results")
    def test_splits_a_second_too_big_to_read_by_state(mocker):
        trackers = [
            item(n, "2023-03-22T12:00:00Z", f"{state} Covid cases", "interactive")
            for n, state in enumerate(["Ohio", "Texas", "Utah"] * 12)
        ]
        fake_search(mocker, trackers)

        summary = full_search_day(DAY, report=lambda line: None)

        assert summary["domains"][nyt.DOMAIN]["articles"] == 36

    def test_reads_items_paging_skips_by_id(mocker):
        items = [item(n, "2023-03-22T12:00:00Z") for n in range(15)]
        fake_search(mocker, items, hidden_from_paging={items[3]["uri"]})

        summary = full_search_day(DAY, report=lambda line: None)

        assert summary["domains"][nyt.DOMAIN]["articles"] == 15

    def test_resumes_without_asking_again_and_deletes_its_progress_once_saved(mocker, settings):
        items = [item(n, "2023-03-22T09:00:00Z") for n in range(15)]
        # The day's total and the window's, then the limit before the first page.
        answers = fake_search(mocker, items).side_effect
        calls_before_the_limit = 2
        calls = []

        def stops_at_the_limit(url, params):
            calls.append(params)
            if len(calls) > calls_before_the_limit:
                raise RuntimeError("daily limit")
            return answers(url, params)

        mocker.patch.object(nyt, "call_api", side_effect=stops_at_the_limit)
        with pytest.raises(RuntimeError):
            full_search_day(DAY, report=lambda line: None)

        call_api = fake_search(mocker, items)
        full_search_day(DAY, report=lambda line: None)

        # Only the window's two pages: the totals were already known.
        assert call_api.call_count == 2
        assert not list(settings.NYT_FULL_SEARCH_DIR.iterdir())

    @pytest.mark.usefixtures("_small_most_results")
    def test_refuses_to_save_a_day_it_could_not_read_all_of(mocker):
        same_second = [item(n, "2023-03-22T12:00:00Z", "No state here") for n in range(31)]
        fake_search(mocker, same_second)

        with pytest.raises(FullSearchError):
            full_search_day(DAY, report=lambda line: None)

        assert nyt.load_day(DAY) is None
