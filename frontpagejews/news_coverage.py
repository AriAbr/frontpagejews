"""The outlets, and their mentions of each set of countries.

The counts come from the cached GDELT summaries (see `gdelt.py`), and the NYT's
from its own APIs (see `nyt.py`), in the same shape. The browser
turns them into each country's percentage of coverage and compares that with
the benchmarks (see `benchmarks.py`). Nothing here knows about the web page.
"""

from collections import Counter
from typing import NamedTuple


class Outlet(NamedTuple):
    name: str
    # The domains the outlet's articles are filed under in its source's day files.
    domains: list[str]
    # Where its counts come from: "gdelt", or "nyt" for the NYT's own APIs.
    source: str = "gdelt"


# slug -> Outlet. Besides the NYT, limited to outlets GDELT actually crawls:
# paywalled sites (WSJ, WaPo) are mostly absent from its data, so their lines
# would be near zero for the wrong reason. GDELT barely crawls the NYT either,
# so its counts come from the NYT's APIs instead. Also limited to general-audience outlets: regional ones (Jerusalem
# Post, Al Jazeera) cover their own region heavily by design, which is not the
# disproportion this project is looking for.
#
# US outlets only, so the US is the one home country (see HOME_COUNTRIES). The
# list is kept short on purpose: an outlet whose coverage closely tracks one
# already here lengthens the checkbox row without adding anything to explore.
# NBC was left out for that reason at first, but is in as the last of the big
# US TV networks.
OUTLETS = {
    "nyt": Outlet("The New York Times", ["nytimes.com"], source="nyt"),
    "fox": Outlet("Fox News", ["foxnews.com"]),
    "nypost": Outlet("New York Post", ["nypost.com"]),
    "cbs": Outlet("CBS News", ["cbsnews.com"]),
    "abc": Outlet("ABC News", ["abcnews.com", "abcnews.go.com"]),
    "nbc": Outlet("NBC News", ["nbcnews.com"]),
    "npr": Outlet("NPR", ["npr.org"]),
}

# How many days, up to the latest cached one, make up the site's last 12
# months, and so how far back `fetch_gdelt` fills in by default. Counted in
# calendar days: a gap in the cache leaves the window with fewer days of data
# rather than reaching further back.
LAST_12_MOS_DAYS = 365

# Every domain the GDELT outlets publish under. The GDELT cache keeps only these.
GDELT_OUTLET_DOMAINS = {
    domain for outlet in OUTLETS.values() if outlet.source == "gdelt" for domain in outlet.domains
}

# The country the outlets are based in. It gets heavy coverage as home, which is not
# the disproportion this project is looking for.
HOME_COUNTRIES = {"USA"}


def outlet_country_set_mentions(day_summary, slug):
    """Map country set -> one outlet's mentions of it on one day, added up over the
    outlet's domains. Each set is treated as one unit: an article about Israel
    and the US is one mention of "ISR,USA", and none of "ISR" alone. Keyed like
    the day files (see `gdelt.country_set_key`): {"ISR,USA": 6, "ISR": 3}."""
    country_set_mentions = Counter()
    for domain in OUTLETS[slug].domains:
        domain_day_summary = day_summary["domains"].get(domain)
        if domain_day_summary:
            country_set_mentions.update(domain_day_summary["country_sets"])
    return dict(country_set_mentions)
