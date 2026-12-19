import { readFileSync } from "node:fs";
import path from "node:path";

function loadEnvFile(file: string) {
  try {
    const raw = readFileSync(path.resolve(process.cwd(), file), "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq);
      const value = trimmed.slice(eq + 1);
      if (!process.env[key]) process.env[key] = value;
    }
  } catch {
    // local env file is optional for unit tests
  }
}

loadEnvFile(".env.local");
