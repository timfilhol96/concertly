import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Eye, MoreHorizontal, Pencil, Plus, Ticket, Trash2, Users } from "lucide-react";
import { PageTitle } from "@/components/page-title";
import { EmptyTicket, TicketFrame } from "@/components/ticket";
import { ArtistAutocomplete } from "@/components/artist-autocomplete";
import { RatingBadge } from "@/components/rating-badge";
import { ctaClass } from "@/components/cta";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAvatarUrl, useConcerts, type Concert, venueLabel } from "@/lib/concerts";
import { useFriendships, type FriendProfile } from "@/lib/friends";
import { nameKey } from "@/lib/music-match";
import { useArtistSearch } from "@/hooks/use-artist-search";
import {
  useAddToWishlist,
  useRemoveFromWishlist,
  useUpdateWishlistNote,
  useWishlist,
  useWishlistFriends,
  type FriendSighting,
  type WishlistItem,
} from "@/lib/wishlist";
import { cn, plural } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/wishlist")({
  head: () => ({
    meta: [
      { title: "Wishlist · Concertly" },
      {
        name: "description",
        content:
          "Keep a wishlist of artists you want to see live, and see which of your friends have already seen them.",
      },
    ],
  }),
  component: Wishlist,
});

const monthYear = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" });

function Wishlist() {
  const { data: items, isLoading } = useWishlist();
  const { data: concerts } = useConcerts();
  const { data: friendData } = useFriendships();
  const friendIds = useMemo(
    () => (friendData?.friends ?? []).map((f) => f.otherUserId),
    [friendData],
  );
  const keys = useMemo(() => (items ?? []).map((i) => i.artistKey), [items]);
  const { data: friendInfo } = useWishlistFriends(keys, friendData?.profiles ?? {}, friendIds);

  // Artists you've seen live (headliner or opener), latest show first, and
  // artists you have tickets for. The wishlist only holds artists you
  // haven't seen: logging a show ticks them off (lib/concerts.ts), and any
  // seen another way (an import, an older show) are dropped here.
  const { seenByMe, upcoming } = useMemo(() => {
    const seenByMe = new Map<string, Concert>();
    const upcoming = new Map<string, Concert>();
    const sorted = [...(concerts ?? [])].sort((a, b) => (a.date < b.date ? 1 : -1));
    for (const c of sorted) {
      const attended = (c.status ?? "attended") === "attended";
      for (const name of [c.artist, ...(c.openers ?? [])]) {
        const k = nameKey(name);
        if (attended) {
          if (!seenByMe.has(k)) seenByMe.set(k, c);
        } else if (c.status === "upcoming") upcoming.set(k, c); // soonest wins (sorted desc)
      }
    }
    return { seenByMe, upcoming };
  }, [concerts]);

  const remove = useRemoveFromWishlist();
  const stale = useMemo(
    () => (concerts ? (items ?? []).filter((i) => seenByMe.has(i.artistKey)) : []),
    [items, concerts, seenByMe],
  );
  const handled = useRef(new Set<string>());
  useEffect(() => {
    const todo = stale.filter((i) => !handled.current.has(i.id));
    if (todo.length === 0) return;
    for (const i of todo) {
      handled.current.add(i.id);
      remove.mutate(i.id);
    }
    toast.success(
      `Ticked ${todo.map((i) => i.artist).join(" and ")} off your wishlist: you've seen them live`,
    );
  }, [stale, remove]);
  const wanted = (items ?? []).filter((i) => !seenByMe.has(i.artistKey));

  const seenByFriends = wanted.filter((i) => friendInfo?.seen[i.artistKey]?.length).length;

  return (
    <main className="mx-auto max-w-[1180px] px-4 py-10 md:px-6 md:py-12">
      <PageTitle
        title="Wishlist"
        description={
          wanted.length > 0
            ? `${plural(wanted.length, "artist")} you want to see live${
                seenByFriends > 0 ? `, ${seenByFriends} already seen by a friend` : ""
              }.`
            : "Artists you want to see live, no tickets needed yet."
        }
        className="mb-8"
      />

      <AddArtist existing={keys} seen={seenByMe} />

      {isLoading ? (
        <div
          className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Loading wishlist"
        >
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-surface-2" />
          ))}
        </div>
      ) : wanted.length === 0 ? (
        <EmptyTicket
          className="mt-12"
          title="Who's next?"
          body="Add the artists you'd love to see live. If a friend has already seen one, you'll see who, where and how they rated it."
        />
      ) : (
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {wanted.map((item) => (
            <WishCard
              key={item.id}
              item={item}
              tickets={upcoming.get(item.artistKey)}
              seen={friendInfo?.seen[item.artistKey] ?? []}
              alsoWant={friendInfo?.alsoWant[item.artistKey] ?? []}
            />
          ))}
        </ul>
      )}
    </main>
  );
}

