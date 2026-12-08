import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
  type GenreBreakdownItem,
} from "@/lib/concerts";
import { computeBadges, onThisDay, spendStats } from "@/lib/badges";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Concert } from "@/lib/concerts";
import { useFriendConcerts, useFriendships } from "@/lib/friends";
import { plural } from "@/lib/utils";
import { ctaClass } from "@/components/cta";
import { PageTitle } from "@/components/page-title";
import { PageSkeleton } from "@/components/page-skeleton";
import {
  longestComebacks,
  loyalArtists,
  milestones,
  yearByYear,
  yearSummary,
  type YearSummary,
} from "@/lib/insights";

type Search = { friendId?: string };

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
  }),
  component: Insights,
});

const CHART_COLORS = [
  "var(--brand)",
  "var(--brand)",
  "var(--pink)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
];
const CURRENT_YEAR = new Date().getFullYear();

type YearSel = number | "all";

function Insights() {
  const { friendId } = Route.useSearch();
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
  const [year, setYear] = useState<YearSel>(years[0] ?? CURRENT_YEAR);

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
  const genres = genreBreakdown(showsInYear);
  const topCountries = rankBy(showsInYear, "country", 6);
  const topCities = rankBy(showsInYear, "city", 6);
  const topVenues = rankBy(showsInYear, "venue", 6);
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
      {friendProfile && (
        <Link
          to="/friend/$id"
          params={{ id: friendId! }}
          className="mb-4 inline-block text-sm text-muted-foreground hover:text-foreground"
        >
          ← {friendProfile.displayName.split(" ")[0]}'s diary
        </Link>
      )}
      <div className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <PageTitle title={headerTitle} description={headerSub} />
        <YearSwitch years={years} value={year} onChange={setYear} />
      </div>

      {year === "all" ? (
        <>
          <div className="mb-12">
            <ChartCard title="Shows by year" subtitle="All years">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={byYear} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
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
                    fill="var(--brand)"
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
        <ChartCard title="Genre mix" subtitle={scopeLabel}>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={genres}
                dataKey="count"
                nameKey="name"
                innerRadius={55}
                outerRadius={95}
                paddingAngle={2}
                onClick={(d: { name?: string }) => d?.name && handleGenreClick(d.name)}
                style={{ cursor: "pointer" }}
              >
                {genres.map((_, i) => (
                  <Cell
                    key={i}
                    fill={CHART_COLORS[i % CHART_COLORS.length]}
                    stroke="var(--card)"
                    strokeWidth={2}
                  />
                ))}
              </Pie>
              <Tooltip
                content={<GenreTooltip />}
                contentStyle={{
                  background: "var(--card)",
                  border: "1px solid var(--hairline)",
                  borderRadius: 12,
                  fontSize: 12,
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
            {genres.map((g, i) => (
              <button
                key={g.name}
                type="button"
                onClick={() => handleGenreClick(g.name)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-surface-2 px-2 py-1 transition hover:bg-surface-3 hover:ring-1 hover:ring-hairline"
                title={`${plural(g.artists, "artist")} · ${plural(g.count, "show")} (${g.pct}%) · click to view`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                />
                {g.name} · {plural(g.count, "show")} ({g.pct}%)
              </button>
            ))}
          </div>
          {genres.length > 0 && (
            <p className="mt-2 text-[11px] text-muted-foreground">
              Click a slice or chip to see those shows.
            </p>
          )}
        </ChartCard>

        <ChartCard
          className="lg:col-span-2"
          title="Shows per month & per day"
          subtitle={scopeLabel}
        >
          <div className="mb-6">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Per month</p>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={byMonth} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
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
                  fill="var(--brand)"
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
                  fill="var(--brand)"
                  fillOpacity={0.7}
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
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="flex items-center gap-3">
                        <span className="w-6 text-xs font-bold text-muted-foreground">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span>{c.name}</span>
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {plural(c.count, "show")} ({Math.round(share)}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full bg-brand/70"
                        style={{ width: `${pct}%` }}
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
                        <span>{c.name}</span>
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {plural(c.count, "show")} ({Math.round(share)}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full bg-brand/70"
                        style={{ width: `${pct}%` }}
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
                        <span>{v.name}</span>
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {plural(v.count, "show")} ({Math.round(share)}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full bg-brand/70"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ChartCard>
      </div>

      <SpendSection concerts={concerts} />
    </main>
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

function GenreTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: GenreBreakdownItem }>;
}) {
  if (!active || !payload || !payload[0]) return null;
  const g = payload[0].payload;
  return (
    <div className="rounded-xl border border-hairline bg-card px-3 py-2 text-xs shadow-lg">
      <div className="font-semibold">{g.name}</div>
      <div className="text-muted-foreground">
        {plural(g.artists, "artist")} · {plural(g.count, "show")} ({g.pct}%)
      </div>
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

function SpendSection({ concerts }: { concerts: Concert[] }) {
  const s = spendStats(concerts);
  if (s.count === 0) return null;
  const fmt = (n: number) =>
    n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const maxYear = s.perYear.reduce((m, y) => Math.max(m, y.total), 0);
  return (
    <section className="mt-12">
      <header className="mb-5 flex items-baseline justify-between gap-3 border-b border-hairline pb-3">
        <h2 className="font-display text-xl font-semibold">Spend</h2>
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          {plural(s.count, "show")} with a price
        </span>
      </header>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SpendStat label="Total spent" value={fmt(s.total)} />
        <SpendStat label="This year" value={fmt(s.thisYear)} />
        <SpendStat label="Avg / show" value={fmt(s.avg)} />
        <SpendStat
          label="Most expensive"
          value={s.mostExpensive ? fmt(s.mostExpensive.ticketPrice ?? 0) : "-"}
          sub={s.mostExpensive?.artist}
        />
      </div>
      {s.perYear.length > 0 && (
        <div className="mt-8">
          <p className="mb-3 eyebrow text-muted-foreground">By year</p>
          <ul className="space-y-2.5">
            {s.perYear.map((y) => {
              const pct = maxYear ? (y.total / maxYear) * 100 : 0;
              return (
                <li key={y.year}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium">{y.year}</span>
                    <span className="font-mono text-muted-foreground">{fmt(y.total)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-brand/70" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function SpendStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-hairline p-4">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 font-display text-2xl font-semibold">{value}</p>
      {sub && <p className="mt-1 truncate text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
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
      <p className="mb-12 rounded-xl border border-hairline p-6 text-sm text-muted-foreground">
        No shows logged in {year} yet.
      </p>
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
            className={ctaClass({ variant: "surface" }, "flex-none")}
          >
            Your year card <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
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
        <StatTile
          label="New places"
          value={String(y.newCities.length)}
          sub={
            y.newCities.length
              ? `${y.newCities.slice(0, 3).join(", ")}${y.newCities.length > 3 ? "…" : ""}`
              : `${plural(y.newVenues, "new venue")}`
          }
        />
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
                      {c.venue} · {formatDate(c.date, { day: "numeric", month: "short" })}
                    </span>
                  </span>
                  <span className="font-mono text-sm font-bold">{c.rating.toFixed(1)}</span>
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
                  <span className="text-xs text-muted-foreground">
                    last seen {formatDate(r.lastSeen)}
                  </span>
                </li>
              ))}
              {y.returning.length > 6 && (
                <li className="text-xs text-muted-foreground">and {y.returning.length - 6} more</li>
              )}
            </ul>
          )}
          {(y.newCountries.length > 0 || y.longestGapDays != null) && (
            <p className="mt-5 border-t border-hairline pt-4 text-xs text-muted-foreground">
              {y.newCountries.length > 0 && (
                <>
                  First show in{" "}
                  <span className="font-semibold text-foreground">{y.newCountries.join(", ")}</span>
                  .{" "}
                </>
              )}
              {y.longestGapDays != null && (
                <>
                  Longest wait between shows:{" "}
                  <span className="font-semibold text-foreground">
                    {plural(y.longestGapDays, "day")}
                  </span>
                  .
                </>
              )}
            </p>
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

  return (
    <div className="mb-12 grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-2">
      <ChartCard title="The ones you keep coming back to" subtitle="Seen in more than one year">
        {!multiYear || loyal.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {multiYear
              ? "No artist has made it into two different years yet."
              : "This fills in once you have shows from more than one year: seeing the same act twice in a year is rare."}
          </p>
        ) : (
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
                <span className="text-right font-mono text-xs text-muted-foreground">
                  {plural(a.shows, "show")}
                  <br />
                  {plural(a.years, "year")}
                </span>
              </li>
            ))}
          </ol>
        )}
        {comebacks.length > 0 && (
          <div className="mt-5 border-t border-hairline pt-4">
            <p className="mb-2 eyebrow text-muted-foreground">Longest comebacks</p>
            <ul className="space-y-1.5 text-sm">
              {comebacks.map((c) => (
                <li key={c.name} className="flex justify-between gap-3">
                  <span className="truncate font-medium">{c.name}</span>
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatDate(c.from)} → {formatDate(c.to)} ({Math.round(c.days / 365)} yrs)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </ChartCard>

      <ChartCard title="Year by year" subtitle="How your years compare">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-widest text-muted-foreground">
                <th className="pb-2 font-semibold">Year</th>
                <th className="pb-2 text-right font-semibold">Shows</th>
                <th className="pb-2 text-right font-semibold">New artists</th>
                <th className="pb-2 text-right font-semibold">Avg</th>
                <th className="hidden pb-2 pl-4 font-semibold sm:table-cell">Top genre</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.year} className="border-t border-hairline">
                  <td className="py-2 font-semibold">{r.year}</td>
                  <td className="py-2 text-right font-mono">{r.shows}</td>
                  <td className="py-2 text-right font-mono">{r.newArtists}</td>
                  <td className="py-2 text-right font-mono">
                    {r.avgRating != null ? r.avgRating.toFixed(1) : "-"}
                  </td>
                  <td className="hidden truncate py-2 pl-4 text-muted-foreground sm:table-cell">
                    {r.topGenre ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {marks.length > 0 && (
          <div className="mt-5 border-t border-hairline pt-4">
            <p className="mb-2 eyebrow text-muted-foreground">Milestones</p>
            <ul className="space-y-1.5 text-sm">
              {marks.map((m) => (
                <li key={m.n} className="flex justify-between gap-3">
                  <span className="truncate">
                    <span className="font-semibold">
                      {m.n === 1 ? "First show" : `Show #${m.n}`}
                    </span>{" "}
                    · {m.show.artist}
                  </span>
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatDate(m.show.date)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </ChartCard>
    </div>
  );
}

function yearOfIso(iso: string): string {
  return iso.slice(0, 4);
}

function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-hairline p-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 font-display text-3xl font-semibold leading-tight">{value}</p>
      {sub && <p className="mt-1 truncate text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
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
  const opts: YearSel[] = [...years, "all"];
  return (
    <div className="-mx-6 overflow-x-auto px-6 md:mx-0 md:px-0">
      <div
        role="tablist"
        aria-label="Time frame"
        className="inline-flex rounded-lg border border-hairline p-0.5 text-[13px] font-semibold"
      >
        {opts.map((y) => (
          <button
            key={y}
            type="button"
            role="tab"
            aria-selected={value === y}
            onClick={() => onChange(y)}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-1.5 transition-colors",
              value === y
                ? "bg-surface-3 text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {y === "all" ? "All years" : y}
          </button>
        ))}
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
                  {[c.venue, c.city].filter(Boolean).join(", ")}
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
