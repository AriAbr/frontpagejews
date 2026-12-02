"""Every item Article Search has for one day, however many there are.

`nyt.search_day` reads up to 2,020 items a day, and the archive fills in days
with more. But the two APIs date some items differently: the NYT's Covid county
trackers, bulk-published a few thousand at a time, fall on a different day in
each. A day like that can only be read from Search, in full, here.

Search returns at most 1,010 results a query, so the day is split by
first-published time until each window fits. A window of one second that is
still too big is split by the state in the headline (the trackers have one
each). Before saving, the number of unique items must equal Search's own total
for the day.

That takes a few hundred calls for a big day, past the NYT's 500 a day, so
progress (each item's URI, date and keywords only) is kept in
`NYT_FULL_SEARCH_DIR` and a run stopped by the daily limit resumes where it
left off. It's deleted once the day is saved, as the NYT's terms don't allow
keeping its articles.
"""

import json
from datetime import UTC, datetime, timedelta

from django.conf import settings

from frontpagejews import nyt
from frontpagejews.gazetteer import Gazetteer

MOST_RESULTS = (nyt.LAST_SEARCH_PAGE + 1) * nyt.SEARCH_PAGE_SIZE
# Orders to read a query in. Items with the same timestamp come back in no
# fixed order, so pages can repeat some and skip others, and reading again in
# another order finds the ones skipped.
SORTS = ["oldest", "newest", "relevance"] * 2
HEX_DIGITS = "0123456789abcdef"
STATES = [
    "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut",
    "Delaware", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas",
    "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota",
    "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey",
    "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon",
    "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas",
    "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
    "District of Columbia", "Puerto Rico", "Guam", "Virgin Islands", "Northern Mariana Islands",
    "American Samoa",
]  # fmt: skip


class FullSearchError(Exception):
    """Search's items for a day couldn't all be read."""


def full_search_day(day, report=print):
    """Read every item Search has for the day, save the day, and return its
    summary. `report` is called with a line of progress now and then."""
    search = FullSearch(day, report)
    day_total = search.hits_for("")
    report(f"{day}: Search has {day_total} items")
    day_start = datetime(day.year, day.month, day.day, tzinfo=UTC)
    search.collect_window(day_start, day_start + timedelta(days=1))
    items_found = len(search.progress["items"])
    if items_found != day_total:
        raise FullSearchError(f"{day}: found {items_found} of Search's {day_total} items")
    summary = nyt.save_day(day, list(search.progress["items"].values()), "search", Gazetteer())
    search.progress_path.unlink()
    return summary


