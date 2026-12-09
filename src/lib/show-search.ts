import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUser } from "@/lib/current-user";
import type { Concert } from "@/lib/concerts";

// Diary search: every word typed must turn up somewhere in a show (artist,
// tour, festival, openers, venue, city, country, genre, year, notes, a song in the
// setlist, or a friend who was there), ignoring case and accents. When the
// show matched on something its row doesn't print, `why` says what.

export type SearchHit = { why?: string };

export function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function searchTerms(q: string): string[] {
  return fold(q)
    .replace(/^@/, "")
    .split(/\s+/)
    .map((t) => t.replace(/^@/, ""))
    .filter(Boolean);
}

function snippet(text: string, term: string): string {
  const i = fold(text).indexOf(term);
  const start = Math.max(0, i - 24);
  const end = Math.min(text.length, i + term.length + 36);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
}

/** The hit for a show, or null when some word appears nowhere in it. */
export function matchShow(
  c: Concert,
  terms: string[],
  extra: { setlist?: string[] | null; friends?: string[] } = {},
): SearchHit | null {
  if (terms.length === 0) return {};
  // Fields printed on the row: a match there needs no explanation.
  const shown = fold(
    [
      c.artist,
      c.tour ?? "",
      c.festival ?? "",
      c.venue,
      c.city,
      c.country ?? "",
      c.genre ?? "",
      c.date.slice(0, 4),
    ].join(" "),
  );
  const openers = c.openers ?? [];
  const songs = extra.setlist ?? [];
  const friends = extra.friends ?? [];
  let why: string | undefined;
  for (const t of terms) {
    if (shown.includes(t)) continue;
    const opener = openers.find((o) => fold(o).includes(t));
    if (opener) {
      why ??= `With ${opener}`;
      continue;
    }
    const song = songs.find((s) => fold(s).includes(t));
    if (song) {
      why ??= `Played “${song}”`;
      continue;
    }
    // Friends who were there are already printed on the row.
    if (friends.some((f) => fold(f).includes(t))) continue;
    if (c.notes && fold(c.notes).includes(t)) {
      why ??= `“${snippet(c.notes, t)}”`;
      continue;
    }
    return null;
  }
  return { why };
}

/**
 * Setlists by show id, for searching songs. The diary list leaves setlists
 * out (they're most of each row), so they're fetched once, the first time
 * someone searches, and kept for the session.
 */
export function useSetlistIndex(ownerId: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["setlist-index", ownerId ?? "me"],
    enabled,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<Record<string, string[]>> => {
      const uid = ownerId ?? (await getCurrentUser())?.id;
      if (!uid) return {};
      const out: Record<string, string[]> = {};
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("concerts")
          .select("id, setlist")
          .eq("user_id", uid)
          .not("setlist", "is", null)
          .range(from, from + 999);
        if (error) throw error;
        for (const r of data ?? []) {
          if (Array.isArray(r.setlist)) out[r.id] = r.setlist as string[];
        }
        if (!data || data.length < 1000) return out;
      }
    },
  });
}
