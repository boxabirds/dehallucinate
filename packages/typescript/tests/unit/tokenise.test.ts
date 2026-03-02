import { describe, it, expect } from "vitest";
import { tokenise } from "../../src/core/normalise.js";
import { STOP_WORDS } from "../../src/core/constants.js";
import { loadTestCases, filterByTransform } from "../fixtures.js";

const allCases = loadTestCases();

describe("tokenise", () => {
  it("produces non-empty tokens for normalisation test cases", () => {
    const normCases = [
      ...filterByTransform(allCases, "case_variant"),
      ...filterByTransform(allCases, "extension_variant"),
      ...filterByTransform(allCases, "separator_variant"),
    ];

    for (const tc of normCases) {
      if (!tc.expected_match) continue;
      const tokens = tokenise(tc.expected_match.slug);
      expect(
        tokens.length,
        `case ${tc.id}: tokenise("${tc.expected_match.slug}") should produce tokens`
      ).toBeGreaterThan(0);
    }
  });

  it("excludes stop words", () => {
    const tokens = tokenise("the-guide-to-css-in-the-browser");
    for (const token of tokens) {
      expect(STOP_WORDS.has(token), `"${token}" should not be a stop word`).toBe(
        false
      );
    }
  });

  it("returns sorted unique tokens", () => {
    const tokens = tokenise("css-guide-css-tips");
    expect(tokens).toEqual([...new Set(tokens)].sort());
  });

  it("returns empty array for empty slug", () => {
    expect(tokenise("")).toEqual([]);
  });

  it("returns empty array for stop-words-only slug", () => {
    expect(tokenise("the-and-or-is")).toEqual([]);
  });

  it("lowercases all tokens", () => {
    const tokens = tokenise("CSS-Guide-Tips");
    for (const token of tokens) {
      expect(token).toBe(token.toLowerCase());
    }
  });

  it("handles URL-encoded input", () => {
    const tokens = tokenise("hello%20world%2Dtest");
    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens).toContain("hello");
    expect(tokens).toContain("world");
    expect(tokens).toContain("test");
  });
});
