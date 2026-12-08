import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ImagePlus,
  ListMusic,
  Music,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAvatarUrl, useConcertDetail, useConcerts, useDeleteConcert } from "@/lib/concerts";
import { nameKey, samePlace } from "@/lib/music-match";
import { useFriendsAtShow, type FriendProfile } from "@/lib/friends";
import {
  createSpotifyPlaylist,
  getSpotifyStatus,
  matchSetlistOnSpotify,
  searchSpotifyTracks,
  type SpotifyTrackSummary,
} from "@/lib/spotify.functions";
import {
  useConcertMedia,
  useDeleteConcertMedia,
  useSignedMediaUrl,
  useUploadConcertMedia,
  type ConcertMediaItem,
} from "@/lib/concert-media";
import { ctaClass } from "@/components/cta";
import { cn } from "@/lib/utils";
import { IconTip } from "@/components/icon-tip";
import { SpotifyAccessNote } from "@/components/spotify-access-note";
import { SPOTIFY_ACCESS_EMAIL } from "@/lib/site";
import { RatingBadge } from "@/components/rating-badge";
import { countryName, flagEmoji, useArtistOrigins } from "@/lib/artist-origin";
import { Barcode, Perforation, ticketSerial } from "@/components/ticket";

export const Route = createFileRoute("/_authenticated/show/$id")({
  head: () => ({
    meta: [
      { title: "Show · Concertly" },
      {
        name: "description",
        content:
          "Concert details on Concertly: setlist, openers, venue, rating, photos and friends who were at the same show.",
      },
    ],
  }),
  component: ShowDetail,
});

