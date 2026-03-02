/**
 * transforms.ts
 *
 * Deterministic transform functions that take a SitemapEntry and produce
 * hallucinated slugs mimicking real-world 404 scenarios. Each transform
 * returns one or more TestCase objects with expected match metadata.
 */

import type { SitemapEntry } from "./fetch-sitemaps.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ExpectedMatch {
  slug: string;
  match_type: string;
}

export interface MockLlmResponse {
  confidence: number;
  matched_slug: string | null;
  reasoning: string;
}

export interface TestCase {
  id: string;
  input_slug: string;
  sitemap_source: string;
  transform: string;
  expected_match: ExpectedMatch | null;
  confidence_range: [number, number];
  mock_llm_response: MockLlmResponse | null;
  tags: string[];
}

// ---------------------------------------------------------------------------
// Confidence range constants
// ---------------------------------------------------------------------------

const CONFIDENCE_EXACT: [number, number] = [0.95, 1.0];
const CONFIDENCE_WORD_OVERLAP: [number, number] = [0.0, 0.7];
const CONFIDENCE_NO_MATCH: [number, number] = [0.0, 0.3];
const CONFIDENCE_EMPTY: [number, number] = [0.0, 0.0];

// ---------------------------------------------------------------------------
// Match type constants
// ---------------------------------------------------------------------------

const MATCH_EXACT_NORMALISED = "exact_after_normalisation";
const MATCH_WORD_OVERLAP = "word_overlap_fallback";

// ---------------------------------------------------------------------------
// Transform selection constants
// ---------------------------------------------------------------------------

/** File extensions appended by the extension_variant transform */
const FILE_EXTENSIONS = [".html", ".php", ".asp"] as const;

/** Unrelated slugs used by the no_match transform */
const UNRELATED_SLUGS = [
  "best-pizza-recipe",
  "quantum-computing-basics",
  "gardening-tips-spring",
  "how-to-train-your-dog",
  "top-ten-hiking-trails",
  "sourdough-bread-recipe",
  "learn-to-play-guitar",
  "home-plumbing-repair",
  "vintage-car-restoration",
  "beginner-yoga-poses",
  "indoor-herb-garden",
  "diy-woodworking-projects",
] as const;

/** Suffixes appended by the extra_word transform */
const EXTRA_WORD_SUFFIXES = [
  "-guide",
  "-tutorial",
  "-2024",
  "-tips",
  "-examples",
] as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Deterministic pseudo-random index from a seed string.
 * Uses a simple DJB2-style hash to stay fully deterministic.
 */
function hashIndex(seed: string, mod: number): number {
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 33) ^ seed.charCodeAt(i);
  }
  return Math.abs(hash) % mod;
}

function buildExactCase(
  entry: SitemapEntry,
  inputSlug: string,
  transform: string,
  tags: string[] = []
): TestCase {
  return {
    id: "", // assigned later
    input_slug: inputSlug,
    sitemap_source: entry.source,
    transform,
    expected_match: {
      slug: entry.slug,
      match_type: MATCH_EXACT_NORMALISED,
    },
    confidence_range: CONFIDENCE_EXACT,
    mock_llm_response: null,
    tags: ["normalisation", transform, ...tags],
  };
}

function buildWordOverlapCase(
  entry: SitemapEntry,
  inputSlug: string,
  transform: string,
  reasoning: string,
  tags: string[] = []
): TestCase {
  const midConfidence =
    (CONFIDENCE_WORD_OVERLAP[0] + CONFIDENCE_WORD_OVERLAP[1]) / 2;

  return {
    id: "",
    input_slug: inputSlug,
    sitemap_source: entry.source,
    transform,
    expected_match: {
      slug: entry.slug,
      match_type: MATCH_WORD_OVERLAP,
    },
    confidence_range: CONFIDENCE_WORD_OVERLAP,
    mock_llm_response: {
      confidence: midConfidence,
      matched_slug: entry.slug,
      reasoning,
    },
    tags: ["word_overlap", transform, ...tags],
  };
}

function buildNoMatchCase(
  inputSlug: string,
  source: string,
  transform: string,
  confidenceRange: [number, number] = CONFIDENCE_NO_MATCH,
  tags: string[] = []
): TestCase {
  return {
    id: "",
    input_slug: inputSlug,
    sitemap_source: source,
    transform,
    expected_match: null,
    confidence_range: confidenceRange,
    mock_llm_response: null,
    tags: ["no_match", transform, ...tags],
  };
}

// ---------------------------------------------------------------------------
// Transform functions
// ---------------------------------------------------------------------------

export function extensionVariant(entry: SitemapEntry): TestCase {
  const ext = FILE_EXTENSIONS[hashIndex(entry.slug, FILE_EXTENSIONS.length)];
  return buildExactCase(entry, entry.slug + ext, "extension_variant", [
    "file_extension",
  ]);
}

export function caseVariant(entry: SitemapEntry): TestCase {
  const variant = hashIndex(entry.slug, 3);
  let input: string;
  if (variant === 0) {
    input = entry.slug.toUpperCase();
  } else if (variant === 1) {
    // Title Case
    input = entry.slug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join("-");
  } else {
    // mIxEd CaSe — alternate char casing
    input = entry.slug
      .split("")
      .map((ch, i) => (i % 2 === 0 ? ch.toLowerCase() : ch.toUpperCase()))
      .join("");
  }
  return buildExactCase(entry, input, "case_variant", ["casing"]);
}

