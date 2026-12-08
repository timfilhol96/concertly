import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Crown, Pencil, RefreshCw, Search, Star, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { cn, plural } from "@/lib/utils";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  uniqueShows,
  useConcerts,
  useUpdateSetlist,
  useDeleteConcert,
  useUpdateConcert,
  type Concert,
} from "@/lib/concerts";
import {
  coAttendanceKey,
  useFriendConcerts,
  useFriendships,
  useFriendsCoAttendance,
} from "@/lib/friends";
import { lookupSetlist } from "@/lib/setlistfm.functions";
import { ctaClass } from "@/components/cta";
import { PageTitle } from "@/components/page-title";
import { RowSkeletons } from "@/components/page-skeleton";
import { IconTip } from "@/components/icon-tip";
import { samePlace } from "@/lib/music-match";

type Search = {
  month?: string;
  genre?: string;
  year?: string;
  weekday?: string;
  friendId?: string;
  withFriends?: string[];
};

export const Route = createFileRoute("/_authenticated/shows")({
  head: () => ({
    meta: [
      { title: "My Shows · Concertly" },
      {
        name: "description",
        content:
          "Browse every concert you have logged on Concertly, filter by year, venue, genre or friends, and edit show details.",
      },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): Search => ({
    month: typeof s.month === "string" && /^\d{4}-\d{2}$/.test(s.month) ? s.month : undefined,
    genre: typeof s.genre === "string" && s.genre.length > 0 ? s.genre : undefined,
    year: typeof s.year === "string" && /^\d{4}$/.test(s.year) ? s.year : undefined,
    weekday: typeof s.weekday === "string" && /^[0-6]$/.test(s.weekday) ? s.weekday : undefined,
    friendId: typeof s.friendId === "string" && s.friendId.length > 0 ? s.friendId : undefined,
    withFriends: Array.isArray(s.withFriends)
      ? (s.withFriends.filter((x) => typeof x === "string" && x.length > 0) as string[])
      : undefined,
  }),

  component: Shows,
});

// Stable fallback so memoized values don't recompute on every render while loading.
const NO_CONCERTS: Concert[] = [];

// ---------- Wizard prompt types ----------

type VenuePrompt = {
  kind: "venue";
  concert: Concert;
  found: { venue: string; city: string | null; country: string | null };
  resolve: (choice: "found" | "mine" | "cancel") => void;
};

type Prompt = VenuePrompt;

function Shows() {
  const nav = useNavigate();
  const { month, genre, year, weekday, friendId, withFriends } = Route.useSearch();
  const { data: friendData } = useFriendships();
  const friendProfile = friendId ? friendData?.profiles?.[friendId] : undefined;
  const isFriend = friendId
    ? (friendData?.friends?.some((f) => f.otherUserId === friendId) ?? false)
    : true;
  const readOnly = !!friendId;
  const ownConcertsQ = useConcerts();
  const friendConcertsQ = useFriendConcerts(friendId && isFriend ? friendId : null);
  const concerts = (friendId ? friendConcertsQ.data : ownConcertsQ.data) ?? NO_CONCERTS;
  const isLoading = friendId ? friendConcertsQ.isLoading : ownConcertsQ.isLoading;
  const { data: coAttendance } = useFriendsCoAttendance();
  const del = useDeleteConcert();
  const update = useUpdateConcert();
  const updateSetlist = useUpdateSetlist();
  const fetchSetlist = useServerFn(lookupSetlist);

  const [refresh, setRefresh] = useState<{ running: boolean; done: number; total: number }>({
    running: false,
    done: 0,
    total: 0,
  });
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [fetching, setFetching] = useState<{ artist: string; step: string } | null>(null);

  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"date" | "rating">("date");
  const withFriendsSet = useMemo<Set<string>>(
    () => new Set((withFriends ?? []) as string[]),
    [withFriends],
  );
  const attendedConcerts = useMemo(
    () => concerts.filter((c) => (c.status ?? "attended") === "attended"),
    [concerts],
  );
  // "Refresh all" only revisits shows still missing a setlist. Each refresh
  // costs setlist.fm calls and the API key has a daily quota, so shows that
  // already have one are left to the per-show refresh button. songsSeen is set
  // whenever a setlist is pulled, so it stands in for the (unloaded) setlist.
  // Artist image and genre are set when a show is logged, not here.
  const incompleteConcerts = useMemo(
    () => attendedConcerts.filter((c) => !c.songsSeen),
    [attendedConcerts],
  );
  const upcomingConcerts = useMemo(
    () =>
      concerts
        .filter((c) => c.status === "upcoming" || c.status === "wishlist")
        .sort((a, b) => (a.date < b.date ? -1 : 1)),
    [concerts],
  );
  const list = useMemo(() => {
    let filtered = attendedConcerts.filter((c) =>
      [c.artist, c.venue, c.city, c.tour ?? ""].join(" ").toLowerCase().includes(q.toLowerCase()),
    );
    if (month) filtered = filtered.filter((c) => c.date.startsWith(month));
    if (year && !month) filtered = filtered.filter((c) => c.date.startsWith(year));
    if (genre) {
      const g = genre.toLowerCase();
      filtered = filtered.filter((c) => (c.genre ?? "Unknown").toLowerCase() === g);
    }
    if (weekday) {
      const wd = Number(weekday);
      filtered = filtered.filter((c) => new Date(c.date).getDay() === wd);
    }

    if (withFriendsSet.size > 0 && coAttendance) {
      filtered = filtered.filter((c) => {
        const attendees = coAttendance.byKey[coAttendanceKey(c.date, c.venue, c.city)] ?? [];
        const ids = new Set(attendees.map((a) => a.userId));
        for (const fid of withFriendsSet) if (!ids.has(fid)) return false;
        return true;
      });
    }
    return filtered.sort((a, b) =>
      sort === "date" ? (a.date < b.date ? 1 : -1) : b.rating - a.rating,
    );
  }, [q, sort, attendedConcerts, month, genre, year, weekday, withFriendsSet, coAttendance]);
  // Grouping clusters venue spellings, so compute the counts once per change
  // rather than on every render.
  const listCount = useMemo(() => uniqueShows(list).length, [list]);
  const totalCount = useMemo(() => uniqueShows(concerts).length, [concerts]);

  const monthLabel = month
    ? new Date(`${month}-01T00:00:00`).toLocaleString("en", { month: "long", year: "numeric" })
    : null;
  const weekdayLabel = weekday
    ? ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"][
        Number(weekday)
      ]
    : null;

  function toggleFriendFilter(fid: string) {
    const next = new Set(withFriendsSet);
    if (next.has(fid)) next.delete(fid);
    else next.add(fid);
    nav({
      to: "/shows",
      search: {
        month,
        genre,
        year,
        weekday,
        friendId,
        withFriends: next.size > 0 ? [...next] : undefined,
      },
    });
  }

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; artist: string } | null>(null);
  const [confirmRefreshAll, setConfirmRefreshAll] = useState(false);

  async function performDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await del.mutateAsync(target.id);
      toast.success("Show deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete");
    }
  }

  // ---------- Wizard helpers ----------

  const askVenue = useCallback(
    (concert: Concert, found: VenuePrompt["found"]) =>
      new Promise<"found" | "mine" | "cancel">((resolve) => {
        setPrompt({
          kind: "venue",
          concert,
          found,
          resolve: (v) => {
            setPrompt(null);
            resolve(v);
          },
        });
      }),
    [],
  );

  type RefreshOutcome = { status: "updated" | "skipped" | "failed" | "cancelled" };

  // Refresh only pulls the setlist: artist image and genre are settled when
  // the show is logged, so no Spotify calls happen here. The rest of the row
  // (venue, rating, notes, price) is kept; tour and openers are only filled
  // in when they are empty.
  async function refreshOne(c: Concert): Promise<RefreshOutcome> {
    try {
      setFetching({ artist: c.artist, step: "Looking up setlist…" });
      const res = await fetchSetlist({
        data: { artist: c.artist, date: c.date, city: c.city || undefined, setlistOnly: true },
      });
      if (!res.found || res.songs.length === 0) return { status: "skipped" };

      // A different venue on setlist.fm can mean a different show; ask.
      if (
        res.venue &&
        (!samePlace(c.venue, res.venue) || (!!res.city && !!c.city && !samePlace(c.city, res.city)))
      ) {
        const choice = await askVenue(c, {
          venue: res.venue,
          city: res.city,
          country: res.country,
        });
        if (choice === "cancel") return { status: "cancelled" };
        if (choice === "mine") return { status: "skipped" };
      }

      setFetching({ artist: c.artist, step: "Saving…" });
      await updateSetlist.mutateAsync({
        id: c.id,
        setlist: res.songs,
        songsSeen: res.songsSeen,
        openerSetlists: res.openerSetlists.length > 0 ? res.openerSetlists : undefined,
        tour: c.tour ? undefined : res.tour,
        openers: c.openers?.length ? undefined : res.openers.length ? res.openers : undefined,
      });
      return { status: "updated" };
    } catch {
      return { status: "failed" };
    }
  }

  async function handleRefreshOne(c: Concert) {
    if (refresh.running) return;
    setRefresh({ running: true, done: 0, total: 1 });
    const r = await refreshOne(c);
    setPrompt(null);
    setFetching(null);
    setRefresh({ running: false, done: 0, total: 0 });
    if (r.status === "updated") toast.success(`Pulled the setlist for ${c.artist}`);
    else if (r.status === "skipped") toast.info(`No setlist found for ${c.artist}`);
    else if (r.status === "cancelled") toast.info("Cancelled");
    else toast.error(`Couldn't refresh ${c.artist}`);
  }

  function requestRefreshAll() {
    if (refresh.running) return;
    if (incompleteConcerts.length === 0) {
      toast.info("Every show already has its setlist", {
        description: "Use the refresh button on a show to pull its setlist again.",
      });
      return;
    }
    setConfirmRefreshAll(true);
  }

  async function runRefreshAll() {
    setConfirmRefreshAll(false);
    const targets = incompleteConcerts;
    if (targets.length === 0) return;
    setRefresh({ running: true, done: 0, total: targets.length });
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    let cancelled = false;

    for (let i = 0; i < targets.length; i++) {
      const r = await refreshOne(targets[i]);
      if (r.status === "updated") updated++;
      else if (r.status === "skipped") skipped++;
      else if (r.status === "failed") failed++;
      else if (r.status === "cancelled") {
        cancelled = true;
        break;
      }
      setRefresh({ running: true, done: i + 1, total: targets.length });
    }

    setPrompt(null);
    setFetching(null);
    setRefresh({ running: false, done: 0, total: 0 });
    const msg =
      `Pulled ${updated} setlist${updated === 1 ? "" : "s"}` +
      (skipped ? ` · ${skipped} not found` : "") +
      (failed ? ` · ${failed} failed` : "") +
      (cancelled ? " · cancelled" : "");
    if (cancelled) toast.info(msg);
    else toast.success(msg);
  }

  const acceptedFriends = friendData?.friends ?? [];
  const friendProfiles = friendData?.profiles ?? {};
  const pageTitle = friendProfile
    ? `${friendProfile.displayName.split(" ")[0]}'s Shows`
    : "My Shows";

  return (
    <main className="mx-auto max-w-[1180px] px-6 py-10 md:py-14">
      {friendProfile && (
        <Link
          to="/friend/$id"
          params={{ id: friendId! }}
          className="mb-4 inline-block text-xs font-semibold text-muted-foreground hover:text-foreground"
        >
          ← Back to {friendProfile.displayName.split(" ")[0]}'s dashboard
        </Link>
      )}
      <div className="mb-8 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
        <div>
          <PageTitle
            title={pageTitle}
            description={(() => {
              if (monthLabel) return `Showing ${plural(listCount, "show")} in ${monthLabel}`;
              if (year) return `Showing ${plural(listCount, "show")} in ${year}`;
              if (genre) return `Showing ${plural(listCount, "show")} tagged ${genre}`;
              if (weekdayLabel) return `Showing ${plural(listCount, "show")} on ${weekdayLabel}`;
              if (withFriendsSet.size > 0)
                return `Showing ${plural(listCount, "co-attended show")}.`;
              return friendProfile
                ? `Every gig in their archive (${totalCount} total).`
                : `Every gig in your archive (${totalCount} total).`;
            })()}
          />
          {(month || genre || year || weekday || withFriendsSet.size > 0) && (
            <button
              type="button"
              onClick={() => nav({ to: "/shows", search: friendId ? { friendId } : {} })}
              className="mt-2 inline-flex items-center gap-1 rounded-lg border border-hairline bg-surface px-3 py-1 text-xs font-semibold hover:bg-surface-2"
            >
              <X className="h-3 w-3" /> Clear filters
            </button>
          )}
        </div>
        <div className="flex w-full items-center gap-3 md:w-auto">
          <div className="relative flex-grow md:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search artist, venue, city…"
              className="w-full rounded-full border border-hairline bg-surface py-2 pl-9 pr-3 text-sm outline-none focus:border-brand"
            />
          </div>
          <Select value={sort} onValueChange={(v) => setSort(v as "date" | "rating")}>
            <SelectTrigger
              aria-label="Sort shows"
              className="h-auto w-auto gap-2 rounded-lg border-hairline bg-surface px-3 py-2 text-xs shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="date" className="text-xs">
                Newest
              </SelectItem>
              <SelectItem value="rating" className="text-xs">
                Top rated
              </SelectItem>
            </SelectContent>
          </Select>
          {!readOnly && (
            <button
              type="button"
              onClick={requestRefreshAll}
              disabled={refresh.running || concerts.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs font-semibold hover:bg-surface-2 disabled:opacity-50"
              title="Fetch setlists for shows that don't have one yet"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refresh.running ? "animate-spin" : ""}`} />
              {refresh.running
                ? `Refreshing ${refresh.done}/${refresh.total}`
                : "Fetch missing setlists"}
            </button>
          )}
        </div>
      </div>

      {!readOnly && acceptedFriends.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-hairline bg-card p-3">
          <span className="inline-flex items-center gap-1 eyebrow text-muted-foreground">
            <Users className="h-3 w-3" /> Attended with
          </span>
          {acceptedFriends.map((f) => {
            const p = friendProfiles[f.otherUserId];
            if (!p) return null;
            const active = withFriendsSet.has(p.userId);
            return (
              <button
                key={p.userId}
                type="button"
                onClick={() => toggleFriendFilter(p.userId)}
                className={
                  "rounded-full px-3 py-1 text-xs font-semibold transition " +
                  (active
                    ? "bg-foreground text-background"
                    : "border border-hairline bg-surface text-muted-foreground hover:text-foreground hover:bg-surface-2")
                }
                title={`Filter shows ${p.displayName} also attended`}
              >
                @{p.username ?? p.displayName}
              </button>
            );
          })}
          {withFriendsSet.size > 0 && (
            <button
              type="button"
              onClick={() =>
                nav({ to: "/shows", search: { month, genre, year, weekday, friendId } })
              }
              className="ml-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <X className="h-3 w-3" /> clear
            </button>
          )}
        </div>
      )}

      {!readOnly && upcomingConcerts.length > 0 && (
        <UpcomingSection
          items={upcomingConcerts}
          onMarkAttended={async (c) => {
            try {
              await update.mutateAsync({
                id: c.id,
                artist: c.artist,
                tour: c.tour,
                openers: c.openers,
                date: c.date,
                venue: c.venue,
                city: c.city,
                country: c.country,
                rating: c.rating,
                genre: c.genre,
                notes: c.notes,
                ticketPrice: c.ticketPrice,
                songsSeen: c.songsSeen,
                setlist: c.setlist,
                artistImageUrl: c.artistImageUrl,
                openerSetlists: c.openerSetlists,
                status: "attended",
                latitude: c.latitude,
                longitude: c.longitude,
              });
              toast.success(`Marked "${c.artist}" as attended`);
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Couldn't update");
            }
          }}
        />
      )}

      <div className="overflow-hidden rounded-2xl border border-hairline">
        <table className="w-full text-left">
          <thead className="border-b border-hairline bg-surface text-[11px] uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-bold md:px-6">Artist</th>
              <th className="hidden px-4 py-3 font-bold md:table-cell md:px-6">Venue</th>
              <th className="hidden px-4 py-3 font-bold lg:table-cell">Tour</th>
              <th className="px-4 py-3 font-bold md:px-6">Date</th>
              <th className="px-4 py-3 text-right font-bold md:px-6">Rating</th>
              {!readOnly && <th className="px-4 py-3 text-right font-bold md:px-6">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline bg-card/40">
            {list.map((c) => (
              <tr
                key={c.id}
                onClick={
                  readOnly ? undefined : () => nav({ to: "/show/$id", params: { id: c.id } })
                }
                className={cn(
                  "transition-colors",
                  readOnly ? "cursor-default" : "cursor-pointer hover:bg-surface-2/60",
                )}
              >
                <td className="px-4 py-4 md:px-6">
                  <div className="flex items-center gap-3">
                    {c.artistImageUrl ? (
                      <img
                        src={c.artistImageUrl}
                        alt=""
                        className="h-9 w-9 flex-shrink-0 rounded-full object-cover"
                      />
                    ) : null}
                    <div>
                      <div className="font-semibold">{c.artist}</div>
                      <div className="text-xs text-muted-foreground md:hidden">
                        {c.venue} · {c.city}
                      </div>
                      {!readOnly &&
                        coAttendance &&
                        (() => {
                          const attendees =
                            coAttendance.byKey[coAttendanceKey(c.date, c.venue, c.city)] ?? [];
                          if (attendees.length === 0) return null;
                          return (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-teal">
                              <Users className="h-3 w-3" />
                              with{" "}
                              {attendees.map((a) => `@${a.username ?? a.displayName}`).join(", ")}
                            </div>
                          );
                        })()}
                    </div>
                  </div>
                </td>
                <td className="hidden px-4 py-4 text-sm text-muted-foreground md:table-cell md:px-6">
                  {c.venue}
                  <div className="text-xs">
                    {c.city}
                    {c.country ? `, ${c.country}` : ""}
                  </div>
                </td>
                <td className="hidden px-4 py-4 text-xs text-muted-foreground lg:table-cell">
                  {c.tour ?? "-"}
                </td>
                <td className="px-4 py-4 font-mono text-xs md:px-6">
                  {new Date(c.date).toLocaleDateString("en", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </td>
                <td className="px-4 py-4 md:px-6">
                  <div className="flex items-center justify-end gap-1">
                    <Star className="h-3.5 w-3.5 fill-teal text-teal" />
                    <span className="font-display text-lg font-semibold">
                      {c.rating.toFixed(1)}
                    </span>
                  </div>
                </td>
                {!readOnly && (
                  <td className="px-4 py-4 md:px-6" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      <IconTip label="Refresh setlist">
                        <button
                          type="button"
                          onClick={() => handleRefreshOne(c)}
                          disabled={refresh.running}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-2 hover:text-foreground disabled:opacity-50"
                          aria-label={`Refresh setlist for ${c.artist}`}
                        >
                          <RefreshCw className="h-4 w-4" />
                        </button>
                      </IconTip>
                      <IconTip label="Edit">
                        <Link
                          to="/add"
                          search={{ id: c.id }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                          aria-label={`Edit ${c.artist}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </Link>
                      </IconTip>
                      <IconTip label="Delete">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: c.id, artist: c.artist })}
                          disabled={del.isPending}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                          aria-label={`Delete ${c.artist}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </IconTip>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {isLoading && <RowSkeletons cols={6} />}
            {!isLoading && list.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center text-sm text-muted-foreground">
                  {concerts.length === 0
                    ? "No shows yet. Log your first one!"
                    : "No shows match that filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {prompt && <WizardModal prompt={prompt} progress={refresh} />}
      {!prompt && fetching && refresh.running && (
        <FetchingOverlay artist={fetching.artist} step={fetching.step} progress={refresh} />
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        title={deleteTarget ? `Delete "${deleteTarget.artist}"?` : "Delete show?"}
        description="This removes the show from your archive. It cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={del.isPending}
        onConfirm={performDelete}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      />
      <ConfirmDialog
        open={confirmRefreshAll}
        title={`Fetch setlists for ${plural(incompleteConcerts.length, "show")}?`}
        description={
          <>
            Shows without a setlist get looked up on setlist.fm
            {attendedConcerts.length > incompleteConcerts.length
              ? `; ${plural(attendedConcerts.length - incompleteConcerts.length, "show")} that already have one are skipped (refresh those one at a time)`
              : ""}
            . Only the setlist is updated: your rating, notes, ticket price, artist image and genre
            stay as they are.
          </>
        }
        confirmLabel="Fetch setlists"
        onConfirm={runRefreshAll}
        onOpenChange={setConfirmRefreshAll}
      />
    </main>
  );
}

// ---------- Wizard modal ----------

function WizardModal({
  prompt,
  progress,
}: {
  prompt: Prompt;
  progress: { done: number; total: number };
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-hairline bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline bg-surface px-5 py-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          <span>Setlist refresh</span>
          <span>
            {progress.done + 1} / {progress.total}
          </span>
        </div>
        <div className="p-6">
          <VenuePane prompt={prompt} />
        </div>
      </div>
    </div>
  );
}

function VenuePane({ prompt }: { prompt: VenuePrompt }) {
  const { concert, found, resolve } = prompt;
  return (
    <div>
      <h2 className="font-display text-xl font-semibold">Different venue on setlist.fm</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {concert.artist} · {concert.date}. Which venue is right? If you were somewhere else, the
        setlist may be from another show.
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-hairline bg-surface p-4 text-sm">
          <p className="eyebrow text-muted-foreground">You logged</p>
          <p className="mt-1 font-semibold">{concert.venue}</p>
          <p className="text-muted-foreground">
            {[concert.city, concert.country].filter(Boolean).join(", ")}
          </p>
        </div>
        <div className="rounded-xl border border-brand/40 bg-brand/5 p-4 text-sm">
          <p className="eyebrow text-brand">setlist.fm</p>
          <p className="mt-1 font-semibold">{found.venue}</p>
          <p className="text-muted-foreground">
            {[found.city, found.country].filter(Boolean).join(", ")}
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => resolve("cancel")}
          className="rounded-lg border border-hairline bg-surface px-4 py-2 text-xs font-semibold hover:bg-destructive/10 hover:text-destructive"
        >
          Cancel refresh
        </button>
        <button
          type="button"
          onClick={() => resolve("mine")}
          className="rounded-lg border border-hairline bg-surface px-4 py-2 text-xs font-semibold hover:bg-surface-2"
        >
          Keep mine
        </button>
        <button type="button" onClick={() => resolve("found")} className={ctaClass({ size: "sm" })}>
          Use setlist.fm's venue
        </button>
      </div>
    </div>
  );
}

function FetchingOverlay({
  artist,
  step,
  progress,
}: {
  artist: string;
  step: string;
  progress: { done: number; total: number };
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-hairline bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline bg-surface px-5 py-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          <span>Fetching info</span>
          {progress.total > 1 && (
            <span>
              {Math.min(progress.done + 1, progress.total)} / {progress.total}
            </span>
          )}
        </div>
        <div className="flex items-center gap-4 p-6">
          <RefreshCw className="h-6 w-6 flex-shrink-0 animate-spin text-brand" />
          <div className="min-w-0">
            <div className="truncate font-display text-lg font-semibold">{artist}</div>
            <div className="truncate text-sm text-muted-foreground">{step}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function UpcomingSection({
  items,
  onMarkAttended,
}: {
  items: Concert[];
  onMarkAttended: (c: Concert) => void | Promise<void>;
}) {
  const upcoming = items.filter((c) => c.status === "upcoming");
  const wishlist = items.filter((c) => c.status === "wishlist");
  return (
    <div className="mb-6 space-y-4">
      {upcoming.length > 0 && (
        <UpcomingList
          title="Upcoming"
          hint="Shows you've got tickets for. Not counted in stats until you mark them attended."
          items={upcoming}
          onMarkAttended={onMarkAttended}
          accentClass="border-brand/40 bg-brand/5"
        />
      )}
      {wishlist.length > 0 && (
        <UpcomingList
          title="Wishlist"
          hint="Shows you'd like to see one day."
          items={wishlist}
          onMarkAttended={onMarkAttended}
          accentClass="border-hairline bg-card"
        />
      )}
    </div>
  );
}

function UpcomingList({
  title,
  hint,
  items,
  onMarkAttended,
  accentClass,
}: {
  title: string;
  hint: string;
  items: Concert[];
  onMarkAttended: (c: Concert) => void | Promise<void>;
  accentClass: string;
}) {
  return (
    <div className={cn("rounded-2xl border p-4 md:p-5", accentClass)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">
            {title} <span className="text-muted-foreground">· {items.length}</span>
          </h2>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
      </div>
      <ul className="divide-y divide-hairline">
        {items.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-3">
            {c.artistImageUrl ? (
              <img
                src={c.artistImageUrl}
                alt=""
                className="h-9 w-9 flex-shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="h-9 w-9 flex-shrink-0 rounded-full bg-surface-2" />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{c.artist}</div>
              <div className="truncate text-xs text-muted-foreground">
                {c.venue}
                {c.city ? ` · ${c.city}` : ""}
                {" · "}
                {new Date(c.date).toLocaleDateString("en", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onMarkAttended(c)}
                className={ctaClass({ size: "sm" })}
                title="Mark as attended"
              >
                Mark attended
              </button>
              <IconTip label="Edit">
                <Link
                  to="/add"
                  search={{ id: c.id }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                  aria-label={`Edit ${c.artist}`}
                >
                  <Pencil className="h-4 w-4" />
                </Link>
              </IconTip>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
