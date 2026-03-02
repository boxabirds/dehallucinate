import {
  CACHE_TTL_SECONDS,
  DEFAULT_MAX_TOKENS,
  DEFAULT_MODEL,
  DEFAULT_PROVIDER,
  DEFAULT_REDIRECT_THRESHOLD,
  DEFAULT_TEMPERATURE,
} from '../core/constants.js';
import { handleRecovery } from '../core/handler.js';
import type { Config, SitemapEntry } from '../core/types.js';

export interface Env {
  GEMINI_API_KEY: string;
  ORIGIN_URL: string;
  RECOVERY_CACHE?: KVNamespace;
}

/** Static asset extensions — skip recovery for these entirely. */
const STATIC_ASSET_RE =
  /\.(js|css|png|jpe?g|gif|svg|ico|woff2?|ttf|eot|map|webp|avif|mp4|webm)$/;

/**
 * Create a Cloudflare Worker that intercepts 404s and attempts recovery.
 *
 * Sits in front of any origin. Non-404 responses pass through untouched.
 * Fails open: if recovery throws, the original 404 is returned.
 */
export function createWorker(
  sitemap: SitemapEntry[],
  defaultConfig?: Partial<Config>,
): ExportedHandler<Env> {
  return {
    async fetch(
      request: Request,
      env: Env,
      ctx: ExecutionContext,
    ): Promise<Response> {
      const url = new URL(request.url);

      // Skip static assets — no point running recovery on them
      if (STATIC_ASSET_RE.test(url.pathname)) {
        return fetch(request);
      }

      // Proxy to origin
      const originUrl = new URL(
        url.pathname + url.search,
        env.ORIGIN_URL,
      );
      const originResponse = await fetch(originUrl.toString(), {
        headers: request.headers,
        redirect: 'manual',
      });

      // Origin is fine — pass through
      if (originResponse.status !== 404) {
        return originResponse;
      }

      const slug = url.pathname.replace(/^\/+|\/+$/g, '');

      // Check KV cache first
      if (env.RECOVERY_CACHE) {
        const cached = await env.RECOVERY_CACHE.get(`r:${slug}`);
        if (cached) {
          return Response.redirect(cached, 301);
        }
      }

      const config: Config = {
        llm: {
          provider: defaultConfig?.llm?.provider ?? DEFAULT_PROVIDER,
          model: defaultConfig?.llm?.model ?? DEFAULT_MODEL,
          api_key: env.GEMINI_API_KEY,
          max_tokens: defaultConfig?.llm?.max_tokens ?? DEFAULT_MAX_TOKENS,
          temperature:
            defaultConfig?.llm?.temperature ?? DEFAULT_TEMPERATURE,
        },
        thresholds: {
          redirect:
            defaultConfig?.thresholds?.redirect ??
            DEFAULT_REDIRECT_THRESHOLD,
          log_unmatched:
            defaultConfig?.thresholds?.log_unmatched ?? true,
        },
        base_url: defaultConfig?.base_url ?? env.ORIGIN_URL,
        webhook_url: defaultConfig?.webhook_url ?? null,
      };

      try {
        const action = await handleRecovery(slug, sitemap, config);

        if (action.type === 'redirect' && action.url) {
          // Cache the redirect decision in KV
          if (env.RECOVERY_CACHE) {
            ctx.waitUntil(
              env.RECOVERY_CACHE.put(`r:${slug}`, action.url, {
                expirationTtl: CACHE_TTL_SECONDS,
              }),
            );
          }
          return Response.redirect(action.url, 301);
        }

        // Unmatched — pass through original 404
        return originResponse;
      } catch {
        // Fail open — never make a 404 worse
        return originResponse;
      }
    },
  };
}
