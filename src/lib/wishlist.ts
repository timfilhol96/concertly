import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUser } from "@/lib/current-user";
import { nameKey } from "@/lib/music-match";
import type { FriendProfile } from "@/lib/friends";

// Artist wishlist: artists someone wants to see live, with no particular show
// in mind. Friends can read each other's lists, so each entry can say which
// friends have already seen the artist, and who wants to see them too.

export type WishlistItem = {
  id: string;
  artist: string;
  artistKey: string;
  imageUrl: string | null;
  genre: string | null;
  note: string | null;
  createdAt: string;
};

export type FriendSighting = {
  friend: FriendProfile;
  /** Their attended shows of this artist, newest first. */
  shows: { id: string; date: string; venue: string; city: string; rating: number }[];
};

export type WishlistFriends = {
  seen: Record<string, FriendSighting[]>;
  alsoWant: Record<string, FriendProfile[]>;
};

type Row = {
  id: string;
  artist: string;
  artist_key: string;
  artist_image_url: string | null;
  genre: string | null;
  note: string | null;
  created_at: string;
};

const toItem = (r: Row): WishlistItem => ({
  id: r.id,
  artist: r.artist,
  artistKey: r.artist_key,
  imageUrl: r.artist_image_url,
  genre: r.genre,
  note: r.note,
  createdAt: r.created_at,
});

export function useWishlist() {
  return useQuery({
    queryKey: ["wishlist"],
    queryFn: async (): Promise<WishlistItem[]> => {
      const me = (await getCurrentUser())?.id;
      if (!me) return [];
      const { data, error } = await supabase
        .from("artist_wishlist")
        .select("id, artist, artist_key, artist_image_url, genre, note, created_at")
        .eq("user_id", me)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map(toItem);
    },
  });
}

export function useAddToWishlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: {
      artist: string;
      imageUrl?: string | null;
      genre?: string | null;
      note?: string | null;
    }) => {
      const artist = a.artist.trim();
      const key = nameKey(artist);
      if (!key) throw new Error("Type an artist's name");
      const { data, error } = await supabase
        .from("artist_wishlist")
        .insert({
          artist,
          artist_key: key,
          artist_image_url: a.imageUrl ?? null,
          genre: a.genre ?? null,
          note: a.note?.trim() || null,
        })
        .select("id, artist, artist_key, artist_image_url, genre, note, created_at")
        .single();
      if (error) {
        if (error.code === "23505") throw new Error(`${artist} is already on your wishlist`);
        throw error;
      }
      return toItem(data);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["wishlist"] }),
  });
}

export function useUpdateWishlistNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, note }: { id: string; note: string }) => {
      const { error } = await supabase
        .from("artist_wishlist")
        .update({ note: note.trim().slice(0, 280) || null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["wishlist"] }),
  });
}

export function useRemoveFromWishlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("artist_wishlist").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["wishlist"] }),
  });
}

/**
 * For each wishlisted artist (by key): friends who have seen them live, and
 * friends who have them on their own wishlist.
 */
export function useWishlistFriends(
  keys: string[],
  friends: Record<string, FriendProfile>,
  friendIds: string[],
) {
  const sortedKeys = [...keys].sort();
  return useQuery({
    queryKey: ["wishlist-friends", sortedKeys, [...friendIds].sort()],
    enabled: keys.length > 0 && friendIds.length > 0,
    queryFn: async (): Promise<WishlistFriends> => {
      const wanted = new Set(keys);
      const seen: Record<string, FriendSighting[]> = {};
      const alsoWant: Record<string, FriendProfile[]> = {};

      const [concerts, lists] = await Promise.all([
        supabase
          .from("concerts")
          .select("id, user_id, artist, date, venue, city, rating, status")
          .in("user_id", friendIds),
        supabase
          .from("artist_wishlist")
          .select("user_id, artist_key")
          .in("user_id", friendIds)
          .in("artist_key", keys),
      ]);
      if (concerts.error) throw concerts.error;

      for (const c of concerts.data ?? []) {
        if ((c.status ?? "attended") !== "attended") continue;
        const key = nameKey(c.artist);
        const friend = friends[c.user_id];
        if (!wanted.has(key) || !friend) continue;
        const list = (seen[key] ??= []);
        let entry = list.find((s) => s.friend.userId === c.user_id);
        if (!entry) list.push((entry = { friend, shows: [] }));
        entry.shows.push({
          id: c.id,
          date: c.date,
          venue: c.venue ?? "",
          city: c.city ?? "",
          rating: c.rating ?? 0,
        });
      }
      for (const list of Object.values(seen)) {
        for (const s of list) s.shows.sort((a, b) => (a.date < b.date ? 1 : -1));
        // Most recent sighting first.
        list.sort((a, b) => (a.shows[0].date < b.shows[0].date ? 1 : -1));
      }

      // The table may not exist yet for friends' lists if the migration is
      // pending: then nobody "also wants" anything.
      for (const r of lists.data ?? []) {
        const friend = friends[r.user_id];
        if (friend) (alsoWant[r.artist_key] ??= []).push(friend);
      }
      return { seen, alsoWant };
    },
  });
}
