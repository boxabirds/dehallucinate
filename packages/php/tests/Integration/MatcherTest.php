<?php

declare(strict_types=1);

namespace Dehallucinate\Tests\Integration;

use Dehallucinate\Core\Config;
use Dehallucinate\Core\Constants;
use Dehallucinate\Core\LLMClientInterface;
use Dehallucinate\Core\LLMConfig;
use Dehallucinate\Core\Matcher;
use Dehallucinate\Core\MatchType;
use Dehallucinate\Core\SitemapEntry;
use Dehallucinate\Core\Thresholds;
use Dehallucinate\Tests\Fixtures;
use PHPUnit\Framework\TestCase;

/**
 * Mock LLM client that returns a pre-configured response string.
 */
final class MockLLMClient implements LLMClientInterface
{
    private int $callCount = 0;

    public function __construct(
        private readonly string $response,
        private readonly bool $shouldThrow = false,
    ) {}

    public function callLLM(string $systemPrompt, string $userPrompt, LLMConfig $config): string
    {
        $this->callCount++;
        if ($this->shouldThrow) {
            throw new \RuntimeException($this->response);
        }
        return $this->response;
    }

    public function getCallCount(): int
    {
        return $this->callCount;
    }
}

/**
 * Integration tests for Matcher::matchSlug() with a mock LLM client.
 */
final class MatcherTest extends TestCase
{
    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    private static function testConfig(): Config
    {
        return new Config(
            llm: new LLMConfig(
                provider: 'mock',
                model: 'mock-model',
                apiKey: 'test-key',
                maxTokens: Constants::DEFAULT_MAX_TOKENS,
                temperature: Constants::DEFAULT_TEMPERATURE,
            ),
            thresholds: new Thresholds(
                redirect: Constants::DEFAULT_REDIRECT_THRESHOLD,
                logUnmatched: false,
            ),
            baseUrl: 'https://example.com',
        );
    }

    /** @return SitemapEntry[] */
    private static function smallSitemap(): array
    {
        return [
            new SitemapEntry(
                slug: 'complete-css-course',
                title: 'Complete CSS Course',
                url: 'https://example.com/complete-css-course',
            ),
            new SitemapEntry(
                slug: 'seo-basics',
                title: 'SEO Basics',
                url: 'https://example.com/seo-basics',
            ),
            new SitemapEntry(
                slug: 'backlink-analysis',
                title: 'Backlink Analysis Guide',
                url: 'https://example.com/backlink-analysis',
            ),
        ];
    }

    // -----------------------------------------------------------------------
    // Exact match — LLM should NOT be called
    // -----------------------------------------------------------------------

    public function testExactMatchSkipsLLM(): void
    {
        $mock = new MockLLMClient('should not be called');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('complete-css-course', $sitemap, $config, $mock);

        $this->assertSame(MatchType::Exact, $result->matchType);
        $this->assertSame(Constants::EXACT_MATCH_CONFIDENCE, $result->confidence);
        $this->assertNotNull($result->matchedEntry);
        $this->assertSame('complete-css-course', $result->matchedEntry->slug);
        $this->assertSame(0, $mock->getCallCount(), 'LLM should not be called for exact matches');
    }

    public function testExactAfterNormalisationSkipsLLM(): void
    {
        $mock = new MockLLMClient('should not be called');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('Complete-CSS-Course', $sitemap, $config, $mock);

        $this->assertSame(MatchType::ExactAfterNormalisation, $result->matchType);
        $this->assertSame(Constants::EXACT_MATCH_CONFIDENCE, $result->confidence);
        $this->assertSame(0, $mock->getCallCount());
    }

    // -----------------------------------------------------------------------
    // Fixture-driven exact matches — LLM should not be called
    // -----------------------------------------------------------------------

    public function testFixtureExactMatchCasesSkipLLM(): void
    {
        $cases = Fixtures::loadTestCases();
        $config = self::testConfig();
        $exactTransforms = [
            'case_variant',
            'extension_variant',
            'separator_variant',
            'url_encoded',
            'date_prefix',
            'trailing_slash',
        ];

        foreach ($exactTransforms as $transform) {
            $filtered = Fixtures::filterByTransform($cases, $transform);
            foreach ($filtered as $tc) {
                $sitemapRaw = Fixtures::loadSitemap($tc['sitemap_source']);
                $sitemap = Fixtures::toSitemapEntries($sitemapRaw);
                $mock = new MockLLMClient('should not be called');

                $result = Matcher::matchSlug($tc['input_slug'], $sitemap, $config, $mock);

                $this->assertTrue(
                    $result->matchType === MatchType::Exact
                        || $result->matchType === MatchType::ExactAfterNormalisation,
                    "[{$tc['id']}] expected Exact or ExactAfterNormalisation, got {$result->matchType->value}",
                );
                $this->assertSame(
                    Constants::EXACT_MATCH_CONFIDENCE,
                    $result->confidence,
                    "[{$tc['id']}] expected confidence " . Constants::EXACT_MATCH_CONFIDENCE,
                );
                $this->assertSame(
                    0,
                    $mock->getCallCount(),
                    "[{$tc['id']}] LLM should not be called for exact matches",
                );
            }
        }
    }

    // -----------------------------------------------------------------------
    // Semantic LLM match
    // -----------------------------------------------------------------------

