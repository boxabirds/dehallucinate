"""Integration tests for handle_recovery()."""

import json

import pytest

from dehallucinate.core.constants import DEFAULT_REDIRECT_THRESHOLD
from dehallucinate.core.handler import handle_recovery
from dehallucinate.core.types import (
    Config,
    LLMConfig,
    RecoveryAction,
    SitemapEntry,
    Thresholds,
)

# HTTP status code for permanent redirect (matches handler._REDIRECT_STATUS)
_REDIRECT_STATUS = 301

_TEST_CONFIG = Config(
    llm=LLMConfig(
        provider="gemini",
        model="gemini-2.5-flash-lite",
        api_key="test-key",
        max_tokens=300,
        temperature=0.1,
    ),
    thresholds=Thresholds(
        redirect=DEFAULT_REDIRECT_THRESHOLD,
        log_unmatched=False,
    ),
    base_url="https://example.com",
)

_SITEMAP: list[SitemapEntry] = [
    SitemapEntry(
        slug="getting-started",
        title="Getting Started",
        url="https://example.com/getting-started",
    ),
    SitemapEntry(
        slug="api-reference",
        title="API Reference",
        url="https://example.com/api-reference",
    ),
]


class TestHandleRecoveryRedirect:
    async def test_redirect_for_exact_match(self) -> None:
        action = await handle_recovery("Getting-Started", _SITEMAP, _TEST_CONFIG)

        assert action.type == "redirect"
        assert action.url == "https://example.com/getting-started"
        assert action.status == _REDIRECT_STATUS

    async def test_redirect_when_llm_confidence_exceeds_threshold(self) -> None:
        async def mock_llm(
            _system: str, _user: str, _config: LLMConfig
        ) -> str:
            return json.dumps(
                {
                    "confidence": 0.92,
                    "matched_slug": "api-reference",
                    "reasoning": "High semantic similarity",
                }
            )

        action = await handle_recovery(
            "api-docs",
            _SITEMAP,
            _TEST_CONFIG,
            call_llm_fn=mock_llm,
        )

        assert action.type == "redirect"
        assert action.url == "https://example.com/api-reference"


class TestHandleRecoveryUnmatched:
    async def test_unmatched_when_llm_confidence_below_threshold(self) -> None:
        async def mock_llm(
            _system: str, _user: str, _config: LLMConfig
        ) -> str:
            return json.dumps(
                {
                    "confidence": 0.3,
                    "matched_slug": None,
                    "reasoning": "No good match",
                }
            )

        action = await handle_recovery(
            "completely-unrelated",
            _SITEMAP,
            _TEST_CONFIG,
            call_llm_fn=mock_llm,
        )

        assert action.type == "unmatched"
        assert action.url is None

    async def test_unmatched_for_empty_slug(self) -> None:
        action = await handle_recovery("", _SITEMAP, _TEST_CONFIG)
        assert action.type == "unmatched"


class TestHandleRecoveryCallback:
    async def test_callback_invoked_for_redirect(self) -> None:
        actions: list[RecoveryAction] = []

        def on_recovery(_slug: str, action: RecoveryAction) -> None:
            actions.append(action)

        await handle_recovery(
            "getting-started",
            _SITEMAP,
            _TEST_CONFIG,
            on_recovery=on_recovery,
        )

        assert len(actions) == 1
        assert actions[0].type == "redirect"

    async def test_callback_invoked_for_unmatched(self) -> None:
        async def mock_llm(
            _system: str, _user: str, _config: LLMConfig
        ) -> str:
            return json.dumps(
                {
                    "confidence": 0.1,
                    "matched_slug": None,
                    "reasoning": "No match",
                }
            )

        actions: list[RecoveryAction] = []

        def on_recovery(_slug: str, action: RecoveryAction) -> None:
            actions.append(action)

        await handle_recovery(
            "no-such-page",
            _SITEMAP,
            _TEST_CONFIG,
            on_recovery=on_recovery,
            call_llm_fn=mock_llm,
        )

        assert len(actions) == 1
        assert actions[0].type == "unmatched"
