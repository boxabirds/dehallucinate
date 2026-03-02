<?php

declare(strict_types=1);

namespace Dehallucinate\Core;

/**
 * 404 Recovery — Slug Matcher.
 *
 * Three-tier matching cascade: exact -> LLM semantic -> word-overlap fallback.
 */
final class Matcher
{
    /**
     * Match a 404 slug against the sitemap. Exact -> LLM -> fallback.
     *
     * @param SitemapEntry[] $sitemap
     */
    public static function matchSlug(
        string $slug,
        array $sitemap,
        Config $config,
        ?LLMClientInterface $llmClient = null,
    ): MatchResult {
        $clean = Normalise::normalise($slug);

        if ($clean === '') {
            return new MatchResult(
                confidence: 0.0,
                matchedEntry: null,
                suggestedSlug: null,
                reasoning: 'Empty slug after normalisation',
                matchType: MatchType::NoMatch,
            );
        }

        // 1. Exact match
        foreach ($sitemap as $entry) {
            $normalisedEntry = Normalise::normalise($entry->slug);
            if ($normalisedEntry === $clean) {
                $matchType = ($entry->slug === $slug)
                    ? MatchType::Exact
                    : MatchType::ExactAfterNormalisation;

                return new MatchResult(
                    confidence: Constants::EXACT_MATCH_CONFIDENCE,
                    matchedEntry: $entry,
                    suggestedSlug: $entry->slug,
                    reasoning: 'Exact match after normalisation',
                    matchType: $matchType,
                );
            }
        }

        // 2. LLM semantic match
        if ($llmClient === null) {
            return new MatchResult(
                confidence: 0.0,
                matchedEntry: null,
                suggestedSlug: null,
                reasoning: 'No LLM client provided',
                matchType: MatchType::NoMatch,
            );
        }

        $userPrompt = Prompt::buildUserPrompt($clean, $sitemap);
        $text = $llmClient->callLLM(
            Prompt::systemPrompt(),
            $userPrompt,
            $config->llm,
        );
        $text = GeminiClient::stripMarkdownFences($text);
        $parsed = json_decode(trim($text), true, 512, JSON_THROW_ON_ERROR);

        $matchedSlug = $parsed['matched_slug'] ?? null;
        $matched = null;

        if ($matchedSlug !== null && $matchedSlug !== '') {
            $norm = Normalise::normalise($matchedSlug);
            foreach ($sitemap as $entry) {
                if (Normalise::normalise($entry->slug) === $norm) {
                    $matched = $entry;
                    break;
                }
            }
        }

        return new MatchResult(
            confidence: (float) ($parsed['confidence'] ?? 0),
            matchedEntry: $matched,
            suggestedSlug: ($matchedSlug !== null && $matchedSlug !== '') ? $matchedSlug : $clean,
            reasoning: $parsed['reasoning'] ?? '',
            matchType: MatchType::SemanticLLM,
        );
    }

    /**
     * Word-overlap fallback when the LLM API is unavailable.
     *
     * @param SitemapEntry[] $sitemap
     */
    public static function fallbackMatch(string $slug, array $sitemap): MatchResult
    {
        $words = Normalise::tokenise($slug);
        $bestScore = 0.0;
        $bestEntry = null;

        foreach ($sitemap as $entry) {
            $entryWords = Normalise::tokenise($entry->slug);
            if (count($words) === 0 || count($entryWords) === 0) {
                continue;
            }
            $overlap = count(array_intersect($words, $entryWords));
            $maxLen = max(count($words), count($entryWords));
            $score = $overlap / $maxLen;
            if ($score > $bestScore) {
                $bestScore = $score;
                $bestEntry = $entry;
            }
        }

        $confidence = $bestScore * Constants::FALLBACK_CONFIDENCE_DISCOUNT;
        $matchType = ($bestEntry !== null) ? MatchType::WordOverlapFallback : MatchType::NoMatch;

        return new MatchResult(
            confidence: $confidence,
            matchedEntry: $bestEntry,
            suggestedSlug: $bestEntry?->slug ?? $slug,
            reasoning: 'Fallback word-overlap match (API unavailable)',
            matchType: $matchType,
        );
    }
}
