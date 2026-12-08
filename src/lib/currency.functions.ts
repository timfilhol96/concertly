import { createServerFn } from "@tanstack/react-start";

// Today's exchange rates for adding up ticket prices paid in different
// currencies. Fetched server-side (no API key, no CORS worries) and kept in
// memory for a few hours per server instance.

export type FxRates = {
  /** Units of each currency per 1 USD. */
  rates: Record<string, number>;
  /** When the source last updated, ISO date. */
  asOf: string | null;
};

const TTL_MS = 6 * 60 * 60 * 1000;
let cache: { at: number; value: FxRates } | null = null;

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

async function loadRates(): Promise<FxRates> {
  // open.er-api.com covers ~160 currencies; Frankfurter (ECB) is the fallback.
  try {
    const j = (await fetchJson("https://open.er-api.com/v6/latest/USD")) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_utc?: string;
    };
    if (j.result === "success" && j.rates) {
      return {
        rates: j.rates,
        asOf: j.time_last_update_utc ? new Date(j.time_last_update_utc).toISOString() : null,
      };
    }
  } catch {
    // Try the next source.
  }
  const j = (await fetchJson("https://api.frankfurter.app/latest?from=USD")) as {
    rates?: Record<string, number>;
    date?: string;
  };
  if (!j.rates) throw new Error("No exchange rates");
  return { rates: { USD: 1, ...j.rates }, asOf: j.date ?? null };
}

export const getFxRates = createServerFn({ method: "GET" }).handler(async (): Promise<FxRates> => {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
  const value = await loadRates();
  cache = { at: Date.now(), value };
  return value;
});
