// Derived stats for the Insights page. Seeing the same artist twice in one
// year is rare, so per-year views focus on what's new and what stood out,
// and repeat-artist stats only appear across several years.
import { attendedOnly, canonicalizer, uniqueShows, type Concert } from "@/lib/concerts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 24 * 60 * 60 * 1000;

function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / DAY_MS);
}

/** First date each artist, venue, city and country appears, over all time. */
function firstSeen(list: Concert[]) {
  const artistOf = canonicalizer(list, "artist");
  const venueOf = canonicalizer(list, "venue");
  const cityOf = canonicalizer(list, "city");
  const countryOf = canonicalizer(list, "country");
  const sorted = [...list].sort((a, b) => (a.date < b.date ? -1 : 1));
  const artist = new Map<string, string>();
  const venue = new Map<string, string>();
  const city = new Map<string, string>();
  const country = new Map<string, string>();
  for (const c of sorted) {
    const a = artistOf(c.artist);
    if (a && !artist.has(a)) artist.set(a, c.date);
    const v = venueOf(c.venue);
    if (v && !venue.has(v)) venue.set(v, c.date);
    const ci = cityOf(c.city);
    if (ci && !city.has(ci)) city.set(ci, c.date);
    const co = countryOf(c.country);
    if (co && !country.has(co)) country.set(co, c.date);
  }
  return { artist, venue, city, country, artistOf, venueOf, cityOf, countryOf };
}

export type ReturningArtist = {
  name: string;
  lastSeen: string;
  /** Country of that last show. */
  lastCountry: string | null;
  imageUrl: string | null;
};

export type YearSummary = {
  shows: number;
  artists: number;
  newArtists: number;
  newArtistPct: number;
  newCities: string[];
  newCountries: string[];
  newVenues: number;
  avgRating: number | null;
  topRated: Concert[];
  returning: ReturningArtist[];
  busiestMonth: { label: string; count: number } | null;
  longestGapDays: number | null;
  /** The two shows either side of the longest wait. */
  longestGap: { days: number; from: Concert; to: Concert } | null;
  songsHeard: number;
};