function AddArtist({ existing, seen }: { existing: string[]; seen: Map<string, Concert> }) {
  const [name, setName] = useState("");
  const add = useAddToWishlist();
  const search = useArtistSearch();

  async function addArtist(a: { name: string; image?: string | null; genre?: string | null }) {
    const key = nameKey(a.name);
    if (!key) return;
    const saw = seen.get(key);
    if (saw) {
      toast.error(`You've already seen ${a.name} live`, {
        description: `${saw.venue ? `${venueLabel(saw)}, ` : ""}${saw.city}, ${monthYear(saw.date)}. The wishlist is for artists you haven't seen yet.`,
      });
      setName("");
      return;
    }
    if (existing.includes(key)) {
      toast(`${a.name} is already on your wishlist`);
      setName("");
      return;
    }
    let { image = null, genre = null } = a;
    if (!image) {
      // Typed rather than picked: borrow the photo of an exact match.
      try {
        const hit = (await search(a.name)).find((s) => nameKey(s.name) === key);
        if (hit) ({ image, genre } = { image: hit.image, genre: hit.genre });
      } catch {
        // No photo then.
      }
    }
    try {
      await add.mutateAsync({ artist: a.name, imageUrl: image, genre });
      setName("");
      toast.success(`${a.name} is on your wishlist`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't add that artist");
    }
  }

  return (
    <TicketFrame label="Add to wishlist" meta="No ticket needed" className="max-w-2xl">
      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void addArtist({ name: name.trim() });
        }}
      >
        <div className="min-w-0 flex-1">
          <ArtistAutocomplete
            value={name}
            onChange={setName}
            onPick={(a) => void addArtist({ name: a.name, image: a.image, genre: a.genre })}
            placeholder="An artist you want to see"
            required={false}
            inputClassName="h-10 w-full rounded-lg border border-hairline bg-surface-2 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <button
          type="submit"
          disabled={!name.trim() || add.isPending}
          className={ctaClass({ size: "lg" }, "h-10")}
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      </form>
    </TicketFrame>
  );
}

