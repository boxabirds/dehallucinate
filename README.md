# dehallucinate

Turn hallucinated URLs into 301 redirects.

AI answer engines (ChatGPT, Perplexity, Gemini) link to URLs that *should* exist on your site but don't. They hallucinate slugs like `/complete-guide-to-css-animations` when your real page is `/a-complete-guide-to-css-animation`. That's a 404 that should be a redirect.

dehallucinate intercepts those 404s, matches them against your sitemap using a combination of normalisation and LLM semantic matching, and issues a 301 redirect when confident. Unmatched slugs are logged as content opportunities.

## How it works

```
incoming 404 slug
       |
       v
  [exact match?] ──yes──> 301 redirect (confidence 1.0)
       |no
       v
  [normalised match?] ──yes──> 301 redirect (confidence 1.0)
  (case, extensions, separators, date prefixes)
       |no
       v
  [Gemini LLM semantic match] ──confidence >= 0.85──> 301 redirect
       |below threshold
       v
  unmatched (log + optional webhook)
```

No fallbacks. If the LLM call fails, the error propagates — the caller decides what to do.

## Quick start

```bash
npx dehallucinate
```

Auto-detects your framework and scaffolds the integration:

| Framework | Language | What it generates |
|---|---|---|
| Next.js | TypeScript | `middleware.ts` |
| Express | TypeScript | `src/dehallucinate-middleware.ts` |
| Cloudflare Workers | TypeScript | `src/dehallucinate-worker.ts` |
| FastAPI | Python | `dehallucinate_middleware.py` |
| Go stdlib | Go | `dehallucinate_handler.go` |
| Axum | Rust | `src/dehallucinate_handler.rs` |
| Laravel | PHP | `app/Http/Middleware/DehallucinateMiddleware.php` |

Non-interactive mode:

```bash
npx dehallucinate --type nextjs --url https://yoursite.com --yes
```

## Setup

