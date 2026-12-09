-- Whether the artist headlined: marked on a festival's page, where one or
-- more of the artists you saw topped the bill. False for every existing show.
alter table public.concerts
  add column if not exists headliner boolean not null default false;
