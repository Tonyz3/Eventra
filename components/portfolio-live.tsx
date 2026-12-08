"use client";

import { useCallback, useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";

type Market = {
  address: string;
  marketId: string;
  name: string;
  endTs: string;
  resolved: boolean;
  winningSide: number;
  yesMint: string;
  noMint: string;
};
type Position = {
  key: string;
  market: Market;
  side: "YES" | "NO";
  mint: string;
  raw: string;
  decimals: number;
};
type Feed = { markets: Market[]; complete: boolean };

function formatUnits(raw: string, decimals: number) {
  const value = BigInt(raw);
  let scale = BigInt(1);
  for (let index = 0; index < decimals; index++) scale *= BigInt(10);
  const whole = value / scale;
  const fraction = (value % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function PortfolioLive() {
  const { connection } = useConnection();
  const { publicKey, connected } = useWallet();
  const [sol, setSol] = useState<number | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [discoveryComplete, setDiscoveryComplete] = useState(false);

  const refresh = useCallback(async () => {
    if (!publicKey || !connected) return;
    setLoading(true);
    setError("");
    try {
      const [lamports, tokenAccounts, marketResponse] = await Promise.all([
        connection.getBalance(publicKey, "confirmed"),
        connection.getParsedTokenAccountsByOwner(publicKey, { programId: TOKEN_PROGRAM_ID }, "confirmed"),
        fetch("/api/markets", { cache: "no-store" }),
      ]);
      setSol(lamports);
      const payload = await marketResponse.json();
      if (!marketResponse.ok) throw new Error(payload.detail || payload.error || "Market discovery failed.");
      const markets: Market[] = payload.markets || [];
      setDiscoveryComplete(Boolean(payload.discoveryComplete));

      const byMint = new Map<string, { market: Market; side: "YES" | "NO" }>();
      for (const market of markets) {
        byMint.set(market.yesMint, { market, side: "YES" });
        byMint.set(market.noMint, { market, side: "NO" });
      }
      const totals = new Map<string, Position>();
      for (const account of tokenAccounts.value) {
        const info = account.account.data.parsed.info;
        const raw = String(info.tokenAmount.amount);
        if (BigInt(raw) === BigInt(0)) continue;
        const mint = String(info.mint);
        const match = byMint.get(mint);
        if (!match) continue;
        const key = `${match.market.address}:${match.side}`;
        const previous = totals.get(key);
        totals.set(key, {
          key,
          market: match.market,
          side: match.side,
          mint,
          raw: (BigInt(previous?.raw || "0") + BigInt(raw)).toString(),
          decimals: Number(info.tokenAmount.decimals),
        });
      }
      setPositions([...totals.values()].sort((a, b) => a.market.name.localeCompare(b.market.name)));
    } catch (cause) {
      setSol(null);
      setPositions([]);
      setError(cause instanceof Error ? cause.message : "Could not read this wallet's Devnet portfolio.");
    } finally {
      setLoading(false);
    }
  }, [connection, connected, publicKey]);

  useEffect(() => {
    if (connected && publicKey) void refresh();
    else {
      setSol(null);
      setPositions([]);
      setDiscoveryComplete(false);
    }
  }, [connected, publicKey, refresh]);

  return <>
    <div className="eyebrow">EVENTRA / PORTFOLIO · SOLANA DEVNET</div>
    <h1 className="page-title">Portfolio</h1>
    <p className="page-subtitle">Wallet balances and PREDICT YES/NO holdings read from Devnet. Entry history and P&amp;L are not inferred.</p>
    {!connected || !publicKey ? <div className="empty-state">Connect Phantom on Devnet to read your actual SOL and prediction-token balances.</div> : <>
      <div className="portfolio-summary">
        <div><small>CONNECTED WALLET</small><strong>{publicKey.toBase58()}</strong></div>
        <div><small>SOL BALANCE</small><strong>{sol === null ? "Reading…" : `${(sol / 1e9).toFixed(6)} SOL`}</strong></div>
        <button className="connect" disabled={loading} onClick={() => void refresh()}>{loading ? "Refreshing…" : "Refresh balances"}</button>
      </div>
      {error && <div className="empty-state"><strong>Portfolio data incomplete.</strong><p>{error}</p></div>}
      {!error && loading && positions.length === 0 && <div className="empty-state">Reading wallet token accounts and Devnet markets…</div>}
      {!error && !loading && positions.length === 0 && <div className="empty-state">No PREDICT YES/NO token balances were found for this wallet in the discovered markets.</div>}
      {positions.length > 0 && <div className="market-list">{positions.map(position => {
        const { market } = position;
        const expired = Number(market.endTs) <= Math.floor(Date.now() / 1000);
        const status = market.resolved ? `Resolved ${market.winningSide === 1 ? "YES" : "NO"}` : expired ? "Expired · unresolved" : "Open · unresolved";
        return <article className="market-row" key={position.key}>
          <div className="market-info"><span>{position.side} POSITION · {status}</span><h3>{market.name}</h3><small>{formatUnits(position.raw, position.decimals)} {position.side} tokens · mint {position.mint}</small></div>
          <a className="trade-link" href={`https://explorer.solana.com/address/${market.address}?cluster=devnet`} target="_blank" rel="noreferrer">View market ↗</a>
        </article>;
      })}</div>}
      {!discoveryComplete && <div className="notice">Market discovery was incomplete, so token balances may not be matched to every PREDICT market.</div>}
      <div className="notice">Token balances are not entry prices or profit figures. This page does not calculate realized or unrealized P&amp;L.</div>
    </>}
  </>;
}
