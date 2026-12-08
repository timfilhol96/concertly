// Server-only access to Spotify's catalogue with the app (client-credentials)
// token, plus the database caches that keep repeat lookups off the Web API.
// Spotify rate-limits per app in a rolling 30 s window, so every artist,
// search or song match served from here instead of Spotify leaves room for
// everyone else. Every cache read and write is best effort: if the tables are
// missing or the database errors, log it and fall back to calling Spotify.
import { getSpotifyAppToken } from "./spotify.server";
import { nameKey, sameArtist } from "./music-match";
import { titleCase } from "./text-case";

export type SpotifyImage = { url?: string; width?: number; height?: number };
export type SpotifyArtist = {
  id?: string;
  name?: string;
  images?: SpotifyImage[];
  genres?: string[];
  followers?: { total?: number };
};

export { titleCase };

export function pickSpotifyImage(images: SpotifyImage[] | undefined): string | null {
  if (!images || images.length === 0) return null;
  // Spotify returns images sorted largest-first.
  return images[0]?.url ?? null;
}

export function pickSpotifyGenre(genres: string[] | undefined): string | null {
  const g = genres?.[0];
  return g ? titleCase(g) : null;
}

// Thrown when Spotify rate-limits the app (429). Callers that treat "no data"
// as acceptable should catch this; searchArtists lets it propagate so the
// client can tell "Spotify is busy" apart from "artist not found".
export class SpotifyRateLimitError extends Error {
  constructor() {
    super("Spotify is rate-limiting requests right now. Wait a moment and try again.");
    this.name = "SpotifyRateLimitError";
  }
}

