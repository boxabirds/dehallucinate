//! Shared fixture loading for integration and unit tests.
//!
//! Reads test-cases.json and sitemap JSONs from the fixtures directory.

use serde::Deserialize;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Once;

static LOAD_ENV: Once = Once::new();

/// Load .env from the repository root so GEMINI_API_KEY is available to e2e tests.
pub fn load_dotenv() {
    LOAD_ENV.call_once(|| {
        let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let env_path = manifest.join("../../.env");
        let _ = dotenvy::from_path(&env_path);
    });
}

// ---------------------------------------------------------------------------
// JSON schema types matching fixtures/test-cases.json
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Deserialize)]
pub struct ExpectedMatch {
    pub slug: String,
    pub match_type: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MockLLMResponse {
    pub confidence: f64,
    pub matched_slug: Option<String>,
    pub reasoning: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TestCase {
    pub id: String,
    pub input_slug: String,
    pub sitemap_source: String,
    pub transform: String,
    pub expected_match: Option<ExpectedMatch>,
    pub confidence_range: (f64, f64),
    pub mock_llm_response: Option<MockLLMResponse>,
    pub tags: Vec<String>,
}

/// A raw sitemap entry as stored in the fixture JSON files.
#[derive(Debug, Clone, Deserialize)]
pub struct FixtureSitemapEntry {
    pub slug: String,
    pub title: String,
    pub url: String,
    pub source: String,
    #[serde(default)]
    pub lastmod: Option<String>,
}

// ---------------------------------------------------------------------------
// Path helpers
// ---------------------------------------------------------------------------

/// Return the absolute path to the project-level `fixtures/` directory.
fn fixtures_dir() -> PathBuf {
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    manifest.join("../../fixtures")
}

// ---------------------------------------------------------------------------
// Loaders
// ---------------------------------------------------------------------------

/// Load all test cases from `fixtures/test-cases.json`.
pub fn load_test_cases() -> Vec<TestCase> {
    let path = fixtures_dir().join("test-cases.json");
    let data = fs::read_to_string(&path)
        .unwrap_or_else(|e| panic!("Failed to read {}: {e}", path.display()));
    serde_json::from_str(&data)
        .unwrap_or_else(|e| panic!("Failed to parse {}: {e}", path.display()))
}

/// Load a single sitemap file by source name (e.g. "css-tricks").
pub fn load_sitemap(source: &str) -> Vec<FixtureSitemapEntry> {
    let path = fixtures_dir().join(format!("sitemaps/{source}.json"));
    let data = fs::read_to_string(&path)
        .unwrap_or_else(|e| panic!("Failed to read {}: {e}", path.display()));
    serde_json::from_str(&data)
        .unwrap_or_else(|e| panic!("Failed to parse {}: {e}", path.display()))
}

/// Load all sitemaps into a map keyed by source name.
pub fn load_all_sitemaps() -> HashMap<String, Vec<FixtureSitemapEntry>> {
    let dir = fixtures_dir().join("sitemaps");
    let mut map = HashMap::new();
    for entry in fs::read_dir(&dir)
        .unwrap_or_else(|e| panic!("Failed to read dir {}: {e}", dir.display()))
    {
        let entry = entry.expect("Failed to read directory entry");
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) == Some("json") {
            let source = path
                .file_stem()
                .unwrap()
                .to_str()
                .unwrap()
                .to_string();
            let data = fs::read_to_string(&path)
                .unwrap_or_else(|e| panic!("Failed to read {}: {e}", path.display()));
            let entries: Vec<FixtureSitemapEntry> = serde_json::from_str(&data)
                .unwrap_or_else(|e| panic!("Failed to parse {}: {e}", path.display()));
            map.insert(source, entries);
        }
    }
    map
}

/// Convert fixture sitemap entries to the crate's SitemapEntry type.
pub fn to_sitemap_entries(
    fixtures: &[FixtureSitemapEntry],
) -> Vec<dehallucinate::core::types::SitemapEntry> {
    fixtures
        .iter()
        .map(|f| dehallucinate::core::types::SitemapEntry {
            slug: f.slug.clone(),
            title: f.title.clone(),
            url: f.url.clone(),
        })
        .collect()
}

// ---------------------------------------------------------------------------
// Filter helpers
// ---------------------------------------------------------------------------

/// Filter test cases by transform type.
pub fn filter_by_transform(cases: &[TestCase], transform: &str) -> Vec<TestCase> {
    cases
        .iter()
        .filter(|c| c.transform == transform)
        .cloned()
        .collect()
}

/// Filter test cases by tag.
pub fn filter_by_tag(cases: &[TestCase], tag: &str) -> Vec<TestCase> {
    cases
        .iter()
        .filter(|c| c.tags.contains(&tag.to_string()))
        .cloned()
        .collect()
}
