import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Download, Instagram, Link as LinkIcon, MessageCircle, Share2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  attendedOnly,
  genreBreakdown,
  getStats,
  canonicalizer,
  rankBy,
  uniqueShows,
  useConcerts,
  useProfile,
  type Concert,
  venueLabel,
} from "@/lib/concerts";
import { copyText } from "@/lib/clipboard";
import { cn, formatDuration, plural } from "@/lib/utils";
import { RatingBadge } from "@/components/rating-badge";
import { createWrappedShare } from "@/lib/wrapped-share";
import type { WrappedSharePayload } from "@/lib/wrapped-share-types";
import {
  WrappedStatCard,
  type WrappedCardData,
  type WrappedFestival,
} from "@/components/wrapped-card";
import { festivalEditions } from "@/lib/festivals";

const CURRENT_YEAR = new Date().getFullYear();

export const Route = createFileRoute("/_authenticated/wrapped")({
  head: () => ({
    meta: [
      { title: "Your Wrapped · Concertly" },
      {
        name: "description",
        content:
          "Your personal Concertly Wrapped: top artists, venues, genres and hours lived live, in one shareable year-in-review card.",
      },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { year?: number } => {
    const y = Number(s.year);
    return Number.isInteger(y) && y > 1900 && y <= CURRENT_YEAR + 1 ? { year: y } : {};
  },
  component: Wrapped,
});

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

import { WRAPPED_THEMES, type WrappedThemeId } from "@/lib/wrapped-themes";
import { ctaClass } from "@/components/cta";
import { useSpendInOneCurrency } from "@/lib/currency";
import { PageTitle } from "@/components/page-title";
import { PageSkeleton } from "@/components/page-skeleton";
import { BackButton } from "@/components/back-button";

const GRADIENTS = WRAPPED_THEMES;
type GradientId = WrappedThemeId;

function showLengthMinutes(c: Concert) {
  const songs = c.setlist?.length ?? c.songsSeen ?? 0;
  return songs * 4; // ~4 min per song
}

function Wrapped() {
  const { year: yearParam } = Route.useSearch();
  const YEAR = yearParam ?? CURRENT_YEAR;
  const { data: profile } = useProfile();
  const { data: concerts = [], isLoading } = useConcerts();
  const [gradientId, setGradientId] = useState<GradientId>("ticket");
  const gradient = GRADIENTS.find((g) => g.id === gradientId) ?? GRADIENTS[0];
  // Set while rendering the Share menu: creates the link as soon as the menu opens,
  // so the clicks below can open WhatsApp / Instagram without losing the tap.
  const prefetchShare = useRef<() => void>(() => {});

  const yearConcerts = useMemo(
    () => concerts.filter((c) => new Date(c.date).getFullYear() === YEAR),
    [concerts, YEAR],
  );
  const priorConcerts = useMemo(
    () => concerts.filter((c) => new Date(c.date).getFullYear() < YEAR),
    [concerts, YEAR],
  );
  const yearShows = useMemo(() => uniqueShows(yearConcerts), [yearConcerts]);
  // Ticket prices in one currency (the one most of this year's tickets are in).
  const spend = useSpendInOneCurrency(yearConcerts);

  if (isLoading) return <PageSkeleton className="max-w-5xl" />;

  if (yearConcerts.length === 0) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-6 text-center">
        <p className="eyebrow text-brand">Concertly Wrapped</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">
          No {YEAR} shows yet.
        </h1>
        <p className="mt-3 text-muted-foreground">
          Log a gig from this year to unlock your Wrapped.
        </p>
        <Link to="/add" className={ctaClass({ size: "lg" }, "mt-6")}>
          Log a show
        </Link>
      </main>
    );
  }

  const stats = getStats(yearShows);
  const artistsThisYear = new Set(yearConcerts.map((c) => c.artist));
  const venueOf = canonicalizer(yearShows, "venue");
  const cityOf = canonicalizer(yearShows, "city");
  const venuesThisYear = new Set(yearShows.map((c) => venueOf(c.venue)));
  const citiesThisYear = new Set(yearShows.map((c) => cityOf(c.city)));
  const countriesThisYear = new Set(yearShows.map((c) => c.country).filter(Boolean));
  const hoursLive = Math.round(
    yearConcerts.reduce((s, c) => s + (c.setlist?.length ?? c.songsSeen ?? 16) * 4, 0) / 60,
  );
  const moneySpent = Math.round(spend.concerts.reduce((s, c) => s + (c.ticketPrice ?? 0), 0));

  const topVenue = rankBy(yearShows, "venue", 1)[0];
  const topCity = rankBy(yearShows, "city", 1)[0];

  const longestShow = [...yearConcerts].sort(
    (a, b) => showLengthMinutes(b) - showLengthMinutes(a),
  )[0];
  const longestMins = longestShow ? showLengthMinutes(longestShow) : 0;
  const timedShows = yearConcerts.filter((c) => showLengthMinutes(c) > 0);
  const shortestShow = [...timedShows].sort(
    (a, b) => showLengthMinutes(a) - showLengthMinutes(b),
  )[0];
  const shortestMins = shortestShow ? showLengthMinutes(shortestShow) : 0;

  const prevYearShows = uniqueShows(
    concerts.filter((c) => new Date(c.date).getFullYear() === YEAR - 1),
  ).length;
  const showsDiff = yearShows.length - prevYearShows;

  const topRatedArtists = (() => {
    const seen = new Map<string, Concert>();
    for (const c of [...yearConcerts].sort((a, b) => b.rating - a.rating)) {
      if (!seen.has(c.artist)) seen.set(c.artist, c);
    }
    return [...seen.values()].slice(0, 3);
  })();

  const topVenues3 = rankBy(yearShows, "venue", 3).map((v) => ({
    ...v,
    country: yearShows.find((c) => venueOf(c.venue) === v.name)?.country ?? null,
  }));

  const rawGenres = genreBreakdown(yearShows).filter((g) => g.name !== "Unknown");
  const top5Genres = [...rawGenres].sort((a, b) => b.count - a.count).slice(0, 5);
  const top5Total = top5Genres.reduce((s, g) => s + g.count, 0) || 1;
  const genres = top5Genres.map((g) => ({ ...g, pct: (g.count / top5Total) * 100 }));

  // Festivals you went to this year, in the order you went.
  const festivals: WrappedFestival[] = festivalEditions(attendedOnly(yearConcerts))
    .filter((e) => !e.upcoming)
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((e) => {
      const headliners = [
        ...new Map(
          e.attended.filter((s) => s.headliner).map((s) => [s.artist.toLowerCase(), s.artist]),
        ).values(),
      ];
      return {
        name: e.name,
        country: e.country,
        start: e.start,
        end: e.end,
        artists: e.artists,
        headliners,
        best: e.best ? { name: e.best.artist, rating: e.best.rating } : null,
      };
    });

  const cardData: WrappedCardData = {
    year: YEAR,
    shows: yearShows.length,
    artists: artistsThisYear.size,
    venues: venuesThisYear.size,
    hours: hoursLive,
    prevYearShows,
    bestRatedArtists: topRatedArtists.map((c) => ({
      name: c.artist,
      rating: c.rating,
      image: c.artistImageUrl ?? null,
    })),
    topVenues: topVenues3.map((v) => ({ name: v.name, count: v.count, country: v.country })),
    longest: longestShow
      ? { artist: longestShow.artist, hours: Math.round((longestMins / 60) * 10) / 10 }
      : undefined,
    shortest: shortestShow
      ? { artist: shortestShow.artist, hours: Math.round((shortestMins / 60) * 10) / 10 }
      : undefined,
    topGenres: genres.map((g) => ({ name: g.name, count: g.count, pct: g.pct })),
    festivals,
  };

  const priorGenres = new Set(priorConcerts.map((c) => c.genre).filter(Boolean));
  const discoveredGenres = [
    ...new Set(yearConcerts.map((c) => c.genre).filter(Boolean) as string[]),
  ].filter((g) => !priorGenres.has(g));

  const sortedByDate = [...yearConcerts].sort((a, b) => (a.date < b.date ? -1 : 1));
  const firstShow = sortedByDate[0];
  const lastShow = sortedByDate[sortedByDate.length - 1];

  const priorArtists = new Set(priorConcerts.map((c) => c.artist));
  const newArtists = [...artistsThisYear].filter((a) => !priorArtists.has(a));

  const avgRating = yearConcerts.reduce((s, c) => s + c.rating, 0) / yearConcerts.length;
  const topRated = [...yearConcerts].sort((a, b) => b.rating - a.rating)[0];

  // Weekday counts
  const weekdayCounts = Array(7).fill(0);
  for (const c of yearShows) weekdayCounts[new Date(c.date).getDay()]++;
  const peakWeekdayIdx = weekdayCounts.indexOf(Math.max(...weekdayCounts));

  // Monthly counts
  const monthCounts = Array(12).fill(0);
  for (const c of yearShows) monthCounts[new Date(c.date).getMonth()]++;
  const peakMonthIdx = monthCounts.indexOf(Math.max(...monthCounts));
  const monthsWithShows = monthCounts.filter((n) => n > 0).length;
  const avgPerMonth = yearShows.length / Math.max(monthsWithShows, 1);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10 md:py-14">
      <BackButton />
      <div className="mb-8 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
        <PageTitle
          eyebrow="Concertly Wrapped"
          eyebrowClassName="text-brand"
          title={
            <>
              {YEAR} · {profile?.displayName ?? "You"}
            </>
          }
        />
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu onOpenChange={(open) => open && prefetchShare.current()}>
            <DropdownMenuTrigger className={ctaClass({ size: "sm" })}>
              <Share2 className="h-3.5 w-3.5" /> Share
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-[11px] uppercase tracking-widest text-muted-foreground">
                Share your Wrapped
              </DropdownMenuLabel>
              <div className="px-2 pb-2 text-[11px] leading-snug text-muted-foreground">
                Heads up: share links are{" "}
                <span className="font-semibold text-foreground">public</span>. Anyone with the URL
                can view this recap without signing in.
              </div>
              <DropdownMenuSeparator />
              {(() => {
                const sharePayload: WrappedSharePayload = {
                  year: YEAR,
                  user: profile?.displayName ?? undefined,
                  shows: yearShows.length,
                  artists: artistsThisYear.size,
                  venues: venuesThisYear.size,
                  cities: citiesThisYear.size,
                  countries: countriesThisYear.size,
                  hours: hoursLive,
                  ticketSpend: moneySpent,
                  ticketCurrency: spend.currency,
                  topVenue: topVenue?.name,
                  topVenueCount: topVenue?.count,
                  topCity: topCity?.name,
                  topCityCount: topCity?.count,
                  topGenres: genres
                    .slice(0, 5)
                    .map((g) => ({ name: g.name, count: g.count, pct: Math.round(g.pct) })),
                  discoveredGenres: discoveredGenres?.slice(0, 6),
                  newArtists: newArtists?.slice(0, 8),
                  longestShow: longestShow
                    ? {
                        artist: longestShow.artist,
                        songs: longestShow.setlist?.length ?? longestShow.songsSeen ?? 0,
                        minutes: longestMins,
                      }
                    : undefined,
                  firstShow: firstShow
                    ? {
                        artist: firstShow.artist,
                        date: firstShow.date,
                        venue: venueLabel(firstShow),
                        city: firstShow.city,
                      }
                    : undefined,
                  lastShow: lastShow
                    ? {
                        artist: lastShow.artist,
                        date: lastShow.date,
                        venue: venueLabel(lastShow),
                        city: lastShow.city,
                      }
                    : undefined,
                  avgRating: Number(avgRating.toFixed(2)),
                  totalRated: yearConcerts.length,
                  topRated: topRated
                    ? {
                        artist: topRated.artist,
                        rating: topRated.rating,
                        venue: venueLabel(topRated),
                        city: topRated.city,
                      }
                    : undefined,
                  peakWeekday: WEEKDAYS[peakWeekdayIdx],
                  peakMonth: MONTHS[peakMonthIdx],
                  peakMonthCount: monthCounts[peakMonthIdx],
                  avgPerMonth: Number(avgPerMonth.toFixed(1)),
                  monthsWithShows,
                  prevYearShows,
                  bestRatedArtists: cardData.bestRatedArtists,
                  topVenues: cardData.topVenues,
                  longestHours: cardData.longest?.hours,
                  shortestShow: cardData.shortest,
                  festivals: festivals.slice(0, 12).map((f) => ({
                    ...f,
                    headliners: f.headliners.slice(0, 6),
                  })),
                };
                const origin = typeof window !== "undefined" ? window.location.origin : "";
                const text = `My ${YEAR} Concertly Wrapped: ${plural(yearShows.length, "show")} · ${plural(artistsThisYear.size, "artist")} · ${plural(venuesThisYear.size, "venue")} · ${plural(citiesThisYear.size, "city", "cities")} · ${formatDuration(hoursLive)} live.`;
                const getShareUrl = async () => {
                  const id = await createWrappedShare(sharePayload, gradientId);
                  return `${origin}/w?id=${id}&card=1`;
                };
                prefetchShare.current = () => void getShareUrl().catch(() => {});
                return (
                  <>
                    <DropdownMenuItem
                      onClick={async () => {
                        const popup = window.open("", "_blank");
                        try {
                          const shareUrl = await getShareUrl();
                          const wa = `https://wa.me/?text=${encodeURIComponent(`${text}\n\n${shareUrl}`)}`;
                          if (popup) {
                            popup.opener = null;
                            popup.location.href = wa;
                          } else window.location.href = wa;
                        } catch {
                          popup?.close();
                          toast.error("Couldn't create share link");
                        }
                      }}
                    >
                      <MessageCircle className="mr-2 h-4 w-4 text-emerald-500" /> WhatsApp
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={async () => {
                        let shareUrl: string;
                        try {
                          shareUrl = await getShareUrl();
                        } catch {
                          toast.error("Couldn't create share link");
                          return;
                        }
                        const ok = await copyText(`${text} ${shareUrl}`);
                        if (ok) {
                          toast.success("Copied, paste into your Instagram story or DM");
                          window.open(
                            "https://www.instagram.com/",
                            "_blank",
                            "noopener,noreferrer",
                          );
                        } else
                          toast.message("Copy this link, then paste it on Instagram", {
                            description: shareUrl,
                            duration: 15000,
                          });
                      }}
                    >
                      <Instagram className="mr-2 h-4 w-4 text-pink-500" /> Instagram
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={async () => {
                        let shareUrl: string;
                        try {
                          shareUrl = await getShareUrl();
                        } catch {
                          toast.error("Couldn't create share link");
                          return;
                        }
                        const ok = await copyText(shareUrl);
                        if (ok) toast.success("Link copied to clipboard");
                        else
                          toast.message("Copy this link", {
                            description: shareUrl,
                            duration: 15000,
                          });
                      }}
                    >
                      <LinkIcon className="mr-2 h-4 w-4" /> Copy link
                    </DropdownMenuItem>
                  </>
                );
              })()}
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            onClick={() => {
              const payload = {
                year: YEAR,
                user: profile?.displayName ?? null,
                totals: {
                  shows: yearShows.length,
                  concerts: yearConcerts.length,
                  artists: artistsThisYear.size,
                  venues: venuesThisYear.size,
                  cities: citiesThisYear.size,
                  countries: countriesThisYear.size,
                  hoursLive,
                  ticketSpend: moneySpent,
                  ticketCurrency: spend.currency,
                  avgRating: Number(avgRating.toFixed(2)),
                },
                highlights: {
                  topVenue: topVenue?.name ?? null,
                  topCity: topCity?.name ?? null,
                  topRated: topRated
                    ? { artist: topRated.artist, date: topRated.date, rating: topRated.rating }
                    : null,
                  longestShowMinutes: longestMins,
                  peakWeekday: WEEKDAYS[peakWeekdayIdx],
                  peakMonth: MONTHS[peakMonthIdx],
                  newArtists,
                  discoveredGenres,
                  topGenres: genres,
                  festivals,
                },
                shows: yearConcerts,
              };
              const blob = new Blob([JSON.stringify(payload, null, 2)], {
                type: "application/json",
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `concertly-wrapped-${YEAR}.json`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
              toast.success("Exported your Wrapped");
            }}
            className={ctaClass({ size: "sm", variant: "surface" })}
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
        </div>
      </div>

      {/* HEADLINE */}
      <WrappedStatCard theme={gradient} data={cardData} />

      <div
        className="mt-4 flex flex-wrap items-center gap-2"
        role="radiogroup"
        aria-label="Ticket colour"
      >
        <span className="mr-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          Ticket colour
        </span>
        {GRADIENTS.map((g) => (
          <button
            key={g.id}
            type="button"
            role="radio"
            aria-checked={gradientId === g.id}
            aria-label={g.label}
            title={g.label}
            onClick={() => setGradientId(g.id)}
            className={cn(
              "grid h-7 w-7 place-items-center rounded-full ring-offset-2 ring-offset-background transition",
              gradientId === g.id ? "ring-2 ring-foreground" : "hover:scale-110",
            )}
            style={{
              background: `oklch(0.83 ${Math.min(Math.max(g.chroma, 0.02), 0.15).toFixed(3)} ${g.hue})`,
            }}
          >
            {gradientId === g.id && <Check className="h-3.5 w-3.5 text-[var(--grad-ink)]" />}
          </button>
        ))}
      </div>

      {/* Taste & genre */}
      <Section title="Taste & genre">
        <div className="grid grid-cols-1 gap-10 pt-4 md:grid-cols-2">
          <div className="paper -rotate-[0.8deg] rounded-sm px-7 pb-7 pt-8">
            <p className="font-marker text-xl uppercase leading-none">Top genres live</p>
            {genres.length === 0 ? (
              <p className="font-hand mt-4 text-xl">Add a genre to your shows to see this.</p>
            ) : (
              <ol className="mt-4 space-y-1.5">
                {genres.slice(0, 5).map((g, i) => (
                  <li
                    key={g.name}
                    className="flex items-baseline gap-3"
                    style={{ transform: `rotate(${((i * 37) % 7) / 10 - 0.3}deg)` }}
                  >
                    <span className="font-marker w-6 text-right text-base opacity-50">
                      {i + 1}.
                    </span>
                    <span className="font-marker text-xl">{g.name}</span>
                    <span className="font-hand ml-auto text-lg opacity-70">
                      {plural(g.count, "show")} · {Math.round(g.pct)}%
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="paper paper-ruled rotate-[0.6deg] rounded-sm py-7 pl-14 pr-7">
            <p className="font-hand text-2xl font-bold leading-8">New to you, live:</p>
            {discoveredGenres.length === 0 ? (
              <p className="font-hand text-xl leading-8">
                No brand new genres. You know what you like.
              </p>
            ) : (
              <p className="font-hand text-xl leading-8">{discoveredGenres.join(", ")}</p>
            )}
          </div>
        </div>
      </Section>

      {/* Firsts & milestones */}
      <Section title="Firsts & milestones">
        <ul className="space-y-2">
          <MilestoneStub label="First show" concert={firstShow} />
          {lastShow && lastShow.id !== firstShow?.id && (
            <MilestoneStub label="Latest show" concert={lastShow} />
          )}
        </ul>
        <div className="paper paper-ruled mt-8 -rotate-[0.4deg] rounded-sm py-7 pl-14 pr-7">
          <p className="font-hand text-2xl font-bold leading-8">
            First time seeing {plural(newArtists.length, "artist")}:
          </p>
          <p className="font-hand text-xl leading-8">
            {newArtists.length === 0
              ? "All returning favourites this year."
              : newArtists.join(", ")}
          </p>
        </div>
      </Section>

      {/* Patterns */}
      <Section title="Patterns & personality">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile
            accent="var(--grad-sunset)"
            label="Average rating"
            value={
              <span className="inline-flex items-center gap-2">
                <RatingBadge rating={avgRating} size="lg" />
              </span>
            }
            sub={`across ${plural(yearConcerts.length, "show")}`}
          />
          <Tile
            accent="var(--grad-aurora)"
            label="Night out"
            value={WEEKDAYS[peakWeekdayIdx]}
            sub={`your favourite gig night`}
          />
          <Tile
            accent="var(--grad-neon)"
            label="Peak month"
            value={MONTHS[peakMonthIdx]}
            sub={plural(monthCounts[peakMonthIdx], "show")}
          />
          <Tile
            accent="var(--grad-citrus)"
            label="Per active month"
            value={avgPerMonth.toFixed(1)}
            sub={`shows, across ${plural(monthsWithShows, "month")}`}
          />
        </div>
      </Section>

      <div
        className="ticket-notched ticket-stock mt-14 flex flex-col items-start justify-between gap-5 rounded-3xl px-7 py-8 md:flex-row md:items-center md:px-10"
        style={{ "--notch-at": "50%" } as React.CSSProperties}
      >
        <div>
          <p className="ticket-label">Admit one · Your next show</p>
          <h3 className="mt-2 font-display text-3xl font-bold tracking-tight">
            The story keeps writing itself.
          </h3>
          <p className="mt-1 opacity-80">Log your next show to keep the streak alive.</p>
        </div>
        <Link
          to="/add"
          className="inline-flex h-11 items-center rounded-lg bg-[var(--grad-ink)] px-5 text-sm font-semibold text-white hover:opacity-90"
        >
          Log a show
        </Link>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-14">
      <h2 className="mb-5 border-b border-hairline pb-3 font-display text-2xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

// A stat with a gradient accent bar, like the tiles on Stats.
function Tile({
  accent,
  label,
  value,
  sub,
}: {
  accent: string;
  label: string;
  value: React.ReactNode;
  sub?: string;
}) {
  return (
    <div className="relative min-w-0 overflow-hidden rounded-xl border border-hairline p-5">
      <span
        className="absolute inset-x-0 top-0 h-1"
        style={{ background: accent }}
        aria-hidden="true"
      />
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      {typeof value === "string" ? (
        <p
          className="stat-value mt-2 truncate bg-clip-text font-display text-3xl font-semibold leading-tight text-transparent"
          style={{ backgroundImage: accent }}
        >
          {value}
        </p>
      ) : (
        <div className="mt-2">{value}</div>
      )}
      {sub && <p className="mt-1 truncate text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

// A show as a torn stub, like a diary row.
function MilestoneStub({ label, concert }: { label: string; concert: Concert | undefined }) {
  if (!concert) return null;
  const date = new Date(`${concert.date}T00:00:00`)
    .toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
    .toUpperCase();
  return (
    <li className="ticket-torn stub-past rounded-r-xl pl-4 pr-3">
      <Link
        to="/show/$id"
        params={{ id: concert.id }}
        className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 py-3 md:grid-cols-[76px_48px_minmax(0,1fr)_auto] md:gap-4"
      >
        <span className="hidden items-center self-stretch border-r-2 border-dashed border-foreground/15 pr-3 font-mono text-xs tracking-wide text-muted-foreground md:flex">
          {date}
        </span>
        {concert.artistImageUrl ? (
          <img
            src={concert.artistImageUrl}
            alt=""
            loading="lazy"
            className="h-12 w-12 rounded-lg object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid h-12 w-12 place-items-center rounded-lg bg-surface-3 font-display text-sm font-semibold text-muted-foreground"
          >
            {concert.artist.slice(0, 2).toUpperCase()}
          </span>
        )}
        <span className="min-w-0">
          <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {label}
          </span>
          <span className="block truncate font-display text-base font-semibold md:text-[17px]">
            {concert.artist}
          </span>
          <span className="block truncate text-[13px] text-muted-foreground">
            <span className="md:hidden">{date} · </span>
            {[venueLabel(concert), concert.city].filter(Boolean).join(" · ")}
          </span>
        </span>
        <RatingBadge rating={concert.rating} />
      </Link>
    </li>
  );
}
