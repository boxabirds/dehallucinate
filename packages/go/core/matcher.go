package core

import (
	"context"
	"encoding/json"
	"fmt"
)

// MatchSlug matches a 404 slug against the sitemap. Exact -> LLM -> no match.
// When the LLM client is nil, it returns a no-match result with nil error.
// When the LLM call or response parsing fails, the error is propagated.
func MatchSlug(
	ctx context.Context,
	slug string,
	sitemap []SitemapEntry,
	config Config,
	llmClient LLMCaller,
) (MatchResult, error) {
	clean := Normalise(slug)

	if clean == "" {
		return MatchResult{
			Confidence: 0,
			Reasoning:  "Empty slug after normalisation",
			MatchType:  MatchTypeNoMatch,
		}, nil
	}

	// 1. Exact match
	for i := range sitemap {
		if Normalise(sitemap[i].Slug) == clean {
			matchType := MatchTypeExactAfterNormalisation
			if sitemap[i].Slug == slug {
				matchType = MatchTypeExact
			}
			return MatchResult{
				Confidence:    ExactMatchConfidence,
				MatchedEntry:  &sitemap[i],
				SuggestedSlug: sitemap[i].Slug,
				Reasoning:     "Exact match after normalisation",
				MatchType:     matchType,
			}, nil
		}
	}

	// 2. LLM semantic match
	if llmClient == nil {
		return MatchResult{
			Confidence: 0,
			Reasoning:  "No LLM client configured",
			MatchType:  MatchTypeNoMatch,
		}, nil
	}

	userPrompt := BuildUserPrompt(clean, sitemap)
	text, err := llmClient.CallLLM(ctx, SystemPrompt, userPrompt, config.LLM)
	if err != nil {
		return MatchResult{}, fmt.Errorf("LLM call: %w", err)
	}

	text = StripMarkdownFences(text)

	var parsed LLMMatchResponse
	if err := json.Unmarshal([]byte(text), &parsed); err != nil {
		return MatchResult{}, fmt.Errorf("parse LLM response: %w", err)
	}

	var matched *SitemapEntry
	if parsed.MatchedSlug != nil {
		norm := Normalise(*parsed.MatchedSlug)
		for i := range sitemap {
			if Normalise(sitemap[i].Slug) == norm {
				matched = &sitemap[i]
				break
			}
		}
	}

	suggested := clean
	if parsed.MatchedSlug != nil {
		suggested = *parsed.MatchedSlug
	}

	return MatchResult{
		Confidence:    parsed.Confidence,
		MatchedEntry:  matched,
		SuggestedSlug: suggested,
		Reasoning:     parsed.Reasoning,
		MatchType:     MatchTypeSemanticLLM,
	}, nil
}

// FallbackMatch performs word-overlap matching when the LLM is unavailable.
func FallbackMatch(slug string, sitemap []SitemapEntry) MatchResult {
	words := toSet(Tokenise(slug))
	bestScore := 0.0
	var bestEntry *SitemapEntry

	for i := range sitemap {
		entryWords := toSet(Tokenise(sitemap[i].Slug))
		overlap := intersectionCount(words, entryWords)
		maxLen := max(len(words), len(entryWords))
		if maxLen == 0 {
			continue
		}
		score := float64(overlap) / float64(maxLen)
		if score > bestScore {
			bestScore = score
			bestEntry = &sitemap[i]
		}
	}

	suggested := slug
	matchType := MatchTypeNoMatch
	if bestEntry != nil {
		suggested = bestEntry.Slug
		matchType = MatchTypeWordOverlapFallback
	}

	return MatchResult{
		Confidence:    bestScore * FallbackConfidenceDiscount,
		MatchedEntry:  bestEntry,
		SuggestedSlug: suggested,
		Reasoning:     "Fallback word-overlap match (API unavailable)",
		MatchType:     matchType,
	}
}

func toSet(tokens []string) map[string]bool {
	s := make(map[string]bool, len(tokens))
	for _, t := range tokens {
		s[t] = true
	}
	return s
}

func intersectionCount(a, b map[string]bool) int {
	count := 0
	for k := range a {
		if b[k] {
			count++
		}
	}
	return count
}
