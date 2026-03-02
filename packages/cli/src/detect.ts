import * as fs from "node:fs";
import * as path from "node:path";

import {
  AXUM_DEP,
  CARGO_TOML,
  COMPOSER_JSON,
  EXPRESS_DEP,
  FRAMEWORK_AXUM,
  FRAMEWORK_CLOUDFLARE,
  FRAMEWORK_EXPRESS,
  FRAMEWORK_FASTAPI,
  FRAMEWORK_GO_STDLIB,
  FRAMEWORK_LARAVEL,
  FRAMEWORK_NEXTJS,
  GO_MOD,
  LARAVEL_ARTISAN,
  NEXT_CONFIG_VARIANTS,
  PACKAGE_JSON,
  PM_CARGO,
  PM_COMPOSER,
  PM_GO,
  PM_NPM,
  PM_PIP,
  PYPROJECT_TOML,
  REQUIREMENTS_TXT,
  WRANGLER_CONFIG,
  type Framework,
  type Language,
  type PackageManager,
} from "./constants.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DetectedProject {
  language: Language;
  framework: Framework;
  packageManager: PackageManager;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fileExists(cwd: string, name: string): boolean {
  return fs.existsSync(path.join(cwd, name));
}

function readFileIfExists(cwd: string, name: string): string | null {
  const filePath = path.join(cwd, name);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, "utf-8");
}

/** Check if a package.json contains a dependency (in deps or devDeps). */
function packageJsonHasDep(cwd: string, dep: string): boolean {
  const raw = readFileIfExists(cwd, PACKAGE_JSON);
  if (!raw) return false;
  try {
    const pkg = JSON.parse(raw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    return (
      dep in (pkg.dependencies ?? {}) || dep in (pkg.devDependencies ?? {})
    );
  } catch {
    return false;
  }
}

/** Check if a Cargo.toml mentions a dependency by name. */
function cargoHasDep(cwd: string, dep: string): boolean {
  const raw = readFileIfExists(cwd, CARGO_TOML);
  if (!raw) return false;
  return raw.includes(dep);
}

// ---------------------------------------------------------------------------
// Detection — ordered by specificity (most specific first)
// ---------------------------------------------------------------------------

export function detectProject(cwd: string): DetectedProject | null {
  // 1. Cloudflare Workers
  if (fileExists(cwd, WRANGLER_CONFIG)) {
    return {
      language: "typescript",
      framework: FRAMEWORK_CLOUDFLARE,
      packageManager: PM_NPM,
    };
  }

  // 2. Next.js
  if (NEXT_CONFIG_VARIANTS.some((f) => fileExists(cwd, f))) {
    return {
      language: "typescript",
      framework: FRAMEWORK_NEXTJS,
      packageManager: PM_NPM,
    };
  }

  // 3. Express (package.json with "express" dep)
  if (packageJsonHasDep(cwd, EXPRESS_DEP)) {
    return {
      language: "typescript",
      framework: FRAMEWORK_EXPRESS,
      packageManager: PM_NPM,
    };
  }

  // 4. Laravel (artisan script)
  if (fileExists(cwd, LARAVEL_ARTISAN)) {
    return {
      language: "php",
      framework: FRAMEWORK_LARAVEL,
      packageManager: PM_COMPOSER,
    };
  }

  // 5. Axum (Cargo.toml containing "axum")
  if (cargoHasDep(cwd, AXUM_DEP)) {
    return {
      language: "rust",
      framework: FRAMEWORK_AXUM,
      packageManager: PM_CARGO,
    };
  }

  // 6. Go stdlib
  if (fileExists(cwd, GO_MOD)) {
    return {
      language: "go",
      framework: FRAMEWORK_GO_STDLIB,
      packageManager: PM_GO,
    };
  }

  // 7. Python (pyproject.toml or requirements.txt)
  if (
    fileExists(cwd, PYPROJECT_TOML) ||
    fileExists(cwd, REQUIREMENTS_TXT)
  ) {
    return {
      language: "python",
      framework: FRAMEWORK_FASTAPI,
      packageManager: PM_PIP,
    };
  }

  // 8. PHP Composer (without artisan — generic PHP)
  if (fileExists(cwd, COMPOSER_JSON)) {
    return {
      language: "php",
      framework: FRAMEWORK_LARAVEL,
      packageManager: PM_COMPOSER,
    };
  }

  // 9. Generic Node project
  if (fileExists(cwd, PACKAGE_JSON)) {
    return {
      language: "typescript",
      framework: FRAMEWORK_EXPRESS,
      packageManager: PM_NPM,
    };
  }

  return null;
}
