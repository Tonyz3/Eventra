import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 900;

const CURRENCIES = ["EUR", "GBP", "JPY", "CHF", "AUD", "CAD", "NZD"];
const PAIRS = ["EUR/USD", "GBP/USD", "USD/JPY", "USD/CHF", "AUD/USD", "USD/CAD", "NZD/USD"];
type FrankfurterRate = { date: string; base: string; quote: string; rate: number };
type PairRow = { pair: string; rate: number; date: string; changePct: number | null; points: { date: string; rate: number }[] };

function pairRate(pair: string, rates: FrankfurterRate[]) {
  const [base, quote] = pair.split("/");
  const usdRate = rates.find((row) => row.base === "USD" && row.quote === (base === "USD" ? quote : base));
  if (!usdRate || !Number.isFinite(usdRate.rate) || usdRate.rate <= 0) return null;
  return base === "USD" ? usdRate.rate : 1 / usdRate.rate;
}

export async function GET() {
  const to = new Date();
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - 30);
  const date = (value: Date) => value.toISOString().slice(0, 10);
  const url = new URL("https://api.frankfurter.dev/v2/rates");
  url.searchParams.set("base", "USD");
  url.searchParams.set("quotes", CURRENCIES.join(","));
  url.searchParams.set("from", date(from));
  url.searchParams.set("to", date(to));
  try {
    const response = await fetch(url, { next: { revalidate: 900 }, signal: AbortSignal.timeout(12_000), headers: { Accept: "application/json" } });
    if (!response.ok) return NextResponse.json({ error: "Frankfurter reference-rate service is unavailable.", status: response.status }, { status: 502 });
    const history = await response.json() as FrankfurterRate[];
    if (!Array.isArray(history) || history.length === 0) return NextResponse.json({ error: "The provider returned no reference rates for the requested period." }, { status: 502 });
    const rows: PairRow[] = PAIRS.flatMap((pair) => {
      const points = history.flatMap((item) => {
        const rate = pairRate(pair, [item]);
        return rate === null ? [] : [{ date: item.date, rate }];
      }).sort((a, b) => a.date.localeCompare(b.date));
      if (!points.length) return [];
      const first = points[0].rate;
      const latest = points[points.length - 1];
      return [{ pair, rate: latest.rate, date: latest.date, changePct: first ? ((latest.rate - first) / first) * 100 : null, points }];
    });
    return NextResponse.json({ source: "Frankfurter", quality: "daily reference rates; not live or executable quotes", updatedAt: new Date().toISOString(), rows }, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=300" } });
  } catch (cause) {
    const timedOut = cause instanceof Error && cause.name === "TimeoutError";
    return NextResponse.json({ error: timedOut ? "Reference-rate request timed out." : "Could not retrieve reference rates." }, { status: 502 });
  }
}
