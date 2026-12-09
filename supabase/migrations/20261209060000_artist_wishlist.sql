-- Artists someone wants to see live, with no particular show in mind.
-- Friends can read each other's lists (to spot an artist you both want to
-- see); only the owner can change theirs. Deleting an account removes it.
create table if not exists public.artist_wishlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  artist text not null check (length(artist) between 1 and 200),
  -- nameKey(artist) from src/lib/music-match.ts, so "The 1975" and "1975"
  -- are one entry.
  artist_key text not null check (length(artist_key) between 1 and 200),
  artist_image_url text check (artist_image_url is null or length(artist_image_url) <= 1000),
  genre text check (genre is null or length(genre) <= 100),
  note text check (note is null or length(note) <= 280),
  created_at timestamptz not null default now(),
  unique (user_id, artist_key)
);

create index if not exists artist_wishlist_user_idx on public.artist_wishlist (user_id, created_at desc);

alter table public.artist_wishlist enable row level security;

grant select, insert, update, delete on public.artist_wishlist to authenticated;
grant all on public.artist_wishlist to service_role;

drop policy if exists "Own wishlist" on public.artist_wishlist;
create policy "Own wishlist"
  on public.artist_wishlist
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Friends read wishlists" on public.artist_wishlist;
create policy "Friends read wishlists"
  on public.artist_wishlist
  for select
  to authenticated
  using (public.are_friends(auth.uid(), user_id));
