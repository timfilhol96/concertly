import { formatDuration, plural } from "@/lib/utils";
import type { WrappedTheme } from "@/lib/wrapped-themes";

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
};

// The year as a ticket stub: amber ticket stock (tinted by the chosen theme),
// ink type, a perforated stub with a barcode. Wide screens get the classic
// landscape ticket with the stub on the right; phones stack it.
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
  const best = data.bestRatedArtists?.[0];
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
        className="relative flex flex-col overflow-hidden rounded-[18px] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)] md:flex-row"
        style={{ background: ticket, color: ink }}
      >
        {/* Main part of the ticket */}
        <div className="min-w-0 flex-1">
          <div className="px-6 pb-5 pt-6 md:px-8 md:pt-7">
            <div className="flex justify-between font-mono text-[11px] tracking-[0.08em]">
              <span>ADMIT ONE</span>
              <span>№ {serial}</span>
            </div>
            <h2 className="mt-3 font-display text-5xl font-bold uppercase leading-[0.92] tracking-tight md:text-6xl">
              My {data.year}
              <br />
              on tour
            </h2>
            <p className="mt-3 text-sm font-medium">
              {plural(data.shows, "show")} · {plural(data.artists, "artist")} ·{" "}
              {plural(data.venues, "venue")} · {formatDuration(data.hours)} live
            </p>
          </div>

          <div className="grid grid-cols-2 border-y-2" style={{ borderColor: ink }}>
            <TicketField label="Best night" className="border-r-2" ink={ink}>
              {best ? (
                <>
                  <span className="block break-words text-lg font-bold leading-tight">
                    {best.name}
                  </span>
                  <span className="text-xs">rated {best.rating}</span>
                </>
              ) : (
                <span className="text-lg font-bold">-</span>
              )}
            </TicketField>
            <TicketField label="Home venue" ink={ink}>
              {home ? (
                <>
                  <span className="block break-words text-lg font-bold leading-tight">
                    {countryFlag(home.country)} {home.name}
                  </span>
                  <span className="text-xs">{plural(home.count, "visit")}</span>
                </>
              ) : (
                <span className="text-lg font-bold">-</span>
              )}
            </TicketField>
          </div>

          <div className="grid grid-cols-2 gap-4 px-6 py-4 md:px-8">
            <div className="min-w-0">
              <p className="font-mono text-[10px] tracking-[0.08em]">LONGEST SET</p>
              {data.longest ? (
                <>
                  <p className="mt-1 break-words text-sm font-bold leading-tight">
                    {data.longest.artist}
                  </p>
                  <p className="text-xs">{formatDuration(data.longest.hours)}</p>
                </>
              ) : (
                <p className="mt-1 text-sm font-bold">-</p>
              )}
            </div>
            <div className="min-w-0 text-right">
              <p className="font-mono text-[10px] tracking-[0.08em]">VS {data.year - 1}</p>
              <p className="mt-1 text-sm font-bold">
                {showsDiff == null
                  ? "-"
                  : data.prevYearShows === 0
                    ? "First year on record"
                    : `${showsDiff > 0 ? "+" : ""}${plural(showsDiff, "show")}`}
              </p>
            </div>
          </div>

          {genres.length > 0 && (
            <div className="flex flex-wrap gap-1.5 px-6 pb-6 md:px-8">
              {genres.map((g) => (
                <span
                  key={g.name}
                  className="rounded-full border-2 px-2.5 py-0.5 text-xs font-semibold"
                  style={{ borderColor: ink }}
                >
                  {g.name} · {g.pct}%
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
            <p className="font-mono text-[10px] tracking-[0.08em]">SHOWS</p>
            <p className="font-display text-4xl font-bold leading-none">{data.shows}</p>
          </div>
          <div
            aria-hidden="true"
            className="h-11 flex-1 md:h-28 md:w-12 md:flex-none"
            style={{
              background: `repeating-linear-gradient(90deg, ${ink} 0 2px, transparent 2px 4px, ${ink} 4px 7px, transparent 7px 9px, ${ink} 9px 10px, transparent 10px 13px)`,
            }}
          />
          <span className="font-mono text-[11px] font-bold">concertly.app</span>
        </div>
      </div>
    </section>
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
    <div className={`min-w-0 px-6 py-3.5 md:px-8 ${className}`} style={{ borderColor: ink }}>
      <p className="font-mono text-[10px] uppercase tracking-[0.08em]">{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}
