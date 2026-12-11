import {
  Link,
  createFileRoute,
  useCanGoBack,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  attendedOnly,
  availableYears,
  genreBreakdown,
  monthlyStreak,
  rankBy,
  showsByDay,
  showsByMonth,
  showsByYear,
  uniqueShows,
  useConcerts,
  venueLabel,
} from "@/lib/concerts";
import { computeBadges, onThisDay, spendStats } from "@/lib/badges";
import { ArrowUpRight, ChevronDown, Ticket } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  convert,
  currencyName,
  formatMoney,
  useFxRates,
  useSpendInOneCurrency,
} from "@/lib/currency";
import type { Concert } from "@/lib/concerts";
import { useFriendConcerts, useFriendships } from "@/lib/friends";
import { plural } from "@/lib/utils";
import { ctaClass } from "@/components/cta";
import { PageTitle } from "@/components/page-title";
import { StatTile } from "@/components/stat-tile";
import { festivalEditions, festivalSummary } from "@/lib/festivals";
import { PageSkeleton } from "@/components/page-skeleton";
import {
  longestComebacks,
  loyalArtists,
  milestones,
  nextMilestone,
  yearByYear,
  yearSummary,
  type YearSummary,
} from "@/lib/insights";
import { RatingBadge } from "@/components/rating-badge";
import { groupGenres, type GenreFamilyItem } from "@/lib/genre-family";
import { countryCode, countryName, flagEmoji, useArtistOrigins } from "@/lib/artist-origin";
import { CountryFlag } from "@/components/country-flag";
import { MissingCountriesDialog } from "@/components/artist-country-picker";
import { ratingColor } from "@/lib/rating-color";
import { EmptyTicket } from "@/components/ticket";

// The selected year lives in the URL, so going back to Stats from a show (or
// reloading) lands on the year you were looking at, not the latest one.
type Search = { friendId?: string; year?: number | "all" };

function parseYear(v: unknown): number | "all" | undefined {
  if (v === "all") return "all";
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1900 && n <= 2999 ? n : undefined;
}

