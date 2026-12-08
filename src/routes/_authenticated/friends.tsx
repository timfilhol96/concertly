import { Link, createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { BarChart3, Check, MoreHorizontal, UserPlus, UserX } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ctaClass } from "@/components/cta";
import { cn, plural } from "@/lib/utils";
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
} from "@/lib/concerts";
import {
  coAttendanceKey,
  useFriendConcerts,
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
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [showAllTogether, setShowAllTogether] = useState(false);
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
  const compareId = selectedFriendId ?? defaultFriendId;
  const selectedFriend = compareId ? profiles[compareId] : null;
  const { data: friendConcerts = [] } = useFriendConcerts(compareId);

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
                            {[c.venue, c.city].filter(Boolean).join(" · ")}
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
                  onClick={() => setShowAllTogether((v) => !v)}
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
                        to="/friend/$id"
                        params={{ id: f.otherUserId }}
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
                          <DropdownMenuItem onSelect={() => setSelectedFriendId(f.otherUserId)}>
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

      {selectedFriend && (
        <section className="mt-16">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold">Compare</h2>
            {friends.length > 1 && (
              <div className="-mx-6 overflow-x-auto px-6 md:mx-0 md:px-0">
                <div className="inline-flex rounded-lg border border-hairline p-0.5 text-[13px] font-semibold">
                  {sortedFriends.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFriendId(f.otherUserId)}
                      className={cn(
                        "whitespace-nowrap rounded-md px-3 py-1.5 transition-colors",
                        compareId === f.otherUserId
                          ? "bg-surface-3 text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {profiles[f.otherUserId]?.displayName.split(" ")[0] ?? "Friend"}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <Comparison
            meName={profile?.displayName ?? "You"}
            friend={selectedFriend}
            myConcerts={myConcerts}
            friendConcerts={friendConcerts}
          />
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
            if (selectedFriendId === removeTarget.otherUserId) setSelectedFriendId(null);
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

function Comparison({
  meName,
  friend,
  myConcerts,
  friendConcerts,
}: {
  meName: string;
  friend: FriendProfile;
  myConcerts: import("@/lib/concerts").Concert[];
  friendConcerts: import("@/lib/concerts").Concert[];
}) {
  const mine = useMemo(() => uniqueShows(myConcerts), [myConcerts]);
  const theirs = useMemo(() => uniqueShows(friendConcerts), [friendConcerts]);

  const meLabel = meName;
  const friendLabel = friend.displayName;

  // Totals
  const totals = [
    { label: "Shows attended", me: mine.length, them: theirs.length },
    {
      label: "Unique artists",
      me: new Set(myConcerts.map((c) => c.artist)).size,
      them: new Set(friendConcerts.map((c) => c.artist)).size,
    },
    {
      label: "Countries",
      me: new Set(mine.map((c) => c.country).filter(Boolean)).size,
      them: new Set(theirs.map((c) => c.country).filter(Boolean)).size,
    },
  ];

  // Shows per year, overlaid
  const yearData = useMemo(() => {
    const a = new Map(showsByYear(mine).map((r) => [r.year, r.count]));
    const b = new Map(showsByYear(theirs).map((r) => [r.year, r.count]));
    const allYears = [...new Set([...a.keys(), ...b.keys()])].sort();
    return allYears.map((y) => ({ year: y, me: a.get(y) ?? 0, them: b.get(y) ?? 0 }));
  }, [mine, theirs]);

  // Genres
  const myGenres = useMemo(() => genreBreakdown(mine).slice(0, 6), [mine]);
  const theirGenres = useMemo(() => genreBreakdown(theirs).slice(0, 6), [theirs]);

  // Top artists & countries with overlap
  const myArtists = useMemo(() => rankBy(myConcerts, "artist", 8), [myConcerts]);
  const theirArtists = useMemo(() => rankBy(friendConcerts, "artist", 8), [friendConcerts]);
  const sharedArtists = useMemo(() => {
    const s = new Set(theirArtists.map((a) => a.name));
    return new Set(myArtists.filter((a) => s.has(a.name)).map((a) => a.name));
  }, [myArtists, theirArtists]);

  const myCountries = useMemo(() => rankBy(mine, "country", 6), [mine]);
  const theirCountries = useMemo(() => rankBy(theirs, "country", 6), [theirs]);
  const sharedCountries = useMemo(() => {
    const s = new Set(theirCountries.map((c) => c.name));
    return new Set(myCountries.filter((c) => s.has(c.name)).map((c) => c.name));
  }, [myCountries, theirCountries]);

  return (
    <div className="space-y-6">
      {/* Totals */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {totals.map((t) => {
          const max = Math.max(t.me, t.them, 1);
          const meWins = t.me > t.them;
          const themWins = t.them > t.me;
          return (
            <div key={t.label} className="rounded-xl border border-hairline p-4">
              <p className="eyebrow text-muted-foreground">{t.label}</p>
              <div className="mt-3 space-y-2">
                <Row
                  label={meLabel}
                  value={t.me}
                  pct={(t.me / max) * 100}
                  color="bg-brand"
                  highlight={meWins}
                />
                <Row
                  label={friendLabel}
                  value={t.them}
                  pct={(t.them / max) * 100}
                  color="bg-teal"
                  highlight={themWins}
                />
              </div>
            </div>
          );
        })}
      </section>

      {/* Shows per year overlay */}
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
                <Bar dataKey="me" name={meLabel} fill="var(--brand)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="them" name={friendLabel} fill="var(--teal)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <Legend />
          </>
        )}
      </section>

      {/* Genres */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <GenrePanel title={meLabel} accent="bg-brand" items={myGenres} />
        <GenrePanel title={friendLabel} accent="bg-teal" items={theirGenres} />
      </section>

      {/* Top artists & countries */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <RankPanel
          title="Top artists"
          a={{ label: meLabel, items: myArtists, color: "from-brand" }}
          b={{ label: friendLabel, items: theirArtists, color: "from-teal" }}
          shared={sharedArtists}
        />
        <RankPanel
          title="Top countries"
          a={{ label: meLabel, items: myCountries, color: "from-brand" }}
          b={{ label: friendLabel, items: theirCountries, color: "from-teal" }}
          shared={sharedCountries}
        />
      </section>

      {sharedArtists.size > 0 && (
        <p className="text-center text-[11px] text-muted-foreground">
          ✦ Highlighted entries appear in both top lists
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
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="mt-3 flex justify-center gap-4 text-[11px]">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-3 rounded-sm bg-brand" /> You
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-3 rounded-sm bg-teal" /> Friend
      </span>
    </div>
  );
}

function GenrePanel({
  title,
  accent,
  items,
}: {
  title: string;
  accent: string;
  items: ReturnType<typeof genreBreakdown>;
}) {
  const max = items[0]?.count ?? 1;
  return (
    <div className="rounded-xl border border-hairline p-5">
      <h3 className="font-display text-sm font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">No genres logged.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((g) => (
            <li key={g.name}>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="truncate">{g.name}</span>
                <span className="font-mono text-muted-foreground">{g.pct}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div
                  className={`h-full rounded-full ${accent}`}
                  style={{ width: `${(g.count / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RankPanel({
  title,
  a,
  b,
  shared,
}: {
  title: string;
  a: { label: string; items: { name: string; count: number }[]; color: string };
  b: { label: string; items: { name: string; count: number }[]; color: string };
  shared: Set<string>;
}) {
  return (
    <div className="rounded-xl border border-hairline p-5">
      <h3 className="font-display text-sm font-semibold">{title}</h3>
      <div className="mt-3 grid grid-cols-2 gap-4">
        {[a, b].map((side, idx) => (
          <div key={idx}>
            <p className="mb-2 eyebrow text-muted-foreground">{side.label}</p>
            {side.items.length === 0 ? (
              <p className="text-xs text-muted-foreground">-</p>
            ) : (
              <ol className="space-y-1.5">
                {side.items.map((it, i) => {
                  const isShared = shared.has(it.name);
                  return (
                    <li
                      key={it.name}
                      className={
                        "flex items-center justify-between gap-2 rounded-xl px-2 py-1 text-xs " +
                        (isShared
                          ? "bg-gradient-to-r " +
                            side.color +
                            "/20 to-transparent ring-1 ring-inset ring-hairline"
                          : "")
                      }
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-4 text-[11px] font-bold text-muted-foreground">
                          {i + 1}
                        </span>
                        <span className="truncate">
                          {it.name}
                          {isShared && " ✦"}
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
