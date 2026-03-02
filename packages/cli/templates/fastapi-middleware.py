"""
dehallucinate - FastAPI Middleware

Intercepts 404 responses and attempts to recover hallucinated URLs
by matching them against your sitemap.

Usage:
    from dehallucinate_middleware import add_dehallucinate
    add_dehallucinate(app)
"""

import os

from fastapi import FastAPI, Request
from fastapi.responses import RedirectResponse

from dehallucinate.adapters.fastapi import Recovery404Middleware

BASE_URL = "{{BASE_URL}}"

# Load your sitemap entries here.
# Replace this with your actual sitemap source.
sitemap: list[dict] = []


def add_dehallucinate(app: FastAPI) -> None:
    """Wire dehallucinate recovery into a FastAPI application."""
    config = {
        "base_url": BASE_URL,
        "llm": {
            "api_key": os.environ.get("GEMINI_API_KEY", ""),
        },
    }
    app.add_middleware(
        Recovery404Middleware,
        sitemap=sitemap,
        config=config,
    )
