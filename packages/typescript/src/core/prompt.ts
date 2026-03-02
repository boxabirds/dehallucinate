import promptData from '../../../../shared/prompt.json' with { type: 'json' };
import type { SitemapEntry } from './types.js';

/** System prompt instructing the LLM how to match slugs. */
export const SYSTEM_PROMPT: string = promptData.system;

/**
 * Build the user prompt from a slug and a sitemap.
 *
 * Replaces {slug}, {count}, and {sitemap_text} placeholders
 * in the user_template from prompt.json.
 */
export function buildUserPrompt(
  slug: string,
  sitemap: SitemapEntry[],
): string {
  const sitemapText = sitemap
    .map((entry) => `- /${entry.slug} (${entry.title})`)
    .join('\n');

  return promptData.user_template
    .replace('{slug}', slug)
    .replace('{count}', String(sitemap.length))
    .replace('{sitemap_text}', sitemapText);
}
