import { describe, it, expect } from "vitest";
import { fallbackMatch } from "../../src/core/matcher.js";
import { FALLBACK_CONFIDENCE_DISCOUNT } from "../../src/core/constants.js";
import type { SitemapEntry } from "../../src/core/types.js";
import {
  loadTestCases,
  loadSitemaps,
  filterByTransform,
} from "../fixtures.js";

const allCases = loadTestCases();
const sitemaps = loadSitemaps();

/** Get a small sitemap subset for a given source. */
function getSitemap(source: string): SitemapEntry[] {
  const entries = sitemaps.get(source);
  if (!entries) return [];
  return entries.slice(0, 50).map((e) => ({
    slug: e.slug,
    title: e.title,
    url: e.url,
  }));
}

describe("fallbackMatch", () => {
  describe("extra word cases", () => {
    const cases = filterByTransform(allCases, "extra_word");

    it(`handles ${cases.length} extra word test cases`, () => {
      for (const tc of cases) {
        const sitemap = getSitemap(tc.sitemap_source);
        if (sitemap.length === 0) continue;

        const result = fallbackMatch(tc.input_slug, sitemap);

        // Confidence should be within the expected range
        expect(
          result.confidence,
          `case ${tc.id}: confidence ${result.confidence} should be in [${tc.confidence_range}]`
        ).toBeGreaterThanOrEqual(tc.confidence_range[0]);
        expect(result.confidence).toBeLessThanOrEqual(tc.confidence_range[1]);
      }
    });
  });

  describe("missing word cases", () => {
    const cases = filterByTransform(allCases, "missing_word");

    it(`handles ${cases.length} missing word test cases`, () => {
      for (const tc of cases) {
        const sitemap = getSitemap(tc.sitemap_source);
        if (sitemap.length === 0) continue;

        const result = fallbackMatch(tc.input_slug, sitemap);

        expect(
          result.confidence,
          `case ${tc.id}: confidence ${result.confidence} should be in [${tc.confidence_range}]`
        ).toBeGreaterThanOrEqual(tc.confidence_range[0]);
        expect(result.confidence).toBeLessThanOrEqual(tc.confidence_range[1]);
      }
    });
  });

  describe("word reorder cases", () => {
    const cases = filterByTransform(allCases, "word_reorder");

    it(`handles ${cases.length} word reorder test cases`, () => {
      for (const tc of cases) {
        const sitemap = getSitemap(tc.sitemap_source);
        if (sitemap.length === 0) continue;

        const result = fallbackMatch(tc.input_slug, sitemap);

        expect(
          result.confidence,
          `case ${tc.id}: confidence ${result.confidence} should be in [${tc.confidence_range}]`
        ).toBeGreaterThanOrEqual(tc.confidence_range[0]);
        expect(result.confidence).toBeLessThanOrEqual(tc.confidence_range[1]);
      }
    });
  });

  it("never exceeds the fallback confidence discount", () => {
    const sitemap = getSitemap("css-tricks");
    const allFallbackCases = [
      ...filterByTransform(allCases, "extra_word"),
      ...filterByTransform(allCases, "missing_word"),
      ...filterByTransform(allCases, "word_reorder"),
    ];

    for (const tc of allFallbackCases) {
      if (tc.sitemap_source !== "css-tricks") continue;
      const result = fallbackMatch(tc.input_slug, sitemap);
      expect(
        result.confidence,
        `case ${tc.id}: confidence should never exceed ${FALLBACK_CONFIDENCE_DISCOUNT}`
      ).toBeLessThanOrEqual(FALLBACK_CONFIDENCE_DISCOUNT);
    }
  });

  it("returns no_match for completely unrelated slugs", () => {
    const sitemap = getSitemap("css-tricks");
    const result = fallbackMatch("quantum-computing-pizza-recipe", sitemap);
    expect(result.match_type).toBe("no_match");
    expect(result.confidence).toBe(0);
  });

  it("returns no_match for empty slug", () => {
    const sitemap = getSitemap("css-tricks");
    const result = fallbackMatch("", sitemap);
    expect(result.match_type).toBe("no_match");
  });

  it("returns match_type word_overlap_fallback when there is overlap", () => {
    const sitemap: SitemapEntry[] = [
      { slug: "css-grid-guide", title: "CSS Grid Guide", url: "/css-grid-guide" },
    ];
    const result = fallbackMatch("css-grid-tutorial", sitemap);
    expect(result.match_type).toBe("word_overlap_fallback");
    expect(result.confidence).toBeGreaterThan(0);
    expect(result.matched_entry?.slug).toBe("css-grid-guide");
  });
});
