import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { BarChart3, Check, MoreHorizontal, Plus, UserPlus, UserX, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EmptyTicket } from "@/components/ticket";
import { CountryFlag } from "@/components/country-flag";
import type { Concert } from "@/lib/concerts";
import { ctaClass } from "@/components/cta";
import { cn, plural } from "@/lib/utils";
import { nameKey } from "@/lib/music-match";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  attendedOnly,
  genreBreakdown,
  rankBy,
  showsByYear,
  uniqueShows,
  useAvatarUrl,
  useConcerts,
  useProfile,
  venueLabel,
} from "@/lib/concerts";
import {
  coAttendanceKey,
  useFriendsConcerts,
  useFriendsCoAttendance,
  useFriendships,
  useRemoveFriend,
  useRespondToRequest,
  useSendFriendRequest,
  type FriendProfile,
} from "@/lib/friends";
import { PageTitle } from "@/components/page-title";
import { RatingBadge } from "@/components/rating-badge";
import { PageSkeleton } from "@/components/page-skeleton";

export const Route = createFileRoute("/_authenticated/friends")({
  head: () => ({
    meta: [
      { title: "Friends · Concertly" },
      {
        name: "description",
        content:
          "Add friends by username on Concertly and compare live music stats: shows, artists, venues and shared nights.",
      },
    ],
  }),
  // ?compare=<id> opens Compare with that friend picked (from a friend's diary).
  // ?with=[ids] is who you picked in Compare and ?together=all keeps the full
  // "Together" list open, so both survive going to a show and coming back.
  validateSearch: (
    s: Record<string, unknown>,
  ): { compare?: string; with?: string[]; together?: "all" } => ({
    compare: typeof s.compare === "string" && s.compare ? s.compare : undefined,
    with: Array.isArray(s.with)
      ? s.with.filter((x): x is string => typeof x === "string" && x.length > 0)
      : undefined,
    together: s.together === "all" ? "all" : undefined,
  }),
  component: FriendsPage,
});

