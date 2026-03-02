"""Slug normalisation and tokenisation."""

import re
from urllib.parse import unquote

from .constants import STOP_WORDS, STRIPPABLE_EXTENSIONS

# Regex to match date path prefixes: /YYYY/MM/DD/ or /YYYY/MM/
_DATE_PREFIX_RE = re.compile(r"^(?:\d{4}/\d{2}/\d{2}/|\d{4}/\d{2}/)")

# Regex to collapse non-alphanumeric runs into single hyphens
_SEPARATOR_RE = re.compile(r"[_.\s/]+")

# Regex to collapse consecutive hyphens
_MULTI_HYPHEN_RE = re.compile(r"-{2,}")


def normalise(slug: str) -> str:
    """Normalise a URL slug for comparison.

    Decodes URI components, strips extensions, lowercases,
    standardises separators, and removes date prefixes.
    """
    if not slug:
        return ""

    # Decode URI components
    result = unquote(slug)

    # Strip leading/trailing slashes and whitespace
    result = result.strip().strip("/").strip()

    # Strip file extensions
    for ext in STRIPPABLE_EXTENSIONS:
        if result.lower().endswith(ext):
            result = result[: -len(ext)]
            break

    # Lowercase
    result = result.lower()

    # Strip date path prefixes
    result = _DATE_PREFIX_RE.sub("", result)

    # Replace underscores, dots, slashes, spaces with hyphens
    result = _SEPARATOR_RE.sub("-", result)

    # Collapse consecutive hyphens
    result = _MULTI_HYPHEN_RE.sub("-", result)

    # Strip leading/trailing hyphens
    result = result.strip("-")

    return result


def tokenise(slug: str) -> list[str]:
    """Tokenise a slug into sorted unique words, excluding stop words."""
    normalised = normalise(slug)
    if not normalised:
        return []

    tokens = normalised.split("-")
    unique = sorted({t for t in tokens if t and t not in STOP_WORDS})
    return unique
