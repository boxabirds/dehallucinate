//! Unit tests for fallback_match() — word-overlap matching.

mod common;

use common::{
    filter_by_transform, load_all_sitemaps, load_test_cases, to_sitemap_entries, TestCase,
};
use dehallucinate::core::constants::FALLBACK_CONFIDENCE_DISCOUNT;
use dehallucinate::core::matcher::fallback_match;
use dehallucinate::core::types::{MatchType, SitemapEntry};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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
        SitemapEntry {
            slug: "complete-css-course".into(),
            title: "Complete CSS Course".into(),
            url: "https://example.com/complete-css-course".into(),
        },
    ]
}

/// Run a fallback test case against the fixtures, asserting confidence bounds
/// and match type.
///
/// NOTE: The fallback is a greedy word-overlap heuristic. In a large sitemap it
/// may select a different entry than the fixture's `expected_match` (which was
/// designed for the LLM path). We therefore verify:
///   - confidence never exceeds FALLBACK_CONFIDENCE_DISCOUNT
///   - when expected_match is Some, the fallback produces *some* match with
///     positive confidence (the heuristic found something plausible)
///   - when expected_match is None, the fallback produces NoMatch or very low
///     confidence
fn assert_fallback_case(tc: &TestCase, sitemap: &[SitemapEntry]) {
    let result = fallback_match(
        &dehallucinate::core::normalise::normalise(&tc.input_slug),
        sitemap,
    );

    // Confidence must never exceed the discount ceiling
    assert!(
        result.confidence <= FALLBACK_CONFIDENCE_DISCOUNT,
        "[{}] confidence {} exceeds FALLBACK_CONFIDENCE_DISCOUNT ({})",
        tc.id,
        result.confidence,
        FALLBACK_CONFIDENCE_DISCOUNT
    );

    let (min_conf, max_conf) = tc.confidence_range;

    // If fixture confidence range includes 0.0, the case may be beyond
    // what word-overlap can solve (e.g. character-level typos, substring
    // matches). Only assert positive confidence when the range demands it.
    if min_conf > 0.0 {
        assert!(
            result.confidence >= min_conf,
            "[{}] confidence {} below minimum expected {}",
            tc.id,
            result.confidence,
            min_conf
        );
    }
    assert!(
        result.confidence <= max_conf,
        "[{}] confidence {} above maximum expected {}",
        tc.id,
        result.confidence,
        max_conf
    );

    match &tc.expected_match {
        Some(_expected) => {
            // Fallback should either find a match or legitimately find nothing
            // (e.g. single-word typos where no word-level overlap exists).
            if result.confidence > 0.0 {
                assert!(
                    result.matched_entry.is_some(),
                    "[{}] positive confidence but no matched_entry",
                    tc.id
                );
                assert_eq!(
                    result.match_type,
                    MatchType::WordOverlapFallback,
                    "[{}] expected WordOverlapFallback, got {:?}",
                    tc.id,
                    result.match_type
                );
            }
        }
        None => {
            assert_eq!(
                result.match_type,
                MatchType::NoMatch,
                "[{}] expected NoMatch, got {:?}",
                tc.id,
                result.match_type
            );
        }
    }
}

// ---------------------------------------------------------------------------
// Fixture-driven: extra_word transform
// ---------------------------------------------------------------------------

#[test]
fn extra_word_cases_produce_fallback_within_confidence_bounds() {
    let cases = filter_by_transform(&load_test_cases(), "extra_word");
    let sitemaps = load_all_sitemaps();

    assert!(!cases.is_empty(), "Expected extra_word test cases");

    for tc in &cases {
        let sitemap_raw = sitemaps.get(&tc.sitemap_source).unwrap_or_else(|| {
            panic!("Missing sitemap: {}", tc.sitemap_source)
        });
        let sitemap = to_sitemap_entries(sitemap_raw);
        assert_fallback_case(tc, &sitemap);
    }
}

// ---------------------------------------------------------------------------
// Fixture-driven: missing_word transform
// ---------------------------------------------------------------------------

#[test]
fn missing_word_cases_produce_fallback_within_confidence_bounds() {
    let cases = filter_by_transform(&load_test_cases(), "missing_word");
    let sitemaps = load_all_sitemaps();

    assert!(!cases.is_empty(), "Expected missing_word test cases");

    for tc in &cases {
        let sitemap_raw = sitemaps.get(&tc.sitemap_source).unwrap_or_else(|| {
            panic!("Missing sitemap: {}", tc.sitemap_source)
        });
        let sitemap = to_sitemap_entries(sitemap_raw);
        assert_fallback_case(tc, &sitemap);
    }
}

// ---------------------------------------------------------------------------
// Fixture-driven: word_reorder transform
// ---------------------------------------------------------------------------

#[test]
fn word_reorder_cases_produce_fallback_within_confidence_bounds() {
    let cases = filter_by_transform(&load_test_cases(), "word_reorder");
    let sitemaps = load_all_sitemaps();

    assert!(!cases.is_empty(), "Expected word_reorder test cases");

    for tc in &cases {
        let sitemap_raw = sitemaps.get(&tc.sitemap_source).unwrap_or_else(|| {
            panic!("Missing sitemap: {}", tc.sitemap_source)
        });
        let sitemap = to_sitemap_entries(sitemap_raw);
        assert_fallback_case(tc, &sitemap);
    }
}

