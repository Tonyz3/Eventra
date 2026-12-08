"use client";

import { useEffect, useMemo, useState } from "react";

type EventRow = { CalendarId: string | number; Date: string; Country: string; Category: string; Event: string; Actual?: string; Previous?: string; Forecast?: string; Importance?: number | string; Currency?: string };
type CalendarPayload = { source: string; events: EventRow[]; error?: string };

export function CalendarLive() {
  const [data, setData] = useState<CalendarPayload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("all");
  const [currency, setCurrency] = useState("all");
  const [importance, setImportance] = useState("all");
  async function refresh() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/calendar", { cache: "no-store" });
      const payload = await response.json() as CalendarPayload;
      if (!response.ok) throw new Error(payload.error || "Calendar provider is unavailable.");
      setData(payload);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Calendar provider is unavailable."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);
  const currencies = useMemo(() => [...new Set(data?.events.map((event) => event.Currency).filter((value): value is string => Boolean(value)) || [])].sort(), [data]);
  const events = useMemo(() => (data?.events || []).filter((event) => {
    const released = Boolean(event.Actual) && event.Actual !== "";
    const level = Number(event.Importance) || 0;
    return (status === "all" || (status === "released" ? released : !released))
      && (currency === "all" || event.Currency === currency)
      && (importance === "all" || level >= Number(importance));
  }).sort((a, b) => Date.parse(a.Date) - Date.parse(b.Date)), [data, currency, importance, status]);
  return <>
    <div className="eyebrow">EVENTRA / MACRO EVENTS</div>
    <h1 className="page-title">Economic calendar</h1>
    <p className="page-subtitle">Scheduled releases for major economies, with actual, forecast and prior values when supplied by the source.</p>
    <div className="notice">Events and timestamps come from Trading Economics. Provider timestamps are shown as returned; the payload has no explicit timezone offset. Importance and result fields are displayed only when supplied by the provider.</div>
    <div className="market-filters calendar-filters">
      <select aria-label="Filter calendar event status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All events</option><option value="upcoming">Upcoming / not released</option><option value="released">Released</option></select>
      <select aria-label="Filter currency" value={currency} onChange={(event) => setCurrency(event.target.value)}><option value="all">All currencies</option>{currencies.map((item) => <option key={item}>{item}</option>)}</select>
      <select aria-label="Filter event importance" value={importance} onChange={(event) => setImportance(event.target.value)}><option value="all">All importance levels</option><option value="3">High importance</option><option value="2">Medium and high</option></select>
      <button className="connect" disabled={loading} onClick={() => void refresh()}>{loading ? "Refreshing..." : "Refresh calendar"}</button>
    </div>
    {error && <div className="empty-state"><strong>Verified calendar data unavailable.</strong><p>{error}</p>{error.includes("TRADING_ECONOMICS_API_KEY") && <p>Obtain a subscribed API key from Trading Economics, then add it to the server-only <code>.env.local</code> file. Restart the server to load it.</p>}</div>}
    {!data && !error && <div className="empty-state">{loading ? "Loading provider calendar..." : "No calendar data returned."}</div>}
    {data && <>
      <div className="feed-summary">{events.length} provider events · {data.source} · data is not fabricated</div>
      {events.length ? <div className="calendar-list">{events.map((event) => <article className="calendar-event" key={event.CalendarId}>
        <div className="calendar-time"><strong>{new Date(event.Date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong><span>{new Date(event.Date).toLocaleDateString([], { month: "short", day: "numeric" })}</span></div>
        <div className="calendar-main"><span>{event.Country}{event.Currency ? ` · ${event.Currency}` : ""} · {event.Category}</span><h2>{event.Event}</h2><small>Previous: {event.Previous || "—"} · Forecast: {event.Forecast || "—"} · Actual: {event.Actual || "—"}</small></div>
        <span className={`importance importance-${Number(event.Importance) || 0}`}>{Number(event.Importance) ? `Impact ${event.Importance}/3` : "Impact n/a"}</span>
      </article>)}</div> : <div className="empty-state">No provider events match these filters.</div>}
    </>}
    <p className="provider-note">Calendar provider: <a href="https://docs.tradingeconomics.com/economic_calendar/country/" target="_blank" rel="noreferrer">Trading Economics</a>. Access requires a subscribed API plan and server-side key.</p>
  </>;
}
