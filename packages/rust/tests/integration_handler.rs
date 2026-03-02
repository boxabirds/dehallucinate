//! Integration tests for handle_recovery() decision layer.

mod common;

use dehallucinate::core::constants::{
    DEFAULT_MAX_TOKENS, DEFAULT_REDIRECT_THRESHOLD, DEFAULT_TEMPERATURE,
};
use dehallucinate::core::handler::handle_recovery;
use dehallucinate::core::types::{
    Config, LLMClient, LLMConfig, MatchType, RecoveryAction, SitemapEntry, Thresholds,
};
use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

// ---------------------------------------------------------------------------
// Mock LLM client (same pattern as integration_matcher)
// ---------------------------------------------------------------------------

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
// Config / sitemap helpers
// ---------------------------------------------------------------------------

/// HTTP status code for permanent redirect (mirrors handler.rs).
const REDIRECT_STATUS: u16 = 301;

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
// Exact match -> redirect
// ---------------------------------------------------------------------------

#[tokio::test]
async fn exact_match_returns_redirect_action() {
    let mock = MockLLMClient::with_ok("unused");
    let config = test_config();
    let sitemap = small_sitemap();

    let action = handle_recovery("complete-css-course", &sitemap, &config, &mock, None).await.unwrap();

    assert_eq!(action.action_type, "redirect");
    assert_eq!(action.status, Some(REDIRECT_STATUS));
    assert_eq!(
        action.url,
        Some("https://example.com/complete-css-course".into())
    );
    assert_eq!(action.slug, Some("complete-css-course".into()));
    assert_eq!(action.match_type, Some(MatchType::Exact));
}

#[tokio::test]
async fn exact_after_normalisation_returns_redirect() {
    let mock = MockLLMClient::with_ok("unused");
    let config = test_config();
    let sitemap = small_sitemap();

    let action = handle_recovery("Complete-CSS-Course", &sitemap, &config, &mock, None).await.unwrap();

    assert_eq!(action.action_type, "redirect");
    assert_eq!(action.status, Some(REDIRECT_STATUS));
    assert_eq!(
        action.match_type,
        Some(MatchType::ExactAfterNormalisation)
    );
}

// ---------------------------------------------------------------------------
// High confidence LLM match -> redirect
// ---------------------------------------------------------------------------

#[tokio::test]
async fn high_confidence_llm_match_returns_redirect() {
    let llm_json = serde_json::json!({
        "confidence": 0.95,
        "matched_slug": "seo-basics",
        "reasoning": "Strong semantic match"
    });
    let mock = MockLLMClient::with_ok(&llm_json.to_string());
    let config = test_config();
    let sitemap = small_sitemap();

    let action = handle_recovery("seo-fundamentals", &sitemap, &config, &mock, None).await.unwrap();

    assert_eq!(action.action_type, "redirect");
    assert_eq!(action.status, Some(REDIRECT_STATUS));
    assert_eq!(action.url, Some("https://example.com/seo-basics".into()));
    assert_eq!(action.match_type, Some(MatchType::SemanticLlm));
}

// ---------------------------------------------------------------------------
// Low confidence -> unmatched
// ---------------------------------------------------------------------------

#[tokio::test]
async fn low_confidence_returns_unmatched() {
    let llm_json = serde_json::json!({
        "confidence": 0.3,
        "matched_slug": "seo-basics",
        "reasoning": "Weak match"
    });
    let mock = MockLLMClient::with_ok(&llm_json.to_string());
    let config = test_config();
    let sitemap = small_sitemap();

    let action = handle_recovery("random-unrelated-slug", &sitemap, &config, &mock, None).await.unwrap();

    assert_eq!(action.action_type, "unmatched");
    assert!(action.url.is_none());
    assert!(action.status.is_none());
    assert_eq!(action.slug, Some("random-unrelated-slug".into()));
}

// ---------------------------------------------------------------------------
// LLM error -> propagated Err
// ---------------------------------------------------------------------------

#[tokio::test]
async fn llm_error_propagates_through_handle_recovery() {
    let mock = MockLLMClient::with_err("API timeout");
    let config = test_config();
    let sitemap = small_sitemap();

    let result = handle_recovery("random-unrelated", &sitemap, &config, &mock, None).await;

    assert!(result.is_err(), "LLM error should propagate through handle_recovery");
    let err_msg = result.unwrap_err().to_string();
    assert!(err_msg.contains("API timeout"), "Error should contain the original message");
}

