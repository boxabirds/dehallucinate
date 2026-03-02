/// Discount applied to word-overlap fallback confidence scores.
pub const FALLBACK_CONFIDENCE_DISCOUNT: f64 = 0.7;

/// Minimum confidence required to issue a 301 redirect.
pub const DEFAULT_REDIRECT_THRESHOLD: f64 = 0.85;

/// Maximum tokens for LLM response.
pub const DEFAULT_MAX_TOKENS: u32 = 300;

/// LLM temperature — low for deterministic matching.
pub const DEFAULT_TEMPERATURE: f64 = 0.1;

/// Default Gemini model for slug matching.
pub const DEFAULT_MODEL: &str = "gemini-2.5-flash-lite";

/// Default LLM provider.
pub const DEFAULT_PROVIDER: &str = "gemini";

/// Confidence assigned to exact matches (post-normalisation).
pub const EXACT_MATCH_CONFIDENCE: f64 = 1.0;

/// Cache TTL for edge caching, in seconds (24 hours).
pub const CACHE_TTL_SECONDS: u64 = 86400;

/// Environment variable name for the Gemini API key.
pub const GEMINI_API_ENV_VAR: &str = "GEMINI_API_KEY";

/// Gemini API base URL.
pub const GEMINI_API_BASE_URL: &str =
    "https://generativelanguage.googleapis.com/v1beta/models";

/// File extensions stripped during normalisation.
pub const STRIPPABLE_EXTENSIONS: &[&str] = &[
    ".html", ".htm", ".php", ".asp", ".aspx", ".json", ".xml", ".jsp", ".cfm",
];

/// Stop words filtered during tokenisation.
pub const STOP_WORDS: &[&str] = &[
    "a", "an", "the", "in", "on", "of", "for", "to", "and", "or", "is", "with", "by", "at",
    "from",
];
