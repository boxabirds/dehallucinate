//! Prompt construction from shared prompt.json.

use once_cell::sync::Lazy;
use serde::Deserialize;

use super::types::SitemapEntry;

/// Raw JSON shape of prompt.json.
#[derive(Deserialize)]
struct PromptData {
    system: String,
    user_template: String,
}

/// Embedded prompt.json, loaded at compile time.
static PROMPT_JSON: &str = include_str!("../../../../shared/prompt.json");

/// Parsed prompt data, initialised once at runtime.
static PROMPT_DATA: Lazy<PromptData> =
    Lazy::new(|| serde_json::from_str(PROMPT_JSON).expect("shared/prompt.json must be valid JSON"));

/// Return the system prompt for the LLM.
pub fn system_prompt() -> &'static str {
    &PROMPT_DATA.system
}

/// Build the user prompt with the slug and sitemap entries.
pub fn build_user_prompt(slug: &str, sitemap: &[SitemapEntry]) -> String {
    let sitemap_text: String = sitemap
        .iter()
        .map(|entry| format!("- /{} ({})", entry.slug, entry.title))
        .collect::<Vec<_>>()
        .join("\n");

    PROMPT_DATA
        .user_template
        .replace("{slug}", slug)
        .replace("{count}", &sitemap.len().to_string())
        .replace("{sitemap_text}", &sitemap_text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn system_prompt_is_non_empty() {
        assert!(!system_prompt().is_empty());
    }

    #[test]
    fn build_user_prompt_interpolates_values() {
        let sitemap = vec![SitemapEntry {
            slug: "about".into(),
            title: "About Us".into(),
            url: "https://example.com/about".into(),
        }];
        let prompt = build_user_prompt("hello-world", &sitemap);
        assert!(prompt.contains("/hello-world"));
        assert!(prompt.contains("1 pages"));
        assert!(prompt.contains("/about (About Us)"));
    }
}
