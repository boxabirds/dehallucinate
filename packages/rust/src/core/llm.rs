//! LLM client for Gemini API calls.

use once_cell::sync::Lazy;
use regex::Regex;
use std::future::Future;
use std::pin::Pin;

use super::constants::GEMINI_API_BASE_URL;
use super::types::LLMConfig;

/// Regex to strip markdown code fences from LLM responses.
static FENCE_RE: Lazy<Regex> = Lazy::new(|| Regex::new(r"```(?:json)?\s*|```").unwrap());

/// Request timeout in seconds.
const REQUEST_TIMEOUT_SECS: u64 = 30;

/// Concrete Gemini LLM client.
pub struct GeminiClient;

impl super::types::LLMClient for GeminiClient {
    fn call_llm(
        &self,
        system_prompt: &str,
        user_prompt: &str,
        config: &LLMConfig,
    ) -> Pin<Box<dyn Future<Output = Result<String, Box<dyn std::error::Error + Send + Sync>>> + Send + '_>> {
        let system_prompt = system_prompt.to_owned();
        let user_prompt = user_prompt.to_owned();
        let config = config.clone();

        Box::pin(async move {
            call_gemini(&system_prompt, &user_prompt, &config).await
        })
    }
}

/// Call the Gemini API and return the raw text response.
async fn call_gemini(
    system_prompt: &str,
    user_prompt: &str,
    config: &LLMConfig,
) -> Result<String, Box<dyn std::error::Error + Send + Sync>> {
    let url = format!(
        "{}/{}:generateContent",
        GEMINI_API_BASE_URL, config.model
    );

    let body = serde_json::json!({
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "generationConfig": {
            "maxOutputTokens": config.max_tokens,
            "temperature": config.temperature,
        }
    });

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .build()?;

    let response = client
        .post(&url)
        .query(&[("key", &config.api_key)])
        .json(&body)
        .send()
        .await?
        .error_for_status()?;

    let data: serde_json::Value = response.json().await?;

    let text = data["candidates"][0]["content"]["parts"][0]["text"]
        .as_str()
        .ok_or("Missing text in Gemini API response")?
        .to_string();

    Ok(strip_markdown_fences(&text))
}

/// Remove markdown code fences from LLM response text.
pub fn strip_markdown_fences(text: &str) -> String {
    FENCE_RE.replace_all(text, "").trim().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strip_markdown_fences_removes_json_fence() {
        let input = "```json\n{\"key\": \"value\"}\n```";
        assert_eq!(strip_markdown_fences(input), "{\"key\": \"value\"}");
    }

    #[test]
    fn strip_markdown_fences_removes_plain_fence() {
        let input = "```\nhello\n```";
        assert_eq!(strip_markdown_fences(input), "hello");
    }

    #[test]
    fn strip_markdown_fences_noop_on_clean_text() {
        let input = "{\"confidence\": 0.9}";
        assert_eq!(strip_markdown_fences(input), input);
    }
}
