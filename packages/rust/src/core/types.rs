use serde::{Deserialize, Serialize};
use std::future::Future;
use std::pin::Pin;

/// A single page in the sitemap.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SitemapEntry {
    pub slug: String,
    pub title: String,
    pub url: String,
}

/// Categorises how a slug was matched.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum MatchType {
    Exact,
    ExactAfterNormalisation,
    SemanticLlm,
    WordOverlapFallback,
    NoMatch,
}

/// The outcome of a slug matching attempt.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MatchResult {
    pub confidence: f64,
    pub matched_entry: Option<SitemapEntry>,
    pub suggested_slug: Option<String>,
    pub reasoning: String,
    pub match_type: MatchType,
}

/// Configuration for the LLM provider.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LLMConfig {
    pub provider: String,
    pub model: String,
    pub api_key: String,
    pub max_tokens: u32,
    pub temperature: f64,
}

/// Confidence thresholds for decisions.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Thresholds {
    pub redirect: f64,
    pub log_unmatched: bool,
}

/// Top-level configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Config {
    pub llm: LLMConfig,
    pub thresholds: Thresholds,
    pub base_url: String,
    pub webhook_url: Option<String>,
}

/// The decision made after matching.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryAction {
    #[serde(rename = "type")]
    pub action_type: String, // "redirect" or "unmatched"
    pub url: Option<String>,
    pub status: Option<u16>,
    pub slug: Option<String>,
    pub reasoning: Option<String>,
    pub match_type: Option<MatchType>,
}

/// Raw shape of the LLM JSON response.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LLMMatchResponse {
    pub confidence: f64,
    pub matched_slug: Option<String>,
    pub reasoning: String,
}

/// Trait for making LLM calls — injectable for testing.
pub trait LLMClient: Send + Sync {
    fn call_llm(
        &self,
        system_prompt: &str,
        user_prompt: &str,
        config: &LLMConfig,
    ) -> Pin<Box<dyn Future<Output = Result<String, Box<dyn std::error::Error + Send + Sync>>> + Send + '_>>;
}
