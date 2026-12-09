// Fills in the artist picture and genre on the user's shows that were saved
// without them. Shows logged through the form get both at save time, but a CSV
// import has no way to carry them, so an imported diary was left with initials
// instead of pictures and an empty genre breakdown.

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUser } from "@/lib/current-user";
import { nameKey } from "@/lib/music-match";
import { lookupArtistDetailsFn } from "@/lib/setlistfm.functions";
import type { Concert } from "@/lib/concerts";

type Lookup = (args: {
  data: { artists: string[] };
}) => Promise<{ artist: string; image: string | null; genre: string | null }[]>;

const BATCH = 6;

// Artists already looked up in this tab, found or not, so a name Spotify
// doesn't know isn't searched again on every visit to the diary.
const tried = new Set<string>();
let running: Promise<number> | null = null;

/**
 * Looks up every artist on the user's shows that lacks a picture or a genre
 * and writes what it finds to those shows. A value the user already has is
 * never overwritten. Returns how many artists got something new.
 */
export function fillMissingArtistDetails(lookup: Lookup): Promise<number> {
  running ??= run(lookup).finally(() => {
    running = null;
  });
  return running;
}

async function run(lookup: Lookup): Promise<number> {
  const user = await getCurrentUser();
  if (!user) return 0;
  const { data, error } = await supabase
    .from("concerts")
    .select("artist, artist_image_url, genre")
    .eq("user_id", user.id);
  if (error || !data) return 0;

  // What the user already has for an artist on another show is reused as is.
  const known = new Map<string, { image: string | null; genre: string | null }>();
  for (const r of data) {
    const k = nameKey(r.artist);
    const cur = known.get(k) ?? { image: null, genre: null };
    known.set(k, { image: cur.image ?? r.artist_image_url, genre: cur.genre ?? r.genre });
  }

  const missing = new Map<string, { image: boolean; genre: boolean }>();
  for (const r of data) {
    if (r.artist_image_url && r.genre) continue;
    const m = missing.get(r.artist) ?? { image: false, genre: false };
    missing.set(r.artist, {
      image: m.image || !r.artist_image_url,
      genre: m.genre || !r.genre,
    });
  }
  if (missing.size === 0) return 0;

  const found = new Map<string, { image: string | null; genre: string | null }>();
  const toLookUp: string[] = [];
  for (const artist of missing.keys()) {
    const k = known.get(nameKey(artist));
    const need = missing.get(artist)!;
    const covered = (!need.image || k?.image) && (!need.genre || k?.genre);
    if (covered) found.set(artist, { image: k?.image ?? null, genre: k?.genre ?? null });
    else if (!tried.has(artist)) toLookUp.push(artist);
  }

  for (let i = 0; i < toLookUp.length; i += BATCH) {
    const batch = toLookUp.slice(i, i + BATCH);
    batch.forEach((a) => tried.add(a));
    try {
      const res = await lookup({ data: { artists: batch } });
      for (const r of res) {
        const k = known.get(nameKey(r.artist));
        found.set(r.artist, { image: k?.image ?? r.image, genre: k?.genre ?? r.genre });
      }
    } catch {
      // Spotify unavailable: leave this batch for another visit.
      batch.forEach((a) => tried.delete(a));
    }
  }

  let filled = 0;
  for (const [artist, need] of missing) {
    const f = found.get(artist);
    if (!f) continue;
    let changed = false;
    if (need.image && f.image) {
      const { error } = await supabase
        .from("concerts")
        .update({ artist_image_url: f.image })
        .eq("user_id", user.id)
        .eq("artist", artist)
        .is("artist_image_url", null);
      changed ||= !error;
    }
    if (need.genre && f.genre) {
      const { error } = await supabase
        .from("concerts")
        .update({ genre: f.genre })
        .eq("user_id", user.id)
        .eq("artist", artist)
        .is("genre", null);
      changed ||= !error;
    }
    if (changed) filled++;
  }
  return filled;
}

/** Returns a function that fills missing details, then refreshes the shows. */
export function useFillMissingArtistDetails() {
  const qc = useQueryClient();
  const lookup = useServerFn(lookupArtistDetailsFn);
  return async () => {
    const n = await fillMissingArtistDetails(lookup);
    if (n > 0) qc.invalidateQueries({ queryKey: ["concerts"] });
    return n;
  };
}

/**
 * On the user's own diary: quietly fills in missing pictures and genres once
 * the shows are loaded. Does nothing when every show already has both.
 */
export function useArtistBackfill(concerts: Concert[] | undefined, enabled: boolean) {
  const fill = useFillMissingArtistDetails();
  const needed =
    enabled && !!concerts?.some((c) => (!c.artistImageUrl || !c.genre) && !tried.has(c.artist));
  useEffect(() => {
    if (needed) void fill().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needed]);
}
