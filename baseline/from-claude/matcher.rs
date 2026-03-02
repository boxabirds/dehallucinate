use serde::Deserialize;
use std::collections::HashSet;

use super::llm::call_llm;
use super::normalise::{normalise, tokenise};
use super::prompt::{build_user_prompt, SYSTEM_PROMPT};
use super::types::{Config, MatchResult, SitemapEntry};

#[derive(Deserialize)]
struct LLMMatch {
    confidence: f64,
    matched_slug: Option<String>,
    reasoning: Option<String>,
}

pub async fn match_slug(
    slug: &str,
    sitemap: &[SitemapEntry],
    config: &Config,
) -> MatchResult {
    let clean = normalise(slug);

    // 1. Exact match
    if let Some(entry) = sitemap.iter().find(|e| normalise(&e.slug) == clean) {
        return MatchResult {
            confidence: 1.0,
            matched_entry: Some(entry.clone()),
            suggested_slug: entry.slug.clone(),
            reasoning: "Exact match after normalisation".into(),
        };
    }

    // 2. LLM semantic match
    let user_prompt = build_user_prompt(&clean, sitemap);
    match call_llm(SYSTEM_PROMPT, &user_prompt, &config.llm).await {
        Ok(text) => {
            let cleaned = text.replace("```json", "").replace("```", "");
            match serde_json::from_str::<LLMMatch>(cleaned.trim()) {
                Ok(parsed) => {
                    let matched_slug_norm = parsed
                        .matched_slug
                        .as_deref()
                        .map(normalise)
                        .unwrap_or_default();

                    let matched = sitemap
                        .iter()
                        .find(|e| normalise(&e.slug) == matched_slug_norm)
                        .cloned();

                    MatchResult {
                        confidence: parsed.confidence,
                        matched_entry: matched,
                        suggested_slug: parsed.matched_slug.unwrap_or(clean),
                        reasoning: parsed.reasoning.unwrap_or_default(),
                    }
                }
                Err(e) => {
                    eprintln!("[404-recovery] JSON parse error: {e}");
                    fallback_match(&clean, sitemap)
                }
            }
        }
        Err(e) => {
            eprintln!("[404-recovery] LLM error, using fallback: {e}");
            fallback_match(&clean, sitemap)
        }
    }
}

fn fallback_match(slug: &str, sitemap: &[SitemapEntry]) -> MatchResult {
    let words: HashSet<String> = tokenise(slug).into_iter().collect();
    let mut best_score = 0.0_f64;
    let mut best_entry: Option<&SitemapEntry> = None;

    for entry in sitemap {
        let entry_words: HashSet<String> = tokenise(&entry.slug).into_iter().collect();
        let overlap = words.intersection(&entry_words).count() as f64;
        let max_len = words.len().max(entry_words.len()) as f64;
        if max_len == 0.0 {
            continue;
        }
        let score = overlap / max_len;
        if score > best_score {
            best_score = score;
            best_entry = Some(entry);
        }
    }

    MatchResult {
        confidence: best_score * 0.7,
        matched_entry: best_entry.cloned(),
        suggested_slug: best_entry.map(|e| e.slug.clone()).unwrap_or(slug.into()),
        reasoning: "Fallback word-overlap match (API unavailable)".into(),
    }
}
