<?php

declare(strict_types=1);

namespace Dehallucinate\Tests\Unit;

use Dehallucinate\Core\Constants;
use Dehallucinate\Core\Normalise;
use Dehallucinate\Tests\Fixtures;
use PHPUnit\Framework\TestCase;

/**
 * Unit tests for Normalise::normalise() and Normalise::tokenise().
 */
final class NormaliseTest extends TestCase
{
    // -----------------------------------------------------------------------
    // Fixture-driven normalisation tests
    // -----------------------------------------------------------------------

    public function testCaseVariantSlugsNormaliseToExactMatch(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'case_variant');
        $this->assertNotEmpty($cases, 'Expected case_variant test cases');

        foreach ($cases as $tc) {
            $sitemap = Fixtures::loadSitemap($tc['sitemap_source']);
            $normalisedInput = Normalise::normalise($tc['input_slug']);
            $expected = $tc['expected_match'];
            $normalisedExpected = Normalise::normalise($expected['slug']);

            $this->assertSame(
                $normalisedExpected,
                $normalisedInput,
                "[{$tc['id']}] normalise(\"{$tc['input_slug']}\") should equal \"{$normalisedExpected}\"",
            );

            // Verify the expected slug actually exists in the sitemap
            $found = false;
            foreach ($sitemap as $entry) {
                if (Normalise::normalise($entry['slug']) === $normalisedExpected) {
                    $found = true;
                    break;
                }
            }
            $this->assertTrue($found, "[{$tc['id']}] expected slug \"{$expected['slug']}\" not found in sitemap");
        }
    }

    public function testExtensionVariantSlugsNormaliseToExactMatch(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'extension_variant');
        $this->assertNotEmpty($cases, 'Expected extension_variant test cases');

        foreach ($cases as $tc) {
            $normalisedInput = Normalise::normalise($tc['input_slug']);
            $normalisedExpected = Normalise::normalise($tc['expected_match']['slug']);
            $this->assertSame(
                $normalisedExpected,
                $normalisedInput,
                "[{$tc['id']}] normalise(\"{$tc['input_slug']}\")",
            );
        }
    }

    public function testSeparatorVariantSlugsNormaliseToExactMatch(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'separator_variant');
        $this->assertNotEmpty($cases, 'Expected separator_variant test cases');

        foreach ($cases as $tc) {
            $normalisedInput = Normalise::normalise($tc['input_slug']);
            $normalisedExpected = Normalise::normalise($tc['expected_match']['slug']);
            $this->assertSame(
                $normalisedExpected,
                $normalisedInput,
                "[{$tc['id']}] normalise(\"{$tc['input_slug']}\")",
            );
        }
    }

    public function testUrlEncodedSlugsNormaliseToExactMatch(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'url_encoded');
        $this->assertNotEmpty($cases, 'Expected url_encoded test cases');

        foreach ($cases as $tc) {
            $normalisedInput = Normalise::normalise($tc['input_slug']);
            $normalisedExpected = Normalise::normalise($tc['expected_match']['slug']);
            $this->assertSame(
                $normalisedExpected,
                $normalisedInput,
                "[{$tc['id']}] normalise(\"{$tc['input_slug']}\")",
            );
        }
    }

    public function testDatePrefixSlugsNormaliseToExactMatch(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'date_prefix');
        $this->assertNotEmpty($cases, 'Expected date_prefix test cases');

        foreach ($cases as $tc) {
            $normalisedInput = Normalise::normalise($tc['input_slug']);
            $normalisedExpected = Normalise::normalise($tc['expected_match']['slug']);
            $this->assertSame(
                $normalisedExpected,
                $normalisedInput,
                "[{$tc['id']}] normalise(\"{$tc['input_slug']}\")",
            );
        }
    }

    public function testTrailingSlashSlugsNormaliseToExactMatch(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'trailing_slash');
        $this->assertNotEmpty($cases, 'Expected trailing_slash test cases');

        foreach ($cases as $tc) {
            $normalisedInput = Normalise::normalise($tc['input_slug']);
            $normalisedExpected = Normalise::normalise($tc['expected_match']['slug']);
            $this->assertSame(
                $normalisedExpected,
                $normalisedInput,
                "[{$tc['id']}] normalise(\"{$tc['input_slug']}\")",
            );
        }
    }

    // -----------------------------------------------------------------------
    // Empty / edge-case inputs
    // -----------------------------------------------------------------------

    public function testEmptySlugCasesNormaliseToEmptyString(): void
    {
        $cases = Fixtures::filterByTransform(Fixtures::loadTestCases(), 'empty_slug');
        $this->assertNotEmpty($cases, 'Expected empty_slug test cases');

        foreach ($cases as $tc) {
            $this->assertSame(
                '',
                Normalise::normalise($tc['input_slug']),
                "[{$tc['id']}] normalise(\"{$tc['input_slug']}\") should be empty",
            );
        }
    }

    public function testNormaliseEmptyStringReturnsEmpty(): void
    {
        $this->assertSame('', Normalise::normalise(''));
    }

    public function testNormaliseOnlySlashesReturnsEmpty(): void
    {
        $this->assertSame('', Normalise::normalise('///'));
    }

    public function testNormaliseOnlyWhitespaceReturnsEmpty(): void
    {
        $this->assertSame('', Normalise::normalise('   '));
    }

    // -----------------------------------------------------------------------
    // Individual normalisation behaviour
    // -----------------------------------------------------------------------

    public function testNormaliseLowercasesMixedCase(): void
    {
        $this->assertSame('hello-world', Normalise::normalise('Hello-World'));
    }

    public function testNormaliseStripsKnownExtensions(): void
    {
        foreach (Constants::STRIPPABLE_EXTENSIONS as $ext) {
            $this->assertSame(
                'test-page',
                Normalise::normalise("test-page{$ext}"),
                "Failed to strip extension: {$ext}",
            );
        }
    }

    public function testNormaliseStripsExtensionsCaseInsensitively(): void
    {
        $this->assertSame('about-us', Normalise::normalise('about-us.HTML'));
        $this->assertSame('page', Normalise::normalise('page.PhP'));
    }

    public function testNormaliseDecodesPercentEncoding(): void
    {
        $this->assertSame('hello-world', Normalise::normalise('hello%20world'));
    }

    public function testNormaliseReplacesSeparatorsWithHyphens(): void
    {
        $this->assertSame('foo-bar', Normalise::normalise('foo_bar'));
        $this->assertSame('foo-bar', Normalise::normalise('foo.bar'));
        $this->assertSame('foo-bar', Normalise::normalise('foo/bar'));
        $this->assertSame('foo-bar', Normalise::normalise('foo bar'));
    }

    public function testNormaliseCollapsesMultipleHyphens(): void
    {
        $this->assertSame('foo-bar', Normalise::normalise('foo---bar'));
        $this->assertSame('a-b-c', Normalise::normalise('a--b--c'));
    }

    public function testNormaliseStripsDatePrefixes(): void
    {
        $this->assertSame('my-post', Normalise::normalise('2024/01/15/my-post'));
        $this->assertSame('my-post', Normalise::normalise('2024/01/my-post'));
    }

    public function testNormaliseStripsLeadingAndTrailingHyphens(): void
    {
        $this->assertSame('hello', Normalise::normalise('-hello-'));
        $this->assertSame('leading', Normalise::normalise('--leading'));
    }

    // -----------------------------------------------------------------------
    // Tokenise tests
    // -----------------------------------------------------------------------

    public function testTokeniseSplitsOnHyphensAndSorts(): void
    {
        $tokens = Normalise::tokenise('rust-programming-guide');
        $this->assertSame(['guide', 'programming', 'rust'], $tokens);
    }

    public function testTokeniseRemovesStopWords(): void
    {
        $tokens = Normalise::tokenise('the-art-of-war');
        foreach (Constants::STOP_WORDS as $stop) {
            $this->assertNotContains($stop, $tokens, "Stop word \"{$stop}\" should be filtered");
        }
        $this->assertContains('art', $tokens);
        $this->assertContains('war', $tokens);
    }

    public function testTokeniseDeduplicates(): void
    {
        $tokens = Normalise::tokenise('rust-rust-programming');
        $this->assertSame(['programming', 'rust'], $tokens);
    }

    public function testTokeniseEmptySlugReturnsEmpty(): void
    {
        $this->assertSame([], Normalise::tokenise(''));
    }

    public function testTokeniseAllStopWordsReturnsEmpty(): void
    {
        $this->assertSame([], Normalise::tokenise('the-in-of-for'));
    }

    public function testTokeniseNormalisesBeforeSplitting(): void
    {
        $tokens = Normalise::tokenise('Hello_World.html');
        $this->assertContains('hello', $tokens);
        $this->assertContains('world', $tokens);
    }

    // -----------------------------------------------------------------------
    // Confidence range checks from fixture data
    // -----------------------------------------------------------------------

    public function testNormalisationTransformsProduceExactMatchConfidenceRanges(): void
    {
        $cases = Fixtures::loadTestCases();
        $transforms = [
            'case_variant',
            'extension_variant',
            'separator_variant',
            'url_encoded',
            'date_prefix',
            'trailing_slash',
        ];

        foreach ($transforms as $transform) {
            $filtered = Fixtures::filterByTransform($cases, $transform);
            foreach ($filtered as $tc) {
                [$minConf, $maxConf] = $tc['confidence_range'];
                $this->assertGreaterThanOrEqual(
                    0.95,
                    $minConf,
                    "[{$tc['id']}] transform={$transform} min_confidence should be >= 0.95",
                );
                $this->assertLessThanOrEqual(
                    Constants::EXACT_MATCH_CONFIDENCE,
                    $maxConf,
                    "[{$tc['id']}] transform={$transform} max_confidence should be <= " . Constants::EXACT_MATCH_CONFIDENCE,
                );
            }
        }
    }
}
