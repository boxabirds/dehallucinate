<?php

declare(strict_types=1);

namespace Dehallucinate\Tests\Integration;

use Dehallucinate\Core\Config;
use Dehallucinate\Core\Constants;
use Dehallucinate\Core\Handler;
use Dehallucinate\Core\LLMConfig;
use Dehallucinate\Core\MatchType;
use Dehallucinate\Core\RecoveryAction;
use Dehallucinate\Core\SitemapEntry;
use Dehallucinate\Core\Thresholds;
use PHPUnit\Framework\TestCase;

/**
 * Integration tests for Handler::handleRecovery() decision layer.
 */
final class HandlerTest extends TestCase
{
    /** HTTP status code for permanent redirect (mirrors Handler). */
    private const REDIRECT_STATUS = 301;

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
    // Exact match -> redirect
    // -----------------------------------------------------------------------

    public function testExactMatchReturnsRedirectAction(): void
    {
        $mock = new MockLLMClient('unused');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $action = Handler::handleRecovery('complete-css-course', $sitemap, $config, $mock);

        $this->assertSame('redirect', $action->type);
        $this->assertSame(self::REDIRECT_STATUS, $action->status);
        $this->assertSame('https://example.com/complete-css-course', $action->url);
        $this->assertSame('complete-css-course', $action->slug);
        $this->assertSame(MatchType::Exact, $action->matchType);
    }

    public function testExactAfterNormalisationReturnsRedirect(): void
    {
        $mock = new MockLLMClient('unused');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $action = Handler::handleRecovery('Complete-CSS-Course', $sitemap, $config, $mock);

        $this->assertSame('redirect', $action->type);
        $this->assertSame(self::REDIRECT_STATUS, $action->status);
        $this->assertSame(MatchType::ExactAfterNormalisation, $action->matchType);
    }

    // -----------------------------------------------------------------------
    // High confidence LLM match -> redirect
    // -----------------------------------------------------------------------

    public function testHighConfidenceLLMMatchReturnsRedirect(): void
    {
        $llmJson = json_encode([
            'confidence' => 0.95,
            'matched_slug' => 'seo-basics',
            'reasoning' => 'Strong semantic match',
        ], JSON_THROW_ON_ERROR);
        $mock = new MockLLMClient($llmJson);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $action = Handler::handleRecovery('seo-fundamentals', $sitemap, $config, $mock);

        $this->assertSame('redirect', $action->type);
        $this->assertSame(self::REDIRECT_STATUS, $action->status);
        $this->assertSame('https://example.com/seo-basics', $action->url);
        $this->assertSame(MatchType::SemanticLLM, $action->matchType);
    }

    // -----------------------------------------------------------------------
    // Low confidence -> unmatched
    // -----------------------------------------------------------------------

    public function testLowConfidenceReturnsUnmatched(): void
    {
        $llmJson = json_encode([
            'confidence' => 0.3,
            'matched_slug' => 'seo-basics',
            'reasoning' => 'Weak match',
        ], JSON_THROW_ON_ERROR);
        $mock = new MockLLMClient($llmJson);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $action = Handler::handleRecovery('random-unrelated-slug', $sitemap, $config, $mock);

        $this->assertSame('unmatched', $action->type);
        $this->assertNull($action->url);
        $this->assertNull($action->status);
        $this->assertSame('random-unrelated-slug', $action->slug);
    }

    // -----------------------------------------------------------------------
    // LLM error -> propagates through handler
    // -----------------------------------------------------------------------

    public function testLLMErrorPropagatesThroughHandler(): void
    {
        $mock = new MockLLMClient('API timeout', shouldThrow: true);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('API timeout');

        Handler::handleRecovery('random-unrelated', $sitemap, $config, $mock);
    }

    // -----------------------------------------------------------------------
    // Empty slug -> unmatched
    // -----------------------------------------------------------------------

    public function testEmptySlugReturnsUnmatched(): void
    {
        $mock = new MockLLMClient('unused');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $action = Handler::handleRecovery('', $sitemap, $config, $mock);

        $this->assertSame('unmatched', $action->type);
        $this->assertSame(MatchType::NoMatch, $action->matchType);
    }

    // -----------------------------------------------------------------------
    // Callback invocation
    // -----------------------------------------------------------------------

    public function testOnRecoveryCallbackIsInvokedForRedirect(): void
    {
        $mock = new MockLLMClient('unused');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();
        $callbackCount = 0;
        $capturedAction = null;

        $onRecovery = function (string $slug, RecoveryAction $action) use (&$callbackCount, &$capturedAction): void {
            $callbackCount++;
            $capturedAction = $action;
        };

        Handler::handleRecovery('complete-css-course', $sitemap, $config, $mock, $onRecovery);

        $this->assertSame(1, $callbackCount);
        $this->assertNotNull($capturedAction);
        $this->assertSame('redirect', $capturedAction->type);
    }

    public function testOnRecoveryCallbackIsInvokedForUnmatched(): void
    {
        $mock = new MockLLMClient('unused');
        $config = self::testConfig();
        $sitemap = self::smallSitemap();
        $callbackCount = 0;
        $capturedAction = null;

        $onRecovery = function (string $slug, RecoveryAction $action) use (&$callbackCount, &$capturedAction): void {
            $callbackCount++;
            $capturedAction = $action;
        };

        Handler::handleRecovery('', $sitemap, $config, $mock, $onRecovery);

        $this->assertSame(1, $callbackCount);
        $this->assertNotNull($capturedAction);
        $this->assertSame('unmatched', $capturedAction->type);
    }

    // -----------------------------------------------------------------------
    // Threshold boundary
    // -----------------------------------------------------------------------

    public function testConfidenceExactlyAtThresholdRedirects(): void
    {
        $llmJson = json_encode([
            'confidence' => Constants::DEFAULT_REDIRECT_THRESHOLD,
            'matched_slug' => 'seo-basics',
            'reasoning' => 'Match at threshold boundary',
        ], JSON_THROW_ON_ERROR);
        $mock = new MockLLMClient($llmJson);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $action = Handler::handleRecovery('seo-fundamentals', $sitemap, $config, $mock);

        $this->assertSame(
            'redirect',
            $action->type,
            'Confidence exactly at threshold should produce redirect',
        );
    }

    public function testConfidenceJustBelowThresholdReturnsUnmatched(): void
    {
        /** Small epsilon below the redirect threshold. */
        $belowThresholdOffset = 0.01;
        $confidence = Constants::DEFAULT_REDIRECT_THRESHOLD - $belowThresholdOffset;
        $llmJson = json_encode([
            'confidence' => $confidence,
            'matched_slug' => 'seo-basics',
            'reasoning' => 'Match just below threshold',
        ], JSON_THROW_ON_ERROR);
        $mock = new MockLLMClient($llmJson);
        $config = self::testConfig();
        $sitemap = self::smallSitemap();

        $action = Handler::handleRecovery('seo-fundamentals', $sitemap, $config, $mock);

        $this->assertSame(
            'unmatched',
            $action->type,
            'Confidence just below threshold should produce unmatched',
        );
    }
}
