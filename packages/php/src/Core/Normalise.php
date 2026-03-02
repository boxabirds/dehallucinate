<?php

declare(strict_types=1);

namespace Dehallucinate\Core;

/**
 * Slug normalisation and tokenisation.
 */
final class Normalise
{
    /** Regex to match date path prefixes: YYYY/MM/DD/ or YYYY/MM/ */
    private const DATE_PREFIX_PATTERN = '/^\d{4}\/\d{2}\/\d{2}\/|\d{4}\/\d{2}\//';

    /** Regex to replace underscores, dots, slashes, and spaces with hyphens */
    private const SEPARATOR_PATTERN = '/[_.\s\/]+/';

    /** Regex to collapse consecutive hyphens */
    private const MULTI_HYPHEN_PATTERN = '/-{2,}/';

    /**
     * Normalise a URL slug for comparison.
     *
     * Decodes URI components, strips extensions, lowercases,
     * standardises separators, and removes date prefixes.
     */
    public static function normalise(string $slug): string
    {
        if ($slug === '') {
            return '';
        }

        // Decode percent-encoded characters
        $result = urldecode($slug);

        // Strip leading/trailing whitespace and slashes
        $result = trim(trim($result), '/');
        $result = trim($result);

        // Strip file extensions
        $lower = strtolower($result);
        foreach (Constants::STRIPPABLE_EXTENSIONS as $ext) {
            if (str_ends_with($lower, $ext)) {
                $result = substr($result, 0, -strlen($ext));
                break;
            }
        }

        // Lowercase
        $result = strtolower($result);

        // Strip date path prefixes
        $result = preg_replace(self::DATE_PREFIX_PATTERN, '', $result);

        // Replace underscores, dots, slashes, spaces with hyphens
        $result = preg_replace(self::SEPARATOR_PATTERN, '-', $result);

        // Collapse consecutive hyphens
        $result = preg_replace(self::MULTI_HYPHEN_PATTERN, '-', $result);

        // Strip leading/trailing hyphens
        return trim($result, '-');
    }

    /**
     * Tokenise a slug into sorted unique words, excluding stop words.
     *
     * @return string[]
     */
    public static function tokenise(string $slug): array
    {
        $normalised = self::normalise($slug);
        if ($normalised === '') {
            return [];
        }

        $tokens = explode('-', $normalised);
        $filtered = array_filter(
            $tokens,
            fn(string $t): bool => $t !== '' && !in_array($t, Constants::STOP_WORDS, true),
        );

        $unique = array_unique($filtered);
        sort($unique);

        return array_values($unique);
    }
}
