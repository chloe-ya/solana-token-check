// Orchestrates one token check: validates the address, fetches CoinGecko
// onchain data + Solana on-chain data in parallel, and computes the risk
// card. Every figure shown to the user is either a real API value or
// explicitly marked unavailable — nothing is invented.

import { getToken, getPools, getTrades, dataMode } from "./coingecko.mjs";
import { getMintInfo, getLargestAccounts } from "./solana.mjs";

const BASE58_RE = /^[1-9A-HJ-NP-Za-z]{32,44}$/;

export function isValidSolanaAddress(address) {
  return typeof address === "string" && BASE58_RE.test(address.trim());
}

function daysBetween(iso) {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms) || ms < 0) return null;
  return ms / 86400000;
}

function aggregateTrades(trades) {
  const buys = trades.filter((t) => t.kind === "buy");
  const sells = trades.filter((t) => t.kind === "sell");
  const sum = (arr) => arr.reduce((s, t) => s + (t.volumeUsd || 0), 0);
  return {
    count: trades.length,
    buys: buys.length,
    sells: sells.length,
    buyVolumeUsd: sum(buys),
    sellVolumeUsd: sum(sells),
  };
}

/**
 * Rule-based risk flags. Each flag: { id, severity: "high"|"medium"|"info",
 *   value, source }.
 * Weights: high = 2, medium = 1. Score 0-1 -> low, 2-3 -> medium, 4+ -> high.
 */
export function computeFlags(input) {
  const { token, topPool, mint, holders, tradesAgg } = input;
  const flags = [];

  // Liquidity of the largest pool.
  const liq = topPool?.reserveUsd;
  if (liq == null) {
    flags.push({ id: "liquidity_unknown", severity: "info", value: null, source: "coingecko" });
  } else if (liq < 10_000) {
    flags.push({ id: "liquidity_very_low", severity: "high", value: liq, source: "coingecko" });
  } else if (liq < 100_000) {
    flags.push({ id: "liquidity_low", severity: "medium", value: liq, source: "coingecko" });
  }

  // Pool age.
  const ageDays = daysBetween(topPool?.createdAt);
  if (ageDays == null) {
    flags.push({ id: "pool_age_unknown", severity: "info", value: null, source: "coingecko" });
  } else if (ageDays < 1) {
    flags.push({ id: "pool_new_1d", severity: "high", value: ageDays, source: "coingecko" });
  } else if (ageDays < 7) {
    flags.push({ id: "pool_new_7d", severity: "medium", value: ageDays, source: "coingecko" });
  }

  // Mint / freeze authority (Solana on-chain).
  if (mint) {
    if (mint.mintAuthorityEnabled) {
      flags.push({ id: "mint_enabled", severity: "high", value: mint.mintAuthority, source: "solana" });
    }
    if (mint.freezeAuthorityEnabled) {
      flags.push({ id: "freeze_enabled", severity: "medium", value: mint.freezeAuthority, source: "solana" });
    }
  } else {
    flags.push({ id: "authority_unknown", severity: "info", value: null, source: "solana" });
  }

  // Holder concentration (top 10 share of total supply).
  if (holders && token?.normalizedTotalSupply) {
    const top10 = holders.slice(0, 10).reduce((s, h) => s + (h.uiAmount || 0), 0);
    const share = top10 / token.normalizedTotalSupply;
    const top1 = holders[0] ? holders[0].uiAmount / token.normalizedTotalSupply : 0;
    if (share > 0.7) {
      flags.push({ id: "concentration_very_high", severity: "high", value: share, source: "solana" });
    } else if (share > 0.5) {
      flags.push({ id: "concentration_high", severity: "medium", value: share, source: "solana" });
    }
    if (top1 > 0.3) {
      flags.push({ id: "top_holder_dominant", severity: "high", value: top1, source: "solana" });
    }
  } else {
    flags.push({ id: "holders_unknown", severity: "info", value: null, source: "solana" });
  }

  // Sell pressure: 24h sells vs buys on the top pool.
  const tx = topPool?.txnsH24;
  if (tx && tx.buys != null && tx.sells != null && tx.buys + tx.sells > 0) {
    if (tx.sells > tx.buys * 1.5) {
      flags.push({ id: "sell_pressure", severity: "medium", value: { buys: tx.buys, sells: tx.sells }, source: "coingecko" });
    }
  }

  // Sharp 24h price drop.
  const chg = topPool?.priceChangeH24;
  if (chg != null && chg <= -20) {
    flags.push({ id: "price_drop_24h", severity: "medium", value: chg, source: "coingecko" });
  }

  return flags;
}

