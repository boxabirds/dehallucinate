<?php

declare(strict_types=1);

namespace Dehallucinate\Core;

enum MatchType: string
{
    case Exact = 'exact';
    case ExactAfterNormalisation = 'exact_after_normalisation';
    case SemanticLLM = 'semantic_llm';
    case WordOverlapFallback = 'word_overlap_fallback';
    case NoMatch = 'no_match';
}

readonly class SitemapEntry
{
    public function __construct(
        public string $slug,
        public string $title,
        public string $url,
    ) {}
}

readonly class MatchResult
{
    public function __construct(
        public float $confidence,
        public ?SitemapEntry $matchedEntry,
        public ?string $suggestedSlug,
        public string $reasoning,
        public MatchType $matchType,
    ) {}
}

readonly class LLMConfig
{
    public function __construct(
        public string $provider,
        public string $model,
        public string $apiKey,
        public int $maxTokens,
        public float $temperature,
    ) {}
}

readonly class Thresholds
{
    public function __construct(
        public float $redirect,
        public bool $logUnmatched,
    ) {}
}

readonly class Config
{
    public function __construct(
        public LLMConfig $llm,
        public Thresholds $thresholds,
        public string $baseUrl,
        public ?string $webhookUrl = null,
    ) {}
}

readonly class RecoveryAction
{
    public function __construct(
        public string $type, // "redirect" or "unmatched"
        public ?string $url = null,
        public ?int $status = null,
        public ?string $slug = null,
        public ?string $reasoning = null,
        public ?MatchType $matchType = null,
    ) {}
}

readonly class LLMMatchResponse
{
    public function __construct(
        public float $confidence,
        public ?string $matchedSlug,
        public string $reasoning,
    ) {}
}

/** Interface for LLM callers — injectable for testing */
interface LLMClientInterface
{
    public function callLLM(string $systemPrompt, string $userPrompt, LLMConfig $config): string;
}
