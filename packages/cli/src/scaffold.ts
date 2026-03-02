import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import * as p from "@clack/prompts";

import type { DetectedProject } from "./detect.js";
import {
  BASE_URL_PLACEHOLDER,
  CONFIG_FILE_NAME,
  DEFAULT_MAX_TOKENS,
  DEFAULT_MODEL,
  DEFAULT_PROVIDER,
  DEFAULT_REDIRECT_THRESHOLD,
  DEFAULT_TEMPERATURE,
  ENV_EXAMPLE_FILE,
  GEMINI_API_KEY_ENV,
  INSTALL_COMMANDS,
  OUTPUT_FILES,
  TEMPLATE_FILES,
  type Framework,
} from "./constants.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ScaffoldOptions {
  baseUrl: string;
  cwd: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Resolve a template file path (works in both dev and built contexts). */
function resolveTemplate(templateName: string): string {
  // In built mode: dist/index.js -> dist/../templates/
  // In dev mode:   src/index.ts  -> src/../templates/
  return path.resolve(__dirname, "..", "templates", templateName);
}

function buildConfig(baseUrl: string): string {
  const config = {
    llm: {
      provider: DEFAULT_PROVIDER,
      model: DEFAULT_MODEL,
      api_key_env: GEMINI_API_KEY_ENV,
      max_tokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    thresholds: {
      redirect: DEFAULT_REDIRECT_THRESHOLD,
      log_unmatched: true,
    },
    base_url: baseUrl,
  };
  return JSON.stringify(config, null, 2) + "\n";
}

/** Write a file if the target does not already exist. Warns and skips on conflict. */
function writeIfNotExists(targetPath: string, contents: string): boolean {
  if (fs.existsSync(targetPath)) {
    p.log.warn(`Skipped (already exists): ${path.relative(process.cwd(), targetPath)}`);
    return false;
  }

  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(targetPath, contents, "utf-8");
  return true;
}

/** Append the GEMINI_API_KEY hint to .env.example if the file exists. */
function appendEnvExample(cwd: string): void {
  const envExamplePath = path.join(cwd, ENV_EXAMPLE_FILE);
  if (!fs.existsSync(envExamplePath)) return;

  const contents = fs.readFileSync(envExamplePath, "utf-8");
  const keyLine = `${GEMINI_API_KEY_ENV}=`;

  if (contents.includes(keyLine)) return;

  const newline = contents.endsWith("\n") ? "" : "\n";
  fs.appendFileSync(
    envExamplePath,
    `${newline}${keyLine}your-gemini-api-key-here\n`,
    "utf-8",
  );
  p.log.info(`Appended ${GEMINI_API_KEY_ENV} to ${ENV_EXAMPLE_FILE}`);
}

// ---------------------------------------------------------------------------
// Main scaffold
// ---------------------------------------------------------------------------

export function scaffold(
  project: DetectedProject,
  options: ScaffoldOptions,
): void {
  const { baseUrl, cwd } = options;
  const framework: Framework = project.framework;

  const spin = p.spinner();

  // 1. Write config file
  spin.start("Writing config file");
  const configPath = path.join(cwd, CONFIG_FILE_NAME);
  const configWritten = writeIfNotExists(configPath, buildConfig(baseUrl));
  spin.stop(
    configWritten
      ? `Created ${CONFIG_FILE_NAME}`
      : `Skipped ${CONFIG_FILE_NAME} (already exists)`,
  );

  // 2. Write adapter template
  spin.start("Writing adapter file");
  const templateFile = TEMPLATE_FILES[framework];
  const templatePath = resolveTemplate(templateFile);

  if (!fs.existsSync(templatePath)) {
    spin.stop(`Template not found: ${templateFile}`);
    p.log.error(
      `Missing template file: ${templatePath}. This is a bug in the CLI.`,
    );
    return;
  }

  const templateContents = fs.readFileSync(templatePath, "utf-8");
  const renderedContents = templateContents.replaceAll(
    BASE_URL_PLACEHOLDER,
    baseUrl,
  );

  const outputFile = OUTPUT_FILES[framework];
  const outputPath = path.join(cwd, outputFile);
  const adapterWritten = writeIfNotExists(outputPath, renderedContents);
  spin.stop(
    adapterWritten
      ? `Created ${outputFile}`
      : `Skipped ${outputFile} (already exists)`,
  );

  // 3. Append to .env.example
  appendEnvExample(cwd);

  // 4. Print install command
  const installCmd = INSTALL_COMMANDS[framework];
  p.log.step(`Install the package:\n  ${installCmd}`);
}
