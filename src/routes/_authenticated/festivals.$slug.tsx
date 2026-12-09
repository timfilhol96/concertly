import {
  createFileRoute,
  Link,
  useCanGoBack,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Crown, ListChecks, Pencil, Plus, Tent } from "lucide-react";
import { toast } from "sonner";
import { RatingBadge } from "@/components/rating-badge";
import { ctaClass } from "@/components/cta";
import { FestivalPicker } from "@/components/festival-picker";
import { Barcode, Perforation, ticketSerial } from "@/components/ticket";
import { useConcerts, useSetFestival, useSetHeadliner, type Concert } from "@/lib/concerts";
import {
  festivalEditions,
  festivalSlug,
  findEdition,
  formatDateRange,
  otherEditions,
  readFestivalDraft,
} from "@/lib/festivals";
import { cn, plural } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/festivals/$slug")({
  head: () => ({
    meta: [
      { title: "Festival · Concertly" },
      {
        name: "description",
        content: "Every artist you saw at a festival, day by day, with your ratings and setlists.",
      },
    ],
  }),
  component: FestivalPage,
});

const NO_CONCERTS: Concert[] = [];

function FestivalPage() {
  const { slug } = Route.useParams();
  const nav = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const { data, isLoading } = useConcerts();
  const concerts = data ?? NO_CONCERTS;
  const editions = useMemo(() => festivalEditions(concerts), [concerts]);
  const e = useMemo(() => findEdition(editions, slug), [editions, slug]);
  const others = e ? otherEditions(editions, e) : [];
  const setFestival = useSetFestival();
  const [renaming, setRenaming] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Back from Add an artist: reopen the picker where it was left.
  useEffect(() => {
    const d = readFestivalDraft();
    if (d?.returning && d.path === window.location.pathname) setPickerOpen(true);
  }, []);
  const pickerInitial = useMemo(
    () => (e ? { name: e.name, start: e.start, end: e.end } : undefined),
    [e],
  );
  const [newName, setNewName] = useState("");

  const back = canGoBack ? (
    <button
      type="button"
      onClick={() => router.history.back()}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
    </button>
  ) : (
    <Link
      to="/festivals"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Festivals
    </Link>
  );

  if (isLoading) {
    return (
      <main className="mx-auto max-w-[1080px] px-6 py-20">
        <div className="h-12 w-72 animate-pulse rounded-xl bg-surface-2" />
      </main>
    );
  }

  if (!e) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold">Festival not found</h1>
        <p className="mt-2 text-muted-foreground">
          None of your shows are filed under this festival any more.
        </p>
        <Link to="/festivals" className={ctaClass({}, "mt-6")}>
          Your festivals
        </Link>
      </main>
    );
  }

  const edition = e;
  const days = edition.days.map((date, i) => ({
    date,
    label: new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    }),
    n: i + 1,
    // Headliners top the day, then your favourites.
    sets: edition.sets
      .filter((s) => s.date === date)
      .sort(
        (a, b) =>
          Number(!!b.headliner) - Number(!!a.headliner) ||
          b.rating - a.rating ||
          a.artist.localeCompare(b.artist),
      ),
  }));
  const faces = edition.sets.filter((s) => s.artistImageUrl).slice(0, 4);

  async function rename(ev: React.FormEvent) {
    ev.preventDefault();
    const name = newName.trim();
    if (!name || name === edition.name) {
      setRenaming(false);
      return;
    }
    try {
      await setFestival.mutateAsync({ ids: edition.sets.map((s) => s.id), festival: name });
      setRenaming(false);
      toast.success(`Renamed to ${name}`);
      nav({
        to: "/festivals/$slug",
        params: { slug: festivalSlug(name, edition.year) },
        replace: true,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't rename the festival");
    }
  }

  return (
    <main className="mx-auto max-w-[1080px] px-6 py-8 md:py-12">
      {back}

      <header className="mt-6">
        <div
          className="ticket-notched md-stub-right ticket-stock flex flex-col overflow-hidden rounded-3xl shadow-[0_30px_60px_-28px_oklch(0_0_0/70%)] md:flex-row"
          style={
            {
              "--notch-at": "calc(100% - 7rem)",
              "--stub-at": "calc(100% - 15rem)",
            } as React.CSSProperties
          }
        >
          <div className="min-w-0 flex-1 px-6 pb-6 pt-6 md:px-9 md:pb-8 md:pt-8">
            <div className="flex items-center justify-between gap-3">
              <p className="ticket-label">
                Festival pass · {edition.upcoming ? "Upcoming" : plural(edition.days.length, "day")}
              </p>
              <p className="ticket-label">№ {ticketSerial(edition.slug)}</p>
            </div>
            <p className="mt-5 font-mono text-xs tracking-[0.12em]">
              {formatDateRange(edition.start, edition.end).toUpperCase()}
            </p>
            {renaming ? (
              <form onSubmit={rename} className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  autoFocus
                  value={newName}
                  onChange={(ev) => setNewName(ev.target.value)}
                  maxLength={120}
                  aria-label="Festival name"
                  className="h-11 min-w-0 flex-1 rounded-lg border-2 border-current/60 bg-transparent px-3 font-display text-2xl font-bold outline-none"
                />
                <button
                  type="submit"
                  disabled={setFestival.isPending}
                  className="h-11 rounded-lg bg-brand-foreground px-4 text-sm font-semibold text-brand"
                >
                  {setFestival.isPending ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setRenaming(false)}
                  className="h-11 px-2 text-sm font-semibold opacity-80 hover:opacity-100"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <h1 className="mt-2 break-words font-display text-4xl font-bold leading-[0.95] tracking-tight md:text-6xl">
                {edition.name} <span className="opacity-60">{edition.year}</span>
              </h1>
            )}
            <p className="mt-3 text-base font-medium opacity-80 md:text-lg">
              {[edition.venue, edition.city].filter(Boolean).join(", ")}
            </p>
            {edition.headliners.length > 0 && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold">
                <Crown className="h-4 w-4 flex-none" aria-hidden="true" />
                Headlined by {listNames(edition.headliners.map((h) => h.artist))}
              </p>
            )}

            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t-2 border-current/80 pt-4 sm:grid-cols-4">
              <Fact label="Artists" value={String(edition.lineup)} />
              <Fact
                label="Your average"
                value={
                  edition.avgRating != null ? (
                    <span className="inline-flex items-center gap-2">
                      <RatingBadge rating={edition.avgRating} size="lg" />
                      <span className="text-sm font-normal opacity-70">/ 10</span>
                    </span>
                  ) : (
                    "–"
                  )
                }
              />
              <Fact label="Songs heard" value={edition.songs ? String(edition.songs) : "–"} />
              <Fact
                label="Artist of the weekend"
                value={edition.best && edition.attended.length > 1 ? edition.best.artist : "–"}
              />
            </dl>
          </div>

          <Perforation className="mx-5 md:hidden" />
          <Perforation vertical className="my-5 hidden md:block" />

          <div className="flex items-center gap-4 px-6 py-5 md:w-60 md:flex-none md:flex-col md:justify-between md:px-7 md:py-8">
            {faces.length > 0 ? (
              <div
                aria-hidden="true"
                className="grid w-16 flex-none grid-cols-2 gap-1 overflow-hidden rounded-xl ring-2 ring-current/80 md:w-full"
              >
                {faces.map((s) => (
                  <img
                    key={s.id}
                    src={s.artistImageUrl!}
                    alt=""
                    className={cn(
                      "aspect-square w-full object-cover",
                      faces.length === 1 && "col-span-2",
                      faces.length === 3 && s === faces[0] && "col-span-2 aspect-[2/1]",
                    )}
                  />
                ))}
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="grid aspect-square w-16 flex-none place-items-center rounded-xl border-2 border-current/80 md:w-full"
              >
                <Tent className="h-8 w-8 md:h-16 md:w-16" />
              </div>
            )}
            <Barcode className="h-10 min-w-0 flex-1 md:h-12 md:w-full md:flex-none" />
          </div>
        </div>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Link to="/add" search={{ festival: edition.name }} className={ctaClass({ size: "md" })}>
          <Plus className="h-3.5 w-3.5" /> Add an artist
        </Link>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className={ctaClass({ variant: "surface", size: "md" })}
        >
          <ListChecks className="h-3.5 w-3.5" /> Add logged shows
        </button>
        {!renaming && (
          <button
            type="button"
            onClick={() => {
              setNewName(edition.name);
              setRenaming(true);
            }}
            className={ctaClass({ variant: "surface", size: "md" })}
          >
            <Pencil className="h-3.5 w-3.5" /> Rename
          </button>
        )}
        {others.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="eyebrow text-muted-foreground">Other years</span>
            {others.map((o) => (
              <Link
                key={o.slug}
                to="/festivals/$slug"
                params={{ slug: o.slug }}
                className="h-7 rounded-full border border-hairline px-3 text-xs font-semibold leading-7 hover:bg-surface-2"
              >
                {o.year}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="mt-12 space-y-10">
        {days.map((d) => (
          <section key={d.date} aria-label={d.label}>
            <div className="flex items-baseline justify-between gap-4 border-b border-foreground/15 pb-3">
              <h2 className="font-display text-2xl font-semibold">
                {days.length > 1 ? `Day ${d.n} · ` : ""}
                {d.label}
              </h2>
              <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                {plural(new Set(d.sets.map((s) => s.artist.toLowerCase())).size, "artist")}
              </span>
            </div>
            <ul className="mt-3 space-y-2">
              {d.sets.map((s) => (
                <ArtistRow key={s.id} c={s} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <FestivalPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        concerts={concerts}
        initial={pickerInitial}
      />
    </main>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="ticket-label opacity-75">{label}</dt>
      <dd className="mt-1 truncate text-lg font-semibold">{value}</dd>
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** "A", "A and B", "A, B and C". */
function listNames(names: string[]): string {
  const unique = [...new Set(names)];
  if (unique.length <= 1) return unique[0] ?? "";
  return `${unique.slice(0, -1).join(", ")} and ${unique[unique.length - 1]}`;
}

// One artist on the festival's lineup. The crown marks or unmarks them as a
// headliner, right from the list.
function ArtistRow({ c }: { c: Concert }) {
  const upcoming = (c.status ?? "attended") !== "attended";
  const setHeadliner = useSetHeadliner();
  const headliner = !!c.headliner;

  async function toggle() {
    try {
      await setHeadliner.mutateAsync({ id: c.id, headliner: !headliner });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update the headliner");
    }
  }

  return (
    <li
      className={cn(
        "ticket-torn group flex items-center gap-1 rounded-r-xl pl-4 pr-2",
        upcoming ? "bg-brand/10" : "stub-past",
        headliner && "ring-1 ring-inset ring-brand/50",
      )}
    >
      <Link
        to="/show/$id"
        params={{ id: c.id }}
        className="grid min-w-0 flex-1 grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg py-3 md:gap-4"
      >
        {c.artistImageUrl ? (
          <img
            src={c.artistImageUrl}
            alt=""
            loading="lazy"
            className="h-12 w-12 flex-none rounded-lg object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid h-12 w-12 flex-none place-items-center rounded-lg bg-surface-3 font-display text-sm font-semibold text-muted-foreground"
          >
            {initials(c.artist)}
          </span>
        )}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-display text-base font-semibold md:text-[17px]">
            {c.artist}
          </span>
          <span className="truncate text-[13px] text-muted-foreground">
            {[
              headliner ? "Headliner" : null,
              c.genre,
              c.songsSeen ? plural(c.songsSeen, "song") : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <span className="flex min-w-[3rem] justify-end">
          {upcoming ? (
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Upcoming
            </span>
          ) : (
            <RatingBadge rating={c.rating} />
          )}
        </span>
      </Link>
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={setHeadliner.isPending}
        aria-pressed={headliner}
        aria-label={headliner ? `${c.artist} headlined. Unmark` : `Mark ${c.artist} as a headliner`}
        title={headliner ? "Headliner (tap to unmark)" : "Mark as headliner"}
        className={cn(
          "grid h-9 w-9 flex-none place-items-center rounded-lg transition-colors disabled:opacity-60",
          headliner
            ? "text-brand hover:bg-surface-2"
            : "text-muted-foreground/60 hover:bg-surface-2 hover:text-foreground",
        )}
      >
        <Crown className="h-4 w-4" fill={headliner ? "currentColor" : "none"} />
      </button>
    </li>
  );
}
