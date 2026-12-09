# Superteam submission copy — Solana Token Check (Long Tail, Consumer Apps)

Confirm before submitting. Deadline: 2026-12-15 23:59 UTC (Beijing 2026-12-16 07:59).
No credits needed for hackathon submissions.

## Title
Solana Token Check — bilingual risk card for any Solana token

## One-liner
Paste a Solana mint address, get a plain-language risk card in ~10 seconds:
liquidity, pool age, mint/freeze authority, holder concentration, buy/sell pressure.

## Description (for the submission form)
New Solana tokens appear every minute, and a name + logo tells you nothing.
Solana Token Check turns a mint address into a bilingual (EN/中文) risk card:

- Liquidity — largest pool reserve and total reserves (CoinGecko API)
- Pool age — when the top pool was created
- Mint / freeze authority — read on-chain from Solana RPC; still enabled means
  the authority holder can mint more or freeze accounts
- Holder concentration — top-10 share of supply (Solana largest accounts)
- Recent buy/sell pressure — last 24h buys vs sells plus the 20 latest trades
- Verdict — Lower / Medium / Higher risk from a transparent, published rule set

Every figure is a real API value or explicitly marked unavailable — nothing is
invented. The app is strictly read-only: no wallet, no signing, no transaction.

Built from scratch during the hackathon (1–15 Dec 2026). Zero-dependency Node
server; CoinGecko Pro API in key mode (hackathon Analyst key) with a public
no-key fallback; tests green (15 unit + 5 live end-to-end: BONK, USDC, WIF).

## Links
- Live demo: https://solana-token-check-cv1c.onrender.com
- GitHub (public): https://github.com/chloe-ya/solana-token-check
- Demo video (≤ 3 min): https://youtu.be/OR8gzWTzIyk (unlisted, 1:30, uploaded 2026-12-09)
- Track: Consumer Apps · Team: Chloe Tan (chloe-ya / @mansssssya)

## Checklist before hitting submit
- [ ] Demo video recorded, uploaded, link pasted in README + above
- [ ] README "How CoinGecko API is used" + "How Solana is used" sections present (yes)
- [ ] CoinGecko attribution visible in UI + README (yes — "Powered by CoinGecko")
- [ ] Repo public, `.env` NOT in repo (verified)
- [ ] Live demo warm + checked once more (health = pro, BONK = 200)
