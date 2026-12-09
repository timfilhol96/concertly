// Festivals: a show can name the festival it was part of (concerts.festival).
// Sets with the same festival name in the same year are one edition
// ("Download Festival 2019"), grouped on the Festivals page. Everything here
// is derived from the show list, so there is no festival table to keep in sync.

import type { Concert } from "@/lib/concerts";
import { canonicalizer } from "@/lib/concerts";
import { nameKey } from "@/lib/music-match";

export type FestivalEdition = {
  /** URL segment: "download-festival-2019". */
  slug: string;
  /** nameKey of the festival, shared by every year of it. */
  key: string;
  name: string;
  year: number;
  /** First and last day you were there. */
  start: string;
  end: string;
  /** Distinct dates with a set, oldest first. */
  days: string[];
  venue: string;
  city: string;
  country: string | null;
  /** Every set you logged there (attended and upcoming), by date. */
  sets: Concert[];
  /** Sets you've been to: what the numbers below count. */
  attended: Concert[];
  /** Artists you marked as headliners, in lineup order. */
  headliners: Concert[];
  /** Distinct artists you've seen there (attended sets). */
  artists: number;
  /** Distinct artists on your lineup, upcoming ones included. */
  lineup: number;
  avgRating: number | null;
  best: Concert | null;
  songs: number;
  /** All of its sets are still to come. */
  upcoming: boolean;
};

