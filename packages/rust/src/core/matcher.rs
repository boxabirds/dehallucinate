//! 404 Recovery — Slug Matcher.
//!
//! Three-tier matching cascade: exact -> LLM semantic -> word-overlap fallback.

use std::collections::HashSet;

use super::constants::{EXACT_MATCH_CONFIDENCE, FALLBACK_CONFIDENCE_DISCOUNT};
use super::llm::strip_markdown_fences;
use super::normalise::{normalise, tokenise};
use super::prompt::{build_user_prompt, system_prompt};
use super::types::{
    Config, LLMClient, LLMMatchResponse, MatchResult, MatchType, SitemapEntry,
};

/// Match a 404 slug against the sitemap. Exact -> LLM semantic.
///
/// Errors are propagated from the LLM client and JSON parsing — callers
/// decide whether to fall back to `fallback_match` or surface the error.
pub async fn match_slug(
    slug: &str,
    sitemap: &[SitemapEntry],
    config: &Config,
    llm_client: &dyn LLMClient,
) -> Result<MatchResult, Box<dyn std::error::Error + Send + Sync>> {
    let clean = normalise(slug);

    if clean.is_empty() {
        return Ok(MatchResult {
            confidence: 0.0,
            matched_entry: None,
            suggested_slug: None,
            reasoning: "Empty slug after normalisation".into(),
            match_type: MatchType::NoMatch,
        });
    }

    // 1. Exact match
    for entry in sitemap {
        let normalised_entry = normalise(&entry.slug);
        if normalised_entry == clean {
            let match_type = if entry.slug == slug {
                MatchType::Exact
            } else {
                MatchType::ExactAfterNormalisation
            };
            return Ok(MatchResult {
                confidence: EXACT_MATCH_CONFIDENCE,
                matched_entry: Some(entry.clone()),
                suggested_slug: Some(entry.slug.clone()),
                reasoning: "Exact match after normalisation".into(),
                match_type,
            });
        }
    }

    // 2. LLM semantic match — errors propagate to the caller
    let user_prompt = build_user_prompt(&clean, sitemap);
    let text = llm_client
        .call_llm(system_prompt(), &user_prompt, &config.llm)
        .await?;

    let text = strip_markdown_fences(&text);
    let parsed = serde_json::from_str::<LLMMatchResponse>(text.trim())
        .map_err(|e| -> Box<dyn std::error::Error + Send + Sync> { Box::new(e) })?;

    let matched = parsed
        .matched_slug
        .as_deref()
        .and_then(|ms| {
            let norm = normalise(ms);
            sitemap.iter().find(|e| normalise(&e.slug) == norm)
        })
        .cloned();

    Ok(MatchResult {
        confidence: parsed.confidence,
        matched_entry: matched,
        suggested_slug: Some(parsed.matched_slug.unwrap_or_else(|| clean.clone())),
        reasoning: parsed.reasoning,
        match_type: MatchType::SemanticLlm,
    })
}

/// Word-overlap fallback when the LLM API is unavailable.
pub fn fallback_match(slug: &str, sitemap: &[SitemapEntry]) -> MatchResult {
    let words: HashSet<String> = tokenise(slug).into_iter().collect();
    let mut best_score = 0.0_f64;
    let mut best_entry: Option<&SitemapEntry> = None;

    for entry in sitemap {
        let entry_words: HashSet<String> = tokenise(&entry.slug).into_iter().collect();
        if words.is_empty() || entry_words.is_empty() {
            continue;
        }
        let overlap = words.intersection(&entry_words).count() as f64;
        let max_len = words.len().max(entry_words.len()) as f64;
        let score = overlap / max_len;
        if score > best_score {
            best_score = score;
            best_entry = Some(entry);
        }
    }

    let confidence = best_score * FALLBACK_CONFIDENCE_DISCOUNT;
    let match_type = if best_entry.is_some() {
        MatchType::WordOverlapFallback
    } else {
        MatchType::NoMatch
    };

    MatchResult {
        confidence,
        matched_entry: best_entry.cloned(),
        suggested_slug: best_entry.map(|e| e.slug.clone()).or_else(|| Some(slug.into())),
        reasoning: "Fallback word-overlap match (API unavailable)".into(),
        match_type,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_sitemap() -> Vec<SitemapEntry> {
        vec![
            SitemapEntry {
                slug: "backlink-analysis".into(),
                title: "Backlink Analysis Guide".into(),
                url: "https://example.com/backlink-analysis".into(),
            },
            SitemapEntry {
                slug: "seo-basics".into(),
                title: "SEO Basics".into(),
                url: "https://example.com/seo-basics".into(),
            },
        ]
    }

    #[test]
    fn fallback_match_finds_overlap() {
        let result = fallback_match("backlink-guide", &sample_sitemap());
        assert!(result.confidence > 0.0);
        assert_eq!(result.match_type, MatchType::WordOverlapFallback);
        assert!(result.matched_entry.is_some());
    }

    #[test]
    fn fallback_match_no_overlap() {
        let result = fallback_match("completely-unrelated", &sample_sitemap());
        assert_eq!(result.confidence, 0.0);
        assert_eq!(result.match_type, MatchType::NoMatch);
    }

    #[test]
    fn fallback_match_empty_sitemap() {
        let result = fallback_match("anything", &[]);
        assert_eq!(result.confidence, 0.0);
        assert_eq!(result.match_type, MatchType::NoMatch);
    }
}
