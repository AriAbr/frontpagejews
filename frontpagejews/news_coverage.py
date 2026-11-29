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
# Mostly US, with the BBC and the Guardian kept as a non-US reference point. The
# list is kept short on purpose: the Independent, the Daily Mail and the Mirror
# are well crawled too, but each closely tracked an outlet already here, so they
# lengthened the checkbox row without adding anything to explore. NBC was left
# out for the same reason at first, but is in as the last of the big US TV
# networks.
OUTLETS = {
    "nyt": Outlet("The New York Times", ["nytimes.com"], source="nyt"),
    "fox": Outlet("Fox News", ["foxnews.com"]),
    "nypost": Outlet("New York Post", ["nypost.com"]),
    "cbs": Outlet("CBS News", ["cbsnews.com"]),
    "abc": Outlet("ABC News", ["abcnews.com", "abcnews.go.com"]),
    "nbc": Outlet("NBC News", ["nbcnews.com"]),
    "npr": Outlet("NPR", ["npr.org"]),
    "bbc": Outlet("BBC", ["bbc.co.uk", "bbc.com"]),
    "guardian": Outlet("The Guardian", ["theguardian.com"]),
}

# How many of the most recent cached days the site shows, and so how far back
# `fetch_gdelt` fills in by default. Counted in cached days, not calendar days:
# a gap in the cache reaches further back rather than shrinking the window.
DAYS_SHOWN = 30

# Every domain the GDELT outlets publish under. The GDELT cache keeps only these.
GDELT_OUTLET_DOMAINS = {
    domain for outlet in OUTLETS.values() if outlet.source == "gdelt" for domain in outlet.domains
}

# Where the outlets are based. These get heavy coverage as home, which is not
# the disproportion this project is looking for.
HOME_COUNTRIES = {"USA", "GBR"}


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
