// Looking up where an artist comes from. Server only.
//
// 1. The show's artist photo comes from Spotify, so the Spotify search hit
//    with that exact photo is the artist that was logged: its Spotify ID
//    leads to the same artist on MusicBrainz (URL relationship) and Wikidata
//    (P1902), with no guessing between namesakes.
// 2. Only without that link, search MusicBrainz then Wikidata by name, and
//    accept an answer only when it's unambiguous: a single artist with that
//    exact name, or one whose genres clearly match the show's (and Spotify's)
//    genres better than the others. Otherwise "unknown": better no flag than
//    a wrong one, and people can set it themselves.

import { SITE_URL } from "@/lib/site";
import { nameKey } from "./music-match";
import { genreFamily } from "./genre-family";

const USER_AGENT = `Concertly/1.0 (${SITE_URL})`;

// MusicBrainz allows about one request a second per client.
const MB_GAP_MS = 1100;
let lastMb = 0;
async function mbGet(path: string): Promise<Response> {
  const wait = lastMb + MB_GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastMb = Date.now();
  return fetch(`https://musicbrainz.org/ws/2/${path}`, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });
}

class Busy extends Error {}

/** How well a list of genre/tag names matches the show's genres. */
function genreMatch(genres: string[], tags: string[]): number {
  let best = 0;
  for (const genre of genres) {
    if (!genre || tags.length === 0) continue;
    const g = genre.toLowerCase();
    const words = new Set(g.split(/[^a-z0-9]+/).filter((w) => w.length > 2));
    const family = genreFamily(genre);
    let score = 0;
    for (const raw of tags) {
      const t = raw.toLowerCase();
      if (t === g) score += 3;
      else if (t.split(/[^a-z0-9]+/).some((w) => words.has(w))) score += 1;
      if (family !== "Other" && genreFamily(t) === family) score += 2;
    }
    best = Math.max(best, score);
  }
  return best;
}

/**
 * The confident pick among same-name candidates, or null: the only one, or
 * the one whose genres match clearly better than the runner-up's.
 */
function confidentPick<T>(cands: Array<{ v: T; g: number }>): T | null {
  if (cands.length === 1) return cands[0].v;
  const sorted = [...cands].sort((x, y) => y.g - x.g);
  if (sorted.length > 1 && sorted[0].g >= 2 && sorted[0].g > sorted[1].g) return sorted[0].v;
  return null;
}

const validCode = (code: string | null | undefined) =>
  // XW (worldwide) and XE (Europe) aren't countries.
  code && /^[A-Z]{2}$/.test(code) && !code.startsWith("X") ? code : null;

type MbArtist = {
  id?: string;
  name?: string;
  score?: number;
  country?: string;
  area?: { name?: string; "iso-3166-1-codes"?: string[]; "iso-3166-2-codes"?: string[] };
  "begin-area"?: { name?: string; "iso-3166-1-codes"?: string[]; "iso-3166-2-codes"?: string[] };
  tags?: Array<{ name?: string; count?: number }>;
};

/** A MusicBrainz artist's country: its own, else its area's ("GB-CON" counts as GB). */
function mbCountry(a: MbArtist | undefined): string | null {
  if (!a) return null;
  const own = validCode(a.country);
  if (own) return own;
  for (const area of [a.area, a["begin-area"]]) {
    const c1 = validCode(area?.["iso-3166-1-codes"]?.[0]);
    if (c1) return c1;
    const c2 = validCode(area?.["iso-3166-2-codes"]?.[0]?.slice(0, 2));
    if (c2) return c2;
  }
  return null;
}

/** MusicBrainz name search: a country only when the match is unambiguous. */
async function searchMusicBrainz(
  artist: string,
  genres: string[],
): Promise<{ country: string | null; mbid: string | null }> {
  const query = `artist:"${artist.replace(/["\\]/g, " ")}"`;
  const res = await mbGet(`artist/?query=${encodeURIComponent(query)}&limit=25&fmt=json`);
  // 503 means we're being rate limited: try again on a later call.
  if (!res.ok) throw new Busy();
  const json = (await res.json()) as { artists?: MbArtist[] };
  const key = nameKey(artist);
  const same = (json.artists ?? []).filter((a) => a.name && nameKey(a.name) === key);
  const best = confidentPick(
    same.map((a) => ({
      v: a,
      g: genreMatch(genres, (a.tags ?? []).map((t) => t.name ?? "").filter(Boolean)),
    })),
  );
  return { country: mbCountry(best ?? undefined), mbid: best?.id ?? null };
}

