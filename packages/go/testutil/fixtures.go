package testutil

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"

	"github.com/dehallucinate/dehallucinate-go/core"
	"github.com/joho/godotenv"
)

func init() {
	// Load .env from the repository root so GEMINI_API_KEY is available to e2e tests.
	_, thisFile, _, ok := runtime.Caller(0)
	if ok {
		repoRoot := filepath.Join(filepath.Dir(thisFile), "../../..")
		_ = godotenv.Load(filepath.Join(repoRoot, ".env"))
	}
}

// fixturesEnvVar is the environment variable that overrides the fixtures path.
const fixturesEnvVar = "DEHALLUCINATE_FIXTURES_PATH"

// relativeFixturesPath is the default path from this file to the shared fixtures directory.
const relativeFixturesPath = "../../../fixtures"

// TestCase represents a single entry in test-cases.json.
type TestCase struct {
	ID              string          `json:"id"`
	InputSlug       string          `json:"input_slug"`
	SitemapSource   string          `json:"sitemap_source"`
	Transform       string          `json:"transform"`
	ExpectedMatch   *ExpectedMatch  `json:"expected_match"`
	ConfidenceRange [2]float64      `json:"confidence_range"`
	MockLLMResponse *MockLLMResponse `json:"mock_llm_response"`
	Tags            []string        `json:"tags"`
}

// ExpectedMatch describes the expected matched slug and match type.
type ExpectedMatch struct {
	Slug      string `json:"slug"`
	MatchType string `json:"match_type"`
}

// MockLLMResponse is the mock LLM response for test cases that need one.
type MockLLMResponse struct {
	Confidence  float64 `json:"confidence"`
	MatchedSlug string  `json:"matched_slug"`
	Reasoning   string  `json:"reasoning"`
}

// fixturesDir returns the absolute path to the fixtures directory.
func fixturesDir() (string, error) {
	if env := os.Getenv(fixturesEnvVar); env != "" {
		abs, err := filepath.Abs(env)
		if err != nil {
			return "", fmt.Errorf("resolve %s=%q: %w", fixturesEnvVar, env, err)
		}
		return abs, nil
	}

	_, thisFile, _, ok := runtime.Caller(0)
	if !ok {
		return "", fmt.Errorf("unable to determine fixtures path via runtime.Caller")
	}
	return filepath.Join(filepath.Dir(thisFile), relativeFixturesPath), nil
}

// LoadTestCases reads and parses test-cases.json.
func LoadTestCases() ([]TestCase, error) {
	dir, err := fixturesDir()
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(dir, "test-cases.json"))
	if err != nil {
		return nil, fmt.Errorf("read test-cases.json: %w", err)
	}
	var cases []TestCase
	if err := json.Unmarshal(data, &cases); err != nil {
		return nil, fmt.Errorf("parse test-cases.json: %w", err)
	}
	return cases, nil
}

// LoadSitemap reads and parses a sitemap JSON file by source name.
func LoadSitemap(source string) ([]core.SitemapEntry, error) {
	dir, err := fixturesDir()
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(dir, "sitemaps", source+".json"))
	if err != nil {
		return nil, fmt.Errorf("read sitemap %q: %w", source, err)
	}
	var entries []core.SitemapEntry
	if err := json.Unmarshal(data, &entries); err != nil {
		return nil, fmt.Errorf("parse sitemap %q: %w", source, err)
	}
	return entries, nil
}

// FilterByTransform returns test cases matching the given transform value.
func FilterByTransform(cases []TestCase, transform string) []TestCase {
	var out []TestCase
	for _, tc := range cases {
		if tc.Transform == transform {
			out = append(out, tc)
		}
	}
	return out
}

// FilterByTag returns test cases that contain the given tag.
func FilterByTag(cases []TestCase, tag string) []TestCase {
	var out []TestCase
	for _, tc := range cases {
		for _, t := range tc.Tags {
			if t == tag {
				out = append(out, tc)
				break
			}
		}
	}
	return out
}

// FilterByMatchType returns test cases whose expected match type equals the given value.
// Cases with nil ExpectedMatch are excluded.
func FilterByMatchType(cases []TestCase, matchType string) []TestCase {
	var out []TestCase
	for _, tc := range cases {
		if tc.ExpectedMatch != nil && tc.ExpectedMatch.MatchType == matchType {
			out = append(out, tc)
		}
	}
	return out
}

// sitemapCache avoids re-reading the same sitemap file in a single test run.
var sitemapCache = make(map[string][]core.SitemapEntry)

// MustLoadSitemap loads a sitemap or panics. Results are cached per source.
func MustLoadSitemap(source string) []core.SitemapEntry {
	if cached, ok := sitemapCache[source]; ok {
		return cached
	}
	entries, err := LoadSitemap(source)
	if err != nil {
		panic(fmt.Sprintf("MustLoadSitemap(%q): %v", source, err))
	}
	sitemapCache[source] = entries
	return entries
}

// MustLoadTestCases loads test cases or panics.
func MustLoadTestCases() []TestCase {
	cases, err := LoadTestCases()
	if err != nil {
		panic(fmt.Sprintf("MustLoadTestCases: %v", err))
	}
	return cases
}
