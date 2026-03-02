/**
 * dehallucinate — Cloudflare Worker
 *
 * Intercepts 404 responses from your origin and attempts to recover
 * hallucinated URLs by matching them against your sitemap.
 *
 * Usage:
 *   Import this worker in your wrangler.toml entry point, or
 *   use createWorker() directly.
 */

import { createWorker } from "@dehallucinate/typescript/cloudflare";
import type { SitemapEntry } from "@dehallucinate/typescript";

const BASE_URL = "{{BASE_URL}}";

/**
 * Load your sitemap entries here.
 * Replace this with your actual sitemap source (static, fetched, KV, etc.).
 */
const sitemap: SitemapEntry[] = [];

export interface Env {
  GEMINI_API_KEY: string;
  ORIGIN_URL: string;
  RECOVERY_CACHE?: KVNamespace;
}

export default createWorker({
  sitemap,
  base_url: BASE_URL,
});
