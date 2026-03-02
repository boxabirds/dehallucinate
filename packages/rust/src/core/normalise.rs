//! Slug normalisation and tokenisation.

use once_cell::sync::Lazy;
use percent_encoding::percent_decode_str;
use regex::Regex;
use std::collections::BTreeSet;

use super::constants::{STOP_WORDS, STRIPPABLE_EXTENSIONS};

/// Regex to match date path prefixes: YYYY/MM/DD/ or YYYY/MM/
static DATE_PREFIX_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"^\d{4}/\d{2}/\d{2}/|\d{4}/\d{2}/").unwrap());

/// Regex to replace underscores, dots, slashes, and spaces with hyphens.
static SEPARATOR_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"[_.\s/]+").unwrap());

/// Regex to collapse consecutive hyphens.
static MULTI_HYPHEN_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"-{2,}").unwrap());

/// Normalise a URL slug for comparison.
///
/// Decodes URI components, strips extensions, lowercases,
/// standardises separators, and removes date prefixes.
pub fn normalise(slug: &str) -> String {
    if slug.is_empty() {
        return String::new();
    }

    // Decode percent-encoded characters
    let result = percent_decode_str(slug)
        .decode_utf8_lossy()
        .into_owned();

    // Strip leading/trailing whitespace and slashes
    let result = result.trim().trim_matches('/').trim();

    // Strip file extensions
    let lower_result = result.to_lowercase();
    let result = STRIPPABLE_EXTENSIONS
        .iter()
        .find(|ext| lower_result.ends_with(*ext))
        .map(|ext| &result[..result.len() - ext.len()])
        .unwrap_or(result);

    // Lowercase
    let result = result.to_lowercase();

    // Strip date path prefixes
    let result = DATE_PREFIX_RE.replace(&result, "").into_owned();

    // Replace underscores, dots, slashes, spaces with hyphens
    let result = SEPARATOR_RE.replace_all(&result, "-").into_owned();

    // Collapse consecutive hyphens
    let result = MULTI_HYPHEN_RE.replace_all(&result, "-").into_owned();

    // Strip leading/trailing hyphens
    result.trim_matches('-').to_string()
}

/// Tokenise a slug into sorted unique words, excluding stop words.
pub fn tokenise(slug: &str) -> Vec<String> {
    let normalised = normalise(slug);
    if normalised.is_empty() {
        return Vec::new();
    }

    let unique: BTreeSet<String> = normalised
        .split('-')
        .filter(|t| !t.is_empty() && !STOP_WORDS.contains(t))
        .map(String::from)
        .collect();

    unique.into_iter().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalise_strips_slashes_and_lowercases() {
        assert_eq!(normalise("/Hello-World/"), "hello-world");
    }

    #[test]
    fn normalise_strips_extensions() {
        assert_eq!(normalise("about-us.html"), "about-us");
        assert_eq!(normalise("page.PHP"), "page");
    }

    #[test]
    fn normalise_decodes_percent_encoding() {
        assert_eq!(normalise("hello%20world"), "hello-world");
    }

    #[test]
    fn normalise_strips_date_prefixes() {
        assert_eq!(normalise("2024/01/15/my-post"), "my-post");
        assert_eq!(normalise("2024/01/my-post"), "my-post");
    }

    #[test]
    fn normalise_replaces_separators() {
        assert_eq!(normalise("hello_world.test/page"), "hello-world-test-page");
    }

    #[test]
    fn normalise_collapses_hyphens() {
        assert_eq!(normalise("hello---world"), "hello-world");
    }

    #[test]
    fn normalise_empty_slug() {
        assert_eq!(normalise(""), "");
    }

    #[test]
    fn tokenise_filters_stop_words() {
        let tokens = tokenise("the-art-of-war");
        assert!(!tokens.contains(&"the".to_string()));
        assert!(!tokens.contains(&"of".to_string()));
        assert!(tokens.contains(&"art".to_string()));
        assert!(tokens.contains(&"war".to_string()));
    }

    #[test]
    fn tokenise_returns_sorted_unique() {
        let tokens = tokenise("rust-rust-programming");
        assert_eq!(tokens, vec!["programming", "rust"]);
    }

    #[test]
    fn tokenise_empty_slug() {
        let tokens = tokenise("");
        assert!(tokens.is_empty());
    }
}
