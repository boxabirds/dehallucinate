"""Integration tests for match_slug() with injected mock LLM."""

import json
import re

import pytest

from dehallucinate.core.constants import (
    DEFAULT_REDIRECT_THRESHOLD,
    EXACT_MATCH_CONFIDENCE,
    FALLBACK_CONFIDENCE_DISCOUNT,
)
from dehallucinate.core.matcher import match_slug
from dehallucinate.core.types import (
    Config,
    LLMConfig,
    MatchType,
    SitemapEntry,
    Thresholds,
)
from tests.conftest import get_sitemap

_TEST_LLM_CONFIG = LLMConfig(
    provider="gemini",
    model="gemini-2.5-flash-lite",
    api_key="test-key",
    max_tokens=300,
    temperature=0.1,
)

_TEST_CONFIG = Config(
    llm=_TEST_LLM_CONFIG,
    thresholds=Thresholds(
        redirect=DEFAULT_REDIRECT_THRESHOLD,
        log_unmatched=False,
    ),
    base_url="https://example.com",
)


def _create_mock_llm(
    responses: dict[str, str],
) -> tuple[object, object]:
    """Return (async callable, call_count getter).

    *responses* maps normalised slug -> JSON string to return.
    """
    call_count = 0

    async def mock_fn(
        _system: str, user_prompt: str, _config: LLMConfig
    ) -> str:
        nonlocal call_count
        call_count += 1

        # Extract the slug from "404 slug: /..." in the user prompt
        match = re.search(r"404 slug: /(.+)\n", user_prompt)
        slug = match.group(1) if match else ""

        if slug in responses:
            return responses[slug]

        # Default: low-confidence no-match
        return json.dumps(
            {
                "confidence": 0.1,
                "matched_slug": None,
                "reasoning": "No match found",
            }
        )

    def get_count() -> int:
        return call_count

    return mock_fn, get_count


class TestMatchSlugExactMatch:
    async def test_exact_match_without_calling_llm(self) -> None:
        sitemap = [
            SitemapEntry(
                slug="css-grid-guide",
                title="CSS Grid Guide",
                url="/css-grid-guide",
            ),
        ]
        mock_fn, get_count = _create_mock_llm({})

        # Case variant should match via normalisation
        result = await match_slug("CSS-Grid-Guide", sitemap, _TEST_CONFIG, mock_fn)

        assert result.confidence == EXACT_MATCH_CONFIDENCE
        assert result.match_type == MatchType.EXACT_AFTER_NORMALISATION
        assert get_count() == 0  # LLM was never called


class TestMatchSlugSemanticLLM:
    async def test_semantic_llm_match_high_confidence(self) -> None:
        sitemap = [
            SitemapEntry(
                slug="responsive-web-design",
                title="Responsive Web Design",
                url="/responsive-web-design",
            ),
            SitemapEntry(
                slug="css-grid-layout",
                title="CSS Grid Layout",
                url="/css-grid-layout",
            ),
        ]

        mock_fn, get_count = _create_mock_llm(
            {
                "mobile-friendly-design": json.dumps(
                    {
                        "confidence": 0.92,
                        "matched_slug": "responsive-web-design",
                        "reasoning": "Mobile-friendly design is semantically equivalent",
                    }
                ),
            }
        )

        result = await match_slug(
            "mobile-friendly-design", sitemap, _TEST_CONFIG, mock_fn
        )

        assert result.match_type == MatchType.SEMANTIC_LLM
        assert result.confidence == 0.92
        assert result.matched_entry is not None
        assert result.matched_entry.slug == "responsive-web-design"
        assert get_count() == 1


class TestMatchSlugLowConfidence:
    async def test_unmatched_when_llm_confidence_below_threshold(self) -> None:
        sitemap = [
            SitemapEntry(
                slug="css-animations",
                title="CSS Animations",
                url="/css-animations",
            ),
        ]

        mock_fn, get_count = _create_mock_llm(
            {
                "quantum-physics-intro": json.dumps(
                    {
                        "confidence": 0.15,
                        "matched_slug": None,
                        "reasoning": "No relevant match",
                    }
                ),
            }
        )

        result = await match_slug(
            "quantum-physics-intro", sitemap, _TEST_CONFIG, mock_fn
        )

        assert result.confidence == 0.15
        assert result.matched_entry is None
        assert get_count() == 1


class TestMatchSlugLLMError:
    async def test_propagates_error_when_llm_throws(self) -> None:
        sitemap = [
            SitemapEntry(
                slug="css-grid-guide",
                title="CSS Grid Guide",
                url="/css-grid-guide",
            ),
        ]

        async def error_llm(
            _system: str, _user: str, _config: LLMConfig
        ) -> str:
            raise RuntimeError("API rate limit exceeded")

        with pytest.raises(RuntimeError, match="API rate limit exceeded"):
            await match_slug(
                "css-grid-tutorial", sitemap, _TEST_CONFIG, error_llm
            )


class TestMatchSlugMalformedJSON:
    async def test_propagates_error_when_llm_returns_malformed_json(self) -> None:
        sitemap = [
            SitemapEntry(
                slug="javascript-basics",
                title="JavaScript Basics",
                url="/javascript-basics",
            ),
        ]

        async def bad_llm(
            _system: str, _user: str, _config: LLMConfig
        ) -> str:
            return "This is not valid JSON at all"

        with pytest.raises(Exception):
            await match_slug(
                "javascript-fundamentals", sitemap, _TEST_CONFIG, bad_llm
            )


class TestMatchSlugEmptySlug:
    async def test_no_match_for_empty_slug(self) -> None:
        sitemap = get_sitemap("css-tricks")
        mock_fn, get_count = _create_mock_llm({})

        result = await match_slug("", sitemap, _TEST_CONFIG, mock_fn)

        assert result.match_type == MatchType.NO_MATCH
        assert result.confidence == 0
        assert get_count() == 0