export function separatorVariant(entry: SitemapEntry): TestCase {
  const useUnderscores = hashIndex(entry.slug, 2) === 0;
  const input = useUnderscores
    ? entry.slug.replace(/-/g, "_")
    : entry.slug.replace(/-/g, ".");
  return buildExactCase(entry, input, "separator_variant", ["separator"]);
}

export function urlEncoded(entry: SitemapEntry): TestCase {
  // Encode hyphens as %2D
  const input = entry.slug.replace(/-/g, "%2D");
  return buildExactCase(entry, input, "url_encoded", ["encoding"]);
}

export function datePrefix(entry: SitemapEntry): TestCase {
  const useShort = hashIndex(entry.slug, 2) === 0;
  const prefix = useShort ? "2024/05/" : "2024/05/15/";
  return buildExactCase(entry, prefix + entry.slug, "date_prefix", [
    "date_prefix",
  ]);
}

export function trailingSlash(entry: SitemapEntry): TestCase {
  const variant = hashIndex(entry.slug, 3);
  let input: string;
  if (variant === 0) {
    input = entry.slug + "/";
  } else if (variant === 1) {
    input = entry.slug + "//";
  } else {
    // Add leading slash
    input = "/" + entry.slug + "/";
  }
  return buildExactCase(entry, input, "trailing_slash", ["slashes"]);
}

export function extraWord(entry: SitemapEntry): TestCase {
  const suffix =
    EXTRA_WORD_SUFFIXES[hashIndex(entry.slug, EXTRA_WORD_SUFFIXES.length)];
  const input = entry.slug + suffix;
  return buildWordOverlapCase(
    entry,
    input,
    "extra_word",
    `Slug "${input}" appears to be "${entry.slug}" with an extra suffix "${suffix}". The core content matches.`,
    ["extra_suffix"]
  );
}

export function missingWord(entry: SitemapEntry): TestCase {
  const words = entry.slug.split("-");
  if (words.length < 2) {
    // Can't remove a word from a single-word slug; still produce a case
    return buildWordOverlapCase(
      entry,
      entry.slug.slice(0, Math.max(1, entry.slug.length - 2)),
      "missing_word",
      `Slug appears to be a truncated version of "${entry.slug}".`,
      ["truncated"]
    );
  }
  const removeFirst = hashIndex(entry.slug, 2) === 0;
  const input = removeFirst
    ? words.slice(1).join("-")
    : words.slice(0, -1).join("-");
  const removedWord = removeFirst ? words[0] : words.at(-1);
  return buildWordOverlapCase(
    entry,
    input,
    "missing_word",
    `Slug "${input}" is missing the word "${removedWord}" compared to "${entry.slug}". Likely the same content.`,
    ["partial"]
  );
}

export function wordReorder(entry: SitemapEntry): TestCase {
  const words = entry.slug.split("-");
  if (words.length < 2) {
    // Nothing to reorder — reverse the whole thing character-wise
    const input = words[0].split("").reverse().join("");
    return buildWordOverlapCase(
      entry,
      input,
      "word_reorder",
      `Slug "${input}" looks like a reordered form of "${entry.slug}".`,
      ["reorder"]
    );
  }
  // Swap first and last words
  const reordered = [...words];
  const first = reordered[0];
  reordered[0] = reordered[reordered.length - 1];
  reordered[reordered.length - 1] = first;
  const input = reordered.join("-");
  return buildWordOverlapCase(
    entry,
    input,
    "word_reorder",
    `Slug "${input}" has the same words as "${entry.slug}" but in a different order. Likely refers to the same content.`,
    ["reorder"]
  );
}

export function noMatch(entry: SitemapEntry): TestCase {
  const slug =
    UNRELATED_SLUGS[hashIndex(entry.slug, UNRELATED_SLUGS.length)];
  return buildNoMatchCase(slug, entry.source, "no_match", CONFIDENCE_NO_MATCH, [
    "unrelated",
  ]);
}

export function emptySlug(source: string, variant: number): TestCase {
  const inputs = ["", "   ", "/", "///", " / / "];
  const input = inputs[variant % inputs.length];
  return buildNoMatchCase(input, source, "empty_slug", CONFIDENCE_EMPTY, [
    "edge_case",
    "empty",
  ]);
}

// ---------------------------------------------------------------------------
// Registry of all transform functions (excluding emptySlug which is special)
// ---------------------------------------------------------------------------

export type TransformFn = (entry: SitemapEntry) => TestCase;

export const DETERMINISTIC_TRANSFORMS: { name: string; fn: TransformFn }[] = [
  { name: "extension_variant", fn: extensionVariant },
  { name: "case_variant", fn: caseVariant },
  { name: "separator_variant", fn: separatorVariant },
  { name: "url_encoded", fn: urlEncoded },
  { name: "date_prefix", fn: datePrefix },
  { name: "trailing_slash", fn: trailingSlash },
  { name: "extra_word", fn: extraWord },
  { name: "missing_word", fn: missingWord },
  { name: "word_reorder", fn: wordReorder },
  { name: "no_match", fn: noMatch },
];

/** Number of empty-slug edge-case variants */
export const EMPTY_SLUG_VARIANT_COUNT = 5;
