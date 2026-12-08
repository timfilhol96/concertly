import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { SITE_URL } from "@/lib/site";
import { nameKey } from "./music-match";

// Where an artist comes from, as an ISO 3166-1 alpha-2 code ("GB", "US"),
// looked up on MusicBrainz by name. Answers are cached for everyone in the
// artist_origins table, so each artist is looked up once.

const Input = z.object({ artists: z.array(z.string().min(1).max(200)).max(1000) });

// MusicBrainz allows about one request a second; each call resolves a few
// artists and reports how many are left, and the client calls again.
const LOOKUPS_PER_CALL = 5;
const GAP_MS = 1100;

export type ArtistOrigins = {
  /** nameKey(artist) -> country code, or null when MusicBrainz has none. */
  origins: Record<string, string | null>;
  /** Artists not looked up yet. */
  pending: number;
};

type MbArtist = {
  id?: string;
  name?: string;
  score?: number;
  country?: string;
  area?: { name?: string; "iso-3166-1-codes"?: string[] };
  "begin-area"?: { name?: string };
};

async function lookupCountry(
  artist: string,
): Promise<{ ok: true; country: string | null; mbid: string | null } | { ok: false }> {
  const query = `artist:"${artist.replace(/["\\]/g, " ")}"`;
  try {
    const res = await fetch(
      `https://musicbrainz.org/ws/2/artist/?query=${encodeURIComponent(query)}&limit=5&fmt=json`,
      { headers: { "User-Agent": `Concertly/1.0 (${SITE_URL})`, Accept: "application/json" } },
    );
    // 503 means we're being rate limited: try again on a later call.
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as { artists?: MbArtist[] };
    const key = nameKey(artist);
    const candidates = (json.artists ?? []).filter((a) => (a.score ?? 0) >= 85);
    const best = candidates.find((a) => a.name && nameKey(a.name) === key) ?? candidates[0];
    const code = best?.country ?? best?.area?.["iso-3166-1-codes"]?.[0] ?? null;
    // XW (worldwide) and XE (Europe) aren't countries.
    const country = code && /^[A-Z]{2}$/.test(code) && !code.startsWith("X") ? code : null;
    return { ok: true, country, mbid: best?.id ?? null };
  } catch {
    return { ok: false };
  }
}

export const getArtistOrigins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => Input.parse(input))
  .handler(async ({ data }): Promise<ArtistOrigins> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const byKey = new Map<string, string>();
    for (const a of data.artists) {
      const k = nameKey(a);
      if (k && !byKey.has(k)) byKey.set(k, a);
    }
    const keys = [...byKey.keys()];
    const origins: Record<string, string | null> = {};

    // The cache may not exist yet (before the migration runs): carry on
    // without it, looking artists up directly.
    let cacheOk = true;
    for (let i = 0; i < keys.length; i += 200) {
      const { data: rows, error } = await supabaseAdmin
        .from("artist_origins")
        .select("artist_key, country_code")
        .in("artist_key", keys.slice(i, i + 200));
      if (error) {
        cacheOk = false;
        break;
      }
      for (const r of rows ?? []) origins[r.artist_key] = r.country_code;
    }

    const missing = keys.filter((k) => !(k in origins));
    let looked = 0;
    for (const k of missing.slice(0, LOOKUPS_PER_CALL)) {
      if (looked > 0) await new Promise((r) => setTimeout(r, GAP_MS));
      const name = byKey.get(k) as string;
      const res = await lookupCountry(name);
      if (!res.ok) break;
      looked++;
      origins[k] = res.country;
      if (cacheOk) {
        await supabaseAdmin.from("artist_origins").upsert({
          artist_key: k,
          artist_name: name,
          country_code: res.country,
          mbid: res.mbid,
        });
      }
    }
    return { origins, pending: missing.length - looked };
  });
