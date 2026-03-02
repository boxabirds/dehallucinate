//! Integration tests for match_slug() with a mock LLM client.

mod common;

use common::{load_all_sitemaps, load_test_cases, filter_by_transform, to_sitemap_entries};
use dehallucinate::core::constants::{
    DEFAULT_MAX_TOKENS, DEFAULT_REDIRECT_THRESHOLD, DEFAULT_TEMPERATURE, EXACT_MATCH_CONFIDENCE,
};
use dehallucinate::core::matcher::match_slug;
use dehallucinate::core::types::{
    Config, LLMClient, LLMConfig, MatchType, SitemapEntry, Thresholds,
};
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

// ---------------------------------------------------------------------------
// Mock LLM client
// ---------------------------------------------------------------------------

/// Mock LLM client that returns a pre-configured response string.
struct MockLLMClient {
    response: Result<String, String>,
    call_count: Arc<AtomicUsize>,
}

impl MockLLMClient {
    fn with_ok(json: &str) -> Self {
        Self {
            response: Ok(json.to_string()),
            call_count: Arc::new(AtomicUsize::new(0)),
        }
    }

    fn with_err(msg: &str) -> Self {
        Self {
            response: Err(msg.to_string()),
            call_count: Arc::new(AtomicUsize::new(0)),
        }
    }

    fn calls(&self) -> usize {
        self.call_count.load(Ordering::SeqCst)
    }
}

impl LLMClient for MockLLMClient {
    fn call_llm(
        &self,
        _system_prompt: &str,
        _user_prompt: &str,
        _config: &LLMConfig,
    ) -> Pin<Box<dyn Future<Output = Result<String, Box<dyn std::error::Error + Send + Sync>>> + Send + '_>>
    {
        self.call_count.fetch_add(1, Ordering::SeqCst);
        let result = self.response.clone();
        Box::pin(async move {
            match result {
                Ok(text) => Ok(text),
                Err(msg) => Err(msg.into()),
            }
        })
    }
}

// ---------------------------------------------------------------------------
// Config helper
// ---------------------------------------------------------------------------

fn test_config() -> Config {
    Config {
        llm: LLMConfig {
            provider: "mock".into(),
            model: "mock-model".into(),
            api_key: "test-key".into(),
            max_tokens: DEFAULT_MAX_TOKENS,
            temperature: DEFAULT_TEMPERATURE,
        },
        thresholds: Thresholds {
            redirect: DEFAULT_REDIRECT_THRESHOLD,
            log_unmatched: false,
        },
        base_url: "https://example.com".into(),
        webhook_url: None,
    }
}

fn small_sitemap() -> Vec<SitemapEntry> {
    vec![
        SitemapEntry {
            slug: "complete-css-course".into(),
            title: "Complete CSS Course".into(),
            url: "https://example.com/complete-css-course".into(),
        },
        SitemapEntry {
            slug: "seo-basics".into(),
            title: "SEO Basics".into(),
            url: "https://example.com/seo-basics".into(),
        },
        SitemapEntry {
            slug: "backlink-analysis".into(),
            title: "Backlink Analysis Guide".into(),
            url: "https://example.com/backlink-analysis".into(),
        },
    ]
}

// ---------------------------------------------------------------------------
// Exact match — LLM should NOT be called
// ---------------------------------------------------------------------------

#[tokio::test]
async fn exact_match_skips_llm() {
    let mock = MockLLMClient::with_ok("should not be called");
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("complete-css-course", &sitemap, &config, &mock).await.unwrap();

    assert_eq!(result.match_type, MatchType::Exact);
    assert_eq!(result.confidence, EXACT_MATCH_CONFIDENCE);
    assert!(result.matched_entry.is_some());
    assert_eq!(result.matched_entry.unwrap().slug, "complete-css-course");
    assert_eq!(mock.calls(), 0, "LLM should not be called for exact matches");
}

#[tokio::test]
async fn exact_after_normalisation_skips_llm() {
    let mock = MockLLMClient::with_ok("should not be called");
    let config = test_config();
    let sitemap = small_sitemap();

    // Case variant should normalise to exact match
    let result = match_slug("Complete-CSS-Course", &sitemap, &config, &mock).await.unwrap();

    assert_eq!(result.match_type, MatchType::ExactAfterNormalisation);
    assert_eq!(result.confidence, EXACT_MATCH_CONFIDENCE);
    assert_eq!(mock.calls(), 0);
}

// ---------------------------------------------------------------------------
// Fixture-driven exact matches — LLM should not be called
// ---------------------------------------------------------------------------

#[tokio::test]
async fn fixture_exact_match_cases_skip_llm() {
    let cases = load_test_cases();
    let sitemaps = load_all_sitemaps();
    let exact_transforms = [
        "case_variant",
        "extension_variant",
        "separator_variant",
        "url_encoded",
        "date_prefix",
        "trailing_slash",
    ];

    let config = test_config();

    for transform in &exact_transforms {
        let filtered = filter_by_transform(&cases, transform);
        for tc in &filtered {
            let sitemap_raw = sitemaps.get(&tc.sitemap_source).unwrap_or_else(|| {
                panic!("Missing sitemap: {}", tc.sitemap_source)
            });
            let sitemap = to_sitemap_entries(sitemap_raw);
            let mock = MockLLMClient::with_ok("should not be called");

            let result = match_slug(&tc.input_slug, &sitemap, &config, &mock).await.unwrap();

            assert!(
                result.match_type == MatchType::Exact
                    || result.match_type == MatchType::ExactAfterNormalisation,
                "[{}] expected Exact or ExactAfterNormalisation, got {:?}",
                tc.id,
                result.match_type
            );
            assert_eq!(
                result.confidence, EXACT_MATCH_CONFIDENCE,
                "[{}] expected confidence {} for exact match",
                tc.id, EXACT_MATCH_CONFIDENCE
            );
            assert_eq!(
                mock.calls(),
                0,
                "[{}] LLM should not be called for exact matches",
                tc.id
            );
        }
    }
}

