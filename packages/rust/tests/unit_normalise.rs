//! Unit tests for normalise() and tokenise() driven by fixture data.

mod common;

use common::{filter_by_transform, load_all_sitemaps, load_test_cases, to_sitemap_entries};
use dehallucinate::core::constants::{EXACT_MATCH_CONFIDENCE, STOP_WORDS, STRIPPABLE_EXTENSIONS};
use dehallucinate::core::normalise::{normalise, tokenise};

// ---------------------------------------------------------------------------
// Fixture-driven normalisation tests
// ---------------------------------------------------------------------------

#[test]
fn case_variant_slugs_normalise_to_exact_match() {
    let cases = filter_by_transform(&load_test_cases(), "case_variant");
    let sitemaps = load_all_sitemaps();

    assert!(!cases.is_empty(), "Expected case_variant test cases");

    for tc in &cases {
        let sitemap = sitemaps.get(&tc.sitemap_source).unwrap_or_else(|| {
            panic!("Missing sitemap source: {}", tc.sitemap_source)
        });
        let entries = to_sitemap_entries(sitemap);

        let normalised_input = normalise(&tc.input_slug);
        let expected = tc.expected_match.as_ref().expect("case_variant must have expected_match");
        let normalised_expected = normalise(&expected.slug);

        assert_eq!(
            normalised_input, normalised_expected,
            "[{}] normalise({:?}) = {:?}, expected {:?}",
            tc.id, tc.input_slug, normalised_input, normalised_expected
        );

        // Verify the expected slug actually exists in the sitemap
        assert!(
            entries.iter().any(|e| normalise(&e.slug) == normalised_expected),
            "[{}] expected slug {:?} not found in sitemap {:?}",
            tc.id, expected.slug, tc.sitemap_source
        );
    }
}

#[test]
fn extension_variant_slugs_normalise_to_exact_match() {
    let cases = filter_by_transform(&load_test_cases(), "extension_variant");

    assert!(!cases.is_empty(), "Expected extension_variant test cases");

    for tc in &cases {
        let expected = tc.expected_match.as_ref().expect("extension_variant must have expected_match");
        let normalised_input = normalise(&tc.input_slug);
        let normalised_expected = normalise(&expected.slug);

        assert_eq!(
            normalised_input, normalised_expected,
            "[{}] normalise({:?}) = {:?}, expected {:?}",
            tc.id, tc.input_slug, normalised_input, normalised_expected
        );
    }
}

#[test]
fn separator_variant_slugs_normalise_to_exact_match() {
    let cases = filter_by_transform(&load_test_cases(), "separator_variant");

    assert!(!cases.is_empty(), "Expected separator_variant test cases");

    for tc in &cases {
        let expected = tc.expected_match.as_ref().expect("separator_variant must have expected_match");
        let normalised_input = normalise(&tc.input_slug);
        let normalised_expected = normalise(&expected.slug);

        assert_eq!(
            normalised_input, normalised_expected,
            "[{}] normalise({:?}) = {:?}, expected {:?}",
            tc.id, tc.input_slug, normalised_input, normalised_expected
        );
    }
}

#[test]
fn url_encoded_slugs_normalise_to_exact_match() {
    let cases = filter_by_transform(&load_test_cases(), "url_encoded");

    assert!(!cases.is_empty(), "Expected url_encoded test cases");

    for tc in &cases {
        let expected = tc.expected_match.as_ref().expect("url_encoded must have expected_match");
        let normalised_input = normalise(&tc.input_slug);
        let normalised_expected = normalise(&expected.slug);

        assert_eq!(
            normalised_input, normalised_expected,
            "[{}] normalise({:?}) = {:?}, expected {:?}",
            tc.id, tc.input_slug, normalised_input, normalised_expected
        );
    }
}

#[test]
fn date_prefix_slugs_normalise_to_exact_match() {
    let cases = filter_by_transform(&load_test_cases(), "date_prefix");

    assert!(!cases.is_empty(), "Expected date_prefix test cases");

    for tc in &cases {
        let expected = tc.expected_match.as_ref().expect("date_prefix must have expected_match");
        let normalised_input = normalise(&tc.input_slug);
        let normalised_expected = normalise(&expected.slug);

        assert_eq!(
            normalised_input, normalised_expected,
            "[{}] normalise({:?}) = {:?}, expected {:?}",
            tc.id, tc.input_slug, normalised_input, normalised_expected
        );
    }
}

#[test]
fn trailing_slash_slugs_normalise_to_exact_match() {
    let cases = filter_by_transform(&load_test_cases(), "trailing_slash");

    assert!(!cases.is_empty(), "Expected trailing_slash test cases");

    for tc in &cases {
        let expected = tc.expected_match.as_ref().expect("trailing_slash must have expected_match");
        let normalised_input = normalise(&tc.input_slug);
        let normalised_expected = normalise(&expected.slug);

        assert_eq!(
            normalised_input, normalised_expected,
            "[{}] normalise({:?}) = {:?}, expected {:?}",
            tc.id, tc.input_slug, normalised_input, normalised_expected
        );
    }
}

// ---------------------------------------------------------------------------
// Empty / edge-case inputs
// ---------------------------------------------------------------------------

