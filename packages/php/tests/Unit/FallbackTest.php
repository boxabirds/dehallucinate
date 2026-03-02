<?php

declare(strict_types=1);

namespace Dehallucinate\Tests\Unit;

use Dehallucinate\Core\Constants;
use Dehallucinate\Core\Matcher;
use Dehallucinate\Core\MatchType;
use Dehallucinate\Core\Normalise;
use Dehallucinate\Core\SitemapEntry;
use Dehallucinate\Tests\Fixtures;
use PHPUnit\Framework\TestCase;

/**
 * Unit tests for Matcher::fallbackMatch() — word-overlap matching.
 */
final class FallbackTest extends TestCase
{
    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    /** @return SitemapEntry[] */
    private static function sampleSitemap(): array
    {
        return [
            new SitemapEntry(
                slug: 'backlink-analysis',
                title: 'Backlink Analysis Guide',
                url: 'https://example.com/backlink-analysis',
            ),
            new SitemapEntry(
                slug: 'seo-basics',
                title: 'SEO Basics',
                url: 'https://example.com/seo-basics',
            ),
            new SitemapEntry(
                slug: 'complete-css-course',
                title: 'Complete CSS Course',
                url: 'https://example.com/complete-css-course',
            ),
        ];
    }

    /**
     * Run a fallback test case against fixtures, asserting confidence bounds
     * and match type.
     *
     * NOTE: The fallback is a greedy word-overlap heuristic. In a large sitemap it
     * may select a different entry than the fixture's expected_match (which was
     * designed for the LLM path). We verify confidence bounds and discount ceiling,
     * but not exact slug match.
     *
     * @param SitemapEntry[] $sitemap
     */
    private function assertFallbackCase(array $tc, array $sitemap): void
    {
        $result = Matcher::fallbackMatch(
            Normalise::normalise($tc['input_slug']),
            $sitemap,
        );

        [$minConf, $maxConf] = $tc['confidence_range'];

        // Confidence must never exceed the discount ceiling
        $this->assertLessThanOrEqual(
            Constants::FALLBACK_CONFIDENCE_DISCOUNT,
            $result->confidence,
            "[{$tc['id']}] confidence exceeds FALLBACK_CONFIDENCE_DISCOUNT",
        );

        // If fixture confidence range min > 0, assert it
        if ($minConf > 0.0) {
            $this->assertGreaterThanOrEqual(
                $minConf,
                $result->confidence,
                "[{$tc['id']}] confidence below minimum expected",
            );
        }
        $this->assertLessThanOrEqual(
            $maxConf,
            $result->confidence,
            "[{$tc['id']}] confidence above maximum expected",
        );

        if ($tc['expected_match'] !== null) {
            // Fallback should either find a match or legitimately find nothing
            // (e.g. single-word typos where no word-level overlap exists).
            if ($result->confidence > 0.0) {
                $this->assertNotNull(
                    $result->matchedEntry,
                    "[{$tc['id']}] positive confidence but no matched entry",
                );
                $this->assertSame(
                    MatchType::WordOverlapFallback,
                    $result->matchType,
                    "[{$tc['id']}] expected WordOverlapFallback",
                );
            }
        } else {
            $this->assertSame(
                MatchType::NoMatch,
                $result->matchType,
                "[{$tc['id']}] expected NoMatch",
            );
        }
    }

    // -----------------------------------------------------------------------
    // Fixture-driven: extra_word transform
    // -----------------------------------------------------------------------

    public function testExtraWordCasesProduceFallbackWithinConfidenceBounds(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'extra_word');
        $this->assertNotEmpty($cases, 'Expected extra_word test cases');

