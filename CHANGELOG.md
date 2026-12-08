## 2026-12-08 - GitHub submission preparation
- Expanded README and hackathon submission notes with project goals, architecture, technology, setup, Devnet safety, verified features and remaining limitations.
- Updated the two-minute demo to distinguish real PREDICT data, delayed Forex reference rates and the calendar API-key dependency; documented that no transaction has been confirmed.
- Expanded `.gitignore` for environment files, wallet/key material, local databases, logs, coverage and temporary artifacts. No credentials or wallet files are included.
- Prepared validation and a local submission commit. No Git remote is configured, so no push target is available.

## 2026-12-08 - Forex, calendar and loading repair
- Added Frankfurter-backed daily reference rates and 30-day history for EUR/USD, GBP/USD, USD/JPY, USD/CHF, AUD/USD, USD/CAD and NZD/USD. The page labels rates as delayed reference data, not live trading prices.
- Added Trading Economics calendar API integration and filters. The calendar requires a subscribed server-only `TRADING_ECONOMICS_API_KEY`; no sample events are shown while it is absent.
- Verified Markets request lifecycle and 40-card pagination. Replaced two NUL footer separators and retained explicit UTF-8 JSON response charset.
- Preserved PREDICT/Phantom trade code. No transaction submitted.
- Verified production build/typecheck and all eight route responses. Latest market discovery returned 16,506 accounts (1,845 account-classified tradeable) and the next read hit cache; the fresh helper quote was calculated from on-chain state and no transaction was sent.

## Markets loading and encoding fix (2026-12-08)
- Prevented an unbounded 16k-card React render by paginating actual SDK results at 40 cards per page while retaining full-feed search/filter/count behavior.
- Added request lifecycle guards, a 20-second in-memory client cache, a single bounded retry after transient global-read errors, and server-side in-flight discovery coalescing; concurrent clients share one SDK scan and cached responses render immediately.
- Normalized all Markets/shared-footer text to UTF-8 and set the markets API JSON response charset explicitly.
- Verified fresh Devnet SDK reads and official YES/NO quote helpers for one currently open market. No transaction was submitted.
- Current API verification: HTTP 200, complete 16,418-market snapshot; cache HIT after refresh; TypeScript and production build passed.

## Final implementation audit (2026-12-08)
- Added Devnet genesis verification and HTTPS enforcement to the server-side market API; sanitized RPC endpoint text from errors.
- Added a duplicate-submission guard to the explicit Phantom trade confirmation path and exposed actual collateral/YES/NO mints in market details.
- Replaced the Portfolio placeholder with connected-wallet Devnet SOL and PREDICT YES/NO token-balance reads matched against discovered markets. No entry basis, history or P&L is fabricated.
- Verified global SDK discovery (16,256 markets; 1,825 account-classified tradeable), cache hit, all eight routes, TypeScript check and production build.
- Supabase/social persistence, live Forex/calendar data, connected-wallet browser checks and a manually signed/confirmed transaction remain incomplete.# Changelog

## Unreleased
- Added initial project documentation and environment example.
- Recorded verified PREDICT pm-AMM devnet constants and integration constraints.

- Diagnosed npm registry: metadata reachable, minimal framework installation failed during tarball/reify with EIDLETIMEOUT; recorded in DEVELOPMENT_STATUS.md.


- Installed the pinned PREDICT SDK dependency group and verified one resolved web3.js copy. Added initial responsive App Router pages and shell; live market feed remains unavailable until integration.


- Added initial EVENTRA route shell and responsive overview/section pages. Tooling installation still pending; no build claim.


- Recovered tooling installation, added TypeScript/Tailwind config, and verified typecheck, production build, and local HTTP response.
- Added lucide-react and documented audit finding counts without automatically changing dependency versions.

- Saved full npm audit JSON and documented package/dependency-path findings.
- Verified all eight routes with HTTP 200; reran TypeScript and production build successfully.
- Attempted a targeted non-major Next.js security patch update; outcome pending verification.

- Targeted Next.js security update to 15.5.29 completed; React remains 19.1.1. Build passed.
- Added Phantom-compatible devnet wallet provider and live PREDICT market endpoint/UI. Market route loads, but devnet RPC endpoint returned 502; no successful on-chain read or wallet connection claimed.
- Refreshed npm audit JSON after wallet adapter install: 25 findings (17 moderate, 8 high, no critical); no automatic fixes run.

- Added server-only configurable RPC URL, bounded timeout/retry and diagnostic market read handling.
- Integrated official SDK market discovery route and live UI; direct RPC health succeeds but full market scan times out, so no market data is asserted.
- Verified Phantom devnet provider configuration; real extension connection not tested.

- Traced PREDICT SDK discovery to a single filtered getProgramAccounts call; direct request also timed out while basic RPC methods remained healthy.
- Added final truthful demo runbook and corrected RPC environment variable to server-only SOLANA_RPC_URL.

- Prepared official quickstart with disposable devnet keypair; faucet daily cap stopped it before market creation. Added safe targeted PREDICT_MARKET_PDA read support using SDK fetchMarket and extended decoded fields.


- Prepared official quickstart with disposable devnet keypair; faucet daily cap stopped it before market creation. Added safe targeted PREDICT_MARKET_PDA read support using SDK fetchMarket and extended decoded fields.

- Finalized README with current verified state, server-only PREDICT config, Phantom setup and prepared quickstart instructions.
- Updated Markets UI for targeted market responses and explicit funding/RPC empty states; finalized judge demo and submission text.
- Confirmed temporary quickstart scripts parse; typecheck and production build pass. Faucet cap still prevents the market from being created.

- Implemented YES/NO market trade panel with exact micro-unit parsing, official fresh quote helper, mUSDC ATA balance check, trade review, wallet-sign flow, confirmation checks and explorer link. Typecheck/build pass; live quote/swap remain unavailable without a verified market PDA.

- Changed market API to always discover the complete SDK market set and merge optional targeted PDA read; added bounded caching and explicit discovery completeness.
- Added dynamic search/status/market-asset filters, open and closed groupings, and tradeability checks from real SDK account state. Typecheck/build pass; route smoke test 8/8 HTTP 200. Public discovery remains timed out, no market count/quote available.
