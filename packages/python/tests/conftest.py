"""Shared fixtures for the dehallucinate test suite.

Loads test-cases.json and sitemap JSON files from the shared fixtures directory.
"""

import json
import os
from pathlib import Path
from typing import Any

import pytest
from dotenv import load_dotenv

from dehallucinate.core.types import SitemapEntry

# Load .env from the repository root so GEMINI_API_KEY is available to e2e tests.
_REPO_ROOT_ENV = Path(__file__).resolve().parent / ".." / ".." / ".." / ".env"
load_dotenv(_REPO_ROOT_ENV)

# Resolve fixtures directory from env var or relative path
_FIXTURES_DIR = Path(
    os.environ.get(
        "DEHALLUCINATE_FIXTURES_PATH",
        str(Path(__file__).resolve().parent / ".." / ".." / ".." / "fixtures"),
    )
).resolve()

# Maximum sitemap entries to load per source (keeps tests fast)
_SITEMAP_SLICE_LIMIT = 50


# ---------------------------------------------------------------------------
# Raw JSON loaders (cached at module level)
# ---------------------------------------------------------------------------

_test_cases: list[dict[str, Any]] | None = None
_sitemaps: dict[str, list[dict[str, Any]]] | None = None


def _load_test_cases() -> list[dict[str, Any]]:
    global _test_cases
    if _test_cases is None:
        raw = (_FIXTURES_DIR / "test-cases.json").read_text()
        _test_cases = json.loads(raw)
    return _test_cases


def _load_sitemaps() -> dict[str, list[dict[str, Any]]]:
    global _sitemaps
    if _sitemaps is None:
        _sitemaps = {}
        sitemap_dir = _FIXTURES_DIR / "sitemaps"
        for path in sorted(sitemap_dir.glob("*.json")):
            source = path.stem
            _sitemaps[source] = json.loads(path.read_text())
    return _sitemaps


# ---------------------------------------------------------------------------
# Filter helpers
# ---------------------------------------------------------------------------


def filter_by_tags(
    cases: list[dict[str, Any]], *tags: str
) -> list[dict[str, Any]]:
    """Return cases that have at least one of the given tags."""
    return [tc for tc in cases if any(tag in tc["tags"] for tag in tags)]


def filter_by_match_type(
    cases: list[dict[str, Any]], match_type: str
) -> list[dict[str, Any]]:
    """Return cases whose expected_match.match_type equals *match_type*."""
    return [
        tc
        for tc in cases
        if (
            tc["expected_match"] is not None
            and tc["expected_match"]["match_type"] == match_type
        )
        or (match_type == "no_match" and tc["expected_match"] is None)
    ]


def filter_by_transform(
    cases: list[dict[str, Any]], transform: str
) -> list[dict[str, Any]]:
    """Return cases whose transform field equals *transform*."""
    return [tc for tc in cases if tc["transform"] == transform]


# ---------------------------------------------------------------------------
# Sitemap helper
# ---------------------------------------------------------------------------


def get_sitemap(source: str) -> list[SitemapEntry]:
    """Return a small slice of SitemapEntry instances for the given source."""
    sitemaps = _load_sitemaps()
    raw_entries = sitemaps.get(source, [])
    return [
        SitemapEntry(slug=e["slug"], title=e["title"], url=e["url"])
        for e in raw_entries[:_SITEMAP_SLICE_LIMIT]
    ]


# ---------------------------------------------------------------------------
# Pytest fixtures
# ---------------------------------------------------------------------------


@pytest.fixture(scope="session")
def all_test_cases() -> list[dict[str, Any]]:
    """All fixture test cases loaded once per session."""
    return _load_test_cases()


@pytest.fixture(scope="session")
def sitemaps() -> dict[str, list[dict[str, Any]]]:
    """All raw sitemap dicts loaded once per session."""
    return _load_sitemaps()
