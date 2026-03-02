package core_test

import (
	"context"
	"errors"
	"testing"

	"github.com/dehallucinate/dehallucinate-go/core"
)

// highConfidenceThreshold is used in handler tests to set a redirect threshold below
// the mock LLM confidence, ensuring redirects trigger.
const highConfidenceThreshold = 0.8

// lowMockConfidence is used in tests where the LLM returns a confidence below
// the redirect threshold, ensuring an "unmatched" action.
const lowMockConfidence = 0.3

// highMockConfidence is used in tests where the LLM returns a confidence above
// the redirect threshold, ensuring a "redirect" action.
const highMockConfidence = 0.95

// expectedRedirectStatus is the HTTP status code for permanent redirects.
const expectedRedirectStatus = 301

func TestHandleRecovery_ExactMatch_Redirects(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
	}
	config := core.Config{
		Thresholds: core.Thresholds{Redirect: highConfidenceThreshold},
	}
	mock := &MockLLMClient{}

	var callbackSlug string
	var callbackAction core.RecoveryAction
	onRecovery := func(slug string, action core.RecoveryAction) {
		callbackSlug = slug
		callbackAction = action
	}

	action, err := core.HandleRecovery(context.Background(), "hello-world", sitemap, config, mock, onRecovery)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if action.Type != "redirect" {
		t.Fatalf("action.Type = %q, want %q", action.Type, "redirect")
	}
	if action.URL != "https://example.com/hello-world" {
		t.Errorf("action.URL = %q, want %q", action.URL, "https://example.com/hello-world")
	}
	if action.Status != expectedRedirectStatus {
		t.Errorf("action.Status = %d, want %d", action.Status, expectedRedirectStatus)
	}
	if action.MatchType != core.MatchTypeExact {
		t.Errorf("action.MatchType = %q, want %q", action.MatchType, core.MatchTypeExact)
	}

	// Verify callback was called
	if callbackSlug != "hello-world" {
		t.Errorf("callback slug = %q, want %q", callbackSlug, "hello-world")
	}
	if callbackAction.Type != "redirect" {
		t.Errorf("callback action.Type = %q, want %q", callbackAction.Type, "redirect")
	}
}

func TestHandleRecovery_ExactAfterNormalisation_Redirects(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
	}
	config := core.Config{
		Thresholds: core.Thresholds{Redirect: highConfidenceThreshold},
	}
	mock := &MockLLMClient{}

	action, err := core.HandleRecovery(context.Background(), "HELLO-WORLD", sitemap, config, mock, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if action.Type != "redirect" {
		t.Fatalf("action.Type = %q, want %q", action.Type, "redirect")
	}
	if action.URL != "https://example.com/hello-world" {
		t.Errorf("action.URL = %q, want %q", action.URL, "https://example.com/hello-world")
	}
	if action.MatchType != core.MatchTypeExactAfterNormalisation {
		t.Errorf("action.MatchType = %q, want %q", action.MatchType, core.MatchTypeExactAfterNormalisation)
	}
}

func TestHandleRecovery_HighLLMConfidence_Redirects(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "complete-css-course", Title: "Complete CSS Course", URL: "https://example.com/complete-css-course"},
	}
	matchedSlug := "complete-css-course"
	mock := &MockLLMClient{
		Response: mockLLMResponseJSON(highMockConfidence, &matchedSlug, "Strong semantic match"),
	}
	config := core.Config{
		Thresholds: core.Thresholds{Redirect: highConfidenceThreshold},
	}

	action, err := core.HandleRecovery(context.Background(), "css-complete-course", sitemap, config, mock, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if action.Type != "redirect" {
		t.Fatalf("action.Type = %q, want %q", action.Type, "redirect")
	}
	if action.URL != "https://example.com/complete-css-course" {
		t.Errorf("action.URL = %q, want %q", action.URL, "https://example.com/complete-css-course")
	}
	if action.MatchType != core.MatchTypeSemanticLLM {
		t.Errorf("action.MatchType = %q, want %q", action.MatchType, core.MatchTypeSemanticLLM)
	}
}

