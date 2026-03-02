//! Axum adapter for 404 recovery.
//!
//! ```rust
//! use recovery404::adapters::axum::recovery_fallback;
//!
//! let app = Router::new()
//!     .route("/", get(index))
//!     .fallback(recovery_fallback(sitemap, config));
//! ```

#[cfg(feature = "axum-adapter")]
use axum::{
    extract::Request,
    http::StatusCode,
    response::{IntoResponse, Redirect, Response},
};

use std::sync::Arc;

use crate::core::handler::handle_recovery;
use crate::core::types::{Config, RecoveryAction, SitemapEntry};

#[cfg(feature = "axum-adapter")]
pub fn recovery_fallback(
    sitemap: Vec<SitemapEntry>,
    config: Config,
) -> axum::routing::MethodRouter {
    let state = Arc::new((sitemap, config));

    axum::routing::any(move |req: Request| {
        let state = state.clone();
        async move {
            let slug = req.uri().path().to_string();
            let (sitemap, config) = state.as_ref();

            match handle_recovery(&slug, sitemap, config).await {
                RecoveryAction::Redirect { url, .. } => {
                    Redirect::permanent(&url).into_response()
                }
                RecoveryAction::Unmatched { reasoning, .. } => {
                    (
                        StatusCode::NOT_FOUND,
                        [("X-Recovery-Reason", reasoning)],
                        "<html><body><h1>Page not found</h1></body></html>",
                    )
                        .into_response()
                }
            }
        }
    })
}