#[test]
fn empty_slug_cases_normalise_to_empty_string() {
    let cases = filter_by_transform(&load_test_cases(), "empty_slug");

    assert!(!cases.is_empty(), "Expected empty_slug test cases");

    for tc in &cases {
        let normalised = normalise(&tc.input_slug);
        assert_eq!(
            normalised, "",
            "[{}] normalise({:?}) should be empty but got {:?}",
            tc.id, tc.input_slug, normalised
        );
    }
}

#[test]
fn normalise_empty_string_returns_empty() {
    assert_eq!(normalise(""), "");
}

#[test]
fn normalise_only_slashes_returns_empty() {
    assert_eq!(normalise("///"), "");
}

#[test]
fn normalise_only_whitespace_returns_empty() {
    assert_eq!(normalise("   "), "");
}

// ---------------------------------------------------------------------------
// Individual normalisation behaviour
// ---------------------------------------------------------------------------

#[test]
fn normalise_lowercases_mixed_case() {
    assert_eq!(normalise("Hello-World"), "hello-world");
}

#[test]
fn normalise_strips_known_extensions() {
    for ext in STRIPPABLE_EXTENSIONS {
        let input = format!("test-page{}", ext);
        assert_eq!(
            normalise(&input),
            "test-page",
            "Failed to strip extension: {ext}"
        );
    }
}

#[test]
fn normalise_strips_extensions_case_insensitively() {
    assert_eq!(normalise("about-us.HTML"), "about-us");
    assert_eq!(normalise("page.PhP"), "page");
}

#[test]
fn normalise_decodes_percent_encoding() {
    assert_eq!(normalise("hello%20world"), "hello-world");
    assert_eq!(normalise("caf%C3%A9-guide"), "caf\u{e9}-guide");
}

#[test]
fn normalise_replaces_separators_with_hyphens() {
    assert_eq!(normalise("foo_bar"), "foo-bar");
    assert_eq!(normalise("foo.bar"), "foo-bar");
    assert_eq!(normalise("foo/bar"), "foo-bar");
    assert_eq!(normalise("foo bar"), "foo-bar");
}

#[test]
fn normalise_collapses_multiple_hyphens() {
    assert_eq!(normalise("foo---bar"), "foo-bar");
    assert_eq!(normalise("a--b--c"), "a-b-c");
}

#[test]
fn normalise_strips_date_prefixes() {
    assert_eq!(normalise("2024/01/15/my-post"), "my-post");
    assert_eq!(normalise("2024/01/my-post"), "my-post");
}

#[test]
fn normalise_strips_leading_and_trailing_hyphens() {
    assert_eq!(normalise("-hello-"), "hello");
    assert_eq!(normalise("--leading"), "leading");
}

// ---------------------------------------------------------------------------
// Tokenise tests
// ---------------------------------------------------------------------------

#[test]
fn tokenise_splits_on_hyphens_and_sorts() {
    let tokens = tokenise("rust-programming-guide");
    assert_eq!(tokens, vec!["guide", "programming", "rust"]);
}

#[test]
fn tokenise_removes_stop_words() {
    let tokens = tokenise("the-art-of-war");
    for stop in STOP_WORDS {
        assert!(
            !tokens.contains(&stop.to_string()),
            "Stop word {:?} should be filtered",
            stop
        );
    }
    assert!(tokens.contains(&"art".to_string()));
    assert!(tokens.contains(&"war".to_string()));
}

#[test]
fn tokenise_deduplicates() {
    let tokens = tokenise("rust-rust-programming");
    assert_eq!(tokens, vec!["programming", "rust"]);
}

#[test]
fn tokenise_empty_slug_returns_empty() {
    assert!(tokenise("").is_empty());
}

#[test]
fn tokenise_all_stop_words_returns_empty() {
    let tokens = tokenise("the-in-of-for");
    assert!(
        tokens.is_empty(),
        "All stop words should result in empty token list, got: {:?}",
        tokens
    );
}

#[test]
fn tokenise_normalises_before_splitting() {
    // Uppercase + extension should be handled before tokenisation
    let tokens = tokenise("Hello_World.html");
    assert!(tokens.contains(&"hello".to_string()));
    assert!(tokens.contains(&"world".to_string()));
}

// ---------------------------------------------------------------------------
// Confidence range checks from fixture data
// ---------------------------------------------------------------------------

#[test]
fn normalisation_transforms_produce_exact_match_confidence_ranges() {
    let cases = load_test_cases();
    let normalisation_transforms = [
        "case_variant",
        "extension_variant",
        "separator_variant",
        "url_encoded",
        "date_prefix",
        "trailing_slash",
    ];

    for transform in &normalisation_transforms {
        let filtered = filter_by_transform(&cases, transform);
        for tc in &filtered {
            let (min_conf, max_conf) = tc.confidence_range;
            assert!(
                min_conf >= 0.95 && max_conf <= EXACT_MATCH_CONFIDENCE,
                "[{}] transform={} confidence_range=({}, {}) should be [0.95, 1.0]",
                tc.id, transform, min_conf, max_conf
            );
        }
    }
}
