import { describe, it, expect, beforeAll } from "vitest";
import { matchSlug } from "../../src/core/matcher.js";
import { DEFAULT_REDIRECT_THRESHOLD } from "../../src/core/constants.js";
import type { SitemapEntry, Config } from "../../src/core/types.js";
import { loadSitemaps } from "../fixtures.js";

const HAS_API_KEY = !!process.env.GEMINI_API_KEY;

/** Delay between API calls to avoid rate limiting, in ms. */
const E2E_DELAY_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const sitemaps = loadSitemaps();

function getConfig(): Config {
  return {
    llm: {
      provider: "gemini",
      model: "gemini-2.5-flash-lite",
      api_key: process.env.GEMINI_API_KEY!,
      max_tokens: 300,
      temperature: 0.1,
    },
    thresholds: { redirect: DEFAULT_REDIRECT_THRESHOLD, log_unmatched: false },
    base_url: "https://example.com",
  };
}

function getSitemap(source: string): SitemapEntry[] {
  const entries = sitemaps.get(source);
  if (!entries) return [];
  return entries.slice(0, 50).map((e) => ({
    slug: e.slug,
    title: e.title,
    url: e.url,
  }));
}

describe.skipIf(!HAS_API_KEY)("E2E: Live Gemini matching", () => {
  const config = HAS_API_KEY ? getConfig() : ({} as Config);
  const sitemap = getSitemap("css-tricks");

  it("matches a semantically similar slug", async () => {
    const result = await matchSlug(
      "complete-guide-to-css-animations",
      sitemap,
      config
    );
    // Should find something related to CSS
    expect(result.confidence).toBeGreaterThan(0.3);
    await sleep(E2E_DELAY_MS);
  });

  it("returns high confidence for near-exact match", async () => {
    // Pick an actual slug from the sitemap and slightly modify it
    if (sitemap.length === 0) return;
    const actual = sitemap[0];
    const modified = `${actual.slug}-guide`;

    const result = await matchSlug(modified, sitemap, config);
    expect(result.confidence).toBeGreaterThan(0.4);
    await sleep(E2E_DELAY_MS);
  });

  it("returns low confidence for unrelated slug", async () => {
    const result = await matchSlug(
      "best-pizza-recipe-new-york-style",
      sitemap,
      config
    );
    expect(result.confidence).toBeLessThan(DEFAULT_REDIRECT_THRESHOLD);
    await sleep(E2E_DELAY_MS);
  });

  it("exact match bypasses LLM entirely", async () => {
    if (sitemap.length === 0) return;
    const actual = sitemap[0];

    const result = await matchSlug(actual.slug, sitemap, config);
    expect(result.confidence).toBe(1.0);
    expect(result.match_type).toBe("exact");
  });

  it("normalisation match bypasses LLM", async () => {
    if (sitemap.length === 0) return;
    const actual = sitemap[0];

    const result = await matchSlug(
      actual.slug.toUpperCase() + ".html",
      sitemap,
      config
    );
    expect(result.confidence).toBe(1.0);
    expect(result.match_type).toBe("exact_after_normalisation");
  });
});