// ---------------------------------------------------------------------------
// Semantic LLM match
// ---------------------------------------------------------------------------

#[tokio::test]
async fn semantic_match_uses_llm_response() {
    let llm_json = serde_json::json!({
        "confidence": 0.92,
        "matched_slug": "seo-basics",
        "reasoning": "Close semantic match"
    });
    let mock = MockLLMClient::with_ok(&llm_json.to_string());
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("seo-fundamentals", &sitemap, &config, &mock).await.unwrap();

    assert_eq!(result.match_type, MatchType::SemanticLlm);
    assert_eq!(result.confidence, 0.92);
    assert!(result.matched_entry.is_some());
    assert_eq!(result.matched_entry.unwrap().slug, "seo-basics");
    assert_eq!(mock.calls(), 1);
}

// ---------------------------------------------------------------------------
// Low confidence LLM response
// ---------------------------------------------------------------------------

#[tokio::test]
async fn low_confidence_llm_match_returns_semantic_type() {
    let llm_json = serde_json::json!({
        "confidence": 0.3,
        "matched_slug": "seo-basics",
        "reasoning": "Weak semantic match"
    });
    let mock = MockLLMClient::with_ok(&llm_json.to_string());
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("random-topic-unrelated", &sitemap, &config, &mock).await.unwrap();

    assert_eq!(result.match_type, MatchType::SemanticLlm);
    assert_eq!(result.confidence, 0.3);
    assert_eq!(mock.calls(), 1);
}

// ---------------------------------------------------------------------------
// LLM error -> propagated Err
// ---------------------------------------------------------------------------

#[tokio::test]
async fn llm_error_propagates_as_err() {
    let mock = MockLLMClient::with_err("API timeout");
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("backlink-guide", &sitemap, &config, &mock).await;

    assert!(result.is_err(), "LLM error should propagate as Err");
    let err_msg = result.unwrap_err().to_string();
    assert!(err_msg.contains("API timeout"), "Error should contain the original message");
    assert_eq!(mock.calls(), 1, "LLM should have been attempted once");
}

// ---------------------------------------------------------------------------
// Malformed JSON -> propagated Err
// ---------------------------------------------------------------------------

#[tokio::test]
async fn malformed_json_propagates_as_err() {
    let mock = MockLLMClient::with_ok("this is not valid json {{{");
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("backlink-guide", &sitemap, &config, &mock).await;

    assert!(result.is_err(), "JSON parse failure should propagate as Err");
    assert_eq!(mock.calls(), 1);
}

#[tokio::test]
async fn llm_returns_markdown_fenced_json() {
    let fenced = "```json\n{\"confidence\":0.88,\"matched_slug\":\"seo-basics\",\"reasoning\":\"Fenced response\"}\n```";
    let mock = MockLLMClient::with_ok(fenced);
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("seo-fundamentals", &sitemap, &config, &mock).await.unwrap();

    assert_eq!(result.match_type, MatchType::SemanticLlm);
    assert_eq!(result.confidence, 0.88);
    assert_eq!(mock.calls(), 1);
}

// ---------------------------------------------------------------------------
// Empty slug -> no_match
// ---------------------------------------------------------------------------

#[tokio::test]
async fn empty_slug_returns_no_match_without_calling_llm() {
    let mock = MockLLMClient::with_ok("should not be called");
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("", &sitemap, &config, &mock).await.unwrap();

    assert_eq!(result.match_type, MatchType::NoMatch);
    assert_eq!(result.confidence, 0.0);
    assert!(result.matched_entry.is_none());
    assert_eq!(mock.calls(), 0);
}

#[tokio::test]
async fn whitespace_only_slug_returns_no_match() {
    let mock = MockLLMClient::with_ok("should not be called");
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("   ", &sitemap, &config, &mock).await.unwrap();

    assert_eq!(result.match_type, MatchType::NoMatch);
    assert_eq!(result.confidence, 0.0);
    assert_eq!(mock.calls(), 0);
}

// ---------------------------------------------------------------------------
// LLM returns slug not in sitemap
// ---------------------------------------------------------------------------

#[tokio::test]
async fn llm_returns_nonexistent_slug_results_in_no_matched_entry() {
    let llm_json = serde_json::json!({
        "confidence": 0.9,
        "matched_slug": "nonexistent-page",
        "reasoning": "Hallucinated response"
    });
    let mock = MockLLMClient::with_ok(&llm_json.to_string());
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("some-query", &sitemap, &config, &mock).await.unwrap();

    assert_eq!(result.match_type, MatchType::SemanticLlm);
    assert!(result.matched_entry.is_none());
    assert_eq!(mock.calls(), 1);
}

// ---------------------------------------------------------------------------
// LLM returns null matched_slug
// ---------------------------------------------------------------------------

#[tokio::test]
async fn llm_returns_null_matched_slug() {
    let llm_json = serde_json::json!({
        "confidence": 0.1,
        "matched_slug": null,
        "reasoning": "No good match found"
    });
    let mock = MockLLMClient::with_ok(&llm_json.to_string());
    let config = test_config();
    let sitemap = small_sitemap();

    let result = match_slug("some-query", &sitemap, &config, &mock).await.unwrap();

    assert_eq!(result.match_type, MatchType::SemanticLlm);
    assert!(result.matched_entry.is_none());
    assert_eq!(result.confidence, 0.1);
}
