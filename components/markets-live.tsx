"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import { AnchorProvider } from "@anchor-lang/core";
import { AccountLayout, getAssociatedTokenAddressSync, getMint } from "@solana/spl-token";
import { ComputeBudgetProgram, PublicKey, TransactionMessage } from "@solana/web3.js";
import { CU, PmAmmClient, PROTOCOL_DAO, type SwapDirection } from "@pm-amm/sdk";
import { minOutput, quoteSwap, type SwapQuote } from "@/lib/pm-amm-helpers";

type Market = {
  tradeable: boolean;
  address: string;
  marketId: string;
  name: string;
  startTs: string;
  endTs: string;
  resolved: boolean;
  winningSide: number;
  authority: string;
  collateralMint: string;
  yesMint: string;
  noMint: string;
};
type Feed = {
  items: Market[];
  discoveryComplete: boolean;
  discoveryError?: string;
  unresolvedCount: number;
  expiredUnresolvedCount: number;
  resolvedCount: number;
  tradeableCount: number;
};
let lastSuccessfulFeed: { at: number; feed: Feed } | null = null;

const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const COLLATERAL = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const PAGE_SIZE = 40;
const CLIENT_CACHE_MS = 20_000;

function toMicro(value: string) {
  if (!/^\d+(\.\d{0,6})?$/.test(value)) throw new Error("Enter an amount with up to 6 decimal places.");
  const [whole, fraction = ""] = value.split(".");
  const raw = BigInt(whole) * BigInt(1_000_000) + BigInt((fraction + "000000").slice(0, 6));
  if (raw <= BigInt(0) || raw > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Amount must be positive and within the supported range.");
  return Number(raw);
}

function display(raw: number) {
  return (raw / 1e6).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 });
}

function assetTags(name: string) {
  const matches = name.match(/\b[A-Z]{3}\/[A-Z]{3}\b|\b[A-Z]{6}\b/g) || [];
  return [...new Set(matches.map((value) => value.includes("/") ? value : value.slice(0, 3) + "/" + value.slice(3)))];
}

