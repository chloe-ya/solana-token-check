// Tiny zero-dependency .env loader.
// Reads the `.env` file next to this repo (if present) and fills in any
// variable not already set in process.env. Imported first (side effect)
// by server.mjs and the test file so `node server.mjs` and `npm test`
// pick up COINGECKO_API_KEY / COINGECKO_PLAN / SOLANA_RPC_URL without
// any extra flags. Never logs values; the key never leaves the server.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const envPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env");
try {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
} catch {
  // No .env file (fresh clone / CI): fall back to real environment
  // variables and the no-key public mode. Nothing to do.
}