/** What a single year looked like, measured against everything before it. */
export function yearSummary(all: Concert[], year: number): YearSummary {
  const list = attendedOnly(all);
  const seen = firstSeen(list);
  const inYear = list.filter((c) => yearOf(c.date) === year);
  const shows = uniqueShows(inYear);

  const artistsInYear = new Map<string, Concert>();
  for (const c of [...inYear].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const a = seen.artistOf(c.artist);
    if (a && !artistsInYear.has(a)) artistsInYear.set(a, c);
  }
  let newArtists = 0;
  const returning: ReturningArtist[] = [];
  for (const [name, c] of artistsInYear) {
    if (yearOf(seen.artist.get(name) ?? c.date) === year) {
      newArtists++;
      continue;
    }
    // Most recent sighting before this year.
    const before = list
      .filter((x) => seen.artistOf(x.artist) === name && yearOf(x.date) < year)
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    returning.push({
      name,
      lastSeen: before?.date ?? seen.artist.get(name)!,
      lastCountry: before?.country ?? null,
      imageUrl: c.artistImageUrl ?? before?.artistImageUrl ?? null,
    });
  }
  returning.sort((a, b) => (a.lastSeen < b.lastSeen ? -1 : 1));

  const isNew = (m: Map<string, string>, key: string) => yearOf(m.get(key) ?? "0") === year;
  const newCities = [...new Set(shows.map((s) => seen.cityOf(s.city)))].filter(
    (c) => c && isNew(seen.city, c),
  );
  const newCountries = [...new Set(shows.map((s) => seen.countryOf(s.country)))].filter(
    (c) => c && isNew(seen.country, c),
  );
  const newVenues = new Set(
    shows.map((s) => seen.venueOf(s.venue)).filter((v) => v && isNew(seen.venue, v)),
  ).size;

  const rated = shows.filter((s) => s.rating > 0);
  const avgRating = rated.length ? rated.reduce((s, c) => s + c.rating, 0) / rated.length : null;
  const topRated = [...rated]
    .sort((a, b) => b.rating - a.rating || (a.date < b.date ? -1 : 1))
    .slice(0, 5);

  const perMonth = new Array<number>(12).fill(0);
  for (const s of shows) perMonth[Number(s.date.slice(5, 7)) - 1]++;
  const max = Math.max(...perMonth);
  const busiestMonth = max > 0 ? { label: MONTHS[perMonth.indexOf(max)], count: max } : null;

  const byDate = [...shows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let longestGap: YearSummary["longestGap"] = null;
  for (let i = 1; i < byDate.length; i++) {
    const gap = daysBetween(byDate[i - 1].date, byDate[i].date);
    if (!longestGap || gap > longestGap.days)
      longestGap = { days: gap, from: byDate[i - 1], to: byDate[i] };
  }
  const longestGapDays = longestGap?.days ?? null;

  return {
    shows: shows.length,
    artists: artistsInYear.size,
    newArtists,
    newArtistPct: artistsInYear.size ? Math.round((newArtists / artistsInYear.size) * 100) : 0,
    newCities,
    newCountries,
    newVenues,
    avgRating,
    topRated,
    returning,
    busiestMonth,
    longestGapDays,
    longestGap,
    songsHeard: inYear.reduce((s, c) => s + (c.songsSeen ?? 0), 0),
  };
}

export type LoyalArtist = {
  name: string;
  shows: number;
  years: number;
  first: string;
  last: string;
  imageUrl: string | null;
  /** Every show, oldest first. */
  visits: Array<{ id: string; date: string; country: string | null }>;
};

/**
 * Artists seen in at least two different years, ranked by how many years
 * they show up in, then by shows. Only meaningful over several years.
 */
export function loyalArtists(all: Concert[], limit = 8): LoyalArtist[] {
  const list = attendedOnly(all);
  const artistOf = canonicalizer(list, "artist");
  const by = new Map<string, Concert[]>();
  for (const c of list) {
    const a = artistOf(c.artist);
    if (!a) continue;
    if (!by.has(a)) by.set(a, []);
    by.get(a)!.push(c);
  }
  const out: LoyalArtist[] = [];
  for (const [name, rows] of by) {
    const years = new Set(rows.map((r) => yearOf(r.date))).size;
    if (years < 2) continue;
    const dates = rows.map((r) => r.date).sort();
    out.push({
      name,
      shows: rows.length,
      years,
      first: dates[0],
      last: dates[dates.length - 1],
      imageUrl: rows.find((r) => r.artistImageUrl)?.artistImageUrl ?? null,
      visits: [...rows]
        .sort((x, y) => x.date.localeCompare(y.date))
        .map((r) => ({ id: r.id, date: r.date, country: r.country ?? null })),
    });
  }
  return out
    .sort((a, b) => b.years - a.years || b.shows - a.shows || (a.first < b.first ? -1 : 1))
    .slice(0, limit);
}

export type Comeback = {
  name: string;
  from: string;
  to: string;
  days: number;
  imageUrl: string | null;
};

/** The longest wait between two sightings of the same artist. */
export function longestComebacks(all: Concert[], limit = 3): Comeback[] {
  const list = attendedOnly(all);
  const artistOf = canonicalizer(list, "artist");
  const by = new Map<string, string[]>();
  const images = new Map<string, string>();
  for (const c of list) {
    const a = artistOf(c.artist);
    if (!a) continue;
    if (!by.has(a)) by.set(a, []);
    by.get(a)!.push(c.date);
    if (c.artistImageUrl && !images.has(a)) images.set(a, c.artistImageUrl);
  }
  const out: Comeback[] = [];
  for (const [name, dates] of by) {
    dates.sort();
    let best: Comeback | null = null;
    for (let i = 1; i < dates.length; i++) {
      const days = daysBetween(dates[i - 1], dates[i]);
      if (!best || days > best.days)
        best = { name, from: dates[i - 1], to: dates[i], days, imageUrl: images.get(name) ?? null };
    }
    if (best && best.days >= 365) out.push(best);
  }
  return out.sort((a, b) => b.days - a.days).slice(0, limit);
}

export type YearRow = {
  year: number;
  shows: number;
  newArtists: number;
  avgRating: number | null;
  topGenre: string | null;
  countries: number;
};

/** One row per year, oldest first, for comparing years side by side. */
export function yearByYear(all: Concert[]): YearRow[] {
  const list = attendedOnly(all);
  const seen = firstSeen(list);
  const years = [...new Set(list.map((c) => yearOf(c.date)))].sort((a, b) => a - b);
  return years.map((year) => {
    const inYear = list.filter((c) => yearOf(c.date) === year);
    const shows = uniqueShows(inYear);
    const newArtists = [...seen.artist.values()].filter((d) => yearOf(d) === year).length;
    const rated = shows.filter((s) => s.rating > 0);
    const genres = new Map<string, number>();
    for (const s of shows) if (s.genre) genres.set(s.genre, (genres.get(s.genre) ?? 0) + 1);
    const topGenre = [...genres.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return {
      year,
      shows: shows.length,
      newArtists,
      avgRating: rated.length ? rated.reduce((s, c) => s + c.rating, 0) / rated.length : null,
      topGenre,
      countries: new Set(shows.map((s) => seen.countryOf(s.country)).filter(Boolean)).size,
    };
  });
}

export type Milestone = { n: number; show: Concert };

/** The 1st show and every round-number show after it (10, 25, 50, 100, …). */
const MILESTONE_MARKS = [1, 10, 25, 50, 100, 150, 200, 250, 300, 400, 500, 750, 1000];

export function milestones(all: Concert[]): Milestone[] {
  const shows = uniqueShows(all).sort((a, b) => (a.date < b.date ? -1 : 1));
  return MILESTONE_MARKS.filter((n) => n <= shows.length).map((n) => ({ n, show: shows[n - 1] }));
}

/** The next round-number show still to come, and how many shows away it is. */
export function nextMilestone(all: Concert[]): { n: number; toGo: number } | null {
  const count = uniqueShows(all).length;
  const n = MILESTONE_MARKS.find((m) => m > count);
  return n ? { n, toGo: n - count } : null;
}