export async function spotifyAppGet(path: string): Promise<unknown | null> {
  try {
    const token = await getSpotifyAppToken();
    for (let attempt = 0; ; attempt++) {
      console.info("[spotify] GET", path);
      const res = await fetch(`https://api.spotify.com/v1${path}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      if (res.ok) return await res.json();
      if (res.status === 429) {
        const retryAfter = Math.min(Number(res.headers.get("Retry-After")) || 2, 8);
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, retryAfter * 1000));
          continue;
        }
        console.error("[spotify] rate limited (429) after retries", path);
        throw new SpotifyRateLimitError();
      }
      console.error("[spotify] GET failed", path, res.status);
      return null;
    }
  } catch (e) {
    if (e instanceof SpotifyRateLimitError) throw e;
    return null;
  }
}

const DAY = 24 * 60 * 60 * 1000;
// Re-check an artist now and then in case the image or genre changes.
const ARTIST_TTL = 30 * DAY;
const SEARCH_TTL = 7 * DAY;
const TRACK_TTL_FOUND = 30 * DAY;
const TRACK_TTL_EMPTY = 7 * DAY;

function fresh(fetchedAt: string, ttl: number): boolean {
  return Date.now() - new Date(fetchedAt).getTime() < ttl;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function logCacheError(where: string, e: unknown) {
  console.error(`[spotify-cache] ${where} failed`, e instanceof Error ? e.message : e);
}

/** Normalizes a search query. The browser cache (use-artist-search) uses the same rule. */
export function searchKey(q: string): string {
  return q.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

export type CachedArtist = {
  id: string;
  name: string;
  image: string | null;
  genre: string | null;
  followers: number | null;
};

type ArtistRow = {
  spotify_id: string;
  name: string;
  image_url: string | null;
  genre: string | null;
  followers: number | null;
  complete: boolean;
  fetched_at: string;
};

function fromRow(r: ArtistRow): CachedArtist {
  return {
    id: r.spotify_id,
    name: r.name,
    image: r.image_url,
    genre: r.genre,
    followers: r.followers,
  };
}

function fromSpotify(a: SpotifyArtist): CachedArtist {
  return {
    id: a.id!,
    name: a.name!.trim(),
    image: pickSpotifyImage(a.images),
    genre: pickSpotifyGenre(a.genres),
    followers: typeof a.followers?.total === "number" ? a.followers.total : null,
  };
}

async function readArtists(ids: string[]): Promise<Map<string, ArtistRow>> {
  const out = new Map<string, ArtistRow>();
  if (ids.length === 0) return out;
  try {
    const db = await admin();
    const { data, error } = await db
      .from("spotify_artists")
      .select("spotify_id, name, image_url, genre, followers, complete, fetched_at")
      .in("spotify_id", ids);
    if (error) throw error;
    for (const r of data ?? []) out.set(r.spotify_id, r);
  } catch (e) {
    logCacheError("read spotify_artists", e);
  }
  return out;
}

async function writeArtists(artists: CachedArtist[], complete: (a: CachedArtist) => boolean) {
  if (artists.length === 0) return;
  try {
    const db = await admin();
    const now = new Date().toISOString();
    const { error } = await db.from("spotify_artists").upsert(
      artists.map((a) => ({
        spotify_id: a.id,
        name: a.name,
        name_key: nameKey(a.name),
        image_url: a.image,
        genre: a.genre,
        followers: a.followers,
        complete: complete(a),
        fetched_at: now,
      })),
      { onConflict: "spotify_id" },
    );
    if (error) throw error;
  } catch (e) {
    logCacheError("write spotify_artists", e);
  }
}

/**
 * Artist search (limit 10, shared by autocomplete and name lookups), served
 * from the cache while it is fresh. Returns null when Spotify found nothing
 * or the request failed; a rate limit propagates as SpotifyRateLimitError.
 */
export async function searchArtistsCached(query: string): Promise<CachedArtist[] | null> {
  const key = searchKey(query);
  if (!key) return null;

  try {
    const db = await admin();
    const { data, error } = await db
      .from("spotify_artist_searches")
      .select("artist_ids, fetched_at")
      .eq("query_key", key)
      .maybeSingle();
    if (error) throw error;
    if (data && fresh(data.fetched_at, SEARCH_TTL) && data.artist_ids.length > 0) {
      const rows = await readArtists(data.artist_ids);
      if (data.artist_ids.every((id) => rows.has(id))) {
        return data.artist_ids.map((id) => fromRow(rows.get(id)!));
      }
    }
  } catch (e) {
    logCacheError("read spotify_artist_searches", e);
  }

  const json = (await spotifyAppGet(
    `/search?type=artist&limit=10&q=${encodeURIComponent(query.trim())}`,
  )) as { artists?: { items?: SpotifyArtist[] } } | null;
  const seen = new Set<string>();
  const artists = (json?.artists?.items ?? [])
    .filter((a) => typeof a.id === "string" && a.name?.trim())
    .filter((a) => (seen.has(a.id!) ? false : (seen.add(a.id!), true)))
    .map(fromSpotify);
  if (artists.length === 0) return null;

  // Search hits can carry fewer genres than the full artist; never let them
  // overwrite a complete, fresh row from GET /artists/{id}.
  const existing = await readArtists(artists.map((a) => a.id));
  const toWrite = artists.filter((a) => {
    const row = existing.get(a.id);
    return !(row?.complete && fresh(row.fetched_at, ARTIST_TTL));
  });
  await writeArtists(toWrite, (a) => !!a.image && !!a.genre);

  try {
    const db = await admin();
    const { error } = await db.from("spotify_artist_searches").upsert(
      {
        query_key: key,
        artist_ids: artists.map((a) => a.id),
        fetched_at: new Date().toISOString(),
      },
      { onConflict: "query_key" },
    );
    if (error) throw error;
  } catch (e) {
    logCacheError("write spotify_artist_searches", e);
  }
  return artists;
}

/**
 * One artist's image, genre and followers. Answers from the cache when the
 * row is complete and fresh. Never throws: image and genre are optional, so a
 * failure returns the stale row when there is one, otherwise null.
 */
export async function getArtistById(id: string): Promise<CachedArtist | null> {
  const row = (await readArtists([id])).get(id);
  if (row?.complete && fresh(row.fetched_at, ARTIST_TTL)) return fromRow(row);
  try {
    const json = (await spotifyAppGet(
      `/artists/${encodeURIComponent(id)}`,
    )) as SpotifyArtist | null;
    if (!json?.id || !json.name) return row ? fromRow(row) : null;
    const artist = fromSpotify(json);
    await writeArtists([artist], () => true);
    return artist;
  } catch {
    return row ? fromRow(row) : null;
  }
}

/**
 * Image and genre for an artist name. Only accepts a result whose name
 * actually matches, preferring an exact name with a genre (the established
 * act among namesakes).
 */
export async function lookupArtistByName(
  name: string,
): Promise<{ image: string | null; genre: string | null }> {
  try {
    const items = (await searchArtistsCached(name)) ?? [];
    const key = nameKey(name);
    const exact = items.filter((a) => nameKey(a.name) === key);
    const a = exact.find((x) => x.genre) ?? exact[0] ?? items.find((x) => sameArtist(x.name, name));
    if (!a) return { image: null, genre: null };
    if (a.image && a.genre) return { image: a.image, genre: a.genre };
    // Only fetch the full artist when the search hit lacked something.
    const full = await getArtistById(a.id);
    return { image: a.image ?? full?.image ?? null, genre: a.genre ?? full?.genre ?? null };
  } catch {
    return { image: null, genre: null };
  }
}

// ---- Song-match cache for playlists ----

export function trackArtistKey(artist: string): string {
  return nameKey(artist) || artist.trim().toLowerCase();
}

export function songKey(song: string): string {
  return song.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Fresh cached candidates for the given songs, in one query. */
export async function readTrackMatches<T>(
  artistKey: string,
  songKeys: string[],
): Promise<Map<string, T[]>> {
  const out = new Map<string, T[]>();
  if (songKeys.length === 0) return out;
  try {
    const db = await admin();
    const { data, error } = await db
      .from("spotify_track_matches")
      .select("song_key, candidates, fetched_at")
      .eq("artist_key", artistKey)
      .in("song_key", songKeys);
    if (error) throw error;
    for (const r of data ?? []) {
      const list = Array.isArray(r.candidates) ? (r.candidates as unknown as T[]) : [];
      if (fresh(r.fetched_at, list.length > 0 ? TRACK_TTL_FOUND : TRACK_TTL_EMPTY)) {
        out.set(r.song_key, list);
      }
    }
  } catch (e) {
    logCacheError("read spotify_track_matches", e);
  }
  return out;
}

export async function writeTrackMatch(
  artistKey: string,
  key: string,
  candidates: unknown[],
): Promise<void> {
  try {
    const db = await admin();
    const { error } = await db.from("spotify_track_matches").upsert(
      {
        artist_key: artistKey,
        song_key: key,
        candidates: JSON.parse(JSON.stringify(candidates)),
        fetched_at: new Date().toISOString(),
      },
      { onConflict: "artist_key,song_key" },
    );
    if (error) throw error;
  } catch (e) {
    logCacheError("write spotify_track_matches", e);
  }
}
