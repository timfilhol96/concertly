import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { nameKey, sameArtist, similarity } from "@/lib/music-match";
import { titleCase } from "@/lib/text-case";
import { SITE_URL } from "@/lib/site";

const InputSchema = z.object({
  artist: z.string().min(1).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  // Optional hints that help when setlist.fm spells the artist differently.
  city: z.string().max(120).optional(),
  // When the caller already resolved the artist on Spotify, use that exact
  // artist for the image + genre instead of a name search.
  spotifyArtistId: z.string().min(1).max(64).optional(),
  // Refresh only wants the setlist: skip the Spotify and MusicBrainz lookups.
  setlistOnly: z.boolean().optional(),
});

export type OpenerSetlist = { artist: string; songs: string[] };

export type SetlistLookupResult = {
  found: boolean;
  tour: string | null;
  venue: string | null;
  city: string | null;
  country: string | null;
  openers: string[];
  openerSetlists: OpenerSetlist[];
  songs: string[];
  songsSeen: number | null;
  genre: string | null;
  artist: string | null;
  artistImageUrl: string | null;
  setlistUrl: string | null;
};

// setlist.fm wants DD-MM-YYYY
function toSetlistDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
}

async function lookupGenre(mbid: string | undefined): Promise<string | null> {
  if (!mbid) return null;
  try {
    const res = await fetch(
      `https://musicbrainz.org/ws/2/artist/${mbid}?inc=genres+tags&fmt=json`,
      {
        headers: {
          "User-Agent": `Concertly/1.0 (${SITE_URL})`,
          Accept: "application/json",
        },
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      genres?: Array<{ name?: string; count?: number }>;
      tags?: Array<{ name?: string; count?: number }>;
    };
    const pool = [...(json.genres ?? []), ...(json.tags ?? [])]
      .filter((x): x is { name: string; count?: number } => !!x.name)
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
    return pool[0] ? titleCase(pool[0].name) : null;
  } catch {
    return null;
  }
}

type SetlistFmSetlist = {
  url?: string;
  artist?: { name?: string; mbid?: string };
  tour?: { name?: string };
  venue?: {
    id?: string;
    name?: string;
    city?: { name?: string; country?: { name?: string; code?: string } };
  };
  sets?: { set?: Array<{ name?: string; song?: Array<{ name?: string }> }> };
};

// setlist.fm allows ~2 requests/second, so retry once after a short pause on 429.
async function setlistFmGet(
  path: string,
  params: Record<string, string>,
  apiKey: string,
): Promise<Response> {
  const url = new URL(`https://api.setlist.fm/rest/1.0${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const init = {
    headers: { "x-api-key": apiKey, Accept: "application/json", "Accept-Language": "en" },
  };
  const res = await fetch(url.toString(), init);
  if (res.status !== 429) return res;
  await new Promise((r) => setTimeout(r, 1100));
  return fetch(url.toString(), init);
}

async function searchSetlists(
  params: Record<string, string>,
  apiKey: string,
): Promise<SetlistFmSetlist[]> {
  const res = await setlistFmGet("/search/setlists", { ...params, p: "1" }, apiKey);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Setlist.fm request failed (${res.status})`);
  const json = (await res.json()) as { setlist?: SetlistFmSetlist[] };
  return json.setlist ?? [];
}

function findArtistSetlist(list: SetlistFmSetlist[], artist: string): SetlistFmSetlist | undefined {
  const key = nameKey(artist);
  return (
    list.find((s) => s.artist?.name && nameKey(s.artist.name) === key) ??
    list.find((s) => s.artist?.name && sameArtist(s.artist.name, artist))
  );
}

// Find the headliner's setlist even when setlist.fm spells the artist
// differently from what the user typed (usually the Spotify spelling):
// 1. exact artistName search, 2. resolve the artist via setlist.fm's fuzzy
// artist search and query by MBID, 3. list every show in the city that day
// and pick the closest artist name.
async function findHeadlinerSetlist(
  artist: string,
  isoDate: string,
  city: string | undefined,
  apiKey: string,
): Promise<{ headliner: SetlistFmSetlist; sameDay: SetlistFmSetlist[] } | null> {
  const date = toSetlistDate(isoDate);

  const byName = await searchSetlists({ artistName: artist, date }, apiKey);
  const direct = findArtistSetlist(byName, artist);
  if (direct) return { headliner: direct, sameDay: byName };

  try {
    const res = await setlistFmGet(
      "/search/artists",
      { artistName: artist, sort: "relevance", p: "1" },
      apiKey,
    );
    if (res.ok) {
      const json = (await res.json()) as { artist?: Array<{ mbid?: string; name?: string }> };
      const key = nameKey(artist);
      const candidates = (json.artist ?? [])
        .filter((a): a is { mbid: string; name: string } => !!a.mbid && !!a.name)
        .map((a) => ({ ...a, score: similarity(nameKey(a.name), key) }))
        .filter((a) => a.score >= 0.75)
        .sort((a, b) => b.score - a.score)
        .slice(0, 2);
      for (const c of candidates) {
        const list = await searchSetlists({ artistMbid: c.mbid, date }, apiKey);
        if (list[0]) return { headliner: list[0], sameDay: [...list, ...byName] };
      }
    }
  } catch {
    // fall through to the city search
  }

  if (city?.trim()) {
    const inCity = await searchSetlists({ cityName: city.trim(), date }, apiKey).catch(
      () => [] as SetlistFmSetlist[],
    );
    const hit = findArtistSetlist(inCity, artist);
    if (hit) return { headliner: hit, sameDay: inCity };
  }

  // setlist.fm's artistName search is fuzzy, so byName[0] may be a different
  // act entirely ("Nothing" -> "Nothing But Thieves"); report not found instead.
  return null;
}

async function lookupOpenerSetlist(
  artist: string,
  isoDate: string,
  apiKey: string,
): Promise<string[]> {
  try {
    const list = await searchSetlists({ artistName: artist, date: toSetlistDate(isoDate) }, apiKey);
    return songsOf(findArtistSetlist(list, artist) ?? list[0]);
  } catch {
    return [];
  }
}

function songsOf(setlist: SetlistFmSetlist | undefined): string[] {
  const songs: string[] = [];
  for (const s of setlist?.sets?.set ?? []) {
    for (const song of s.song ?? []) {
      const n = song.name?.trim();
      if (n) songs.push(n);
    }
  }
  return songs;
}

export const lookupSetlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => InputSchema.parse(input))
  .handler(async ({ data }): Promise<SetlistLookupResult> => {
    const apiKey = process.env.SETLISTFM_API_KEY;
    if (!apiKey) throw new Error("Setlist.fm API key is not configured");

    const empty: SetlistLookupResult = {
      found: false,
      tour: null,
      venue: null,
      city: null,
      country: null,
      openers: [],
      openerSetlists: [],
      songs: [],
      songsSeen: null,
      genre: null,
      artist: null,
      artistImageUrl: null,
      setlistUrl: null,
    };

    const found = await findHeadlinerSetlist(data.artist, data.date, data.city, apiKey);
    if (!found && data.setlistOnly) return empty;
    if (!found) {
      // No setlist, but still return the picked artist's image + genre so the
      // caller doesn't need a second round trip for them.
      const { getArtistById } = await import("./spotify-catalog.server");
      const a = data.spotifyArtistId ? await getArtistById(data.spotifyArtistId) : null;
      return { ...empty, genre: a?.genre ?? null, artistImageUrl: a?.image ?? null };
    }
    const { headliner } = found;
    const headlinerName = headliner.artist?.name ?? "";

    // Openers are the other artists that played the same venue that day.
    const venueId = headliner.venue?.id;
    const venueName = headliner.venue?.name?.toLowerCase();
    const openers = Array.from(
      new Set(
        found.sameDay
          .filter((s) =>
            venueId && s.venue?.id
              ? s.venue.id === venueId
              : s.venue?.name?.toLowerCase() === venueName,
          )
          .map((s) => s.artist?.name)
          .filter((n): n is string => !!n && !sameArtist(n, headlinerName)),
      ),
    ).slice(0, 5);

    const songs = songsOf(headliner);

    // Only use the tour name attached to this specific show - no nearby fallback.
    const tour = headliner.tour?.name ?? null;

    // In parallel: Spotify artist (image + genre), MusicBrainz genre (only
    // used when Spotify has none for this artist), opener setlists.
    const { getArtistById, lookupArtistByName } = await import("./spotify-catalog.server");
    const noArtist = { image: null, genre: null };
    const [spotify, mbGenre, openerSetlistsRaw] = await Promise.all([
      data.setlistOnly
        ? noArtist
        : data.spotifyArtistId
          ? getArtistById(data.spotifyArtistId).then((r) => r ?? lookupArtistByName(data.artist))
          : lookupArtistByName(data.artist).then((r) =>
              r.image || r.genre || !headlinerName || sameArtist(headlinerName, data.artist)
                ? r
                : lookupArtistByName(headlinerName),
            ),
      data.setlistOnly ? null : lookupGenre(headliner.artist?.mbid),
      Promise.all(
        openers.slice(0, 3).map(async (name) => ({
          artist: name,
          songs: await lookupOpenerSetlist(name, data.date, apiKey),
        })),
      ),
    ]);
    const genre = spotify.genre ?? mbGenre;
    const artistImageUrl = spotify.image;
    const openerSetlists = openerSetlistsRaw.filter((o: { songs: string[] }) => o.songs.length > 0);

    return {
      found: true,
      artist: headliner.artist?.name ?? null,
      tour,
      venue: headliner.venue?.name ?? null,
      city: headliner.venue?.city?.name ?? null,
      country: headliner.venue?.city?.country?.name ?? headliner.venue?.city?.country?.code ?? null,
      openers,
      openerSetlists,
      songs,
      songsSeen: songs.length > 0 ? songs.length : null,
      genre,
      artistImageUrl,
      setlistUrl: headliner.url ?? null,
    };
  });

