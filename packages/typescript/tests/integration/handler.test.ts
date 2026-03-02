import { describe, it, expect, vi } from "vitest";
import { handleRecovery } from "../../src/core/handler.js";
import { DEFAULT_REDIRECT_THRESHOLD } from "../../src/core/constants.js";
import type {
  SitemapEntry,
  Config,
  CallLLMFn,
  RecoveryAction,
} from "../../src/core/types.js";

const TEST_CONFIG: Config = {
  llm: {
    provider: "gemini",
    model: "gemini-2.5-flash-lite",
    api_key: "test-key",
    max_tokens: 300,
    temperature: 0.1,
  },
  thresholds: { redirect: DEFAULT_REDIRECT_THRESHOLD, log_unmatched: false },
  base_url: "https://example.com",
};

const SITEMAP: SitemapEntry[] = [
  {
    slug: "getting-started",
    title: "Getting Started",
    url: "https://example.com/getting-started",
  },
  {
    slug: "api-reference",
    title: "API Reference",
    url: "https://example.com/api-reference",
  },
];

describe("handleRecovery", () => {
  it("returns redirect for exact match", async () => {
    const action = await handleRecovery("Getting-Started", SITEMAP, TEST_CONFIG);

    expect(action.type).toBe("redirect");
    expect(action.url).toBe("https://example.com/getting-started");
    expect(action.status).toBe(301);
  });

  it("returns redirect when LLM confidence exceeds threshold", async () => {
    const mockLLM: CallLLMFn = async () =>
      JSON.stringify({
        confidence: 0.92,
        matched_slug: "api-reference",
        reasoning: "High semantic similarity",
      });

    const action = await handleRecovery("api-docs", SITEMAP, TEST_CONFIG, {
      callLLMFn: mockLLM,
    });

    expect(action.type).toBe("redirect");
    expect(action.url).toBe("https://example.com/api-reference");
  });

  it("returns unmatched when LLM confidence is below threshold", async () => {
    const mockLLM: CallLLMFn = async () =>
      JSON.stringify({
        confidence: 0.3,
        matched_slug: null,
        reasoning: "No good match",
      });

    const action = await handleRecovery(
      "completely-unrelated",
      SITEMAP,
      TEST_CONFIG,
      { callLLMFn: mockLLM }
    );

    expect(action.type).toBe("unmatched");
    expect(action.url).toBeUndefined();
  });

  it("calls onRecovery callback for redirect", async () => {
    const actions: RecoveryAction[] = [];
    const onRecovery = (_slug: string, action: RecoveryAction) => {
      actions.push(action);
    };

    await handleRecovery("getting-started", SITEMAP, TEST_CONFIG, {
      onRecovery,
    });

    expect(actions).toHaveLength(1);
    expect(actions[0].type).toBe("redirect");
  });

  it("calls onRecovery callback for unmatched", async () => {
    const mockLLM: CallLLMFn = async () =>
      JSON.stringify({
        confidence: 0.1,
        matched_slug: null,
        reasoning: "No match",
      });

    const actions: RecoveryAction[] = [];
    const onRecovery = (_slug: string, action: RecoveryAction) => {
      actions.push(action);
    };

    await handleRecovery("no-such-page", SITEMAP, TEST_CONFIG, {
      callLLMFn: mockLLM,
      onRecovery,
    });

    expect(actions).toHaveLength(1);
    expect(actions[0].type).toBe("unmatched");
  });

  it("returns unmatched for empty slug", async () => {
    const action = await handleRecovery("", SITEMAP, TEST_CONFIG);
    expect(action.type).toBe("unmatched");
  });
});
