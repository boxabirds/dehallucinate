export interface SitemapEntry {
  slug: string;
  title: string;
  url: string;
}

export type MatchType =
  | "exact"
  | "exact_after_normalisation"
  | "semantic_llm"
  | "word_overlap_fallback"
  | "no_match";

export interface MatchResult {
  confidence: number;
  matched_entry: SitemapEntry | null;
  suggested_slug: string | null;
  reasoning: string;
  match_type: MatchType;
}

export interface LLMConfig {
  provider: string;
  model: string;
  api_key: string;
  max_tokens: number;
  temperature: number;
}

export interface Thresholds {
  redirect: number;
  log_unmatched: boolean;
}

export interface Config {
  llm: LLMConfig;
  thresholds: Thresholds;
  base_url: string;
  webhook_url?: string | null;
}

export interface RecoveryAction {
  type: "redirect" | "unmatched";
  url?: string;
  status?: number;
  slug?: string;
  reasoning?: string;
  match_type?: MatchType;
}

/** Function signature for the LLM caller — injectable for testing */
export type CallLLMFn = (
  systemPrompt: string,
  userPrompt: string,
  config: LLMConfig
) => Promise<string>;

/** Raw LLM response shape before validation */
export interface LLMMatchResponse {
  confidence: number;
  matched_slug: string | null;
  reasoning: string;
}