const ArtistSearchInput = z.object({ query: z.string().min(1).max(120) });

export type ArtistSuggestion = {
  id: string | null;
  name: string;
  image: string | null;
  genre: string | null;
  nbFan: number | null;
};

export const searchArtists = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ArtistSearchInput.parse(input))
  .handler(async ({ data }): Promise<ArtistSuggestion[]> => {
    const { searchArtistsCached } = await import("./spotify-catalog.server");
    const artists = (await searchArtistsCached(data.query)) ?? [];
    return artists.slice(0, 8).map((a) => ({
      id: a.id,
      name: a.name,
      image: a.image,
      genre: a.genre,
      nbFan: a.followers,
    }));
  });

const CoPerformersInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  venue: z.string().min(1),
  excludeArtists: z.array(z.string()).default([]),
});

export type CoPerformer = {
  artist: string;
  songs: string[];
  tour: string | null;
  city: string | null;
  country: string | null;
  venue: string;
};

export const lookupCoPerformers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CoPerformersInput.parse(input))
  .handler(async ({ data }): Promise<CoPerformer[]> => {
    const apiKey = process.env.SETLISTFM_API_KEY;
    if (!apiKey) throw new Error("Setlist.fm API key is not configured");

    const url = new URL("https://api.setlist.fm/rest/1.0/search/setlists");
    url.searchParams.set("venueName", data.venue);
    url.searchParams.set("date", toSetlistDate(data.date));
    url.searchParams.set("p", "1");

    const res = await fetch(url.toString(), {
      headers: { "x-api-key": apiKey, Accept: "application/json", "Accept-Language": "en" },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      setlist?: Array<{
        artist?: { name?: string };
        tour?: { name?: string };
        venue?: {
          name?: string;
          city?: { name?: string; country?: { name?: string; code?: string } };
        };
        sets?: { set?: Array<{ song?: Array<{ name?: string }> }> };
      }>;
    };

    const excluded = new Set(data.excludeArtists.map((a) => a.trim().toLowerCase()));
    const venueLc = data.venue.trim().toLowerCase();
    const seen = new Set<string>();
    const out: CoPerformer[] = [];
    for (const s of json.setlist ?? []) {
      const name = s.artist?.name?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (excluded.has(key) || seen.has(key)) continue;
      // ensure venue actually matches (setlist.fm does fuzzy matching)
      const vName = s.venue?.name?.trim().toLowerCase();
      if (!vName || (vName !== venueLc && !vName.includes(venueLc) && !venueLc.includes(vName))) {
        continue;
      }
      seen.add(key);
      const songs: string[] = [];
      for (const set of s.sets?.set ?? []) {
        for (const song of set.song ?? []) {
          const n = song.name?.trim();
          if (n) songs.push(n);
        }
      }
      out.push({
        artist: name,
        songs,
        tour: s.tour?.name ?? null,
        venue: s.venue?.name ?? data.venue,
        city: s.venue?.city?.name ?? null,
        country: s.venue?.city?.country?.name ?? s.venue?.city?.country?.code ?? null,
      });
    }
    return out;
  });

const ArtistImageInput = z.object({ artist: z.string().min(1).max(200) });

export const lookupArtistImageFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ArtistImageInput.parse(input))
  .handler(async ({ data }): Promise<{ url: string | null }> => {
    const { lookupArtistByName } = await import("./spotify-catalog.server");
    const { image } = await lookupArtistByName(data.artist);
    return { url: image };
  });