export function MarketsLive() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [asset, setAsset] = useState("all");
  const [page, setPage] = useState(0);
  const activeRequest = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/markets", { cache: "no-store", signal: controller.signal });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || payload.error || payload.status || "Devnet market discovery failed.");
      if (!Array.isArray(payload.markets)) throw new Error("Market API returned an invalid market list.");
      if (activeRequest.current !== controller) return;
      const nextFeed: Feed = {
        items: payload.markets,
        discoveryComplete: Boolean(payload.discoveryComplete),
        discoveryError: payload.discoveryError,
        unresolvedCount: Number(payload.unresolvedCount) || 0,
        expiredUnresolvedCount: Number(payload.expiredUnresolvedCount) || 0,
        resolvedCount: Number(payload.resolvedCount) || 0,
        tradeableCount: Number(payload.tradeableCount) || 0,
      };
      lastSuccessfulFeed = { at: Date.now(), feed: nextFeed };
      setFeed(nextFeed);
      setPage(0);
    } catch (cause) {
      if (controller.signal.aborted || activeRequest.current !== controller) return;
      setError(cause instanceof Error ? cause.message : "Devnet market discovery failed.");
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (lastSuccessfulFeed && Date.now() - lastSuccessfulFeed.at < CLIENT_CACHE_MS) setFeed(lastSuccessfulFeed.feed);
    void load();
    return () => activeRequest.current?.abort();
  }, [load]);

  const all = feed?.items || [];
  const assets = useMemo(() => [...new Set(all.flatMap((market) => assetTags(market.name)))].sort(), [all]);
  const filtered = useMemo(() => all.filter((market) => {
    const resolved = market.resolved || market.winningSide !== 0;
    const expired = Number(market.endTs) <= Date.now() / 1000;
    const state = resolved ? "resolved" : expired ? "expired" : "unresolved";
    return (status === "all" || status === state)
      && (asset === "all" || assetTags(market.name).includes(asset))
      && (!search || [market.name, market.address, market.marketId].join(" ").toLowerCase().includes(search.toLowerCase()));
  }), [all, asset, search, status]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageMarkets = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const openMarkets = pageMarkets.filter((market) => !market.resolved && market.winningSide === 0 && Number(market.endTs) > Date.now() / 1000);
  const closedMarkets = pageMarkets.filter((market) => market.resolved || market.winningSide !== 0 || Number(market.endTs) <= Date.now() / 1000);
  const firstResult = filtered.length ? currentPage * PAGE_SIZE + 1 : 0;
  const lastResult = Math.min((currentPage + 1) * PAGE_SIZE, filtered.length);

  return <>
    <div className="eyebrow">EVENTRA / MARKETS · SOLANA DEVNET</div>
    <h1 className="page-title">Markets</h1>
    <p className="page-subtitle">All market accounts discovered by the official PREDICT pm-AMM SDK. Search and filters use returned account data.</p>

    {feed === null && error && <div className="empty-state">
      <strong>Live market discovery unavailable.</strong>
      <p>{error}</p>
      <button className="connect" disabled={loading} onClick={() => void load()}>{loading ? "Retrying…" : "Retry discovery"}</button>
    </div>}
    {feed === null && !error && <div className="empty-state">{loading ? "Discovering PREDICT market accounts on Solana Devnet…" : "Market discovery has not started."}</div>}

    {feed && <>
      {error && <div className="notice">Refresh failed; showing the last successful market response. {error}</div>}
      <div className="market-filters">
        <input aria-label="Search markets" placeholder="Search questions, IDs or addresses" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
        <select aria-label="Filter market status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}>
          <option value="all">All statuses</option><option value="unresolved">Unresolved / open</option><option value="expired">Expired / unresolved</option><option value="resolved">Resolved</option>
        </select>
        <select aria-label="Filter market asset" value={asset} onChange={(event) => { setAsset(event.target.value); setPage(0); }}>
          <option value="all">All detected assets</option>{assets.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <button className="connect" disabled={loading} onClick={() => void load()}>{loading ? "Refreshing…" : "Refresh"}</button>
      </div>
      <div className="feed-summary">
        {feed.discoveryComplete ? `${all.length.toLocaleString()} actual markets discovered` : `Showing ${all.length.toLocaleString()} returned account(s); global discovery incomplete`}
        {` · ${feed.unresolvedCount.toLocaleString()} open · ${feed.expiredUnresolvedCount.toLocaleString()} expired unresolved · ${feed.resolvedCount.toLocaleString()} resolved · ${feed.tradeableCount.toLocaleString()} tradeable`}
        {feed.discoveryError ? ` · Discovery warning: ${feed.discoveryError}` : ""}
      </div>
      {loading && <div className="notice">Refreshing market accounts… the last successful response remains visible.</div>}
      {filtered.length > 0 && <div className="pagination" aria-label="Market result pages">
        <span>Showing {firstResult.toLocaleString()}–{lastResult.toLocaleString()} of {filtered.length.toLocaleString()}</span>
        <div><button className="connect" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button><span>Page {currentPage + 1} of {pageCount}</span><button className="connect" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}>Next</button></div>
      </div>}
      {openMarkets.length > 0 && <>
        <h2 className="market-group-title">Open markets on this page <span>{openMarkets.length}</span></h2>
        <div className="market-list">{openMarkets.map((market) => <MarketCard key={market.address} market={market} />)}</div>
      </>}
      {closedMarkets.length > 0 && <>
        <h2 className="market-group-title">Expired and resolved on this page <span>{closedMarkets.length}</span></h2>
        <div className="market-list">{closedMarkets.map((market) => <MarketCard key={market.address} market={market} />)}</div>
      </>}
      {filtered.length === 0 && <div className="empty-state">No discovered markets match these filters.</div>}
      {!feed.discoveryComplete && <div className="notice">Global market discovery is incomplete. Targeted PDA results do not stand in for the full market feed.</div>}
    </>}
    <div className="notice">Devnet test tokens have no monetary value. Resolution is manual by the market creator; there is no automatic oracle.</div>
  </>;
}

