import { normalise } from './normalise.js';
import { matchSlug } from './matcher.js';
import type {
  CallLLMFn,
  Config,
  RecoveryAction,
  SitemapEntry,
} from './types.js';

export interface RecoveryOptions {
  /** Injectable LLM caller for testing. */
  callLLMFn?: CallLLMFn;
  /** Callback fired after every recovery decision. */
  onRecovery?: (slug: string, action: RecoveryAction) => void;
}

/**
 * Handle a 404 slug: decide whether to redirect or leave unmatched.
 *
 * Pure orchestration — no HTTP, no framework deps.
 */
export async function handleRecovery(
  slug: string,
  sitemap: SitemapEntry[],
  config: Config,
  options?: RecoveryOptions,
): Promise<RecoveryAction> {
  const clean = normalise(slug);

  if (!clean) {
    return { type: 'unmatched', slug: '', reasoning: 'Empty slug' };
  }

  const match = await matchSlug(clean, sitemap, config, options?.callLLMFn);

  if (match.confidence >= config.thresholds.redirect && match.matched_entry) {
    const action: RecoveryAction = {
      type: 'redirect',
      url: match.matched_entry.url,
      status: 301,
      slug: clean,
      reasoning: match.reasoning,
      match_type: match.match_type,
    };
    options?.onRecovery?.(clean, action);
    return action;
  }

  const action: RecoveryAction = {
    type: 'unmatched',
    slug: clean,
    reasoning: `Best: ${match.confidence.toFixed(2)} for /${match.suggested_slug} — ${match.reasoning}`,
    match_type: match.match_type,
  };
  options?.onRecovery?.(clean, action);

  // Fire webhook for unmatched slugs (content opportunities) — fire and forget
  if (config.webhook_url && config.thresholds.log_unmatched) {
    fireWebhook(config.webhook_url, clean, match.confidence, match.reasoning)
      .catch(() => {});
  }

  return action;
}

async function fireWebhook(
  url: string,
  slug: string,
  confidence: number,
  reasoning: string,
): Promise<void> {
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'unmatched_404',
        slug,
        confidence,
        reasoning,
        timestamp: new Date().toISOString(),
      }),
    });
  } catch {
    // Fire and forget — swallow network errors
  }
}
