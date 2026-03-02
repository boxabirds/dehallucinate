"""Prompt construction from shared prompt.json."""

import json
from pathlib import Path

from .types import SitemapEntry

_PROMPT_PATH = Path(__file__).resolve().parent.parent.parent.parent.parent / "shared" / "prompt.json"

_prompt_data = json.loads(_PROMPT_PATH.read_text())

SYSTEM_PROMPT: str = _prompt_data["system"]
_USER_TEMPLATE: str = _prompt_data["user_template"]


def build_user_prompt(slug: str, sitemap: list[SitemapEntry]) -> str:
    """Build the user prompt with the slug and sitemap entries."""
    sitemap_text = "\n".join(
        f"- /{entry.slug} ({entry.title})" for entry in sitemap
    )
    return (
        _USER_TEMPLATE
        .replace("{slug}", slug)
        .replace("{count}", str(len(sitemap)))
        .replace("{sitemap_text}", sitemap_text)
    )
