package core

import "context"

// MatchType categorises how a slug was matched.
type MatchType string

const (
	MatchTypeExact                  MatchType = "exact"
	MatchTypeExactAfterNormalisation MatchType = "exact_after_normalisation"
	MatchTypeSemanticLLM            MatchType = "semantic_llm"
	MatchTypeWordOverlapFallback    MatchType = "word_overlap_fallback"
	MatchTypeNoMatch                MatchType = "no_match"
)

// SitemapEntry represents a single page in the sitemap.
type SitemapEntry struct {
	Slug  string `json:"slug"`
	Title string `json:"title"`
	URL   string `json:"url"`
}

// MatchResult is the outcome of a slug matching attempt.
type MatchResult struct {
	Confidence   float64       `json:"confidence"`
	MatchedEntry *SitemapEntry `json:"matched_entry"`
	SuggestedSlug string       `json:"suggested_slug"`
	Reasoning    string        `json:"reasoning"`
	MatchType    MatchType     `json:"match_type"`
}

// LLMConfig holds configuration for the LLM provider.
type LLMConfig struct {
	Provider    string  `json:"provider"`
	Model       string  `json:"model"`
	APIKey      string  `json:"api_key"`
	MaxTokens   int     `json:"max_tokens"`
	Temperature float64 `json:"temperature"`
}

// Thresholds defines confidence thresholds for decisions.
type Thresholds struct {
	Redirect     float64 `json:"redirect"`
	LogUnmatched bool    `json:"log_unmatched"`
}

// Config is the top-level configuration.
type Config struct {
	LLM        LLMConfig  `json:"llm"`
	Thresholds Thresholds `json:"thresholds"`
	BaseURL    string     `json:"base_url"`
	WebhookURL string     `json:"webhook_url,omitempty"`
}

// RecoveryAction is the decision made after matching.
type RecoveryAction struct {
	Type      string    `json:"type"` // "redirect" or "unmatched"
	URL       string    `json:"url,omitempty"`
	Status    int       `json:"status,omitempty"`
	Slug      string    `json:"slug,omitempty"`
	Reasoning string    `json:"reasoning,omitempty"`
	MatchType MatchType `json:"match_type,omitempty"`
}

// LLMMatchResponse is the raw shape of the LLM JSON response.
type LLMMatchResponse struct {
	Confidence  float64 `json:"confidence"`
	MatchedSlug *string `json:"matched_slug"`
	Reasoning   string  `json:"reasoning"`
}

// LLMCaller is the interface for making LLM calls — injectable for testing.
type LLMCaller interface {
	CallLLM(ctx context.Context, systemPrompt, userPrompt string, config LLMConfig) (string, error)
}
