import { describe, it, expect, vi } from "vitest";
import { matchSlug } from "../../src/core/matcher.js";
import {
  EXACT_MATCH_CONFIDENCE,
  DEFAULT_REDIRECT_THRESHOLD,
} from "../../src/core/constants.js";
import type {
  SitemapEntry,
  Config,
  LLMConfig,
  CallLLMFn,
} from "../../src/core/types.js";
import { loadTestCases, loadSitemaps, filterByTransform } from "../fixtures.js";

const allCases = loadTestCases();
const sitemaps = loadSitemaps();

const TEST_LLM_CONFIG: LLMConfig = {
  provider: "gemini",
  model: "gemini-2.5-flash-lite",
  api_key: "test-key",
  max_tokens: 300,
  temperature: 0.1,
};

const TEST_CONFIG: Config = {
  llm: TEST_LLM_CONFIG,
  thresholds: { redirect: DEFAULT_REDIRECT_THRESHOLD, log_unmatched: false },
  base_url: "https://example.com",
};

function getSitemap(source: string): SitemapEntry[] {
  const entries = sitemaps.get(source);
  if (!entries) return [];
  return entries.slice(0, 50).map((e) => ({
    slug: e.slug,
    title: e.title,
    url: e.url,
  }));
}

/** Create a mock LLM that returns canned responses for test cases with mock_llm_response. */
function createMockLLM(
  responses: Map<string, string>
): { fn: CallLLMFn; callCount: () => number } {
  let count = 0;
  const fn: CallLLMFn = async (_system, userPrompt, _config) => {
    count++;
    // Extract slug from "404 slug: /..." in the user prompt
    const match = userPrompt.match(/404 slug: \/(.+)\n/);
    const slug = match?.[1] || "";

    const response = responses.get(slug);
    if (response) return response;

    // Default: return low-confidence no-match
    return JSON.stringify({
      confidence: 0.1,
      matched_slug: null,
      reasoning: "No match found",
    });
  };
  return { fn, callCount: () => count };
}

describe("matchSlug integration", () => {
  it("returns exact match without calling LLM", async () => {
    // Use a known entry directly from the sitemap
    const sitemap: SitemapEntry[] = [
      {
        slug: "css-grid-guide",
        title: "CSS Grid Guide",
        url: "/css-grid-guide",
      },
    ];

    const mock = createMockLLM(new Map());

    // Case variant should match via normalisation
    const result = await matchSlug(
      "CSS-Grid-Guide",
      sitemap,
      TEST_CONFIG,
      mock.fn
    );

    expect(result.confidence).toBe(EXACT_MATCH_CONFIDENCE);
    expect(result.match_type).toBe("exact_after_normalisation");
    expect(mock.callCount()).toBe(0); // LLM was never called
  });

  it("returns semantic LLM match when mock returns high confidence", async () => {
    const sitemap: SitemapEntry[] = [
      {
        slug: "responsive-web-design",
        title: "Responsive Web Design",
        url: "/responsive-web-design",
      },
      {
        slug: "css-grid-layout",
        title: "CSS Grid Layout",
        url: "/css-grid-layout",
      },
    ];

    const mock = createMockLLM(
      new Map([
        [
          "mobile-friendly-design",
          JSON.stringify({
            confidence: 0.92,
            matched_slug: "responsive-web-design",
            reasoning: "Mobile-friendly design is semantically equivalent",
          }),
        ],
      ])
    );

    const result = await matchSlug(
      "mobile-friendly-design",
      sitemap,
      TEST_CONFIG,
      mock.fn
    );

    expect(result.match_type).toBe("semantic_llm");
    expect(result.confidence).toBe(0.92);
    expect(result.matched_entry?.slug).toBe("responsive-web-design");
    expect(mock.callCount()).toBe(1);
  });

  it("returns unmatched when LLM confidence is below threshold", async () => {
    const sitemap: SitemapEntry[] = [
      {
        slug: "css-animations",
        title: "CSS Animations",
        url: "/css-animations",
      },
    ];

    const mock = createMockLLM(
      new Map([
        [
          "quantum-physics-intro",
          JSON.stringify({
            confidence: 0.15,
            matched_slug: null,
            reasoning: "No relevant match",
          }),
        ],
      ])
    );

    const result = await matchSlug(
      "quantum-physics-intro",
      sitemap,
      TEST_CONFIG,
      mock.fn
    );

    expect(result.confidence).toBe(0.15);
    expect(result.matched_entry).toBeNull();
    expect(mock.callCount()).toBe(1);
  });

  it("propagates error when LLM throws", async () => {
    const sitemap: SitemapEntry[] = [
      {
        slug: "css-grid-guide",
        title: "CSS Grid Guide",
        url: "/css-grid-guide",
      },
    ];

    const errorLLM: CallLLMFn = async () => {
      throw new Error("API rate limit exceeded");
    };

    await expect(
      matchSlug("css-grid-tutorial", sitemap, TEST_CONFIG, errorLLM)
    ).rejects.toThrow("API rate limit exceeded");
  });

  it("propagates error when LLM returns malformed JSON", async () => {
    const sitemap: SitemapEntry[] = [
      {
        slug: "javascript-basics",
        title: "JavaScript Basics",
        url: "/javascript-basics",
      },
    ];

    const badLLM: CallLLMFn = async () => {
      return "This is not valid JSON at all";
    };

    await expect(
      matchSlug("javascript-fundamentals", sitemap, TEST_CONFIG, badLLM)
    ).rejects.toThrow();
  });

  it("returns no_match for empty slug", async () => {
    const sitemap = getSitemap("css-tricks");
    const mock = createMockLLM(new Map());

    const result = await matchSlug("", sitemap, TEST_CONFIG, mock.fn);

    expect(result.match_type).toBe("no_match");
    expect(result.confidence).toBe(0);
    expect(mock.callCount()).toBe(0);
  });
});
