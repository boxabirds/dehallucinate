<?php

declare(strict_types=1);

namespace Dehallucinate\Core;

/**
 * 404 Recovery — Handler (decision layer).
 */
final class Handler
{
    /** HTTP status code for permanent redirect */
    private const REDIRECT_STATUS = 301;

    /** Webhook request timeout in seconds */
    private const WEBHOOK_TIMEOUT_SECS = 5;

    /**
     * Decide whether to redirect or return 404.
     *
     * @param SitemapEntry[] $sitemap
     * @param (callable(string, RecoveryAction): void)|null $onRecovery
     */
    public static function handleRecovery(
        string $slug,
        array $sitemap,
        Config $config,
        ?LLMClientInterface $llmClient = null,
        ?callable $onRecovery = null,
    ): RecoveryAction {
        $result = Matcher::matchSlug($slug, $sitemap, $config, $llmClient);

        if ($result->confidence >= $config->thresholds->redirect && $result->matchedEntry !== null) {
            $action = new RecoveryAction(
                type: 'redirect',
                url: $result->matchedEntry->url,
                status: self::REDIRECT_STATUS,
                slug: $result->matchedEntry->slug,
                reasoning: $result->reasoning,
                matchType: $result->matchType,
            );

            if ($onRecovery !== null) {
                $onRecovery($slug, $action);
            }

            return $action;
        }

        $action = new RecoveryAction(
            type: 'unmatched',
            slug: $slug,
            reasoning: $result->reasoning,
            matchType: $result->matchType,
        );

        // Fire webhook if configured (best-effort, errors suppressed)
        if ($config->webhookUrl !== null) {
            self::fireWebhook(
                $config->webhookUrl,
                $slug,
                $result->confidence,
                $result->reasoning,
            );
        }

        if ($onRecovery !== null) {
            $onRecovery($slug, $action);
        }

        return $action;
    }

    /**
     * Fire-and-forget webhook notification for unmatched slugs.
     */
    private static function fireWebhook(
        string $url,
        string $slug,
        float $confidence,
        string $reasoning,
    ): void {
        $body = json_encode([
            'slug' => $slug,
            'confidence' => $confidence,
            'reasoning' => $reasoning,
        ], JSON_THROW_ON_ERROR);

        try {
            $ch = curl_init();
            curl_setopt_array($ch, [
                CURLOPT_URL => $url,
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $body,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => self::WEBHOOK_TIMEOUT_SECS,
            ]);
            curl_exec($ch);
            curl_close($ch);
        } catch (\Throwable) {
            // Fire and forget — suppress all errors
        }
    }
}
