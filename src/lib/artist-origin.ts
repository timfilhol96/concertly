// Client side of artist origins: which country each artist comes from.
// Answers are kept in localStorage so they're instant on the next visit, and
// artists not known yet are looked up a few at a time (MusicBrainz is slow).

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getArtistOrigins } from "@/lib/artist-origin.functions";
import { nameKey } from "@/lib/music-match";

const STORE_KEY = "concertly-artist-origins";

type Origins = Record<string, string | null>;

function loadStore(): Origins {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Origins) : {};
  } catch {
    return {};
  }
}

function saveStore(o: Origins) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(o));
  } catch {
    // Storage full or blocked: the answers still live in the query cache.
  }
}

/** Country codes for these artists, filled in as they're looked up. */
export function useArtistOrigins(artists: string[]) {
  const names = useMemo(() => {
    const seen = new Map<string, string>();
    for (const a of artists) {
      const k = nameKey(a);
      if (k && !seen.has(k)) seen.set(k, a);
    }
    return [...seen.values()].sort();
  }, [artists]);

  const q = useQuery({
    queryKey: ["artist-origins", names.join("\u0000")],
    enabled: names.length > 0,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const known = loadStore();
      const unknown = names.filter((n) => !(nameKey(n) in known));
      if (unknown.length === 0) return { origins: known, pending: 0, stalled: false };
      const res = await getArtistOrigins({ data: { artists: unknown } });
      Object.assign(known, res.origins);
      saveStore(known);
      return { origins: known, pending: res.pending, stalled: res.pending === unknown.length };
    },
    // Keep going until every artist has been looked up, slower when
    // MusicBrainz is turning us away.
    refetchInterval: (query) => {
      const d = query.state.data;
      if (!d?.pending) return false;
      return d.stalled ? 30_000 : 1000;
    },
  });

  const origins = q.data?.origins ?? {};
  return {
    origins,
    pending: q.data?.pending ?? 0,
    loading: q.isLoading,
    originOf: (artist: string): string | null => origins[nameKey(artist)] ?? null,
  };
}

/** "GB" -> "🇬🇧" */
export function flagEmoji(code: string): string {
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

// Short forms for names too long for a ticket field.
const SHORT_NAMES: Record<string, string> = {
  US: "USA",
  GB: "UK",
  AE: "UAE",
  CD: "DR Congo",
  BA: "Bosnia",
};

let regionNames: Intl.DisplayNames | null = null;
/** "GB" -> "United Kingdom"; with short, "GB" -> "UK". */
export function countryName(code: string, short = false): string {
  if (short && SHORT_NAMES[code]) return SHORT_NAMES[code];
  try {
    regionNames ??= new Intl.DisplayNames(["en"], { type: "region" });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}
