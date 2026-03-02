package core_test

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/dehallucinate/dehallucinate-go/core"
	"github.com/dehallucinate/dehallucinate-go/testutil"
)

// --- MockLLMClient ---

// MockLLMClient implements the core.LLMCaller interface for testing.
type MockLLMClient struct {
	// Response is the raw JSON string returned by CallLLM.
	Response string
	// Err is the error returned by CallLLM (takes precedence over Response).
	Err error
	// Called tracks whether CallLLM was invoked.
	Called bool
	// LastSystemPrompt records the system prompt from the most recent call.
	LastSystemPrompt string
	// LastUserPrompt records the user prompt from the most recent call.
	LastUserPrompt string
}

func (m *MockLLMClient) CallLLM(ctx context.Context, systemPrompt, userPrompt string, config core.LLMConfig) (string, error) {
	m.Called = true
	m.LastSystemPrompt = systemPrompt
	m.LastUserPrompt = userPrompt
	if m.Err != nil {
		return "", m.Err
	}
	return m.Response, nil
}

// mockLLMResponseJSON creates a JSON string from the mock response fields.
func mockLLMResponseJSON(confidence float64, matchedSlug *string, reasoning string) string {
	resp := core.LLMMatchResponse{
		Confidence:  confidence,
		MatchedSlug: matchedSlug,
		Reasoning:   reasoning,
	}
	b, _ := json.Marshal(resp)
	return string(b)
}

func strPtr(s string) *string {
	return &s
}

// --- Tests ---

func TestMatchSlug_ExactMatch(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
		{Slug: "another-page", Title: "Another Page", URL: "https://example.com/another-page"},
	}
	mock := &MockLLMClient{}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	result, err := core.MatchSlug(context.Background(), "hello-world", sitemap, config, mock)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if mock.Called {
		t.Error("LLM should not be called for exact match")
	}
	if result.MatchType != core.MatchTypeExact {
		t.Errorf("match_type = %q, want %q", result.MatchType, core.MatchTypeExact)
	}
	if result.Confidence != core.ExactMatchConfidence {
		t.Errorf("confidence = %f, want %f", result.Confidence, core.ExactMatchConfidence)
	}
	if result.MatchedEntry == nil || result.MatchedEntry.Slug != "hello-world" {
		t.Error("expected matched entry with slug hello-world")
	}
}

func TestMatchSlug_ExactAfterNormalisation(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
	}
	mock := &MockLLMClient{}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	result, err := core.MatchSlug(context.Background(), "HELLO-WORLD", sitemap, config, mock)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if mock.Called {
		t.Error("LLM should not be called for exact_after_normalisation match")
	}
	if result.MatchType != core.MatchTypeExactAfterNormalisation {
		t.Errorf("match_type = %q, want %q", result.MatchType, core.MatchTypeExactAfterNormalisation)
	}
	if result.Confidence != core.ExactMatchConfidence {
		t.Errorf("confidence = %f, want %f", result.Confidence, core.ExactMatchConfidence)
	}
}

func TestMatchSlug_SemanticLLM_HighConfidence(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "complete-css-course", Title: "Complete CSS Course", URL: "https://example.com/complete-css-course"},
	}
	matchedSlug := "complete-css-course"
	mock := &MockLLMClient{
		Response: mockLLMResponseJSON(0.92, &matchedSlug, "High confidence semantic match"),
	}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	result, err := core.MatchSlug(context.Background(), "css-course-complete", sitemap, config, mock)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if !mock.Called {
		t.Error("LLM should have been called for non-exact match")
	}
	if result.MatchType != core.MatchTypeSemanticLLM {
		t.Errorf("match_type = %q, want %q", result.MatchType, core.MatchTypeSemanticLLM)
	}
	if result.Confidence != 0.92 {
		t.Errorf("confidence = %f, want 0.92", result.Confidence)
	}
	if result.MatchedEntry == nil || result.MatchedEntry.Slug != "complete-css-course" {
		t.Error("expected matched entry complete-css-course")
	}
	if result.SuggestedSlug != matchedSlug {
		t.Errorf("suggested_slug = %q, want %q", result.SuggestedSlug, matchedSlug)
	}
}

func TestMatchSlug_SemanticLLM_LowConfidence(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "complete-css-course", Title: "Complete CSS Course", URL: "https://example.com/complete-css-course"},
	}
	matchedSlug := "complete-css-course"
	mock := &MockLLMClient{
		Response: mockLLMResponseJSON(0.3, &matchedSlug, "Low confidence - weak match"),
	}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	result, err := core.MatchSlug(context.Background(), "random-topic-slug", sitemap, config, mock)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if !mock.Called {
		t.Error("LLM should have been called")
	}
	if result.MatchType != core.MatchTypeSemanticLLM {
		t.Errorf("match_type = %q, want %q", result.MatchType, core.MatchTypeSemanticLLM)
	}
	if result.Confidence != 0.3 {
		t.Errorf("confidence = %f, want 0.3", result.Confidence)
	}
}

func TestMatchSlug_LLMError_PropagatesError(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "complete-css-course", Title: "Complete CSS Course", URL: "https://example.com/complete-css-course"},
	}
	llmErr := errors.New("connection timeout")
	mock := &MockLLMClient{
		Err: llmErr,
	}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	_, err := core.MatchSlug(context.Background(), "css-course-complete", sitemap, config, mock)

	if !mock.Called {
		t.Error("LLM should have been called (then errored)")
	}
	if err == nil {
		t.Fatal("expected error from LLM call, got nil")
	}
	if !errors.Is(err, llmErr) {
		t.Errorf("error should wrap the original LLM error; got %v", err)
	}
}

