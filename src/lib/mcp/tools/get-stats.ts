import { currencyForCountry } from "@/lib/currency";
import { defineTool } from "@lovable.dev/mcp-js";
import { supabaseForUser, requireAuth } from "../supabase";
import { clusterNames, nameKey, samePlace } from "@/lib/music-match";

export default defineTool({
  name: "get_stats",
  title: "Concert stats",
  description: "Summary stats for the signed-in user: totals, top artists, top venues, top cities across attended shows.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_input, ctx) => {
    const unauth = requireAuth(ctx);
    if (unauth) return unauth;
    const sb = supabaseForUser(ctx);
    const { data, error } = await sb
      .from("concerts")
      .select("artist, venue, city, country, date, status, ticket_price, ticket_currency")
      .eq("user_id", ctx.getUserId()!)
      .eq("status", "attended");
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    const rows = data ?? [];
    // Merge spelling variants ("The O2"/"O2") so they count as one entry.
    const canonical = (key: "artist" | "venue" | "city") => {
      const same =
        key === "artist" ? (a: string, b: string) => nameKey(a) === nameKey(b) : samePlace;
      const map = clusterNames(
        rows.map((r) => (r[key] ?? "").trim()),
        same,
      );
      return rows.map((r) => map.get((r[key] ?? "").trim()) ?? "");
    };
    const names = { artist: canonical("artist"), venue: canonical("venue"), city: canonical("city") };
    const tally = (key: "artist" | "venue" | "city") => {
      const m = new Map<string, number>();
      for (const v of names[key]) {
        if (!v) continue;
        m.set(v, (m.get(v) ?? 0) + 1);
      }
      return [...m.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([name, count]) => ({ name, count }));
    };
    // Totals per currency: prices in different currencies don't add up.
    const spendByCurrency: Record<string, number> = {};
    for (const r of rows) {
      const p = Number(r.ticket_price) || 0;
      if (!p) continue;
      const cur = r.ticket_currency || currencyForCountry(r.country) || "USD";
      spendByCurrency[cur] = (spendByCurrency[cur] ?? 0) + p;
    }
    const stats = {
      total_attended: rows.length,
      unique_artists: new Set(names.artist).size,
      unique_venues: new Set(names.venue).size,
      unique_cities: new Set(names.city).size,
      spend_by_currency: spendByCurrency,
      top_artists: tally("artist"),
      top_venues: tally("venue"),
      top_cities: tally("city"),
    };
    return {
      content: [{ type: "text", text: JSON.stringify(stats) }],
      structuredContent: stats,
    };
  },
});
