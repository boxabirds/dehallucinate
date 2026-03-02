package core

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"strings"
)

//go:embed prompt.json
var promptJSON []byte

var promptData struct {
	System       string `json:"system"`
	UserTemplate string `json:"user_template"`
}

// SystemPrompt is the system-level instruction for the LLM.
var SystemPrompt string

func init() {
	if err := json.Unmarshal(promptJSON, &promptData); err != nil {
		panic(fmt.Sprintf("failed to parse embedded prompt.json: %v", err))
	}
	SystemPrompt = promptData.System
}

// BuildUserPrompt constructs the user prompt with the slug and sitemap entries.
func BuildUserPrompt(slug string, sitemap []SitemapEntry) string {
	var sb strings.Builder
	for _, entry := range sitemap {
		sb.WriteString(fmt.Sprintf("- /%s (%s)\n", entry.Slug, entry.Title))
	}

	result := promptData.UserTemplate
	result = strings.ReplaceAll(result, "{slug}", slug)
	result = strings.ReplaceAll(result, "{count}", fmt.Sprintf("%d", len(sitemap)))
	result = strings.ReplaceAll(result, "{sitemap_text}", sb.String())
	return result
}
