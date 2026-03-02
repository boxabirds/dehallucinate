<?php

declare(strict_types=1);

namespace Dehallucinate\Core;

/**
 * Gemini LLM client using native curl.
 */
class GeminiClient implements LLMClientInterface
{
    /** Regex to strip markdown code fences from LLM responses */
    private const FENCE_PATTERN = '/```(?:json)?\s*|```/';

    /** Request timeout in seconds */
    private const REQUEST_TIMEOUT_SECS = 30;

    /**
     * Call the Gemini API and return the raw text response.
     *
     * @throws \RuntimeException on API errors
     */
    public function callLLM(string $systemPrompt, string $userPrompt, LLMConfig $config): string
    {
        $url = sprintf(
            '%s/%s:generateContent?key=%s',
            Constants::GEMINI_API_BASE_URL,
            $config->model,
            $config->apiKey,
        );

        $body = [
            'contents' => [
                ['role' => 'user', 'parts' => [['text' => $userPrompt]]],
            ],
            'systemInstruction' => [
                'parts' => [['text' => $systemPrompt]],
            ],
            'generationConfig' => [
                'maxOutputTokens' => $config->maxTokens,
                'temperature' => $config->temperature,
            ],
        ];

        $jsonBody = json_encode($body, JSON_THROW_ON_ERROR);

        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $jsonBody,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => self::REQUEST_TIMEOUT_SECS,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);

        if ($response === false) {
            throw new \RuntimeException("Gemini API curl error: {$error}");
        }

        if ($httpCode < 200 || $httpCode >= 300) {
            throw new \RuntimeException(
                "Gemini API returned HTTP {$httpCode}: {$response}"
            );
        }

        $data = json_decode($response, true, 512, JSON_THROW_ON_ERROR);
        $text = $data['candidates'][0]['content']['parts'][0]['text']
            ?? throw new \RuntimeException('Missing text in Gemini API response');

        return self::stripMarkdownFences($text);
    }

    /**
     * Remove markdown code fences from LLM response text.
     */
    public static function stripMarkdownFences(string $text): string
    {
        return trim(preg_replace(self::FENCE_PATTERN, '', $text));
    }
}
