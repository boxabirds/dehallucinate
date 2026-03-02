package core

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
)

var fenceRe = regexp.MustCompile("(?s)```(?:json)?\\s*|```")

// requestTimeout is the HTTP request timeout for LLM calls.
const requestTimeout = 30 * time.Second

// GeminiLLMClient is the default implementation of LLMCaller using the Gemini API.
type GeminiLLMClient struct{}

// CallLLM calls the Gemini API with the given prompts and config.
func (c *GeminiLLMClient) CallLLM(
	ctx context.Context,
	systemPrompt, userPrompt string,
	config LLMConfig,
) (string, error) {
	url := fmt.Sprintf("%s/%s:generateContent?key=%s",
		GeminiAPIBaseURL, config.Model, config.APIKey)

	body := map[string]any{
		"contents": []map[string]any{
			{
				"role":  "user",
				"parts": []map[string]any{{"text": userPrompt}},
			},
		},
		"systemInstruction": map[string]any{
			"parts": []map[string]any{{"text": systemPrompt}},
		},
		"generationConfig": map[string]any{
			"maxOutputTokens": config.MaxTokens,
			"temperature":     config.Temperature,
		},
	}

	jsonBody, err := json.Marshal(body)
	if err != nil {
		return "", fmt.Errorf("marshal request: %w", err)
	}

	ctx, cancel := context.WithTimeout(ctx, requestTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(jsonBody))
	if err != nil {
		return "", fmt.Errorf("create request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("LLM request: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", fmt.Errorf("read response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("LLM returned status %d: %s", resp.StatusCode, string(respBody))
	}

	var result struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}

	if err := json.Unmarshal(respBody, &result); err != nil {
		return "", fmt.Errorf("parse LLM response: %w", err)
	}

	if len(result.Candidates) == 0 || len(result.Candidates[0].Content.Parts) == 0 {
		return "", fmt.Errorf("empty LLM response")
	}

	text := result.Candidates[0].Content.Parts[0].Text
	return StripMarkdownFences(text), nil
}

// StripMarkdownFences removes markdown code fences from LLM response text.
func StripMarkdownFences(text string) string {
	return strings.TrimSpace(fenceRe.ReplaceAllString(text, ""))
}
