import { SitemapEntry, MatchResult, Config } from "./types";
import { normalise, tokenise } from "./normalise";
import { callLLM } from "./llm";
import { SYSTEM_PROMPT, buildUserPrompt } from "./prompt";

/** Match a 404 slug against the sitemap. Tries exact, then LLM, then fallback. */
export async function matchSlug(
  slug: string,
  sitemap: SitemapEntry[],
  config: Config
): Promise<MatchResult> {
  const clean = normalise(slug);

  // 1. Exact match — free, instant
  const exact = sitemap.find((e) => normalise(e.slug) === clean);
  if (exact) {
    return {
      confidence: 1.0,
      matched_entry: exact,
      suggested_slug: exact.slug,
      reasoning: "Exact match after normalisation",
    };
  }

  // 2. LLM semantic match
  try {
    const userPrompt = buildUserPrompt(clean, sitemap);
    const text = await callLLM(SYSTEM_PROMPT, userPrompt, config.llm);
    const parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
    const matched = sitemap.find(
      (e) => normalise(e.slug) === normalise(parsed.matched_slug ?? "")
    );

    return {
      confidence: parsed.confidence,
      matched_entry: matched || null,
      suggested_slug: parsed.matched_slug || clean,
      reasoning: parsed.reasoning,
    };
  } catch (err) {
    console.error("[404-recovery] LLM error, using fallback:", err);
    return fallbackMatch(clean, sitemap);
  }
}

/** Cheap word-overlap fallback when the API is down */
function fallbackMatch(slug: string, sitemap: SitemapEntry[]): MatchResult {
  const words = tokenise(slug);
  let bestScore = 0;
  let bestEntry: SitemapEntry | null = null;

  for (const entry of sitemap) {
    const entryWords = tokenise(entry.slug);
    const overlap = words.filter((w) => entryWords.includes(w)).length;
    const score = overlap / Math.max(words.length, entryWords.length);
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  return {
    confidence: bestScore * 0.7,
    matched_entry: bestEntry,
    suggested_slug: bestEntry?.slug || slug,
    reasoning: "Fallback word-overlap match (API unavailable)",
  };
}
