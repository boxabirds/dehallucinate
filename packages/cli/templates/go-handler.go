// dehallucinate — Go net/http Handler
//
// Intercepts 404 responses and attempts to recover hallucinated URLs
// by matching them against your sitemap.
//
// Usage:
//
//	mux := http.NewServeMux()
//	// ... register your routes ...
//	wrapped := dehallucinate.Recovery404Handler(sitemap, config, llmClient, mux)
//	http.ListenAndServe(":8080", wrapped)
package main

import (
	"net/http"
	"os"

	"github.com/dehallucinate/dehallucinate-go/adapters"
	"github.com/dehallucinate/dehallucinate-go/core"
)

const baseURL = "{{BASE_URL}}"

func newDehallucinateHandler(upstream http.Handler) http.Handler {
	// Load your sitemap entries here.
	// Replace this with your actual sitemap source.
	sitemap := []core.SitemapEntry{}

	config := core.Config{
		BaseURL: baseURL,
		LLM: core.LLMConfig{
			APIKey: os.Getenv("GEMINI_API_KEY"),
		},
	}

	return adapters.Recovery404Handler(sitemap, config, nil, upstream)
}
