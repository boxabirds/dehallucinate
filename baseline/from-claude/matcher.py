"""404 Recovery — Slug Matcher"""

import json
import re

from .types import SitemapEntry, MatchResult, Config
from .normalise import normalise, tokenise
from .llm import call_llm
from .prompt import SYSTEM_PROMPT, build_user_prompt


async def match_slug(
    slug: str,
    sitemap: list[SitemapEntry],
    config: Config,
) -> MatchResult:
    """Match a 404 slug against the sitemap. Exact → LLM → fallback."""
    clean = normalise(slug)

    # 1. Exact match
    for entry in sitemap:
        if normalise(entry.slug) == clean:
            return MatchResult(
                confidence=1.0,
                matched_entry=entry,
                suggested_slug=entry.slug,
                reasoning="Exact match after normalisation",
            )

    # 2. LLM semantic match
    try:
        user_prompt = build_user_prompt(clean, sitemap)
        text = await call_llm(SYSTEM_PROMPT, user_prompt, config.llm)
        text = re.sub(r"```json|```", "", text).strip()
        parsed = json.loads(text)

        matched = next(
            (e for e in sitemap if normalise(e.slug) == normalise(parsed.get("matched_slug", ""))),
            None,
        )

        return MatchResult(
            confidence=parsed["confidence"],
            matched_entry=matched,
            suggested_slug=parsed.get("matched_slug", clean),
            reasoning=parsed.get("reasoning", ""),
        )
    except Exception as e:
        print(f"[404-recovery] LLM error, using fallback: {e}")
        return _fallback_match(clean, sitemap)


def _fallback_match(slug: str, sitemap: list[SitemapEntry]) -> MatchResult:
    """Word-overlap fallback when the API is down."""
    words = tokenise(slug)
    best_score = 0.0
    best_entry = None

    for entry in sitemap:
        entry_words = tokenise(entry.slug)
        if not words or not entry_words:
            continue
        overlap = len(set(words) & set(entry_words))
        score = overlap / max(len(words), len(entry_words))
        if score > best_score:
            best_score = score
            best_entry = entry

    return MatchResult(
        confidence=best_score * 0.7,
        matched_entry=best_entry,
        suggested_slug=best_entry.slug if best_entry else slug,
        reasoning="Fallback word-overlap match (API unavailable)",
    )
