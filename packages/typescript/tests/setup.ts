/**
 * Vitest global setup: load .env from the repository root so that
 * GEMINI_API_KEY (and any future secrets) are available to e2e tests.
 */
import { config } from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const REPO_ROOT_ENV = resolve(__dirname, "../../..", ".env");

config({ path: REPO_ROOT_ENV });
