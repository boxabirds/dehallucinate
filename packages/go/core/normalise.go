package core

import (
	"net/url"
	"regexp"
	"strings"
)

var (
	// datePathPrefix matches YYYY/MM/DD/ or YYYY/MM/ at the start of a slug.
	datePathPrefix = regexp.MustCompile(`^(?:\d{4}/\d{2}/\d{2}/|\d{4}/\d{2}/)`)

	// separatorRe matches underscores, dots, slashes, and spaces.
	separatorRe = regexp.MustCompile(`[_.\s/]+`)

	// multiHyphenRe matches consecutive hyphens.
	multiHyphenRe = regexp.MustCompile(`-{2,}`)
)

// Normalise cleans a URL slug for comparison.
func Normalise(slug string) string {
	if slug == "" {
		return ""
	}

	// Decode URI components
	decoded, err := url.PathUnescape(slug)
	if err != nil {
		decoded = slug
	}

	// Strip leading/trailing slashes and whitespace
	result := strings.TrimSpace(decoded)
	result = strings.Trim(result, "/")
	result = strings.TrimSpace(result)

	// Strip file extensions
	lower := strings.ToLower(result)
	for _, ext := range StrippableExtensions {
		if strings.HasSuffix(lower, ext) {
			result = result[:len(result)-len(ext)]
			break
		}
	}

	// Lowercase
	result = strings.ToLower(result)

	// Strip date path prefixes
	result = datePathPrefix.ReplaceAllString(result, "")

	// Replace underscores, dots, slashes, spaces with hyphens
	result = separatorRe.ReplaceAllString(result, "-")

	// Collapse consecutive hyphens
	result = multiHyphenRe.ReplaceAllString(result, "-")

	// Strip leading/trailing hyphens
	result = strings.Trim(result, "-")

	return result
}

// Tokenise splits a slug into sorted unique words, excluding stop words.
func Tokenise(slug string) []string {
	normalised := Normalise(slug)
	if normalised == "" {
		return nil
	}

	parts := strings.Split(normalised, "-")
	seen := make(map[string]bool)
	var tokens []string

	for _, p := range parts {
		if p == "" || StopWords[p] || seen[p] {
			continue
		}
		seen[p] = true
		tokens = append(tokens, p)
	}

	// Sort for deterministic comparison
	sortStrings(tokens)
	return tokens
}

// sortStrings sorts a string slice in place (insertion sort for small slices).
func sortStrings(s []string) {
	for i := 1; i < len(s); i++ {
		key := s[i]
		j := i - 1
		for j >= 0 && s[j] > key {
			s[j+1] = s[j]
			j--
		}
		s[j+1] = key
	}
}