        foreach ($cases as $tc) {
            $sitemap = Fixtures::toSitemapEntries(Fixtures::loadSitemap($tc['sitemap_source']));
            $this->assertFallbackCase($tc, $sitemap);
        }
    }

    // -----------------------------------------------------------------------
    // Fixture-driven: missing_word transform
    // -----------------------------------------------------------------------

    public function testMissingWordCasesProduceFallbackWithinConfidenceBounds(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'missing_word');
        $this->assertNotEmpty($cases, 'Expected missing_word test cases');

        foreach ($cases as $tc) {
            $sitemap = Fixtures::toSitemapEntries(Fixtures::loadSitemap($tc['sitemap_source']));
            $this->assertFallbackCase($tc, $sitemap);
        }
    }

    // -----------------------------------------------------------------------
    // Fixture-driven: word_reorder transform
    // -----------------------------------------------------------------------

    public function testWordReorderCasesProduceFallbackWithinConfidenceBounds(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'word_reorder');
        $this->assertNotEmpty($cases, 'Expected word_reorder test cases');

        foreach ($cases as $tc) {
            $sitemap = Fixtures::toSitemapEntries(Fixtures::loadSitemap($tc['sitemap_source']));
            $this->assertFallbackCase($tc, $sitemap);
        }
    }

    // -----------------------------------------------------------------------
    // Confidence ceiling invariant
    // -----------------------------------------------------------------------

    public function testFallbackConfidenceNeverExceedsDiscount(): void
    {
        $allCases = Fixtures::loadTestCases();
        $fallbackTransforms = ['extra_word', 'missing_word', 'word_reorder'];

        foreach ($fallbackTransforms as $transform) {
            foreach (Fixtures::filterByTransform($allCases, $transform) as $tc) {
                $sitemap = Fixtures::toSitemapEntries(Fixtures::loadSitemap($tc['sitemap_source']));
                $result = Matcher::fallbackMatch(
                    Normalise::normalise($tc['input_slug']),
                    $sitemap,
                );
                $this->assertLessThanOrEqual(
                    Constants::FALLBACK_CONFIDENCE_DISCOUNT,
                    $result->confidence,
                    "[{$tc['id']}] confidence exceeds FALLBACK_CONFIDENCE_DISCOUNT",
                );
            }
        }
    }

    // -----------------------------------------------------------------------
    // Unit edge cases
    // -----------------------------------------------------------------------

    public function testFallbackWithEmptySitemapReturnsNoMatch(): void
    {
        $result = Matcher::fallbackMatch('anything-at-all', []);
        $this->assertSame(0.0, $result->confidence);
        $this->assertSame(MatchType::NoMatch, $result->matchType);
        $this->assertNull($result->matchedEntry);
    }

    public function testFallbackWithEmptySlugReturnsNoMatch(): void
    {
        $result = Matcher::fallbackMatch('', self::sampleSitemap());
        $this->assertSame(0.0, $result->confidence);
        $this->assertSame(MatchType::NoMatch, $result->matchType);
    }

    public function testFallbackWithNoOverlappingWordsReturnsZeroConfidence(): void
    {
        $result = Matcher::fallbackMatch('completely-unrelated-topic', self::sampleSitemap());
        $this->assertSame(0.0, $result->confidence);
        $this->assertSame(MatchType::NoMatch, $result->matchType);
    }

    public function testFallbackPartialOverlapReturnsPositiveConfidence(): void
    {
        $result = Matcher::fallbackMatch('backlink-guide', self::sampleSitemap());
        $this->assertGreaterThan(0.0, $result->confidence);
        $this->assertLessThanOrEqual(Constants::FALLBACK_CONFIDENCE_DISCOUNT, $result->confidence);
        $this->assertSame(MatchType::WordOverlapFallback, $result->matchType);
    }

    public function testFallbackPerfectOverlapProducesMaximumFallbackConfidence(): void
    {
        $result = Matcher::fallbackMatch('backlink-analysis', self::sampleSitemap());
        $this->assertEqualsWithDelta(
            Constants::FALLBACK_CONFIDENCE_DISCOUNT,
            $result->confidence,
            1e-10,
            'Perfect word overlap should produce confidence == FALLBACK_CONFIDENCE_DISCOUNT',
        );
        $this->assertSame(MatchType::WordOverlapFallback, $result->matchType);
    }

    public function testFallbackSelectsBestMatchAmongMultipleEntries(): void
    {
        $sitemap = [
            new SitemapEntry(
                slug: 'rust-programming',
                title: 'Rust Programming',
                url: 'https://example.com/rust-programming',
            ),
            new SitemapEntry(
                slug: 'rust-programming-guide-advanced',
                title: 'Advanced Rust Guide',
                url: 'https://example.com/rust-guide-advanced',
            ),
        ];

        $result = Matcher::fallbackMatch('rust-programming', $sitemap);
        $this->assertSame(MatchType::WordOverlapFallback, $result->matchType);
        $this->assertNotNull($result->matchedEntry);
        $this->assertSame('rust-programming', $result->matchedEntry->slug);
    }

    // -----------------------------------------------------------------------
    // Fixture-driven: no_match transform
    // -----------------------------------------------------------------------

    public function testNoMatchCasesProduceLowConfidence(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'no_match');
        /** Threshold below which we consider a match unviable (from fixture confidence ranges). */
        $noMatchConfidenceCeiling = 0.3;

        $this->assertNotEmpty($cases, 'Expected no_match test cases');

        foreach ($cases as $tc) {
            $sitemap = Fixtures::toSitemapEntries(Fixtures::loadSitemap($tc['sitemap_source']));
            $result = Matcher::fallbackMatch(
                Normalise::normalise($tc['input_slug']),
                $sitemap,
            );
            $this->assertLessThanOrEqual(
                $noMatchConfidenceCeiling,
                $result->confidence,
                "[{$tc['id']}] no_match confidence exceeds ceiling",
            );
        }
    }
}
