"""The dashboard as Django serves it locally. The live site is the same page
built to static files by `manage.py build_site`."""

import json
from functools import cache
from pathlib import Path

from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder
from django.http import HttpResponse
from django.templatetags.static import static
from django.views.generic import TemplateView

from frontpagejews import gdelt
from frontpagejews.countries import country_name
from frontpagejews.news_coverage import OUTLETS
from frontpagejews.site_data import FOCUS, country_sets_data, periods, site_data

# For visitors to paste into a new Claude chat (see claude.js). It only
# connects Claude to the data, so the visitor steers the conversation.
CLAUDE_PROMPT = (
    "I'd like to explore the data behind frontpagejews.com. Load it from the data branch "
    "at github.com/AriAbr/frontpagejews, then let's discuss."
)


def page_context():
    """The page's fixed parts. Everything that depends on the visitor's choices is
    filled in by the scripts from data.json."""
    focus_name = country_name(FOCUS)
    url = "https://frontpagejews.com/"
    return {
        # Two names on purpose. The browser tab and link previews show the
        # domain beside this one, so it reads as a name rather than repeat it.
        "title": "Front Page Jews",
        # The page itself and its preview image carry no address of their own,
        # so this one is the address, and screenshots of the page carry it.
        "site_name": "FrontPageJews.com",
        "url": url,
        # Link previews need the image's full address.
        "preview_image_url": url.rstrip("/") + static("frontpagejews/og-image.png"),
        "subtitle": f"Measuring {focus_name}'s share of the news against real-world data",
        "focus_name": focus_name,
        "claude_prompt": CLAUDE_PROMPT,
        "module_scripts": module_scripts(),
        "outlets": {slug: outlet.name for slug, outlet in OUTLETS.items()},
        "ga_measurement_id": settings.GA_MEASUREMENT_ID,
        "sentry_dsn": settings.SENTRY_DSN,
        # Brevo's "frontpagejews signup" form. Brevo emails each address a
        # link, and adds it to the frontpagejews list once that's clicked. The
        # page posts to it rather than embedding Brevo's own form, whose
        # styles are light-only.
        "signup_form_url": "https://3ead2a26.sibforms.com/serve/MUIFADPICovsgy7uhFfh8e7bqGT5itGQLqeMjFYPYhC7kjVgsTz2dwvO9YBSIxXIMLkSjM-SBft9bOTgIl2WlebpbdFzMtSw4fcJnjYxQ2CVLVxXmOan-wcFRq15cBzEE2pawXBZf0xSrux7pgJOkbDNUC21x00P4l88e7QzyIYc21LySGD_qtXFuls7l0x89zMnIIPq0TQPvYfdzg==",
    }


def module_scripts():
    """Every script the page loads, by its static path. The page names them all in
    its head, so the browser fetches them at once rather than finding each one
    only once the script that imports it has arrived."""
    folder = Path(__file__).parent / "static" / "frontpagejews"
    names = sorted(path.name for path in folder.glob("*.js"))
    return [f"frontpagejews/{name}" for name in names]


class Dashboard(TemplateView):
    template_name = "frontpagejews/dashboard.html"

    def get_context_data(self, **kwargs):
        return super().get_context_data(**kwargs, **page_context())


def data(request):
    latest_day = max(gdelt.cached_days(), default=None)
    return HttpResponse(cached_data_json(latest_day), content_type="application/json")


def country_sets(request):
    latest_day = max(gdelt.cached_days(), default=None)
    return HttpResponse(cached_country_sets_json(latest_day), content_type="application/json")


# Kept as JSON, as building it reads every cached day: only built again once a
# new day's been fetched (`latest_day`, which is only part of the key).
@cache
def cached_data_json(latest_day):
    return json.dumps(site_data(periods()), cls=DjangoJSONEncoder)


# The same, for country-sets.json.
@cache
def cached_country_sets_json(latest_day):
    return json.dumps(country_sets_data(periods()), cls=DjangoJSONEncoder)
