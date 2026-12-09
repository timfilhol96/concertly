import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Plus, Search, Tent } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { TicketFrame } from "@/components/ticket";
import { ctaClass } from "@/components/cta";
import { attendedOnly, cleanFestival, useSetFestival, type Concert } from "@/lib/concerts";
import {
  festivalNames,
  festivalSlug,
  formatDateRange,
  readFestivalDraft,
  writeFestivalDraft,
} from "@/lib/festivals";
import { nameKey } from "@/lib/music-match";
import { cn, plural } from "@/lib/utils";

// "Log a festival": name it, give its dates, then tick the shows you already
// logged there (whatever venue they were filed under), or go log a new
// artist. Also opened from a festival's page to add more logged shows.

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function FestivalPicker({
  open,
  onOpenChange,
  concerts,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  concerts: Concert[];
  /** From a festival's page: its name and days, with its shows already in. */
  initial?: { name: string; start: string; end: string };
}) {
  const nav = useNavigate();
  const setFestival = useSetFestival();
  const [name, setName] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());

  // Fresh form each time it opens, unless coming back from Add an artist:
  // then the name and ticks as they were left (plus the show just logged).
  useEffect(() => {
    if (!open) return;
    const draft = readFestivalDraft();
    const path = window.location.pathname;
    setQ("");
    if (draft?.returning && draft.path === path) {
      setName(initial?.name ?? draft.name);
      setPicked(new Set(draft.picked));
      writeFestivalDraft({ ...draft, returning: false });
    } else {
      setName(initial?.name ?? "");
      setPicked(new Set());
      writeFestivalDraft(null);
    }
  }, [open, initial]);

  const names = useMemo(() => festivalNames(concerts), [concerts]);
  const inThisFestival = (c: Concert) =>
    !!initial && !!c.festival && nameKey(c.festival) === nameKey(initial.name);

  const attended = useMemo(() => attendedOnly(concerts), [concerts]);
  const pickedShows = useMemo(
    () => attended.filter((c) => picked.has(c.id)).sort((a, b) => a.date.localeCompare(b.date)),
    [attended, picked],
  );
  // The festival's dates come from the shows you pick.
  const range = useMemo(() => {
    if (initial) {
      const all = [...pickedShows.map((c) => c.date), initial.start, initial.end].sort();
      return { start: all[0], end: all[all.length - 1] };
    }
    if (pickedShows.length === 0) return null;
    return { start: pickedShows[0].date, end: pickedShows[pickedShows.length - 1].date };
  }, [initial, pickedShows]);

  // What the list offers: a search across every show you logged; otherwise
  // the shows around the ones picked (three days either side, for the rest of
  // the weekend); otherwise your latest shows.
  const searching = q.trim().length > 0;
  const candidates = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let list: Concert[];
    if (terms.length) {
      list = attended.filter((c) => {
        const text = [c.artist, c.venue, c.city, c.festival ?? "", c.date.slice(0, 4)]
          .join(" ")
          .toLowerCase();
        return terms.every((t) => text.includes(t));
      });
    } else if (range) {
      const from = shiftDate(range.start, -3);
      const to = shiftDate(range.end, 3);
      list = attended.filter((c) => (c.date >= from && c.date <= to) || picked.has(c.id));
    } else {
      list = [...attended].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
    }
    return list
      .sort((a, b) =>
        terms.length || !range
          ? b.date.localeCompare(a.date) || a.artist.localeCompare(b.artist)
          : a.date.localeCompare(b.date) || a.artist.localeCompare(b.artist),
      )
      .slice(0, 150);
  }, [attended, q, range, picked]);

  const byDay = useMemo(() => {
    const m = new Map<string, Concert[]>();
    for (const c of candidates) {
      const g = m.get(c.date);
      if (g) g.push(c);
      else m.set(c.date, [c]);
    }
    return [...m.entries()];
  }, [candidates]);

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const selectable = candidates.filter((c) => !inThisFestival(c));
  const allPicked = selectable.length > 0 && selectable.every((c) => picked.has(c.id));
  const festival = cleanFestival(name);

  async function group() {
    if (!festival || picked.size === 0) return;
    const ids = [...picked];
    const first = concerts
      .filter((c) => picked.has(c.id))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    try {
      await setFestival.mutateAsync({ ids, festival });
      toast.success(`Grouped ${plural(ids.length, "artist")} under ${festival}`);
      writeFestivalDraft(null);
      onOpenChange(false);
      if (first)
        nav({
          to: "/festivals/$slug",
          params: { slug: festivalSlug(festival, first.date.slice(0, 4)) },
          replace: !!initial,
        });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't group those shows");
    }
  }

  const inputCls =
    "h-10 w-full rounded-lg border border-hairline bg-surface px-3 text-sm outline-none focus:border-brand";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* A column that never outgrows the screen (svh: the height with the
          browser's bars showing): name and search on top, the Group button
          pinned at the bottom, and only the list of shows scrolls between. */}
      <DialogContent className="flex max-h-[88svh] max-w-lg flex-col gap-0 border-0 bg-transparent p-0 shadow-none sm:rounded-2xl [&>button:last-child]:hidden">
        <TicketFrame
          label={initial ? "Add logged shows" : "Log a festival"}
          meta={picked.size ? `${picked.size} picked` : undefined}
          className="flex min-h-0 flex-1 flex-col"
          bodyClassName="flex min-h-0 flex-1 flex-col p-5 sm:p-6"
        >
          <DialogTitle className="font-display text-xl font-semibold leading-tight">
            {initial ? `More shows at ${initial.name}` : "Which festival?"}
          </DialogTitle>
          <DialogDescription className="mt-1 hidden text-sm text-muted-foreground sm:block">
            Name it, then tick the shows you logged there. Its dates come from the shows you pick.
            Not logged yet? Add the artist instead.
          </DialogDescription>

          <div className="mt-4 flex-none space-y-3">
            {!initial && (
              <>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  list="festival-picker-names"
                  placeholder="Festival name, e.g. Primavera Sound"
                  aria-label="Festival name"
                  className={inputCls}
                />
                <datalist id="festival-picker-names">
                  {names.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </>
            )}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search your shows: artist, venue, city, year"
                aria-label="Search your shows"
                className={cn(inputCls, "pl-9")}
              />
            </div>
          </div>

          <div className="-mx-1 mt-4 min-h-[8rem] flex-1 overflow-y-auto overscroll-contain px-1 [-webkit-overflow-scrolling:touch]">
            {candidates.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {searching
                  ? "No logged shows match. Try another word, or add the artist instead."
                  : "No shows logged yet. Add the artist instead."}
              </p>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="min-w-0 text-xs text-muted-foreground">
                    {searching
                      ? plural(candidates.length, "match", "matches")
                      : range
                        ? `Dates: ${formatDateRange(range.start, range.end)}. Showing the days around it.`
                        : "Your latest shows. Search to find older ones."}
                  </p>
                  {range && !searching && (
                    <button
                      type="button"
                      onClick={() =>
                        setPicked((prev) => {
                          const next = new Set(prev);
                          for (const c of selectable) {
                            if (allPicked) next.delete(c.id);
                            else next.add(c.id);
                          }
                          return next;
                        })
                      }
                      className="flex-none text-xs font-semibold text-muted-foreground hover:text-foreground"
                    >
                      {allPicked ? "Untick all" : "Tick all"}
                    </button>
                  )}
                </div>
                {byDay.map(([date, list]) => (
                  <div key={date} className="mb-3">
                    <p className="ticket-label mb-1 text-muted-foreground">
                      {new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                    <ul className="divide-y divide-hairline rounded-xl border border-hairline">
                      {list.map((c) => {
                        const already = inThisFestival(c);
                        return (
                          <li key={c.id}>
                            <label
                              className={cn(
                                "flex cursor-pointer items-center gap-3 px-3 py-2.5",
                                already && "cursor-default opacity-60",
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={already || picked.has(c.id)}
                                disabled={already}
                                onChange={() => toggle(c.id)}
                                className="h-4 w-4 flex-none accent-brand"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold">
                                  {c.artist}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {already
                                    ? "Already in this festival"
                                    : [c.venue, c.city].filter(Boolean).join(" · ")}
                                </span>
                              </span>
                              {c.festival && !already && (
                                <span className="inline-flex max-w-[40%] flex-none items-center gap-1 truncate text-[11px] text-muted-foreground">
                                  <Tent className="h-3 w-3 flex-none" aria-hidden="true" />
                                  <span className="truncate">{c.festival}</span>
                                </span>
                              )}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </>
            )}
          </div>

          <div className="mt-4 flex flex-none flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
            <Link
              to="/add"
              search={festival ? { festival, pick: true } : { pick: true }}
              onClick={() =>
                writeFestivalDraft({
                  path: window.location.pathname,
                  name,
                  picked: [...picked],
                  returning: true,
                })
              }
              className={ctaClass({ variant: "surface", size: "md" })}
            >
              <Plus className="h-3.5 w-3.5" /> Add an artist
            </Link>
            <div className="flex items-center gap-2">
              <DialogClose className="px-3 text-sm font-semibold text-muted-foreground hover:text-foreground">
                Cancel
              </DialogClose>
              <button
                type="button"
                onClick={() => void group()}
                disabled={!festival || picked.size === 0 || setFestival.isPending}
                className={ctaClass({ size: "md" })}
              >
                {setFestival.isPending
                  ? "Grouping…"
                  : picked.size
                    ? `Group ${plural(picked.size, "artist")}`
                    : "Group artists"}
              </button>
            </div>
          </div>
        </TicketFrame>
      </DialogContent>
    </Dialog>
  );
}
