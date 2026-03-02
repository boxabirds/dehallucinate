package core

import (
	"context"
	"encoding/json"
	"log"
	"strings"
)

type llmMatch struct {
	Confidence  float64 `json:"confidence"`
	MatchedSlug *string `json:"matched_slug"`
	Reasoning   string  `json:"reasoning"`
}

// MatchSlug matches a 404 slug against the sitemap.
func MatchSlug(ctx context.Context, slug string, sitemap []SitemapEntry, config Config) MatchResult {
	clean := Normalise(slug)

	// 1. Exact match
	for i := range sitemap {
		if Normalise(sitemap[i].Slug) == clean {
			return MatchResult{
				Confidence:    1.0,
				MatchedEntry:  &sitemap[i],
				SuggestedSlug: sitemap[i].Slug,
				Reasoning:     "Exact match after normalisation",
			}
		}
	}

	// 2. LLM semantic match
	userPrompt := BuildUserPrompt(clean, sitemap)
	text, err := CallLLM(ctx, SystemPrompt, userPrompt, config.LLM)
	if err != nil {
		log.Printf("[404-recovery] LLM error, using fallback: %v", err)
		return fallbackMatch(clean, sitemap)
	}

	text = strings.ReplaceAll(text, "```json", "")
	text = strings.ReplaceAll(text, "```", "")
	text = strings.TrimSpace(text)

	var parsed llmMatch
	if err := json.Unmarshal([]byte(text), &parsed); err != nil {
		log.Printf("[404-recovery] JSON parse error: %v", err)
		return fallbackMatch(clean, sitemap)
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
	}
}

func fallbackMatch(slug string, sitemap []SitemapEntry) MatchResult {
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
	if bestEntry != nil {
		suggested = bestEntry.Slug
	}

	return MatchResult{
		Confidence:    bestScore * 0.7,
		MatchedEntry:  bestEntry,
		SuggestedSlug: suggested,
		Reasoning:     "Fallback word-overlap match (API unavailable)",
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
