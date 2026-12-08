# EVENTRA

**Trade the event. Follow the conviction.**

EVENTRA is a Solana Devnet prediction-market terminal for event-driven traders. It brings PREDICT pm-AMM markets, major-pair FX reference data and a macro calendar into one interface, with a Phantom-approved YES/NO trading path.

## Problem

Prediction-market information, macro catalysts and trade execution are often split across separate tools. EVENTRA gives traders one place to discover real on-chain event markets, review the relevant market state and inspect a wallet-signed trade quote. The application does not present sample markets or simulated transactions as live data.

## Features

- Dynamic PREDICT Devnet market discovery through the official SDK, with decoded questions, status, close time and collateral/YES/NO mints.
- Search, status and detected-asset filters, plus paginated market cards.
- YES/NO quote review using PREDICT `quoteSwap` and `minOutput` helpers, fresh market reads, six-decimal input conversion, slippage and protocol fee display.
- Phantom Devnet wallet connection, live balance reads when a wallet is connected, Devnet cluster checks, signer-key consistency checks, and estimates for network fees and missing token-account rent.
- Explicit user confirmation before the SDK swap path requests Phantom signing. A success state and Explorer link are shown only after confirmed on-chain status.
- Portfolio display of connected-wallet SOL and PREDICT YES/NO balances. It does not invent entry basis, transaction history or P&L.
- Forex history for EUR/USD, GBP/USD, USD/JPY, USD/CHF, AUD/USD, USD/CAD and NZD/USD from Frankfurter. These are daily reference rates, not live or executable prices.
- Economic Calendar integration with Trading Economics. It requires a subscribed API key and shows a clear configuration state when the key is absent.

## Solana and PREDICT

The server-side market route verifies the configured RPC genesis hash is Devnet, then uses `@pm-amm/sdk` to discover and decode market accounts. Successful discovery is cached briefly; RPC failures are surfaced without mock records. The browser wallet adapter is configured for Solana Devnet. For quotes, the interface fetches current market state and uses the PREDICT quote helpers. A trade is sent through the SDK only after the user presses **Confirm & sign in Phantom** and approves it in Phantom.

The PREDICT program ID and Devnet mock-USDC mint are configured in application source. The RPC URL and calendar key are server-only variables. Never add wallet private keys or seed phrases to this application.

## Technology

- Next.js 15 App Router and React 19
- TypeScript and Tailwind CSS
- Solana web3.js, Anchor Core and SPL Token
- Official PREDICT pm-AMM SDK
- Solana Wallet Adapter and Phantom adapter
- Frankfurter reference-rate API
- Trading Economics calendar API (credential required)

## Architecture

- `app/` contains the Next.js routes and server API endpoints.
- `app/api/markets` validates Devnet and performs SDK market discovery; the client market view handles filtering, pagination, quotes and explicit wallet-signed swaps.
- `app/api/forex` proxies and caches the daily reference-rate series.
- `app/api/calendar` calls Trading Economics from the server so its API key is not exposed to the browser.
- `components/` contains the shared terminal shell, wallet controls, live market, Forex, calendar and portfolio views.
- `lib/pm-amm-helpers.ts` contains the PREDICT quote helpers used by the trade review.

Supabase is not integrated. There are no database migrations, auth/session flow or RLS policies. Social, profiles and leaderboard do not persist user data or verified performance.

## Requirements and installation

Use Node.js 24 and npm. From PowerShell:

```powershell
npm.cmd install
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run dev
```

Open <http://localhost:3000>.

## Environment

Set these in the ignored, server-only `.env.local` file:

| Variable | Required for | Value |
| --- | --- | --- |
| `SOLANA_RPC_URL` | Server market discovery | HTTPS Solana Devnet RPC endpoint. `.env.example` defaults to the public Devnet endpoint; a dedicated provider is recommended for reliable full discovery. |
| `PREDICT_MARKET_PDA` | Optional targeted read | Leave blank unless using a verified PREDICT market public key. Global discovery does not depend on it. |
| `TRADING_ECONOMICS_API_KEY` | Economic Calendar | Server-side key from a subscribed Trading Economics API plan. Leave unset to display the honest setup state. |

The program ID and mock-USDC mint are source-configured. Do not use `NEXT_PUBLIC_` for RPC credentials or the Trading Economics key. No Supabase credentials are currently used by the application. `.env.local` is excluded by `.gitignore`; `.env.example` contains safe values only.

## Devnet setup and manual wallet check

1. Set Phantom to Solana Devnet (enable Testnet Mode if needed).
2. Start EVENTRA and connect Phantom.
3. Confirm the displayed signer key and actual SOL/mUSDC balances.
4. Choose an open market, select YES or NO, enter an amount and request a fresh quote.
5. Review the input, output, minimum, protocol fee, estimated network fee and associated-account rent. The app disables confirmation if the observed balances do not cover the input and estimated costs.
6. To submit a trade, press **Confirm & sign in Phantom** and approve in Phantom. No trade is sent before that separate approval.

Use test tokens only. A Devnet trade has no monetary value.

## Development and production

```powershell
npm.cmd run dev
npm.cmd run typecheck
npm.cmd run build
npm.cmd run start
```

There is no automated test suite configured. The current lint command opens Next's interactive ESLint setup because an ESLint configuration is not present.

## Verification and limitations

The latest recorded Devnet discovery returned 16,506 markets (1,845 account-classified tradeable at that snapshot); counts change with the cluster. TypeScript, production build and route/API smoke checks passed. A fresh on-chain market read and official quote were verified. No signed or confirmed swap has been demonstrated. A connected Phantom key and its current balances were not available to the latest verification session, so the wallet-signing and transaction failure cases remain unverified end to end.

Forex values are delayed daily reference data. The calendar remains unavailable until `TRADING_ECONOMICS_API_KEY` is configured. Supabase, RLS, persistent profiles/follows/social activity, verified leaderboard performance, transaction history and portfolio P&L are not implemented. See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md), [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) and [docs/HACKATHON_SUBMISSION.md](docs/HACKATHON_SUBMISSION.md).
