import { NextResponse } from "next/server";
import { Connection, PublicKey, type ConnectionConfig } from "@solana/web3.js";
import { PmAmmClient, type MarketAccount } from "@pm-amm/sdk";

export const dynamic = "force-dynamic";

const PROGRAM = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const COLLATERAL = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const TTL_MS = 20_000;
const endpoint = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const timedFetch: typeof fetch = (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(45_000) });

type MarketWire = {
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
  tradeable: boolean;
};
type ApiPayload = {
  source: "solana-devnet";
  program?: string;
  count?: number;
  unresolvedCount?: number;
  expiredUnresolvedCount?: number;
  resolvedCount?: number;
  tradeableCount?: number;
  discoveryComplete?: boolean;
  discoveryError?: string;
  targetError?: string;
  markets?: MarketWire[];
  error?: string;
  detail?: string;
  status?: string;
};
type ApiResult = { status: number; payload: ApiPayload };

let memo: { at: number; payload: ApiPayload } | null = null;
let discoveryInFlight: Promise<ApiResult> | null = null;

const json = (body: unknown, init?: ResponseInit) => {
  const response = NextResponse.json(body, init);
  response.headers.set("Content-Type", "application/json; charset=utf-8");
  return response;
};

const safeError = (cause: unknown) => {
  const message = cause instanceof Error ? cause.message : String(cause);
  return message.replaceAll(endpoint, "[configured RPC endpoint]").replace(/https?:\/\/\S+/g, "[RPC endpoint]");
};

function encode(market: MarketAccount, address: string): MarketWire {
  return {
    address,
    marketId: market.marketId.toString(),
    name: String.fromCharCode(...market.name).replace(/\0+$/, ""),
    startTs: market.startTs.toString(),
    endTs: market.endTs.toString(),
    resolved: market.resolved,
    winningSide: market.winningSide,
    authority: market.authority.toBase58(),
    collateralMint: market.collateralMint.toBase58(),
    yesMint: market.yesMint.toBase58(),
    noMint: market.noMint.toBase58(),
    tradeable: !market.resolved
      && market.winningSide === 0
      && market.endTs.toNumber() > Math.floor(Date.now() / 1000)
      && !market.reserveYes.isZero()
      && !market.reserveNo.isZero()
      && !market.lZero.isZero()
      && market.collateralMint.equals(COLLATERAL),
  };
}

async function discover(): Promise<ApiResult> {
  try {
    if (new URL(endpoint).protocol !== "https:") {
      return { status: 503, payload: { source: "solana-devnet", error: "SOLANA_RPC_URL must use HTTPS.", status: "RPC endpoint rejected before connection." } };
    }
  } catch {
    return { status: 503, payload: { source: "solana-devnet", error: "SOLANA_RPC_URL is not a valid URL.", status: "RPC endpoint rejected before connection." } };
  }

  const connection = new Connection(endpoint, { commitment: "confirmed", fetch: timedFetch } satisfies ConnectionConfig);
  try {
    if (await connection.getGenesisHash() !== DEVNET_GENESIS) {
      return { status: 503, payload: { source: "solana-devnet", error: "Configured RPC endpoint is not Solana Devnet.", status: "No market query was sent." } };
    }
  } catch (cause) {
    return { status: 503, payload: { source: "solana-devnet", error: "Could not verify Solana Devnet RPC identity.", detail: safeError(cause) } };
  }

  const client = PmAmmClient.readOnly(connection, PROGRAM, COLLATERAL);
  const configuredTarget = process.env.PREDICT_MARKET_PDA;
  let target: PublicKey | null = null;
  let targetError = "";
  if (configuredTarget) {
    try { target = new PublicKey(configuredTarget); }
    catch { targetError = "Configured PREDICT_MARKET_PDA is not a valid Solana public key."; }
  }

  const globalRead = (async () => {
    try { return await client.fetchAllMarkets(443); }
    catch {
      await new Promise((resolve) => setTimeout(resolve, 750));
      return client.fetchAllMarkets(443);
    }
  })();
  const [discoveryResult, targetResult] = await Promise.allSettled([
    globalRead,
    target ? client.fetchMarket(target) : Promise.resolve(null),
  ]);

  let markets: MarketWire[] = [];
  const discoveryComplete = discoveryResult.status === "fulfilled";
  const discoveryError = discoveryComplete ? "" : safeError(discoveryResult.reason);
  if (discoveryComplete) {
    markets = discoveryResult.value.map(({ publicKey, account }) => encode(account, publicKey.toBase58()));
  }

  if (configuredTarget && target) {
    if (targetResult.status === "rejected") targetError = safeError(targetResult.reason);
    else if (!targetResult.value) targetError = "Configured address does not contain a PREDICT market account.";
    else if (!markets.some((market) => market.address === target.toBase58())) markets.push(encode(targetResult.value, target.toBase58()));
  }

  if (!discoveryComplete && markets.length === 0) {
    const timedOut = /abort|timeout/i.test(discoveryError);
    return {
      status: timedOut ? 504 : 502,
      payload: {
        source: "solana-devnet",
        error: timedOut ? "PREDICT global market discovery timed out." : "PREDICT global market discovery failed.",
        detail: discoveryError,
        targetError: targetError || undefined,
        status: "No fallback market data is used.",
      },
    };
  }

  const now = Math.floor(Date.now() / 1000);
  const payload: ApiPayload = {
    source: "solana-devnet",
    program: PROGRAM.toBase58(),
    count: markets.length,
    unresolvedCount: markets.filter((market) => !market.resolved && market.winningSide === 0 && Number(market.endTs) > now).length,
    expiredUnresolvedCount: markets.filter((market) => !market.resolved && market.winningSide === 0 && Number(market.endTs) <= now).length,
    resolvedCount: markets.filter((market) => market.resolved || market.winningSide !== 0).length,
    tradeableCount: markets.filter((market) => market.tradeable).length,
    discoveryComplete,
    discoveryError: discoveryError || undefined,
    targetError: targetError || undefined,
    markets,
  };
  memo = { at: Date.now(), payload };
  return { status: 200, payload };
}

export async function GET() {
  if (memo && Date.now() - memo.at < TTL_MS) {
    return json(memo.payload, { headers: { "Cache-Control": "private, max-age=15, stale-while-revalidate=5", "X-Eventra-Cache": "HIT" } });
  }

  const isCoalesced = discoveryInFlight !== null;
  if (!discoveryInFlight) discoveryInFlight = discover();
  const activeDiscovery = discoveryInFlight;
  try {
    const result = await activeDiscovery;
    const headers = result.status === 200
      ? { "Cache-Control": "private, max-age=15, stale-while-revalidate=5", "X-Eventra-Cache": isCoalesced ? "COALESCED" : "MISS" }
      : { "Cache-Control": "no-store", "X-Eventra-Cache": isCoalesced ? "COALESCED" : "MISS" };
    return json(result.payload, { status: result.status, headers });
  } catch (cause) {
    return json({ source: "solana-devnet", error: "Unexpected PREDICT market discovery failure.", detail: safeError(cause) }, { status: 502, headers: { "Cache-Control": "no-store" } });
  } finally {
    if (discoveryInFlight === activeDiscovery) discoveryInFlight = null;
  }
}
