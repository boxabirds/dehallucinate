"""End-to-end tests that hit the live Gemini API.

Skipped unless GEMINI_API_KEY is set in the environment.
"""

import asyncio
import os

import pytest

from dehallucinate.core.constants import (
    DEFAULT_MAX_TOKENS,
    DEFAULT_MODEL,
    DEFAULT_PROVIDER,
    DEFAULT_REDIRECT_THRESHOLD,
    DEFAULT_TEMPERATURE,
    EXACT_MATCH_CONFIDENCE,
)
from dehallucinate.core.matcher import match_slug
from dehallucinate.core.types import Config, LLMConfig, MatchType, Thresholds
from tests.conftest import get_sitemap

_HAS_API_KEY = bool(os.environ.get("GEMINI_API_KEY"))

# Delay between API calls to avoid rate limiting
_E2E_DELAY_SECONDS = 0.5

pytestmark = pytest.mark.skipif(
    not _HAS_API_KEY,
    reason="GEMINI_API_KEY not set",
)


def _get_config() -> Config:
    return Config(
        llm=LLMConfig(
            provider=DEFAULT_PROVIDER,
            model=DEFAULT_MODEL,
            api_key=os.environ["GEMINI_API_KEY"],
            max_tokens=DEFAULT_MAX_TOKENS,
            temperature=DEFAULT_TEMPERATURE,
        ),
        thresholds=Thresholds(
            redirect=DEFAULT_REDIRECT_THRESHOLD,
            log_unmatched=False,
        ),
        base_url="https://example.com",
    )


class TestLiveGeminiMatching:
    _config = _get_config() if _HAS_API_KEY else None  # type: ignore[arg-type]
    _sitemap = get_sitemap("css-tricks")

    async def test_matches_semantically_similar_slug(self) -> None:
        result = await match_slug(
            "complete-guide-to-css-animations",
            self._sitemap,
            self._config,
        )
        # Should find something related to CSS
        assert result.confidence > 0.3
        await asyncio.sleep(_E2E_DELAY_SECONDS)

    async def test_high_confidence_for_near_exact_match(self) -> None:
        if not self._sitemap:
            pytest.skip("No sitemap entries")
        actual = self._sitemap[0]
        modified = f"{actual.slug}-guide"

        result = await match_slug(modified, self._sitemap, self._config)
        assert result.confidence > 0.4
        await asyncio.sleep(_E2E_DELAY_SECONDS)

    async def test_low_confidence_for_unrelated_slug(self) -> None:
        result = await match_slug(
            "best-pizza-recipe-new-york-style",
            self._sitemap,
            self._config,
        )
        assert result.confidence < DEFAULT_REDIRECT_THRESHOLD
        await asyncio.sleep(_E2E_DELAY_SECONDS)

    async def test_exact_match_bypasses_llm(self) -> None:
        if not self._sitemap:
            pytest.skip("No sitemap entries")
        actual = self._sitemap[0]

        result = await match_slug(actual.slug, self._sitemap, self._config)
        assert result.confidence == EXACT_MATCH_CONFIDENCE
        assert result.match_type == MatchType.EXACT

    async def test_normalisation_match_bypasses_llm(self) -> None:
        if not self._sitemap:
            pytest.skip("No sitemap entries")
        actual = self._sitemap[0]

        result = await match_slug(
            actual.slug.upper() + ".html",
            self._sitemap,
            self._config,
        )
        assert result.confidence == EXACT_MATCH_CONFIDENCE
        assert result.match_type == MatchType.EXACT_AFTER_NORMALISATION
