# EVENTRA - two-minute demo

**0:00-0:20 - Product**
“EVENTRA brings PREDICT event markets, macro context and FX reference data into a Solana trader terminal. Markets and quotes come from Devnet account reads; the interface does not fill gaps with demo market records.”

**0:20-0:50 - Market discovery**
Open Markets. Show the current discovery count, a question, on-chain status, close time and collateral/YES/NO mint addresses. Use the status filter or search. Mention that the count is a changing Devnet snapshot.

**0:50-1:10 - Context pages**
Open Forex and explain that Frankfurter provides daily central-bank/provider reference rates, not live quotes. Open Economic Calendar; if `TRADING_ECONOMICS_API_KEY` is not configured, show the explicit provider setup state rather than sample events.

**1:10-1:35 - Wallet and quote**
If Phantom is installed, set it to Solana Devnet, connect, and verify the displayed signer and balances. Select an open market and YES or NO, enter an amount, request a fresh quote, and review expected output, minimum output, protocol fee, estimated network fee and any associated-token-account rent.

**1:35-1:50 - Approval boundary**
Explain that the swap uses the PREDICT SDK and does not submit until the user presses **Confirm & sign in Phantom** and approves in Phantom. No signed/confirmed trade has yet been demonstrated; do not claim one.

**1:50-2:00 - Limitations**
“The interface shows wallet token balances but does not claim trade history or P&L. Supabase-backed profiles, follows, social activity and verified leaderboard performance are not implemented.”

Use Devnet test tokens only. If no wallet, eligible market or funds are available, demonstrate the honest unavailable state and do not imply a trade occurred.
