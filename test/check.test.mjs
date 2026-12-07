import "../lib/env.mjs"; // loads .env (if present) so LIVE tests use the key when set
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { base58Encode, parseMintAccount } from "../lib/solana.mjs";
import { isValidSolanaAddress, computeFlags, verdictFromFlags } from "../lib/check.mjs";
import { checkToken } from "../lib/check.mjs";
import { getToken } from "../lib/coingecko.mjs";

describe("coingecko URL paths", () => {
  it("public (GeckoTerminal) mode omits /onchain; pro mode keeps it", async () => {
    const seen = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      seen.push(String(url));
      return new Response(
        JSON.stringify({ data: { attributes: { address: "x", name: "T", symbol: "T" } } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    try {
      await getToken("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", {
        mode: "public", base: "https://api.geckoterminal.com/api/v2", key: "",
      });
      await getToken("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", {
        mode: "pro", base: "https://pro-api.coingecko.com/api/v3", key: "k", header: "x-cg-pro-api-key",
      });
    } finally {
      globalThis.fetch = origFetch;
    }
    assert.equal(
      seen[0],
      "https://api.geckoterminal.com/api/v2/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
    );
    assert.equal(
      seen[1],
      "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
    );
  });

  it("falls back to public mode on a 401/403 from the keyed API", async () => {
    const seen = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, opts) => {
      seen.push(String(url));
      if (String(url).includes("pro-api.coingecko.com")) {
        return new Response(JSON.stringify({ status: { error_code: 401, error_message: "API Key Missing" } }), {
          status: 401, headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({ data: { attributes: { address: "x", name: "T", symbol: "T" } } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    try {
      const cfg = { mode: "pro", base: "https://pro-api.coingecko.com/api/v3", key: "bad-key", header: "x-cg-pro-api-key" };
      const token = await getToken("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", cfg);
      assert.equal(token.symbol, "T");
      assert.equal(cfg.mode, "public"); // mutated: later calls skip the failing host
      assert.equal(cfg.fallback, true);
      assert.ok(seen[0].includes("pro-api.coingecko.com"));
      assert.ok(seen[1].includes("api.geckoterminal.com"));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("getTrades prices buys in the token, not the quote currency", async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          data: [
            { attributes: { kind: "buy", price_from_in_usd: "60.5", price_to_in_usd: "0.0000019", volume_in_usd: "10", block_timestamp: "2026-12-07T00:00:00Z", tx_hash: "a" } },
            { attributes: { kind: "sell", price_from_in_usd: "0.0000018", price_to_in_usd: "60.4", volume_in_usd: "5", block_timestamp: "2026-12-07T00:01:00Z", tx_hash: "b" } },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    try {
      const { getTrades } = await import("../lib/coingecko.mjs");
      const trades = await getTrades("somepool", { mode: "public", base: "https://api.geckoterminal.com/api/v2", key: "" });
      assert.equal(trades[0].priceUsd, 0.0000019); // buy: token price, not SOL $60.5
      assert.equal(trades[1].priceUsd, 0.0000018); // sell: token price
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

// Real BONK mint account data captured from Solana mainnet RPC
// (getAccountInfo, 2026-12-07). BONK has mint + freeze authority revoked.
const BONK_MINT_B64 =
  "AAAAAHlZUWfaSAxa4TRFAdIRt3NjQOP73wDs3mO2TciKzC8cFVtPzo7XHXoFAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";

describe("base58Encode", () => {
  it("encodes zero bytes as leading 1s", () => {
    assert.equal(base58Encode(Buffer.from([0, 0, 0])), "111");
    assert.equal(base58Encode(Buffer.from([0])), "1");
  });
  it("round-trips a known pubkey", () => {
    // System program id bytes (32 zero bytes) -> 32 ones.
    assert.equal(base58Encode(Buffer.alloc(32)), "1".repeat(32));
  });
});

describe("parseMintAccount", () => {
  it("parses the real BONK mint: authorities revoked, decimals 5", () => {
    const m = parseMintAccount(BONK_MINT_B64);
    assert.equal(m.decimals, 5);
    assert.equal(m.initialized, true);
    assert.equal(m.mintAuthorityEnabled, false);
    assert.equal(m.mintAuthority, null);
    assert.equal(m.freezeAuthorityEnabled, false);
    assert.equal(m.freezeAuthority, null);
    assert.ok(BigInt(m.supplyRaw) > 8_000_000_000_000_000_000n);
  });
  it("rejects short data", () => {
    assert.throws(() => parseMintAccount(Buffer.alloc(10).toString("base64")), /too short/);
  });
  it("parses an authority-enabled mint (synthetic)", () => {
    const buf = Buffer.alloc(82);
    buf.writeUInt32LE(1, 0); // mint authority present
    buf.fill(7, 4, 36); // fake authority bytes
    buf.writeBigUInt64LE(1_000_000n, 36);
    buf[44] = 6;
    buf[45] = 1;
    buf.writeUInt32LE(1, 46); // freeze authority present
    buf.fill(9, 50, 82);
    const m = parseMintAccount(buf.toString("base64"));
    assert.equal(m.mintAuthorityEnabled, true);
    assert.equal(m.freezeAuthorityEnabled, true);
    assert.equal(m.decimals, 6);
    assert.equal(m.mintAuthority, base58Encode(Buffer.alloc(32, 7)));
  });
});

describe("isValidSolanaAddress", () => {
  it("accepts real mint addresses", () => {
    assert.equal(isValidSolanaAddress("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"), true);
    assert.equal(isValidSolanaAddress("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), true);
    assert.equal(isValidSolanaAddress("So11111111111111111111111111111111111111112"), true);
  });
  it("rejects garbage", () => {
    assert.equal(isValidSolanaAddress(""), false);
    assert.equal(isValidSolanaAddress("hello"), false);
    assert.equal(isValidSolanaAddress("0x1234"), false);
    assert.equal(isValidSolanaAddress("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB26O"), false); // 'O' not in base58
  });
});

describe("computeFlags / verdictFromFlags", () => {
  const base = {
    token: { normalizedTotalSupply: 1_000_000 },
    topPool: {
      reserveUsd: 5_000_000,
      createdAt: new Date(Date.now() - 400 * 86400000).toISOString(),
      txnsH24: { buys: 100, sells: 90 },
      priceChangeH24: 2,
    },
    mint: { mintAuthorityEnabled: false, freezeAuthorityEnabled: false },
    holders: Array.from({ length: 10 }, (_, i) => ({ uiAmount: 10_000 + i })),
    tradesAgg: null,
  };
  it("clean token scores low", () => {
    const flags = computeFlags(base);
    assert.equal(flags.length, 0);
    assert.equal(verdictFromFlags(flags).level, "low");
  });
  it("mint enabled + tiny liquidity + new pool scores high", () => {
    const flags = computeFlags({
      ...base,
      topPool: { ...base.topPool, reserveUsd: 5_000, createdAt: new Date().toISOString() },
      mint: { mintAuthorityEnabled: true, freezeAuthorityEnabled: true, mintAuthority: "abc", freezeAuthority: "def" },
    });
    assert.equal(verdictFromFlags(flags).level, "high");
    assert.ok(flags.some((f) => f.id === "mint_enabled"));
    assert.ok(flags.some((f) => f.id === "liquidity_very_low"));
  });
  it("concentrated holders flag medium/high", () => {
    const flags = computeFlags({
      ...base,
      holders: [{ uiAmount: 600_000 }, ...Array.from({ length: 9 }, () => ({ uiAmount: 20_000 }))],
    });
    assert.ok(flags.some((f) => f.id === "concentration_very_high"));
    assert.ok(flags.some((f) => f.id === "top_holder_dominant"));
  });
  it("sell pressure flags when sells dominate", () => {
    const flags = computeFlags({ ...base, topPool: { ...base.topPool, txnsH24: { buys: 10, sells: 40 } } });
    assert.ok(flags.some((f) => f.id === "sell_pressure"));
    // One medium flag = score 1, still "low" overall — flags are additive.
    assert.equal(verdictFromFlags(flags).level, "low");
    assert.equal(verdictFromFlags(flags).score, 1);
  });
  it("missing data yields info flags, not crashes", () => {
    const flags = computeFlags({ token: {}, topPool: null, mint: null, holders: null, tradesAgg: null });
    assert.ok(flags.every((f) => f.severity === "info"));
    assert.equal(verdictFromFlags(flags).level, "low");
  });
});

// ---- Live end-to-end tests: real CoinGecko + Solana data. ----
// Run with: LIVE=1 npm test
const live = process.env.LIVE === "1";
describe("live checkToken (LIVE=1)", { skip: !live }, () => {
  // Public endpoints rate-limit hard (GeckoTerminal ~30 calls/min shared);
  // space the live checks out so retries don't eat the quota.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  beforeEach(() => sleep(5000));
  it("BONK: real data end to end, authorities revoked", async () => {
    const r = await checkToken("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
    assert.equal(r.token.symbol, "Bonk");
    assert.ok(r.token.priceUsd > 0);
    assert.ok(r.topPool.reserveUsd > 0);
    // Mint authority comes from the Solana RPC, which can be unreachable
    // (rate limits / restricted egress): either it loads and the
    // authorities are revoked, or the result honestly marks it unavailable.
    if (r.mint) {
      assert.equal(r.mint.mintAuthorityEnabled, false);
      assert.equal(r.mint.freezeAuthorityEnabled, false);
    } else {
      assert.ok(r.unavailable.includes("mint"));
      assert.ok(r.flags.some((f) => f.id === "authority_unknown"));
    }
    // Holder concentration depends on the public Solana RPC, which
    // rate-limits getTokenLargestAccounts: either it loads, or the result
    // honestly marks it unavailable.
    if (r.holders) {
      assert.ok(r.holders.length > 0);
    } else {
      assert.ok(r.unavailable.includes("holders"));
      assert.ok(r.flags.some((f) => f.id === "holders_unknown"));
    }
    assert.ok(["low", "medium", "high"].includes(r.verdict.level));
    assert.ok(r.tookMs < 30000, `took ${r.tookMs}ms`);
  });

  it("USDC: authorities still enabled (Circle mint)", async () => {
    const r = await checkToken("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
    assert.equal(r.token.symbol, "USDC");
    // Same RPC-availability caveat as the BONK test: tolerate an
    // honestly-unavailable mint rather than crashing on null.
    if (r.mint) {
      assert.equal(r.mint.mintAuthorityEnabled, true);
      assert.equal(r.mint.freezeAuthorityEnabled, true);
    } else {
      assert.ok(r.unavailable.includes("mint"));
      assert.ok(r.flags.some((f) => f.id === "authority_unknown"));
    }
  });

  it("WIF: loads with pools and trades", async () => {
    const r = await checkToken("EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm");
    assert.ok(r.token.symbol.includes("WIF")); // GeckoTerminal reports "$WIF"
    assert.ok(r.topPool);
    assert.ok(r.poolCount >= 1);
  });

  it("invalid address throws INVALID_ADDRESS", async () => {
    await assert.rejects(() => checkToken("not-an-address"), (e) => e.code === "INVALID_ADDRESS");
  });

  it("random valid-format but unknown mint throws TOKEN_NOT_FOUND", async () => {
    await assert.rejects(
      () => checkToken("11111111111111111111111111111111"),
      (e) => e.code === "TOKEN_NOT_FOUND"
    );
  });
});
