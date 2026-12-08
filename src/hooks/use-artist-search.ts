import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { searchArtists, type ArtistSuggestion } from "@/lib/setlistfm.functions";

/** Same normalization as searchKey() in spotify-catalog.server.ts. */
export function artistSearchKey(q: string): string {
  return q.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

const HOUR = 60 * 60 * 1000;

/**
 * Spotify artist search with a browser-side cache, so auto-fill reuses what
 * the autocomplete just fetched and repeated lookups skip the server.
 */
export function useArtistSearch(): (query: string) => Promise<ArtistSuggestion[]> {
  const qc = useQueryClient();
  const search = useServerFn(searchArtists);
  return useCallback(
    (query: string) =>
      qc.fetchQuery({
        queryKey: ["artist-search", artistSearchKey(query)],
        queryFn: () => search({ data: { query: query.trim() } }),
        staleTime: HOUR,
        gcTime: HOUR,
        retry: false,
      }),
    [qc, search],
  );
}