#[tokio::test]
async fn llm_error_propagates_even_with_word_overlap() {
    let mock = MockLLMClient::with_err("API timeout");
    let config = test_config();
    let sitemap = small_sitemap();

    // "analysis-backlink" has word overlap with "backlink-analysis" but
    // the LLM error should propagate instead of falling back.
    let result = handle_recovery("analysis-backlink", &sitemap, &config, &mock, None).await;

    assert!(result.is_err(), "LLM error should propagate, not fall back to word overlap");
}

// ---------------------------------------------------------------------------
// Empty slug -> unmatched
// ---------------------------------------------------------------------------

#[tokio::test]
async fn empty_slug_returns_unmatched() {
    let mock = MockLLMClient::with_ok("unused");
    let config = test_config();
    let sitemap = small_sitemap();

    let action = handle_recovery("", &sitemap, &config, &mock, None).await.unwrap();

    assert_eq!(action.action_type, "unmatched");
    assert_eq!(action.match_type, Some(MatchType::NoMatch));
}

// ---------------------------------------------------------------------------
// Callback invocation
// ---------------------------------------------------------------------------

#[tokio::test]
async fn on_recovery_callback_is_invoked_for_redirect() {
    let mock = MockLLMClient::with_ok("unused");
    let config = test_config();
    let sitemap = small_sitemap();
    let callback_called = Arc::new(AtomicUsize::new(0));
    let callback_called_clone = callback_called.clone();

    let on_recovery: dehallucinate::core::handler::OnRecovery =
        Box::new(move |_slug: &str, action: &RecoveryAction| {
            callback_called_clone.fetch_add(1, Ordering::SeqCst);
            assert_eq!(action.action_type, "redirect");
        });

    let _ = handle_recovery(
        "complete-css-course",
        &sitemap,
        &config,
        &mock,
        Some(&on_recovery),
    )
    .await
    .unwrap();

    assert_eq!(callback_called.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn on_recovery_callback_is_invoked_for_unmatched() {
    let mock = MockLLMClient::with_ok("unused");
    let config = test_config();
    let sitemap = small_sitemap();
    let callback_called = Arc::new(AtomicUsize::new(0));
    let callback_called_clone = callback_called.clone();

    let on_recovery: dehallucinate::core::handler::OnRecovery =
        Box::new(move |_slug: &str, action: &RecoveryAction| {
            callback_called_clone.fetch_add(1, Ordering::SeqCst);
            assert_eq!(action.action_type, "unmatched");
        });

    let _ = handle_recovery("", &sitemap, &config, &mock, Some(&on_recovery)).await.unwrap();

    assert_eq!(callback_called.load(Ordering::SeqCst), 1);
}

// ---------------------------------------------------------------------------
// Threshold boundary
// ---------------------------------------------------------------------------

#[tokio::test]
async fn confidence_exactly_at_threshold_redirects() {
    let llm_json = serde_json::json!({
        "confidence": DEFAULT_REDIRECT_THRESHOLD,
        "matched_slug": "seo-basics",
        "reasoning": "Match at threshold boundary"
    });
    let mock = MockLLMClient::with_ok(&llm_json.to_string());
    let config = test_config();
    let sitemap = small_sitemap();

    let action = handle_recovery("seo-fundamentals", &sitemap, &config, &mock, None).await.unwrap();

    assert_eq!(
        action.action_type, "redirect",
        "Confidence exactly at threshold should produce redirect"
    );
}

#[tokio::test]
async fn confidence_just_below_threshold_returns_unmatched() {
    /// Small epsilon below the redirect threshold.
    const BELOW_THRESHOLD_OFFSET: f64 = 0.01;
    let confidence = DEFAULT_REDIRECT_THRESHOLD - BELOW_THRESHOLD_OFFSET;
    let llm_json = serde_json::json!({
        "confidence": confidence,
        "matched_slug": "seo-basics",
        "reasoning": "Match just below threshold"
    });
    let mock = MockLLMClient::with_ok(&llm_json.to_string());
    let config = test_config();
    let sitemap = small_sitemap();

    let action = handle_recovery("seo-fundamentals", &sitemap, &config, &mock, None).await.unwrap();

    assert_eq!(
        action.action_type, "unmatched",
        "Confidence just below threshold should produce unmatched"
    );
}
