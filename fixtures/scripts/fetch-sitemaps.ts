/**
 * fetch-sitemaps.ts
 *
 * Downloads real sitemap XML from 5 canonical sources, parses <url><loc> entries,
 * extracts slugs, and writes per-source JSON fixtures that all 5 language
 * implementations can consume.
 */

import { XMLParser } from "fast-xml-parser";
import { writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Maximum entries to keep per sitemap source */
const MAX_ENTRIES_PER_SOURCE = 200;

/** HTTP request timeout in milliseconds */
const FETCH_TIMEOUT_MS = 30_000;

/** User-Agent header sent with sitemap requests */
const USER_AGENT =
  "dehallucinate-fixture-fetcher/0.1 (+https://github.com/your-org/dehallucinate)";

/** Directory where per-source JSON fixtures are written */
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const SITEMAPS_DIR = join(__dirname, "..", "sitemaps");

// ---------------------------------------------------------------------------
// Source definitions
// ---------------------------------------------------------------------------

interface SitemapSource {
  /** Human-readable label used as the JSON filename and `source` field */
  name: string;
  /** URL of the sitemap (may be an index or a direct urlset) */
  url: string;
}

const SOURCES: SitemapSource[] = [
  {
    name: "smashing-magazine",
    url: "https://www.smashingmagazine.com/sitemap.xml",
  },
  {
    name: "css-tricks",
    url: "https://css-tricks.com/post-sitemap1.xml",
  },
  {
    name: "techcrunch",
    url: "https://techcrunch.com/sitemap-page-500.xml",
  },
  {
    name: "nextjs",
    url: "https://nextjs.org/sitemap.xml",
  },
  {
    name: "hubspot-blog",
    url: "https://blog.hubspot.com/sitemap.xml",
  },
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SitemapEntry {
  slug: string;
  title: string;
  url: string;
  source: string;
  lastmod?: string;
}

// ---------------------------------------------------------------------------
// XML parsing
// ---------------------------------------------------------------------------

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  isArray: (_name: string, jpath: string) => {
    // Ensure <url> and <sitemap> are always arrays even if there is only one
    return jpath === "urlset.url" || jpath === "sitemapindex.sitemap";
  },
});

function parseXml(xml: string): Record<string, unknown> {
  return xmlParser.parse(xml) as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Fetching helpers
// ---------------------------------------------------------------------------

async function fetchXml(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Sitemap index handling
// ---------------------------------------------------------------------------

interface SitemapIndexEntry {
  loc: string;
  lastmod?: string;
}

/**
 * If `xml` is a sitemap index, return the list of sub-sitemap URLs.
 * Otherwise return null.
 */
function extractSitemapIndexUrls(
  parsed: Record<string, unknown>
): string[] | null {
  const index = parsed["sitemapindex"] as
    | { sitemap?: SitemapIndexEntry[] }
    | undefined;
  if (!index?.sitemap) return null;
  return index.sitemap.map((s) => s.loc);
}

// ---------------------------------------------------------------------------
// URL entry extraction
// ---------------------------------------------------------------------------

interface RawUrlEntry {
  loc: string;
  lastmod?: string;
}

function extractUrlEntries(
  parsed: Record<string, unknown>
): RawUrlEntry[] {
  const urlset = parsed["urlset"] as { url?: RawUrlEntry[] } | undefined;
  if (!urlset?.url) return [];
  return urlset.url;
}

// ---------------------------------------------------------------------------
// Slug extraction
// ---------------------------------------------------------------------------

/** Date-prefix pattern that precedes the actual slug in many blog URLs */
const DATE_PREFIX_RE = /^\/(?:\d{4}\/)?(?:\d{2}\/)?(?:\d{2}\/)?/;

/**
 * Extract the last meaningful path segment from a URL path, stripping
 * date prefixes and trailing slashes.
 */
function extractSlug(rawUrl: string): string | null {
  let path: string;
  try {
    path = new URL(rawUrl).pathname;
  } catch {
    return null;
  }

  // Strip trailing slashes
  path = path.replace(/\/+$/, "");

  // Strip leading date prefix (e.g. /2024/05/15/)
  path = path.replace(DATE_PREFIX_RE, "/");

  // Take last non-empty segment
  const segments = path.split("/").filter(Boolean);
  const slug = segments.at(-1);
  if (!slug || slug.length === 0) return null;

  return slug;
}

// ---------------------------------------------------------------------------
// Title generation (from slug)
// ---------------------------------------------------------------------------

/**
 * Generate a human-readable title from a slug by capitalising words
 * and replacing hyphens with spaces.
 */
function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// ---------------------------------------------------------------------------
// Per-source processing
// ---------------------------------------------------------------------------

/** Maximum number of sub-sitemaps to fetch from an index */
const MAX_INDEX_SUBS = 3;

async function processSitemapSource(
  source: SitemapSource
): Promise<SitemapEntry[]> {
  console.log(`[fetch] ${source.name}: fetching ${source.url}`);

  const xml = await fetchXml(source.url);
  const parsed = parseXml(xml);

  // Check if this is a sitemap index
  const indexUrls = extractSitemapIndexUrls(parsed);

  let rawEntries: RawUrlEntry[];

  if (indexUrls) {
    console.log(
      `[fetch] ${source.name}: sitemap index with ${indexUrls.length} sub-sitemaps, fetching first ${MAX_INDEX_SUBS}`
    );
    rawEntries = [];
    for (const subUrl of indexUrls.slice(0, MAX_INDEX_SUBS)) {
      try {
        const subXml = await fetchXml(subUrl);
        const subParsed = parseXml(subXml);
        rawEntries.push(...extractUrlEntries(subParsed));
      } catch (err) {
        console.warn(
          `[fetch] ${source.name}: failed to fetch sub-sitemap ${subUrl}: ${err}`
        );
      }
    }
  } else {
    rawEntries = extractUrlEntries(parsed);
  }

  console.log(
    `[fetch] ${source.name}: ${rawEntries.length} raw URL entries found`
  );

  // Deduplicate by slug, convert to SitemapEntry, cap at limit
  const seen = new Set<string>();
  const entries: SitemapEntry[] = [];

  for (const raw of rawEntries) {
    if (entries.length >= MAX_ENTRIES_PER_SOURCE) break;

    const slug = extractSlug(raw.loc);
    if (!slug) continue;
    if (seen.has(slug)) continue;
    seen.add(slug);

    entries.push({
      slug,
      title: titleFromSlug(slug),
      url: raw.loc,
      source: source.name,
      ...(raw.lastmod ? { lastmod: raw.lastmod } : {}),
    });
  }

  console.log(
    `[fetch] ${source.name}: ${entries.length} unique entries (capped at ${MAX_ENTRIES_PER_SOURCE})`
  );

  return entries;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  await mkdir(SITEMAPS_DIR, { recursive: true });

  let totalEntries = 0;

  for (const source of SOURCES) {
    try {
      const entries = await processSitemapSource(source);
      const outPath = join(SITEMAPS_DIR, `${source.name}.json`);
      await writeFile(outPath, JSON.stringify(entries, null, 2) + "\n");
      console.log(`[fetch] wrote ${outPath}`);
      totalEntries += entries.length;
    } catch (err) {
      console.warn(
        `[fetch] WARNING: skipping ${source.name} due to error: ${err}`
      );
    }
  }

  console.log(`\n[fetch] Done. ${totalEntries} total entries across all sources.`);
}

main().catch((err) => {
  console.error("[fetch] Fatal error:", err);
  process.exit(1);
});
