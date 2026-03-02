"""Unit tests for fallback_match()."""

from dehallucinate.core.constants import FALLBACK_CONFIDENCE_DISCOUNT
from dehallucinate.core.matcher import fallback_match
from dehallucinate.core.types import SitemapEntry
from tests.conftest import _load_test_cases, filter_by_transform, get_sitemap

_all_cases = _load_test_cases()


class TestExtraWordCases:
    _cases = filter_by_transform(_all_cases, "extra_word")

    def test_extra_word_confidence_in_range(self) -> None:
        assert len(self._cases) > 0, "Expected at least one extra_word fixture"
        for tc in self._cases:
            sitemap = get_sitemap(tc["sitemap_source"])
            if not sitemap:
                continue

            result = fallback_match(tc["input_slug"], sitemap)
            lo, hi = tc["confidence_range"]
            assert lo <= result.confidence <= hi, (
                f'case {tc["id"]}: confidence {result.confidence} '
                f"not in [{lo}, {hi}]"
            )


class TestMissingWordCases:
    _cases = filter_by_transform(_all_cases, "missing_word")

    def test_missing_word_confidence_in_range(self) -> None:
        assert len(self._cases) > 0, "Expected at least one missing_word fixture"
        for tc in self._cases:
            sitemap = get_sitemap(tc["sitemap_source"])
            if not sitemap:
                continue

            result = fallback_match(tc["input_slug"], sitemap)
            lo, hi = tc["confidence_range"]
            assert lo <= result.confidence <= hi, (
                f'case {tc["id"]}: confidence {result.confidence} '
                f"not in [{lo}, {hi}]"
            )


class TestWordReorderCases:
    _cases = filter_by_transform(_all_cases, "word_reorder")

    def test_word_reorder_confidence_in_range(self) -> None:
        assert len(self._cases) > 0, "Expected at least one word_reorder fixture"
        for tc in self._cases:
            sitemap = get_sitemap(tc["sitemap_source"])
            if not sitemap:
                continue

            result = fallback_match(tc["input_slug"], sitemap)
            lo, hi = tc["confidence_range"]
            assert lo <= result.confidence <= hi, (
                f'case {tc["id"]}: confidence {result.confidence} '
                f"not in [{lo}, {hi}]"
            )


class TestFallbackBounds:
    def test_never_exceeds_fallback_confidence_discount(self) -> None:
        sitemap = get_sitemap("css-tricks")
        all_fallback_cases = (
            filter_by_transform(_all_cases, "extra_word")
            + filter_by_transform(_all_cases, "missing_word")
            + filter_by_transform(_all_cases, "word_reorder")
        )

        for tc in all_fallback_cases:
            if tc["sitemap_source"] != "css-tricks":
                continue
            result = fallback_match(tc["input_slug"], sitemap)
            assert result.confidence <= FALLBACK_CONFIDENCE_DISCOUNT, (
                f'case {tc["id"]}: confidence {result.confidence} '
                f"exceeds discount {FALLBACK_CONFIDENCE_DISCOUNT}"
            )

    def test_no_match_for_unrelated_slugs(self) -> None:
        sitemap = get_sitemap("css-tricks")
        result = fallback_match("quantum-computing-pizza-recipe", sitemap)
        assert result.match_type.value == "no_match"
        assert result.confidence == 0

    def test_no_match_for_empty_slug(self) -> None:
        sitemap = get_sitemap("css-tricks")
        result = fallback_match("", sitemap)
        assert result.match_type.value == "no_match"

    def test_word_overlap_fallback_when_overlap_exists(self) -> None:
        sitemap = [
            SitemapEntry(
                slug="css-grid-guide",
                title="CSS Grid Guide",
                url="/css-grid-guide",
            ),
        ]
        result = fallback_match("css-grid-tutorial", sitemap)
        assert result.match_type.value == "word_overlap_fallback"
        assert result.confidence > 0
        assert result.matched_entry is not None
        assert result.matched_entry.slug == "css-grid-guide"
