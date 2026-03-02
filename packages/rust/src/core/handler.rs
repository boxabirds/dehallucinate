//! 404 Recovery — Handler (decision layer).

use super::matcher::match_slug;
use super::types::{Config, LLMClient, RecoveryAction, SitemapEntry};

/// HTTP status code for permanent redirect.
const REDIRECT_STATUS: u16 = 301;

/// Webhook request timeout in seconds.
const WEBHOOK_TIMEOUT_SECS: u64 = 5;

/// Callback type for recovery events.
pub type OnRecovery = Box<dyn Fn(&str, &RecoveryAction) + Send + Sync>;

/// Decide whether to redirect or return 404.
pub async fn handle_recovery(
    slug: &str,
    sitemap: &[SitemapEntry],
    config: &Config,
    llm_client: &dyn LLMClient,
    on_recovery: Option<&OnRecovery>,
) -> Result<RecoveryAction, Box<dyn std::error::Error + Send + Sync>> {
    let result = match_slug(slug, sitemap, config, llm_client).await?;

    if result.confidence >= config.thresholds.redirect && result.matched_entry.is_some() {
        let entry = result.matched_entry.unwrap();
        let action = RecoveryAction {
            action_type: "redirect".into(),
            url: Some(entry.url.clone()),
            status: Some(REDIRECT_STATUS),
            slug: Some(entry.slug.clone()),
            reasoning: Some(result.reasoning),
            match_type: Some(result.match_type),
        };

        if let Some(callback) = on_recovery {
            callback(slug, &action);
        }

        return Ok(action);
    }

    let action = RecoveryAction {
        action_type: "unmatched".into(),
        url: None,
        status: None,
        slug: Some(slug.into()),
        reasoning: Some(result.reasoning),
        match_type: Some(result.match_type),
    };

    // Fire webhook asynchronously if configured
    if let Some(webhook_url) = &config.webhook_url {
        let url = webhook_url.clone();
        let slug_owned = slug.to_string();
        let confidence = result.confidence;
        let reasoning = action.reasoning.clone().unwrap_or_default();

        tokio::spawn(async move {
            fire_webhook(&url, &slug_owned, confidence, &reasoning).await;
        });
    }

    if let Some(callback) = on_recovery {
        callback(slug, &action);
    }

    Ok(action)
}

/// Fire-and-forget webhook notification for unmatched slugs.
async fn fire_webhook(url: &str, slug: &str, confidence: f64, reasoning: &str) {
    let body = serde_json::json!({
        "slug": slug,
        "confidence": confidence,
        "reasoning": reasoning,
    });

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(WEBHOOK_TIMEOUT_SECS))
        .build();

    if let Ok(client) = client {
        let _ = client.post(url).json(&body).send().await;
    }
}
