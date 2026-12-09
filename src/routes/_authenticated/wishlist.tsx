import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Eye, MoreHorizontal, Pencil, Plus, Trash2, Users } from "lucide-react";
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
import { useAvatarUrl, useConcerts, type Concert } from "@/lib/concerts";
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

  // Your own attended shows by artist, to tick off artists you've now seen.
  const mine = useMemo(() => {
    const by = new Map<string, Concert[]>();
    for (const c of concerts ?? []) {
      if ((c.status ?? "attended") !== "attended") continue;
      const k = nameKey(c.artist);
      const list = by.get(k);
      if (list) list.push(c);
      else by.set(k, [c]);
    }
    for (const list of by.values()) list.sort((a, b) => (a.date < b.date ? 1 : -1));
    return by;
  }, [concerts]);

  const seenByFriends = (items ?? []).filter((i) => friendInfo?.seen[i.artistKey]?.length).length;

  return (
    <main className="mx-auto max-w-[1180px] px-4 py-10 md:px-6 md:py-12">
      <PageTitle
        title="Wishlist"
        description={
          items && items.length > 0
            ? `${plural(items.length, "artist")} you want to see live${
                seenByFriends > 0 ? `, ${seenByFriends} already seen by a friend` : ""
              }.`
            : "Artists you want to see live, no tickets needed yet."
        }
        className="mb-8"
      />

      <AddArtist existing={keys} />

      {isLoading ? (
        <div
          className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Loading wishlist"
        >
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-surface-2" />
          ))}
        </div>
      ) : !items || items.length === 0 ? (
        <EmptyTicket
          className="mt-12"
          title="Who's next?"
          body="Add the artists you'd love to see live. If a friend has already seen one, you'll see who, where and how they rated it."
        />
      ) : (
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <WishCard
              key={item.id}
              item={item}
              yourShows={mine.get(item.artistKey) ?? []}
              seen={friendInfo?.seen[item.artistKey] ?? []}
              alsoWant={friendInfo?.alsoWant[item.artistKey] ?? []}
            />
          ))}
        </ul>
      )}
    </main>
  );
}

function AddArtist({ existing }: { existing: string[] }) {
  const [name, setName] = useState("");
  const add = useAddToWishlist();
  const search = useArtistSearch();

  async function addArtist(a: { name: string; image?: string | null; genre?: string | null }) {
    const key = nameKey(a.name);
    if (!key) return;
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
  yourShows,
  seen,
  alsoWant,
}: {
  item: WishlistItem;
  yourShows: Concert[];
  seen: FriendSighting[];
  alsoWant: FriendProfile[];
}) {
  const remove = useRemoveFromWishlist();
  const updateNote = useUpdateWishlistNote();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(item.note ?? "");
  // Seen since it went on the list: it's a wish come true.
  const added = item.createdAt.slice(0, 10);
  const since = yourShows.find((c) => c.date >= added);
  const before = !since ? yourShows[0] : undefined;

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
      toast.success(since ? `Ticked off ${item.artist}` : `Removed ${item.artist}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't remove it");
    }
  }

  return (
    <li
      className={cn(
        "ticket-notched relative flex flex-col overflow-hidden rounded-2xl",
        since ? "ticket-stock" : "border-2 border-dashed border-brand/50 bg-brand/5",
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
          <p className={cn("ticket-label", since ? "opacity-75" : "text-brand")}>
            {since ? "Wish come true" : "Want to see"}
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

        {since && (
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/show/$id"
              params={{ id: since.id }}
              className="inline-flex min-w-0 items-center gap-1.5 font-semibold hover:underline"
            >
              <Check className="h-4 w-4 flex-none" />
              <span className="truncate">
                You saw them · {since.city}, {monthYear(since.date)}
              </span>
            </Link>
            <button
              type="button"
              onClick={onRemove}
              className="flex-none text-xs font-semibold underline-offset-2 opacity-75 hover:underline hover:opacity-100"
            >
              Tick off
            </button>
          </div>
        )}
        {before && (
          <p className="text-xs text-muted-foreground">
            You last saw them in {before.city}, {monthYear(before.date)}.
          </p>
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
          !since &&
          !before && <p className="text-xs opacity-60">None of your friends has seen them yet.</p>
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
