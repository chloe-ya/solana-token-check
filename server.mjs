// Solana Token Check — zero-dependency Node server.
// Serves the static frontend and proxies CoinGecko / Solana reads through
// /api/check so the API key (if set) never leaves the server.
import "./lib/env.mjs"; // loads .env (if present) before anything reads process.env
import http from "node:http";
import { readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkToken, isValidSolanaAddress } from "./lib/check.mjs";
import { dataMode } from "./lib/coingecko.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = Number(process.env.PORT || 3000);

// Simple in-memory cache: 60s per address.
const cache = new Map();
const CACHE_TTL_MS = 60_000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

async function serveStatic(req, res) {
  const urlPath = req.url.split("?")[0];
  const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const file = path.join(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { error: "Forbidden" });
  const ext = path.extname(file);
  const stream = createReadStream(file);
  stream.on("error", (err) => {
    // Missing file (e.g. browsers auto-requesting /favicon.ico) must be a
    // plain 404 — an unhandled stream error used to crash the process.
    if (!res.headersSent) {
      sendJson(res, err.code === "ENOENT" ? 404 : 500, { error: "Not found" });
    } else {
      res.destroy();
    }
  });
  stream.on("open", () => {
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    stream.pipe(res);
  });
}

async function handleCheck(req, res) {
  const url = new URL(req.url, "http://localhost");
  const address = (url.searchParams.get("address") || "").trim();
  if (!isValidSolanaAddress(address)) {
    return sendJson(res, 400, {
      error: "INVALID_ADDRESS",
      message: "Please paste a valid Solana token (mint) address — base58, 32-44 characters.",
    });
  }
  const cached = cache.get(address);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return sendJson(res, 200, { ...cached.data, cached: true });
  }
  try {
    const data = await checkToken(address);
    cache.set(address, { at: Date.now(), data });
    sendJson(res, 200, { ...data, cached: false });
  } catch (err) {
    const status = err.code === "TOKEN_NOT_FOUND" ? 404 : 502;
    sendJson(res, status, {
      error: err.code || "UPSTREAM_ERROR",
      message: err.message,
      upstream: err.upstream || undefined,
    });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = req.url.split("?")[0];
    if (urlPath === "/api/health") {
      return sendJson(res, 200, { ok: true, dataMode: dataMode().mode, time: new Date().toISOString() });
    }
    if (urlPath === "/api/check") return handleCheck(req, res);
    return serveStatic(req, res);
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: "INTERNAL_ERROR", message: String(err?.message || err) });
  }
});

server.listen(PORT, () => {
  console.log(`Solana Token Check listening on http://localhost:${PORT} (data mode: ${dataMode().mode})`);
});
