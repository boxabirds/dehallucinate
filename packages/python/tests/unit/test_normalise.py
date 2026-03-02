"""Unit tests for normalise()."""

import pytest

from dehallucinate.core.normalise import normalise
from tests.conftest import _load_test_cases, filter_by_transform

_all_cases = _load_test_cases()


class TestExtensionStripping:
    _cases = filter_by_transform(_all_cases, "extension_variant")

    def test_extension_variant_cases(self) -> None:
        assert len(self._cases) > 0, "Expected at least one extension_variant fixture"
        for tc in self._cases:
            result = normalise(tc["input_slug"])
            expected = normalise(tc["expected_match"]["slug"])
            assert result == expected, (
                f'case {tc["id"]}: normalise("{tc["input_slug"]}") '
                f'== "{result}", expected "{expected}"'
            )


class TestCaseNormalisation:
    _cases = filter_by_transform(_all_cases, "case_variant")

    def test_case_variant_cases(self) -> None:
        assert len(self._cases) > 0, "Expected at least one case_variant fixture"
        for tc in self._cases:
            result = normalise(tc["input_slug"])
            expected = normalise(tc["expected_match"]["slug"])
            assert result == expected, (
                f'case {tc["id"]}: normalise("{tc["input_slug"]}") '
                f'== "{result}", expected "{expected}"'
            )


class TestSeparatorNormalisation:
    _cases = filter_by_transform(_all_cases, "separator_variant")

    def test_separator_variant_cases(self) -> None:
        assert len(self._cases) > 0, "Expected at least one separator_variant fixture"
        for tc in self._cases:
            result = normalise(tc["input_slug"])
            expected = normalise(tc["expected_match"]["slug"])
            assert result == expected, (
                f'case {tc["id"]}: normalise("{tc["input_slug"]}") '
                f'== "{result}", expected "{expected}"'
            )


class TestURLEncoding:
    _cases = filter_by_transform(_all_cases, "url_encoded")

    def test_url_encoded_cases(self) -> None:
        assert len(self._cases) > 0, "Expected at least one url_encoded fixture"
        for tc in self._cases:
            result = normalise(tc["input_slug"])
            expected = normalise(tc["expected_match"]["slug"])
            assert result == expected, (
                f'case {tc["id"]}: normalise("{tc["input_slug"]}") '
                f'== "{result}", expected "{expected}"'
            )


class TestDatePrefixStripping:
    _cases = filter_by_transform(_all_cases, "date_prefix")

    def test_date_prefix_cases(self) -> None:
        assert len(self._cases) > 0, "Expected at least one date_prefix fixture"
        for tc in self._cases:
            result = normalise(tc["input_slug"])
            expected = normalise(tc["expected_match"]["slug"])
            assert result == expected, (
                f'case {tc["id"]}: normalise("{tc["input_slug"]}") '
                f'== "{result}", expected "{expected}"'
            )


class TestTrailingSlash:
    _cases = filter_by_transform(_all_cases, "trailing_slash")

    def test_trailing_slash_cases(self) -> None:
        assert len(self._cases) > 0, "Expected at least one trailing_slash fixture"
        for tc in self._cases:
            result = normalise(tc["input_slug"])
            expected = normalise(tc["expected_match"]["slug"])
            assert result == expected, (
                f'case {tc["id"]}: normalise("{tc["input_slug"]}") '
                f'== "{result}", expected "{expected}"'
            )


class TestEdgeCases:
    def test_empty_string(self) -> None:
        assert normalise("") == ""

    def test_whitespace_only(self) -> None:
        assert normalise("   ") == ""

    def test_slashes_only(self) -> None:
        assert normalise("///") == ""

    def test_unicode_slugs(self) -> None:
        result = normalise("cafe\u0301-re\u0301sume\u0301")
        assert result == "cafe\u0301-re\u0301sume\u0301"

    def test_collapses_multiple_hyphens(self) -> None:
        assert normalise("foo---bar--baz") == "foo-bar-baz"

    def test_strips_html_extension(self) -> None:
        assert normalise("page.html") == "page"

    def test_strips_php_extension(self) -> None:
        assert normalise("page.php") == "page"

    def test_strips_aspx_extension(self) -> None:
        assert normalise("page.aspx") == "page"