func TestMatchSlug_MalformedJSON_PropagatesError(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "complete-css-course", Title: "Complete CSS Course", URL: "https://example.com/complete-css-course"},
	}
	mock := &MockLLMClient{
		Response: "this is not json at all {{{",
	}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	_, err := core.MatchSlug(context.Background(), "css-course-complete", sitemap, config, mock)

	if !mock.Called {
		t.Error("LLM should have been called")
	}
	if err == nil {
		t.Fatal("expected error from malformed JSON, got nil")
	}
	if !strings.Contains(err.Error(), "parse LLM response") {
		t.Errorf("error should mention 'parse LLM response'; got %v", err)
	}
}

func TestMatchSlug_EmptySlug_NoMatch(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
	}
	mock := &MockLLMClient{}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	result, err := core.MatchSlug(context.Background(), "", sitemap, config, mock)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if mock.Called {
		t.Error("LLM should not be called for empty slug")
	}
	if result.MatchType != core.MatchTypeNoMatch {
		t.Errorf("match_type = %q, want %q", result.MatchType, core.MatchTypeNoMatch)
	}
	if result.Confidence != 0 {
		t.Errorf("confidence = %f, want 0", result.Confidence)
	}
}

func TestMatchSlug_NilLLMClient_NoMatch(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "complete-css-course", Title: "Complete CSS Course", URL: "https://example.com/complete-css-course"},
	}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	result, err := core.MatchSlug(context.Background(), "css-course-complete", sitemap, config, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if result.MatchType != core.MatchTypeNoMatch {
		t.Errorf("match_type = %q, want %q (nil LLM client should return no match)",
			result.MatchType, core.MatchTypeNoMatch)
	}
	if result.Confidence != 0 {
		t.Errorf("confidence = %f, want 0", result.Confidence)
	}
}

func TestMatchSlug_LLMResponseWithMarkdownFences(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "complete-css-course", Title: "Complete CSS Course", URL: "https://example.com/complete-css-course"},
	}
	matchedSlug := "complete-css-course"
	rawJSON := mockLLMResponseJSON(0.95, &matchedSlug, "Good match")
	fencedResponse := "```json\n" + rawJSON + "\n```"

	mock := &MockLLMClient{
		Response: fencedResponse,
	}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	result, err := core.MatchSlug(context.Background(), "css-course-complete", sitemap, config, mock)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// The matcher calls StripMarkdownFences, so this should still parse.
	if result.MatchType != core.MatchTypeSemanticLLM {
		t.Errorf("match_type = %q, want %q (markdown fences should be stripped)",
			result.MatchType, core.MatchTypeSemanticLLM)
	}
	if result.Confidence != 0.95 {
		t.Errorf("confidence = %f, want 0.95", result.Confidence)
	}
}

func TestMatchSlug_LLMReturnsNoMatchedSlug(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
	}
	mock := &MockLLMClient{
		Response: mockLLMResponseJSON(0.1, nil, "No match found"),
	}
	config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

	result, err := core.MatchSlug(context.Background(), "unrelated-slug", sitemap, config, mock)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if result.MatchType != core.MatchTypeSemanticLLM {
		t.Errorf("match_type = %q, want %q", result.MatchType, core.MatchTypeSemanticLLM)
	}
	if result.MatchedEntry != nil {
		t.Error("expected nil MatchedEntry when LLM returns no matched_slug")
	}
}

// TestMatchSlug_FixtureDriven runs fixture-driven integration tests across
// all normalisation transforms to verify exact/exact_after_normalisation matching.
func TestMatchSlug_FixtureDriven(t *testing.T) {
	allCases := testutil.MustLoadTestCases()

	normalisationTransforms := []string{
		"case_variant",
		"extension_variant",
		"separator_variant",
		"url_encoded",
		"date_prefix",
		"trailing_slash",
	}

	for _, transform := range normalisationTransforms {
		filtered := testutil.FilterByTransform(allCases, transform)
		t.Run(transform, func(t *testing.T) {
			for _, tc := range filtered {
				tc := tc
				t.Run(tc.ID, func(t *testing.T) {
					if tc.ExpectedMatch == nil {
						t.Skip("no expected match")
						return
					}

					sitemap := testutil.MustLoadSitemap(tc.SitemapSource)
					mock := &MockLLMClient{}
					config := core.Config{Thresholds: core.Thresholds{Redirect: core.DefaultRedirectThreshold}}

					result, err := core.MatchSlug(context.Background(), tc.InputSlug, sitemap, config, mock)
					if err != nil {
						t.Fatalf("unexpected error: %v", err)
					}

					if mock.Called {
						t.Error("LLM should not be called for normalisation-resolvable cases")
					}

					wantConfLo, wantConfHi := tc.ConfidenceRange[0], tc.ConfidenceRange[1]
					if result.Confidence < wantConfLo || result.Confidence > wantConfHi {
						t.Errorf("confidence %f not in range [%f, %f]",
							result.Confidence, wantConfLo, wantConfHi)
					}

					if result.MatchedEntry == nil || result.MatchedEntry.Slug != tc.ExpectedMatch.Slug {
						got := "<nil>"
						if result.MatchedEntry != nil {
							got = result.MatchedEntry.Slug
						}
						t.Errorf("matched slug = %q, want %q", got, tc.ExpectedMatch.Slug)
					}
				})
			}
		})
	}
}