    public function testSemanticMatchUsesLLMResponse(): void
    {
        $llmJson = json_encode([
            'confidence' => 0.92,
            'matched_slug' => 'seo-basics',
            'reasoning' => 'Close semantic match',
        ], JSON_THROW_ON_ERROR);
        $mock = new MockLLMClient($llmJson);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('seo-fundamentals', $sitemap, $config, $mock);

        $this->assertSame(MatchType::SemanticLLM, $result->matchType);
        $this->assertSame(0.92, $result->confidence);
        $this->assertNotNull($result->matchedEntry);
        $this->assertSame('seo-basics', $result->matchedEntry->slug);
        $this->assertSame(1, $mock->getCallCount());
    }

    // -----------------------------------------------------------------------
    // Low confidence LLM response
    // -----------------------------------------------------------------------

    public function testLowConfidenceLLMMatchReturnsSemanticType(): void
    {
        $llmJson = json_encode([
            'confidence' => 0.3,
            'matched_slug' => 'seo-basics',
            'reasoning' => 'Weak semantic match',
        ], JSON_THROW_ON_ERROR);
        $mock = new MockLLMClient($llmJson);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('random-topic-unrelated', $sitemap, $config, $mock);

        $this->assertSame(MatchType::SemanticLLM, $result->matchType);
        $this->assertSame(0.3, $result->confidence);
        $this->assertSame(1, $mock->getCallCount());
    }

    // -----------------------------------------------------------------------
    // LLM error -> propagates
    // -----------------------------------------------------------------------

    public function testLLMErrorPropagates(): void
    {
        $mock = new MockLLMClient('API timeout', shouldThrow: true);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('API timeout');

        Matcher::matchSlug('backlink-guide', $sitemap, $config, $mock);
    }

    // -----------------------------------------------------------------------
    // Malformed JSON -> propagates
    // -----------------------------------------------------------------------

    public function testMalformedJsonPropagates(): void
    {
        $mock = new MockLLMClient('this is not valid json {{{');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $this->expectException(\JsonException::class);

        Matcher::matchSlug('backlink-guide', $sitemap, $config, $mock);
    }

    public function testLLMReturnsMarkdownFencedJson(): void
    {
        $fenced = "```json\n" . json_encode([
            'confidence' => 0.88,
            'matched_slug' => 'seo-basics',
            'reasoning' => 'Fenced response',
        ], JSON_THROW_ON_ERROR) . "\n```";
        $mock = new MockLLMClient($fenced);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('seo-fundamentals', $sitemap, $config, $mock);

        $this->assertSame(MatchType::SemanticLLM, $result->matchType);
        $this->assertSame(0.88, $result->confidence);
        $this->assertSame(1, $mock->getCallCount());
    }

    // -----------------------------------------------------------------------
    // Empty slug -> no_match
    // -----------------------------------------------------------------------

    public function testEmptySlugReturnsNoMatchWithoutCallingLLM(): void
    {
        $mock = new MockLLMClient('should not be called');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('', $sitemap, $config, $mock);

        $this->assertSame(MatchType::NoMatch, $result->matchType);
        $this->assertSame(0.0, $result->confidence);
        $this->assertNull($result->matchedEntry);
        $this->assertSame(0, $mock->getCallCount());
    }

    public function testWhitespaceOnlySlugReturnsNoMatch(): void
    {
        $mock = new MockLLMClient('should not be called');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('   ', $sitemap, $config, $mock);

        $this->assertSame(MatchType::NoMatch, $result->matchType);
        $this->assertSame(0.0, $result->confidence);
        $this->assertSame(0, $mock->getCallCount());
    }

    // -----------------------------------------------------------------------
    // LLM returns slug not in sitemap
    // -----------------------------------------------------------------------

    public function testLLMReturnsNonexistentSlugResultsInNoMatchedEntry(): void
    {
        $llmJson = json_encode([
            'confidence' => 0.9,
            'matched_slug' => 'nonexistent-page',
            'reasoning' => 'Hallucinated response',
        ], JSON_THROW_ON_ERROR);
        $mock = new MockLLMClient($llmJson);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('some-query', $sitemap, $config, $mock);

        $this->assertSame(MatchType::SemanticLLM, $result->matchType);
        $this->assertNull($result->matchedEntry);
        $this->assertSame(1, $mock->getCallCount());
    }

    // -----------------------------------------------------------------------
    // LLM returns null matched_slug
    // -----------------------------------------------------------------------

    public function testLLMReturnsNullMatchedSlug(): void
    {
        $llmJson = json_encode([
            'confidence' => 0.1,
            'matched_slug' => null,
            'reasoning' => 'No good match found',
        ], JSON_THROW_ON_ERROR);
        $mock = new MockLLMClient($llmJson);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('some-query', $sitemap, $config, $mock);

        $this->assertSame(MatchType::SemanticLLM, $result->matchType);
        $this->assertNull($result->matchedEntry);
        $this->assertSame(0.1, $result->confidence);
    }

    // -----------------------------------------------------------------------
    // No LLM client -> no match
    // -----------------------------------------------------------------------

    public function testNoLLMClientReturnsNoMatch(): void
    {
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $result = Matcher::matchSlug('backlink-guide', $sitemap, $config, null);

        $this->assertSame(MatchType::NoMatch, $result->matchType);
        $this->assertSame(0.0, $result->confidence);
        $this->assertNull($result->matchedEntry);
    }
}
