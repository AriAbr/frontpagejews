"""
Django settings for the frontpagejews project.

For the full list of settings and their values, see
https://docs.djangoproject.com/en/5.0/ref/settings/
"""

import os
from os.path import dirname, join
from pathlib import Path

import sentry_sdk
from dotenv import load_dotenv

dotenv_path = join(dirname(__file__), "../.env")
load_dotenv(dotenv_path)

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# A checkout of the data branch, so the repo alone holds everything the site shows.
DATA_DIR = BASE_DIR / "var" / "data"
# Daily summaries of GDELT's bulk files; see frontpagejews/gdelt.py.
GDELT_CACHE_DIR = DATA_DIR / "gdelt"
BENCHMARK_CACHE_DIR = DATA_DIR / "benchmarks"
# Daily summaries of the NYT's articles; see frontpagejews/nyt.py.
NYT_CACHE_DIR = DATA_DIR / "nyt"
# A day read in full from Search, while it's being read; see
# frontpagejews/nyt_full_search.py. Not on the data branch.
NYT_FULL_SEARCH_DIR = BASE_DIR / "var" / "nyt-full-search"
NYT_API_KEY = os.getenv("NYT_API_KEY", "")
# A GeoNames account, with its free web services turned on, for the places NYT
# tags don't give a country for; see frontpagejews/gazetteer.py.
GEONAMES_USERNAME = os.getenv("GEONAMES_USERNAME", "")

# Google Analytics. Set only for the live site, so local visits aren't counted.
GA_MEASUREMENT_ID = os.getenv("GA_MEASUREMENT_ID", "")

SECRET_KEY = os.getenv("SECRET_KEY")

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.getenv("DEBUG", False) == "True"
DJANGO_ENV = os.environ.get("DJANGO_ENV", "prod")

# Sentry, for errors on the live page and in the daily fetches. Set only by
# the Deploy and Fetch data workflows, so local runs and tests report nothing. The page gets
# the same DSN for the browser's errors; it isn't secret.
SENTRY_DSN = os.getenv("SENTRY_DSN", "")
if SENTRY_DSN and not DEBUG:
    sentry_sdk.init(dsn=SENTRY_DSN, traces_sample_rate=0)

ALLOWED_HOSTS = []

if DEBUG:
    ALLOWED_HOSTS = ["*"]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "frontpagejews",
    "users",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "app.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [
            os.path.join(BASE_DIR, "templates"),
        ],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "app.wsgi.application"


# Database
# https://docs.djangoproject.com/en/5.0/ref/settings/#databases
# SQLite for now; swapped for Postgres when the project moves into Docker.

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}

AUTH_USER_MODEL = "users.User"


# Password validation
# https://docs.djangoproject.com/en/5.0/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]


# Internationalization
# https://docs.djangoproject.com/en/5.0/topics/i18n/

LANGUAGE_CODE = "en"

TIME_ZONE = "UTC"

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/5.0/howto/static-files/

STATIC_URL = "/static/"
STATIC_ROOT = os.path.join(BASE_DIR, "staticfiles")


# Default primary key field type
# https://docs.djangoproject.com/en/5.0/ref/settings/#default-auto-field

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