const ArtistDetailsInput = z.object({
  artists: z.array(z.string().min(1).max(200)).min(1).max(8),
});

// Picture and genre for a few artists at once, for shows saved without them
// (CSV imports). Served from the artist cache when possible.
export const lookupArtistDetailsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ArtistDetailsInput.parse(input))
  .handler(
    async ({ data }): Promise<{ artist: string; image: string | null; genre: string | null }[]> => {
      const { lookupArtistByName } = await import("./spotify-catalog.server");
      return Promise.all(
        data.artists.map(async (artist) => ({ artist, ...(await lookupArtistByName(artist)) })),
      );
    },
  );

const ArtistByIdInput = z.object({ id: z.string().min(1).max(64) });

// Image and genre for an artist picked in the autocomplete, when the search
// result lacked one of them. Served from the artist cache when possible.
export const getSpotifyArtist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ArtistByIdInput.parse(input))
  .handler(async ({ data }): Promise<{ image: string | null; genre: string | null }> => {
    const { getArtistById } = await import("./spotify-catalog.server");
    const a = await getArtistById(data.id);
    return { image: a?.image ?? null, genre: a?.genre ?? null };
  });

const ArtistGigsInput = z.object({
  artist: z.string().min(1).max(120),
  page: z.number().int().min(1).max(50).default(1),
  year: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  city: z.string().max(120).optional(),
});

