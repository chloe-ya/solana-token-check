# Solana Token Check

> **Paste a Solana token address, get a bilingual (EN / 中文) risk card in ~10 seconds.**
> Built for the **CoinGecko × Superteam Long Tail hackathon** — Consumer Apps track.
> Built from scratch during the hackathon (from 1 Dec 2026).

**Live demo:** https://solana-token-check-cv1c.onrender.com
**Demo video (≤ 3 min):** _(add the YouTube / Loom / X link here)_
**Track:** Consumer Apps · **Team:** Chloe Tan ([@mansssssya](https://x.com/mansssssya), [chloe-ya](https://github.com/chloe-ya))

## What it does

New Solana tokens appear every minute, and a name + logo tells you nothing.
Solana Token Check turns a mint address into a plain-language risk card:

- **Liquidity** — largest pool reserve (USD) and total reserves
- **Pool age** — when the top pool was created
- **Mint / freeze authority** — read on-chain; still enabled means the authority holder can mint more or freeze accounts
- **Holder concentration** — top-10 share of total supply (Solana largest accounts)
- **Recent buy / sell pressure** — last 24h buys vs sells on the top pool, plus the 20 most recent trades
- **Verdict** — Lower / Medium / Higher risk, from a transparent rule set (see below), with a one-line conclusion in English and Chinese

Every figure is either a real API value or explicitly marked **unavailable** — nothing is invented. The UI is fully bilingual (EN / 中文 toggle).

### Screenshots

![Home](docs/screenshots/01-home-en.png)
![BONK risk card (EN)](docs/screenshots/02-result-bonk-en.png)
![BONK risk card (中文)](docs/screenshots/03-result-bonk-zh.png)
![USDC risk card — mint/freeze flags fire by design](docs/screenshots/04-result-usdc-en.png)

> Note on the USDC screenshot: USDC scores "Higher risk" in this demo because its mint and freeze authorities are intentionally still enabled (Circle controls them) and its current top pool is new. The flags are factual, not a judgement that USDC is unsafe — the card reports what the data says and lets the reader decide.

## How CoinGecko API is used

CoinGecko API is the core data source — token identity, pools and trades all come from it:

| Call | What it feeds |
| --- | --- |
| `GET /onchain/networks/solana/tokens/{address}` | Name, symbol, image, price, FDV, market cap, total supply, 24h volume, total reserves |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Top pool (reserve, creation date, 24h buys/sells, 24h price change) |
| `GET /onchain/networks/solana/pools/{pool}/trades` | 20 most recent trades (side, token price, USD volume) |

Data is attributed wherever it is shown ("Powered by CoinGecko", with a link to the CoinGecko API page) and in the UI's Sources line.

**Two data modes, one codebase** (`lib/coingecko.mjs`):

- **Key mode** — set `COINGECKO_API_KEY` (+ `COINGECKO_PLAN=pro`) and the server uses the official CoinGecko Pro API (`pro-api.coingecko.com/api/v3`, `x-cg-pro-api-key` header). `COINGECKO_PLAN=demo` uses `api.coingecko.com` with `x-cg-demo-api-key`. This is the intended production path (Analyst plan: 500k calls, 500 RPM).
- **No-key mode** — with no key set, the server uses CoinGecko's public GeckoTerminal endpoints (`api.geckoterminal.com/api/v2`, same JSON:API shape, lower rate limits). The UI and risk card are identical; the response reports its `dataMode` so you can see which path served you.

The key lives only in a server-side `.env` and is never sent to the browser. A `.env.example` is committed; a real `.env` is git-ignored.

## How Solana is used

Solana on-chain data (public JSON-RPC, read-only) covers what CoinGecko does not expose:

- **`getAccountInfo` on the mint account** — parses the 82-byte SPL Token mint layout to read mint authority (enabled / revoked) and freeze authority (enabled / revoked).
- **`getTokenLargestAccounts`** — top 20 token accounts, used for the top-10 concentration share.

No wallet is ever connected, nothing is signed, no transaction is sent. The app is strictly read-only. `SOLANA_RPC_URL` accepts a comma-separated list (default: mainnet-beta + publicnode) tried in order as fallback.

## Risk rules (transparent, in `lib/check.mjs`)

| Flag | Severity |
| --- | --- |
| Top-pool liquidity < $10k | High |
| Top-pool liquidity < $100k | Medium |
| Top pool < 1 day old | High |
| Top pool < 7 days old | Medium |
| Mint authority still enabled | High |
| Freeze authority still enabled | Medium |
| Top-10 holders > 70% of supply | High |
| Top-10 holders > 50% of supply | Medium |
| Largest holder > 30% of supply | High |
| 24h sells > 1.5× buys | Medium |
| Price down ≥ 20% in 24h | Medium |

Score: High = 2, Medium = 1. 0–1 → Lower risk, 2–3 → Medium risk, 4+ → Higher risk. Missing data produces an `info` flag ("unavailable"), never a made-up number. This is an educational tool, not financial advice.

## Setup

```bash
git clone https://github.com/chloe-ya/solana-token-check.git
cd solana-token-check
cp .env.example .env   # optional: add COINGECKO_API_KEY for the Pro API
node server.mjs        # Node.js 20+, zero dependencies
# open http://localhost:3000
```

Environment variables (see `.env.example`):

- `COINGECKO_API_KEY` — CoinGecko API key (Analyst plan). Empty = public no-key mode.
- `COINGECKO_PLAN` — `pro` (default) or `demo`.
- `SOLANA_RPC_URL` — comma-separated Solana RPC endpoints.
- `PORT` — default `3000`.

Deep link for demos: `http://localhost:3000/?address=<mint>` (add `&lang=zh` for Chinese).

## Tests

```bash
npm test            # unit tests (14) — no network
LIVE=1 npm test     # + live end-to-end checks against real CoinGecko + Solana
                    #   BONK, USDC, WIF + invalid/unknown address handling
```

Live checks need the public endpoints to be reachable; the public GeckoTerminal tier (~30 calls/min, shared) and the public Solana RPC both rate-limit, so live tests space requests out and retry with backoff. With a Pro API key the same tests run against the official API.

## What was built from 1 Dec 2026 onwards

This is a new project built entirely inside the hackathon window: server, CoinGecko + Solana clients, risk engine, bilingual frontend, tests and docs. No pre-existing code was reused.

## Project structure

```
server.mjs            zero-dependency HTTP server (static frontend + /api/check)
lib/coingecko.mjs     CoinGecko client (pro/demo key mode + public no-key mode)
lib/solana.mjs        Solana RPC reads (mint authority, largest accounts)
lib/check.mjs         orchestration, validation, risk flags, verdict
public/               bilingual frontend (index.html, app.js, styles.css)
test/check.test.mjs   unit + live end-to-end tests (node:test)
docs/screenshots/     README screenshots (captured 2026-12-07, live data)
```

## License

MIT
