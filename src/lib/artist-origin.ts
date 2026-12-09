// Client side of artist origins: which country each artist comes from.
// Answers are kept in localStorage so they're instant on the next visit, and
// artists not known yet are looked up a few at a time (MusicBrainz is slow).
// A country the person set themselves (artist_origin_overrides) always wins.

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getArtistOrigins } from "@/lib/artist-origin.functions";
import { nameKey } from "@/lib/music-match";

// v3: answers from before the Spotify-ID matching are dropped.
const STORE_KEY = "concertly-artist-origins-v3";
const OVERRIDES_KEY = ["artist-origin-overrides"] as const;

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

/** Countries this person set themselves: nameKey(artist) -> code. */
export function useOriginOverrides() {
  return useQuery({
    queryKey: OVERRIDES_KEY,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase
        .from("artist_origin_overrides")
        .select("artist_key, country_code");
      // Table missing or offline: no overrides, the lookups still show.
      if (error) return {};
      return Object.fromEntries((data ?? []).map((r) => [r.artist_key, r.country_code]));
    },
  });
}

/** Set (code) or clear (null) the country this person gives an artist. */
export function useSetArtistOrigin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ artist, code }: { artist: string; code: string | null }) => {
      const key = nameKey(artist);
      if (!key) return;
      if (code) {
        const { error } = await supabase
          .from("artist_origin_overrides")
          .upsert(
            { artist_key: key, country_code: code, updated_at: new Date().toISOString() },
            { onConflict: "user_id,artist_key" },
          );
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("artist_origin_overrides")
          .delete()
          .eq("artist_key", key);
        if (error) throw error;
      }
    },
    onMutate: ({ artist, code }) => {
      const key = nameKey(artist);
      qc.setQueryData<Record<string, string>>(OVERRIDES_KEY, (old) => {
        const next = { ...(old ?? {}) };
        if (code) next[key] = code;
        else delete next[key];
        return next;
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: OVERRIDES_KEY }),
  });
}

/**
 * Country codes for these artists, filled in as they're looked up.
 * images (artist -> the show's Spotify photo) lets the lookup find the exact
 * artist instead of a namesake.
 */
export function useArtistOrigins(
  artists: string[],
  genres?: Record<string, string>,
  images?: Record<string, string>,
) {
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
      const hints: Record<string, string> = {};
      const photos: Record<string, string> = {};
      for (const n of unknown) {
        if (genres?.[n]) hints[n] = genres[n];
        if (images?.[n]) photos[n] = images[n];
      }
      const res = await getArtistOrigins({
        data: { artists: unknown, genres: hints, images: photos },
      });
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

  const { data: overrides = {} } = useOriginOverrides();
  const origins = q.data?.origins ?? {};
  return {
    origins,
    pending: q.data?.pending ?? 0,
    loading: q.isLoading,
    originOf: (artist: string): string | null => {
      const k = nameKey(artist);
      return overrides[k] ?? origins[k] ?? null;
    },
    /** True when this person set the country themselves. */
    isOverride: (artist: string): boolean => nameKey(artist) in overrides,
  };
}

let allCountries: Array<{ code: string; name: string }> | null = null;
/** Every country with a flag, sorted by name, for pickers. */
export function countryOptions(): Array<{ code: string; name: string }> {
  if (!allCountries) {
    countryCode("x"); // builds nameToCode
    allCountries = [...new Set(nameToCode?.values() ?? [])]
      .filter((c) => !/^(EU|EZ|UN|QO|XA|XB|ZZ)$/.test(c))
      .map((code) => ({ code, name: countryName(code) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  return allCountries;
}

/** "GB" -> "🇬🇧" */
export function flagEmoji(code: string): string {
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

// Country names people type that Intl doesn't spell the same way.
const NAME_ALIASES: Record<string, string> = {
  usa: "US",
  "united states of america": "US",
  america: "US",
  uk: "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  "northern ireland": "GB",
  "great britain": "GB",
  korea: "KR",
  "south korea": "KR",
  "republic of korea": "KR",
  "north korea": "KP",
  russia: "RU",
  "czech republic": "CZ",
  vietnam: "VN",
  "viet nam": "VN",
  uae: "AE",
  holland: "NL",
  "the netherlands": "NL",
  "ivory coast": "CI",
  turkey: "TR",
  macau: "MO",
  "hong kong": "HK",
  taiwan: "TW",
};

// Old codes Intl still names ("France" is also FX, "Germany" DD, "United
// Kingdom" UK): they have no flag, so never map a name to them.
const RETIRED_CODES = new Set([
  "AN",
  "BU",
  "CS",
  "DD",
  "DY",
  "FX",
  "HV",
  "NH",
  "RH",
  "SU",
  "TP",
  "UK",
  "VD",
  "YD",
  "YU",
  "ZR",
]);

let nameToCode: Map<string, string> | null = null;
/** "Singapore" -> "SG", "USA" -> "US"; null when the name isn't a country we know. */
export function countryCode(name: string | null | undefined): string | null {
  const k = (name ?? "").trim().toLowerCase();
  if (!k) return null;
  if (NAME_ALIASES[k]) return NAME_ALIASES[k];
  if (!nameToCode) {
    nameToCode = new Map();
    try {
      const dn = new Intl.DisplayNames(["en"], { type: "region" });
      for (let a = 65; a <= 90; a++)
        for (let b = 65; b <= 90; b++) {
          const code = String.fromCharCode(a, b);
          try {
            const n = dn.of(code);
            if (n && n !== code && !RETIRED_CODES.has(code)) nameToCode.set(n.toLowerCase(), code);
          } catch {
            // not a region code
          }
        }
    } catch {
      // no Intl.DisplayNames: no flags
    }
  }
  return nameToCode.get(k) ?? (/^[a-z]{2}$/.test(k) ? k.toUpperCase() : null);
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
