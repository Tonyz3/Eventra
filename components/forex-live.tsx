"use client";

import { useEffect, useState } from "react";

type PairRow = { pair: string; rate: number; date: string; changePct: number | null; points: { date: string; rate: number }[] };
type FxPayload = { source: string; quality: string; updatedAt: string; rows: PairRow[]; error?: string };

export function ForexLive() {
  const [data, setData] = useState<FxPayload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function refresh() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/forex", { cache: "no-store" });
      const payload = await response.json() as FxPayload;
      if (!response.ok) throw new Error(payload.error || "Could not retrieve reference rates.");
      setData(payload);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not retrieve reference rates."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);
  return <>
    <div className="eyebrow">EVENTRA / FOREIGN EXCHANGE</div>
    <h1 className="page-title">Forex</h1>
    <p className="page-subtitle">Major currency pairs with daily reference rates and a 30-day history.</p>
    <div className="notice">Reference data only. These rates are published daily by central banks and other official sources; they are delayed and are not executable or live trading quotes.</div>
    <div className="data-toolbar"><span>{data ? `${data.source} · observations dated ${data.rows[0]?.date || "n/a"}` : "Provider: Frankfurter"}</span><button className="connect" disabled={loading} onClick={() => void refresh()}>{loading ? "Loading..." : "Refresh rates"}</button></div>
    {error && <div className="empty-state"><strong>Reference rates unavailable.</strong><p>{error}</p></div>}
    {!data && !error && <div className="empty-state">Loading verified currency reference rates...</div>}
    {data && <div className="fx-grid">{data.rows.map((row) => <article className="fx-card" key={row.pair}>
      <div className="fx-card-head"><div><span className="eyebrow">FX PAIR</span><h2>{row.pair}</h2></div><span className={row.changePct !== null && row.changePct >= 0 ? "change positive" : "change negative"}>{row.changePct === null ? "n/a" : `${row.changePct >= 0 ? "+" : ""}${row.changePct.toFixed(2)}%`}<small>30D</small></span></div>
      <strong className="fx-rate">{row.rate.toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 6 })}</strong>
      <Sparkline points={row.points.map((point) => point.rate)} />
      <div className="fx-foot"><span>{row.points.length} daily observations</span><span>As of {row.date}</span></div>
    </article>)}</div>}
    {data && <p className="provider-note">Source: <a href="https://frankfurter.dev/" target="_blank" rel="noreferrer">Frankfurter API</a>. Rates are blended from official central-bank/provider data. Last checked {new Date(data.updatedAt).toLocaleString()}.</p>}
  </>;
}

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return <div className="sparkline-empty">Not enough history to draw a trend.</div>;
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const path = points.map((value, index) => `${index ? "L" : "M"}${(index / (points.length - 1)) * 100},${30 - ((value - min) / span) * 26}`).join(" ");
  return <svg className="sparkline" viewBox="0 0 100 34" preserveAspectRatio="none" aria-label="Daily reference rate history over 30 days" role="img"><path d={path} fill="none" stroke="#6e9e82" strokeWidth="1.4" vectorEffect="non-scaling-stroke" /></svg>;
}