function FriendsPage() {
  const { data: profile } = useProfile();
  const { data: friendData, isLoading: friendsLoading } = useFriendships();
  const { data: myConcerts = [] } = useConcerts();
  const { data: co } = useFriendsCoAttendance();
  const sendReq = useSendFriendRequest();
  const respond = useRespondToRequest();
  const removeFriend = useRemoveFriend();

  const [usernameInput, setUsernameInput] = useState("");
  const nav = useNavigate();
  const { compare, with: withParam, together: togetherParam } = Route.useSearch();
  // null until the person picks: then Compare starts with your most-shared friend.
  const compareIds: string[] | null = withParam ?? (compare ? [compare] : null);
  // Picking replaces the history entry, so Back still leaves the page in one go.
  const setCompareIds = (ids: string[]) =>
    nav({
      from: Route.fullPath,
      to: "/friends",
      search: (prev) => ({ ...prev, compare: undefined, with: ids }),
      replace: true,
      resetScroll: false,
    });
  useEffect(() => {
    if (!compare) return;
    const t = setTimeout(() => {
      document.getElementById("compare")?.scrollIntoView({ behavior: "smooth" });
      // Jump to Compare once only: turn the link into a plain selection, so
      // coming back to this page later keeps your scroll position.
      nav({
        from: Route.fullPath,
        to: "/friends",
        search: (prev) => ({ ...prev, compare: undefined, with: prev.with ?? [compare] }),
        replace: true,
        resetScroll: false,
      });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compare]);
  const showAllTogether = togetherParam === "all";
  const toggleShowAllTogether = () =>
    nav({
      from: Route.fullPath,
      to: "/friends",
      search: (prev) => ({ ...prev, together: showAllTogether ? undefined : "all" }),
      replace: true,
      resetScroll: false,
    });
  const [removeTarget, setRemoveTarget] = useState<{
    friendshipId: string;
    otherUserId: string;
    label: string;
  } | null>(null);

  const friends = friendData?.friends ?? [];
  const incoming = friendData?.incoming ?? [];
  const outgoing = friendData?.outgoing ?? [];
  const profiles = friendData?.profiles ?? {};

  // Shows you logged that at least one friend logged too (same date, venue, city).
  const together = useMemo(() => {
    const byKey = co?.byKey ?? {};
    return attendedOnly(myConcerts)
      .map((c) => ({ concert: c, friends: byKey[coAttendanceKey(c.date, c.venue, c.city)] ?? [] }))
      .filter((t) => t.friends.length > 0)
      .sort((a, b) => b.concert.date.localeCompare(a.concert.date));
  }, [co, myConcerts]);
  const togetherCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of together)
      for (const f of t.friends) m.set(f.userId, (m.get(f.userId) ?? 0) + 1);
    return m;
  }, [together]);

  // Compare defaults to the friend you've shared the most shows with.
  const defaultFriendId =
    [...togetherCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ??
    friends[0]?.otherUserId ??
    null;
  const compareSel = (compareIds ?? (defaultFriendId ? [defaultFriendId] : [])).filter(
    (id) => profiles[id],
  );
  const friendConcertsById = useFriendsConcerts(compareSel);
  const addToCompare = (id: string) =>
    setCompareIds([...compareSel.filter((x) => x !== id), id].slice(-MAX_COMPARE));
  const toggleCompare = (id: string) =>
    compareSel.includes(id) ? setCompareIds(compareSel.filter((x) => x !== id)) : addToCompare(id);

  async function onSend() {
    try {
      const res = await sendReq.mutateAsync(usernameInput);
      setUsernameInput("");
      toast.success(
        res.accepted
          ? `You're now friends with @${res.username}`
          : `Request sent to @${res.username}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send request");
    }
  }

  if (friendsLoading) return <PageSkeleton tiles={0} />;

  const hasUsername = !!profile?.username;
  const shownTogether = showAllTogether ? together : together.slice(0, 8);
  const sortedFriends = [...friends].sort(
    (a, b) => (togetherCount.get(b.otherUserId) ?? 0) - (togetherCount.get(a.otherUserId) ?? 0),
  );

  return (
    <main className="mx-auto max-w-[1180px] px-6 py-10 md:py-14">
      <div className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <PageTitle
          title="Friends"
          description={
            friends.length
              ? `${plural(friends.length, "friend")} · ${plural(together.length, "show")} together`
              : "Add friends by username to see the shows you shared."
          }
        />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSend();
          }}
          className="flex w-full items-stretch gap-2 md:w-auto"
        >
          <div className="flex h-9 min-w-0 flex-1 items-center rounded-lg border border-hairline bg-surface focus-within:border-brand md:w-60 md:flex-none">
            <span className="pl-3 text-sm text-muted-foreground">@</span>
            <input
              value={usernameInput}
              onChange={(e) =>
                setUsernameInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
              }
              placeholder="username"
              aria-label="Friend's username"
              maxLength={20}
              className="h-full min-w-0 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <button
            type="submit"
            disabled={sendReq.isPending || !usernameInput}
            className={ctaClass({ size: "md" }, "shrink-0")}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" /> Add friend
          </button>
        </form>
      </div>

      {!hasUsername && (
        <div className="mb-8 rounded-xl border border-hairline p-4 text-sm">
          You need a username before friends can find you.{" "}
          <Link
            to="/profile"
            className="font-semibold text-brand underline-offset-4 hover:underline"
          >
            Set one in your profile
          </Link>
          .
        </div>
      )}

      {incoming.length > 0 && (
        <section className="mb-10">
          <SectionHead title="Requests" meta={plural(incoming.length, "request")} />
          <ul className="divide-y divide-hairline">
            {incoming.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                <ProfileLabel p={profiles[r.otherUserId]} />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => respond.mutate({ id: r.id, action: "accept" })}
                    className={ctaClass({ size: "sm" })}
                  >
                    <Check className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => respond.mutate({ id: r.id, action: "reject" })}
                    className={ctaClass({ size: "sm", variant: "surface" })}
                  >
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0">
          <SectionHead
            title="Together"
            meta={together.length ? `${plural(together.length, "shared show")}` : undefined}
          />
          {together.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              {friends.length
                ? "No shared shows yet. When a friend logs a show you logged too (same night, same venue), it shows up here."
                : "Once you add friends, the shows you were both at show up here."}
            </p>
          ) : (
            <>
              <ul className="space-y-2">
                {shownTogether.map(({ concert: c, friends: fs }) => {
                  const date = new Date(`${c.date}T00:00:00`)
                    .toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })
                    .toUpperCase();
                  return (
                    <li key={c.id} className="ticket-torn stub-past rounded-r-xl pl-4 pr-3">
                      <Link
                        to="/show/$id"
                        params={{ id: c.id }}
                        className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg py-3 md:grid-cols-[96px_48px_minmax(0,1fr)_auto_auto] md:gap-4"
                      >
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
                            {c.artist.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span className="min-w-0">
                          <span className="block truncate font-display text-base font-semibold md:text-[17px]">
                            {c.artist}
                          </span>
                          <span className="block truncate text-[13px] text-muted-foreground">
                            <span className="md:hidden">{date} · </span>
                            {[venueLabel(c), c.city].filter(Boolean).join(" · ")}
                          </span>
                          <span className="mt-1 flex items-center gap-1.5 md:hidden">
                            <FriendStack friends={fs} />
                          </span>
                        </span>
                        <span className="hidden items-center gap-2 md:flex">
                          <FriendStack friends={fs} />
                          <span className="max-w-[160px] truncate text-[13px] text-muted-foreground">
                            {fs.map((f) => f.displayName.split(" ")[0]).join(", ")}
                          </span>
                        </span>
                        <span className="flex min-w-[3rem] justify-end">
                          <RatingBadge rating={c.rating} />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {together.length > 8 && (
                <button
                  type="button"
                  onClick={toggleShowAllTogether}
                  className="mt-3 text-sm font-semibold text-muted-foreground hover:text-foreground"
                >
                  {showAllTogether ? "Show fewer" : `Show all ${together.length}`}
                </button>
              )}
            </>
          )}
        </section>

        <aside className="space-y-10">
          <section>
            <SectionHead
              title="Your friends"
              meta={friends.length ? String(friends.length) : undefined}
            />
            {friends.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">
                No friends yet. Add one by username above.
              </p>
            ) : (
              <ul className="divide-y divide-hairline">
                {sortedFriends.map((f) => {
                  const p = profiles[f.otherUserId];
                  const n = togetherCount.get(f.otherUserId) ?? 0;
                  return (
                    <li key={f.id} className="flex items-center gap-2 py-2.5">
                      <Link
                        to="/diary"
                        search={{ friendId: f.otherUserId }}
                        className="min-w-0 flex-1"
                        title={`Open ${p?.displayName ?? "friend"}'s diary`}
                      >
                        <ProfileLabel p={p} />
                      </Link>
                      <span className="flex-none font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                        {n ? `${n} together` : ""}
                      </span>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          aria-label={`Actions for ${p?.displayName ?? "friend"}`}
                          className="grid h-8 w-8 flex-none place-items-center rounded-lg text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => {
                              addToCompare(f.otherUserId);
                              document
                                .getElementById("compare")
                                ?.scrollIntoView({ behavior: "smooth", block: "start" });
                            }}
                          >
                            <BarChart3 className="h-4 w-4" /> Compare
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() =>
                              setRemoveTarget({
                                friendshipId: f.id,
                                otherUserId: f.otherUserId,
                                label: p?.username
                                  ? `@${p.username}`
                                  : (p?.displayName ?? "this friend"),
                              })
                            }
                            className="text-destructive focus:text-destructive"
                          >
                            <UserX className="h-4 w-4" /> Remove
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {outgoing.length > 0 && (
            <section>
              <SectionHead title="Sent" meta="pending" />
              <ul className="divide-y divide-hairline">
                {outgoing.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 py-2.5">
                    <ProfileLabel p={profiles[r.otherUserId]} />
                    <button
                      type="button"
                      onClick={() => respond.mutate({ id: r.id, action: "reject" })}
                      className="text-xs font-semibold text-muted-foreground hover:text-foreground"
                    >
                      Cancel
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {profile?.username && (
            <p className="text-sm text-muted-foreground">
              Your username is{" "}
              <span className="font-mono font-semibold text-foreground">@{profile.username}</span>.
              Share it so friends can add you.
            </p>
          )}
        </aside>
      </div>

      {friends.length > 0 && (
        <section id="compare" className="mt-16 scroll-mt-20">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold">Compare</h2>
            <ComparePicker
              friends={sortedFriends.map((f) => ({
                id: f.otherUserId,
                profile: profiles[f.otherUserId],
                together: togetherCount.get(f.otherUserId) ?? 0,
              }))}
              selected={compareSel}
              onToggle={toggleCompare}
              onClear={() => setCompareIds([])}
            />
          </div>
          {compareSel.length === 0 ? (
            <EmptyTicket
              title="Just you for now"
              body={`Pick up to ${MAX_COMPARE} friends above to compare your shows, genres and top artists.`}
            />
          ) : (
            <Comparison
              people={[
                {
                  id: "me",
                  label: profile?.displayName ?? "You",
                  color: PERSON_COLORS[0],
                  concerts: myConcerts,
                },
                ...compareSel.map((id, i) => ({
                  id,
                  label: profiles[id]?.displayName ?? "Friend",
                  color: PERSON_COLORS[(i + 1) % PERSON_COLORS.length],
                  concerts: friendConcertsById[id] ?? [],
                })),
              ]}
            />
          )}
        </section>
      )}

      <ConfirmDialog
        open={!!removeTarget}
        title={`Remove ${removeTarget?.label ?? "friend"}?`}
        description="You'll no longer see each other's shows. You can send a new friend request later."
        confirmLabel="Remove"
        destructive
        loading={removeFriend.isPending}
        onConfirm={async () => {
          if (!removeTarget) return;
          try {
            await removeFriend.mutateAsync(removeTarget.friendshipId);
            setCompareIds(compareSel.filter((id) => id !== removeTarget.otherUserId));
            setRemoveTarget(null);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Couldn't remove friend");
          }
        }}
        onOpenChange={(o) => !o && setRemoveTarget(null)}
      />
    </main>
  );
}

function SectionHead({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-hairline pb-3">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      {meta && (
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          {meta}
        </span>
      )}
    </div>
  );
}

