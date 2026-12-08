import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { nameKey } from "./music-match";
import { lookupCountry } from "./artist-origin-lookup";

// Where an artist comes from, as an ISO 3166-1 alpha-2 code ("GB", "US"),
// looked up on MusicBrainz by name, then on Wikidata when MusicBrainz has no
// country. When several artists share the name, the one whose genres match
// the show's genre wins. Answers are cached for everyone in the
// artist_origins table, so each artist is looked up once.

const Input = z.object({
  artists: z.array(z.string().min(1).max(200)).max(1000),
  /** artist name -> a genre logged for their shows, to tell namesakes apart. */
  genres: z.record(z.string(), z.string().max(200)).optional(),
});

// MusicBrainz allows about one request a second; each call resolves a few
// artists and reports how many are left, and the client calls again.
const LOOKUPS_PER_CALL = 3;
const GAP_MS = 1100;
// Answers cached before Wikidata and genre matching existed are looked up again.
const RECHECK_BEFORE = "2026-12-08T09:30:00Z";
export type ArtistOrigins = {
  /** nameKey(artist) -> country code, or null when MusicBrainz has none. */
  origins: Record<string, string | null>;
  /** Artists not looked up yet. */
  pending: number;
};

export const getArtistOrigins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => Input.parse(input))
  .handler(async ({ data }): Promise<ArtistOrigins> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const byKey = new Map<string, string>();
    const genreOf = new Map<string, string>();
    for (const [a, g] of Object.entries(data.genres ?? {})) if (g) genreOf.set(nameKey(a), g);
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
        .select("artist_key, country_code, looked_up_at")
        .in("artist_key", keys.slice(i, i + 200));
      if (error) {
        cacheOk = false;
        break;
      }
      for (const r of rows ?? [])
        if (r.looked_up_at >= RECHECK_BEFORE) origins[r.artist_key] = r.country_code;
    }

    const missing = keys.filter((k) => !(k in origins));
    let looked = 0;
    for (const k of missing.slice(0, LOOKUPS_PER_CALL)) {
      if (looked > 0) await new Promise((r) => setTimeout(r, GAP_MS));
      const name = byKey.get(k) as string;
      const res = await lookupCountry(name, genreOf.get(k));
      if (!res.ok) break;
      looked++;
      origins[k] = res.country;
      if (cacheOk) {
        await supabaseAdmin.from("artist_origins").upsert({
          artist_key: k,
          artist_name: name,
          country_code: res.country,
          mbid: res.mbid,
          looked_up_at: new Date().toISOString(),
        });
      }
    }
    return { origins, pending: missing.length - looked };
  });
