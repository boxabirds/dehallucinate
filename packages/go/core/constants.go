package core

// FallbackConfidenceDiscount is applied to word-overlap fallback confidence scores.
const FallbackConfidenceDiscount = 0.7

// DefaultRedirectThreshold is the minimum confidence required to issue a 301 redirect.
const DefaultRedirectThreshold = 0.85

// DefaultMaxTokens is the maximum tokens for LLM response.
const DefaultMaxTokens = 300

// DefaultTemperature is the LLM temperature — low for deterministic matching.
const DefaultTemperature = 0.1

// DefaultModel is the default Gemini model for slug matching.
const DefaultModel = "gemini-2.5-flash-lite"

// DefaultProvider is the default LLM provider.
const DefaultProvider = "gemini"

// ExactMatchConfidence is the confidence assigned to exact matches (post-normalisation).
const ExactMatchConfidence = 1.0

// CacheTTLSeconds is the cache TTL for edge caching, in seconds (24 hours).
const CacheTTLSeconds = 86400

// GeminiAPIEnvVar is the environment variable name for the Gemini API key.
const GeminiAPIEnvVar = "GEMINI_API_KEY"

// GeminiAPIBaseURL is the Gemini API base URL.
const GeminiAPIBaseURL = "https://generativelanguage.googleapis.com/v1beta/models"

// StrippableExtensions are file extensions stripped during normalisation.
var StrippableExtensions = []string{
	".html", ".htm", ".php", ".asp", ".aspx", ".json", ".xml", ".jsp", ".cfm",
}

// StopWords are filtered during tokenisation.
var StopWords = map[string]bool{
	"a": true, "an": true, "the": true, "in": true, "on": true,
	"of": true, "for": true, "to": true, "and": true, "or": true,
	"is": true, "with": true, "by": true, "at": true, "from": true,
}
