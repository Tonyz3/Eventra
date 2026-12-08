# Architecture

## Running implementation

- Next.js App Router renders the EVENTRA terminal and routes.
- A client-side wallet adapter connects Phantom to Solana Devnet. The UI reads balances and delegates token operations to the official PREDICT SDK.
- The server-only markets API uses SOLANA_RPC_URL, checks that the RPC genesis hash is Devnet, performs official PREDICT SDK market discovery, optionally adds a targeted PREDICT_MARKET_PDA read, and caches successful results in memory for 20 seconds.
- The Markets route renders decoded market accounts and an explicit YES/NO review flow. A user action is required before Phantom approval; the app does not auto-submit transactions.
- Portfolio reads SOL and SPL token accounts for the connected wallet, then maps balances to returned PREDICT YES/NO mint addresses. It does not claim entry history or P&L.

## Not implemented

There is no Supabase client, schema, migration, RLS policy, auth session, profile persistence, follow graph, social feed, leaderboard history, or copy-trade service. Forex and calendar pages do not currently consume live external data. Chain state is the authority for market and token balances; no database reconciliation layer exists yet.

## Security boundaries

Never expose RPC credentials via NEXT_PUBLIC variables or ship wallet secrets. The authenticated RPC endpoint remains server-side. Any social writes must have wallet ownership proof and restrictive RLS before deployment. Copy trading must create a separate transaction signed by the copying wallet.
