"""LLM client for Gemini API calls."""

import re

import httpx

from .constants import GEMINI_API_BASE_URL
from .types import LLMConfig

# Regex to strip markdown code fences
_FENCE_RE = re.compile(r"```(?:json)?\s*|```")

# Request timeout in seconds
_REQUEST_TIMEOUT = 30


async def call_llm(
    system_prompt: str,
    user_prompt: str,
    config: LLMConfig,
) -> str:
    """Call the Gemini API and return the raw text response."""
    url = f"{GEMINI_API_BASE_URL}/{config.model}:generateContent"

    body = {
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "generationConfig": {
            "maxOutputTokens": config.max_tokens,
            "temperature": config.temperature,
        },
    }

    async with httpx.AsyncClient(timeout=_REQUEST_TIMEOUT) as client:
        response = await client.post(
            url,
            params={"key": config.api_key},
            json=body,
        )
        response.raise_for_status()

    data = response.json()
    text = data["candidates"][0]["content"]["parts"][0]["text"]
    return strip_markdown_fences(text)


def strip_markdown_fences(text: str) -> str:
    """Remove markdown code fences from LLM response text."""
    return _FENCE_RE.sub("", text).strip()
