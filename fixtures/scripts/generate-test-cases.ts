/**
 * generate-test-cases.ts
 *
 * Reads per-source sitemap JSON fixtures, applies deterministic transforms,
 * optionally generates semantic/synonym test cases via the Gemini API, adds
 * hardcoded edge cases, and writes the final cross-language test-cases.json.
 */

import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import type { SitemapEntry } from "./fetch-sitemaps.js";
import {
  type TestCase,
  DETERMINISTIC_TRANSFORMS,
  emptySlug,
  EMPTY_SLUG_VARIANT_COUNT,
} from "./transforms.js";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SITEMAPS_DIR = join(__dirname, "..", "sitemaps");
const OUTPUT_PATH = join(__dirname, "..", "test-cases.json");

/** Number of sitemap entries to sample per source for deterministic transforms */
const SAMPLE_SIZE_PER_SOURCE = 40;

/** Target test cases to generate per transform category per sitemap source */
const CASES_PER_TRANSFORM_PER_SOURCE = 10;

/** Number of entries per source to use for semantic/synonym generation */
const SEMANTIC_ENTRIES_PER_SOURCE = 10;

/** Number of hardcoded edge cases to include */
const HARDCODED_EDGE_CASE_COUNT = 20;

/** Delay between Gemini API calls in milliseconds */
const GEMINI_CALL_DELAY_MS = 500;

/** Gemini model identifier */
const GEMINI_MODEL = "gemini-2.5-flash-lite";

/** Gemini generation temperature (low for determinism) */
const GEMINI_TEMPERATURE = 0.1;

/** Gemini API base URL */
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

/** Confidence range for semantic/synonym LLM-generated test cases */
const CONFIDENCE_SEMANTIC: [number, number] = [0.6, 0.95];

/** Confidence range for no-match cases */
const CONFIDENCE_NO_MATCH: [number, number] = [0.0, 0.3];

/** Confidence range for empty/pathological cases */
const CONFIDENCE_EMPTY: [number, number] = [0.0, 0.0];

/** Maximum slug length for the "very long slug" edge case */
const VERY_LONG_SLUG_LENGTH = 2000;

/** Threshold at which path traversal patterns repeat */
const PATH_TRAVERSAL_DEPTH = 10;

/** Source prefix mappings for ID generation */
const SOURCE_PREFIXES: Record<string, string> = {
  "smashing-magazine": "sm",
  "css-tricks": "ct",
  techcrunch: "tc",
  nextjs: "nj",
  "hubspot-blog": "hb",
};

const EDGE_CASE_PREFIX = "edge";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Deterministic sample of `count` items from an array.
 * Uses a strided selection rather than randomness so repeated runs
 * produce identical output.
 */
function deterministicSample<T>(items: T[], count: number): T[] {
  if (items.length <= count) return [...items];
  const stride = items.length / count;
  const result: T[] = [];
  for (let i = 0; i < count; i++) {
    result.push(items[Math.floor(i * stride)]);
  }
  return result;
}

function padId(num: number): string {
  return String(num).padStart(3, "0");
}

// ---------------------------------------------------------------------------
// Sitemap loading
// ---------------------------------------------------------------------------

async function loadAllSitemaps(): Promise<Map<string, SitemapEntry[]>> {
  const files = await readdir(SITEMAPS_DIR);
  const jsonFiles = files.filter((f) => f.endsWith(".json")).sort();

  const result = new Map<string, SitemapEntry[]>();

  for (const file of jsonFiles) {
    const sourceName = file.replace(".json", "");
    const raw = await readFile(join(SITEMAPS_DIR, file), "utf-8");
    const entries: SitemapEntry[] = JSON.parse(raw);
    result.set(sourceName, entries);
    console.log(`[generate] Loaded ${entries.length} entries from ${file}`);
  }

  return result;
}

// ---------------------------------------------------------------------------
// Deterministic transform generation
// ---------------------------------------------------------------------------

function generateDeterministicCases(
  sourceName: string,
  entries: SitemapEntry[]
): TestCase[] {
  const sampled = deterministicSample(entries, SAMPLE_SIZE_PER_SOURCE);
  const cases: TestCase[] = [];

  for (const transform of DETERMINISTIC_TRANSFORMS) {
    // Pick a subset of sampled entries for this transform
    const subset = deterministicSample(sampled, CASES_PER_TRANSFORM_PER_SOURCE);
    for (const entry of subset) {
      cases.push(transform.fn(entry));
    }
  }

  // Empty slug variants — one per empty variant, attributed to this source
  for (let v = 0; v < EMPTY_SLUG_VARIANT_COUNT; v++) {
    cases.push(emptySlug(sourceName, v));
  }

  return cases;
}

// ---------------------------------------------------------------------------
// Semantic / Synonym generation via Gemini
// ---------------------------------------------------------------------------

interface GeminiHallucination {
  hallucinated_slug: string;
  reasoning: string;
}