function MarketCard({ market }: { market: Market }) {
  const [activeMarket, setActiveMarket] = useState(market);
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<"yes" | "no">("yes");
  useEffect(() => setActiveMarket(market), [market]);
  const ended = Date.now() >= Number(activeMarket.endTs) * 1000;
  const resolved = activeMarket.resolved || activeMarket.winningSide !== 0;
  const canTrade = activeMarket.tradeable && !ended && !resolved;
  const state = resolved ? `Resolved ${market.winningSide === 1 ? "YES" : "NO"}` : ended ? "Expired · awaiting creator resolution" : "Unresolved · creator authority";

  return <article className="market-card">
    <div className="market-row">
      <div className="market-info">
        <span>VERIFIED ON-CHAIN · MARKET {activeMarket.marketId} · {activeMarket.address.slice(0, 6)}…{activeMarket.address.slice(-5)}</span>
        <h3>{activeMarket.name}</h3>
        <small>{state} · Closes {new Date(Number(activeMarket.endTs) * 1000).toLocaleString()}</small>
        <small>Collateral {activeMarket.collateralMint} · YES {activeMarket.yesMint} · NO {activeMarket.noMint}</small>
      </div>
      <button disabled={!canTrade} className="side-option yes-option" onClick={() => { setSide("yes"); setOpen(true); }}>YES</button>
      <button disabled={!canTrade} className="side-option no-option" onClick={() => { setSide("no"); setOpen(true); }}>NO</button>
      <button className="trade-link" onClick={() => setOpen(!open)}>{open ? "Close" : "Details / trade"}</button>
    </div>
    {open && <TradePanel market={activeMarket} side={side} setSide={setSide} disabled={!canTrade} onMarketRefreshed={setActiveMarket} />}
  </article>;
}

type ExecutionCosts = { networkFeeLamports: number; ataRentLamports: number; missingAtaCount: number; requiredLamports: number };

