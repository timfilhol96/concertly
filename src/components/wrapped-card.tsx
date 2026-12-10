import { formatDuration, plural } from "@/lib/utils";
import type { WrappedTheme } from "@/lib/wrapped-themes";
import { ratingColor } from "@/lib/rating-color";
import { SITE_URL } from "@/lib/site";

const SITE_HOST = SITE_URL.replace(/^https?:\/\//, "");

const COUNTRY_FLAGS: Record<string, string> = {
  "United States": "🇺🇸",
  USA: "🇺🇸",
  US: "🇺🇸",
  "United Kingdom": "🇬🇧",
  UK: "🇬🇧",
  England: "🇬🇧",
  Scotland: "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
  Wales: "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
  France: "🇫🇷",
  Germany: "🇩🇪",
  Spain: "🇪🇸",
  Italy: "🇮🇹",
  Portugal: "🇵🇹",
  Netherlands: "🇳🇱",
  Belgium: "🇧🇪",
  Ireland: "🇮🇪",
  Switzerland: "🇨🇭",
  Austria: "🇦🇹",
  Sweden: "🇸🇪",
  Norway: "🇳🇴",
  Denmark: "🇩🇰",
  Finland: "🇫🇮",
  Iceland: "🇮🇸",
  Poland: "🇵🇱",
  Czechia: "🇨🇿",
  "Czech Republic": "🇨🇿",
  Hungary: "🇭🇺",
  Greece: "🇬🇷",
  Canada: "🇨🇦",
  Mexico: "🇲🇽",
  Brazil: "🇧🇷",
  Argentina: "🇦🇷",
  Chile: "🇨🇱",
  Colombia: "🇨🇴",
  Japan: "🇯🇵",
  "South Korea": "🇰🇷",
  China: "🇨🇳",
  "Hong Kong": "🇭🇰",
  Taiwan: "🇹🇼",
  Thailand: "🇹🇭",
  Singapore: "🇸🇬",
  Malaysia: "🇲🇾",
  Indonesia: "🇮🇩",
  Vietnam: "🇻🇳",
  Philippines: "🇵🇭",
  India: "🇮🇳",
  Australia: "🇦🇺",
  "New Zealand": "🇳🇿",
  "South Africa": "🇿🇦",
  Morocco: "🇲🇦",
  Egypt: "🇪🇬",
  Turkey: "🇹🇷",
  "United Arab Emirates": "🇦🇪",
  UAE: "🇦🇪",
  Israel: "🇮🇱",
};

export function countryFlag(name?: string | null): string {
  if (!name) return "🌍";
  return COUNTRY_FLAGS[name] ?? "🌍";
}

export type WrappedCardData = {
  year: number;
  shows: number;
  artists: number;
  venues: number;
  hours: number;
  prevYearShows?: number;
  bestRatedArtists?: Array<{ name: string; rating: number; image?: string | null }>;
  topVenues?: Array<{ name: string; count: number; country?: string | null }>;
  longest?: { artist: string; hours: number };
  shortest?: { artist: string; hours: number };
  topGenres?: Array<{ name: string; count: number; pct: number }>;
  festivals?: WrappedFestival[];
};

/** A festival you went to that year, as the card shows it. */
export type WrappedFestival = {
  name: string;
  country?: string | null;
  /** First and last day you were there (YYYY-MM-DD). */
  start: string;
  end: string;
  /** Distinct artists you saw there. */
  artists: number;
  /** Artists you marked as headliners. */
  headliners: string[];
  /** Your best-rated artist there, shown when no headliner is marked. */
  best?: { name: string; rating: number } | null;
};

/** At most this many wristbands on the card; the rest are a "+N more" line. */
const MAX_WRISTBANDS = 3;

// The year as a ticket stub, filled in by hand: amber ticket stock (tinted by
// the chosen theme), marker headline, handwritten fields, polaroids of the
// three best nights and a perforated stub with a barcode. Wide screens get
// the landscape ticket with the stub on the right; phones stack it.
export function WrappedStatCard({
  data,
  theme,
  className = "",
}: {
  data: WrappedCardData;
  theme: WrappedTheme;
  className?: string;
}) {
  const genres = (data.topGenres ?? []).slice(0, 5);
  const showsDiff = data.prevYearShows != null ? data.shows - data.prevYearShows : null;
  const top3 = (data.bestRatedArtists ?? []).slice(0, 3);
  const festivals = data.festivals ?? [];
  const home = data.topVenues?.[0];
  const ticket = `oklch(0.83 ${Math.min(Math.max(theme.chroma, 0.02), 0.15).toFixed(3)} ${theme.hue})`;
  const ink = "oklch(0.18 0.035 320)";
  const house = "oklch(0.165 0.04 305)";
  const serial = String(data.shows).padStart(4, "0");

  return (
    <section
      className={`relative overflow-hidden rounded-3xl p-4 sm:p-8 ${className}`}
      style={{
        background: `radial-gradient(120% 90% at 50% 0%, oklch(0.32 0.11 305), ${house} 65%)`,
      }}
      aria-label={`Concertly ${data.year} wrapped`}
    >
      <div
        className="font-hand relative flex flex-col overflow-hidden rounded-[18px] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)] md:flex-row"
        style={{ background: ticket, color: ink }}
      >
        {/* Main part of the ticket */}
        <div className="min-w-0 flex-1">
          <div className="px-6 pb-4 pt-5 md:px-8 md:pt-6">
            <div className="flex justify-between text-lg leading-none">
              <span>Admit one</span>
              <span>№ {serial}</span>
            </div>
            <h2 className="font-marker mt-3 text-5xl uppercase leading-[0.95] md:text-6xl">
              My {data.year}
              <br />
              on tour
            </h2>
            <p className="mt-2 text-xl leading-tight">
              {plural(data.shows, "show")} · {plural(data.artists, "artist")} ·{" "}
              {plural(data.venues, "venue")} · {formatDuration(data.hours)} live
            </p>
          </div>

          {top3.length > 0 && (
            <div
              className="border-t-2 border-dashed px-6 pb-5 pt-4 md:px-8"
              style={{ borderColor: ink }}
            >
              <p className="text-lg leading-none opacity-80">Best nights of the year</p>
              <ol className="mt-4 grid grid-cols-3 gap-3 sm:gap-5">
                {top3.map((a, i) => (
                  <li key={a.name} className="min-w-0">
                    <Snapshot artist={a.name} image={a.image} index={i} />
                    <p className="font-marker mt-2 line-clamp-3 text-sm leading-tight [overflow-wrap:anywhere] sm:text-lg">
                      <span className="opacity-60">#{i + 1}</span> {a.name}
                    </p>
                    <HandRating rating={a.rating} ink={ink} />
                  </li>
                ))}
              </ol>
            </div>
          )}

          {festivals.length > 0 && (
            <div
              className="border-t-2 border-dashed px-6 pb-5 pt-4 md:px-8"
              style={{ borderColor: ink }}
            >
              <p className="text-lg leading-none opacity-80">
                {festivals.length === 1
                  ? "Festival wristband"
                  : `${festivals.length} festival wristbands`}
              </p>
              <ul className="mt-3 space-y-3">
                {festivals.slice(0, MAX_WRISTBANDS).map((f, i) => (
                  <Wristband key={`${f.name}|${f.start}`} festival={f} index={i} ink={ink} />
                ))}
              </ul>
              {festivals.length > MAX_WRISTBANDS && (
                <p className="mt-2 text-lg leading-none opacity-80">
                  + {plural(festivals.length - MAX_WRISTBANDS, "more festival")}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 border-y-2 sm:grid-cols-3" style={{ borderColor: ink }}>
            <TicketField
              label="Home venue"
              className="border-b-2 sm:border-b-0 sm:border-r-2"
              ink={ink}
            >
              {home ? (
                <>
                  <span className="block break-words text-2xl font-bold leading-none">
                    {countryFlag(home.country)} {home.name}
                  </span>
                  <span className="text-lg">{plural(home.count, "visit")}</span>
                </>
              ) : (
                <span className="text-2xl font-bold">-</span>
              )}
            </TicketField>
            <TicketField
              label="Longest set"
              className="border-b-2 sm:border-b-0 sm:border-r-2"
              ink={ink}
            >
              {data.longest ? (
                <>
                  <span className="block break-words text-2xl font-bold leading-none">
                    {data.longest.artist}
                  </span>
                  <span className="text-lg">{formatDuration(data.longest.hours)}</span>
                </>
              ) : (
                <span className="text-2xl font-bold">-</span>
              )}
            </TicketField>
            <TicketField label={`vs ${data.year - 1}`} ink={ink}>
              <span className="block text-2xl font-bold leading-none">
                {showsDiff == null
                  ? "-"
                  : data.prevYearShows === 0
                    ? "First year!"
                    : `${showsDiff > 0 ? "+" : ""}${plural(showsDiff, "show")}`}
              </span>
            </TicketField>
          </div>

          {genres.length > 0 && (
            <div className="flex flex-wrap gap-2 px-6 pb-6 pt-4 md:px-8">
              {genres.map((g, i) => (
                <span
                  key={g.name}
                  className="border-2 px-3 py-0.5 text-lg font-bold leading-snug"
                  style={{
                    borderColor: ink,
                    background: GENRE_FILLS[i % GENRE_FILLS.length],
                    // A wobbly, hand-drawn outline.
                    borderRadius: "255px 15px 225px 15px / 15px 225px 15px 255px",
                    transform: `rotate(${i % 2 ? 1.2 : -1.2}deg)`,
                  }}
                >
                  {g.name} · {Math.round(g.pct)}%
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Perforation: dashed line with the two punched half-circles */}
        <div className="relative md:w-0">
          <div
            className="mx-4 border-t-2 border-dashed md:mx-0 md:my-4 md:h-[calc(100%-2rem)] md:border-l-2 md:border-t-0"
            style={{ borderColor: ink }}
          />
          <span
            className="absolute -left-4 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full md:-top-4 md:left-1/2 md:-translate-x-1/2 md:translate-y-0"
            style={{ background: house }}
            aria-hidden="true"
          />
          <span
            className="absolute -right-4 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full md:-bottom-4 md:left-1/2 md:right-auto md:top-auto md:-translate-x-1/2 md:translate-y-0"
            style={{ background: house }}
            aria-hidden="true"
          />
        </div>

        {/* The stub */}
        <div className="flex items-center gap-4 px-6 py-5 md:w-44 md:flex-col md:justify-between md:px-5 md:py-7">
          <div className="text-left md:text-center">
            <p className="text-lg leading-none">Shows</p>
            <p className="font-marker text-5xl leading-none">{data.shows}</p>
          </div>
          <div
            aria-hidden="true"
            className="h-11 flex-1 md:h-28 md:w-12 md:flex-none"
            style={{
              background: `repeating-linear-gradient(90deg, ${ink} 0 2px, transparent 2px 4px, ${ink} 4px 7px, transparent 7px 9px, ${ink} 9px 10px, transparent 10px 13px)`,
            }}
          />
          <a
            href={`${SITE_URL}/`}
            className="text-right leading-tight underline decoration-2 underline-offset-4 hover:opacity-80 md:text-center"
          >
            <span className="block text-base">Get your own at</span>
            <span className="block text-sm font-bold break-all">{SITE_HOST}</span>
          </a>
        </div>
      </div>
    </section>
  );
}

const SNAP_TILTS = [-3, 2, -1.5];

// Highlighter colours for the genre chips: bright, but light enough for ink.
const GENRE_FILLS = [
  "oklch(0.8 0.14 350)",
  "oklch(0.85 0.13 170)",
  "oklch(0.8 0.12 290)",
  "oklch(0.85 0.12 220)",
  "oklch(0.9 0.16 125)",
];

// An artist photo as a little taped-on snapshot.
function Snapshot({
  artist,
  image,
  index,
}: {
  artist: string;
  image?: string | null;
  index: number;
}) {
  return (
    <div
      className="relative bg-[#faf6ec] p-1.5 pb-1.5 shadow-[0_10px_18px_-10px_rgba(0,0,0,0.6)]"
      style={{ transform: `rotate(${SNAP_TILTS[index % SNAP_TILTS.length]}deg)` }}
    >
      <span
        aria-hidden="true"
        className="absolute -top-2 left-1/2 z-[1] h-4 w-12 -translate-x-1/2 rotate-[4deg] bg-[oklch(0.88_0.08_90/75%)] shadow-[0_1px_2px_rgba(0,0,0,0.15)]"
      />
      {image ? (
        <img src={image} alt={artist} className="aspect-square w-full object-cover" />
      ) : (
        <div
          aria-hidden="true"
          className="font-marker grid aspect-square w-full place-items-center bg-[#e9e3d4] text-3xl text-[#1f1a24]"
        >
          {artist
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase())
            .join("")}
        </div>
      )}
    </div>
  );
}

// "9.4/10" written by hand and circled in the rating's colour.
function HandRating({ rating, ink }: { rating: number; ink: string }) {
  return (
    <span
      className="mt-1 inline-block border-[2.5px] px-2 text-xl font-bold leading-snug"
      style={{
        borderColor: ratingColor(rating),
        borderRadius: "50% 45% 55% 40% / 55% 45% 50% 45%",
        color: ink,
        transform: "rotate(-3deg)",
      }}
    >
      {Number.isInteger(rating) ? rating : rating.toFixed(1)}
      <span className="text-base opacity-70">/10</span>
    </span>
  );
}

// Fabric festival wristbands: woven colour, a metal clasp, the festival in
// marker and the days in pen, with who headlined written underneath.
const WRISTBAND_FILLS = [
  "oklch(0.74 0.16 25)",
  "oklch(0.78 0.12 245)",
  "oklch(0.84 0.15 145)",
  "oklch(0.8 0.14 300)",
];
const BAND_TILTS = [-0.8, 0.6, -0.4];

/** "14–16 Jun", "30 Jun – 2 Jul", "25 Aug": the card already says which year. */
function bandDays(start: string, end: string): string {
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  const dm = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  if (start === end) return dm(s);
  if (s.getMonth() === e.getMonth()) return `${s.getDate()}–${dm(e)}`;
  return `${dm(s)} – ${dm(e)}`;
}

function Wristband({
  festival: f,
  index,
  ink,
}: {
  festival: WrappedFestival;
  index: number;
  ink: string;
}) {
  const fill = WRISTBAND_FILLS[index % WRISTBAND_FILLS.length];
  const days = bandDays(f.start, f.end);
  const shown = f.headliners.slice(0, 3);
  const moreHeadliners = f.headliners.length - shown.length;
  return (
    <li className="min-w-0">
      <div
        className="relative flex min-h-11 items-center gap-3 rounded-[10px] border-2 py-1.5 pl-11 pr-4 shadow-[0_6px_12px_-8px_rgba(0,0,0,0.6)]"
        style={{
          borderColor: ink,
          // The weave: fine horizontal threads over the band's colour.
          background: `repeating-linear-gradient(0deg, rgba(0,0,0,0.07) 0 2px, transparent 2px 4px), ${fill}`,
          transform: `rotate(${BAND_TILTS[index % BAND_TILTS.length]}deg)`,
        }}
      >
        <span
          aria-hidden="true"
          className="absolute left-3 top-1/2 h-7 w-5 -translate-y-1/2 rounded-[3px] border-2"
          style={{
            borderColor: ink,
            background: "linear-gradient(135deg, #f4f4f4, #9a9a9a 55%, #d8d8d8)",
          }}
        />
        <span className="font-marker line-clamp-2 min-w-0 flex-1 text-lg leading-tight [overflow-wrap:anywhere] sm:text-xl">
          {f.country && <span className="mr-1.5">{countryFlag(f.country)}</span>}
          {f.name}
        </span>
        {/* Phones have no room on the band: the days go underneath. */}
        <span className="hidden flex-none text-lg font-bold leading-none sm:block">{days}</span>
      </div>
      <div className="mt-1.5 flex flex-col pl-2 text-lg leading-tight [overflow-wrap:anywhere] sm:flex-row sm:flex-wrap sm:gap-x-1.5">
        {shown.length > 0 ? (
          <p>
            <span className="opacity-70">
              {shown.length + moreHeadliners === 1 ? "Headliner" : "Headliners"}:
            </span>{" "}
            <span className="font-bold">{shown.join(", ")}</span>
            {moreHeadliners > 0 && ` +${moreHeadliners}`}
          </p>
        ) : f.best ? (
          <p>
            <span className="opacity-70">Best:</span>{" "}
            <span className="font-bold">{f.best.name}</span>
          </p>
        ) : null}
        <p className="opacity-70">
          <span className="sm:hidden">{days} · </span>
          {(shown.length > 0 || f.best) && <span className="hidden sm:inline">· </span>}
          {plural(f.artists, "artist")}
        </p>
      </div>
    </li>
  );
}

function TicketField({
  label,
  ink,
  className = "",
  children,
}: {
  label: string;
  ink: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`min-w-0 px-4 py-3 md:px-6 ${className}`} style={{ borderColor: ink }}>
      <p className="text-base leading-none opacity-75">{label}</p>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}
