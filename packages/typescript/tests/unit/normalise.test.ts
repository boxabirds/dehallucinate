import { describe, it, expect } from "vitest";
import { normalise } from "../../src/core/normalise.js";
import {
  loadTestCases,
  filterByTransform,
  type FixtureTestCase,
} from "../fixtures.js";

const allCases = loadTestCases();

describe("normalise", () => {
  describe("extension stripping", () => {
    const cases = filterByTransform(allCases, "extension_variant");

    it(`handles ${cases.length} extension variant cases`, () => {
      for (const tc of cases) {
        const result = normalise(tc.input_slug);
        const expected = normalise(tc.expected_match!.slug);
        expect(result, `case ${tc.id}: "${tc.input_slug}"`).toBe(expected);
      }
    });
  });

  describe("case normalisation", () => {
    const cases = filterByTransform(allCases, "case_variant");

    it(`handles ${cases.length} case variant cases`, () => {
      for (const tc of cases) {
        const result = normalise(tc.input_slug);
        const expected = normalise(tc.expected_match!.slug);
        expect(result, `case ${tc.id}: "${tc.input_slug}"`).toBe(expected);
      }
    });
  });

  describe("separator normalisation", () => {
    const cases = filterByTransform(allCases, "separator_variant");

    it(`handles ${cases.length} separator variant cases`, () => {
      for (const tc of cases) {
        const result = normalise(tc.input_slug);
        const expected = normalise(tc.expected_match!.slug);
        expect(result, `case ${tc.id}: "${tc.input_slug}"`).toBe(expected);
      }
    });
  });

  describe("URL encoding", () => {
    const cases = filterByTransform(allCases, "url_encoded");

    it(`handles ${cases.length} URL-encoded cases`, () => {
      for (const tc of cases) {
        const result = normalise(tc.input_slug);
        const expected = normalise(tc.expected_match!.slug);
        expect(result, `case ${tc.id}: "${tc.input_slug}"`).toBe(expected);
      }
    });
  });

  describe("date prefix stripping", () => {
    const cases = filterByTransform(allCases, "date_prefix");

    it(`handles ${cases.length} date prefix cases`, () => {
      for (const tc of cases) {
        const result = normalise(tc.input_slug);
        const expected = normalise(tc.expected_match!.slug);
        expect(result, `case ${tc.id}: "${tc.input_slug}"`).toBe(expected);
      }
    });
  });

  describe("trailing slash normalisation", () => {
    const cases = filterByTransform(allCases, "trailing_slash");

    it(`handles ${cases.length} trailing slash cases`, () => {
      for (const tc of cases) {
        const result = normalise(tc.input_slug);
        const expected = normalise(tc.expected_match!.slug);
        expect(result, `case ${tc.id}: "${tc.input_slug}"`).toBe(expected);
      }
    });
  });

  describe("edge cases", () => {
    it("returns empty string for empty input", () => {
      expect(normalise("")).toBe("");
    });

    it("returns empty string for whitespace-only input", () => {
      expect(normalise("   ")).toBe("");
    });

    it("returns empty string for slashes only", () => {
      expect(normalise("///")).toBe("");
    });

    it("handles unicode slugs", () => {
      const result = normalise("café-résumé");
      expect(result).toBe("café-résumé");
    });

    it("collapses multiple hyphens", () => {
      expect(normalise("foo---bar--baz")).toBe("foo-bar-baz");
    });

    it("strips multiple extension types", () => {
      expect(normalise("page.html")).toBe("page");
      expect(normalise("page.php")).toBe("page");
      expect(normalise("page.aspx")).toBe("page");
    });
  });
});