func TestHandleRecovery_LowLLMConfidence_Unmatched(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "complete-css-course", Title: "Complete CSS Course", URL: "https://example.com/complete-css-course"},
	}
	matchedSlug := "complete-css-course"
	mock := &MockLLMClient{
		Response: mockLLMResponseJSON(lowMockConfidence, &matchedSlug, "Weak match"),
	}
	config := core.Config{
		Thresholds: core.Thresholds{Redirect: highConfidenceThreshold},
	}

	action, err := core.HandleRecovery(context.Background(), "totally-unrelated", sitemap, config, mock, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if action.Type != "unmatched" {
		t.Fatalf("action.Type = %q, want %q", action.Type, "unmatched")
	}
	if action.URL != "" {
		t.Errorf("action.URL = %q, want empty for unmatched", action.URL)
	}
	if action.Status != 0 {
		t.Errorf("action.Status = %d, want 0 for unmatched", action.Status)
	}
}

func TestHandleRecovery_EmptySlug_Unmatched(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
	}
	mock := &MockLLMClient{}
	config := core.Config{
		Thresholds: core.Thresholds{Redirect: highConfidenceThreshold},
	}

	action, err := core.HandleRecovery(context.Background(), "", sitemap, config, mock, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if action.Type != "unmatched" {
		t.Fatalf("action.Type = %q, want %q", action.Type, "unmatched")
	}
	if action.MatchType != core.MatchTypeNoMatch {
		t.Errorf("action.MatchType = %q, want %q", action.MatchType, core.MatchTypeNoMatch)
	}
}

func TestHandleRecovery_NilCallback_NoPanic(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
	}
	mock := &MockLLMClient{}
	config := core.Config{
		Thresholds: core.Thresholds{Redirect: highConfidenceThreshold},
	}

	// Should not panic with nil callback.
	action, err := core.HandleRecovery(context.Background(), "hello-world", sitemap, config, mock, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if action.Type != "redirect" {
		t.Errorf("action.Type = %q, want %q", action.Type, "redirect")
	}
}

func TestHandleRecovery_OnRecoveryCalledForUnmatched(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
	}
	mock := &MockLLMClient{
		Response: mockLLMResponseJSON(lowMockConfidence, nil, "No match"),
	}
	config := core.Config{
		Thresholds: core.Thresholds{Redirect: highConfidenceThreshold},
	}

	callbackCalled := false
	onRecovery := func(slug string, action core.RecoveryAction) {
		callbackCalled = true
		if action.Type != "unmatched" {
			t.Errorf("callback action.Type = %q, want %q", action.Type, "unmatched")
		}
	}

	_, err := core.HandleRecovery(context.Background(), "totally-unrelated", sitemap, config, mock, onRecovery)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if !callbackCalled {
		t.Error("onRecovery callback should be called for unmatched results")
	}
}

func TestHandleRecovery_LLMError_PropagatesError(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "complete-css-course", Title: "Complete CSS Course", URL: "https://example.com/complete-css-course"},
	}
	mock := &MockLLMClient{
		Err: errLLMUnavailable,
	}
	config := core.Config{
		Thresholds: core.Thresholds{Redirect: highConfidenceThreshold},
	}

	_, err := core.HandleRecovery(context.Background(), "random-topic", sitemap, config, mock, nil)

	if err == nil {
		t.Fatal("expected error from LLM failure, got nil")
	}
	if !errors.Is(err, errLLMUnavailable) {
		t.Errorf("error should wrap the original LLM error; got %v", err)
	}
}

func TestHandleRecovery_WebhookURL_DoesNotBlockReturn(t *testing.T) {
	sitemap := []core.SitemapEntry{
		{Slug: "hello-world", Title: "Hello World", URL: "https://example.com/hello-world"},
	}
	mock := &MockLLMClient{
		Response: mockLLMResponseJSON(lowMockConfidence, nil, "No match"),
	}
	config := core.Config{
		Thresholds: core.Thresholds{Redirect: highConfidenceThreshold},
		WebhookURL: "https://example.com/webhook",
	}

	// This should return without blocking even though webhook is set.
	// The webhook fires in a goroutine.
	action, err := core.HandleRecovery(context.Background(), "unrelated-slug", sitemap, config, mock, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if action.Type != "unmatched" {
		t.Errorf("action.Type = %q, want %q", action.Type, "unmatched")
	}
}

// errLLMUnavailable is a sentinel error used in tests.
var errLLMUnavailable = errSentinel("LLM service unavailable")

type errSentinel string

func (e errSentinel) Error() string { return string(e) }
