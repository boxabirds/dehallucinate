"""404 Recovery — Slug Matcher."""

import json
from collections.abc import Callable, Coroutine
from typing import Any

from .constants import EXACT_MATCH_CONFIDENCE, FALLBACK_CONFIDENCE_DISCOUNT
from .llm import call_llm, strip_markdown_fences
from .normalise import normalise, tokenise
from .prompt import SYSTEM_PROMPT, build_user_prompt
from .types import (
    LLMConfig,
    LLMMatchResponse,
    MatchResult,
    MatchType,
    SitemapEntry,
    Config,
)

# Type alias for injectable LLM caller
CallLLMFn = Callable[[str, str, LLMConfig], Coroutine[Any, Any, str]]


async def match_slug(
    slug: str,
    sitemap: list[SitemapEntry],
    config: Config,
    call_llm_fn: CallLLMFn | None = None,
) -> MatchResult:
    """Match a 404 slug against the sitemap. Exact -> LLM -> fallback."""
    llm_fn = call_llm_fn or call_llm
    clean = normalise(slug)

    if not clean:
        return MatchResult(
            confidence=0.0,
            matched_entry=None,
            suggested_slug=None,
            reasoning="Empty slug after normalisation",
            match_type=MatchType.NO_MATCH,
        )

    # 1. Exact match
    for entry in sitemap:
        normalised_entry = normalise(entry.slug)
        if normalised_entry == clean:
            # Determine if it was exact or exact after normalisation
            match_type = (
                MatchType.EXACT if entry.slug == slug
                else MatchType.EXACT_AFTER_NORMALISATION
            )
            return MatchResult(
                confidence=EXACT_MATCH_CONFIDENCE,
                matched_entry=entry,
                suggested_slug=entry.slug,
                reasoning="Exact match after normalisation",
                match_type=match_type,
            )

    # 2. LLM semantic match
    user_prompt = build_user_prompt(clean, sitemap)
    text = await llm_fn(SYSTEM_PROMPT, user_prompt, config.llm)
    text = strip_markdown_fences(text)
    parsed = json.loads(text)

    llm_response = LLMMatchResponse(
        confidence=parsed["confidence"],
        matched_slug=parsed.get("matched_slug"),
        reasoning=parsed.get("reasoning", ""),
    )

    matched = next(
        (e for e in sitemap
         if llm_response.matched_slug
         and normalise(e.slug) == normalise(llm_response.matched_slug)),
        None,
    )

    return MatchResult(
        confidence=llm_response.confidence,
        matched_entry=matched,
        suggested_slug=llm_response.matched_slug or clean,
        reasoning=llm_response.reasoning,
        match_type=MatchType.SEMANTIC_LLM,
    )


def fallback_match(slug: str, sitemap: list[SitemapEntry]) -> MatchResult:
    """Word-overlap fallback when the LLM API is unavailable."""
    words = set(tokenise(slug))
    best_score = 0.0
    best_entry: SitemapEntry | None = None

    for entry in sitemap:
        entry_words = set(tokenise(entry.slug))
        if not words or not entry_words:
            continue
        overlap = len(words & entry_words)
        score = overlap / max(len(words), len(entry_words))
        if score > best_score:
            best_score = score
            best_entry = entry

    confidence = best_score * FALLBACK_CONFIDENCE_DISCOUNT
    match_type = (
        MatchType.WORD_OVERLAP_FALLBACK if best_entry else MatchType.NO_MATCH
    )

    return MatchResult(
        confidence=confidence,
        matched_entry=best_entry,
        suggested_slug=best_entry.slug if best_entry else slug,
        reasoning="Fallback word-overlap match (API unavailable)",
        match_type=match_type,
    )
