# Plan: cut down Spotify Web API calls in Concertly

A handoff for whoever implements this. It lists every place the app calls the Spotify Web API more than it needs to, and the six changes that fix them. Only Step 0 (the database tables) is in the repository so far, committed on branch `claude/nice-fermi-m0udqx`: the migration, its journal entry and snapshot, and the Supabase types. Changes 1 to 6 are not implemented yet.

## Why

All Spotify calls go through one Spotify app: artist lookups use the client-credentials token, and playlist matching uses each user's own token. Spotify counts its rate limit per app, in a rolling 30-second window, so every call adds to the same total. Today Spotify results are only kept as fields on a single `concerts` row. Nothing is cached by artist, by search or by song, so the same lookup is repeated over and over.

Displaying a saved `artist_image_url` costs nothing: it's a link to Spotify's image CDN, and loading it doesn't touch the API. The waste is in looking things up.

## Where calls are wasted (current code)

| # | Where | What happens |
|---|-------|--------------|
| A | `src/lib/spotify.functions.ts` `findCandidates` (`const queries = [...]`) and `matchSetlistOnSpotify` (`mapWithConcurrency(distinct, 4, …)`) | Each distinct setlist song makes up to 3 track searches, so a 25-song setlist costs 25 to 75 calls. The whole match runs again every time the playlist dialog opens: `show.$id.tsx`, the button's `onClick` calls `startMatching()`. Nothing is saved between runs or users. |
| B | `src/routes/_authenticated/add.tsx` `ArtistAutocomplete` (`setTimeout(…, 200)`) | Searches Spotify 200 ms after any pause in typing once there are 2 characters, with no cache. |
| C | `add.tsx` `onAutoFill` → `searchArtists`, then `lookupSetlist` → `getSpotifyArtistById` (`setlistfm.functions.ts`) | Searches the same artist the autocomplete just searched, then calls `GET /artists/{id}` even though the picked search result already carries the image and genre. Without a picked artist, `lookupSpotifyArtist` can make up to 4 calls. |
| D | `src/routes/_authenticated/shows.tsx` `refreshOne` → `resolveArtist` (`fetchSearchArtists`) → `lookupSetlist` | Each show costs 1 search plus 1 artist call. The batch cache `artistChoiceCache` is cleared at the start of every run. "Refresh all" picks shows with no image or genre (`incompleteConcerts`), so artists that genuinely have none on Spotify are searched again on every run. Each co-performer added costs another search. |
| E | `add.tsx` `onLogSelectedCoPerformers` → `lookupArtistImageFn` | 1 to 2 calls per co-performer, even when the user already has that artist's image on another show. |

These are fine as they are: `getSpotifyStatus` (database only), the single `/me` call in the OAuth callback, and playlist creation.

## The six changes

### Step 0: database tables (needed by changes 1, 2 and 4)

**Already done on `claude/nice-fermi-m0udqx`.** Check that the files below match this section, then go on to the new module.

The repo now uses **Drizzle migrations** in `drizzle/migrations/`; Lovable added the last one, `0000_concert_media_paths.sql`. The older `supabase/migrations/` folder has not been used since.

Create `drizzle/migrations/0001_spotify_cache.sql`:

```sql
-- Server-side caches for Spotify Web API results, so the same artist, search
-- or song match is not fetched again for every user and every lookup.
-- Only the service-role client reads or writes these tables (like
-- spotify_tokens): RLS on, no policies, no grants to client roles.

-- One row per Spotify artist. complete = the row came from GET /artists/{id},
-- or from a search hit that already had both an image and a genre; an
-- incomplete row still needs the full artist fetch for its image/genre.
CREATE TABLE IF NOT EXISTS public.spotify_artists (
  spotify_id text PRIMARY KEY,
  name text NOT NULL,
  name_key text NOT NULL,
  image_url text,
  genre text,
  followers integer,
  complete boolean NOT NULL DEFAULT false,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS spotify_artists_name_key_idx ON public.spotify_artists (name_key);

-- Artist search results keyed by the normalized query text.
CREATE TABLE IF NOT EXISTS public.spotify_artist_searches (
  query_key text PRIMARY KEY,
  artist_ids text[] NOT NULL DEFAULT '{}',
  fetched_at timestamptz NOT NULL DEFAULT now()
);

-- Candidate Spotify tracks for one setlist song by one artist.
CREATE TABLE IF NOT EXISTS public.spotify_track_matches (
  artist_key text NOT NULL,
  song_key text NOT NULL,
  candidates jsonb NOT NULL DEFAULT '[]'::jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (artist_key, song_key)
);

ALTER TABLE public.spotify_artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spotify_artist_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spotify_track_matches ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.spotify_artists FROM anon, authenticated;
REVOKE ALL ON public.spotify_artist_searches FROM anon, authenticated;
REVOKE ALL ON public.spotify_track_matches FROM anon, authenticated;
```

