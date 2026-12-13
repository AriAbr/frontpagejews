from django.contrib.staticfiles.storage import ManifestStaticFilesStorage


class HashedStaticFilesStorage(ManifestStaticFilesStorage):
    """The built site's static files, each also saved under a name with a hash of
    its content, page.3f9a1c2b.js, which the page links to. A page then always
    loads the scripts it was built with, never a copy the browser kept from an
    earlier deploy. The scripts' imports of each other are rewritten to the
    hashed names too."""

    support_js_module_import_aggregation = True

    def url(self, name, force=False):
        # The hashed names even with DEBUG on, where Django would give the
        # plain ones: a build is always the live site.
        return super().url(name, force=True)
