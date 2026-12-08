import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Download, Instagram, Link as LinkIcon, MessageCircle, Palette, Share2 } from "lucide-react";
import { useMemo, useState } from "react";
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
  genreBreakdown,
  getStats,
  canonicalizer,
  rankBy,
  uniqueShows,
  useConcerts,
  useProfile,
  type Concert,
} from "@/lib/concerts";
import { copyText } from "@/lib/clipboard";
import { formatDuration, plural } from "@/lib/utils";
import { createWrappedShare } from "@/lib/wrapped-share";
import type { WrappedSharePayload } from "@/lib/wrapped-share-types";
import { WrappedStatCard, type WrappedCardData } from "@/components/wrapped-card";

const CURRENT_YEAR = new Date().getFullYear();

export const Route = createFileRoute("/_authenticated/wrapped")({
  head: () => ({
    meta: [
      { title: "Your Wrapped · Concertly" },
      { name: "description", content: "Your personal Concertly Wrapped: top artists, venues, genres and hours lived live, in one shareable year-in-review card." },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { year?: number } => {
    const y = Number(s.year);
    return Number.isInteger(y) && y > 1900 && y <= CURRENT_YEAR + 1 ? { year: y } : {};
  },
  component: Wrapped,
});

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

import { WRAPPED_THEMES, genreColors, type WrappedThemeId } from "@/lib/wrapped-themes";
import { ctaClass } from "@/components/cta";
import { PageTitle } from "@/components/page-title";
import { PageSkeleton } from "@/components/page-skeleton";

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
  const [gradientId, setGradientId] = useState<GradientId>("noir");
  const gradient = GRADIENTS.find((g) => g.id === gradientId) ?? GRADIENTS[0];


  const yearConcerts = useMemo(
    () => concerts.filter((c) => new Date(c.date).getFullYear() === YEAR),
    [concerts, YEAR],
  );
  const priorConcerts = useMemo(
    () => concerts.filter((c) => new Date(c.date).getFullYear() < YEAR),
    [concerts, YEAR],
  );
  const yearShows = useMemo(() => uniqueShows(yearConcerts), [yearConcerts]);

  if (isLoading) return <PageSkeleton className="max-w-5xl" />;

  if (yearConcerts.length === 0) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-6 text-center">
        <p className="eyebrow text-brand">Concertly Wrapped</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">No {YEAR} shows yet.</h1>
        <p className="mt-3 text-muted-foreground">Log a gig from this year to unlock your Wrapped.</p>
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
  const moneySpent = yearConcerts.reduce((s, c) => s + (c.ticketPrice ?? 0), 0);

  const topVenue = rankBy(yearShows, "venue", 1)[0];
  const topCity = rankBy(yearShows, "city", 1)[0];

  const longestShow = [...yearConcerts].sort((a, b) => showLengthMinutes(b) - showLengthMinutes(a))[0];
  const longestMins = longestShow ? showLengthMinutes(longestShow) : 0;
  const timedShows = yearConcerts.filter((c) => showLengthMinutes(c) > 0);
  const shortestShow = [...timedShows].sort((a, b) => showLengthMinutes(a) - showLengthMinutes(b))[0];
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
  };


  const priorGenres = new Set(priorConcerts.map((c) => c.genre).filter(Boolean));
  const discoveredGenres = [...new Set(yearConcerts.map((c) => c.genre).filter(Boolean) as string[])]
    .filter((g) => !priorGenres.has(g));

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
      <div className="mb-8 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
        <PageTitle
          eyebrow="Concertly Wrapped"
          eyebrowClassName="text-brand"
          title={<>{YEAR} · {profile?.displayName ?? "You"}</>}
        />
        <div className="hidden flex-wrap items-center gap-2 md:flex">
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-surface px-4 py-2 text-xs font-semibold transition hover:bg-muted">
              <Palette className="h-3.5 w-3.5" /> Theme
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel className="text-[11px] uppercase tracking-widest text-muted-foreground">
                Gradient
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {GRADIENTS.map((g) => (
                <DropdownMenuItem
                  key={g.id}
                  onClick={() => setGradientId(g.id)}
                  className="flex items-center gap-2"
                >
                  <span
                    className="h-5 w-5 rounded-full border border-hairline"
                    style={{ backgroundImage: g.swatch }}
                  />
                  <span className="flex-1">{g.label}</span>
                  {gradientId === g.id && <Check className="h-3.5 w-3.5 text-brand" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-surface px-4 py-2 text-xs font-semibold transition hover:bg-muted">
              <Share2 className="h-3.5 w-3.5" /> Share
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-[11px] uppercase tracking-widest text-muted-foreground">
                Share your Wrapped
              </DropdownMenuLabel>
              <div className="px-2 pb-2 text-[11px] leading-snug text-muted-foreground">
                Heads up: share links are <span className="font-semibold text-foreground">public</span>. Anyone with the URL can view this recap without signing in.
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
                  topVenue: topVenue?.name,
                  topVenueCount: topVenue?.count,
                  topCity: topCity?.name,
                  topCityCount: topCity?.count,
                  topGenres: genres.slice(0, 5).map((g) => ({ name: g.name, count: g.count, pct: Math.round(g.pct) })),
                  discoveredGenres: discoveredGenres?.slice(0, 6),
                  newArtists: newArtists?.slice(0, 8),
                  longestShow: longestShow
                    ? { artist: longestShow.artist, songs: longestShow.setlist?.length ?? longestShow.songsSeen ?? 0, minutes: longestMins }
                    : undefined,
                  firstShow: firstShow
                    ? { artist: firstShow.artist, date: firstShow.date, venue: firstShow.venue, city: firstShow.city }
                    : undefined,
                  lastShow: lastShow
                    ? { artist: lastShow.artist, date: lastShow.date, venue: lastShow.venue, city: lastShow.city }
                    : undefined,
                  avgRating: Number(avgRating.toFixed(2)),
                  totalRated: yearConcerts.length,
                  topRated: topRated
                    ? { artist: topRated.artist, rating: topRated.rating, venue: topRated.venue, city: topRated.city }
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
                };
                const origin = typeof window !== "undefined" ? window.location.origin : "";
                const text = `My ${YEAR} Concertly Wrapped: ${plural(yearShows.length, "show")} · ${plural(artistsThisYear.size, "artist")} · ${plural(venuesThisYear.size, "venue")} · ${plural(citiesThisYear.size, "city", "cities")} · ${formatDuration(hoursLive)} live.`;
                const getShareUrl = async () => {
                  const id = await createWrappedShare(sharePayload, gradientId);
                  return `${origin}/w?id=${id}&card=1`;
                };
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
                          }
                          else window.location.href = wa;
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
                        if (ok) toast.success("Copied, paste into your Instagram story or DM");
                        else toast.message("Copy this link", { description: shareUrl, duration: 15000 });
                        window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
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
                        else toast.message("Copy this link", { description: shareUrl, duration: 15000 });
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
                  avgRating: Number(avgRating.toFixed(2)),
                },
                highlights: {
                  topVenue: topVenue?.name ?? null,
                  topCity: topCity?.name ?? null,
                  topRated: topRated ? { artist: topRated.artist, date: topRated.date, rating: topRated.rating } : null,
                  longestShowMinutes: longestMins,
                  peakWeekday: WEEKDAYS[peakWeekdayIdx],
                  peakMonth: MONTHS[peakMonthIdx],
                  newArtists,
                  discoveredGenres,
                  topGenres: genres,
                },
                shows: yearConcerts,
              };
              const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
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
            className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-surface px-4 py-2 text-xs font-semibold transition hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
        </div>
      </div>



      {/* HEADLINE */}
      <WrappedStatCard theme={gradient} data={cardData} />



      {/* #1s */}
      <Section title="Your #1s">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <WrappedCard label="Favorite venue" value={topVenue?.name ?? "-"} sub={topVenue ? plural(topVenue.count, "visit") : ""} tone="brand" />
          <WrappedCard label="Favorite city" value={topCity?.name ?? "-"} sub={topCity ? plural(topCity.count, "show") : ""} tone="teal" />
          <WrappedCard
            label="Longest show"
            value={longestShow?.artist ?? "-"}
            sub={longestShow ? `${plural(longestShow.setlist?.length ?? longestShow.songsSeen ?? 0, "song")} · ~${formatDuration(longestMins / 60)}` : ""}
            tone="pink"
          />
        </div>
      </Section>

      {/* Taste & genre */}
      <Section title="Taste & genre">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-hairline bg-card p-8">
            <p className="eyebrow text-muted-foreground">Top genres live</p>
            {genres.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">Add a genre to your shows to see this.</p>
            ) : (
              <ol className="mt-4 space-y-3">
                {genres.slice(0, 3).map((g, i) => (
                <li key={g.name} className="flex items-baseline gap-3">
                    <span className="font-display text-2xl font-semibold text-brand">{i + 1}</span>
                    <span className="font-display text-xl font-semibold">{g.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{plural(g.count, "show")}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="rounded-3xl border border-hairline bg-card p-8">
            <p className="eyebrow text-muted-foreground">Discovered live this year</p>
            {discoveredGenres.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No brand new genres. You know what you like.</p>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                {discoveredGenres.map((g) => (
                  <span key={g} className="rounded-lg border border-hairline bg-surface px-3 py-1.5 text-sm font-semibold">
                    {g}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </Section>

      {/* Firsts & milestones */}
      <Section title="Firsts & milestones">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <MilestoneCard label="First show of the year" concert={firstShow} />
          <MilestoneCard label="Last show of the year" concert={lastShow} />
        </div>
        <div className="mt-6 rounded-3xl border border-hairline bg-card p-8">
          <p className="eyebrow text-muted-foreground">
            First time seeing: {plural(newArtists.length, "new artist")}
          </p>
          {newArtists.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">All returning favorites this year.</p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {newArtists.map((a) => (
                <span key={a} className="rounded-lg border border-hairline bg-surface px-3 py-1.5 text-sm font-semibold">
                  {a}
                </span>
              ))}
            </div>
          )}
        </div>
      </Section>

      {/* Crowd & vibe */}
      <Section title="Crowd & vibe">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <WrappedCard label="Average rating" value={avgRating.toFixed(2)} sub={`out of 10 across ${plural(yearConcerts.length, "show")}`} tone="brand" />
          {topRated && (
            <WrappedCard
              label="Highest rated show"
              value={topRated.artist}
              sub={`${topRated.rating}/10 · ${topRated.venue}, ${topRated.city}`}
              tone="teal"
            />
          )}
        </div>
      </Section>

      {/* Patterns */}
      <Section title="Patterns & personality">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <WrappedCard
            label="Your concert weekday"
            value={WEEKDAYS[peakWeekdayIdx]}
            sub={`a ${WEEKDAYS[peakWeekdayIdx]}-night person`}
            tone="pink"
          />
          <WrappedCard
            label="Peak month"
            value={MONTHS[peakMonthIdx]}
            sub={plural(monthCounts[peakMonthIdx], "show")}
            tone="brand"
          />
          <WrappedCard
            label="Avg shows / active month"
            value={avgPerMonth.toFixed(1)}
            sub={`across ${plural(monthsWithShows, "month")}`}
            tone="teal"
          />
        </div>
      </Section>

      <div className="mt-10 rounded-3xl border border-hairline bg-card p-8 text-center">
        <h3 className="font-display text-2xl font-semibold">The story keeps writing itself.</h3>
        <p className="mt-2 text-muted-foreground">Log your next show to keep the streak alive.</p>
        <Link to="/add" className={ctaClass({ size: "lg" }, "mt-6")}>
          Log a show
        </Link>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-4 font-display text-2xl font-semibold tracking-tight md:text-3xl">{title}</h2>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/15 p-4 backdrop-blur">
      <p className="eyebrow opacity-80">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold md:text-3xl">{value}</p>
    </div>
  );
}

function CompactStat({
  label,
  value,
  children,
}: {
  label: string;
  value: string | number;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col p-5 md:p-6">
      <p className="font-display text-3xl font-semibold leading-none md:text-3xl">{value}</p>
      <p className="mt-1.5 text-xs font-bold uppercase tracking-widest opacity-80">{label}</p>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}



function MilestoneCard({ label, concert }: { label: string; concert: Concert | undefined }) {
  if (!concert) return null;
  return (
    <div className="rounded-3xl border border-hairline bg-card p-8">
      <p className="eyebrow text-muted-foreground">{label}</p>
      <p className="mt-3 font-display text-2xl font-semibold">{concert.artist}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {new Date(concert.date).toLocaleDateString("en", { dateStyle: "medium" })} · {concert.venue}, {concert.city}
      </p>
    </div>
  );
}

function WrappedCard({
  label, value, sub, tone, className = "",
}: { label: string; value: string; sub: string; tone: "brand" | "teal" | "pink"; className?: string }) {
  const ring = tone === "brand" ? "from-brand/25" : tone === "teal" ? "from-teal/25" : "from-pink/25";
  return (
    <div className={"relative overflow-hidden rounded-3xl border border-hairline bg-card p-8 " + className}>
      <p className="eyebrow text-muted-foreground">{label}</p>
      <p className="mt-3 font-display text-3xl font-semibold leading-tight md:text-3xl">{value}</p>
      <p className="mt-2 text-xs text-muted-foreground">{sub}</p>
      <div className={`pointer-events-none absolute -right-16 -bottom-16 h-48 w-48 rounded-full bg-gradient-to-br ${ring} to-transparent blur-2xl`} />
    </div>
  );
}