export type ArtistGig = {
  /** YYYY-MM-DD */
  date: string;
  venue: string | null;
  city: string | null;
  country: string | null;
  tour: string | null;
  songs: number;
};

export type ArtistGigsResult = {
  /** The artist as setlist.fm names it, when found. */
  artist: string | null;
  gigs: ArtistGig[];
  page: number;
  hasMore: boolean;
};

function fromSetlistDate(d: string | undefined): string | null {
  const m = d?.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

// The artist's gigs on setlist.fm, newest first, so the log flow can offer
// "which night?" instead of a blank date + venue form.
export const listArtistGigs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => ArtistGigsInput.parse(input))
  .handler(async ({ data }): Promise<ArtistGigsResult> => {
    const apiKey = process.env.SETLISTFM_API_KEY;
    if (!apiKey) throw new Error("Setlist.fm API key is not configured");
    const empty: ArtistGigsResult = { artist: null, gigs: [], page: data.page, hasMore: false };

    // Resolve the artist's MBID so we only list this act (artistName search is fuzzy).
    const res = await setlistFmGet(
      "/search/artists",
      { artistName: data.artist, sort: "relevance", p: "1" },
      apiKey,
    );
    if (res.status === 404) return empty;
    if (!res.ok) throw new Error(`Setlist.fm request failed (${res.status})`);
    const json = (await res.json()) as { artist?: Array<{ mbid?: string; name?: string }> };
    const key = nameKey(data.artist);
    const best = (json.artist ?? [])
      .filter((a): a is { mbid: string; name: string } => !!a.mbid && !!a.name)
      .map((a) => ({ ...a, score: nameKey(a.name) === key ? 2 : similarity(nameKey(a.name), key) }))
      .filter((a) => a.score >= 0.75)
      .sort((a, b) => b.score - a.score)[0];
    if (!best) return empty;

    const params: Record<string, string> = { artistMbid: best.mbid, p: String(data.page) };
    if (data.year) params.year = data.year;
    if (data.city?.trim()) params.cityName = data.city.trim();
    const listRes = await setlistFmGet("/search/setlists", params, apiKey);
    if (listRes.status === 404) return { ...empty, artist: best.name };
    if (!listRes.ok) throw new Error(`Setlist.fm request failed (${listRes.status})`);
    const list = (await listRes.json()) as {
      setlist?: Array<SetlistFmSetlist & { eventDate?: string }>;
      total?: number;
      page?: number;
      itemsPerPage?: number;
    };
    const gigs: ArtistGig[] = [];
    for (const s of list.setlist ?? []) {
      const date = fromSetlistDate(s.eventDate);
      if (!date) continue;
      gigs.push({
        date,
        venue: s.venue?.name ?? null,
        city: s.venue?.city?.name ?? null,
        country: s.venue?.city?.country?.name ?? s.venue?.city?.country?.code ?? null,
        tour: s.tour?.name ?? null,
        songs: songsOf(s).length,
      });
    }
    const per = list.itemsPerPage ?? 20;
    return {
      artist: best.name,
      gigs,
      page: data.page,
      hasMore: (list.total ?? 0) > data.page * per,
    };
  });