function WishCard({
  item,
  tickets,
  seen,
  alsoWant,
}: {
  item: WishlistItem;
  /** Your upcoming show of this artist, if you have tickets. */
  tickets?: Concert;
  seen: FriendSighting[];
  alsoWant: FriendProfile[];
}) {
  const remove = useRemoveFromWishlist();
  const updateNote = useUpdateWishlistNote();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(item.note ?? "");

  async function saveNote() {
    setEditing(false);
    if ((item.note ?? "") === note.trim()) return;
    try {
      await updateNote.mutateAsync({ id: item.id, note });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the note");
    }
  }

  async function onRemove() {
    try {
      await remove.mutateAsync(item.id);
      toast.success(`Removed ${item.artist}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't remove it");
    }
  }

  return (
    <li
      className={cn(
        "ticket-notched relative flex flex-col overflow-hidden rounded-2xl",
        tickets ? "ticket-stock" : "border-2 border-dashed border-brand/50 bg-brand/5",
      )}
      style={{ "--notch-at": "112px", "--notch": "9px" } as React.CSSProperties}
    >
      <div className="flex h-[112px] items-center gap-4 border-b-2 border-dashed border-current/25 px-5">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            className="h-[76px] w-[76px] flex-none rounded-xl object-cover shadow-md"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid h-[76px] w-[76px] flex-none place-items-center rounded-xl bg-surface-3 font-display text-2xl font-semibold text-muted-foreground"
          >
            {item.artist.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className={cn("ticket-label", tickets ? "opacity-75" : "text-brand")}>
            {tickets ? "Tickets in hand" : "Want to see"}
          </p>
          <h2 className="truncate font-display text-xl font-semibold leading-tight">
            {item.artist}
          </h2>
          {item.genre && <p className="truncate text-xs opacity-70">{item.genre}</p>}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Actions for ${item.artist}`}
            className="grid h-8 w-8 flex-none place-items-center self-start rounded-lg opacity-60 outline-none hover:bg-black/10 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreHorizontal className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5">
            <DropdownMenuItem onSelect={() => setEditing(true)} className="rounded-lg px-3 py-2">
              <Pencil className="h-3.5 w-3.5" /> {item.note ? "Edit note" : "Add a note"}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={onRemove}
              className="rounded-lg px-3 py-2 text-destructive focus:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex flex-1 flex-col gap-3 px-5 py-4 text-sm">
        {editing ? (
          <input
            autoFocus
            value={note}
            maxLength={280}
            onChange={(e) => setNote(e.target.value)}
            onBlur={saveNote}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                setNote(item.note ?? "");
                setEditing(false);
              }
            }}
            placeholder="Why them? Which song?"
            className="h-9 w-full rounded-lg border border-hairline bg-surface-2 px-3 font-hand text-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        ) : (
          item.note && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-left font-hand text-xl leading-snug"
            >
              {item.note}
            </button>
          )
        )}

        {tickets && (
          <Link
            to="/show/$id"
            params={{ id: tickets.id }}
            className="inline-flex min-w-0 items-center gap-1.5 font-semibold hover:underline"
          >
            <Ticket className="h-4 w-4 flex-none" />
            <span className="truncate">
              {new Date(`${tickets.date}T00:00:00`).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}{" "}
              · {venueLabel(tickets) || tickets.city}
            </span>
          </Link>
        )}

        {seen.length > 0 ? (
          <div>
            <p className="eyebrow mb-2 flex items-center gap-1.5 opacity-75">
              <Eye className="h-3.5 w-3.5" /> Seen by {plural(seen.length, "friend")}
            </p>
            <ul className="space-y-2">
              {seen.slice(0, 3).map((s) => (
                <li key={s.friend.userId} className="flex items-center gap-2.5">
                  <FriendAvatar friend={s.friend} />
                  <Link
                    to="/show/$id"
                    params={{ id: s.shows[0].id }}
                    title={`Open ${s.friend.displayName}'s ticket`}
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    <span className="font-semibold">
                      @{s.friend.username ?? s.friend.displayName}
                    </span>
                    <span className="opacity-75">
                      {" "}
                      · {s.shows[0].city}, {monthYear(s.shows[0].date)}
                      {s.shows.length > 1 ? ` · ${s.shows.length}×` : ""}
                    </span>
                  </Link>
                  {s.shows[0].rating > 0 && <RatingBadge rating={s.shows[0].rating} size="sm" />}
                </li>
              ))}
            </ul>
            {seen.length > 3 && (
              <p className="mt-1.5 text-xs opacity-70">
                and {plural(seen.length - 3, "more friend")}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs opacity-60">None of your friends has seen them yet.</p>
        )}

        {alsoWant.length > 0 && (
          <p className="mt-auto flex items-center gap-1.5 pt-1 text-xs font-semibold text-teal">
            <Users className="h-3.5 w-3.5 flex-none" />
            <span className="truncate">
              {alsoWant.map((f) => `@${f.username ?? f.displayName}`).join(", ")} want
              {alsoWant.length === 1 ? "s" : ""} to see them too
            </span>
          </p>
        )}
      </div>
    </li>
  );
}

function FriendAvatar({ friend }: { friend: FriendProfile }) {
  const url = useAvatarUrl(friend.avatarPath);
  return (
    <span className="grid h-7 w-7 flex-none place-items-center overflow-hidden rounded-full border border-hairline bg-surface-2 text-[10px] font-semibold">
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        (friend.displayName || "?").slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