/** The MusicBrainz artist linked to this Spotify artist, if any. */
async function mbidForSpotify(spotifyId: string): Promise<string | null> {
  const resource = encodeURIComponent(`https://open.spotify.com/artist/${spotifyId}`);
  const res = await mbGet(`url?resource=${resource}&inc=artist-rels&fmt=json`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Busy();
  const json = (await res.json()) as { relations?: Array<{ artist?: { id?: string } }> };
  const ids = [...new Set((json.relations ?? []).map((r) => r.artist?.id).filter(Boolean))];
  return ids.length === 1 ? (ids[0] as string) : null;
}

async function mbArtistCountry(mbid: string): Promise<string | null> {
  const res = await mbGet(`artist/${mbid}?fmt=json`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Busy();
  return mbCountry((await res.json()) as MbArtist);
}

type WdRow = { item?: { value: string }; code?: { value: string }; genres?: { value: string } };

const COUNTRY_SPARQL = `OPTIONAL { ?item wdt:P495 ?c1 }
  OPTIONAL { ?item wdt:P740/wdt:P17 ?c2 }
  OPTIONAL { ?item wdt:P27 ?c3 }
  BIND(COALESCE(?c1, ?c2, ?c3) AS ?c)
  ?c wdt:P297 ?code .`;

async function wikidata(sparql: string): Promise<WdRow[]> {
  try {
    const res = await fetch(
      `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
      {
        headers: { "User-Agent": USER_AGENT, Accept: "application/sparql-results+json" },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: { bindings?: WdRow[] } };
    return json.results?.bindings ?? [];
  } catch {
    return [];
  }
}

/** Wikidata: the country of the item with this Spotify artist ID or MusicBrainz ID. */
async function wikidataById(spotifyId: string | null, mbid: string | null): Promise<string | null> {
  const ids = [
    spotifyId ? `{ ?item wdt:P1902 ${JSON.stringify(spotifyId)} }` : null,
    mbid ? `{ ?item wdt:P434 ${JSON.stringify(mbid)} }` : null,
  ].filter(Boolean);
  if (ids.length === 0) return null;
  const rows = await wikidata(`SELECT DISTINCT ?item ?code WHERE {
  ${ids.join(" UNION ")}
  ${COUNTRY_SPARQL}
} LIMIT 5`);
  const items = new Set(rows.map((r) => r.item?.value));
  const codes = new Set(rows.map((r) => validCode(r.code?.value?.toUpperCase())).filter(Boolean));
  // One artist, one country; anything else is too unclear to show.
  return items.size === 1 && codes.size === 1 ? ([...codes][0] as string) : null;
}

/** Wikidata: items with this exact name and a music genre, and their country. */
async function searchWikidata(artist: string, genres: string[]): Promise<string | null> {
  const name = artist.trim();
  // Labels are case-sensitive: try the name as logged, in Title Case and lower case.
  const variants = [
    ...new Set([
      name,
      name.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase()),
      name.toLowerCase(),
    ]),
  ]
    .map((v) => `${JSON.stringify(v)}@en`)
    .join(" ");
  const sparql = `SELECT ?item ?code (GROUP_CONCAT(DISTINCT ?gl; separator="|") AS ?genres) WHERE {
  VALUES ?name { ${variants} }
  { ?item rdfs:label ?name } UNION { ?item skos:altLabel ?name }
  ?item wdt:P136 ?g .
  OPTIONAL { ?g rdfs:label ?gl FILTER(LANG(?gl) = "en") }
  ${COUNTRY_SPARQL}
} GROUP BY ?item ?code LIMIT 10`;
  // One row per item and country: an item with two countries is ambiguous.
  const byItem = new Map<string, { codes: Set<string>; tags: string[] }>();
  for (const r of await wikidata(sparql)) {
    const code = validCode(r.code?.value?.toUpperCase());
    const item = r.item?.value;
    if (!code || !item) continue;
    const e = byItem.get(item) ?? { codes: new Set<string>(), tags: [] };
    e.codes.add(code);
    e.tags.push(...(r.genres?.value ?? "").split("|").filter(Boolean));
    byItem.set(item, e);
  }
  return confidentPick(
    [...byItem.values()]
      .filter((e) => e.codes.size === 1)
      .map((e) => ({ v: [...e.codes][0], g: genreMatch(genres, e.tags) })),
  );
}

export type OriginLookup =
  { ok: true; country: string | null; mbid: string | null } | { ok: false };

export async function lookupCountry(
  artist: string,
  genre: string | undefined,
  image?: string | null,
): Promise<OriginLookup> {
  try {
    const genres = genre ? [genre] : [];
    const spotify = await spotifyArtistFor(artist, image);
    if (spotify) {
      genres.push(...spotify.genres);
      const mbid = await mbidForSpotify(spotify.id);
      const country =
        (mbid ? await mbArtistCountry(mbid) : null) ?? (await wikidataById(spotify.id, mbid));
      // Known artist without a country: don't guess from namesakes.
      if (country || mbid) return { ok: true, country, mbid };
    }
    const mb = await searchMusicBrainz(artist, genres);
    if (mb.country) return { ok: true, ...mb };
    const country =
      (mb.mbid ? await wikidataById(null, mb.mbid) : null) ??
      (await searchWikidata(artist, genres));
    return { ok: true, country, mbid: mb.mbid };
  } catch (e) {
    if (e instanceof Busy) return { ok: false };
    console.error("[artist-origin] lookup failed", artist, e);
    return { ok: true, country: null, mbid: null };
  }
}

/**
 * The Spotify artist behind a show: the search hit with the show's exact
 * photo. Null without a Spotify photo or when no hit has it.
 */
async function spotifyArtistFor(
  artist: string,
  image?: string | null,
): Promise<{ id: string; genres: string[] } | null> {
  if (!image || !/^https:\/\/i\.scdn\.co\/image\//.test(image)) return null;
  const { searchArtistsCached } = await import("./spotify-catalog.server");
  let hits;
  try {
    hits = await searchArtistsCached(artist);
  } catch {
    return null; // rate limited: fall back to the name search
  }
  const hit = hits?.find((h) => h.image === image);
  return hit ? { id: hit.id, genres: hit.genre ? [hit.genre] : [] } : null;
}