class FullSearch:
    """One day's search, with its progress: every item read so far, and the
    queries already done, so none is asked twice."""

    def __init__(self, day, report):
        self.day = day
        self.report = report
        self.progress_path = settings.NYT_FULL_SEARCH_DIR / f"{day.isoformat()}.json"
        if self.progress_path.exists():
            self.progress = json.loads(self.progress_path.read_text())
        else:
            self.progress = {"items": {}, "done": {}}

    def collect_window(self, start, end):
        """Every item first published from start up to end."""
        window_query = window_filter(start, end)
        hits = self.hits_for(window_query)
        self.report(f"window {start:%H:%M:%S}-{end:%H:%M:%S}: {hits}")
        if hits == 0:
            return
        if hits <= MOST_RESULTS:
            self.collect(window_query)
            return
        if end - start > timedelta(seconds=1):
            middle = (start + (end - start) / 2).replace(microsecond=0)
            self.collect_window(start, middle)
            self.collect_window(middle, end)
            return
        self.collect_by_state(window_query, hits)

    def collect_by_state(self, window_query, hits):
        """Every item in a one-second window too big to read, state by state."""
        matched = set()
        for state in STATES:
            state_query = f'{window_query} AND headline.default:("{state}")'
            if self.hits_for(state_query) > MOST_RESULTS:
                raise FullSearchError(f"{state_query}: too many to read")
            matched |= self.collect(state_query)
        if len(matched) < hits:
            raise FullSearchError(f"{window_query}: the states reached {len(matched)} of {hits}")

    def collect(self, query):
        """Every item matching the query, which must have at most MOST_RESULTS.
        Returns the URIs it matched."""
        if query in self.progress["done"]:
            return set(self.progress["done"][query])
        hits = self.hits_for(query)
        matched = set()
        # A query already read in every order without success goes straight
        # to splitting by ID.
        stuck_key = "stuck:" + query
        sorts = [] if stuck_key in self.progress["done"] else SORTS
        for sort in sorts:
            for page in range(nyt.LAST_SEARCH_PAGE + 1):
                items, hits = self.search(query, page, sort)
                matched |= {item["uri"] for item in items}
                if len(items) < nyt.SEARCH_PAGE_SIZE or len(matched) >= hits:
                    break
            if len(matched) >= hits:
                break
        if len(matched) < hits:
            # Still short: split by the start of each item's ID, until every
            # part fits on one page, where the order can't skip anything.
            self.progress["done"][stuck_key] = True
            self.save_progress()
            self.report(f"{query}: {len(matched)} of {hits}; splitting by ID")
            item_types = {uri.split("/")[2] for uri in self.progress["items"]}
            for item_type in sorted(item_types):
                matched |= self.collect_by_uri_prefix(query, f"nyt://{item_type}/")
        if len(matched) < hits:
            raise FullSearchError(f"{query}: read {len(matched)} of {hits}")
        self.progress["done"][query] = sorted(matched)
        self.save_progress()
        return matched

    def collect_by_uri_prefix(self, query, type_prefix, digits=""):
        """Every item matching the query whose URI starts with type_prefix (like
        "nyt://interactive/") and then these digits, one page at a time: a
        prefix with more than a page is split by each next hex digit."""
        escaped_prefix = (type_prefix + digits).replace(":", "\\:").replace("/", "\\/")
        prefix_query = f"{query} AND uri:{escaped_prefix}*"
        if prefix_query in self.progress["done"]:
            return set(self.progress["done"][prefix_query])
        items, hits = self.search(prefix_query, 0)
        if hits > nyt.SEARCH_PAGE_SIZE:
            matched = set()
            for digit in HEX_DIGITS:
                matched |= self.collect_by_uri_prefix(query, type_prefix, digits + digit)
            return matched
        if len(items) < hits:
            raise FullSearchError(f"{prefix_query}: one page gave {len(items)} of {hits}")
        matched = {item["uri"] for item in items}
        self.progress["done"][prefix_query] = sorted(matched)
        self.save_progress()
        return matched

    def hits_for(self, query):
        """How many items Search has for the day with this filter."""
        key = "hits:" + query
        if key not in self.progress["done"]:
            _, hits = self.search(query, 0)
            self.progress["done"][key] = hits
            self.save_progress()
        return self.progress["done"][key]

    def search(self, query, page, sort="oldest"):
        """One page of the day's items with this filter, and how many it has
        in all. Each item read is kept in the progress."""
        params = {
            "begin_date": f"{self.day:%Y%m%d}",
            "end_date": f"{self.day:%Y%m%d}",
            "sort": sort,
            "page": page,
        }
        if query:
            params["fq"] = query
        response = nyt.call_api(nyt.SEARCH_URL, params)["response"]
        items = response["docs"] or []
        for item in items:
            # Only what the day's summary needs.
            self.progress["items"][item["uri"]] = {
                "uri": item["uri"],
                "pub_date": item["pub_date"],
                "keywords": item.get("keywords") or [],
                "document_type": item.get("document_type"),
            }
        self.save_progress()
        return items, response["metadata"]["hits"]

    def save_progress(self):
        self.progress_path.parent.mkdir(parents=True, exist_ok=True)
        self.progress_path.write_text(json.dumps(self.progress))


def window_filter(start, end):
    # Half-open, so an item at a fraction of a second falls in exactly one window.
    return f"firstPublished:[{start:%Y-%m-%dT%H:%M:%SZ} TO {end:%Y-%m-%dT%H:%M:%SZ}}}"