/** "Rock en Seine", 2019 → "rock-en-seine-2019". Same nameKey, same slug. */
export function festivalSlug(name: string, year: number | string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‘’`´']/g, "")
    .replace(/&|\+/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^the /, "")
    .replace(/\s+/g, "-");
  return `${base || "festival"}-${year}`;
}

/** The slug of the edition a show belongs to, or null for a regular gig. */
export function editionSlugOf(c: Pick<Concert, "festival" | "date">): string | null {
  return c.festival ? festivalSlug(c.festival, c.date.slice(0, 4)) : null;
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

/** Every festival edition in the list, newest first. Wishlist rows are left out. */
export function festivalEditions(list: Concert[]): FestivalEdition[] {
  const rows = list.filter((c) => c.festival && (c.status ?? "attended") !== "wishlist");
  if (rows.length === 0) return [];
  const venueOf = canonicalizer(rows, "venue");
  const cityOf = canonicalizer(rows, "city");
  const groups = new Map<string, Concert[]>();
  for (const c of rows) {
    const k = `${nameKey(c.festival!)}|${c.date.slice(0, 4)}`;
    const g = groups.get(k);
    if (g) g.push(c);
    else groups.set(k, [c]);
  }
  const out: FestivalEdition[] = [];
  for (const [k, sets] of groups) {
    const [key, y] = k.split("|");
    // By day, headliners first, then by your rating.
    sets.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        Number(!!b.headliner) - Number(!!a.headliner) ||
        b.rating - a.rating,
    );
    const name = mostCommon(sets.map((s) => s.festival!.trim()));
    const year = Number(y);
    const attended = sets.filter((s) => (s.status ?? "attended") === "attended");
    const days = [...new Set(sets.map((s) => s.date))].sort();
    const best = attended.reduce<Concert | null>(
      (b, s) => (!b || s.rating > b.rating ? s : b),
      null,
    );
    out.push({
      slug: festivalSlug(name, year),
      key,
      name,
      year,
      start: days[0],
      end: days[days.length - 1],
      days,
      venue: mostCommon(sets.map((s) => venueOf(s.venue))),
      city: mostCommon(sets.map((s) => cityOf(s.city))),
      country: mostCommon(sets.map((s) => s.country ?? "")) || null,
      sets,
      attended,
      headliners: sets.filter((s) => s.headliner),
      artists: new Set(attended.map((s) => nameKey(s.artist))).size,
      lineup: new Set(sets.map((s) => nameKey(s.artist))).size,
      avgRating: attended.length
        ? attended.reduce((s, c) => s + c.rating, 0) / attended.length
        : null,
      best,
      songs: attended.reduce((s, c) => s + (c.songsSeen ?? 0), 0),
      upcoming: attended.length === 0,
    });
  }
  return out.sort((a, b) => b.start.localeCompare(a.start));
}

/** The edition for a URL slug, whichever spelling of the name the link used. */
export function findEdition(editions: FestivalEdition[], slug: string): FestivalEdition | null {
  return (
    editions.find((e) => e.slug === slug) ??
    editions.find((e) => e.sets.some((s) => editionSlugOf(s) === slug)) ??
    null
  );
}

export type FestivalSummary = {
  /** Editions you've been to (not counting ones still to come). */
  editions: number;
  /** Distinct festivals across years. */
  festivals: number;
  sets: number;
  artists: number;
  /** The festival you've been to the most years, when that's more than one. */
  mostVisited: { name: string; key: string; years: number } | null;
  /** Your best-rated edition with at least two sets. */
  bestEdition: FestivalEdition | null;
};

export function festivalSummary(editions: FestivalEdition[]): FestivalSummary {
  const past = editions.filter((e) => !e.upcoming);
  const byKey = new Map<string, FestivalEdition[]>();
  for (const e of past) {
    const g = byKey.get(e.key);
    if (g) g.push(e);
    else byKey.set(e.key, [e]);
  }
  const top = [...byKey.values()].sort((a, b) => b.length - a.length)[0];
  const artistKeys = new Set(past.flatMap((e) => e.attended.map((s) => nameKey(s.artist))));
  const bestEdition =
    past
      .filter((e) => e.attended.length >= 2 && e.avgRating != null)
      .sort((a, b) => b.avgRating! - a.avgRating!)[0] ?? null;
  return {
    editions: past.length,
    festivals: byKey.size,
    sets: past.reduce((s, e) => s + e.attended.length, 0),
    artists: artistKeys.size,
    mostVisited:
      top && top.length > 1 ? { name: top[0].name, key: top[0].key, years: top.length } : null,
    bestEdition,
  };
}

/** Other years of the same festival, newest first. */
export function otherEditions(editions: FestivalEdition[], e: FestivalEdition): FestivalEdition[] {
  return editions.filter((x) => x.key === e.key && x.slug !== e.slug);
}

/** Festival names you've used, most used first, for the form's suggestions. */
export function festivalNames(list: Concert[]): string[] {
  const counts = new Map<string, { name: string; n: number }>();
  for (const c of list) {
    if (!c.festival) continue;
    const k = nameKey(c.festival);
    const cur = counts.get(k);
    if (cur) cur.n++;
    else counts.set(k, { name: c.festival.trim(), n: 1 });
  }
  return [...counts.values()].sort((a, b) => b.n - a.n).map((x) => x.name);
}

const DAY = 24 * 3600 * 1000;
function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
}

/**
 * The festival a new set is probably part of: one of your festival sets at
 * the same place within three days. Used to offer it on the Log a show form.
 */
export function nearbyFestival(
  list: Concert[],
  p: { date: string; venue: string; city: string },
  same: (a: string, b: string) => boolean,
): string | null {
  if (!p.date || !p.venue.trim()) return null;
  const hit = list.find(
    (c) =>
      c.festival &&
      Math.abs(dayDiff(c.date, p.date)) <= 3 &&
      same(c.venue, p.venue) &&
      (!p.city.trim() || same(c.city, p.city)),
  );
  return hit?.festival ?? null;
}

// ---------- Festivals logged before this feature ----------

export type FestivalSuggestion = {
  /** Stable id for dismissing: venue and first day. */
  id: string;
  venue: string;
  city: string;
  start: string;
  end: string;
  rows: Concert[];
  /** A name taken from the venue or your notes, when one fits. */
  guess: string;
};

const FESTIVAL_WORD = /\b(fest|festival|festivalen|open ?air|fiesta)\b/i;
// "Download Fest!" in a note → "Download Fest".
const NAME_IN_TEXT = /((?:[A-Z0-9][\p{L}\p{N}'&.-]*\s+){1,4}(?:Fest(?:ival)?|Open Air))\b/u;

function guessName(rows: Concert[], venue: string): string {
  if (FESTIVAL_WORD.test(venue)) return venue;
  for (const r of rows) {
    for (const text of [r.tour, r.notes]) {
      const m = text?.match(NAME_IN_TEXT);
      if (m) return m[1].trim();
    }
  }
  return "";
}

/**
 * Runs of attended sets with no festival that look like one: three or more
 * artists at the same place over consecutive days, or five or more on one
 * day, or any set at a venue called "… Festival". Same-night support acts at
 * a club (two or three bands) don't qualify.
 */
export function festivalSuggestions(list: Concert[], dismissed: Set<string>): FestivalSuggestion[] {
  const rows = list.filter((c) => !c.festival && (c.status ?? "attended") === "attended");
  if (rows.length === 0) return [];
  const venueOf = canonicalizer(rows, "venue");
  const cityOf = canonicalizer(rows, "city");
  const byPlace = new Map<string, Concert[]>();
  for (const c of rows) {
    const k = `${venueOf(c.venue)}|${cityOf(c.city)}`;
    const g = byPlace.get(k);
    if (g) g.push(c);
    else byPlace.set(k, [c]);
  }
  const out: FestivalSuggestion[] = [];
  for (const [place, group] of byPlace) {
    const [venue, city] = place.split("|");
    group.sort((a, b) => a.date.localeCompare(b.date));
    // Split into runs of consecutive days.
    const runs: Concert[][] = [];
    for (const c of group) {
      const run = runs[runs.length - 1];
      if (run && dayDiff(run[run.length - 1].date, c.date) <= 1) run.push(c);
      else runs.push([c]);
    }
    for (const run of runs) {
      const artists = new Set(run.map((c) => nameKey(c.artist))).size;
      const days = new Set(run.map((c) => c.date)).size;
      const perDay = Math.max(
        ...[...new Set(run.map((c) => c.date))].map((d) => run.filter((c) => c.date === d).length),
      );
      const looksLikeOne =
        FESTIVAL_WORD.test(venue) || (artists >= 3 && (days >= 2 || perDay >= 5));
      if (!looksLikeOne) continue;
      const id = `${nameKey(venue)}|${run[0].date}`;
      if (dismissed.has(id)) continue;
      out.push({
        id,
        venue,
        city,
        start: run[0].date,
        end: run[run.length - 1].date,
        rows: [...run].sort((a, b) => a.date.localeCompare(b.date) || b.rating - a.rating),
        guess: guessName(run, venue),
      });
    }
  }
  return out.sort((a, b) => b.start.localeCompare(a.start));
}

const DISMISSED_KEY = "concertly:festival-suggestions-dismissed";

export function readDismissed(): Set<string> {
  if (typeof localStorage === "undefined") return new Set();
  try {
    const v = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function writeDismissed(ids: Set<string>) {
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify([...ids]));
  } catch {
    // Private mode: the suggestion just comes back next time.
  }
}

// ---------- Formatting ----------

/** "14–16 Jun 2019", "30 Jun – 2 Jul 2019", "25 Aug 2019". */
export function formatDateRange(start: string, end: string): string {
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  const dm = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const y = e.getFullYear();
  if (start === end) return `${dm(s)} ${y}`;
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear())
    return `${s.getDate()}–${dm(e)} ${y}`;
  if (s.getFullYear() === e.getFullYear()) return `${dm(s)} – ${dm(e)} ${y}`;
  return `${dm(s)} ${s.getFullYear()} – ${dm(e)} ${y}`;
}

// ---------- Log a festival: a draft that survives "Add an artist" ----------

/**
 * The festival picker's name and ticked shows, kept in this tab while the
 * person goes to log an artist, so coming back (saved or not) reopens the
 * picker as they left it, with the new show ticked.
 */
export type FestivalDraft = {
  /** The page the picker was opened on. */
  path: string;
  name: string;
  picked: string[];
  /** Set when leaving for Add an artist; the page reopens the picker. */
  returning: boolean;
};

const DRAFT_KEY = "concertly:festival-draft";

export function readFestivalDraft(): FestivalDraft | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null");
    if (!d || typeof d.path !== "string" || !Array.isArray(d.picked)) return null;
    return {
      path: d.path,
      name: typeof d.name === "string" ? d.name : "",
      picked: d.picked.filter((x: unknown): x is string => typeof x === "string"),
      returning: !!d.returning,
    };
  } catch {
    return null;
  }
}

export function writeFestivalDraft(d: FestivalDraft | null) {
  try {
    if (d) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Private mode: the picker just starts fresh.
  }
}

/** After logging a show from the picker: tick it for when the picker reopens. */
export function addToFestivalDraft(id: string) {
  const d = readFestivalDraft();
  if (d?.returning && !d.picked.includes(id))
    writeFestivalDraft({ ...d, picked: [...d.picked, id] });
}
