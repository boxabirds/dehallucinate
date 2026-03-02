"""404 Recovery — Handler (decision layer)."""

from collections.abc import Callable

import httpx

from .matcher import CallLLMFn, match_slug
from .types import Config, RecoveryAction, SitemapEntry

# Callback type for recovery events
OnRecovery = Callable[[str, RecoveryAction], None] | None

# HTTP status code for permanent redirect
_REDIRECT_STATUS = 301


async def handle_recovery(
    slug: str,
    sitemap: list[SitemapEntry],
    config: Config,
    on_recovery: OnRecovery = None,
    call_llm_fn: CallLLMFn | None = None,
) -> RecoveryAction:
    """Decide whether to redirect or return 404."""
    result = await match_slug(slug, sitemap, config, call_llm_fn)

    if (
        result.confidence >= config.thresholds.redirect
        and result.matched_entry is not None
    ):
        action = RecoveryAction(
            type="redirect",
            url=result.matched_entry.url,
            status=_REDIRECT_STATUS,
            slug=result.matched_entry.slug,
            reasoning=result.reasoning,
            match_type=result.match_type,
        )

        if on_recovery:
            on_recovery(slug, action)

        return action

    action = RecoveryAction(
        type="unmatched",
        slug=slug,
        reasoning=result.reasoning,
        match_type=result.match_type,
    )

    # Fire webhook asynchronously if configured
    if config.webhook_url:
        _fire_webhook(config.webhook_url, slug, result.confidence, result.reasoning)

    if on_recovery:
        on_recovery(slug, action)

    return action


def _fire_webhook(
    url: str, slug: str, confidence: float, reasoning: str
) -> None:
    """Fire-and-forget webhook notification for unmatched slugs."""
    try:
        httpx.post(
            url,
            json={
                "slug": slug,
                "confidence": confidence,
                "reasoning": reasoning,
            },
            timeout=5,
        )
    except Exception:
        pass  # Fire and forget