Also:
- Add a journal entry to `drizzle/migrations/meta/_journal.json`: `idx: 1`, `version: "7"`, `tag: "0001_spotify_cache"`, `breakpoints: true`, and a `when` timestamp in milliseconds later than entry 0.
- Add `drizzle/migrations/meta/0001_snapshot.json`: a copy of `0000_snapshot.json` with a new `id` and with `prevId` set to 0000's `id`.
- Add the three tables to `src/integrations/supabase/types.ts` in alphabetical order, in the same `Row` / `Insert` / `Update` / `Relationships: []` shape as `spotify_tokens`:
  - `spotify_artist_searches` and `spotify_artists` go before `spotify_tokens`.
  - `spotify_track_matches` goes after `spotify_tokens`.
  - `candidates` is typed `Json`, `artist_ids` is `string[]`, `followers` is `number | null`, and `complete` is `boolean`. In `Insert`, columns with defaults are optional.

The migration must actually be applied to the database, through Lovable or Supabase. **The code must keep working if the tables aren't there yet:** wrap every cache read and write in try/catch, log the error, and fall back to calling Spotify as it does today.

### A new server-only module: `src/lib/spotify-catalog.server.ts`

Put all app-token Spotify access and every cache in this module.

1. **Move** from `setlistfm.functions.ts`: `SpotifyImage`, `SpotifyArtist`, `pickSpotifyImage`, `pickSpotifyGenre`, `titleCase` (`lookupGenre` still needs it, so export it or keep a copy), `SpotifyRateLimitError`, and `spotifyGet` (rename it `spotifyAppGet`). This module may import `getSpotifyAppToken` from `./spotify.server` at the top of the file.
2. Load the admin client lazily: `const { supabaseAdmin } = await import("@/integrations/supabase/client.server")`.
3. How long each cache lasts:
   - `ARTIST_TTL` = 30 days. This is the "re-check now and then in case the image changes" rule.
   - `SEARCH_TTL` = 7 days.
   - `TRACK_TTL` = 30 days for songs that were found, and 7 days for songs that matched nothing.
4. `searchKey(q)` normalizes a query: `q.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ")`. The client hook in change 5 must use the same normalization.
5. `CachedArtist = { id, name, image, genre, followers }`.
6. **`searchArtistsCached(query): Promise<CachedArtist[] | null>`**
   - Look up `spotify_artist_searches` by `searchKey`. If the row is fresh, load its `artist_ids` from `spotify_artists` in one `.in()` query. If every id is present, return them in order without calling Spotify.
   - Otherwise call `GET /search?type=artist&limit=10&q=…`, keeping only items that have an `id` and a `name`.
     - Return `null` when Spotify returns nothing, and don't cache that.
     - Let `SpotifyRateLimitError` propagate (the refresh flow on the shows page relies on it).
   - Upsert the hits into `spotify_artists` with `complete = !!image && !!genre`. **Skip ids whose existing row is complete and fresh**, so search data never overwrites a genre that came from the full artist fetch.
   - Upsert the search row with the ordered ids and return the artists.
   - Use `limit=10` everywhere, so autocomplete and name lookups share cache entries.
7. **`getArtistById(id)`**: if the row is complete and fresh, return it. Otherwise call `GET /artists/{id}` and upsert it with `complete = true`. If that call fails or is rate limited, return the stale row when there is one, otherwise `null`. Image and genre are optional, so a failure here must never fail the whole lookup.
8. **`lookupArtistByName(name) → { image, genre }`**: the same choice rule as today's `lookupSpotifyArtist`, applied to `searchArtistsCached(name)`:
   - Take the artists whose `nameKey` exactly matches, preferring one with a genre.
   - Failing that, take the first result where `sameArtist` is true.
   - If that artist is missing an image or genre, fill the gap from `getArtistById`.
   - Catch errors and return `{ image: null, genre: null }`.
9. **Song-match cache**:
   - `trackArtistKey(artist)` = `nameKey(artist)`, or `artist.trim().toLowerCase()` when that comes out empty.
   - `songKey(song)` = `song.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ")`.
   - `readTrackMatches<T>(artistKey, songKeys[]): Map<songKey, T[]>` returns fresh rows only, in a single `.in()` query.
   - `writeTrackMatch(artistKey, songKey, candidates)` upserts one row.

### Change 1: one cached row per artist, refreshed about every 30 days

