-- Artist origins, round 2.
-- 1. Cached answers carry the version of the lookup that produced them, so a
--    better lookup can redo the old ones (the app redoes version < 2).
alter table public.artist_origins
  add column if not exists lookup_version smallint not null default 1;

-- 2. Countries people set themselves for an artist, when the lookup found
--    none or the wrong one. Private to each person.
create table if not exists public.artist_origin_overrides (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  artist_key text not null check (length(artist_key) between 1 and 200),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  updated_at timestamptz not null default now(),
  primary key (user_id, artist_key)
);

alter table public.artist_origin_overrides enable row level security;

grant select, insert, update, delete on public.artist_origin_overrides to authenticated;
grant all on public.artist_origin_overrides to service_role;

drop policy if exists "Own artist origin overrides" on public.artist_origin_overrides;
create policy "Own artist origin overrides"
  on public.artist_origin_overrides
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
