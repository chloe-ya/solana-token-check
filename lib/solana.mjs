// Solana on-chain reads (public JSON-RPC, read-only).
// Used for what CoinGecko does not expose: mint/freeze authority of the
// token mint account, and the largest token accounts (holder concentration).

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58Encode(bytes) {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = "";
  while (n > 0n) {
    const r = Number(n % 58n);
    n /= 58n;
    out = BASE58_ALPHABET[r] + out;
  }
  // Leading zero bytes become '1's.
  for (const b of bytes) {
    if (b === 0) out = "1" + out;
    else break;
  }
  return out || "1";
}

/**
 * Parse a Solana SPL Token mint account (82 bytes, base64).
 * Layout: mint_authority_option u32, mint_authority 32B, supply u64,
 * decimals u8, is_initialized u8, freeze_authority_option u32,
 * freeze_authority 32B.
 */
export function parseMintAccount(base64Data) {
  const buf = Buffer.from(base64Data, "base64");
  if (buf.length < 82) throw new Error(`mint account data too short: ${buf.length} bytes`);
  const readU32 = (o) => buf.readUInt32LE(o);
  const mintOption = readU32(0);
  const freezeOption = readU32(46);
  return {
    mintAuthority: mintOption === 1 ? base58Encode(buf.subarray(4, 36)) : null,
    mintAuthorityEnabled: mintOption === 1,
    supplyRaw: buf.readBigUInt64LE(36).toString(),
    decimals: buf[44],
    initialized: buf[45] === 1,
    freezeAuthority: freezeOption === 1 ? base58Encode(buf.subarray(50, 82)) : null,
    freezeAuthorityEnabled: freezeOption === 1,
  };
}

function rpcUrls() {
  const raw = (
    process.env.SOLANA_RPC_URL ||
    "https://api.mainnet-beta.solana.com,https://solana-rpc.publicnode.com"
  ).trim();
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

async function rpcCall(method, params, opts = {}) {
  const timeoutMs = opts.timeoutMs ?? 10000;
  const maxAttempts = opts.maxAttempts ?? 3;
  const urls = rpcUrls();
  let lastErr;
  // Try each RPC endpoint in order (public endpoints rate-limit
  // getTokenLargestAccounts hard, so a second endpoint is real insurance).
  for (const base of urls) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(base, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          signal: ctrl.signal,
        });
        const json = await res.json();
        if (json.error) {
          const err = new Error(json.error.message || "Solana RPC error");
          err.code = json.error.code;
          // Public RPC rate-limits (429 / -32005) — back off and retry.
          if ((res.status === 429 || json.error.code === -32005) && attempt < maxAttempts - 1) {
            lastErr = err;
            await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
            continue;
          }
          throw err;
        }
        return json.result;
      } catch (e) {
        // Network-level failures (proxy hiccups, resets) and timeouts: retry,
        // then fall through to the next endpoint.
        if ((e.name === "AbortError" || e instanceof TypeError) && attempt < maxAttempts - 1) {
          lastErr = e;
          await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
          continue;
        }
        lastErr = e;
        break; // deterministic error — try the next endpoint
      } finally {
        clearTimeout(t);
      }
    }
  }
  throw lastErr;
}

export async function getMintInfo(address) {
  const result = await rpcCall("getAccountInfo", [address, { encoding: "base64" }]);
  if (!result?.value) return null;
  return parseMintAccount(result.value.data[0]);
}

export async function getLargestAccounts(address, limit = 20) {
  // getTokenLargestAccounts is the most rate-limited call on public RPCs:
  // short timeout, few attempts — a miss degrades to "holders unavailable"
  // in the UI rather than stalling the whole check.
  const result = await rpcCall("getTokenLargestAccounts", [address], {
    timeoutMs: 6000,
    maxAttempts: 2,
  });
  return (result?.value || []).slice(0, limit).map((a) => ({
    address: a.address,
    amount: Number(a.amount),
    uiAmount: a.uiAmount,
    decimals: a.decimals,
  }));
}
