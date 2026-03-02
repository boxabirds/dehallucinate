/** Discount applied to word-overlap fallback confidence scores */
export const FALLBACK_CONFIDENCE_DISCOUNT = 0.7;

/** Minimum confidence required to issue a 301 redirect */
export const DEFAULT_REDIRECT_THRESHOLD = 0.85;

/** Maximum tokens for LLM response */
export const DEFAULT_MAX_TOKENS = 300;

/** LLM temperature — low for deterministic matching */
export const DEFAULT_TEMPERATURE = 0.1;

/** Default Gemini model for slug matching */
export const DEFAULT_MODEL = "gemini-2.5-flash-lite";

/** Default LLM provider */
export const DEFAULT_PROVIDER = "gemini";

/** Confidence assigned to exact matches (post-normalisation) */
export const EXACT_MATCH_CONFIDENCE = 1.0;

/** Cache TTL for edge caching (Cloudflare KV), in seconds (24 hours) */
export const CACHE_TTL_SECONDS = 86400;

/** Environment variable name for the Gemini API key */
export const GEMINI_API_ENV_VAR = "GEMINI_API_KEY";

/** Gemini API base URL */
export const GEMINI_API_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta/models";

/** File extensions stripped during normalisation */
export const STRIPPABLE_EXTENSIONS = [
  ".html",
  ".htm",
  ".php",
  ".asp",
  ".aspx",
  ".json",
  ".xml",
  ".jsp",
  ".cfm",
];

/** Stop words filtered during tokenisation */
export const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "in",
  "on",
  "of",
  "for",
  "to",
  "and",
  "or",
  "is",
  "with",
  "by",
  "at",
  "from",
]);
