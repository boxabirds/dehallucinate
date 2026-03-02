/// dehallucinate — Axum Fallback Handler
///
/// Intercepts 404 responses and attempts to recover hallucinated URLs
/// by matching them against your sitemap.
///
/// Usage:
/// ```rust
/// let app = Router::new()
///     .route("/", get(index))
///     // ... other routes ...
///     .fallback(dehallucinate_fallback);
/// ```

use axum::{
    extract::OriginalUri,
    response::{Redirect, IntoResponse, Response},
    http::StatusCode,
};
use dehallucinate::{handle_recovery, Config, SitemapEntry};

const BASE_URL: &str = "{{BASE_URL}}";

/// Load your sitemap entries here.
/// Replace this with your actual sitemap source.
fn load_sitemap() -> Vec<SitemapEntry> {
    vec![]
}

/// Axum fallback handler that attempts recovery on unmatched routes.
pub async fn dehallucinate_fallback(OriginalUri(uri): OriginalUri) -> Response {
    let sitemap = load_sitemap();

    let api_key = std::env::var("GEMINI_API_KEY").unwrap_or_default();
    let config = Config {
        base_url: BASE_URL.to_string(),
        llm: dehallucinate::LlmConfig {
            api_key,
            ..Default::default()
        },
        ..Default::default()
    };

    match handle_recovery(uri.path(), &sitemap, &config).await {
        Some(result) if result.redirect_to.is_some() => {
            Redirect::permanent(&result.redirect_to.unwrap()).into_response()
        }
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}
