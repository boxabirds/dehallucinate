/**
 * Cloudflare Worker Adapter for 404 Recovery
 *
 * Sits in front of ANY origin. Intercepts 404s at the edge.
 * Deploy with: wrangler deploy
 *
 * Env vars: GEMINI_API_KEY, ORIGIN_URL
 * Optional: RECOVERY_CACHE (KV namespace for caching redirect decisions)
 */

import { handleRecovery } from "../core/handler";
import { Config, SitemapEntry } from "../core/types";

export interface Env {
  GEMINI_API_KEY: string;
  ORIGIN_URL: string;
  RECOVERY_CACHE?: KVNamespace;
}

export function createWorker(sitemap: SitemapEntry[]) {
  return {
    async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
      const url = new URL(request.url);

      // Skip static assets
      if (url.pathname.match(/\.(js|css|png|jpg|gif|svg|ico|woff2?|ttf)$/)) {
        return fetch(request);
      }

      // Proxy to origin
      const originUrl = new URL(url.pathname + url.search, env.ORIGIN_URL);
      const originResponse = await fetch(originUrl.toString(), {
        headers: request.headers,
        redirect: "manual",
      });

      // Origin is fine — pass through
      if (originResponse.status !== 404) {
        return originResponse;
      }

      const slug = url.pathname.replace(/^\/+|\/+$/g, "");

      // Check cache
      if (env.RECOVERY_CACHE) {
        const cached = await env.RECOVERY_CACHE.get(`r:${slug}`);
        if (cached) {
          return Response.redirect(cached, 301);
        }
      }

      const config: Config = {
        llm: {
          provider: "gemini",
          model: "gemini-2.0-flash-lite",
          api_key: env.GEMINI_API_KEY,
          max_tokens: 300,
          temperature: 0.1,
        },
        thresholds: { redirect: 0.85, log_unmatched: true },
        base_url: env.ORIGIN_URL,
      };

      try {
        const action = await handleRecovery(slug, sitemap, config);

        if (action.type === "redirect") {
          // Cache the redirect for 24h
          if (env.RECOVERY_CACHE) {
            ctx.waitUntil(
              env.RECOVERY_CACHE.put(`r:${slug}`, action.url, {
                expirationTtl: 86400,
              })
            );
          }
          return Response.redirect(action.url, 301);
        }

        // Unmatched — pass through original 404
        return originResponse;
      } catch {
        return originResponse; // Fail open
      }
    },
  };
}
