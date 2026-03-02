import { GEMINI_API_BASE_URL } from './constants.js';
import type { LLMConfig } from './types.js';

/**
 * Call the Gemini LLM API and return the raw text response.
 *
 * Uses native fetch (Node 18+). Throws on HTTP errors or missing response data.
 */
export async function callLLM(
  systemPrompt: string,
  userPrompt: string,
  config: LLMConfig,
): Promise<string> {
  const url = `${GEMINI_API_BASE_URL}/${config.model}:generateContent?key=${config.api_key}`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    generationConfig: {
      maxOutputTokens: config.max_tokens,
      temperature: config.temperature,
    },
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '<unreadable>');
    throw new Error(
      `Gemini API returned ${response.status}: ${errorBody}`,
    );
  }

  const data = await response.json() as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (text === undefined || text === null) {
    throw new Error(
      'Gemini API returned no text in response. ' +
      `Full response: ${JSON.stringify(data).slice(0, 500)}`,
    );
  }

  return text;
}

/** Strip markdown code fences (```json ... ```) and trim whitespace. */
export function stripMarkdownFences(text: string): string {
  return text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
}
