/**
 * Shared fixture loader for tests.
 * Reads test-cases.json and sitemap JSON files from the fixtures directory.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

const FIXTURES_DIR =
  process.env.DEHALLUCINATE_FIXTURES_PATH ||
  resolve(__dirname, "../../../fixtures");

export interface FixtureTestCase {
  id: string;
  input_slug: string;
  sitemap_source: string;
  transform: string;
  expected_match: {
    slug: string;
    match_type: string;
  } | null;
  confidence_range: [number, number];
  mock_llm_response: {
    confidence: number;
    matched_slug: string | null;
    reasoning: string;
  } | null;
  tags: string[];
}

export interface FixtureSitemapEntry {
  slug: string;
  title: string;
  url: string;
  source: string;
}

let _testCases: FixtureTestCase[] | null = null;
let _sitemaps: Map<string, FixtureSitemapEntry[]> | null = null;

export function loadTestCases(): FixtureTestCase[] {
  if (!_testCases) {
    const raw = readFileSync(join(FIXTURES_DIR, "test-cases.json"), "utf-8");
    _testCases = JSON.parse(raw);
  }
  return _testCases!;
}

export function loadSitemaps(): Map<string, FixtureSitemapEntry[]> {
  if (!_sitemaps) {
    _sitemaps = new Map();
    const dir = join(FIXTURES_DIR, "sitemaps");
    for (const file of readdirSync(dir)) {
      if (!file.endsWith(".json")) continue;
      const source = file.replace(".json", "");
      const raw = readFileSync(join(dir, file), "utf-8");
      _sitemaps.set(source, JSON.parse(raw));
    }
  }
  return _sitemaps;
}

export function filterByTags(
  cases: FixtureTestCase[],
  ...tags: string[]
): FixtureTestCase[] {
  return cases.filter((tc) => tags.some((tag) => tc.tags.includes(tag)));
}

export function filterByMatchType(
  cases: FixtureTestCase[],
  matchType: string
): FixtureTestCase[] {
  return cases.filter(
    (tc) =>
      tc.expected_match?.match_type === matchType ||
      (matchType === "no_match" && tc.expected_match === null)
  );
}

export function filterByTransform(
  cases: FixtureTestCase[],
  transform: string
): FixtureTestCase[] {
  return cases.filter((tc) => tc.transform === transform);
}
