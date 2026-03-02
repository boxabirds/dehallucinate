import {
  EXACT_MATCH_CONFIDENCE,
  FALLBACK_CONFIDENCE_DISCOUNT,
} from './constants.js';
import { callLLM, stripMarkdownFences } from './llm.js';
import { normalise, tokenise } from './normalise.js';
import { SYSTEM_PROMPT, buildUserPrompt } from './prompt.js';
import type {
  CallLLMFn,
  Config,
  LLMMatchResponse,
  MatchResult,
  SitemapEntry,
} from './types.js';

/**
 * Match a 404 slug against a sitemap.
 *
 * Strategy order:
 *   1. Exact match (free, instant)
 *   2. LLM semantic match
 *   3. Word-overlap fallback
 *
 * @param callLLMFn  Injectable LLM caller — defaults to the real Gemini caller.
 *                   Pass a stub for unit tests without vi.mock.
 */
export async function matchSlug(
  slug: string,
  sitemap: SitemapEntry[],
  config: Config,
  callLLMFn: CallLLMFn = callLLM,
): Promise<MatchResult> {
  const normalised = normalise(slug);

  if (!normalised) {
    return {
      confidence: 0,
      matched_entry: null,
      suggested_slug: null,
      reasoning: 'Empty slug after normalisation',
      match_type: 'no_match',
    };
  }

  // ── Step 1: Exact match ──────────────────────────────────────────
  const rawExact = sitemap.find((e) => e.slug === slug);
  if (rawExact) {
    return {
      confidence: EXACT_MATCH_CONFIDENCE,
      matched_entry: rawExact,
      suggested_slug: rawExact.slug,
      reasoning: 'Exact match on raw slug',
      match_type: 'exact',
    };
  }

  const normalisedExact = sitemap.find(
    (e) => normalise(e.slug) === normalised,
  );
  if (normalisedExact) {
    return {
      confidence: EXACT_MATCH_CONFIDENCE,
      matched_entry: normalisedExact,
      suggested_slug: normalisedExact.slug,
      reasoning: 'Exact match after normalisation',
      match_type: 'exact_after_normalisation',
    };
  }

  // ── Step 2: LLM semantic match ───────────────────────────────────
  const userPrompt = buildUserPrompt(normalised, sitemap);
  const rawText = await callLLMFn(SYSTEM_PROMPT, userPrompt, config.llm);
  const cleaned = stripMarkdownFences(rawText);
  const parsed: LLMMatchResponse = JSON.parse(cleaned);

  const matchedEntry = parsed.matched_slug
    ? sitemap.find(
        (e) => normalise(e.slug) === normalise(parsed.matched_slug!),
      ) ?? null
    : null;

  return {
    confidence: parsed.confidence,
    matched_entry: matchedEntry,
    suggested_slug: parsed.matched_slug ?? normalised,
    reasoning: parsed.reasoning,
    match_type: 'semantic_llm',
  };
}

/**
 * Cheap word-overlap fallback when the LLM is unavailable.
 *
 * Scores each sitemap entry by token intersection / max(tokens_a, tokens_b),
 * discounted by FALLBACK_CONFIDENCE_DISCOUNT.
 */
export function fallbackMatch(
  slug: string,
  sitemap: SitemapEntry[],
): MatchResult {
  const inputTokens = tokenise(slug);
  let bestScore = 0;
  let bestEntry: SitemapEntry | null = null;

  for (const entry of sitemap) {
    const entryTokens = tokenise(entry.slug);
    const overlap = inputTokens.filter((t) => entryTokens.includes(t)).length;
    const denominator = Math.max(inputTokens.length, entryTokens.length);

    // Avoid division by zero when both sides have no tokens
    const score = denominator > 0 ? overlap / denominator : 0;

    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  const confidence = bestScore * FALLBACK_CONFIDENCE_DISCOUNT;

  if (bestEntry === null || confidence === 0) {
    return {
      confidence: 0,
      matched_entry: null,
      suggested_slug: null,
      reasoning: 'No match found via word overlap',
      match_type: 'no_match',
    };
  }

  return {
    confidence,
    matched_entry: bestEntry,
    suggested_slug: bestEntry.slug,
    reasoning: 'Fallback word-overlap match (LLM unavailable)',
    match_type: 'word_overlap_fallback',
  };
}