export const Route = createFileRoute("/_authenticated/stats")({
  head: () => ({
    meta: [
      { title: "Stats · Concertly" },
      {
        name: "description",
        content:
          "Deep live music insights: shows per year, month and day, top artists, venues, cities, countries and genre mix.",
      },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): Search => ({
    friendId: typeof s.friendId === "string" && s.friendId.length > 0 ? s.friendId : undefined,
    year: parseYear(s.year),
  }),
  component: Insights,
});

// Vivid series for the genre mix: each slice its own hue.
const CHART_COLORS = [
  "oklch(0.7 0.19 330)",
  "oklch(0.75 0.15 200)",
  "oklch(0.82 0.16 80)",
  "oklch(0.66 0.19 285)",
  "oklch(0.72 0.18 30)",
  "oklch(0.78 0.17 145)",
];

// Bar gradients, by chart. recharts only renders <defs> placed directly inside
// the chart (it drops custom child components), so they are written inline.
const BAR_GRADIENTS = {
  "g-year": ["#f06ab8", "#8a5cf0"],
  "g-month": ["#ffb547", "#f0584a"],
  "g-day": ["#3fd4c4", "#4a8ae8"],
} as const;

// Ranked lists (countries, cities, venues) each get their own gradient.
const RANK_GRADIENTS = {
  origins: "linear-gradient(90deg, oklch(0.8 0.15 150), oklch(0.72 0.14 200))",
  countries: "linear-gradient(90deg, oklch(0.75 0.13 200), oklch(0.68 0.16 260))",
  cities: "linear-gradient(90deg, oklch(0.82 0.15 75), oklch(0.7 0.19 20))",
  venues: "linear-gradient(90deg, oklch(0.72 0.17 320), oklch(0.64 0.18 285))",
} as const;
const CURRENT_YEAR = new Date().getFullYear();

type YearSel = number | "all";

function Insights() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const { friendId, year: yearParam } = Route.useSearch();
  const { data: friendData, isLoading: friendsLoading } = useFriendships();
  const friendProfile = friendId ? friendData?.profiles?.[friendId] : undefined;
  const isFriend = friendId
    ? (friendData?.friends?.some((f) => f.otherUserId === friendId) ?? false)
    : true;
  const ownConcertsQ = useConcerts();
  const friendConcertsQ = useFriendConcerts(friendId && isFriend ? friendId : null);
  const concerts = friendId ? (friendConcertsQ.data ?? []) : (ownConcertsQ.data ?? []);

  const nav = useNavigate();
  // Collapse rows that share date+venue (headliner + support acts) into a
  // single "show" - counts and streaks reflect shows attended, not artists seen.
  const shows = useMemo(() => uniqueShows(concerts), [concerts]);
  const years = availableYears(shows);
  const year: YearSel = yearParam ?? years[0] ?? CURRENT_YEAR;
  // Replace rather than push: the back button should leave Stats, not step
  // through every year you tapped.
  const setYear = (y: YearSel) =>
    nav({
      from: Route.fullPath,
      to: "/stats",
      search: (prev) => ({ ...prev, year: y }),
      replace: true,
      resetScroll: false,
    });

  // Filter to the selected year for all year-aware sections.
  const showsInYear = useMemo(
    () => (year === "all" ? shows : shows.filter((s) => s.date.startsWith(String(year)))),
    [shows, year],
  );
  const concertsInYear = useMemo(
    () => (year === "all" ? concerts : concerts.filter((c) => c.date.startsWith(String(year)))),
    [concerts, year],
  );

  const byMonth = showsByMonth(shows, year);
  const byYear = showsByYear(shows);
  const byDay = showsByDay(showsInYear);
  const genres = genreBreakdown(showsInYear).filter((g) => g.name !== "Unknown");
  const genreFamilies = groupGenres(genres);
  const topCountries = rankBy(showsInYear, "country", 6);
  const topCities = rankBy(showsInYear, "city", 6);
  const topVenues = rankBy(showsInYear, "venue", 6);
  // The country a city or venue is in, from the shows logged there.
  const countryOf = (field: "city" | "venue", name: string) =>
    mostCommon(
      showsInYear
        .filter((c) => (c[field] ?? "").trim().toLowerCase() === name.trim().toLowerCase())
        .map((c) => c.country ?? ""),
    );
  const streak = monthlyStreak(shows);

  const totalInRange = byMonth.reduce((s, m) => s + m.count, 0);
  const monthsCovered =
    year === "all"
      ? Math.max(1, monthsBetween(shows))
      : year === CURRENT_YEAR
        ? new Date().getMonth() + 1
        : 12;
  const avgPerMonth = totalInRange / monthsCovered;

  // Totals header: distinguish shows attended from artists seen.
  const totalShows = shows.length;
  const totalArtists = new Set(attendedOnly(concerts).map((c) => c.artist)).size;

  const scopeLabel = year === "all" ? "All time" : String(year);

  function handleMonthClick(monthIdx: number) {
    if (year === "all" || friendId) return;
    const m = String(monthIdx + 1).padStart(2, "0");
    nav({ to: "/diary", search: { month: `${year}-${m}` } });
  }

  function handleGenreClick(genre: string) {
    if (friendId) return;
    nav({
      to: "/diary",
      search: year === "all" ? { genre } : { genre, year: String(year) },
    });
  }

  function handleYearClick(y: number) {
    if (friendId) return;
    nav({ to: "/diary", search: { year: String(y) } });
  }

  function handleWeekdayClick(day: number) {
    if (friendId) return;
    nav({
      to: "/diary",
      search:
        year === "all" ? { weekday: String(day) } : { weekday: String(day), year: String(year) },
    });
  }

  if (friendsLoading || (friendId ? friendConcertsQ.isLoading : ownConcertsQ.isLoading)) {
    return <PageSkeleton />;
  }

  if (friendId && (!isFriend || !friendProfile)) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold">Not available</h1>
        <p className="mt-3 text-sm text-muted-foreground">You aren't friends with this user.</p>
        <Link to="/friends" className={ctaClass({}, "mt-6")}>
          Back to Friends
        </Link>
      </main>
    );
  }

  const headerTitle = friendProfile
    ? `${friendProfile.displayName.split(" ")[0]}'s stats`
    : "Stats";
  const firstYear = years.length ? years[years.length - 1] : null;
  const headerSub = `${plural(totalShows, "show")} · ${plural(totalArtists, "artist")}${
    firstYear ? ` since ${firstYear}` : ""
  }`;

  return (
    <main className="mx-auto max-w-[1180px] px-6 py-10 md:py-14">
      {friendProfile &&
        (canGoBack ? (
          <button
            type="button"
            onClick={() => router.history.back()}
            className="mb-4 inline-block text-sm text-muted-foreground hover:text-foreground"
          >
            ← Back
          </button>
        ) : (
          <Link
            to="/diary"
            search={{ friendId: friendId! }}
            className="mb-4 inline-block text-sm text-muted-foreground hover:text-foreground"
          >
            ← {friendProfile.displayName.split(" ")[0]}'s diary
          </Link>
        ))}
      <div className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <PageTitle title={headerTitle} description={headerSub} />
        <YearSwitch years={years} value={year} onChange={setYear} />
      </div>
      <Highlights
        concerts={attendedOnly(concertsInYear)}
        shows={showsInYear}
        byMonth={year === "all" ? null : byMonth}
        allShows={shows}
        scopeLabel={scopeLabel}
      />

      {year === "all" ? (
        <>
          <div className="mb-12">
            <ChartCard title="Shows by year" subtitle="All years">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={byYear} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="g-year" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={BAR_GRADIENTS["g-year"][0]} />
                      <stop offset="100%" stopColor={BAR_GRADIENTS["g-year"][1]} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 4" stroke="var(--hairline)" />
                  <XAxis
                    dataKey="year"
                    tickLine={false}
                    axisLine={false}
                    stroke="var(--muted-foreground)"
                    fontSize={11}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    stroke="var(--muted-foreground)"
                    fontSize={11}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--surface-2)" }}
                    contentStyle={{
                      background: "var(--card)",
                      border: "1px solid var(--hairline)",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="count"
                    radius={[6, 6, 0, 0]}
                    fill="url(#g-year)"
                    onClick={(d: { year?: string | number }) => {
                      if (d?.year != null) handleYearClick(Number(d.year));
                    }}
                    style={{ cursor: "pointer" }}
                  />
                </BarChart>
              </ResponsiveContainer>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Click a bar to see those shows.
              </p>
            </ChartCard>
          </div>

          <div className="mb-12 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile
              label="Shows"
              value={String(totalShows)}
              sub={plural(totalArtists, "artist")}
            />
            <StatTile
              label="Years"
              value={String(years.length)}
              sub={firstYear ? `since ${firstYear}` : ""}
            />
            <StatTile
              label="Monthly streak"
              value={String(streak.current)}
              sub={
                streak.current
                  ? "months in a row with a show"
                  : "log a show this month to start one"
              }
            />
            <StatTile label="Per month" value={avgPerMonth.toFixed(1)} sub="shows on average" />
          </div>

          <AllTimeSections concerts={concerts} multiYear={years.length > 1} />
          {!friendId && <OnThisDay concerts={concerts} />}
          {!friendId && <Badges concerts={concerts} />}
        </>
      ) : (
        <YearSections summary={yearSummary(concerts, year)} year={year} canWrap={!friendId} />
      )}

      <div className="grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-3">
        <div className="space-y-12">
          <ChartCard title="Genre mix" subtitle={scopeLabel}>
            {genreFamilies.length === 0 ? (
              <p className="text-sm text-muted-foreground">No genres logged yet.</p>
            ) : (
              <GenreStrip
                families={genreFamilies}
                onGenre={friendId ? undefined : handleGenreClick}
              />
            )}
          </ChartCard>
          <ArtistOrigins concerts={attendedOnly(concertsInYear)} scopeLabel={scopeLabel} />
        </div>

        <ChartCard
          className="lg:col-span-2"
          title="Shows per month & per day"
          subtitle={scopeLabel}
        >
          <div className="mb-6">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Per month</p>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={byMonth} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="g-month" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={BAR_GRADIENTS["g-month"][0]} />
                    <stop offset="100%" stopColor={BAR_GRADIENTS["g-month"][1]} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 4" stroke="var(--hairline)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--surface-2)" }}
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--hairline)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="count"
                  radius={[6, 6, 0, 0]}
                  fill="url(#g-month)"
                  onClick={(d: { month?: number }) =>
                    typeof d?.month === "number" && handleMonthClick(d.month)
                  }
                  style={{ cursor: year === "all" ? "default" : "pointer" }}
                />
              </BarChart>
            </ResponsiveContainer>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Average:{" "}
              <span className="font-semibold text-foreground">{avgPerMonth.toFixed(2)}</span> shows
              / month
              {year !== "all" && " · click a bar to see those shows"}
            </p>
          </div>

          <div className="border-t border-hairline pt-6">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Per day of the week</p>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={byDay} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="g-day" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={BAR_GRADIENTS["g-day"][0]} />
                    <stop offset="100%" stopColor={BAR_GRADIENTS["g-day"][1]} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 4" stroke="var(--hairline)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--surface-2)" }}
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--hairline)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="count"
                  radius={[6, 6, 0, 0]}
                  fill="url(#g-day)"
                  onClick={(d: { day?: number }) =>
                    typeof d?.day === "number" && handleWeekdayClick(d.day)
                  }
                  style={{ cursor: friendId ? "default" : "pointer" }}
                />
              </BarChart>
            </ResponsiveContainer>
            {!friendId && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                Click a bar to see those shows.
              </p>
            )}
          </div>
        </ChartCard>

        <ChartCard title="Top countries by shows" subtitle={scopeLabel}>
          {topCountries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No countries logged yet.</p>
          ) : (
            <ul className="space-y-3">
              {topCountries.map((c, i) => {
                const max = topCountries[0]?.count || 1;
                const share = showsInYear.length ? (c.count / showsInYear.length) * 100 : 0;
                const pct = (c.count / max) * 100;
                return (
                  <li key={c.name}>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="flex items-center gap-3">
                        <CountryFlag name={c.name} rank={i + 1} />
                        <span>{c.name}</span>
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {plural(c.count, "show")} ({Math.round(share)}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: RANK_GRADIENTS.countries }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ChartCard>

        <ChartCard title="Top cities by shows" subtitle={scopeLabel}>
          {topCities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No cities logged yet.</p>
          ) : (
            <ul className="space-y-3">
              {topCities.map((c, i) => {
                const max = topCities[0]?.count || 1;
                const share = showsInYear.length ? (c.count / showsInYear.length) * 100 : 0;
                const pct = (c.count / max) * 100;
                return (
                  <li key={c.name}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="flex items-center gap-3">
                        <span className="w-6 text-xs font-bold text-muted-foreground">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="flex min-w-0 items-center gap-2">
                          <CountryFlag
                            name={countryOf("city", c.name)}
                            className="w-auto text-xl"
                          />
                          <span className="truncate">{c.name}</span>
                        </span>
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {plural(c.count, "show")} ({Math.round(share)}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: RANK_GRADIENTS.cities }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ChartCard>

        <ChartCard title="Top venues by shows" subtitle={scopeLabel}>
          {topVenues.length === 0 ? (
            <p className="text-sm text-muted-foreground">No venues logged yet.</p>
          ) : (
            <ul className="space-y-3">
              {topVenues.map((v, i) => {
                const max = topVenues[0]?.count || 1;
                const share = showsInYear.length ? (v.count / showsInYear.length) * 100 : 0;
                const pct = (v.count / max) * 100;
                return (
                  <li key={v.name}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="flex items-center gap-3">
                        <span className="w-6 text-xs font-bold text-muted-foreground">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="flex min-w-0 items-center gap-2">
                          <CountryFlag
                            name={countryOf("venue", v.name)}
                            className="w-auto text-xl"
                          />
                          <span className="truncate">{v.name}</span>
                        </span>
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {plural(v.count, "show")} ({Math.round(share)}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: RANK_GRADIENTS.venues }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ChartCard>
      </div>

      <FestivalsSection concerts={concertsInYear} scopeLabel={scopeLabel} linkable={!friendId} />

      <SpendSection concerts={concerts} />
    </main>
  );
}

// Festivals in the selected year (or all time): how many, the sets seen
// there, and each festival with a link to its page (your own stats only).
function FestivalsSection({
  concerts,
  scopeLabel,
  linkable,
}: {
  concerts: Concert[];
  scopeLabel: string;
  linkable: boolean;
}) {
  const editions = useMemo(() => festivalEditions(attendedOnly(concerts)), [concerts]);
  if (editions.length === 0) return null;
  const summary = festivalSummary(editions);
  const top = [...editions]
    .sort((a, b) => b.artists - a.artists || b.start.localeCompare(a.start))
    .slice(0, 6);
  const max = top[0]?.artists || 1;
  return (
    <div className="mt-12">
      <ChartCard
        title="Festivals"
        subtitle={scopeLabel}
        right={
          linkable ? (
            <Link
              to="/festivals"
              className="text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              All festivals →
            </Link>
          ) : undefined
        }
      >
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="grid grid-cols-2 gap-3 self-start">
            <StatTile label="Festivals" value={String(summary.editions)} />
            <StatTile label="Artists seen" value={String(summary.artists)} />
          </div>
          <ul className="space-y-3">
            {top.map((e) => {
              const label = (
                <span className="flex min-w-0 items-center gap-2">
                  {e.country && <CountryFlag name={e.country} className="w-auto text-xl" />}
                  <span className="truncate">
                    {e.name} <span className="text-muted-foreground">{e.year}</span>
                  </span>
                </span>
              );
              return (
                <li key={e.slug}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                    {linkable ? (
                      <Link
                        to="/festivals/$slug"
                        params={{ slug: e.slug }}
                        className="flex min-w-0 hover:underline"
                      >
                        {label}
                      </Link>
                    ) : (
                      <span className="flex min-w-0">{label}</span>
                    )}
                    <ArtistFaces sets={e.attended} label={plural(e.artists, "artist")} />
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(e.artists / max) * 100}%`,
                        background: RANK_GRADIENTS.venues,
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </ChartCard>
    </div>
  );
}

// The artists of a festival as overlapping circles, headliners then most
// loved first; past
// six, a "+N" circle. Artists without a photo get their initials.
function ArtistFaces({ sets, label }: { sets: Concert[]; label: string }) {
  const seen = new Set<string>();
  const artists = [...sets]
    .sort((a, b) => Number(!!b.headliner) - Number(!!a.headliner) || b.rating - a.rating)
    .filter((s) => {
      const k = s.artist.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const shown = artists.slice(0, 6);
  const more = artists.length - shown.length;
  const circle =
    "grid h-7 w-7 flex-none place-items-center overflow-hidden rounded-full border-2 border-background bg-surface-3 text-[10px] font-semibold text-muted-foreground";
  return (
    <span className="flex flex-none -space-x-2" aria-label={label} title={label}>
      {shown.map((s) =>
        s.artistImageUrl ? (
          <img
            key={s.id}
            src={s.artistImageUrl}
            alt=""
            title={s.artist}
            loading="lazy"
            className={circle + " object-cover"}
          />
        ) : (
          <span key={s.id} className={circle} title={s.artist} aria-hidden="true">
            {s.artist
              .split(/\s+/)
              .map((w) => w[0])
              .filter(Boolean)
              .slice(0, 2)
              .join("")
              .toUpperCase()}
          </span>
        ),
      )}
      {more > 0 && (
        <span className={circle} aria-hidden="true">
          +{more}
        </span>
      )}
    </span>
  );
}

function monthsBetween(list: { date: string }[]): number {
  if (list.length === 0) return 1;
  let min = list[0].date;
  for (const c of list) if (c.date < min) min = c.date;
  const start = new Date(min);
  const now = new Date();
  return (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()) + 1;
}

// Where the artists in scope come from, by country of origin.
function ArtistOrigins({ concerts, scopeLabel }: { concerts: Concert[]; scopeLabel: string }) {
  const artists = useMemo(() => concerts.map((c) => c.artist), [concerts]);
  const genres = useMemo(() => {
    const g: Record<string, string> = {};
    for (const c of concerts) if (c.genre && !g[c.artist]) g[c.artist] = c.genre;
    return g;
  }, [concerts]);
  const images = useMemo(() => {
    const m: Record<string, string> = {};
    for (const c of concerts) if (c.artistImageUrl && !m[c.artist]) m[c.artist] = c.artistImageUrl;
    return m;
  }, [concerts]);
  const { originOf, pending, loading } = useArtistOrigins(artists, genres, images);
  const [fixOpen, setFixOpen] = useState(false);
  if (artists.length === 0) return null;

  const byCountry = new Map<string, Set<string>>();
  const seenArtists = new Set<string>();
  const missing: string[] = [];
  for (const a of artists) {
    const k = a.toLowerCase();
    if (seenArtists.has(k)) continue;
    seenArtists.add(k);
    const code = originOf(a);
    if (!code) {
      missing.push(a);
      continue;
    }
    const set = byCountry.get(code) ?? new Set<string>();
    set.add(a);
    byCountry.set(code, set);
  }
  const ranked = [...byCountry.entries()]
    .map(([code, set]) => ({ code, artists: [...set] }))
    .sort((a, b) => b.artists.length - a.artists.length || a.code.localeCompare(b.code));
  const max = ranked[0]?.artists.length || 1;
  const unknown = missing.length;
  const known = seenArtists.size - unknown;
  missing.sort((a, b) => a.localeCompare(b));
  const fixButton = !pending && unknown > 0 && (
    <button
      type="button"
      onClick={() => setFixOpen(true)}
      className="font-semibold text-brand underline decoration-dotted underline-offset-4 hover:opacity-80"
    >
      {plural(unknown, "artist")} without a country: add them
    </button>
  );

  return (
    <div>
      <ChartCard
        title="Artists from"
        subtitle={ranked.length ? plural(ranked.length, "country", "countries") : scopeLabel}
      >
        {ranked.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {pending || loading
              ? "Looking up where your artists are from…"
              : "No countries of origin found for these artists yet."}{" "}
            {fixButton}
          </p>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-x-10 gap-y-3 sm:grid-cols-2 lg:grid-cols-1">
              {ranked.slice(0, 6).map((r) => (
                <li key={r.code} title={r.artists.slice(0, 8).join(", ")}>
                  <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span aria-hidden="true" className="text-2xl leading-none">
                        {flagEmoji(r.code)}
                      </span>
                      <span className="truncate">{countryName(r.code)}</span>
                    </span>
                    <span className="flex-none font-mono text-xs text-muted-foreground">
                      {plural(r.artists.length, "artist")} (
                      {Math.round((r.artists.length / Math.max(1, known)) * 100)}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(r.artists.length / max) * 100}%`,
                        background: RANK_GRADIENTS.origins,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[11px] text-muted-foreground">
              Country of origin from MusicBrainz and Wikidata, or set by you.
              {ranked.length > 6
                ? ` Plus ${plural(ranked.length - 6, "more country", "more countries")}.`
                : ""}
              {pending ? ` Looking up ${plural(pending, "more artist")}…` : ""} {fixButton}
            </p>
          </>
        )}
      </ChartCard>
      <MissingCountriesDialog open={fixOpen} onOpenChange={setFixOpen} artists={missing} />
    </div>
  );
}

/** Genre mix: one stacked strip of families, with a legend you tap to see the genres inside. */
function GenreStrip({
  families,
  onGenre,
}: {
  families: GenreFamilyItem[];
  onGenre?: (genre: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const TOP = 4;
  const colorOf = (i: number) => CHART_COLORS[i % CHART_COLORS.length];
  const visible = showAll ? families : families.slice(0, TOP);
  const toggle = (family: string) => setOpen((o) => (o === family ? null : family));
  return (
    <div>
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full">
        {families.map((f, i) => (
          <button
            key={f.family}
            type="button"
            title={`${f.family} · ${f.pct}%`}
            aria-label={`${f.family}, ${f.pct}%`}
            onClick={() => {
              toggle(f.family);
              if (families.indexOf(f) >= TOP) setShowAll(true);
            }}
            className={cn(
              "h-full min-w-1.5 transition-opacity",
              open && open !== f.family && "opacity-35",
            )}
            style={{ flexGrow: f.count, background: colorOf(i) }}
          />
        ))}
      </div>
      <ul className="mt-5 divide-y divide-border/60">
        {visible.map((f) => {
          const i = families.indexOf(f);
          const isOpen = open === f.family;
          return (
            <li key={f.family}>
              <button
                type="button"
                onClick={() => toggle(f.family)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-3 py-2 text-left text-sm hover:text-foreground"
              >
                <span
                  className="h-2.5 w-2.5 flex-none rounded-full"
                  style={{ background: colorOf(i) }}
                />
                <span className="flex-1 font-semibold">{f.family}</span>
                <span className="font-mono text-xs text-muted-foreground">{f.pct}%</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 flex-none text-muted-foreground transition-transform",
                    isOpen && "rotate-180",
                  )}
                />
              </button>
              {isOpen && (
                <div className="flex flex-wrap gap-1.5 pb-3 pl-5">
                  {f.genres.map((g) => (
                    <button
                      key={g.name}
                      type="button"
                      onClick={() => onGenre?.(g.name)}
                      disabled={!onGenre}
                      className="rounded-full border border-border/70 px-2.5 py-0.5 text-xs text-muted-foreground hover:border-foreground/40 hover:text-foreground disabled:pointer-events-none"
                    >
                      {g.name}
                      <span className="ml-1 font-mono opacity-70">{g.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {families.length > TOP && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-2 text-xs font-semibold text-brand hover:underline"
        >
          {showAll ? "Show fewer" : `+${families.length - TOP} more families`}
        </button>
      )}
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
  className = "",
  right,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
  right?: React.ReactNode;
}) {
  return (
    <section className={"min-w-0 " + className}>
      <header className="mb-5 flex items-baseline justify-between gap-3 border-b border-hairline pb-3">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        <div className="flex items-center gap-3">
          {subtitle && (
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              {subtitle}
            </span>
          )}
          {right}
        </div>
      </header>
      {children}
    </section>
  );
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

function SpendSection({ concerts: all }: { concerts: Concert[] }) {
  // Every price in the currency most of your tickets are in, converted at
  // today's rates, so the totals add up.
  const spend = useSpendInOneCurrency(attendedOnly(all));
  const { data: fx } = useFxRates();
  const concerts = spend.concerts;
  const s = spendStats(concerts);
  if (s.count === 0) return null;
  const fmt = (n: number) => formatMoney(n, spend.currency);
  // The joke milestones are set in US dollars; move them into this currency.
  const factor = convert(1, "USD", spend.currency, fx?.rates) ?? 1;
  const maxYear = s.perYear.reduce((m, y) => Math.max(m, y.total), 0);
  const priced = attendedOnly(concerts)
    .filter((c) => (c.ticketPrice ?? 0) > 0)
    .sort((a, b) => (a.ticketPrice ?? 0) - (b.ticketPrice ?? 0));
  const cheapest = priced[0];
  const priciest = priced[priced.length - 1] ?? s.mostExpensive;
  const priceMax = Math.max(1, priciest?.ticketPrice ?? 0);
  const thisYearNum = new Date().getFullYear();
  const months = Array.from({ length: 12 }, () => 0);
  for (const c of priced) {
    const d = new Date(c.date);
    if (d.getFullYear() === thisYearNum) months[d.getMonth()] += c.ticketPrice ?? 0;
  }
  const monthMax = Math.max(1, ...months);
  const reachedLabel = SPEND_MILESTONES.filter(([amount]) => amount * factor <= s.total).at(
    -1,
  )?.[1];
  return (
    <section className="mt-12">
      <header className="mb-5 flex items-baseline justify-between gap-3 border-b border-hairline pb-3">
        <h2 className="font-display text-xl font-semibold">Spend</h2>
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          {plural(s.count, "show")} with a price
        </span>
      </header>
      {(spend.converted > 0 || spend.unconverted > 0) && (
        <p className="-mt-2 mb-4 text-[11px] text-muted-foreground">
          In {currencyName(spend.currency)}, the currency most of your tickets are in.
          {spend.converted > 0 &&
            ` ${plural(spend.converted, "ticket")} in other currencies converted at today's rates.`}
          {spend.unconverted > 0 &&
            ` ${plural(spend.unconverted, "ticket")} in other currencies left out until exchange rates load.`}
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        {/* The total, as a ticket with the milestone it has reached scribbled on. */}
        <div className="ticket-notched ticket-stock relative flex flex-col justify-between overflow-hidden rounded-2xl px-6 py-5 md:col-span-2">
          <p className="ticket-label opacity-75">Total spent · all time</p>
          <p className="font-marker mt-2 text-5xl leading-none sm:text-6xl">{fmt(s.total)}</p>
          <div className="mt-4 flex items-end justify-between gap-4">
            <p className="font-hand -rotate-2 text-2xl leading-none">
              {reachedLabel ? `${reachedLabel}!` : "Still cheap. For now."}
            </p>
            <p className="ticket-label whitespace-nowrap opacity-75">{plural(s.count, "ticket")}</p>
          </div>
          <span
            aria-hidden="true"
            className="barcode pointer-events-none absolute right-5 top-5 h-8 w-20 opacity-40"
          />
        </div>

        {/* This year, month by month. */}
        <div className="flex min-w-0 flex-col rounded-2xl border border-hairline p-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            This year
          </p>
          <p className="mt-1.5 font-display text-2xl font-semibold">{fmt(s.thisYear)}</p>
          <div className="mt-auto flex h-14 items-end gap-1 pt-3" aria-hidden="true">
            {months.map((m, i) => (
              <span key={i} className="flex h-full flex-1 flex-col justify-end">
                <span
                  className="block rounded-t-sm"
                  style={{
                    height: m ? `${Math.max(8, (m / monthMax) * 100)}%` : "3px",
                    background: m ? RANK_GRADIENTS.cities : "var(--hairline)",
                  }}
                />
              </span>
            ))}
          </div>
          <div className="mt-1 flex justify-between font-mono text-[9px] text-muted-foreground">
            <span>J</span>
            <span>D</span>
          </div>
        </div>

        {/* The priciest night, with the artist's photo. */}
        <div
          className="relative flex min-h-[9rem] min-w-0 flex-col justify-end overflow-hidden rounded-2xl border border-hairline p-4"
          style={
            priciest?.artistImageUrl
              ? undefined
              : {
                  background:
                    "linear-gradient(140deg, color-mix(in oklab, var(--pink) 30%, transparent), transparent 70%)",
                }
          }
        >
          {!priciest?.artistImageUrl && (
            <span
              aria-hidden="true"
              className="font-marker absolute -right-2 -top-4 rotate-12 text-[7rem] leading-none text-pink/25"
            >
              $
            </span>
          )}
          {priciest?.artistImageUrl && (
            <>
              <img
                src={priciest.artistImageUrl}
                alt=""
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
            </>
          )}
          <div className={cn("relative", priciest?.artistImageUrl && "text-white")}>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] opacity-80">
              Most expensive
            </p>
            <p className="mt-1 font-display text-2xl font-semibold">
              {priciest ? fmt(priciest.ticketPrice ?? 0) : "-"}
            </p>
            {priciest && <p className="truncate text-xs opacity-85">{priciest.artist}</p>}
          </div>
        </div>
      </div>

      {/* Every ticket on one line: where your average sits, cheapest to priciest. */}
      {priced.length > 1 && (
        <div className="mt-8">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <p className="eyebrow text-muted-foreground">Every ticket</p>
            <p className="font-mono text-[11px] text-muted-foreground">Avg {fmt(s.avg)} / show</p>
          </div>
          <div className="relative h-24">
            <span className="absolute left-0 right-0 top-12 border-t border-hairline" />
            <div
              className="absolute top-1 -translate-x-1/2 text-center"
              style={{ left: `${(s.avg / priceMax) * 100}%` }}
            >
              <span className="font-hand block whitespace-nowrap text-lg leading-none text-brand">
                average
              </span>
              <span className="mx-auto mt-0.5 block h-9 border-l-2 border-dashed border-brand" />
            </div>
            {priced.map((c, i) => (
              <Link
                key={c.id}
                to="/show/$id"
                params={{ id: c.id }}
                title={`${c.artist} · ${fmt(c.ticketPrice ?? 0)}`}
                className="absolute top-12 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background transition-transform hover:scale-150"
                style={{
                  left: `${((c.ticketPrice ?? 0) / priceMax) * 100}%`,
                  marginTop: `${(i % 3) * 7 - 7}px`,
                  background: ratingColor(c.rating),
                }}
              />
            ))}
            <div className="absolute bottom-0 left-0 font-mono text-[10px] text-muted-foreground">
              {fmt(0)}
            </div>
            <div className="absolute bottom-0 right-0 text-right font-mono text-[10px] text-muted-foreground">
              {fmt(priceMax)}
            </div>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            One dot per show, coloured by your rating. Cheapest: {cheapest?.artist} (
            {fmt(cheapest?.ticketPrice ?? 0)}).
          </p>
        </div>
      )}
      {s.perYear.length > 0 && (
        <div className="mt-8">
          <p className="mb-3 eyebrow text-muted-foreground">By year</p>
          {(() => {
            const { marks, scale } = spendMilestones(maxYear, factor);
            return (
              <div className="relative pt-16">
                {/* Handwritten milestones along the top, with dashed guides down
                    through every year's bar. */}
                {marks.map((m, i) => {
                  const left = (m.amount / scale) * 100;
                  const last = i === marks.length - 1;
                  return (
                    <div
                      key={m.amount}
                      className={cn(
                        "pointer-events-none absolute bottom-0 top-0",
                        i < marks.length - 2 && "hidden sm:block",
                      )}
                      style={{ left: `${left}%` }}
                      aria-hidden="true"
                    >
                      {!last && (
                        <div className="absolute bottom-0 top-[3.25rem] border-l-2 border-dashed border-foreground/20" />
                      )}
                      <div
                        className={cn(
                          "font-hand absolute top-0 w-max max-w-[7rem] text-[17px] leading-[1.05] sm:max-w-[11rem]",
                          last ? "right-0 text-right" : "text-center",
                          m.reached ? "text-brand" : "text-muted-foreground",
                        )}
                        style={{
                          transform: `${last ? "" : "translateX(-50%) "}rotate(${i % 2 ? 2 : -2}deg)`,
                        }}
                      >
                        <span className="block text-sm opacity-70">
                          {fmt(m.amount)}
                          {m.reached ? " ✓" : ""}
                        </span>
                        {m.label}
                      </div>
                    </div>
                  );
                })}
                <ul className="relative space-y-2.5">
                  {s.perYear.map((y) => {
                    const pct = scale ? (y.total / scale) * 100 : 0;
                    return (
                      <li key={y.year}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium">{y.year}</span>
                          <span className="font-mono text-muted-foreground">{fmt(y.total)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, background: RANK_GRADIENTS.cities }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })()}
        </div>
      )}
    </section>
  );
}

// Tongue-in-cheek spending milestones for the by-year bars.
const SPEND_MILESTONES: Array<[number, string]> = [
  [100, "Cheap date"],
  [250, "Earplugs money"],
  [500, "A festival pass"],
  [1000, "Was that rent?"],
  [2000, "A weekend in Tokyo"],
  [3000, "Your bank is calling"],
  [5000, "Could've bought a guitar"],
  [7500, "Merch table regular"],
  [10000, "You ARE the tour budget"],
  [20000, "Seek help (or a press pass)"],
];

/** The last three milestones passed plus the next one, and the bar scale. */
function spendMilestones(max: number, factor = 1) {
  // Milestones in this currency, rounded to two significant digits.
  const nice = (n: number) => {
    const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
    return Math.round(n / p) * p;
  };
  const list: Array<[number, string]> = SPEND_MILESTONES.map(([a, l]) => [nice(a * factor), l]);
  const nextIdx = list.findIndex(([amount]) => amount > max);
  const next = nextIdx === -1 ? null : list[nextIdx];
  const reached = list.filter(([amount]) => amount <= max).slice(-3);
  const scale = next ? next[0] : Math.max(max, 1);
  const marks = [
    ...reached.map(([amount, label]) => ({ amount, label, reached: true })),
    ...(next ? [{ amount: next[0], label: next[1], reached: false }] : []),
  ]
    // Keep labels from crowding at the start of the line.
    .filter((m, i, all) => i === all.length - 1 || m.amount / scale >= 0.15);
  return { marks, scale };
}

// ---------- Single year ----------

function formatDate(
  iso: string,
  opts: Intl.DateTimeFormatOptions = { month: "short", year: "numeric" },
) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, opts);
}

function YearSections({
  summary: y,
  year,
  canWrap,
}: {
  summary: YearSummary;
  year: number;
  canWrap: boolean;
}) {
  if (y.shows === 0) {
    return (
      <EmptyTicket
        className="mb-12"
        title={`No tickets from ${year} yet`}
        body="Log a show from this year and its stats appear here."
      />
    );
  }
  return (
    <>
      <section className="mb-8 flex flex-col gap-5 border-y border-hairline py-6 md:flex-row md:items-center md:justify-between">
        <p className="max-w-3xl font-display text-2xl font-semibold leading-snug tracking-tight md:text-[28px]">
          {yearSentence(y, year)}
        </p>
        {canWrap && (
          <Link
            to="/wrapped"
            search={{ year }}
            className="ticket-notched sheen inline-flex h-11 flex-none items-center gap-2 whitespace-nowrap rounded-lg bg-brand/15 px-7 text-sm font-semibold text-brand transition-colors hover:bg-brand/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Ticket className="h-4 w-4" aria-hidden="true" /> Your {year} Wrapped
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </section>

      <div className="mb-12 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          label="Shows"
          value={String(y.shows)}
          sub={`${plural(y.artists, "artist")} on stage`}
        />
        <StatTile
          label="First-timers"
          value={`${y.newArtistPct}%`}
          sub={`${plural(y.newArtists, "artist")} you'd never seen before`}
        />
        {y.newCities.length > 0 ? (
          <StatTile
            label="New places"
            value={String(y.newCities.length)}
            sub={`${y.newCities.slice(0, 3).join(", ")}${y.newCities.length > 3 ? "…" : ""}`}
          />
        ) : (
          // No new city this year: a 0 next to "10 new venues" read as a
          // contradiction, so the venues get the tile.
          <StatTile label="New venues" value={String(y.newVenues)} />
        )}
        <StatTile
          label="Avg rating"
          value={y.avgRating != null ? y.avgRating.toFixed(1) : "-"}
          sub={
            y.busiestMonth ? `Busiest month: ${y.busiestMonth.label} (${y.busiestMonth.count})` : ""
          }
        />
      </div>

      <div className="mb-12 grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-2">
        <ChartCard title="Best shows" subtitle={`Highest rated in ${year}`}>
          <ol className="space-y-3">
            {y.topRated.map((c, i) => (
              <li key={c.id}>
                <Link
                  to="/show/$id"
                  params={{ id: c.id }}
                  className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-surface-2"
                >
                  <span className="w-6 text-xs font-bold text-muted-foreground">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <ArtistAvatar url={c.artistImageUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{c.artist}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {venueLabel(c)} · {formatDate(c.date, { day: "numeric", month: "short" })}
                    </span>
                  </span>
                  <RatingBadge rating={c.rating} />
                </Link>
              </li>
            ))}
          </ol>
        </ChartCard>

        <ChartCard title="Back again" subtitle="Artists you'd seen in an earlier year">
          {y.returning.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Every artist you saw in {year} was a first.{" "}
              {y.newArtists > 0 && "That's a lot of discovering."}
            </p>
          ) : (
            <ul className="space-y-3">
              {y.returning.slice(0, 6).map((r) => (
                <li key={r.name} className="flex items-center gap-3">
                  <ArtistAvatar url={r.imageUrl} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.name}</span>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    last seen {formatDate(r.lastSeen)}
                    {countryCode(r.lastCountry) && (
                      <>
                        {" "}
                        in
                        <span title={r.lastCountry ?? undefined} className="text-lg leading-none">
                          {flagEmoji(countryCode(r.lastCountry)!)}
                        </span>
                      </>
                    )}
                  </span>
                </li>
              ))}
              {y.returning.length > 6 && (
                <li className="text-xs text-muted-foreground">and {y.returning.length - 6} more</li>
              )}
            </ul>
          )}
          {(y.newCountries.length > 0 || y.longestGap) && (
            <div className="mt-6 grid grid-cols-1 gap-3 border-t border-hairline pt-5 sm:grid-cols-2">
              {y.newCountries.length > 0 && (
                <div className="paper -rotate-1 rounded-sm px-4 pb-3 pt-4">
                  <p className="font-hand text-lg leading-none opacity-70">First time in</p>
                  <p className="font-marker mt-1.5 text-xl leading-tight">
                    {y.newCountries.join(", ")}
                  </p>
                </div>
              )}
              {y.longestGap && (
                <div className="paper rotate-1 rounded-sm px-4 pb-3 pt-4">
                  <p className="font-hand text-lg leading-none opacity-70">Longest wait</p>
                  <p className="font-marker mt-1.5 text-2xl leading-none">
                    {plural(y.longestGap.days, "day")}
                  </p>
                  <p className="font-hand mt-1 truncate text-base leading-tight opacity-80">
                    {y.longestGap.from.artist} → {y.longestGap.to.artist}
                  </p>
                </div>
              )}
            </div>
          )}
        </ChartCard>
      </div>
    </>
  );
}

// ---------- All time ----------

function AllTimeSections({ concerts, multiYear }: { concerts: Concert[]; multiYear: boolean }) {
  const loyal = loyalArtists(concerts);
  const comebacks = longestComebacks(concerts);
  const rows = yearByYear(concerts);
  const marks = milestones(concerts);
  const next = nextMilestone(concerts);
  // Without repeat artists the left card would sit mostly empty: give the table the row.
  const hasLoyal = multiYear && (loyal.length > 0 || comebacks.length > 0);

  return (
    <div className="mb-12 grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-2">
      {hasLoyal && (
        <ChartCard title="The ones you keep coming back to" subtitle="Seen in more than one year">
          {loyal.length > 0 && (
            <ol className="space-y-3">
              {loyal.map((a, i) => (
                <li key={a.name} className="flex items-center gap-3">
                  <span className="w-6 text-xs font-bold text-muted-foreground">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <ArtistAvatar url={a.imageUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{a.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {yearOfIso(a.first)} to {yearOfIso(a.last)}
                    </span>
                  </span>
                  {/* One flag per show, where it happened, with its year. */}
                  <span
                    className="flex flex-none flex-wrap justify-end gap-x-2 gap-y-1"
                    aria-label={`${plural(a.shows, "show")} over ${plural(a.years, "year")}`}
                  >
                    {a.visits.length > 5 && (
                      <span className="self-center font-mono text-[10px] text-muted-foreground">
                        +{a.visits.length - 5} earlier
                      </span>
                    )}
                    {a.visits.slice(-5).map((v) => (
                      <Link
                        key={v.id}
                        to="/show/$id"
                        params={{ id: v.id }}
                        title={`${v.country ?? "Unknown country"} · ${formatDate(v.date)}`}
                        className="flex w-8 flex-col items-center transition-transform hover:-translate-y-0.5"
                      >
                        <CountryFlag name={v.country ?? ""} className="w-auto text-2xl" />
                        {!countryCode(v.country) && (
                          <span className="grid h-7 w-7 place-items-center rounded-full border border-dashed border-hairline text-[10px] text-muted-foreground">
                            ?
                          </span>
                        )}
                        <span className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                          {v.date.slice(0, 4)}
                        </span>
                      </Link>
                    ))}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {comebacks.length > 0 && (
            <div className={cn(loyal.length > 0 && "mt-6 border-t border-hairline pt-5")}>
              <p className="mb-4 eyebrow text-muted-foreground">Longest comebacks</p>
              <ul className="space-y-5">
                {comebacks.map((c) => {
                  const pct = Math.max(18, (c.days / (comebacks[0]?.days || 1)) * 100);
                  const yrs = Math.round(c.days / 365);
                  return (
                    <li key={c.name} className="flex items-center gap-3">
                      <ArtistAvatar url={c.imageUrl} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-sm font-semibold">{c.name}</span>
                          <span className="font-hand -rotate-2 whitespace-nowrap text-xl leading-none text-brand">
                            {yrs} {yrs === 1 ? "year" : "years"} later!
                          </span>
                        </div>
                        {/* The gap as a dashed line between the two nights. */}
                        <div className="relative mt-2 h-3" style={{ width: `${pct}%` }}>
                          <span className="absolute left-1.5 right-1.5 top-1/2 border-t-2 border-dashed border-brand/50" />
                          <span className="absolute left-0 top-0 h-3 w-3 rounded-full bg-muted-foreground" />
                          <span className="absolute right-0 top-0 h-3 w-3 rounded-full bg-brand shadow-[0_0_10px_var(--brand)]" />
                        </div>
                        <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                          {formatDate(c.from)} <span aria-hidden="true">→</span> {formatDate(c.to)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </ChartCard>
      )}

      <ChartCard
        className={hasLoyal ? undefined : "lg:col-span-2"}
        title="Year by year"
        subtitle="How your years compare"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-widest text-muted-foreground">
                <th className="pb-2 font-semibold">Year</th>
                <th className="pb-2 text-right font-semibold">Shows</th>
                <th className="pb-2 pl-4 text-right font-semibold">New artists</th>
                <th className="pb-2 pl-6 text-center font-semibold">Avg</th>
                <th className="hidden pb-2 pl-6 font-semibold sm:table-cell">Top genre</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.year} className="border-t border-hairline">
                  <td className="py-2 font-semibold">{r.year}</td>
                  <td className="py-2 text-right font-mono">{r.shows}</td>
                  <td className="py-2 pl-4 text-right font-mono">{r.newArtists}</td>
                  <td className="py-2 pl-6 text-center">
                    <RatingBadge rating={r.avgRating} size="sm" />
                  </td>
                  <td className="hidden max-w-[16rem] truncate py-2 pl-6 text-muted-foreground sm:table-cell">
                    <span title={r.topGenre ?? undefined}>{r.topGenre ?? "-"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!hasLoyal && (
          <p className="mt-4 text-[11px] text-muted-foreground">
            {multiYear
              ? "No artist has made it into two different years yet. Once one does, your comebacks show up here."
              : "Comebacks fill in once you have shows from more than one year."}
          </p>
        )}
      </ChartCard>

      {marks.length > 0 && (
        <section className="lg:col-span-2">
          <header className="mb-6 flex items-baseline justify-between gap-3 border-b border-hairline pb-3">
            <h2 className="font-display text-xl font-semibold">Milestones</h2>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              Every round number
            </span>
          </header>
          {/* Tickets along a dashed line, oldest first, then the next one to come. */}
          <div className="relative">
            <span
              className="absolute left-0 right-0 top-5 hidden border-t-2 border-dashed border-foreground/15 md:block"
              aria-hidden="true"
            />
            <ol className="relative grid grid-cols-2 gap-4 md:grid-cols-[repeat(auto-fill,minmax(170px,1fr))]">
              {marks.map((m, i) => (
                <li key={m.n} className="flex flex-col items-center text-center">
                  <span
                    className="hidden h-3 w-3 rounded-full bg-brand ring-4 ring-background md:mt-3.5 md:block"
                    aria-hidden="true"
                  />
                  <Link
                    to="/show/$id"
                    params={{ id: m.show.id }}
                    className="ticket-notched ticket-stock mt-4 block w-full rounded-xl px-4 pb-3 pt-3 transition-transform hover:-translate-y-0.5"
                    style={{ transform: `rotate(${i % 2 ? 1.5 : -1.5}deg)` }}
                  >
                    <span className="font-marker block text-3xl leading-none">
                      {m.n === 1 ? "1st" : `#${m.n}`}
                    </span>
                    <span className="mt-1.5 block truncate text-sm font-semibold">
                      {m.show.artist}
                    </span>
                    <span className="ticket-label block opacity-75">{formatDate(m.show.date)}</span>
                  </Link>
                </li>
              ))}
              {next && (
                <li className="flex flex-col items-center text-center">
                  <span
                    className="hidden h-3 w-3 rounded-full border-2 border-dashed border-muted-foreground bg-background md:mt-3.5 md:block"
                    aria-hidden="true"
                  />
                  <div className="mt-4 w-full rounded-xl border-2 border-dashed border-hairline px-4 pb-3 pt-3 text-muted-foreground">
                    <span className="font-marker block text-3xl leading-none">#{next.n}</span>
                    <span className="font-hand mt-1 block text-lg leading-tight">
                      {plural(next.toGo, "show")} to go
                    </span>
                  </div>
                </li>
              )}
            </ol>
          </div>
        </section>
      )}
    </div>
  );
}

// ---------- Highlights ----------

const MONTH_NAMES = [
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

/** "2025-03" -> "Mar 2025". */
function monthLabel(key: string): string {
  return `${MONTH_NAMES[Number(key.slice(5, 7)) - 1].slice(0, 3)} ${key.slice(0, 4)}`;
}

/**
 * The longest run of consecutive months with a show, latest first on ties.
 * With a year, only runs that touch that year count, but a run keeps its full
 * length across the new year: Nov 2025, Dec 2025, Jan 2026 is a 3-month run
 * for both 2025 and 2026.
 */
function longestRun(
  shows: Concert[],
  year?: number,
): { length: number; start: string; end: string } | null {
  const months = [...new Set(shows.map((s) => s.date.slice(0, 7)))].sort();
  const index = (k: string) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7)) - 1;
  const touches = (start: string, end: string) =>
    year === undefined || (Number(start.slice(0, 4)) <= year && Number(end.slice(0, 4)) >= year);
  let best: { length: number; start: string; end: string } | null = null;
  let start = 0;
  for (let i = 0; i < months.length; i++) {
    if (i > 0 && index(months[i]) !== index(months[i - 1]) + 1) start = i;
    // Judge a run once it is complete, so its length counts every month.
    const ends = i === months.length - 1 || index(months[i + 1]) !== index(months[i]) + 1;
    if (!ends || !touches(months[start], months[i])) continue;
    const length = i - start + 1;
    if (!best || length >= best.length) best = { length, start: months[start], end: months[i] };
  }
  return best;
}

// The four things worth seeing first, as bold gradient cards at the top.
function Highlights({
  concerts,
  shows,
  byMonth,
  allShows,
  scopeLabel,
}: {
  concerts: Concert[];
  shows: Concert[];
  byMonth: { label: string; count: number }[] | null;
  allShows: Concert[];
  scopeLabel: string;
}) {
  if (shows.length === 0) return null;

  const best = concerts.filter((c) => c.rating > 0).sort((a, b) => b.rating - a.rating)[0];

  const seen = new Map<string, { n: number; img: string | null }>();
  for (const c of concerts) {
    const e = seen.get(c.artist) ?? { n: 0, img: null };
    seen.set(c.artist, { n: e.n + 1, img: e.img ?? c.artistImageUrl });
  }
  const [topArtist, topArtistInfo] = [...seen.entries()].sort((a, b) => b[1].n - a[1].n)[0] ?? [];
  // "Most seen" only means something once an artist was seen more than once.
  const repeat =
    topArtistInfo && topArtistInfo.n > 1 ? { name: topArtist, ...topArtistInfo } : null;
  const genreCount = new Map<string, number>();
  for (const c of concerts)
    if (c.genre) genreCount.set(c.genre, (genreCount.get(c.genre) ?? 0) + 1);
  const genresRanked = [...genreCount.entries()].sort((a, b) => b[1] - a[1]);
  const topGenre = genresRanked[0];

  // Busiest month, plus that year's twelve months for the little bar chart.
  let busiest: {
    label: string;
    count: number;
    month: number;
    months: number[];
    overYears?: boolean;
    note?: string;
  } | null = null;
  if (byMonth) {
    const m = byMonth.reduce((a, b) => (b.count > a.count ? b : a), byMonth[0]);
    if (m && m.count > 0) {
      const i = byMonth.indexOf(m);
      busiest = {
        label: MONTH_NAMES[i] ?? m.label,
        count: m.count,
        month: i,
        months: byMonth.map((x) => x.count),
      };
    }
  } else {
    // All years: the month of the year you go out most, summed over every year,
    // with the single busiest month ever as the record.
    const perMonth = Array.from({ length: 12 }, () => 0);
    const per = new Map<string, number>();
    for (const s of shows) {
      perMonth[Number(s.date.slice(5, 7)) - 1]++;
      per.set(s.date.slice(0, 7), (per.get(s.date.slice(0, 7)) ?? 0) + 1);
    }
    const i = perMonth.indexOf(Math.max(...perMonth));
    const record = [...per.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
    if (perMonth[i] > 0) {
      busiest = {
        label: MONTH_NAMES[i],
        count: perMonth[i],
        month: i,
        months: perMonth,
        overYears: true,
        note:
          record && record[1] > 1
            ? `Record: ${MONTH_NAMES[Number(record[0].slice(5, 7)) - 1].slice(0, 3)} ${record[0].slice(0, 4)}, ${plural(record[1], "show")}`
            : undefined,
      };
    }
  }

  // The streak calendar: the selected year's twelve months, or with All years
  // the twelve months ending with your longest run ever. The number is the
  // best run of the year (or ever); a run that crosses the new year keeps its
  // full length.
  const allTime = byMonth === null;
  const year = allTime ? undefined : Number(scopeLabel);
  const run = longestRun(allShows, year);
  const now = new Date();
  const calEnd = allTime
    ? run
      ? new Date(Number(run.end.slice(0, 4)), Number(run.end.slice(5, 7)) - 1, 1)
      : now
    : new Date(year!, 11, 1);
  // Still going: the run reaches this month or last month (like the streak).
  const thisMonth = now.getFullYear() * 12 + now.getMonth();
  const ongoing =
    !!run && thisMonth - (Number(run.end.slice(0, 4)) * 12 + Number(run.end.slice(5, 7)) - 1) <= 1;
  const showMonths = new Set(allShows.map((s) => s.date.slice(0, 7)));
  const lastYear = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(calEnd.getFullYear(), calEnd.getMonth() - 11 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { key, label: MONTH_NAMES[d.getMonth()].slice(0, 3), on: showMonths.has(key) };
  });

  return (
    <section aria-label="Highlights" className="mb-12">
      <p className="eyebrow mb-3 text-muted-foreground">Highlights · {scopeLabel}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {best && (
          <HighlightCard
            gradient="var(--grad-sunset)"
            label="Best show"
            to={best.id}
            image={best.artistImageUrl}
            imageAlt={best.artist}
          >
            <span className="block truncate font-display text-2xl font-semibold">
              {best.artist}
            </span>
            <span className="mt-1 block truncate text-sm opacity-80">
              {venueLabel(best)} · {formatDate(best.date, { day: "numeric", month: "short" })}
            </span>
            <span className="mt-4 inline-flex h-9 items-center rounded-full bg-[var(--grad-ink)] px-3 font-display text-lg font-semibold text-white">
              {best.rating.toFixed(1)}
              <span className="ml-1 text-xs font-normal opacity-70">/ 10</span>
            </span>
          </HighlightCard>
        )}
        {repeat ? (
          <HighlightCard
            gradient="var(--grad-neon)"
            label="Most seen"
            image={repeat.img}
            imageAlt={repeat.name}
          >
            <span className="block truncate font-display text-2xl font-semibold">
              {repeat.name}
            </span>
            <span className="mt-4 block font-display text-4xl font-semibold leading-none">
              {repeat.n}
              <span className="ml-1.5 text-sm font-normal opacity-80">times</span>
            </span>
          </HighlightCard>
        ) : topGenre ? (
          <HighlightCard
            gradient="var(--grad-neon)"
            label="Top genre"
            visual={<GenreBars genres={genresRanked.slice(0, 4)} />}
          >
            <span className="block truncate font-display text-2xl font-semibold">
              {topGenre[0]}
            </span>
            <span className="mt-4 block font-display text-4xl font-semibold leading-none">
              {topGenre[1]}
              <span className="ml-1.5 text-sm font-normal opacity-80">
                {topGenre[1] === 1 ? "show" : "shows"}
              </span>
            </span>
          </HighlightCard>
        ) : null}
        {busiest && (
          <HighlightCard
            gradient="var(--grad-aurora)"
            label="Busiest month"
            visual={<MonthBars months={busiest.months} highlight={busiest.month} />}
          >
            <span className="block truncate font-display text-2xl font-semibold">
              {busiest.label}
            </span>
            <span className="mt-4 block font-display text-4xl font-semibold leading-none">
              {busiest.count}
              <span className="ml-1.5 text-sm font-normal opacity-80">
                {busiest.count === 1 ? "show" : "shows"}
                {busiest.overYears ? " over the years" : ""}
              </span>
            </span>
            {busiest.note && (
              <span className="mt-2 block truncate text-xs opacity-75">{busiest.note}</span>
            )}
          </HighlightCard>
        )}
        <HighlightCard
          gradient="var(--grad-citrus)"
          label="Monthly streak"
          visual={<StreakCalendar months={lastYear} />}
        >
          {run && (
            <>
              <span className="block truncate font-display text-2xl font-semibold">
                {ongoing ? "On a roll" : allTime ? "Best run ever" : "Best run"}
              </span>
              <span className="mt-4 block font-display text-4xl font-semibold leading-none">
                {run.length}
                <span className="ml-1.5 text-sm font-normal opacity-80">
                  {run.length === 1 ? "month" : "months in a row"}
                </span>
              </span>
              <span className="mt-2 block truncate text-xs opacity-75">
                {monthLabel(run.start)}
                {run.length > 1 ? ` to ${monthLabel(run.end)}` : ""}
              </span>
            </>
          )}
        </HighlightCard>
      </div>
    </section>
  );
}

function HighlightCard({
  gradient,
  label,
  to,
  image,
  imageAlt,
  visual,
  children,
}: {
  gradient: string;
  label: string;
  to?: string;
  image?: string | null;
  imageAlt?: string;
  /** A small chart filling the space a photo takes on the other cards. */
  visual?: React.ReactNode;
  children: React.ReactNode;
}) {
  const inner = (
    <>
      <span className="relative block font-mono text-[11px] uppercase tracking-[0.14em] opacity-75">
        {label}
      </span>
      {imageAlt !== undefined &&
        (image ? (
          <img
            src={image}
            alt={imageAlt}
            className="mt-3 aspect-[4/3] w-full rounded-xl object-cover shadow-[0_10px_24px_-12px_oklch(0_0_0/60%)] ring-2 ring-[var(--grad-ink)]/25"
          />
        ) : (
          <span
            aria-hidden="true"
            className="mt-3 grid aspect-[4/3] w-full place-items-center rounded-xl bg-[var(--grad-ink)]/15 font-display text-5xl font-bold"
          >
            {imageAlt
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase())
              .join("")}
          </span>
        ))}
      {visual && (
        <span className="mt-3 flex aspect-[4/3] w-full flex-col rounded-xl bg-[var(--grad-ink)]/10 p-3 ring-2 ring-[var(--grad-ink)]/10">
          {visual}
        </span>
      )}
      <span
        className={cn(
          "relative block",
          imageAlt === undefined && !visual ? "mt-auto pt-8" : "mt-3",
        )}
      >
        {children}
      </span>
    </>
  );
  const cls =
    "relative flex min-w-0 flex-col overflow-hidden rounded-2xl p-5 text-[var(--grad-ink)] shadow-[0_18px_40px_-24px_oklch(0_0_0/70%)]";
  return to ? (
    <Link
      to="/show/$id"
      params={{ id: to }}
      className={cn(cls, "transition-transform hover:-translate-y-0.5")}
      style={{ background: gradient }}
    >
      {inner}
    </Link>
  ) : (
    <div className={cls} style={{ background: gradient }}>
      {inner}
    </div>
  );
}

// The genre mix behind the top genre: one bar per genre.
function GenreBars({ genres }: { genres: [string, number][] }) {
  const max = genres[0]?.[1] || 1;
  return (
    <span className="flex flex-1 flex-col justify-center gap-2.5">
      {genres.map(([name, n], i) => (
        <span key={name} className="block">
          <span className="flex items-baseline justify-between gap-2 text-xs font-semibold">
            <span className="truncate">{name}</span>
            <span className="font-mono opacity-70">{n}</span>
          </span>
          <span className="mt-1 block h-2 overflow-hidden rounded-full bg-[var(--grad-ink)]/10">
            <span
              className="block h-full rounded-full bg-[var(--grad-ink)]"
              style={{ width: `${(n / max) * 100}%`, opacity: 1 - i * 0.2 }}
            />
          </span>
        </span>
      ))}
    </span>
  );
}

// Shows per month across one year, with the busiest month picked out.
function MonthBars({ months, highlight }: { months: number[]; highlight: number }) {
  const max = Math.max(1, ...months);
  return (
    <span className="flex flex-1 items-end gap-1" aria-hidden="true">
      {months.map((n, i) => (
        <span
          key={i}
          className="flex h-full min-w-0 flex-1 basis-0 flex-col items-center justify-end gap-1"
        >
          <span
            className="block w-full rounded-t-[4px] bg-[var(--grad-ink)]"
            style={{
              height: n ? `${Math.max(8, (n / max) * 100)}%` : "3px",
              opacity: i === highlight ? 1 : n ? 0.35 : 0.15,
            }}
          />
          <span
            className={cn(
              "font-mono text-[10px] leading-none",
              i === highlight ? "font-bold" : "opacity-60",
            )}
          >
            {MONTH_NAMES[i][0]}
          </span>
        </span>
      ))}
    </span>
  );
}

// Twelve months, a filled square for each month with a show.
function StreakCalendar({ months }: { months: { key: string; label: string; on: boolean }[] }) {
  return (
    <span className="grid flex-1 grid-cols-4 grid-rows-3 gap-1.5" aria-hidden="true">
      {months.map((m) => (
        <span
          key={m.key}
          title={m.key}
          className={cn(
            "grid place-items-center rounded-lg font-mono text-[11px] font-semibold uppercase",
            m.on
              ? "bg-[var(--grad-ink)] text-white"
              : "border-2 border-dashed border-[var(--grad-ink)]/25 opacity-60",
          )}
        >
          {m.label}
        </span>
      ))}
    </span>
  );
}

function yearOfIso(iso: string): string {
  return iso.slice(0, 4);
}

function ArtistAvatar({ url }: { url: string | null }) {
  return url ? (
    <img
      src={url}
      alt=""
      loading="lazy"
      className="h-9 w-9 flex-shrink-0 rounded-full object-cover"
    />
  ) : (
    <span className="h-9 w-9 flex-shrink-0 rounded-full bg-surface-2" />
  );
}

function YearSwitch({
  years,
  value,
  onChange,
}: {
  years: number[];
  value: YearSel;
  onChange: (y: YearSel) => void;
}) {
  // Only the latest years get a tab; earlier ones go in an "Older" menu so
  // the switcher stays the same width however many years there are.
  const RECENT = 3;
  const recent = years.slice(0, RECENT);
  const older = years.slice(RECENT);
  const olderSelected = typeof value === "number" && older.includes(value);
  const tab = (y: YearSel) => (
    <button
      key={y}
      type="button"
      role="tab"
      aria-selected={value === y}
      onClick={() => onChange(y)}
      className={cn(
        "whitespace-nowrap rounded-md px-3 py-1.5 transition-colors",
        y === "all"
          ? value === y
            ? "text-[var(--grad-ink)]"
            : "text-teal hover:bg-surface-2"
          : value === y
            ? "bg-brand text-brand-foreground"
            : "text-muted-foreground hover:text-foreground",
      )}
      style={y === "all" && value === y ? { background: "var(--grad-aurora)" } : undefined}
    >
      {y === "all" ? "All years" : y}
    </button>
  );
  return (
    <div className="-mx-6 overflow-x-auto px-6 md:mx-0 md:px-0">
      <div
        role="tablist"
        aria-label="Time frame"
        className="inline-flex rounded-lg border border-hairline p-0.5 text-[13px] font-semibold"
      >
        {recent.map((y) => tab(y))}
        {older.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-3 py-1.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                olderSelected
                  ? "bg-brand text-brand-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {olderSelected ? value : "Older"}
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-72 w-32 overflow-y-auto">
              {older.map((y) => (
                <DropdownMenuItem
                  key={y}
                  onSelect={() => onChange(y)}
                  className={cn("font-semibold", value === y && "text-brand")}
                >
                  {y}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {tab("all")}
      </div>
    </div>
  );
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
function numWord(n: number): string {
  return WORDS[n] ?? String(n);
}
function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function yearSentence(y: YearSummary, year: number): string {
  const head = `${plural(y.shows, "show")} in ${year}.`;
  const parts: string[] = [];
  if (y.newArtists > 0) {
    parts.push(
      `${cap(numWord(y.newArtists))} ${
        y.newArtists === 1 ? "was an artist" : "were artists"
      } you had never seen live`,
    );
  }
  if (y.newCities.length > 0) {
    const n = y.newCities.length;
    parts.push(
      `${parts.length ? "and you" : "You"} found ${numWord(n)} new ${n === 1 ? "city" : "cities"} along the way`,
    );
  }
  return parts.length ? `${head} ${parts.join(", ")}.` : head;
}

function OnThisDay({ concerts }: { concerts: Concert[] }) {
  const shows = onThisDay(concerts);
  if (shows.length === 0) return null;
  const now = new Date().getFullYear();
  return (
    <div className="mb-12">
      <ChartCard title="On this day" subtitle="Shows from past years">
        <ul className="divide-y divide-hairline">
          {shows.slice(0, 6).map((c) => (
            <li key={c.id}>
              <Link
                to="/show/$id"
                params={{ id: c.id }}
                className="grid grid-cols-[88px_minmax(0,1fr)_auto] items-baseline gap-4 py-3 hover:text-brand"
              >
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-brand">
                  {plural(now - Number(c.date.slice(0, 4)), "year")} ago
                </span>
                <span className="min-w-0 truncate font-semibold">{c.artist}</span>
                <span className="truncate text-sm text-muted-foreground">
                  {[venueLabel(c), c.city].filter(Boolean).join(", ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </ChartCard>
    </div>
  );
}

function Badges({ concerts }: { concerts: Concert[] }) {
  const badges = computeBadges(concerts);
  if (badges.length === 0) return null;
  const earned = badges.filter((b) => b.earned).length;
  return (
    <div className="mb-12">
      <ChartCard title="Badges" subtitle={`${earned} of ${badges.length} earned`}>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {badges.map((b) => (
            <li
              key={b.id}
              title={b.description}
              className={cn(
                "flex items-start gap-3 rounded-xl border p-3",
                b.earned ? "border-brand/40" : "border-hairline opacity-60",
              )}
            >
              <span className={cn("text-xl leading-none", !b.earned && "grayscale")}>{b.icon}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{b.label}</span>
                <span
                  className={cn(
                    "block truncate font-mono text-[11px] uppercase tracking-[0.12em]",
                    b.earned ? "text-brand" : "text-muted-foreground",
                  )}
                >
                  {b.earned ? "Earned" : `${b.value} / ${b.target}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </ChartCard>
    </div>
  );
}
