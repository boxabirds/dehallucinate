package core

import (
	"bytes"
	"context"
	"encoding/json"
	"log"
	"net/http"
	"time"
)

// zeroAction is the zero-value RecoveryAction returned alongside errors.
var zeroAction RecoveryAction

// redirectStatus is the HTTP status code for permanent redirects.
const redirectStatus = 301

// webhookTimeout is the timeout for webhook POST requests.
const webhookTimeout = 5 * time.Second

// OnRecovery is a callback for recovery events.
type OnRecovery func(slug string, action RecoveryAction)

// HandleRecovery decides whether to redirect or return 404.
func HandleRecovery(
	ctx context.Context,
	slug string,
	sitemap []SitemapEntry,
	config Config,
	llmClient LLMCaller,
	onRecovery OnRecovery,
) (RecoveryAction, error) {
	result, err := MatchSlug(ctx, slug, sitemap, config, llmClient)
	if err != nil {
		return zeroAction, err
	}

	if result.Confidence >= config.Thresholds.Redirect && result.MatchedEntry != nil {
		action := RecoveryAction{
			Type:      "redirect",
			URL:       result.MatchedEntry.URL,
			Status:    redirectStatus,
			Slug:      result.MatchedEntry.Slug,
			Reasoning: result.Reasoning,
			MatchType: result.MatchType,
		}

		if onRecovery != nil {
			onRecovery(slug, action)
		}

		return action, nil
	}

	action := RecoveryAction{
		Type:      "unmatched",
		Slug:      slug,
		Reasoning: result.Reasoning,
		MatchType: result.MatchType,
	}

	// Fire webhook asynchronously if configured
	if config.WebhookURL != "" {
		go fireWebhook(config.WebhookURL, slug, result.Confidence, result.Reasoning)
	}

	if onRecovery != nil {
		onRecovery(slug, action)
	}

	return action, nil
}

func fireWebhook(url, slug string, confidence float64, reasoning string) {
	body, err := json.Marshal(map[string]any{
		"slug":       slug,
		"confidence": confidence,
		"reasoning":  reasoning,
	})
	if err != nil {
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), webhookTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		log.Printf("[dehallucinate] webhook error: %v", err)
		return
	}
	resp.Body.Close()
}
