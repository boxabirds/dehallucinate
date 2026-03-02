// ---------------------------------------------------------------------------
// Detection markers — file names that identify a framework
// ---------------------------------------------------------------------------

/** Cloudflare Workers config file */
export const WRANGLER_CONFIG = "wrangler.toml";

/** Next.js config file variants */
export const NEXT_CONFIG_VARIANTS = [
  "next.config.js",
  "next.config.ts",
  "next.config.mjs",
] as const;

/** PHP artisan CLI — indicates a Laravel project */
export const LARAVEL_ARTISAN = "artisan";

/** Go module file */
export const GO_MOD = "go.mod";

/** Rust cargo manifest */
export const CARGO_TOML = "Cargo.toml";

/** Python project manifest */
export const PYPROJECT_TOML = "pyproject.toml";

/** Python legacy requirements file */
export const REQUIREMENTS_TXT = "requirements.txt";

/** PHP Composer manifest */
export const COMPOSER_JSON = "composer.json";

/** Node package manifest */
export const PACKAGE_JSON = "package.json";

// ---------------------------------------------------------------------------
// Dependency markers — strings to search for inside manifests
// ---------------------------------------------------------------------------

/** Express dependency marker in package.json */
export const EXPRESS_DEP = "express";

/** Axum dependency marker in Cargo.toml */
export const AXUM_DEP = "axum";

// ---------------------------------------------------------------------------
// Supported languages
// ---------------------------------------------------------------------------

export type Language = "typescript" | "python" | "go" | "rust" | "php";

// ---------------------------------------------------------------------------
// Framework identifiers
// ---------------------------------------------------------------------------

export const FRAMEWORK_CLOUDFLARE = "cloudflare" as const;
export const FRAMEWORK_NEXTJS = "nextjs" as const;
export const FRAMEWORK_EXPRESS = "express" as const;
export const FRAMEWORK_LARAVEL = "laravel" as const;
export const FRAMEWORK_AXUM = "axum" as const;
export const FRAMEWORK_GO_STDLIB = "go-stdlib" as const;
export const FRAMEWORK_FASTAPI = "fastapi" as const;

export type Framework =
  | typeof FRAMEWORK_CLOUDFLARE
  | typeof FRAMEWORK_NEXTJS
  | typeof FRAMEWORK_EXPRESS
  | typeof FRAMEWORK_LARAVEL
  | typeof FRAMEWORK_AXUM
  | typeof FRAMEWORK_GO_STDLIB
  | typeof FRAMEWORK_FASTAPI;

// ---------------------------------------------------------------------------
// Package manager identifiers
// ---------------------------------------------------------------------------

export const PM_NPM = "npm" as const;
export const PM_PIP = "pip" as const;
export const PM_GO = "go" as const;
export const PM_CARGO = "cargo" as const;
export const PM_COMPOSER = "composer" as const;

export type PackageManager =
  | typeof PM_NPM
  | typeof PM_PIP
  | typeof PM_GO
  | typeof PM_CARGO
  | typeof PM_COMPOSER;

// ---------------------------------------------------------------------------
// Install commands — what the user needs to run after scaffolding
// ---------------------------------------------------------------------------

export const INSTALL_COMMANDS: Record<Framework, string> = {
  [FRAMEWORK_CLOUDFLARE]: "npm install @dehallucinate/typescript",
  [FRAMEWORK_NEXTJS]: "npm install @dehallucinate/typescript",
  [FRAMEWORK_EXPRESS]: "npm install @dehallucinate/typescript",
  [FRAMEWORK_FASTAPI]: "pip install dehallucinate",
  [FRAMEWORK_GO_STDLIB]: "go get github.com/dehallucinate/dehallucinate-go",
  [FRAMEWORK_AXUM]: "cargo add dehallucinate",
  [FRAMEWORK_LARAVEL]: "composer require dehallucinate/dehallucinate",
};

// ---------------------------------------------------------------------------
// Adapter template file names (relative to templates/)
// ---------------------------------------------------------------------------

export const TEMPLATE_FILES: Record<Framework, string> = {
  [FRAMEWORK_CLOUDFLARE]: "cloudflare-worker.ts",
  [FRAMEWORK_NEXTJS]: "nextjs-middleware.ts",
  [FRAMEWORK_EXPRESS]: "express-middleware.ts",
  [FRAMEWORK_FASTAPI]: "fastapi-middleware.py",
  [FRAMEWORK_GO_STDLIB]: "go-handler.go",
  [FRAMEWORK_AXUM]: "axum-handler.rs",
  [FRAMEWORK_LARAVEL]: "laravel-middleware.php",
};

// ---------------------------------------------------------------------------
// Scaffold output file names — where the adapter lands in the user's project
// ---------------------------------------------------------------------------

export const OUTPUT_FILES: Record<Framework, string> = {
  [FRAMEWORK_CLOUDFLARE]: "src/dehallucinate-worker.ts",
  [FRAMEWORK_NEXTJS]: "middleware.ts",
  [FRAMEWORK_EXPRESS]: "src/dehallucinate-middleware.ts",
  [FRAMEWORK_FASTAPI]: "dehallucinate_middleware.py",
  [FRAMEWORK_GO_STDLIB]: "dehallucinate_handler.go",
  [FRAMEWORK_AXUM]: "src/dehallucinate_handler.rs",
  [FRAMEWORK_LARAVEL]: "app/Http/Middleware/DehallucinateMiddleware.php",
};

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

/** Name of the generated config file */
export const CONFIG_FILE_NAME = "dehallucinate.config.json";

/** Placeholder token replaced with the user's base URL */
export const BASE_URL_PLACEHOLDER = "{{BASE_URL}}";

/** Environment variable name for the Gemini API key */
export const GEMINI_API_KEY_ENV = "GEMINI_API_KEY";

/** File to append the API key hint to */
export const ENV_EXAMPLE_FILE = ".env.example";

// ---------------------------------------------------------------------------
// Default LLM config values (mirrors @dehallucinate/typescript constants)
// ---------------------------------------------------------------------------

export const DEFAULT_PROVIDER = "gemini";
export const DEFAULT_MODEL = "gemini-2.5-flash-lite";
export const DEFAULT_MAX_TOKENS = 300;
export const DEFAULT_TEMPERATURE = 0.1;
export const DEFAULT_REDIRECT_THRESHOLD = 0.85;

// ---------------------------------------------------------------------------
// Human-readable framework labels (for the select prompt)
// ---------------------------------------------------------------------------

export const FRAMEWORK_LABELS: Record<Framework, string> = {
  [FRAMEWORK_CLOUDFLARE]: "Cloudflare Workers (TypeScript)",
  [FRAMEWORK_NEXTJS]: "Next.js (TypeScript)",
  [FRAMEWORK_EXPRESS]: "Express (TypeScript)",
  [FRAMEWORK_FASTAPI]: "FastAPI (Python)",
  [FRAMEWORK_GO_STDLIB]: "Go net/http (stdlib)",
  [FRAMEWORK_AXUM]: "Axum (Rust)",
  [FRAMEWORK_LARAVEL]: "Laravel (PHP)",
};
