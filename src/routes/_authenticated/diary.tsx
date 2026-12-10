import {
  Link,
  createFileRoute,
  useCanGoBack,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  BarChart3,
  MoreHorizontal,
  Music,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tent,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  venueLabel,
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
import { useArtistBackfill } from "@/lib/artist-backfill";
import { ctaClass } from "@/components/cta";
import { PageTitle } from "@/components/page-title";
import { samePlace } from "@/lib/music-match";
import { RatingBadge } from "@/components/rating-badge";
import { EmptyTicket, TicketFrame } from "@/components/ticket";
import { Memories } from "@/components/memories";
import { YearJump, yearAnchor } from "@/components/year-jump";
import { matchShow, searchTerms, useSetlistIndex } from "@/lib/show-search";

type Search = {
  month?: string;
  genre?: string;
  year?: string;
  weekday?: string;
  friendId?: string;
  withFriends?: string[];
  // Search text and sort order are kept in the URL too, so going back to the
  // diary from a show brings back the list you were looking at.
  q?: string;
  sort?: "rating";
};

export const Route = createFileRoute("/_authenticated/diary")({
  head: () => ({
    meta: [
      { title: "Diary · Concertly" },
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
    q: typeof s.q === "string" && s.q.trim().length > 0 ? s.q : undefined,
    sort: s.sort === "rating" ? "rating" : undefined,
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
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const {
    month,
    genre,
    year,
    weekday,
    friendId,
    withFriends,
    q: qParam,
    sort: sortParam,
  } = Route.useSearch();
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
  // Imported shows come without artist pictures or genres: fill them in.
  useArtistBackfill(ownConcertsQ.data, !readOnly);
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

  // The box updates as you type; the URL follows a moment later (replacing
  // the history entry, so Back doesn't step through every keystroke).
  const [q, setQ] = useState(qParam ?? "");
  useEffect(() => {
    const next = q.trim().length > 0 ? q : undefined;
    if (next === qParam) return;
    const t = setTimeout(
      () =>
        nav({
          from: Route.fullPath,
          to: "/diary",
          search: (prev) => ({ ...prev, q: next }),
          replace: true,
          resetScroll: false,
        }),
      300,
    );
    return () => clearTimeout(t);
    // Only the typed text drives this; qParam catching up must not re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const sort: "date" | "rating" = sortParam ?? "date";
  const setSort = (v: "date" | "rating") =>
    nav({
      from: Route.fullPath,
      to: "/diary",
      search: (prev) => ({ ...prev, sort: v === "rating" ? "rating" : undefined }),
      replace: true,
      resetScroll: false,
    });
  const deferredQ = useDeferredValue(q);
  const terms = useMemo(() => searchTerms(deferredQ), [deferredQ]);
  const { data: setlistIndex } = useSetlistIndex(friendId, terms.length > 0);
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
  // Artist image and genre are set when a show is logged, or filled in by
  // useArtistBackfill for imported shows, not here.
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
  const { list, whyById } = useMemo(() => {
    const whyById = new Map<string, string>();
    let filtered = attendedConcerts.filter((c) => {
      if (terms.length === 0) return true;
      const friends = readOnly
        ? []
        : (coAttendance?.byKey[coAttendanceKey(c.date, c.venue, c.city)] ?? []).flatMap((a) =>
            [a.username, a.displayName].filter((x): x is string => !!x),
          );
      const hit = matchShow(c, terms, { setlist: setlistIndex?.[c.id], friends });
      if (hit?.why) whyById.set(c.id, hit.why);
      return !!hit;
    });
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
    const list = filtered.sort((a, b) =>
      sort === "date" ? (a.date < b.date ? 1 : -1) : b.rating - a.rating,
    );
    return { list, whyById };
  }, [
    terms,
    setlistIndex,
    readOnly,
    sort,
    attendedConcerts,
    month,
    genre,
    year,
    weekday,
    withFriendsSet,
    coAttendance,
  ]);
  // Grouping clusters venue spellings, so compute the counts once per change
  // rather than on every render.
  const listCount = useMemo(() => uniqueShows(list).length, [list]);
  const totalCount = useMemo(() => uniqueShows(concerts).length, [concerts]);

  // By year (newest first) when sorted by date; one flat list when sorted by
  // rating, where years would scatter the order.
  const groups = useMemo(() => {
    if (sort !== "date") return [{ key: "all", title: null, summary: "", shows: list }];
    const byYear = new Map<string, Concert[]>();
    for (const c of list) {
      const y = c.date.slice(0, 4);
      const arr = byYear.get(y);
      if (arr) arr.push(c);
      else byYear.set(y, [c]);
    }
    return [...byYear.entries()].map(([y, shows]) => {
      const artists = new Set(shows.map((c) => c.artist.toLowerCase())).size;
      const cities = new Set(shows.map((c) => c.city.toLowerCase())).size;
      return {
        key: y,
        title: y,
        summary: [
          plural(uniqueShows(shows).length, "show"),
          plural(artists, "artist"),
          plural(cities, "city", "cities"),
        ].join(" · "),
        shows,
      };
    });
  }, [list, sort]);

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
      from: Route.fullPath,
      to: "/diary",
      search: (prev) => ({ ...prev, withFriends: next.size > 0 ? [...next] : undefined }),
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
        // Festival sets have no opening acts.
        openers:
          c.festival || c.openers?.length
            ? undefined
            : res.openers.length
              ? res.openers
              : undefined,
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
  const firstName = friendProfile?.displayName.split(" ")[0];
  const pageTitle = friendProfile ? `${firstName}'s diary` : "Diary";
  const filtered = !!(month || genre || year || weekday || withFriendsSet.size > 0);
  const summary = (() => {
    if (monthLabel) return `${plural(listCount, "show")} in ${monthLabel}`;
    if (year) return `${plural(listCount, "show")} in ${year}`;
    if (genre) return `${plural(listCount, "show")} tagged ${genre}`;
    if (weekdayLabel) return `${plural(listCount, "show")} on ${weekdayLabel}`;
    if (withFriendsSet.size > 0) return plural(listCount, "show") + " together";
    const since = attendedConcerts.length
      ? attendedConcerts.reduce((m, c) => (c.date < m ? c.date : m), attendedConcerts[0].date)
      : null;
    return since
      ? `${plural(totalCount, "show")} since ${since.slice(0, 4)}`
      : "Every show you go to, in one place.";
  })();

  return (
    <main className="mx-auto max-w-[1180px] px-4 py-10 md:px-6 md:py-12">
      {friendProfile &&
        (canGoBack ? (
          <button
            type="button"
            onClick={() => router.history.back()}
            className="mb-4 inline-block text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            ← Back
          </button>
        ) : (
          <Link
            to="/friends"
            className="mb-4 inline-block text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            ← Friends
          </Link>
        ))}
      <div className="mb-10 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
        <div>
          <PageTitle title={pageTitle} description={summary} />
          {filtered && (
            <button
              type="button"
              onClick={() =>
                nav({
                  to: "/diary",
                  // Clears the filters from Stats; your search and sort stay.
                  search: { friendId, q: qParam, sort: sortParam },
                })
              }
              className="mt-3 inline-flex items-center gap-1 rounded-lg border border-hairline px-2.5 py-1 text-xs font-semibold hover:bg-surface-2"
            >
              <X className="h-3 w-3" /> Clear filter
            </button>
          )}
        </div>
        <div className="flex w-full items-center gap-2 md:w-auto">
          <div className="relative flex-grow md:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Artist, song, venue, notes"
              aria-label="Search your shows"
              className="h-9 w-full rounded-lg border border-hairline bg-transparent pl-9 pr-3 text-sm outline-none focus:border-foreground/30"
            />
          </div>
          <Select value={sort} onValueChange={(v) => setSort(v as "date" | "rating")}>
            <SelectTrigger
              aria-label="Sort shows"
              className="h-9 w-auto gap-2 rounded-lg border-hairline bg-transparent px-3 text-sm shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="date">By year</SelectItem>
              <SelectItem value="rating">Top rated</SelectItem>
            </SelectContent>
          </Select>
          {friendProfile && (
            <>
              <Link
                to="/stats"
                search={{ friendId: friendId! }}
                aria-label="Their stats"
                className="inline-flex h-9 flex-none items-center gap-1.5 rounded-lg border border-hairline px-3 text-sm font-semibold hover:bg-surface-2"
              >
                <BarChart3 className="h-4 w-4 text-brand" />
                <span className="hidden sm:inline">Stats</span>
              </Link>
              <Link
                to="/friends"
                search={{ compare: friendId! }}
                aria-label="Compare with you"
                className="inline-flex h-9 flex-none items-center gap-1.5 rounded-lg border border-hairline px-3 text-sm font-semibold hover:bg-surface-2"
              >
                <Users className="h-4 w-4 text-teal" />
                <span className="hidden sm:inline">Compare</span>
              </Link>
            </>
          )}
          {!readOnly && (
            <Link
              to="/festivals"
              aria-label="Festivals"
              className="inline-flex h-9 flex-none items-center gap-1.5 rounded-lg border border-hairline px-3 text-sm font-semibold hover:bg-surface-2"
            >
              <Tent className="h-4 w-4 text-brand" />
              <span className="hidden sm:inline">Festivals</span>
            </Link>
          )}
          {!readOnly && (
            <Link to="/add" className={ctaClass({}, "hidden flex-none md:inline-flex")}>
              <Plus className="h-3.5 w-3.5" />
              Log a show
            </Link>
          )}
          {!readOnly && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="More actions"
                className="grid h-9 w-9 flex-none place-items-center rounded-lg border border-hairline text-muted-foreground outline-none hover:bg-surface-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {refresh.running ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <MoreHorizontal className="h-4 w-4" />
                )}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5">
                <DropdownMenuItem
                  onSelect={requestRefreshAll}
                  disabled={refresh.running || concerts.length === 0}
                  className="rounded-lg px-3 py-2"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {refresh.running
                    ? `Fetching ${refresh.done}/${refresh.total}`
                    : "Fetch missing setlists"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {!readOnly && acceptedFriends.length > 0 && (
        <div className="-mt-4 mb-8 flex flex-wrap items-center gap-2">
          <span className="eyebrow mr-1 text-muted-foreground">With</span>
          {acceptedFriends.map((f) => {
            const p = friendProfiles[f.otherUserId];
            if (!p) return null;
            const active = withFriendsSet.has(p.userId);
            return (
              <button
                key={p.userId}
                type="button"
                onClick={() => toggleFriendFilter(p.userId)}
                aria-pressed={active}
                className={cn(
                  "h-7 rounded-full px-3 text-xs font-medium transition-colors",
                  active
                    ? "bg-foreground text-background"
                    : "border border-hairline text-muted-foreground hover:bg-surface-2 hover:text-foreground",
                )}
                title={`Only shows ${p.displayName} also went to`}
              >
                @{p.username ?? p.displayName}
              </button>
            );
          })}
        </div>
      )}

      {!readOnly && !filtered && !q && <Memories concerts={concerts} className="mb-12" />}

      {!readOnly && !filtered && upcomingConcerts.length > 0 && (
        <ComingUp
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
                ticketCurrency: c.ticketCurrency,
                songsSeen: c.songsSeen,
                setlist: c.setlist,
                artistImageUrl: c.artistImageUrl,
                openerSetlists: c.openerSetlists,
                status: "attended",
                latitude: c.latitude,
                longitude: c.longitude,
              });
              toast.success(`Moved ${c.artist} to your diary`);
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Couldn't update");
            }
          }}
        />
      )}

      {isLoading ? (
        <div className="space-y-2" aria-label="Loading shows">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-surface-2" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyTicket
          className="my-8"
          title={
            concerts.length === 0
              ? readOnly
                ? "No tickets yet"
                : "Your first show goes here"
              : "No ticket matches"
          }
          body={
            concerts.length === 0
              ? readOnly
                ? "No shows logged yet."
                : "Log the last show you went to and your diary starts with its ticket."
              : "Try another search or clear the filter."
          }
          action={
            concerts.length === 0 && !readOnly ? (
              <Link to="/add" className={ctaClass()}>
                <Plus className="h-4 w-4" /> Log a show
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-12">
          {sort === "date" && groups.length >= 3 && <YearJump years={groups.map((g) => g.key)} />}
          {groups.map((g) => (
            <section
              key={g.key}
              id={g.title ? yearAnchor(g.key) : undefined}
              aria-label={g.title ?? "Shows"}
              className="scroll-mt-32"
            >
              {g.title && (
                <div className="flex items-baseline justify-between gap-4 border-b border-foreground/15 pb-3">
                  <h2 className="font-display text-2xl font-semibold">{g.title}</h2>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    {g.summary}
                  </span>
                </div>
              )}
              <ul className="mt-3 space-y-2">
                {g.shows.map((c) => (
                  <DiaryRow
                    key={c.id}
                    concert={c}
                    readOnly={readOnly}
                    showYear={!g.title}
                    why={whyById.get(c.id)}
                    friends={
                      !readOnly && coAttendance
                        ? (coAttendance.byKey[coAttendanceKey(c.date, c.venue, c.city)] ?? [])
                        : []
                    }
                    refreshing={refresh.running}
                    onRefresh={() => handleRefreshOne(c)}
                    onDelete={() => setDeleteTarget({ id: c.id, artist: c.artist })}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <TicketFrame
        label="Setlist refresh"
        meta={`${progress.done + 1} / ${progress.total}`}
        className="max-w-2xl"
      >
        <VenuePane prompt={prompt} />
      </TicketFrame>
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
        <div className="rounded-xl border-2 border-dashed border-hairline bg-surface p-4 text-sm">
          <p className="ticket-label text-muted-foreground">You logged</p>
          <p className="mt-1 font-semibold">{concert.venue}</p>
          <p className="text-muted-foreground">
            {[concert.city, concert.country].filter(Boolean).join(", ")}
          </p>
        </div>
        <div className="rounded-xl border-2 border-dashed border-brand/50 bg-brand/5 p-4 text-sm">
          <p className="ticket-label text-brand">setlist.fm</p>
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
          className="rounded-full px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          Cancel refresh
        </button>
        <button
          type="button"
          onClick={() => resolve("mine")}
          className={ctaClass({ variant: "surface", size: "sm" }, "rounded-full")}
        >
          Keep mine
        </button>
        <button
          type="button"
          onClick={() => resolve("found")}
          className={ctaClass({ size: "sm" }, "rounded-full")}
        >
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <TicketFrame
        label="Fetching info"
        meta={
          progress.total > 1
            ? `${Math.min(progress.done + 1, progress.total)} / ${progress.total}`
            : undefined
        }
        className="max-w-sm"
        bodyClassName="flex items-center gap-4"
      >
        <RefreshCw className="h-6 w-6 flex-shrink-0 animate-spin text-brand" />
        <div className="min-w-0">
          <div className="truncate font-display text-lg font-semibold">{artist}</div>
          <div className="truncate text-sm text-muted-foreground">{step}</div>
        </div>
      </TicketFrame>
    </div>
  );
}

function daysUntil(date: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${date}T00:00:00`).getTime() - today.getTime()) / 86_400_000);
}

function whenLabel(c: Concert): string {
  if (c.status === "wishlist") return "Wishlist";
  const d = daysUntil(c.date);
  if (d < 0) return "Happened";
  if (d === 0) return "Tonight";
  if (d === 1) return "Tomorrow";
  if (d < 60) return `In ${d} days`;
  return `In ${Math.round(d / 30)} months`;
}

// Upcoming shows and the wishlist, soonest first, as ticket stubs.
function ComingUp({
  items,
  onMarkAttended,
}: {
  items: Concert[];
  onMarkAttended: (c: Concert) => void | Promise<void>;
}) {
  return (
    <section className="mb-12" aria-label="Coming up">
      <h2 className="eyebrow mb-3 text-muted-foreground">Coming up · tickets in hand</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((c) => {
          const d = new Date(`${c.date}T00:00:00`);
          const past = c.status === "upcoming" && daysUntil(c.date) < 0;
          return (
            <div
              key={c.id}
              className={cn(
                "ticket-notched-x flex overflow-hidden rounded-xl",
                c.status === "wishlist"
                  ? "border-2 border-dashed border-brand/50 bg-brand/5"
                  : "ticket-stock",
              )}
              style={{ "--notch-at": "72px", "--notch": "8px" } as React.CSSProperties}
            >
              <div className="flex w-[72px] flex-none flex-col items-center justify-center gap-0.5 border-r-2 border-dashed border-current/40 py-3">
                <span className="ticket-label opacity-75">
                  {d.toLocaleString("en", { month: "short" })}
                </span>
                <span className="font-display text-2xl font-bold leading-none">{d.getDate()}</span>
                <span className="font-mono text-[10px] opacity-75">{d.getFullYear()}</span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-4 py-3">
                <Link
                  to="/show/$id"
                  params={{ id: c.id }}
                  className="truncate font-display text-base font-semibold hover:underline"
                >
                  {c.artist}
                </Link>
                <span className="truncate text-xs opacity-75">
                  {[venueLabel(c), c.city].filter(Boolean).join(" · ")}
                </span>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="ticket-label font-bold">{whenLabel(c)}</span>
                  {(past || c.status === "upcoming") && (
                    <button
                      type="button"
                      onClick={() => onMarkAttended(c)}
                      className="text-[11px] font-semibold underline-offset-2 opacity-75 hover:underline hover:opacity-100"
                    >
                      {past ? "Mark attended" : "Went already?"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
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

// One show in the diary: date, photo, artist and tour, place, then songs and
// rating. The whole row opens the show; its menu holds the quieter actions.
function DiaryRow({
  concert: c,
  readOnly,
  showYear,
  why,
  friends,
  refreshing,
  onRefresh,
  onDelete,
}: {
  concert: Concert;
  readOnly: boolean;
  showYear: boolean;
  /** What a search matched that the row doesn't print (a song, a note…). */
  why?: string;
  friends: { userId: string; username: string | null; displayName: string }[];
  refreshing: boolean;
  onRefresh: () => void;
  onDelete: () => void;
}) {
  const d = new Date(`${c.date}T00:00:00`);
  const date = d
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      ...(showYear ? { year: "numeric" } : {}),
    })
    .toUpperCase();
  const body = (
    <>
      <span className="hidden items-center self-stretch border-r-2 border-dashed border-foreground/15 pr-3 font-mono text-xs tracking-wide text-muted-foreground md:flex">
        {date}
      </span>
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
          {why ? (
            <span className="font-hand text-[15px] text-foreground/85">{why}</span>
          ) : (
            <>
              <span className="md:hidden">{[date, venueLabel(c)].filter(Boolean).join(" · ")}</span>
              <span className="hidden md:inline">{c.tour ?? ""}</span>
            </>
          )}
          {friends.length > 0 && (
            <span className="ml-1 inline-flex items-center gap-1 align-middle">
              <Users className="h-3 w-3" aria-hidden="true" />
              {friends.map((a) => `@${a.username ?? a.displayName}`).join(", ")}
            </span>
          )}
        </span>
      </span>
      <span className="hidden truncate text-sm text-muted-foreground md:block">
        {c.festival ? (
          <span className="inline-flex items-center gap-1.5">
            <Tent className="h-3.5 w-3.5 flex-none text-brand" aria-hidden="true" />
            <span className="truncate">
              <span className="font-semibold text-foreground/85">{c.festival}</span>
              {" · "}
              {[c.venue, c.city].filter(Boolean).join(" · ")}
            </span>
          </span>
        ) : (
          [c.venue, c.city].filter(Boolean).join(" · ")
        )}
      </span>
      <span className="flex items-center justify-end gap-4 text-[13px] text-muted-foreground">
        <span
          className="hidden min-w-[2.5rem] items-center justify-end gap-1 md:inline-flex"
          title={c.songsSeen ? "Songs in the setlist" : undefined}
        >
          {c.songsSeen ? (
            <>
              <Music className="h-3.5 w-3.5" aria-hidden="true" />
              {c.songsSeen}
            </>
          ) : null}
        </span>
        <span className="flex min-w-[3rem] justify-end">
          <RatingBadge rating={c.rating} />
        </span>
      </span>
    </>
  );
  const grid =
    "grid min-w-0 flex-1 grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 py-3 md:grid-cols-[76px_48px_minmax(0,1fr)_minmax(0,0.8fr)_7rem] md:gap-4";
  return (
    <li className="ticket-torn stub-past group flex items-center gap-1 rounded-r-xl pl-4 pr-2">
      {/* A friend's rows open their ticket too, read-only. */}
      <Link to="/show/$id" params={{ id: c.id }} className={cn(grid, "rounded-lg")}>
        {body}
      </Link>
      {!readOnly && (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Actions for ${c.artist}`}
            className="grid h-8 w-8 flex-none place-items-center rounded-lg text-muted-foreground opacity-60 outline-none transition hover:bg-surface-2 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100"
          >
            <MoreHorizontal className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5">
            <DropdownMenuItem
              onSelect={onRefresh}
              disabled={refreshing}
              className="rounded-lg px-3 py-2"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh setlist
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="rounded-lg px-3 py-2">
              <Link to="/add" search={{ id: c.id }}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={onDelete}
              className="rounded-lg px-3 py-2 text-destructive focus:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}