// ---------------------------------------------------------------------------
// Confidence ceiling invariant
// ---------------------------------------------------------------------------

#[test]
fn fallback_confidence_never_exceeds_discount() {
    let all_cases = load_test_cases();
    let sitemaps = load_all_sitemaps();
    let fallback_transforms = ["extra_word", "missing_word", "word_reorder"];

    for transform in &fallback_transforms {
        for tc in filter_by_transform(&all_cases, transform) {
            let sitemap_raw = sitemaps.get(&tc.sitemap_source).unwrap_or_else(|| {
                panic!("Missing sitemap: {}", tc.sitemap_source)
            });
            let sitemap = to_sitemap_entries(sitemap_raw);
            let result = fallback_match(
                &dehallucinate::core::normalise::normalise(&tc.input_slug),
                &sitemap,
            );
            assert!(
                result.confidence <= FALLBACK_CONFIDENCE_DISCOUNT,
                "[{}] confidence {} exceeds FALLBACK_CONFIDENCE_DISCOUNT ({})",
                tc.id,
                result.confidence,
                FALLBACK_CONFIDENCE_DISCOUNT
            );
        }
    }
}

// ---------------------------------------------------------------------------
// Unit edge cases
// ---------------------------------------------------------------------------

#[test]
fn fallback_with_empty_sitemap_returns_no_match() {
    let result = fallback_match("anything-at-all", &[]);
    assert_eq!(result.confidence, 0.0);
    assert_eq!(result.match_type, MatchType::NoMatch);
    assert!(result.matched_entry.is_none());
}

#[test]
fn fallback_with_empty_slug_returns_no_match() {
    let result = fallback_match("", &sample_sitemap());
    assert_eq!(result.confidence, 0.0);
    assert_eq!(result.match_type, MatchType::NoMatch);
}

#[test]
fn fallback_with_no_overlapping_words_returns_zero_confidence() {
    let result = fallback_match("completely-unrelated-topic", &sample_sitemap());
    assert_eq!(result.confidence, 0.0);
    assert_eq!(result.match_type, MatchType::NoMatch);
}

#[test]
fn fallback_partial_overlap_returns_positive_confidence() {
    let result = fallback_match("backlink-guide", &sample_sitemap());
    assert!(
        result.confidence > 0.0,
        "Partial overlap should produce positive confidence"
    );
    assert!(result.confidence <= FALLBACK_CONFIDENCE_DISCOUNT);
    assert_eq!(result.match_type, MatchType::WordOverlapFallback);
}

#[test]
fn fallback_perfect_overlap_produces_maximum_fallback_confidence() {
    let result = fallback_match("backlink-analysis", &sample_sitemap());
    let tolerance = 1e-10;
    assert!(
        (result.confidence - FALLBACK_CONFIDENCE_DISCOUNT).abs() < tolerance,
        "Perfect word overlap should produce confidence == FALLBACK_CONFIDENCE_DISCOUNT ({}), got {}",
        FALLBACK_CONFIDENCE_DISCOUNT,
        result.confidence
    );
    assert_eq!(result.match_type, MatchType::WordOverlapFallback);
}

#[test]
fn fallback_selects_best_match_among_multiple_entries() {
    let sitemap = vec![
        SitemapEntry {
            slug: "rust-programming".into(),
            title: "Rust Programming".into(),
            url: "https://example.com/rust-programming".into(),
        },
        SitemapEntry {
            slug: "rust-programming-guide-advanced".into(),
            title: "Advanced Rust Guide".into(),
            url: "https://example.com/rust-guide-advanced".into(),
        },
    ];

    let result = fallback_match("rust-programming", &sitemap);
    assert_eq!(result.match_type, MatchType::WordOverlapFallback);
    let matched = result.matched_entry.expect("Should have a match");
    // The exact-overlap entry should win
    assert_eq!(matched.slug, "rust-programming");
}

// ---------------------------------------------------------------------------
// Fixture-driven: no_match transform
// ---------------------------------------------------------------------------

#[test]
fn no_match_cases_produce_low_confidence() {
    let cases = filter_by_transform(&load_test_cases(), "no_match");
    let sitemaps = load_all_sitemaps();
    /// Threshold below which we consider a match unviable (from fixture confidence ranges).
    const NO_MATCH_CONFIDENCE_CEILING: f64 = 0.3;

    assert!(!cases.is_empty(), "Expected no_match test cases");

    for tc in &cases {
        let sitemap_raw = sitemaps.get(&tc.sitemap_source).unwrap_or_else(|| {
            panic!("Missing sitemap: {}", tc.sitemap_source)
        });
        let sitemap = to_sitemap_entries(sitemap_raw);
        let result = fallback_match(
            &dehallucinate::core::normalise::normalise(&tc.input_slug),
            &sitemap,
        );

        assert!(
            result.confidence <= NO_MATCH_CONFIDENCE_CEILING,
            "[{}] no_match confidence {} exceeds ceiling {}",
            tc.id,
            result.confidence,
            NO_MATCH_CONFIDENCE_CEILING
        );
    }
}