Rewrite `src/lib/setlistfm.functions.ts`:
- Remove its top-level import of `@/lib/spotify.server`, plus the moved helpers, `getSpotifyArtistById`, `lookupSpotifyArtist` and `lookupArtistImage`.
- Inside each handler, `await import("./spotify-catalog.server")`, the same way `spotify.functions.ts` already does.
- `lookupSetlist`:
  - On the not-found branch, use `getArtistById(data.spotifyArtistId)`.
  - On the found branch, use `getArtistById(...)`, falling back to `lookupArtistByName(data.artist)`. Without a picked id, keep today's fallback to `headlinerName`, but through `lookupArtistByName`.
- `lookupArtistImageFn`: use `lookupArtistByName(...).image`.

### Change 2: cache searches on the server

- `searchArtists`: call `searchArtistsCached(data.query)`. On `null`, return `[]`.
- Map the first 8 results to `ArtistSuggestion` with `nbFan = followers`.
- Keep `ArtistSuggestion` exported from `setlistfm.functions.ts`, since `add.tsx` imports it.

### Change 3: drop the redundant `GET /artists/{id}`

The search that produced the user's pick already filled `spotify_artists`. When the pick had both an image and a genre, its row is `complete`, so `getArtistById` answers from the cache without calling Spotify. No client change is needed, and the server never has to trust an image URL sent by the client.

### Change 4: cache song matches for playlists

In `matchSetlistOnSpotify` in `src/lib/spotify.functions.ts`:
- Keep calling `getUserAccessToken` first; it also checks that Spotify is connected.
- Read cached candidates for all distinct songs in one query, and run `findCandidates` only for songs that are missing.
- Inside the concurrency mapper, **write each song's result as soon as it finishes**. If a 429 stops the run partway, a retry then picks up where it left off.
- Don't cache songs whose search threw an error.
- Before storing a track, trim it to `{ uri, name, artists: [{ id, name }], album: { name, images: [last image only] } }`; `summarize` uses only the smallest image. Use the same trimmed shape for fresh results, so both paths behave the same.
- Keep the vote for the most likely artist (`preferred`) and `pick` exactly as they are. They run over the cached and fresh candidates together.

In `show.$id.tsx` `PlaylistButton`, the button's `onClick` should run `startMatching()` only when `rows === null || matchError`. Reopening the dialog then keeps the earlier matches and the user's edits. "Try again" still calls `startMatching()`.

Caveat for the write-up: user-token search results depend on the user's country, and the cache is shared across users. A cached track could occasionally be unavailable in another user's country. Accept this; a manual fix in the dialog still works.

### Change 5: fewer autocomplete calls, plus a browser-side cache

- Add `src/hooks/use-artist-search.ts`. It returns a function that calls `queryClient.fetchQuery`:
  - `queryKey: ["artist-search", searchKey(q)]`
  - `queryFn: () => searchArtists({ data: { query: q.trim() } })`
  - `staleTime` and `gcTime` of 1 hour
  - `retry: false`, so rate-limit errors reach the caller straight away
- Use it in `ArtistAutocomplete`, `add.tsx` `onAutoFill`, and `shows.tsx` `resolveArtist` and the co-performer add. Auto-fill then reuses the autocomplete's last result without calling the server.
- Change the autocomplete delay from 200 ms to 350 ms. Keep the 2-character minimum.

### Change 6: use images already saved on the user's shows

- `add.tsx` `onLogSelectedCoPerformers`:
  - `useConcerts()` is already loaded as `concerts`. Build a map from `nameKey(artist)` to `artistImageUrl` from it.
  - Skip `fetchArtistImage` for co-performers that already have an image there.
- `shows.tsx` co-performer add inside `refreshOne`:
  - Look in `concerts` for a show by the same artist (`sameArtist`) that has an image and genre.
  - Search only when one of them is missing.

## Checking the work

- `bun run lint` and `npx tsc --noEmit`, plus `bun run build` if possible.
  - In the earlier cloud session, `bun install` failed: `bun.lock` points at Lovable's private npm cache (`europe-west1-npm.pkg.dev`), which the sandbox proxy blocks.
  - `npm ci` from `package-lock.json` was started, then interrupted.
  - Install locally, or allow that host.
- Test by hand while watching the server logs (`[spotify] GET …`). Each of these should cause no new Spotify Web API call:
  - running Auto-fill twice for the same artist
  - opening the playlist dialog a second time
  - refreshing the same show twice
- Remove the cache tables and check the app still works: it should log the cache error and call Spotify as before.

## Out of scope (left as they are)

- The app token is cached in memory per Cloudflare server instance, so new instances request it again. Those calls go to the accounts endpoint, not the Web API.
- "Refresh all" also costs setlist.fm and MusicBrainz calls on every run. Those are separate limits.