function FriendStack({ friends }: { friends: FriendProfile[] }) {
  return (
    <span className="flex -space-x-1.5">
      {friends.slice(0, 4).map((f) => (
        <FriendAvatar key={f.userId} friend={f} />
      ))}
    </span>
  );
}

function FriendAvatar({ friend }: { friend: FriendProfile }) {
  const url = useAvatarUrl(friend.avatarPath);
  const initials = (friend.displayName || friend.username || "U")
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      title={friend.displayName}
      className="grid h-6 w-6 place-items-center overflow-hidden rounded-full border-2 border-background bg-surface-3 text-[9px] font-bold"
    >
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initials}
    </span>
  );
}

function ProfileLabel({ p }: { p: FriendProfile | undefined }) {
  if (!p) return <span className="text-sm text-muted-foreground">unknown</span>;
  const initials = (p.displayName || p.username || "U")
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="grid h-7 w-7 flex-none place-items-center rounded-full border border-hairline bg-surface text-[11px] font-bold">
        {initials}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{p.displayName}</p>
        {p.username && (
          <p className="truncate font-mono text-[11px] text-muted-foreground">@{p.username}</p>
        )}
      </div>
    </div>
  );
}

// ---------- Comparison ----------

/** At most this many friends side by side: past that, Compare stops being readable. */
const MAX_COMPARE = 3;
const PERSON_COLORS = [
  "var(--brand)",
  "var(--teal)",
  "var(--pink)",
  "oklch(0.74 0.13 290)",
] as const;

