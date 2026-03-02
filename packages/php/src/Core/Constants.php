<?php

declare(strict_types=1);

namespace Dehallucinate\Core;

final class Constants
{
    /** Discount applied to word-overlap fallback confidence scores */
    public const FALLBACK_CONFIDENCE_DISCOUNT = 0.7;

    /** Minimum confidence required to issue a 301 redirect */
    public const DEFAULT_REDIRECT_THRESHOLD = 0.85;

    /** Maximum tokens for LLM response */
    public const DEFAULT_MAX_TOKENS = 300;

    /** LLM temperature — low for deterministic matching */
    public const DEFAULT_TEMPERATURE = 0.1;

    /** Default Gemini model for slug matching */
    public const DEFAULT_MODEL = 'gemini-2.5-flash-lite';

    /** Default LLM provider */
    public const DEFAULT_PROVIDER = 'gemini';

    /** Confidence assigned to exact matches (post-normalisation) */
    public const EXACT_MATCH_CONFIDENCE = 1.0;

    /** Cache TTL for edge caching, in seconds (24 hours) */
    public const CACHE_TTL_SECONDS = 86400;

    /** Environment variable name for the Gemini API key */
    public const GEMINI_API_ENV_VAR = 'GEMINI_API_KEY';

    /** Gemini API base URL */
    public const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

    /** File extensions stripped during normalisation */
    public const STRIPPABLE_EXTENSIONS = [
        '.html', '.htm', '.php', '.asp', '.aspx', '.json', '.xml', '.jsp', '.cfm',
    ];

    /** Stop words filtered during tokenisation */
    public const STOP_WORDS = [
        'a', 'an', 'the', 'in', 'on', 'of', 'for', 'to',
        'and', 'or', 'is', 'with', 'by', 'at', 'from',
    ];
}
