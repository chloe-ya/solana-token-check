# Long Tail — Solana Token Check: build status

Updated: 2026-12-07 ~11:35 CST (build day 1 of the 1–15 Dec window; local git commit done, public push + deploy BLOCKED on Chloe connecting GitHub/Vercel — see below)
Repo (local git only, NOT pushed): `~/workspace/superteam-earn/longtail/` — local commit `010bf29` on `main` (18 files, clean tree). `.env` git-ignored and verified absent from the commit (no `CG-` string in any tracked file).
Track: Consumer Apps · Concept: paste a Solana mint address → bilingual (EN/中文) risk card in ~10s
Deadline: submit by 2026-12-15 23:59 UTC (Beijing 2026-12-16 07:59)

## Built and tested ✅

- Zero-dependency Node 20+ server (`server.mjs`): static frontend + `/api/check` + `/api/health`, 60s per-address cache.
- `lib/coingecko.mjs`: CoinGecko client with two modes, same normalized output —
  `pro`/`demo` key mode (official CoinGecko API, `x-cg-pro-api-key` / `x-cg-demo-api-key`) and
  no-key mode (CoinGecko's public GeckoTerminal endpoints). Key only in server-side `.env`, never in the repo.
- `lib/solana.mjs`: on-chain reads — mint authority / freeze authority (SPL mint layout parse) and largest accounts, with RPC failover (mainnet-beta → publicnode) and bounded retries.
- `lib/check.mjs`: address validation, sequential upstream calls (parallel bursts trip the egress proxy / public rate limits), rule-based risk flags + verdict, partial-data degradation (unavailable data is marked, never invented).
- Bilingual frontend (`public/`): EN/ZH toggle, example chips (BONK / WIF / JUP / USDC / RAY — all mint addresses verified against GeckoTerminal), risk card with facts, flags, top holders, recent trades, sources + disclaimer, `?address=` deep link for demos.
- README with setup, `.env.example`, "How CoinGecko API is used", "How Solana is used", screenshots, attribution. `.gitignore` covers `.env` and `node_modules`.
- Screenshots (live data, 2026-12-07) in `docs/screenshots/`: 01 home EN, 02 BONK result EN, 03 BONK result ZH, 04 USDC result EN.

## Test results (2026-12-07)

- `npm test`: **15/15 unit tests pass** (mint parsing incl. real BONK mint fixture, base58, address validation, flag/verdict logic, URL-path regression test, trade-price test, + new keyed-API fallback test).
- `LIVE=1 npm test`: **20/20 pass** (15 unit + 5 live): BONK end-to-end (price $0.0000019, FDV ~$167M, top pool Bonk/SOL, verdict low), USDC (mint+freeze enabled — correct, Circle controls them), WIF (pools + trades load), invalid address → INVALID_ADDRESS, unknown mint → TOKEN_NOT_FOUND. Verified live 2026-12-07 ~10:25 CST: configured mode `pro`, effective `dataMode: public` (fallback engaged, see below), BONK check ~9s.
- Live demo evidence via the running server (`http://localhost:3000`): BONK check HTTP 200 in ~7s; USDC check HTTP 200 in ~6.5s.
- Bugs found and fixed during testing: (1) GeckoTerminal paths must omit `/onchain` (CoinGecko API keeps it) — was 404ing every no-key call; (2) trade prices for buys must use `price_to_in_usd` (was showing the SOL price); (3) wrong WIF/RAY example mint addresses (missing trailing characters) — corrected and verified 200 against GeckoTerminal; (4) `Promise.allSettled` `.reason` vs `.value` mix-up.

## Pro-mode fix (2026-12-07 ~10:25 CST) — what broke, what changed

**Diagnosis.** Two separate failures, both environmental, not a bad key:
1. **The key was never being read.** Neither `server.mjs` nor the tests loaded `.env` — the key sat in `.env` while every run used no-key public mode. New `lib/env.mjs` (zero-dep, imported first by server + tests) now loads `.env` when present.
2. **Keyed Pro API calls are blocked in this background session.** Verified with curl: a no-key `pro-api.coingecko.com/api/v3/ping` returns a real CoinGecko 401 ("API Key Missing"), but every authenticated call (`/onchain/...`, `/simple/price`, `/key`) returns HTTP 403 with a sandbox `policy_denied` body ("this source is not available to background generation"). The key itself could NOT be validated from here — the 403 is the sandbox, not CoinGecko. Likewise all Solana RPC POSTs (`api.mainnet-beta.solana.com`, `solana-rpc.publicnode.com`, `rpc.ankr.com/solana`) return policy 403 in this session, so `getMintInfo`/`getLargestAccounts` fail and mint/holders degrade to unavailable — that is what crashed the BONK/USDC live tests (`r.mint` null).
3. **The crash itself was a test bug:** live tests asserted `r.mint.mintAuthorityEnabled` unconditionally, while the app is designed to degrade mint to null + `authority_unknown` info flag when the RPC is unreachable.

**Fixes.**
- `lib/coingecko.mjs`: `withKeyFallback` — on a 401/403 from the keyed API, retry once via the no-key public endpoints and mutate the shared cfg (`mode: "public"`, `fallback: true`) so later calls in the same check skip the failing host. `checkToken` reports the effective mode (`dataMode: public` when fallback engaged). A 404 (unknown token) still throws TOKEN_NOT_FOUND; 429s still use the existing retry logic.
- `lib/env.mjs`: new zero-dep `.env` loader (server + tests import it first; real env vars take precedence; missing `.env` is fine).
- `test/check.test.mjs`: new unit test for the 401→public fallback; BONK/USDC live tests now tolerate an unavailable mint exactly like the existing holders pattern (assert `authority_unknown` + `unavailable` includes `mint`).
- No UI or risk-card logic changed.

**Caveat — re-verify in a normal session.** The Analyst key's validity is still unproven: in a session without these egress restrictions, re-run `LIVE=1 npm test` and one live BONK check and confirm `dataMode` flips to `pro` and holders/mint load. If the key itself were invalid, the fallback would silently mask it (the result would still say `dataMode: public`).

## Known limitation — holder concentration (honest status)

- Top-10 holder concentration is implemented and tested, but in this environment the public Solana RPC rate-limits `getTokenLargestAccounts` ("Too many requests for a specific RPC call") and the fallback endpoint returns 403 ("Request blocked"), so recent live checks mark holders **unavailable** (info flag, UI shows "Holder data unavailable"). Everything else on the card works. In the 2026-12-07 background session all Solana RPC hosts were policy-blocked outright, so mint authority was unavailable too.
- Correction to the earlier note: the key alone does NOT fix holders — the code reads holders only from Solana RPC (`getLargestAccounts`); there is no CoinGecko top-holders call yet. Fix paths: (a) a private Solana RPC in `SOLANA_RPC_URL` (Helius/QuickNode), or (b) implement the CoinGecko Onchain top-holders endpoint for key mode (documented endpoint, not yet coded or live-tested — do it in a session where the Pro API is reachable). Re-test holders after either fix.

## Still missing before submission (needs Chloe / parent agent)

1. **API key — VALIDATED ✅ (2026-12-07 ~11:26 CST, Chloe confirmed "接进去，验证一下")** — Key arrived by email 2026-12-07 09:55 CST (Brian, brian.lee@coingecko.com); in local `.env` only (`COINGECKO_PLAN=pro`, `.env` gitignored, key never in chat/repo/memory). `pro-api.coingecko.com/api/v3/ping` → HTTP 200; `/key` → HTTP 200, 500 req/min, 500,000 monthly call credits, 0 used. `LIVE=1 npm test`: **20/20 pass**. Live server check: `/api/health` → `dataMode: "pro"`; BONK check HTTP 200 in ~8s, verdict low, mint loaded (authorities revoked), 20 trades, top pool loaded. **Only remaining gap: holders still "unavailable"** — public Solana RPC rate-limits `getTokenLargestAccounts`; the key does not fix this (holders come only from RPC). Fix paths: private RPC, or implement CoinGecko Onchain top-holders endpoint for key mode. Test server stopped after verification (port 3000 free).
2. **Public GitHub repo — BLOCKED on Chloe (2026-12-07 ~11:35 CST)** — Local git repo is ready: `git init`, commit `010bf29` on `main`, 18 files, clean tree, `.env` verified excluded (`.gitignore` covers `.env`; `git grep` finds no `CG-` in tracked files). Push NOT done: `gh` CLI is not logged in, and the GitHub connector is `not_connected` — the saved vault password cannot be read back and GitHub no longer accepts password auth for git push anyway. **Needs Chloe:** connect GitHub at https://agent.meta.ai/connectors/connect/github (OAuth as chloe-ya), then choose the `solana-token-check` repo in the Muse GitHub App installation; after that, create the public repo under chloe-ya and push `main`. She already confirmed the push itself ("好，公开仓库并部署 demo", 11:31 CST) — only the connection step is missing.
3. **Live demo deployment — BLOCKED on Chloe (2026-12-07 ~11:35 CST)** — No deploy done. Render free tier (preferred per plan) needs a Render account Chloe has not created — do NOT create one in her name. Vercel and Cloudflare connectors are both `not_connected` too. **Needs Chloe (pick one):** connect Vercel at https://agent.meta.ai/connectors/connect/vercel (then deploy the repo with env vars `COINGECKO_API_KEY` + `COINGECKO_PLAN=pro` set on the host), or sign up at Render and connect the repo there. Temporary public tunnel tried and failed in this sandbox (SSH to localhost.run reset by egress proxy; `npx localtunnel` produced nothing in 60s) — not a viable stopgap. After deploy, verify `/api/health` shows `dataMode: "pro"` and a BONK check returns HTTP 200; if the host falls back to public mode, report it honestly. Then put the demo URL in README + STATUS.md.
4. **Demo video ≤ 3 min** — record a walkthrough (BONK + one more token, EN or ZH), upload to YouTube/Loom/X, add link to README.
5. **Submission** — Superteam hackathon page → Consumer Apps track, before 2026-12-15 23:59 UTC: repo link + live demo link + video link + README sections. Also the builder-kit checklist asks for an X post tagging @coingecko_api and @superteam — needs Chloe's confirmation before posting (her Chrome X is @TangSeng399; posting as @mansssssya needs her QR confirmation once).
6. **Credits** — hackathon tracks cost no Superteam credits; the 3 credits on her account are untouched.

## How to run locally

```bash
cd ~/workspace/superteam-earn/longtail
cp .env.example .env   # optional: COINGECKO_API_KEY
node server.mjs        # http://localhost:3000
npm test               # unit tests
LIVE=1 npm test        # + live end-to-end tests
```

## Next steps in order

1. API key form → `.env` → re-test (holders + dataMode pro). ✅ Done 2026-12-07 ~11:26 CST.
2. Public GitHub repo ✅ Done 2026-12-07 ~11:49 CST — https://github.com/chloe-ya/solana-token-check (public, main). Code pushed via connector snapshot (7583ea9, 14 text files); 4 screenshots uploaded via browser (dcf4ab9). `.env` never in repo. Note: direct `create_repository` via connector returned 403 until Chloe selected "All repositories"; the empty repo was then created in her Chrome.
3. Live demo ✅ Done 2026-12-07 ~13:36 CST — https://solana-token-check-cv1c.onrender.com (Render free tier, GitHub signup, no phone/payment asked). Env vars `COINGECKO_PLAN=pro` + `COINGECKO_API_KEY` set on Render only. Verified: `/api/health` → `dataMode: pro`, BONK check 200 in ~6s, verdict low. Vercel was dropped (Chloe declined phone verification). **Favicon crash fixed 2026-12-07 ~13:37 CST:** browsers auto-requesting /favicon.ico crashed the server (unhandled ENOENT in the static stream); fixed in server.mjs (missing files → 404) + added public/favicon.ico (80a0594). Re-verified live 13:39 CST: health/home/favicon all 200, server stays up. Free tier sleeps when idle; first request may take 50s+.
4. Record demo video → Chloe confirms final copy → submit on Superteam (before 2026-12-16 07:59 Beijing). Still to do: put demo URL in README.
