<?php

declare(strict_types=1);

namespace Recovery404\Core;

class Matcher
{
    /** Match a 404 slug against the sitemap. Exact → LLM → fallback. */
    public static function match(string $slug, array $sitemap, Config $config): MatchResult
    {
        $clean = Normalise::slug($slug);

        // 1. Exact match
        foreach ($sitemap as $entry) {
            if (Normalise::slug($entry->slug) === $clean) {
                return new MatchResult(
                    confidence: 1.0,
                    matchedEntry: $entry,
                    suggestedSlug: $entry->slug,
                    reasoning: 'Exact match after normalisation',
                );
            }
        }

        // 2. LLM semantic match
        try {
            $userPrompt = Prompt::buildUserPrompt($clean, $sitemap);
            $text = LLM::call(Prompt::SYSTEM, $userPrompt, $config->llm);
            $text = preg_replace('/```json|```/', '', $text);
            $parsed = json_decode(trim($text), true, 512, JSON_THROW_ON_ERROR);

            $matched = null;
            $matchedSlug = $parsed['matched_slug'] ?? '';
            if ($matchedSlug) {
                $norm = Normalise::slug($matchedSlug);
                foreach ($sitemap as $entry) {
                    if (Normalise::slug($entry->slug) === $norm) {
                        $matched = $entry;
                        break;
                    }
                }
            }

            return new MatchResult(
                confidence: (float) ($parsed['confidence'] ?? 0),
                matchedEntry: $matched,
                suggestedSlug: $matchedSlug ?: $clean,
                reasoning: $parsed['reasoning'] ?? '',
            );
        } catch (\Throwable $e) {
            error_log("[404-recovery] LLM error, using fallback: {$e->getMessage()}");
            return self::fallbackMatch($clean, $sitemap);
        }
    }

    private static function fallbackMatch(string $slug, array $sitemap): MatchResult
    {
        $words = Normalise::tokenise($slug);
        $bestScore = 0.0;
        $bestEntry = null;

        foreach ($sitemap as $entry) {
            $entryWords = Normalise::tokenise($entry->slug);
            $overlap = count(array_intersect($words, $entryWords));
            $maxLen = max(count($words), count($entryWords));
            if ($maxLen === 0) continue;
            $score = $overlap / $maxLen;
            if ($score > $bestScore) {
                $bestScore = $score;
                $bestEntry = $entry;
            }
        }

        return new MatchResult(
            confidence: $bestScore * 0.7,
            matchedEntry: $bestEntry,
            suggestedSlug: $bestEntry?->slug ?? $slug,
            reasoning: 'Fallback word-overlap match (API unavailable)',
        );
    }
}