function TradePanel({ market, side, setSide, disabled, onMarketRefreshed }: { market: Market; side: "yes" | "no"; setSide: (side: "yes" | "no") => void; disabled: boolean; onMarketRefreshed: (market: Market) => void }) {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const { publicKey, connected } = useWallet();
  const [amount, setAmount] = useState("5");
  const [quote, setQuote] = useState<SwapQuote | null>(null);
  const [quotedMin, setQuotedMin] = useState(0);
  const [executionCosts, setExecutionCosts] = useState<ExecutionCosts | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [walletError, setWalletError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [signature, setSignature] = useState("");
  const submission = useRef(false);
  const client = useMemo(() => wallet ? PmAmmClient.fromProvider(new AnchorProvider(connection, wallet, { commitment: "confirmed" }), PROGRAM, COLLATERAL) : null, [connection, wallet]);

  useEffect(() => {
    if (!connected || !publicKey) { setSolBalance(null); setBalance(null); setWalletError(""); return; }
    let active = true;
    void (async () => {
      try {
        if (await connection.getGenesisHash() !== DEVNET_GENESIS) throw new Error("Wallet RPC is not connected to Solana Devnet.");
        const [lamports, token] = await Promise.all([
          connection.getBalance(publicKey, "confirmed"),
          connection.getTokenAccountBalance(getAssociatedTokenAddressSync(COLLATERAL, publicKey), "confirmed").catch(() => null),
        ]);
        if (active) { setSolBalance(lamports); setBalance(Number(token?.value.amount ?? 0)); setWalletError(""); }
      } catch (cause) {
        if (active) { setSolBalance(null); setBalance(null); setWalletError(cause instanceof Error ? cause.message : "Could not read Devnet wallet balances."); }
      }
    })();
    return () => { active = false; };
  }, [connection, connected, publicKey]);

  async function assertDevnetWallet() {
    if (!connected || !publicKey || !wallet || !client) throw new Error("Connect Phantom on Solana Devnet first.");
    if (!wallet.publicKey.equals(publicKey)) throw new Error("Connected wallet key does not match the transaction signer. Reconnect Phantom.");
    const genesis = await connection.getGenesisHash();
    if (genesis !== DEVNET_GENESIS) throw new Error("RPC cluster verification failed. Refusing to quote or trade outside Solana Devnet.");
  }

  async function getFresh() {
    await assertDevnetWallet();
    if (!client) throw new Error("Connect Phantom on Solana Devnet first.");
    const fresh = await client.fetchMarket(new PublicKey(market.address));
    if (!fresh) throw new Error("Market account no longer exists.");
    if (fresh.resolved || fresh.winningSide !== 0 || fresh.endTs.toNumber() <= Math.floor(Date.now() / 1000)) throw new Error("Market has expired or resolved; trading is disabled.");
    if (!fresh.collateralMint.equals(COLLATERAL)) throw new Error("This trading panel supports PREDICT Devnet mUSDC collateral only.");
    if (fresh.yesMint.equals(PublicKey.default) || fresh.noMint.equals(PublicKey.default) || fresh.yesMint.equals(fresh.noMint)) throw new Error("Market has invalid YES/NO token mints.");
    const marketPda = new PublicKey(market.address);
    if (!fresh.yesMint.equals(client.yesMint(marketPda)) || !fresh.noMint.equals(client.noMint(marketPda))) throw new Error("Market token mints do not match the SDK-derived swap accounts.");
    if (fresh.reserveYes.isZero() || fresh.reserveNo.isZero() || fresh.lZero.isZero()) throw new Error("Market account has no active liquidity and is not tradeable.");
    const [collateralInfo, yesInfo, noInfo] = await Promise.all([getMint(connection, fresh.collateralMint), getMint(connection, fresh.yesMint), getMint(connection, fresh.noMint)]);
    if (collateralInfo.decimals !== 6 || yesInfo.decimals !== 6 || noInfo.decimals !== 6) throw new Error("Market token decimals do not match the SDK's six-decimal quote units.");
    return fresh;
  }

  async function estimateExecutionCosts(fresh: Awaited<ReturnType<typeof getFresh>>): Promise<ExecutionCosts> {
    if (!publicKey) throw new Error("Connect Phantom before estimating transaction costs.");
    const specs = [
      { mint: fresh.yesMint, owner: publicKey, offCurve: false },
      { mint: fresh.noMint, owner: publicKey, offCurve: false },
      { mint: fresh.collateralMint, owner: publicKey, offCurve: false },
      { mint: fresh.collateralMint, owner: PROTOCOL_DAO, offCurve: true },
      ...(!fresh.authority.equals(publicKey) ? [{ mint: fresh.collateralMint, owner: fresh.authority, offCurve: true }] : []),
    ];
    const ataKeys = [...new Map(specs.map((spec) => {
      const ata = getAssociatedTokenAddressSync(spec.mint, spec.owner, spec.offCurve);
      return [ata.toBase58(), ata] as const;
    })).values()];
    const accounts = await connection.getMultipleAccountsInfo(ataKeys, "confirmed");
    const missingAtaCount = accounts.filter((account) => account === null).length;
    const ataRentLamports = missingAtaCount ? missingAtaCount * await connection.getMinimumBalanceForRentExemption(AccountLayout.span, "confirmed") : 0;
    const blockhash = await connection.getLatestBlockhash("confirmed");
    const feeMessage = new TransactionMessage({
      payerKey: publicKey,
      recentBlockhash: blockhash.blockhash,
      instructions: [ComputeBudgetProgram.setComputeUnitLimit({ units: CU.HEAVY })],
    }).compileToLegacyMessage();
    const fee = await connection.getFeeForMessage(feeMessage, "confirmed");
    if (fee.value === null) throw new Error("Devnet RPC could not estimate the transaction network fee.");
    return { networkFeeLamports: fee.value, ataRentLamports, missingAtaCount, requiredLamports: fee.value + ataRentLamports };
  }

  async function makeQuote() {
    setBusy(true); setMessage(""); setSignature(""); setQuote(null); setExecutionCosts(null);
    try {
      await assertDevnetWallet();
      if (!publicKey) throw new Error("Connect Phantom on Solana Devnet first.");
      const amountMicro = toMicro(amount);
      const fresh = await getFresh();
      const direction: SwapDirection = side === "yes" ? "usdcToYes" : "usdcToNo";
      const nextQuote = quoteSwap(fresh, direction, amountMicro);
      if (nextQuote.out <= 0) throw new Error("Fresh PREDICT quote returned no output; this market is not tradeable for this amount.");
      const minimum = minOutput(nextQuote);
      const ata = getAssociatedTokenAddressSync(COLLATERAL, publicKey);
      const [tokenAccount, lamports, costs] = await Promise.all([
        connection.getTokenAccountBalance(ata, "confirmed").catch(() => null),
        connection.getBalance(publicKey, "confirmed"),
        estimateExecutionCosts(fresh),
      ]);
      const available = Number(tokenAccount?.value.amount ?? 0);
      setBalance(available);
      setSolBalance(lamports);
      setExecutionCosts(costs);
      setQuote(nextQuote); setQuotedMin(minimum);
      if (amountMicro > available) setMessage(`Quote is shown for review, but available mUSDC (${display(available)}) is below the ${display(amountMicro)} input. Add Devnet mUSDC before trading.`);
      else if (lamports < costs.requiredLamports) setMessage(`Quote is shown for review, but SOL is below the estimated ${ (costs.requiredLamports / 1e9).toFixed(6) } SOL needed for network fee and ${costs.missingAtaCount} associated token account creation(s).`);
      else setMessage("Fresh quote and transaction-cost estimate loaded from Devnet. Review before signing.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Quote failed.");
    } finally { setBusy(false); }
  }

  async function confirmTrade() {
    if (submission.current) return;
    submission.current = true; setBusy(true); setMessage("");
    try {
      if (!quote || !client || !publicKey || !connected) throw new Error("Connect wallet and request a fresh quote first.");
      await assertDevnetWallet();
      const amountMicro = toMicro(amount);
      const fresh = await getFresh();
      const direction: SwapDirection = side === "yes" ? "usdcToYes" : "usdcToNo";
      const current = quoteSwap(fresh, direction, amountMicro);
      const currentMinimum = minOutput(current);
      if (current.out !== quote.out || currentMinimum !== quotedMin) {
        setQuote(current); setQuotedMin(currentMinimum);
        setMessage("Market quote changed. Review the refreshed quote, then confirm again.");
        return;
      }
      const ata = getAssociatedTokenAddressSync(COLLATERAL, publicKey);
      const [tokenAccount, solLamports, costs] = await Promise.all([
        connection.getTokenAccountBalance(ata, "confirmed").catch(() => null),
        connection.getBalance(publicKey, "confirmed"),
        estimateExecutionCosts(fresh),
      ]);
      const available = Number(tokenAccount?.value.amount ?? 0);
      setBalance(available); setSolBalance(solLamports);
      setExecutionCosts(costs);
      if (amountMicro > available) throw new Error(`Insufficient mUSDC. Available: ${display(available)}.`);
      if (solLamports < costs.requiredLamports) throw new Error(`Insufficient SOL for the estimated network fee plus ${costs.missingAtaCount} associated token account creation(s). Need about ${(costs.requiredLamports / 1e9).toFixed(6)} SOL; available ${(solLamports / 1e9).toFixed(6)} SOL.`);
      setMessage("Waiting for Phantom transaction approval…");
      const txSignature = await client.send.swap(new PublicKey(market.address), direction, amountMicro, currentMinimum);
      const confirmation = await connection.confirmTransaction(txSignature, "confirmed");
      if (confirmation.value.err) throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
      const status = await connection.getSignatureStatus(txSignature, { searchTransactionHistory: true });
      if (!status.value || status.value.err || !(status.value.confirmationStatus === "confirmed" || status.value.confirmationStatus === "finalized")) throw new Error("Transaction signature returned but confirmed status could not be verified.");
      setSignature(txSignature); setMessage("Transaction confirmed on Solana Devnet."); setQuote(null); setExecutionCosts(null);
      const refreshes = await Promise.allSettled([
        connection.getBalance(publicKey, "confirmed"),
        connection.getTokenAccountBalance(ata, "confirmed"),
        client.fetchMarket(new PublicKey(market.address)),
      ]);
      const [solResult, tokenResult, marketResult] = refreshes;
      if (solResult.status === "fulfilled") setSolBalance(solResult.value);
      if (tokenResult.status === "fulfilled") setBalance(Number(tokenResult.value.value.amount));
      if (marketResult.status === "fulfilled" && marketResult.value) {
        const updated = marketResult.value;
        onMarketRefreshed({
          ...market,
          resolved: updated.resolved,
          winningSide: updated.winningSide,
          endTs: updated.endTs.toString(),
          collateralMint: updated.collateralMint.toBase58(),
          yesMint: updated.yesMint.toBase58(),
          noMint: updated.noMint.toBase58(),
          tradeable: !updated.resolved && updated.winningSide === 0 && updated.endTs.toNumber() > Math.floor(Date.now() / 1000) && !updated.reserveYes.isZero() && !updated.reserveNo.isZero() && !updated.lZero.isZero() && updated.collateralMint.equals(COLLATERAL),
        });
      }
      if (refreshes.some((result) => result.status === "rejected") || (marketResult.status === "fulfilled" && !marketResult.value)) {
        setMessage("Transaction confirmed on Solana Devnet, but one or more post-trade balance/market refreshes failed.");
      } else {
        setMessage("Transaction confirmed on Solana Devnet. Wallet balances and this market have been refreshed.");
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Trade failed.");
    } finally { submission.current = false; setBusy(false); }
  }

  const reviewAmount = quote ? (() => { try { return toMicro(amount); } catch { return Number.MAX_SAFE_INTEGER; } })() : 0;
  const confirmBlocked = !quote || !executionCosts || balance === null || solBalance === null
    || balance < reviewAmount || solBalance < executionCosts.requiredLamports;

  return <div className="trade-panel">
    <div className="trade-panel-head"><div><b>TRADE THIS MARKET</b><small>Solana Devnet · mUSDC test tokens</small></div>
      <span className={connected ? "wallet-state on" : "wallet-state"}>{connected ? `CONNECTED ${publicKey?.toBase58().slice(0, 4)}…${publicKey?.toBase58().slice(-4)}` : "WALLET NOT CONNECTED"}</span>
    </div>
    {connected && publicKey && <p className="trade-message">Transaction signer: <code style={{ overflowWrap: "anywhere" }}>{publicKey.toBase58()}</code></p>}
    <div className="trade-controls"><div className="side-select">
      <button className={side === "yes" ? "side-option yes-option chosen" : "side-option yes-option"} onClick={() => { setSide("yes"); setQuote(null); }}>BUY YES</button>
      <button className={side === "no" ? "side-option no-option chosen" : "side-option no-option"} onClick={() => { setSide("no"); setQuote(null); }}>BUY NO</button>
    </div><label className="amount-label">AMOUNT <span>mUSDC</span><input inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setQuote(null); }} placeholder="5.00" /></label></div>
    <div className="balance-line">Available SOL: {solBalance === null ? "Unavailable" : (solBalance / 1e9).toFixed(6)} · Available mUSDC: {balance === null ? "Unavailable" : display(balance)}</div>
    {walletError && <p className="trade-message">Wallet balance check failed: {walletError}</p>}
    {quote && executionCosts && <div className="quote-box">
      <small>MARKET REVIEW: {market.name}</small>
      <span>INPUT <b>{display(reviewAmount)} mUSDC</b></span>
      <span>EXPECTED {side.toUpperCase()} TOKENS <b>{display(quote.out)}</b></span>
      <span>MINIMUM OUTPUT <b>{display(quotedMin)}</b></span>
      <span>ESTIMATED PROTOCOL FEE <b>{display(quote.fee)} mUSDC</b></span>
      <span>ESTIMATED NETWORK FEE <b>{(executionCosts.networkFeeLamports / 1e9).toFixed(6)} SOL</b></span>
      <span>ESTIMATED TOKEN-ACCOUNT RENT <b>{(executionCosts.ataRentLamports / 1e9).toFixed(6)} SOL</b></span>
      <small>1% slippage tolerance. SDK uses a 1.4M compute-unit limit and sets no priority-fee price. {executionCosts.missingAtaCount} required associated token account(s) would be created if still absent.</small>
    </div>}
    <div className="trade-actions"><button className="connect" disabled={busy || disabled} onClick={() => void makeQuote()}>{busy ? "Working…" : "Get fresh quote"}</button>
      {quote && <button className="confirm-trade" disabled={busy || disabled || confirmBlocked} onClick={() => void confirmTrade()}>{busy ? "Waiting…" : "Confirm & sign in Phantom"}</button>}
    </div>
    {message && <p className="trade-message">{message}</p>}
    {signature && <a className="explorer-link" href={`https://explorer.solana.com/tx/${signature}?cluster=devnet`} target="_blank" rel="noreferrer">Confirmed transaction · {signature.slice(0, 8)}… view on Solana Explorer ↗</a>}
    <div className="trade-warning">Devnet only. Test tokens have no monetary value. Confirm opens Phantom for a separate transaction signed by your wallet; no trade is sent before approval.</div>
    {disabled && <div className="trade-message">Market is closed or has no active liquidity. Trading is unavailable.</div>}
  </div>;
}
