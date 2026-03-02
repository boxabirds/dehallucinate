"""Named constants for the dehallucinate matching engine."""

# Discount applied to word-overlap fallback confidence scores
FALLBACK_CONFIDENCE_DISCOUNT = 0.7

# Minimum confidence required to issue a 301 redirect
DEFAULT_REDIRECT_THRESHOLD = 0.85

# Maximum tokens for LLM response
DEFAULT_MAX_TOKENS = 300

# LLM temperature — low for deterministic matching
DEFAULT_TEMPERATURE = 0.1

# Default Gemini model for slug matching
DEFAULT_MODEL = "gemini-2.5-flash-lite"

# Default LLM provider
DEFAULT_PROVIDER = "gemini"

# Confidence assigned to exact matches (post-normalisation)
EXACT_MATCH_CONFIDENCE = 1.0

# Cache TTL for edge caching, in seconds (24 hours)
CACHE_TTL_SECONDS = 86400

# Environment variable name for the Gemini API key
GEMINI_API_ENV_VAR = "GEMINI_API_KEY"

# Gemini API base URL
GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"

# File extensions stripped during normalisation
STRIPPABLE_EXTENSIONS = (
    ".html",
    ".htm",
    ".php",
    ".asp",
    ".aspx",
    ".json",
    ".xml",
    ".jsp",
    ".cfm",
)

# Stop words filtered during tokenisation
STOP_WORDS = frozenset({
    "a", "an", "the", "in", "on", "of", "for", "to",
    "and", "or", "is", "with", "by", "at", "from",
})