function ShowDetail() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const { data: concerts, isLoading } = useConcerts();
  const del = useDeleteConcert();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const concert = concerts?.find((c) => c.id === id);
  // Setlists aren't in the list query; load this show's full row for them.
  const { data: detail, isLoading: detailLoading } = useConcertDetail(id);
  const setlist = detail?.setlist ?? [];
  const openerSetlists = detail?.openerSetlists ?? [];
  const { originOf } = useArtistOrigins(
    concert ? [concert.artist] : [],
    concert?.genre ? { [concert.artist]: concert.genre } : undefined,
  );
  const origin = concert ? originOf(concert.artist) : null;

  // Merge stored openers with any same-date/same-venue concerts logged as a
  // support act for this artist (these are stored as their own row, so the
  // headliner row's `openers` column doesn't know about them).
  const mergedOpeners = (() => {
    if (!concert) return [] as string[];
    const stored = concert.openers ?? [];
    const supportNote = `support act for ${concert.artist.toLowerCase()}`;
    const implicit = (concerts ?? [])
      .filter(
        (c) =>
          c.id !== concert.id &&
          c.date === concert.date &&
          samePlace(c.venue, concert.venue) &&
          (c.notes ?? "").trim().toLowerCase().startsWith(supportNote),
      )
      .map((c) => c.artist);
    const seen = new Set<string>();
    return [...stored, ...implicit].filter((name) => {
      const k = name.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  })();

  if (isLoading) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-20">
        <div className="h-12 w-72 animate-pulse rounded-xl bg-surface-2" />
      </main>
    );
  }

  if (!concert) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold">Show not found</h1>
        <p className="mt-2 text-muted-foreground">It may have been deleted.</p>
        <Link to="/diary" className={ctaClass({}, "mt-6")}>
          Back to your diary
        </Link>
      </main>
    );
  }

  const d = new Date(`${concert.date}T00:00:00`);

  async function handleDelete() {
    if (!concert) return;
    try {
      await del.mutateAsync(concert.id);
      setConfirmDelete(false);
      toast.success("Show deleted");
      nav({ to: "/diary" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete");
    }
  }

  const sameArtist = (concerts ?? []).filter((c) => nameKey(c.artist) === nameKey(concert.artist));
  const attendedBefore = sameArtist.filter(
    (c) => (c.status ?? "attended") === "attended" && c.date <= concert.date,
  ).length;
  const otherTimes = sameArtist
    .filter((c) => c.id !== concert.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const isAttended = (concert.status ?? "attended") === "attended";
  const dateLabel = d
    .toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    .replace(/,/g, "")
    .toUpperCase();
  const place = [concert.venue, concert.city].filter(Boolean).join(", ");
  // Openers with a setlist get their own block under the main setlist.
  const openersWithSetlist = new Set(openerSetlists.map((o) => o.artist.toLowerCase()));
  const bareOpeners = mergedOpeners.filter((o) => !openersWithSetlist.has(o.toLowerCase()));

  return (
    <main className="mx-auto max-w-[1080px] px-6 py-8 md:py-12">
      <Link
        to="/diary"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Diary
      </Link>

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
                Admit one ·{" "}
                {isAttended ? "Attended" : concert.status === "upcoming" ? "Upcoming" : "Wishlist"}
              </p>
              <p className="ticket-label">№ {ticketSerial(concert.id)}</p>
            </div>
            <p className="mt-5 font-mono text-xs tracking-[0.12em]">{dateLabel}</p>
            <h1 className="mt-2 break-words font-display text-4xl font-bold leading-[0.95] tracking-tight md:text-6xl">
              {concert.artist}
            </h1>
            <p className="mt-3 text-base font-medium opacity-80 md:text-lg">
              {[concert.tour, place].filter(Boolean).join(" · ")}
            </p>

            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t-2 border-current/80 pt-4 sm:grid-cols-3 lg:grid-cols-5">
              <Fact
                label="Rating"
                value={
                  isAttended ? (
                    <span className="inline-flex items-center gap-2">
                      <RatingBadge rating={concert.rating} size="lg" />
                      <span className="text-sm font-normal opacity-70">/ 10</span>
                    </span>
                  ) : (
                    "–"
                  )
                }
              />
              <Fact label="Genre" value={concert.genre ?? "–"} />
              <Fact
                label="Artist from"
                value={
                  origin ? (
                    <span title={countryName(origin)}>
                      <span aria-hidden="true">{flagEmoji(origin)}</span>{" "}
                      {countryName(origin, true)}
                    </span>
                  ) : (
                    "–"
                  )
                }
              />
              <Fact
                label="Price"
                value={concert.ticketPrice != null ? formatPrice(concert.ticketPrice) : "–"}
              />
              <Fact
                label="Seen them"
                value={
                  isAttended && attendedBefore > 0
                    ? attendedBefore === 1
                      ? "First time"
                      : `${ordinal(attendedBefore)} time`
                    : "–"
                }
              />
            </dl>
          </div>

          <Perforation className="mx-5 md:hidden" />
          <Perforation vertical className="my-5 hidden md:block" />

          <div className="flex items-center gap-4 px-6 py-5 md:w-60 md:flex-none md:flex-col md:justify-between md:px-7 md:py-8">
            {concert.artistImageUrl ? (
              <img
                src={concert.artistImageUrl}
                alt={concert.artist}
                className="aspect-square w-16 flex-none rounded-xl object-cover ring-2 ring-current/80 md:w-full"
              />
            ) : (
              <div
                aria-hidden="true"
                className="grid aspect-square w-16 flex-none place-items-center rounded-xl border-2 border-current/80 font-display text-xl font-bold md:w-full md:text-5xl"
              >
                {concert.artist
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase())
                  .join("")}
              </div>
            )}
            <Barcode className="h-10 min-w-0 flex-1 md:h-12 md:w-full md:flex-none" />
            <p className="ticket-label flex-none md:text-center">
              {d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
              <br className="hidden md:block" />
              <span className="md:hidden"> </span>
              {d.getFullYear()}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Link to="/add" search={{ id: concert.id }} className={ctaClass({ variant: "surface" })}>
            <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="More actions"
              className="grid h-9 w-9 place-items-center rounded-lg border border-hairline text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <MoreHorizontal className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => setConfirmDelete(true)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="h-4 w-4" /> Delete show
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article className="space-y-12">
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="font-display text-2xl font-semibold">Setlist</h2>
                {setlist.length ? (
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                    {setlist.length} songs · from setlist.fm
                  </span>
                ) : null}
              </div>
              {setlist.length && !detailLoading ? (
                <SpotifyPlaylistButton
                  concertId={concert.id}
                  artist={concert.artist}
                  defaultName={`${concert.artist} - ${concert.country || concert.city} - ${d.getFullYear()}`}
                />
              ) : null}
            </div>
            {detailLoading ? (
              <div className="mt-3 space-y-2" aria-label="Loading setlist">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="h-8 animate-pulse rounded-lg bg-surface-2" />
                ))}
              </div>
            ) : setlist.length ? (
              <div className="paper mt-8 -rotate-[0.6deg] rounded-sm px-7 pb-8 pt-9 md:px-10">
                <p className="font-marker text-2xl uppercase leading-none">{concert.artist}</p>
                <p className="font-hand mt-1 text-lg opacity-70">
                  {[concert.city, d.getFullYear()].filter(Boolean).join(" · ")}
                </p>
                <ol className="mt-5 md:columns-2 md:gap-10">
                  {setlist.map((song, i) => (
                    <li
                      key={`${song}-${i}`}
                      className="font-marker flex break-inside-avoid items-baseline gap-3 py-1 text-[19px] leading-snug"
                      style={{ transform: `rotate(${((i * 37) % 7) / 10 - 0.3}deg)` }}
                    >
                      <span className="w-7 flex-none text-right text-base opacity-50">
                        {i + 1}.
                      </span>
                      <span className="min-w-0 break-words">{song}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                {isAttended
                  ? "No setlist for this show yet. Refresh it from the diary once setlist.fm has it."
                  : "The setlist appears here once the show has happened and setlist.fm has it."}
              </p>
            )}

            {openerSetlists.length ? (
              <div className="mt-6 space-y-2">
                {openerSetlists.map((o, oi) => (
                  <details key={"opener-" + oi} className="group rounded-xl border border-hairline">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                      <span className="text-sm">
                        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                          Opener ·{" "}
                        </span>
                        <span className="font-semibold">{o.artist}</span>
                      </span>
                      <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                        {o.songs.length} songs
                        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
                      </span>
                    </summary>
                    <ol className="border-t border-hairline px-4 pb-2 md:columns-2 md:gap-10">
                      {o.songs.map((song, i) => (
                        <li
                          key={`${o.artist}-${i}`}
                          className="flex break-inside-avoid items-baseline gap-4 border-b border-hairline py-2 last:border-0"
                        >
                          <span className="w-6 flex-none font-mono text-[11px] text-muted-foreground">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span className="min-w-0 truncate text-sm">{song}</span>
                        </li>
                      ))}
                    </ol>
                  </details>
                ))}
              </div>
            ) : null}
          </section>

          {concert.notes && (
            <section>
              <Eyebrow>Your notes</Eyebrow>
              <div className="paper paper-ruled mt-6 max-w-prose rotate-[0.5deg] rounded-sm py-[1.1rem] pl-14 pr-6">
                <p className="font-hand whitespace-pre-wrap text-2xl leading-[2rem]">
                  {concert.notes}
                </p>
              </div>
            </section>
          )}

          <MediaSection concertId={concert.id} />
        </article>

        <aside className="space-y-10">
          <FriendsAtShow date={concert.date} venue={concert.venue} city={concert.city} />

          {bareOpeners.length ? (
            <section>
              <Eyebrow>Openers</Eyebrow>
              <ul className="mt-3 divide-y divide-hairline border-y border-hairline">
                {bareOpeners.map((o) => (
                  <li key={o} className="py-2.5 text-sm font-semibold">
                    {o}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {otherTimes.length ? (
            <section>
              <Eyebrow>Other times</Eyebrow>
              <ul className="mt-3 divide-y divide-hairline border-y border-hairline">
                {otherTimes.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <Link
                      to="/show/$id"
                      params={{ id: c.id }}
                      className="flex items-baseline justify-between gap-3 py-2.5 text-sm hover:text-brand"
                    >
                      <span className="min-w-0 truncate">
                        {[c.venue, c.city].filter(Boolean).join(", ")}
                      </span>
                      <span className="flex-none font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                        {new Date(`${c.date}T00:00:00`)
                          .toLocaleDateString("en-GB", { month: "short", year: "numeric" })
                          .toUpperCase()}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete "${concert.artist}"?`}
        description="This removes the show from your diary. It cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={del.isPending}
        onConfirm={handleDelete}
        onOpenChange={setConfirmDelete}
      />
    </main>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
      {children}
    </h2>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="ticket-label opacity-75">{label}</dt>
      <dd className="mt-1 truncate font-display text-lg font-semibold">{value}</dd>
    </div>
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function formatPrice(n: number): string {
  return "$" + (Number.isInteger(n) ? String(n) : n.toFixed(2));
}

function FriendsAtShow({ date, venue, city }: { date: string; venue: string; city: string }) {
  const { data: friends = [], isLoading } = useFriendsAtShow({ date, venue, city });
  if (isLoading || friends.length === 0) return null;
  return (
    <section>
      <Eyebrow>With you</Eyebrow>
      <ul className="mt-3 space-y-1">
        {friends.map((f) => (
          <FriendRow key={f.userId} friend={f} />
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-muted-foreground">
        {friends.length === 1 ? "Logged this show too" : "All logged this show too"}
      </p>
    </section>
  );
}

function FriendRow({ friend }: { friend: FriendProfile }) {
  const url = useAvatarUrl(friend.avatarPath);
  const initials = (friend.displayName || friend.username || "U")
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <li>
      <Link
        to="/diary"
        search={{ friendId: friend.userId }}
        className="flex items-center gap-2.5 rounded-xl -mx-1 px-1 py-1 hover:bg-surface-2"
      >
        <div className="grid h-8 w-8 flex-none place-items-center overflow-hidden rounded-full border border-hairline bg-surface-2 text-[11px] font-bold">
          {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initials}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{friend.displayName}</p>
          {friend.username && (
            <p className="truncate font-mono text-[11px] text-muted-foreground">
              @{friend.username}
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}

type PlaylistRow = { song: string; track: SpotifyTrackSummary | null; skip: boolean };

function SpotifyPlaylistButton({
  concertId,
  defaultName,
  artist,
}: {
  concertId: string;
  defaultName: string;
  artist: string;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const [rows, setRows] = useState<PlaylistRow[] | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [fixing, setFixing] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const { data: status } = useQuery({
    queryKey: ["spotify-status"],
    queryFn: () => getSpotifyStatus(),
  });

  async function startMatching() {
    setRows(null);
    setMatchError(null);
    setFixing(null);
    try {
      const res = await matchSetlistOnSpotify({ data: { concertId } });
      setRows(res.matches.map((m) => ({ ...m, skip: false })));
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : "Couldn't search Spotify");
    }
  }

  function updateRow(i: number, patch: Partial<PlaylistRow>) {
    setRows((prev) => prev && prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  const included = rows?.filter((r) => !r.skip) ?? [];
  const unresolved = included.filter((r) => !r.track).length;
  const uris = included.flatMap((r) => (r.track ? [r.track.uri] : []));
  const canCreate = !!rows && unresolved === 0 && uris.length > 0 && !!name.trim();

  async function onCreate() {
    if (!canCreate) return;
    setCreating(true);
    try {
      const res = await createSpotifyPlaylist({ data: { concertId, name: name.trim(), uris } });
      const toastOptions = res.playlistUrl
        ? {
            action: {
              label: "Open",
              onClick: () => window.open(res.playlistUrl!, "_blank", "noopener"),
            },
          }
        : undefined;
      if (res.warning) toast.warning(res.warning, toastOptions);
      else toast.success(`Playlist created with ${res.added} tracks`, toastOptions);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't create playlist", {
        description: `If your Spotify account isn't on Concertly's approved list yet, email ${SPOTIFY_ACCESS_EMAIL} to be added.`,
      });
    } finally {
      setCreating(false);
    }
  }

  if (!status?.connected) {
    return (
      <Link
        to="/profile"
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-hairline px-4 text-sm font-semibold text-muted-foreground hover:bg-surface-2"
        title="Connect Spotify on your profile first"
      >
        <ListMusic className="h-3.5 w-3.5" /> Add playlist to Spotify
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          // Reopening keeps the earlier matches and the user's edits; only
          // match again when there is nothing to show or the last run failed.
          if (rows === null || matchError) {
            setName(defaultName);
            void startMatching();
          }
        }}
        className="inline-flex h-9 items-center gap-2 rounded-lg bg-spotify px-4 text-sm font-semibold text-black hover:opacity-90"
      >
        <ListMusic className="h-4 w-4" /> Add playlist to Spotify
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
          onClick={() => !creating && setOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-3xl border border-hairline bg-card p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-xl font-semibold">Create Spotify playlist</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Check each song's match before the private playlist is created.
            </p>
            <label className="mt-5 block text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              Playlist name
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              className="mt-2 w-full rounded-xl border border-hairline bg-surface px-4 py-3 text-sm outline-none focus:border-brand"
            />

            <div className="mt-5 flex items-baseline justify-between gap-3">
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                Tracks
              </p>
              {rows && (
                <p className="text-[11px] text-muted-foreground">
                  {rows.filter((r) => r.track && !r.skip).length} of {rows.length} matched
                </p>
              )}
            </div>
            <div className="mt-2 min-h-0 flex-1 overflow-y-auto rounded-xl border border-hairline">
              {matchError ? (
                <div className="space-y-3 p-4 text-sm">
                  <p className="text-destructive">{matchError}</p>
                  <SpotifyAccessNote />
                  <button
                    type="button"
                    onClick={() => void startMatching()}
                    className="rounded-lg border border-hairline px-3 py-1.5 text-xs font-semibold hover:bg-surface-2"
                  >
                    Try again
                  </button>
                </div>
              ) : !rows ? (
                <div className="space-y-2 p-3" aria-label="Finding songs on Spotify">
                  <p className="px-1 text-xs text-muted-foreground">
                    Finding each song on Spotify…
                  </p>
                  {Array.from({ length: 5 }, (_, i) => (
                    <div key={i} className="h-10 animate-pulse rounded-lg bg-surface-2" />
                  ))}
                </div>
              ) : (
                <ol className="divide-y divide-hairline">
                  {rows.map((row, i) => (
                    <PlaylistTrackRow
                      key={i}
                      index={i}
                      row={row}
                      artist={artist}
                      fixing={fixing === i}
                      onFix={() => setFixing(fixing === i ? null : i)}
                      onPick={(track) => {
                        updateRow(i, { track, skip: false });
                        setFixing(null);
                      }}
                      onToggleSkip={() => updateRow(i, { skip: !row.skip })}
                    />
                  ))}
                </ol>
              )}
            </div>

            {unresolved > 0 && (
              <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none text-pink" />
                {unresolved === 1 ? "1 song isn't" : `${unresolved} songs aren't`} matched yet. Find
                {unresolved === 1 ? " it" : " them"} on Spotify or skip to continue.
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={creating}
                className="rounded-lg border border-hairline px-4 py-2 text-xs font-semibold hover:bg-surface-2 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onCreate}
                disabled={creating || !canCreate}
                className="rounded-lg bg-spotify px-4 py-2 text-xs font-bold text-black hover:opacity-90 disabled:opacity-60"
              >
                {creating
                  ? "Creating…"
                  : `Create playlist${uris.length ? ` (${uris.length})` : ""}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function PlaylistTrackRow({
  index,
  row,
  artist,
  fixing,
  onFix,
  onPick,
  onToggleSkip,
}: {
  index: number;
  row: PlaylistRow;
  artist: string;
  fixing: boolean;
  onFix: () => void;
  onPick: (track: SpotifyTrackSummary) => void;
  onToggleSkip: () => void;
}) {
  const { song, track, skip } = row;
  return (
    <li className={`px-3 py-2.5 ${skip ? "opacity-50" : ""}`}>
      <div className="flex items-center gap-3">
        <span className="w-5 flex-none text-right font-mono text-[11px] text-muted-foreground">
          {index + 1}
        </span>
        <div className="grid h-9 w-9 flex-none place-items-center overflow-hidden rounded-md bg-surface-2">
          {track?.image ? (
            <img src={track.image} alt="" className="h-full w-full object-cover" />
          ) : (
            <Music className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{song}</p>
          {track ? (
            <p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
              <Check className="h-3 w-3 flex-none text-spotify" />
              <span className="truncate">
                {track.name} · {track.artists}
              </span>
            </p>
          ) : (
            <p className="text-[11px] font-semibold text-pink">
              {skip ? "Skipped" : "Not found on Spotify"}
            </p>
          )}
        </div>
        <div className="flex flex-none gap-1">
          <IconTip label={track ? "Change match" : "Find on Spotify"}>
            <button
              type="button"
              onClick={onFix}
              aria-label={track ? "Change match" : "Find on Spotify"}
              className={`grid h-8 w-8 place-items-center rounded-full border border-hairline hover:bg-surface-2 ${
                fixing ? "bg-surface-2" : ""
              }`}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </IconTip>
          <IconTip label={skip ? "Include song" : "Skip song"}>
            <button
              type="button"
              onClick={onToggleSkip}
              aria-label={skip ? "Include song" : "Skip song"}
              className="grid h-8 w-8 place-items-center rounded-full border border-hairline hover:bg-surface-2"
            >
              {skip ? <Plus className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
            </button>
          </IconTip>
        </div>
      </div>
      {fixing && <TrackSearch initialQuery={`${song} ${artist}`} onPick={onPick} />}
    </li>
  );
}

function TrackSearch({
  initialQuery,
  onPick,
}: {
  initialQuery: string;
  onPick: (track: SpotifyTrackSummary) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [submitted, setSubmitted] = useState(initialQuery);
  const {
    data: results,
    isFetching,
    error,
  } = useQuery({
    queryKey: ["spotify-track-search", submitted],
    queryFn: () => searchSpotifyTracks({ data: { query: submitted } }),
    enabled: submitted.trim().length > 0,
    staleTime: 60_000,
  });

  return (
    <div className="mt-2 ml-8 space-y-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSubmitted(query.trim());
        }}
        className="flex gap-2"
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
          className="min-w-0 flex-1 rounded-lg border border-hairline bg-surface px-3 py-2 text-xs outline-none focus:border-brand"
          placeholder="Song and artist"
        />
        <button
          type="submit"
          className="rounded-lg border border-hairline px-3 py-1.5 text-xs font-semibold hover:bg-surface-2"
        >
          Search
        </button>
      </form>
      {isFetching ? (
        <p className="text-[11px] text-muted-foreground">Searching…</p>
      ) : error ? (
        <p className="text-[11px] text-destructive">
          {error instanceof Error ? error.message : "Search failed. Try again."}
        </p>
      ) : results && results.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">No results. Try a different spelling.</p>
      ) : (
        <ul className="space-y-1">
          {results?.map((t) => (
            <li key={t.uri}>
              <button
                type="button"
                onClick={() => onPick(t)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2"
              >
                <div className="h-7 w-7 flex-none overflow-hidden rounded bg-surface-2">
                  {t.image && <img src={t.image} alt="" className="h-full w-full object-cover" />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{t.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {t.artists}
                    {t.album ? ` · ${t.album}` : ""}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MediaSection({ concertId }: { concertId: string }) {
  const { data: media = [], isLoading } = useConcertMedia(concertId);
  const upload = useUploadConcertMedia(concertId);
  const inputRef = useRef<HTMLInputElement>(null);
  const [lightbox, setLightbox] = useState<ConcertMediaItem | null>(null);

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const arr = Array.from(files);
    const tooBig = arr.find((f) => f.size > 50 * 1024 * 1024);
    if (tooBig) {
      toast.error(`"${tooBig.name}" is over 50 MB`);
      return;
    }
    try {
      await upload.mutateAsync(arr);
      toast.success(`Uploaded ${arr.length} file${arr.length > 1 ? "s" : ""}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 border-b border-hairline pb-3">
        <h2 className="font-display text-2xl font-semibold">Photos & videos</h2>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={upload.isPending}
          className={ctaClass({ size: "sm", variant: "surface" })}
        >
          <ImagePlus className="h-3.5 w-3.5" />
          {upload.isPending ? "Uploading…" : "Add media"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => onFiles(e.target.files)}
        />
      </div>

      {isLoading ? (
        <div className="mt-6 h-24 animate-pulse rounded-xl bg-surface-2" />
      ) : media.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          No photos or videos yet. Add memories from the show.
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 px-1 sm:grid-cols-3">
          {media.map((m, i) => (
            <MediaThumb
              key={m.path}
              item={m}
              index={i}
              concertId={concertId}
              onOpen={() => setLightbox(m)}
            />
          ))}
        </div>
      )}

      {lightbox && <MediaLightbox item={lightbox} onClose={() => setLightbox(null)} />}
    </section>
  );
}

// Pin colours and tilts, cycled so neighbouring polaroids differ.
const PIN_COLORS = [
  "oklch(0.62 0.21 25)",
  "oklch(0.7 0.16 150)",
  "oklch(0.62 0.18 260)",
  "oklch(0.8 0.15 80)",
];
const TILTS = [-2.5, 1.8, -1.2, 2.6, -1.9, 1.1];

function MediaThumb({
  item,
  index,
  concertId,
  onOpen,
}: {
  item: ConcertMediaItem;
  index: number;
  concertId: string;
  onOpen: () => void;
}) {
  const url = useSignedMediaUrl(item.path);
  const del = useDeleteConcertMedia(concertId);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function onDelete() {
    try {
      await del.mutateAsync(item.path);
      setConfirmDelete(false);
      toast.success("Deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete");
    }
  }

  return (
    <div
      className={cn("polaroid group", index % 3 === 1 ? "polaroid-tape" : "polaroid-pin")}
      style={
        {
          transform: `rotate(${TILTS[index % TILTS.length]}deg)`,
          "--pin": PIN_COLORS[index % PIN_COLORS.length],
        } as React.CSSProperties
      }
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={item.kind === "image" ? "Open photo" : "Play video"}
        className="relative block aspect-square w-full overflow-hidden bg-[#e9e3d4]"
      >
        {url ? (
          item.kind === "image" ? (
            <img src={url} alt="" className="h-full w-full object-cover" />
          ) : (
            <>
              <video
                src={url}
                className="h-full w-full object-cover"
                muted
                playsInline
                preload="metadata"
              />
              <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/30">
                <Play className="h-8 w-8 text-white" />
              </div>
            </>
          )
        ) : (
          <div className="h-full w-full animate-pulse bg-[#e9e3d4]" />
        )}
      </button>
      <p className="font-hand truncate px-1 pb-2 pt-1.5 text-center text-lg leading-none opacity-80">
        {item.kind === "image" ? `#${index + 1}` : `▶ video #${index + 1}`}
      </p>
      <IconTip label="Delete">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setConfirmDelete(true);
          }}
          aria-label="Delete file"
          className="absolute right-3 top-3 z-[2] grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white opacity-0 transition-opacity hover:bg-destructive focus-visible:opacity-100 group-hover:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </IconTip>
      <ConfirmDialog
        open={confirmDelete}
        title={`Delete this ${item.kind === "image" ? "photo" : "video"}?`}
        description="It will be removed from this show. It cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={del.isPending}
        onConfirm={onDelete}
        onOpenChange={setConfirmDelete}
      />
    </div>
  );
}

function MediaLightbox({ item, onClose }: { item: ConcertMediaItem; onClose: () => void }) {
  const url = useSignedMediaUrl(item.path);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={onClose}>
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
        aria-label="Close"
      >
        <X className="h-5 w-5" />
      </button>
      <div className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
        {url ? (
          item.kind === "image" ? (
            <img src={url} alt="" className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
          ) : (
            <video src={url} controls autoPlay className="max-h-[85vh] max-w-full rounded-2xl" />
          )
        ) : null}
      </div>
    </div>
  );
}