async function callGemini(
  slug: string,
  title: string,
  apiKey: string
): Promise<GeminiHallucination[]> {
  const prompt = `Given the URL slug '${slug}' with title '${title}', generate 3 realistic alternative slugs that an AI might hallucinate when trying to link to this content. Return JSON array of {"hallucinated_slug", "reasoning"}.`;

  const url = `${GEMINI_API_BASE}/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: GEMINI_TEMPERATURE,
      responseMimeType: "application/json",
    },
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${errText}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };

  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("No text in Gemini response");
  }

  // Parse the JSON array from the response
  const parsed: GeminiHallucination[] = JSON.parse(text);
  return parsed;
}

async function generateSemanticCases(
  sourceName: string,
  entries: SitemapEntry[],
  apiKey: string
): Promise<TestCase[]> {
  const sampled = deterministicSample(entries, SEMANTIC_ENTRIES_PER_SOURCE);
  const cases: TestCase[] = [];

  const midConfidence = (CONFIDENCE_SEMANTIC[0] + CONFIDENCE_SEMANTIC[1]) / 2;

  for (const entry of sampled) {
    try {
      const hallucinations = await callGemini(
        entry.slug,
        entry.title,
        apiKey
      );

      for (const h of hallucinations) {
        cases.push({
          id: "",
          input_slug: h.hallucinated_slug,
          sitemap_source: entry.source,
          transform: "semantic_llm",
          expected_match: {
            slug: entry.slug,
            match_type: "word_overlap_fallback",
          },
          confidence_range: CONFIDENCE_SEMANTIC,
          mock_llm_response: {
            confidence: midConfidence,
            matched_slug: entry.slug,
            reasoning: h.reasoning,
          },
          tags: ["semantic", "llm_generated"],
        });
      }

      await sleep(GEMINI_CALL_DELAY_MS);
    } catch (err) {
      console.warn(
        `[generate] WARNING: Gemini call failed for slug "${entry.slug}": ${err}`
      );
    }
  }

  return cases;
}

// ---------------------------------------------------------------------------
// Hardcoded edge cases
// ---------------------------------------------------------------------------

function generateEdgeCases(): TestCase[] {
  const cases: TestCase[] = [];

  const edgeSlugs: {
    input: string;
    transform: string;
    tags: string[];
    confidenceRange: [number, number];
  }[] = [
    // Empty / whitespace
    { input: "", transform: "empty_slug", tags: ["empty"], confidenceRange: CONFIDENCE_EMPTY },
    { input: "   ", transform: "empty_slug", tags: ["whitespace"], confidenceRange: CONFIDENCE_EMPTY },
    { input: "/", transform: "empty_slug", tags: ["single_slash"], confidenceRange: CONFIDENCE_EMPTY },
    { input: "///", transform: "empty_slug", tags: ["multi_slash"], confidenceRange: CONFIDENCE_EMPTY },

    // Very long slug
    {
      input: "a-".repeat(VERY_LONG_SLUG_LENGTH / 2).slice(0, VERY_LONG_SLUG_LENGTH),
      transform: "long_slug",
      tags: ["long_input"],
      confidenceRange: CONFIDENCE_NO_MATCH,
    },

    // Unicode
    { input: "caf\u00e9-design-patterns", transform: "unicode", tags: ["unicode", "accented"], confidenceRange: CONFIDENCE_NO_MATCH },
    { input: "\u30C7\u30B6\u30A4\u30F3-\u30D1\u30BF\u30FC\u30F3", transform: "unicode", tags: ["unicode", "cjk"], confidenceRange: CONFIDENCE_NO_MATCH },
    { input: "\u043F\u0440\u043E\u0435\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435-\u0441\u0438\u0441\u0442\u0435\u043C", transform: "unicode", tags: ["unicode", "cyrillic"], confidenceRange: CONFIDENCE_NO_MATCH },
    { input: "design\u200Bpatterns", transform: "unicode", tags: ["unicode", "zero_width"], confidenceRange: CONFIDENCE_NO_MATCH },
    { input: "design\u00ADpatterns", transform: "unicode", tags: ["unicode", "soft_hyphen"], confidenceRange: CONFIDENCE_NO_MATCH },

    // Path traversal attempts
    {
      input: "../".repeat(PATH_TRAVERSAL_DEPTH) + "etc/passwd",
      transform: "path_traversal",
      tags: ["security", "traversal"],
      confidenceRange: CONFIDENCE_NO_MATCH,
    },
    { input: "..%2F..%2Fetc%2Fpasswd", transform: "path_traversal", tags: ["security", "encoded_traversal"], confidenceRange: CONFIDENCE_NO_MATCH },
    { input: "%00null-byte-injection", transform: "null_byte", tags: ["security", "null_byte"], confidenceRange: CONFIDENCE_NO_MATCH },

    // Special characters
    { input: "<script>alert(1)</script>", transform: "xss_attempt", tags: ["security", "xss"], confidenceRange: CONFIDENCE_NO_MATCH },
    { input: "slug-with-'quotes'-and-\"doubles\"", transform: "special_chars", tags: ["special_characters", "quotes"], confidenceRange: CONFIDENCE_NO_MATCH },
    { input: "slug?param=value&other=123", transform: "query_string", tags: ["special_characters", "query_params"], confidenceRange: CONFIDENCE_NO_MATCH },
    { input: "slug#fragment-anchor", transform: "fragment", tags: ["special_characters", "fragment"], confidenceRange: CONFIDENCE_NO_MATCH },

    // Numeric and date-like
    { input: "12345", transform: "numeric_only", tags: ["numeric"], confidenceRange: CONFIDENCE_NO_MATCH },
    { input: "2024-01-15", transform: "date_only", tags: ["date_format"], confidenceRange: CONFIDENCE_NO_MATCH },

    // Single character
    { input: "a", transform: "single_char", tags: ["minimal_input"], confidenceRange: CONFIDENCE_NO_MATCH },
  ];

  for (const edge of edgeSlugs.slice(0, HARDCODED_EDGE_CASE_COUNT)) {
    cases.push({
      id: "",
      input_slug: edge.input,
      sitemap_source: "edge",
      transform: edge.transform,
      expected_match: null,
      confidence_range: edge.confidenceRange,
      mock_llm_response: null,
      tags: ["edge_case", ...edge.tags],
    });
  }

  return cases;
}

// ---------------------------------------------------------------------------
// ID assignment
// ---------------------------------------------------------------------------

function assignIds(cases: TestCase[]): void {
  const counters = new Map<string, number>();

  for (const tc of cases) {
    const prefix =
      SOURCE_PREFIXES[tc.sitemap_source] ??
      (tc.sitemap_source === "edge" ? EDGE_CASE_PREFIX : tc.sitemap_source.slice(0, 2));

    const current = (counters.get(prefix) ?? 0) + 1;
    counters.set(prefix, current);
    tc.id = `${prefix}-${padId(current)}`;
  }
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

function printSummary(cases: TestCase[]): void {
  console.log("\n=== Test Case Summary ===");
  console.log(`Total cases: ${cases.length}`);

  const byMatchType = new Map<string, number>();
  const bySource = new Map<string, number>();
  const byTransform = new Map<string, number>();

  for (const tc of cases) {
    const matchType = tc.expected_match?.match_type ?? "no_match";
    byMatchType.set(matchType, (byMatchType.get(matchType) ?? 0) + 1);
    bySource.set(tc.sitemap_source, (bySource.get(tc.sitemap_source) ?? 0) + 1);
    byTransform.set(tc.transform, (byTransform.get(tc.transform) ?? 0) + 1);
  }

  console.log("\nBy match type:");
  for (const [type, count] of [...byMatchType.entries()].sort()) {
    console.log(`  ${type}: ${count}`);
  }

  console.log("\nBy source:");
  for (const [source, count] of [...bySource.entries()].sort()) {
    console.log(`  ${source}: ${count}`);
  }

  console.log("\nBy transform:");
  for (const [transform, count] of [...byTransform.entries()].sort()) {
    console.log(`  ${transform}: ${count}`);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const allSitemaps = await loadAllSitemaps();

  if (allSitemaps.size === 0) {
    console.error(
      "[generate] No sitemap JSON files found. Run `npm run fetch` first."
    );
    process.exit(1);
  }

  const allCases: TestCase[] = [];

  // 1. Deterministic transforms per source
  for (const [sourceName, entries] of allSitemaps) {
    console.log(
      `[generate] Generating deterministic cases for ${sourceName}...`
    );
    const cases = generateDeterministicCases(sourceName, entries);
    allCases.push(...cases);
  }

  // 2. Semantic / synonym cases via Gemini (optional)
  const geminiApiKey = process.env.GEMINI_API_KEY;
  if (geminiApiKey) {
    console.log("[generate] GEMINI_API_KEY found, generating semantic cases...");
    for (const [sourceName, entries] of allSitemaps) {
      console.log(`[generate] Semantic generation for ${sourceName}...`);
      const semanticCases = await generateSemanticCases(
        sourceName,
        entries,
        geminiApiKey
      );
      allCases.push(...semanticCases);
    }
  } else {
    console.warn(
      "[generate] WARNING: GEMINI_API_KEY not set. Skipping semantic/synonym test case generation."
    );
  }

  // 3. Hardcoded edge cases
  console.log("[generate] Adding hardcoded edge cases...");
  allCases.push(...generateEdgeCases());

  // 4. Sort for determinism: by source, then transform, then input_slug
  allCases.sort((a, b) => {
    const sourceCmp = a.sitemap_source.localeCompare(b.sitemap_source);
    if (sourceCmp !== 0) return sourceCmp;
    const transformCmp = a.transform.localeCompare(b.transform);
    if (transformCmp !== 0) return transformCmp;
    return a.input_slug.localeCompare(b.input_slug);
  });

  // 5. Assign sequential IDs
  assignIds(allCases);

  // 6. Write output
  await writeFile(OUTPUT_PATH, JSON.stringify(allCases, null, 2) + "\n");
  console.log(`[generate] Wrote ${allCases.length} test cases to ${OUTPUT_PATH}`);

  // 7. Print summary
  printSummary(allCases);
}

main().catch((err) => {
  console.error("[generate] Fatal error:", err);
  process.exit(1);
});
