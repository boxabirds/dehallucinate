<?php

declare(strict_types=1);

namespace Dehallucinate\Tests;

/**
 * Helper class to load test-cases.json and sitemap fixtures.
 */
final class Fixtures
{
    private static ?array $testCases = null;

    /** @var array<string, list<array{slug: string, title: string, url: string, source: string}>> */
    private static array $sitemaps = [];

    /**
     * Absolute path to the project-level fixtures/ directory.
     */
    private static function fixturesDir(): string
    {
        return dirname(__DIR__, 3) . '/fixtures';
    }

    /**
     * Load all test cases from fixtures/test-cases.json.
     *
     * @return list<array{
     *     id: string,
     *     input_slug: string,
     *     sitemap_source: string,
     *     transform: string,
     *     expected_match: ?array{slug: string, match_type: string},
     *     confidence_range: array{0: float, 1: float},
     *     mock_llm_response: ?array{confidence: float, matched_slug: ?string, reasoning: string},
     *     tags: list<string>
     * }>
     */
    public static function loadTestCases(): array
    {
        if (self::$testCases !== null) {
            return self::$testCases;
        }

        $path = self::fixturesDir() . '/test-cases.json';
        $json = file_get_contents($path);
        if ($json === false) {
            throw new \RuntimeException("Failed to read {$path}");
        }

        self::$testCases = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        return self::$testCases;
    }

    /**
     * Load a single sitemap by source name (e.g. "css-tricks").
     *
     * @return list<array{slug: string, title: string, url: string, source: string}>
     */
    public static function loadSitemap(string $source): array
    {
        if (isset(self::$sitemaps[$source])) {
            return self::$sitemaps[$source];
        }

        $path = self::fixturesDir() . "/sitemaps/{$source}.json";
        $json = file_get_contents($path);
        if ($json === false) {
            throw new \RuntimeException("Failed to read {$path}");
        }

        self::$sitemaps[$source] = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        return self::$sitemaps[$source];
    }

    /**
     * Convert raw fixture sitemap entries to SitemapEntry objects.
     *
     * @param list<array{slug: string, title: string, url: string}> $raw
     * @return \Dehallucinate\Core\SitemapEntry[]
     */
    public static function toSitemapEntries(array $raw): array
    {
        return array_map(
            fn(array $entry) => new \Dehallucinate\Core\SitemapEntry(
                slug: $entry['slug'],
                title: $entry['title'],
                url: $entry['url'],
            ),
            $raw,
        );
    }

    /**
     * Filter test cases by transform type.
     *
     * @return list<array>
     */
    public static function filterByTransform(array $cases, string $transform): array
    {
        return array_values(array_filter(
            $cases,
            fn(array $c): bool => $c['transform'] === $transform,
        ));
    }

    /**
     * Filter test cases by tag.
     *
     * @return list<array>
     */
    public static function filterByTag(array $cases, string $tag): array
    {
        return array_values(array_filter(
            $cases,
            fn(array $c): bool => in_array($tag, $c['tags'], true),
        ));
    }
}