export function verdictFromFlags(flags) {
  const score = flags.reduce((s, f) => s + (f.severity === "high" ? 2 : f.severity === "medium" ? 1 : 0), 0);
  if (score >= 4) return { level: "high", score };
  if (score >= 2) return { level: "medium", score };
  return { level: "low", score };
}

/**
 * Run a full check. `deps` lets tests inject fakes; defaults hit the live APIs.
 * Returns a plain JSON object ready to send to the browser.
 */
export async function checkToken(address, deps = {}) {
  const clean = String(address || "").trim();
  if (!isValidSolanaAddress(clean)) {
    const err = new Error("Invalid Solana address: expected a base58 mint address (32-44 characters).");
    err.code = "INVALID_ADDRESS";
    throw err;
  }
  const cfg = dataMode();
  const cg = {
    getToken: deps.getToken || getToken,
    getPools: deps.getPools || getPools,
    getTrades: deps.getTrades || getTrades,
  };
  const sol = {
    getMintInfo: deps.getMintInfo || getMintInfo,
    getLargestAccounts: deps.getLargestAccounts || getLargestAccounts,
  };

  const startedAt = Date.now();
  // Sequential upstream calls with a small gap: the egress proxy / public
  // endpoints flake out on parallel bursts, and a check is allowed ~10s.
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const errors = {};
  let token = null;
  try {
    token = await cg.getToken(clean, cfg);
  } catch (e) {
    errors.token = e.message;
  }
  await pause(200);
  let pools = [];
  try {
    pools = await cg.getPools(clean, cfg);
  } catch (e) {
    errors.pools = e.message;
  }
  await pause(200);
  let mint = null;
  try {
    mint = await sol.getMintInfo(clean);
  } catch (e) {
    errors.mint = e.message;
  }
  await pause(200);
  let holders = null;
  try {
    holders = await sol.getLargestAccounts(clean);
  } catch (e) {
    errors.holders = e.message;
  }

  if (!token) {
    const err = new Error(
      errors.token?.includes("404") || errors.token?.includes("Not Found")
        ? "Token not found on CoinGecko for this address."
        : "Could not load token data from CoinGecko. Please try again in a minute."
    );
    err.code = "TOKEN_NOT_FOUND";
    err.upstream = errors;
    throw err;
  }

  const topPool = pools[0] || null;

  let trades = [];
  let tradesAgg = null;
  if (topPool) {
    try {
      trades = await cg.getTrades(topPool.address, cfg);
      tradesAgg = aggregateTrades(trades.slice(0, 50));
    } catch (e) {
      errors.trades = e.message;
    }
  }

  const flags = computeFlags({ token, topPool, mint, holders, tradesAgg });
  const verdict = verdictFromFlags(flags);

  return {
    address: clean,
    checkedAt: new Date().toISOString(),
    tookMs: Date.now() - startedAt,
    dataMode: cfg.mode,
    token,
    topPool,
    poolCount: pools.length,
    mint,
    holders: holders ? holders.slice(0, 10) : null,
    holdersTotal: holders ? holders.length : null,
    trades: trades.slice(0, 20),
    tradesAgg,
    flags,
    verdict,
    unavailable: Object.keys(errors),
    sources: [
      { name: "CoinGecko API", url: "https://www.coingecko.com/en/api", note: "token info, pools, trades" },
      { name: "Solana RPC", url: "https://docs.solana.com/", note: "mint authority, largest accounts" },
    ],
  };
}
