// CoinGecko data client.
// Two modes, same normalized output:
//   - key mode: official CoinGecko API (pro-api.coingecko.com when
//     COINGECKO_PLAN=pro, api.coingecko.com when =demo) with the API key
//     in the x-cg-pro-api-key / x-cg-demo-api-key header.
//   - no-key mode: CoinGecko's public GeckoTerminal endpoints
//     (api.geckoterminal.com/api/v2, no key required). Same JSON:API shape
//     as the CoinGecko onchain endpoints, lower rate limits.
// The key is only ever read server-side from process.env. It never
// reaches the browser.

const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const DEMO_BASE = "https://api.coingecko.com/api/v3";
const PUBLIC_BASE = "https://api.geckoterminal.com/api/v2";

export function dataMode() {
  const key = (process.env.COINGECKO_API_KEY || "").trim();
  if (!key) return { mode: "public", base: PUBLIC_BASE, key: "" };
  const plan = (process.env.COINGECKO_PLAN || "pro").trim().toLowerCase();
  if (plan === "demo") return { mode: "demo", base: DEMO_BASE, key, header: "x-cg-demo-api-key" };
  return { mode: "pro", base: PRO_BASE, key, header: "x-cg-pro-api-key" };
}

async function fetchJson(url, headers = {}, timeoutMs = 10000) {
  const allHeaders = { "User-Agent": "solana-token-check/0.1 (+https://github.com/chloe-ya)", ...headers };
  let lastErr;
  for (let attempt = 0; attempt < 5; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers: allHeaders, signal: ctrl.signal });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* non-JSON error body (often an edge/proxy block page) */ }
      if (res.ok) return json;
      const msg = json?.status?.error_message || json?.errors?.[0]?.title || `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.body = json;
      // Rate limits: honour Retry-After when present, else exponential backoff.
      if (res.status === 429 && attempt < 4) {
        const ra = Number(res.headers.get("retry-after"));
        const wait = Number.isFinite(ra) && ra > 0 ? Math.min(ra, 30) * 1000 : 1000 * 2 ** attempt;
        lastErr = err;
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      // 404 with a non-JSON body is an edge/proxy block, not "unknown token":
      // retry once after a pause. A real unknown token returns JSON 404.
      if (res.status === 404 && json === null && attempt === 0) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      if (res.status >= 500 && attempt < 2) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
        continue;
      }
      throw err;
    } catch (e) {
      // Network-level failures (proxy hiccups, resets) and timeouts: retry.
      if ((e.name === "AbortError" || e instanceof TypeError) && attempt < 4) {
        lastErr = e;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
        continue;
      }
      throw e;
    } finally {
      clearTimeout(t);
    }
  }
  throw lastErr;
}

function headersFor(cfg) {
  if (!cfg.key) return { Accept: "application/json" };
  return { Accept: "application/json", [cfg.header]: cfg.key };
}

// CoinGecko API paths carry an /onchain segment; GeckoTerminal's public
// API does not (same resource shape, different prefix).
function onchainPrefix(cfg) {
  return cfg.mode === "public" ? "" : "/onchain";
}

// Keyed-mode resilience: a 401/403 from the official CoinGecko API means
// the key is missing, invalid, or not yet active for this plan — the check
// should not die on that. Fall back once to the no-key public endpoints
// and keep going; the caller reports the mode actually used. The cfg
// object is mutated in place (mode/base/key) so later calls in the same
// check skip the failing keyed host instead of paying a 403 each time.
async function withKeyFallback(fn, cfg) {
  try {
    return await fn(cfg);
  } catch (e) {
    if (cfg.key && (e.status === 401 || e.status === 403)) {
      cfg.fallback = true;
      cfg.mode = "public";
      cfg.base = PUBLIC_BASE;
      cfg.key = "";
      delete cfg.header;
      return await fn(cfg);
    }
    throw e;
  }
}

/** Token info for a Solana mint address. Returns normalized attributes or null when not found. */
export async function getToken(address, cfg = dataMode()) {
  return withKeyFallback(async (c) => {
    const url = `${c.base}${onchainPrefix(c)}/networks/solana/tokens/${address}`;
    const json = await fetchJson(url, headersFor(c));
    return normalizeToken(json);
  }, cfg);
}

function normalizeToken(json) {
  const a = json?.data?.attributes;
  if (!a) return null;
  return {
    address: a.address,
    name: a.name,
    symbol: a.symbol,
    decimals: a.decimals,
    imageUrl: a.image_url || null,
    coingeckoCoinId: a.coingecko_coin_id || null,
    priceUsd: a.price_usd ? Number(a.price_usd) : null,
    fdvUsd: a.fdv_usd ? Number(a.fdv_usd) : null,
    marketCapUsd: a.market_cap_usd ? Number(a.market_cap_usd) : null,
    totalSupply: a.total_supply ? Number(a.total_supply) : null,
    normalizedTotalSupply: a.normalized_total_supply ? Number(a.normalized_total_supply) : null,
    totalReserveUsd: a.total_reserve_in_usd ? Number(a.total_reserve_in_usd) : null,
    volumeH24Usd: a.volume_usd?.h24 ? Number(a.volume_usd.h24) : null,
    topPools: (json.data.relationships?.top_pools?.data || []).map((p) => String(p.id).replace(/^solana_/, "")),
  };
}

/** Top pools for a token, largest reserve first. */
export async function getPools(address, cfg = dataMode()) {
  return withKeyFallback(async (c) => {
    const url = `${c.base}${onchainPrefix(c)}/networks/solana/tokens/${address}/pools?page=1`;
    const json = await fetchJson(url, headersFor(c));
    return normalizePools(json);
  }, cfg);
}

function normalizePools(json) {
  return (json?.data || []).map((p) => {
    const a = p.attributes;
    return {
      address: a.address,
      name: a.name,
      reserveUsd: a.reserve_in_usd ? Number(a.reserve_in_usd) : null,
      createdAt: a.pool_created_at || null,
      priceUsd: a.base_token_price_usd ? Number(a.base_token_price_usd) : null,
      fdvUsd: a.fdv_usd ? Number(a.fdv_usd) : null,
      marketCapUsd: a.market_cap_usd ? Number(a.market_cap_usd) : null,
      volumeH24Usd: a.volume_usd?.h24 ? Number(a.volume_usd.h24) : null,
      priceChangeH24: a.price_change_percentage?.h24 ? Number(a.price_change_percentage.h24) : null,
      txnsH24: a.transactions?.h24
        ? { buys: a.transactions.h24.buys ?? null, sells: a.transactions.h24.sells ?? null }
        : null,
    };
  });
}

/** Recent trades for a pool (most recent first). */
export async function getTrades(poolAddress, cfg = dataMode()) {
  return withKeyFallback(async (c) => {
    const url = `${c.base}${onchainPrefix(c)}/networks/solana/pools/${poolAddress}/trades`;
    const json = await fetchJson(url, headersFor(c));
    return normalizeTrades(json);
  }, cfg);
}

function normalizeTrades(json) {
  return (json?.data || []).map((t) => {
    const a = t.attributes;
    // price_from_in_usd is the "from" token's price: for a sell the from
    // token IS the checked token; for a buy it is the quote token (e.g. SOL),
    // so buys must use price_to_in_usd instead.
    const priceUsd =
      a.kind === "buy"
        ? a.price_to_in_usd
          ? Number(a.price_to_in_usd)
          : null
        : a.price_from_in_usd
          ? Number(a.price_from_in_usd)
          : null;
    return {
      kind: a.kind, // "buy" | "sell"
      priceUsd,
      volumeUsd: a.volume_in_usd ? Number(a.volume_in_usd) : null,
      timestamp: a.block_timestamp || null,
      txHash: a.tx_hash || null,
    };
  });
}
