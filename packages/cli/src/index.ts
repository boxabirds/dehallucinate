#!/usr/bin/env node

import * as p from "@clack/prompts";

import {
  FRAMEWORK_AXUM,
  FRAMEWORK_CLOUDFLARE,
  FRAMEWORK_EXPRESS,
  FRAMEWORK_FASTAPI,
  FRAMEWORK_GO_STDLIB,
  FRAMEWORK_LABELS,
  FRAMEWORK_LARAVEL,
  FRAMEWORK_NEXTJS,
  type Framework,
} from "./constants.js";
import { detectProject, type DetectedProject } from "./detect.js";
import { scaffold } from "./scaffold.js";

// ---------------------------------------------------------------------------
// Arg parsing
// ---------------------------------------------------------------------------

interface CliArgs {
  yes: boolean;
  type: Framework | undefined;
  url: string | undefined;
}

const ALL_FRAMEWORKS: Framework[] = [
  FRAMEWORK_NEXTJS,
  FRAMEWORK_EXPRESS,
  FRAMEWORK_CLOUDFLARE,
  FRAMEWORK_FASTAPI,
  FRAMEWORK_GO_STDLIB,
  FRAMEWORK_AXUM,
  FRAMEWORK_LARAVEL,
];

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { yes: false, type: undefined, url: undefined };
  const raw = argv.slice(2); // strip node + script

  for (let i = 0; i < raw.length; i++) {
    const arg = raw[i];
    if (arg === "--yes" || arg === "-y") {
      args.yes = true;
    } else if (arg === "--type" || arg === "-t") {
      const next = raw[++i];
      if (next && ALL_FRAMEWORKS.includes(next as Framework)) {
        args.type = next as Framework;
      } else {
        p.log.error(
          `Unknown framework: ${next}. Supported: ${ALL_FRAMEWORKS.join(", ")}`,
        );
        process.exit(1);
      }
    } else if (arg === "--url" || arg === "-u") {
      args.url = raw[++i];
    }
  }

  return args;
}

// ---------------------------------------------------------------------------
// Framework -> DetectedProject for manual selection / --type override
// ---------------------------------------------------------------------------

const FRAMEWORK_TO_PROJECT: Record<Framework, DetectedProject> = {
  [FRAMEWORK_CLOUDFLARE]: { language: "typescript", framework: FRAMEWORK_CLOUDFLARE, packageManager: "npm" },
  [FRAMEWORK_NEXTJS]: { language: "typescript", framework: FRAMEWORK_NEXTJS, packageManager: "npm" },
  [FRAMEWORK_EXPRESS]: { language: "typescript", framework: FRAMEWORK_EXPRESS, packageManager: "npm" },
  [FRAMEWORK_FASTAPI]: { language: "python", framework: FRAMEWORK_FASTAPI, packageManager: "pip" },
  [FRAMEWORK_GO_STDLIB]: { language: "go", framework: FRAMEWORK_GO_STDLIB, packageManager: "go" },
  [FRAMEWORK_AXUM]: { language: "rust", framework: FRAMEWORK_AXUM, packageManager: "cargo" },
  [FRAMEWORK_LARAVEL]: { language: "php", framework: FRAMEWORK_LARAVEL, packageManager: "composer" },
};

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const args = parseArgs(process.argv);
  const cwd = process.cwd();

  p.intro("dehallucinate");

  // 1. Determine project
  let project: DetectedProject | null = null;

  if (args.type) {
    project = FRAMEWORK_TO_PROJECT[args.type];
    p.log.info(`Using framework: ${FRAMEWORK_LABELS[args.type]}`);
  } else {
    const detected = detectProject(cwd);

    if (detected) {
      p.log.info(`Detected: ${FRAMEWORK_LABELS[detected.framework]}`);

      if (!args.yes) {
        const confirmed = await p.confirm({
          message: `Set up dehallucinate for ${FRAMEWORK_LABELS[detected.framework]}?`,
        });

        if (p.isCancel(confirmed)) {
          p.cancel("Setup cancelled.");
          process.exit(0);
        }

        if (confirmed) {
          project = detected;
        }
        // If not confirmed, fall through to manual selection
      } else {
        project = detected;
      }
    }

    // Manual selection when detection failed or user rejected auto-detect
    if (!project) {
      if (args.yes) {
        p.log.error(
          "Could not auto-detect project type. Use --type to specify.",
        );
        process.exit(1);
      }

      const selected = await p.select({
        message: "Select your framework:",
        options: ALL_FRAMEWORKS.map((fw) => ({
          value: fw,
          label: FRAMEWORK_LABELS[fw],
        })),
      });

      if (p.isCancel(selected)) {
        p.cancel("Setup cancelled.");
        process.exit(0);
      }

      project = FRAMEWORK_TO_PROJECT[selected as Framework];
    }
  }

  // 2. Get base URL
  let baseUrl = args.url;

  if (!baseUrl) {
    if (args.yes) {
      p.log.error("Base URL is required in non-interactive mode. Use --url.");
      process.exit(1);
    }

    const urlInput = await p.text({
      message: "What is your site's base URL?",
      placeholder: "https://example.com",
      validate: (value) => {
        if (!value) return "Base URL is required.";
        try {
          new URL(value);
        } catch {
          return "Please enter a valid URL (e.g. https://example.com).";
        }
      },
    });

    if (p.isCancel(urlInput)) {
      p.cancel("Setup cancelled.");
      process.exit(0);
    }

    baseUrl = urlInput as string;
  }

  // 3. Scaffold
  scaffold(project, { baseUrl, cwd });

  // 4. Next steps
  p.note(
    [
      "1. Add your GEMINI_API_KEY to your environment",
      "2. Import the generated adapter into your app",
      "3. Deploy and test with a 404 URL",
      "",
      "Docs: https://github.com/dehallucinate/dehallucinate",
    ].join("\n"),
    "Next steps",
  );

  p.outro("You're all set!");
}

main().catch((err) => {
  p.log.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
