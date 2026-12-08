# PREDICT pm-AMM integration notes

Verified from the official [hackathon kit](https://predict-pm-amm.dev/hackathon.md) and [SDK agent reference](https://predict-pm-amm.dev/llms.txt), read 2026-12-07.

- SDK: `@pm-amm/sdk`; browser app can build an Anchor provider from wallet adapter. Peer dependencies: `@solana/web3.js@^1.98`, `@anchor-lang/core@^1.0`, `@solana/spl-token@^0.4`.
- Program ID (used on devnet and mainnet): `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`. This app must explicitly pin devnet RPC and mUSDC collateral; never silently use mainnet.
- Devnet collateral is mock USDC (`mUSDC`) mint `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`, 6 decimals. Faucet: `POST https://pm-amm-devnet.vercel.app/api/faucet` with wallet public key; 1,000 mUSDC per hour, subject to availability.
- Market creation is `client.send.createMarket`; swap is `client.send.swap(market, direction, amountInMicro, minOutputMicro)`. Swap arguments use raw micro-units; most other `send.*` amounts use human units.
- Use official `quoteSwap` and `minOutput` helpers: the swap charges 2% and stored reserves must be accrued before quoting. `estimateSwapOutput` alone is not safe for swaps.
- `send.swap` creates missing token accounts. Low-level `ix.swap` requires both YES and NO ATAs.
- Resolution is manual: market creator resolves YES/NO after expiry using `send.resolveMarket`. There is no oracle. UI must clearly disclose this.
- Devnet RPC can return 429; batch reads and poll no faster than 15 seconds.
- Protocol docs do not establish independent audit status; do not claim an audit.

Current implementation uses the installed SDK 0.2.0 for fetchAllMarkets(443), targeted fetchMarket, and provider-backed send.swap. SDK discovery and quote helper execution were verified against Devnet in the final audit; a wallet-signed/confirmed swap was not submitted or verified. The quote helper is maintained in lib/pm-amm-helpers.ts. Check current market state and wallet balances again immediately before any manual trade.
