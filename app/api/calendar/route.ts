import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const COUNTRIES = "united states,euro area,united kingdom,japan,switzerland,australia,canada,new zealand";
type TeEvent = { CalendarId: string | number; Date: string; Country: string; Category: string; Event: string; Actual?: string; Previous?: string; Forecast?: string; Importance?: number | string; Currency?: string; LastUpdate?: string };

function utcDate(date: Date) { return date.toISOString().slice(0, 10); }

export async function GET(request: NextRequest) {
  const key = process.env.TRADING_ECONOMICS_API_KEY;
  if (!key) return NextResponse.json({ error: "Economic calendar is not configured. Add a server-only TRADING_ECONOMICS_API_KEY from a subscribed Trading Economics API plan." }, { status: 503 });
  const today = new Date();
  const start = request.nextUrl.searchParams.get("from") || utcDate(today);
  const endDate = new Date(`${start}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(endDate.getTime())) return NextResponse.json({ error: "Use a valid from date in YYYY-MM-DD format." }, { status: 400 });
  endDate.setUTCDate(endDate.getUTCDate() + 14);
  const end = utcDate(endDate);
  const url = new URL(`https://api.tradingeconomics.com/calendar/country/${encodeURIComponent(COUNTRIES)}/${start}/${end}`);
  url.searchParams.set("c", key);
  url.searchParams.set("f", "json");
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { Accept: "application/json" }, cache: "no-store" });
    if (!response.ok) return NextResponse.json({ error: "Trading Economics did not return calendar data.", status: response.status }, { status: response.status === 401 || response.status === 403 ? 503 : 502 });
    const events = await response.json() as TeEvent[];
    if (!Array.isArray(events)) return NextResponse.json({ error: "Calendar provider returned an invalid response." }, { status: 502 });
    return NextResponse.json({ source: "Trading Economics", timezone: "Provider timestamps are shown as returned; the payload does not include an explicit timezone offset", from: start, to: end, events }, { headers: { "Cache-Control": "private, max-age=300, stale-while-revalidate=120" } });
  } catch {
    return NextResponse.json({ error: "Economic calendar provider request failed or timed out." }, { status: 502 });
  }
}
