import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Plus, Tent, X } from "lucide-react";
import { toast } from "sonner";
import { PageTitle } from "@/components/page-title";
import { EmptyTicket, TicketFrame } from "@/components/ticket";
import { RatingBadge } from "@/components/rating-badge";
import { StatTile } from "@/components/stat-tile";
import { ctaClass } from "@/components/cta";
import { FestivalPicker } from "@/components/festival-picker";
import { CountryFlag } from "@/components/country-flag";
import { countryCode } from "@/lib/artist-origin";
import { useConcerts, useSetFestival, type Concert } from "@/lib/concerts";
import {
  festivalEditions,
  festivalSuggestions,
  festivalSummary,
  formatDateRange,
  readDismissed,
  readFestivalDraft,
  writeDismissed,
  type FestivalEdition,
  type FestivalSuggestion,
} from "@/lib/festivals";
import { cn, plural } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/festivals/")({
  head: () => ({
    meta: [
      { title: "Festivals · Concertly" },
      {
        name: "description",
        content:
          "Every festival you've been to on Concertly, year by year, with the bands you saw at each one.",
      },
    ],
  }),
  component: Festivals,
});

const NO_CONCERTS: Concert[] = [];

function Festivals() {
  const { data, isLoading } = useConcerts();
  const concerts = data ?? NO_CONCERTS;
  const editions = useMemo(() => festivalEditions(concerts), [concerts]);
  const summary = useMemo(() => festivalSummary(editions), [editions]);
  // Read after mount: localStorage isn't there during server rendering.
  const [dismissed, setDismissed] = useState<Set<string> | null>(null);
  useEffect(() => setDismissed(readDismissed()), []);
  const suggestions = useMemo(
    () => (dismissed ? festivalSuggestions(concerts, dismissed) : []),
    [concerts, dismissed],
  );

  const byYear = useMemo(() => {
    const m = new Map<number, FestivalEdition[]>();
    for (const e of editions) {
      const g = m.get(e.year);
      if (g) g.push(e);
      else m.set(e.year, [e]);
    }
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }, [editions]);

  const [pickerOpen, setPickerOpen] = useState(false);
  // Back from Add an artist: reopen Log a festival where it was left.
  useEffect(() => {
    const d = readFestivalDraft();
    if (d?.returning && d.path === window.location.pathname) setPickerOpen(true);
  }, []);

  function dismiss(id: string) {
    const next = new Set(dismissed ?? []);
    next.add(id);
    writeDismissed(next);
    setDismissed(next);
  }

  const since = editions.length ? editions[editions.length - 1].year : null;
  const description =
    summary.editions > 0
      ? `${plural(summary.editions, "festival")} and ${plural(summary.artists, "artist")} since ${since}.`
      : "The festivals you've been to, and every band you caught at each one.";

  return (
    <main className="mx-auto max-w-[1180px] px-4 py-10 md:px-6 md:py-12">
      <Link
        to="/diary"
        className="mb-4 inline-block text-xs font-semibold text-muted-foreground hover:text-foreground"
      >
        ← Diary
      </Link>
      <div className="mb-10 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
        <PageTitle title="Festivals" description={description} />
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className={ctaClass({}, "flex-none")}
        >
          <Plus className="h-3.5 w-3.5" /> Log a festival
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-2" aria-label="Loading festivals">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-surface-2" />
          ))}
        </div>
      ) : (
        <>
          {summary.editions > 0 && (
            <div className="mb-12 grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatTile
                label="Festivals"
                value={String(summary.editions)}
                sub={
                  summary.festivals !== summary.editions
                    ? `${plural(summary.festivals, "different one")}`
                    : undefined
                }
              />
              <StatTile label="Artists seen" value={String(summary.artists)} />
              <StatTile
                label="Most visited"
                value={summary.mostVisited ? `${summary.mostVisited.years}×` : "–"}
                sub={summary.mostVisited?.name ?? "No repeat festival yet"}
              />
              <StatTile
                label="Best weekend"
                value={
                  summary.bestEdition?.avgRating != null
                    ? summary.bestEdition.avgRating.toFixed(1)
                    : "–"
                }
                sub={
                  summary.bestEdition
                    ? `${summary.bestEdition.name} ${summary.bestEdition.year}`
                    : "Rate two artists at one festival"
                }
              />
            </div>
          )}

          {suggestions.length > 0 && (
            <section className="mb-12" aria-label="Festivals already in your diary">
              <h2 className="font-display text-xl font-semibold">Already in your diary?</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                These look like festivals you logged as separate shows. Name one to group its
                artists.
              </p>
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {suggestions.slice(0, 6).map((s) => (
                  <SuggestionCard key={s.id} s={s} onDismiss={() => dismiss(s.id)} />
                ))}
              </div>
            </section>
          )}

          {editions.length === 0 ? (
            <EmptyTicket
              className="my-8"
              title="Your first festival goes here"
              body={
                <>
                  Log a festival, then tick the shows you already logged there or add the artists
                  you saw. Every artist from that weekend ends up on one page, with its own stats.
                </>
              }
              action={
                <button type="button" onClick={() => setPickerOpen(true)} className={ctaClass()}>
                  <Plus className="h-4 w-4" /> Log a festival
                </button>
              }
            />
          ) : (
            <div className="space-y-12">
              {byYear.map(([year, list]) => (
                <section key={year} aria-label={String(year)}>
                  <div className="flex items-baseline justify-between gap-4 border-b border-foreground/15 pb-3">
                    <h2 className="font-display text-2xl font-semibold">{year}</h2>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                      {plural(list.length, "festival")} ·{" "}
                      {plural(
                        list.reduce((s, e) => s + e.lineup, 0),
                        "artist",
                      )}
                    </span>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {list.map((e) => (
                      <EditionRow key={e.slug} e={e} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
      <FestivalPicker open={pickerOpen} onOpenChange={setPickerOpen} concerts={concerts} />
    </main>
  );
}

function EditionRow({ e }: { e: FestivalEdition }) {
  const faces = e.sets.filter((s) => s.artistImageUrl).slice(0, 5);
  return (
    <li
      className={cn("ticket-torn rounded-r-xl pl-4 pr-2", e.upcoming ? "bg-brand/10" : "stub-past")}
    >
      <Link
        to="/festivals/$slug"
        params={{ slug: e.slug }}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg py-4 pr-2 md:grid-cols-[9rem_minmax(0,1fr)_auto_auto]"
      >
        <span className="hidden font-mono text-xs tracking-wide text-muted-foreground md:block">
          {formatDateRange(e.start, e.end).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex items-center gap-2 truncate font-display text-base font-semibold md:text-lg">
            {e.country && countryCode(e.country) ? (
              <CountryFlag name={e.country} className="w-auto flex-none text-lg" />
            ) : (
              <Tent className="h-4 w-4 flex-none text-brand" aria-hidden="true" />
            )}
            <span className="truncate">{e.name}</span>
            {e.upcoming && (
              <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-foreground">
                Upcoming
              </span>
            )}
          </span>
          <span className="truncate text-[13px] text-muted-foreground">
            <span className="md:hidden">{formatDateRange(e.start, e.end)} · </span>
            {[e.venue, e.city].filter(Boolean).join(", ")} · {plural(e.lineup, "artist")}
            {e.days.length > 1 ? ` over ${e.days.length} days` : ""}
          </span>
        </span>
        <span className="hidden -space-x-2 md:flex" aria-hidden="true">
          {faces.map((s) => (
            <img
              key={s.id}
              src={s.artistImageUrl!}
              alt=""
              loading="lazy"
              className="h-8 w-8 rounded-full border-2 border-background object-cover"
            />
          ))}
        </span>
        <span className="flex min-w-[3rem] justify-end">
          <RatingBadge rating={e.avgRating} />
        </span>
      </Link>
    </li>
  );
}

function SuggestionCard({ s, onDismiss }: { s: FestivalSuggestion; onDismiss: () => void }) {
  const [name, setName] = useState(s.guess);
  const setFestival = useSetFestival();
  const artists = [...new Set(s.rows.map((r) => r.artist))];

  async function group(e: React.FormEvent) {
    e.preventDefault();
    const festival = name.trim();
    if (!festival) return;
    try {
      await setFestival.mutateAsync({ ids: s.rows.map((r) => r.id), festival });
      toast.success(`Grouped ${plural(artists.length, "artist")} under ${festival}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't group those artists");
    }
  }

  return (
    <TicketFrame
      label={formatDateRange(s.start, s.end)}
      meta={plural(artists.length, "artist")}
      bodyClassName="p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{[s.venue, s.city].filter(Boolean).join(", ")}</p>
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{artists.join(", ")}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Not a festival"
          title="Not a festival"
          className="grid h-7 w-7 flex-none place-items-center rounded-lg text-muted-foreground hover:bg-surface-2 hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <form onSubmit={group} className="mt-4 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          placeholder="Festival name"
          aria-label="Festival name"
          className="h-9 min-w-0 flex-1 rounded-lg border border-hairline bg-surface px-3 text-sm outline-none focus:border-brand"
        />
        <button
          type="submit"
          disabled={!name.trim() || setFestival.isPending}
          className={ctaClass({ size: "md" }, "flex-none")}
        >
          {setFestival.isPending ? "Grouping…" : "Group"}
        </button>
      </form>
    </TicketFrame>
  );
}
