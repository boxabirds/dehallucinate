import { STRIPPABLE_EXTENSIONS, STOP_WORDS } from './constants.js';

/** Regex matching date path prefixes: /YYYY/MM/DD/ or /YYYY/MM/ */
const DATE_PREFIX_RE = /^\d{4}\/\d{2}(\/\d{2})?\//;

/**
 * Normalise a URL slug to a canonical, comparable form.
 *
 * Steps: decode, strip slashes/whitespace, strip file extensions,
 * lowercase, unify separators, strip date prefixes, collapse hyphens.
 */
export function normalise(slug: string): string {
  let s = decodeURIComponent(slug);

  // Strip leading/trailing slashes and whitespace
  s = s.replace(/^[\s/]+|[\s/]+$/g, '');

  // Strip known file extensions
  for (const ext of STRIPPABLE_EXTENSIONS) {
    if (s.toLowerCase().endsWith(ext)) {
      s = s.slice(0, -ext.length);
      break; // only strip one extension
    }
  }

  s = s.toLowerCase();

  // Replace underscores, dots, and spaces with hyphens
  s = s.replace(/[_.\s]/g, '-');

  // Strip date path prefixes (YYYY/MM/DD/ or YYYY/MM/)
  s = s.replace(DATE_PREFIX_RE, '');

  // Collapse consecutive hyphens
  s = s.replace(/-{2,}/g, '-');

  // Strip leading/trailing hyphens
  s = s.replace(/^-+|-+$/g, '');

  return s;
}

/**
 * Tokenise a slug into sorted, unique, meaningful words.
 *
 * Normalises first, splits on hyphens, removes stop words and empties.
 */
export function tokenise(slug: string): string[] {
  const normalised = normalise(slug);
  const parts = normalised.split('-');

  const tokens = parts.filter(
    (token) => token.length > 0 && !STOP_WORDS.has(token),
  );

  // Sorted unique tokens
  return [...new Set(tokens)].sort();
}
