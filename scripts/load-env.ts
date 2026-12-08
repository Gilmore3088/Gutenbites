import { existsSync, readFileSync } from "fs";

const ENV_FILE = ".env.local";

/**
 * Loads .env.local when it exists (local runs). On the GitHub Actions worker
 * there is no file: the values arrive as secrets and variables instead.
 */
export function loadLocalEnv(): void {
  if (!existsSync(ENV_FILE)) return;
  for (const line of readFileSync(ENV_FILE, "utf-8").split("\n")) {
    if (line.trim().startsWith("#") || !line.includes("=")) continue;
    const eqIndex = line.indexOf("=");
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    if (key && !process.env[key]) process.env[key] = value;
  }
}
