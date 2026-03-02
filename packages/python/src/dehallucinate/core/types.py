"""Type definitions for the dehallucinate matching engine."""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Literal


class MatchType(str, Enum):
    EXACT = "exact"
    EXACT_AFTER_NORMALISATION = "exact_after_normalisation"
    SEMANTIC_LLM = "semantic_llm"
    WORD_OVERLAP_FALLBACK = "word_overlap_fallback"
    NO_MATCH = "no_match"


@dataclass(frozen=True)
class SitemapEntry:
    slug: str
    title: str
    url: str


@dataclass(frozen=True)
class MatchResult:
    confidence: float
    matched_entry: SitemapEntry | None
    suggested_slug: str | None
    reasoning: str
    match_type: MatchType


@dataclass(frozen=True)
class LLMConfig:
    provider: str
    model: str
    api_key: str
    max_tokens: int
    temperature: float


@dataclass(frozen=True)
class Thresholds:
    redirect: float
    log_unmatched: bool


@dataclass(frozen=True)
class Config:
    llm: LLMConfig
    thresholds: Thresholds
    base_url: str
    webhook_url: str | None = None


@dataclass(frozen=True)
class RecoveryAction:
    type: Literal["redirect", "unmatched"]
    url: str | None = None
    status: int | None = None
    slug: str | None = None
    reasoning: str | None = None
    match_type: MatchType | None = None


@dataclass(frozen=True)
class LLMMatchResponse:
    """Raw LLM response shape before validation."""
    confidence: float
    matched_slug: str | None
    reasoning: str
