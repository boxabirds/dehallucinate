# 404 Recovery

**Turn hallucinated URLs into redirects. One thing, done well.**

AI-generated articles across the web link to URLs that *should* exist on your site but don't. This system catches those 404s, uses an LLM to find the best matching real page, and issues a 301 redirect. Hallucinated backlinks become real backlinks.

Unmatched slugs get logged as content opportunities — they're free market research telling you what topics AI thinks you should cover.

## How it works

```
Incoming 404
  │
  ├─ Normalise slug (strip extensions, lowercase, clean separators)
  │
  ├─ Exact match against sitemap? → 301 redirect (instant, no API call)
  │
  ├─ LLM semantic match ≥ 0.85? → 301 redirect
  │
  ├─ Below threshold? → Standard 404 + log slug to webhook
  │
  └─ API down? → Word-overlap fallback (discounted confidence)
```

## Architecture

```
shared/                     ← Language-agnostic
  config.example.json       ← Config schema
  sitemap.example.json      ← Sitemap format
  prompt.json               ← The LLM prompt (the brain)

typescript/                 ← Node.js / Edge
  src/core/                 ← Pure logic, no framework deps
  src/adapters/             ← Express, Next.js, Cloudflare Worker

python/                     ← Python 3.11+
  recovery404/core/         ← Pure logic
  recovery404/adapters/     ← FastAPI / Starlette

rust/                       ← Rust
  src/core/                 ← Pure logic
  src/adapters/             ← Axum

golang/                     ← Go 1.22+
  core/                     ← Pure logic
  adapters/                 ← net/http stdlib

php/                        ← PHP 8.2+
  src/Core/                 ← Pure logic
  src/Adapters/             ← Laravel
```

## Separation of concerns

| Layer | What | Where |
|---|---|---|
| **Data** | Your sitemap entries | `shared/sitemap.example.json` — load from CMS/DB in production |
| **Config** | Thresholds, API keys, model | `shared/config.example.json` — env vars in production |
| **Prompt** | The LLM instruction | `shared/prompt.json` — identical across all languages |
| **Logic** | Normalise → match → decide | `*/core/` — pure functions, zero framework deps |
| **Transport** | HTTP in/out | `*/adapters/` — thin wrappers per framework |

## Quick start

### TypeScript (Express)

```typescript
import { recovery404 } from "./src/adapters/express";
import sitemap from "../shared/sitemap.example.json";

app.use(recovery404(
  sitemap.map(e => ({ slug: e.slug, title: e.title, url: e.url })),
  {
    llm: { provider: "gemini", model: "gemini-2.0-flash-lite", api_key: process.env.GEMINI_API_KEY!, max_tokens: 300, temperature: 0.1 },
    thresholds: { redirect: 0.85, log_unmatched: true },
    base_url: "https://yourblog.com",
  }
));
```

### TypeScript (Cloudflare Worker)

Deploy the worker in front of any origin — zero changes to your existing stack.

### TypeScript (Next.js)

Copy `createRecoveryMiddleware` into your `middleware.ts`. Redirects happen at the edge.

### Python (FastAPI)

```python
from recovery404 import Config, LLMConfig, SitemapEntry
from recovery404.adapters.fastapi import create_recovery_handler

sitemap = [SitemapEntry(slug="...", title="...", url="..."), ...]
config = Config(llm=LLMConfig(api_key=os.environ["GEMINI_API_KEY"]))

app.add_exception_handler(404, create_recovery_handler(sitemap, config))
```

### Rust (Axum)

```rust
use recovery404::{Config, SitemapEntry};
use recovery404::adapters::axum::recovery_fallback;

let app = Router::new()
    .route("/", get(index))
    .fallback(recovery_fallback(sitemap, config));
```

### Go (net/http)

```go
import "github.com/yourusername/recovery404/adapters"

http.Handle("/", adapters.Recovery404Handler(sitemap, config, yourMux))
```

### PHP (Laravel)

Register `Recovery404Middleware` and bind your sitemap + config in a service provider. It intercepts 404 responses and redirects when confident.

## Default LLM

All implementations default to **Gemini Flash Lite** (`gemini-2.0-flash-lite`) via the Gemini API. It's fast, cheap, and more than capable for slug matching. Change the model in config to use any Gemini model.

## The webhook

When a slug doesn't match, it fires a POST to your `webhook_url`:

```json
{
  "event": "unmatched_404",
  "slug": "content-decay",
  "confidence": 0.42,
  "reasoning": "Partial semantic overlap with content-strategy but not confident enough"
}
```

Pipe this into Slack, a spreadsheet, your CMS backlog — these are content ideas that AI models think your site should have.

## Production notes

- **Cache redirect decisions** — the LLM call is the bottleneck. Cache slug→URL mappings in Redis/KV/memory.
- **Load sitemap from your CMS** — don't hardcode. Refresh on deploy or on a schedule.
- **Tune the threshold** — 0.85 is conservative. Drop to 0.75 if you're getting too many misses on obvious matches. Go higher if you're seeing false positive redirects.
- **Monitor the webhook** — the unmatched slugs ranked by frequency = your content roadmap.
- **The fallback matcher is your safety net** — if Gemini is down, word-overlap still catches obvious matches like `/link-building` → `/link-building-guide`.
