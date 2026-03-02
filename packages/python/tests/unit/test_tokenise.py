"""Unit tests for tokenise()."""

from dehallucinate.core.constants import STOP_WORDS
from dehallucinate.core.normalise import tokenise
from tests.conftest import _load_test_cases, filter_by_transform

_all_cases = _load_test_cases()


class TestTokenise:
    def test_produces_tokens_for_normalisation_cases(self) -> None:
        """Every expected slug from normalisation fixtures should produce tokens."""
        norm_cases = (
            filter_by_transform(_all_cases, "case_variant")
            + filter_by_transform(_all_cases, "extension_variant")
            + filter_by_transform(_all_cases, "separator_variant")
        )
        for tc in norm_cases:
            if tc["expected_match"] is None:
                continue
            slug = tc["expected_match"]["slug"]
            tokens = tokenise(slug)
            assert len(tokens) > 0, (
                f'case {tc["id"]}: tokenise("{slug}") should produce tokens'
            )

    def test_excludes_stop_words(self) -> None:
        tokens = tokenise("the-guide-to-css-in-the-browser")
        for token in tokens:
            assert token not in STOP_WORDS, f'"{token}" should not be a stop word'

    def test_returns_sorted_unique_tokens(self) -> None:
        tokens = tokenise("css-guide-css-tips")
        assert tokens == sorted(set(tokens))

    def test_empty_slug_returns_empty_list(self) -> None:
        assert tokenise("") == []

    def test_stop_words_only_returns_empty_list(self) -> None:
        assert tokenise("the-and-or-is") == []

    def test_lowercases_all_tokens(self) -> None:
        tokens = tokenise("CSS-Guide-Tips")
        for token in tokens:
            assert token == token.lower()

    def test_handles_url_encoded_input(self) -> None:
        tokens = tokenise("hello%20world%2Dtest")
        assert len(tokens) > 0
        assert "hello" in tokens
        assert "world" in tokens
        assert "test" in tokens
