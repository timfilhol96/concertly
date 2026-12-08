// Rolls specific genres ("Post-Black Metal", "Beatdown Hardcore") up into a
// handful of broad families, so a genre mix with twenty niche tags still
// reads at a glance. Rules are checked in order; the first match wins.

export type GenreFamily =
  | "Metal"
  | "Hardcore & Punk"
  | "Indie & Dream Pop"
  | "Rock"
  | "Pop"
  | "Electronic"
  | "Hip-Hop & R&B"
  | "Folk & Country"
  | "Jazz, Blues & Classical"
  | "Other";

const RULES: Array<[RegExp, GenreFamily]> = [
  [/metalcore|deathcore|blackgaze|metal|doom|sludge|grind|djent/i, "Metal"],
  [/hardcore|punk|emo\b|screamo|oi!/i, "Hardcore & Punk"],
  [/indie|dream ?pop|shoegaze|lo-?fi|bedroom|chamber pop|twee|slowcore/i, "Indie & Dream Pop"],
  [/hip ?-?hop|rap\b|r&b|rnb|\bsoul|funk|trap\b|grime/i, "Hip-Hop & R&B"],
  [
    /electro|techno|house|edm|trance|dubstep|drum ?(and|&|n) ?bass|dnb|synth|ambient|idm|trip ?hop|dance/i,
    "Electronic",
  ],
  [/folk|country|americana|bluegrass|singer-songwriter|acoustic/i, "Folk & Country"],
  [/jazz|blues|classical|orchestra|opera|soundtrack/i, "Jazz, Blues & Classical"],
  [/rock|grunge|psych|garage|stoner|alternative|britpop|math/i, "Rock"],
  [/pop/i, "Pop"],
];

export function genreFamily(genre: string): GenreFamily {
  for (const [re, family] of RULES) if (re.test(genre)) return family;
  return "Other";
}

export type GenreFamilyItem = {
  family: GenreFamily;
  count: number;
  pct: number;
  /** The genres in this family, most shows first. */
  genres: Array<{ name: string; count: number }>;
};

/** Group a genre breakdown into families, biggest first ("Other" last). */
export function groupGenres(genres: Array<{ name: string; count: number }>): GenreFamilyItem[] {
  const total = genres.reduce((s, g) => s + g.count, 0) || 1;
  const byFamily = new Map<GenreFamily, GenreFamilyItem>();
  for (const g of genres) {
    const family = genreFamily(g.name);
    const item = byFamily.get(family) ?? { family, count: 0, pct: 0, genres: [] };
    item.count += g.count;
    item.genres.push({ name: g.name, count: g.count });
    byFamily.set(family, item);
  }
  return [...byFamily.values()]
    .map((f) => ({
      ...f,
      pct: Math.round((f.count / total) * 100),
      genres: f.genres.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => (a.family === "Other" ? 1 : b.family === "Other" ? -1 : b.count - a.count));
}
