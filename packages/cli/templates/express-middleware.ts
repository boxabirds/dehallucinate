/**
 * dehallucinate — Express Middleware
 *
 * Catches 404 responses and attempts to recover hallucinated URLs
 * by matching them against your sitemap.
 *
 * Usage:
 *   import { dehallucinateMiddleware } from "./dehallucinate-middleware";
 *   app.use(dehallucinateMiddleware);
 */

import type { Request, Response, NextFunction } from "express";
import { handleRecovery } from "@dehallucinate/typescript";
import type { SitemapEntry } from "@dehallucinate/typescript";

const BASE_URL = "{{BASE_URL}}";

/**
 * Load your sitemap entries here.
 * Replace this with your actual sitemap source (static, fetched, etc.).
 */
const sitemap: SitemapEntry[] = [];

/**
 * Express error-handling middleware that intercepts 404s and attempts
 * recovery via LLM-powered slug matching.
 *
 * Mount this AFTER all your routes:
 *   app.use(dehallucinateMiddleware);
 */
export async function dehallucinateMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  // Only intercept 404s
  if (res.headersSent) {
    next();
    return;
  }

  const result = await handleRecovery(req.path, sitemap, {
    base_url: BASE_URL,
    llm: {
      api_key: process.env.GEMINI_API_KEY ?? "",
    },
  });

  if (result?.redirect_to) {
    res.redirect(301, result.redirect_to);
    return;
  }

  // No match — continue to default 404 handler
  next();
}