type Person = { id: string; label: string; color: string; concerts: Concert[] };

function ComparePicker({
  friends,
  selected,
  onToggle,
  onClear,
}: {
  friends: Array<{ id: string; profile: FriendProfile | undefined; together: number }>;
  selected: string[];
  onToggle: (id: string) => void;
  onClear: () => void;
}) {
  const full = selected.length >= MAX_COMPARE;
  const nameOf = (id: string) => friends.find((f) => f.id === id)?.profile?.displayName ?? "Friend";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 text-[13px] font-semibold">
        <span className="h-2 w-2 rounded-full" style={{ background: PERSON_COLORS[0] }} />
        You
      </span>
      {selected.map((id, i) => (
        <span
          key={id}
          className="inline-flex items-center gap-1.5 rounded-full border border-hairline py-1 pl-3 pr-1.5 text-[13px] font-semibold"
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: PERSON_COLORS[(i + 1) % PERSON_COLORS.length] }}
          />
          {nameOf(id).split(" ")[0]}
          <button
            type="button"
            onClick={() => onToggle(id)}
            aria-label={`Stop comparing with ${nameOf(id)}`}
            className="grid h-5 w-5 place-items-center rounded-full text-muted-foreground hover:bg-surface-3 hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-brand/60 px-3 py-1 text-[13px] font-semibold text-brand hover:bg-brand/10"
          >
            <Plus className="h-3.5 w-3.5" />
            {selected.length ? "Friends" : "Add friends"}
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 p-0">
          <Command>
            {friends.length > 6 && <CommandInput placeholder="Search friends…" />}
            <CommandList>
              <CommandEmpty>No friend by that name.</CommandEmpty>
              <CommandGroup
                heading={full ? `Up to ${MAX_COMPARE} at once` : `Pick up to ${MAX_COMPARE}`}
              >
                {friends.map((f) => {
                  const on = selected.includes(f.id);
                  return (
                    <CommandItem
                      key={f.id}
                      value={`${f.profile?.displayName ?? ""} ${f.profile?.username ?? ""}`}
                      disabled={!on && full}
                      onSelect={() => onToggle(f.id)}
                      className="gap-2"
                    >
                      <span
                        className={cn(
                          "grid h-4 w-4 flex-none place-items-center rounded border",
                          on ? "border-brand bg-brand text-brand-foreground" : "border-hairline",
                        )}
                      >
                        {on && <Check className="h-3 w-3" />}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {f.profile?.displayName ?? "Friend"}
                      </span>
                      {f.together > 0 && (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {plural(f.together, "show")} together
                        </span>
                      )}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="w-full border-t border-hairline px-3 py-2 text-left text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              Clear: just me
            </button>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

const TOTAL_LABELS = ["Shows attended", "Unique artists", "Countries"] as const;

function Comparison({ people }: { people: Person[] }) {
  const stats = people.map((p) => {
    const shows = uniqueShows(p.concerts);
    return {
      ...p,
      shows,
      totals: [
        shows.length,
        new Set(p.concerts.map((c) => c.artist)).size,
        new Set(shows.map((c) => c.country).filter(Boolean)).size,
      ],
      genres: genreBreakdown(shows),
      artists: rankBy(p.concerts, "artist", 5),
      countries: rankBy(shows, "country", 6),
    };
  });

  // A photo per artist, from whoever's diary has one.
  const artistImages = new Map<string, string>();
  for (const p of people)
    for (const c of p.concerts)
      if (c.artistImageUrl && !artistImages.has(nameKey(c.artist)))
        artistImages.set(nameKey(c.artist), c.artistImageUrl);

  // Shows per year, one bar per person.
  const years = [...new Set(stats.flatMap((p) => showsByYear(p.shows).map((r) => r.year)))].sort();
  const yearData = years.map((year) => {
    const row: Record<string, number | string> = { year };
    for (const p of stats)
      row[p.id] = showsByYear(p.shows).find((r) => r.year === year)?.count ?? 0;
    return row;
  });

  // Names in at least two people's top lists.
  const sharedOf = (lists: Array<Array<{ name: string }>>) => {
    const seen = new Map<string, number>();
    for (const l of lists) for (const it of l) seen.set(it.name, (seen.get(it.name) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([name]) => name));
  };
  const sharedArtists = sharedOf(stats.map((p) => p.artists));
  const sharedCountries = sharedOf(stats.map((p) => p.countries));
  const many = people.length > 2;

  return (
    <div className="space-y-6">
      {/* Totals */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {TOTAL_LABELS.map((label, ti) => {
          const values = stats.map((p) => p.totals[ti] ?? 0);
          const max = Math.max(...values, 1);
          const top = Math.max(...values);
          const winner = values.filter((v) => v === top).length === 1 ? top : -1;
          return (
            <div key={label} className="rounded-xl border border-hairline p-4">
              <p className="eyebrow text-muted-foreground">{label}</p>
              <div className="mt-3 space-y-2">
                {stats.map((p, pi) => (
                  <Row
                    key={p.id}
                    label={p.label}
                    value={values[pi] ?? 0}
                    pct={((values[pi] ?? 0) / max) * 100}
                    color={p.color}
                    highlight={values[pi] === winner}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* Shows per year */}
      <section className="rounded-xl border border-hairline p-6">
        <h3 className="font-display text-lg font-semibold">Shows per year</h3>
        {yearData.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No shows logged yet.</p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={yearData} margin={{ top: 12, right: 12, left: -20, bottom: 0 }}>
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
                {stats.map((p) => (
                  <Bar
                    key={p.id}
                    dataKey={p.id}
                    name={p.label}
                    fill={p.color}
                    radius={[4, 4, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
            <Legend people={people} />
          </>
        )}
      </section>

      {/* Genres */}
      <GenreCompare
        people={stats.map((p) => ({ id: p.id, label: p.label, color: p.color, genres: p.genres }))}
      />

      {/* Top artists & countries */}
      <section className={cn("grid grid-cols-1 gap-4", !many && "md:grid-cols-2")}>
        <RankPanel
          title="Top artists"
          images={artistImages}
          sides={stats.map((p) => ({ label: p.label, color: p.color, items: p.artists }))}
          shared={sharedArtists}
        />
        <RankPanel
          title="Top countries"
          flags
          sides={stats.map((p) => ({ label: p.label, color: p.color, items: p.countries }))}
          shared={sharedCountries}
        />
      </section>

      {(sharedArtists.size > 0 || sharedCountries.size > 0) && (
        <p className="text-center text-[11px] text-muted-foreground">
          ✦ Highlighted entries appear in more than one top list
        </p>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  pct,
  color,
  highlight,
}: {
  label: string;
  value: number;
  pct: number;
  color: string;
  highlight?: boolean;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span
          className={
            "truncate " + (highlight ? "font-bold text-foreground" : "text-muted-foreground")
          }
        >
          {label}
          {highlight && " ★"}
        </span>
        <span className="font-mono font-semibold">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

function Legend({ people }: { people: Array<Pick<Person, "id" | "label" | "color">> }) {
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-4 text-[11px]">
      {people.map((p) => (
        <span key={p.id} className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm" style={{ background: p.color }} />
          {p.label.split(" ")[0]}
        </span>
      ))}
    </div>
  );
}

// One list for everyone: each genre once (anyone's top five), with a bar per
// person in their colour, so shared tastes line up instead of repeating.
function GenreCompare({
  people,
}: {
  people: Array<{
    id: string;
    label: string;
    color: string;
    genres: ReturnType<typeof genreBreakdown>;
  }>;
}) {
  const pctOf = people.map((p) => new Map(p.genres.map((g) => [g.name, g.pct])));
  const names = [...new Set(people.flatMap((p) => p.genres.slice(0, 5).map((g) => g.name)))];
  const rows = names
    .map((name) => {
      const pcts = pctOf.map((m) => m.get(name) ?? 0);
      return {
        name,
        pcts,
        sum: pcts.reduce((x, y) => x + y, 0),
        everyone: pcts.every((v) => v > 0),
      };
    })
    // Shared genres first, then by combined share; "Unknown" last.
    .sort(
      (a, b) =>
        Number(a.name === "Unknown") - Number(b.name === "Unknown") ||
        Number(b.everyone) - Number(a.everyone) ||
        b.sum - a.sum,
    );
  const max = Math.max(1, ...rows.flatMap((r) => r.pcts));
  return (
    <section className="rounded-xl border border-hairline p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h3 className="font-display text-sm font-semibold">Genres</h3>
        <div className="[&>div]:mt-0">
          <Legend people={people} />
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">No genres logged.</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="mb-1.5 flex items-center gap-2 text-sm">
                <span className="truncate">{r.name}</span>
                {r.everyone && people.length > 1 && (
                  <span className="ticket-label flex-none rounded border border-dashed border-brand/50 px-1.5 py-0.5 text-[9px] text-brand">
                    Shared
                  </span>
                )}
              </div>
              <div className="space-y-1">
                {people.map((p, i) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2"
                    title={`${p.label}: ${r.pcts[i]}%`}
                  >
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(r.pcts[i] / max) * 100}%`, background: p.color }}
                      />
                    </div>
                    <span className="w-9 flex-none text-right font-mono text-[11px] text-muted-foreground">
                      {r.pcts[i] ? `${r.pcts[i]}%` : "–"}
                    </span>
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RankPanel({
  title,
  sides,
  shared,
  flags,
  images,
}: {
  title: string;
  sides: Array<{ label: string; color: string; items: { name: string; count: number }[] }>;
  shared: Set<string>;
  /** Show each name's flag in place of its rank. */
  flags?: boolean;
  /** nameKey(name) -> photo, shown next to the rank. */
  images?: Map<string, string>;
}) {
  // With three or more people most names are shared: a mark reads better than a wash of colour.
  const subtle = sides.length > 2;
  return (
    <div className="rounded-xl border border-hairline p-5">
      <h3 className="font-display text-sm font-semibold">{title}</h3>
      <div
        className={cn(
          "mt-3 grid grid-cols-2 gap-4",
          sides.length === 3 && "md:grid-cols-3",
          sides.length === 4 && "md:grid-cols-4",
        )}
      >
        {sides.map((side, idx) => (
          <div key={idx} className="min-w-0">
            <p className="mb-2 flex items-center gap-1.5 eyebrow text-muted-foreground">
              <span
                className="h-1.5 w-1.5 flex-none rounded-full"
                style={{ background: side.color }}
              />
              <span className="truncate">{side.label}</span>
            </p>
            {side.items.length === 0 ? (
              <p className="text-xs text-muted-foreground">-</p>
            ) : (
              <ol className="space-y-1.5">
                {side.items.map((it, i) => {
                  const isShared = shared.has(it.name);
                  return (
                    <li
                      key={it.name}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-xl px-2 py-1 text-xs",
                        isShared && subtle && "font-semibold",
                        isShared && !subtle && "ring-1 ring-inset ring-hairline",
                      )}
                      style={
                        isShared && !subtle
                          ? {
                              background: `linear-gradient(90deg, color-mix(in oklab, ${side.color} 22%, transparent), transparent)`,
                            }
                          : undefined
                      }
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {flags ? (
                          <CountryFlag name={it.name} rank={i + 1} className="w-6 text-xl" />
                        ) : images ? (
                          // The photo stands in for the rank, with the number on its corner.
                          <span className="relative flex-none">
                            <span className="grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-surface-2 text-[10px] font-semibold text-muted-foreground">
                              {images.get(nameKey(it.name)) ? (
                                <img
                                  src={images.get(nameKey(it.name))}
                                  alt=""
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                initials(it.name)
                              )}
                            </span>
                            <span className="absolute -left-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-background px-1 font-mono text-[9px] font-bold text-muted-foreground ring-1 ring-hairline">
                              {i + 1}
                            </span>
                          </span>
                        ) : (
                          <span className="w-4 flex-none text-[11px] font-bold text-muted-foreground">
                            {i + 1}
                          </span>
                        )}
                        <span className={cn(images ? "line-clamp-2 leading-tight" : "truncate")}>
                          {it.name}
                          {isShared && <span style={{ color: side.color }}> ✦</span>}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {it.count}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