1. Get a [Gemini API key](https://aistudio.google.com/apikey)
2. Add it to your environment:
   ```
   GEMINI_API_KEY=your-key-here
   ```
3. Run `npx dehallucinate` in your project root
4. Provide your sitemap (the generated adapter loads it at startup)

## Packages

Each language is a standalone package. The CLI installs the right one for your stack.

| Language | Package | Install |
|---|---|---|
| TypeScript | `@dehallucinate/typescript` | `npm install @dehallucinate/typescript` |
| Python | `dehallucinate` | `pip install dehallucinate` |
| Go | `github.com/dehallucinate/dehallucinate-go` | `go get github.com/dehallucinate/dehallucinate-go` |
| Rust | `dehallucinate` | `cargo add dehallucinate` |
| PHP | `dehallucinate/dehallucinate` | `composer require dehallucinate/dehallucinate` |

## Usage (TypeScript)

```typescript
import { handleRecovery } from "@dehallucinate/typescript";

const sitemap = [
  { slug: "a-complete-guide-to-css-animation", title: "CSS Animation Guide", url: "https://yoursite.com/a-complete-guide-to-css-animation" },
  { slug: "responsive-web-design-guidelines", title: "Responsive Design", url: "https://yoursite.com/responsive-web-design-guidelines" },
];

const config = {
  llm: {
    provider: "gemini",
    model: "gemini-2.5-flash-lite",
    api_key: process.env.GEMINI_API_KEY,
    max_tokens: 300,
    temperature: 0.1,
  },
  thresholds: { redirect: 0.85, log_unmatched: true },
  base_url: "https://yoursite.com",
};

// In your 404 handler:
const action = await handleRecovery(slug, sitemap, config);

if (action.type === "redirect") {
  // action.url  = "https://yoursite.com/a-complete-guide-to-css-animation"
  // action.status = 301
}
```

## Usage (Python)

```python
from dehallucinate.core.handler import handle_recovery
from dehallucinate.core.types import Config, LLMConfig, SitemapEntry, Thresholds

config = Config(
    llm=LLMConfig(
        provider="gemini",
        model="gemini-2.5-flash-lite",
        api_key=os.environ["GEMINI_API_KEY"],
        max_tokens=300,
        temperature=0.1,
    ),
    thresholds=Thresholds(redirect=0.85, log_unmatched=True),
    base_url="https://yoursite.com",
)

action = await handle_recovery(slug, sitemap, config)
```

## Usage (Go)

```go
import (
    "github.com/dehallucinate/dehallucinate-go/core"
    "github.com/dehallucinate/dehallucinate-go/adapters"
)

// Wrap your existing handler:
handler := adapters.Recovery404Handler(sitemap, config, llmClient, yourMux)
http.ListenAndServe(":8080", handler)
```

## Core API

Every language exposes the same functions:

### `handleRecovery(slug, sitemap, config) -> RecoveryAction`

Top-level orchestrator. Returns `{ type: "redirect", url, status: 301 }` or `{ type: "unmatched" }`.

### `matchSlug(slug, sitemap, config) -> MatchResult`

Lower-level matcher. Returns confidence score, matched entry, match type, and reasoning. Throws on LLM errors.

### `fallbackMatch(slug, sitemap) -> MatchResult`

Opt-in word-overlap matching. No LLM call. Useful when you want cheap matching without an API key. Confidence is discounted by 0.7x.

### `normalise(slug) -> string`

Strips extensions, date prefixes, decodes URI components, normalises separators, lowercases.

### `tokenise(slug) -> string[]`

Normalises then splits on hyphens, removes stop words, deduplicates and sorts.

## Types

```typescript
interface SitemapEntry {
  slug: string;     // "responsive-web-design-guidelines"
  title: string;    // "Responsive Web Design Guidelines"
  url: string;      // "https://yoursite.com/responsive-web-design-guidelines"
}

interface MatchResult {
  confidence: number;                // 0.0 - 1.0
  matched_entry: SitemapEntry | null;
  suggested_slug: string | null;
  reasoning: string;
  match_type: "exact" | "exact_after_normalisation" | "semantic_llm" | "word_overlap_fallback" | "no_match";
}

interface RecoveryAction {
  type: "redirect" | "unmatched";
  url?: string;       // redirect target
  status?: number;    // 301
  slug?: string;
  reasoning?: string;
  match_type?: MatchType;
}
```

## Configuration

| Setting | Default | Description |
|---|---|---|
| `llm.model` | `gemini-2.5-flash-lite` | Gemini model for semantic matching |
| `llm.max_tokens` | `300` | Max tokens in LLM response |
| `llm.temperature` | `0.1` | Low for deterministic matching |
| `thresholds.redirect` | `0.85` | Minimum confidence for a 301 |
| `thresholds.log_unmatched` | `true` | Log unmatched slugs |
| `webhook_url` | `null` | POST unmatched slugs here (fire-and-forget) |

## Normalisation

Before any matching, slugs are normalised:

- URI-decoded (`%2D` -> `-`)
- Lowercased
- File extensions stripped (`.html`, `.php`, `.asp`, `.aspx`, `.htm`, `.json`, `.xml`, `.jsp`, `.cfm`)
- Date prefixes stripped (`/2024/05/slug` -> `slug`)
- Separators unified (`_` and `.` -> `-`)
- Multiple hyphens collapsed
- Leading/trailing slashes removed

This means `/2024/05/Responsive_Web_Design.html` normalises to `responsive-web-design` and matches your existing `/responsive-web-design` page as an exact-after-normalisation match — no LLM call needed.

## Webhook payload

When `webhook_url` is configured and a slug goes unmatched:

```json
{
  "event": "unmatched_404",
  "slug": "best-pizza-recipe-new-york-style",
  "confidence": 0.42,
  "reasoning": "Partial overlap with food-related content but no strong match",
  "timestamp": "2026-03-02T19:15:30.000Z"
}
```

## Architecture

```
shared/prompt.json          <-- single LLM prompt, used by all languages
fixtures/                   <-- shared test data (545 cases, 5 real sitemaps)
packages/
  cli/                      <-- npx dehallucinate (framework detection + scaffolding)
  typescript/               <-- @dehallucinate/typescript
  python/                   <-- dehallucinate (PyPI)
  go/                       <-- dehallucinate-go
  rust/                     <-- dehallucinate (crates.io)
  php/                      <-- dehallucinate/dehallucinate (Packagist)
```

Each language package has:
- **`core/`** — Pure matching logic. Zero framework deps. Same algorithm, same constants, same prompt.
- **`adapters/`** — Thin framework wrappers (Next.js middleware, FastAPI exception handler, Go http.Handler, etc.)

The LLM prompt lives in `shared/prompt.json` and is loaded at build/runtime by each language. All implementations produce identical results for the same inputs.

## Development

```bash
# Install fixtures
cd fixtures/scripts && npm install && npx tsx fetch-sitemaps.ts && npx tsx generate-test-cases.ts

# Run tests (per language)
cd packages/typescript && npm test
cd packages/python && python -m pytest tests/
cd packages/go && go test ./...
cd packages/rust && cargo test
cd packages/php && vendor/bin/phpunit

# E2E tests (requires GEMINI_API_KEY in .env at repo root)
cd packages/typescript && npm run test:e2e
cd packages/python && python -m pytest tests/e2e/
```

## License

Apache 2.0
