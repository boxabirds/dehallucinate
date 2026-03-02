<?php

declare(strict_types=1);

namespace Dehallucinate\Core;

/**
 * Prompt construction from shared prompt.json.
 */
final class Prompt
{
    private static ?array $promptData = null;

    /**
     * Load and cache the shared prompt.json data.
     */
    private static function load(): array
    {
        if (self::$promptData === null) {
            $path = __DIR__ . '/../../../../shared/prompt.json';
            $json = file_get_contents($path);
            if ($json === false) {
                throw new \RuntimeException("Failed to read prompt.json at: {$path}");
            }
            self::$promptData = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        }
        return self::$promptData;
    }

    /**
     * Return the system prompt for the LLM.
     */
    public static function systemPrompt(): string
    {
        return self::load()['system'];
    }

    /**
     * Build the user prompt with the slug and sitemap entries.
     *
     * @param SitemapEntry[] $sitemap
     */
    public static function buildUserPrompt(string $slug, array $sitemap): string
    {
        $template = self::load()['user_template'];

        $sitemapLines = array_map(
            fn(SitemapEntry $entry): string => "- /{$entry->slug} ({$entry->title})",
            $sitemap,
        );
        $sitemapText = implode("\n", $sitemapLines);

        return str_replace(
            ['{slug}', '{count}', '{sitemap_text}'],
            [$slug, (string) count($sitemap), $sitemapText],
            $template,
        );
    }
}
