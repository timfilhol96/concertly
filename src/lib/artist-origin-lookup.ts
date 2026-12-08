// Looking up where an artist comes from: MusicBrainz first, then Wikidata
// when MusicBrainz has no country. When several artists share the name, the
// one whose genres best match the show's genre wins. Server only.

import { SITE_URL } from "@/lib/site";
import { nameKey } from "./music-match";
import { genreFamily } from "./genre-family";

const USER_AGENT = `Concertly/1.0 (${SITE_URL})`;

/** How well a list of genre/tag names matches the show's genre. */
function genreMatch(genre: string | undefined, tags: string[]): number {
  if (!genre || tags.length === 0) return 0;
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
  return score;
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

async function lookupMusicBrainz(
  artist: string,
  genre: string | undefined,
): Promise<{ ok: true; country: string | null; mbid: string | null } | { ok: false }> {
  const query = `artist:"${artist.replace(/["\\]/g, " ")}"`;
  try {
    const res = await fetch(
      `https://musicbrainz.org/ws/2/artist/?query=${encodeURIComponent(query)}&limit=10&fmt=json`,
      { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } },
    );
    // 503 means we're being rate limited: try again on a later call.
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as { artists?: MbArtist[] };
    const key = nameKey(artist);
    const candidates = (json.artists ?? []).filter((a) => (a.score ?? 0) >= 85);
    const exact = candidates.filter((a) => a.name && nameKey(a.name) === key);
    const pool = exact.length ? exact : candidates.slice(0, 1);
    // Namesakes: the one whose tags match the show's genre, then one with a
    // country, then MusicBrainz's own ranking.
    const ranked = pool
      .map((a, i) => ({
        a,
        i,
        g: genreMatch(genre, (a.tags ?? []).map((t) => t.name ?? "").filter(Boolean)),
        c: mbCountry(a) ? 1 : 0,
      }))
      .sort((x, y) => y.g - x.g || y.c - x.c || x.i - y.i);
    const best = ranked[0]?.a;
    const country = mbCountry(best);
    return { ok: true, country, mbid: best?.id ?? null };
  } catch {
    return { ok: false };
  }
}

type WdRow = { code?: { value: string }; genres?: { value: string } };

/** Wikidata: items with this exact name and a music genre, and their country. */
async function lookupWikidata(artist: string, genre: string | undefined): Promise<string | null> {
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
  OPTIONAL { ?item wdt:P495 ?c1 }
  OPTIONAL { ?item wdt:P740/wdt:P17 ?c2 }
  OPTIONAL { ?item wdt:P27 ?c3 }
  BIND(COALESCE(?c1, ?c2, ?c3) AS ?c)
  ?c wdt:P297 ?code .
} GROUP BY ?item ?code LIMIT 10`;
  try {
    const res = await fetch(
      `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
      { headers: { "User-Agent": USER_AGENT, Accept: "application/sparql-results+json" } },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { results?: { bindings?: WdRow[] } };
    const rows = (json.results?.bindings ?? [])
      .map((r, i) => ({
        code: validCode(r.code?.value?.toUpperCase()),
        g: genreMatch(genre, (r.genres?.value ?? "").split("|").filter(Boolean)),
        i,
      }))
      .filter((r) => r.code)
      .sort((x, y) => y.g - x.g || x.i - y.i);
    return rows[0]?.code ?? null;
  } catch {
    return null;
  }
}

export async function lookupCountry(
  artist: string,
  genre: string | undefined,
): Promise<{ ok: true; country: string | null; mbid: string | null } | { ok: false }> {
  const mb = await lookupMusicBrainz(artist, genre);
  if (!mb.ok) return mb;
  if (mb.country) return mb;
  return { ok: true, country: await lookupWikidata(artist, genre), mbid: mb.mbid };
}
